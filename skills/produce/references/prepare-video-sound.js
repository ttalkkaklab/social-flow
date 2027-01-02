#!/usr/bin/env node
'use strict';
// Plan a real adapter request and optionally persist resolved effect ownership in the board.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { createHash } = require('crypto');
async function prepare(board, shotId, tool, request, apply = false) {
  const runtime = await import(pathToFileURL(path.resolve(__dirname, '../../../server/dist/astra-shot-runtime.bundle.js')).href);
  const { file, win, header, sha256 } = runtime.readBoard(board);
  const scene = win.SCENES.find(shot => shot.id === shotId);
  if (!scene) throw new Error('Unknown shotId: ' + shotId);
  if (scene.visual?.reuse) throw new Error('Imported footage uses post effects; do not prepare new generation');
  const engine = scene.visual?.video?.engine;
  // The registry owns each adapter's engine; tool-name prefixes don't ('astra_' would admit astra_genai_*).
  if (engine && runtime.VIDEO_ADAPTERS[tool]?.engine !== engine) throw new Error('Selected tool differs from the authored video engine');
  const sound = { ...scene.sound };
  // Exact authored dialogue stays on its existing speech lane unless the board explicitly
  // selects the mixed source soundtrack. Never replace pinned TTS as a side effect of auto SFX.
  // MSR and the hosted reference lanes (MiniMax, HeyGen) are the exception: they speak the dialogue in
  // each speaker's sampled voice, so their own speech-and-effects soundtrack is the cut's audio.
  const spoken = (scene.narration || []).filter(line => (line.tts || '').trim());
  const owner = win.STRUCTURE?.scenes?.find(item => item.no === scene.scene);
  const omni = runtime.VIDEO_ADAPTERS[tool]?.engine === 'gemini-omni';
  const isWan = runtime.VIDEO_ADAPTERS[tool]?.engine === 'wan';
  const localH3 = require('../../_shared/local-h3.js');
  const resolvedModel = request?.model ?? scene.visual?.video?.model ?? win.PRODUCTION?.videoModel?.model;
  const localH3Speaking = localH3.localH3Speaks(tool, resolvedModel);
  const localH3Fl2va = ['fasth3_text2video', 'fasth3_img2video'].includes(tool) || (tool === 'fasth3_extend' && localH3.isLocalH3Fl2vaModel(resolvedModel));
  const higgsfieldMuse = tool === 'higgsfield_scene' && resolvedModel === 'muse_video_2_0';
  const nativeHostedAll = higgsfieldMuse || runtime.VIDEO_ADAPTERS[tool]?.engine === 'muse'
    || tool === 'wan_reference'
    || tool === 'kling_reference';
  const generatedVoice = (omni || spoken.some(line => line.delivery !== 'voiceover')) &&
    runtime.usesGeneratedVoice(tool, owner?.videoDirection?.dialogueVoice);
  if (omni && spoken.length && (!generatedVoice || sound.audioSource === 'speech'))
    throw new Error('voice_lane_required: Gemini Omni needs model_generated delivery and native video sound');
  if ((nativeHostedAll || localH3Speaking) && spoken.length && sound.audioSource === 'speech')
    throw new Error(`voice_lane_required: ${tool} uses native video sound for episode speech`);
  const defaultNativeAudio = spoken.length
    ? (nativeHostedAll || localH3Speaking || generatedVoice || ['astra_genai_msr', ...runtime.VENDOR_REFERENCE_TOOLS].includes(tool))
    : (higgsfieldMuse || runtime.VIDEO_ADAPTERS[tool]?.engine === 'muse' || tool === 'kling_reference' || ((isWan || localH3Fl2va || localH3Speaking) && request?.generateAudio !== false));
  if (sound.audioSource === undefined && (spoken.length || defaultNativeAudio)) {
    sound.audioSource = defaultNativeAudio ? 'video' : 'speech';
  }
  const plan = runtime.prepareVideoSound(tool, request, sound);
  if (apply) {
    scene.sound = plan.sound;
    const before = fs.readFileSync(file);
    if (createHash('sha256').update(before).digest('hex') !== sha256) throw new Error('Board changed while preparing sound');
    const history = path.join(path.dirname(file), '.sound-history');
    fs.mkdirSync(history, { recursive: true });
    const backup = path.join(history, sha256 + '.js');
    if (!fs.existsSync(backup)) fs.writeFileSync(backup, before, { flag: 'wx' });
    const temporary = file + '.sound-' + process.pid;
    try { fs.writeFileSync(temporary, runtime.serializeBoard(win, header), { flag: 'wx' }); runtime.replaceBoardFile(path.dirname(file), temporary, file, { [file]: sha256 }); }
    finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
  }
  return { shotId, ...plan, quote: runtime.priceOf(tool, plan.arguments), applied: apply };
}
module.exports = { prepare };
if (require.main === module) (async () => {
  const [board, shotId, tool, requestFile, flag] = process.argv.slice(2);
  if (!requestFile || (flag && flag !== '--apply')) throw new Error('Usage: prepare-video-sound.js BOARD SHOT_ID TOOL REQUEST.json [--apply]');
  console.log(JSON.stringify(await prepare(board, shotId, tool, JSON.parse(fs.readFileSync(requestFile, 'utf8')), flag === '--apply'), null, 2));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
