#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const pairs=[['reel-fast.mp4','video.mp4'],['reel-sub-fast.mp4','video-sub.mp4'],['subs-fast.srt','subs.srt']];
// Start points on a splice boundary belong to the following body segment; end
// points on that boundary belong to the preceding segment, before the inserted clip.
function audienceDelivery(events, segments, speed) {
  const convert = (t, end) => {
    const anchor = segments.filter((s,i) => i === 0 || (end ? s.bodyStart < t - 1e-8 : s.bodyStart <= t + 1e-8)).at(-1);
    return (anchor.splicedStart + t - anchor.bodyStart) / speed;
  };
  return events.map(({shotId,id,bodyStartSeconds,bodyEndSeconds,sourceStartSeconds,sourceEndSeconds,sourceSha256,effectiveFadeInSeconds,derivation,songId}) => ({shotId,id,bodyStartSeconds,bodyEndSeconds,
    ...(songId ? {songId} : {}),
    ...(sourceStartSeconds === undefined ? {} : {sourceStartSeconds, sourceEndSeconds, sourceSha256, effectiveFadeInSeconds}),
    ...(derivation ? {derivation} : {}),
    ...(segments?.length ? {deliveryStartSeconds:convert(bodyStartSeconds,false),deliveryEndSeconds:convert(bodyEndSeconds,true)} : {}),
    listening:'not_reviewed'}));
}
// A splice interrupts the body score. Two pieces of the same cue must not
// claim the inserted footage between them, even when both use the same file.
function deliveryScore(spans, segments, speed, muted = []) {
  return spans.map(span => {
    let bodyRanges = [{start:span.startSeconds,end:span.endSeconds}];
    for (const [from,to] of muted) {
      bodyRanges = bodyRanges.flatMap(({start,end}) => {
        if (to <= start || from >= end) return [{start,end}];
        return [{start,end:from},{start:to,end}].filter(piece => piece.end > piece.start);
      });
    }
    const ranges = (segments ?? []).flatMap((seg,i) => bodyRanges.flatMap(piece => {
      const start = Math.max(piece.start, seg.bodyStart);
      const end = Math.min(piece.end, segments[i+1]?.bodyStart ?? Infinity);
      if (end <= start) return [];
      return [{startSeconds:(seg.splicedStart + start - seg.bodyStart)/speed,
        endSeconds:(seg.splicedStart + end - seg.bodyStart)/speed}];
    }));
    const {id, cue, songId, sourceSha256, sourceStartSeconds = 0, startSeconds, endSeconds} = span;
    return {id, cue, songId, sourceSha256, sourceStartSeconds, bodyStartSeconds:startSeconds, bodyEndSeconds:endSeconds,
      ...(segments ? {deliveryRanges:ranges} : {}), listening:'not_reviewed'};
  });
}
// Compare the editor's cue rows with authored identities and the measured body clock.
function scoreFindings(music, shots, proof, directory) {
  const timeline = require('./music-timeline.js');
  const findings = timeline.comparePlaybackScore(music,proof.music,undefined,undefined,directory);
  if (findings.length || !proof.musicEdit || !Array.isArray(music?.$timeline)) return findings;
  const {rows,fps,durationSeconds,segments,muted} = proof.musicEdit;
  const expected = timeline.resolveTimeline(timeline.compileTimeline(music,shots,()=>undefined),rows,fps,durationSeconds);
  const deliveries = deliveryScore(expected,segments,proof.speed,muted);
  for (const span of deliveries) {
    const placed = proof.music.find(row => row.id === span.id);
    if (placed.bodyStartSeconds !== span.bodyStartSeconds || placed.bodyEndSeconds !== span.bodyEndSeconds ||
        JSON.stringify(placed.deliveryRanges) !== JSON.stringify(span.deliveryRanges)) findings.push('Wrong delivery timing: ' + span.id);
  }
  return findings;
}
function record(work,speed){
  if(!Number.isFinite(speed)||speed<=0)throw new Error('Invalid delivery speed');
  let provenance;
  const sourceProof=path.join(work,'build-plan-check.json');
  if(fs.existsSync(sourceProof)){
    const spliced=fs.existsSync(path.join(work,'reel-spliced.mp4'));
    require('./verify-assembled.js').check(work,...(spliced?['reel-spliced.mp4','reel-sub-spliced.mp4','subs-spliced.srt']:['reel.mp4','reel-sub.mp4','subs.srt']));
    const source=JSON.parse(fs.readFileSync(sourceProof,'utf8'));
    provenance={kind:'storyboard',scenesSha256:source.scenesSha256,editCheckSha256:hash(path.join(work,'edit-check.json')),assembledSha256:hash(path.join(work,'assembled-check.json'))};
    const h3Sources=[];
    for(const [file,sha256] of Object.entries(source.videoSha256 || {})) {
      const adjacent=file+'.astra-genai.json';
      if(!fs.existsSync(adjacent)) {
        const conformed=source.h3Deliveries?.[sha256];
        if(conformed?.length) h3Sources.push(...conformed);
        else if(/^.+-[a-f0-9]{16}-h3-[12]\.mp4$/i.test(path.basename(file)) &&
          path.basename(path.dirname(file))==='deliveries') throw new Error('Recheck the assembly plan for the conformed H3 delivery: '+file);
        continue;
      }
      let receipt=JSON.parse(fs.readFileSync(adjacent,'utf8'));
      if(receipt.h3Stage===2 && receipt.status!=='completed' && fs.existsSync(file+'.worker-recovery.json')) {
        const base=file.replace(/\.level1\.level2\.mp4$/i,'.mp4');
        receipt=require('./scene-takes.js').finishedTakeReceipt(fs.realpathSync(base),fs.realpathSync(file)) || receipt;
      }
      if(receipt.h3Stage===undefined) continue;
      if(receipt.model!=='minimax-h3' || receipt.baseUrl!=='https://genai.astravision.co.kr' ||
         receipt.status!=='completed' || receipt.sha256!==sha256 || fs.realpathSync.native(receipt.videoPath)!==fs.realpathSync.native(file))
        throw new Error('H3 receipt differs from the source used for assembly: '+file);
      h3Sources.push({level:receipt.h3Stage,jobId:receipt.jobId,sha256});
    }
    if(h3Sources.length) provenance.h3Sources=h3Sources;
    const assembled=JSON.parse(fs.readFileSync(path.join(work,'assembled-check.json'),'utf8'));
    if (assembled.silentFilm) provenance.music = [];
    if (assembled.musicSha256) {
      const score = JSON.parse(fs.readFileSync(path.join(work,'work/music-timeline-resolved.json'),'utf8'));
      const segments = spliced ? JSON.parse(fs.readFileSync(path.join(work,'splice-check.json'),'utf8')).deliverySegments : [{bodyStart:0,splicedStart:0}];
      const muted = fs.readFileSync(path.join(work,'work/bgmgate.list'),'utf8').trim().split('\n').filter(Boolean)
        .map(line => line.split('\t').map(Number));
      const rows = fs.readFileSync(path.join(work,'work/edit-timeline.tsv'),'utf8').trim().split('\n').map(line => line.split('\t').slice(0,3).map(Number));
      provenance.musicEdit = {rows,fps:score.fps,durationSeconds:score.durationSeconds,segments,muted};
      provenance.music = deliveryScore(score.spans,segments,speed,muted);
      provenance.mixedScoreSha256 = assembled.mixedScoreSha256;
    }
    if (assembled.audienceSha256) {
      const cues=JSON.parse(fs.readFileSync(path.join(work,'work/audience-resolved.json'),'utf8'));
      const segments=spliced ? JSON.parse(fs.readFileSync(path.join(work,'splice-check.json'),'utf8')).deliverySegments : [{bodyStart:0,splicedStart:0}];
      provenance.audienceEffects=audienceDelivery(cues,segments,speed);
    }
  }else{
    const edit=path.join(work,'edit.json');
    if(!fs.existsSync(edit))throw new Error('Delivery requires the common builder proof (or a shooting edit.json)');
    JSON.parse(fs.readFileSync(edit,'utf8'));
    const board=path.resolve(work,'../storyboard/scenes.js');
    if(fs.existsSync(board)){
      const win=require('../../autoproduce/references/cost-preview.js').readScenes(board);
      if(win.SCENES.some(s=>!['broll','outro'].includes(s.type)&&!['recording','screencast'].includes(s.visual?.source)))
        throw new Error('Generated/mixed scenes require the common builder; edit.json cannot waive assembly checks');
    }
    provenance={kind:'screencast',editSha256:hash(edit),scenesSha256:fs.existsSync(board)?hash(board):null};
  }
  const board=require('./check-final-tts.js').sourceBoard(work);
  let finalSpeech;
  if(fs.existsSync(board)){
    const gate=require('./check-final-tts.js'),n=gate.narration(board);
    if(n.generated){
      const media=path.join(work,'reel-fast.mp4');
      finalSpeech=gate.evidence(media,n.text,work);
    }
  }
  const outputs=Object.fromEntries(pairs.map(([src,dst])=>[dst,dst!=='video-sub.mp4'&&fs.existsSync(path.join(work,src))?hash(path.join(work,src)):null]));
  if(!outputs['video.mp4'])throw new Error('Delivery needs the checked clean video');
  fs.writeFileSync(path.join(work,'delivery-proof.json'),JSON.stringify({version:1,speed,...provenance,outputs,requiresFinalSpeech:!!finalSpeech,...(finalSpeech?{finalSpeech}:{})},null,2)+'\n');
}
function check(episode){
  try{
    const out=path.join(episode,'output/video'),proof=JSON.parse(fs.readFileSync(path.join(out,'delivery-proof.json'),'utf8'));
    if(proof.version!==1||!proof.outputs?.['video.mp4'])throw new Error('missing output hashes');
    if(proof.outputs['video-sub.mp4']!=null)throw new Error('output changed: video-sub.mp4 is not a clean delivery');
    if(!['storyboard','screencast'].includes(proof.kind)||proof.kind==='storyboard'&&(!proof.editCheckSha256||!proof.assembledSha256)||proof.kind==='screencast'&&!proof.editSha256)throw new Error('missing assembly provenance');
    for(const [,dst] of pairs){
      const f=path.join(out,dst);
      if(!Object.hasOwn(proof.outputs,dst)||(fs.existsSync(f)?hash(f):null)!==proof.outputs[dst])throw new Error('output changed: '+dst);
    }
    const board=path.join(episode,'storyboard/scenes.js');
    if(proof.kind==='storyboard'&&!fs.existsSync(board))throw new Error('storyboard missing after delivery review');
    if(proof.finalSpeech?.policy==='final-speech-chapters-v1'&&!fs.existsSync(board))throw new Error('chapter speech proof requires the complete source narration');
    if(proof.requiresFinalSpeech&&!proof.finalSpeech)throw new Error('required final speech evidence missing');
    if(fs.existsSync(board)){
      const win = require('../../_shared/scenes-vm.js').evaluateWindowScript(fs.readFileSync(board,'utf8'));
      if (Array.isArray(win.MUSIC?.$timeline)) {
        if (!Array.isArray(proof.music)) throw new Error('missing final score evidence; rebuild from the storyboard');
        const findings = scoreFindings(win.MUSIC,win.SCENES,proof,path.dirname(board));
        if (findings.length) throw new Error(findings.join('; '));
      }
      const gate=require('./check-final-tts.js'),n=gate.narration(board);
      if(n.generated||proof.requiresFinalSpeech){
        if(!proof.finalSpeech||proof.finalSpeech.mediaSha256!==proof.outputs['video.mp4'])throw new Error('missing final speech proof');
        // Validate embedded full-listen or chapter evidence with the same verifier.
        // Chapter validation decodes shipped media and checks all sample ranges and joins;
        // sidecar files on the production machine cannot stand in for embedded evidence.
        gate.verifyEvidence(proof.finalSpeech,path.join(out,'video.mp4'),n.text);
      }
    }
    if(fs.existsSync(board)&&hash(board)!==proof.scenesSha256)throw new Error('storyboard changed after assembly');
    return null;
  }catch(e){return 'Delivery has no current assembly proof: '+e.message+'; rebuild through build-reel.sh and speedup.sh, then copy delivery-proof.json with the final files';}
}
module.exports={record,check,audienceDelivery,deliveryScore,scoreFindings};
if(require.main===module){try{record(path.resolve(process.argv[2]||'.'),Number(process.argv[3]||1));}catch(e){console.error(e.message);process.exitCode=1;}}
