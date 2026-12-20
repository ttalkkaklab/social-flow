import { stableAudioRuntime } from './stable-audio-mlx.js';
import { localVoxConfigured } from './local-voxcpm2.js';
import { desktopGatewayKey } from './astra-genai-client.js';
/**
 * capability_status — what this machine can actually do right now.
 *
 * ## The gap this closes
 *
 * Today a missing key surfaces one way only: you call the tool, it fails, and the error
 * message explains what to set. That message is well written — but it arrives **after** the
 * plan was made around a tool that was never going to run. A storyboard that plans two Seedance
 * b-roll slots on a machine with no `ARK_API_KEY` has already spent the review rounds
 * before anyone finds out.
 *
 * The server knows the answer before any of that. It reads the same environment at startup to
 * print its credential line, and it already hides SNS tools whose credential file is missing.
 * This exposes that knowledge as a tool, grouped by capability rather than by tool name, so a
 * skill can open with "video 1 of 2 configured" instead of discovering it by failing.
 *
 * ## What it is not
 *
 * It reports **configuration**, not reachability. A key that is present but revoked reads as
 * configured here and fails at the call — checking for real would mean spending money on every
 * status call. Local engines report whether their binary resolves, which is as far as a
 * filesystem check goes.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { blenderBin, config, mfluxZImageBin, mlxServeConfigured, qwen3AsrBin, snsTokenDir } from './config.js';
import { ideogramConfigured } from './ideogram-local.js';
import { enabledPlatforms } from './sns-client.js';
import { localDesktopConfigured } from './ltx-desktop-local.js';
import { resolveToolProfile } from './tool-profiles.js';
const has = (v) => Boolean(v && v.length > 0);
/**
 * True when the binary resolves. A path with a separator is checked where it points; a bare
 * name is looked up on PATH, because that is how it will be spawned — the configured binary
 * returns a plain `python3` unless SUPERTONIC_PYTHON says otherwise.
 */
const binOk = (p) => {
    try {
        if (p.includes(path.sep))
            return existsSync(p);
        return (process.env.PATH || '').split(path.delimiter)
            .some((dir) => dir && existsSync(path.join(dir, p)));
    }
    catch {
        return false;
    }
};
export function capabilityStatus() {
    const gemini = has(config.geminiApiKey);
    const mlx = mlxServeConfigured();
    let stableAudioConfigured = false;
    try {
        stableAudioRuntime();
        stableAudioConfigured = true;
    }
    catch { /* Optional local installation. */ }
    const capabilities = [
        {
            capability: 'video_generation',
            providers: [
                { provider: 'seedance (BytePlus ModelArk)', configured: has(config.arkApiKey), needs: 'ARK_API_KEY',
                    note: 'seedance_text2video · seedance_img2video · seedance_reference (Seedance 2.x; use reference for selected voices or image for an explicitly model-voiced scene)' },
                { provider: 'gemini-omni', configured: has(config.geminiApiKey), needs: 'GEMINI_API_KEY or GOOGLE_API_KEY',
                    note: 'Gemini Omni 1.2 Flash via Interactions. Paid tier, native audio, no voice sample input.' },
                { provider: 'veo (Google Cloud)', configured: has(config.googleCloudProject), needs: 'GOOGLE_CLOUD_PROJECT and Google Cloud ADC',
                    note: 'Project configured only; authorization and quota are checked by Google Cloud. Native sound, no character voice input.' },
                { provider: 'ltx-api (official LTX API)', configured: has(config.ltxApiKey), needs: 'LTX_API_KEY',
                    note: 'ltx_api_img2video (silent cuts) · ltx_api_audio2video (pinned TTS track drives the clip); no voice sample input' },
                { provider: 'minimax (MiniMax H3)', configured: has(config.minimaxApiKey), needs: 'MINIMAX_API_KEY',
                    note: 'minimax_img2video (silent cuts) · minimax_reference (character panels, start image and voice sample; first frame not pinned)' },
                { provider: 'heygen (HeyGen Video 1)', configured: has(config.heygenApiKey), needs: 'HEYGEN_API_KEY',
                    note: 'heygen_img2video (silent cuts, first frame pinned) · heygen_reference (panels, start image, voice sample; first frame not pinned)' },
                { provider: 'muse (Meta Muse Video 2)', configured: has(config.metaModelApiKey), needs: 'META_MODEL_API_KEY',
                    note: 'muse_text2video · muse_img2video · muse_reference (up to 20 images, 5 videos, 5 voices) · muse_extend (continuation) · muse_audio2video (standalone soundtrack copy only). 720p 24 fps, native audio always on.' },
                { provider: 'fal (Wan / Kling)', configured: has(config.falApiKey), needs: 'FAL_KEY',
                    note: 'wan_text2video · wan_img2video · wan_reference (up to 50 images, 10 videos, 10 WAV/MP3 voices) · wan_edit · wan_extend (HappyWan 480p/720p/1080p); kling_text2video · kling_img2video · kling_reference (Kling 4.0 Elements + up to 3 registered voice IDs via kling_voice_register) · kling_draft_upgrade (Kling 4.5 480p → 1080p).' },
                { provider: 'mlx-serve (local, MLX Core)', configured: mlx, needs: 'MLX Core.app or mlx-serve on PATH',
                    note: 'ltx_video_generate · fasth3_omni_reference (MiniMax H3 REF2VA or FastH3 Omni) — 24fps rgb8 muxed to mp4, RAM-capped; not the default path' },
                { provider: 'ltx-desktop-local', configured: localDesktopConfigured(), needs: 'Running LTX Desktop and LTX_DESKTOP_API_KEY',
                    note: 'Use video_catalog with engine ltx-desktop-local to list downloaded offerings on this machine.' },
                { provider: 'astra-genai-desktop', configured: has(desktopGatewayKey()), needs: process.env.ASTRA_GENAI_DESKTOP_URL ? 'ASTRA_GENAI_DESKTOP_API_KEY' : 'ASTRA_GENAI_API_KEY', note: 'Gateway text/image/audio video, extend/retake/keyframes; discover installed models and LoRA refs with astra_genai_catalog.' },
                { provider: 'astra-genai (common generation API)', configured: has(config.astraGenaiApiKey), needs: 'ASTRA_GENAI_API_KEY',
                    note: 'astra_genai_text2video · astra_genai_img2video · astra_genai_audio2video (audio-length clip, mono/stereo, 7350-96000 Hz, data URI ≤15,000,000 base64 chars) · astra_genai_msr (four subjects + background) · astra_genai_video_status; separate gateway token, no LoRA; configuration is not a live check' },
                { provider: 'astra video (self-hosted LTX-2.5)', configured: has(config.astraVideoApiKey), needs: 'ASTRA_VIDEO',
                    note: 'astra_text2video · astra_img2video · astra_keyframe_video · astra_audio2video · astra_ic_lora · astra_video_upscale (pixel-upscaler-x2, 2x of a source up to about 512x896) · astra_video_retake · astra_video_capabilities · astra_video_list_uploads · astra_video_delete_upload (upload management requires server endpoint support; configuration is not a live check) — our own box, no per-call bill, but ONE render at a time (66-184s each plus queue); the batch lane, not the interactive one' },
            ],
        },
        {
            capability: 'image_generation',
            providers: [
                { provider: 'astra-genai-native', configured: has(config.astraGenaiApiKey), needs: 'ASTRA_GENAI_API_KEY', note: 'Model-bound images; up to ten references and registered LoRAs according to image catalog.' },
                { provider: 'astra-genai (DashScope gateway)', configured: has(config.astraGenaiApiKey), needs: 'ASTRA_GENAI_API_KEY',
                    note: 'astra_genai_text2img / astra_genai_edit — text, single-source img2img/inpaint, optional prompt expansion, 800-character prompt limit; gateway model availability requires verification' },
                { provider: 'z-image (local, mflux)', configured: binOk(mfluxZImageBin()), needs: 'mflux on this machine',
                    note: 'image_local_generate — local text generation; saved image selection takes precedence' },
                { provider: 'ideogram-local (Ideogram 4.6 Dev, mflux MLX)', configured: ideogramConfigured(), needs: '~/.config/social-flow/ideogram46.json with python and model paths',
                    note: 'ideogram_local_generate · ideogram_local_edit — open weights on this Mac; non-commercial licence below US$1M revenue' },
                { provider: 'gemini-image', configured: has(config.geminiApiKey), needs: 'GEMINI_API_KEY or GOOGLE_API_KEY',
                    note: 'Nano Banana starts in Google Flow via Ego Lite. This key only enables the separately approved paid Gemini API fallback.' },
                { provider: 'gpt-image (OpenAI)', configured: has(config.openaiApiKey), needs: 'OPENAI_API_KEY',
                    note: 'gpt_image_text2img · gpt_image_img2img — API generation/editing; inspect Korean text in actual results' },
                { provider: 'mlx-serve (local, MLX Core)', configured: mlx, needs: 'MLX Core.app or mlx-serve on PATH',
                    note: 'mlx_image_generate · mlx_image_edit — installed model capabilities vary; inspect image_catalog before image_plan' },
            ],
        },
        {
            capability: 'tts',
            providers: [
                { provider: 'mlx-audio', configured: localVoxConfigured(), needs: 'Local VoxCPM2 Python and model directory',
                    note: 'tts_local_voxcpm2 via tts_plan and tts_execute. Paths configured; synthesis is checked on execution.' },
                { provider: 'astra-genai', configured: has(config.astraGenaiApiKey), needs: 'ASTRA_GENAI_API_KEY', note: 'tts_astra_genai; discover aliases, voices and capabilities with astra_genai_catalog kind:speech. Configuration is not a health check.' },
                { provider: 'gemini', configured: gemini, needs: 'GEMINI_API_KEY',
                    note: 'tts_generate · tts_multi_speaker · tts_gemini_38' },
                { provider: 'elevenlabs', configured: has(config.elevenLabsApiKey), needs: 'ELEVENLABS_API_KEY',
                    note: 'tts_elevenlabs_generate · tts_elevenlabs_dialogue — eleven_v4 only' },
            ],
        },
        {
            capability: 'music_generation',
            providers: [
                { provider: 'Stable Audio 3 Medium (local MLX)', configured: stableAudioConfigured, needs: 'Installed Stability AI optimized/mlx runtime and Medium weights (STABLE_AUDIO_MLX_DIR)',
                    note: 'music_stable_audio_generate — music and audio inpainting' },
                { provider: 'Eleven Music', configured: has(config.elevenLabsApiKey), needs: 'ELEVENLABS_API_KEY', note: 'Official music_v2 / music_v2_5; select models.music and use music_plan → music_execute' },
                { provider: 'lyria (Gemini)', configured: gemini, needs: 'GEMINI_API_KEY',
                    note: 'music_generate_song — lyria-4 (Paid Tier), lyria-3.5, lyria-3-clip-preview (lyria-realtime-exp retired 2026-12-15)' },
                { provider: 'suno-api (sunoapi.org third party)', configured: has(config.sunoApiKey), needs: 'SUNO_API_KEY',
                    note: 'suno_generate — V6 family; separate from the official Suno Platform' },
                { provider: 'mlx-serve (local, MLX Core)', configured: mlx, needs: 'MLX Core.app or mlx-serve on PATH',
                    note: 'mlx_music_generate — exact installed pack from saved music selection' },
            ],
        },
        {
            capability: '3d_generation',
            providers: [
                { provider: 'mlx-serve (local, MLX Core)', configured: mlx, needs: 'MLX Core.app or mlx-serve on PATH',
                    note: 'mlx_3d_generate — writes GLB; HTML mesh slides consume embedded models (mesh-objects.md)' },
                { provider: 'blender (local, Cycles)', configured: Boolean(blenderBin()), needs: 'Blender 4.2+ (brew install --cask blender) or BLENDER=<executable>',
                    note: `blender_scene_read · blender_scene_build · blender_camera_set · blender_object_animate · blender_pose_key · blender_motion_import · blender_render_previz — `
                        + `the previz bridge (blender-previz.md): camera, blocking and body timing as numbers — jointed person mannequins posed by channel or driven by BVH/FBX motion capture — rendered headless with no add-on or GUI. `
                        + `bake-blender.py — bakes a mesh recipe into a frame sheet with path-traced light and shadows (blender-objects.md). `
                        + `This machine has ${os.cpus().length} cores and ${Math.round(os.totalmem() / 1e9)} GB; `
                        + `run --capacity for the GPU backend and which object lane suits it, then --probe on the recipe for minutes per cut` },
            ],
        },
        {
            capability: 'speech_to_text',
            providers: [
                { provider: 'qwen3-asr (local)', configured: binOk(qwen3AsrBin()), needs: 'mlx-qwen3-asr on this machine',
                    note: 'stt_local_transcribe — the ingest skill reads recordings with it' },
            ],
        },
        {
            capability: 'stock_footage',
            providers: [
                { provider: 'pexels', configured: has(config.pexelsApiKey), needs: 'PEXELS_API_KEY',
                    note: 'stock_search — free photos and clips under the Pexels License, 200/hour' },
                { provider: 'pixabay', configured: has(config.pixabayApiKey), needs: 'PIXABAY_API_KEY',
                    note: 'stock_search — free photos and clips under the Pixabay Content License, 100/minute' },
                { provider: 'nasa', configured: true, needs: 'no key',
                    note: 'stock_search — images-api.nasa.gov, US government works (insignia and current astronauts excluded)' },
                { provider: 'wikimedia commons', configured: true, needs: 'no key',
                    note: 'stock_search — public domain, CC0 and CC BY files only; video arrives as WebM' },
            ],
        },
        {
            capability: 'research',
            providers: [
                { provider: 'naver', configured: has(config.naverClientId) && has(config.naverClientSecret),
                    needs: 'NAVER_CLIENT_ID + NAVER_CLIENT_SECRET', note: 'naver_search — 25,000/day' },
                { provider: 'serpapi', configured: has(config.serpApiKey), needs: 'SERPAPI_API_KEY',
                    note: 'serp_* · sns_issue_scout — 250/month free, spend it on precision searches' },
                { provider: 'data.go.kr', configured: has(config.dataGoKrApiKey), needs: 'DATA_GO_KR_API_KEY',
                    note: 'datago_file_fetch · datago_api_call — search/detail/download need no key' },
            ],
        },
    ].map((c) => ({
        ...c,
        configured: c.providers.filter((p) => p.configured).length,
        total: c.providers.length,
    }));
    // One env var can turn on several providers at once — group them so the offer reads as one
    // action rather than four.
    const offers = new Map();
    capabilities.forEach((c) => {
        c.providers.forEach((p) => {
            if (p.configured)
                return;
            if (!/^[A-Z0-9_]+(\s\+\s[A-Z0-9_]+)*$/.test(p.needs))
                return; // env vars only — a local install is not a 1-minute fix
            const list = offers.get(p.needs) ?? [];
            list.push(`${c.capability}: ${p.provider}`);
            offers.set(p.needs, list);
        });
    });
    const profile = resolveToolProfile(process.env);
    return {
        capabilities,
        setupOffers: Array.from(offers, ([env, unlocks]) => ({ env, unlocks })),
        sns: { platforms: enabledPlatforms(), tokenDir: snsTokenDir },
        toolProfile: {
            active: profile.active,
            ...(profile.requested ? { requested: profile.requested } : {}),
            ...(profile.warning ? { warning: profile.warning } : {}),
        },
    };
}
/** The same picture as a menu a person reads — "N of M configured", then what one key unlocks. */
export function renderCapabilityStatus() {
    const { capabilities, setupOffers, sns, toolProfile } = capabilityStatus();
    const lines = ['What this machine can do right now', ''];
    capabilities.forEach((c) => {
        lines.push(`  ${c.capability.padEnd(18)} ${c.configured}/${c.total} configured`);
        c.providers.forEach((p) => {
            lines.push(`      ${p.configured ? '✓' : '·'} ${p.provider}${p.configured ? '' : `  — needs ${p.needs}`}`);
            if (p.note)
                lines.push(`          ${p.note}`);
        });
    });
    lines.push('');
    lines.push(`  publishing         ${sns.platforms.length ? sns.platforms.join(', ') : 'none'}` +
        `  (credential files under ${sns.tokenDir})`);
    lines.push(`  tool profile       ${toolProfile.active}${toolProfile.warning ? ` (${toolProfile.warning})` : ''}`);
    lines.push('');
    if (setupOffers.length) {
        lines.push('');
        lines.push('  One env var away:');
        setupOffers.forEach((o) => {
            lines.push(`      ${o.env} → ${o.unlocks.join(', ')}`);
        });
    }
    lines.push('');
    lines.push('  Configuration only — a key that is present but revoked reads as configured here');
    lines.push('  and fails at the call. Local engines report whether their binary resolves.');
    return lines.join('\n');
}
