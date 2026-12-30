#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {evaluateWindowScript}=require('../../_shared/scenes-vm.js');
const {createHash}=require('node:crypto');
const {normalize,cer}=require('./check-tts-quality.js');
const chapters=require('./final-speech-chapters.js');
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function sourceBoard(work){
  const plan=path.join(work,'build-plan-check.json');
  if(fs.existsSync(plan)){
    const source=JSON.parse(fs.readFileSync(plan,'utf8')).storyboard;
    if(typeof source==='string')return path.resolve(work,source,'scenes.js');
  }
  return path.resolve(work,'../storyboard/scenes.js');
}
function narration(board){
  const w=evaluateWindowScript(fs.readFileSync(board,'utf8'),{filename:board});
  if(!Array.isArray(w.SCENES))throw new Error('Missing SCENES for final listening');
  const generated=w.VOICE!=='user'&&w.SCENES.some(s=>!['broll','outro'].includes(s.type)&&!(s.visual?.source==='screencast'&&s.visual?.sync===true)&&(s.narration||[]).some(n=>normalize(n.tts||'')));
  const speech=require('../../storyboard/references/story-contract.js').storySpeech(w).map(g=>g.n.tts||g.n.sub);
  const outro=w.SCENES.filter(s=>s.type==='outro').flatMap(s=>(s.narration||[]).map(n=>n.tts||''));
  return {generated,text:[...speech,...outro].filter(Boolean).join('. ')};
}
function chapterIntegrity(p,media,text,pass=true){
  if(p.mediaSha256!==hash(media))throw new Error('Chapter final speech needs current hash-bound media');
  return chapters.validate(p,chapters.decode(media),text,pass);
}
function verifyReport(p,media,text){
  if(p.policy==='speech-unreviewed-v1') {
    if(p.status!=='not_reviewed'||p.mediaSha256!==hash(media)||p.textSha256!==createHash('sha256').update(text).digest('hex'))throw new Error('Speech provenance describes other media or dialogue');
    return p;
  }
  if(p.policy===chapters.POLICY){chapterIntegrity(p,media,text);return p;}
  const r=p.review,s=p.signal;
  if(p.version!==1||p.policy!=='final-speech-v1'||p.status!=='pass'||p.mediaSha256!==hash(media))throw new Error('Final speech needs a current hash-bound PASS');
  if(typeof p.expectedText!=='string'||normalize(p.expectedText)!==normalize(text))throw new Error('Final speech was reviewed against other narration');
  // transcript is null when the dictation check was not requested (owner directive 2026-10-04).
  if(p.transcript!==null&&typeof p.transcript!=='string')throw new Error('Final speech has no transcript record');
  if(typeof p.transcript==='string'&&cer(text,p.transcript)>0.02)throw new Error('Final speech transcript differs from narration');
  if(!Array.isArray(p.failures)||p.failures.length||!r||r.complete!==true||!Number.isFinite(r.confidence)||r.confidence<0.9||r.confidence>1||!Array.isArray(r.issues)||r.issues.length)throw new Error('Final speech review is incomplete or defective');
  for(const k of ['accuracy','pronunciation','naturalness','clarity','continuity'])if(!Number.isFinite(r[k])||r[k]<(k==='accuracy'?98:95)||r[k]>100)throw new Error(`Final speech ${k} below threshold`);
  for(const k of ['evidence','continuityEvidence'])if(typeof r[k]!=='string'||r[k].trim().length<20)throw new Error('Missing final listening evidence');
  if(!s||![s.duration,s.rmsDb,s.clippedFraction].every(Number.isFinite)||s.duration<0.25||s.duration>1800||s.duration>Math.max(2,[...normalize(text)].length/4.5*2)||s.rmsDb< -45||s.clippedFraction<0||s.clippedFraction>0.001)throw new Error('Final signal did not pass');
  return p;
}
/** Delivery records unreviewed speech provenance; listening is never a gate. */
function evidence(media,text){
  return {version:1,policy:'speech-unreviewed-v1',status:'not_reviewed',mediaSha256:hash(media),textSha256:createHash('sha256').update(text).digest('hex')};
}
/** verifyReport, or the approved-warnings form of it: the approval must still match these bytes, this narration and these warnings. */
function verifyEvidence(p,media,text){
  if(!p?.approvedWarnings)return verifyReport(p,media,text);
  if(p.policy===chapters.POLICY)chapterIntegrity(p,media,text,false);
  const {warnings,approval}=p.approvedWarnings;
  const fingerprint=createHash('sha256').update(JSON.stringify({mediaSha256:hash(media),textSha256:createHash('sha256').update(normalize(text)).digest('hex'),warnings,...(p.policy===chapters.POLICY?{manifestSha256:p.manifestSha256}:{})})).digest('hex');
  if(!Array.isArray(warnings)||!warnings.length||approval?.kind!=='user'||approval.fingerprint!==fingerprint||typeof approval.reference!=='string'||!approval.reference.trim())throw new Error('Final speech warnings were approved for other media, narration or findings');
  if(p.mediaSha256!==hash(media))throw new Error('Final speech evidence describes other media');
  return p;
}
function review(work){
  const board=sourceBoard(work);
  if(!fs.existsSync(board))return;
  const {generated,text}=narration(board);if(!generated)return;
  const media=path.resolve(work,'reel-fast.mp4');
  const record=evidence(media,text);
  fs.writeFileSync(path.join(work,'final-tts-warnings.json'),JSON.stringify({...record,warnings:[],approved:false},null,2)+'\n');
}

module.exports={sourceBoard,narration,verifyReport,verifyEvidence,evidence,review};
if(require.main===module){
  try{
    const [command,work]=process.argv.slice(2);
    review(path.resolve((command==='check'?work:command)||'.'));
  }catch(e){console.error(e.message);process.exitCode=1;}
}
