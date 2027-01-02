import { parseInput, parseStrictArgs as parseArgs } from './tool-define.js';
import { basename, dirname } from 'node:path';
import { readFileSync, realpathSync } from 'node:fs';
import { readImageState } from './image-state.js';
import { loadPlan, cachedJob, selectOutput } from './openai-job.js';
import { loadFrame, imageContext } from './image-routing.js';
import { imageBatch } from './openai-batch.js';
import { imageAccess, imageFiles } from './openai-resources.js';
import { episodeAuthoringTools, storyboardAliases } from './episode-authoring-tools.js';
import { NOVEL_ROUTES } from './novel.js';
import { RESEARCH_ROUTES } from './tools-research.js';
import { inspectSceneInputContract, SceneInputError } from './scene-video.js';
import * as tiktok from './tiktok-client.js';
import { upscaleCatalog, startUpscale, controlUpscale } from './video-upscale.js';
import { generateLocalVideo } from './local-video-models.js';
import { manageWorkflow } from './production-workflow.js';
import { generateStableAudio } from './stable-audio-mlx.js';
import { MUSIC_ADAPTERS, musicCatalog, musicAdapterContracts } from './music-registry.js';
import { planMusicCue, executeMusic, musicStatus, resumeMusic } from './music-routing.js';
import { generateLyriaSong, generateElevenMusic, LyriaSongError } from './music-song-client.js';
import { generateGeminiImage, geminiImageSchema, geminiEditSchema } from './gemini-image.js';
import { IMAGE_ADAPTERS, imageCatalog, imageAdapterContracts } from './image-registry.js';
import { planImage, imagePlanSummary, executeImage, routeLegacyImage, imageStatus } from './image-routing.js';
import { videoStatus } from './video-routing.js';
import { inspectFlow } from './flow-prepare.js';
import { flowSession } from './flow-session.js';
import { previewVideoGroups, applyVideoGroups } from './camera-groups.js';
import { planManagedVideo, higgsfieldMuseHandoff, executeVideo, routeLegacyVideo, approveVideo, videoPlanSchema } from './video-routing.js';
import { manageVideoPreview, previewReadinessSummary } from './video-preview.js';
import { VIDEO_ADAPTERS, videoCatalog, videoAdapterContracts } from './video-registry.js';
import { routeSpeech, speechRouteSchema, speechCatalog, planSpeech, executeSpeechPlan, speechStatus } from './tts-routing.js';
import { hostReview } from './host-review.js';
import { runOpeningReview } from './opening-review.js';
import { designGeminiVoice, voiceDesignSchema } from './voice-design.js';
import { reviewActing as reviewTtsActing, actingReviewSchema as ttsActingReviewSchema } from './tts-acting-review.js';
import { manageVoiceAudition, voiceAuditionSchema } from './voice-audition.js';
import { manageLocation } from './location.js';
import { episodePackaging, packagingSchema } from './packaging.js';
import { episodeCoverSchema, setCover, renderCover, readCover } from './cover.js';
import { manageProject, requireReadyProject } from './project.js';
import { planStoryCatharsis, planStoryEmotion, planStoryIntensity, storyCatharsisSchema, storyEmotionSchema, storyIntensitySchema } from './story-devices.js';
import { manageSpeech, speechManageSchema } from './speech.js';
import { reviewActing, actingReviewSchema } from './acting-review.js';
import { createThreadsDraft, submitThreadsReview, checkThreadsGate, checkThreadsEpisode, gateCall } from './threads-gate.js';
import { z } from 'zod';
import * as elevenlabs from './elevenlabs-client.js';
import * as music from './music-client.js';
import * as qwen3asr from './qwen3-asr-client.js';
import * as suno from './suno-client.js';
import { ensurePortrait, portraitAssetSchema, PortraitError } from './modelark-assets.js';
import * as seedance from './seedance-client.js';
import { HOSTED_VIDEO_ROUTES } from './hosted-video-routes.js';
import { registerKlingVoice } from './kling-video.js';
import { generateMinimaxVideo, minimaxImg2VideoSchema, minimaxReferenceSchema } from './minimax-video.js';
import { generateHeygenVideo, heygenImg2VideoSchema, heygenReferenceSchema } from './heygen-video.js';
import * as sns from './sns-client.js';
import * as zimage from './zimage-client.js';
import * as ideogram from './ideogram-local.js';
import * as blender from './blender-bridge.js';
import { manageCommerceParity } from './commerce-parity.js';
import * as storyboard from './storyboard.js';
import * as mlx from './mlx-serve-client.js';
import * as tts from './tts-client.js';
import { checkedSpeechSchema, generateCheckedSpeech } from './tts-quality.js';
import { finalSpeechSchema, reviewFinalSpeech } from './tts-final-quality.js';
import * as astraVideo from './astra-video-client.js';
import { h3UploadPath, upscaleH3Video, generateGenaiVideo, getGenaiVideoStatus, genaiVideoStatusSchema } from './astra-genai-video.js';
import { generateNativeImage } from './astra-genai-native-image.js';
import { generateDesktopVideo, desktopVideoStatus } from './astra-genai-desktop.js';
import { localVoxSchema } from './local-voxcpm2.js';
import { genaiSpeechSchema } from './astra-genai-speech.js';
import { createHash, randomUUID } from 'node:crypto';
import { genaiCatalog, genaiCatalogKind, genaiJobs } from './astra-genai-client.js';
import { generateGenaiImage } from './astra-genai-image.js';
import { contentFeedback } from './content-feedback.js';
import { youtubeTopicScout } from './youtube-topic-scout.js';
import * as snsScout from './sns-issue-scout.js';
import { renderCapabilityStatus } from './capability-status.js';
import { DURATION_TOOLS, resolveVideoDuration } from './video-duration.js';
import { manageCharacter } from './character-manage.js';
import { manageCharacterProportion } from './character-proportion.js';
import { characterPanelProgress, characterPanelRequest, characterPanelSchema, formatPanelProgress, recordCharacterPanel } from './character-panel.js';
import { localDesktopCatalog, LOCAL_DESKTOP_ENGINE } from './ltx-desktop-local.js';
function seedancePreflightError(report) {
    return { isError: true, terminal: true, structuredContent: report, content: [{ type: 'text', text: JSON.stringify(report) }] };
}
function text(message, isError = false) {
    return { content: [{ type: 'text', text: message }], isError };
}
/** What the server read differently from what was sent, in a block of its own so the JSON beside it stays whole. */
function noted(result, normalized) {
    return normalized.length ? { ...result, content: [...result.content, { type: 'text', text: 'Input normalized: ' + normalized.join('. ') }] } : result;
}
/** shot_icons leaves frames and depth alone when they are absent. A null on a row that sets something else says the same. */
function omitNullPlans(given) {
    const rows = given?.shots, normalized = [];
    if (!Array.isArray(rows))
        return { args: given, normalized };
    const shots = rows.map((row, i) => {
        if (!row || typeof row !== 'object' || Array.isArray(row) || !Object.keys(row).some(key => !['id', 'frames', 'depth'].includes(key)))
            return row;
        const empty = ['frames', 'depth'].filter(key => row[key] === null);
        normalized.push(...empty.map(key => `shots.${i}.${key} null read as omitted`));
        return empty.length ? Object.fromEntries(Object.entries(row).filter(([key]) => !empty.includes(key))) : row;
    });
    return { args: { ...given, shots }, normalized };
}
function batchReply(batch) {
    return text(JSON.stringify(batch), batch.results.some(row => !row.ok));
}
function boardReply(r, suffix = '') {
    const { written, boardSha256, sha256, boardRevision, storyRevision, insertedShotIds } = r;
    const isError = r.findings.some(f => f.level === 'bad');
    return { ...text((r.changed ? JSON.stringify(r, null, 2) : storyboard.renderApply(r)) + suffix, isError),
        ...(!isError && boardSha256 !== undefined ? { structuredContent: { written, boardSha256, sha256, boardRevision, storyRevision, insertedShotIds } } : {}) };
}
/** A compact call asked for fewer bytes, so its JSON drops the indentation too. */
const indent = (args) => args?.compact ? 0 : 2;
/** The worker has exited when this reports, so a failure leaves nothing running. */
function ideogramResult(result) {
    if (!result.success)
        return { ...text(`Ideogram 4.6 Dev (local) failed: ${result.error}`, true), terminal: true };
    return text(`Image generated locally with Ideogram 4.6 Dev (MLX).\n\nFile: ${result.imagePath}\nSize: ${result.width}x${result.height}\n` +
        `Steps: ${result.steps}\nSeed: ${result.seed}\nPictures sent: ${result.pictures}${result.pictures ? ` (snapback ${result.snapback ? 'on' : 'off'})` : ''}\n` +
        `Generation time: ${result.elapsedSeconds}s`);
}
/**
 * Common meta lines for Seedance results — all three tools report in the same format.
 *
 * The token count is included because it IS the bill. An estimate converted from a
 * price sheet silently drifts when the vendor changes rates, but completion_tokens
 * is measured on every call.
 */
/** Format footnote for ElevenLabs results — the builder cares about RIFF vs not. */
function elevenlabsFormatNote(format) {
    if (!format)
        return '';
    return format.startsWith('wav_') || format.startsWith('pcm_')
        ? ` (mono 16-bit WAV ${Number(format.split('_')[1]) / 1000}kHz — RIFF, builder-ready)`
        : ' (mp3 — not for build-reel.sh narration input)';
}
/** Common meta lines for ElevenLabs results — duration, the measured bill, trace id, alignment sidecar. */
function elevenlabsMeta(result) {
    return ((result.warnings?.map(warning => `Warning: ${warning}\n`).join('') ?? '') +
        (result.durationSeconds !== undefined ? `Duration: ${result.durationSeconds}s\n` : '') +
        (result.characterCost !== undefined ? `Character cost: ${result.characterCost} (vendor-metered characters — the billing quantity; the server writes it ÷ 1000 into .work/events.jsonl, and a hand-written cost-tally line uses the same ÷ 1000)\n` : '') +
        (result.latencyMs !== undefined ? `Vendor latency: ${result.latencyMs} ms\n` : '') +
        (result.requestId ? `Request ID: ${result.requestId}\n` : '') +
        (result.alignmentPath
            ? `Alignment: ${result.alignmentPath} (${result.alignedCharacters ?? '?'} characters` +
                `${result.speechEndSeconds !== undefined ? `, speech ends at ${result.speechEndSeconds}s` : ''})\n`
            : ''));
}
/** A vendor result as a tool result; terminal tells video_execute that no job is left running. */
function vendorReport(result) {
    return result.success ? { ...text(JSON.stringify(result)), ...(typeof result.meta.usageUsd === 'number' ? { usageUsd: result.meta.usageUsd } : {}) }
        : { ...text(result.error + (result.providerId ? '\nProvider ID: ' + result.providerId + ' (terminal=' + result.terminal + ')' : ''), true),
            terminal: result.terminal, ...(result.providerId ? { providerId: result.providerId } : {}) };
}
function seedanceMeta(result) {
    const tokens = result.completionTokens === undefined
        ? ''
        : `\nBilled tokens: ${result.completionTokens.toLocaleString('en-US')} (completion_tokens — what the vendor bills on)`;
    return `Model: ${result.model}\nRatio: ${result.ratio}\nResolution: ${result.resolution}\nDuration: ${result.duration} seconds (${result.durationSource || 'provider reported; probe output'})${tokens}\nTask ID: ${result.taskId}`;
}
/** Platform error JSON fits well inside this; anything longer is an HTML error page or a dump. */
const API_ERROR_BODY_MAX = 4000;
/**
 * A failed platform call as the agent should read it: the next step first, then the
 * platform's own body, capped. Claude Code shows only the head and tail of a long error,
 * and a bare status code tells the agent nothing about what to do. requestRaw reports a
 * timeout as 504 and an unreachable host as 502, so a publish that "failed" with a 5xx
 * may still have gone out — retrying blind can post twice.
 */
export function apiErrorText(result) {
    const { status, body } = result;
    const next = status === 401 || status === 403
        ? 'The platform refused the credential or permission. Run sns_account_check for this channel; an expired token needs its setup skill (setup-threads, setup-instagram, setup-youtube).'
        : status === 404
            ? 'The target ID was not found. Re-read IDs from the latest inbox, insights or publish log instead of reusing an old one.'
            : status === 429
                ? 'Rate limited. Wait before the next call; do not retry in a loop.'
                : status >= 500
                    ? 'Upstream or network failure. Retry later — but for a publish or reply, check the platform or output/publish-log.md first: the post may already be live.'
                    : 'The platform rejected the request. Fix the field the body names; the same arguments fail the same way.';
    const shown = body.length > API_ERROR_BODY_MAX ? `${body.slice(0, API_ERROR_BODY_MAX)}… (${body.length - API_ERROR_BODY_MAX} more chars cut)` : body;
    return `HTTP ${status} — ${next}\n${shown}`;
}
/**
 * Platform API result → MCP tool result.
 *
 * On success, if the body is a JSON object it also goes into structuredContent to
 * satisfy the outputSchema contract (the spec recommends carrying the serialized
 * JSON in a text block as well). On failure structuredContent stays empty — the
 * failure body is the platform's raw error, which doesn't satisfy our schema,
 * and isError already marks it.
 */
function fromApi(result, note) {
    if (!result.ok) {
        return text(apiErrorText(result), true);
    }
    // The note attaches to the success path only — if a failed publish carried a
    // "published" notice, the caller would report the failure as success and skip
    // the follow-up steps (FB first comment, etc.).
    const out = text(note ? `${note}\n${result.body}` : result.body);
    const parsed = tryParseObject(result.body);
    if (parsed)
        out.structuredContent = parsed;
    return out;
}
function tryParseObject(body) {
    try {
        const value = JSON.parse(body);
        return typeof value === 'object' && value !== null && !Array.isArray(value)
            ? value
            : undefined;
    }
    catch {
        return undefined;
    }
}
/**
 * One report shape for every astra_* generation route.
 *
 * The server echoes back the request it actually recorded, defaults filled in — that echo is
 * the only place a caller can see what 121 frames at 24fps became, so it is reported verbatim
 * rather than summarised. It contains no credentials; the key travels in a header only.
 */
function astraVideoReport(headline, result) {
    const recorded = result.request ? `\nServer recorded: ${JSON.stringify(result.request)}` : '';
    return (`${headline}.\n\nFile: ${result.videoPath}\nJob: ${result.jobId} (mode ${result.mode})\n` +
        `Bytes: ${result.bytes}\nElapsed: ${result.elapsedSeconds}s (queue wait included)\n` +
        `Prompt: ${result.prompt}${recorded}`);
}
function speechSyncReport(sync) {
    if (!sync)
        return '';
    const lines = sync.attempts.map(({ videoPath, seed, check }, i) => `  attempt ${i + 1}${i === sync.chosen ? ' (provisional candidate)' : ''} · seed ${seed ?? 'server default'} · ${check.status}` +
        (check.sync ? ` · margin ${check.sync.margin} (best ${check.sync.score} vs chance ${check.sync.chance})` : '') +
        (check.reason ? ` · ${check.reason}` : '') + ` · ${videoPath}`);
    const findings = sync.attempts[sync.chosen].check.findings.map((finding) => `  ⚠ ${finding.kind}: ${finding.what}`);
    const unresolved = sync.attempts[sync.chosen].check.findings.some((finding) => finding.reseed)
        ? `\nStill no_sync after ${sync.attempts.length} attempt(s); the clip with the best margin is kept as a provisional candidate, not a verified performance. Inspect it, or change the source image or prompt — another seed alone has not helped.`
        : '';
    return `\n\nSpeech sync check (picture motion against the supplied speech, ffmpeg only):\n${lines.join('\n')}` +
        (sync.retryError ? `\n  ${sync.retryError}` : '') +
        (findings.length ? `\nFindings on the provisional candidate:\n${findings.join('\n')}` : '') + unresolved +
        `\nNot reviewed: ${sync.attempts[sync.chosen].check.notReviewed.join(', ')}.`;
}
// ── research schemas ─────────────────────────────────────────────
/**
 * Shared search-tool arguments — keeping the names unified means the model doesn't
 * relearn arguments when switching tools. The search term is query, result count is
 * limit, and the page is page. (Each client owns the mapping to the backend API's
 * q/display/num/start.)
 */
const searchQuery = z.string().min(1).max(300);
const countryCode = z.string().regex(/^[a-z]{2}$/i, 'must be a 2-letter country code, e.g. kr, us').optional();
const langCode = z.string().min(2).max(7).optional();
// ── SNS publish schemas ──────────────────────────────────────────
const SNS_PUBLISHED_NOTE = 'Published — this is already publicly visible. Report the permalink to the user.';
const isVideoUrl = (u) => /\.(mp4|mov)(\?|#|$)/i.test(u);
/** Channel (brand) slug — same convention as data/<slug>. When given, only the channel token is used (no fallback to the default token). */
const channelSlugSchema = z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{0,63}$/, 'channel must be a kebab-case slug (same as data/<slug>)')
    .optional();
/**
 * Threads body length — the platform enforces a 500-char cap but counts **emoji as
 * UTF-8 bytes**.
 *
 * JS `.length` (UTF-16 code units) counts an emoji as 2, less than the platform
 * (usually 4). So a caption that passes this validation could still be rejected by
 * the platform. Only characters outside the BMP are counted as their actual UTF-8
 * byte length, removing the undercount (Hangul and ASCII stay 1).
 */
export function threadsTextLength(text) {
    let count = 0;
    for (const ch of text) {
        count += (ch.codePointAt(0) ?? 0) > 0xffff ? Buffer.byteLength(ch, 'utf8') : 1;
    }
    return count;
}
const THREADS_MAX_CHARS = 500;
const threadsPublishSchema = z
    .object({
    caption: z
        .string()
        .min(1)
        .refine((value) => threadsTextLength(value) <= THREADS_MAX_CHARS, (value) => ({
        message: `THREADS caption must be ≤${THREADS_MAX_CHARS} chars (got ${threadsTextLength(value)} — emoji are counted as UTF-8 bytes)`,
    })),
    imageUrl: z.string().url().optional(),
    videoUrl: z.string().url().optional(),
    linkUrl: z.string().url().optional(),
    replyToId: z.string().min(1).optional(),
    channel: channelSlugSchema,
    draftId: z.string().trim().min(1).optional(),
    episodeRef: z.string().trim().min(1).optional(),
    selfReply: z.string().trim().min(1).refine((s) => threadsTextLength(s) <= THREADS_MAX_CHARS).optional(),
    dryRun: z.boolean().optional(),
})
    .superRefine((v, ctx) => {
    if (Boolean(v.draftId) === Boolean(v.episodeRef)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Exactly one of draftId or episodeRef is required' });
    }
    // One media_type per post — VIDEO, IMAGE or TEXT(link_attachment). The platform
    // rejects two together, so catch it before the call is spent.
    const media = ['imageUrl', 'videoUrl', 'linkUrl'].filter((k) => v[k]);
    if (media.length > 1) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [media[1]],
            message: `imageUrl, videoUrl and linkUrl are mutually exclusive (got ${media.join(', ')})`,
        });
    }
});
const instagramPublishSchema = z
    .object({
    caption: z.string().min(1).max(2200, 'INSTAGRAM caption must be ≤2200 chars'),
    imageUrls: z.array(z.string().url()).min(1).max(10).optional(),
    videoUrl: z.string().url().optional(),
    shareToFeed: z.boolean().optional(),
    thumbOffsetMs: z.number().int().nonnegative().optional(),
    coverUrl: z.string().url().optional(),
    isAiGenerated: z.boolean().optional(),
    channel: channelSlugSchema,
})
    .superRefine((v, ctx) => {
    const issue = (path, message) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    if (!v.imageUrls && !v.videoUrl)
        issue('imageUrls', 'INSTAGRAM requires imageUrls (1-10) or videoUrl (reel)');
    for (const key of ['shareToFeed', 'thumbOffsetMs', 'coverUrl', 'isAiGenerated']) {
        if (v[key] !== undefined && !v.videoUrl)
            issue(key, `${key} applies to reels (videoUrl) only`);
    }
    if (v.imageUrls && v.videoUrl)
        issue('videoUrl', 'imageUrls and videoUrl are mutually exclusive');
    if (v.videoUrl && !isVideoUrl(v.videoUrl))
        issue('videoUrl', 'videoUrl must be a .mp4/.mov URL');
});
const facebookPublishSchema = z
    .object({
    caption: z.string().min(1).max(5000),
    imageUrls: z.array(z.string().url()).min(1).max(10).optional(),
    videoUrl: z.string().url().optional(),
    captionFilePath: z.string().min(1).optional(),
    captionLocale: z
        .string()
        .regex(/^[a-z]{2}_[A-Z]{2}$/, 'captionLocale must look like ko_KR / en_US / vi_VN')
        .optional(),
    captionFiles: z
        .array(z.object({
        filePath: z.string().min(1),
        locale: z.string().regex(/^[a-z]{2}_[A-Z]{2}$/, 'locale must look like ko_KR / en_US / vi_VN'),
    }))
        .min(1)
        .optional(),
    linkUrl: z.string().url().optional(),
    reel: z.boolean().optional(),
    isAiGenerated: z.boolean().optional(),
    thumbnailFilePath: z.string().min(1).optional(),
    channel: channelSlugSchema,
})
    .superRefine((v, ctx) => {
    const issue = (path, message) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    if (v.imageUrls && v.videoUrl)
        issue('videoUrl', 'imageUrls and videoUrl are mutually exclusive');
    if ((v.reel || v.isAiGenerated !== undefined) && !v.videoUrl)
        issue('reel', 'reel and isAiGenerated need videoUrl');
    if (v.isAiGenerated !== undefined && !v.reel)
        issue('isAiGenerated', 'isAiGenerated is sent on Reels (reel: true) only');
    if (v.videoUrl && !isVideoUrl(v.videoUrl))
        issue('videoUrl', 'videoUrl must be a .mp4/.mov URL');
    if (v.linkUrl && (v.imageUrls || v.videoUrl))
        issue('linkUrl', 'linkUrl is for text-only posts (no media)');
    // Captions attach to video only — sent with an image or text post they're silently dropped, so block them here
    if (v.captionFilePath && !v.videoUrl)
        issue('captionFilePath', 'captionFilePath requires videoUrl');
    if (v.captionLocale && !v.captionFilePath)
        issue('captionLocale', 'captionLocale requires captionFilePath');
    if (v.captionFiles && !v.videoUrl)
        issue('captionFiles', 'captionFiles requires videoUrl');
    if (v.captionFiles && v.captionFilePath) {
        issue('captionFiles', 'captionFiles and captionFilePath are mutually exclusive');
    }
});
const facebookCommentSchema = z.object({
    postId: z.string().min(1),
    message: z.string().min(1).max(8000, 'FACEBOOK comment must be ≤8000 chars'),
    channel: channelSlugSchema,
});
/** YouTube caps the description at 5000 **bytes**. Korean is 3 bytes per character. */
const YT_DESCRIPTION_MAX_BYTES = 5000;
const ytDescription = z
    .string()
    .min(1)
    .refine((v) => Buffer.byteLength(v, 'utf8') <= YT_DESCRIPTION_MAX_BYTES, (v) => ({
    message: `The description is ${Buffer.byteLength(v, 'utf8')} bytes — YouTube's cap is ${YT_DESCRIPTION_MAX_BYTES} bytes (not characters). ` +
        `Korean is 3 bytes per character, so the effective limit is about ${Math.floor(YT_DESCRIPTION_MAX_BYTES / 3)} characters.`,
}));
const youtubePublishSchema = z.object({
    thumbnailSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(),
    h3DeliveryLevel: z.union([z.literal(1), z.literal(2)]).optional(),
    videoFilePath: z.string().min(1),
    title: z
        .string()
        .min(1)
        .regex(/^[^<>]*$/, 'YouTube rejects angle brackets in titles')
        .refine(value => Array.from(value).length <= 100, 'Maximum 100 characters'),
    // YouTube measures the description in **bytes** (5000) — not characters.
    // z.string().max(5000) counts UTF-16 code units, so it would pass 5000 Korean
    // characters — which is 15,000 bytes and the API rejects it. Long-form carries the
    // chapter list too, making it the longest-description path, so block it here —
    // getting a 400 after burning the whole upload costs the quota.
    caption: ytDescription,
    // Uploads start private (owner directive 2026-08-19/2026-10-18); publishYoutube rejects 'public'.
    privacyStatus: z.enum(['public', 'unlisted', 'private']).default('private'),
    // The thumbnail is required — without one an arbitrary frame becomes the cover,
    // and after publishing the Shorts portrait surface can't be reverted via the API
    // (enforced by user directive, 2026-08-13).
    thumbnailFilePath: z.string().min(1),
    defaultLanguage: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/, 'defaultLanguage is a BCP-47 tag, e.g. vi / ko').optional(),
    defaultAudioLanguage: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/, 'defaultAudioLanguage is a BCP-47 tag, e.g. vi / ko').optional(),
    captionFilePath: z.string().min(1).optional(),
    captionLanguage: z
        .string()
        .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/, 'captionLanguage is a BCP-47 tag, e.g. ko / en / vi / zh-Hant')
        .optional(),
    captionTracks: z
        .array(z.object({
        filePath: z.string().min(1),
        language: z
            .string()
            .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$/, 'language is a BCP-47 tag, e.g. ko / en / vi / zh-Hant'),
    }))
        .min(1)
        .optional(),
    categoryId: z
        .string()
        .regex(/^\d{1,3}$/, 'categoryId is a numeric YouTube category id, e.g. 22 (People & Blogs)')
        .optional(),
    madeForKids: z.boolean().optional(),
    containsSyntheticMedia: z.boolean().optional(),
    channel: channelSlugSchema,
});
// ── incoming-comment schemas (inbox is read-only; replies and hides go public immediately) ─────
const commentPlatform = z.enum(['THREADS', 'INSTAGRAM', 'FACEBOOK', 'YOUTUBE']);
/**
 * Platforms for hide/like — YouTube is excluded. All its API offers is
 * hold-for-review/reject (setModerationStatus), which means something different
 * and can't be mapped to a "reversible hide".
 */
const moderatePlatform = z.enum(['THREADS', 'INSTAGRAM', 'FACEBOOK']);
/** Per-platform reply length caps — same as the post body caps (platform hard limits). */
const REPLY_MAX_CHARS = { THREADS: 500, INSTAGRAM: 2200, FACEBOOK: 8000, YOUTUBE: 10_000 };
const commentInboxSchema = z.object({
    platforms: z.array(commentPlatform).min(1).optional(),
    channel: channelSlugSchema,
    postLimit: z.number().int().min(1).max(25).optional(),
    commentLimit: z.number().int().min(1).max(100).optional(),
    sinceHours: z.number().min(0.1).max(720).optional(),
    includeAnswered: z.boolean().optional(),
    includeOwn: z.boolean().optional(),
});
const commentReplySchema = z
    .object({
    platform: commentPlatform,
    commentId: z.string().trim().min(1),
    message: z.string().min(1),
    channel: channelSlugSchema,
    draftId: z.string().trim().min(1).optional(),
    dryRun: z.boolean().optional(),
})
    .superRefine((v, ctx) => {
    if (v.platform === 'THREADS' && (!v.draftId || !v.channel)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'THREADS replies require channel and reply draftId' });
    }
    if (v.platform !== 'THREADS' && (v.draftId !== undefined || v.dryRun !== undefined)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'draftId and dryRun are supported only for THREADS replies' });
    }
    const max = REPLY_MAX_CHARS[v.platform];
    // THREADS uses the same emoji-byte rule as post bodies (a reply = a new post)
    const length = v.platform === 'THREADS' ? threadsTextLength(v.message) : v.message.length;
    if (length > max) {
        ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['message'],
            message: `${v.platform} reply must be ≤${max} chars (got ${length})`,
        });
    }
});
const commentModerateSchema = z.object({
    platform: moderatePlatform,
    commentId: z.string().min(1),
    action: z.enum(['hide', 'unhide', 'like', 'unlike']),
    channel: channelSlugSchema,
});
const accountCheckSchema = z.object({
    channel: channelSlugSchema,
});
// ── Threads growth query schemas (read-only) ─────────────────────
const threadsInsightsSchema = z.object({
    days: z.number().int().min(1).max(90).optional(),
    postLimit: z.number().int().min(0).max(25).optional(),
    channel: channelSlugSchema,
});
const threadsSearchSchema = z.object({
    query: z.string().min(1).max(200),
    searchType: z.enum(['TOP', 'RECENT']).optional(),
    searchMode: z.enum(['KEYWORD', 'TAG']).optional(),
    sinceHours: z.number().min(0.5).max(720).optional(),
    limit: z.number().int().min(1).max(100).optional(),
    channel: channelSlugSchema,
});
// ── Instagram growth query schemas (read-only) ───────────────────
const instagramInsightsSchema = z.object({
    days: z.number().int().min(1).max(90).optional(),
    mediaLimit: z.number().int().min(0).max(25).optional(),
    channel: channelSlugSchema,
});
// ── YouTube growth query schemas (read-only) ─────────────────────
const youtubeUpdateSchema = z.object({
    videoId: z.string().min(1),
    privacyStatus: z.enum(['public', 'unlisted', 'private']).optional(),
    title: z.string().max(100).optional(),
    description: ytDescription.optional(),
    categoryId: z.string().optional(),
    madeForKids: z.boolean().optional(),
    containsSyntheticMedia: z.boolean().optional(),
    publishAt: z.string().optional(),
    dryRun: z.boolean().optional(),
    channel: channelSlugSchema,
});
const youtubeInsightsSchema = z.object({
    days: z.number().int().min(1).max(365).optional(),
    videoLimit: z.number().int().min(0).max(50).optional(),
    includeRevenue: z.boolean().optional(),
    channel: channelSlugSchema,
});
const contentFeedbackSchema = z.object({
    channel: channelSlugSchema,
    limit: z.number().int().min(1).max(10).optional(),
    days: z.number().int().min(7).max(365).optional(),
    outputPath: z.string().min(1).max(500).optional(),
});
const youtubeTopicScoutSchema = z.object({
    query: searchQuery,
    extraQueries: z.array(z.string().min(1).max(300)).max(3).optional(),
    channel: channelSlugSchema,
    excludeChannelId: z.string().min(2).max(40).optional(),
    regionCode: z.string().regex(/^[a-z]{2}$/i, 'must be a 2-letter region code, e.g. US').optional(),
    language: z.string().min(2).max(7).optional(),
    publishedAfterDays: z.number().int().min(7).max(365).optional(),
    channelLimit: z.number().int().min(5).max(40).optional(),
    videosPerChannel: z.number().int().min(5).max(30).optional(),
    minMultiplier: z.number().min(1.5).max(100).optional(),
    minViews: z.number().int().min(0).max(10_000_000).optional(),
    duration: z.enum(['short', 'any']).optional(),
    includeComments: z.boolean().optional(),
    limit: z.number().int().min(3).max(30).optional(),
});
const snsIssueScoutSchema = z.object({
    query: searchQuery,
    extraQueries: z.array(z.string().min(1).max(300)).max(3).optional(),
    platforms: z.array(z.enum(snsScout.SNS_SCOUT_PLATFORMS)).min(1).max(3).optional(),
    recency: z.enum(snsScout.SNS_SCOUT_RECENCIES).optional(),
    gl: countryCode,
    hl: langCode,
    pagesPerQuery: z.number().int().min(1).max(snsScout.MAX_SNS_PAGES_PER_QUERY).optional(),
    includeTrending: z.boolean().optional(),
    trendingHours: z.union([z.literal(4), z.literal(24), z.literal(48), z.literal(168)]).optional(),
    limit: z.number().int().min(3).max(30).optional(),
});
// ── routing ──────────────────────────────────────────────────────
export const ROUTES = {
    project_manage: async (args) => {
        try {
            return text(JSON.stringify(manageProject(args), null, 2));
        }
        catch (error) {
            return text(error instanceof Error ? error.message : 'Project setup failed', true);
        }
    },
    ...RESEARCH_ROUTES,
    // ── image generation (OpenAI GPT Image) — returns base64 image block + summary text ──
    gemini_image_text2img: args => generateGeminiImage(geminiImageSchema.parse(args)),
    gemini_image_img2img: args => generateGeminiImage(geminiEditSchema.parse(args)),
    gpt_image_text2img: async () => { throw new Error('image_context_required'); },
    gpt_image_img2img: async () => { throw new Error('image_context_required'); },
    image_local_generate: async (args) => {
        const request = parseArgs(zimage.zimageGenerateSchema, args);
        const result = await zimage.generateLocalImage(request);
        // Reported only after the child exited (or never started): nothing is still running.
        if (!result.success)
            return { ...text(`Local image generation failed: ${result.error}`, true), terminal: true };
        return text(`Image generated locally!\n\nFile: ${result.imagePath}\nEngine: Z-Image Turbo via mflux (on-device)\n` +
            `Size: ${result.width}x${result.height}\nSteps: ${result.steps}\nSeed: ${result.seed ?? 'random'}\n` +
            `Quantization: ${result.quantize}-bit\nGeneration time: ${result.elapsedSeconds}s`);
    },
    ideogram_local_generate: async (args) => ideogramResult(await ideogram.generateIdeogramImage(parseArgs(ideogram.ideogramGenerateSchema, args))),
    ideogram_local_edit: async (args) => ideogramResult(await ideogram.generateIdeogramImage(parseArgs(ideogram.ideogramEditSchema, args))),
    mlx_image_generate: async (args) => {
        const request = parseArgs(mlx.mlxImageGenerateSchema, args);
        const result = await mlx.generateMlxImage(request);
        if (!result.success)
            return { ...text(`MLX Core image generation failed:\n${result.error}`, true), terminal: !result.submissionUnknown };
        return text(`Image generated via MLX Core.\n\nFile: ${result.path}\nModel: ${result.model}\n` +
            `Size: ${result.width}x${result.height}\nSteps: ${result.steps ?? 'model default'}\n` +
            `Seed: ${result.seed ?? 'random'}\nGeneration time: ${result.elapsedSeconds}s`);
    },
    mlx_image_edit: async (args) => {
        const request = parseArgs(mlx.mlxImageEditSchema, args);
        const result = await mlx.editMlxImage(request);
        if (!result.success)
            return { ...text(`MLX Core image edit failed:\n${result.error}`, true), terminal: !result.submissionUnknown };
        return text(`Image edited via MLX Core.\n\nFile: ${result.path}\nModel: ${result.model}\n` +
            (result.width && result.height ? `Size: ${result.width}x${result.height}\n` : '') +
            `Steps: ${result.steps ?? 'model default'}\nSeed: ${result.seed ?? 'random'}\n` +
            `Generation time: ${result.elapsedSeconds}s`);
    },
    music_stable_audio_generate: async (args) => {
        try {
            const output = await generateStableAudio(args);
            return { ...text(JSON.stringify(output)), musicReceipt: output };
        }
        catch (error) {
            return { ...text(String(error), true), terminal: true };
        }
    },
    mlx_music_generate: async (args) => {
        const request = parseArgs(mlx.mlxMusicGenerateSchema, args);
        const result = await mlx.generateMlxMusic(request);
        if (!result.success)
            return { ...text(`MLX Core music generation failed:\n${result.error}`, true), terminal: !result.submissionUnknown };
        return { musicReceipt: { model: result.model, audioPath: result.path, durationSeconds: result.durationSeconds }, ...text(`Music generated via MLX Core.\n\nFile: ${result.path}\nModel: ${result.model}\n` +
                `Duration: ${result.durationSeconds} seconds\nInstrumental: ${request.instrumental}\n` +
                `Generation time: ${result.elapsedSeconds}s`) };
    },
    ltx_video_generate: async (args) => {
        const result = await generateLocalVideo('ltx_video_generate', args);
        return text(JSON.stringify(result), !result.success);
    },
    fasth3_text2video: async (args) => {
        const result = await generateLocalVideo('fasth3_text2video', args);
        return text(JSON.stringify(result), !result.success);
    },
    fasth3_img2video: async (args) => {
        const result = await generateLocalVideo('fasth3_img2video', args);
        return text(JSON.stringify(result), !result.success);
    },
    fasth3_omni_reference: async (args) => {
        const result = await generateLocalVideo('fasth3_omni_reference', args);
        return text(JSON.stringify(result), !result.success);
    },
    fasth3_extend: async (args) => {
        const result = await generateLocalVideo('fasth3_extend', args);
        return text(JSON.stringify(result), !result.success);
    },
    mlx_video_generate: async (args) => {
        const request = parseArgs(mlx.mlxVideoGenerateSchema, args);
        const result = await generateLocalVideo('mlx_video_generate', request);
        if (!result.success)
            return text(`MLX Core video generation failed:\n${result.error}`, true);
        return text(`Video generated via MLX Core.\n\nFile: ${result.path}\nModel: ${result.model}\n` +
            `Size: ${result.width}x${result.height}\nFrames: ${result.frames} @ ${result.fps} fps\n` +
            `Duration: ${result.durationSeconds?.toFixed(2)} seconds\n` +
            `Audio: ${result.hasAudio ? 'muxed PCM' : 'none'}\n` +
            `Generation time: ${result.elapsedSeconds}s\n\n` +
            `Output is ${mlx.MLX_VIDEO_FPS} fps; produce's builder is 30 fps, so a splice re-encodes.`);
    },
    mlx_3d_generate: async (args) => {
        const request = parseArgs(mlx.mlx3dGenerateSchema, args);
        const result = await mlx.generateMlx3d(request);
        if (!result.success)
            return text(`MLX Core 3D generation failed:\n${result.error}`, true);
        return text(`Mesh generated via MLX Core.\n\nFile: ${result.path}\nModel: ${result.model}\n` +
            `Generation time: ${result.elapsedSeconds}s\n\n` +
            `GLB. Inspect the mesh and materials, then use it in an HTML mesh slide (mesh-objects.md); embed textures and buffers.`);
    },
    // ── video generation (ASTRA video API — self-hosted LTX-2.5) ──────────────────────
    //    Acceptance and result are separate calls, so the client polls; these routes only
    //    parse, call, and report. Failures arrive as thrown errors carrying the server's own
    //    message — never the request headers, which is where the key lives.
    astra_genai_catalog: async (args) => text(JSON.stringify(await genaiCatalog(genaiCatalogKind.parse(args.kind)))),
    astra_genai_jobs: async (args) => text(JSON.stringify(await genaiJobs(args))),
    tts_local_voxcpm2: async (args) => {
        const generation = localVoxSchema.parse(args);
        const result = await routeSpeech({ action: 'execute', generator: 'tts_local_voxcpm2', generation: { ...generation, outputPath: generation.outputPath || process.cwd() }, requestId: randomUUID() });
        return text(JSON.stringify(result), 'success' in result && result.success === false);
    },
    tts_astra_genai: async (args) => {
        const generation = genaiSpeechSchema.parse(args);
        const result = await routeSpeech({ action: 'execute', generator: 'tts_astra_genai', requestId: generation.requestId || randomUUID(),
            generation: { ...generation, outputPath: generation.outputPath || process.cwd() } });
        return text(JSON.stringify(result), 'success' in result && result.success === false);
    },
    astra_genai_image_generate: async (args) => { const result = await generateNativeImage(args); return { ...text(JSON.stringify(result)), imageReceipt: result }; },
    astra_genai_image_edit: async (args) => { const result = await generateNativeImage(args, true); return { ...text(JSON.stringify(result)), imageReceipt: result }; },
    astra_genai_desktop_text2video: async (args) => text(JSON.stringify(await generateDesktopVideo('text-to-video', args))),
    astra_genai_desktop_img2video: async (args) => text(JSON.stringify(await generateDesktopVideo('image-to-video', args))),
    astra_genai_desktop_audio2video: async (args) => text(JSON.stringify(await generateDesktopVideo('audio-to-video', args))),
    astra_genai_desktop_extend: async (args) => text(JSON.stringify(await generateDesktopVideo('extend', args))),
    astra_genai_desktop_retake: async (args) => text(JSON.stringify(await generateDesktopVideo('retake', args))),
    astra_genai_desktop_keyframes: async (args) => text(JSON.stringify(await generateDesktopVideo('keyframes', args))),
    astra_genai_desktop_status: async (args) => { const input = z.object({ receiptPath: z.string().min(1), download: z.boolean().default(false) }).strict().parse(args); return text(JSON.stringify(await desktopVideoStatus(input.receiptPath, input.download))); },
    astra_genai_text2video: async (args) => text(JSON.stringify(await generateGenaiVideo('text-to-video', args))),
    astra_genai_img2video: async (args) => text(JSON.stringify(await generateGenaiVideo('image-to-video', args))),
    astra_genai_audio2video: async (args) => text(JSON.stringify(await generateGenaiVideo('audio-to-video', args))),
    astra_genai_msr: async (args) => text(JSON.stringify(await generateGenaiVideo('msr', args))),
    astra_genai_reference: async (args) => text(JSON.stringify(await generateGenaiVideo('reference', args))),
    astra_genai_h3_upscale: async (args) => text(JSON.stringify(await upscaleH3Video(args))),
    astra_genai_scene: async (args) => text(JSON.stringify(await generateGenaiVideo('scene', args))),
    astra_genai_edit: async (args) => {
        const result = await generateGenaiImage(args, 'edit');
        return { ...text(JSON.stringify(result)), imageReceipt: result };
    },
    astra_genai_text2img: async (args) => {
        const result = await generateGenaiImage(args);
        return { ...text(JSON.stringify(result)), imageReceipt: result };
    },
    astra_genai_video_status: async (args) => text(JSON.stringify(await getGenaiVideoStatus(genaiVideoStatusSchema.parse(args)))),
    astra_text2video: async (args) => {
        const result = await astraVideo.generateFromText(parseArgs(astraVideo.astraText2VideoSchema, args));
        return text(astraVideoReport('Video generated on the ASTRA video API', result));
    },
    astra_img2video: async (args) => {
        const parsed = parseArgs(astraVideo.astraImg2VideoSchema, args);
        const result = await astraVideo.generateFromImage(parsed);
        const frames = parsed.lastFramePath
            ? `\nFrames: ${parsed.firstFramePath} → ${parsed.lastFramePath}`
            : `\nFirst frame: ${parsed.firstFramePath}`;
        return text(`${astraVideoReport('Video generated from a still on the ASTRA video API', result)}${frames}`);
    },
    astra_keyframe_video: async (args) => {
        const parsed = parseArgs(astraVideo.astraKeyframeVideoSchema, args);
        const result = await astraVideo.generateFromKeyframes(parsed);
        const pins = parsed.images.map((image) => `  frame ${image.frameIdx}: ${image.imagePath}`).join('\n');
        return text(`${astraVideoReport('Video generated through keyframes on the ASTRA video API', result)}\nKeyframes:\n${pins}`);
    },
    astra_audio2video: async (args) => {
        const parsed = parseArgs(astraVideo.astraAudio2VideoSchema, args);
        const result = await astraVideo.generateFromAudio(parsed);
        return text(`${astraVideoReport('Video generated from audio on the ASTRA video API', result)}\nAudio: ${parsed.audioPath ?? 'reused upload'}\naudioUploadId: ${result.audioUploadId}\nAudio expires at: ${result.audioExpiresAt ?? 'unknown (reused upload or metadata unavailable)'}\nAudio duration (seconds): ${result.audioDuration ?? 'unknown (reused upload or metadata unavailable)'}${speechSyncReport(result.speechSync)}`);
    },
    astra_video_list_uploads: async (args) => {
        astraVideo.astraVideoListUploadsSchema.parse(args);
        try {
            return text(JSON.stringify(await astraVideo.listUploads()));
        }
        catch (error) {
            return text(error instanceof Error ? error.message : 'ASTRA upload listing failed', true);
        }
    },
    astra_video_capabilities: async (args) => {
        parseArgs(astraVideo.astraVideoCapabilitiesSchema, args);
        try {
            return text(JSON.stringify(await astraVideo.getCapabilities()));
        }
        catch (error) {
            return text(error instanceof Error ? error.message : 'ASTRA capabilities lookup failed', true);
        }
    },
    astra_video_delete_upload: async (args) => {
        const parsed = parseArgs(astraVideo.astraVideoDeleteUploadSchema, args);
        try {
            return text(JSON.stringify(await astraVideo.deleteUpload(parsed)));
        }
        catch (error) {
            return text(error instanceof Error ? error.message : 'ASTRA upload deletion failed', true);
        }
    },
    astra_ic_lora: async (args) => {
        const parsed = parseArgs(astraVideo.astraIcLoraSchema, args);
        const result = await astraVideo.generateIcLora(parsed);
        return text(`${astraVideoReport('Video generated through an IC-LoRA adapter on the ASTRA video API', result)}` +
            `\nAdapter: ${parsed.adapter}\nReference: ${parsed.referencePath}` +
            (parsed.conditioningMaskPath ? `\nConditioning mask: ${parsed.conditioningMaskPath}` : ''));
    },
    video_upscale_catalog: async (args) => text(JSON.stringify(upscaleCatalog(args), null, 2)),
    video_upscale_start: async (args) => text(JSON.stringify(startUpscale(args), null, 2)),
    video_upscale_job: async (args) => text(JSON.stringify(controlUpscale(args), null, 2)),
    astra_video_upscale: async (args) => {
        const result = await astraVideo.upscaleVideo(parseArgs(astraVideo.astraVideoUpscaleSchema, args));
        return text(`${astraVideoReport('Clip upscaled 2x through pixel-upscaler-x2 on the ASTRA video API', result)}` +
            `\nSource: ${result.source.path} (${result.source.width}x${result.source.height}, ${result.source.frames} frames)` +
            `\nDropped trailing frames: ${result.droppedFrames}\nAudio: ${result.audio}\nReview: not_reviewed — compare identity, mouths and props with the source` +
            (result.storyboardUpdate.warning ? `\nStoryboard: ${result.storyboardUpdate.warning}` : ''));
    },
    astra_video_retake: async (args) => {
        const parsed = parseArgs(astraVideo.astraVideoRetakeSchema, args);
        const result = await astraVideo.retakeVideo(parsed);
        return text(`${astraVideoReport('Span re-rolled on the ASTRA video API', result)}` +
            `\nSource: ${parsed.sourceVideoPath}\nSpan: ${parsed.startTime}s → ${parsed.endTime}s` +
            '\nSize and length are inherited from the source.');
    },
    // ── video generation (Seedance) — saves the mp4 locally, returns path + meta text ──
    // The billed tokens (completionTokens) come back too — this value is the vendor's
    // billing basis, not a rate-sheet estimate, so per-episode cost tallies should
    // record this number.
    // Hosted vendors through the common layer (vendor-video.ts).
    minimax_img2video: async (args) => vendorReport(await generateMinimaxVideo(parseArgs(minimaxImg2VideoSchema, args))),
    minimax_reference: async (args) => vendorReport(await generateMinimaxVideo(parseArgs(minimaxReferenceSchema, args))),
    heygen_img2video: async (args) => vendorReport(await generateHeygenVideo(parseArgs(heygenImg2VideoSchema, args))),
    heygen_reference: async (args) => vendorReport(await generateHeygenVideo(parseArgs(heygenReferenceSchema, args))),
    modelark_portrait_register: async (args) => {
        try {
            return text(JSON.stringify(await ensurePortrait(parseArgs(portraitAssetSchema, args))));
        }
        catch (error) {
            if (error instanceof PortraitError)
                return seedancePreflightError(error.report);
            throw error;
        }
    },
    seedance_text2video: async (args) => {
        const result = await seedance.generateFromText(parseArgs(seedance.seedanceText2VideoSchema, args));
        if (result.inputProblem)
            return seedancePreflightError(result.inputProblem);
        if (!result.success)
            return { ...text(`Seedance video generation failed: ${result.error}`, true), terminal: result.terminal === true };
        return text(`Video generated successfully!\n\nFile: ${result.videoPath}\n${seedanceMeta(result)}\nPrompt: ${result.prompt}`);
    },
    seedance_img2video: async (args) => {
        const result = await seedance.generateFromImage(parseArgs(seedance.seedanceImg2VideoSchema, args));
        if (result.inputProblem)
            return seedancePreflightError(result.inputProblem);
        if (result.portraitProblem)
            return seedancePreflightError(result.portraitProblem);
        if (!result.success)
            return { ...text(`Seedance video generation from image failed: ${result.error}`, true), terminal: result.terminal === true };
        const lastImageInfo = result.lastImage ? `\nLast Frame Image: ${result.lastImage}` : '';
        const modeInfo = result.lastImage ? ' (frame interpolation mode)' : '';
        return text(`Video generated from image${modeInfo} successfully!\n\nOutput: ${result.videoPath}\nFirst Frame Image: ${result.sourceImage}${lastImageInfo}\n${seedanceMeta(result)}\nPrompt: ${result.prompt}`);
    },
    seedance_reference: async (args) => {
        const result = await seedance.generateWithReferences(parseArgs(seedance.seedanceReferenceSchema, args));
        if (result.inputProblem)
            return seedancePreflightError(result.inputProblem);
        if (result.originalProblem)
            return seedancePreflightError(result.originalProblem);
        if (result.portraitProblem)
            return seedancePreflightError(result.portraitProblem);
        if (!result.success)
            return { ...text(`Seedance video generation with references failed: ${result.error}`, true), terminal: result.terminal === true,
                structuredContent: { stage: 'seedance_generation', submission: result.taskId ? 'accepted' : result.terminal ? 'rejected' : 'unknown',
                    taskId: result.taskId, message: result.error } };
        const refImagesInfo = result.referenceImages?.length
            ? `\nReference Images (${result.referenceImages.length}):\n  - ${result.referenceImages.join('\n  - ')}`
            : '';
        const refAudioInfo = result.referenceAudios?.length
            ? `\nReference Audio (${result.referenceAudios.length}):\n  - ${result.referenceAudios.join('\n  - ')}`
            : '';
        const refVideoInfo = result.referenceVideos?.length
            ? `\nReference Videos (${result.referenceVideos.length}, ${result.referenceVideoSeconds ?? '?'}s billed as input${result.referenceVideoRoute ? `, served by ${result.referenceVideoRoute}` : ''}):\n  - ${result.referenceVideos.join('\n  - ')}`
            : '';
        return text(`Video generated with references successfully!\n\nOutput: ${result.videoPath}${refImagesInfo}${refVideoInfo}${refAudioInfo}\n${seedanceMeta(result)}\nPrompt: ${result.prompt}`);
    },
    // ── speech synthesis (Gemini TTS) — saves the wav locally, returns path + meta text ──
    // Returns the script length, not the full text — echoing a 16k-char script back
    // just burns the caller's context, and it's a string they already sent, so it
    // carries no information.
    tts_review_final: async (args) => {
        const result = await reviewFinalSpeech(parseArgs(finalSpeechSchema, args));
        return text(JSON.stringify(result, null, 2), result.success !== true);
    },
    tts_elevenlabs_dictionary: async (args) => {
        const result = await elevenlabs.createElevenLabsDictionary(parseArgs(elevenlabs.elevenLabsDictionarySchema, args));
        return text(JSON.stringify(result, null, 2));
    },
    tts_generate_checked: async (args) => {
        const result = await generateCheckedSpeech(parseArgs(checkedSpeechSchema, args));
        return text(JSON.stringify(result, null, 2), result.success !== true);
    },
    tts_catalog: async (args) => text(JSON.stringify(speechCatalog(args), null, 2)),
    tts_plan: async (args) => text(JSON.stringify(planSpeech(args), null, 2)),
    tts_execute: async (args) => {
        const result = await executeSpeechPlan(args);
        return text(JSON.stringify(result, null, 2), !result.success);
    },
    tts_status: async (args) => text(JSON.stringify(speechStatus(args), null, 2)),
    tts_route: async (args) => {
        const result = await routeSpeech(speechRouteSchema.parse(args));
        return text(JSON.stringify(result, null, 2), 'success' in result && result.success === false);
    },
    tts_generate: async (args) => {
        const request = parseArgs(tts.ttsGenerateSchema, args);
        const result = await tts.generateSpeech(request);
        if (!result.success)
            return text(`TTS generation failed: ${result.error}`, true);
        const style = request.stylePrompt ? `\nStyle: ${request.stylePrompt}` : '';
        return text(`Audio generated successfully!\n\nFile: ${result.audioPath}\nVoice: ${result.voiceName}\nModel: ${result.model}\nTemperature: ${request.temperature}${style}\nText length: ${request.text.length} chars`);
    },
    tts_gemini_38: async (args) => {
        const request = parseArgs(tts.gemini38TtsSchema, args);
        const result = await tts.generateGemini38Speech(request);
        if (!result.success)
            return text(`Gemini 3.8 TTS generation failed: ${result.error}`, true);
        const totalChars = request.turns.reduce((sum, turn) => sum + turn.text.length, 0);
        const voiceInfo = request.speakers
            ? `Speakers:\n${request.speakers.map((speaker) => `  - ${speaker.speaker}: ${speaker.voice}`).join('\n')}`
            : `Voice: ${request.voice}`;
        return text(`Gemini 3.8 audio generated successfully!\n\nFile: ${result.audioPath}\nModel: ${result.model}\n${voiceInfo}\nTurns: ${request.turns.length}\nText length: ${totalChars} chars\nProvider usage receipt: ${result.usageReceiptPath} (reported usage or explicit not_reported; not an invoice)`);
    },
    tts_multi_speaker: async (args) => {
        const request = parseArgs(tts.ttsMultiSpeakerSchema, args);
        const result = await tts.generateDialogue(request);
        if (!result.success)
            return text(`Multi-speaker TTS generation failed: ${result.error}`, true);
        const speakerInfo = request.speakers.map((s) => `  - ${s.speakerName}: ${s.voiceName}`).join('\n');
        return text(`Multi-speaker audio generated successfully!\n\nFile: ${result.audioPath}\nModel: ${result.model}\nSpeakers:\n${speakerInfo}\nScript length: ${request.script.length} chars`);
    },
    // Local synthesis (Supertonic) — runs on-device as a subprocess. No key, network, or quota.
    tts_voice_design: async (args) => {
        const result = await designGeminiVoice(voiceDesignSchema.parse(args));
        return text(JSON.stringify(result, null, 2), !result.success);
    },
    tts_list_voices: async (args) => text(JSON.stringify(await tts.listTtsVoices(tts.ttsVoicesSchema.parse(args)), null, 2)),
    // ── speech synthesis (ElevenLabs) — REST, saves the file locally, returns path + measured cost ──
    // character-cost is the vendor's billing header, so it is reported as measured rather
    // than estimated from a price sheet (the same reasoning as Seedance's token count).
    sfx_elevenlabs_generate: async (args) => {
        const request = parseArgs(elevenlabs.elevenLabsSfxSchema, args);
        const result = await elevenlabs.generateElevenLabsSoundEffect(request);
        if (!result.success)
            return { ...(result.submitted === false ? { metered: { durationSeconds: 0 } } : {}),
                ...text(`ElevenLabs sound effect generation failed: ${result.error}`, true) };
        return { metered: { durationSeconds: result.reused ? 0 : result.durationSeconds }, ...text(`Sound effect ${result.reused ? 'reused from catalog' : 'generated successfully'}!\n\nFile: ${result.audioPath}\nProvenance: ${result.sidecarPath}\n` +
                `Engine: ElevenLabs ${result.model}\nFormat: ${result.outputFormat}${elevenlabsFormatNote(result.outputFormat)}\n` +
                (result.durationSeconds !== undefined ? `Duration: ${result.durationSeconds}s (measured — the ledger quantity for sfx.elevenlabs)\n` : '') +
                (result.estimatedUsd !== undefined ? `Estimated cost: $${result.estimatedUsd} at $${elevenlabs.ELEVENLABS_SFX_USD_PER_MINUTE.toFixed(2)} per minute of generated audio\n` : '') +
                (result.latencyMs !== undefined ? `Vendor latency: ${result.latencyMs} ms\n` : '') +
                (result.requestId ? `Request ID: ${result.requestId}\n` : '') +
                `Prompt: ${request.text}` +
                (request.durationSeconds !== undefined ? ` · ${request.durationSeconds}s requested` : ' · length chosen by the vendor') +
                (request.loop ? ' · loop' : '') +
                `\nNext: for a channel asset, register it — python3 skills/channel/references/resolve-asset.py --ensure data/<channel> sfx <id> audio/sfx/<id>.wav "elevenlabs ${result.model} · see <id>.json"`) };
    },
    tts_elevenlabs_generate: async (args) => {
        const request = parseArgs(elevenlabs.elevenLabsGenerateSchema, args);
        const result = await elevenlabs.generateElevenLabsSpeech(request);
        if (!result.success)
            return text(`ElevenLabs TTS generation failed: ${result.error}`, true);
        return { metered: { characterCost: result.characterCost }, ...text(`Audio generated successfully!\n\nFile: ${result.audioPath}\nEngine: ElevenLabs ${result.model}\n` +
                `Voice: ${request.voiceId}\nFormat: ${result.outputFormat}${elevenlabsFormatNote(result.outputFormat)}\n` +
                elevenlabsMeta(result) +
                `Text length: ${request.text.length} chars`) };
    },
    tts_elevenlabs_dialogue: async (args) => {
        const request = parseArgs(elevenlabs.elevenLabsDialogueSchema, args);
        const result = await elevenlabs.generateElevenLabsDialogue(request);
        if (!result.success)
            return text(`ElevenLabs dialogue generation failed: ${result.error}`, true);
        const voices = new Set(request.inputs.map((line) => line.voiceId));
        const totalChars = request.inputs.reduce((sum, line) => sum + line.text.length, 0);
        return { metered: { characterCost: result.characterCost }, ...text(`Dialogue audio generated successfully!\n\nFile: ${result.audioPath}\nEngine: ElevenLabs ${result.model}\n` +
                `Lines: ${request.inputs.length} (${voices.size} voices)\nFormat: ${result.outputFormat}${elevenlabsFormatNote(result.outputFormat)}\n` +
                elevenlabsMeta(result) +
                (result.voiceSegments !== undefined ? `Voice segments: ${result.voiceSegments}\n` : '') +
                `Script length: ${totalChars} chars`) };
    },
    tts_elevenlabs_voices: async (args) => {
        const request = parseArgs(elevenlabs.elevenLabsVoicesSchema, args);
        const result = await elevenlabs.listElevenLabsVoices(request);
        if (!result.success)
            return text(`ElevenLabs voice listing failed: ${result.error}`, true);
        const voices = result.voices ?? [];
        const lines = voices.map((voice) => {
            const labels = Object.entries(voice.labels)
                .map(([key, value]) => `${key}=${value}`)
                .join(' ');
            const langs = voice.verifiedLanguages.length ? ` · languages: ${voice.verifiedLanguages.join(',')}` : '';
            const desc = voice.description ? ` — ${voice.description.slice(0, 120)}` : '';
            return `  - ${voice.name} — ${voice.voiceId} · ${voice.category ?? 'unknown'}${labels ? ` · ${labels}` : ''}${langs}${desc}${voice.previewUrl ? ` · preview: ${voice.previewUrl}` : ''}`;
        });
        const filter = [request.search ? `search="${request.search}"` : '', request.category ? `category=${request.category}` : '']
            .filter(Boolean)
            .join(', ');
        const sub = result.subscription;
        const subLine = sub
            ? `Plan: ${sub.tier ?? '?'} (${sub.status ?? '?'}) — ${sub.characterCount ?? '?'} / ${sub.characterLimit ?? '?'} characters used this cycle` +
                `${sub.resetsAt ? `, resets ${sub.resetsAt.slice(0, 10)}` : ''}` +
                `${sub.tier === 'free' ? ' — FREE tier: output is non-commercial and needs attribution' : ''}\n`
            : 'Plan: not readable with this key (needs user_read) — check the tier at https://elevenlabs.io/app/subscription before publishing commercially\n';
        return text(`ElevenLabs voices — ${voices.length} shown${result.totalCount !== undefined ? ` of ${result.totalCount}` : ''}${filter ? ` (${filter})` : ''}` +
            `${result.hasMore ? `, nextPageToken: ${result.nextPageToken ?? '(missing token)'}` : ''}:\n\n${lines.join('\n') || '  (none)'}\n\n` +
            subLine +
            `Pin the chosen voice_id in data/<slug>/profile.md §2 — the legacy premade voices retire 2026-12-31.`);
    },
    // Local transcription (Qwen3-ASR) — on-device via subprocess. No key, no network, no billing.
    stt_local_transcribe: async (args) => {
        const request = parseArgs(qwen3asr.qwen3AsrTranscribeSchema, args);
        const result = await qwen3asr.transcribeLocal(request);
        if (!result.success)
            return text(`Local transcription failed: ${result.error}`, true);
        const preview = (result.text || '').length > 4000 ? `${(result.text || '').slice(0, 4000)}\n…(truncated — full text in the JSON)` : result.text || '';
        return text(`Audio transcribed locally!\n\nFile: ${result.transcriptPath}\nEngine: Qwen3-ASR via mlx-qwen3-asr (on-device)\n` +
            `Model: ${result.model}\nLanguage: ${result.language}\n` +
            `Segments: ${result.segments?.length ?? 0}\n` +
            `Elapsed: ${result.elapsedSeconds}s\n\nTranscript:\n${preview}`);
    },
    // ── Blender bridge — previz camera and blocking on the local Blender (no key, no network) ──
    blender_scene_read: async (args) => {
        const r = await blender.readScene(parseArgs(blender.blenderSceneReadSchema, args));
        if (!r.success)
            return text(`Blender scene read failed: ${r.error}`, true);
        return text(`Blender scene read (nothing changed).\n\n${blender.describeScene(r.scene)}`);
    },
    blender_scene_build: async (args) => {
        const request = parseArgs(blender.blenderSceneBuildSchema, args);
        const r = await blender.buildScene(request);
        if (!r.success)
            return text(`Blender scene build failed: ${r.error}`, true);
        const built = (r.scene.built ?? []).map((b) => (b.kind ? `${b.name} (${b.kind})` : `${b.name} (glb, ${b.objects} objects)`));
        return text(`Blender previz set ${request.reset ? 'built' : 'extended'} — ${built.length} added${built.length ? `: ${built.join(', ')}` : ''}.\n` +
            `Next: blender_camera_set to frame it, then render a local preview only on user request.\n\n${blender.describeScene(r.scene)}`);
    },
    blender_camera_set: async (args) => {
        const r = await blender.setCamera(parseArgs(blender.blenderCameraSetSchema, args));
        if (!r.success)
            return text(`Blender camera set failed: ${r.error}`, true);
        const keys = r.scene.applied?.keyframes ?? [];
        return text(`Camera "${r.scene.applied?.camera ?? 'Camera'}" ${keys.length ? `keyed at frames [${keys.join(', ')}]` : 'set as a static shot'}.\n` +
            `Only on explicit request for local review, use blender_render_previz and open the stills; iterate in numbers.\n\n${blender.describeScene(r.scene)}`);
    },
    blender_object_animate: async (args) => {
        const r = await blender.animateObject(parseArgs(blender.blenderObjectAnimateSchema, args));
        if (!r.success)
            return text(`Blender object animate failed: ${r.error}`, true);
        const keys = r.scene.applied?.keyframes ?? [];
        return text(`Object "${r.scene.applied?.object}" keyed at frames [${keys.join(', ')}].\n\n${blender.describeScene(r.scene)}`);
    },
    blender_pose_key: async (args) => {
        const r = await blender.poseKey(parseArgs(blender.blenderPoseKeySchema, args));
        if (!r.success)
            return text(`Blender pose key failed: ${r.error}`, true);
        const a = r.scene.applied;
        const keys = a?.keyframes ?? [];
        return text(`Person "${a?.object}" posed — ${blender.describeKeys(keys)} on ${a?.bones?.length ?? 0} bones (${(a?.bones ?? []).join(', ')}).\n` +
            `At frame ${keys[keys.length - 1]}: ${blender.describeTails(a?.tails)}\n` +
            `Only on explicit request for local review, use blender_render_previz and open the stills; the landmark line above says where the hands and feet are, so iterate in numbers.\n\n${blender.describeScene(r.scene)}`);
    },
    blender_motion_import: async (args) => {
        const r = await blender.importMotion(parseArgs(blender.blenderMotionImportSchema, args));
        if (!r.success)
            return text(`Blender motion import failed: ${r.error}`, true);
        const a = r.scene.applied;
        const m = a?.motion;
        const [first, last] = a?.keyframes ?? [0, 0];
        const mapped = Object.entries(m?.mapped ?? {}).map(([c, s]) => `${c} ← ${s}`);
        return text(`Motion retargeted onto "${a?.object}" (${a?.rig}) — scene frames ${first}–${last} (${m?.frames} keys, one per frame).\n` +
            `Source: ${m?.source} · ${m?.sourceBones} bones · ${m?.sourceSeconds}s @ ${m?.sourceFps} fps; slice ${m?.fromSeconds}–${m?.toSeconds}s at speed ${m?.speed}${m?.loop ? ', looped' : ''} · root motion ${m?.rootMotion} · scale ×${m?.heightRatio} · facing turned ${m?.yawDeg}°\n` +
            `Matched ${mapped.length}/${blender.BLENDER_RIG_BONES.length} bones: ${mapped.join(', ')}\n` +
            `${m?.unmapped?.length ? `Unmatched (hold rest relative to parent): ${m.unmapped.join(', ')}\n` : ''}` +
            `At frame ${first}: ${blender.describeTails(a?.tails)}\nAt frame ${last}: ${blender.describeTails(a?.tailsEnd)}\n` +
            `Only on explicit request for local review, use blender_render_previz to watch it; blender_object_animate on the root for the path across the floor.\n\n${blender.describeScene(r.scene)}`);
    },
    blender_render_previz: async (args) => {
        const r = await blender.renderPreviz(parseArgs(blender.blenderRenderPrevizSchema, args));
        if (!r.success)
            return text(`Blender previz render failed: ${r.error}`, true);
        const skipped = r.skippedStills.length ? `\nSkipped stills (outside frames ${r.frameStart}–${r.frameEnd}): ${r.skippedStills.join(', ')}` : '';
        return text(`Previz rendered.\n\nFile: ${r.videoPath}\nStills: ${r.stillPaths.join(', ') || '(none)'}${skipped}\n` +
            `Engine: ${r.engine} · ${r.width}×${r.height} @ ${r.fps} fps · frames ${r.frameStart}–${r.frameEnd} (${r.frames} = ${r.seconds}s)\n` +
            `Render time: ${r.elapsedSeconds}s\n\n` +
            `Open the stills before judging the move — the stamp shows frame, camera and lens. The clip is a camera and blocking plan, not appearance.`);
    },
    music_generate_song: async (args) => {
        try {
            const r = await generateLyriaSong(args);
            return { ...text(JSON.stringify(r)), musicReceipt: { audioPath: r.audioPath, requestId: r.providerId } };
        }
        catch (error) {
            if (error instanceof LyriaSongError) {
                return {
                    ...text(`Lyria song generation failed: ${error.message}`, true),
                    terminal: error.terminal,
                    ...(error.providerId ? { musicReceipt: { requestId: error.providerId } } : {}),
                };
            }
            throw error;
        }
    },
    music_elevenlabs_generate: async (args) => { const r = await generateElevenMusic(args); return { ...text(JSON.stringify(r)), musicReceipt: { audioPath: r.audioPath, requestId: r.providerId } }; },
    // ── music generation (Lyria) — 30s batch clip / streaming with an exact duration ──
    music_generate_clip: async (args) => {
        const result = await music.generateClip(parseArgs(music.musicClipSchema, args));
        if (!result.success)
            return text(`Clip music generation failed: ${result.error}`, true);
        return text(`Music clip generated successfully!\n\nFile: ${result.audioPath}\nModel: ${result.model}\nDuration: 30 seconds (fixed)\nPrompt: ${result.prompt}\n\n` +
            `44.1kHz stereo MP3. Lyria 3 is non-deterministic — if this BGM will be reused, keep this file as an asset (the same prompt won't produce the same track again).`);
    },
    music_generate: async (args) => {
        const request = parseArgs(music.musicGenerateSchema, args);
        const result = await music.generateSimple(request);
        if (!result.success)
            return text(`Music generation failed: ${result.error}`, true);
        const settings = [
            request.genre && `genre: ${request.genre}`,
            request.mood && `mood: ${request.mood}`,
            request.instruments?.length && `instruments: ${request.instruments.join(', ')}`,
            request.bpm && `bpm: ${request.bpm}`,
        ].filter(Boolean);
        const settingsInfo = settings.length > 0 ? `\nSettings: ${settings.join(', ')}` : '';
        return text(`Music generated successfully!\n\nFile: ${result.audioPath}\nModel: ${result.model}\nDuration: ${result.durationSeconds} seconds\nPrompt: ${result.prompt}${settingsInfo}\n\n48kHz stereo 16-bit WAV.`);
    },
    music_generate_advanced: async (args) => {
        const request = parseArgs(music.musicAdvancedSchema, args);
        const result = await music.generateAdvanced(request);
        if (!result.success)
            return text(`Advanced music generation failed: ${result.error}`, true);
        const promptInfo = request.prompts.map((p) => `  - "${p.text}" (weight: ${p.weight ?? 1.0})`).join('\n');
        const configInfo = request.config
            ? `\nConfig: ${Object.entries(request.config)
                .filter(([, value]) => value !== undefined)
                .map(([key, value]) => `${key}: ${value}`)
                .join(', ')}`
            : '';
        return text(`Advanced music generated successfully!\n\nFile: ${result.audioPath}\nModel: ${result.model}\nDuration: ${result.durationSeconds} seconds\n\nWeighted Prompts:\n${promptInfo}${configInfo}\n\n48kHz stereo 16-bit WAV.`);
    },
    capability_status: async () => text(renderCapabilityStatus()),
    music_list_options: async () => {
        const bullets = (items) => items.map((item) => `  - ${item}`).join('\n');
        return text(`Suggested Music Generation Options (non-exhaustive — free text is accepted everywhere):\n\n` +
            `GENRES (${music.MUSIC_GENRES.length} suggestions):\n${bullets(music.MUSIC_GENRES)}\n\n` +
            `MOODS (${music.MUSIC_MOODS.length} suggestions):\n${bullets(music.MUSIC_MOODS)}\n\n` +
            `INSTRUMENTS (${music.MUSIC_INSTRUMENTS.length} suggestions):\n${bullets(music.MUSIC_INSTRUMENTS)}\n\n` +
            `TIPS for better results:\n` +
            `- Combine genre + mood for more specific output (e.g., "calm jazz", "energetic techno")\n` +
            `- Specify instruments for desired sound palette\n` +
            `- Use BPM to control tempo (60=slow, 120=moderate, 180=fast)\n` +
            `- Write the dramatic trigger and leave space for spoken words.\n` +
            `- Use music_plan for the brief, then use music_execute for the latest Google Lyria model. Keep the cue pending if unavailable.\n` +
            `- Attach the selected download, interaction ID and SHA-256 to the named cue.`);
    },
    // ── music generation (Suno / sunoapi.org) ──
    suno_generate: async (args) => {
        const request = parseArgs(suno.sunoGenerateSchema, args);
        const result = await suno.generateMusic(request);
        if (!result.success)
            return { musicReceipt: { requestId: result.taskId }, ...text(`Suno generation failed: ${result.error}`, true), terminal: result.terminal === true };
        const tracks = result.tracks ?? [];
        const lines = tracks.map((track, index) => `  ${index + 1}. ${track.audioPath}` +
            (track.title ? `  "${track.title}"` : '') +
            (track.durationSeconds ? `  ${Math.round(track.durationSeconds)}s` : '') +
            (track.tags ? `  [${track.tags}]` : ''));
        return { musicReceipt: { requestId: result.taskId, audioPath: result.audioPath }, ...text(`Suno tracks generated.\n\nPrimary: ${result.audioPath}\nModel: ${result.model}\nTask: ${result.taskId}\nTracks (${tracks.length}):\n${lines.join('\n')}\n\n` +
                `Remote URLs expire in 14 days — these local files are the keepers. ` +
                `Managed execution decodes the selected track to the final WAV path.`) };
    },
    suno_generate_sound: async (args) => {
        const request = parseArgs(suno.sunoSoundSchema, args);
        const result = await suno.generateSound(request);
        if (!result.success)
            return text(`Suno sound generation failed: ${result.error}`, true);
        const tracks = result.tracks ?? [];
        const lines = tracks.map((track, index) => `  ${index + 1}. ${track.audioPath}`);
        return text(`Suno sound generated.\n\nFile: ${result.audioPath}\nModel: ${result.model}\nTask: ${result.taskId}\nTracks:\n${lines.join('\n')}\n\n` +
            `Loop-friendly bed. The builder stretches it with -stream_loop.`);
    },
    suno_generate_lyrics: async (args) => {
        const request = parseArgs(suno.sunoLyricsSchema, args);
        const result = await suno.generateLyrics(request);
        if (!result.success)
            return text(`Suno lyrics generation failed: ${result.error}`, true);
        const blocks = (result.lyrics ?? []).map((item, index) => {
            const heading = item.title ? `Variant ${index + 1} — ${item.title}` : `Variant ${index + 1}`;
            return `${heading}\n${item.text}`;
        });
        return text(`Suno lyrics generated (${result.lyrics?.length ?? 0} variants). Task: ${result.taskId}\n\n${blocks.join('\n\n---\n\n')}\n\n` +
            `To sing them in custom mode, pass the chosen lyrics as suno_generate prompt (customMode=true, instrumental=false, style+title required).`);
    },
    suno_credits: async () => {
        const result = await suno.getCredits();
        if (!result.success)
            return text(`Suno credits lookup failed: ${result.error}`, true);
        return text(`Suno remaining credits: ${result.credits}\n\n` +
            `suno_generate uses about 12 credits per call (≈ $0.06 at the $5/1000 pack). Less than that means top up first.`);
    },
    // ── direct SNS publishing to our own accounts (per-platform tools — public immediately; call after HITL approval) ──
    threads_draft_create: async (args) => text(JSON.stringify(createThreadsDraft(args))),
    threads_review_submit: async (args) => text(JSON.stringify(submitThreadsReview(args))),
    threads_publish: async (args) => {
        const input = gateCall('threads_publish', args, () => parseArgs(threadsPublishSchema, args));
        let styleWarnings;
        if (input.draftId)
            styleWarnings = checkThreadsGate(input).styleWarnings;
        else
            checkThreadsEpisode(input);
        // Style findings are suggestions: returned with the result, never a reason to withhold the post.
        const note = (head) => styleWarnings?.length ? `${head}\nStyle suggestions (not blocking):\n${styleWarnings.join('\n')}` : head;
        if (input.dryRun)
            return fromApi({ ok: true, status: 200, body: JSON.stringify({ platform: 'THREADS', postId: '', dryRun: true, gatePassed: true, styleWarnings }) }, note('Dry run: no publishing API called.'));
        return fromApi(await sns.publishThreadsWithSelfReply(input), note(SNS_PUBLISHED_NOTE));
    },
    instagram_publish: async (args) => {
        const input = parseArgs(instagramPublishSchema, args);
        return fromApi(await sns.publishInstagram(input.videoUrl
            ? {
                caption: input.caption,
                videoUrl: input.videoUrl,
                shareToFeed: input.shareToFeed,
                thumbOffsetMs: input.thumbOffsetMs,
                coverUrl: input.coverUrl,
                isAiGenerated: input.isAiGenerated,
                channel: input.channel,
            }
            : { caption: input.caption, imageUrls: input.imageUrls, channel: input.channel }), SNS_PUBLISHED_NOTE);
    },
    facebook_captions: async (args) => {
        const input = parseArgs(z.object({
            action: z.enum(['list', 'add']), channel: channelSlugSchema.unwrap(),
            videoId: z.string().regex(/^\d+$/), expectedPageId: z.string().regex(/^\d+$/),
            tracks: z.array(z.object({ filePath: z.string().min(1), locale: z.string().regex(/^[a-z]{2}_[A-Z]{2}$/) })).min(1).optional(),
        }), args);
        return fromApi(await sns.facebookCaptions(input));
    },
    facebook_publish: async (args) => {
        const input = parseArgs(facebookPublishSchema, args);
        return fromApi(await sns.publishFacebook(input.videoUrl
            ? {
                caption: input.caption,
                videoUrl: input.videoUrl,
                captionFilePath: input.captionFilePath,
                captionLocale: input.captionLocale,
                captionFiles: input.captionFiles,
                reel: input.reel,
                isAiGenerated: input.isAiGenerated,
                thumbnailFilePath: input.thumbnailFilePath,
                channel: input.channel,
            }
            : { caption: input.caption, imageUrls: input.imageUrls, linkUrl: input.linkUrl, channel: input.channel, thumbnailFilePath: input.thumbnailFilePath }), SNS_PUBLISHED_NOTE);
    },
    facebook_comment: async (args) => {
        const input = parseArgs(facebookCommentSchema, args);
        return fromApi(await sns.commentFacebook(input), SNS_PUBLISHED_NOTE);
    },
    youtube_publish: async (args) => {
        const input = parseArgs(youtubePublishSchema, args);
        return fromApi(await sns.publishYoutube({
            videoFilePath: await h3UploadPath(input.videoFilePath, input.h3DeliveryLevel),
            title: input.title,
            description: input.caption,
            privacyStatus: input.privacyStatus,
            thumbnailFilePath: input.thumbnailFilePath,
            captionFilePath: input.captionFilePath,
            captionLanguage: input.captionLanguage,
            captionTracks: input.captionTracks,
            categoryId: input.categoryId,
            madeForKids: input.madeForKids,
            containsSyntheticMedia: input.containsSyntheticMedia,
            defaultLanguage: input.defaultLanguage,
            defaultAudioLanguage: input.defaultAudioLanguage,
            channel: input.channel,
        }), SNS_PUBLISHED_NOTE);
    },
    youtube_update: async (args) => {
        const input = parseArgs(youtubeUpdateSchema, args);
        // dryRun changes nothing, so the publish notice is not attached.
        return fromApi(await sns.youtubeUpdate(input), input.dryRun ? undefined : SNS_PUBLISHED_NOTE);
    },
    youtube_insights: async (args) => {
        const input = parseArgs(youtubeInsightsSchema, args);
        return fromApi(await sns.youtubeInsights(input));
    },
    // ── Instagram growth queries (read-only — the grow-instagram skill calls these every tick) ──
    instagram_insights: async (args) => {
        const input = parseArgs(instagramInsightsSchema, args);
        return fromApi(await sns.instagramInsights(input));
    },
    content_feedback: async (args) => {
        const input = parseArgs(contentFeedbackSchema, args);
        return fromApi(await contentFeedback(input));
    },
    youtube_topic_scout: async (args) => {
        const input = parseArgs(youtubeTopicScoutSchema, args);
        return fromApi(await youtubeTopicScout(input));
    },
    sns_issue_scout: async (args) => {
        const input = parseArgs(snsIssueScoutSchema, args);
        return fromApi(await snsScout.snsIssueScout(input));
    },
    tiktok_auth: async (args) => text(JSON.stringify(await tiktok.tiktokAuth(args))),
    tiktok_creator_info: async (args) => text(JSON.stringify(await tiktok.tiktokCreatorInfo(args))),
    tiktok_upload: async (args) => text(JSON.stringify(await tiktok.tiktokPublish(args, 'upload'))),
    tiktok_publish: async (args) => text(JSON.stringify(await tiktok.tiktokPublish(args, 'direct'))),
    tiktok_status: async (args) => text(JSON.stringify(await tiktok.tiktokStatus(args))),
    tiktok_videos: async (args) => text(JSON.stringify(await tiktok.tiktokVideos(args))),
    sns_account_check: async (args) => {
        const input = parseArgs(accountCheckSchema, args);
        return fromApi(await sns.checkAccounts(input.channel));
    },
    // ── incoming-comment management (inbox is read-only; replies and hides go public immediately) ──
    sns_comment_inbox: async (args) => {
        const input = parseArgs(commentInboxSchema, args);
        return fromApi(await sns.commentInbox(input));
    },
    sns_comment_reply: async (args) => {
        const isThreads = !!args && typeof args === 'object' && 'platform' in args && args.platform === 'THREADS';
        const input = isThreads
            ? gateCall('sns_comment_reply', args, () => parseArgs(commentReplySchema, args))
            : parseArgs(commentReplySchema, args);
        if (input.platform === 'THREADS') {
            return ROUTES.threads_publish({ caption: input.message, replyToId: input.commentId,
                channel: input.channel, draftId: input.draftId, dryRun: input.dryRun });
        }
        return fromApi(await sns.replyToComment(input), SNS_PUBLISHED_NOTE);
    },
    sns_comment_moderate: async (args) => {
        const input = parseArgs(commentModerateSchema, args);
        return fromApi(await sns.moderateComment(input), 'Moderation applied — this is already live on the platform.');
    },
    // ── Threads growth queries (read-only — the grow-threads skill calls these every tick) ──
    threads_insights: async (args) => {
        const input = parseArgs(threadsInsightsSchema, args);
        return fromApi(await sns.threadsInsights(input));
    },
    threads_search: async (args) => {
        const input = parseArgs(threadsSearchSchema, args);
        return fromApi(await sns.threadsKeywordSearch(input));
    },
    production_workflow: async (args) => {
        const read = args?.action === 'status' ? storyboard.readAddress(args, 'episode') : { args, normalized: [] };
        return noted(text(JSON.stringify(manageWorkflow(read.args), null, indent(read.args))), read.normalized);
    },
    // ── Storyboard ──
    episode_packaging: async (args) => {
        try {
            return text(JSON.stringify(episodePackaging(parseArgs(packagingSchema, args)), null, 2));
        }
        catch (error) {
            return text(error.message, true);
        }
    },
    episode_cover: async (args) => {
        const { path, action, decision } = parseArgs(episodeCoverSchema, args);
        if (action === 'set') {
            if (!decision)
                return text('episode_cover set needs a decision: reason, source and optional layout, focus, copy, language, variants', true);
            return text(JSON.stringify(setCover(path, decision), null, 2));
        }
        if (action === 'render')
            return text(JSON.stringify(await renderCover(path), null, 2));
        return text(JSON.stringify(readCover(path), null, 2));
    },
    location_manage: async (args) => {
        try {
            const result = await manageLocation(args);
            if (result?.written === false)
                return text(JSON.stringify(result), true);
            // Inlined, the per-frame samples are most of the reply and push the film path out of a client's preview.
            if (args.action === 'animatic') {
                const shots = result.shots?.map(shot => ({ ...shot, contact: { ...shot.contact, samples: 'animatic.json beside the sheets' } }));
                const { shots: _omit, ...top } = result;
                const ordered = {};
                for (const key of ['boardSha256', 'boardRevision', 'storyRevision', 'written', 'captioned', 'captionWarning', 'reviewPage', 'reviewWarning', 'clip', 'sha256', 'sheets', 'clips', 'fps', 'frames', 'seconds']) {
                    if (key in top)
                        ordered[key] = top[key];
                }
                for (const [key, value] of Object.entries(top)) {
                    if (!(key in ordered))
                        ordered[key] = value;
                }
                if (shots !== undefined)
                    ordered.shots = shots;
                return text(JSON.stringify(ordered, null, 2));
            }
            return text(JSON.stringify(result, null, 2));
        }
        catch (error) {
            return text(error instanceof Error ? error.message : String(error), true);
        }
    },
    character_manage: async (args) => {
        try {
            return text(JSON.stringify(manageCharacter(args), null, 2));
        }
        catch (error) {
            return text(error instanceof Error ? error.message : String(error), true);
        }
    },
    character_proportion: async (args) => {
        try {
            const result = manageCharacterProportion(args);
            return 'results' in result ? batchReply(result) : text(JSON.stringify(result, null, 2));
        }
        catch (error) {
            return text(error instanceof Error ? error.message : String(error), true);
        }
    },
    commerce_parity: async (args) => {
        try {
            return text(JSON.stringify(manageCommerceParity(args), null, 2));
        }
        catch (error) {
            return text(error instanceof Error ? error.message : String(error), true);
        }
    },
    character_voice_audition: async (args) => text(JSON.stringify(await manageVoiceAudition(parseInput(voiceAuditionSchema, args)), null, 2)),
    tts_review_acting: async (args) => text(JSON.stringify(await reviewTtsActing(parseInput(ttsActingReviewSchema, args)), null, 2)),
    speech_manage: async (args) => {
        const input = parseArgs(speechManageSchema, args);
        if (input.action !== 'list')
            requireReadyProject(input.path);
        return text(JSON.stringify(manageSpeech(input, { registeredNativeAttachment: true }), null, 2));
    },
    host_review: async (args) => text(JSON.stringify(await hostReview(args), null, 2)),
    acting_review: async (args) => text(JSON.stringify(await reviewActing(parseArgs(actingReviewSchema, args)), null, 2)),
    storyboard_read: async (args) => {
        storyboard.contract(); // a missing structure-contract.js reports itself here, before the argument schema does
        const read = storyboard.readAddress(args, 'path');
        const a = parseArgs(storyboard.storyboardReadSchema, read.args);
        // A summary is sized for one glance, so it travels without indentation.
        return noted(text(JSON.stringify(storyboard.readStoryboard(a), null, a.level === 'summary' ? 0 : 2)), read.normalized);
    },
    storyboard_apply: async (args) => {
        storyboard.contract();
        const r = storyboard.applyStoryboard(parseArgs(storyboard.storyboardApplySchema, args), { requireSceneExits: true });
        return boardReply(r);
    },
    story_intensity_plan: async (args) => text(JSON.stringify(planStoryIntensity(parseArgs(storyIntensitySchema, args)), null, 2)),
    story_catharsis_plan: async (args) => text(JSON.stringify(planStoryCatharsis(parseArgs(storyCatharsisSchema, args)), null, 2)),
    story_emotion_plan: async (args) => text(JSON.stringify(planStoryEmotion(parseArgs(storyEmotionSchema, args)), null, 2)),
    story_sequence: async (args) => {
        storyboard.contract();
        const r = storyboard.writeStorySequences(parseArgs(storyboard.storySequenceSchema, args));
        return boardReply(r);
    },
    story_scene: async (args) => {
        storyboard.contract();
        const r = storyboard.writeStoryScenes(parseArgs(storyboard.storySceneSchema, args), true);
        return boardReply(r);
    },
    story_shot: async (args) => {
        storyboard.contract();
        const r = storyboard.writeStoryShots(parseArgs(storyboard.storyShotSchema, args));
        return boardReply(r);
    },
    story_music: async (args) => {
        storyboard.contract();
        const r = storyboard.writeStoryMusic(parseArgs(storyboard.storyMusicSchema, args));
        return boardReply(r, '\n\nMusic spotting:\n' + JSON.stringify(r.spotting, null, 2));
    },
    story_cliche: async (args) => {
        storyboard.contract();
        const r = storyboard.writeStoryCliches(parseArgs(storyboard.storyClicheSchema, args));
        return boardReply(r, '\n\nClichés:\n' + JSON.stringify(r.cliches, null, 2));
    },
    shot_characters: async (args) => {
        storyboard.contract();
        const r = storyboard.writeShotCharacters(parseArgs(storyboard.shotCharactersSchema, args));
        return boardReply(r);
    },
    shot_dialogue: async (args) => {
        storyboard.contract();
        const r = storyboard.writeShotDialogue(parseArgs(storyboard.shotDialogueSchema, args));
        return boardReply(r);
    },
    shot_icons: async (args) => {
        storyboard.contract();
        const { args: given, normalized } = omitNullPlans(args);
        const r = storyboard.writeShotIcons(parseArgs(storyboard.shotIconsSchema, given));
        return noted(boardReply(r), normalized);
    },
    shot_prompt: async (args) => {
        storyboard.contract();
        const r = storyboard.writeShotPrompt(parseArgs(storyboard.shotPromptSchema, args));
        return boardReply(r);
    },
    composition_check: async (args) => text(JSON.stringify(storyboard.checkComposition(parseArgs(storyboard.compositionCheckSchema, args)))),
    storyboard_check: async (args) => {
        storyboard.contract();
        const read = storyboard.readAddress(args, 'path');
        const r = storyboard.checkStoryboard(parseArgs(storyboard.storyboardCheckSchema, read.args));
        return noted(text(storyboard.renderCheck(r)), read.normalized);
    },
    story_opening_review: async (args) => text(JSON.stringify(await runOpeningReview(args))),
    scenario_check: async (args) => {
        const r = storyboard.checkScenario(parseArgs(storyboard.scenarioCheckSchema, args));
        return text(JSON.stringify(r, null, 2));
    },
};
for (const { tool, call } of episodeAuthoringTools)
    ROUTES[tool.name] = async (args) => {
        const reads = ['story_read', 'prompt_read'].includes(tool.name) || tool.name === 'scene_camera_review' && args?.action === 'status';
        const read = reads ? storyboard.readAddress(args, 'episode') : { args, normalized: [] };
        const value = call(read.args);
        // A batch reports each row, so the call failed as soon as one row did.
        return noted(text(JSON.stringify(value, null, indent(read.args)), Array.isArray(value?.results) && value.results.some(row => row.ok === false)), read.normalized);
    };
for (const { name, source } of storyboardAliases)
    ROUTES[name] = ROUTES[source];
for (const [name, route] of Object.entries(HOSTED_VIDEO_ROUTES)) {
    ROUTES[name] = async (args) => vendorReport(await route.generate(args));
}
// Normalize before schema validation and before any file upload or paid API call.
// Keep exact legacy requests intact; new shot calls state their required coverage.
for (const name of DURATION_TOOLS) {
    const generate = ROUTES[name];
    ROUTES[name] = async (input) => {
        if (!input || typeof input !== 'object' || Array.isArray(input))
            return generate(input);
        const { args, timing } = resolveVideoDuration(name, input);
        const result = await generate(args);
        if (timing)
            result.content.push({ type: 'text', text: 'Duration plan (requested, not measured): ' + JSON.stringify(timing) });
        return result;
    };
}
// All legacy video entrypoints share the routing service. Capture the raw adapters once;
// video_execute must not recurse through the public wrapper.
const videoDispatch = Object.fromEntries(Object.keys(VIDEO_ADAPTERS).map(name => [name, ROUTES[name]]));
export const dispatchVideo = (name, args) => videoDispatch[name](args);
for (const name of Object.keys(VIDEO_ADAPTERS)) {
    ROUTES[name] = args => routeLegacyVideo(name, args, dispatchVideo);
}
/** A catalog call names nothing for the whole list, or an engine (and one narrowing field) for that engine's parameter schemas. */
const catalogQuery = (field) => z.object({ engine: z.string().min(1).optional(), [field]: z.string().min(1).optional() }).strict()
    .refine(query => query.engine !== undefined || query[field] === undefined, { message: 'catalog_engine_required: name the engine with ' + field });
ROUTES.kling_voice_register = async (args) => text(JSON.stringify(await registerKlingVoice((args ?? {})), null, 2));
ROUTES.video_catalog = async (args) => {
    const { engine, operation } = catalogQuery('operation').parse(args ?? {});
    // The Desktop application answers for itself when only its engine is named; its adapters' parameters need the operation too.
    const catalog = !engine ? videoCatalog() : engine === LOCAL_DESKTOP_ENGINE && !operation ? await localDesktopCatalog() : videoAdapterContracts(engine, operation);
    return text(JSON.stringify(catalog, null, 2));
};
ROUTES.flow_prepare = async (args) => text(JSON.stringify(inspectFlow(args)));
ROUTES.flow_session = async (args) => text(JSON.stringify(await flowSession(args)));
ROUTES.video_group_preview = async (args) => text(JSON.stringify(previewVideoGroups(args), null, 2));
ROUTES.video_group_apply = async (args) => text(JSON.stringify(applyVideoGroups(args), null, 2));
ROUTES.video_plan = async (args) => {
    const { higgsfieldHandoff, ...input } = videoPlanSchema.extend({ higgsfieldHandoff: z.boolean().optional() }).parse(args);
    try {
        const planned = higgsfieldHandoff ? higgsfieldMuseHandoff(input) : await planManagedVideo(input);
        const response = !higgsfieldHandoff && planned.execution === 'host_handoff'
            ? {
                ...planned,
                preVideoPreview: {
                    ...previewReadinessSummary(planned.episode, planned.shotIds ?? [planned.shotId], planned.sceneNo),
                    externalSubmissionUnenforced: true,
                },
            }
            : planned;
        return text(JSON.stringify(response, null, 2));
    }
    catch (error) {
        const report = error?.report;
        if (report?.videoSubmitted === false)
            return seedancePreflightError({ ...report, executable: false, requestId: input.requestId });
        if (!(error instanceof SceneInputError))
            throw error;
        return { ...text(JSON.stringify({ code: 'scene_inputs_unsupported', executable: false, requestId: input.requestId, tool: error.tool,
                model: error.model, deployment: await inspectSceneInputContract(error),
                missing: error.missing, sceneRequest: error.sceneRequest }, null, 2)), isError: true };
    }
};
ROUTES.video_preview = async (args) => text(JSON.stringify(await manageVideoPreview(args), null, 2));
ROUTES.video_execute = args => executeVideo(args, dispatchVideo);
ROUTES.video_approve = async (args) => text(JSON.stringify(approveVideo(args), null, 2));
ROUTES.video_status = async (args) => text(JSON.stringify(await videoStatus(args), null, 2));
// Existing tools are compatibility entrypoints into the same image service.
const imageDispatch = Object.fromEntries(Object.keys(IMAGE_ADAPTERS).map(name => [name, ROUTES[name]]));
const dispatchImage = (name, args, perform) => perform ? perform() : imageDispatch[name](args);
for (const name of Object.keys(IMAGE_ADAPTERS))
    ROUTES[name] = args => routeLegacyImage(name, args, dispatchImage);
ROUTES.image_access = async (args) => text(JSON.stringify(await imageAccess(args)));
ROUTES.image_files = async (args) => text(JSON.stringify(await imageFiles(args)));
ROUTES.image_batch = async (args) => text(JSON.stringify(await imageBatch(args)));
ROUTES.image_catalog = async (args) => {
    const { model, api, ...filters } = z.object({ model: z.string().min(1).optional(), api: z.enum(['images', 'responses']).optional() }).passthrough().parse(args ?? {});
    const { engine, operation } = catalogQuery('operation').parse(filters);
    if ((model || api) && engine !== 'gpt-image')
        throw new Error('catalog_engine_required: specify gpt-image');
    return text(JSON.stringify(engine ? imageAdapterContracts(engine, operation, model, api) : imageCatalog(), null, 2));
};
ROUTES.image_plan = async (args) => text(JSON.stringify(imagePlanSummary(planImage(args)), null, 2));
ROUTES.image_execute = args => executeImage(args, dispatchImage, undefined, storyboard.verifyShotImageInputs);
ROUTES.image_status = async (args) => text(JSON.stringify(await imageStatus(args), null, 2));
function imageHandoff(plan) {
    if (plan.flow)
        return 'Google Flow via Ego Lite. Group independent native plans with flow_session action image_batch (four editors by default). ' + JSON.stringify({ directory: plan.directory, planId: plan.id, ...plan.flow });
    const tier = plan.args.imageSize;
    return 'Use the selected host. For Google Flow use Ego Lite and verify Nano Banana at ' + (tier ?? '2K') +
        (tier === '4K' || tier === '8K' ? ' via a native 2K image and the requested upscale' : '') +
        '. Check the downloaded original and all reference images.';
}
function selectOpenAIFrame(kind, dir, input) {
    const directory = realpathSync(dir), plan = loadPlan(directory, String(input.planId));
    const frame = loadFrame(plan), index = input.index;
    if (!plan.openai || !frame || frame.kind !== kind || typeof index !== 'number' ||
        imageContext(directory, plan.assetId).revision !== plan.contextRevision)
        throw new Error('image_frame_mismatch');
    const keys = kind === 'shot' ? ['path', 'id', 'frame', 'momentId', 'guideFrame'] : ['identityPath', 'view'];
    if (keys.some(key => frame.input[key] !== input[key]) || Object.keys(input).some(k => !keys.includes(k) && !['action', 'index', 'planId'].includes(k)))
        throw new Error('image_frame_selection_scope');
    const job = readImageState(directory)?.jobs[plan.requestId], output = job?.openai?.outputs?.[index];
    if (job?.planId !== plan.id || job.status !== 'completed' || !output)
        throw new Error('image_frame_pending_or_missing');
    cachedJob(plan, job);
    const file = output.path;
    let result = text('Selected ' + file);
    if (kind === 'shot') {
        const request = frame.request;
        const applied = storyboard.recordShotImage(storyboard.shotImageSchema.parse(frame.input), { ...request, file });
        result = boardReply(applied);
    }
    else {
        const request = frame.request;
        recordCharacterPanel({ ...request, file, panel: { ...request.panel, file: basename(file) } });
        const sheetProgress = characterPanelProgress(request.folder, request.view, 'registered');
        result = { ...text(['Selected ' + file, formatPanelProgress(sheetProgress)].join('\n')), structuredContent: { file, sheetProgress } };
    }
    if (!result.isError)
        selectOutput(plan, index);
    return result;
}
function bindFrame(input, request) {
    if (input.planId !== undefined || input.index !== undefined)
        throw new Error('image_frame_selection_scope');
    if ((input.openai || input.action === 'plan') && !request.tool?.startsWith('gpt_image_') && !request.args.savePath)
        throw new Error('image_frame_openai_selection_required');
    Object.assign(request.args, input.openai);
}
// character_panel plans and runs one sheet panel from the identity, then records it in panels.json.
ROUTES.character_panel = async (args) => {
    const input = parseArgs(characterPanelSchema, args);
    const project = requireReadyProject(input.identityPath);
    if (input.action === 'select')
        return selectOpenAIFrame('panel', project.workspace, input);
    const request = characterPanelRequest(input);
    bindFrame(input, request);
    const plan = planImage({ directory: request.workspace, assetId: `${request.id}-${request.view}`, requestId: request.requestId, operation: request.operation,
        ...(request.tool ? { tool: request.tool } : {}), ...(input.reserveUsd !== undefined ? { reserveUsd: input.reserveUsd } : {}), args: request.args }, undefined, { kind: 'panel', input, request });
    if (input.action === 'plan' || plan.openai?.mode === 'batch') {
        const sheetProgress = characterPanelProgress(request.folder, request.view, 'pending');
        return text(JSON.stringify({ ...imagePlanSummary(plan), sheetProgress }));
    }
    const dimensions = [];
    if (plan.execution === 'server') {
        const result = await executeImage({ directory: plan.directory, planId: plan.id }, dispatchImage);
        if (result.isError)
            return result;
        if (plan.openai && (result.structuredContent?.status !== 'completed' || plan.openai.n > 1 || plan.openai.mode !== 'sync')) {
            const sheetProgress = characterPanelProgress(request.folder, request.view, 'pending');
            return result.structuredContent ? { ...result, structuredContent: { ...result.structuredContent, sheetProgress } } : result;
        }
        if (plan.openai)
            loadFrame(plan);
        const output = result.structuredContent?.output;
        if (output)
            dimensions.push(`Saved panel: ${output.width}x${output.height} pixels.`);
        recordCharacterPanel(request);
    }
    else
        dimensions.push('Requested size: ' + (plan.flow?.imageSize ?? request.args.size) + '. Check the file before registration.', imageHandoff(plan));
    const sheetProgress = characterPanelProgress(request.folder, request.view, plan.execution === 'server' ? 'registered' : 'pending');
    const lines = [`${request.view} panel: ${request.file}`, ...dimensions, formatPanelProgress(sheetProgress), 'Inputs, in order:', ...request.inputs.map((file, i) => `  Image ${i + 1}: ${file}`),
        '', 'Prompt:', request.prompt, ...(request.negativePrompt ? ['', 'Negative prompt:', request.negativePrompt] : []), ...(request.warnings.length ? ['', 'Warnings:', ...request.warnings.map((w) => '  ' + w)] : [])];
    if (plan.execution === 'host_handoff')
        lines.push('', `host_handoff: use the route above with the ordered inputs, save the picture to the panel path, then set panels.${request.view} in panels.json to ${JSON.stringify(request.panel)}.`);
    return { ...text(lines.join('\n')), ...(plan.flow ? { structuredContent: { ...imagePlanSummary(plan), sheetProgress } } : {}) };
};
function prepareShotFrame(input) {
    if ((input.openai?.mask || input.openai?.markup) && !input.editExisting)
        throw new Error('image_frame_edit_target_required');
    storyboard.requireSheetDecision(input);
    const request = storyboard.shotImageRequest(input);
    bindFrame(input, request);
    const plan = planImage({ directory: request.episode, assetId: request.assetId, requestId: request.requestId, operation: request.operation,
        ...(request.tool ? { tool: request.tool } : {}), ...(input.reserveUsd !== undefined ? { reserveUsd: input.reserveUsd } : {}), args: request.args }, request, { kind: 'shot', input, request: { ...request } });
    return { plan, request };
}
// Planning and collecting receipts are separate waves. This path never calls executeImage.
function shotImageBatch(batch) {
    const { deferred, head } = storyboard.shotImageWave(batch);
    const { path, action } = batch;
    let drift = false;
    const results = batch.items.map((row, index) => {
        const target = row.id;
        const wait = drift ? 'board changed, inspect the remaining requests' : deferred.get(target);
        if (wait)
            return { index, target, ok: false, error: 'unattempted: ' + wait };
        try {
            const input = storyboard.shotImageSchema.parse({ ...row, path, action: action === 'handoff' ? 'generate' : action });
            if (action === 'complete') {
                const r = storyboard.completeShotImage(input, head.boardSha256);
                if (!r.written)
                    return { index, target, ok: false, error: storyboard.renderApply(r) };
                const { boardSha256, sha256, boardRevision, storyRevision, findings, reviewWarning } = r;
                Object.assign(head, { boardSha256, sha256, boardRevision, storyRevision });
                return { index, target, ok: true, value: { ...head, written: true, requestId: input.requestId, findings, reviewWarning } };
            }
            const { plan, request } = prepareShotFrame(input);
            if (createHash('sha256').update(readFileSync(storyboard.scenesPath(path))).digest('hex') !== head.boardSha256)
                throw Error('head_moved: inspect the board before using the plan');
            const summary = imagePlanSummary(plan);
            if (action === 'plan')
                return { index, target, ok: true, value: { ...summary, status: 'planned' } };
            if (plan.execution !== 'host_handoff')
                throw Error('host_handoff_required: selected route needs separate execution');
            storyboard.deferShotImage(input, request);
            return { index, target, ok: true, value: { status: 'pending', requestId: request.requestId, planId: plan.id,
                    directory: plan.directory, requestedSize: summary.requestedSize, outputFile: request.file, warnings: request.warnings,
                    handoff: { prompt: request.prompt, referenceImages: request.inputs, ...summary.handoff } } };
        }
        catch (e) {
            const error = e.message;
            if (error.includes('head_moved'))
                drift = true;
            return { index, target, ok: false, error };
        }
    });
    return batchReply({ ...head, results });
}
// shot_image plans and runs one frame through the image service, then records it on the board.
ROUTES.shot_image = async (args) => {
    storyboard.contract();
    if (args && Object.hasOwn(args, 'items'))
        return shotImageBatch(parseArgs(storyboard.shotImageBatchSchema, args));
    const input = parseArgs(storyboard.shotImageSchema, args);
    if (input.action === 'select')
        return selectOpenAIFrame('shot', dirname(dirname(storyboard.scenesPath(input.path))), input);
    if (input.action === 'complete' && (input.openai || input.planId || input.index !== undefined))
        throw new Error('image_frame_selection_scope');
    if (input.action === 'complete') {
        const result = storyboard.completeShotImage(input);
        return boardReply(result);
    }
    const { plan, request } = prepareShotFrame(input);
    if (input.action === 'plan' || plan.openai?.mode === 'batch')
        return text(JSON.stringify(imagePlanSummary(plan)));
    if (plan.execution === 'server') {
        const result = await executeImage({ directory: plan.directory, planId: plan.id }, dispatchImage, request, storyboard.verifyShotImageInputs);
        if (result.isError || plan.openai && (result.structuredContent?.status !== 'completed' || plan.openai.n > 1 || plan.openai.mode !== 'sync'))
            return result;
        if (plan.openai)
            loadFrame(plan);
    }
    if (plan.execution === 'host_handoff')
        storyboard.deferShotImage(input, request);
    const r = plan.execution === 'server' ? storyboard.recordShotImage(input, request) : null;
    const target = input.guideFrame ? 'guide ' + input.guideFrame : input.frame;
    const lines = [r ? storyboard.renderApply(r) : `Pending host request: ${request.requestId}; active frames are unchanged.`, '', `${target} image: ${request.file}`, 'Inputs, in order:',
        ...request.inputs.map((file, i) => `  Image ${i + 1}: ${file}`), '', 'Prompt:', request.prompt];
    if (plan.execution === 'host_handoff' && request.warnings.length)
        lines.push('', 'Warnings:', ...request.warnings.map(w => `${w.level}: ${w.where}: ${w.what}`));
    if (plan.execution === 'host_handoff')
        lines.push('', imageHandoff(plan), 'host_handoff: use the route above with the inputs in order and save to the image path. Then call shot_image with action:"complete", the same path/id/' + (input.guideFrame ? 'guideFrame' : 'frame') + ' and requestId:"' + request.requestId + '"; report the ordered file paths actually attached to the host image call as usedReferenceImages. Inspect the download against the first guide. Omit prompt and generation options.');
    return { ...text(lines.join('\n'), r?.findings.some((f) => f.level === 'bad') ?? false),
        ...(plan.flow ? { structuredContent: imagePlanSummary(plan) } : {}) };
};
// Music adapters cannot bypass saved selection or reservations in a configured workspace.
const musicDispatch = Object.fromEntries(Object.keys(MUSIC_ADAPTERS).map(name => [name, ROUTES[name]]));
const dispatchMusic = (name, args) => musicDispatch[name](args);
for (const name of Object.keys(MUSIC_ADAPTERS))
    ROUTES[name] = async () => { throw new Error('lyria_music_required: use music_plan and music_execute for Google Lyria'); };
ROUTES.music_catalog = async (args) => {
    const { engine, model } = catalogQuery('model').parse(args ?? {});
    return text(JSON.stringify(engine === 'ace' ? { engine, execution: 'historical' } : engine ? musicAdapterContracts(engine, model) : musicCatalog(), null, 2));
};
ROUTES.music_plan = async (args) => text(JSON.stringify(planMusicCue(args), null, 2));
ROUTES.music_execute = args => executeMusic(args, dispatchMusic, true);
ROUTES.music_status = async (args) => args?.action === 'resume' ? resumeMusic(args) : text(JSON.stringify(musicStatus(args), null, 2));
Object.assign(ROUTES, NOVEL_ROUTES);
