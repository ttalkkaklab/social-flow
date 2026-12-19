import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const require = createRequire(import.meta.url);
const { exportChannel } = require('../../skills/channel/references/review-library.js');
const { listChannels, listStoryboards } = require('../../skills/channel/references/serve.js');
const example = readFileSync(new URL('../../skills/channel/references/character-identity-example.md', import.meta.url), 'utf8');
const identityBlock = example.match(/```json\s*\n([\s\S]*?)```/)[1];
const { storyboardHtml } = require('../../skills/storyboard/references/storyboard-html.js');

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'sf-library-'));
  const dir = join(root, 'channel');
  const write = (file, value) => { const p = join(dir, file); mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, value); };
  write('profile.md', '---\nname: Test channel\n---\n');
  write('assets/characters/hero/identity.md', '# Hero\n\n**역할**: Guide <script>alert(1)</script>\n**생김새**: Blue coat\n**목소리**: M1\n\n```json\n{"tts":{"engine":"gemini","voiceId":"Kore","language":"ko","speed":1}}\n```');
  const doc = JSON.parse(identityBlock);
  doc.character.identity.role.value = 'Guide <script>alert(1)</script>';
  doc.character.physical.appearance.value = 'Blue coat';
  write('assets/characters/hero/identity.md', '# Hero\n\n```json\n' + JSON.stringify(doc) + '\n```');
  for (const name of ['body.png', 'face.png', 'back.png', 'extra.png']) write('assets/characters/hero/' + name, name);
  write('episodes/one/storyboard/storyboard.md', '---\nstatus: draft\nseries: Series (1/2)\n---\n# Episode one');
  write('episodes/one/storyboard/scenes.js', 'window.SCENES = [];');
  storyboardHtml(join(dir, 'episodes/one/storyboard'));
  return { root, dir, write, clean: () => rmSync(root, { recursive: true, force: true }) };
}

test('the catalog counts the parent episode once and preserves links to production copies', () => {
  const f = fixture();
  try {
    const md = readFileSync(join(f.dir, 'episodes/one/storyboard/storyboard.md'), 'utf8');
    for (const copy of ['line-test', 'punch-preview']) {
      f.write(`episodes/${copy}/storyboard/storyboard.md`, md);
      f.write(`episodes/${copy}/.work/review-parent`, 'one\n');
    }
    f.write('episodes/line-test/storyboard/storyboard.html', '<html><head></head></html>');
    f.write('episodes/line-test/storyboard/video/take.mp4', 'selected take');
    f.write('episodes/one/.work/nested-test/storyboard/storyboard.md', md);
    f.write('episodes/another-draft/storyboard/storyboard.md', md);
    f.write('episodes/orphan/storyboard/storyboard.md', md);
    f.write('episodes/orphan/.work/review-parent', 'missing');

    const topics = ['another-draft', 'one', 'orphan'];
    assert.deepEqual(listStoryboards(f.root, 'channel').map(board => board.topic).sort(), topics);
    assert.equal(listChannels(f.root)[0].storyboards, topics.length);
    assert.equal(exportChannel(f.dir).episodes, topics.length);
    const index = readFileSync(join(f.dir, 'storyboards/index.html'), 'utf8');
    assert.equal((index.match(/<article\b/g) || []).length, topics.length);
    assert.match(index, /href="one\/index\.html"/);
    assert.doesNotMatch(index, /line-test|punch-preview|nested-test/);
    const scoped = exportChannel(f.dir, { onlyBoard: 'line-test' });
    assert.deepEqual(scoped.changed, [join(f.dir, 'storyboards/line-test/index.html')]);
    assert.equal(scoped.episodes, topics.length);
    assert.equal(readFileSync(join(f.dir, 'storyboards/index.html'), 'utf8'), index);
    assert.equal(readFileSync(join(f.dir, 'episodes/one/storyboard/../../line-test/storyboard/video/take.mp4'), 'utf8'), 'selected take');
  } finally { f.clean(); }
});

test('exports offline characters, indexes and the SAME storyboard shell with relative dependencies', () => {
  const f = fixture();
  try {
    const source = join(f.dir, 'episodes/one/storyboard/storyboard.html');
    const before = readFileSync(source, 'utf8');
    f.write('assets/characters/hero/previs/v1/asset.json', '{}');
    f.write('assets/characters/hero/previs/v1/source.blend', 'local sheet');
    f.write('assets/characters/hero/previs/v2/asset.json', '{}');
    const result = exportChannel(f.dir);
    assert.equal(result.characters, 1);
    assert.equal(result.episodes, 1);
    assert.deepEqual(result.structuralWarnings, []);
    assert.ok(result.contentWarnings.some(w => w.domain === 'image-framing'));
    const detail = readFileSync(join(f.dir, 'assets/characters/hero/index.html'), 'utf8');
    assert.ok(detail.includes('href="previs/v1/source.blend"'));
    assert.ok(!detail.includes('href="previs/v2/source.blend"'));
    for (const name of ['body.png', 'back.png', 'face.png', 'extra.png']) assert.ok(detail.includes(`src="${name}"`));
    assert.ok(detail.includes('Guide &lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(detail.includes('M1'));
    assert.ok(!detail.includes('fetch('));
    assert.ok(detail.includes('캐릭터 시트 목록'));
    assert.ok(detail.includes('class="character-stage" data-kind="face"'));
    assert.equal((detail.match(/class="character-thumb"/g) || []).length, 3);
    assert.equal(result.visualReview, 'not_reviewed');
    assert.ok(existsSync(join(f.dir, 'assets/review/fonts/InterVariable.woff2')));
    assert.ok(readFileSync(join(f.dir, 'assets/characters/index.html'), 'utf8').includes('href="hero/index.html"'));
    const alias = readFileSync(join(f.dir, 'storyboards/one/index.html'), 'utf8');
    assert.ok(alias.includes('<base href="../../episodes/one/storyboard/">'));
    assert.equal(alias.replace(/\n<!-- social-flow:review-library:v1 -->\n<base href="[^"]+">/, ''), before);
    assert.equal(readFileSync(source, 'utf8'), before);
    assert.deepEqual(exportChannel(f.dir, { check: true }).changed, []);
    f.write('assets/characters/hero/identity.md', '# Renamed hero');
    assert.ok(exportChannel(f.dir, { check: true }).changed.length > 0);
    assert.equal(readFileSync(join(f.dir, 'assets/characters/hero/index.html'), 'utf8'), detail);
    exportChannel(f.dir);
    assert.ok(readFileSync(join(f.dir, 'assets/characters/index.html'), 'utf8').includes('Renamed hero'));
  } finally { f.clean(); }
});

test('preflight refuses unowned HTML and symlinked outputs before writing anything', () => {
  const f = fixture();
  try {
    f.write('assets/characters/hero/index.html', '<h1>My handwritten sheet</h1>');
    assert.throws(() => exportChannel(f.dir), /hand-authored/);
    assert.ok(!existsSync(join(f.dir, 'assets/review')));
    rmSync(join(f.dir, 'assets/characters/hero/index.html'));
    mkdirSync(join(f.root, 'outside'));
    symlinkSync(join(f.root, 'outside'), join(f.dir, 'storyboards'));
    assert.throws(() => exportChannel(f.dir), /symlink/);
    assert.ok(!existsSync(join(f.dir, 'assets/review')));
  } finally { f.clean(); }
});

test('an episode-only export and check ignore a sibling draft without a review page', () => {
  const f = fixture();
  try {
    f.write('episodes/two/storyboard/storyboard.md', '# Another draft');
    f.write('episodes/two/storyboard/scenes.js', 'window.SCENES = [];');
    const alias = join(f.dir,'storyboards/one/index.html');
    assert.deepEqual(exportChannel(f.dir,{onlyBoard:'one'}).changed,[alias]);
    const scoped = exportChannel(f.dir,{onlyBoard:'one',check:true});
    assert.deepEqual(scoped.changed,[]);
    assert.deepEqual(scoped.structuralWarnings,[]);
    assert.equal(existsSync(join(f.dir,'storyboards/index.html')),false);
    assert.ok(exportChannel(f.dir,{check:true}).structuralWarnings.some(message=>message.includes('two:')));
    assert.throws(()=>exportChannel(f.dir,{onlyBoard:'two',check:true}),/missing\/unsupported storyboard/);
  } finally { f.clean(); }
});

test('a legacy storyboard copy can be refreshed only when the base tag is its sole change', () => {
  const f = fixture();
  try {
    const canonical = readFileSync(join(f.dir, 'episodes/one/storyboard/storyboard.html'), 'utf8');
    const file = 'storyboards/one/index.html';
    const base = '<base href="../../episodes/one/storyboard/">';
    const legacy = canonical.replace('</head>', base + '\n</head>');
    for (const edited of [legacy + '<!-- editorial note -->', legacy.replace(base, '<base href="/">'), canonical]) {
      f.write(file, edited);
      assert.throws(() => exportChannel(f.dir), /hand-authored/);
      assert.equal(readFileSync(join(f.dir, file), 'utf8'), edited);
    }
    f.write(file, legacy);
    assert.ok(exportChannel(f.dir, { check: true }).changed.includes(join(f.dir, file)));
    assert.equal(readFileSync(join(f.dir, file), 'utf8'), legacy);
    exportChannel(f.dir);
    assert.deepEqual(exportChannel(f.dir, { check: true }).changed, []);
    assert.ok(readFileSync(join(f.dir, 'storyboards/index.html'), 'utf8').includes('href="one/index.html"'));
  } finally { f.clean(); }
});


test('episode cards normalize titles and use only the main rendered thumbnail', () => {
  const f = fixture();
  try {
    rmSync(join(f.dir, 'episodes/one'), { recursive: true });
    const short = 'episodes/ep02-opening';
    const long = 'episodes/ep03-in-depth';
    f.write(short + '/storyboard/storyboard.md', '# EP2 샷 계획');
    f.write(short + '/storyboard/scenario.md', '# Earlier title');
    f.write(short + '/storyboard/scenes.js', [
      "window.FORMAT = 'shorts-9x16';",
      "window.SB_DOC = { title: 'EP2 · Anh ấy nói gì?' };",
      "window.SCENES = [{ visual: { bg: 'images/start.png' } }];",
    ].join('\n'));
    f.write(short + '/storyboard/images/start.png', 'shot');
    f.write(short + '/output/video/cover.jpg', 'extracted video frame');
    f.write(short + '/output/cover/thumbnail-16x9.jpg', 'old format');
    f.write(long + '/storyboard/scenario.md', '# Earlier title');
    f.write(long + '/storyboard/storyboard.md', '---\ntitle: How to Storyboard\n---\n# Draft');
    f.write(long + '/storyboard/scenes.js', "window.FORMAT = 'youtube-long-16x9'; window.SCENES = [];");
    storyboardHtml(join(f.dir, short, 'storyboard'));
    storyboardHtml(join(f.dir, long, 'storyboard'));
    f.write(long + '/output/cover/thumbnail-16x9.png', 'imported cover');
    f.write(long + '/output/cover/thumbnail-16x9-b.jpg', 'variant');
    const index = () => readFileSync(join(f.dir, 'storyboards/index.html'), 'utf8');
    exportChannel(f.dir);
    const shortCard = index().match(/<article[^>]+ep02-opening.*?<\/article>/)?.[0];
    assert.match(shortCard, /<h2>EP02 · Anh ấy nói gì\?<\/h2>/);
    assert.match(shortCard, /No thumbnail/);
    assert.doesNotMatch(shortCard, /<img/);
    assert.match(index(), /<h2>EP03 · How to Storyboard<\/h2>/);
    assert.match(index(), /src="\.\.\/episodes\/ep03-in-depth\/output\/cover\/thumbnail-16x9\.png"/);
    f.write(long + '/output/cover/thumbnail-16x9.jpg', 'main cover');
    exportChannel(f.dir);
    assert.match(index(), /src="\.\.\/episodes\/ep03-in-depth\/output\/cover\/thumbnail-16x9\.jpg"/);
    assert.match(readFileSync(join(f.dir, 'index.html'), 'utf8'), /src="episodes\/ep03-in-depth\/output\/cover\/thumbnail-16x9\.jpg"/);
  } finally { f.clean(); }
});

test('background details show both camera panels without a legacy imageUrl', () => {
  const f = fixture();
  try {
    f.write('episodes/one/storyboard/front.png', 'front');
    f.write('episodes/one/storyboard/back.png', 'back');
    f.write('episodes/one/storyboard/scenes.js', 'window.SCENES = []; window.SB_DOC = ' + JSON.stringify({
      locations: [{ id: 'room', name: 'Room', panels: { front: 'front.png', back: 'back.png' } }],
    }) + ';');
    exportChannel(f.dir);
    const { detailFilename } = require('../../skills/storyboard/references/location-assets.js');
    const html = readFileSync(join(f.dir, 'assets/locations/details', detailFilename('one', 'room')), 'utf8');
    assert.match(html, /src="[^"\n]*front\.png"/);
    assert.match(html, /src="[^"\n]*back\.png"/);
  } finally { f.clean(); }
});

test('a channel-shared background lists before episode sheets with its own panels', () => {
  const f = fixture();
  try {
    f.write('assets/locations/beach/front.png', 'front');
    f.write('assets/locations/beach/back.png', 'back');
    f.write('assets/locations/beach/background.json', JSON.stringify({ name: 'Beach', layout: 'Sea north', panels: { front: 'front.png', back: 'back.png' } }));
    f.write('assets/locations/broken/background.json', '{');
    const result = exportChannel(f.dir);
    assert.ok(result.structuralWarnings.some(w => w.includes('broken/background.json')));
    const index = readFileSync(join(f.dir, 'assets/locations/index.html'), 'utf8');
    assert.match(index, /src="beach\/front\.png"/);
    assert.ok(!index.includes('검토 HTML 미등록'));
    const { detailFilename } = require('../../skills/storyboard/references/location-assets.js');
    const html = readFileSync(join(f.dir, 'assets/locations/details', detailFilename('', 'beach')), 'utf8');
    assert.match(html, /src="\.\.\/beach\/back\.png"/);
  } finally { f.clean(); }
});

test('exports Storyboard -> Novels submenu, catalog, and self-contained offline novel detail views', () => {
  const f = fixture();
  try {
    f.write('novels/dawn-book/book.json', JSON.stringify({
      schemaVersion: 1,
      bookId: '00000000-0000-4000-8000-000000000001',
      slug: 'dawn-book',
      revision: 1,
      metadata: { title: '새벽의 소설', subtitle: '합본 1권', author: '작가', language: 'ko', synopsis: '에피소드 합본 시놉시스.' },
      chapters: [{
        chapterId: '00000000-0000-4000-8000-000000000002',
        order: 1,
        file: 'chapters/c1.md',
        title: '1화. 시작',
        authorNote: '작가의 말 테스트',
        metrics: { charsNoSpaces: 3400, words: 820 },
      }],
      targets: ['epub-generic', 'novelpia'],
      cover: { serialPath: 'cover/serial.png' },
      latestReleaseId: 'r1-test',
      updatedAt: '2026-12-19T00:00:00Z',
    }));
    f.write('novels/dawn-book/chapters/c1.md', '첫 문단 <script>alert(1)</script>\n\n둘째 문단.');
    f.write('novels/dawn-book/cover/serial.png', 'png-bytes');

    const result = exportChannel(f.dir);
    assert.equal(result.novels, 1);

    const sbIndex = readFileSync(join(f.dir, 'storyboards/index.html'), 'utf8');
    assert.ok(sbIndex.includes('class="review-subnav"'));
    assert.ok(sbIndex.includes('href="novels/index.html"'));

    const novelIndex = readFileSync(join(f.dir, 'storyboards/novels/index.html'), 'utf8');
    assert.ok(novelIndex.includes('새벽의 소설'));
    assert.ok(novelIndex.includes('href="dawn-book/index.html"'));
    assert.ok(novelIndex.includes('src="dawn-book/cover.png"'));
    assert.ok(!novelIndex.includes('/files/'));

    const detail = readFileSync(join(f.dir, 'storyboards/novels/dawn-book/index.html'), 'utf8');
    assert.ok(detail.includes('1화. 시작'));
    assert.ok(detail.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
    assert.ok(!detail.includes('<script>alert(1)'));
    assert.ok(detail.includes('작가의 말 테스트'));
    assert.ok(detail.includes('r1-test'));
    assert.ok(existsSync(join(f.dir, 'storyboards/novels/dawn-book/cover.png')));
  } finally { f.clean(); }
});
