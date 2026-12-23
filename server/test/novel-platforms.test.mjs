import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluatePlatformReadiness, measureNovelText } from '../dist/novel-platforms.js';

const baseProvenance = {
  sourceScript: 'human',
  chapterText: 'ai_assisted',
  translation: 'none',
  coverArtwork: 'human',
  coverTypography: 'code_rendered',
  humanReview: 'reviewed',
};

describe('novel-platforms', () => {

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

});
