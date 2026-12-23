#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {evaluateWindowScript}=require('../../_shared/scenes-vm.js');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const motion=require('./measure-motion.js');
const expectation=require('./motion-expectation.js');
const audioSignal=require('../../_shared/audio-signal.js');
const audioPacing=require('./check-audio-pacing.js');

function renderedTimeline(work,master){
  const rate=execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=avg_frame_rate','-of','csv=p=0',master],{encoding:'utf8'}).trim();
  const [num,den]=rate.split('/').map(Number),fps=num/den;
  if(!Number.isFinite(fps)||fps<=0)throw new Error('cannot read the master frame rate');
  const rows=fs.readFileSync(path.join(work,'work/edit-timeline.tsv'),'utf8').trim().split('\n').map(l=>l.split('\t'));
  return {rows,fps};
}

function checkSound(master,scenes,{rows,fps}){
  const signal=audioSignal.inspect(master);
  const {status,spans}=signal;
  const last=rows.at(-1);
  const featureSeconds=(Number(last[1])+Number(last[2]))/fps;
  if(status==='missing'||status==='silent'||audioSignal.covers(spans,0,featureSeconds,1/fps))
    throw new Error('the assembled feature has no audible soundtrack; add effects, ambience or the intended speech before delivery');
  const silent=[];
  for(const [id,start,frames] of rows){
    const shot=scenes[+id];
    if(!shot)throw new Error('timeline references an unknown card: '+id);
    const generated=shot.shot?.render?.mode==='generated_video'||shot.visual?.video?.clip||
      shot.productionPlan?.cuts?.some(cut=>cut.kind==='generated_video');
    if(!generated)continue;
    const seconds=+frames/fps;
    if(audioSignal.covers(spans,+start/fps,seconds,Math.min(1/fps,seconds/10)))
      silent.push(`shot ${Number(id)+1}${shot.id?` (${shot.id})`:''} at ${(+start/fps).toFixed(2)}s`);
  }
  if(silent.length)throw new Error(`assembled generated shots below ${audioSignal.SILENCE_DB} dBFS throughout: ${silent.join(', ')}. Add effects or ambience to the mix or bind the intended soundtrack.`);
  return signal;
}

// Measure every card, retaining proxy motion findings as quality warnings.
// Read/decode/timing errors still fail; a low difference score is not proof of a freeze.
function cardMotion(master,scenes,policy,{rows,fps}){
  const stillLimit=motion.plateStillLimit(policy),cards=[],problems=[],collectedSamples=[];
  const collectMeasure=(file,win)=>{
    const raw=motion.samples(file,win);
    const base=win?.start||0;
    for(const sample of raw)collectedSamples.push({time:base+sample.time,diff:sample.diff});
    return motion.summarize(raw);
  };
  for(const [id,start,frames] of rows){
    const s=scenes[+id];
    if(!s)throw new Error('timeline references an unknown card: '+id);
    const assessed=expectation.assess(master,s,{start:+start/fps,seconds:+frames/fps,policy,fps,measure:collectMeasure});
    const single=assessed.windows.length===1?assessed.windows[0]:null;
    const kind=single?({video:'video',explanatory:'card',still_camera:'still',intentional_still:'still'}[single.kind]||'unknown'):'mixed';
    // Keep legacy aggregate fields for report readers; findings always use cut windows.
    const aggregate=single?single.measured:motion.measure(master,{start:+start/fps,seconds:+frames/fps});
    cards.push({card:+id,kind,...aggregate,...assessed,findings:assessed.warnings});
    assessed.warnings.forEach(f=>problems.push('card '+id+': '+f));
  }
  for(const problem of problems) console.error('Assembled motion warning: '+problem);
  return {sampleFps:motion.SAMPLE_FPS,plateStillLimit:stillLimit,cards,warnings:problems,semanticReview:'not_reviewed',status:problems.length?'needs-review':'no-proxy-findings',_samples:collectedSamples};
}
const duration=f=>{
  const n=Number(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=duration','-of','csv=p=0',f],{encoding:'utf8'}).trim());
  if(!Number.isFinite(n)||n<=0)throw new Error('cannot measure video duration: '+f);return n;
};
const BASE=['reel.mp4','reel-sub.mp4','subs.srt'],SPLICED=['reel-spliced.mp4','reel-sub-spliced.mp4','subs-spliced.srt'];
const hashes=(work,files)=>Object.fromEntries(files.map(f=>[f,fs.existsSync(path.join(work,f))?hash(path.join(work,f)):null]));
function match(work,expected){for(const [file,want] of Object.entries(expected))if((fs.existsSync(path.resolve(work,file))?hash(path.resolve(work,file)):null)!==want)throw new Error('checked output was replaced: '+file)}
function load(work){
  // The speed pass and the delivery proof run after the builder. The folder says whether its film came from a join list.
  const rows=path.resolve(work,'joined/rows.json');
  if(fs.existsSync(rows))process.env.JOINED_ROWS=rows; else delete process.env.JOINED_ROWS;
  const proof=JSON.parse(fs.readFileSync(path.join(work,'build-plan-check.json'),'utf8'));
  const source=path.join(proof.storyboard,'scenes.js');
  const speechMedia=require('./check-tts-quality.js').check(work,proof.storyboard);
  match(work,{[source]:proof.scenesSha256,'cards.tsv':proof.cardsSha256,'segs.tsv':proof.segsSha256});
  if(!proof.resolvedCardsSha256||!proof.editPlanSha256)throw new Error('rebuild: missing compiled edit provenance');
  match(work,{'cards.resolved.tsv':proof.resolvedCardsSha256,'edit-plan.json':proof.editPlanSha256});
  if(!proof.mediaSha256)throw new Error('rebuild: missing media provenance');
  match(work,proof.mediaSha256);
  for(const [file,digest] of Object.entries(speechMedia))if(proof.mediaSha256[file]!==digest)throw new Error('rebuild: missing or stale audio review provenance: '+file);
  const win=require('./edit-plan.js').joined(evaluateWindowScript(fs.readFileSync(source,'utf8'),{filename:source}));
  require('./explicit-subtitles.js').match(work,win.SCENES,proof);
  const groupChecks=require('./video-groups.js').verifyRendered(work,proof.storyboard,win.SCENES,proof);
  if(groupChecks.length)fs.writeFileSync(path.join(work,'group-check.json'),JSON.stringify(groupChecks,null,2)+'\n');
  return {proof,board:win,scenes:win.SCENES,policy:win.MOTION_POLICY};
}
function masters(work){
  const verified=JSON.parse(fs.readFileSync(path.join(work,'assembled-check.json'),'utf8'));
  if(!verified.outputs||BASE.some(f=>!Object.hasOwn(verified.outputs,f))||!verified.outputs['reel.mp4'])throw new Error('rebuild: both masters and subtitles need a current proof');
  match(work,verified.outputs);
  if(!verified.editCheckSha256)throw new Error('rebuild: missing rendered edit verification');
  match(work,{'edit-check.json':verified.editCheckSha256});
  if(verified.musicSha256)match(work,{'work/music-timeline-resolved.json':verified.musicSha256,
    'work/bgmgate.list':verified.musicGatesSha256,'work/bed-ducked.wav':verified.mixedScoreSha256});
  if(verified.audienceSha256)match(work,{'work/audience-resolved.json':verified.audienceSha256});
  if(verified.groupCheckSha256)match(work,{'group-check.json':verified.groupCheckSha256});
  return verified;
}
function check(work,delivery,burned,subtitles){
  const {proof,board,scenes,policy}=load(work),master=path.join(work,'reel.mp4');
  if(delivery){
    const verified=masters(work),inserted=scenes.some(s=>s.type==='broll');
    if (Array.isArray(board.MUSIC?.$timeline) && !verified.musicSha256 && !(verified.silentFilm && !board.MUSIC.$timeline.length))
      throw new Error('Rebuild the master to record its timeline score before delivery');
    const expectedNames=inserted?SPLICED:BASE;
    const names=[delivery,burned,subtitles];
    if(names.some((f,i)=>!f||path.resolve(work,f)!==path.join(work,expectedNames[i])))throw new Error('delivery must name the checked set: the clean master plus the fixed reel-sub/subs names (both sidecar files are optional)');
    if(inserted){
      const splice=JSON.parse(fs.readFileSync(path.join(work,'splice-check.json'),'utf8'));
      if(splice.assembledSha256!==hash(path.join(work,'assembled-check.json'))||!splice.outputs||SPLICED.some(f=>!Object.hasOwn(splice.outputs,f))||!splice.outputs['reel-spliced.mp4'])throw new Error('missing or stale splice proof');
      match(work,splice.inputs);match(work,splice.outputs);
    }
    const expected=verified.duration+scenes.filter(s=>s.type==='broll').reduce((sum,s)=>sum+s.duration,0);
    for(const file of names.slice(0,2).filter(f=>fs.existsSync(path.resolve(work,f))))if(Math.abs(duration(path.resolve(work,file))-expected)>.2)throw new Error('assembled timeline differs from the checked master plus planned inserts');
    return;
  }
  const first=proof.cards[0],planned=scenes[first].duration;
  const actual=duration(path.join(work,'work',`v${first}.mp4`));
  if(!Number.isFinite(planned)||Math.abs(actual-planned)>.5)throw new Error(`opening is ${actual}s but the plan says ${planned}s; reconcile measured narration and trim before assembly`);
  if(fs.existsSync(path.join(work,'reel-sub.mp4'))&&Math.abs(duration(path.join(work,'reel-sub.mp4'))-duration(master))>.07)throw new Error('clean master and the legacy reel-sub.mp4 differ in duration');
  require('./check-edit-timeline.js').check(work);
  const timeline=renderedTimeline(work,master);
  const masterSignal=process.env.SILENT!=='1'?checkSound(master,scenes,timeline):null;
  const score = process.env.SILENT === '1' ? undefined : require('./music-timeline.js').checkedScore(work,board,timeline.fps);
  const {_samples:motionSamples,...measured}=cardMotion(master,scenes,policy,timeline);
  // Guidance, not a gate (owner 2026-10-16): a text-led card past 8 seconds is recorded for review and the build continues.
  for(const i of proof.cards)if(scenes[i].shot?.render?.mode==='editorial_html'&&duration(path.join(work,'work',`v${i}.mp4`))>8.07){
    const w='card '+i+': text-led card runs past 8 seconds after encoding; split it or shorten the line when the read drags';
    measured.warnings.push(w);measured.status='needs-review';console.error('Assembled warning: '+w);
  }
  let pacing;
  try{
    pacing=audioPacing.analyze({work,master,board,scenes,timeline,masterSignal,motionSamples,motionCards:measured.cards});
  }catch(err){
    pacing={version:1,status:'unavailable',note:String(err?.message||err),summary:{totalFindings:0,high:0,medium:0,info:0,featureSeconds:0},findings:[]};
  }
  const pacingWarnings=audioPacing.formatWarnings(pacing);
  if(pacingWarnings.length){
    for(const w of pacingWarnings)console.error(w);
    const reportPath=path.join(work,'build-report.txt');
    if(fs.existsSync(reportPath))fs.appendFileSync(reportPath,pacingWarnings.join('\n')+'\n');
  }
  fs.writeFileSync(path.join(work,'assembled-check.json'),JSON.stringify({...(process.env.SILENT==='1' ? {silentFilm:true} : {}),...(score ? {musicSha256:hash(path.join(work,'work/music-timeline-resolved.json')),
    musicGatesSha256:hash(path.join(work,'work/bgmgate.list')),mixedScoreSha256:hash(path.join(work,'work/bed-ducked.wav'))} : {}),...(
    fs.existsSync(path.join(work,'work/audience-resolved.json')) ? {audienceSha256:hash(path.join(work,'work/audience-resolved.json'))} : {}),
    editCheckSha256:hash(path.join(work,'edit-check.json')),groupCheckSha256:scenes.some(s=>s.visual?.video?.groupPlan!==undefined)?hash(path.join(work,'group-check.json')):null,outputs:hashes(work,BASE),duration:duration(master),opening:actual,plannedOpening:planned,motion:measured,audioPacing:pacing},null,2)+'\n');
}
function splice(work,args,finish=false){
  const {proof,scenes}=load(work);masters(work);
  const record=path.join(work,'splice-check.json');
  if(finish){
    const saved=JSON.parse(fs.readFileSync(record,'utf8'));
    if(saved.assembledSha256!==hash(path.join(work,'assembled-check.json')))throw new Error('master changed during splice');
    if (saved.bodyCuts) {
      let offset = 0;
      const seconds = file => Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',path.join(work,'splice',file)],{encoding:'utf8'}));
      saved.deliverySegments = [{bodyStart:0,splicedStart:0}];
      saved.bodyCuts.forEach((bodyStart,i) => {
        offset += seconds('reel-s'+i+'.mp4') + seconds('clip'+i+'.mp4');
        if (!Number.isFinite(offset)) throw new Error('Unmeasurable splice segment');
        saved.deliverySegments.push({bodyStart,splicedStart:offset});
      });
    }
    match(work,saved.inputs);saved.outputs=hashes(work,SPLICED);fs.writeFileSync(record,JSON.stringify(saved,null,2)+'\n');return;
  }
  const inserts=scenes.map((s,i)=>({s,i})).filter(({s})=>s.type==='broll');
  if(args.length!==inserts.length*2)throw new Error('splice count differs from SCENES');
  const inputs={};
  inserts.forEach(({s,i},j)=>{
    const declared=s.visual?.renderedFile||s.visual?.clip;
    if(typeof declared!=='string')throw new Error('b-roll needs visual.renderedFile or visual.clip');
    const file=path.resolve(proof.storyboard,declared),actual=path.resolve(work,args[j*2]);
    if(file!==actual)throw new Error('splice clip differs from the declared source');
    const t=scenes.slice(0,i).reduce((sum,s,k)=>sum+(['broll','outro'].includes(s.type)?0:duration(path.join(work,'work',`v${k}.mp4`))),0);
    if(Math.abs(Number(args[j*2+1])-t)>.07||!Number.isFinite(Number(args[j*2+1])))throw new Error('splice position differs from SCENES order');
    if(Math.abs(duration(file)-s.duration)>.1)throw new Error('splice clip duration differs from SCENES');
    inputs[file]=hash(file);
  });
  fs.writeFileSync(record,JSON.stringify({assembledSha256:hash(path.join(work,'assembled-check.json')),bodyCuts:inserts.map((_,i)=>Number(args[i*2+1])),inputs},null,2)+'\n');
}
if(require.main===module){try{
 const [work,mode,...args]=process.argv.slice(2),dir=path.resolve(work);
 if(mode==='--splice-start')splice(dir,args);else if(mode==='--splice-finish')splice(dir,[],true);else check(dir,mode,...args);
 console.log('Assembled timeline verified.');
}catch(e){console.error('assembly: '+e.message);process.exitCode=1}}
module.exports={check,splice,checkSound};
