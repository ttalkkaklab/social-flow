import test from 'node:test';
import assert from 'node:assert/strict';
import {applyIntentSize, directingFromIntent, emotionShiftAdvice, insertDetailAdvice, sizeAdvice, sizeFromIntent} from '../dist/shot-size.js';
import {compareShotDirection, effectiveShotDirection} from '../dist/viewer-intent.js';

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
    assert.ok(hint?.angleHint && hint?.moveHint && hint?.depthHint);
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
});
