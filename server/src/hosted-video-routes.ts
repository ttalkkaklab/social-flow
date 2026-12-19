/** Hosted model contracts consumed by the MCP catalogue, planner and dispatcher. */
import { HIGGSFIELD_MODELS, higgsfieldOptions } from './higgsfield-contract.js';
import { z } from 'zod';
import { config } from './config.js';
import { buildLtxApiBody, generateLtxApiVideo, LTX_API_MODELS, LTX_API_RESOLUTIONS, ltxApiAudioMax, ltxApiAudio2VideoSchema, ltxApiImg2VideoSchema, ltxApiSeconds, pollLtxApi } from './ltx-api-video.js';
import { buildOmniBody, generateOmni, OMNI_CONSTRAINTS, omniImageSchema, omniReferenceSchema, omniSeconds, omniTextSchema, pollOmni } from './gemini-omni.js';
import { geminiJson } from './gemini-media.js';
import { buildVeoBody, generateVeo, pollVeo, VEO_CONSTRAINTS, veoSubjectIssue, veoExtendSchema, veoImageSchema, veoReferenceSchema, veoTextSchema } from './veo-video.js';
import {
  MUSE_CONSTRAINTS, MUSE_DEFAULT_MODEL, generateMuseVideo, museAudioSchema, museExtendSchema,
  museImageSchema, museModelSpec, museReferenceSchema, museSeconds, museTextSchema, museVoiceLimit,
  pollMuse, prepareMuseRequest, verifyMuseVideo,
} from './muse-video.js';
import type { VendorPoll, VendorResult } from './vendor-video.js';
import { DESKTOP_SECONDS, LOCAL_DESKTOP_ENGINE, generateLocalDesktop, localAudioSchema, localDesktopConfigured,
  localImageSchema, localTextSchema, pollLocalDesktop, validateDesktopFiles } from './ltx-desktop-local.js';

type Input = Record<string, unknown>;
interface HostedRoute {
  engine: string;
  deployment: string;
  operation: 'text' | 'image' | 'reference' | 'extend' | 'audio';
  voice: 'none' | 'supplied' | 'reference';
  pinnedVoices?: Record<string,number>;
  title: string;
  description: string;
  schema: z.ZodTypeAny;
  modelConstraints: Record<string, unknown>;
  configured(): boolean;
  soundtrack?: boolean;
  guidedReferences?: true;
  excludeRequiredSeconds?: true;
  frames?: [string, string?];
  subjectAssets?: {
    parameter: 'referenceImagePaths';
    validate: typeof veoSubjectIssue;
  };
  seconds?(args: Input): number[];
  prepare?(args: Input, ctx?: { isEpisode?: boolean }): ReturnType<typeof prepareMuseRequest>;
  preflight(args: Input): void;
  verify?(file: string, args: Input): Promise<void>;
  generate(args: unknown): Promise<VendorResult>;
  poll(args: Input, id: string, ctx?: { acceptedAt?: number }): Promise<VendorPoll>;
}
function inputs<S extends z.ZodTypeAny>(schema: S, build: (args: z.output<S>) => unknown, generate: (args: z.output<S>) => Promise<VendorResult>) {
  return { schema, preflight: (args: Input) => { build(schema.parse(args)); }, generate: (args: unknown) => generate(schema.parse(args)) };
}
const ltx = {
  engine: 'ltx-api', deployment: 'ltx-api-v2', configured: () => Boolean(config.ltxApiKey),
  modelConstraints: { models: [...LTX_API_MODELS], resolutions: LTX_API_RESOLUTIONS,
    limits: Object.fromEntries(LTX_API_MODELS.map(model => [model, Object.fromEntries(Object.entries(LTX_API_RESOLUTIONS).map(([tier, [size]]) =>
      [tier, { imageSeconds: ltxApiSeconds(model, size, 24), highFpsSeconds: ltxApiSeconds(model, size, 48), audioMaxSeconds: ltxApiAudioMax(model, size) }]))])),
    note: 'Official LTX API. I2V: 6/8/10 s (Fast at 720p/1080p, 24/25 fps: 6-20 s), first and optional last frame, 7 MB inline images. A2V: the supplied track sets the length (2-10 s; Fast at 720p/1080p up to 20 s), billed on audio seconds. No voice reference, seed or negative prompt.' },
  frames: ['sourceImagePath', 'lastImagePath'] as [string, string],
};
const omni = {
  engine:'gemini-omni', deployment:'gemini-interactions-v1beta', voice:'none' as const,
  configured:() => Boolean(config.geminiApiKey), modelConstraints:OMNI_CONSTRAINTS,
  seconds:omniSeconds, poll:(args:Input,id:string) => pollOmni(id,String(args.prompt)),
};
const omniPreflight = (args:Parameters<typeof buildOmniBody>[0]) => geminiJson(buildOmniBody(args));
const veo = {
  engine: 'veo', deployment: 'google-cloud-us-central1', voice: 'none' as const, configured: () => Boolean(config.googleCloudProject),
  modelConstraints: VEO_CONSTRAINTS, soundtrack: true,
  poll: (args: Input, id: string) => pollVeo(String(args.model), id),
};
const desktop = {
  engine: LOCAL_DESKTOP_ENGINE, deployment: 'native-desktop-loopback', configured: localDesktopConfigured,
  modelConstraints: { discovery: 'video_catalog with engine ltx-desktop-local', note: 'Use a downloaded offering on this machine.' },
  poll: (_: Input, id: string) => pollLocalDesktop(id),
};
const muse = {
  engine: 'muse', deployment: 'meta-model-api-v1', configured: () => Boolean(config.metaModelApiKey),
  modelConstraints: MUSE_CONSTRAINTS,
  seconds: (args: Input) => museSeconds(String(args.model ?? MUSE_DEFAULT_MODEL)),
  poll: (args: Input, id: string, ctx?: { acceptedAt?: number }) =>
    pollMuse(id, { acceptedAt: ctx?.acceptedAt, expectedModel: String(args.model ?? MUSE_DEFAULT_MODEL) }),
  verify: (file: string, args: Input) => {
    const model = String(args.model ?? MUSE_DEFAULT_MODEL);
    const spec = museModelSpec(model);
    const resolution = String(args.resolution ?? spec.defaultResolution);
    const ratio = (args.ratio ?? spec.defaultRatio) as keyof typeof spec.sizesByResolution[string];
    const size = spec.sizesByResolution[resolution]?.[ratio] ?? '1280x720';
    const durationSeconds = Number(args.durationSeconds ?? spec.defaultDurationSeconds);
    return verifyMuseVideo(file, { size, durationSeconds, fps: spec.fps, nativeAudio: spec.nativeAudio });
  },
};
const museRoute = <S extends z.ZodTypeAny>(tool: string, schema: S) => ({
  schema,
  prepare: (args: Input, ctx?: { isEpisode?: boolean }) => prepareMuseRequest(tool, args, ctx),
  preflight: (args: Input) => { prepareMuseRequest(tool, args); },
  generate: (args: unknown) => generateMuseVideo(tool, schema.parse(args) as Input),
});
export const HOSTED_VIDEO_ROUTES: Record<string, HostedRoute> = {
  higgsfield_scene: {
    engine:'higgsfield', deployment:'genai-gateway-higgsfield-mcp', operation:'reference', voice:'reference',
    pinnedVoices:Object.fromEntries(Object.entries(HIGGSFIELD_MODELS).map(([id,spec]) => [id,spec.audioLimit])),
    modelConstraints:HIGGSFIELD_MODELS, schema:higgsfieldOptions, seconds:() => Array.from({length:27},(_,i)=>i+4), configured:() => Boolean(config.astraGenaiApiKey),
    title:'Generate a quoted Higgsfield storyboard scene',
    description:'Use video_plan for a whole scene, approve the confirmed workspace credit quote and execute its planId through the remote GenAI gateway.',
    preflight: args => { higgsfieldOptions.parse(args); },
    generate:async () => { throw new Error('Higgsfield requires the approved storyboard planId from video_plan'); },
    poll:async () => { throw new Error('Use video_status with the stored Higgsfield scene quote'); },
  },
  ltx_desktop_text2video: { ...desktop, ...inputs(localTextSchema, validateDesktopFiles, generateLocalDesktop),
    operation: 'text', voice: 'none', seconds: () => DESKTOP_SECONDS, title: 'Generate a video in local LTX Desktop',
    description: 'Render a prompt on the downloaded Desktop model. Select its model and resolution from the local catalog.' },
  ltx_desktop_img2video: { ...desktop, ...inputs(localImageSchema, validateDesktopFiles, generateLocalDesktop),
    operation: 'image', voice: 'none', frames:['imagePath','lastFramePath'], seconds: () => DESKTOP_SECONDS,
    title: 'Animate frames in local LTX Desktop', description: 'Animate a local start image with an optional last frame on this machine.' },
  ltx_desktop_audio2video: { ...desktop, ...inputs(localAudioSchema, validateDesktopFiles, generateLocalDesktop),
    operation: 'audio', voice: 'supplied', frames:['imagePath'], title: 'Generate from audio in local LTX Desktop',
    description: 'Condition video on a local audio track and optional start image. The track supplies the dialogue.' },
  ltx_api_img2video: { ...ltx, ...inputs(ltxApiImg2VideoSchema, buildLtxApiBody, generateLtxApiVideo), operation: 'image', voice: 'none', soundtrack: true,
    title: 'Generate an LTX API video from a start frame', description: 'Generate from a first and optional last frame using LTX_API_KEY. Use audio-to-video for supplied speech.',
    seconds: a => ltxApiSeconds(String(a.model ?? 'ltx-2-5-pro'), String(a.resolution ?? '1920x1080'), Number(a.fps ?? 24)),
    poll: (_, id) => pollLtxApi('image-to-video', id) },
  ltx_api_audio2video: { ...ltx, ...inputs(ltxApiAudio2VideoSchema, buildLtxApiBody, generateLtxApiVideo), operation: 'audio', voice: 'supplied',
    title: 'Generate an LTX API video from a voice track', description: 'The supplied audio controls the clip length and speech. Supply a prompt or a first image, or both. Requires LTX_API_KEY.',
    poll: (_, id) => pollLtxApi('audio-to-video', id) },
  gemini_omni_text2video: { ...omni, ...inputs(omniTextSchema, omniPreflight, generateOmni), operation:'text',
    title:'Generate a Gemini Omni video from text', description:'Gemini Omni 1.2 Flash with native sound, 3–15 seconds. Requires GEMINI_API_KEY or GOOGLE_API_KEY. No audio references.' },
  gemini_omni_img2video: { ...omni, ...inputs(omniImageSchema, omniPreflight, generateOmni), operation:'image',
    frames:['sourceImagePath','lastImagePath'], title:'Animate frames with Gemini Omni',
    description:'Animate an opening picture for 3–15 seconds or interpolate to a final picture for 3–10 seconds. Native audio without voice samples.' },
  gemini_omni_reference: { ...omni, ...inputs(omniReferenceSchema, omniPreflight, generateOmni), operation:'reference',
    title:'Generate a Gemini Omni video from reference images',
    description:'Describe the roles of up to six ordered pictures in the prompt. They guide composition and identity. Native audio without voice samples.' },
  veo_text2video: { ...veo, ...inputs(veoTextSchema, buildVeoBody, generateVeo), operation: 'text', title: 'Generate a Veo clip from text',
    seconds: () => [4, 6, 8], description: 'Google Cloud Veo 3.1. English scene and optional native sound. Character voice samples are unsupported.' },
  veo_img2video: { ...veo, ...inputs(veoImageSchema, buildVeoBody, generateVeo), operation: 'image', title: 'Animate a first frame with Veo',
    frames: ['sourceImagePath', 'lastImagePath'], seconds: () => [4, 6, 8], description: 'Animate a JPEG or PNG with Google Cloud Veo 3.1, optionally pinning the final frame. Use reference mode for asset pictures.' },
  veo_reference: { ...veo, ...inputs(veoReferenceSchema, buildVeoBody, generateVeo), operation: 'reference', title: 'Generate a Veo clip from subject images',
    subjectAssets: {parameter:'referenceImagePaths', validate:veoSubjectIssue},
    seconds: () => [8], description: 'Generate eight seconds from one to three images of a subject. Standard and Fast accept assets. No pinned frames or voice samples.' },
  veo_extend: { ...veo, ...inputs(veoExtendSchema, buildVeoBody, generateVeo), operation: 'extend', title: 'Extend an existing Veo video',
    description: 'Extend a 1–30 second, 24 fps MP4 by seven seconds with Google Cloud Veo. Returns the concatenated MP4.' },
  muse_text2video: { ...muse, ...museRoute('muse_text2video', museTextSchema), operation: 'text', voice: 'none',
    title: 'Generate a Meta Muse Video 2 clip from text',
    description: 'Meta Model API muse-video-2.0 (META_MODEL_API_KEY). Generates a 4–30 s 720p MP4 at 24 fps with native audio.' },
  muse_img2video: { ...muse, ...museRoute('muse_img2video', museImageSchema), operation: 'image', voice: 'none',
    frames: ['sourceImagePath'],
    title: 'Animate an opening image with Meta Muse Video 2',
    description: 'Meta Model API muse-video-2.0 (META_MODEL_API_KEY). Opening image rides in reference_images[0] as @Image1 (prompt-guided, not pixel-locked). For non-speaking cuts.' },
  muse_reference: { ...muse, ...museRoute('muse_reference', museReferenceSchema), operation: 'reference', voice: 'reference',
    guidedReferences: true,
    pinnedVoices: Object.fromEntries(Object.keys(MUSE_CONSTRAINTS).map(model => [model, museVoiceLimit(model, 'reference')])),
    title: 'Generate a Meta Muse Video 2 clip from references',
    description: 'Meta Model API muse-video-2.0 (META_MODEL_API_KEY). Up to 20 images (@Image1..), 5 videos (@Video1..) and 5 voice samples (@Audio1..); 4–30 s 720p MP4 with native synchronized audio.' },
  muse_audio2video: { ...muse, ...museRoute('muse_audio2video', museAudioSchema), operation: 'audio', voice: 'supplied',
    guidedReferences: true,
    title: 'Copy a standalone soundtrack with Meta Muse Video 2',
    description: 'Standalone/non-episode Meta Muse Video 2 soundtrack copy (audioPath as @Audio1 + final copy directive + up to 20 ordered reference images). Forbidden for episode production speech.' },
  muse_extend: { ...muse, ...museRoute('muse_extend', museExtendSchema), operation: 'extend', voice: 'reference',
    guidedReferences: true, excludeRequiredSeconds: true,
    pinnedVoices: Object.fromEntries(Object.keys(MUSE_CONSTRAINTS).map(model => [model, museVoiceLimit(model, 'extend')])),
    title: 'Continue a video clip with Meta Muse Video 2',
    description: 'Continue from a local 24 fps 720p MP4/MOV or verified Meta video_id (previous_video) with recurring character sheets and speaker voices. Returns only the new segment.' },
};
