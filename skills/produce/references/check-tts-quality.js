#!/usr/bin/env node
'use strict';
// A report is valid only for the current scene text and exact source WAV.
const fs = require('node:fs'), path = require('node:path');
const { evaluateWindowScript } = require('../../_shared/scenes-vm.js');
const { createHash } = require('node:crypto');
const { speechRevision, assertVideoPerformanceOwnership } = require('../../_shared/speech-contract.js');
const { usesConditioningTrack, checkAssemblyRoutes } = require('./prepare-source-audio.js');
const { authorizeSpeed } = require('./tts-speed-policy.js');
const hash = value => createHash('sha256').update(value).digest('hex');
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu, '');
function cer(expected, heard) {
  const a = [...normalize(expected)], b = [...normalize(heard)];
  if (!a.length || b.length > 12000) return 1;
  let prev = Array.from({length:b.length+1},(_,j)=>j);
  for(let i=1;i<=a.length;i++) {
    const next=[i];
    for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,prev[j]+1,prev[j-1]+Number(a[i-1]!==b[j-1]));
    prev=next;
  }
  return prev[b.length]/a.length;
}
function characterVoice(win, scene, proof) {
  const entries=win.SB_DOC?.characters;
  const hasCast=entries!=null || win.SB_DOC?.narratorCharacterId || Object.keys(win.PRODUCTION?.cast||{}).length;
  if(!hasCast && !(scene.narration||[]).some(n=>n.speaker)) return null;
  const characters=Array.isArray(entries)?entries:Object.entries(entries||{}).map(([id,c])=>({...c,id}));
  const ids=[...new Set((scene.narration||[]).filter(n=>normalize(n.tts||'')).map(n=>n.speaker||win.SB_DOC?.narratorCharacterId))];
  if(ids.length!==1) throw new Error('Character speech needs one speaker per scene; split dialogue into single-speaker scenes with separate audio proofs');
  const matches=characters.filter(c=>c?.id===ids[0]);
  if(!ids[0] || matches.length!==1) throw new Error('Character speech has no uniquely resolved speaker or narrator');
  const expected=matches[0].tts;
  const errors=require('../../_shared/character-voice.js').generationVoiceErrors(expected,proof,(scene.narration||[]).length===1?scene.narration[0]:undefined);
  if(errors.length) throw new Error('Character '+ids[0]+' '+errors.join('; '));
  return ids[0];
}
const REPORT='tts-warnings.json';
const read=file=>fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null;
const lastReport=work=>read(path.join(path.resolve(work),REPORT));
/** Production checks provenance only. Listening and approval are not production gates. */
function retainedSoundtrack(scene, board, cast, media) {
  const repair=scene.visual?.video?.soundtrackRepair;
  if(repair?.kind!=='preserved_soundtrack')return false;
  if(scene.sound?.audioSource!=='video'||scene.visual.video.speechBinding)
    throw new Error('A retained soundtrack repair needs source video audio and no adapter speech binding');
  const video=path.resolve(board,scene.visual.video.clip||'');
  if(typeof repair.videoPath!=='string'||path.resolve(board,repair.videoPath)!==video||hash(fs.readFileSync(video))!==repair.videoSha256)
    throw new Error('Retained soundtrack video changed');
  const lines=(scene.narration||[]).filter(n=>(n.tts||'').trim());
  const revisions=lines.map(n=>({lineId:n.id,revision:speechRevision(n,{tts:cast.find(c=>c.id===n.speaker)?.tts})}));
  if(JSON.stringify(repair.lines)!==JSON.stringify(revisions))throw new Error('Retained soundtrack dialogue or voice changed');
  if(!Array.isArray(repair.sources)||!repair.sources.length||
      JSON.stringify(repair.sources.flatMap(source=>source.lineIds||[]))!==JSON.stringify(lines.map(n=>n.id)))
    throw new Error('Retained soundtrack sources must cover the current lines in order');
  for(const source of repair.sources){
    if(!['native_video','selected_line_audio'].includes(source.kind)||typeof source.path!=='string')throw new Error('Invalid retained soundtrack source');
    if(source.kind==='selected_line_audio' && lines.some(line=>line.delivery==='on_screen' && source.lineIds.includes(line.id)))
      throw new Error('post_lipsync_forbidden: a soundtrack repair cannot replace on-screen speech with selected line audio');
    const file=path.resolve(board,source.path);
    if(hash(fs.readFileSync(file))!==source.sha256)throw new Error('Retained soundtrack source changed');
    media[file]=source.sha256;
  }
  media[video]=repair.videoSha256;
  return true; // Provenance only: neither adapter capability nor listening/lip-sync approval.
}
// A clip the gateway's retired per-shot scene route made (receipts before 2026-11-25) rendered each shot apart.
function perShotClip(videoPath) {
  const receipt=videoPath && path.resolve(videoPath)+'.astra-genai.json';
  if(!receipt || !fs.existsSync(receipt))return false;
  try { return require('../../_shared/scene-speech-receipt.js').perShotSceneOperation(JSON.parse(fs.readFileSync(receipt,'utf8')).operation); } catch { return false; }
}
function checkNativeVoiceCapacity(win, shot, binding, board) {
  const {speechRenderSelection}=require('../../_shared/video-selection.js');
  const {sceneSpeechRoute,assertRenderVoiceCapacity}=require('../../_shared/scene-cast.js');
  const localH3=require('../../_shared/local-h3.js');
  const {adapters}=require('../../_shared/video-catalog.json');
  const recorded={engine:binding.provider,model:binding.model,operation:binding.operation};
  const episode=path.basename(board)==='storyboard' ? path.dirname(board) : undefined;
  const {selection,saved,owner,cards,route:authored}=speechRenderSelection(win,shot,episode,recorded);
  const scene=owner ?? {};
  // Check the recorded engine as well when a later board selection has a different capacity.
  const selections=[{choice:selection,sceneRoute:authored,explicit:saved?.operation,exact:owner ? undefined : saved?.operation}];
  if(selection.engine!==recorded.engine || selection.model!==recorded.model || recorded.operation && recorded.operation!==selection.operation)
    selections.push({choice:recorded,explicit:recorded.operation,exact:recorded.operation});
  for(const {choice:rawChoice,sceneRoute,explicit,exact} of selections) {
    const available=adapters.filter(adapter=>adapter.engine===rawChoice.engine);
    if(!available.length)continue; // Historical adapters outside the registry have no published capacity.
    const route=sceneRoute ?? sceneSpeechRoute(scene,cards,rawChoice);
    if(!route.speakers.length)continue;
    const choice=rawChoice.engine==='mlx' ? localH3.renderSelection(rawChoice, route) : rawChoice;
    if(shot.visual.video.generateAudio===false || binding.generateAudio===false)
      throw new Error('scene_dialogue_audio_required: a native speaking take requires its generated soundtrack');
    const matchesModel = entry => choice.engine !== 'mlx' || !choice.model || !localH3.isAnyLocalH3Model(choice.model) || localH3.acceptsLocalH3ToolModel(entry.tool, choice.model);
    const explicitAdapter = explicit && (available.find(entry => entry.operation === explicit && matchesModel(entry)) ?? available.find(entry => entry.operation === explicit));
    if(explicit && (!explicitAdapter || explicitAdapter.voice?.lane === 'none' && explicitAdapter.voice?.dialogue !== 'requires_model_generated_scene_voice'))
      throw new Error('scene_speech_route: the selected operation cannot generate this native speaking take');
    // Old bindings often stored only the provider, model, and native mode. Recover their
    // speech operation from the scene; an explicitly recorded operation remains authoritative.
    const operation=exact ?? route.operation;
    const adapter=available.find(entry=>entry.operation===operation && matchesModel(entry)) ?? available.find(entry=>entry.operation===operation);
    if(route.mode==='generated' && adapter?.voice.dialogue==='requires_model_generated_scene_voice') {
      const spec=adapter.modelConstraints[choice.model];
      if(!spec || spec.operations && !spec.operations.includes(operation))
        throw new Error('scene_speech_route: this model cannot generate dialogue in the selected operation');
      continue;
    }
    if(route.mode!=='reference' || !['reference','conditional_reference'].includes(adapter?.voice.lane))
      throw new Error('scene_speech_route: this model and operation cannot supply the bound native dialogue');
    assertRenderVoiceCapacity({tool:adapter.tool,model:choice.model,scene,cards,route,perCard:perShotClip(binding.videoPath)});
  }
}
function check(work, board) {
  work=path.resolve(work); board=path.resolve(board);
  const file=path.join(board,'scenes.js');
  const win=require('./edit-plan.js').joined(evaluateWindowScript(fs.readFileSync(file,'utf8'),{filename:file}));
  const receipts = checkAssemblyRoutes(win,board);
  if(!Array.isArray(win.SCENES))throw new Error('SCENES missing');
  const rows=fs.readFileSync(path.join(work,'cards.tsv'),'utf8').split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#')).map(l=>l.split('\t'));
  const expected=win.SCENES.map((s,i)=>({s,i})).filter(({s})=>!['broll','outro'].includes(s.type));
  if(JSON.stringify(rows.map(r=>r[0]))!==JSON.stringify(expected.map(({i})=>String(i))))throw new Error('card order differs from SCENES');
  const media={}, warnings=[], actedIntervals={};
  for(const [k,{s,i}] of expected.entries()) {
    const audio=path.resolve(work,rows[k][1]);
    const bytes=fs.readFileSync(audio);
    if(!bytes.length)throw new Error('Empty audio for card '+i);
    require('./compose-speech.js').checkSilentTiming(s,board,win.SB_DOC?.performanceTimingVersion,audio);
    media[audio]=hash(bytes);
    if(s.visual?.video?.speechStatus==='stale')throw new Error('Dialogue-dependent video is stale for card '+i);
    const characters=win.SB_DOC?.characters||[];
    const cast=Array.isArray(characters)?characters:Object.entries(characters).map(([id,c])=>({...c,id}));
    const binding=s.visual?.video?.speechBinding;
    const selectedSpeech=receipts.nativeSceneSpeech.get(s.id);
    const retained=retainedSoundtrack(s,board,cast,media);
    const selectedClip=path.resolve(board,s.visual?.video?.clip ?? '');
    const sceneRender=receipts.sceneRenders.get(selectedClip);
    const originalDriver=usesConditioningTrack(s,board,audio,sceneRender,receipts.drivers.get(selectedClip));
    if(originalDriver && !(rows[k][4]||'').split(',').includes('sync=1'))
      throw new Error('post_lipsync_forbidden: keep the conditioning WAV aligned to its original picture');
    // A native-speech clip (MSR) spoke these lines from its prompt: they have no audio, and its soundtrack is the card audio.
    const native=binding?.mode==='native';
    if(native)checkNativeVoiceCapacity(win,s,binding,board);
    if(native && s.sound?.audioSource!=='video')throw new Error('Native speech video needs sound.audioSource video for card '+i);
    if(win.SB_DOC?.speechPlanVersion===1 && (s.narration||[]).some(n=>n.delivery==='on_screen') && s.visual?.video && !binding&&!retained&&!selectedSpeech)throw new Error('On-screen dialogue needs a video speech binding for card '+i+'; bind the clip with speech_manage attach_video');
    for(const line of native||retained||selectedSpeech?[]:s.narration||[]) {
      if(line.mediaStatus==='needs_audio')throw new Error('Regenerate modified dialogue '+line.id);
      if(win.SB_DOC?.speechPlanVersion===1 && (line.tts||'').trim() && !line.audio)throw new Error('Attach generated dialogue audio: '+line.id);
      if(line.audio) {
        const voice=cast.find(c=>c.id===line.speaker)?.tts;
        const revision=speechRevision(line,{tts:voice});
        if(line.audio.revision!==revision)throw new Error('Dialogue or voice changed: '+line.id);
        const source=path.resolve(board,line.audio.path);
        if(hash(fs.readFileSync(source))!==line.audio.sha256)throw new Error('Dialogue audio changed: '+line.id);
        media[source]=line.audio.sha256;
        if(!line.audio.generation || line.audio.generation.text!==line.tts)throw new Error('Missing dialogue generation receipt: '+line.id);
        characterVoice(win,{narration:[line]},line.audio.generation);
        const speechProof = require('../../_shared/character-speech.js');
        speechProof.verifiedSpeechGeneration(source,line.audio.generation,voice,line, speechProof.localSpeechProofOptions(cast.find(c => c.id === line.speaker), board, win));
        if(line.audio.generation.receiptPath)media[line.audio.generation.receiptPath]=hash(fs.readFileSync(line.audio.generation.receiptPath));
      }
    }
    if(binding) {
      if((s.visual.video.engine && binding.provider!==s.visual.video.engine)||(s.visual.video.model && binding.model!==s.visual.video.model && binding.model!==s.visual.video.frameModel))throw new Error('Video adapter changed for card '+i);
      if(path.resolve(board,s.visual.video.clip||'')!==path.resolve(binding.videoPath) || hash(fs.readFileSync(binding.videoPath))!==binding.videoSha256)throw new Error('Bound video changed for card '+i);
      const audio=(s.narration||[]).map(n=>native?{lineId:n.id,revision:speechRevision(n,{tts:cast.find(c=>c.id===n.speaker)?.tts})}:{lineId:n.id,sha256:n.audio?.sha256,revision:n.audio?.revision});
      if(JSON.stringify(binding.audio)!==JSON.stringify(audio))throw new Error('Video speech binding is stale for card '+i);
      if(binding.mode==='audio_conditioned' && s.sound?.audioSource==='video') {
        const known=receipts.drivers.get(path.resolve(board,binding.videoPath));
        if(known && binding.generationAudioSha256 && known!==binding.generationAudioSha256)
          throw new Error('conditioning_audio_unverified: the selected clip has a different generation-time driver');
        const driver=known ?? binding.generationAudioSha256;
        if(driver)require('./compose-speech.js').currentConditioningAudio(s,board,{index:i,work,
          timingVersion:win.SB_DOC?.performanceTimingVersion,driverSha256:driver,includeCardAudio:false,
          sceneRender:receipts.sceneRenders.get(path.resolve(board,binding.videoPath)),sceneCards:win.SCENES.filter(card=>card.scene===s.scene),characters:win.SB_DOC?.characters,
          audioPath:binding.generationAudioPath,sceneAudioPath:win.STRUCTURE?.scenes?.find(owner=>owner.no===s.scene)?.videoDirection?.audio?.path});
      }
      const acting=require('../../_shared/scene-acting.js');
      const payload=acting.scenePerformancePayload(acting.withThoughtClock(s,win.STRUCTURE?.scenes));
      if(binding.performanceRevision && binding.performanceRevision!==hash(JSON.stringify(payload)))warnings.push('card '+i+': performance plan changed since the clip was bound; inspect the clip against the current plan (stale)');
      if(!binding.performanceRevision)warnings.push('card '+i+': legacy video performance binding is unverified');
      media[binding.videoPath]=binding.videoSha256;
    }
    // The actual scene WAV must be tied to these lines, not merely accompanied by other WAVs.
    const lines=(s.narration||[]).filter(n=>(n.tts||'').trim());
    if (s.sound?.audioSource === 'video') {
      const extraction = (read(path.join(work, 'source-audio.json')) || []).find(item => item.card === String(i));
      if (!extraction || extraction.audio !== audio || extraction.audioSha256 !== media[audio] ||
          hash(fs.readFileSync(extraction.video)) !== extraction.sourceSha256)
        throw new Error('Missing or stale source soundtrack extraction for card ' + i);
      if (binding && path.resolve(extraction.video) !== path.resolve(binding.videoPath))
        throw new Error('Source soundtrack differs from bound speech video for card ' + i);
      if (selectedSpeech && (fs.realpathSync(extraction.video)!==selectedSpeech.source || extraction.sourceSha256!==selectedSpeech.sha256))
        throw new Error('Source soundtrack differs from the selected scene take for card ' + i);
      if (retained && (path.resolve(extraction.video) !== path.resolve(board,s.visual.video.soundtrackRepair.videoPath) ||
          extraction.sourceSha256 !== s.visual.video.soundtrackRepair.videoSha256))
        throw new Error('Source soundtrack differs from retained repaired video for card ' + i);
      media[extraction.video] = extraction.sourceSha256;
      if(retained)warnings.push('card '+i+': retained soundtrack repair has current source/line provenance; visible lip-sync and audio listening not_reviewed');
      warnings.push('card ' + i + ': source soundtrack retained; perceptual audio quality not_reviewed');
      continue; // Line/voice/video provenance above still applies; this WAV was extracted, not TTS-composed.
    }
    if(originalDriver && binding) {
      actedIntervals[i]=require('./compose-speech.js').verifyConditioningPerformance(s,win,i,board,work,audio,media[audio],sceneRender);
      continue;
    }
    const receipt=read(audio+'.generation.json')||read(audio+'.quality.json');
    if(require('../../_shared/scene-acting.js').hasCuedThought(s) && receipt?.generator!=='speech_compose')
      throw new Error('Compose the private speech at its authored frame for card '+i);
    if(win.SB_DOC?.speechPlanVersion===1 && lines.length && win.VOICE!=='user') {
      if(new Set(lines.map(n=>n.speaker)).size!==1 && receipt?.generator!=='speech_compose')throw new Error('An archived mixed-speaker shot lacks its composition receipt. Split new dialogue at each change of speaker.');
      const padded=lines.some(n=>(n.acting?.leadInSeconds??0)>0||(n.acting?.tailOutSeconds??0)>0) || s.performance?.some(event=>event.kind==='action' && (win.SB_DOC?.performanceTimingVersion===1 || event.durationSeconds!==undefined || event.withGroup!==undefined));
      const direct=!padded && !require('../../_shared/scene-acting.js').hasCuedThought(s) && lines.length===1 && lines[0].audio?.sha256===media[audio];
      if(!direct && (!receipt || receipt.audioSha256!==media[audio] || JSON.stringify(receipt.lineIds)!==JSON.stringify(lines.map(n=>n.id)) || receipt.expectedText!==lines.map(n=>n.tts).join('. ')))throw new Error('Scene WAV has no current line-bound generation receipt for card '+i);
    }
    // Generation receipts validate voice and speed, never a listening score.
    if(receipt?.generator==='speech_compose') {
      const composition=require('./compose-speech.js');
      if(JSON.stringify(receipt.lineSources)!==JSON.stringify(composition.lineSources(lines)))throw new Error('Scene audio composition is stale for card '+i);
      if(receipt.audioSha256!==media[audio])throw new Error('Scene audio composition changed for card '+i);
      const {intervals,durationSeconds:duration}=composition.sceneTiming(s,board,win.SB_DOC?.performanceTimingVersion,win.STRUCTURE?.scenes);
      if(JSON.stringify(receipt.intervals)!==JSON.stringify(intervals))throw new Error('Scene audio timing intervals are stale for card '+i);
      if(Math.abs(composition.duration(audio)-duration)>0.03)throw new Error('Scene audio does not preserve planned acting timing for card '+i);
      actedIntervals[i]=intervals;
    } else if(receipt) {
      if(lines.some(n=>(n.acting?.leadInSeconds??0)>0||(n.acting?.tailOutSeconds??0)>0))throw new Error('Compose planned acting timing for card '+i);
      characterVoice(win,s,receipt);
      authorizeSpeed(work,'generation',receipt.generationSpeed??1);
      authorizeSpeed(work,'final',receipt.playbackSpeed??1);
    }
  }
  assertVideoPerformanceOwnership(win.SCENES,board,undefined,receipts);
  fs.writeFileSync(path.join(work,REPORT),JSON.stringify({status:'not_reviewed',policy:'speech-provenance-v1',warnings,inputs:media,actedIntervals,approved:false},null,2)+'\n');
  return media;
}
function checkTempo(work,speed,min=1,max=1) {
  if ([min,max].some(n => Number(n) !== 1)) throw new Error('Per-card tempo changes are forbidden; assembly is fixed at 1.0');
  authorizeSpeed(work, 'final', Number(speed));
  const cards=path.join(work,'cards.tsv');if(!fs.existsSync(cards))return;
  const generated=fs.readFileSync(cards,'utf8').split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#')).some(l=>{
    const p=path.resolve(work,l.split('\t')[1])+'.quality.json';
    return fs.existsSync(p)&&JSON.parse(fs.readFileSync(p,'utf8')).generator==='tts_elevenlabs_generate';
  });
  if(generated&&[speed,min,max].some(n=>Number(n)!==1))throw new Error('ElevenLabs narration forbids post-synthesis tempo changes; set SPEED=1 and ATEMPO_MIN=ATEMPO_MAX=1, use generation.speed');
}
module.exports={characterVoice,check,lastReport,normalize,cer,checkTempo,retainedSoundtrack};
if(require.main===module){
  try{
    const [command,work,arg]=process.argv.slice(2);
    const dir=command==='check'?work:command, board=(command==='check'?arg:work)||path.resolve(dir,'../storyboard');
    if(!dir) throw new Error('usage: check-tts-quality.js check <workdir> [storyboard]');
    check(dir,board);
    const report=lastReport(dir);
    console.log(report.warnings.length?`Generated narration proceeds with ${report.warnings.length} unverified provenance warning(s); see ${REPORT}`:'Speech media recorded; listening not performed and no approval required');
  }catch(e){console.error('TTS quality: '+e.message);process.exitCode=1;}
}
