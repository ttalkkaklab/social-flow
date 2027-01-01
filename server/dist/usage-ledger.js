import { SEEDANCE_MODEL_SPECS } from './seedance-client.js';
import { gptImageFamily } from './image-models.js';
import { localVideoStrategy } from './local-video-models.js';
/**
 * Usage ledger — every generation call writes itself down, without anyone remembering to.
 *
 * ## The problem
 *
 * `.work/cost-tally.tsv` is the episode's cost record, and it is written by hand: after each
 * generation call the skill appends a line. That works right up until it doesn't — a session
 * ends mid-run, a regeneration gets batched and forgotten, a retry after a failure never gets
 * a line. The report then shows a total that is too small, and nothing in it says so.
 *
 * The server already knows. It made the call, it knows the model, the resolution and the
 * seconds asked for. So it writes an append-only event line at the moment of the call, and
 * the hand-written tally can be reconciled against it later
 * (`skills/autoproduce/references/events-to-tally.js`).
 *
 * ## Where it writes, and why not somewhere central
 *
 * The server has no idea where `data/` is — credentials come from `~/.config/social-flow` and
 * nothing else tells it about a repository. What it does get is `outputPath`, and for a
 * production call that path is inside the episode. So the episode directory is found by
 * walking up from `outputPath` looking for the one marker only an episode has:
 * `storyboard/scenes.js`. A call with no episode-scoped path writes nothing, which is right —
 * an intro sting or a branding image is not an episode cost.
 *
 * ## It never fails the call
 *
 * A generation call that already spent money must not fail because a log line couldn't be
 * written. Every path here swallows its errors and reports on stderr at most.
 *
 * The ledger line is JSON, one per line, appended with O_APPEND so several sessions writing
 * at once interleave whole lines instead of corrupting each other.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { DEFAULT_MLX_MUSIC_SECONDS, MLX_VIDEO_FPS } from './mlx-serve-client.js';
import { resolveVideoDuration } from './video-duration.js';
import { VEO_MODELS, veoPriceKey } from './veo-video.js';
import { ltxApiTier, ltxApiAudioSeconds } from './ltx-api-video.js';
import { MUSE_DEFAULT_MODEL, museModelSpec, musePriceKeys } from './muse-video.js';
import { WAN_DEFAULT_MODEL, wanModelSpec } from './wan-video.js';
import { KLING_DEFAULT_MODEL, KLING_VOICE_CREATE_PRICE_KEY, klingModelSpec } from './kling-video.js';
import { appendJsonlIdempotent } from './routing-files.js';
/**
 * The marker that says "this is an episode directory".
 *
 * Only an episode has `storyboard/scenes.js`. Channel assets, intro stings and branding runs
 * do not, so they fall out of the episode ledger rather than being filed against whichever
 * episode happens to be nearby.
 */
const EPISODE_MARKER = path.join('storyboard', 'scenes.js');
/** How far up from outputPath to look. `.work/broll/` is two levels; six is slack, not a limit. */
const MAX_WALK_UP = 6;
/**
 * The argument that says where a generation call's output landed.
 *
 * Every generation tool takes a directory in `outputPath` — except gpt_image_text2img and
 * gpt_image_img2img, which take a full file path in `savePath`. Reading only `outputPath` left
 * the free local images in the ledger and dropped every paid gpt-image call, so the two names
 * are resolved here rather than at the call site.
 */
export function episodePathArg(args) {
    for (const name of ['outputPath', 'savePath']) {
        const value = args[name];
        if (typeof value === 'string' && value)
            return value;
    }
    return undefined;
}
export function findEpisodeDir(outputPath) {
    if (!outputPath || typeof outputPath !== 'string')
        return null;
    let dir;
    try {
        dir = path.resolve(outputPath);
    }
    catch {
        return null;
    }
    for (let i = 0; i <= MAX_WALK_UP; i++) {
        try {
            if (existsSync(path.join(dir, EPISODE_MARKER)))
                return dir;
        }
        catch {
            return null;
        }
        const parent = path.dirname(dir);
        if (parent === dir)
            return null;
        dir = parent;
    }
    return null;
}
/**
 * Appends one event to `<episode>/.work/events.jsonl`.
 *
 * Returns the file written, or null when there was no episode to write to — callers use that
 * only for tests; a null is a normal outcome, not a failure.
 */
export function recordUsage(outputPath, event) {
    const episodeDir = findEpisodeDir(outputPath);
    if (!episodeDir)
        return null;
    const workDir = path.join(episodeDir, '.work');
    const file = path.join(workDir, 'events.jsonl');
    try {
        mkdirSync(workDir, { recursive: true });
        // O_APPEND — concurrent sessions interleave whole lines rather than overwriting.
        appendFileSync(file, JSON.stringify(event) + '\n', { encoding: 'utf8', flag: 'a' });
        return file;
    }
    catch (error) {
        // A ledger write must never take down a call that already cost money.
        console.error(`[social-flow] could not write the usage ledger (${file}): ` +
            (error instanceof Error ? error.message : String(error)));
        return null;
    }
}
/**
 * Appends one event to `<episode>/.work/events.jsonl` idempotently under `<work>/events.jsonl.lock`.
 * Concurrent completion + refresh or crash-recovery calls with the same `ledgerKey` write at most once.
 */
export function recordUsageIdempotent(outputPath, event) {
    const episodeDir = findEpisodeDir(outputPath);
    if (!episodeDir)
        return { written: false, file: null };
    const file = path.join(episodeDir, '.work', 'events.jsonl');
    try {
        return appendJsonlIdempotent(file, event);
    }
    catch (error) {
        console.error(`[social-flow] could not write the usage ledger (${file}): ` +
            (error instanceof Error ? error.message : String(error)));
        return { written: false, file: null };
    }
}
/* ── Tool call → price key ────────────────────────────────────────────────────
   This mapping exists nowhere else. prices.tsv holds the unit prices and knows nothing about
   tool arguments; the skills know the arguments but write the key by hand. What follows is the
   translation between them, and `server/test/usage-ledger.test.mjs` checks that every key it
   can emit is a real row in prices.tsv. */
/** Each supported model/resolution has a forecast row with and without input video. */
export const PRICED_VIDEO_KEYS = new Set(Object.entries(SEEDANCE_MODEL_SPECS).flatMap(([model, spec]) => {
    const family = model.replace('dreamina-seedance-', '').replace(/-\d{6}$/, '');
    return spec.resolutions.flatMap(res => [`seedance.${family}.${res}`, `seedance.${family}-video.${res}`]);
}));
const ELEVENLABS_KEY = { eleven_v4: 'tts.elevenlabs' };
const GEMINI_UNPRICED = 'unit price unconfirmed (? in prices.tsv) — cost-report.sh flags the line instead of counting it as $0';
/**
 * The ledger quantity, preferring what the vendor measured on this call over what the arguments
 * predict: ElevenLabs speech bills its `character-cost` header (÷ 1000 for the per-1,000 unit),
 * and a sound effect bills the WAV's measured seconds. With no measurement the argument-based
 * price stands, note included.
 */
export function meteredPrice(price, metered) {
    const measured = price.key === 'sfx.elevenlabs' ? metered?.durationSeconds
        : price.key?.startsWith('tts.elevenlabs') && typeof metered?.characterCost === 'number' ? metered.characterCost / 1000 : undefined;
    return typeof measured === 'number' && Number.isFinite(measured) ? { key: price.key, quantity: measured } : price;
}
/** Whole seconds of a local media file via ffprobe — null when ffprobe or the file is missing. */
function probeSeconds(file) {
    try {
        const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], {
            encoding: 'utf8', timeout: 15_000, stdio: ['ignore', 'pipe', 'ignore'],
        });
        const seconds = Number.parseFloat(out.trim());
        return Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) / 1000 : null;
    }
    catch {
        return null;
    }
}
const num = (v, fallback) => typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const str = (v, fallback) => (typeof v === 'string' && v ? v : fallback);
/**
 * Works out the price key and the billed amount from the call's own arguments.
 *
 * Two tools deliberately come back with a null key. ElevenLabs bills a metered character
 * count that sits below the raw text length and only arrives in a response header, and Lyria
 * RealTime has no published unit price at all. Guessing either one would put a number in the
 * ledger that looks measured and isn't — the event still gets written, with a note saying why.
 */
export function priceOf(tool, args = {}) {
    if (args.requiredSeconds !== undefined) {
        try {
            args = resolveVideoDuration(tool, args).args;
        }
        catch (error) {
            return { key: null, quantity: null, note: 'Invalid duration plan: ' + String(error) };
        }
    }
    if (tool === 'tts_local_voxcpm2')
        return { key: 'tts.voxcpm2-local', quantity: str(args.text, '').length / 1000, note: 'Local MLX inference' };
    if (tool === 'tts_astra_genai')
        return { key: 'tts.astra-genai', quantity: null, note: 'Gateway speech pricing unverified' };
    if (['astra_genai_catalog', 'astra_genai_jobs', 'astra_genai_desktop_status'].includes(tool))
        return { key: null, quantity: null };
    if (tool.startsWith('astra_genai_')) {
        const image = ['astra_genai_text2img', 'astra_genai_edit', 'astra_genai_image_generate', 'astra_genai_image_edit'].includes(tool);
        const isH3 = tool === 'astra_genai_reference' || args.model === 'minimax-h3';
        const h3Seconds = !image && isH3 && !Array.isArray(args.shots) ? (() => {
            const wanted = typeof args.numFrames === 'number' ? args.numFrames
                : typeof args.duration === 'number' ? Math.floor(args.duration * 24 + 0.5) : 124;
            const snapped = Math.min(345, Math.max(124, 5 + 17 * Math.ceil(Math.max(0, wanted - 5) / 17)));
            return Number((snapped / 24).toFixed(3));
        })() : null;
        // Requested output seconds (MSR/H3: frames at rate); audio-to-video runs as long as its audio, unknown here.
        const seconds = image ? null : h3Seconds !== null ? h3Seconds
            : typeof args.duration === 'number' ? args.duration : tool === 'astra_genai_msr' ? num(args.numFrames, 121) / num(args.frameRate, 24) : null;
        return { key: image ? 'image.astra-genai' : 'video.astra-genai', quantity: seconds, note: 'Gateway pricing unverified; managed reservation is authoritative, not a measured bill' };
    }
    // Hosted vendors (vendor-video.ts): one per-second row per model and resolution.
    if (tool.startsWith('gemini_omni_'))
        return { key: 'omni.1.2-flash.' + str(args.resolution, '720p'), quantity: num(args.durationSeconds, tool === 'gemini_omni_extend' ? 8 : 10), note: 'Gemini video output only' };
    if (tool.startsWith('gemini_image_'))
        return { key: ['image', str(args.model, 'gemini-nano-banana-3'), str(args.imageSize, '1K')].join('.'), quantity: 1, note: 'Gemini image output only' };
    if (['veo_text2video', 'veo_img2video', 'veo_reference', 'veo_extend'].includes(tool)) {
        const key = veoPriceKey(str(args.model, VEO_MODELS[0]), str(args.resolution, '720p'), args.generateAudio !== false);
        return { key, quantity: tool === 'veo_extend' ? 7 : num(args.durationSeconds, 8), note: 'Google Cloud generated seconds' };
    }
    if (tool.startsWith('ltx_desktop_')) {
        const seconds = tool === 'ltx_desktop_audio2video' ? probeSeconds(str(args.audioPath, '')) : num(args.durationSeconds, 2);
        return { key: 'video.ltx-desktop-local', quantity: seconds };
    }
    if (tool.startsWith('ltx_api_')) {
        const model = str(args.model, 'ltx-2-5-pro'), tier = ltxApiTier(str(args.resolution, '1920x1080'));
        if (!tier)
            return { key: null, quantity: null, note: 'unlisted LTX API resolution' };
        if (tool !== 'ltx_api_audio2video')
            return { key: `ltx-api.${model}.${tier}`, quantity: num(args.durationSeconds, 6) };
        try {
            return { key: `ltx-api.${model}.${tier}`, quantity: ltxApiAudioSeconds(str(args.audioPath, '')), note: 'billed on input audio seconds' };
        }
        catch {
            return { key: `ltx-api.${model}.${tier}`, quantity: null, note: 'audio length unreadable' };
        }
    }
    if (tool.startsWith('minimax_'))
        return { key: `minimax.${str(args.model, 'MiniMax-H3').toLowerCase()}.${str(args.resolution, '768P').toLowerCase()}`, quantity: num(args.durationSeconds, 5),
            note: 'output seconds; input images past the free allowance are reserved separately' };
    if (tool.startsWith('heygen_'))
        return { key: `heygen.${tool === 'heygen_reference' ? 'reference' : 'image'}.${str(args.resolution, '768p')}`, quantity: num(args.durationSeconds, 5) };
    if (tool.startsWith('muse_')) {
        const model = str(args.model, MUSE_DEFAULT_MODEL);
        try {
            const spec = museModelSpec(model);
            const keys = musePriceKeys(model);
            const outSeconds = tool === 'muse_audio2video' && args.durationSeconds === undefined
                ? (() => { const s = probeSeconds(str(args.audioPath, '')); return s === null ? null : Math.max(spec.durationRange[0], Math.ceil(s)); })()
                : num(args.durationSeconds, spec.defaultDurationSeconds);
            if (outSeconds === null)
                return { key: keys.output, quantity: null, note: 'audio length unreadable' };
            const videos = [
                ...(Array.isArray(args.referenceVideoPaths) ? args.referenceVideoPaths : []),
                ...(typeof args.sourceVideoPath === 'string' ? [args.sourceVideoPath] : []),
            ].filter((v) => typeof v === 'string');
            if (!videos.length && typeof args.previousVideoId !== 'string') {
                return { key: keys.output, quantity: outSeconds, note: 'Meta Muse output seconds' };
            }
            if (typeof args.previousVideoId === 'string') {
                return { key: keys.output, quantity: outSeconds, note: 'Meta Muse output seconds; remote previousVideoId input billed separately on settlement' };
            }
            let inputSeconds = 0;
            for (const file of videos) {
                const s = probeSeconds(file);
                if (s === null)
                    return { key: keys.output, quantity: outSeconds, note: 'Meta Muse output seconds; input video duration unreadable' };
                inputSeconds += s;
            }
            return { key: keys.output, quantity: +(outSeconds + inputSeconds).toFixed(6), note: `Meta Muse ${outSeconds}s output + ${inputSeconds.toFixed(2)}s input video (same $0.08/s rate)` };
        }
        catch {
            return { key: null, quantity: null, note: `unmapped muse model: ${model}` };
        }
    }
    if (tool === 'kling_voice_register') {
        return { key: KLING_VOICE_CREATE_PRICE_KEY, quantity: 1, note: 'Kling voice creation via fal.ai ($0 on cache hit)' };
    }
    if (tool.startsWith('wan_')) {
        const model = str(args.model, WAN_DEFAULT_MODEL);
        try {
            const spec = wanModelSpec(model);
            const resolution = str(args.resolution, spec.defaultResolution);
            const pair = spec.priceKeys[resolution];
            if (!pair)
                return { key: null, quantity: null, note: `unmapped wan resolution: ${model} ${resolution}` };
            const outSeconds = tool === 'wan_edit'
                ? probeSeconds(str(args.sourceVideoPath, ''))
                : num(args.durationSeconds, spec.defaultDurationSeconds);
            if (outSeconds === null)
                return { key: pair.output, quantity: null, note: 'source video length unreadable' };
            const videos = [
                ...(typeof args.sourceVideoPath === 'string' ? [args.sourceVideoPath] : []),
                ...(Array.isArray(args.referenceVideoPaths) ? args.referenceVideoPaths : []),
            ].filter((v) => typeof v === 'string');
            if (!videos.length)
                return { key: pair.output, quantity: outSeconds, note: 'HappyWan output seconds' };
            let inputSeconds = 0;
            for (const file of videos) {
                const s = probeSeconds(file);
                if (s === null)
                    return { key: pair.output, quantity: outSeconds, note: 'HappyWan output seconds; input video duration unreadable' };
                inputSeconds += s;
            }
            return { key: pair.output, quantity: +(outSeconds + inputSeconds).toFixed(6), note: `HappyWan ${outSeconds}s output + ${inputSeconds.toFixed(2)}s input video` };
        }
        catch {
            return { key: null, quantity: null, note: `unmapped wan model: ${model}` };
        }
    }
    if (tool.startsWith('kling_')) {
        const defaultModel = tool === 'kling_draft_upgrade' ? 'kling-4.5-preview' : KLING_DEFAULT_MODEL;
        const model = str(args.model, defaultModel);
        try {
            const spec = klingModelSpec(model);
            if (tool === 'kling_draft_upgrade') {
                const secs = typeof args.durationSeconds === 'number' && Number.isFinite(args.durationSeconds) ? args.durationSeconds : null;
                return { key: spec.draftUpgradePriceKey ?? null, quantity: secs, note: 'Kling 4.5 draft-to-video 1080p upgrade' };
            }
            const resolution = str(args.resolution, spec.defaultResolution);
            const tier = spec.priceKeys[resolution];
            if (!tier)
                return { key: null, quantity: null, note: `unmapped kling resolution: ${model} ${resolution}` };
            const multi = Array.isArray(args.multiPrompt) ? args.multiPrompt : null;
            const outSeconds = multi?.length
                ? multi.reduce((sum, s) => sum + num(s?.duration, 5), 0)
                : num(args.durationSeconds, spec.defaultDurationSeconds);
            const videos = [
                ...(Array.isArray(args.referenceVideoPaths) ? args.referenceVideoPaths : []),
                ...(Array.isArray(args.elements) ? args.elements.map(e => e?.videoPath) : []),
            ].filter((v) => typeof v === 'string');
            if (tool === 'kling_reference' && videos.length > 0 && tier.r2v) {
                let inputSeconds = 0;
                for (const file of videos) {
                    const s = probeSeconds(file);
                    if (s === null)
                        return { key: tier.r2v, quantity: Math.max(2 * outSeconds, outSeconds), note: 'Kling R2V billed seconds (input duration unreadable)' };
                    inputSeconds += s;
                }
                return { key: tier.r2v, quantity: +Math.max(outSeconds + inputSeconds, 2 * outSeconds).toFixed(6), note: 'Kling video-input R2V billed seconds' };
            }
            return { key: tier.base, quantity: outSeconds, note: args.hdr === true ? 'Kling output seconds (HDR surcharge settled separately)' : 'Kling output seconds' };
        }
        catch {
            return { key: null, quantity: null, note: `unmapped kling model: ${model}` };
        }
    }
    if (tool.startsWith('seedance_')) {
        const model = str(args.model, 'dreamina-seedance-2-0-260128');
        const resolution = str(args.resolution, '720p');
        const seconds = num(args.durationSeconds, 5);
        const base = model.replace('dreamina-seedance-', '').replace(/-\d{6}$/, '');
        if (!Object.hasOwn(SEEDANCE_MODEL_SPECS, model))
            return { key: null, quantity: seconds, note: `unmapped seedance model: ${model}` };
        const videos = [
            ...(Array.isArray(args.referenceVideoPaths) ? args.referenceVideoPaths : []),
            ...(Array.isArray(args.referenceVideoTaskIds) ? args.referenceVideoTaskIds : []),
            ...(Array.isArray(args.referenceVideoUrls) ? args.referenceVideoUrls : []),
        ].filter((v) => typeof v === 'string');
        const family = videos.length ? `${base}-video` : base;
        const key = `seedance.${family}.${resolution}`;
        if (!PRICED_VIDEO_KEYS.has(key))
            return { key: null, quantity: seconds, note: `no price row for ${key}` };
        if (seconds === -1)
            return { key, quantity: null, note: 'Adaptive output duration; settle using ModelArk completion tokens.' };
        if (!videos.length)
            return { key, quantity: seconds };
        // tokens = (input + output seconds) × w × h × fps / 1024 — the input clips count. Their
        // length is read off the files; a URL or a missing ffprobe falls back to one output length
        // per supplied clip until actual usage is known.
        let input = 0;
        const unread = [];
        for (const video of videos) {
            const probed = /^[a-z][a-z0-9+.-]*:/i.test(video) ? null : probeSeconds(video);
            if (probed === null)
                unread.push(video);
            input += probed ?? seconds;
        }
        return {
            key,
            quantity: seconds + input,
            note: `output ${seconds}s + reference video ${input}s${unread.length ? ` (${unread.length} clip(s) assumed ${seconds}s — not probed)` : ''}`,
        };
    }
    if (tool.startsWith('gpt_image_')) {
        // prices.tsv carries GPT Image 2 per-quality rows only. Another model or `auto` quality has
        // no flat price: a null key with a note, never a row billed as a different model.
        const family = gptImageFamily(str(args.model, 'gpt-image-2'));
        const quality = str(args.quality, 'auto');
        if (family !== 'gpt-image-2' || !['low', 'medium', 'high'].includes(quality))
            return { key: null, quantity: null, note: `No flat price for ${family} quality ${quality}; the provider usage receipt is authoritative` };
        return { key: `image.gpt-image-2.${quality}`, quantity: num(args.n, 1) };
    }
    if (tool === 'image_local_generate' || tool === 'ideogram_local_generate' || tool === 'ideogram_local_edit') {
        return { key: 'image.local', quantity: num(args.n, 1) };
    }
    if (tool === 'mlx_image_generate' || tool === 'mlx_image_edit') {
        return { key: 'image.mlx', quantity: 1 };
    }
    if (tool === 'tts_generate' || tool === 'tts_multi_speaker') {
        const model = str(args.model, 'gemini-2.5-flash-preview-tts');
        if (model === 'gemini-3.1-flash-tts-preview')
            return { key: 'tts.gemini-3.1-flash', quantity: charUnits(args), note: GEMINI_UNPRICED };
        const tier = model.includes('pro') ? 'pro' : 'flash';
        return { key: `tts.gemini-${tier}`, quantity: charUnits(args) };
    }
    if (tool === 'tts_gemini_38') {
        const lite = str(args.model, 'gemini-3.8-flash-tts') === 'gemini-3.8-flash-lite-tts';
        return { key: lite ? 'tts.gemini-3.8-flash-lite' : 'tts.gemini-3.8-flash', quantity: charUnits(args), note: GEMINI_UNPRICED };
    }
    if (tool === 'tts_voice_design')
        return { key: 'tts.gemini-voice-design', quantity: 1, note: GEMINI_UNPRICED };
    if (tool.startsWith('tts_elevenlabs_')) {
        const key = ELEVENLABS_KEY[str(args.model, 'eleven_v4')] ?? null;
        return {
            key,
            quantity: null,
            note: 'ElevenLabs bills the metered character-cost header, which sits below the raw text ' +
                `length (raw ${rawChars(args)} chars) — read the quantity off the response, not from here`,
        };
    }
    if (tool === 'sfx_elevenlabs_generate') {
        const seconds = args.durationSeconds;
        return {
            key: 'sfx.elevenlabs',
            quantity: typeof seconds === 'number' && Number.isFinite(seconds) ? seconds : null,
            note: typeof seconds === 'number'
                ? undefined
                : 'billed per second of generated audio and no durationSeconds was requested — read the measured duration off the response',
        };
    }
    // The clip model bills the same per song through either adapter.
    if (tool === 'music_generate_song' && args.model === 'lyria-3-clip-preview')
        return { key: 'music.lyria-clip', quantity: 1 };
    if (tool === 'music_generate_song')
        return { key: 'music.' + String(args.model || 'lyria-4'), quantity: 1 };
    if (tool === 'music_elevenlabs_generate')
        return { key: 'music.elevenlabs.' + String(args.modelId || 'music_v2_5'), quantity: 1, note: 'Price unconfirmed; reconcile provider billing' };
    if (tool === 'music_generate_clip')
        return { key: 'music.lyria-clip', quantity: 1 };
    if (tool === 'music_generate' || tool === 'music_generate_advanced') {
        return {
            key: 'music.lyria-realtime',
            quantity: num(args.durationSeconds, 30),
            note: 'unit price unconfirmed — the report excludes this item rather than counting it as 0',
        };
    }
    // A direct call that omits model runs on the V6 default, so it is priced as V6, not as the legacy rate.
    if (tool === 'suno_generate' && String(args.model ?? 'V6').startsWith('V6'))
        return { key: 'music.suno.' + String(args.model ?? 'V6'), quantity: 1, note: 'Current V6 price unconfirmed; do not reuse legacy V5 credit rates' };
    if (tool === 'suno_generate')
        return { key: 'music.suno-generate', quantity: 1 };
    if (tool === 'suno_generate_sound')
        return { key: 'music.suno-sound', quantity: 1 };
    if (tool === 'suno_generate_lyrics')
        return { key: 'music.suno-lyrics', quantity: 1 };
    if (tool === 'mlx_music_generate' || tool === 'music_stable_audio_generate') {
        return { key: 'music.mlx', quantity: num(args.durationSeconds, DEFAULT_MLX_MUSIC_SECONDS) };
    }
    if (['astra_text2video', 'astra_img2video', 'astra_keyframe_video', 'astra_audio2video'].includes(tool)) {
        return { key: 'video.astra', quantity: num(args.numFrames, 121) / num(args.frameRate, 24), note: 'Self-hosted; hardware and wall-clock costs excluded' };
    }
    if (localVideoStrategy(tool)) {
        const frames = num(args.numFrames, localVideoStrategy(tool).defaultFrames);
        return { key: 'video.mlx', quantity: Math.round((frames / MLX_VIDEO_FPS) * 1000) / 1000 };
    }
    if (tool === 'mlx_3d_generate') {
        return { key: '3d.mlx', quantity: 1 };
    }
    return { key: null, quantity: null };
}
/**
 * The raw character count of whatever text a speech call was given.
 *
 * The parameter name differs per tool and there is no shared shape: `text` on the single-voice
 * lanes, `script` on tts_multi_speaker, and an `inputs` array of `{text}` on the ElevenLabs
 * dialogue lane (`turns` on tts_gemini_38). Reading only `text` filed every multi-speaker call as 0 characters — a number
 * in the ledger that looks measured and says the call was free.
 */
function rawChars(args) {
    if (typeof args.text === 'string')
        return args.text.length;
    if (typeof args.input === 'string')
        return args.input.length;
    if (typeof args.script === 'string')
        return args.script.length;
    const turns = Array.isArray(args.inputs) ? args.inputs : Array.isArray(args.turns) ? args.turns : null;
    if (turns) {
        return turns.reduce((sum, t) => sum + (t && typeof t === 'object' && typeof t.text === 'string'
            ? (t.text).length
            : 0), 0);
    }
    return 0;
}
/** Speech is priced per 1,000 characters — the unit, not the count (cost-tally.md §Quantity). */
function charUnits(args) {
    return Math.round((rawChars(args) / 1000) * 1000) / 1000;
}
/** True for the tools whose calls belong in an episode's cost ledger. */
export function isBillableTool(tool) {
    // This wrapper records each synthesis and review itself, including rejected takes.
    if (['tts_local_voxcpm2', 'tts_astra_genai', 'tts_route', 'tts_generate_checked', 'character_voice_audition', 'tts_review_acting'].includes(tool))
        return false;
    if (['tts_catalog', 'tts_plan', 'tts_execute', 'tts_status'].includes(tool))
        return false;
    if (['music_catalog', 'music_plan', 'music_execute', 'music_status'].includes(tool))
        return false;
    // Catalogue reads cost nothing and belong in no ledger.
    if (tool === 'tts_list_voices' || tool === 'tts_elevenlabs_voices' || tool === 'music_list_options')
        return false;
    return ((tool.startsWith('astra_genai_') && !['astra_genai_video_status', 'astra_genai_catalog', 'astra_genai_jobs', 'astra_genai_desktop_status'].includes(tool)) ||
        tool.startsWith('seedance_') ||
        /^(gemini_image|gemini_omni|veo|ltx_api|ltx_desktop|minimax|heygen|muse|wan|kling)_/.test(tool) ||
        tool.startsWith('gpt_image_') ||
        tool.startsWith('tts_') ||
        tool.startsWith('sfx_') ||
        tool.startsWith('music_') ||
        tool.startsWith('suno_generate') ||
        tool.startsWith('mlx_') || Boolean(localVideoStrategy(tool)) ||
        tool === 'image_local_generate' || tool.startsWith('ideogram_local_'));
}
