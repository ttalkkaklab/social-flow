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
