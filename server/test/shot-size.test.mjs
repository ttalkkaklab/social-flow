import test from 'node:test';
import assert from 'node:assert/strict';
import { compareOpeningSizes, cropScale, applyIntentSize, depthIntentFindings, directingFromIntent, emotionShiftAdvice, insertDetailAdvice, physicalOpening, sizeFromIntent, sizeIntentFindings } from '../dist/shot-size.js';
import { compareShotDirection, directionRegressionWarnings, effectiveShotDirection, similarCameraSetup } from '../dist/viewer-intent.js';

test('the visible cue determines which part of the same emotion needs the frame', () => {
  for (const [feel,info,expected] of [
    ['슬픔','빈자리','ws'], ['슬픔','눈물','cu'],
    ['Awe','The landscape dwarfs her.','els'], ['Joy','Both feet leave the floor.','fs'],
    ['Anger','He steps forward.','mfs'], ['Trust','They look at each other.','ms'],
    ['Relief','Her shoulders drop.','mcu'], ['Tension','The second hand stops.','ecu'],
    ['Fear','Her face and the corridor.',undefined], ['Fear','The face remains hidden.',undefined],
    ['Fearless','Her face comes into view.',undefined],
    ['Fear','Her face is out of frame.',undefined],
    ['Fear','The sign reads "NO ENTRY" beside her face.','cu'],
  ]) assert.equal(sizeFromIntent({feel,info})?.size,expected,info);
  assert.equal(sizeFromIntent({feel:'긴장',info:'두 손을 함께 잡는다'},'Both hands hold a coin.'),undefined);
  assert.equal(sizeFromIntent({feel:'Fear',info:'Her face changes.'},'A corridor.')?.size,undefined);
});

test('reconsider a default on revision, keep authored decisions and check a held landing separately', () => {
  const visible='Her face fills the foreground beside an empty seat.';
  const shot={feel:'Loss',info:'The empty seat.'};
  applyIntentSize(shot,undefined,visible,[]);
  assert.equal(shot.size,'ws');
  const old={shot,moments:[{visible}]};
  const next={...shot,info:'Her face.'};
  applyIntentSize(next,old,visible,[]);
  assert.equal(next.size,'cu');
  const manual={...shot,why:'Let the surrounding passengers drift past.',info:next.info};
  applyIntentSize(manual,old,visible,[]);
  assert.equal(manual.size,'ws');
  const marks=[{triggers:['opening'],framing:{size:'ms'}},{triggers:['result'],cameraAnchor:'end',framing:{size:'cu'}}];
  const pinned={feel:'Loss',info:'Her face.',cameraWork:{technique:'camera.static'}};
  applyIntentSize(pinned,undefined,visible,marks);
  assert.equal(pinned.size,'ms');
  assert.equal(pinned.why,undefined);
  const findings=sizeIntentFindings({shot:pinned,visual:{guideFrames:marks}});
  assert.match(findings.map(f=>f.message).join(' '),/subject movement/);
});

test('regression guards: off-screen cues, wide-to-tight landing, pose guides, and closing framing regressions', () => {
  // Off-screen/negated info cues must not fall through to tight facial advice.
  assert.equal(directingFromIntent({feel:'공포',info:'위험은 화면 밖'}), undefined);
  assert.equal(directingFromIntent({feel:'Fear',info:'The threat stays unseen.'}), undefined);

  // Wide opening (fs) moving to a non-pose tight landing (cu) satisfies emotionShiftAdvice.
  assert.deepEqual(emotionShiftAdvice({
    shot:{feel:'설렘에서 충격',info:'무릎을 꿇고 표정이 굳는다',size:'fs',cameraWork:{technique:'camera.dolly-in',cue:'drop',target:'hero',path:'push in',end:'cu on face'}},
    visual:{guideFrames:[
      {triggers:['opening'],cameraAnchor:'start',framing:{size:'fs'},picture:'Full'},
      {triggers:['result'],cameraAnchor:'end',framing:{size:'cu'},picture:'Face'},
    ]},
  }, true), []);

  // A pose-only ECU guide never satisfies narrative detail insert framing.
  assert.match(insertDetailAdvice({
    shot:{feel:'긴장',info:'열쇠를 떨어뜨린다',size:'ws'},
    visual:{guideFrames:[{triggers:['pose'],referenceUse:'pose',framing:{size:'ecu'},picture:'Key in hand'}]},
  }, true).join('\n'), /key/);

  // Closing guide widening/loss is detected independently by compareShotDirection.
  const before = effectiveShotDirection(undefined, {
    id:'s1', shot:{feel:'충격',info:'표정',size:'fs',angle:'eye',cameraWork:{technique:'camera.dolly-in',path:'in',end:'cu'}},
    visual:{guideFrames:[{triggers:['result'],cameraAnchor:'end',framing:{size:'cu'},picture:'Face reaction'}]},
  });
  const after = effectiveShotDirection(undefined, {
    id:'s1', shot:{feel:'충격',info:'표정',size:'fs',angle:'eye',cameraWork:{technique:'camera.dolly-in',path:'in',end:'fs'}},
    visual:{guideFrames:[{triggers:['result'],cameraAnchor:'end',framing:{size:'fs'},picture:'Full room'}]},
  });
  const diff = compareShotDirection(before, after);
  assert.ok(diff.regressions.some(r => r.includes('closing framing widened')));

  // Facial shock in a corridor resolves to facial close-up rather than getting swallowed into ws by "복도".
  const corridorShock = directingFromIntent({ feel: '충격과 당혹', info: '복도에서 그 모습을 보고 표정이 굳는다' });
  assert.equal(corridorShock?.size, 'cu');
  assert.equal(corridorShock?.recommendedDepth, undefined);
  assert.equal(corridorShock?.depthHint, undefined);

  // Depth alignment flags shallow focus when feel/info depends on spatial emptiness, unless rack-focus bridges planes.
  assert.equal(depthIntentFindings({
    shot: { feel: '상실감', info: '텅 빈 의자와 혼자 남은 방', size: 'ws', depth: { mode: 'shallow', focus: 'hero' } },
  })[0]?.consequential, true);
  assert.deepEqual(depthIntentFindings({
    shot: {
      feel: '상실감', info: '텅 빈 의자와 혼자 남은 방', size: 'ws',
      depth: { mode: 'shallow', focus: 'hero' },
      techniques: [{ id: 'camera.rack-focus', from: 'hero', to: 'empty chair' }],
    },
  }), []);

  // similarCameraSetup groups eye-level static fs/mfs/ms observer postures while respecting reciprocal OTS and tight landings.
  const snapFs = effectiveShotDirection(undefined, { id: 'a', shot: { size: 'fs', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold.' } } });
  const snapMs = effectiveShotDirection(undefined, { id: 'b', shot: { size: 'ms', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold.' } } });
  const snapCu = effectiveShotDirection(undefined, { id: 'c', shot: { size: 'cu', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold.' } } });
  assert.equal(similarCameraSetup(snapFs, snapMs), true);
  assert.equal(similarCameraSetup(snapMs, snapCu), false);

  // Cross-scene setup convergence warns when an edit flattens scene 2 to copy scene 1 across distinct feel/info.
  const prevBoard = {
    STORY: { shotVideoVersion: 2 },
    STRUCTURE: { scenes: [{ no: 1 }, { no: 2 }] },
    SCENES: [
      { id: 's0001', scene: 1, shot: { feel: '기대', info: '문을 연다', size: 'mfs', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold.' } } },
      { id: 's0002', scene: 2, shot: { feel: '충격', info: '눈빛이 흔들린다', size: 'cu', angle: 'high', cameraWork: { technique: 'camera.static', reason: 'React.' } } },
    ],
  };
  const nextBoard = structuredClone(prevBoard);
  nextBoard.SCENES[1].shot.size = 'mfs';
  nextBoard.SCENES[1].shot.angle = 'eye';
  const regWarnings = directionRegressionWarnings(prevBoard, nextBoard);
  assert.ok(regWarnings.some(w => w.code === 'camera_setup_copied' && w.where === 's0002' && /across scenes 1 -> 2/.test(w.what)));
});

test('viewer advice follows the first visible task, with synonyms kept separate from automatic assignment', () => {
  for (const [feel,info,size] of [
    ['공감','눈물이 맺힌 얼굴','cu'], ['경이','거대한 산과 사람','els'],
    ['유머','전신으로 춤을 춘다','fs'], ['압박','한 걸음 다가간다','mfs'],
    ['호기심','열쇠에 새긴 숫자','cu'], ['놀람','눈빛이 바뀐다','cu'],
    ['친밀','두 사람이 마주 앉는다','ms'], ['설레는 마음','두 사람이 바라본다','ms'],
    ['intimacy','They face each other.','ms'],
    ['긴장','Her eyes narrow while her hand hovers at her hip.','mfs'],
    ['긴장',"The woman's eyes narrow as the man's hand rises.",'ms'],
    ['긴장','The second hand stops.','ecu'],
    ['긴장','An empty road stretches across the plain.','ws'],
    ['긴장','He waits.',''], ['긴장','She says “the door behind him.”',''],
    ['공포','복도에서 얼굴의 공포를 읽는다','cu'],
  ]) assert.equal(directingFromIntent({feel,info})?.size ?? '',size,info);
  assert.equal(directingFromIntent({feel:'긴장',info:'나중에 드러날 복도 끝의 위협'},'Her eyes widen.').size,'cu');
  for(const feel of ['경이','불안','긴장','압박','해방','고독','친밀','공감','공포','슬픔','호기심','유머','설렘','쾌감','놀람','분노']){
    const options=compareOpeningSizes(feel);
    assert.equal(new Set(options.map(o=>o.size)).size,2,feel);
    assert.ok(options.every(o=>o.why.length));
  }
  assert.equal(cropScale('medium long shot'),'mfs');
  assert.equal(cropScale('EWS'),'els');
  assert.deepEqual(compareOpeningSizes('Thở phào khi thấy bạn.').map(c=>c.size),['mcu','ws']);
  assert.deepEqual(compareOpeningSizes('한마디가 달리 들린다.','She glances at the letter.').map(c=>c.size),['mcu','ms']);
  assert.equal(compareOpeningSizes('한마디가 달리 들린다.','She says “the letter”, then glances over.'),undefined);
  const turn='She looks back over her shoulder, urging him not to push too far.';
  assert.equal(directingFromIntent({feel:'결심',info:turn},turn),undefined);
  assert.equal(compareOpeningSizes('결심',turn).length,2);
  assert.equal(sizeFromIntent({feel:'경이',info:'거대한 산과 사람'}),undefined);
  assert.equal(sizeFromIntent({feel:'Fear',info:'He says “her face”.'}),undefined);
  assert.equal(sizeFromIntent({feel:'Tension',info:'His eyes narrow while his hand reaches his belt.'}),undefined);
});

test('a later tight landing cannot erase an opening detail that has its own read window', () => {
  const card={shot:{feel:'Tension',info:'The second hand stops.',size:'ws',why:'Keep the lobby.',
    cameraWork:{technique:'camera.dolly-in'},landing:{subject:'the second hand',crop:'ECU of the second hand'}},
    moments:[{id:'a',pictureNeed:'opening',visible:'The second hand stops.',requiresRead:true,readWindow:{start:0,end:1}},
      {id:'b',pictureNeed:'optional',visible:'A glint on the glass.'}],
    visual:{guideFrames:[{cameraAnchor:'end',momentIds:['b'],picture:'The second hand.',framing:{size:'ecu'}}]}};
  assert.ok(sizeIntentFindings(card).some(f=>f.consequential));
  assert.ok(insertDetailAdvice(card,true).length);
  card.moments[0].requiresRead=false;
  assert.ok(!sizeIntentFindings(card).some(f=>f.consequential));
});

test('directingFromIntent and physicalOpening supply valid viewpoint guidance for key beats', () => {
  const validModes = new Set(['front', 'three-quarter-left', 'three-quarter-right', 'profile-left', 'profile-right', 'rear', 'ots', 'pov']);
  const cases = [
    ['two-person conflict', { feel: '갈등', info: '두 사람이 마주 서서 맞선다' }, ['ots', 'profile-left']],
    ['two-person intimacy', { feel: '친밀', info: '두 사람이 마주 앉는다' }, ['ots']],
    ['spatial discovery', { feel: '발견', info: '복도 끝 반대 방향을 바라본다' }, ['pov']],
    ['pursuit', { feel: '다급함', info: '복도를 따라간다' }, ['rear', 'pov']],
    ['confession mcu', { feel: '고백', info: '눈빛이 흔들린다' }, ['three-quarter-left', 'front']],
    ['confession face cu', { feel: '사랑', info: '진심을 전하는 얼굴과 눈빛' }, ['three-quarter-left', 'front']],
    ['threat behind', { feel: '공포', info: '뒤편 복도에 그림자가 서 있다' }, ['front', 'three-quarter-left']],
  ];
  for (const [label, plan, expectedModes] of cases) {
    const hint = directingFromIntent(plan);
    assert.ok(hint?.viewHint && hint.viewHint.length > 0, `${label}: missing viewHint`);
    assert.ok(Array.isArray(hint.recommendedViewModes) && hint.recommendedViewModes.length > 0, `${label}: missing recommendedViewModes`);
    for (const mode of hint.recommendedViewModes) assert.ok(validModes.has(mode), `${label}: invalid mode ${mode}`);
    for (const mode of expectedModes) assert.ok(hint.recommendedViewModes.includes(mode), `${label}: expected mode ${mode}`);
  }
  const phys = physicalOpening({ feel: '긴장', info: '주먹을 피한다' }, 'He dodges the strike.', 'start', 'noncontact');
  assert.ok(phys?.viewHint && phys.viewHint.length > 0);
  assert.ok(phys?.recommendedViewModes?.includes('profile-left'));
  for (const mode of phys?.recommendedViewModes ?? []) assert.ok(validModes.has(mode));
});

test('new panic, hierarchy and relational fracture comparisons surface alternatives without creating sizeIntentFindings', () => {
  for (const [feel, expectedSizes] of [
    ['공황과 과부하', ['cu', 'ws']],
    ['hoảng loạn', ['cu', 'ws']],
    ['굴욕과 위계', ['ws', 'mcu']],
    ['bẽ mặt', ['ws', 'mcu']],
    ['관계의 균열과 배제', ['ms', 'cu']],
    ['xa cách', ['ms', 'cu']],
  ]) {
    const alts = compareOpeningSizes(feel);
    assert.deepEqual(alts?.map(a => a.size), expectedSizes, feel);
    assert.deepEqual(sizeIntentFindings({ shot: { feel, info: '그녀가 멈춰 선다.', size: expectedSizes[1], why: 'Keep the turn readable.' } }), [], feel);
  }
});
