// A micro dolly's second composition is cropped from the shot picture: no image model call (server/src/camera-guide.ts).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { deriveCameraGuide, guideCenter, microGuide, withMicroGuides } from '../dist/camera-guide.js';
import { readImageMetadata } from '../dist/image-media.js';

const dirs = [];
after(() => dirs.forEach(dir => rmSync(dir, {recursive:true, force:true})));
function episode() {
  const dir = mkdtempSync(join(tmpdir(), 'camera-guide-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'storyboard/images'), {recursive:true});
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=64x36', '-frames:v', '1', join(dir, 'storyboard/images/s0001.png')]);
  return dir;
}
const move = (technique, scale) => ({pictureBeat:'decide', technique, cue:'She looks up.', target:'Mina', amplitude:'micro', scale});
const board = cameraMove => ({
  STRUCTURE:{scenes:[{no:1, pictureBeats:[{key:'decide'}], frames:{start:'images/s0001.png'}, directionDefaults:{cameraMoves:[cameraMove]}}]},
  SCENES:[{id:'s0001', scene:1, pictureBeat:'decide', referenceImage:'images/s0001.png', visual:{guideFrames:[{triggers:['opening'], picture:'Mina at the desk', path:'images/s0001.png'}]}}],
});

test('a push-in lands on the crop and a pull-back opens on it, at the picture\'s own size', () => {
  const dir = episode(), storyboard = join(dir, 'storyboard');
  const pushed = board(move('camera.dolly-in', 1.1)), pulled = board(move('camera.dolly-out', 0.9));
  const source = readImageMetadata(join(storyboard, 'images/s0001.png'));
  const push = microGuide(storyboard, pushed, pushed.SCENES[0]);
  assert.deepEqual({start:push.start, role:push.guide.role, end:push.end === push.guide.path}, {start:'images/s0001.png', role:'end', end:true});
  const crop = readImageMetadata(join(storyboard, push.guide.path));
  assert.deepEqual([crop.width, crop.height], [source.width, source.height]);
  assert.notEqual(crop.sha256, source.sha256);
  assert.deepEqual([push.guide.source, push.guide.sourceSha256, push.guide.scale, push.guide.center], ['images/s0001.png', source.sha256, 1.1, [0.5, 0.5]]);
  const pull = microGuide(storyboard, pulled, pulled.SCENES[0]);
  assert.deepEqual({end:pull.end, role:pull.guide.role, start:pull.start === pull.guide.path}, {end:'images/s0001.png', role:'start', start:true});
  // The same picture, scale and centre give the same file; nothing is drawn twice.
  assert.equal(microGuide(storyboard, pushed, pushed.SCENES[0]).guide.path, push.guide.path);
  assert.equal(readdirSync(join(storyboard, 'images/camera-guides')).length, new Set([push.guide.path, pull.guide.path]).size);
  // The crop follows the staged place of the move's target, counted from the top-left corner.
  const staged = {...pushed.SCENES[0], visual:{stagingPreview:{contact:{samples:[{subjects:{mina:{xy:[0.25, 0.75], inFrame:true}, guard:{xy:[0.9, 0.5], inFrame:true}}}]}}}};
  assert.deepEqual(guideCenter(staged, move('camera.dolly-in', 1.1)), [0.25, 0.25]);
  staged.visual.stagingPreview.contact.samples[0].subjects.mina.visible = false;
  assert.deepEqual(guideCenter(staged, move('camera.dolly-in', 1.1)), [0.5, 0.5]);
  delete staged.visual.stagingPreview.contact.samples[0].subjects.mina.visible;
  assert.notEqual(deriveCameraGuide(storyboard, staged, move('camera.dolly-in', 1.1), 'images/s0001.png').path, push.guide.path);
  // No micro dolly, or no picture yet: nothing is derived.
  const fullMove = board({pictureBeat:'decide', technique:'camera.dolly-in', cue:'c.', target:'Mina', path:'p.', end:'e.'});
  assert.equal(microGuide(storyboard, fullMove, fullMove.SCENES[0]), undefined);
  assert.equal(microGuide(storyboard, pushed, {...pushed.SCENES[0], referenceImage:'images/missing.png'}), undefined);
  // A scene's first shot with no picture of its own is cropped from the scene opening; a later shot is not.
  const {referenceImage, ...unpictured} = pushed.SCENES[0];
  const opened = {...pushed, SCENES:[unpictured, {...unpictured, id:'s0002'}]};
  assert.equal(microGuide(storyboard, opened, opened.SCENES[0]).start, 'images/s0001.png');
  assert.equal(microGuide(storyboard, opened, opened.SCENES[1]), undefined);
});

test('the planner reads both ends as camera anchors and a pull-back opens on its crop', () => {
  const dir = episode();
  const context = cameraMove => { const value = board(cameraMove); return {board:value, sceneMembers:value.SCENES, shot:value.SCENES[0]}; };
  const pushed = withMicroGuides(context(move('camera.dolly-in', 1.06)), dir);
  const frames = pushed.sceneMembers[0].visual.guideFrames;
  assert.deepEqual(frames.map(frame => [frame.cameraAnchor, frame.derived]), [['start', true], ['end', true]]);
  // Only a one-shot take on an adapter with a last-frame input reads the pair as its first and last frame.
  assert.equal(pushed.sceneMembers[0].visual.frames, undefined);
  assert.deepEqual(withMicroGuides(context(move('camera.dolly-in', 1.06)), dir, true).sceneMembers[0].visual.frames,
    {mode:'first_last', start:'images/s0001.png', end:frames[1].path});
  assert.equal(frames[0].path, 'images/s0001.png');
  assert.ok(existsSync(join(dir, 'storyboard', frames[1].path)));
  assert.equal(pushed.board.SCENES[0].visual.guideFrames[1].path, frames[1].path);
  assert.equal(pushed.board.SCENES[0].referenceImage, 'images/s0001.png');
  const pulled = withMicroGuides(context(move('camera.dolly-out', 0.94)), dir);
  const crop = pulled.sceneMembers[0].visual.guideFrames[0].path;
  assert.deepEqual([pulled.sceneMembers[0].referenceImage, pulled.board.STRUCTURE.scenes[0].frames.start, pulled.sceneMembers[0].visual.guideFrames[1].path],
    [crop, crop, 'images/s0001.png']);
  // A shot that opens on its own frame plan opens on the crop there too, with no ending pinned.
  const framed = context(move('camera.dolly-out', 0.94));
  framed.sceneMembers[0].visual.frames = {mode:'first', start:'images/s0001.png'};
  assert.deepEqual(withMicroGuides(framed, dir).sceneMembers[0].visual.frames, {mode:'first', start:crop});
  // A board with no micro dolly is returned untouched.
  const plain = context({pictureBeat:'decide', technique:'camera.dolly-in', cue:'c.', target:'Mina', path:'p.', end:'e.'});
  assert.equal(withMicroGuides(plain, dir), plain);

  // Asymmetric short-sided framing preserves off-center offset instead of re-centering on crop.
  const dir2 = episode(), sb2 = join(dir2, 'storyboard');
  const baseCard = {
    id: 's0009', scene: 1,
    visual: { stagingPreview: { contact: { samples: [{ subjects: { mina: { xy: [0.22, 0.5], inFrame: true } } }] } } },
  };
  const centeredCrop = deriveCameraGuide(sb2, baseCard, move('camera.dolly-in', 1.1), 'images/s0001.png');
  const shortSidedCard = { ...baseCard, shot: { framing: { balance: 'short_sided', subjectPlacement: { horizontal: 'far-left' } } } };
  const offsetCrop = deriveCameraGuide(sb2, shortSidedCard, move('camera.dolly-in', 1.1), 'images/s0001.png');
  assert.notEqual(offsetCrop.path, centeredCrop.path);
  assert.deepEqual(offsetCrop.center, [0.22, 0.5]);
});

test('an off-center shot.composition preserves its normalized anchor during a micro dolly crop', () => {
  const dir = episode(), storyboard = join(dir, 'storyboard');
  const m = move('camera.dolly-in', 1.1);
  const baseCard = {
    ...board(m).SCENES[0],
    visual: { stagingPreview: { contact: { samples: [{ subjects: { mina: { xy: [0.25, 0.6], inFrame: true } } }] } } }
  };
  const centeredCrop = deriveCameraGuide(storyboard, baseCard, m, 'images/s0001.png');
  const composedCard = {
    ...baseCard,
    shot: {
      composition: {
        mode: 'intentional', subject: 'mina', subjectKind: 'face',
        position: 'far-left', eyeHeight: 0.4, headroom: 'tight',
        lookRoom: 'none', movement: 'stationary', leadRoom: 'none',
        reason: 'Hold her against the left edge'
      }
    }
  };
  const preservedCrop = deriveCameraGuide(storyboard, composedCard, m, 'images/s0001.png');
  assert.notEqual(preservedCrop.path, centeredCrop.path);
  assert.notEqual(preservedCrop.sha256, centeredCrop.sha256);
  // A composition with mode:"none" or position:"center" keeps legacy crop behavior.
  const centerOnly = deriveCameraGuide(storyboard, { ...composedCard, shot: { composition: { ...composedCard.shot.composition, position: 'center' } } }, m, 'images/s0001.png');
  assert.equal(centerOnly.path, centeredCrop.path);
});
