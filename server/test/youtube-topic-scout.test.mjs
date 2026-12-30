/**
 * Market topic scout — pure functions only (no network).
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { scoreKeywords } from '../dist/youtube-topic-scout.js';

describe('scoreKeywords', () => {
  it('ranks phrases shared by multiple outliers higher', () => {
    const ranked = scoreKeywords(
      [
        { videoId: 'a', title: 'AI 마케팅 자동화 하는 법', multiplier: 12 },
        { videoId: 'b', title: 'AI 마케팅 자동화 실전', multiplier: 8 },
        { videoId: 'c', title: '엑셀 단축키 모음', multiplier: 6 },
      ],
      10,
    );
    assert.ok(ranked.length > 0);
    assert.equal(ranked[0].phrase, 'ai 마케팅 자동화');
    assert.equal(ranked[0].outlierCount, 2);
    assert.ok(ranked[0].bestMultiplier >= 12);
  });

});
