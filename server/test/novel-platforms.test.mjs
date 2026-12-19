import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildPlatformExportFiles, evaluatePlatformReadiness, measureNovelText } from '../dist/novel-platforms.js';

const baseProvenance = {
  sourceScript: 'human',
  chapterText: 'ai_assisted',
  translation: 'none',
  coverArtwork: 'human',
  coverTypography: 'code_rendered',
  humanReview: 'reviewed',
};

describe('novel-platforms', () => {
  it('measures Unicode graphemes, non-space chars, and words without UTF-16 length drift', () => {
    const metrics = measureNovelText('안녕 👩‍👩‍👧‍👦 세계\n\n두 번째 문단.');
    assert.equal(metrics.words, 6);
    assert.equal(metrics.paragraphs, 2);
    assert.ok(metrics.graphemes < metrics.codePoints);
    assert.ok(metrics.charsNoSpaces < metrics.graphemes);
  });

  it('blocks Korean manuscripts on KDP while allowing generic EPUB and Korean serial exports', () => {
    const ch = [{ chapterId: 'c1', order: 1, title: '1화', metrics: measureNovelText('가'.repeat(3500)) }];
    const kdp = evaluatePlatformReadiness({
      target: 'kdp',
      language: 'ko',
      chapters: ch,
      provenance: baseProvenance,
      agreements: [],
      distributionInventory: [],
      coverMeta: { width: 1600, height: 2560, mimeType: 'image/jpeg', bytes: 1000, path: 'cover/ebook.jpg' },
    });
    assert.equal(kdp.status, 'blocked');
    assert.ok(kdp.findings.some(f => f.code === 'unsupported_publication_language'));

    const epub = evaluatePlatformReadiness({
      target: 'epub-generic',
      language: 'ko',
      chapters: ch,
      provenance: baseProvenance,
      agreements: [],
      distributionInventory: [],
      coverMeta: { width: 1200, height: 1800, mimeType: 'image/jpeg', bytes: 1000, path: 'cover/ebook.jpg' },
    });
    assert.notEqual(epub.status, 'blocked');
  });

  it('enforces AI provenance restrictions and rights/exclusivity conflicts', () => {
    const ch = [{ chapterId: 'c1', order: 1, title: 'Ch 1', metrics: measureNovelText('word '.repeat(2000)) }];
    const munpiaCasting = evaluatePlatformReadiness({
      target: 'munpia',
      language: 'ko',
      program: 'casting',
      chapters: ch,
      provenance: { ...baseProvenance, chapterText: 'ai_generated' },
      agreements: [],
      distributionInventory: [],
    });
    assert.equal(munpiaCasting.status, 'blocked');
    assert.ok(munpiaCasting.findings.some(f => f.code === 'ai_ineligible_for_program'));

    const kdpConflict = evaluatePlatformReadiness({
      target: 'kdp',
      language: 'en',
      chapters: ch,
      provenance: baseProvenance,
      agreements: [
        {
          id: 'ag-1',
          platform: 'kdp',
          kind: 'kdp_select_ku',
          languages: ['en'],
          territories: ['world'],
          formats: ['ebook'],
          startDate: '2026-12-01',
          active: true,
        },
      ],
      distributionInventory: [
        {
          id: 'dist-rr',
          platform: 'royalroad',
          language: 'en',
          format: 'web_serial',
          scope: 'stub',
          active: true,
          observedAt: '2026-12-19T00:00:00Z',
        },
      ],
      coverMeta: { width: 1600, height: 2560, mimeType: 'image/jpeg', bytes: 1000, path: 'cover/kdp.jpg' },
    });
    assert.equal(kdpConflict.status, 'blocked');
    assert.ok(kdpConflict.findings.some(f => f.code === 'active_external_distribution_conflict'));
  });

  it('warns on Novelpia PLUS chapter count and length thresholds and builds formatted serial files', () => {
    const shortCh = { chapterId: 'c1', order: 1, title: '1화', markdown: '짧은 본문.', authorNote: '감사합니다', metrics: measureNovelText('짧은 본문.') };
    const np = evaluatePlatformReadiness({
      target: 'novelpia',
      language: 'ko',
      chapters: [shortCh],
      provenance: baseProvenance,
      agreements: [],
      distributionInventory: [],
    });
    assert.ok(np.findings.some(f => f.code === 'below_monetization_chapter_count'));
    assert.ok(np.findings.some(f => f.code === 'chapter_below_min_chars'));

    const files = buildPlatformExportFiles(
      'novelpia',
      { title: '제목', author: '작가', language: 'ko', synopsis: '소개', tags: ['판타지'], provenance: baseProvenance },
      [shortCh],
    );
    assert.ok(files.some(f => f.relativePath === 'serial/novelpia/ch-001.txt'));
    assert.ok(files.some(f => f.relativePath === 'serial/novelpia/ch-001.author-note.txt'));
    assert.ok(files.some(f => f.relativePath === 'serial/novelpia/metadata.json'));
  });
});
