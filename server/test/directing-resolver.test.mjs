import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSequenceDirectingContext } from '../dist/directing-context.js';
import { resolveSequenceDirecting } from '../dist/directing-resolver.js';

test('physical phases distinguish clearance, support and contact, including legacy picture beats', () => {
  const scene = {no:1,videoDirection:{stagedAction:false,actionKind:'noncontact'},
    pictureBeats:[{key:'dodge',action:{exchange:'crossing',phase:'change'}}]};
  const board = {STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[scene]}};
  const shot = {id:'s0001',scene:1,shot:{feel:'Fear',info:'Her eyes widen.',size:'mcu',angle:'eye',
    depth:{mode:'shallow',focus:'back wall'},cameraWork:{technique:'camera.static',reason:'Hold for the dodge.'}},
    moments:[{id:'evade',beatKey:'dodge',visible:'The boot clears her kick.',requiresRead:true}]};
  const read = () => resolveSequenceDirecting(buildSequenceDirectingContext(board,scene,[shot])).shots.s0001;
  assert.equal(read().opening.size,'fs');
  assert.equal(read().opening.recommendedDepth,'deep');
  assert.ok(read().moments[0].needs.includes('clearance'));
  assert.ok(!read().moments[0].needs.includes('contact'));
  assert.equal(read().moments[0].status,'conflict');
  delete shot.moments;
  shot.pictureBeat='dodge';
  shot.summary='The boot clears her kick.';
  assert.ok(read().moments[0].needs.includes('clearance'));
  scene.videoDirection.actionKind='solo';
  assert.ok(read().moments[0].needs.includes('support'));
  assert.ok(!read().moments[0].needs.includes('contact'));
  scene.videoDirection.actionKind='collision';
  assert.ok(read().moments[0].needs.includes('contact'));
  delete shot.pictureBeat;
  scene.videoDirection.actionKind='noncontact';
  assert.equal(buildSequenceDirectingContext(board,scene,[shot]).shots[0].actionEvidence,'interval');
});

test('a moving contact needs its own composition, and a later tight landing cannot repair a required earlier reaction', () => {
  const scene={no:1,pictureBeats:['start','change','reaction'].map(phase=>({key:phase,action:{exchange:'one',phase}}))};
  const board={STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[scene]}};
  const card={id:'run',scene:1,shot:{size:'fs',feel:'Alarm',info:'The attacker sees the block.',
    cameraWork:{technique:'camera.dolly-in'},landing:{subject:'defender',crop:'medium close-up'}},
    moments:[{id:'a',beatKey:'start',visible:'They approach.'},
      {id:'b',beatKey:'change',visible:'His boot catches her kick.',referenceUse:'pose',requiresRead:true},
      {id:'c',beatKey:'reaction',visible:'Her eyes widen.',requiresRead:true},
      {id:'d',beatKey:'reaction',visible:'She grimaces.'}],
    visual:{guideFrames:[{momentIds:['b'],triggers:['continuity'],framing:{subjectId:'defender',size:'fs'}},
      {momentIds:['c'],triggers:['continuity'],framing:{subjectId:'defender',size:'fs'}}]}};
  const guide=()=>resolveSequenceDirecting(buildSequenceDirectingContext(board,scene,[card])).shots.run;
  assert.equal(guide().landing.size,'mcu');
  assert.equal(guide().moments[1].status,'unknown');
  assert.ok(guide().findings.some(f=>f.momentId==='b' && f.consequential));
  assert.equal(guide().moments[2].status,'conflict');
  card.moments[1].referenceUse='composition';
  assert.equal(guide().moments[1].status,'supported');
  card.visual.guideFrames[0].framing.size='mfs';
  assert.equal(guide().moments[1].status,'conflict');
});

test('a reaction need not be facial, and an insert cannot substitute another subject',()=>{
  const scene={no:1,pictureBeats:[{key:'a',action:{phase:'reaction',exchange:'beat'}}]};
  const board={STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[scene]}};
  const card={id:'s',scene:1,shot:{feel:'Loss',info:'An empty chair.',size:'ws',cutRole:'reaction',cameraWork:{technique:'camera.static'}},
    visual:{camera:{}},moments:[{id:'m',beatKey:'a',visible:'A guest sits beside an empty chair.',pictureNeed:'opening',requiresRead:true}]};
  const read=()=>resolveSequenceDirecting(buildSequenceDirectingContext(board,scene,[card])).shots.s.moments[0];
  assert.equal(read().status,'supported');
  card.moments[0].visible='Mina faces the door.';
  assert.equal(read().status,'supported');
  card.shot.angle='overhead';
  card.moments[0].visible='The distant clock face shows legible digits.';
  assert.match(read().note,/marking or clock hand/);
  assert.ok(!read().needs.includes('facial_response'));
  assert.ok(!resolveSequenceDirecting(buildSequenceDirectingContext(board,scene,[card])).shots.s.findings.some(f=>f.code==='shot_angle_intent'));
  card.moments[0].visible='She opens the door, then tears fill her eyes.';
  assert.equal(read().status,'conflict');
  card.moments[0].visible='Her eyes never leave the door.';
  assert.equal(read().status,'conflict');
  card.shot.size='cu';
  card.visual.camera.view={subject:'Her face',crop:'Only her face, forehead to chin.'};
  for(const [visible,status] of [
    ['Her fingers do not move.','conflict'],['Her fingers are not visible.','supported'],
    ['Her fingers uncurl at waist level.','conflict'],['Her feet land.','conflict'],
    ['A tear falls down her cheek.','supported'],['The phone rings.','supported'],
    ['She says “where is the key?”','supported'],['Her hands stay off-screen. Her eyes widen.','supported'],
    ['The door is not visible. His fingers uncurl.','conflict'],
  ]) {
    card.moments[0].visible=visible;
    assert.equal(read().status,status,visible);
  }
  card.moments[0].visible='Her hand turns the key.';
  for(const crop of ['Face only without hands','Face only with hands out of frame']) {
    card.visual.camera.view.crop=crop;
    assert.equal(read().status,'conflict',crop);
  }
  card.shot.cutRole='insert';
  card.visual.camera.view={subjectType:'detail',subject:'A white mug',crop:'Only the white mug fills the screen.'};
  for(const visible of ['Her hands tighten.','Her boots stop.','Her fingers do not move.',
    'Her fingers are not moving.','Her hands are not shaking.']) {
    card.moments[0].visible=visible;
    assert.equal(read().status,'conflict',visible);
  }
  card.moments[0].visible="Her hands aren't visible.";
  assert.equal(read().status,'supported');
  card.visual.camera.view={subjectType:'detail',subject:'Clock',crop:'Only the clock face fills the frame.'};
  card.moments[0].visible='Her eyes widen.';
  assert.equal(read().status,'conflict');
  card.moments[0].visible='The second hand stops.';
  assert.equal(read().status,'supported');
  card.visual.camera.view={subjectType:'detail',subject:'The brass key',crop:'Fills the frame.'};
  card.moments[0].visible='The key turns in the lock.';
  assert.equal(read().status,'supported');
});

test('an unlabeled feeling can offer two opening comparisons without changing the shot',()=>{
  const scene={no:1};
  const board={STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[scene]}};
  const card={id:'s',scene:1,shot:{size:'ws',feel:'한마디가 달리 들린다.',info:'She hears the reply.'},
    moments:[{id:'open',visible:'She glances toward the teller.'}]};
  const read=()=>resolveSequenceDirecting(buildSequenceDirectingContext(board,scene,[card])).shots.s;
  assert.deepEqual(read().basis.alternatives.map(a=>a.size),['mcu','ms']);
  assert.equal(read().opening,undefined);
  assert.equal(card.shot.size,'ws');
  card.moments[0].visible='She waits, then glances toward the teller.';
  assert.equal(read().basis.alternatives,undefined);
});

test('resolve a timed picture on its own composition, including overlapping reads and a widening hold',()=>{
  const scene={no:1};
  const board={STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[scene]}};
  const card={id:'s',scene:1,shot:{size:'cu',cameraWork:{technique:'camera.static'}},
    visual:{camera:{view:{subject:'Her face',crop:'Only her face, forehead to chin.'}}},
    moments:[{id:'a',visible:'Her eyes widen.',requiresRead:true,readWindow:{start:0,end:1}},
      {id:'b',visible:'The key rises beside her cheek.',pictureNeed:'required',readWindow:{start:1,end:2}}]};
  const read=()=>resolveSequenceDirecting(buildSequenceDirectingContext(board,scene,[card])).shots.s;
  assert.equal(read().moments[1].status,'supported');
  card.moments[1].visible='The number on the key becomes legible.';
  card.moments[1].readWindow.start=0.8;
  assert.ok(read().findings.some(f=>f.code==='moment_coverage_review'&&f.momentId==='b'));
  card.moments[1].readWindow.start=1;
  card.shot.landing={subject:'The valley',crop:'Wide shot from across the street.'};
  assert.ok(read().findings.some(f=>f.code==='moment_coverage_conflict'&&f.level==='bad'&&f.momentId==='b'));
  card.shot.cameraWork.technique='camera.dolly-in';
  card.shot.landing={subject:'The face',crop:'MCU'};
  card.moments.splice(1,0,{id:'mid',visible:'Her jaw clenches.',requiresRead:true,readWindow:{start:1,end:1.1}});
  assert.ok(read().findings.some(f=>f.code==='moment_coverage_review'&&f.momentId==='mid'));
});

test('a pull-back that read the face close turns an unprotected wide landing into a question, and only that', () => {
  const scene = {no:1};
  const board = {STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[scene]}};
  const read = (edit = () => {}) => {
    const card = {id:'s',scene:1,shot:{feel:'Confusion',info:'Her eyes open, then the strange room appears.',size:'cu',
      cameraWork:{technique:'camera.dolly-out'},landing:{subject:'Mina',crop:'wide shot'}},
      moments:[{id:'m1',visible:'Her closed eyes open.',cameraSize:'cu'},
        {id:'m2',visible:'Her worried eyes search the empty room.',cameraSize:'ws'}]};
    edit(card);
    const {moments,findings} = resolveSequenceDirecting(buildSequenceDirectingContext(board,scene,[card])).shots.s;
    return [moments[1].status, findings.filter(f=>f.momentId==='m2' && f.code.startsWith('moment_coverage')).map(f=>[f.code,f.level].join(' '))];
  };
  assert.deepEqual(read(),['unknown',['moment_coverage_review warn']]);
  // A protected read, a held camera and a face that was never close stay conflicts.
  assert.deepEqual(read(c=>{c.moments[1].requiresRead=true;}),['conflict',['moment_coverage_conflict bad']]);
  assert.equal(read(c=>{c.moments[1].pictureNeed='required';c.moments[1].readWindow={start:2,end:4};})[0],'conflict');
  assert.equal(read(c=>{c.shot.cameraWork={technique:'camera.static',reason:'Hold.'};})[0],'conflict');
  assert.equal(read(c=>{c.moments[0].visible='Rain hits the window.';})[0],'conflict');
  // So does a landing on someone else, whose face the move never read.
  assert.equal(read(c=>{c.visual={guideFrames:[['m1','mina','cu'],['m2','jun','ws']].map(([id,subjectId,size])=>({momentIds:[id],framing:{subjectId,size}}))};})[0],'conflict');
});
