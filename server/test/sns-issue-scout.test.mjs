/**
 * SNS issue scout — pure functions only (no network).
 *
 * The URL-normalization fixtures come verbatim from a 2026-08-18 serp_web_search run
 * (site:threads.com / site:x.com / site:instagram.com "AI 자동화", gl=kr, recency=week).
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { canonicalPost, scoreSnsKeywords } from '../dist/sns-issue-scout.js';

describe('canonicalPost — post URL normalization', () => {
  it('Threads: strips the slug and /media so one post lands on one URL', () => {
    const slug = canonicalPost(
      'threads',
      'https://www.threads.com/@kap_writing/post/DcFwgSXH8Yn/ai%EB%A1%9C-%EC%97%85%EB%AC%B4',
    );
    const media = canonicalPost('threads', 'https://www.threads.com/@snapplug.app/post/DcBNlbVCSAi/media');
    assert.deepEqual(slug, { url: 'https://www.threads.com/@kap_writing/post/DcFwgSXH8Yn', author: 'kap_writing' });
    assert.deepEqual(media, { url: 'https://www.threads.com/@snapplug.app/post/DcBNlbVCSAi', author: 'snapplug.app' });
  });
  it('X: strips /photo/1, normalizes to x.com, and accepts twitter.com too', () => {
    assert.deepEqual(canonicalPost('x', 'https://x.com/XAUUSD_GoldEA/status/2089153099135144108/photo/1'), {
      url: 'https://x.com/XAUUSD_GoldEA/status/2089153099135144108',
      author: 'XAUUSD_GoldEA',
    });
    assert.deepEqual(canonicalPost('x', 'https://twitter.com/ffreedomkr/status/2088423096667738201'), {
      url: 'https://x.com/ffreedomkr/status/2088423096667738201',
      author: 'ffreedomkr',
    });
  });
  it('Instagram: brings /p/, /reel/, and <user>/reel/ into one form', () => {
    assert.deepEqual(canonicalPost('instagram', 'https://www.instagram.com/p/Db_6hWVE1Bf/'), {
      url: 'https://www.instagram.com/p/Db_6hWVE1Bf/',
      author: null,
    });
    assert.deepEqual(canonicalPost('instagram', 'https://www.instagram.com/ssolfa8_8/reel/Db7_ZL7pq18/'), {
      url: 'https://www.instagram.com/reel/Db7_ZL7pq18/',
      author: 'ssolfa8_8',
    });
    assert.deepEqual(canonicalPost('instagram', 'https://www.instagram.com/reels/Db75gzgv78p/'), {
      url: 'https://www.instagram.com/reel/Db75gzgv78p/',
      author: null,
    });
  });
});

describe('scoreSnsKeywords', () => {
  const post = (platform, id, text) => ({
    platform,
    url: `https://example.com/${platform}/${id}`,
    author: null,
    title: text,
    snippet: '',
    matchedQueries: ['AI 자동화'],
  });
  const seeds = ['AI 자동화'];

  it('a phrase appearing across several platforms outranks several posts on one platform', () => {
    const rows = scoreSnsKeywords(
      [
        post('threads', 1, '클로드코드 플러그인 공개'),
        post('x', 2, '클로드코드 플러그인 써 봄'),
        post('threads', 3, 'n8n 워크플로 팁'),
        post('threads', 4, 'n8n 워크플로 실수'),
      ],
      seeds,
      10,
    );
    const cc = rows.find((r) => r.phrase === '클로드코드 플러그인');
    const n8n = rows.find((r) => r.phrase === 'n8n 워크플로');
    assert.ok(cc && n8n, JSON.stringify(rows));
    assert.equal(cc.postCount, 2);
    assert.equal(cc.platformCount, 2);
    assert.equal(cc.score, 2.5);
    assert.equal(n8n.score, 2);
    assert.ok(rows.indexOf(cc) < rows.indexOf(n8n));
    assert.deepEqual(cc.platforms, ['threads', 'x']);
  });

});
