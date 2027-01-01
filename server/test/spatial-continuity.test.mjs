import {test} from 'node:test';
import assert from 'node:assert/strict';
import spatial from '../../skills/storyboard/references/spatial-continuity.js';
import projection from '../../skills/storyboard/references/world-projection.js';

const front = {position:[0,-4,1.5],target:[0,0,1.5],lensMm:36};
const reverse = {...front,position:[0,4,1.5]};
const actors = {
  guest:{seat:'aisle',position:[-1,0,0],height:1.65,target:'host'},
  host:{seat:'window',position:[1,0,0],height:1.65,target:'guest'},
};
function card(id,camera=front,ids=Object.keys(actors)) {
  return {id,scene:1,visual:{locationId:'hall',character:ids},shot:{location:{
    id:'hall',blocking:{actors:ids.map(id=>({id,height:actors[id].height,start:{position:actors[id].position}}))},
    staging:{camera:[{at:0,...camera}],actors:ids.map(id=>({id}))}}}};
}
function fixture(...cards) {
  const hall={actors:structuredClone(actors),landmarks:{lamp:[-1,1,2]},changes:{}};
  const board={FORMAT:'youtube-long-16x9',SCENES:cards,SB_DOC:{spatialContinuity:{version:1,places:{hall}}}};
  return {hall,board,plan:()=>spatial.sceneState(board).get(cards.at(-1).id)};
}
test('Blender horizontal sensor, quaternion and reverse project in the same coordinates',()=>{
  const xy = projection.project(front,[-1,0,1.5],16/9).xy;
  assert.deepEqual(xy,[.25,.5]);
  assert.equal(projection.project(reverse,[-1,0,1.5],16/9).xy[0],.75);
  const q={...front,rotationQuaternion:[2,2,0,0],target:undefined};
  assert.ok(Math.abs(projection.project(q,[-1,0,1.5],16/9).xy[1]-.5)<1e-6);
  assert.equal(projection.project(front,[0,-6,1],1)?.inFrame ?? false,false);
  assert.equal(projection.project(front,[0,0,3],16/9).inFrame,false);
  assert.equal(projection.project({},[1,0,0],1),null);
});
test('a previous pair survives a cutaway, a scene change, and a cycle split',()=>{
  const pair=card('a'), away={id:'b',visual:{locationId:'other'}}, solo=card('c',front,['host']);
  solo.scene=3;
  const f=fixture(pair,away,solo);
  delete f.board.SB_DOC;
  const state=spatial.sceneState(f.board);
  assert.equal(state.get('c').previous,'a');
  assert.throws(()=>spatial.promptFor(state.get('c'),'start',['host']),/unstaged.*guest/);
  const next=fixture(solo);
  next.board.SB_DOC.spatialContinuity.places.hall=state.get('a').carry;
  assert.match(next.plan().issues.join(' '),/spatial_cast_missing start guest/);
});
test('block seat swaps, reversed text, missing character inputs, guide omissions and wrong gaze',()=>{
  const c=card('a'), {plan}=fixture(c);
  const ok=plan();
  assert.deepEqual(ok.issues,[]);
  assert.match(spatial.promptFor(ok,'start',['host','guest']),/guest at 25%.*looking right toward host.*host at 75%.*looking left toward guest/);
  assert.throws(()=>spatial.promptFor(ok,'start',['host']),/binding_missing/);
  assert.throws(()=>spatial.promptFor(ok,'start',['host','guest'],'Guest looks left.'),/prompt_reversed/);
  assert.throws(()=>spatial.promptFor(ok,'start',['host','guest'],'Host on screen left.'),/prompt_reversed/);
  c.shot.eyeline={mode:'look',subject:'guest',target:'host',horizontal:'left'};
  c.visual.guideFrames=[{cameraAnchor:'start',visibleSubjects:['guest']}];
  c.shot.location.blocking.actors[0].start.position=[1,0,0];
  const errors=plan().issues.join(' ');
  for(const code of ['spatial_seat_changed','spatial_gaze_reversed','spatial_guide_missing']) assert.ok(errors.includes(code));
  c.visual.guideFrames[0].visibleRegions=[{actor:'host',part:'head'}];
  assert.doesNotMatch(plan().issues.join(' '),/spatial_guide_missing/);
});
test('reverse angles, occlusion, off-screen positions, motivated exits and glances preserve the room',()=>{
  const c=card('a',reverse), {hall,plan}=fixture(c);
  assert.deepEqual(plan().issues,[]);
  assert.equal(plan().frames[0].points.find(p=>p.id==='guest').look,'left');
  hall.changes.a=[{phase:'middle',kind:'look',actor:'guest',target:'lamp',reason:'Light flashes.'},
    {phase:'end',kind:'exit',actor:'host',reason:'Leaves.'}];
  assert.equal(plan().frames[1].points.find(p=>p.id==='guest').target,'lamp');
  assert.ok(!plan().frames[2].points.some(p=>p.id==='host'));
  const one=card('b',{...front,lensMm:100,target:[1,0,1.5]},['host']);
  assert.deepEqual(fixture(one).plan().issues,[]);
  one.visual.stagingPreview={contact:{samples:[{frame:1,camera:front,subjects:{
    guest:{inFrame:true,blockedBy:'column',xy:[.25,.5],depth:4}},landmarks:{lamp:{inFrame:true,xy:[.3,.68],depth:5}}}]}};
  assert.deepEqual(fixture(one).plan().issues,[]);
});
test('measured and staged seat swaps cannot override the map after the opening',()=>{
  const c=card('a'), {plan,hall}=fixture(c);
  hall.landmarks={};
  const point=x=>({inFrame:true,xy:[x,.5],depth:4});
  const sample={frame:11,camera:front,subjects:{guest:point(.75),host:point(.25)},guides:[2]};
  c.visual.guideFrames=[{cameraAnchor:'start'},{cameraAnchor:'via'},{cameraAnchor:'end'}];
  c.visual.stagingPreview={frames:21,contact:{samples:[sample]}};
  assert.throws(()=>spatial.promptFor(plan(),'middle',['guest','host'],'',2),/spatial_projection_mismatch middle guest/);
  sample.camera=reverse;
  c.shot.lineCrossing={method:'camera_move',from:'front',to:'back',reason:'Orbit the pair.'};
  assert.deepEqual(plan().issues,[]);
  sample.camera=front;
  sample.frame=21;
  delete sample.guides;
  assert.ok(plan().issues.includes('spatial_projection_mismatch end guest'));
  delete c.visual.stagingPreview;
  const via={at:.5,position:[-.6,0,0]};
  c.shot.location.staging.actors[0].via=[via];
  assert.ok(plan().issues.includes('spatial_seat_changed middle guest'));
  hall.changes.a=[{kind:'move',phase:'middle',actor:'guest',position:via.position,reason:'Slides over.'}];
  assert.deepEqual(plan().issues,[]);
  delete c.shot.location.staging.actors[0].via;
  c.shot.location.blocking.actors[0].end={position:[.6,0,0]};
  hall.changes.a=[{kind:'move',phase:'end',actor:'guest',position:[.6,0,0],reason:'Walks to host.'}];
  c.visual.stagingPreview={frames:21,contact:{samples:[{frame:11,camera:front,guides:[2],
    subjects:{guest:point(.45),host:point(.75)}}]}};
  assert.deepEqual(plan().issues,[]);
  c.shot.location.staging.actors[0].via=[{at:.5,position:[-.2,0,0]}];
  assert.deepEqual(plan().issues,[]);
  hall.changes.a=[{kind:'exit',phase:'end',actor:'guest',reason:'Leaves by the aisle.'}];
  assert.deepEqual(plan().issues,[]);
  delete c.shot.location.staging.actors[0].via;
  assert.deepEqual(plan().issues,[]);
  // Even two closely spaced marks within the drift allowance cannot swap.
  const near=card('tight'), local=fixture(near);
  local.hall.landmarks={};
  for (const actor of near.shot.location.blocking.actors)
    actor.start.position=local.hall.actors[actor.id].position=[actor.id==='guest'?-.2:.2,0,0];
  near.visual.stagingPreview={frames:21,contact:{samples:[{frame:11,camera:front,
    subjects:{guest:point(.55),host:point(.45)}}]}};
  assert.ok(local.plan().issues.includes('spatial_projection_reversed middle guest host'));
});
test('a measured bow on a keyed pose keeps the floor mark but cannot reverse the seated pair',()=>{
  const cam={...front,position:[0,-3,1.5],lensMm:72};
  const c=card('a',cam), {plan,hall}=fixture(c);
  hall.landmarks={};
  for(const actor of c.shot.location.blocking.actors)
    actor.start.position=hall.actors[actor.id].position=[actor.id==='guest'?-.3:.15,0,0];
  const staged=c.shot.location.staging.actors[1];
  staged.poses=[{at:.6,version:2}];
  const sample=(frame,x,y)=>({frame,camera:cam,subjects:{
    host:{inFrame:true,xy:[x,y],depth:3},guest:{inFrame:true,xy:[.3,.5],depth:3}}});
  const samples=[sample(1,.6,.51),sample(11,.6,.51),sample(13,.85,.4),sample(21,.85,.4)];
  c.visual.stagingPreview={frames:21,contact:{samples}};
  assert.deepEqual(plan().issues,[]);
  assert.ok(plan().frames.at(-1).points.find(p=>p.id==='host').poseOffsetM>.3);
  samples.at(-1).subjects.host.xy=[.25,.4];
  assert.ok(plan().issues.some(x=>x.startsWith('spatial_projection_reversed')));
  samples.at(-1).subjects.host.xy=[.85,.4];
  delete staged.poses;
  assert.ok(plan().issues.includes('spatial_projection_mismatch end host'));
});
test('closed eyes are neither a downward look nor a hidden gaze',()=>{
  const {hall,plan}=fixture(card('a'));
  hall.changes.a=[{phase:'middle',kind:'look',actor:'guest',target:null,eyesClosed:true,reason:'Blinks.'},
    {phase:'end',kind:'look',actor:'guest',target:'host',reason:'Resumes eye contact.'}];
  const p=plan(), observed=structuredClone(p.frames);
  const guest=observed[1].points.find(p=>p.id==='guest');
  assert.match(spatial.promptFor(p,'middle',['guest','host']),/guest at 25% from left, eyes closed/);
  assert.equal(observed[2].points.find(p=>p.id==='guest').look,'right');
  assert.deepEqual(spatial.compare(p,observed),[]);
  delete guest.eyesClosed;
  assert.deepEqual(spatial.compare(p,observed),['spatial_unverified eyes middle guest']);
  guest.vertical='down';
  assert.deepEqual(spatial.compare(p,observed),['spatial_eye_state middle guest']);
  hall.changes.a[0].target='host';
  assert.ok(plan().issues.includes('spatial_closed_target middle guest'));
});
test('the middle and end are separate observations, even when the endpoints agree',()=>{
  const {plan}=fixture(card('a'));
  const p=plan(), observations=structuredClone(p.frames);
  assert.deepEqual(spatial.compare(p,observations),[]);
  assert.deepEqual(spatial.compare(p,observations.slice(0,1)),['spatial_unverified middle','spatial_unverified end']);
  observations[1].points.find(o=>o.id==='guest').x=.79;
  observations[2].points.find(o=>o.id==='host').look='right';
  observations[2].points=observations[2].points.filter(o=>o.id!=='lamp');
  const findings=spatial.compare(p,observations).join(' ');
  assert.match(findings,/reversed middle/);
  assert.match(findings,/missing end lamp/);
  assert.match(findings,/gaze end host/);
});
test('a partner behind the camera still sets the gaze and a single sampled pose cannot undo an exit',()=>{
  const lens={...front,position:[0,-.4,1.52],target:[1,0,1.52]};
  const c=card('a',lens,['host']);
  const f=fixture(c);
  assert.equal(f.plan().frames[0].points.find(p=>p.id==='host').look,'left');
  c.visual.stagingPreview={contact:{samples:[{frame:1,camera:lens,subjects:{host:{xy:[.5,.5],inFrame:true,depth:1}}}]}};
  f.hall.changes.a=[{actor:'host',kind:'exit',phase:'middle',reason:'Leaves through the side door.'}];
  assert.ok(!f.plan().issues.some(p=>p.includes('after_exit')));
  const previous=card('master'), empty={id:'solo',visual:{locationId:'hall',character:['host']}};
  const {board,plan}=fixture(previous,empty);
  delete board.SB_DOC;
  assert.match(plan().issues.join(),/spatial_camera_missing/);
});

test('additional pose keys do not move the midpoint or interchange two guide cameras',()=>{
  const c=card('a');
  c.visual.guideFrames=[{cameraAnchor:'start'},{cameraAnchor:'via'},{cameraAnchor:'via'},{cameraAnchor:'end'}];
  c.shot.lineCrossing={method:'camera_move',from:'front',to:'back',reason:'Follow the orbit across the pair.'};
  const sample=(frame,camera,guides=[])=>({frame,camera,guides});
  c.visual.stagingPreview={frames:41,contact:{samples:[
    sample(1,front),sample(2,front),sample(3,front),sample(8,reverse,[2]),
    sample(9,reverse),sample(10,reverse),sample(21,front),sample(34,front,[3]),sample(41,front)]}};
  const f=fixture(c);
  f.hall.landmarks={};
  f.hall.changes.a=[{phase:'middle',actor:'guest',kind:'exit',reason:'Walks away.'}];
  const p=f.plan();
  assert.deepEqual(p.frames.map(r=>r.frame),[1,8,21,34,41]);
  assert.match(spatial.promptFor(p,'middle',['host','guest'],'',2),/host at 25%.*guest at 75%/);
  assert.doesNotMatch(spatial.promptFor(p,'middle',['host'],'',3),/guest at/);
  assert.deepEqual(spatial.compare(p,p.frames.filter(r=>r.guideFrame!==3)),['spatial_unverified guide-3']);
  const seen=structuredClone(p.frames);
  delete seen[0].points[0].look;
  assert.match(spatial.compare(p,seen).join(),/unverified gaze start guest/);
});
test('a v2 group cannot skip the map or smuggle a reversal after a first mention',()=>{
  const c=card('a'), f=fixture(c);
  const p=f.plan(), ids=['guest','host'];
  assert.throws(()=>spatial.promptFor(p,'start',ids,'Guest waits. Guest on screen left, looking left.'),/prompt_reversed/);
  assert.doesNotThrow(()=>spatial.promptFor(p,'start',ids,'Guest right hand open. Guest watches as host looks left.'));
  assert.doesNotThrow(()=>spatial.promptFor(p,'start',ids,'Guest must not look left.'));
  const seen=structuredClone(p.frames);
  seen[0].points.push({...seen[0].points[0]},{id:'intruder',x:.5,y:.5});
  assert.match(spatial.compare(p,seen).join(),/duplicate start.*unexpected start intruder/);
  delete c.shot.location;
  delete f.board.SB_DOC;
  f.board.STORY={shotVideoVersion:2};
  assert.throws(()=>spatial.promptFor(f.plan(),'start',ids),/spatial_unmapped/);
});

test('an unmarked camera on the axis retains the bank and a hold protects fixed marks',()=>{
  const centre=card('centre',{...front,position:[-4,0,1.5]});
  const landing=card('landing');
  const f=fixture(card('start'),centre,landing);
  assert.doesNotMatch(f.plan().issues.join(),/spatial_axis_crossed/);
  landing.shot.location.staging.camera=[{at:0,...reverse}];
  assert.match(f.plan().issues.join(),/spatial_axis_crossed guest\/host start/);
  centre.shot.lineNeutral=true;
  assert.doesNotMatch(f.plan().issues.join(),/spatial_axis_crossed/);
  centre.shot.location.staging.camera=[{...front,at:0}];
  assert.match(f.plan().issues.join(),/spatial_axis_crossed/);
  assert.match(spatial.sceneState(f.board).get('centre').issues.join(),/spatial_neutral_off_axis/);
  const still=fixture(card('held')).plan();
  const seen=structuredClone(still.frames);
  seen[1].points.find(p=>p.id==='lamp').x+=.025;
  seen[1].points.find(p=>p.id==='guest').x+=.025;
  const drift=spatial.compare(still,seen).filter(f=>f.startsWith('spatial_landmark_drift'));
  assert.deepEqual(drift,['spatial_landmark_drift middle lamp']);
  const marks=seen.map(f=>f.points.find(p=>p.id==='lamp'));
  marks[0].x=marks[2].x=.30;
  marks[1].x=.32;
  assert.doesNotMatch(spatial.compare(still,seen).join(),/spatial_landmark_drift/);
});

test('detect unbridged camera banks through an insert and measure focus, pitch and subject scale',()=>{
  const a=card('a'),b=card('b',reverse);
  const f=fixture(a,{id:'detail',visual:{locationId:'aisle'}},b);
  assert.match(f.plan().issues.join(),/spatial_axis_crossed guest\/host a start/);
  b.shot.lineCrossing={method:'neutral',from:'front',to:'opposite',reason:'Establish the line from its centre.'};
  assert.match(f.plan().issues.join(),/spatial_axis_crossed/);
  b.shot.lineCrossing.method='camera_move';
  assert.match(f.plan().issues.join(),/spatial_axis_crossed/);
  b.shot.lineCrossing.method='neutral';
  b.shot.lineCrossing.bridgeShot='centre';
  const centre=card('centre',{...front,position:[-4,0,1.5]});
  centre.shot.lineNeutral=true;
  const bridged=fixture(a,centre,b);
  assert.deepEqual(bridged.plan().issues,[]);
  b.shot.lineCrossing.bridgeShot=2;
  assert.deepEqual(bridged.plan().issues,[]);
  b.shot.lineCrossing.bridgeShot='wrong';
  assert.match(bridged.plan().issues.join(),/spatial_axis_crossed/);
  assert.ok(f.plan().frames[0].points.find(p=>p.id==='guest').bodySpan>.65);
  assert.equal(projection.tilt({...front,position:[0,0,4],target:[0,0,0]}),90);
  const r=projection.optics({lensMm:75},{fStop:8,focusDistanceM:.57});
  assert.ok(r.nearM>.55 && r.farM<.59);
  assert.equal(projection.optics(front,{fStop:16,focusDistanceM:10}).farM,null);
});

test('portable keyed cameras validate the complete path and report a stopped move',()=>{
  const c=card('push');
  delete c.shot.location.staging;
  delete c.shot.location.blocking;
  c.visual.guideFrames=[{cameraAnchor:'start'},{cameraAnchor:'via'},{cameraAnchor:'end'}];
  const f=fixture(c);
  const keys=[0,.25,.5,1].map(at=>({...front,at,position:[0,-4+at,1.5]}));
  keys[1].guideFrame=2;
  f.hall.cameras={push:keys};
  const plan=f.plan();
  assert.deepEqual(plan.issues,[]);
  assert.equal(plan.frames[1].camera.position[1],-3.75);
  assert.notEqual(plan.frames[0].points[0].x,plan.frames.at(-1).points[0].x);
  const observed=structuredClone(plan.frames);
  observed.at(-1).points=structuredClone(observed[0].points);
  assert.match(spatial.compare(plan,observed).join(),/motion_missing end/);
  assert.match(spatial.compare(plan,observed).join(),/spatial_pair_scale end/);
  observed.at(-1).points[0].x=.99;
  assert.match(spatial.compare(plan,observed).join(),/drift end/);
  keys.splice(2,1);
  assert.deepEqual(f.plan().issues,[]);
  const half=f.plan().frames.find(row=>row.phase==='middle' && !row.guideFrame);
  assert.equal(half.camera.interpolated,true);
  assert.equal(half.camera.position[1],-3.5);
  keys[1].at=0;
  assert.match(f.plan().issues.join(),/spatial_path_invalid/);
});

test('a globe just above the frame still contributes a rim and a submitted crop can contradict the plan',()=>{
  const c=card('angle');
  const f=fixture(c);
  f.hall.cameras={angle:front};
  f.hall.landmarks={globe:[0,0,2.67]};
  f.hall.landmarkRadiiM={globe:.12};
  delete c.shot.location.staging;
  c.shot.eyeline={mode:'look',subject:'guest',target:'host',horizontal:'right'};
  c.shot.size='fs';
  const p=f.plan();
  assert.ok(p.frames[0].points.find(p=>p.id==='globe').edge);
  assert.match(spatial.promptFor(p,'start',['guest','host']),/globe along the top edge/);
  const seen=structuredClone(p.frames);
  for (const frame of seen) Object.assign(frame.points.find(p=>p.id==='globe'),{partial:true,y:.01});
  assert.deepEqual(spatial.compare(p,seen),[]);
  Object.assign(seen[0].points.find(p=>p.id==='guest'),{crop:'chest',vertical:'up'});
  seen[1].points=seen[1].points.filter(p=>p.id!=='globe');
  const issues=spatial.compare(p,seen).join();
  assert.match(issues,/vertical start guest/);
  assert.match(issues,/crop start guest/);
  assert.match(issues,/missing middle globe/);
  c.shot.angle='high';
  c.shot.size='cu';
  c.shot.depth={mode:'deep'};
  c.visual.camera={focusDistanceM:.6,fStop:1.4};
  for (const code of ['angle_mismatch','size_mismatch','focus_miss']) assert.ok(f.plan().issues.join().includes(code));
});
test('addressing a wrong third person does not become valid with only two actors in view',async()=>{
  const {turns}=await import('../../skills/storyboard/references/shot-geography.js').then(m=>m.default);
  const shot=card('two');
  shot.shot.eyeline={mode:'look',subject:'guest',target:'host',horizontal:'right',vertical:'level',targetDistance:'near'};
  shot.performance=[{kind:'dialogue',character:'guest',to:'stranger',group:1}];
  for (const delivery of ['on_screen','off_screen']) {
    shot.narration=[{speaker:'guest',delivery}];
    assert.ok(turns([shot])[0].conflicts.some(c=>c.code==='listener_ambiguous'));
  }
  shot.performance[0].to='host';
  assert.deepEqual(turns([shot])[0].conflicts,[]);
});

test('a measured foreground head can hide a point, but not erase a companion or a wide prop',()=>{
  const s=card('ots');
  delete s.shot.location;
  s.visual.camera={view:{mode:'ots',viewerId:'guest',subjectId:'host'}};
  const {hall,plan}=fixture(s);
  hall.cameras={ots:front};
  hall.actors.guest.headRadiusM=.11;
  hall.landmarks={hinge:[-1.25,1,1.52],sign:[-1.25,1,1.52],far:[-1.5,1,1.52]};
  hall.landmarkRadiiM={sign:.25};
  const p=plan();
  const at=id=>p.frames[0].points.find(a=>a.id===id);
  assert.equal(at('hinge').blockedBy,'guest');
  assert.equal(at('hinge').visible,false);
  for (const id of ['sign','far','guest','host']) assert.equal(at(id).visible,true);
  const seen=p.frames.map(f=>({phase:f.phase,points:structuredClone(f.points.filter(a=>a.visible))}));
  const foreground=seen[0].points.find(a=>a.id==='guest');
  delete foreground.look;
  foreground.partial=true;
  assert.deepEqual(spatial.compare(p,seen),[]);
  delete seen[1].points.find(a=>a.id==='host').look;
  assert.match(spatial.compare(p,seen).join(),/unverified gaze middle host/);
  hall.actors.guest.headRadiusM=3;
  assert.match(plan().issues.join(),/spatial_head_invalid/);
});

test('staged rack focus checks a prop mark and the landing plane even with prose intent',()=>{
  const s=card('rack');
  const f=fixture(s);
  s.shot.depth={mode:'shallow',focus:'The stamp on her card.',focusId:'stamp'};
  s.visual.camera={focusDistanceM:3,fStop:1.4};
  s.shot.location.staging.camera[0].lensMm=50;
  const marks={start:{distanceM:3,props:{stamp:[0,-1,1.45]},ids:['stamp']},
    end:{distanceM:4,ids:['host']}};
  f.hall.focusMarks={rack:marks};
  assert.deepEqual(f.plan().issues,[]);
  assert.equal(f.plan().frames[2].metrics.focusTargets[0].depth,4);
  marks.end.distanceM=3;
  assert.deepEqual(f.plan().issues,['spatial_focus_miss host end']);
  marks.end.fStop=11;
  assert.deepEqual(f.plan().issues,[]);
  assert.deepEqual(f.plan().frames[0].metrics.focusRange,projection.optics({lensMm:50},s.visual.camera));
  s.shot.techniques=[{id:'camera.rack-focus'}];
  marks.end.props=marks.start.props;
  assert.match(f.plan().issues.join(),/spatial_rack_overlap end stamp/);
  marks.end.distanceM=4;
  marks.end.fStop=1.4;
  const pull=f.plan();
  assert.deepEqual(pull.issues,[]);
  s.shot.techniques[0].fromId='host';
  assert.ok(f.plan().issues.includes('spatial_rack_target start host'));
  s.shot.techniques[0].fromId='stamp';
  marks.middle={distanceM:3,ids:['stamp'],props:marks.start.props,fStop:11};
  assert.ok(f.plan().issues.includes('spatial_rack_overlap middle host'));
  delete marks.middle;
  const seen=structuredClone(pull.frames);
  const last=seen.at(-1).points.find(p=>p.id==='stamp');
  assert.match(spatial.compare(pull,seen).join(),/unverified rack_focus end stamp/);
  last.focus='sharp';
  assert.ok(spatial.compare(pull,seen).includes('spatial_rack_still_sharp end stamp'));
  last.focus='soft';
  assert.ok(!spatial.compare(pull,seen).includes('spatial_rack_still_sharp end stamp'));
  delete marks.start.props;
  assert.match(f.plan().issues.join(),/spatial_focus_target_missing start stamp/);
});

test('a hidden staged prop is not reintroduced as a geometric focus target',()=>{
  const s=card('portrait');
  const f=fixture(s);
  s.visual.camera={focusDistanceM:4,fStop:4};
  f.hall.focusMarks={portrait:{start:{distanceM:4,props:{slip:[0,0,1]},ids:['slip']}}};
  s.visual.stagingPreview={frames:24,contact:{samples:[{frame:1,subjects:{slip:{visible:false,inFrame:true}}}]}};
  const plan=f.plan();
  assert.ok(plan.issues.includes('spatial_focus_target_missing start slip'),JSON.stringify(plan.issues));
  assert.ok(!plan.frames[0].points.some(p=>p.id==='slip' && p.visible));
});

test('uses one camera gate for both ends of the body and for the prop',()=>{
  const s=card('portrait',{...front,width:900,height:1600});
  const f=fixture(s);
  s.visual.camera={focusDistanceM:4,fStop:4};
  f.hall.focusMarks={portrait:{start:{distanceM:4,props:{slip:[0,0,1]},ids:['slip']}}};
  const frame=f.plan().frames[0];
  const foot=projection.project(front,actors.guest.position,9/16);
  const guest=frame.points.find(p=>p.id==='guest');
  assert.ok(Math.abs(guest.bodySpan-(1-foot.xy[1]-guest.y))<.001);
  assert.ok(Math.abs(frame.points.find(p=>p.id==='slip').y-(1-projection.project(front,[0,0,1],9/16).xy[1]))<.001);
});

test('a face-on card can address the audience while the holder sees its back',()=>{
  const s=card('gift');
  s.visual.camera={focusDistanceM:3,fStop:4};
  const f=fixture(s);
  const pass={position:[0,-1,1.5],normal:[0,-1,0],readers:['camera']};
  f.hall.focusMarks={gift:{start:{distanceM:3,ids:['pass'],props:{pass}}}};
  const plan=f.plan(),seen=structuredClone(plan.frames);
  assert.deepEqual(plan.issues,[]);
  const mark=seen[1].points.find(p=>p.id==='pass');
  assert.deepEqual([mark.x,mark.y,mark.incidence.camera],[.5,.5,1]);
  mark.x=.63;
  assert.match(spatial.compare(plan,seen).join(),/spatial_drift middle pass/);
  pass.readers.push('host');
  assert.match(f.plan().issues.join(),/spatial_prop_facing start pass host/);
  pass.normal=[2,-1,0];
  assert.deepEqual(f.plan().issues,[]);
});

test('a seated lean changes the projected head while preserving the seat',()=>{
  const f=fixture(card('lean'));
  const pose={actor:'guest',kind:'pose',phase:'end',headOffsetM:[.18,0,-.1],reason:'Rest on the next shoulder.'};
  f.hall.changes.lean=[pose];
  const plan=f.plan();
  assert.deepEqual(plan.issues,[]);
  const head=i=>plan.frames[i].points.find(p=>p.id==='guest');
  assert.equal(head(2).seat,head(0).seat);
  assert.ok(head(2).x>head(0).x && head(2).y>head(0).y);
  pose.position=[2,0,0];
  assert.ok(f.plan().issues.includes('spatial_pose_invalid guest'));
});

test('a seated witness does not erase the conversational axis when both leads look at a prop',()=>{
  const shots=[card('talk'),card('look',reverse)];
  const f=fixture(...shots);
  f.hall.actors.witness={position:[0,.5,0],height:1.68};
  for (const s of shots) {
    delete s.shot.location;
    s.visual.character.push('witness');
  }
  f.hall.cameras={talk:front,look:reverse};
  f.hall.changes.look=['guest','host'].map(actor=>({phase:'start',kind:'look',actor,target:'lamp',reason:'The bulb flickers.'}));
  assert.match(f.plan().issues.join(),/spatial_axis_crossed guest\/host talk/);
  f.hall.cameras.look={...reverse,position:[-1,4,1.5],target:[-1,0,1.5],lensMm:110};
  assert.equal(f.plan().frames[0].points.find(p=>p.id==='host').visible,false);
  assert.match(f.plan().issues.join(),/spatial_axis_crossed guest\/host talk/);
});

test('an exit and a new sightline can occur on a numbered guide before the ordinary middle',()=>{
  const c=card('turn'),f=fixture(c);
  c.visual.guideFrames=[{cameraAnchor:'start'},{cameraAnchor:'via'},{cameraAnchor:'end'}];
  c.visual.stagingPreview={frames:21,contact:{samples:[1,5,11,21].map(frame=>({frame,camera:front,landmarks:{lamp:{inFrame:true,xy:[.3,.678]}},guides:frame===5?[2]:[]}))}};
  f.hall.changes.turn=[
    {phase:'middle',guideFrame:2,kind:'exit',actor:'host',reason:'Heads out the door.'},
    {phase:'middle',guideFrame:2,kind:'look',actor:'guest',target:'lamp',reason:'The bulb blinks.'},
  ];
  const p=f.plan();
  assert.deepEqual(p.issues,[]);
  assert.deepEqual(p.frames.map(r=>r.points.some(x=>x.id==='host')),[true,false,false,false]);
  assert.equal(p.frames[1].points.find(x=>x.id==='guest').target,'lamp');
  f.hall.changes.turn[0].guideFrame=9;
  assert.match(f.plan().issues.join(),/spatial_change_waypoint host/);
});

test('a rotating prop stays observable at the edge, including in a shallow insert',()=>{
  const s=card('roll'),f=fixture(s);
  s.visual.camera={focusDistanceM:4,fStop:4};
  const face={position:[0,-1,1.5],normal:[0,-1,0],readers:['camera']};
  const edge={...face,normal:[0,0,1],edgeOn:true,readers:[]};
  const m=mark=>({ids:['guest'],distanceM:4,props:{slip:mark}});
  f.hall.focusMarks={roll:{start:m(face),middle:m(edge)}};
  const p=f.plan(), seen=structuredClone(p.frames);
  assert.deepEqual(p.issues,[]);
  assert.match(spatial.promptFor(p,'middle',['guest','host']),/only the thin edge/);
  assert.deepEqual(spatial.compare(p,seen),[]);
  seen[0].points.find(q=>q.id==='guest').focus='soft';
  seen[1].points.find(q=>q.id==='slip').edgeOn=false;
  seen[2].points.find(q=>q.id==='slip').changed='Mirrored emblem';
  const problems=spatial.compare(p,seen);
  assert.deepEqual(problems,['spatial_focus_soft start guest','spatial_prop_edge middle slip','spatial_appearance_changed end slip Mirrored emblem']);
  seen[1].points=[];
  assert.ok(spatial.compare(p,seen).includes('spatial_missing middle slip'));
  edge.normal=[0,-1,0];
  assert.match(f.plan().issues.join(),/spatial_prop_edge middle slip/);
  f.hall.focusMarks.roll.middle=m(face.position);
  assert.match(f.plan().issues.join(),/spatial_prop_orientation_missing middle slip/);
});

test('a moving shot contradicts a scene that explicitly locks every camera',()=>{
  const s=card('track');
  const f=fixture(s);
  s.shot.cameraWork={technique:'camera.dolly-out'};
  const directionDefaults={cameraPolicy:'All shots are locked on this side of the table.'};
  f.board.STRUCTURE={scenes:[{no:1,directionDefaults}],sequences:[{no:1}]};
  assert.match(f.plan().issues.join(),/spatial_camera_policy camera.dolly-out/);
  directionDefaults.cameraPolicy+=' Except for the final track.';
  assert.deepEqual(f.plan().issues,[]);
});

test('check seated scale, the lens height relative to eyes and both planes of a rack',()=>{
  const s=card('pair'),f=fixture(s);
  s.shot.techniques=[{id:'camera.rack-focus'}];
  s.shot.size='ms';
  s.shot.angle='eye';
  s.visual.camera={view:{subjectId:'host'}};
  const first=f.plan().issues;
  assert.ok(first.includes('spatial_rack_marks_missing'));
  assert.ok(first.includes('spatial_size_mismatch ms guest'));
  assert.ok(first.includes('spatial_size_mismatch ms host'));
  const c=s.shot.location.staging.camera[0];
  c.position=[0,-4,2.8];
  c.target=[0,0,2.18];
  assert.ok(f.plan().issues.includes('spatial_eye_height eye host'));
});

test('vertical travel compares heads with fixed landmarks without treating a cropped rim as a centre',()=>{
  const actor=(y)=>({id:'guest',kind:'actor',x:.32,y,visible:true});
  const lamp=(y)=>({id:'lamp',kind:'landmark',x:.15,y,visible:true});
  const frame=(phase,a,b)=>({phase,camera:front,points:[lamp(b),actor(a)]});
  const plan={issues:[],frames:[frame('start',.27,.09),frame('end',.24,.13)]};
  const seen=structuredClone(plan.frames);
  assert.deepEqual(spatial.compare(plan,seen),[]);
  seen[1].points[1].y=.33;
  assert.ok(spatial.compare(plan,seen).includes('spatial_unverified vertical_travel end guest lamp'));
  seen[1].points[0].partial=true;
  assert.ok(!spatial.compare(plan,seen).some(f=>f.includes('vertical_travel')));
});

test('mapped action planes are ordered, measured and checked against the observed frame',()=>{
  const s=card('greeting');
  s.shot.depth={mode:'moderate',planes:['offered hand','smile'],planeIds:['palm','guest']};
  s.visual.camera={focusDistanceM:3,fStop:1.4};
  s.shot.location.staging.camera[0].lensMm=50;
  const f=fixture(s);
  const start={distanceM:3,ids:['palm','guest'],props:{palm:[0,-1,1.45]}};
  f.hall.focusMarks={greeting:{start}};
  assert.ok(f.plan().issues.includes('spatial_focus_miss guest start'));
  assert.doesNotMatch(f.plan().issues.join(),/focus_miss host/);
  start.fStop=11;
  const ok=f.plan();
  assert.deepEqual(ok.issues,[]);
  const observed=structuredClone(ok.frames);
  assert.match(spatial.compare(ok,observed).join(),/unverified focus start palm/);
  for(const frame of observed) for(const p of frame.points) p.focus=p.id==='palm'?'soft':'sharp';
  assert.ok(spatial.compare(ok,observed).includes('spatial_focus_soft start palm'));
  s.shot.depth.planeIds.reverse();
  assert.match(f.plan().issues.join(),/spatial_focus_order/);
  start.ids=['guest'];
  assert.match(f.plan().issues.join(),/spatial_focus_binding/);
});

test('the state a shot inherits runs on the review clock and keeps the full record of an absent person',()=>{
  const first=card('s0001'), next=card('s0002');
  const {hall,board,plan}=fixture(first,next);
  const inherits=()=>spatial.incomingState(board,next);
  const guest=()=>Object.fromEntries(inherits().roster).guest;
  // The second guide is not the second event. Its key decides whether it lands before the ordinary middle.
  first.visual.guideFrames=[{triggers:['opening']},{triggers:['result'],picture:'She looks up.'}];
  first.shot.location.staging.camera=[0,.25,1].map(at=>({...front,at,...(at===.25?{guideFrame:2}:{})}));
  const look=(target,guideFrame)=>({actor:'guest',kind:'look',phase:'middle',target,reason:'A sound.',...(guideFrame?{guideFrame}:{})});
  hall.changes.s0001=[look('door',2),look('lamp')];
  assert.equal(guest().target,'lamp');
  first.shot.location.staging.camera[1].at=.75;
  assert.equal(guest().target,'door');
  assert.equal(inherits().settled,true);
  // sceneState carries the height of somebody who left into the next entrance.
  hall.changes.s0001=[{actor:'guest',kind:'exit',phase:'end',reason:'She leaves.'}];
  hall.changes.s0002=[{actor:'guest',kind:'enter',phase:'start',position:[-1,0,0],reason:'She returns.'}];
  const short=JSON.stringify(inherits());
  hall.actors.guest.height=1.9;
  assert.notEqual(JSON.stringify(inherits()),short);
  assert.equal(guest().exited,true);
  // An unresolved record cannot prove what the next shot inherits.
  for (const change of [look('door',7),{...look('door'),reason:''},{actor:'stranger',kind:'exit',phase:'end',reason:'Gone.'}]) {
    hall.changes.s0001=[change];
    assert.equal(inherits().settled,false);
    assert.ok(plan());
  }
});
