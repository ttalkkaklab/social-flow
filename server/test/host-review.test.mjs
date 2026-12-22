import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { hostReview } from '../dist/host-review.js';
import { reviewActing } from '../dist/acting-review.js';
import { reviewFinalSpeech } from '../dist/tts-final-quality.js';
test('host review prepares locally, binds records, and refuses unsupported claims', async t => {
 const dir=mkdtempSync(path.join(tmpdir(),'host-review-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'clip.mp4');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=black:s=64x64:r=10:d=1','-f','lavfi','-i','anullsrc=r=48000:cl=mono','-t','2','-c:v','libx264','-c:a','aac',file]);
 const previous=globalThis.fetch; globalThis.fetch=async()=>{throw new Error('Unexpected network');};
 t.after(()=>{globalThis.fetch=previous;});
 const request={mediaPath:file,brief:'Woman holds a level tray at the doorway',mode:'video'};
 const prepared=await hostReview(request);
 assert.equal(prepared.status,'not_reviewed');assert.equal(prepared.score,null);
 assert.equal(prepared.frames.length,8);assert.ok(prepared.frames.every(f=>f.seconds<=.9));
 const legacy=await reviewActing({mediaPath:file,direction:request.brief,mode:'video',requestedBy:'User',reason:'Inspect camera and framing'});
 assert.equal(legacy.provider,'host');assert.equal(legacy.externalEvaluationCalls,0);
 const final=await reviewFinalSpeech({mediaPath:file,expectedText:'Hello',language:'en',delivery:'Quiet'});
 assert.equal(final.status,'not_reviewed');
 const segments=Array.from({length:11},(_,i)=>({startSeconds:i,expectedText:'a'.repeat(1000)}));
 const long=await reviewFinalSpeech({mediaPath:file,expectedText:segments.map(s=>s.expectedText).join(' '),language:'en',delivery:'b'.repeat(2000),segments});
 assert.equal(long.status,'not_reviewed');assert.deepEqual(long.segments,segments);
 const record={...request,action:'record',mediaSha256:prepared.mediaSha256,reviewer:'Test host',coverage:'sampled_frames',observations:[{axis:'composition',start:0,end:.9,score:85,evidence:'Observed a black test frame, with no subject visible.',correction:'Use the intended image'}]};
 const saved=await hostReview(record); t.after(()=>rmSync(saved.receiptPath,{force:true}));
 assert.equal(saved.score,null);assert.equal(saved.status,'observed');
 assert.equal(JSON.parse(readFileSync(saved.receiptPath)).observations[0].score,85);
 await assert.rejects(hostReview({...record,complete:true}),/complete|Complete/);
 await assert.rejects(hostReview({...record,mediaSha256:'0'.repeat(64)}),/current media SHA256/);
 for(const axis of ['camera','continuity','physicalNaturalness','speechAccuracy','voiceIdentity','speakerAssignment','lipSync','soundSync'])
  await assert.rejects(hostReview({...record,observations:[{...record.observations[0],axis}]}),/require/);
 await assert.rejects(hostReview({...record,observations:[{...record.observations[0],end:3}]}),/timestamps/);
 await assert.rejects(hostReview({...record,coverage:'audiovisual_playback'}),/contradicts/);
 const source = path.join(dir,'reference.mp4');
 execFileSync('ffmpeg',['-v','error','-i',file,'-t','0.5','-c:v','libx264','-c:a','aac',source]);
 const compared=await hostReview({...request,mode:'audio',reference:{path:source}});
 assert.notEqual(compared.reference.sha256,prepared.mediaSha256);
 const interval={start:0,end:.4,evidence:'The test source stays black during this interval.'};
 const comparison={...record,reference:{path:source,sha256:compared.reference.sha256},observations:[{...record.observations[0],reference:interval}]};
 const paired=await hostReview(comparison);
 t.after(()=>rmSync(paired.receiptPath,{force:true}));
 assert.equal(paired.reference.path,compared.reference.path);
 await assert.rejects(hostReview({...comparison,reference:{path:source}}),/reference SHA256/);
 await assert.rejects(hostReview({...comparison,reference:{path:source,sha256:prepared.mediaSha256}}),/reference SHA256/);
 await assert.rejects(hostReview({...comparison,observations:record.observations}),/both clips/);
 await assert.rejects(hostReview({...comparison,observations:[{...comparison.observations[0],reference:{...interval,end:2}}]}),/Reference observations/);
 await assert.rejects(hostReview({...record,observations:[{...record.observations[0],end:1.5}]}),/track/);
});

test('local background evidence separates motion from camera drift and refuses a verdict on weak evidence', async t=>{
 const dir=mkdtempSync(path.join(tmpdir(),'motion-review-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const mediaPath=path.join(dir,'comparison.mkv');
 // Four textured strips: the foreground and the last strip move independently.
 // All strips share a one-pixel translation after the first frame.
 const frames=Buffer.alloc(384*384*16);
 for (let n=0;n<16;n++) for (let y=0;y<384;y++) for (let i=0;i<384;i++) {
   const x=i-(n>0?1:0)-(i<96||i>=288?n*2:0)-(n===8 && i>=96 && i<192 && y<65 ? 5 : 0);
   const tone=(x*71+y*53+(x*y)%61)&255;
   // Slight grain in one band exercises the uncertain range around the motion threshold.
   const grain=n>0 && i>=96 && i<192 && y>=255 ? (y%2 ? 21 : -21) : 0;
   frames[(n*384+y)*384+i]=y>=320?90:Math.min(255,Math.max(0,tone+grain));
 }
 execFileSync('ffmpeg',['-v','error','-f','rawvideo','-pix_fmt','gray','-s','384x384','-r','8','-i','pipe:0','-c:v','ffv1',mediaPath],{input:frames});
 const box=x=>({x,y:.2,width:.16,height:.45});
 const check={label:'guests',start:0,end:2,foreground:box(.04),background:box(.29),landmark:box(.56)};
 const request={mediaPath,mode:'video',brief:'Check the guests next to the door.'};
 const review=await hostReview({...request,motionChecks:[check,{...check,background:box(.8)},
   {...check,background:{...box(.29),y:.85,height:.1}},{...check,landmark:box(.8)},
   {...check,background:{...box(.29),y:.04,height:.10}},{...check,background:{...box(.29),y:.68,height:.13}}]});
 assert.deepEqual(review.motion.map(a=>a.signal),['possible_freeze','change_observed','inconclusive','inconclusive','inconclusive','inconclusive']);
 assert.match(review.motion[5].reason,/Borderline/);
 assert.match(review.motion[4].reason,/Brief change/);
 assert.equal(review.status,'not_reviewed'); assert.equal(review.score,null);
 assert.equal(review.motion[0].samples,16);
 // A column of vertical stripes hides a vertical camera shift. Its texture has several exact matches.
 const striped=path.join(dir,'stripes.mkv');
 const drift=Buffer.alloc(frames.length);
 for (let n=0;n<16;n++) for (let y=0;y<384;y++) for (let x=0;x<384;x++) {
   const row=(y+(n>0?2:0))%384;
   drift[(n*384+y)*384+x]=x>=192 && x<288 ? (x%8)*30 : frames[row*384+x];
 }
 execFileSync('ffmpeg',['-v','error','-f','rawvideo','-pix_fmt','gray','-s','384x384','-r','8','-i','pipe:0','-c:v','ffv1',striped],{input:drift});
 const ambiguous=await hostReview({...request,mediaPath:striped,motionChecks:[check]});
 assert.equal(ambiguous.motion[0].signal,'inconclusive');
 assert.match(ambiguous.motion[0].reason,/Ambiguous landmark/);
 // Sparse footage and touching strips. In decimal coordinates 0.1 + 0.2 is just above 0.3.
 const sparse=path.join(dir,'sparse.mkv');
 execFileSync('ffmpeg',['-v','error','-i',mediaPath,'-vf','fps=2','-c:v','ffv1',sparse]);
 const limited=await hostReview({...request,mediaPath:sparse,motionChecks:[{...check,
   foreground:{...box(.1),width:.2},background:box(.3)}]});
 assert.equal(limited.motion[0].samples,4);
 assert.equal(limited.motion[0].signal,'inconclusive');
 assert.match(limited.motion[0].reason,/Too few/);
 for(const bad of [{end:3},{start:1.9},{background:box(.04)},{landmark:box(.99)}])
   await assert.rejects(hostReview({...request,motionChecks:[{...check,...bad}]}));
 await assert.rejects(hostReview({...request,action:'record',motionChecks:[check]}),/require prepare/);
});

test('native action indices use decoded PTS and reject stale marks',async t=>{
 const dir=mkdtempSync(path.join(tmpdir(),'trace-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'arc.mp4');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=s=240x120:r=12:d=1','-vf',"select='not(eq(n,2))',setsar=1",'-fps_mode','vfr','-c:v','libx264','-bf','2',file]);
 const req={mediaPath:file,brief:'Check the planted foot.',mode:'video'};
 const prep=await hostReview({...req,actionFrames:[0,2,10]});
 const {pts,stills}=prep.actionEvidence;
 assert.equal(pts.length,11);
 assert.equal(pts[2],.25);
 assert.equal(stills.length,3);
 assert.equal(readFileSync(stills[1].path).readUInt32BE(16),240);
 const marks=[0,1,2].map(frame=>({frame,subject:{x:.3+frame*.05,y:.5},a:{x:.1+.05*frame,y:.2},b:{x:.7+.05*frame,y:.6}}));
 const input={...req,mediaSha256:prep.mediaSha256,actionTrace:{marks,view:'translating',label:'foot',markSource:'manual_estimate',clickTolerancePx:1}};
 const checked=await hostReview(input);
 assert.deepEqual(checked.actionEvidence.stills.map(s=>s.frame),[0,1,2]);
 assert.ok(checked.actionEvidence.trace.intervals.every(i=>i.pixelsPerSecond<1e-8));
 await assert.rejects(hostReview({...input,mediaSha256:'0'.repeat(64)}),/SHA256/);
 await assert.rejects(hostReview({...req,actionFrames:[11]}),/outside/);
 await assert.rejects(hostReview({...input,action:'record'}),/prepare/);
 for(const ratio of [0,2]){
   const mediaPath=path.join(dir,'sar-'+ratio+'.mp4');
   execFileSync('ffmpeg',['-v','error','-i',file,'-vf','setsar='+ratio,'-c:v','libx264','-fps_mode','vfr',mediaPath]);
   const request={...req,mediaPath,actionFrames:[2]};
   if(ratio===2)await assert.rejects(hostReview(request),/square pixels/);
   else{
     const raw=await hostReview(request);
     assert.equal(raw.actionEvidence.pixelAspect,'unknown');
     assert.match(raw.actionEvidence.warning,/Do not measure/);
     assert.equal(raw.actionEvidence.stills[0].seconds,.25);
     await assert.rejects(hostReview({...input,mediaPath,mediaSha256:raw.mediaSha256}),/square pixels/);
   }
 }
 const long=path.join(dir,'too-many.mp4');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=16x16:r=25:d=52','-c:v','libx264','-preset','ultrafast',long]);
 await assert.rejects(hostReview({...req,mediaPath:long,actionFrames:[0]}),/1200 decoded frames/);
});

test('landmark checks distinguish cumulative drift, opposing motion and cuts',async()=>{
 const {traceMotion}=await import('../dist/action-trace.js');
 const p=(x,y=0)=>({x:x/1000,y:y/500});
 const check=(view,marks)=>traceMotion({view,marks,clickTolerancePx:2,label:'heel',markSource:'native_pixel_picker'},[0,1/6,1/3],1000,500).intervals;
 const moves=(dx,dy=dx)=>[0,1,2].map(frame=>({frame,subject:p(200+16*frame),a:p(100+dx*frame),b:p(400+dy*frame)}));
 const pan=check('translating',moves(10));
 assert.equal(pan[0].pixelsPerSecond,36);
 assert.ok(pan[0].uncertaintyPxPerSecond>48);
 assert.match(check('locked',moves(3))[1].inconclusive,/lock drift/);
 assert.match(check('translating',moves(6,-6))[0].inconclusive,/disagree/);
 const roll=moves(0);
 const turn=.05;
 roll[0].a=p(100,100);roll[0].b=p(400,100);
 roll[1].a=p(250-150*Math.cos(turn),100-150*Math.sin(turn));
 roll[1].b=p(250+150*Math.cos(turn),100+150*Math.sin(turn));
 assert.equal(check('translating',roll)[0].pixelsPerSecond,undefined);
 const cut=moves(0);cut[1].breakBefore=true;
 assert.equal(check('locked',cut)[0].inconclusive,'declared break');
 assert.equal(check('locked',cut)[1].pixelsPerSecond,96);
});
