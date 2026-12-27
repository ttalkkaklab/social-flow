import { SceneEditGrammar } from './scene-edit-grammar.js';
import { actionQuotation, checkDeliveryCue, nativeVoiceLabel, onScreenInscription, quotedSegments } from './prompt-language.js';
import { formatReferenceLabel } from './scene-prompt-profile.js';
const transitions = {
    on_cue: 'change view on the following cue', hard_cut: 'cut directly', dissolve: 'dissolve to the next view', fade: 'fade to the next view',
    whip_pan: 'whip-pan into the next view', foreground_wipe: 'cut to the next view while the foreground fills the frame',
    dip: 'dip to black before the next view', 'dip:white': 'dip to white before the next view',
    jcut: 'bring in sound from the next shot before cutting to its picture',
    iris: 'reveal the next view through a circular iris', blur: 'blur into the next view', zoom: 'zoom into the next view',
};
const transitionDirections = { l2r: 'left to right', r2l: 'right to left', u2d: 'top to bottom', d2u: 'bottom to top' };
const numberedHeadings = (stage) => [...stage.matchAll(/^Shot (\d+):[ \t]*(\[\d+[–-]\d+s\])?[ \t]*/gmu)];
const stageText = (prompt, lines) => promptSpans(prompt, lines).map(span => span.quoted ? '\u0000' : span.text).join('');
export function sceneTransitionWords(shot, prefix = '') {
    if (shot.transition === 'open')
        return '';
    const [kind, side] = shot.transition.split(':');
    const direction = transitionDirections[side];
    const directional = direction && (kind === 'whip' || kind === 'push') &&
        `${kind === 'whip' ? 'whip-pan' : 'push the frame'} ${direction} into the next view`;
    const cut = transitions[shot.transition] ?? (directional || shot.transition.replaceAll('_', ' '));
    const sentence = prefix ? prefix + cut : cut[0].toUpperCase() + cut.slice(1);
    return sentence + '.' + (shot.transitionCue ? ' ' + shot.transitionCue.replace(/[.!?]+$/, '') + '.' : '');
}
// A wording edit must still cut between speakers. Match the directions the writers
// emit as whole stage sentences, outside quotes, so spoken words cannot supply a cut.
const cutSentences = new Set([...Object.values(transitions), 'hard cut to the next camera setup',
    ...Object.values(transitionDirections).flatMap(side => ['whip-pan ', 'push the frame '].map(move => move + side + ' into the next view'))]);
function hasShotBoundary(stage, numbered) {
    if (numbered && numberedHeadings(stage).length)
        return true;
    return stage.split(/(?:[.!?](?=\s|$)|\n)\s*/u).some(sentence => {
        const cue = sentence.trim().replace(/^Shot \d+:\s*/u, '').replace(/^\[[\d.]+[–-][\d.]+s\]\s*/u, '')
            .replace(/^(?:Then |At [\d.]+ seconds, )/iu, '').toLowerCase();
        return cutSentences.has(cue);
    });
}
// Only stage directions after the last cut can direct this speaker. The
// caller passes the interval since the preceding spoken quote.
export function checkInlineDelivery(before, cue, turn) {
    const stage = stageText(before);
    const at = stage.lastIndexOf(cue);
    const after = stage.slice(at + cue.length);
    if (at < 0 || hasShotBoundary(after, true) || /^\[Shot \d+\]/mu.test(after))
        throw new Error('scene_dialogue_direction: restore the delivery in the same shot before turn ' + turn);
}
/** A saved prompt owns its wording. Surface a storyboard cue the author should check after an override. */
export function sceneTransitionWarnings(cuts, authoredPrompt, lines) {
    if (authoredPrompt === undefined)
        return [];
    const sentences = (value) => value.split(/(?:[.!?](?=\s|$)|\n)\s*/u)
        .map(part => part.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^(?:then |at [\d.]+ seconds, )/, ''))
        .filter(Boolean);
    const stage = stageText(authoredPrompt, lines);
    const headings = numberedHeadings(stage);
    const numbered = headings.length === cuts.length + 1 && headings.every((match, i) => !i || Number(match[1]) > Number(headings[i - 1][1]));
    const shotRows = stage.split('\n').flatMap(row => [...row.matchAll(/\bFollow \{([^{}.]+)\.image\}/gu)]
        .map(match => ({ id: match[1], row })));
    const unnumbered = headings.length || shotRows.length ? [] : sentences(stage);
    let next = 0;
    return cuts.flatMap((cut, i) => {
        if (cut.transition === 'hard_cut' && !cut.transitionCue)
            return [];
        const words = sceneTransitionWords(cut);
        const expected = sentences(words);
        const heading = headings[i + 1];
        const h3Rows = shotRows.filter(row => row.id === cut.to);
        const scoped = numbered || shotRows.length > 0;
        const parts = numbered ? sentences(stage.slice(heading.index + heading[0].length, headings[i + 2]?.index))
            : h3Rows.length === 1 ? sentences(h3Rows[0].row) : unnumbered;
        const at = parts.findIndex((_, index) => index >= (scoped ? 0 : next) &&
            expected.every((sentence, offset) => sentence === parts[index + offset]));
        if (at >= 0) {
            next = at + expected.length;
            return [];
        }
        return [`scene_transition_cue_unconfirmed: ${cut.to} (${cut.transition}) uses an authored prompt. Verify that it describes this storyboard direction: ${words}`];
    });
}
// The numbered label of a storyboard shot. Where the planner numbers shots, an author may keep, drop or renumber it.
const shotLabel = /^Shot \d+:\s*/u;
function shotHeading(shot, options, number) {
    const transition = shot.transition.replaceAll('_', ' ');
    if (!options.modelFacing)
        return `${shot.shotId} [${shot.startFrame}–${shot.endFrame - 1}] ${transition}.` +
            (shot.transitionCue ? ' ' + shot.transitionCue : '');
    if (options.writer === 'seedance' && number)
        return [`Shot ${number}:`, sceneTransitionWords(shot)].filter(Boolean).join(' ');
    if (options.writer === 'fastH3' && shot.transition === 'hard_cut' && !shot.transitionCue)
        return 'Hard cut to the next camera setup.';
    if (options.writer === 'hostedH3' && shot.transition === 'hard_cut' && !shot.transitionCue)
        return 'Cut to the next view.';
    return sceneTransitionWords(shot, 'Then ');
}
function deliveryDirection(lines) {
    const physical = lines.filter(line => line.delivery !== 'voiceover');
    if (!physical.length)
        return 'No foreground dialogue.';
    if (physical.every(line => line.delivery === 'off_screen'))
        return 'The voice stays off screen. Visible mouths stay closed.';
    if (physical.some(line => line.delivery === 'off_screen'))
        return 'Only on-screen speakers mouth their own lines. Visible mouths stay still for off-screen voices.';
    return 'Only the named on-screen speaker mouths each line. Listeners stay quiet.';
}
/** Place an authored camera setup, the people in it and their action in the same beat. */
export function shotDirectionWords(shot, positions = shot.openingPositions ?? [], shared = new Set()) {
    const opening = positions.map(person => person.character + ': ' + person.position.replace(/[.!?]+$/, '') + '.').join(' ');
    return [opening && 'At the start of this shot, ' + opening, shot.phase, shot.framing, shot.blocking, shot.action]
        .filter(value => value && !shared.has(value)).join(' ');
}
/** Render the same ordered shots for the storyboard and the selected provider. Frame ends are exclusive. */
export function sceneTimelineWords(timeline, scene, options = {}) {
    const { boundTurns, describeDelivery, modelFacing } = options;
    const timing = (frame) => modelFacing ? `At ${Number((frame / timeline.fps).toFixed(3))} seconds` : `Frame ${frame}`;
    const wholeTake = new Set(timeline.shots.length === 1 ? [scene.camera, scene.action, scene.emotion] : []);
    const rows = [];
    if (!modelFacing)
        rows.push(`Scene at ${timeline.fps} fps. Frame numbers start at zero.`);
    let turnIndex = 0;
    for (const [index, shot] of timeline.shots.entries()) {
        const images = timeline.images.filter(image => image.shotId === shot.shotId);
        const cues = images.filter(image => image.cue).map(image => `${timing(image.frame)}: ${image.cue}`);
        const guides = images.flatMap(image => image.reference?.scope === 'shot_guide' ? [image.reference.purpose] : []);
        const lines = shot.dialogue ?? [];
        const spoken = [];
        for (const line of lines) {
            if (boundTurns)
                spoken.push(boundTurns[turnIndex++]);
            else if (options.includeDialogue !== false && line.delivery !== 'voiceover') {
                spoken.push([line.frame !== undefined && timing(line.frame) + ':', line.direction,
                    `${line.speaker} (${line.delivery}): "${line.text}"`].filter(Boolean).join(' '));
            }
        }
        const positions = (shot.openingPositions || []).filter(person => index !== 0 ||
            !scene.openingPositions?.some(initial => initial.character === person.character && initial.position === person.position));
        rows.push([
            shotHeading(shot, options, timeline.shots.length > 1 ? index + 1 : undefined),
            shotDirectionWords(shot, positions, wholeTake),
            ...cues, ...guides, shot.sound && shot.sound !== scene.sound && 'Sound: ' + shot.sound,
            describeDelivery && deliveryDirection(lines), ...spoken,
            shot.closingState && 'End on ' + shot.closingState,
        ].filter(Boolean).join(' '));
    }
    if (timeline.audio) {
        rows.push(modelFacing && options.writer === 'recorded'
            ? 'Follow the supplied recording from the opening. Time visible speech and reactions to its words and pauses.'
            : modelFacing ? 'Play one continuous soundtrack from the opening.' : 'Play one continuous scene track from frame 0.');
        for (const cue of timeline.audio.cues)
            rows.push(`${timing(cue.frame)}: ${cue.action}`);
    }
    return rows.filter(Boolean).join('\n');
}
const TOKEN = /\{[^{}\n]*\}/g;
const NAME = /^\{([\p{L}\p{N}_-]+)\.([\p{L}\p{N}_-]+)\}$/u;
const EMAIL_SPAN = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A label is its whole number: "Image 1" is not read inside "Image 10", "Image 1.5", "@Image1abc" or "a_@Image1.com". */
const labelPattern = (label) => new RegExp('(?<![\\p{L}\\p{N}_@])' + escaped(label) + '(?![\\p{L}\\p{N}_]|\\.\\d)', 'gu');
/** Replace or scan unquoted prose while keeping complete email addresses untouched. */
function mapNonEmailSpans(text, fn) {
    let out = '', at = 0;
    for (const match of text.matchAll(EMAIL_SPAN)) {
        if (match.index > at)
            out += fn(text.slice(at, match.index));
        out += match[0];
        at = match.index + match[0].length;
    }
    return out + (at < text.length ? fn(text.slice(at)) : '');
}
/** Shared literal-reference detector covering spaced dialects, Muse's @Image1/@Audio1/@Video1, and Kling's @Element1/@Voice1/@image_1. */
export const LITERAL_REFERENCE_TOKEN = /(?<![\p{L}\p{N}_@])(?:<(?:Picture|Audio|Video) \d+>|(?:reference )?(?:Image|Audio|Video) \d+|@(?:Element|Image|Audio|Video|Voice) ?\d+|@image_[12])(?![\p{L}\p{N}_]|\.\d)/giu;
/** The text outside and inside quotation marks, in order. */
export const promptSpans = (text, lines) => {
    const parts = [];
    let at = 0;
    for (const quote of quotedSegments(text, lines)) {
        parts.push({ text: text.slice(at, quote.index), quoted: false }, { text: quote[0], quoted: true });
        at = quote.index + quote[0].length;
    }
    return [...parts, { text: text.slice(at), quoted: false }];
};
// Older direction can put a cut clock in prose as well as in a motion beat.
// Preserve quoted dialogue and lettering, including numbers a viewer must hear or see.
const timeValue = String.raw `(?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen)`;
// A bare "80s" is a decade and "[9:16]" is a picture aspect. H3 takes are under 15 seconds.
const shotSeconds = String.raw `(?:${timeValue}\s*(?:seconds?|secs?)|${timeValue}\s+s|1?\d(?:\.\d+)?s)\b`;
const shotSecondRange = String.raw `${timeValue}\s*(?:seconds?|secs?|s)?\s*(?:[-–—]|to)\s*${shotSeconds}`;
const minuteSecondCode = String.raw `0\d?:[0-5]\d(?:\.\d+)?`;
const bracketedCode = String.raw `\[\s*${minuteSecondCode}(?:\s*[-–—]\s*${minuteSecondCode})?\s*\]`;
const shotTimeOffset = String.raw `(?:${shotSecondRange}|${shotSeconds}|${bracketedCode}|${minuteSecondCode}\b|(?:the )?${timeValue}[- ]second mark\b|frame \d+\b)`;
const shotClock = new RegExp(String.raw `\b(?:at|by|for|over|within|after|from)\s+(?:about\s+)?${shotTimeOffset}(?:\s+into (?:this|the) (?:shot|scene|take))?|\[\s*${shotSecondRange}\s*\]|\b${shotSecondRange}|${bracketedCode}`, 'gi');
export function withoutShotClocks(direction, lines = []) {
    return promptSpans(direction, lines).map(({ text, quoted }) => {
        if (quoted)
            return text;
        const words = text.replace(shotClock, '');
        if (words === text)
            return text;
        return words.replace(/(^|[.!?][ \t]+)[ \t]*[:,][ \t]*/gm, '$1').replace(/[ \t]+([,.!?;:])/g, '$1').replace(/[ \t]{2,}/g, ' ');
    }).join('');
}
const loneBrace = (text) => /[{}]/.test(text.replace(TOKEN, ''));
const word = (text) => text.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '');
/** Name every numbered input of the final request. `unlabeled` lists pictures a prompt cannot point at. */
export function scenePromptSlots(style, images = [], voices = [], media = []) {
    const slots = [], unlabeled = new Set();
    const owned = new Map();
    for (const image of images) {
        // Only the reference list is numbered in a prompt. A start, end or timed frame has no label.
        if (image.number === undefined) {
            if (image.shotId && (image.guide || !image.owner))
                unlabeled.add(word(image.shotId) + '.image');
            continue;
        }
        const label = formatReferenceLabel(style, 'image', image.number);
        if (image.owner)
            owned.set(image.owner, [...owned.get(image.owner) ?? [], { role: word(image.role ?? '') || 'image', label, id: image.id }]);
        else
            slots.push({ key: word((image.guide ? image.shotId : undefined) ?? image.id ?? 'reference' + image.number) + '.image', label });
    }
    for (const [owner, rows] of owned) {
        for (const row of rows) {
            const repeated = rows.some(other => other !== row && other.role === row.role);
            const role = repeated && row.id ? row.role + '-' + word(row.id) : row.role;
            slots.push({ key: word(owner) + '.' + role, label: row.label });
        }
        // The short name is unambiguous only for a single picture, and it never takes the name of a shot's own picture.
        if (rows.length === 1 && rows[0].role !== 'image' && !unlabeled.has(word(owner) + '.image'))
            slots.push({ key: word(owner) + '.image', label: rows[0].label });
    }
    for (const voice of voices) {
        if (voice.elementIndex)
            slots.push({ key: word(voice.speaker) + '.element', label: formatReferenceLabel(style, 'element', voice.elementIndex) });
        if (voice.voiceIndex)
            slots.push({ key: word(voice.speaker) + '.voice', label: formatReferenceLabel(style, 'voice', voice.voiceIndex) });
        else if (voice.audioIndex)
            slots.push({ key: word(voice.speaker) + '.voice', label: formatReferenceLabel(style, 'audio', voice.audioIndex) });
    }
    for (const item of media)
        slots.push({ key: word(item.name) + '.' + item.role,
            label: formatReferenceLabel(style, item.role === 'motion' ? 'video' : 'audio', item.index) });
    const keys = new Map();
    const ambiguous = new Set();
    for (const { key, label } of slots) {
        if (keys.has(key) && keys.get(key) !== label)
            ambiguous.add(key);
        keys.set(key, label);
    }
    return { slots: [...keys].filter(([key]) => NAME.test('{' + key + '}') && !ambiguous.has(key)).map(([key, label]) => ({ key, label })),
        ambiguous: [...ambiguous], unlabeled: [...unlabeled].filter(key => !keys.has(key)) };
}
/**
 * Fill the names of an authored prompt with the numbers of the submitted request. Problems are reported; no
 * sentence is reworded or shortened. `composed` is the planner's own prompt for the same request: a line, a
 * sentence or a brace it carries is the board's text, which calibrates what is reported and what is left alone.
 */
export function resolveScenePrompt(template, { slots, unlabeled, ambiguous }, checks = {}) {
    const labels = new Map(slots.map(slot => [slot.key, slot.label]));
    // A label can have two names; the first is the one a report offers.
    const named = new Map();
    for (const slot of slots)
        if (!named.has(slot.label))
            named.set(slot.label, slot.key);
    const issues = [], reported = new Set();
    const report = (level, code, detail) => {
        if (!reported.has(code + detail)) {
            reported.add(code + detail);
            issues.push({ level, code, detail });
        }
    };
    const board = new Set(checks.composed?.match(TOKEN) ?? []);
    const body = promptSpans(template, checks.lines).map(span => {
        // A number inside a spoken line is speech. Outside one it is a reference typed by hand.
        if (!span.quoted) {
            mapNonEmailSpans(span.text, segment => {
                for (const match of segment.matchAll(LITERAL_REFERENCE_TOKEN)) {
                    const label = match[0], key = named.get(label);
                    if (!key)
                        report('error', 'reference_unknown', label + ' does not identify a named input in this request');
                    else
                        report(checks.strictReferences ? 'error' : 'warning', 'label_literal', label + ' depends on input order; use {' + key + '}');
                }
                return segment;
            });
        }
        return span.text.replace(TOKEN, token => {
            const name = NAME.exec(token), key = name ? name[1] + '.' + name[2] : '';
            // A saved board may name a panel that now travels inside its owner's sheet.
            const label = labels.get(key) ?? (!span.quoted && name && ['face', 'front', 'back', 'image'].includes(name[2])
                ? labels.get(name[1] + '.sheet') : undefined);
            // Braces the board itself uses stay as written: always inside a spoken line, elsewhere unless they spell a submitted reference.
            if (board.has(token) && (span.quoted || !label))
                return token;
            if (label)
                return label;
            if (ambiguous.includes(key))
                report('error', 'placeholder_ambiguous', token + ' matches multiple inputs; give the assets distinct names');
            else if (unlabeled.includes(key))
                report('error', 'placeholder_unlabeled', `${token} is sent as a timed frame, which this model's prompt cannot name`);
            else if (name)
                report('error', 'placeholder_unresolved', `${token} names no submitted reference; available: ${slots.map(slot => '{' + slot.key + '}').join(' ') || 'none'}`);
            else
                report('error', 'placeholder_unresolved', `${token} is not a reference name; braces are kept for {id.role}, {id.image} and {id.voice}`);
            return token;
        });
    }).join('');
    if (loneBrace(template) && !loneBrace(checks.composed ?? ''))
        report('error', 'placeholder_unresolved', 'a brace stands without its pair; braces are kept for {id.role}, {id.image} and {id.voice}');
    // A fixed header the adapter states ahead of the prompt is part of what the model reads and what the limit counts.
    const header = checks.header ?? '';
    const prompt = body.startsWith(header) ? body : header + body;
    for (const [label, key] of named) {
        let found = false;
        for (const span of promptSpans(prompt, checks.lines)) {
            if (span.quoted)
                continue;
            mapNonEmailSpans(span.text, segment => { if (labelPattern(label).test(segment))
                found = true; return segment; });
        }
        if (!found)
            report('warning', 'reference_unmentioned', `{${key}} is submitted and the prompt never names it`);
    }
    for (const line of checks.lines ?? [])
        if (!prompt.includes(line))
            report('warning', 'line_missing', `the prompt does not carry the authored line "${line}"`);
    for (const sentence of checks.sentences ?? [])
        if (!prompt.includes(sentence.text))
            report('warning', sentence.code, `the prompt leaves out "${sentence.text}"`);
    const length = [...prompt].length;
    if (checks.limit !== undefined && length > checks.limit)
        report('error', 'prompt_too_long', `${length} characters${header && prompt !== body ? ' with the ' + [...header].length + '-character opening header' : ''}; this model takes ${checks.limit}`);
    // The adapter's own schema counts UTF-16 units, which is more than the characters when some sit outside the basic plane.
    else if (checks.schemaLimit !== undefined && prompt.length > checks.schemaLimit)
        report('error', 'prompt_too_long', `${prompt.length} UTF-16 units; this adapter takes ${checks.schemaLimit}`);
    return { prompt, body, issues };
}
/** A quoted part of an approved line can cue a gesture. Other quotes identify visible lettering. */
export function hasVisualText(direction, spoken) {
    return [...quotedSegments(direction, spoken)].some(quote => onScreenInscription(direction.slice(0, quote.index)) ||
        !spoken.some(words => words.includes(quote[0].slice(1, -1))));
}
/** The submitted prompt with its numbers turned back into names: the editable storyboard prompt. */
export function scenePromptTemplate(prompt, { slots }, header = '', lines) {
    const names = new Map();
    // A character's single picture has two names; the role name is the one that stays valid when a second picture is added.
    for (const slot of slots)
        if (!names.has(slot.label))
            names.set(slot.label, slot.key);
    const headed = Boolean(header) && prompt.startsWith(header);
    const longestFirst = [...names].sort((a, b) => b[0].length - a[0].length);
    // A spoken line keeps its words, so a number inside quotation marks is never turned into a name.
    const promptTemplate = promptSpans(headed ? prompt.slice(header.length) : prompt, lines).map(span => span.quoted ? span.text
        : mapNonEmailSpans(span.text, segment => longestFirst.reduce((text, [label, key]) => text.replace(labelPattern(label), '{' + key + '}'), segment))).join('');
    return { promptTemplate, ...(headed ? { promptHeader: header } : {}) };
}
/** Check the ordered script before rendering the provider's numbered references. */
export function assertSceneDialogue(template, expected, cast, composed, nativeDialogue = true, storyboardDirections = false, modelPacedTurns = false) {
    const script = expected.flatMap(line => line.tts ? [line.tts] : []);
    const splitSentences = (text) => text.trimEnd().replace(/([:—–=])\s*\n\s*/gu, '$1 ').split(/(?:[.!?](?=\s|$)|\n)\s*/u);
    const original = promptSpans(composed, script);
    const headings = numberedHeadings(stageText(composed, script));
    const numbered = headings.length > 0;
    const labels = numberedHeadings(stageText(template, script));
    const orderedShotLabels = labels.length === headings.length && labels.every((label, i) => label[1] === headings[i][1]);
    const range = /^\[\d+–\d+s\]/u;
    const approvedRanges = new Set(headings.flatMap(match => match[2] ? [match[2]] : []));
    if (approvedRanges.size) {
        const authored = numberedHeadings(stageText(template, script));
        const ordered = authored.length === headings.length && authored.every((match, i) => !i || Number(match[1]) > Number(authored[i - 1][1]));
        let prior = -1;
        for (const [i, match] of authored.entries()) {
            if (!match[2])
                continue;
            const corresponding = ordered ? i : headings.findIndex(heading => heading[1] === match[1]);
            if (corresponding <= prior || match[2] !== headings[corresponding]?.[2])
                throw new Error('scene_direction_unverified: ' + match[0].trim() + ' changes the approved time range of this shot');
            prior = corresponding;
        }
    }
    const unlabel = (text) => {
        const trimmed = text.trim();
        if (!numbered || !shotLabel.test(trimmed))
            return trimmed;
        const body = trimmed.replace(shotLabel, '');
        const timing = body.match(range)?.[0];
        return timing && approvedRanges.has(timing) ? body.slice(timing.length).trimStart() : body;
    };
    const approvedDirections = new Set(original.filter(span => !span.quoted)
        .flatMap(span => splitSentences(span.text)).map(unlabel));
    // FastH3 embeds the direction in a subject binding. An author can also
    // put those exact words on a separate line before the same turn.
    for (const { inlineCue } of expected) {
        if (inlineCue)
            for (const sentence of splitSentences(inlineCue))
                approvedDirections.add(sentence.trim());
    }
    // A draft written before shots were numbered keeps the sentence the planner then wrote between them.
    if (numbered)
        approvedDirections.add('Then cut directly');
    const attributions = [];
    const visualQuotes = [];
    for (const [i, span] of original.entries()) {
        if (!span.quoted)
            continue;
        const words = span.text.slice(1, -1);
        const lead = unlabel(splitSentences(original[i - 1]?.text ?? '').at(-1) ?? '');
        const voice = expected[attributions.length]?.voiceLabel;
        const spoken = voice ? nativeVoiceLabel(lead) === voice : !onScreenInscription(lead) && !actionQuotation(lead);
        if (nativeDialogue && words === script[attributions.length] && spoken)
            attributions.push(lead);
        else
            visualQuotes.push({ words, lead });
    }
    const grammar = new SceneEditGrammar(cast);
    let index = 0, currentShot = 0;
    let clause = '', wrappedClause = '', betweenTurns = '';
    const parts = promptSpans(template, script);
    for (const [partIndex, span] of parts.entries()) {
        if (!span.quoted) {
            betweenTurns += span.text;
            const heading = numberedHeadings(span.text).at(-1);
            if (heading)
                currentShot = Number(heading[1]);
            const sentences = splitSentences(span.text);
            wrappedClause = unlabel(span.text.trimEnd().split(/[.!?](?=\s|$)/u).at(-1) ?? '');
            clause = parts[partIndex + 1]?.quoted ? unlabel(sentences.pop() ?? '') : '';
            for (const sentence of sentences) {
                const text = unlabel(sentence);
                if (!text || approvedDirections.has(text) || storyboardDirections)
                    continue;
                grammar.checkStageDirection(text, nativeDialogue);
            }
            continue;
        }
        const words = span.text.slice(1, -1);
        const visual = visualQuotes.findIndex(quote => quote.words === words && quote.lead === clause.trim());
        if (visual >= 0) {
            visualQuotes.splice(visual, 1);
            betweenTurns += span.text;
            continue;
        }
        if (!nativeDialogue) {
            if (cast.length)
                throw new Error('scene_dialogue_mismatch: preserve quoted material and its attribution from the storyboard');
            continue;
        }
        const line = expected[index++];
        if (!line || line.tts !== words)
            throw new Error('scene_dialogue_mismatch: keep exactly the approved spoken lines in scene order');
        if (line.shotNumber !== undefined && currentShot !== line.shotNumber)
            throw new Error('scene_dialogue_shot: keep each spoken line in its approved shot ' + line.shotNumber);
        // Narration and inner thoughts carry a delivery cue as well as a voice.
        // A physical attribution with the right name would change the performance.
        if (line.speaker && clause.trim() !== attributions[index - 1] &&
            (line.voiceLabel || line.delivery === 'voiceover' || !grammar.ownsTurn(clause, line.speaker, line.delivery) &&
                (wrappedClause === clause.trim() || !grammar.ownsTurn(wrappedClause, line.speaker, line.delivery))))
            throw new Error('scene_dialogue_speaker: introduce the quote directly with its approved speaker. Put complex blocking in a preceding sentence');
        // The same character can speak more than once. Check the cue for this
        // turn, so a direction for a previous speaker cannot satisfy this line.
        if (line.actingCue)
            checkDeliveryCue(betweenTurns, line.actingCue, index, line.speaker);
        if (line.inlineCue)
            checkInlineDelivery(betweenTurns, line.inlineCue, index);
        const previous = expected[index - 2];
        if (!modelPacedTurns && previous?.speaker && line.speaker && previous.speaker !== line.speaker &&
            !hasShotBoundary(betweenTurns, numbered && orderedShotLabels))
            throw new Error('shot_multiple_speakers: keep a shot boundary between different speakers in the scene prompt');
        betweenTurns = '';
    }
    if (nativeDialogue && index !== expected.length)
        throw new Error('scene_dialogue_mismatch: preserve each approved spoken line verbatim in quotes');
}
