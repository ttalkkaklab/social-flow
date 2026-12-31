import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const captions = require('../../skills/storyboard/references/previz-captions.js');

let chrome;
try { chrome = require('../../skills/storyboard/references/location-guide.js').chrome(); } catch { /* the drawing case needs a browser */ }

const board = () => ({
  STORY: { language: 'vi' }, SB_DOC: { characters: [{ id: 'bo', name: 'Bơ' }] },
  SCENES: [
    { id: 's0001', scene: 1, summary: 'Bơ bước vào.' },
    { id: 's0002', scene: 1, performance: [{ kind: 'action', text: 'Bơ looks up.' }, { kind: 'dialogue', character: 'bo', group: 1 }],
      narration: [{ id: 'a', speaker: 'bo', delivery: 'on_screen', tts: 'Chị cười hả?', spokenSeconds: 1 }] },
    { id: 's0003', scene: 2, narration: [
      { id: 'b', speaker: 'bo', delivery: 'on_screen', tts: 'مرحبا بك', spokenSeconds: 3 },
      { id: 'c', speaker: 'bo', delivery: 'on_screen', tts: 'Đi thôi.', spokenSeconds: 3 }] },
  ],
});
const reel = { fps: 24, sha256: 'picture', shots: [{ shotId: 's0001', frames: 48 }, { shotId: 's0002', frames: 72 }, { shotId: 's0003', frames: 48 }] };
const folder = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'captions-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const translate = (dir, entries) => fs.writeFileSync(path.join(dir, 'review-localization.json'), JSON.stringify({ version: 1, sourceLanguage: 'vi',
  languages: ['vi', 'ko'], entries: Object.entries(entries).map(([source, ko]) => ({ source, translations: { ko } })) }));

test('every frame carries its shot, every line stays on screen and missing translations are named', t => {
  const dir = folder(t);
  translate(dir, { 'Chị cười hả?': '누나 웃었어요?', 'Bơ bước vào.': '버가 들어온다.', 'Bơ': '버' });
  const plan = captions.captionPlan(board(), dir, reel, 'ko');
  assert.equal(plan.cues[0].from, 0);
  assert.equal(plan.cues.at(-1).to, 168);
  assert.ok(plan.cues.every((cue, i) => cue.to > cue.from && (!i || cue.from === plan.cues[i - 1].to)));
  assert.deepEqual(plan.cues[0], { shotId: 's0001', scene: 1, from: 0, to: 48, summary: '버가 들어온다.' });
  // The untimed look before the line leaves its cue at the opening instead of losing it.
  assert.deepEqual(plan.cues.find(cue => cue.text === '누나 웃었어요?'), { shotId: 's0002', scene: 1, from: 48, to: 90, speaker: '버', text: '누나 웃었어요?' });
  // Six seconds of speech in a two-second shot: both lines are kept and the shot is reported.
  assert.deepEqual(plan.cues.filter(cue => cue.shotId === 's0003').map(cue => cue.text), ['مرحبا بك', 'Đi thôi.']);
  assert.deepEqual(plan.tight, ['s0003']);
  assert.deepEqual(plan.untranslated.map(row => row.text), ['مرحبا بك', 'Đi thôi.']);
  assert.deepEqual(captions.captionPlan(board(), dir, reel, undefined).untranslated, []);
});

test('unusual boards keep their frames, names and scripts straight', t => {
  const dir = folder(t), win = board();
  // More lines than room: no cue may reach into the next shot.
  win.SCENES[0].narration = ['Một.', 'Hai.', 'Ba.'].map((tts, i) => ({ id: 'x' + i, speaker: 'bo', delivery: 'on_screen', tts, spokenSeconds: 1 }));
  win.SB_DOC.characters = { bo: { name: 'Bơ' } };
  const short = { ...reel, shots: [{ shotId: 's0001', frames: 2 }, { shotId: 's0002', frames: 24 }] };
  const plan = captions.captionPlan(win, dir, short, 'ko');
  assert.ok(plan.cues.every((cue, i) => cue.to > cue.from && cue.from === (i ? plan.cues[i - 1].to : 0)));
  assert.equal(plan.cues.filter(cue => cue.shotId === 's0001').at(-1).to, 2);
  // A missing summary or name is shown in the source language and reported.
  assert.deepEqual(captions.captionPlan(board(), dir, reel, 'ko').untranslated.slice(0, 3).map(row => row.text), ['Bơ bước vào.', 'Bơ', 'Chị cười hả?']);
  const chinese = { STORY: { language: 'zh-Hans' }, SCENES: [{ id: 's0001', scene: 1, summary: '火车开了。' }] };
  fs.writeFileSync(path.join(dir, 'review-localization.json'), JSON.stringify({ version: 1, sourceLanguage: 'zh-Hans', languages: ['zh-Hans', 'zh-Hant'],
    entries: [{ source: '火车开了。', translations: { 'zh-Hant': '火車開了。' } }] }));
  assert.equal(captions.captionPlan(chinese, dir, { fps: 24, shots: [{ shotId: 's0001', frames: 24 }] }, 'zh-Hant').cues[0].summary, '火車開了。');
});

test('scripts decide whether a translation is needed', () => {
  assert.deepEqual([['ko', 'ko-KR'], ['zh', 'zh-Hans'], ['zh', 'zh-Hant'], ['vi', 'ko'], ['ko', undefined]].map(pair => captions.sameLanguage(...pair)),
    [true, true, false, false, false]);
});

test('a language read from a board cannot name another file', async t => {
  const dir = folder(t);
  fs.writeFileSync(path.join(dir, 'animatic.mp4'), 'clean');
  await assert.rejects(captions.write(board(), dir, { ...reel, clip: 'animatic.mp4' }, 'ko/../animatic'), /subtitle language/);
  assert.equal(fs.readFileSync(path.join(dir, 'animatic.mp4'), 'utf8'), 'clean');
});

test('a changed line, translation or picture retires the subtitled copy', t => {
  const dir = folder(t), win = board();
  translate(dir, { 'Chị cười hả?': '누나 웃었어요?' });
  fs.writeFileSync(path.join(dir, 'animatic.ko.mp4'), 'movie');
  const saved = { ...reel, captioned: { clip: 'animatic.ko.mp4', language: 'ko', sha256: '3b3d6d1f', key: captions.captionKey(reel.sha256, captions.captionPlan(win, dir, reel, 'ko')) } };
  saved.captioned.sha256 = require('node:crypto').createHash('sha256').update('movie').digest('hex');
  assert.ok(captions.current(win, dir, saved));
  assert.equal(captions.current(win, dir, { ...saved, sha256: 'another picture' }), undefined);
  const edited = board();
  edited.SCENES[1].narration[0].tts = 'Chị khóc hả?';
  assert.equal(captions.current(edited, dir, saved), undefined);
  translate(dir, { 'Chị cười hả?': '누나 방금 웃었죠?' });
  assert.equal(captions.current(win, dir, saved), undefined);
});

test('the subtitled copy keeps every frame of the picture and adds a band below it', { skip: !chrome }, async t => {
  const dir = folder(t);
  translate(dir, { 'Chị cười hả?': '누나 웃었어요?' });
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=90x160:r=24:d=7', '-pix_fmt', 'yuv420p', path.join(dir, 'animatic.mp4')]);
  const { record, report } = await captions.write(board(), dir, { ...reel, clip: 'animatic.mp4' }, 'ko');
  assert.equal(record.clip, 'animatic.ko.mp4');
  assert.equal(report.lines, 3);
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=width,height,nb_read_frames', '-of', 'json', report.path])).streams;
  assert.deepEqual(probe.map(s => [s.width, s.height, s.nb_read_frames]), [[720, 1480, '168']]);
});

test('locale variants, unknown source safety, written sub vs tts, speaker fallback, and HTML typography', t => {
  const dir = folder(t);
  // 1. Locale variant lookup: ko-KR matches bundle column ko; zh matches zh-Hans; zh-Hant does NOT match zh-Hans; pt with pt-BR/pt-PT is ambiguous.
  translate(dir, { 'Bơ bước vào.': '버가 들어온다.', 'Bơ': '버', 'Chị cười hả?': '누나 웃었어요?', 'مرحبا بك': '환영해요', 'Đi thôi.': '가요.' });
  const krPlan = captions.captionPlan(board(), dir, reel, 'ko-kr');
  assert.equal(krPlan.language, 'ko-KR');
  assert.equal(krPlan.bundleLanguage, 'ko');
  assert.deepEqual(krPlan.untranslated, []);
  assert.equal(krPlan.cues[0].summary, '버가 들어온다.');

  const ptBundle = { version: 1, sourceLanguage: 'vi', languages: ['vi', 'pt-BR', 'pt-PT'], entries: [{ source: 'Bơ bước vào.', translations: { 'pt-BR': 'Bơ entra.', 'pt-PT': 'Bơ entra.' } }] };
  const ptPlan = captions.captionPlan(board(), dir, { fps: 24, shots: [{ shotId: 's0001', frames: 24 }] }, 'pt', ptBundle);
  assert.ok(ptPlan.unresolved.some(u => u.code === 'ambiguous_bundle_language'));

  // 2. Explicit null bundleOverride never reads review-localization.json from disk.
  const noDiskPlan = captions.captionPlan(board(), dir, reel, 'ko', null);
  assert.ok(noDiskPlan.untranslated.length > 0);

  // 3. Unknown source language on legacy board: English/Vietnamese require translation for ko; unambiguous Korean is inferred native.
  const legacyForeign = { SCENES: [{ id: 's0001', scene: 1, summary: 'English words' }, { id: 's0002', scene: 1, summary: '안녕하세요.' }] };
  const legacyPlan = captions.captionPlan(legacyForeign, dir, { fps: 24, shots: [{ shotId: 's0001', frames: 24 }, { shotId: 's0002', frames: 24 }] }, 'ko', null);
  assert.deepEqual(legacyPlan.untranslated.map(r => r.text), ['English words']);
  assert.equal(legacyPlan.evidenceByShot.s0002[0].resolution, 'native_inferred');

  // 4. Bundle sourceLanguage conflicting with STORY.language is flagged and cannot hide untranslated lines.
  const conflictBundle = { version: 1, sourceLanguage: 'ko', languages: ['ko'], entries: [] };
  const conflictPlan = captions.captionPlan(board(), dir, { fps: 24, shots: [{ shotId: 's0001', frames: 24 }] }, 'ko', conflictBundle);
  assert.ok(conflictPlan.unresolved.some(u => u.code === 'source_language_conflict'));
  assert.deepEqual(conflictPlan.untranslated.map(r => r.text), ['Bơ bước vào.']);

  // 5. Written sub differs from spoken tts: unchanged tts translation cannot satisfy revised sub; speaker sheet without name falls back to PRODUCTION.cast.
  const subBoard = {
    STORY: { language: 'en' },
    SB_DOC: { characters: [{ id: 'bo' }], shotLanguages: { 2: 'ko' } },
    PRODUCTION: { cast: { bo: { name: 'Bơ' } } },
    SCENES: [
      { id: 's0001', scene: 1, narration: [{ id: 'l1', speaker: 'bo', tts: 'ten', sub: '100', spokenSeconds: 1 }] },
      { id: 's0002', scene: 1, summary: '이미 한국어 요약.' },
    ],
  };
  const subBundle = { version: 1, sourceLanguage: 'en', languages: ['en', 'ko'], entries: [{ source: 'ten', translations: { ko: '십' } }, { source: 'Bơ', translations: { ko: '버' } }] };
  const subPlan = captions.captionPlan(subBoard, dir, { fps: 24, shots: [{ shotId: 's0001', frames: 24 }, { shotId: 's0002', frames: 24 }] }, 'ko', subBundle);
  assert.deepEqual(subPlan.untranslated, []); // '100' is non-linguistic digits, 'Bơ' resolved from cast and translated to '버', s0002 has shotLanguages override 'ko'.
  assert.equal(subPlan.cues.find(c => c.shotId === 's0001' && c.text)?.speaker, '버');

  // With alphabetic revised sub ('one hundred' vs tts 'ten'), stale tts translation 'ten' MUST NOT satisfy 'one hundred'.
  subBoard.SCENES[0].narration[0].sub = 'one hundred';
  const subChangedPlan = captions.captionPlan(subBoard, dir, { fps: 24, shots: [{ shotId: 's0001', frames: 24 }] }, 'ko', subBundle);
  assert.deepEqual(subChangedPlan.untranslated.map(r => r.text), ['one hundred']);

  // Missing speaker display name on a registered character sheet ID reports speaker_name_missing instead of leaking technical ID.
  const noNameBoard = { STORY: { language: 'en' }, SB_DOC: { characters: [{ id: 'bo' }] }, SCENES: [{ id: 's0001', scene: 1, narration: [{ id: 'l1', speaker: 'bo', tts: 'Hello', spokenSeconds: 1 }] }] };
  const noNamePlan = captions.captionPlan(noNameBoard, dir, { fps: 24, shots: [{ shotId: 's0001', frames: 24 }] }, 'en', null);
  assert.ok(noNamePlan.unresolved.some(u => u.code === 'speaker_name_missing' && u.speakerId === 'bo'));

  // 6. Language-aware HTML page output: <html lang>, dir, font stacks, word-break, and <small dir="ltr">.
  const jaHtml = captions.page([{ shotId: 's0001', scene: 1, speaker: 'ボ', text: 'こんにちは' }], 720, 'ja');
  assert.match(jaHtml, /<html lang="ja" dir="ltr">/);
  assert.match(jaHtml, /Hiragino Sans/);
  assert.match(jaHtml, /word-break:normal/);

  const koHtml = captions.page([{ shotId: 's0001', scene: 1, speaker: '버', text: '안녕' }], 720, 'ko');
  assert.match(koHtml, /<html lang="ko" dir="ltr">/);
  assert.match(koHtml, /Apple SD Gothic Neo/);
  assert.match(koHtml, /word-break:keep-all/);

  const arHtml = captions.page([{ shotId: 's0001', scene: 1, speaker: 'علي', text: 'مرحبا' }], 720, 'ar');
  assert.match(arHtml, /<html lang="ar" dir="rtl">/);
  assert.match(arHtml, /<small dir="ltr">s0001 · #1<\/small>/);
});
