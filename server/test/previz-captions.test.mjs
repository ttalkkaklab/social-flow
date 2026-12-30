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
