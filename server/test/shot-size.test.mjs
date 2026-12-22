import test from 'node:test';
import assert from 'node:assert/strict';
import {applyIntentSize, depthIntentFindings, directingFromIntent, emotionShiftAdvice, insertDetailAdvice, sizeAdvice, sizeFromIntent} from '../dist/shot-size.js';
import {compareShotDirection, directionRegressionWarnings, effectiveShotDirection, similarCameraSetup} from '../dist/viewer-intent.js';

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

test('ordinary shots stay neutral and only a specific emotional reading suggests optional focus', () => {
  for (const [feel,info,expected] of [
    ['긴장','복도에서 얼굴이 굳는다.'], ['슬픔','눈물이 흐른다.'], ['설렘','두 사람이 나란히 걷는다.'],
    ['고립감','표정만 읽힌다.','shallow'], ['Tension','The audience sees the figure behind her first.','deep'],
    ['상실감','그와 뒤편 빈 의자가 동시에 보인다.','deep'],
    ['어색함','내민 손과 굳은 미소가 동시에 보인다.','moderate'],
    ['불안','얼굴을 보다가 고개를 돌리자 문간에 사람이 보인다.','rack'],
    ['Fear','Her eyes widen. Later a stranger appears behind her.'],
    ['긴장','관객은 먼저 얼굴을 본다. 나중에 뒤편에 낯선 사람이 보인다.'],
    ['Shyness','Her hand and smile appear together on the same plane.'],
  ]) {
    const plan={feel,info};
    assert.equal(directingFromIntent(plan)?.recommendedDepth,expected,info);
    assert.equal(plan.depth,undefined);
    assert.equal(directingFromIntent({...plan,depth:{mode:'none',reason:'No optical cue.'}})?.recommendedDepth,undefined);
  }
});

test('matching a crop alone never borrows the direction of another emotion', () => {
  const danger = directingFromIntent({feel:'Tension',info:'A stranger appears behind her in the corridor.'});
  assert.equal(danger.size,'ws');
  assert.equal(danger.recommendedDepth,undefined);
  assert.doesNotMatch(JSON.stringify(danger),/void|emptiness|grief/);
  const retreat = directingFromIntent({feel:'Anger',info:'She steps back.'});
  assert.equal(retreat.size,'mfs');
  assert.doesNotMatch(JSON.stringify(retreat),/pursuer|follow matching/);
});

test('directing hints, size mismatch, emotional shift and detail insert advice stay contextual and precise', () => {
  for (const [feel,info,expectedSize] of [
    ['모찌의 서운함','표정이 굳는다','mcu'],
    ['수줍은 고백','입술을 깨물며 고백한다','mcu'],
    ['오해와 안도','어깨 힘이 풀린다','mcu'],
    ['뒤따라가는 초조함','급히 발걸음을 재촉하며 따라간다','mfs'],
    ['반대 방향이라는 발견','서로 반대 방향으로 걷는다','ws'],
  ]) {
    const hint = directingFromIntent({feel,info});
    assert.equal(hint?.size, expectedSize, feel);
    assert.ok(hint?.angleHint && hint?.moveHint);
  }
  // Authored wide size mismatch triggers non-blocking advice even when size is already set.
  const wideHurt = {shot:{feel:'모찌의 서운함',info:'눈빛이 흔들린다',size:'mfs',why:'Keep context.'}};
  assert.match(sizeAdvice(wideHurt).join('\n'), /wider than feel\/info suggests \(mcu\)/);

  // Emotional shift advice: triggers on real pivots (Korean/Vietnamese), never on locative or negated shifts.
  const pivotShot = {shot:{feel:'설렘에서 충격',info:'팔찌가 없다',size:'mfs',cameraWork:{technique:'camera.static',reason:'Hold.'}}};
  assert.match(emotionShiftAdvice(pivotShot, true).join('\n'), /editorial_cut.*keepCutReason/);
  assert.match(emotionShiftAdvice({shot:{feel:'từ hy vọng sang hoảng sợ',info:'The door locks',size:'ws'}}, true).join('\n'), /reaction cut/);
  assert.deepEqual(emotionShiftAdvice({shot:{feel:'복도에서 기다리는 불안',info:'복도 끝을 본다',size:'ws'}}), []);
  assert.deepEqual(emotionShiftAdvice({shot:{feel:'Relief never comes, only dread.',info:'The hallway stays dark.',size:'ws'}}), []);

  // Detail insert advice: word-safe, subject-matched, handles absence ("bracelet is gone").
  assert.match(insertDetailAdvice({shot:{feel:'충격',info:'The bracelet is gone.',size:'ws'}}, true).join('\n'), /bracelet.*editorial_cut/);
  assert.deepEqual(insertDetailAdvice({shot:{feel:'긴장',info:'He watches the door.',size:'ws'}}), []);
  assert.deepEqual(insertDetailAdvice({shot:{feel:'긴장',info:'손님이 들어온다.',size:'ws'}}), []);
  // An ECU of lips does not cover a bracelet detail; a face CU does not cover a wrist detail.
  assert.match(insertDetailAdvice({
    shot:{feel:'충격',info:'손목의 팔찌가 풀려 있다',size:'ecu'},
    visual:{camera:{view:{subject:'Mina lips trembling',crop:'ECU on lips only'}}},
  }).join('\n'), /bracelet|wrist/);
  assert.match(insertDetailAdvice({
    shot:{feel:'긴장',info:'Her wrist trembles',size:'cu'},
    visual:{camera:{view:{subject:'Mina face',crop:'CU on her face'}}},
  }).join('\n'), /wrist/);
  // An explicit insert framing the bracelet satisfies the check.
  assert.deepEqual(insertDetailAdvice({
    shot:{feel:'충격',info:'팔찌가 풀려 있다',size:'cu',cutRole:'insert'},
    visual:{camera:{view:{subject:'Bracelet clasp on wrist',crop:'Tight CU on wrist and bracelet'}}},
  }), []);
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
  const advice=sizeAdvice({shot:pinned,visual:{guideFrames:marks}});
  assert.match(advice.join(' '),/subject movement/);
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

test('an authored action phase and its pose guide cannot pull the automatic opening into a facial close-up', () => {
  const scene = {videoDirection:{actionKind:'noncontact'}, pictureBeats:[{key:'step',action:{phase:'start'}}]};
  const plan = {feel:'분노',info:'얼굴을 노려보며 달려든다'};
  const visible = plan.info;
  const moments = [{id:'a',beatKey:'step',visible}];
  const choose = (extra,guide) => {
    const shot = {...plan,...extra};
    applyIntentSize(shot,undefined,visible,guide ? [guide] : [],scene,moments);
    return shot;
  };
  const guide = {momentIds:['a'],triggers:['opening'],framing:{subjectId:'rival',size:'ms'}};
  assert.equal(choose({}).size,'fs');
  assert.match(choose({}).why,/gap/);
  assert.equal(choose({size:'cu'}).size,'cu');
  assert.equal(choose({cutRole:'reaction'}).size,'cu');
  assert.equal(choose({},guide).size,'ms');
  assert.equal(choose({},{...guide,referenceUse:'pose'}).size,'fs');
  for (const [crop,scale] of [['medium close-up','mcu'],['extreme close up','ecu'],['waist-up','ms'],
    ['cu on Mina, hands out of frame','cu'],['close-up without headroom','cu'],
    ['cu on Mina (hands out of frame)','cu'],['cu — doorway off-screen','cu'],
    ['Mina, waist-up, hands out of frame','ms'],['medium shot (not a close-up)','ms'],
    ['full length','fs'],['head to toe','fs'],['medium full shot','mfs'],['no close-up',undefined]]) {
    assert.equal(effectiveShotDirection(undefined,{shot:{landing:{subject:'the rival',crop}}}).closingSize,scale);
  }
});

test('a visible gesture and reaction outrank a mood hint without counting actors',()=>{
  const shot={feel:'어색한 인사가 어디로 튈지 궁금하다',info:'내민 손이 멈춘 채 민혁의 웃음만 굳는다',
    why:'등 너머에서 표정과 빈손을 함께 본다.',size:'ms',depth:{mode:'shallow',focus:'his eyes'}};
  assert.equal(directingFromIntent(shot,'He holds his hand out.')?.recommendedDepth,'moderate');
  assert.ok(depthIntentFindings({shot})[0].consequential);
  assert.ok(depthIntentFindings({shot:{...shot,feel:'ordinary',info:'His smile freezes while his hand hangs still. 겉옷 없음',why:''}})[0].consequential);
  const band={...shot,depth:{mode:'moderate',planes:['his palm','his eyes']}};
  assert.deepEqual(depthIntentFindings({shot:band}),[]);
  assert.equal(directingFromIntent({...shot,info:'Foreground fingers and background eyes read together.'}).recommendedDepth,'deep');
  const rack={...shot,techniques:[{id:'camera.rack-focus',from:'his eyes',to:'his hand',on:'the knock'}]};
  assert.equal(directingFromIntent(rack).recommendedDepth,'rack');
  for(const info of ['손님이 미소를 짓는다','His hand is not visible while she smiles.','His hand, then her smile.',
      'He reads "a hand and a smile".','Two faces on the same plane.', 'The men face each other, a rope in his fist.','A hidden hand behind her face.'])
    assert.deepEqual(depthIntentFindings({shot:{...shot,why:'',info}}),[],info);
  assert.deepEqual(depthIntentFindings({shot:{...shot,depth:{mode:'shallow',focus:'eyes and hand on the same plane'}}}),[]);
  assert.deepEqual(depthIntentFindings({shot:rack}),[]);
  assert.deepEqual(depthIntentFindings({shot:{...shot,cutRole:'insert'}}),[]);
  for (const pasted of ['He reaches for the latch.','창이 어두워졌다'])
    assert.equal(depthIntentFindings({title:pasted,shot:{...shot,why:'',info:pasted,depth:{mode:'shallow',focus:pasted}}})[0].consequential,false);
});
