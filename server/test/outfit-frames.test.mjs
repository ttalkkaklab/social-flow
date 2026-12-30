import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { evaluateBoardProportionGate, manageCharacterProportion, planProportionCorrection } from '../dist/character-proportion.js';
import { clipResolver, compareOutfit, outfitCorrection } from '../dist/outfit-frames.js';
import { manageCharacter } from '../dist/character-manage.js';
import { readVideoProduction } from '../dist/video-review.js';
import { shotImageRequest } from '../dist/storyboard.js';
import { reviewedFixture, setupProject } from './workflow-fixture.mjs';
import { offline } from './fixtures/asset-research.mjs';
const require = createRequire(import.meta.url);
const locations = require('../../skills/storyboard/references/location-assets.js');
const modelSettings = require('../../skills/_shared/model-settings.js');

const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const paint = (file, color, extra = []) => {
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=c=${color}:s=360x640:r=10:d=1`, ...extra, file], { stdio: 'pipe' });
  return file;
};
const still = (file, color) => paint(file, color, ['-frames:v', '1']);

/** Two people in two shots. The first shot has a chosen clip; the second is the picture to make. */
function episodeFixture(t, { fitting = false, folder = '' } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'sf-outfit-')), root = join(base, folder.normalize('NFC'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  // macOS keeps the decomposed name on disk while the saved paths use the composed one.
  mkdirSync(join(base, folder.normalize('NFD')), { recursive: true });
  mkdirSync(root, { recursive: true });
  setupProject(root);
  const channelDir = join(root, 'data', 'ch'), episodeDir = join(channelDir, 'episodes', 'ep'), boardDir = join(episodeDir, 'storyboard');
  mkdirSync(join(boardDir, 'images'), { recursive: true });
  mkdirSync(join(boardDir, 'videos'));
  writeFileSync(join(channelDir, 'profile.md'), '# Test Channel\n');
  modelSettings.snapshotSettings(root, episodeDir);
  offline(boardDir);
  const panels = Object.fromEntries(['lead', 'guest'].map((id, n) => {
    const folder = join(channelDir, 'assets', 'characters', id);
    manageCharacter({ identityPath: join(folder, 'identity.md'), name: id, gender: 'female', species: 'human', age: 'late 20s', role: 'protagonist', summary: 'Recurring character', heightCm: 170,
      fields: { physical: { build: 'lean build', proportions: '7.5 heads tall', appearance: 'short dark hair', outfit: `${id} registered raincoat` } } });
    const rows = Object.fromEntries(['face', 'front', 'side', 'back'].map((view, i) => {
      const file = still(join(folder, `${id}-${view}-v1.png`), `0x${n + 3}0${i + 2}040`);
      return [view, { file: `${id}-${view}-v1.png`, purpose: 'character_reference', view, ...(fitting && view !== 'face' ? { wardrobe: 'fitting' } : {}), sha256: sha(file), framing: { status: 'not_reviewed' } }];
    }));
    writeFileSync(join(folder, 'panels.json'), JSON.stringify({ schemaVersion: 1, panels: rows }));
    return [id, Object.fromEntries(Object.entries(rows).map(([view, row]) => [view, `../../../assets/characters/${id}/${row.file}`]))];
  }));
  still(join(boardDir, 'images', 'room.png'), '0xaaaaaa');
  still(join(boardDir, 'images', 'second.png'), '0x777777');
  paint(join(boardDir, 'videos', 'take-1.mp4'), '0x336699');
  paint(join(boardDir, 'videos', 'take-2.mp4'), '0x993333');
  const shot = (id, extra) => ({ id, scene: 1, type: 'dialogue', duration: 4, summary: 'They talk.',
    shot: { size: 'ms', angle: 'eye', render: { mode: 'generated_video' }, cameraWork: { technique: 'camera.static', reason: 'Hold' }, videoDesign: { before: 'They stand.', action: 'They nod.', after: 'They hold.' } },
    visual: { character: ['lead', 'guest'], locationId: 'room', frames: { mode: 'reference' } }, narration: [], ...extra });
  const board = {
    FORMAT: 'shorts-9x16', STORY: { version: 'story-v2', language: 'en' },
    STRUCTURE: { sequences: [{ id: 'q1', title: 'Q', scenes: [1] }], scenes: [{ no: 1, title: 'Room', summary: 'They talk.', shots: ['s0001', 's0002'], render: { mode: 'generated_video' } }] },
    SB_DOC: { characters: ['lead', 'guest'].map(id => ({ id, name: id, panels: panels[id] })), locations: [{ id: 'room', name: 'Room', imageUrl: 'images/room.png', panels: { front: 'images/room.png' } }], props: [],
      shotReviewClips: { s0001: ['Take', 'videos/take-1.mp4'] } },
    SCENES: [shot('s0001'), shot('s0002')],
  };
  const save = () => { writeFileSync(join(boardDir, 'scenes.js'), Object.entries(board).map(([key, value]) => `window.${key} = ${JSON.stringify(value, null, 2)};`).join('\n')); };
  save();
  return { root, channelDir, episodeDir, boardDir, board, save };
}

const shows = { neckline: 'round collar', straps_or_sleeves: 'long loose sleeves', layers: 'knitted top under an open cardigan', waist: 'loose at the waist' };
const approve = (episodeDir, extra = {}) => {
  const args = { action: 'approve_outfit_frame', episodeDir, shotId: 's0001', characterId: 'lead', atSeconds: 0.5, viewpoint: 'front', framing: 'upper_body', posture: 'standing_upright', shows, through: 's0002', ...extra };
  const first = manageCharacterProportion(args);
  return manageCharacterProportion({ ...args, frameSha256: first.candidate.sha256, approvedBy: 'director' }).frame;
};
const rows = (changes = {}) => Object.keys(shows).map(aspect => ({ aspect, state: changes[aspect] ?? 'match', observed: 'as described' }));
const observe = (changes = {}, view = {}) => ({ characterId: 'lead', framing: 'upper_body', viewpoint: 'front', posture: 'standing_upright', confidence: 0.9, outfitObservations: rows(changes), ...view });

test('an outfit frame comes from the selected clip and expires with it', t => {
  t.mock.method(locations, 'requireStoryboardPreviz', () => {});
  const { episodeDir, boardDir, board, save } = episodeFixture(t);
  reviewedFixture(episodeDir);
  const args = { action: 'approve_outfit_frame', episodeDir, shotId: 's0001', characterId: 'lead', atSeconds: 0.5, viewpoint: 'front', framing: 'upper_body', posture: 'standing_upright', shows };
  assert.throws(() => manageCharacterProportion(args), /outfit_scope_required/);
  assert.throws(() => manageCharacterProportion({ ...args, shotId: 's0002', through: 's0002' }), /outfit_clip_required/);
  assert.throws(() => manageCharacterProportion({ ...args, through: 's0002', atSeconds: 9 }), /outfit_frame_outside_clip/);
  assert.throws(() => manageCharacterProportion({ ...args, through: 's0002', shows: { neckline: '34 cm wide' } }), /outfit_measurement_refused/);
  const pending = manageCharacterProportion({ ...args, through: 's0002' });
  assert.equal(pending.status, 'needs_review');
  copyFileSync(join(boardDir, 'images', 'second.png'), pending.candidate.file);
  const replaced = createHash('sha256').update(readFileSync(pending.candidate.file)).digest('hex');
  assert.throws(() => manageCharacterProportion({ ...args, through: 's0002', approvedBy: 'director', frameSha256: replaced }), /outfit_frame_changed/);
  assert.equal(manageCharacterProportion({ ...args, through: 's0002' }).candidate.sha256, pending.candidate.sha256);
  const listed = () => manageCharacterProportion({ action: 'outfit_frames', episodeDir, shotId: 's0002' });
  assert.deepEqual(listed().missing, ['lead', 'guest']);

  const frame = approve(episodeDir);
  const plan = listed();
  assert.deepEqual(plan.missing, ['guest']);
  assert.deepEqual(plan.attachments.filter(row => row.role === 'wardrobe').map(row => row.characterId), ['lead']);
  assert.ok(plan.attachments.some(row => row.role === 'identity' && row.characterId === 'lead'));

  board.SB_DOC.shotReviewClips.s0001[1] = 'videos/take-2.mp4';
  save();
  assert.deepEqual(listed().stale[0].stale[0].reasons, ['selected_clip_changed']);
  assert.throws(() => shotImageRequest({ path: join(boardDir, 'scenes.js'), id: 's0002', frame: 'start', prompt: 'They stand.' }), /outfit_frame_stale/);
  board.SB_DOC.shotReviewClips.s0001[1] = 'videos/take-1.mp4';
  board.SCENES[1].visual.worn = { lead: 'evening-coat' };
  save();
  assert.deepEqual(listed().missing, ['lead', 'guest'], 'a new outfit is not covered by the old frame');
  delete board.SCENES[1].visual.worn;
  save();
  manageCharacterProportion({ action: 'retire_outfit_frame', episodeDir, frameId: frame.id, rationale: 'Wrong moment of the take' });
  assert.deepEqual(listed().missing, ['lead', 'guest']);
});

test('visible clothing drift fails in any posture, and unclear parts go to a person', () => {
  const frame = { characterId: 'lead', file: 'f.png', sha256: 'a', id: 'f', viewpoint: 'front', posture: 'standing_upright', shows };
  const view = { viewpoint: 'front', posture: 'standing_upright', perspective: 'normal', occlusions: [] };
  const result = (changes, over = {}) => compareOutfit(frame, rows(changes), { ...view, ...over });
  assert.deepEqual(result({}).mismatches.concat(result({}).manual), []);
  assert.deepEqual(result({ neckline: 'mismatch' }, { posture: 'seated' }).mismatches, ['neckline']);
  assert.deepEqual(result({}, { posture: 'seated' }).manual, ['outfit_other_pose:waist']);
  assert.deepEqual(result({ waist: 'mismatch' }, { posture: 'seated' }).mismatches, [], 'a seated waist cannot be failed against a standing one');
  assert.deepEqual(result({}, { occlusions: ['shoulders'] }).manual, ['outfit_occluded:straps_or_sleeves']);
  assert.deepEqual(result({ neckline: 'not_visible' }).manual, ['outfit_hidden:neckline']);
  const mixed = result({ neckline: 'mismatch', waist: 'mismatch' }, { posture: 'seated' });
  assert.doesNotMatch(outfitCorrection(frame, mixed, 'Image 2'), /waist \(now/);
  const behind = result({ neckline: 'mismatch', layers: 'mismatch' }, { viewpoint: 'back' });
  assert.deepEqual(behind.mismatches, ['layers'], 'an added garment shows from any side');
  assert.ok(behind.manual.includes('outfit_other_view:neckline'));
  assert.throws(() => compareOutfit(frame, rows().filter(row => row.aspect !== 'layers'), view), /outfit_comparison_required.*missing layers/);
});

test('the gate holds an unreviewed or stale picture, and a direct download needs its attachments', t => {
  const { channelDir, episodeDir, boardDir, board, save } = episodeFixture(t);
  board.SCENES[1].referenceImage = 'images/second.png';
  save();
  const picture = join(boardDir, 'images', 'second.png');
  const gate = () => evaluateBoardProportionGate(episodeDir, board, ['s0002']);
  const review = (extra = {}, character = observe()) => manageCharacterProportion({ action: 'review', channelDir, episodeDir, imagePath: picture, target: { shotId: 's0002' }, supersedePriorReview: true, characters: [character], ...extra });
  assert.equal(gate().status, 'ready', 'no frame, no new duty');
  const old = manageCharacterProportion({ action: 'review', channelDir, episodeDir, imagePath: picture, target: { shotId: 's0002' }, characters: [{ ...observe(), outfitObservations: undefined }] });
  assert.equal(old.receipt.characters[0].outfitComparison, undefined);

  const frame = approve(episodeDir), framePath = join(boardDir, frame.file);
  assert.equal(gate().issues[0].code, 'proportion_review_stale', 'a review made before the frame does not cover the clothing');
  assert.throws(() => review({}, { ...observe(), outfitObservations: undefined }), /outfit_comparison_required/);

  board.SCENES[1].referenceImage = frame.file;
  assert.notEqual(gate().status, 'ready', 'a wardrobe reference used as the start picture needs its own review');
  board.SCENES[1].referenceImage = 'images/second.png';
  const drift = review({}, observe({ neckline: 'mismatch' }, { posture: 'seated' }));
  assert.equal(drift.receipt.verdict, 'fail');
  assert.equal(gate().issues[0].code, 'proportion_out_of_spec');

  const manual = (extra) => review({ source: 'google_flow', ...extra }).receipt.characters[0].reasons;
  assert.ok(manual({}).includes('outfit_attachments_unreported'));
  assert.ok(manual({ attachments: [{ file: 'storyboard/images/room.png', role: 'place' }] }).includes('outfit_frame_not_attached'));
  assert.ok(!manual({ attachments: [{ file: framePath, role: 'wardrobe', characterId: 'lead' }] }).some(reason => reason.startsWith('outfit_')));
  assert.throws(() => manual({ attachments: [{ file: framePath, role: 'wardrobe' }] }), /attachment_owner_required/);

  copyFileSync(join(boardDir, 'videos', 'take-2.mp4'), join(boardDir, 'videos', 'take-1.mp4'));
  assert.equal(gate().issues[0].code, 'proportion_review_stale', 'the clip behind the frame changed');
});

test('a correction names only the drift and keeps everyone else', t => {
  const { channelDir, episodeDir, boardDir } = episodeFixture(t);
  const frame = approve(episodeDir), picture = join(boardDir, 'images', 'second.png');
  manageCharacterProportion({ action: 'review', channelDir, episodeDir, imagePath: picture, target: { shotId: 's0002' },
    characters: [observe({ neckline: 'mismatch' }), { characterId: 'guest', framing: 'upper_body', viewpoint: 'front', confidence: 0.9 }] });
  const plan = planProportionCorrection({ action: 'plan_correction', channelDir, episodeDir, imagePath: picture, characterIds: ['lead'] });
  const text = JSON.stringify(plan);
  assert.ok(text.includes(frame.file));
  assert.match(text, /change only neckline \(now: as described; restore: round collar\)/);
  assert.match(text, /Leave guest exactly as they are/);
  assert.doesNotMatch(text, /long loose sleeves \(now/);

  // A person without a frame can still be failed for a garment the shot does not call for, and never confirmed.
  const guest = state => ({ characterId: 'guest', framing: 'upper_body', viewpoint: 'front', confidence: 0.9, outfitObservations: [{ aspect: 'layers', state, observed: 'a coat over the shirt' }] });
  const review = state => manageCharacterProportion({ action: 'review', channelDir, episodeDir, imagePath: picture, target: { shotId: 's0002' }, supersedePriorReview: true, characters: [observe(), guest(state)] });
  assert.throws(() => review('match'), /outfit_frame_missing/);
  assert.equal(review('mismatch').receipt.verdict, 'fail');
  assert.throws(() => planProportionCorrection({ action: 'plan_correction', channelDir, episodeDir, imagePath: picture, characterIds: ['guest'] }), /outfit_frame_missing/);
});

test('shot_image takes clothing from the frame and only the build from that person\'s sheet', t => {
  t.mock.method(locations, 'requireStoryboardPreviz', () => {});
  for (const [fitting, sheetClothes] of [[false, "'s body and outfit"], [true, ' registered raincoat']]) {
    const { episodeDir, boardDir } = episodeFixture(t, { fitting });
    reviewedFixture(episodeDir);
    const request = () => shotImageRequest({ path: join(boardDir, 'scenes.js'), id: 's0002', frame: 'start', prompt: 'They stand in the room.' });
    const before = request();
    assert.ok(before.prompt.includes('lead' + sheetClothes));
    assert.equal(before.outfitFrames, undefined);
    const frame = approve(episodeDir), after = request();
    assert.deepEqual(after.outfitFrames.map(row => row.id), [frame.id]);
    const at = after.inputs.map(file => realpathSync(file)).indexOf(realpathSync(join(boardDir, frame.file)));
    assert.ok(at >= 0);
    assert.match(after.prompt, new RegExp(`Image ${at + 1} decides lead's clothing`));
    assert.ok(!after.prompt.includes('lead' + sheetClothes), after.prompt);
    assert.ok(after.prompt.includes('guest' + sheetClothes));
    assert.ok(JSON.stringify(after).includes('outfit_frame_missing: guest'));
    assert.notEqual(after.sourceBasis, before.sourceBasis);
  }
});

test('shot_image edits the reviewed drift and refuses an unreviewed one', t => {
  t.mock.method(locations, 'requireStoryboardPreviz', () => {});
  const { channelDir, episodeDir, boardDir, board, save } = episodeFixture(t);
  board.SCENES[1].referenceImage = 'images/second.png';
  board.SCENES[1].visual.frames.start = 'images/second.png';
  save();
  reviewedFixture(episodeDir);
  const frame = approve(episodeDir), picture = join(boardDir, 'images', 'second.png');
  const edit = (extra = {}) => shotImageRequest({ path: join(boardDir, 'scenes.js'), id: 's0002', frame: 'start', editExisting: true, fixOutfit: true, ...extra });
  assert.throws(() => edit(), /image_outfit_scope/);
  manageCharacterProportion({ action: 'review', channelDir, episodeDir, imagePath: picture, target: { shotId: 's0002' }, characters: [observe({ neckline: 'mismatch' })] });
  assert.throws(() => edit({ reframe: true }), /image_outfit_scope/);
  const request = edit();
  assert.ok(request.inputs.map(file => realpathSync(file)).includes(realpathSync(join(boardDir, frame.file))));
  assert.match(request.prompt, /For lead, change only neckline/);
  assert.match(request.edit.prompt, /lead: neckline \(now: /); // the saved history says who and what, not only the default sentence
  assert.match(request.prompt, /Leave guest exactly as they are/);
  assert.deepEqual(request.outfitFrames.map(row => row.id), [frame.id]);
  manageCharacterProportion({ action: 'review', channelDir, episodeDir, imagePath: picture, target: { shotId: 's0002' }, supersedePriorReview: true, characters: [observe()] });
  assert.throws(() => edit({ outfitCharacters: ['lead'] }), /no confirmed clothing mismatch/);
});

test('a pinned take beats the review clip, and an unverified pin gives no clip', t => {
  const { episodeDir, board, save } = episodeFixture(t, { folder: '이세계 미니맵' });
  const real = realpathSync(episodeDir), store = join(episodeDir, '.work', 'video-routing'), clip = join(real, 'storyboard', 'videos', 'take-2.mp4'), id = 'a'.repeat(64);
  mkdirSync(join(store, 'plans'), { recursive: true });
  const json = (file, value) => writeFileSync(file, JSON.stringify(value));
  board.STORY.shotVideoVersion = 1;
  save();
  json(clip + '.astra-genai.json', { model: 'minimax-h3', baseUrl: 'https://example.invalid', status: 'completed', videoPath: clip, sha256: sha(clip), h3Stage: 0, jobId: 'job', operation: 'scene' });
  json(join(store, 'plans', id + '.json'), { id, episode: real, requestId: 'r', sceneNo: 1, part: 's0001', shotId: 's0001', shotIds: ['s0001'], selection: { engine: 'astra-genai', model: 'minimax-h3', operation: 'reference' }, tool: 'astra_genai_scene',
    args: { model: 'minimax-h3', prompt: 'x', outputPath: join(real, 'storyboard', 'videos'), filename: 'take-2.mp4' }, inputs: {} });
  const pin = { selectionKind: 'user', planId: id, requestId: 'r', generationId: 'job', sceneNo: 1, part: 's0001', shotIds: ['s0001'], clip: 'videos/take-2.mp4', sha256: sha(clip) };
  const state = selected => json(join(store, 'state.json'), { version: 1, jobs: { r: { planId: id, requestId: 'r', providerId: 'job', status: 'completed', output: { videoPath: clip } } }, selectedTakes: { '1-s0001': selected } });
  state(pin);
  const found = clipResolver(episodeDir, board)('s0001');
  assert.deepEqual([found?.path, found?.sha256], [clip, sha(clip)]);
  // character_proportion passes the name on disk, which is not the spelling the plan stored.
  assert.equal(clipResolver(realpathSync.native(episodeDir), board)('s0001')?.sha256, sha(clip));
  state({ ...pin, generationId: 'another' });
  assert.equal(clipResolver(episodeDir, board)('s0001'), undefined);
  const { selectedPartVideos } = readVideoProduction(real);
  assert.equal(selectedPartVideos['1-s0001'].status, 'unverified');
});

test('an image model with too little room keeps the frame or refuses, and never drops it silently', t => {
  t.mock.method(locations, 'requireStoryboardPreviz', () => {});
  const { root, episodeDir, boardDir } = episodeFixture(t);
  reviewedFixture(episodeDir);
  approve(episodeDir);
  const settings = modelSettings.readSettings(root);
  modelSettings.saveSettings(root, { ...settings.config.models, image: { engine: 'mlx', model: 'flux.2-klein-9b' } }, { expectedRevision: settings.revision, request: 'Fixture: four reference slots' });
  rmSync(join(episodeDir, '.work', 'model-settings.json'));
  modelSettings.snapshotSettings(root, episodeDir);
  assert.throws(() => shotImageRequest({ path: join(boardDir, 'scenes.js'), id: 's0002', frame: 'start', prompt: 'They stand.' }), /image_references_unsupported: .*takes 4/);
});
