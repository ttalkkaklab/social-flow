import { actionSlice, actionTurns } from './action-spec.js';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, realpathSync, readFileSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { completeShotDirection, guideHeading, guideLayouts, orderedStates, shotComposition } from './shot-composition.js';
import { genaiExtendFrames, genaiSceneFrames, genaiSceneSchema, H3_EXTEND_FRAMES, H3_FRAMES, H3_SCENE_PICTURES, sceneLabels, resolveScenePrompt } from './genai-scene.js';
import { genaiScenePromptLimit } from './astra-genai-video.js';
import { nonEnglishOutsideQuotes, quotedSegments } from './prompt-language.js';
import { assertCameraParagraphs, cameraDirectionProblem, undeclared } from './scene-camera-review.js';
import { compileSceneTimeline, sceneCoverage } from './scene-video.js';
import { backgroundLine, clearBackgroundLines } from './background-action.js';
import { actionPhase } from './shot-image-basis.js';
import { imagePixelHash, readImageMetadata } from './image-media.js';
import { h3ActionCutWarnings } from './h3-action.js';
import { assertSceneDialogue, hasVisualText, promptSpans, sceneTransitionWords, shotDirectionWords, withoutShotClocks } from './scene-prompt.js';
import { continuityRecord, currentSceneVoice, resolveCharacterVoice, sampleOverlapWarnings, voiceDescription } from './video-voice.js';
import { withoutOpeningCamera, withOpeningSoundCues, referenceDescription, referenceUsesByShot, attributeWords, cameraDrift, cameraPathUnconfirmed, cameraPromptSections, sceneCameraMoves, framesSpeakingFace, sceneShotNotes, sceneTurnDirection, sceneVoiceDirection, videoTextPolicy } from './video-prompt.js';
const load = createRequire(import.meta.url);
const lightingContract = () => load('../../skills/storyboard/references/lighting-contract.js');
/** Use the board's own performance resolver for the episode-wide, one-based payoff reference. */
function scenePayoff(board, shotIds) {
    const story = board.STORY;
    const ref = story?.payoff, reveal = story?.reveal;
    if (!ref || !reveal || !['held', 'upfront', 'none'].includes(reveal) || typeof ref.quote !== 'string' || !ref.quote.trim())
        return;
    const owner = Array.isArray(board.SCENES) && board.SCENES[ref.shot - 1]?.id;
    if (!shotIds.includes(owner))
        return;
    const { storyPerformance, matchesEventQuote } = load('../../skills/storyboard/references/story-performance.js');
    const event = storyPerformance(board, { audienceOnly: true }).find(e => e.shot === ref.shot && e.event === ref.event);
    if (matchesEventQuote(event?.quote, ref.quote))
        return { shotId: String(owner), event: ref.event, quote: ref.quote, reveal };
}
function boardAction(card, fallback) {
    const visual = card.visual;
    const performance = Array.isArray(card.performance) ? card.performance : [];
    const cues = [visual?.action, ...performance.filter(event => event?.kind === 'action').map(event => event.text)];
    const written = [...new Set(cues.filter((cue) => typeof cue === 'string' && !!cue.trim()))];
    return written.join(' ') || (typeof card.summary === 'string' && card.summary.trim()) || fallback;
}
/** Model request prose may reuse a guide, but it cannot reorder the staged pictures. */
function checkStoredGuides(stored, paragraph, heading, cameras, labels, spoken) {
    const copies = stored.split(heading).length - 1;
    if (copies > 1 || copies === 1 && !stored.includes(paragraph))
        throw new Error('moment_prompt_stale: remove the old ordered guide paragraph and refresh the prompt for the current pictures.');
    // The generated camera route and performance each describe the whole move.
    // Count neither as an instruction to return to the start.
    let body = stored.replace(paragraph, '');
    for (const camera of cameras)
        if (camera)
            body = body.replace(camera, '');
    const prose = promptSpans(body, spoken).map(part => part.quoted ? ' ' : part.text).join('');
    const order = new Map(labels.map((label, i) => [label, i]));
    let last = -1;
    if (/\b(?:reverse(?:s|d|ing)? (?:the )?(?:order|reference|picture|image|guide)|(?:pictures?|images?|guides?|frames?|references?) in reverse)\b/i.test(prose))
        throw new Error('moment_order: describe the pictures in performance order.');
    for (const match of prose.matchAll(/\{[\w.-]+\}/g)) {
        const at = order.get(match[0]);
        if (at === undefined)
            continue;
        const lead = prose.slice(0, match.index);
        const tail = prose.slice(match.index + match[0].length);
        const starts = /\b(?:(?:open|start|begin)(?:s|ning|ing)?\s+(?:on|with|at|from)|first[,:]?\s+(?:use|show|display))\s*$/i.test(lead) ||
            /^\s+(?:as (?:the )?)?(?:first|1st|opening|initial)\b/i.test(tail);
        const ends = /\b(?:(?:finish|end|close)(?:es|s|ing)?\s+(?:on|with|at)|finally[,:]?\s+(?:use|show|display))\s*$/i.test(lead) ||
            /^\s+(?:as (?:the )?)?(?:last|final|closing)\b/i.test(tail);
        if (at < last || starts && at !== 0 || ends && at !== labels.length - 1)
            throw new Error('moment_order: keep the stored prompt references in the same order as the shot pictures.');
        last = at;
    }
    for (const line of prose.split('\n')) {
        if (labels.some(label => line.includes(label)) && shotComposition().pictureClock(line))
            throw new Error('moment_clock: describe each guide in order without a frame number or time.');
    }
}
// Older templates put the same camera sentence in the framing, sometimes after the opening state.
// Match only this setup's generated sentences. Quoted dialogue and lettering stay verbatim.
const cameraHold = 'Hold the camera fixed for this setup.';
function refreshCameraBody(section, camera, lines) {
    const legacy = camera === cameraHold ? 'The camera holds a static frame.' : camera.split(' One uninterrupted camera move:')[0];
    const variants = [...new Set([camera, legacy])].filter(Boolean).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const generated = new RegExp('(?<!\\S)(?:' + variants.join('|') + ')(?=\\s|$)[ \\t]*', 'g');
    return promptSpans(withoutOpeningCamera(section), lines).map(({ text, quoted }) => quoted ? text : text.replace(generated, '')).join('').trimStart();
}
// Remove complete authored cues only. Two different actions can share prose up to an abbreviation.
function additionalDirection(text, covered) {
    let rest = text.trim();
    for (const cue of [...new Set(covered.map(value => value.trim()))].sort((a, b) => b.length - a.length)) {
        if (rest === cue || (rest && (' ' + cue + ' ').includes(' ' + rest + ' ')))
            return '';
        if (!cue || !rest.includes(cue) || !/[.!?]$/.test(cue))
            continue;
        const literal = cue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        rest = rest.replace(new RegExp('(?:^|(?<=[.!?])\\s+)' + literal + '(?=\\s|$)', 'g'), '').trim();
    }
    return rest;
}
// Older scene briefs and sound fields sometimes carry the score decision alongside
// picture and location-sound notes. Remove only explicit score cues from these fields.
function mixDirection(text, cues, scope = '') {
    if (!text || !/\b(?:music|score|bgm)\b/i.test(text))
        return text ?? '';
    const score = /^(?:music|score|background (?:music|score)|non[- ]diegetic (?:music|score)|musical score|bgm)$/i;
    const quotes = [...quotedSegments(text)];
    let end = 0;
    return text.split(/(?<=[.!?;])\s+/).map(sentence => {
        const start = text.indexOf(sentence, end);
        end = start + sentence.length;
        if (quotes.some(q => q.index < end && q.index + q[0].length > start))
            return sentence;
        const negative = /^(no|without)\s+(.+?)([.!?;]?)$/i.exec(sentence);
        if (negative) {
            const tail = /,\s*((?:only|just)\b.*)$/i.exec(negative[2]);
            const exclusions = tail ? negative[2].slice(0, tail.index) : negative[2];
            const ambience = tail?.[1];
            const items = exclusions.split(/,\s*(?:(?:and|or)\s+)?|\s+(?:or|and)\s+/i)
                .map(item => item.replace(/^no\s+/i, ''));
            const kept = items.filter(item => !score.test(item));
            if (kept.length !== items.length) {
                const remaining = kept.length ? negative[1] + ' ' + kept.join(' or ') : '';
                return [remaining, ambience].filter(Boolean).join(', ') + (remaining || ambience ? negative[3] : '');
            }
        }
        if (/^(?:omit|exclude|avoid|do not (?:add|use|include|play))\s+(?:any\s+)?(?:background (?:music|score)|non[- ]diegetic (?:music|score)|music|bgm)[.!?;]?$/i.test(sentence))
            return '';
        // Only extract a dedicated score instruction. Speech, radio playback and other
        // actions with a music source stay in their original shot.
        const positive = /^(?:add|include|use|play)\s+(?:an?\s+)?(?:(?:audible|quiet|soft|subtle|instrumental|cinematic|orchestral|piano|tense)\s+)*(background (?:music|score)|non[- ]diegetic (?:music|score)|musical score|bgm)(?:\s+(?:at|after|before|when|until|during|as|suited to)\b[^.!?;]*)?[.!?;]?$/i.exec(sentence);
        if (positive) {
            const cue = /\binstrumental\b/i.test(sentence) ? sentence : sentence.replace(positive[1], 'instrumental ' + positive[1]);
            cues.add(scope + cue);
            return '';
        }
        return sentence.replace(/,\s*no (?:background (?:music|score)|music|bgm)([.!?;]?)$/i, '$1');
    }).filter(Boolean).join(' ');
}
// Check the actual wire text, including stored prompts, shot actions and scene
// briefs. Recognize the music role regardless of which verb introduces it.
export function assertUnscoredPrompt(prompt, lines, reservedSources = []) {
    const direction = promptSpans(prompt, lines).map(span => span.quoted ? ' ' : span.text).join('')
        .replace(/\{[\w-]+\.soundtrack\}/gi, ' ');
    const role = /\b(?:background (?:music|score|soundtrack)|non[- ]?diegetic (?:music|score|soundtrack|theme|cue)|(?:cinematic|film|instrumental|musical|orchestral) (?:music|score|soundtrack|cue|theme|sting)|underscore|leitmotif|ostinato|(?:musical )?stinger|bgm|music|score|soundtrack|song|tune)\b/gi;
    const source = /\b(?:radio|speakers?|television|tv|phone|headphones|stereo|jukebox|sound system|band|orchestra|choir|musicians?|buskers?|singers?|\w+ists?|piano|violin|guitar|flute|organ|drums?|music box)\b/i;
    // In scoring notes the instrument often stands for the cue: "strings rise beneath her last words".
    const layer = /\b(?:strings|violins?|cellos?|brass|woodwinds?|piano|percussion|synths?|melody|ostinato|chords?)\b(?=\s+(?:(?:should|will|slowly|gently|gradually)\s+)*(?:(?:rises?|swells?|builds?|plays?|enters?|fades?(?: in| out)?)\s+)?(?:under(?:neath)?|beneath|over|behind)\s+(?:[\w'’-]+\s+){0,4}(?:words?|lines?|dialogue|reveal|scene|speech|voice|credits)\b)/gi;
    for (const clause of direction.split(/[.!?;\n]/)) {
        for (const match of [...clause.matchAll(role), ...clause.matchAll(layer)]) {
            const before = clause.slice(0, match.index), after = clause.slice(match.index + match[0].length);
            // Allow an explicit dry direction, unless it introduces a later entrance.
            const negative = /\b(?:no|without|omit|exclude|avoid|do not (?:use|add|include|generate|play))\s+(?:(?:any|added|separate|instrumental|new|additional)\s+)*$/i.test(before)
                || /\bno\s+(?:(?:captions?|titles?|subtitles?|text|speech|dialogue|narration|voice[- ]?over)\s*(?:,\s*(?:(?:and|or)\s+)?|(?:and|or)\s+))+$/i.test(before)
                || /^\s*(?::|=|is|stays|remains|should be|must be)\s*(?:off|none|absent|muted|silent|disabled|not allowed)\b/i.test(after);
            if (negative && !/\b(?:until|except|unless|then)\b/i.test(after))
                continue;
            // Keep a located source or live performer. A second music direction in
            // the same sentence is evaluated independently.
            const origin = /^\s+(?:(?:is playing|(?:is|can be) heard|plays|comes|coming|playing|drifts|spills|emanates|filters)\s+)?(?:from|on|through)\s+((?:[\w-]+\s+){0,3}[\w-]+)/i.exec(after);
            const player = /([\w -]+?)\s+(?:plays?|is playing|emits?|broadcasts?|performs?)\s+(?:(?!(?:and|or|then|with)\b)[\w-]+\s+){0,3}$/i.exec(before);
            // A selected radio song is supplied in post. Keep its physical cause in the scene.
            const possessive = /\b([\w-]+)['’]s\s+$/i.exec(before);
            const deviceLabel = /\b(radio|television|tv|stereo|jukebox)\s+$/i.exec(before);
            const location = origin?.[1] || player?.[1]?.trim().split(/\s+/).slice(-2).join(' ') || possessive?.[1] || deviceLabel?.[1];
            const namedDevice = source.exec(location || '')?.[0].toLowerCase();
            if (namedDevice && reservedSources.some(item => item.toLowerCase().split(/[^a-z]+/).includes(namedDevice)))
                throw new Error('scene_music_conflict: the editor supplies the selected song from ' + namedDevice);
            if (/^stinger$/i.test(match[0]) && /\b(?:bee|wasp|scorpion|hornet)(?:['’]s)?\s+$/i.test(before))
                continue;
            if (namedDevice)
                continue;
            if (/^(?:song|tune)$/i.test(match[0]) && !/\b(?:add|compose|include|generate|overlay)\s+(?:(?:a|an|the|new|background)\s+)*$/i.test(before))
                continue;
            // These words also name objects, sports actions and source-media slots.
            if (/^music$/i.test(match[0]) && (/^\s+(?:box|stand|sheets?|room|teacher|class|lesson|store|shop)\b/i.test(after) || /\bsheet\s+$/i.test(before)))
                continue;
            if (/^score$/i.test(match[0]) && (/^\s+(?:(?:a|the|another|their|her|his) (?:goal|point|basket|touchdown|run)|the winner|board|sheets?)\b/i.test(after) || /\b(?:game|match|test|exam|final|team|tied|check(?:s|ed)? the)\s+$/i.test(before) || /^\s*(?:is|reads|shows|reaches|:)\s*\d/i.test(after)))
                continue;
            if (/^soundtrack$/i.test(match[0]) && /\b(?:native|source|original|scene|continuous)\s+$/i.test(before))
                continue;
            throw new Error('scene_music_conflict: remove the background-score direction or identify its in-scene source; attach new score from Lyria: ' + clause.trim());
        }
    }
}
/** The deployed audio encoder accepts 32 kHz. Retain the selected source and hash it with the plan. */
function h3VoiceSample(root, source, edit) {
    const [rate, channels] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate,channels', '-of', 'csv=p=0', 'file:' + source.path], { encoding: 'utf8', timeout: 15000 }).trim().split(',');
    if (rate === '32000' && (!edit || channels === '2'))
        return source.path;
    const folder = path.join(root, '.work/video-routing/voices');
    mkdirSync(folder, { recursive: true });
    // The edit endpoint rejects mono audio. Keep the original mono draft
    // cache and duplicate mono at unity gain for the separate edit input.
    const target = path.join(folder, source.sha256 + (edit ? '-32000-stereo.wav' : '-32000.wav'));
    if (!existsSync(target)) {
        const tmp = path.join(folder, randomUUID() + '.wav');
        try {
            const mix = edit && channels === '1' ? ['-af', 'pan=stereo|c0=c0|c1=c0'] : [];
            execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-i', 'file:' + source.path, '-map', '0:a:0', ...mix, '-ac', edit ? '2' : '1', '-ar', '32000', '-c:a', 'pcm_s16le', tmp], { timeout: 30000 });
            renameSync(tmp, target);
        }
        finally {
            rmSync(tmp, { force: true });
        }
    }
    return target;
}
/** A complete storyboard scene, including the shot pictures H3 numbers alongside its cast. */
export function composeH3Scene(episode, board, cards, direction, backgroundMusic, options, savedPrompt, opening, pacing, nativeEpisodeSpeech = false, extend) {
    const continuity = direction.referenceContinuity;
    if (!continuity || continuity.groups.at(-1)?.throughCard !== cards.length)
        throw new Error('scene_reference_continuity: author videoDirection.referenceContinuity with opening, bridge, closing and ordered groups covering every scene card.');
    const coverage = sceneCoverage(cards, direction, board, undefined, 'h3');
    if (direction.motionReferencePaths?.length && !direction.sourceVideoPath)
        throw new Error('scene_inputs_unsupported: gateway H3 scene mode accepts pictures. For an edit of a specific clip, set sourceVideoPath. For a new scene, use the clip to compose the shot pictures.');
    if (direction.audio || direction.keyframes?.length ||
        cards.some(card => card.timeline?.dialogueCues?.length))
        throw new Error('scene_inputs_unsupported: H3 scene mode takes untimed reference pictures and voice samples. Revise unsupported inputs while preserving the original scene.');
    if (!pacing && cards.some(card => card.duration === undefined && !card.timeline))
        throw new Error('scene_duration_required: set one duration for this H3 scene or part in videoDirection.h3Pacing.seconds or video_plan.args.pacing.seconds.');
    const owner = board.STRUCTURE?.scenes?.find(scene => scene.no === cards.at(-1)?.scene);
    // One shot planned as its own call (shot-video.js): its continuity is its own opening state, action and closing state.
    const shotUnit = owner?.shotUnit === true;
    const continuous = shotUnit && shotComposition().composed(board);
    // A camera pair keeps shotUnit from its last shot, and its two shots still share the scene's rules.
    const soloShot = shotUnit && cards.length === 1;
    if (continuous && pacing) {
        // The requested performance stays inside the limit. The model can pad its own frame grid.
        if (pacing.seconds > shotComposition().LIMIT + 1e-9)
            throw new Error('shot_over_14s: pace one continuous run within 14 seconds before frame padding.');
        if (pacing.seconds + 1e-9 < (direction.durationSeconds ?? 0))
            throw new Error('shot_time_short: the requested pace would truncate the staged performance.');
    }
    const unitVisual = cards[0]?.visual;
    const facelessUnit = shotUnit && Array.isArray(unitVisual?.locationFrame?.headed) && !unitVisual?.character?.length && !unitVisual?.bystanders?.length;
    // Planned cameras get a numbered cue below. Do not describe the same setup again in the framing.
    const paragraphCoverage = { ...coverage, shots: coverage.shots.map(({ camera, ...rows }) => camera && !camera.planned && !shotUnit ? { ...rows, camera } : rows) };
    const timeline = compileSceneTimeline(cards, direction, episode, board, paragraphCoverage, { concise: true, untimedH3: true });
    const dir = path.join(episode, 'storyboard');
    if (timeline.images.some(pin => pin.role === 'end' || pin.role === 'keyframe'))
        throw new Error('scene_inputs_unsupported: H3 takes shot pictures as untimed composition references.');
    // h3Pacing sets the take's length; it never shortens the shots the board asks one request to hold.
    const maxFrames = extend ? H3_EXTEND_FRAMES.max : H3_FRAMES.max;
    if (timeline.frameCount > maxFrames)
        throw new Error(`scene_duration_exceeded: the board gives this scene ${timeline.frameCount / timeline.fps} s across ${cards.length} shots; H3 ${extend ? 'extend ' : ''}renders at most ${Number((maxFrames / timeline.fps).toFixed(3))} s in one request. Shorten the shots or lines, or generate the scene in parts (story_scene parts) at a completed action.`);
    const actionShots = cards.map(card => ({ id: String(card.id), ...actionPhase(card, owner) }));
    const { exitHandleSeconds } = load('../../skills/produce/references/edit-plan.js');
    const handleFrames = Math.ceil(exitHandleSeconds(owner?.exitTransition) * timeline.fps);
    const pacedFrames = pacing ? Math.ceil(pacing.seconds * timeline.fps) : timeline.frameCount;
    const bodyFrames = handleFrames ? Math.max(timeline.frameCount, pacedFrames) : pacedFrames;
    const renderFrames = extend
        ? genaiExtendFrames(bodyFrames + handleFrames, true)
        : genaiSceneFrames(bodyFrames + handleFrames, 'minimax-h3', true);
    if (renderFrames > maxFrames)
        throw new Error(handleFrames
            ? 'scene_duration_exceeded: reserve ' + handleFrames + ' frames after the closing action for the scene exit. Shorten the take or split its final part before generating.'
            : `scene_duration_exceeded: rounded H3 ${extend ? 'extend ' : ''}render (${renderFrames} frames) exceeds the ${maxFrames}-frame ceiling. Shorten the shot before generating.`);
    const cast = new Map();
    const references = new Map();
    const shotGuides = new Map();
    const referenceUses = new Map();
    for (const pin of timeline.images.filter(pin => pin.role !== 'start')) {
        const owner = pin.character ?? pin.reference?.character;
        let key;
        if (owner) {
            const member = cast.get(owner) ?? { id: owner, images: [] };
            const panel = pin.reference?.id.split('-').at(-1);
            const role = pin.role === 'character' || pin.role === 'bystander'
                ? (panel === 'sheet' || panel === 'front' || panel === 'back' ? panel : 'face') : panel || pin.role;
            const existing = member.images.find(image => image.role === role);
            if (existing && existing.imagePath !== pin.path)
                throw new Error('scene_reference_owner: ' + owner + ' has different pictures for ' + role);
            if (!existing)
                member.images.push({ role, imagePath: pin.path });
            cast.set(owner, member);
            key = owner + '.' + role;
        }
        else {
            const id = pin.reference?.id;
            if (!id)
                throw new Error('scene_reference_owner: name the reference in ' + pin.shotId);
            const role = ['background', 'location'].includes(pin.role) ? 'background' : 'object';
            const existing = references.get(id);
            if (existing && (existing.imagePath !== pin.path || existing.role !== role))
                throw new Error('scene_reference_owner: different pictures share the reference ID ' + id);
            references.set(id, { id, role, imagePath: pin.path });
            key = id + '.image';
            if (pin.reference?.role === 'composition')
                shotGuides.set(pin.shotId, [...shotGuides.get(pin.shotId) ?? [], id]);
        }
        if (pin.reference) {
            const uses = referenceUses.get(key) ?? [];
            uses.push({ shotId: pin.shotId, words: referenceDescription(pin.reference) });
            referenceUses.set(key, uses);
        }
    }
    const registry = board.SB_DOC?.characters;
    const actors = Array.isArray(registry) ? registry : Object.entries(registry ?? {}).map(([id, actor]) => ({ ...actor, id }));
    const external = new Set(actors.filter(person => person.voiceOnly).map(person => person.id));
    const inputs = {};
    const warnings = [];
    // Older boards keep editorial camera notes in the storyboard language next to English shot directions.
    const withheldRules = [];
    const sceneRules = ['cameraPolicy', 'camera', 'axis', 'continuity'].flatMap(key => {
        const row = coverage.common[key];
        if (!row)
            return [];
        // The scene's axis and continuity describe everyone in it. One shot's call draws whoever they name, so it is sent
        // only what that shot states (2026-12-25). A prompt saved earlier can still carry them.
        if (soloShot && ['axis', 'continuity'].includes(key)) {
            const rule = attributeWords(key, row);
            if (rule)
                withheldRules.push(rule);
            return [];
        }
        if (!nonEnglishOutsideQuotes(row.value))
            return [attributeWords(key, row)];
        warnings.push('scene_direction_language: the scene ' + key + ' needs an English rendering to appear in the H3 prompt.');
        return [];
    });
    const voices = new Map();
    const orderedSpeech = load('../../skills/storyboard/references/scene-direction.js').orderedSpeech;
    const turns = cards.map(card => orderedSpeech(card).filter(line => line.tts?.trim() && (nativeEpisodeSpeech ||
        line.delivery !== 'voiceover' && !(line.delivery === 'off_screen' && external.has(line.speaker) && line.audio?.path))));
    const unseen = new Set();
    for (const [i, lines] of turns.entries())
        for (const line of lines) {
            let member = cast.get(line.speaker);
            if (!member && nativeEpisodeSpeech && line.delivery !== 'on_screen' && actors.some(actor => actor.id === line.speaker)) {
                // The gateway pairs each voice with a picture. An unseen speaker can use the
                // shot's composition while the audible line identifies the voice independently.
                const shotId = String(cards[i].id);
                const frame = timeline.images.find(pin => pin.shotId === shotId && pin.role === 'start')?.path ?? cards[i].referenceImage;
                if (typeof frame !== 'string')
                    throw new Error('shot_image_required: ' + shotId);
                member = { id: line.speaker, images: [{ role: 'opening', imagePath: realpathSync(path.resolve(dir, frame)) }] };
                cast.set(line.speaker, member);
                unseen.add(line.speaker);
            }
            if (line.delivery === 'on_screen' && unseen.has(line.speaker))
                throw new Error('scene_reference_owner: H3 needs a picture of speaker ' + line.speaker + ' on ' + String(cards[i].id));
            if (!member)
                throw new Error('scene_reference_owner: H3 needs a picture of speaker ' + line.speaker + ' on ' + String(cards[i].id));
            const voice = currentSceneVoice(board, dir, cards[i], line.speaker, warnings);
            if (!voice)
                throw new Error('scene_speech_references: pin the approved voice for ' + line.speaker);
            const prior = voices.get(line.speaker);
            if (prior) {
                if (prior.reference?.sha256 !== voice.sha256)
                    throw new Error('scene_voice_revision_conflict: ' + line.speaker);
                continue;
            }
            const actor = resolveCharacterVoice(actors.find(person => person.id === line.speaker), { board, episode, shot: cards[i] }, warnings);
            inputs[voice.path] = voice.sha256;
            member.voicePath = h3VoiceSample(episode, voice, !!direction.sourceVideoPath);
            const submittedReference = { path: member.voicePath, sha256: createHash('sha256').update(readFileSync(member.voicePath)).digest('hex') };
            voices.set(line.speaker, { speaker: line.speaker, name: String(actor.name || line.speaker), tts: (actor.tts ?? {}),
                description: voiceDescription(actor), reference: voice, submittedReference, voiceRevision: voice.sha256 });
        }
    // Store exactly what this adapter speaks, even on one untimed shot. External
    // off-screen recordings were excluded when the provider turns were compiled.
    const { speechRevision } = load('../../skills/_shared/speech-contract.js');
    timeline.shots.forEach((shot, i) => {
        shot.dialogue = turns[i].map(line => {
            const direction = (continuous ? sceneTurnDirection : sceneVoiceDirection)(line.acting, line.tts);
            return { lineId: line.id, speaker: line.speaker, delivery: line.delivery, text: line.tts,
                ...(nativeEpisodeSpeech ? { speechRevision: speechRevision(line), ...(line.voiceoverKind ? { voiceoverKind: line.voiceoverKind } : {}) } : {}),
                voice: voices.get(line.speaker)?.reference, ...(direction ? { direction } : {}) };
        });
    });
    if (turns.some(lines => lines.length) && options.generateAudio === false)
        throw new Error('scene_dialogue_audio_required: H3 must render the spoken lines');
    const shots = timeline.shots.flatMap((shot, i) => {
        if (i !== 0 && i !== cards.length - 1)
            return [];
        const start = timeline.images.find(pin => pin.shotId === shot.shotId && pin.role === 'start');
        const guide = cards[i].referenceImage;
        const composition = typeof guide === 'string' ? realpathSync(path.resolve(dir, guide)) : undefined;
        if (start && composition && start.path !== composition)
            throw new Error('scene_inputs_unsupported: ' + shot.shotId + ' assigns different start and composition pictures to the same H3 shot.');
        const imagePath = start?.path ?? composition ?? (i === 0 && opening ? realpathSync(path.resolve(dir, opening)) : undefined);
        if (!imagePath)
            throw new Error('shot_image_required: ' + shot.shotId);
        return { id: shot.shotId, imagePath, ...(start?.strength === undefined ? {} : { strength: start.strength }) };
    });
    const endpoints = pacing?.endpoints;
    const first = shots[0], last = shots[shots.length - 1];
    const guidePictures = [];
    const bound = new Set();
    function composition(shot, role, speaker) {
        if (!speaker) {
            for (const id of unseen)
                if (cast.get(id).images[0].imagePath === shot.imagePath)
                    return '{' + id + '.opening}';
            if (direction.stagedAction) {
                const existing = shotGuides.get(shot.id)?.find(id => references.get(id)?.imagePath === shot.imagePath)
                    ?? [...guidePictures, ...references.values()].find(ref => ref.imagePath === shot.imagePath)?.id;
                if (existing)
                    return '{' + existing + '.image}';
            }
            guidePictures.push({ id: shot.id, role: 'object', imagePath: shot.imagePath });
            return '{' + shot.id + '.image}';
        }
        const member = cast.get(speaker);
        if (!member?.voicePath || bound.has(speaker))
            throw new Error('scene_endpoint_inputs: each voice needs a separate picture slot.');
        member.images = [{ role, imagePath: shot.imagePath }];
        bound.add(speaker);
        return '{' + speaker + '.' + role + '}';
    }
    const openingGuide = composition(first, 'opening', endpoints?.openingSpeaker);
    const closingGuide = first === last ? openingGuide : composition(last, 'closing', endpoints?.closingSpeaker);
    const outcome = continuity.closingReference;
    if (outcome && !shotGuides.get(last.id)?.includes(outcome))
        throw new Error('scene_closing_reference: attach ' + outcome + ' as a video composition reference on ' + last.id);
    if (endpoints && (cast.size !== bound.size || references.size || (first === last && endpoints.closingSpeaker)))
        throw new Error('scene_endpoint_inputs: bind all referenced speakers to available endpoint slots. Additional visual inputs require another input mode.');
    const shotLabels = new Map([[first.id, openingGuide], [last.id, closingGuide]]);
    for (const card of cards.slice(1, -1)) {
        const id = String(card.id);
        if (!savedPrompt?.includes('{' + id + '.image}'))
            continue;
        const authored = timeline.images.find(pin => pin.shotId === id && pin.role === 'start')?.path ??
            (typeof card.referenceImage === 'string' ? realpathSync(path.resolve(dir, card.referenceImage)) : undefined);
        if (!authored)
            throw new Error('shot_image_required: the saved prompt names the opening of ' + id);
        const shot = { id, imagePath: authored };
        const existing = [...references.values(), ...guidePictures].find(pic => pic.imagePath === shot.imagePath);
        if (existing) {
            shotLabels.set(shot.id, '{' + existing.id + '.image}');
            continue;
        }
        if (endpoints)
            throw new Error('scene_endpoint_inputs: the saved prompt names the middle picture ' + shot.id + ' in endpoint-only mode.');
        guidePictures.push({ id: shot.id, role: 'object', imagePath: shot.imagePath });
        shotLabels.set(shot.id, '{' + shot.id + '.image}');
        shotGuides.set(shot.id, [...(shotGuides.get(shot.id) || []), shot.id]);
    }
    const requireOpenings = board.STORY?.shotBoundaryVersion === 1;
    if ((direction.stagedAction || requireOpenings) && !endpoints) {
        let free = H3_SCENE_PICTURES - [...cast.values()].reduce((count, member) => count + member.images.length, 0) - references.size - guidePictures.length;
        if (direction.sourceVideoPath)
            free = Math.min(free, 12 - (9 - free) - voices.size - 1 - (direction.motionReferencePaths?.length ?? 0));
        const middle = cards.slice(1, -1);
        const changes = new Set(continuity.groups.map(group => cards[group.throughCard - 1]));
        // The start, change and reaction of an action exchange take their picture slots first.
        const { phaseOf } = load('../../skills/storyboard/references/action-exchanges.js');
        const rank = (card) => phaseOf(owner, card) ? 0 : changes.has(card) ? 1 : 2;
        for (const card of [...middle].sort((a, b) => rank(a) - rank(b))) {
            const shotId = String(card.id);
            const start = timeline.images.find(pin => pin.shotId === shotId && pin.role === 'start' && !pin.reference);
            const file = start?.path ?? (typeof card.referenceImage === 'string' ? realpathSync(path.resolve(dir, card.referenceImage)) : undefined);
            if (!file)
                throw new Error('shot_image_required: ' + shotId);
            if (shotGuides.get(shotId)?.some(id => references.get(id)?.imagePath === file || guidePictures.some(ref => ref.id === id && ref.imagePath === file)))
                continue;
            const existing = [...guidePictures, ...references.values()].find(ref => ref.imagePath === file);
            if (existing) {
                shotGuides.set(shotId, [...shotGuides.get(shotId) ?? [], existing.id]);
                continue;
            }
            if (free <= 0)
                continue;
            const ids = new Set([...references.keys(), ...cast.keys(), ...guidePictures.map(ref => ref.id)]);
            const base = shotId.slice(0, 48) + '-composition';
            let id = base;
            for (let n = 2; ids.has(id); n++)
                id = base + '-' + n;
            guidePictures.push({ id, role: 'object', imagePath: file });
            shotGuides.set(shotId, [...shotGuides.get(shotId) ?? [], id]);
            free--;
        }
    }
    // Fill remaining untimed image slots from storyboard compositions after explicit cast,
    // voice, endpoint and continuity bindings. Keep the cues in each shot's authored order.
    const guideCues = new Map();
    const phaseNames = { opening: 'opening', speaker: 'speaker', angle: 'new angle',
        action_start: 'initial movement', reaction: 'reaction', result: 'result', continuity: 'next pose' };
    if (direction.actionGuides && (!continuous || cards.length !== 1))
        throw new Error('action_guides_scope: actionGuides requires a single continuous shot on a shotVideoVersion 2 board.');
    const explicitGuides = direction.actionGuides
        ? shotComposition().resolveActionGuides(cards[0], direction.actionGuides) : null;
    const localPoses = !explicitGuides && !!(direction.actionKind || board.STORY?.actionPolicyVersion);
    // A camera mark defines the framing even if its acting moment is optional.
    const bindCamera = continuous && board.STORY?.actionPolicyVersion === 1;
    const orderedFrames = cards.flatMap((card, shotIndex) => {
        const frames = card.visual?.guideFrames ?? [];
        return frames.map((frame, index) => ({ ...frame, path: continuous && index === 0 ? card.referenceImage : frame.path, index, shotIndex, shotId: String(card.id) }));
    });
    const selectedGuides = new Map();
    const picturesByPath = new Map([...references.values(), ...guidePictures].map(pic => [pic.imagePath, '{' + pic.id + '.image}']));
    // A native narrator can already own the composition as a cast opening.
    // Reuse that binding even when it is outside the reference array.
    if (continuous)
        picturesByPath.set(first.imagePath, openingGuide);
    const frameFiles = new Map(orderedFrames.flatMap(frame => {
        if (!frame.path || !existsSync(path.resolve(dir, frame.path)))
            return [];
        return [[frame, realpathSync(path.resolve(dir, frame.path))]];
    }));
    const identities = load('../../skills/storyboard/references/guide-frames.js').pictureIdentities([...picturesByPath.keys(), ...frameFiles.values()]);
    const boundPictures = new Map([...picturesByPath].map(([file, label]) => [identities.get(file), label]));
    const slotCount = [...cast.values()].reduce((n, member) => n + member.images.length, 0) + references.size + guidePictures.length;
    const pictureCap = Math.min(H3_SCENE_PICTURES, direction.sourceVideoPath
        ? 12 - voices.size - 1 - (direction.motionReferencePaths?.length ?? 0) : H3_SCENE_PICTURES);
    let remaining = pictureCap - slotCount;
    const usedIds = new Set([...references.keys(), ...cast.keys(), ...shots.map(shot => shot.id), ...guidePictures.map(pic => pic.id)]);
    const rank = (tags) => tags.some(t => ['speaker', 'angle', 'action_start', 'reaction', 'result'].includes(t)) ? 0 : 1;
    const authoredFrames = orderedFrames.filter(frame => !(frame.derived && frame.cameraAnchor === 'end'));
    if (explicitGuides) {
        if (endpoints && explicitGuides.indices.length > 1)
            throw new Error('scene_endpoint_inputs: endpoint-only mode cannot carry non-opening actionGuides.');
        const { reviewStills } = load('../../skills/_shared/video-selection.js');
        const isPrevizStill = reviewStills(board, dir);
        for (const member of cast.values())
            for (const img of member.images) {
                if (isPrevizStill(img.imagePath, readImageMetadata(img.imagePath).sha256))
                    throw new Error('previz_local_only: ' + member.id + ' uses a Blender previz or proxy image; supply an approved character sheet.');
            }
        for (const ref of [...references.values(), ...guidePictures]) {
            if (isPrevizStill(ref.imagePath, readImageMetadata(ref.imagePath).sha256))
                throw new Error('previz_local_only: ' + ref.id + ' uses a Blender previz or proxy still; supply an approved production image.');
        }
        const pixelCache = new Map();
        const seenSelectedPixels = new Map();
        const seenSelectedIdentities = new Map();
        for (const idx of explicitGuides.indices) {
            const frame = authoredFrames[idx];
            const frameLabel = frame?.momentIds?.[0] ?? frame?.id ?? frame?.cameraAnchor ?? 'guide-' + (idx + 1);
            if (frame?.path && isPrevizStill(path.resolve(dir, frame.path)))
                throw new Error('previz_local_only: ' + cards[0].id + '/' + frameLabel + ' uses a Blender previz or proxy still; supply an approved production image.');
            const file = frame && frameFiles.get(frame);
            if (!frame || !file)
                throw new Error('moment_image_missing: ' + cards[0].id + '/' + frameLabel + ' is selected in actionGuides but its image file is missing.');
            const meta = readImageMetadata(file);
            if (isPrevizStill(file, meta.sha256))
                throw new Error('previz_local_only: ' + frame.shotId + '/' + frameLabel + ' uses a Blender previz or proxy still; supply an approved production image.');
            const identity = identities.get(file);
            const pixels = pixelCache.get(meta.sha256) ?? imagePixelHash(file);
            pixelCache.set(meta.sha256, pixels);
            const prior = seenSelectedIdentities.get(identity) ?? seenSelectedPixels.get(pixels);
            if (prior)
                throw new Error('action_picture_duplicate: ' + frame.shotId + '/' + frameLabel + ' duplicates ' + prior + '; give each selected action guide a distinct production still.');
            if (idx > 0 && boundPictures.has(identity))
                throw new Error('action_picture_duplicate: ' + frame.shotId + '/' + frameLabel + ' reuses an already bound reference picture; give each selected action guide a distinct production still.');
            seenSelectedIdentities.set(identity, frame.shotId + '/' + frameLabel);
            seenSelectedPixels.set(pixels, frame.shotId + '/' + frameLabel);
        }
        const extraRequested = explicitGuides.indices.length - 1;
        if (remaining < 0 || extraRequested > remaining)
            throw new Error('shot_capacity_exceeded: ' + cards[0].id + ' requests ' + explicitGuides.indices.length +
                ' actionGuides still(s) plus ' + (slotCount - 1) + ' cast/reference picture(s) (' + (slotCount - 1 + explicitGuides.indices.length) +
                ' total), exceeding H3\'s ' + pictureCap + '-picture limit.');
    }
    const candidates = explicitGuides
        ? explicitGuides.indices.map(i => authoredFrames[i])
        : [...orderedFrames].sort((a, b) => Number(!!(b.required || b.cameraAnchor)) - Number(!!(a.required || a.cameraAnchor)) || (continuous ? 0 : rank(a.triggers) - rank(b.triggers)) || a.index - b.index || a.shotIndex - b.shotIndex);
    for (const frame of candidates) {
        if (localPoses && !frame.triggers.includes('opening') && !(bindCamera && frame.cameraAnchor))
            continue;
        const file = frameFiles.get(frame);
        if (!file)
            continue;
        const existing = boundPictures.get(identities.get(file));
        if (existing) {
            selectedGuides.set(frame, existing);
            continue;
        }
        if (endpoints || remaining <= 0) {
            if (explicitGuides || continuous && (frame.required || frame.cameraAnchor))
                throw new Error('shot_capacity_exceeded: ' + frame.shotId + ' needs ' +
                    (frame.momentIds?.[0] ?? frame.cameraAnchor) + ' but this request has no free image input. Review optional references.');
            continue;
        }
        const base = frame.shotId + '-guide-' + (frame.index + 1);
        let id = base;
        for (let suffix = 2; usedIds.has(id); suffix++)
            id = base + '-' + suffix;
        usedIds.add(id);
        guidePictures.push({ id, role: 'object', imagePath: file });
        const label = '{' + id + '.image}';
        picturesByPath.set(file, label);
        boundPictures.set(identities.get(file), label);
        selectedGuides.set(frame, label);
        remaining--;
    }
    for (const frame of orderedFrames) {
        const label = selectedGuides.get(frame);
        if (!label)
            continue;
        const phase = frame.triggers.map(t => phaseNames[t]).filter(Boolean).join('/');
        const cues = guideCues.get(frame.shotId) ?? [];
        cues.push(label + (phase ? ' (' + phase + ')' : ''));
        guideCues.set(frame.shotId, cues);
    }
    // Without the scene's continuity the sheet's outfit would win over the staged one. Name the first sent picture that
    // shows the person instead. Somebody no picture shows keeps the sheet's own sentence.
    const wardrobe = (words, id) => {
        if (!soloShot || !coverage.common.continuity)
            return words;
        const named = [unitVisual?.character, unitVisual?.bystanders].flat().map(person => typeof person === 'string' ? person : person?.id);
        const shown = orderedFrames.find(frame => selectedGuides.has(frame) &&
            (shotComposition().guideShowsActor(frame, id) || frame.visibleRegions?.some(region => region.actor === id) ||
                !frame.index && !frame.visibleSubjects && !frame.framing && !frame.visibleRegions && named.includes(id)));
        const picture = shown ? selectedGuides.get(shown) : !orderedFrames.length && named.includes(id) ? openingGuide : undefined;
        return picture ? words.replace(/(match|use) (?:the outfit unless the scene changes it|the scene wardrobe)\./i, '$1 the clothes in ' + picture + ' unless the action changes them.') : words;
    };
    const cameraNotes = coverage.shots.map((rows, index) => {
        const camera = rows.camera;
        if (!camera?.planned)
            return '';
        if (!camera.route)
            return cameraHold;
        if (localPoses && !bindCamera)
            return attributeWords('camera', camera);
        const anchors = orderedFrames.filter(frame => frame.shotIndex === index && frame.cameraAnchor && !(explicitGuides && frame.derived));
        // A micro truck or handheld breath has no second composition to name.
        if (!anchors.length && camera.route.amplitude === 'micro')
            return attributeWords('camera', camera);
        if (anchors.length < 2 || anchors[0].cameraAnchor !== 'start' || anchors.at(-1)?.cameraAnchor !== 'end' ||
            anchors.slice(1, -1).some(frame => frame.cameraAnchor !== 'via'))
            throw new Error('scene_camera_anchors: ' + cards[index].id + ' needs ordered start, optional via, and end pictures.');
        const layouts = continuous ? guideLayouts(cards[index]) : [];
        const pictures = anchors.map(frame => {
            const label = selectedGuides.get(frame);
            if (!label)
                throw new Error('scene_camera_anchor_unbound: ' + frame.shotId + ' ' + frame.cameraAnchor +
                    ' needs a picture slot. Keep the move together and split at a different setup if necessary.');
            // Acting guides carry their projection in orderedStates. A camera-only
            // waypoint has no performance sentence, so keep it with its own picture.
            const positions = !frame.momentIds?.length && layouts[frame.index];
            return frame.cameraAnchor + ' ' + label + (positions ? ' (' + positions + ')' : '');
        });
        return attributeWords('camera', camera) + ' One uninterrupted camera move: ' + pictures.join(', ') + '.';
    });
    // Describe each state under a single continuous camera cue. H3's pictures guide order without frame pins.
    const grouped = continuous && cards.length > 1;
    const guideFor = (card, index, speech) => orderedStates(card, id => {
        const frame = orderedFrames.find(row => row.shotIndex === index && row.momentIds?.includes(id));
        return frame && selectedGuides.get(frame);
    }, explicitGuides?.momentIds ?? localPoses, false, speech);
    const guideNotes = continuous ? cards.map((card, index) => guideFor(card, index)) : [...guideCues].map(([shotId, cues]) => 'Shot ' + (timeline.shotIds.indexOf(shotId) + 1) + ' follows these visual states in order: ' + cues.join(', ') + '.');
    const castVoices = [...cast.keys()].flatMap(id => voices.has(id) ? [voices.get(id)] : []);
    const guidance = castVoices.map((speaker, i) => {
        speaker.audioIndex = i + 1;
        const traits = speaker.description;
        if (traits && nonEnglishOutsideQuotes(traits))
            warnings.push(speaker.speaker + ': translate the authored voice description into English.');
        return '{' + speaker.speaker + '.voice} guides speaker ' + (i + 1) + ' for timbre and accent only.' +
            (traits && !nonEnglishOutsideQuotes(traits) ? ' ' + traits + '.' : '');
    });
    warnings.push(...sampleOverlapWarnings(castVoices, turns.flat()));
    const linePrompt = (line, card) => {
        const member = cast.get(line.speaker);
        const subject = endpoints?.speakerDescriptions?.[line.speaker] ?? '{' + line.speaker + '.' + member.images[0].role + '}';
        const acting = (continuous ? sceneTurnDirection : sceneVoiceDirection)(line.acting, line.tts);
        if (nativeEpisodeSpeech && (line.delivery === 'voiceover' || unseen.has(line.speaker) || continuous && line.delivery === 'off_screen')) {
            const delivery = line.voiceoverKind === 'inner_thought' ? 'Private inner voice, lips still' :
                line.delivery === 'voiceover' ? 'Narration over the picture, lips still' : 'Voice from outside the frame';
            return [acting, delivery + ' in the voice of {' + line.speaker + '.voice}: "' + line.tts + '"'].filter(Boolean).join('\n');
        }
        let visibility = '';
        if (line.delivery === 'off_screen')
            visibility = 'The speaker remains off screen. ';
        if (line.delivery === 'on_screen' && framesSpeakingFace(card, line.speaker))
            visibility = 'Keep the speaking face visible in this framing through the line. ';
        return (acting ? acting + '\n' : '') + visibility +
            subject + ' speaks in the voice of {' + line.speaker + '.voice}: "' + line.tts + '"';
    };
    const boardLanguage = board.STORY?.language;
    const localizedStory = boardLanguage && !/^en(?:[-_]|$)/i.test(boardLanguage);
    const actions = timeline.shots.map((shot, i) => {
        const notes = localizedStory ? sceneShotNotes(cards[i], true, true, true) : undefined;
        return notes ? [notes.action, ...notes.beats].filter(Boolean).join(' ') : shot.action;
    });
    const shotActions = [];
    const shotCues = timeline.shots.map((shot, i) => [actions[i], shot.closingState ?? '']);
    const bridge = additionalDirection(continuity.bridge, [...shotCues.flat(), continuity.opening, continuity.closing, ...continuity.groups.map(g => g.action)]);
    const musicCues = new Set();
    const mood = mixDirection(pacing?.brief ?? direction.emotion, musicCues);
    const brief = continuous && (actions.includes(mood) || continuity.groups.some(row => row.action === mood)) ? '' : mood;
    const sound = mixDirection(direction.sound, musicCues);
    const sharedBeats = [];
    // A middle shot's own composition picture is named in that shot unless the author already placed it;
    // the first and last shots already open on their scene compositions.
    const authored = [JSON.stringify(continuity), ...actions].join('\n');
    const placed = new Set();
    const outcomeUses = outcome ? referenceUses.get(outcome + '.image') ?? [] : [];
    if (outcome && outcomeUses.every(use => use.shotId === last.id))
        placed.add(outcome);
    const fullSceneCardsForLight = Array.isArray(board.SCENES)
        ? board.SCENES.filter(c => c.scene === cards[0]?.scene)
        : cards;
    const h3LightingLocks = cards.map((card) => {
        const resolved = lightingContract().resolveShotLighting(owner, fullSceneCardsForLight.length ? fullSceneCardsForLight : cards, String(card.id ?? ''));
        if (!resolved.structured)
            return '';
        const view = card.visual?.camera?.view;
        const size = String(card.shot?.size ?? '');
        const visibleFace = !['object', 'detail'].includes(view?.subjectType ?? '') && view?.mode !== 'rear' && !['els', 'ls'].includes(size);
        return lightingContract().compileVideoLightingLock(resolved, { hasCharacterSheets: cast.size > 0, visibleFace });
    });
    const hasStructuredH3Locks = h3LightingLocks.some(Boolean);
    let start = 0;
    const buildBeats = (includeLightingLocks) => {
        let cur = 0;
        const localSharedBeats = [];
        const localShotActions = [];
        const out = continuity.groups.map(group => {
            const groupStart = cur;
            const groupWords = additionalDirection(group.action, shotCues.slice(cur, group.throughCard).flat());
            const shared = group.throughCard > groupStart + 1;
            if (shared && groupWords)
                localSharedBeats.push(`Across shots ${groupStart + 1}–${group.throughCard}: ${groupWords}`);
            const rows = [];
            for (; cur < group.throughCard; cur++) {
                const shot = timeline.shots[cur];
                localShotActions.push({ shotId: shot.shotId, sourceAction: boardAction(cards[cur], shot.action), modelAction: actions[cur],
                    groupAction: group.action, usesGroupAction: !actions[cur] });
                const paragraph = [];
                if (timeline.shots.length > 1)
                    paragraph.push('[Shot ' + (cur + 1) + ']');
                // A shot call's opening is the opening state its own direction states below, so it is said once.
                if (cur === 0)
                    paragraph.push(extend
                        ? 'Continue seamlessly without a cut from the immediately preceding moment into ' + openingGuide + '.'
                        : 'Opening composition ' + openingGuide + '.', 
                    // A shot whose start image shows nobody's head (shot-video.js shotCallView) is a detail: the model is told to stay inside it.
                    facelessUnit ? 'Keep the framing of ' + openingGuide + ' for the whole shot: a close frame with no face in it, and nobody else enters it.' : '', shotUnit ? '' : cards.length === 1 ? continuity.opening : additionalDirection(continuity.opening, [actions[cur], groupWords]));
                else if (cur === cards.length - 1)
                    paragraph.push('Use ' + closingGuide + ' as the composition guide for this shot.');
                if (cur !== 0 && cur !== cards.length - 1)
                    for (const id of shotGuides.get(shot.shotId) ?? []) {
                        const label = '{' + id + '.image}';
                        if (direction.stagedAction || requireOpenings ? actions[cur].includes(label) : authored.includes(label) || placed.has(id))
                            continue;
                        const uses = referenceUses.get(id + '.image') ?? [];
                        if (uses.every(use => use.shotId === shot.shotId))
                            placed.add(id);
                        paragraph.push('Use ' + label + ' as the composition guide for this shot.', referenceUsesByShot(uses.filter(use => use.shotId === shot.shotId), timeline.shotIds));
                    }
                if (!shared && cur === groupStart)
                    paragraph.push(groupWords);
                // Ordinary board boundaries carry no cut time on ref2va. Keep an authored transition.
                if (shot.transitionCue || !['open', 'hard_cut'].includes(shot.transition))
                    paragraph.push(grouped ? 'Cue for this view: ' + shot.transitionCue : sceneTransitionWords(shot));
                // A detail framing describes the current camera. An "insert shot" in an action would direct another cut.
                const framing = continuous ? shot.framing.replace(', insert shot.', '.') : shot.framing;
                paragraph.push(shotDirectionWords({ ...shot, framing, action: actions[cur] }));
                if (includeLightingLocks && h3LightingLocks[cur])
                    paragraph.push(h3LightingLocks[cur]);
                const current = actionShots[cur], next = actionShots[cur + 1];
                const contact = !['noncontact', 'solo', 'sustained', 'ensemble', 'stillness'].includes(owner?.videoDirection?.actionKind ?? '');
                if (contact && current.phase === 'start' && next?.phase === 'change' && next.exchange === current.exchange)
                    paragraph.push('Show the motion up to the last instant before contact, then cut.');
                if (contact && current.phase === 'change')
                    paragraph.push('Carry the motion forward from contact into the immediate response.');
                const shotSound = mixDirection(shot.sound, musicCues, `Shot ${cur + 1} score: `);
                if (shotSound)
                    paragraph.push('Sound: ' + shotSound);
                paragraph.push(...turns[cur].map(line => linePrompt(line, cards[cur])));
                if (shot.closingState)
                    paragraph.push('End on ' + shot.closingState);
                if (cur === cards.length - 1) {
                    const covered = cur === 0 ? [shot.closingState ?? ''] : [...shotCues[cur], groupWords];
                    if (continuous)
                        covered.push(cards[cur].moments?.at(-1)?.visible ?? '');
                    const end = additionalDirection(continuity.closing, covered);
                    if (end)
                        paragraph.push('Closing state: ' + end);
                    if (outcome) {
                        paragraph.push('As the action resolves, match the resulting pose and positions in {' + outcome + '.image}.');
                        if (placed.has(outcome))
                            paragraph.push(referenceUsesByShot(outcomeUses, timeline.shotIds));
                    }
                }
                if (grouped) {
                    paragraph.push(guideNotes[cur]);
                    rows.push(completeShotDirection(cards[cur], paragraph.filter(Boolean).join('\n')));
                }
                else
                    rows.push(paragraph.filter(Boolean).join('\n'));
            }
            return rows.filter(Boolean).join('\n\n');
        });
        return { beats: out, sharedBeats: localSharedBeats, shotActions: localShotActions };
    };
    const builtWithLocks = buildBeats(true);
    start = cards.length;
    sharedBeats.push(...builtWithLocks.sharedBeats);
    shotActions.push(...builtWithLocks.shotActions);
    let beats = builtWithLocks.beats;
    const shotReferenceImages = [];
    for (const [index, card] of cards.entries()) {
        const shotId = timeline.shotIds[index];
        const start = timeline.images.find(pin => pin.shotId === shotId && pin.role === 'start');
        const openingPath = start?.path ?? (typeof card.referenceImage === 'string' ? realpathSync(path.resolve(dir, card.referenceImage)) : undefined)
            ?? shots.find(shot => shot.id === shotId)?.imagePath;
        if (openingPath) {
            const submitted = picturesByPath.has(openingPath) || [...cast.values()].some(member => member.images.some(image => image.imagePath === openingPath));
            const reason = shotGuides.has(shotId) ? 'This shot uses a different composition reference.' :
                direction.stagedAction && !endpoints ? 'All available picture slots are already assigned.' :
                    'The storyboard picture was not selected as a video composition reference.';
            shotReferenceImages.push({ shotId, path: openingPath, submitted, ...(submitted ? {} : { reason }) });
            if (direction.stagedAction && !submitted)
                warnings.push('shot_reference_omitted: ' + shotId + ' ' + reason);
        }
        for (const id of shotGuides.get(shotId) ?? []) {
            const guide = references.get(id) ?? guidePictures.find(ref => ref.id === id);
            if (openingPath && guide.imagePath !== openingPath && !(shotId === last.id && id === outcome))
                warnings.push('scene_composition_differs: ' + shotId + ' opens on ' + path.relative(dir, openingPath) +
                    ' but also sends ' + path.relative(dir, guide.imagePath) + ' as a composition guide. Compare both pictures before rendering.');
        }
        const visible = card.visual?.character;
        for (const person of Array.isArray(visible) ? visible : []) {
            if (typeof person === 'string' && !cast.has(person))
                warnings.push('scene_cast_unreferenced: ' + shotId + ' shows ' + person + ' without a named appearance reference. Inspect the shot guide for continuity.');
        }
        const source = shotActions[index].sourceAction;
        if (localizedStory && source && nonEnglishOutsideQuotes(source))
            warnings.push('scene_action_translation: ' + shotId + ' has a source action in the storyboard language. Compare its final action and visible result with viewingIntent.shots before rendering.');
    }
    const groupActionShots = shotActions.filter(row => row.usesGroupAction && row.sourceAction);
    if (groupActionShots.length)
        warnings.push('scene_group_action: ' + groupActionShots.map(row => row.shotId).join(', ') +
            ' use the English group action. Set shot_prompt.action for a distinct action on one of these shots.');
    const lines = turns.flat();
    const spoken = new Set(lines.map(line => line.tts));
    const directionWords = [brief, bridge, ...sceneRules, sound, ...sharedBeats, ...beats, ...guideNotes].filter(Boolean).join('\n');
    // Words a prop displays ride in quotation marks; the text policy then allows exactly those on that object.
    // A quoted piece of a spoken line is a timing cue, not writing.
    const keptRules = withheldRules.filter(rule => [...quotedSegments(rule)].some(quote => savedPrompt?.includes(quote[0].slice(1, -1))));
    const shownWords = hasVisualText([directionWords, ...keptRules].join('\n'), [...spoken]);
    for (const row of shotActions) {
        // Curly delimiters can precede a grammatical particle in the board language.
        const quotes = row.sourceAction.matchAll(/“([^”]+)”|‘([^’]+)’|「([^」]+)」|"([^"\n]+)"/gu);
        for (const match of quotes) {
            const words = match.slice(1).find(Boolean);
            if (!directionWords.includes(words) && !lines.some(line => line.tts.includes(words)))
                warnings.push('scene_quoted_words_omitted: ' + row.shotId + ' contains "' + words + '" only in the source action. If visible, quote the lettering in the shot direction.');
        }
    }
    // A take made entirely of holds has no camera move to follow.
    const heldShot = coverage.shots.every(row => row.camera?.planned && !row.camera.route);
    const compose = (rules) => [
        brief, direction.oneTake && 'One uninterrupted take.', videoTextPolicy(shownWords),
        direction.sourceVideoPath && (continuous
            ? 'Follow the movement and timing of <Video 1>. Use the storyboard pictures for the cast, setting and sequence.'
            : 'Edit <Video 1> using its movement and timing. Follow the storyboard pictures for the cast, setting and sequence.'),
        ...(direction.motionReferencePaths ?? []).map((_, i) => '<Video ' + (i + 2) + '> guides camera movement and timing.'),
        bridge && 'Spatial continuity: ' + bridge,
        ...rules,
        sound && 'Environmental sound: ' + sound,
        ...[...referenceUses].filter(([key]) => !bound.has(key.split('.')[0]) && !placed.has(key.split('.')[0])).map(([key, uses]) => {
            const ref = references.get(key.split('.')[0]);
            const label = '{' + key + '}';
            const introduction = ref ? label + ' provides the ' + ref.role + ' reference for ' + ref.id + '.' : label;
            return introduction + ' ' + wardrobe(referenceUsesByShot(uses, timeline.shotIds), key.split('.')[0]);
        }),
        !continuous && (heldShot ? 'Play the described actions in order.' : 'Follow the described camera movement and actions in order.'),
        cards.length > 1 && (cameraNotes.some(Boolean) ? 'Change views at the numbered shot boundaries. Play the guides within each setup continuously.' : 'Choose when to change views from the action, dialogue and reactions.'),
        ...guidance, ...(castVoices.length ? ['Speak only the written dialogue once. Let each line finish naturally. Keep each voice across changes in emotion.'] : []),
        ...sharedBeats, ...beats, ...(grouped ? [] : guideNotes),
        handleFrames && 'After the final line and action, keep filming the closing picture in motion without further speech. Stay in this setting through the last frame.',
        owner?.exitTransition?.transition.startsWith('dip') && 'Hold the closing view at its normal exposure through the last frame.',
        ...(backgroundMusic ? [
            ...(musicCues.size ? musicCues : ['Include audible instrumental background music suited to the scene.']),
            castVoices.length ? 'Keep dialogue and location sounds clear.' : 'Keep location sounds clear.',
        ] : ['No background music. Preserve the sounds made within the scene.']),
    ].filter(Boolean).join('\n');
    // Preserve authored blocking and speech while refreshing the board's generated directions.
    const composedPrompt = withoutShotClocks(compose(sceneRules), [...spoken]);
    // The router adds these exact bindings after camera composition. A pasted
    // request needs them rebuilt from the current cast, outside the action order.
    if (continuous && !grouped && actionSlice(owner, String(cards[0].id)) && savedPrompt) {
        const suffix = turns[0].map(line => '\n"' + line.tts.trim() + '"').join('');
        if (!savedPrompt.endsWith(suffix))
            throw Error('action_projection_drift: native script changed');
        const card = cards[0];
        const { lead, embedded } = actionTurns(owner, card, turns[0], line => linePrompt(line, cards[0]));
        lead.unshift(savedPrompt.slice(0, savedPrompt.length - suffix.length));
        if (embedded.size) {
            guideNotes[0] = guideFor(card, 0, embedded);
            lead.push(guideNotes[0]);
        }
        savedPrompt = lead.join('\n');
    }
    const template = continuous ? savedPrompt?.replaceAll(videoTextPolicy(!shownWords), videoTextPolicy(shownWords)).replace(/^(?:Shot 1 appearance: [\w.-]+ \(\{[\w.-]+\.image\}\)\.\r?\n)+/, '') : savedPrompt;
    const normalizedPrompt = template === undefined ? undefined : promptSpans(template, [...spoken]).map(({ text, quoted }) => quoted ? text : text
        .replace(/\{(s\d+)\.image\}/g, (label, id) => shotLabels.get(id) ?? label)
        .replace(/\{([\w-]+)\.(face|front|back|image)\}/g, (label, id, role) => {
        const pictures = cast.get(id)?.images;
        return pictures?.some(pic => pic.role === 'sheet') && !pictures.some(pic => pic.role === role) ? '{' + id + '.sheet}' : label;
    })).join('');
    const stored = normalizedPrompt === undefined ? undefined : withoutShotClocks(normalizedPrompt, [...spoken]);
    // A shout outside a long action paragraph can land before the approach or
    // after the fall. Accept the exact native turn at its authored beat boundary.
    // Keep the ordinary paragraph and every existing request unchanged by default.
    if (continuous && !grouped && stored?.includes(guideHeading) && !stored.includes(guideNotes[0])) {
        const card = cards[0];
        const beats = owner?.pictureBeats;
        const speech = new Map();
        for (const line of turns[0]) {
            const key = line.scenarioLine;
            if (!key || line.delivery !== 'on_screen')
                continue;
            const targets = card.moments?.filter(m => beats?.some(b => b.key === m.beatKey && b.scenarioEvents?.includes(key)));
            if (targets?.length !== 1 || targets[0] === card.moments?.[0])
                continue;
            const id = targets[0].id;
            const words = withoutShotClocks(linePrompt(line, cards[0]), [...spoken]);
            speech.set(id, [speech.get(id), words].filter(Boolean).join('\n'));
        }
        const interleaved = guideFor(card, 0, speech);
        if (speech.size && stored.includes(interleaved))
            guideNotes[0] = interleaved;
    }
    if (stored !== undefined && stored !== normalizedPrompt)
        warnings.push('h3_prompt_clock_removed: the stored prompt stated a shot time, which H3 does not take. Remove it from videoDirection.prompt.');
    if (continuous && !grouped && stored)
        checkStoredGuides(stored, guideNotes[0], guideHeading, cameraNotes, orderedFrames.flatMap(frame => selectedGuides.get(frame) ?? []), [...spoken]);
    const policy = videoTextPolicy(shownWords);
    const music = backgroundMusic ? 'Include audible instrumental background music suited to the scene.' : 'No background music. Preserve the sounds made within the scene.';
    const added = stored === undefined ? [] : [
        ...(requireOpenings && cards.length === 1 && !stored.includes(openingGuide) ? [
            extend
                ? 'Continue seamlessly without a cut from the immediately preceding moment into ' + openingGuide + '.'
                : 'Opening composition ' + openingGuide + '.',
        ] : []),
        ...(stored.includes(policy) ? [] : [policy]),
        ...(stored.split('\n').some(line => line.trim() === music) ? [] : [music]),
    ];
    const backgrounds = cards.map(card => {
        const action = card.shot?.backgroundAction;
        if (action && action.mode !== 'absent' && typeof action.cue === 'string' && withoutShotClocks(action.cue) !== action.cue)
            throw new Error('background_action_time: ' + card.id + ' needs an untimed gesture. Anchor it to a visible event.');
        const line = backgroundLine(card);
        if (owner && action && action.mode !== 'absent') {
            const problem = cameraDirectionProblem(owner, card, action.cue);
            if (problem)
                throw new Error(problem);
        }
        return line;
    });
    const declaresText = cards.some(card => card.shot?.visibleText?.length);
    let draftRefusal;
    let scoped = clearBackgroundLines(stored ?? composedPrompt);
    if (heldShot)
        scoped = scoped.replace(/^Follow the described camera movement and actions in order\.\r?$/gm, 'Play the described actions in order.');
    if (grouped || cameraNotes.some(Boolean) || backgrounds.some(Boolean) || declaresText) {
        scoped = scoped.replace(/^([ \t]*)Shot (\d+):/gim, '$1[Shot $2]');
        const headings = [...scoped.matchAll(/^[ \t]*\[Shot (\d+)\]/gim)];
        if (stored && owner)
            try {
                assertCameraParagraphs(owner, cards.map(undeclared), scoped);
            }
            catch (error) {
                if (!declaresText)
                    throw error;
                draftRefusal = error;
            }
        if ((cards.length > 1 || headings.length) && (headings.length !== cards.length || headings.some((m, i) => Number(m[1]) !== i + 1)))
            throw new Error('scene_camera_scope: use one numbered [Shot N] paragraph per setup so each camera and background cue stays with its shot.');
        if (grouped && stored && scoped.slice(0, headings[0].index).includes(guideHeading))
            throw new Error('moment_prompt_stale: keep each ordered guide in its numbered shot.');
        for (let i = cards.length - 1; i >= 0; i--) {
            const camera = cameraNotes[i], background = backgrounds[i];
            if (!camera && !background && !grouped)
                continue;
            const at = headings[i] ? headings[i].index + headings[i][0].length : 0;
            const end = headings[i + 1]?.index ?? scoped.length;
            let section = scoped.slice(at, end);
            if (grouped && stored) {
                checkStoredGuides(section, guideNotes[i], guideHeading, [camera], orderedFrames.flatMap(frame => frame.shotIndex === i ? selectedGuides.get(frame) ?? [] : []), [...spoken]);
                if (!section.includes(guideNotes[i]))
                    section = section.trimEnd() + '\n' + guideNotes[i];
            }
            const body = (camera ? refreshCameraBody(section, camera, [...spoken]) : section.trimStart()).trimEnd();
            const prefix = (headings[i] && camera ? ' ' : '') + camera;
            const separator = background ? (headings[i] || camera ? '\n' : '') + background + '\n' : ' ';
            const boundary = end < scoped.length ? '\n' : '';
            scoped = scoped.slice(0, at) + prefix + separator + body + boundary + scoped.slice(end);
        }
    }
    const sourceSound = load('../../skills/_shared/music-spotting.js').sourceMusicDirection(board, cards[0]?.scene);
    if (direction.stagedAction || actionShots.some(shot => shot.phase))
        warnings.push(...h3ActionCutWarnings(scoped, actionShots, [...spoken]));
    const nativePrompt = withOpeningSoundCues(stored === undefined ? scoped :
        [scoped, ...added, ...(grouped ? [] : guideNotes.filter(note => !stored.includes(note)))].join('\n'), cards);
    const directed = continuous && !grouped ? completeShotDirection(cards[0], nativePrompt) : nativePrompt;
    const pace = load('../../skills/storyboard/references/action-exchanges.js').actionLead({ ...owner, videoDirection: direction }, cards);
    let prompt = [directed, pace && !directed.includes(pace) ? pace : '', sourceSound].filter(Boolean).join('\n');
    // Respect H3's dynamic character cap: if adding structured lighting locks pushes a fresh prompt past the cap, drop them cleanly with a warning.
    if (stored === undefined && hasStructuredH3Locks) {
        const h3Cap = genaiScenePromptLimit('minimax-h3');
        if (prompt.length > h3Cap) {
            let trimmed = prompt;
            for (const lock of h3LightingLocks) {
                if (lock)
                    trimmed = trimmed.replace('\n' + lock, '').replace(lock + '\n', '').replace(lock, '');
            }
            if (trimmed.length < prompt.length) {
                prompt = trimmed;
                warnings.push('scene_lighting_dropped: H3 prompt cap (' + h3Cap + ' chars) exceeded; structured lighting lock omitted — shorten shot prose to restore it.');
            }
        }
    }
    if (!backgroundMusic)
        assertUnscoredPrompt(prompt, [...spoken]);
    if (explicitGuides) {
        const { proxyPrompt } = load('../../skills/_shared/video-selection.js');
        if (proxyPrompt(prompt))
            throw new Error('previz_local_only: remove the preview movie or proxy prompt binding before generating video');
        for (const idx of explicitGuides.indices) {
            const frame = authoredFrames[idx];
            const label = frame && selectedGuides.get(frame);
            const frameLabel = frame?.momentIds?.[0] ?? frame?.id ?? frame?.cameraAnchor ?? 'guide-' + (idx + 1);
            if (!label || !prompt.includes(label))
                throw new Error('moment_image_unbound: ' + cards[0].id + '/' + frameLabel + ' is selected in actionGuides but is missing from the compiled H3 prompt.');
        }
    }
    if (stored !== undefined) {
        // The shared video planner binds visible cast after each adapter has assigned its final media slots.
        for (const ref of references.values())
            if (!prompt.includes('{' + ref.id + '.'))
                warnings.push(`h3_picture_unnamed: ${ref.id} is sent as a reference that the stored prompt never names.`);
        const sections = cameraPromptSections(scoped, cards.length, false);
        const cameraValues = coverage.shots.map(rows => {
            const value = rows.camera?.value;
            return value?.startsWith('camera.') ? load('../../skills/storyboard/references/scene-direction.js').movement(value) ?? value : value;
        });
        // A shared movement can direct the whole take when each shot uses that setup.
        // A preamble summarizing several moves cannot attest which one happens in a given shot.
        const sameMove = cameraValues.every(value => value === cameraValues[0]);
        const sharedSections = sameMove ? cameraPromptSections(scoped, cards.length) : undefined;
        if (!sections && cameraValues.some(Boolean))
            warnings.push('h3_camera_scope_unconfirmed: use one numbered paragraph per shot to compare the stored camera directions with the board.');
        for (const [i, card] of cards.entries()) {
            const movement = cameraValues[i];
            if (!sections || !movement)
                continue;
            const local = sections[i];
            const shared = sharedSections?.[i];
            const localDrift = cameraDrift(local, movement);
            const useShared = !!shared && (localDrift === 'missing' || !sceneCameraMoves(local).length && localDrift === null);
            const paragraph = useShared ? shared : local;
            const drift = useShared ? cameraDrift(paragraph, movement) : localDrift;
            if (drift)
                warnings.push(`h3_camera_${drift}: ${String(card.id)} plans "${movement}", and its stored shot paragraph ${drift === 'missing' ? 'does not state it' : 'contradicts it'}.`);
            else if (cameraPathUnconfirmed(paragraph, card.visual?.camera ?? {}))
                warnings.push(`h3_camera_path_unconfirmed: ${String(card.id)} names the move. Compare its target, path and landing with the saved paragraph; the planned landmarks or travel direction could not be confirmed.`);
        }
        // A later part inherits the full scene policy; only compare that policy against a complete scene.
        const routeNote = owner?.part ? direction.camera : coverage.common.cameraPolicy?.value ?? direction.camera;
        if (routeNote)
            for (const movement of sceneCameraMoves(routeNote)) {
                const policyPresent = cameraDrift(stored.replace(/\{[\w.-]+\}/g, ' '), movement) === null;
                if (!policyPresent && !cameraValues.includes(movement))
                    warnings.push(`h3_camera_route_unconfirmed: the scene camera direction calls for "${movement}". Check where this movement appears in the saved take.`);
            }
    }
    // Compare edited turns with the independently composed script. H3 accepts
    // authored blocking, but an author's prompt cannot authorize a new speaker.
    const expected = continuous ? lines.map(line => ({
        ...line, voiceLabel: '{' + line.speaker + '.voice}',
        actingCue: stored ? withoutShotClocks(sceneTurnDirection(line.acting, line.tts), [...spoken]).trim() : undefined
    })) : lines.map(line => ({ ...line, inlineCue: stored ? withoutShotClocks(sceneVoiceDirection(line.acting, line.tts)).trim() : undefined }));
    const approvals = [continuous ? composedPrompt : prompt];
    // A prompt saved before 2026-12-25 was approved with the scene's sentences in it.
    if (continuous && keptRules.length)
        approvals.push(withoutShotClocks(compose([...sceneRules, ...withheldRules]), [...spoken]));
    let refusal;
    if (!approvals.some(approved => {
        try {
            assertSceneDialogue(prompt, expected, [...cast.keys()].map(speaker => ({ speaker, name: speaker })), approved, true, continuous, true);
            return true;
        }
        catch (error) {
            refusal ??= error;
            return false;
        }
    }))
        throw refusal;
    const foreign = nonEnglishOutsideQuotes(prompt, lines.map(line => line.tts));
    if (foreign)
        throw new Error(`video_prompt_language: "${foreign}" sits outside quotation marks. Write the video prompt in English; only dialogue, inside quotes, uses the video's language.`);
    if (shots.some(shot => shot.strength !== undefined && shot.strength !== 1))
        throw new Error('H3 untimed picture references take no strength.');
    const ids = new Set([...references.keys(), ...cast.keys(), ...shots.map(shot => shot.id)]);
    let id = 'duration';
    for (let i = 1; ids.has(id); i++)
        id = 'duration-' + i;
    const transport = [{ id, frames: renderFrames }];
    // Allocate scarce slots to required pictures first. Deliver all selected
    // pictures in performance order, keeping unrelated references in their slots.
    const orderedReferences = [...references.values(), ...guidePictures];
    if (continuous) {
        const byLabel = new Map(orderedReferences.map(pic => ['{' + pic.id + '.image}', pic]));
        const chosen = new Set(orderedFrames.map(frame => selectedGuides.get(frame))
            .filter((key) => !!key && key.endsWith('.image}')));
        const ordered = [...chosen].map(key => {
            const ref = byLabel.get(key);
            if (!ref)
                throw new Error('moment_image_unbound: the final reference list lost ' + key);
            return ref;
        });
        let next = 0;
        for (const [i, ref] of orderedReferences.entries())
            if (chosen.has('{' + ref.id + '.image}'))
                orderedReferences[i] = ordered[next++];
    }
    if (extend) {
        const soundObj = cards[0]?.sound;
        if (soundObj?.openingSound?.atSeconds !== undefined) {
            warnings.push('extend_opening_sound_clock: openingSound.atSeconds runs on the untrimmed extend segment clock (starting ~0.92 s earlier over the 22-frame overlap); inspect timing in the render.');
        }
        if (extend.parentCard) {
            const parentLight = lightingContract().resolveShotLighting(owner, fullSceneCardsForLight.length ? fullSceneCardsForLight : cards, String(extend.parentCard.id ?? ''));
            const currLight = lightingContract().resolveShotLighting(owner, fullSceneCardsForLight.length ? fullSceneCardsForLight : cards, String(cards[0]?.id ?? ''));
            if (currLight.structured && JSON.stringify(currLight.spec) !== JSON.stringify(parentLight.spec)) {
                warnings.push('extend_lighting_override: this extended shot declares different lighting from its parent shot ' + String(extend.parentCard.id ?? '') + '; extend_544 inherits the parent clip\'s trailing light.');
            }
        }
    }
    // The gateway interprets braces as reference labels, even inside speech.
    // Only the transport needs doubled braces. Keep the editable template literal.
    const transportPrompt = continuous ? promptSpans(prompt, [...spoken]).map(span => span.quoted ? span.text.replace(/[{}]/g, brace => brace + brace) : span.text).join('') : prompt;
    const args = genaiSceneSchema.parse({ ...options, model: 'minimax-h3', prompt: transportPrompt, cast: [...cast.values()], references: orderedReferences, shots: transport, fps: timeline.fps,
        ...(extend ? { extendReceiptPath: extend.receiptPath } : {}),
        ...(direction.sourceVideoPath ? { sourceVideoPath: realpathSync(path.resolve(dir, direction.sourceVideoPath)) } : {}),
        ...(direction.motionReferencePaths ? { motionReferencePaths: direction.motionReferencePaths.map(file => realpathSync(path.resolve(dir, file))) } : {}) });
    const labels = sceneLabels(args), modelPrompt = resolveScenePrompt(args.prompt, labels);
    const payoff = scenePayoff(board, timeline.shotIds);
    const viewingIntent = { opening: withoutShotClocks(continuity.opening), bridge: withoutShotClocks(continuity.bridge), closing: withoutShotClocks(continuity.closing),
        closingGuide: outcome ? 'untimed_closing_reference' : first === last ? 'text_only' : 'untimed_last_shot_composition',
        ...(outcome ? { closingReference: { id: outcome, label: labels[outcome + '.image'] } } : {}),
        ...(payoff ? { payoff } : {}), shots: shotActions.map(row => ({ ...row,
            modelAction: resolveScenePrompt(withoutShotClocks(row.modelAction), labels), groupAction: resolveScenePrompt(withoutShotClocks(row.groupAction), labels) })) };
    const orderedShots = timeline.shots.map(({ startFrame, endFrame, ...shot }, i) => ({ ...shot,
        action: withoutShotClocks(actions[i]), framing: withoutShotClocks(shot.framing),
        ...(shot.transitionCue ? { transitionCue: withoutShotClocks(shot.transitionCue) } : {}),
        ...(shot.closingState ? { closingState: withoutShotClocks(shot.closingState) } : {}),
        ...(shot.blocking ? { blocking: withoutShotClocks(shot.blocking) } : {}),
        ...(shot.sound ? { sound: withoutShotClocks(shot.sound) } : {}),
        ...(shot.openingPositions ? { openingPositions: shot.openingPositions.map(mark => ({ ...mark, position: withoutShotClocks(mark.position) })) } : {}),
        ...(shot.dialogue ? { dialogue: shot.dialogue.map(turn => turn.direction ? { ...turn, direction: withoutShotClocks(turn.direction) } : turn) } : {}) }));
    const scene = { timing: 'scene', fps: timeline.fps, frameCount: args.shots[0].frames, shotIds: timeline.shotIds, shotReferenceImages, shots: orderedShots,
        cuts: timeline.cuts.map(({ frame, ...cut }, i) => ({ ...cut, ...(cut.transitionCue ? { transitionCue: orderedShots[i + 1].transitionCue } : {}) })),
        images: timeline.images.map(({ frame, ...image }) => image) };
    return { draftRefusal, args, template: prompt, timeline: scene, modelPrompt, labels, inputs, warnings, viewingIntent, voiceContinuity: castVoices.length ? continuityRecord('reference_voice', castVoices, [...new Set(warnings)], { turns }) : undefined };
}
