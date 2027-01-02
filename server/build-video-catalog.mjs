import { writeFileSync } from 'node:fs';
import { nativeAllDeliveries, videoCatalog, voiceReferenceLimit } from './dist/video-registry.js';
import { HOSTED_VIDEO_ROUTES } from './dist/hosted-video-routes.js';
import { LOCAL_VIDEO_MODELS } from './dist/local-video-models.js';
import { LOCAL_H3_MODELS, LOCAL_H3_FL2VA_MODELS, LOCAL_H3_ALL_MODELS, FASTH3_EXTEND_OVERLAP_FRAMES, FASTH3_MAX_RGB_BYTES } from './dist/fasth3-omni.js';
import { DESKTOP_SECONDS, LOCAL_DESKTOP_ENGINE } from './dist/ltx-desktop-local.js';
import { GENAI_MSR_FRAMES } from './dist/astra-genai-video.js';
import { SEEDANCE_MODEL_SPECS, DEFAULT_SEEDANCE_MODEL } from './dist/seedance-client.js';
import { MINIMAX_MODELS, MINIMAX_MAX_SECONDS } from './dist/minimax-video.js';
import { HEYGEN_SECONDS } from './dist/heygen-video.js';
import { ASTRA_VIDEO_FRAME_LIMITS, ASTRA_VIDEO_FRAME_STEP, ASTRA_VIDEO_MIN_FRAMES } from './dist/astra-video-client.js';

// Committed projection for CommonJS planners; adapter modules remain the only source.
const catalog = videoCatalog();
writeFileSync(new URL('../skills/_shared/video-catalog.json', import.meta.url), JSON.stringify(catalog, null, 2) + '\n');

// Resolve adapter schemas here so installed validators need no provider SDK,
// credentials or user configuration. Keep frame arithmetic in the shared reader.
const mapValues = (rows, fn) => Object.fromEntries(Object.entries(rows).map(([key,value])=>[key,fn(value)]));
const adapters = Object.fromEntries(catalog.adapters.map(({tool,engine,operation,sceneRoute,voice,modelConstraints})=>{
  const seconds = HOSTED_VIDEO_ROUTES[tool]?.seconds;
  const models = new Set([...Object.keys(modelConstraints ?? {}),
    ...Object.keys(typeof voice.maxPinnedVoicesPerRender === 'object' ? voice.maxPinnedVoicesPerRender : {})]);
  const facts = model => ({
    voices:voiceReferenceLimit(tool,model), all:nativeAllDeliveries(tool,model),
    ...(seconds && {seconds:seconds({model})}),
  });
  const base = facts();
  const overrides = [...models].map(model=>[model,facts(model)]).filter(([,row])=>JSON.stringify(row)!==JSON.stringify(base));
  const ending = seconds?.({lastImagePath:true});
  return [tool,{engine,operation,sceneRoute,...base,
    ...(['kling','muse','wan'].includes(engine) && {supported:[...models]}),...(overrides.length && {models:Object.fromEntries(overrides)}),
    ...(JSON.stringify(ending)!==JSON.stringify(base.seconds) && {ending})}];
}));
const timing = {adapters,LOCAL_H3_MODELS,LOCAL_H3_FL2VA_MODELS,LOCAL_H3_ALL_MODELS,FASTH3_EXTEND_OVERLAP_FRAMES,FASTH3_MAX_RGB_BYTES,DESKTOP_SECONDS,LOCAL_DESKTOP_ENGINE,
  localFrames:mapValues(LOCAL_VIDEO_MODELS,m=>m.frames), GENAI_MSR_FRAMES,
  seedance:mapValues(SEEDANCE_MODEL_SPECS,m=>m.duration), DEFAULT_SEEDANCE_MODEL,
  minimax:mapValues(MINIMAX_MODELS,m=>m.minSeconds), MINIMAX_MAX_SECONDS, HEYGEN_SECONDS,
  ASTRA_VIDEO_FRAME_LIMITS,ASTRA_VIDEO_FRAME_STEP,ASTRA_VIDEO_MIN_FRAMES};
writeFileSync(new URL('./dist/timing-catalog.json',import.meta.url),JSON.stringify(timing,null,2)+'\n');
