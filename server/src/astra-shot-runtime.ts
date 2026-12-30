/** Bundled, dependency-free runtime for the installed shot-preparation CLI. */
export { readBoard, serializeBoard, boardWriteReceipt } from './storyboard.js';
export { manageSpeech } from './speech.js';
export { replaceBoardFile } from './routing-files.js';
export { astraAudio2VideoSchema, astraImg2VideoSchema, astraKeyframeVideoSchema, generateFromAudio, generateFromImage, generateFromKeyframes } from './astra-video-client.js';
export { resolveVideoDuration } from './video-duration.js';
export { priceOf } from './usage-ledger.js';
export { prepareVideoSound } from './video-sound.js';
export { VIDEO_ADAPTERS, VENDOR_REFERENCE_TOOLS } from './video-registry.js';

export { usesGeneratedVoice } from './scene-prompt-profile.js';

export { h3UploadPath } from './astra-genai-video.js';
