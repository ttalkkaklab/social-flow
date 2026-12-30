#!/usr/bin/env node
'use strict';
// Run against the source plan on every assembly, never a cached PASS marker.
const fs = require('node:fs');
const path = require('node:path');
const {evaluateWindowScript}=require('../../_shared/scenes-vm.js');
const {createHash} = require('node:crypto');
const {verifyClip}=require('./slide-render-proof.js');

function verifyManifest(work,board,scenes,format,{sourceBoard,videoWarningsApproved=false,pins=require('./scene-takes.js').selectedSceneTakes(board,scenes)}={}){
  const media={};
  const remember=file=>{media[file]=createHash('sha256').update(fs.readFileSync(file)).digest('hex')};
  const lines=fs.readFileSync(path.join(work,'segs.tsv'),'utf8').split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#')).map(l=>l.split('\t'));
  const selectedByShot=new Map();
  for(const take of pins) {
    let priorEnd=0;
    for(const id of take.shotIds) {
      const shot=scenes.find(s=>s.id===id);
      if (take.shotIds.length>1 && (!(Number.isFinite(shot.edit?.out) && shot.edit.out>(shot.edit.in??0)) || (shot.edit.in??0)<priorEnd))
        throw new Error('scene_take_intervals: set ordered observed edit.in/out for '+id);
      if(take.pairFrames) {
        const second=id===take.shotIds[1];
        const start=second?take.cutFrame:0, end=second?take.pairFrames:take.cutFrame;
        if(Math.round((shot.edit.in??0)*24)!==start || Math.round(shot.edit.out*24)!==end)
          throw new Error('group_spans: match the selected camera cut on '+id);
      }
      priorEnd=shot.edit?.out??0;
      if(shot.visual?.video?.groupPlan || shot.visual?.slide || shot.visual?.reuse || ['broll','outro'].includes(shot.type))
        throw new Error('scene_take_mismatch: card '+id+' must use selected take '+take.requestId);
      const decision=sourceBoard?.STRUCTURE?.scenes?.find(scene=>scene.no===shot.scene)?.music?.decision;
      if(take.h3BackgroundMusic === true && decision!=='native' && (decision || sourceBoard?.STORY?.authoring==='story-first'))
        throw new Error('scene_music_conflict: select an unscored take for '+id+' to preserve the dialogue and location sound');
      if(take.nativeSpeechShotIds?.includes(id) && shot.sound?.audioSource!=='video')
        throw new Error('scene_take_soundtrack: use the selected native soundtrack on '+id);
      selectedByShot.set(id,take);
    }
  }
  const expected=[];
  const grouped=scenes.some(s=>s.visual?.video?.groupPlan!==undefined);
  const edits=grouped?require('./edit-plan.js').preview(sourceBoard ?? scenes,{videoWarningsApproved}):[];
  const checkedGroups=new Set();
  scenes.forEach((s,i)=>{
    if(['broll','outro'].includes(s.type))return;
    const segs=s.narration?.length?s.narration:[{tts:'',sub:''}];
    segs.forEach((seg,j)=>expected.push({s,i,j,seg}));
  });
  if(lines.length!==expected.length)throw new Error('segs.tsv segment count differs from SCENES');
  lines.forEach((cols,k)=>{
    const {s,i,j,seg}=expected[k];
    if(cols.length!==5||cols[0]!==String(i)||cols[1]!==String(j)||cols[3]!==String(seg.tts||'')||cols[4]!==String(seg.sub??seg.tts??''))throw new Error('segs.tsv narration/order differs from SCENES at row '+(k+1));
    if(s.visual?.slide){
      const clips=cols[2].split('|'),groups=seg.revealGroups||[j+1];
      if(!Array.isArray(groups)||groups.length!==clips.length)throw new Error('sub-reveal groups must be declared in narration[].revealGroups');
      for(const [part,visual] of clips.entries()){
        if(!visual.startsWith('@')||visual.includes('::'))throw new Error('slide segments must use the checked clip directly, without an overlay');
        const file=path.resolve(work,visual.slice(1));
        // A|B sub-reveals retain their own numbered proof groups.
        const match=path.basename(file).match(/^r(\d+)\.mp4$/);
        if(!match)throw new Error('slide clip must be r<group>.mp4: '+file);
        const group=Number(match[1]);
        if(group!==groups[part])throw new Error('slide clip group differs from the narrated segment');
        verifyClip(file,path.resolve(board,s.visual.slide.file),group);remember(file);
      }
    } else {
      const production=require('./check-production.js');
      if(s.visual?.video?.groupPlan!==undefined){
        if(checkedGroups.has(i))return;
        const edit=edits.find(p=>p.card===i);
        const p=s.visual.video.groupPlan;
        const groups=require('./video-groups.js').checkManifest(s,board,work,lines.filter(r=>r[0]===String(i)),{handleFrames:Math.ceil(edit.handle*p.fps-1e-6)});
        groups.groups.forEach(g=>remember(g.file));
        checkedGroups.add(i);
        return;
      }
      const reuse=s.visual?.reuse;
      if(reuse!==undefined && !videoWarningsApproved)production.validateReuseAsset(board,s,format);
      const selected=selectedByShot.get(s.id);
      // Flow approvals cover the immutable source board. Project the verified
      // selection into this build without writing a clip back into scenes.js.
      const generated=selected?.flow ? selected.source : s.visual?.video?.clip;
      const declared=reuse?.clip||generated||s.visual?.renderedFile||s.visual?.clip;
      if(typeof declared!=='string'||!declared.trim())throw new Error('non-slide scene needs visual.video.clip, visual.renderedFile or visual.clip before assembly');
      const source=(generated||reuse) ? require('./check-production.js').assetPath(board,declared) : path.resolve(board,declared);
      const flowDir=path.resolve(board,'videos','google-flow')+path.sep;
      if(!selected?.flow && fs.realpathSync(source).startsWith(flowDir))
        throw new Error('scene_take_mismatch: select a verified Flow take for '+s.id);
      if(selected && fs.realpathSync(source)!==selected.source &&
          !require('./scene-takes.js').isFinishedTake(selected.source,fs.realpathSync(source)))
        throw new Error('scene_take_mismatch: card '+s.id+' must use selected take '+selected.requestId);
      if(!fs.statSync(source).isFile())throw new Error('declared source is not a file');
      if(cols[2].includes('::')||cols[2].includes('|')||path.resolve(work,cols[2].replace(/^@/,''))!==source)throw new Error('segment media differs from the declared source');
      remember(source);
      if (s.moments?.length && Number.isInteger(s.scene) && s.scene>0 && (!selected || selected.shotIds.length===1)) {
        const notes=require('../../storyboard/references/observed-reads.js');
        const note=notes.receipt(board,s.scene).shots[s.id];
        const windows=notes.intervals(s,note,media[source]);
        // A joined shot can play in several stretches: a moment is lost when none of them holds it.
        const cut=windows && windows.find(w=>(selected?.played ?? [s]).every(part=>notes.lost(part,[w]).length));
        if (cut) throw new Error('observed_read_trim: keep '+s.id+'/'+cut.momentId+' from '+cut.start+'s to '+cut.end+'s before assembly.');
      }
    }
  });
  return media;
}

function verify(work, board) {
  const file = path.join(board, 'scenes.js');
  if (!fs.existsSync(file)) throw new Error('source storyboard/scenes.js is required; pass the storyboard directory as build-reel.sh argument 2');
  const win = require('./edit-plan.js').joined(evaluateWindowScript(fs.readFileSync(file, 'utf8'), {filename:file}));
  const voiceErrors = require('../../_shared/character-voice.js').boardVoiceErrors(win, board);
  const sourceAudioOnly = Array.isArray(win.SCENES) && win.SCENES.length > 0 &&
    win.SCENES.every(s => s.sound?.audioSource === 'video' || !(s.narration || []).some(n => (n.tts || '').trim()));
  if (voiceErrors.length && !sourceAudioOnly) throw new Error(voiceErrors.join('; '));
  if (voiceErrors.length) console.warn('Existing soundtrack metadata warnings: ' + voiceErrors.join('; '));
  fs.writeFileSync(path.join(work, 'source-voice-warnings.json'), JSON.stringify({sourceAudioOnly, warnings: voiceErrors}, null, 2) + '\n');
  // Invalid subtitle inputs are not quality warnings and cannot be approved away.
  const subtitleMedia=require('./explicit-subtitles.js').media(work,win.SCENES);
  const videoGate = require('./assembly-video-gate.js').check(work, board);
  const expected = win.SCENES.map((s,i)=>({s,i})).filter(({s})=>!['broll','outro'].includes(s.type)).map(({i})=>i);
  const cards = fs.readFileSync(path.join(work, 'cards.tsv'), 'utf8').split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#'));
  const ids = cards.map(l=>l.split('\t')[0]);
  if (JSON.stringify(ids)!==JSON.stringify(expected.map(String))) throw new Error('cards.tsv does not match SCENES order; no unplanned opening, missing card or duplicate card is allowed');
  let snapshotVideo;
  try { snapshotVideo = require('../../_shared/video-selection.js').readVideoSnapshot(path.dirname(board))?.config?.models?.video; } catch { /* Legacy or board-level choice applies. */ }
  const editResult=require('./edit-plan.js').write(work,win,{videoWarningsApproved:videoGate.continueWithWarnings,snapshotVideo});
  const pins=require('./scene-takes.js').selectedSceneTakes(board,win.SCENES);
  const videoSha256=verifyManifest(work,board,win.SCENES,win.FORMAT,{sourceBoard:win,videoWarningsApproved:videoGate.continueWithWarnings,pins});
  // A cutaway or a borrowed sound is a source of the film too: it is hashed here and must meet the upload level.
  if (process.env.JOINED_ROWS) for (const f of JSON.parse(fs.readFileSync(process.env.JOINED_ROWS,'utf8')).files) videoSha256[f] ??= createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  const h3Deliveries={};
  for(const take of pins) {
    const sources=take.delivery?.h3Sources;
    if(sources?.length && Object.entries(videoSha256).some(([file,sha])=>sha===take.sha256 && fs.realpathSync(file)===take.source))
      h3Deliveries[take.sha256]=sources;
  }
  const h3MusicCards={};
  for(const take of pins.filter(t=>typeof t.h3BackgroundMusic==='boolean')) {
    for(const id of take.shotIds) {
      const index=win.SCENES.findIndex(shot=>shot.id===id);
      h3MusicCards[index]={nativeScore:take.h3BackgroundMusic, source:take.source, overlay:take.h3BackgroundMusic && !process.env.JOINED_ROWS && win.SCENES[index].sound?.audioSource!=='video'};
    }
  }
  const unknownScoreCards = pins.filter(t => t.h3BackgroundMusic === null).flatMap(t => t.shotIds);
  const mediaSha256={...videoSha256,...require('./check-tts-quality.js').check(work,board),...subtitleMedia};
  const hash = p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
  const groupPlans={};
  const edits=editResult.plan;
  win.SCENES.forEach((s,i)=>{
    if(s.visual?.video?.groupPlan!==undefined){
      const p=s.visual.video.groupPlan;
      groupPlans[i]=require('./video-groups.js').compile(s,board,{mode:win.PRODUCTION?.mode,handleFrames:Math.ceil(edits.find(e=>e.card===i).handle*p.fps-1e-6)});
    }
  });
  const plugin = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../.claude-plugin/plugin.json'),'utf8'));
  fs.writeFileSync(path.join(work, 'build-plan-check.json'), JSON.stringify({videoGate,videoSha256,h3Deliveries,h3MusicCards,unknownScoreCards,authoredBaseMusic:Boolean(win.MUSIC?.base),ttsGate:require('./check-tts-quality.js').lastReport(work),mediaSha256,groupPlans,version:plugin.version,storyboard:board,scenesSha256:hash(file),cardsSha256:hash(path.join(work,'cards.tsv')),segsSha256:hash(path.join(work,'segs.tsv')),resolvedCardsSha256:hash(path.join(work,'cards.resolved.tsv')),editPlanSha256:hash(path.join(work,'edit-plan.json')),checks:['check-scenes','check-slide','segment-inputs','edit-plan'],cards:expected},null,2)+'\n');
}
// The assembly gate re-enters this module for grouped manifest checks during verify().
// Publish the API before the CLI invokes it, just as a completed require() would.
module.exports={verify,verifyManifest};
if (require.main === module) {
  try {
    if (!process.argv[2]) throw new Error('usage: verify-build-plan.js <workdir> [storyboard directory]');
    const work = path.resolve(process.argv[2]);
    verify(work, path.resolve(process.argv[3] || path.join(work, '../storyboard')));
    console.log('Assembly preflight complete; see build-plan-check.json for video warnings and user approval.');
  } catch (e) {console.error('build plan: '+e.message);process.exitCode=1;}
}
