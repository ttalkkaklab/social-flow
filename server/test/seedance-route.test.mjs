import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEEDANCE_MODEL_SPECS } from '../dist/seedance-client.js';
import { priceOf, PRICED_VIDEO_KEYS } from '../dist/usage-ledger.js';
const require = createRequire(import.meta.url);
const { MODELS, PRICED, scenePlan } = require('../../skills/produce/references/seedance-route.js');
const preview = fileURLToPath(new URL('../../skills/autoproduce/references/cost-preview.js', import.meta.url));
const scene = (video = {}, duration = 5) => ({ type: 'cover', duration, visual: { video: { prompt: 'A masked adult turns.', ...video } } });
const action = { modelPurpose: 'complex-motion', modelReason: 'Catch then pass the box', realFaceInput: false };

test('planning model constraints match the server', () => {
  for (const [id, spec] of Object.entries(MODELS)) {
    const api = SEEDANCE_MODEL_SPECS[id];
    assert.deepEqual(spec.duration, [...api.duration]);
    assert.deepEqual(spec.resolutions, [...api.resolutions]);
    assert.equal(spec.images, api.referenceImages ? api.referenceImages[1] : 0);
    assert.equal(spec.videos, api.referenceVideos ? api.referenceVideos.maxClips : 0);
    assert.equal(spec.audio, api.audio);
  }
});

test('an ordinary motion slot plans silent 2.0 once faces are ruled out; invalid escalations fail', () => {
  const plain = { realFaceInput: false };
  const ordinary = scenePlan(scene(plain, 3));
  assert.equal(ordinary.model, 'dreamina-seedance-2-0-260128');
  assert.equal(ordinary.durationSeconds, 4);
  assert.equal(ordinary.generateAudio, false);
  assert.throws(() => scenePlan(scene({}, 3)), /realFaceInput:false/);
  assert.equal(scenePlan(scene(action)).model, 'dreamina-seedance-2-0-260128');
  assert.equal(scenePlan(scene(plain, 4.2)).durationSeconds, 5);
  assert.throws(() => scenePlan(scene(plain, 16)), /at most 15/);
  assert.equal(scenePlan(scene({ ...action, realFaceInput: true })).realFaceInput, true);
  assert.equal(scenePlan(scene({ modelPurpose: 'complex-motion', realFaceInput: false })).model, 'dreamina-seedance-2-0-260128');
  assert.throws(() => scenePlan(scene({ ...action, model: 'dreamina-seedance-2-0-mini-260615' })), /1080p/);
});

test('reference and voice requirements select a compatible tool and model', () => {
  const refs = { modelPurpose: 'reference', modelReason: 'Keep both character panels', realFaceInput: false,
    referenceImagePaths: ['face.png', 'body.png'] };
  assert.equal(scenePlan(scene(refs)).tool, 'seedance_reference');
  assert.equal(scenePlan(scene({ ...refs, referenceImagePaths: Array(10).fill('panel.png') })).model, 'dreamina-seedance-2-5-260628');
  const voice = { ...refs, engine: 'seedance', modelPurpose: 'fixed-voice', referenceAudioPaths: ['voice.wav'] };
  assert.throws(() => scenePlan(scene(voice)), /discard audio/);
  const speaking = scenePlan({ type: 'quote', duration: 6, visual: { clip: voice } });
  assert.equal(speaking.model, 'dreamina-seedance-2-5-260628');
  assert.equal(speaking.generateAudio, true);
  assert.equal(priceOf(speaking.tool, speaking).key, speaking.priceKey);
});

test('forecast reflects model cost and snapshot changes; video budget excludes stills', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sf-routing-'));
  try {
    writeFileSync(join(dir, 'profile.md'), '---\nvideo_budget_usd: 0.40\n---\n');
    const board = join(dir, 'episodes', 'test', 'storyboard');
    mkdirSync(board, { recursive: true });
    const input = join(board, 'scenes.js');
    const run = video => {
      const s = scene(video); s.visual.bgPrompt = 'Source still';
      writeFileSync(input, 'window.SCENES=' + JSON.stringify([s]) + ';');
      const r = spawnSync(process.execPath, [preview, input, '--json'], { encoding: 'utf8' });
      return { code: r.status, data: JSON.parse(r.stdout) };
    };
    const base = run({ realFaceInput: false, model: 'dreamina-seedance-2-0-mini-260615', resolution: '720p' });
    assert.equal(base.code, 0);
    assert.equal(base.data.videoBudget.forecastUsd, 0.38);
    const upgraded = run(action);
    assert.equal(upgraded.code, 1);
    assert.equal(upgraded.data.videoBudget.over, true);
    assert.equal(upgraded.data.videoBudget.forecastUsd, 1.87);
    assert.notEqual(base.data.fingerprint, upgraded.data.fingerprint);
    const row = upgraded.data.forecast.rows.find(r => r.engine === 'seedance');
    assert.equal(row.key, 'seedance.2-0.1080p');
    assert.equal(row.generation.model, 'dreamina-seedance-2-0-260128');
    assert.equal(run({ ...action, model: 'dreamina-seedance-2-5-260628' }).data.videoBudget.forecastUsd, 2.845);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('every routable price key is priced, and an unpriced resolution is refused', () => {
  // scenePlan may only emit a key the ledger can price — an unpriced row would drop out of
  // the forecast and read as headroom. Walk every model × resolution the capability table allows.
  for (const [model, spec] of Object.entries(MODELS)) {
    for (const resolution of spec.resolutions) {
      for (const kind of ['motion', 'broll']) {
        const visual = kind === 'motion'
          ? { video: { prompt: 'A masked adult turns.', engine: 'seedance', model, resolution, realFaceInput: false, modelReason: 'fixture' } }
          : { engine: 'seedance', model, resolution, realFaceInput: false, modelReason: 'fixture' };
        const shot = { type: kind === 'broll' ? 'broll' : 'cover', after: 0, duration: 5, visual };
        let plan = null;
        try { plan = scenePlan(shot); } catch (e) {
          assert.match(e.message, /has no price|cannot supply the audio|does not accept|requires realFaceInput|photoreal faces/,
            `${model} ${resolution} ${kind}: ${e.message}`);
          continue;
        }
        if (plan && plan.engine === 'seedance')
          assert.ok(priceOf(plan.priceKey), `${plan.priceKey} is routable but has no price row`);
      }
    }
  }
});

test('a filmed shot is not a generated slot, but produce\'s output record does not make one', () => {
  // visual.source is the user's own file — nothing to route or bill.
  assert.equal(scenePlan({ type: 'cover', duration: 6, visual: { source: 'recording', clip: 'hook/desk.mp4' } }), null);
  // visual.video.clip is where produce writes the file it just made, so a rebuilt board is
  // still a generated slot — the checkers must not read the record as a supplied file.
  const rebuilt = scenePlan({ type: 'cover', duration: 6, visual: { video: {
    prompt: 'A masked adult turns.', realFaceInput: false, clip: '.work/motion/motion-i0.mp4' } } });
  assert.equal(rebuilt.kind, 'motion');
  assert.equal(rebuilt.priceKey, 'seedance.2-0.1080p');
});

test('the planning price set does not drift from the ledger', () => {
  // Both sides are hand-written lists of the same rows; compare them directly rather than
  // trusting a rejection message, which cannot tell a real gap from a copy that lost a row.
  const seedance = set => [...set].filter(k => k.startsWith('seedance.')).sort();
  assert.deepEqual(seedance(PRICED), seedance(PRICED_VIDEO_KEYS));
});

test('the astra lane routes to our LTX box, takes no Seedance field, and an unknown name is still refused', () => {
  // Our own LTX-2.5 box is opt-in per shot (video-model-selection §ASTRA). It travels the same
  // road as `host`: same source and prompt as Veo, none of the Seedance planning fields.
  const astra = scene({ engine: 'astra' });
  assert.deepEqual(scenePlan(astra), { kind: 'motion', engine: 'astra' });
  // A board that asks for the box by its model name instead of its lane name is still refused —
  // the lane is `astra`, and `ltx` would silently plan nothing.
  assert.throws(() => scenePlan(scene({ engine: 'ltx' })), /unknown video engine: ltx/);
  // Seedance-only planning fields do not apply to this lane.
  assert.throws(() => scenePlan(scene({ engine: 'astra', model: 'dreamina-seedance-2-0-260128' })),
    /only applies to Seedance/);
  assert.throws(() => scenePlan(scene({ engine: 'astra', modelPurpose: 'reference' })),
    /only applies to Seedance/);
});

test('a local preview never supplies Video 1 or changes the video price', () => {
  const previz = { renderer: 'blender', clip: 'previz/s4.mp4', firstFrame: 'previz/s4-f0001.png', handoff:'reference_video', seconds: 5 };
  const video = { engine:'seedance', modelPurpose:'previz', realFaceInput:false, prompt:'Follow the porter.' };
  const plan = extra => scenePlan({type:'cover',duration:5,visual:{bg:'images/scene-4.png',video:{...video,...extra}}});
  assert.deepEqual(plan({previz}),plan({}));
  assert.throws(()=>plan({previz,referenceVideoPaths:[previz.clip]}),/previz_local_only/);
  const {assertGenerationMedia}=require('../../skills/_shared/video-selection.js');
  const board={SB_DOC:{stagingAnimatics:{1:{parts:[{clip:'review.mp4',sha256:'partHash'}]}}}};
  assert.throws(()=>assertGenerationMedia(board,'/board',{video:'/board/review.mp4'}),/previz_local_only/);
  assert.throws(()=>assertGenerationMedia(board,'/board',{}, {'/board/copy.mp4':'partHash'}),/previz_local_only/);
  assert.throws(()=>assertGenerationMedia(board,'/board',{prompt:'Use Video 1, a 3D clay-model previz.'}),/previz_local_only/);
  assert.doesNotThrow(()=>assertGenerationMedia(board,'/board',{sourceVideoPath:'footage/animatic-interview.mp4'}));
  assert.equal(plan({previz}).tool,'seedance_img2video');
  const stills=plan({previz,referenceImagePaths:['characters/porter/body.png']});
  assert.equal(stills.tool,'seedance_reference');
  assert.equal(stills.referenceVideoPaths,undefined);
  assert.equal(stills.priceKey,'seedance.2-0.1080p');
  assert.equal(stills.billedSeconds,undefined);
  const footage=plan({previz,referenceVideoPaths:['footage/walk.mp4']});
  assert.deepEqual(footage.referenceVideoPaths,['footage/walk.mp4']);
  assert.equal(footage.priceKey,'seedance.2-0-video.1080p');
});

test('the episode cost comparison prices hosted LTX and Veo from the saved selection and shot overrides', () => {
  const { quote } = require('../../skills/autoproduce/references/production-cost.js');
  const veo = { engine: 'veo', model: 'veo-3.1-fast-generate-001', resolution: '720p', operation: 'image' };
  const ltx = { engine: 'ltx-api', model: 'ltx-2-5-pro', resolution: '1920x1080', operation: 'image' };
  const win = { PRODUCTION: { mode: 'full_video', modelSettings: { models: { video: veo },
    overrides: [{ scope: 'shot', shotId: 'b', request: 'Use LTX for this cut', video: ltx }] } },
    SCENES: ['a', 'b'].map(id => ({ id, type: 'points', duration: 5, visual: { video: { prompt: 'A boat drifts. Audio: silent.' } } })) };
  const { rows } = quote(win).options.full_video;
  assert.deepEqual(rows.map(r => [r.key, r.seconds]), [['veo.vertex.fast.720p.silent', 6], ['ltx-api.ltx-2-5-pro.1080p', 6]]);
  for (const row of rows) assert.equal(priceOf(row.generation.tool, row.generation).key, row.key);
  assert.equal(quote(win).options.video_50.rows[0].key, rows[0].key);
});

test('saved Flash forecasts editing with its video rate, adaptive duration and input budget', () => {
  const model = 'dreamina-seedance-2-5-flash-261115';
  const production = { modelSettings: { models: { video: { engine: 'seedance', model, resolution: '720p' } } } };
  const card = scene({ referenceVideoUrls: ['https://example.org/clip.mp4'], omniReferenceTaskType: 'edit' });
  const edit = scenePlan(card, production);
  assert.equal(edit.tool, 'seedance_reference');
  assert.equal(edit.priceKey, 'seedance.2-5-flash-video.720p');
  assert.equal(edit.durationSeconds, -1);
  assert.equal(edit.billedSeconds, 60);
  assert.deepEqual(edit.referenceVideoUrls, card.visual.video.referenceVideoUrls);
  delete card.visual.video.referenceVideoUrls;
  assert.throws(() => scenePlan(card, production), /require a video/);
  delete card.visual.video.omniReferenceTaskType;
  card.narration = [{ tts: 'Come in.', delivery: 'off_screen' }];
  const spoken = scenePlan(card, production);
  assert.equal(spoken.tool, 'seedance_reference');
  assert.equal(spoken.generateAudio, true);
});

test('original task references forecast the video-input tier on direct and cast-bound boards', () => {
  const model = 'dreamina-seedance-2-5-flash-261115';
  for (const task of ['edit', 'extend', undefined]) {
    const settings = {model, resolution:'720p', realFaceInput:true, omniReferenceTaskType:task};
    for (const actor of [false, true]) {
      const shot = scene(actor ? settings : {...settings, referenceVideoTaskIds:['cgt-original']});
      shot.visual.frames = {mode:'reference'};
      shot.visual.references = [];
      if (actor) shot.visual.characterInputs = [{character:'hero', bodyView:'front', faceTaskId:'cgt-original'}];
      const plan = scenePlan(shot, {modelSettings:{models:{video:{engine:'seedance',model,resolution:'720p'}}}});
      assert.deepEqual(plan.referenceVideoTaskIds, ['cgt-original']);
      assert.equal(plan.tool, 'seedance_reference');
      assert.equal(plan.priceKey, 'seedance.2-5-flash-video.720p');
      assert.equal(plan.billedSeconds, (task === 'edit' ? 30 : 5) + 30);
    }
  }
});

test('the production forecast follows the saved local Desktop selection and zero API rate', () => {
  const { quote } = require('../../skills/autoproduce/references/production-cost.js');
  const video = { engine: 'ltx-desktop-local', model: 'ltx-2.5-fast', resolution: '270p' };
  const board = {
    PRODUCTION: { mode: 'full_video', modelSettings: { models: { video } } },
    SCENES: [{ id: 'a', type: 'points', duration: 2, visual: { video: { prompt: 'A boat drifts.' } } }],
  };
  const forecast = quote(board);
  const [row] = forecast.options.full_video.rows;
  assert.equal(forecast.videoProvider, video.engine);
  assert.deepEqual([row.generation.tool, row.key, row.usd], ['ltx_desktop_text2video', 'video.ltx-desktop-local', 0]);
});
