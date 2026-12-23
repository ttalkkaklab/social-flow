import test from 'node:test';
import assert from 'node:assert/strict';
import { applyIntentSize, depthIntentFindings, directingFromIntent, emotionShiftAdvice, insertDetailAdvice, sizeFromIntent, sizeIntentFindings } from '../dist/shot-size.js';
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
