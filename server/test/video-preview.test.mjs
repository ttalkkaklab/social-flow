import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { manageVideoPreview, requirePreVideoPreviewDecision, skipVideoPreview } from '../dist/video-preview.js';

const require = createRequire(import.meta.url);
const { reviewMovies } = require('../../skills/_shared/video-selection.js');

let chrome;
try { chrome = require('../../skills/storyboard/references/location-guide.js').chrome(); } catch { /* real render test needs Chrome */ }

const PNG_A = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8L8AAAAASUVORK5CYII=', 'base64');
const PNG_B = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

function makeEpisode(t, boardOverride) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sf-video-preview-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const episode = path.join(root, 'data', 'ch', 'episodes', 'ep1');
  const sbDir = path.join(episode, 'storyboard');
  const imgDir = path.join(sbDir, 'images');
  fs.mkdirSync(imgDir, { recursive: true });
  fs.writeFileSync(path.join(imgDir, 's0001.png'), PNG_A);
  fs.writeFileSync(path.join(imgDir, 's0002.png'), PNG_B);

  const board = boardOverride ?? {
    FORMAT: 'shorts-9x16',
    STORY: { language: 'vi', shotVideoVersion: 2 },
    SB_DOC: { characters: [{ id: 'bo', name: 'Bơ' }] },
    STRUCTURE: { scenes: [{ no: 1 }, { no: 2 }] },
    SCENES: [
      {
        id: 's0001',
        scene: 1,
        duration: 1.5,
        summary: 'Bơ bước vào.',
        referenceImage: 'images/s0001.png',
        narration: [],
      },
      {
        id: 's0002',
        scene: 2,
        duration: 1.5,
        referenceImage: 'images/s0002.png',
        narration: [{ id: 'l1', speaker: 'bo', delivery: 'on_screen', tts: 'Chị cười hả?', spokenSeconds: 1 }],
      },
    ],
  };

  const writeBoard = (next = board) => {
    fs.writeFileSync(
      path.join(sbDir, 'scenes.js'),
      Object.entries(next).map(([k, v]) => `window.${k} = ${JSON.stringify(v)};`).join('\n') + '\n',
    );
  };
  writeBoard();
  return { root, episode, sbDir, imgDir, board, writeBoard };
}

let stubCounter = 0;
const stubRenderer = async ({ destPath, width, height, language, captionPlan }) => {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, `fake-mp4-bytes-${++stubCounter}-${captionPlan.cues.length}`);
  return {
    width,
    height: height + 200,
    language: captionPlan.language ?? language ?? 'vi',
    bundleLanguage: captionPlan.bundleLanguage ?? null,
    lines: captionPlan.lines,
    untranslated: captionPlan.untranslated,
    unresolved: captionPlan.unresolved ?? [],
    tight: captionPlan.tight,
    dropped: captionPlan.dropped ?? [],
  };
};

function writeKoLocalization(sbDir, overrides = {}) {
  const entries = {
    'Bơ bước vào.': '버가 들어온다.',
    'Bơ': '버',
    'Chị cười hả?': '누나 웃었어요?',
    ...overrides,
  };
  fs.writeFileSync(
    path.join(sbDir, 'review-localization.json'),
    JSON.stringify({
      version: 1,
      sourceLanguage: 'vi',
      languages: ['vi', 'ko'],
      entries: Object.entries(entries).map(([source, ko]) => ({ source, translations: { ko } })),
    }),
  );
}

test('status starts in decision_required and skip unblocks video generation immediately', async t => {
  const { episode } = makeEpisode(t);
  const initial = await manageVideoPreview({ episode, action: 'status' });
  assert.equal(initial.status, 'decision_required');
  assert.equal(initial.readyForVideo, false);
  assert.equal(initial.promptHitl, true);
  assert.deepEqual(initial.availableShots, ['s0001', 's0002']);
  assert.deepEqual(initial.missingShotImages, []);
  assert.throws(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1), /video_preview_decision_required/);

  const skipped = await manageVideoPreview({ episode, action: 'skip', request: 'Proceed directly to video generation' });
  assert.equal(skipped.status, 'skipped');
  assert.equal(skipped.readyForVideo, true);
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1));
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(episode, ['s0002'], 2));
});

test('post-approval edits and newly added shots invalidate approval for affected shots while keeping unchanged shots approved (P0-1)', async t => {
  const { episode, sbDir, imgDir, board, writeBoard } = makeEpisode(t);
  writeKoLocalization(sbDir);
  const rendered = await manageVideoPreview({ episode, action: 'render', subtitleLanguage: 'ko' }, { renderSubtitled: stubRenderer });
  assert.equal(rendered.status, 'awaiting_approval');
  await manageVideoPreview({
    episode,
    action: 'approve',
    reviewId: rendered.reviewId,
    previewSha256: rendered.preview.sha256,
    request: 'Approved whole episode preview',
  });
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1));
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(episode, ['s0002'], 2));

  // Mutate s0001 opening image after approval -> s0001 is invalidated, unchanged s0002 stays approved.
  fs.writeFileSync(path.join(imgDir, 's0001.png'), PNG_B);
  assert.throws(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1), /video_preview_decision_required/);
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(episode, ['s0002'], 2));
  const st1 = await manageVideoPreview({ episode, action: 'status', sceneNo: 1, subtitleLanguage: 'ko' });
  assert.equal(st1.status, 'decision_required');
  assert.equal(st1.shots[0].reason, 'approved_inputs_changed');

  // Mutate s0002 dialogue after approval -> s0002 is also invalidated.
  board.SCENES[1].narration[0].tts = 'Chị khóc hả?';
  writeBoard();
  assert.throws(() => requirePreVideoPreviewDecision(episode, ['s0002'], 2), /video_preview_decision_required/);

  // Re-render and approve scene 1, then add a new shot s0003 to scene 1 -> s0003 requires its own decision.
  const s1Render = await manageVideoPreview({ episode, action: 'render', sceneNo: 1, subtitleLanguage: 'ko' }, { renderSubtitled: stubRenderer });
  await manageVideoPreview({ episode, action: 'approve', reviewId: s1Render.reviewId, sceneNo: 1, request: 'Scene 1 approved' });
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1));

  fs.writeFileSync(path.join(imgDir, 's0003.png'), PNG_A);
  board.SCENES.splice(1, 0, { id: 's0003', scene: 1, duration: 1.5, referenceImage: 'images/s0003.png', narration: [] });
  writeBoard();
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1));
  assert.throws(() => requirePreVideoPreviewDecision(episode, ['s0003'], 1), /video_preview_decision_required/);
  assert.throws(() => requirePreVideoPreviewDecision(episode, undefined, 1), /video_preview_decision_required/);
});

test('scoped reviews and unrelated skips stay isolated and mismatched approval scope is refused (P0-2)', async t => {
  const { episode } = makeEpisode(t);
  // Approve A -> render A again -> skip B -> A must remain awaiting_approval while B is skipped.
  const firstA = await manageVideoPreview({ episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  await manageVideoPreview({ episode, action: 'approve', reviewId: firstA.reviewId, request: 'Approve A' });
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1));

  const secondA = await manageVideoPreview({ episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  skipVideoPreview({ episode, sceneNo: 2, request: 'Skip B only' });

  // A must STILL be blocked awaiting approval; B is allowed.
  assert.throws(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1), /video_preview_approval_required/);
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(episode, ['s0002'], 2));
  assert.equal((await manageVideoPreview({ episode, action: 'status', sceneNo: 1 })).status, 'awaiting_approval');
  assert.equal((await manageVideoPreview({ episode, action: 'status', sceneNo: 2 })).status, 'skipped');

  // Approving A with a mismatched sceneNo:2 is refused.
  await assert.rejects(
    manageVideoPreview({ episode, action: 'approve', reviewId: secondA.reviewId, sceneNo: 2, request: 'Wrong scope' }),
    /video_preview_scope_mismatch/,
  );

  // Approve A cleanly, then render B -> status for approved A remains approved even while B awaits approval.
  await manageVideoPreview({ episode, action: 'approve', reviewId: secondA.reviewId, sceneNo: 1, request: 'Approve A again' });
  await manageVideoPreview({ episode, action: 'render', sceneNo: 2, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  const statusA = await manageVideoPreview({ episode, action: 'status', sceneNo: 1 });
  const statusB = await manageVideoPreview({ episode, action: 'status', sceneNo: 2 });
  assert.equal(statusA.status, 'approved');
  assert.equal(statusA.readyForVideo, true);
  assert.equal(statusB.status, 'awaiting_approval');
  assert.equal(statusB.readyForVideo, false);
});

test('concurrent renders use immutable files, hold execution during rendering, and preserve holds on failure (P0-3)', async t => {
  const { episode, imgDir } = makeEpisode(t);
  // First approve scene 1.
  const init = await manageVideoPreview({ episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  await manageVideoPreview({ episode, action: 'approve', reviewId: init.reviewId, request: 'Approve initial' });
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1));

  // Interleave two concurrent replacement renders; verify video generation is blocked WHILE rendering.
  let releaseFirst;
  const firstStarted = new Promise(resolve => { releaseFirst = resolve; });
  let finishFirst;
  const firstGate = new Promise(resolve => { finishFirst = resolve; });

  const render1Promise = manageVideoPreview(
    { episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' },
    {
      renderSubtitled: async params => {
        releaseFirst();
        await firstGate;
        return stubRenderer(params);
      },
    },
  );
  await firstStarted;

  // During rendering, execution MUST be blocked with video_preview_rendering.
  assert.throws(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1), /video_preview_rendering/);

  // Mutate image and run render2 to completion while render1 is still in flight.
  fs.writeFileSync(path.join(imgDir, 's0001.png'), PNG_B);
  const render2 = await manageVideoPreview({ episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  assert.equal(render2.status, 'awaiting_approval');

  // Now let stale render1 finish -> it MUST be marked superseded and cannot overwrite render2.
  finishFirst();
  const render1 = await render1Promise;
  assert.equal(render1.status, 'superseded');
  assert.notEqual(render1.preview.path, render2.preview.path);
  await assert.rejects(
    manageVideoPreview({ episode, action: 'approve', reviewId: render1.reviewId, request: 'Approve stale render1' }),
    /video_preview_stale/,
  );

  // A failed replacement render preserves the hold until re-rendered or explicitly skipped.
  await manageVideoPreview({ episode, action: 'approve', reviewId: render2.reviewId, request: 'Approve render2' });
  await assert.rejects(
    manageVideoPreview(
      { episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' },
      { renderSubtitled: async () => { throw new Error('ffmpeg exploded'); } },
    ),
    /ffmpeg exploded/,
  );
  assert.throws(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1), /video_preview_failed/);
});

test('mixed-media episodes exclude non-generated cards and shot-video enforces strict referenceImage and required guides (P1-1, P1-2)', async t => {
  const { episode, sbDir, board, writeBoard } = makeEpisode(t);
  board.STRUCTURE.scenes.push({ no: 3, render: { mode: 'motion_html' } });
  board.SCENES.push(
    { id: 's0003', scene: 3, duration: 2, summary: 'HTML diagram.' },
    { id: 's0004', scene: 1, duration: 2, visual: { reuse: { clip: 'reused.mp4' } } },
  );
  writeBoard();

  const st = await manageVideoPreview({ episode, action: 'status' });
  assert.deepEqual(st.availableShots, ['s0001', 's0002']);
  assert.deepEqual(st.excludedShots, [
    { shotId: 's0003', reason: 'render_mode:motion_html' },
    { shotId: 's0004', reason: 'reused_footage' },
  ]);

  // On shot-video boards, visual.bg must NOT silently stand in for a missing referenceImage.
  delete board.SCENES[0].referenceImage;
  board.SCENES[0].visual = { bg: 'images/s0001.png' };
  writeBoard();
  await assert.rejects(
    manageVideoPreview({ episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer }),
    /shot_image_missing/,
  );

  // Restore referenceImage, add a missing required guide frame -> refused as shot_guide_image_missing.
  board.SCENES[0].referenceImage = 'images/s0001.png';
  board.SCENES[0].visual = { guideFrames: [{ path: 'images/missing-guide.png', required: true }] };
  writeBoard();
  await assert.rejects(
    manageVideoPreview({ episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer }),
    /shot_guide_image_missing/,
  );

  // Blender proxy images are also refused.
  fs.mkdirSync(path.join(sbDir, 'previz'), { recursive: true });
  fs.writeFileSync(path.join(sbDir, 'previz/proxy.png'), PNG_A);
  board.SCENES[0].referenceImage = 'previz/proxy.png';
  board.SCENES[0].visual = {};
  writeBoard();
  await assert.rejects(
    manageVideoPreview({ episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer }),
    /shot_image_missing/,
  );
});

test('non-24 fps, single localization snapshot, caller shotIds order, and validation rules (P1-3, P1-4, P2-1, P2-2)', async t => {
  const { episode, sbDir } = makeEpisode(t);
  const locPath = path.join(sbDir, 'review-localization.json');
  const writeLoc = koLine => fs.writeFileSync(locPath, JSON.stringify({
    version: 1,
    sourceLanguage: 'vi',
    languages: ['vi', 'ko'],
    entries: [
      { source: 'Bơ bước vào.', translations: { ko: '버가 들어온다.' } },
      { source: 'Bơ', translations: { ko: '버' } },
      { source: 'Chị cười hả?', translations: { ko: koLine } },
    ],
  }));
  writeLoc('누나 웃었어요?');

  // Caller order ['s0002', 's0001'] is honored, and mutating localization mid-render invalidates approval.
  const rendered = await manageVideoPreview(
    { episode, action: 'render', shotIds: ['s0002', 's0001'], fps: 30, subtitleLanguage: 'ko' },
    {
      renderSubtitled: async params => {
        assert.deepEqual(params.shots.map(s => s.shotId), ['s0002', 's0001']);
        assert.equal(params.fps, 30);
        writeLoc('누나 방금 웃었죠?');
        return stubRenderer(params);
      },
    },
  );
  await assert.rejects(
    manageVideoPreview({ episode, action: 'approve', reviewId: rendered.reviewId, request: 'Approve stale loc' }),
    /video_preview_stale/,
  );

  // Validation rejects relative paths, duplicate shotIds, and meaningless option combinations.
  await assert.rejects(manageVideoPreview({ episode: 'relative/ep', action: 'status' }), /absolute/);
  await assert.rejects(manageVideoPreview({ episode, action: 'status', shotIds: ['s0001', 's0001'] }), /duplicates/);
  await assert.rejects(manageVideoPreview({ episode, action: 'skip', fps: 24, request: 'Skip' }), /fps is only valid/);
});

test('production copy respects parent holds and reviewMovies blocks renamed parent previews (P1-6)', async t => {
  const { episode, sbDir } = makeEpisode(t);
  const copyEp = path.join(episode, '.work', 'copy-1');
  fs.mkdirSync(path.join(copyEp, 'storyboard'), { recursive: true });
  fs.cpSync(sbDir, path.join(copyEp, 'storyboard'), { recursive: true });

  const parentRender = await manageVideoPreview({ episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  // Skip inside the copy cannot bypass an active awaiting_approval hold on the parent episode.
  skipVideoPreview({ episode: copyEp, request: 'Skip inside copy' });
  assert.throws(() => requirePreVideoPreviewDecision(copyEp, ['s0001'], 1), /video_preview_approval_required/);

  // Review movie hash protection spans the parent/copy lineage even when renamed.
  const isReviewInCopy = reviewMovies({}, path.join(copyEp, 'storyboard'));
  assert.equal(isReviewInCopy('/tmp/renamed-parent-preview.mp4', parentRender.preview.sha256), true);

  // Approving the parent unblocks the copy.
  await manageVideoPreview({ episode, action: 'approve', reviewId: parentRender.reviewId, request: 'Approve parent preview' });
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(copyEp, ['s0001'], 1));
});

test('unattended skip validates standing authorization and never overrides an interactive hold (P1-8)', async t => {
  const { root, episode } = makeEpisode(t);
  // Without growth-plan.md or standing approval, unattended:true is refused.
  assert.throws(
    () => skipVideoPreview({ episode, unattended: true, request: 'Self-asserted unattended skip' }),
    /video_preview_unattended_unauthorized/,
  );

  // Create a standing growth-plan.md for the channel: draft status or disabled autoproduce MUST be rejected.
  const growthDir = path.join(root, 'data', 'ch', 'growth', 'youtube');
  fs.mkdirSync(growthDir, { recursive: true });
  fs.writeFileSync(path.join(growthDir, 'growth-plan.md'), '---\nstatus: draft\nautoproduce:\n  enabled: true\n---\n');
  assert.throws(
    () => skipVideoPreview({ episode, unattended: true, request: 'Draft plan skip' }),
    /video_preview_unattended_unauthorized/,
  );
  fs.writeFileSync(path.join(growthDir, 'growth-plan.md'), '---\nstatus: approved\nautoproduce:\n  enabled: false\n---\n');
  assert.throws(
    () => skipVideoPreview({ episode, unattended: true, request: 'Disabled autoproduce skip' }),
    /video_preview_unattended_unauthorized/,
  );
  fs.writeFileSync(path.join(growthDir, 'growth-plan.md'), '---\nstatus: draft\nnotes:\n  status: approved\nautoproduce: # inline comment\n  enabled: true\n---\n');
  assert.throws(
    () => skipVideoPreview({ episode, unattended: true, request: 'Draft plan with nested approved' }),
    /video_preview_unattended_unauthorized/,
  );
  fs.writeFileSync(path.join(growthDir, 'growth-plan.md'), '---\nstatus: approved\nautoproduce:\n  enabled: false\n  nested:\n    enabled: true\n---\n');
  assert.throws(
    () => skipVideoPreview({ episode, unattended: true, request: 'Disabled autoproduce with nested enabled:true' }),
    /video_preview_unattended_unauthorized/,
  );
  fs.writeFileSync(path.join(growthDir, 'growth-plan.md'), '---\nstatus: approved # live\nautoproduce: # enabled with comment\n  enabled: true # active\n---\n');

  // Interactive preview hold still cannot be cleared by an unattended skip.
  const pending = await manageVideoPreview({ episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  assert.throws(
    () => skipVideoPreview({ episode, unattended: true, request: 'Growth tick skip' }),
    /video_preview_approval_required/,
  );

  // After resolving the hold, unattended skip on an undecided scene succeeds.
  await manageVideoPreview({ episode, action: 'approve', reviewId: pending.reviewId, request: 'Approve scene 1' });
  const skipped = skipVideoPreview({ episode, sceneNo: 2, unattended: true, request: 'Standing growth plan tick' });
  assert.equal(skipped.status, 'skipped');
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(episode, ['s0002'], 2));
});

test('end-to-end render produces a real subtitled MP4 from shot images and subtitles', { skip: !chrome }, async t => {
  const { episode, sbDir, imgDir } = makeEpisode(t);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=red:s=90x160:d=0.1', '-frames:v', '1', path.join(imgDir, 's0001.png')]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=blue:s=90x160:d=0.1', '-frames:v', '1', path.join(imgDir, 's0002.png')]);
  fs.writeFileSync(path.join(sbDir, 'review-localization.json'), JSON.stringify({
    version: 1,
    sourceLanguage: 'vi',
    languages: ['vi', 'ko'],
    entries: [
      { source: 'Bơ bước vào.', translations: { ko: '버가 들어온다.' } },
      { source: 'Bơ', translations: { ko: '버' } },
      { source: 'Chị cười hả?', translations: { ko: '누나 웃었어요?' } },
    ],
  }));

  const rendered = await manageVideoPreview({ episode, action: 'render', subtitleLanguage: 'ko', fps: 24 });
  assert.equal(rendered.status, 'awaiting_approval');
  assert.equal(rendered.preview.subtitles.language, 'ko');
  assert.equal(rendered.preview.subtitles.lines, 1);
  assert.deepEqual(rendered.preview.subtitles.untranslated, []);
  const probe = JSON.parse(
    execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=width,height,nb_read_frames', '-of', 'json', rendered.preview.path], { encoding: 'utf8' }),
  ).streams;
  assert.equal(probe[0].width, 720);
  assert.equal(probe[0].height, 1480);
  assert.equal(Number(probe[0].nb_read_frames), rendered.preview.frames);

  const approved = await manageVideoPreview({
    episode,
    action: 'approve',
    reviewId: rendered.reviewId,
    previewSha256: rendered.preview.sha256,
    request: 'Looks good, proceed to video generation',
  });
  assert.equal(approved.readyForVideo, true);
});

test('round-2 regressions: partial overlap never drops hold, approve requires identifier, parent per-shot skip works, and required guides/atFrame stay bound', async t => {
  const { episode, sbDir, imgDir, board, writeBoard } = makeEpisode(t);
  // 1. Episode skip -> render [s0001, s0002] -> concurrent render [s0001] -> s0002 MUST remain awaiting_approval!
  skipVideoPreview({ episode, request: 'Initial episode skip' });
  let releasePair;
  const pairStarted = new Promise(resolve => { releasePair = resolve; });
  let finishPair;
  const pairGate = new Promise(resolve => { finishPair = resolve; });
  const pairPromise = manageVideoPreview(
    { episode, action: 'render', subtitleLanguage: 'vi' },
    {
      renderSubtitled: async params => {
        releasePair();
        await pairGate;
        return stubRenderer(params);
      },
    },
  );
  await pairStarted;
  const singleA = await manageVideoPreview({ episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  finishPair();
  const pairResult = await pairPromise;
  assert.equal(pairResult.status, 'awaiting_approval');
  assert.equal(singleA.status, 'awaiting_approval');
  // s0002 MUST NOT fall back to the earlier episode skip!
  assert.throws(() => requirePreVideoPreviewDecision(episode, ['s0002'], 2), /video_preview_approval_required/);

  // 2. Identifier-free approve (neither reviewId nor previewSha256) is refused.
  await assert.rejects(
    manageVideoPreview({ episode, action: 'approve', request: 'Blind approve' }),
    /reviewId or previewSha256/,
  );

  // 3. Production copy respects parent's effective per-shot skip on s0001 while staying blocked on s0002.
  const copyEp = path.join(episode, '.work', 'copy-per-shot');
  fs.mkdirSync(path.join(copyEp, 'storyboard'), { recursive: true });
  fs.cpSync(sbDir, path.join(copyEp, 'storyboard'), { recursive: true });
  skipVideoPreview({ episode, sceneNo: 1, request: 'Skip s0001 on parent' });
  skipVideoPreview({ episode: copyEp, request: 'Skip on copy' });
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(copyEp, ['s0001'], 1));
  assert.throws(() => requirePreVideoPreviewDecision(copyEp, ['s0002'], 2), /video_preview_approval_required/);

  // 4. Required guide edits even under includeGuideFrames:false and moment atFrame edits invalidate approval.
  fs.writeFileSync(path.join(imgDir, 'guide1.png'), PNG_A);
  board.SCENES[0].moments = [
    { id: 'm0', pictureNeed: 'opening' },
    { id: 'm1', atFrame: 8, pictureNeed: 'required' },
    { id: 'm2', pictureNeed: 'none' },
  ];
  board.SCENES[0].visual = {
    guideFrames: [
      { id: 'opening', path: 'images/s0001.png', momentIds: ['m0'], triggers: ['opening'] },
      { id: 'pose', path: 'images/guide1.png', required: true, momentIds: ['m1'], triggers: ['continuity'] },
    ],
  };
  writeBoard();
  const rNoGuide = await manageVideoPreview({ episode, action: 'render', sceneNo: 1, includeGuideFrames: false, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  await manageVideoPreview({ episode, action: 'approve', reviewId: rNoGuide.reviewId, request: 'Approve opening only' });
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1));
  fs.writeFileSync(path.join(imgDir, 'guide1.png'), PNG_B);
  assert.throws(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1), /video_preview_decision_required/);

  const rWithGuide = await manageVideoPreview({ episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  await manageVideoPreview({ episode, action: 'approve', reviewId: rWithGuide.reviewId, request: 'Approve with guide' });
  board.SCENES[0].moments[1].atFrame = 24;
  writeBoard();
  assert.throws(() => requirePreVideoPreviewDecision(episode, ['s0001'], 1), /video_preview_decision_required/);

  // 5. Supplied footage (screencast / visual.picture:'recording' / stock clip) is excluded from generated-video preview.
  board.SCENES.push(
    { id: 's0005', scene: 1, visual: { source: 'screencast' } },
    { id: 's0006', scene: 1, visual: { picture: 'recording' } },
    { id: 's0007', scene: 1, visual: { source: 'stock', clip: 'stock.mp4' } },
  );
  writeBoard();
  const st = await manageVideoPreview({ episode, action: 'status', sceneNo: 1 });
  assert.deepEqual(st.excludedShots.map(e => e.shotId), ['s0005', 's0006', 's0007']);

  // 6. Round-3 regressions: preflight render failure invalidates prior skip; first_last endFrame & actionGuides & non-24fps atFrame stay bound; accurate readyForVideo on approve/skip.
  const ep2 = makeEpisode(t);
  skipVideoPreview({ episode: ep2.episode, request: 'Skip before missing shot' });
  ep2.board.SCENES.push({ id: 's0003', scene: 2, duration: 1.5, referenceImage: 'images/missing.png', narration: [] });
  ep2.writeBoard();
  await assert.rejects(manageVideoPreview({ episode: ep2.episode, action: 'render', subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer }), /shot_image_missing/);
  fs.writeFileSync(path.join(ep2.imgDir, 'missing.png'), PNG_A);
  assert.throws(() => requirePreVideoPreviewDecision(ep2.episode, ['s0001'], 1), /video_preview_failed/);

  // Non-24fps (12fps) atFrame edit + optional actionGuides + first_last endFrame edit all invalidate approval.
  const ep3 = makeEpisode(t);
  fs.writeFileSync(path.join(ep3.imgDir, 'mid.png'), PNG_A);
  fs.writeFileSync(path.join(ep3.imgDir, 'end.png'), PNG_A);
  ep3.board.SCENES[0].moments = [{ id: 'm0', pictureNeed: 'opening' }, { id: 'm1', atFrame: 30, pictureNeed: 'optional' }];
  ep3.board.SCENES[0].videoDirection = { actionGuides: ['opening', 'guide-2'] };
  ep3.board.SCENES[0].visual = {
    frames: { mode: 'first_last', start: 'images/s0001.png', end: 'images/end.png' },
    guideFrames: [
      { id: 'opening', path: 'images/s0001.png', momentIds: ['m0'], triggers: ['opening'] },
      { id: 'pose', path: 'images/mid.png', required: false, momentIds: ['m1'], triggers: ['continuity'] },
    ],
  };
  ep3.writeBoard();
  const r12 = await manageVideoPreview({ episode: ep3.episode, action: 'render', sceneNo: 1, fps: 12, includeGuideFrames: false, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  await manageVideoPreview({ episode: ep3.episode, action: 'approve', reviewId: r12.reviewId, request: 'Approve 12fps' });
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(ep3.episode, ['s0001'], 1));
  ep3.board.SCENES[0].moments[1].atFrame = 36;
  ep3.writeBoard();
  assert.throws(() => requirePreVideoPreviewDecision(ep3.episode, ['s0001'], 1), /video_preview_decision_required/);

  const rGuide = await manageVideoPreview({ episode: ep3.episode, action: 'render', sceneNo: 1, includeGuideFrames: false, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  await manageVideoPreview({ episode: ep3.episode, action: 'approve', reviewId: rGuide.reviewId, request: 'Approve actionGuides' });
  fs.writeFileSync(path.join(ep3.imgDir, 'mid.png'), PNG_B);
  assert.throws(() => requirePreVideoPreviewDecision(ep3.episode, ['s0001'], 1), /video_preview_decision_required/);

  const rEnd = await manageVideoPreview({ episode: ep3.episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  await manageVideoPreview({ episode: ep3.episode, action: 'approve', reviewId: rEnd.reviewId, request: 'Approve first_last end' });
  fs.writeFileSync(path.join(ep3.imgDir, 'end.png'), PNG_B);
  assert.throws(() => requirePreVideoPreviewDecision(ep3.episode, ['s0001'], 1), /video_preview_decision_required/);

  // Approve of [s0001, s0002] while a newer [s0001] review is pending accurately reports readyForVideo:false.
  const ep4 = makeEpisode(t);
  const fullR = await manageVideoPreview({ episode: ep4.episode, action: 'render', subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  await manageVideoPreview({ episode: ep4.episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  const appFull = await manageVideoPreview({ episode: ep4.episode, action: 'approve', reviewId: fullR.reviewId, request: 'Approve older full' });
  assert.equal(appFull.readyForVideo, false);
  assert.equal(appFull.status, 'awaiting_approval');
});

test('user-language subtitle enforcement, preflight holds, approval completeness, malformed localization, and concurrency invariants', async t => {
  // 1. render without subtitleLanguage is rejected by schema; non-linguistic tags (und) are rejected.
  const ep1 = makeEpisode(t);
  await assert.rejects(manageVideoPreview({ episode: ep1.episode, action: 'render' }, { renderSubtitled: stubRenderer }), /render requires subtitleLanguage/);
  await assert.rejects(manageVideoPreview({ episode: ep1.episode, action: 'render', subtitleLanguage: 'und' }, { renderSubtitled: stubRenderer }), /valid BCP-47/);

  // 2. Prior skip is invalidated when a replacement render fails with video_preview_translations_required (P0-1).
  skipVideoPreview({ episode: ep1.episode, request: 'Initial skip' });
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(ep1.episode, ['s0001'], 1));
  await assert.rejects(
    manageVideoPreview({ episode: ep1.episode, action: 'render', subtitleLanguage: 'ko' }, { renderSubtitled: stubRenderer }),
    /video_preview_translations_required/,
  );
  assert.throws(() => requirePreVideoPreviewDecision(ep1.episode, ['s0001'], 1), /video_preview_failed/);

  // 3. status reports subtitle readiness without mutating gate state, including languageMismatch on awaiting previews.
  const stMissing = await manageVideoPreview({ episode: ep1.episode, action: 'status', subtitleLanguage: 'ko' });
  assert.equal(stMissing.subtitles.ready, false);
  assert.equal(stMissing.subtitles.reason, 'translations_required');
  assert.ok(stMissing.subtitles.untranslated.some(row => row.text === 'Chị cười hả?'));

  // Render in vi -> status requesting ko reports languageMismatch:true.
  await manageVideoPreview({ episode: ep1.episode, action: 'render', subtitleLanguage: 'vi' }, { renderSubtitled: stubRenderer });
  const stMismatch = await manageVideoPreview({ episode: ep1.episode, action: 'status', subtitleLanguage: 'ko' });
  assert.equal(stMismatch.status, 'awaiting_approval');
  assert.equal(stMismatch.subtitles.languageMismatch, true);
  assert.equal(stMismatch.subtitles.awaitingPreviewLanguage, 'vi');

  // 4. Locale variant ko-KR matches ko bundle column, renders cleanly, and passes approval + live revalidation.
  writeKoLocalization(ep1.sbDir);
  const krRender = await manageVideoPreview({ episode: ep1.episode, action: 'render', subtitleLanguage: 'ko-kr' }, { renderSubtitled: stubRenderer });
  assert.equal(krRender.preview.subtitles.language, 'ko-KR');
  assert.equal(krRender.preview.subtitles.bundleLanguage, 'ko');
  const krApproved = await manageVideoPreview({ episode: ep1.episode, action: 'approve', reviewId: krRender.reviewId, request: 'Approved Korean preview' });
  assert.equal(krApproved.readyForVideo, true);

  // 5. Removing an explicit-identity translation ("OPEN" -> "OPEN") invalidates approval (P0-2).
  const ep2 = makeEpisode(t);
  ep2.board.SCENES[0].summary = 'OPEN';
  ep2.board.SCENES[1].narration[0] = { id: 'l1', speaker: 'bo', delivery: 'on_screen', tts: 'ten', sub: '10', spokenSeconds: 1 };
  ep2.writeBoard();
  writeKoLocalization(ep2.sbDir, { 'OPEN': 'OPEN', '10': '10', 'ten': '십' });
  const idRender = await manageVideoPreview({ episode: ep2.episode, action: 'render', subtitleLanguage: 'ko' }, { renderSubtitled: stubRenderer });
  await manageVideoPreview({ episode: ep2.episode, action: 'approve', reviewId: idRender.reviewId, request: 'Approve identity' });
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(ep2.episode, ['s0001'], 1));
  // Remove 'OPEN' entry -> s0001 approval MUST be invalidated even though output text stays 'OPEN'.
  fs.writeFileSync(path.join(ep2.sbDir, 'review-localization.json'), JSON.stringify({
    version: 1, sourceLanguage: 'vi', languages: ['vi', 'ko'],
    entries: [{ source: 'Bơ', translations: { ko: '버' } }, { source: '10', translations: { ko: '10' } }],
  }));
  assert.throws(() => requirePreVideoPreviewDecision(ep2.episode, ['s0001'], 1), /video_preview_decision_required/);
  // Edit written sub '10' -> '100' while keeping tts:'ten' -> s0002 approval MUST also be invalidated.
  ep2.board.SCENES[1].narration[0].sub = '100';
  ep2.writeBoard();
  assert.throws(() => requirePreVideoPreviewDecision(ep2.episode, ['s0002'], 2), /video_preview_decision_required/);

  // 6. Malformed review-localization.json breaks neither skip nor status, while blocking render (P0-4B).
  const ep3 = makeEpisode(t);
  fs.writeFileSync(path.join(ep3.sbDir, 'review-localization.json'), '{bad json');
  const badStatus = await manageVideoPreview({ episode: ep3.episode, action: 'status', subtitleLanguage: 'ko' });
  assert.equal(badStatus.subtitles.reason, 'localization_invalid');
  await assert.rejects(
    manageVideoPreview({ episode: ep3.episode, action: 'render', subtitleLanguage: 'ko' }, { renderSubtitled: stubRenderer }),
    /review_localization_invalid/,
  );
  const skippedBad = skipVideoPreview({ episode: ep3.episode, request: 'Skip despite bad localization' });
  assert.equal(skippedBad.readyForVideo, true);
  assert.doesNotThrow(() => requirePreVideoPreviewDecision(ep3.episode, ['s0001'], 1));

  // 7. Interactive skip during an in-flight render keeps the late render superseded (P1-5).
  const ep4 = makeEpisode(t);
  let startInFlight;
  const started = new Promise(resolve => { startInFlight = resolve; });
  let releaseInFlight;
  const gate = new Promise(resolve => { releaseInFlight = resolve; });
  const inFlight = manageVideoPreview(
    { episode: ep4.episode, action: 'render', sceneNo: 1, subtitleLanguage: 'vi' },
    { renderSubtitled: async params => { startInFlight(); await gate; return stubRenderer(params); } },
  );
  await started;
  skipVideoPreview({ episode: ep4.episode, sceneNo: 1, request: 'Skip while rendering' });
  releaseInFlight();
  const late = await inFlight;
  assert.equal(late.status, 'superseded');
  assert.equal((await manageVideoPreview({ episode: ep4.episode, action: 'status', sceneNo: 1 })).status, 'skipped');

  // 8. Empty eligible scope reports not_applicable without prompting HITL (P1-4).
  const ep5 = makeEpisode(t);
  ep5.board.STRUCTURE.scenes = [{ no: 1, render: { mode: 'motion_html' } }, { no: 2, render: { mode: 'motion_html' } }];
  ep5.writeBoard();
  const emptyStatus = await manageVideoPreview({ episode: ep5.episode, action: 'status', subtitleLanguage: 'ko' });
  assert.equal(emptyStatus.status, 'not_applicable');
  assert.equal(emptyStatus.readyForVideo, true);
  assert.equal(emptyStatus.promptHitl, false);
  assert.equal(emptyStatus.subtitles.applicable, false);
  assert.equal(emptyStatus.subtitles.reason, 'empty_scope');
});
