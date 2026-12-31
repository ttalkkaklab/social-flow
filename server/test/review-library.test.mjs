import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const require = createRequire(import.meta.url);
const { exportChannel } = require('../../skills/channel/references/review-library.js');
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
    assert.ok(result.contentWarnings.some(w => w.domain === 'image-slot' && /side: missing shared side reference/.test(w.message)));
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

test('a single episode refresh repairs both indexes without exporting sibling sheets or listing production copies', () => {
  const f = fixture();
  try {
    const index = join(f.dir, 'storyboards/index.html'), home = join(f.dir, 'index.html');
    const read = file => readFileSync(file, 'utf8');
    const writeBoard = (topic, title) => {
      f.write(`episodes/${topic}/storyboard/scenes.js`, 'window.FORMAT = "shorts-9x16"; window.SCENES = []; window.SB_DOC = {series:"Season 2"}; window.STORY = ' + JSON.stringify({title}) + ';');
      f.write(`episodes/${topic}/storyboard/storyboard.html`, '<html><head></head><body></body></html>');
    };
    writeBoard('s2e2-early', 'Early');
    exportChannel(f.dir);
    const before = read(index);
    f.write('assets/characters/hero/index.html', '<p>Private notes</p>');
    f.write('episodes/s2e2-early/storyboard/storyboard.html', '<html><head></head><body>Revised</body></html>');
    writeBoard('s2e10-late', 'Late');
    f.write('episodes/s2e10-late/output/publish-log.md', '# Posted');
    writeBoard('s2e10-take', 'Duplicate');
    f.write('episodes/s2e10-take/.work/review-parent', 's2e10-late\n');
    const refresh = (check, onlyBoard = 's2e10-late') => exportChannel(f.dir, {onlyBoard, check});
    const expected = [index, home, join(f.dir, 'storyboards/s2e10-late/index.html')].sort();
    assert.deepEqual(refresh(true).changed.sort(), expected);
    assert.equal(read(index), before);
    assert.deepEqual(refresh(false).changed.sort(), expected);
    assert.deepEqual(refresh(true).changed, []);
    assert.deepEqual([...read(index).matchAll(/<h2>(.*?)<\/h2>/g)].map(m => m[1]), ['EP10 · Late', 'EP02 · Early', 'Episode one']);
    assert.ok(read(index).includes('href="s2e10-late/index.html"'));
    assert.ok(read(home).includes('href="storyboards/s2e10-late/index.html"'));
    assert.ok(read(index).includes('data-series="Season 2"'));
    assert.ok(read(home).includes('data-en="Published"'));
    assert.equal(refresh(false, 's2e10-take').episodes, 3);
    assert.ok(!read(index).includes('s2e10-take'));
    assert.ok(!read(home).includes('s2e10-take'));
    assert.ok(!read(join(f.dir, 'storyboards/s2e2-early/index.html')).includes('Revised'));
    writeBoard('s2e10-late', 'New & improved');
    assert.deepEqual(refresh(true).changed.sort(), [index, home].sort());
    refresh(false);
    for (const file of [index, home]) assert.ok(read(file).includes('EP10 · New &amp; improved'));
    f.write('storyboards/index.html', '<h1>Keep this</h1>');
    assert.throws(() => refresh(false), /hand-authored/);
    assert.equal(read(index), '<h1>Keep this</h1>');
  } finally { f.clean(); }
});

test('copies share one card and count without merging other seasons, formats or compilations', () => {
  const f = fixture();
  try {
    const { listChannels, listStoryboards } = require('../../skills/channel/references/serve.js');
    const add = (topic, {title = 'Key', source, format = 'shorts-9x16', series, shots = []} = {}) => {
      f.write(`episodes/${topic}/storyboard/scenes.js`, 'window.FORMAT = ' + JSON.stringify(format) +
        '; window.SCENES = ' + JSON.stringify(shots) + '; window.SB_DOC = ' + JSON.stringify({title, series, topic: source}) + ';');
      f.write(`episodes/${topic}/storyboard/storyboard.html`, '<html><head></head><body></body></html>');
    };
    const shots = [{id:'a', summary:'Find the key'}, {id:'b', summary:'Open the door'}];
    add('s2e01-key', {shots});
    add('s2e01-key-action-016', {title:'Old headline', shots});
    add('s2e1-key-copy', {title: 'Draft'});
    add('s2e01-shot-19', {source: 's2e1-key-copy', title: 'Alternate framing'});
    add('s2e01-shot-20', {source: 's2e01-key-action-016', title: 'Earlier framing'});
    add('s2e01-renamed');
    add('s2e01-wide', {format:'youtube-long-16x9'});
    add('s2e01-omnibus');
    add('s3e01-key');
    add('s2e01-other', {title:'Another release', shots:[...shots].reverse()});
    add('s2e01-other-series', {series:'Another series'});
    add('second-copy');
    add('third-copy');
    f.write('episodes/second-copy/.work/review-parent', 's2e01-key');
    f.write('episodes/third-copy/.work/review-parent', 'second-copy');
    f.write('episodes/not-written/storyboard/cast.json', '{}');
    const expected = ['one','s2e01-key','s2e01-wide','s2e01-omnibus','s3e01-key','s2e01-other','s2e01-other-series'].sort();
    assert.deepEqual(listStoryboards(f.root, 'channel').map(b => b.topic).sort(), expected);
    assert.equal(listChannels(f.root)[0].storyboards, expected.length);
    exportChannel(f.dir);
    const index = join(f.dir, 'storyboards/index.html');
    const before = readFileSync(index, 'utf8');
    assert.equal((before.match(/<article /g) || []).length, expected.length);
    assert.equal(exportChannel(f.dir, {onlyBoard:'s2e01-shot-19'}).episodes, expected.length);
    assert.equal(readFileSync(index, 'utf8'), before);
    assert.ok(existsSync(join(f.dir, 'storyboards/s2e01-shot-19/index.html')));
    assert.ok(existsSync(join(f.dir, 'episodes/third-copy/storyboard/scenes.js')));
  } finally { f.clean(); }
});

test('copied source chains converge on a readable board and preserve ranges and languages', () => {
  const f = fixture();
  try {
    const { listStoryboards } = require('../../skills/channel/references/serve.js');
    const add = (topic, title, source, snapshot, language) => {
      const settings = snapshot && {snapshot: join(f.dir, 'episodes', snapshot, '.work/model-settings.json')};
      const data = { SCENES: [], SB_DOC: {title, topic: source}, STORY: {language}, PRODUCTION: {projectSettings: settings} };
      f.write(`episodes/${topic}/storyboard/scenes.js`, 'Object.assign(window, ' + JSON.stringify(data) + ');');
      f.write(`episodes/${topic}/storyboard/storyboard.html`, '<html><head></head><body></body></html>');
    };
    add('ep01-alt-cut', 'Alt cut', 'ep01-v1', 'ep01-main');
    add('ep01-v1', 'Earlier', 'ep01-main');
    add('ep01-main', 'Main', undefined, undefined, 'ko');
    add('ep01-04-full', 'Main', 'ep01-main');
    add('ep01-ep04-recap', 'Main', 'ep01-main');
    add('ep01-main-en', 'Main', 'ep01-main');
    add('ep01-localized', 'Main', 'ep01-main', undefined, 'vi');
    add('ep02-key', 'Key', 'ep02-key-draft');
    f.write('episodes/ep02-key-draft/storyboard/storyboard.md', '# Draft');
    add('ep2-key', 'Key');
    f.write('episodes/ep03-key/storyboard/storyboard.md', '# Notes');
    add('ep03-key-copy', 'Ready');
    add('ep04-original-v3', 'Published');
    add('ep04-alt', 'Alternate', 'ep04-original-v3');
    add('ep04-original-v3-copy', 'Draft');
    add('ep04-shot', 'Detail', 'ep04-original-v3-copy', 'ep04-original-v3');
    add('guide', 'Guide');
    add('guide-backup', 'Older');
    const expected = ['one', 'ep01-main', 'ep01-04-full', 'ep01-ep04-recap', 'ep01-main-en',
      'ep01-localized', 'ep02-key', 'ep03-key-copy', 'ep04-original-v3', 'guide'].sort();
    const topics = () => listStoryboards(f.root, 'channel').map(b => b.topic).sort();
    assert.deepEqual(topics(), expected);
    f.write('episodes/ep03-key/storyboard/scenes.js', 'window.SCENES = [];');
    const refresh = check => exportChannel(f.dir, {onlyBoard:'ep03-key', refreshShell:true, check});
    refresh(false);
    assert.deepEqual(refresh(true).changed, []);
    assert.ok(readFileSync(join(f.dir, 'storyboards/index.html'), 'utf8').includes('href="ep03-key/index.html"'));
    assert.deepEqual(topics(), expected.map(t => t === 'ep03-key-copy' ? 'ep03-key' : t));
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

test('offline location strips keep distinct files, merge aliases and work without a bound set', () => {
  const f = fixture();
  try {
    const { detailFilename } = require('../../skills/storyboard/references/location-assets.js');
    const place = (id, panels) => f.write(`assets/locations/${id}/background.json`, JSON.stringify({
      id, name: 'Alley & studio', description: 'View <from> inside', panels,
    }));
    const detail = id => readFileSync(join(f.dir, 'assets/locations/details', detailFilename('', id)), 'utf8');
    place('room', {front:'one view.png', back:'one view.png'});
    place('alley', {front:'front.png', back:'back.png'});
    place('empty', {});
    for (const path of ['room/one view.png', 'alley/front.png', 'alley/back.png']) f.write('assets/locations/' + path, 'panel');
    exportChannel(f.dir);
    const room = detail('room');
    assert.equal((room.match(/href="..\/room\/one%20view.png"/g) || []).length, 1);
    assert.match(room, /data-en="Front camera".*data-en="Back camera"/);
    assert.ok(room.indexOf('class="location-track"') < room.indexOf('View &lt;from&gt; inside'));
    assert.equal((detail('alley').match(/<figure>/g) || []).length, 2);
    assert.doesNotMatch(detail('empty'), /<figure>|id="location-viewer-host"/);
    assert.deepEqual(exportChannel(f.dir, {check:true}).changed, []);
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
