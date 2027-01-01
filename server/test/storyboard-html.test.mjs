import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
const require = createRequire(import.meta.url);
const { FONT_ASSETS } = require('../../skills/channel/references/review-fonts.js');
const review = require('../../skills/storyboard/references/video-production.js');
const { storyboardHtml } = require('../../skills/storyboard/references/storyboard-html.js');

test('cycle exports follow linked turns, ignore micro changes and flag stale shot membership', t => {
  const {readCycles} = require('../../skills/storyboard/references/story-cycles.js');
  const dir = mkdtempSync(join(tmpdir(),'story-cycles-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  assert.deepEqual(readCycles(dir,{}).missingIntent,[]);
  const legacy = {SCENES:[{shot:{feel:'wait',info:'key'}},{shot:{}},{type:'outro'}]};
  assert.deepEqual(readCycles(dir,legacy).missingIntent,['#shot-2']);
  const board = {SCENES:['a','b','c'].map(id=>({id}))};
  assert.deepEqual(readCycles(dir,board).missingIntent,['a','b','c']);
  const turns = ['micro','cycle','major'].map((level,i)=>({level,question:'Now?',shots:[board.SCENES[i].id]}));
  assert.deepEqual(readCycles(dir,board,{turns}).cycles.map(c=>c.shotIds),[['a','b'],['c']]);
  turns[2].shots=['b'];
  assert.equal(readCycles(dir,board,{turns}).cycles,undefined);
  const step = {text:'A clue',shots:['a']};
  const cycle = {id:'c1',actor:'A',title:'<one>',shotIds:['a','b','c'],goal:step,attempt:step,discovery:step,judgment:step,choice:step,consequence:step};
  writeFileSync(join(dir,'story-cycles.json'),JSON.stringify({version:1,cycles:[cycle]}));
  assert.deepEqual(readCycles(dir,board).missingIntent,['a','b','c']);
  board.SCENES.reverse();
  assert.match(readCycles(dir,board).issue,/cycle_order/);
  board.SCENES = [{id:'a'},{id:'c'},{id:'b',type:'broll',after:0},{type:'outro'}];
  assert.deepEqual(readCycles(dir,board).cycles[0].shotIds,['a','b','c']);
  writeFileSync(join(dir,'story-cycles.json'),'{');
  assert.ok(readCycles(dir,board).issue);
});

test('localized copy is escaped while media attributes and source stay unchanged', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const source = template.slice(template.indexOf('  function esc(s)'), template.indexOf('  function strip(s)'));
  const CONTENT = require('../../skills/storyboard/references/review-localization.js').reader({ version: 1, sourceLanguage: 'vi', languages: ['vi', 'ja'], entries: [
    { source: 'Xin chào', translations: { ja: '<img src=x onerror=alert(1)>' } },
    { source: '../speech.wav', translations: { ja: 'wrong-path' } },
  ] }, 'ja');
  const result = runInNewContext(source + '\n[copy("Xin chào"), esc("../speech.wav")]', { CONTENT });
  assert.equal(result[0], '&lt;img src=x onerror=alert(1)&gt;');
  assert.equal(result[1], '../speech.wav');
});

test('bound video displays before assembly, while explicit edit cuts retain their ranges', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const start = template.indexOf('  function productionCutsHtml(s)');
  const source = template.slice(start, template.indexOf('  function camOf(s)', start));
  const render = shot => runInNewContext(source + '\nproductionCutsHtml(shot)', {
    shot, LANG: 'en', WIDE: true,
    esc: v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;'),
  });
  const shot = { duration: 2, visual: { video: { clip: '../.work/video/native.mp4' } } };
  for (const productionPlan of [undefined, { cuts: [] }]) {
    const html = render({ ...shot, productionPlan });
    assert.match(html, /<video src="\.\.\/\.work\/video\/native\.mp4" controls/);
    assert.match(html, /class="production-cut-error" hidden/);
    assert.doesNotMatch(html, /ontimeupdate=/); // Full source, never truncate to the authored estimate.
  }
  shot.visual.video.clip = '/Volumes/data/replacement.mp4';
  assert.match(render(shot), /src="\/Volumes\/data\/replacement\.mp4"/);
  shot.productionPlan = { cuts: [
    { kind: 'generated_video', path: '../edit/a.mp4', start: 1, seconds: 2 },
    { kind: 'generated_video', path: '../edit/b.mp4', start: 0, seconds: 3 },
  ] };
  const edit = render(shot);
  assert.equal((edit.match(/<video /g) || []).length, 2);
  assert.equal((edit.match(/preload="none"/g) || []).length, 2);
  const handlers = [...edit.matchAll(/onloadedmetadata="([^"]+)"/g)];
  const seeks = [];
  for (const [index, start] of [1, 0].entries()) {
    const video = { duration: 4, dataset: { start, end: 3 },
      get currentTime() { return 0; }, set currentTime(value) { seeks.push(value); } };
    runInNewContext('(function(){' + handlers[index][1].replaceAll('&lt;', '<') + '}).call(video)', { video });
  }
  assert.deepEqual(seeks, [1]);
  assert.match(edit, /data-start="1" data-end="3"/);
  assert.doesNotMatch(edit, /replacement\.mp4/);
  shot.productionPlan.cuts[0].seconds = undefined;
  assert.match(render(shot), /class="production-cut-error">/); // Invalid explicit ranges stay visible.
  assert.equal(render({ visual: { video: { prompt: 'planned only' } } }), '');
  for (const path of ['javascript:evil.mp4', ' https://example.test/x.mp4', '\njavascript:alert(1)//.svg',
    'h\nttps://example.test/x.mp4', '\\\\example.test\\x.mp4', '/\\example.test/x.svg']) {
    assert.doesNotMatch(render({ visual: { video: { clip: path } } }), /<(?:video|a|img)\b/);
    assert.doesNotMatch(render({ productionPlan: { cuts: [{ path, start: 0, seconds: 1 }] } }), /<(?:video|a|img)\b/);
  }
});

test('a stale scene edit cannot become the latest shot or a final video by matching a fallback path', t => {
  const dir = mkdtempSync(join(tmpdir(),'scene-edit-gallery-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const edit = {path:'mix.mp4',shots:['first','second'],sha256:createHash('sha256').update('mix').digest('hex'),
    sourceSha256:['a'.repeat(64),'b'.repeat(64)]};
  writeFileSync(join(dir,edit.path),'mix');
  const DOC = {scenePlayback:{2:edit}}, SCENES = edit.shots.map(id => ({id,scene:2}));
  const report = review.read(dir,{SCENES,SB_DOC:DOC,STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[{no:2}]}});
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url),'utf8');
  const section = (start,end) => template.slice(template.indexOf(start),template.indexOf(end,template.indexOf(start)));
  const gallery = section('  function sceneNoteHead','  function shotBodyHtml') +
    'var h = "", players = scenePlayers(grp, []);' +
    section('      var scLen = dir?.h3Pacing','      // A shot-video scene runs') +
    section('      var takes = shotUnits ?', '      var settings = sceneSettingsHtml') + 'h';
  const render = () => runInNewContext(gallery, {
    window:{VIDEO_PRODUCTION_REVIEW:review,VIDEO_PRODUCTION:report,REVIEW_SCENE_TAKES:report.sceneTakes,
      SCENE_PARTS:require('../../skills/storyboard/references/scene-parts.js')},
    grp:{scene:2,reviewNo:1,items:SCENES.map((s,i)=>({s,i}))},DOC,SCENES,dir:null,shotUnits:true,
    LANG:'en',WIDE:true,safeSrc:v=>v||'',esc:String,T:{sceneNamed:n=>'Scene '+n,shotCap:n=>'Shot '+n},
  });
  assert.doesNotMatch(render(),/mix\.mp4|Final video/);
  report.sceneTakes['2-first'].takes.push({clip:edit.path,scope:'scene'});
  report.candidates.push({sceneNo:2,shotIds:edit.shots,clip:edit.path,status:'completed',selected:true});
  assert.doesNotMatch(render(),/mix\.mp4|Final video/);
  report.sceneEdits = {2:structuredClone(edit)};
  assert.match(render(),/Final video.*data-take-src="mix\.mp4"/s);
  edit.sourceSha256.reverse();
  assert.doesNotMatch(render(),/mix\.mp4|Final video/);
  report.sceneTakes['2-first'].takes.push({clip:'earlier.mp4',scope:'previous'});
  assert.match(render(),/No video for the current scene edit.*class="take-history".*data-take-src="earlier\.mp4"/s);
  report.sceneTakes['2-second'].takes.push({clip:'current.mp4',scope:'take'});
  assert.match(render(),/Latest video.*data-take-src="current\.mp4".*class="take-history".*data-take-src="earlier\.mp4"/s);
  const first = report.sceneTakes['2-first'].takes;
  first.unshift({clip:'earlier.level1.mp4',scope:'upscale',previous:true});
  first.push({clip:'first-current.mp4',scope:'take'});
  assert.match(render(),/Latest video.*data-take-src="first-current\.mp4".*class="take-history"/s);
  first.unshift({clip:'first-current.level1.mp4',scope:'upscale'});
  assert.match(render(),/Latest video.*data-take-src="first-current\.level1\.mp4".*class="take-history"/s);
  first.at(-1).selected = true;
  assert.match(render(),/Final video.*data-take-src="first-current\.mp4".*class="take-history"/s);
});

test('HTML creation and refresh keep one design while preserving episode metadata', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sf-board-html-'));
  try {
    // No scenes, credentials, or network are required to create the review shell.
    assert.equal(storyboardHtml(dir).length, 36 + FONT_ASSETS.length);
    assert.ok(existsSync(join(dir, 'lighting-contract.js')));
    assert.ok(existsSync(join(dir, 'shot-moments.js')));
    assert.ok(existsSync(join(dir, 'episode-review-tabs.js')));
    assert.ok(existsSync(join(dir, 'scene-takes-data.js')));
    assert.ok(existsSync(join(dir, 'story-performance.js')));
    const reviewWindow = {};
    runInNewContext(readFileSync(join(dir,'scene-acting.js'),'utf8'), {window:reviewWindow});
    assert.equal(typeof reviewWindow.SCENE_ACTING.planScenePerformance, 'function');
    assert.ok(existsSync(join(dir, 'scene-parts.js')));
    assert.ok(existsSync(join(dir,'audience-review-data.js')));
    assert.ok(existsSync(join(dir, 'ttalkkak-story.svg')));
    const file = join(dir, 'storyboard.html');
    const original = readFileSync(file, 'utf8');
    const title = '<title>Episode $& — 로컬 검토</title>';
    const metadata = '/* ✎ SB_DOC BEGIN */\nwindow.SB_DOC = { core: "$& keeps its text" };\n/* ✎ SB_DOC END */';
    const edited = original.replace(/^<title>[^]*?<\/title>/m, () => title)
      .replace(/\/\* ✎ SB_DOC BEGIN[^]*?\/\* ✎ SB_DOC END \*\//, () => metadata);
    writeFileSync(file, edited);
    assert.deepEqual(storyboardHtml(dir, true), []);
    writeFileSync(file, edited.replace('--bg: var(--ds-canvas)', '--bg: #000000'));
    writeFileSync(join(dir, 'render-routing.js'), 'stale runtime');
    assert.deepEqual(storyboardHtml(dir, true), ['storyboard.html', 'render-routing.js']);
    storyboardHtml(dir);
    assert.equal(readFileSync(file, 'utf8'), edited);
    assert.deepEqual(storyboardHtml(dir, true), []);
    writeFileSync(file, edited.replace('width=device-width', 'width=1920'));
    assert.deepEqual(storyboardHtml(dir, true), ['storyboard.html']);
    storyboardHtml(dir);
    assert.equal(readFileSync(file, 'utf8'), edited);
    assert.ok(readFileSync(file, 'utf8').includes('<meta name="viewport" content="width=device-width, initial-scale=1">'));
    assert.ok(!existsSync(join(dir, 'scenes.js')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('check is read-only and malformed existing metadata is preserved for repair', () => {
  const root = mkdtempSync(join(tmpdir(), 'sf-board-html-check-'));
  try {
    const dir = join(root, 'storyboard');
    assert.equal(storyboardHtml(dir, true).length, 36 + FONT_ASSETS.length);
    assert.equal(existsSync(dir), false);
    storyboardHtml(dir);
    const file = join(dir, 'storyboard.html');
    const broken = '<title>Keep this</title>\ncustom metadata without markers';
    writeFileSync(file, broken);
    assert.throws(() => storyboardHtml(dir), /SB_DOC/);
    assert.equal(readFileSync(file, 'utf8'), broken);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// Board values come from model output and web research; the review page opens in the owner's browser.
test('review HTML never turns javascript: or data: board values into links', () => {
  const template = readFileSync(new URL('../../skills/storyboard/references/storyboard-html-template.html', import.meta.url), 'utf8');
  const safeSrc = runInNewContext('(' + template.match(/function safeSrc\(src\) \{[^\n]*\}/)[0] + ')');
  for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:x', 'data:text/html,x', '//evil.example/a.png', 'a\u0000.png'])
    assert.equal(safeSrc(bad), '', bad);
  assert.equal(safeSrc('../media/room.png'), '../media/room.png');
  const start = template.indexOf('  function locationSheetsHtml(');
  const sheets = template.slice(start, template.indexOf('  h += locationSheetsHtml', start));
  const context = { window: {}, LANG: 'ko', esc: v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;'),
    doc: { locations: [{ id: 'room', name: 'room', imageUrl: 'javascript:alert(1)', sheetPath: 'data:text/html,unsafe' }] }, shots: [] };
  const render = () => runInNewContext(sheets + '\nlocationSheetsHtml(doc, shots)', context);
  assert.doesNotMatch(render(), /(?:src|href)="(?:javascript|data):/);
  context.doc.locations[0].imageUrl = '../media/room.png';
  assert.match(render(), /src="\.\.\/media\/room\.png"/);
  context.doc.locations[0].panels = { front: '../media/front.png', back: '../media/back.png' };
  assert.match(render(), /src="\.\.\/media\/front\.png"/);
  assert.match(render(), /src="\.\.\/media\/back\.png"/);
  assert.doesNotMatch(render(), /src="\.\.\/media\/room\.png"/);
  context.doc.locations[0].panels.back = 'javascript:alert(1)';
  assert.doesNotMatch(render(), /(?:src|href)="javascript:/);
  context.doc.locations[0].panels = { 'approach-front': '../media/approach.png', 'hall-front': '../media/hall.png' };
  context.window.LOCATION_REVIEW = [{ sheet: true, id: 'room', revision: 2, cameraId: 'hall-front', blend: '../../../assets/locations/room/v2/source.blend',
    cameras: { 'hall-front': {} }, states: { open: { label: 'Open' } },
    frames: { 'hall-front': { camera: 'hall-front', stateId: 'open', path: 'survey/hall-front.png' }, plan: { camera: 'plan', stateId: 'open', path: 'survey/plan.png' } } }];
  const zoned = render();
  assert.match(zoned, /class="cs-stage loc-stage"><img src="\.\.\/media\/hall\.png"/);
  assert.match(zoned, /src="\.\.\/media\/approach\.png"/);
  assert.match(zoned, /href="\.\.\/\.\.\/\.\.\/assets\/locations\/room\/v2\/source\.blend">Blender v2 \(\.blend\)/);
  assert.doesNotMatch(zoned, /추가 각도 plan/);
  context.window.LOCATION_REVIEW[0].blend = 'javascript:alert(1)';
  assert.doesNotMatch(render(), /href="javascript:/);
});
