import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSequenceDirectingContext } from '../dist/directing-context.js';
import { resolveSequenceDirecting } from '../dist/directing-resolver.js';
import { compareShotDirection, effectiveShotDirection, sameCameraSetup, similarCameraSetup } from '../dist/viewer-intent.js';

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

test('compareShotDirection detects flattened expressive viewpoints and perspectives, and setup comparison respects viewpoint switches', () => {
  const base = { size: 'mcu', angle: 'eye', cameraTechnique: 'camera.static' };
  for (const [beforeMode, afterMode] of [
    ['ots', 'front'],
    ['pov', undefined],
    ['rear', 'front'],
    ['profile-left', 'front'],
  ]) {
    const diff = compareShotDirection(
      { ...base, viewMode: beforeMode },
      { ...base, ...(afterMode ? { viewMode: afterMode } : {}) },
    );
    assert.ok(
      diff.regressions.some(r => r.includes(`view flattened (${beforeMode} -> ${afterMode ?? 'unset'})`)),
      `expected regression for ${beforeMode} -> ${afterMode}`,
    );
  }
  const perspUnset = compareShotDirection({ ...base, viewPerspective: 'reflection' }, { ...base });
  assert.ok(perspUnset.regressions.includes('perspective flattened (reflection -> objective)'));
  const perspObj = compareShotDirection({ ...base, viewPerspective: 'reflection' }, { ...base, viewPerspective: 'objective' });
  assert.ok(perspObj.regressions.includes('perspective flattened (reflection -> objective)'));

  const upgraded = compareShotDirection({ ...base, viewMode: 'ots' }, { ...base, viewMode: 'pov', viewPerspective: 'reflection' });
  assert.equal(upgraded.regressions.length, 0);
  assert.ok(upgraded.changes.some(c => c.startsWith('view: ots -> pov')));
  assert.ok(upgraded.changes.some(c => c.startsWith('perspective: objective -> reflection')));

  assert.equal(sameCameraSetup({ ...base, viewPerspective: 'reflection' }, { ...base }), false);
  assert.equal(similarCameraSetup({ ...base, viewPerspective: 'reflection' }, { ...base }), false);
  assert.equal(similarCameraSetup({ ...base, viewMode: 'ots' }, { ...base, viewMode: 'front' }), false);
  assert.equal(similarCameraSetup({ ...base, viewMode: 'pov' }, { ...base }), false);
  assert.equal(similarCameraSetup({ ...base, viewMode: 'rear' }, { ...base, viewMode: 'front' }), false);
});

test('isolated_pov_review advises on unanchored POV shots, clears with adjacent observer or reaction, and flatline names shared viewMode', () => {
  const scene1 = { no: 1, render: { mode: 'generated_video' } };
  const scene2 = { no: 2, render: { mode: 'generated_video' } };
  const povShot = {
    id: 's0002', scene: 1, type: 'points',
    shot: { feel: 'Dread', info: 'The lock clicks open.', size: 'mcu', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold on the latch.' } },
    visual: { camera: { view: { mode: 'pov', viewerId: 'mina', subject: 'The lock' } } },
  };
  const bystanderShot = {
    id: 's0001', scene: 1, type: 'points',
    shot: { feel: 'Tension', info: 'The hallway stays empty.', size: 'ms', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold hall.' } },
    visual: { character: ['guard'], camera: { view: { mode: 'front', subject: 'Guard' } } },
  };
  const observerShot = {
    id: 's0001', scene: 1, type: 'points',
    shot: { feel: 'Suspicion', info: 'Mina leans toward the door.', size: 'mcu', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold Mina.' } },
    visual: { character: ['mina'], camera: { view: { mode: 'front', subjectId: 'mina', subject: 'Mina' } } },
  };
  const reactionShot = {
    id: 's0003', scene: 1, type: 'points',
    shot: { feel: 'Shock', info: 'Mina steps back.', size: 'cu', angle: 'eye', cutRole: 'reaction', cameraWork: { technique: 'camera.static', reason: 'Hold reaction.' } },
    visual: { camera: { view: { mode: 'front', subject: 'Mina' } } },
  };

  const board = { STORY: { shotVideoVersion: 2 }, STRUCTURE: { scenes: [scene1, scene2] } };
  const seqFindings = (cards, scene = scene1) =>
    resolveSequenceDirecting(buildSequenceDirectingContext(board, scene, cards)).sequenceFindings;

  // Unanchored POV without observer or reaction emits advisory (non-consequential) isolated_pov_review.
  const isolated = seqFindings([bystanderShot, povShot]);
  const povFinding = isolated.find(f => f.code === 'isolated_pov_review');
  assert.ok(povFinding);
  assert.equal(povFinding.level, 'warn');
  assert.equal(povFinding.consequential, false);
  assert.equal(povFinding.shotId, 's0002');

  // Preceded by observer shot in same scene clears the warning.
  assert.equal(seqFindings([observerShot, povShot]).some(f => f.code === 'isolated_pov_review'), false);
  // Followed by observer shot or reaction shot in same scene clears the warning.
  assert.equal(seqFindings([povShot, { ...observerShot, id: 's0003' }]).some(f => f.code === 'isolated_pov_review'), false);
  assert.equal(seqFindings([povShot, reactionShot]).some(f => f.code === 'isolated_pov_review'), false);
  // Observer in a different scene does not anchor this scene's POV.
  const crossScene = seqFindings([observerShot, { ...povShot, scene: 2 }], undefined);
  assert.ok(crossScene.some(f => f.code === 'isolated_pov_review' && f.shotId === 's0002'));
  // Consecutive POV run anchored at either end clears every POV in the run; a non-photographic slide breaks adjacency.
  const povRun = [observerShot, povShot, { ...povShot, id: 's0003' }, { ...povShot, id: 's0004' }];
  assert.equal(seqFindings(povRun).some(f => f.code === 'isolated_pov_review'), false);
  const slideBreak = [
    observerShot,
    { id: 's0002b', scene: 1, type: 'points', shot: { feel: 'Pause', info: 'Title card', render: { mode: 'motion_html' } }, visual: {} },
    povShot,
  ];
  assert.ok(seqFindings(slideBreak).some(f => f.code === 'isolated_pov_review' && f.shotId === 's0002'));
  // Expressive-to-expressive viewpoint switches are not regressions, and narrative viewpoint switches break flatline similarity.
  assert.deepEqual(
    compareShotDirection(
      effectiveShotDirection(scene1, { id: 'a', shot: { size: 'mcu', angle: 'eye' }, visual: { camera: { view: { mode: 'ots', viewerId: 'mina', subjectId: 'jae' } } } }),
      effectiveShotDirection(scene1, { id: 'a', shot: { size: 'mcu', angle: 'eye' }, visual: { camera: { view: { mode: 'front', perspective: 'direct', subjectId: 'jae' } } } }),
    ).regressions,
    [],
  );
  assert.equal(
    similarCameraSetup(
      effectiveShotDirection(scene1, { id: 'a', shot: { size: 'ms', angle: 'eye' }, visual: { camera: { view: { mode: 'front' } } } }),
      effectiveShotDirection(scene1, { id: 'b', shot: { size: 'ms', angle: 'eye' }, visual: { camera: { view: { mode: 'rear' } } } }),
    ),
    false,
  );

  // Narrative viewpoint or perspective changes break a flatline run in both TS and JS cameraAdvice.
  const variedShots = [
    { no: 1, mode: 'front' },
    { no: 2, mode: 'rear' },
    { no: 3, mode: 'front', perspective: 'reflection' },
  ].map(({ no, mode, perspective }) => ({
    id: `f000${no}`, scene: no, type: 'points',
    shot: { feel: `Beat ${no} feeling`, info: `Distinct info ${no}`, size: 'ms', angle: 'eye', cameraWork: { technique: 'camera.static', reason: `Hold ${no}.` } },
    visual: { camera: { view: { mode, ...(perspective ? { perspective } : {}), subject: `Subject ${no}` } } },
  }));
  const flatBoard = { STORY: { shotVideoVersion: 2 }, STRUCTURE: { scenes: [1, 2, 3].map(no => ({ no, render: { mode: 'generated_video' } })) } };
  const variedFindings = resolveSequenceDirecting(buildSequenceDirectingContext(flatBoard, undefined, variedShots)).sequenceFindings;
  assert.equal(variedFindings.some(f => f.code === 'cycle_camera_flatline'), false);
});

test('emotional framing, lighting, ECU restraint and regression diagnostics catch ordinary flat shots without false positives', () => {
  const scene = { no: 1, render: { mode: 'generated_video' }, directionDefaults: { lighting: 'Dramatic lighting.' } };
  const board = { FORMAT: 'shorts-9x16', STORY: { shotVideoVersion: 2 }, STRUCTURE: { scenes: [scene] } };

  const ordinaryShots = [
    {
      id: 's0001', scene: 1, type: 'points',
      shot: {
        feel: '혼자 남겨진 외로움', info: '비 오는 골목에 선 서연', size: 'ws', angle: 'eye',
        framing: { balance: 'centered_formal', subjectPlacement: { horizontal: 'center', vertical: 'lower' } },
        cameraWork: { technique: 'camera.static', reason: 'Hold.' },
      },
      visual: {},
    },
    {
      id: 's0002', scene: 1, type: 'points',
      shot: {
        feel: '출구 없는 불안과 압박', info: '창밖을 보는 서연', size: 'mcu', angle: 'eye',
        eyeline: { mode: 'offscreen', subject: 'seoyeon', horizontal: 'right', vertical: 'level', targetDistance: 'mid' },
        framing: { balance: 'short_sided', subjectPlacement: { horizontal: 'left-third' }, leadRoom: { state: 'short-sided' }, headroom: 'oppressive' },
        cameraWork: { technique: 'camera.static', reason: 'Hold.' },
      },
      visual: {},
    },
    {
      id: 's0003', scene: 1, type: 'points',
      shot: {
        feel: '참는 감정과 눈물', info: '입술을 깨무는 서연', size: 'cu', angle: 'eye',
        framing: { balance: 'short_sided', subjectPlacement: { horizontal: 'far-right' } },
        cameraWork: { technique: 'camera.static', reason: 'Hold.' },
      },
      visual: {},
    },
    {
      id: 's0004', scene: 1, type: 'points',
      shot: { feel: '결정의 순간', info: '눈동자 흔들림', size: 'ecu', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold.' } },
      visual: {},
    },
    {
      id: 's0005', scene: 1, type: 'points',
      shot: { feel: '멈춘 손끝', info: '휴대폰 위 손가락', size: 'ecu', cutRole: 'insert', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold.' } },
      visual: {},
    },
  ];
  const report = resolveSequenceDirecting(buildSequenceDirectingContext(board, scene, ordinaryShots));
  assert.ok(report.shots.s0001.findings.some(f => f.code === 'framing_center_bias_flat'));
  assert.ok(report.shots.s0001.findings.some(f => f.code === 'framing_9x16_ui_occlusion'));
  assert.ok(report.shots.s0001.findings.some(f => f.code === 'lighting_abstract_prose'));
  assert.ok(report.shots.s0002.findings.some(f => f.code === 'framing_leadroom_contradiction' && f.consequential === true));
  assert.ok(report.shots.s0003.findings.some(f => f.code === 'framing_9x16_ui_occlusion'));
  assert.ok(report.shots.s0003.findings.some(f => f.code === 'lighting_flat_cu_risk'));
  assert.ok(report.sequenceFindings.some(f => f.code === 'ecu_overuse_in_scene'));
  assert.ok(report.sequenceFindings.some(f => f.code === 'lighting_arc_flatline'));

  // Directed framing + sculpted lighting passes without flat-shot warnings.
  const directedCu = {
    id: 's0010', scene: 1, type: 'points',
    shot: {
      feel: '참는 감정과 눈물', info: '눈동자에 반사된 불빛', size: 'cu', angle: 'eye',
      eyeline: { mode: 'offscreen', subject: 'seoyeon', horizontal: 'left', vertical: 'level', targetDistance: 'mid' },
      framing: { balance: 'short_sided', subjectPlacement: { horizontal: 'far-left' }, leadRoom: { state: 'short-sided' }, headroom: 'tight' },
      lighting: {
        mode: 'angle_and_exposure', keyDirection: 'rear-right-rim', contrastLevel: 'high_contrast_low_key',
        faceExposure: 'front_in_shadow_rim_only', eyeLight: { mode: 'pinpoint_catchlight' }, backgroundFalloff: 'dark_suppressed',
      },
      cameraWork: { technique: 'camera.static', reason: 'Hold.' },
    },
    visual: {},
  };
  const cleanScene = { no: 1, render: { mode: 'generated_video' } };
  const directedReport = resolveSequenceDirecting(buildSequenceDirectingContext(board, cleanScene, [directedCu]));
  for (const code of ['framing_leadroom_contradiction', 'framing_center_bias_flat', 'framing_9x16_ui_occlusion', 'lighting_flat_cu_risk']) {
    assert.equal(directedReport.shots.s0010.findings.some(f => f.code === code), false, code);
  }

  // Flattening expressive framing or sculpted lighting while keeping feel/info unchanged is caught as regression.
  const beforeSnap = effectiveShotDirection(cleanScene, directedCu);
  const flattenedCu = {
    ...directedCu,
    shot: {
      ...directedCu.shot,
      framing: { balance: 'rule_of_thirds', subjectPlacement: { horizontal: 'left-third' }, leadRoom: { state: 'open' }, headroom: 'natural' },
      lighting: { mode: 'inherit_scene', keyDirection: 'ambient-diffused', contrastLevel: 'flat_neutral', faceExposure: 'even', backgroundFalloff: 'match_subject' },
    },
  };
  const { regressions } = compareShotDirection(beforeSnap, effectiveShotDirection(cleanScene, flattenedCu));
  assert.ok(regressions.some(r => r.startsWith('framing flattened')));
  assert.ok(regressions.some(r => r.startsWith('leadRoom flattened')));
  assert.ok(regressions.some(r => r.startsWith('headroom loosened')));
  assert.ok(regressions.some(r => r.startsWith('lighting flattened')));
  assert.ok(regressions.some(r => r.startsWith('face lighting flattened')));

  // Per-scene ECU restraint spans cycles within the same scene while exempting intentional callback/parallel hold motifs.
  const crossCycleEcus = [
    { id: 's0020', scene: 1, type: 'points', shot: { feel: 'Shock', info: 'Eyes', size: 'ecu', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold.' } }, visual: {} },
    { id: 's0021', scene: 1, type: 'points', shot: { feel: 'Decision', info: 'Fingertips', size: 'ecu', cutRole: 'insert', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold.' } }, visual: {} },
  ];
  const callbackEcus = [
    crossCycleEcus[0],
    { ...crossCycleEcus[1], shot: { ...crossCycleEcus[1].shot, why: 'Intentional parallel callback to the first detail.' } },
  ];
  const splitCycles = [{ cycleId: 'c1', shotIds: ['s0020'] }, { cycleId: 'c2', shotIds: ['s0021'] }];
  assert.equal(resolveSequenceDirecting(buildSequenceDirectingContext(board, cleanScene, crossCycleEcus, splitCycles)).sequenceFindings.filter(f => f.code === 'ecu_overuse_in_scene').length, 1);
  assert.equal(resolveSequenceDirecting(buildSequenceDirectingContext(board, cleanScene, callbackEcus)).sequenceFindings.filter(f => f.code === 'ecu_overuse_in_scene').length, 0);
});

test('dialogue focus gathers competing changes in order without requiring a cut or changing a hint', () => {
  const scene = {no:3,videoDirection:{stagedAction:false}};
  const board = {STORY:{shotVideoVersion:2,cast:[{id:'princess',name:'Elia'},{id:'jinsu',name:'Jinsu'}]}};
  const line = {tts:'Thank you.',delivery:'on_screen'};
  const card = {id:'s0379',type:'points',scene:3,shot:{size:'ms',cameraWork:{technique:'camera.static'}},
    narration:[line],visual:{character:['princess',{id:'jinsu'}],camera:{view:{subjectId:'princess'}}},
    moments:[{id:'m-a911',visible:'Elia faces Jinsu.'},{id:'m-a912',visible:'Elia raises her eyes to his, holding a pendant.'},
      {id:'m-a913',visible:'Jinsu smiles with both hands open.'}]};
  const read = () => resolveSequenceDirecting(buildSequenceDirectingContext(board,scene,[card])).shots[card.id];
  const question = () => read().findings.filter(f=>f.code==='dialogue_focus_review');
  assert.equal(question().length,1);
  assert.match(question()[0].message,/m-a912, m-a913.*other face.*hands/);
  assert.doesNotMatch(question()[0].message,/m-a911/);
  assert.equal(question()[0].level,'warn');
  assert.ok(!question()[0].consequential);
  for (const delivery of [undefined,'voiceover']) {
    line.delivery=delivery;
    assert.equal(question().length,0);
  }
  line.delivery='off_screen';
  for (const variant of [{voiceoverKind:'inner_thought'}, {tts:' '}]) {
    card.narration=[{...line,...variant}];
    assert.equal(question().length,0);
  }
  card.narration=[line];
  for (const [key,value] of [['stagedAction',true],['stagedAction',false]]) {
    scene.videoDirection[key]=value;
    assert.equal(question().length,value?0:1);
  }
  scene.render={mode:'still_camera'};
  assert.equal(question().length,0);
  scene.render.mode='generated_video';
  card.moments=[{id:'m-a703',visible:'Jinsu scratches his head with an embarrassed smile.'}];
  assert.match(question()[0].message,/m-a703/);
  const m=card.moments[0];
  for (const visible of ['She looks him over with her brows raised.', 'Her blue eyes meet his.', 'Jinsu faces Elia.',
    'She says “Elia smiles.”', 'He never smiles.', 'Her hidden smile fades.', 'The seal lies face up.', 'One coffee, please.']) {
    m.visible=visible;
    assert.deepEqual(question(),[],visible);
  }
  m.visible='Her smile fades.';
  assert.equal(question().length,1);
  card.visual.character=['princess'];
  assert.equal(question().length,0);
  for (const visible of ['Tears well in her eyes.', 'A smile fades from Elia’s lips.']) {
    m.visible=visible;
    assert.equal(question().length,0);
    m.requiresRead=true;
    assert.equal(question().length,1);
    delete m.requiresRead;
  }
  m.visible='Elia flinches.';
  m.requiresRead=true;
  assert.equal(question().length,1);
  m.requiresRead=false;
  m.actionCue={response:'Elia flinches.'};
  assert.equal(question().length,1);
  delete m.actionCue;
  m.visible='Elia flinches and drops the key.';
  assert.equal(question().length,1);
  card.narration=[];
  assert.equal(question().length,0);
});

test('a close size must reach the named listener by the cue', () => {
  const scene={no:1}, board={STORY:{shotVideoVersion:2,cast:[{id:'p',name:'Elia'},{id:'j',name:'Jinsu'}]}};
  const reaction={id:'turn',visible:'Elia smiles.'};
  const card={id:'r',scene:1,narration:[{tts:'Here.',delivery:'on_screen'}],
    visual:{character:['p','j'],camera:{view:{subjectId:'p'}}},
    shot:{size:'mcu',cameraWork:{technique:'camera.static'}},moments:[reaction]};
  const count=()=>resolveSequenceDirecting(buildSequenceDirectingContext(board,scene,[card])).shots.r.findings
    .filter(f=>f.code==='dialogue_focus_review').length;
  assert.equal(count(),0);
  for (const visible of ['She smiles.', 'Eliana smiles.', 'Jinsu smiles.', 'Elia smiles and Jinsu flinches.']) {
    reaction.visible=visible;
    assert.equal(count(),1,visible);
  }
  reaction.visible='Elia smiles.';
  board.STORY.cast[1].name='Elia';
  assert.equal(count(),1);
  board.STORY.cast[1].name='Jinsu';
  card.visual.camera.view.subjectType='detail';
  assert.equal(count(),1);
  delete card.visual.camera.view.subjectType;
  card.moments=[{id:'start',visible:'Elia waits.'},reaction];
  card.shot.landing={subject:'Elia',crop:'MCU'};
  assert.equal(count(),0);
  card.shot.landing.subject='Jinsu';
  assert.equal(count(),1);
  card.moments=[{id:'start',visible:'They approach.'},reaction,{id:'end',visible:'They stop.'}];
  card.shot.cameraWork.technique='camera.dolly-in';
  card.shot.landing={subject:'Elia',crop:'close-up'};
  assert.equal(count(),1);
  const guide={momentIds:['turn'],triggers:['continuity'],framing:{subjectId:'pendant',size:'cu'}};
  card.visual.guideFrames=[guide];
  assert.equal(count(),1);
  guide.framing.subjectId='p';
  assert.equal(count(),0);
  reaction.referenceUse='pose';
  assert.equal(count(),1);
});
