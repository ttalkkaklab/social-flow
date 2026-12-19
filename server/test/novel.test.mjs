import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import * as zlib from 'node:zlib';
import { crc32 } from '../dist/novel-epub.js';
import { novelChapterWrite, novelCheck, novelManage, novelPackage, novelRelease } from '../dist/novel.js';

const require = createRequire(import.meta.url);
const { manageProject } = require('../../skills/_shared/project-settings.js');

function tinyPng() {
  const sig = Buffer.from('89504e470d0a1a0a', 'hex');
  const chunk = (type, data) => {
    const t = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const idat = zlib.deflateSync(Buffer.from([0, 0, 128, 255]));
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function makeWorkspace() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'sf-novel-')));
  const w = (rel, body) => {
    const abs = join(root, rel);
    mkdirSync(join(abs, '..'), { recursive: true });
    writeFileSync(abs, body);
  };
  manageProject({ action: 'select', workspace: root, request: 'Select workspace for test' });
  manageProject({
    action: 'init',
    workspace: root,
    request: 'Init test workspace',
    profileMarkdown: '---\nname: Demo\nslug: demo\n---\n# Demo\n',
    settings: {
      project: { name: 'Demo', channel: 'demo' },
      videoType: { id: 'documentary' },
      languages: { speech: 'ko', subtitles: ['ko'], review: ['ko'] },
      models: {
        music: { engine: 'none' },
        video: { engine: 'seedance', model: 'dreamina-seedance-2-0-260128', resolution: '720p' },
        speech: { engine: 'elevenlabs', model: 'eleven_v4' },
        image: { engine: 'host', model: 'host-managed', host: 'codex' },
      },
      style: { preset: 'webtoon', palette: 'ochre and blue' },
      production: { mode: 'video_50', renderRatioVersion: 1, format: 'shorts-9x16', previzRenderer: 'blender', episodeBudgetUsd: 5 },
      sns: Object.fromEntries(['threads', 'instagram', 'facebook', 'youtube'].map(p => [p, { enabled: false, status: 'disabled' }])),
    },
  });
  w('data/demo/episodes/ep01-dawn/storyboard/scenario.md', '# 새벽\n민재가 깨어났다.\n');
  return { root, w, clean: () => rmSync(root, { recursive: true, force: true }) };
}

describe('novel lifecycle, checks, immutable packaging, and crash-safe release', () => {
  it('enforces optimistic chapter locks, provenance history, leak/MIME checks, immutable packaging, and unknown-state blocks', () => {
    const f = makeWorkspace();
    try {
      const init = novelManage({
        action: 'init',
        workspace: f.root,
        book: 'dawn-chronicle',
        title: '새벽의 연대기',
        author: '김작가',
        language: 'ko',
        orderedEpisodes: ['ep01-dawn'],
        targets: ['epub-generic', 'novelpia', 'kdp'],
        synopsis: '에피소드를 묶은 첫 연재소설.',
        provenance: { sourceScript: 'human', chapterText: 'ai_assisted', humanReview: 'reviewed' },
      });
      assert.equal(init.status, 'initialized');

      // Provenance update retains audit history rather than erasing prior AI history.
      const prov = novelManage({
        action: 'update_provenance',
        workspace: f.root,
        book: 'dawn-chronicle',
        expectedRevision: 1,
        provenance: { chapterText: 'human', note: 'manual rewrite' },
      });
      assert.equal(prov.provenance.history.length, 4);
      assert.ok(prov.provenance.history.some(h => h.field === 'chapterText' && h.from === 'ai_assisted' && h.to === 'human'));

      // Write chapter 1 with optimistic locking.
      const ch1 = novelChapterWrite({
        action: 'write',
        workspace: f.root,
        book: 'dawn-chronicle',
        expectedBookRevision: 2,
        expectedSha256: null,
        title: '1화. 첫 새벽',
        body: '민재는 차가운 공기를 들이마셨다.\n\n그의 손에는 낡은 열쇠가 쥐어져 있었다.',
        authorNote: '읽어주셔서 감사합니다.',
        sourceSpans: [{ episode: 'ep01-dawn' }],
      });
      assert.equal(ch1.status, 'created');
      const chId = ch1.chapter.chapterId;

      // Simulate manual user edit on disk — subsequent write with old sha MUST fail.
      const chAbs = join(f.root, 'data/demo/novels/dawn-chronicle', ch1.chapter.file);
      writeFileSync(chAbs, '사용자가 직접 고친 문장.\n');
      const deletion = { action: 'delete', workspace: f.root, book: 'dawn-chronicle', expectedBookRevision: 3, chapterId: chId };
      for (const options of [{}, { expectedSha256: null }]) {
        assert.throws(() => novelChapterWrite({ ...deletion, ...options }), /novel_chapter_sha_conflict/);
      }
      assert.throws(
        () =>
          novelChapterWrite({
            action: 'write',
            workspace: f.root,
            book: 'dawn-chronicle',
            expectedBookRevision: 3,
            chapterId: chId,
            expectedSha256: ch1.chapter.bodySha256,
            body: '덮어쓰기 시도',
          }),
        /novel_chapter_sha_conflict/,
      );

      // Read back actual SHA and update cleanly (introducing a leaked episode slug first to test novel_check).
      const readBack = novelChapterWrite({ action: 'read', workspace: f.root, book: 'dawn-chronicle', chapterId: chId });
      assert.equal(readBack.manualEditDetected, true);
      const leaked = novelChapterWrite({
        action: 'write',
        workspace: f.root,
        book: 'dawn-chronicle',
        expectedBookRevision: 3,
        chapterId: chId,
        expectedSha256: readBack.actualSha256,
        body: '본문에 내부 슬러그 ep01-dawn 이 섞여 있다.',
      });
      const checkLeak = novelCheck({ workspace: f.root, book: 'dawn-chronicle' });
      assert.equal(checkLeak.readiness.localPackage, 'blocked');
      assert.ok(checkLeak.findings.some(x => x.code === 'internal_episode_slug_leaked'));

      // Fix leak and test mislabeled PNG-as-JPG cover detection.
      const fixed = novelChapterWrite({
        action: 'write',
        workspace: f.root,
        book: 'dawn-chronicle',
        expectedBookRevision: leaked.revision,
        chapterId: chId,
        expectedSha256: leaked.chapter.bodySha256,
        body: '민재는 창밖으로 번지는 푸른 새벽빛을 바라보았다.',
      });
      f.w('data/demo/novels/dawn-chronicle/cover/fake.jpg', tinyPng());
      novelManage({
        action: 'update_meta',
        workspace: f.root,
        book: 'dawn-chronicle',
        expectedRevision: fixed.revision,
        cover: { ebookPath: 'cover/fake.jpg' },
      });
      const checkBadCover = novelCheck({ workspace: f.root, book: 'dawn-chronicle' });
      assert.equal(checkBadCover.readiness.localPackage, 'blocked');
      assert.ok(checkBadCover.findings.some(x => x.code === 'cover_invalid'));

      // Save proper PNG cover and re-check: localPackage ready, KDP blocked (Korean), Novelpia manual_only.
      f.w('data/demo/novels/dawn-chronicle/cover/valid.png', tinyPng());
      novelManage({
        action: 'update_meta',
        workspace: f.root,
        book: 'dawn-chronicle',
        cover: { ebookPath: 'cover/valid.png', serialPath: 'cover/valid.png' },
      });
      const checkOk = novelCheck({ workspace: f.root, book: 'dawn-chronicle' });
      assert.equal(checkOk.readiness.localPackage, 'ready');
      assert.equal(checkOk.readiness.kdp, 'blocked');
      assert.equal(checkOk.readiness.novelpia, 'manual_only');

      // Build immutable release package.
      const pkg = novelPackage({ workspace: f.root, book: 'dawn-chronicle', releaseLabel: 'v1' });
      assert.equal(pkg.status, 'packaged');
      assert.ok(pkg.exportedPlatforms.includes('novelpia'));
      assert.ok(pkg.skippedBlockedPlatforms.some(s => s.platform === 'kdp'));
      assert.ok(existsSync(join(pkg.releaseDir, 'manifest.json')));
      assert.ok(existsSync(join(pkg.releaseDir, 'dawn-chronicle.epub')));
      assert.ok(existsSync(join(pkg.releaseDir, 'reader.html')));
      assert.ok(existsSync(join(pkg.releaseDir, 'serial/novelpia/ch-001.txt')));

      // Release tracking: ToS-restricted platform refuses automated upload_draft reserve, allows manual_handoff,
      // and blocks retry after `unknown` until explicitly reconciled.
      const autoPrep = novelRelease({
        action: 'prepare',
        workspace: f.root,
        book: 'dawn-chronicle',
        platform: 'novelpia',
        chapterId: chId,
        operationAction: 'upload_draft',
      });
      assert.throws(
        () =>
          novelRelease({
            action: 'reserve',
            workspace: f.root,
            book: 'dawn-chronicle',
            operationId: autoPrep.operation.operationId,
            approvalReference: 'user-msg-1',
          }),
        /novel_release_automation_unsupported/,
      );

      const manualPrep = novelRelease({
        action: 'prepare',
        workspace: f.root,
        book: 'dawn-chronicle',
        platform: 'novelpia',
        chapterId: chId,
        operationAction: 'manual_handoff',
      });
      novelRelease({
        action: 'record_manual_outcome',
        workspace: f.root,
        book: 'dawn-chronicle',
        operationId: manualPrep.operation.operationId,
        observedStatus: 'unknown',
        note: 'Browser closed right after submit',
      });
      // Retrying same platform+chapter while unknown MUST fail.
      assert.throws(
        () =>
          novelRelease({
            action: 'prepare',
            workspace: f.root,
            book: 'dawn-chronicle',
            platform: 'novelpia',
            chapterId: chId,
          }),
        /novel_release_unknown_pending/,
      );
      // Reconcile resolves the block and updates publish-log.md projection.
      const reconciled = novelRelease({
        action: 'reconcile',
        workspace: f.root,
        book: 'dawn-chronicle',
        operationId: manualPrep.operation.operationId,
        observedStatus: 'draft_verified',
        remoteWorkUrl: 'https://novelpia.com/novel/12345',
        note: 'Verified draft saved in dashboard',
      });
      assert.equal(reconciled.status, 'draft_verified');
      const publishLog = readFileSync(join(f.root, 'data/demo/novels/dawn-chronicle/publish-log.md'), 'utf8');
      assert.ok(publishLog.includes('draft_verified'));
      assert.ok(publishLog.includes('https://novelpia.com/novel/12345'));
    } finally {
      f.clean();
    }
  });
});
