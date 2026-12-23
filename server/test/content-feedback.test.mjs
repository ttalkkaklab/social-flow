/**
 * Recent-post feedback — pure scoring and HTML rendering (no network).
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { analyzeYoutubeVideos } from '../dist/content-feedback.js';
import { renderFeedbackHtml } from '../dist/content-feedback-html.js';

describe('YouTube scoring', () => {
  it('does not bill a weak opening twice: the share rate is per engaged view, not per view', () => {
    // Every episode is shared by 2% of the people who got past the opening. Only the opening differs.
    const pack = [1, 2, 3].map((n) => ({
      videoId: `steady${n}`,
      title: `평범한 편 ${n}`,
      permalink: `https://youtu.be/steady${n}`,
      publishedAt: `2026-08-0${n}T00:00:00Z`,
      lifetime: { views: 20000, likes: 100, comments: 10 },
      period: { views: 20000, engagedViews: 14000, averageViewPercentage: 55, shares: 280 },
    }));
    pack.push({
      videoId: 'weakhook',
      title: '앞이 약한 편',
      permalink: 'https://youtu.be/weakhook',
      publishedAt: '2026-08-04T00:00:00Z',
      lifetime: { views: 20000, likes: 90, comments: 8 },
      period: { views: 20000, engagedViews: 7000, averageViewPercentage: 55, shares: 140 },
    });
    const { items, cohort } = analyzeYoutubeVideos(pack, { subscriberCount: 80 }, { views: 80000, subscribersGained: 40 });
    assert.equal(cohort.shareRate, 2);

    const weak = items.find((i) => i.id === 'weakhook');
    assert.equal(weak.metrics.shareRate, 2);
    assert.equal(weak.vsCohort.shareRate, 'even');
    assert.deepEqual(weak.steps.map((s) => s.lever), ['hook']);
    assert.equal(weak.tone, 'watch');
  });

});

describe('report HTML', () => {
  it('escapes a post title that carries markup', () => {
    const { items, cohort, notes } = analyzeYoutubeVideos([{
      videoId: 'x', title: '<img src=x onerror=alert(1)>', permalink: 'https://youtu.be/x', publishedAt: '2026-08-01T00:00:00Z',
      lifetime: { views: 100, likes: 1, comments: 0 }, period: { views: 100, engagedViews: 50, averageViewPercentage: 55, shares: 1 },
    }], { subscriberCount: 1 }, { views: 100, subscribersGained: 0 });
    const html = renderFeedbackHtml({
      channel: 'demo', generatedAt: '2026-08-20T00:00:00Z', limit: 1, days: 28, htmlPath: null,
      youtube: { platform: 'YOUTUBE', available: true, account: { subscriberCount: 1, videoCount: 1 }, cohort, items, notes },
      instagram: { platform: 'INSTAGRAM', available: false, error: 'no token', account: null, cohort: {}, items: [], notes: [] },
    });
    assert.match(html, /&lt;img src=x/);
    assert.doesNotMatch(html, /<img src=x/);
  });
});
