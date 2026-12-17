import test from 'node:test';
import assert from 'node:assert/strict';
import {applyIntentSize, sizeAdvice, sizeFromIntent} from '../dist/shot-size.js';

test('the visible cue determines which part of the same emotion needs the frame', () => {
  for (const [feel,info,expected] of [
    ['슬픔','빈자리','ws'], ['슬픔','눈물','cu'],
    ['Awe','The landscape dwarfs her.','els'], ['Joy','Both feet leave the floor.','fs'],
    ['Anger','He steps forward.','mfs'], ['Trust','They look at each other.','ms'],
    ['Relief','Her shoulders drop.','mcu'], ['Tension','The second hand stops.','ecu'],
    ['Fear','Her face and the corridor.',undefined], ['Fear','The face remains hidden.',undefined],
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
  const advice=sizeAdvice({shot:pinned,visual:{guideFrames:marks}});
  assert.match(advice.join(' '),/subject movement/);
});
