#!/usr/bin/env node
/*
 * Joins finished takes into one film from a list, and shows what every join has to decide.
 * How to choose is in ../SKILL.md. The board is only read. Numbers in a list are whole frames on the film's clock.
 *
 *   draft   EPISODE [LIST.json RANGE]       without a range the finished stretches; with one (2, 1-3, s0005-s0012 or
 *                                           s0005,s0006) the list, and strips of takes to choose from
 *   pairs   LIST.json                       the sheet, and a column of pictures for each join
 *   look    FILE OUT.jpg [FROM-TO [STEP]]   frames of a take or a film, eight a row, and how loud each one is;
 *                                           without a range two pictures a second of the whole file
 *   look    FOLDER OUT.jpg                  eight pictures of every clip in it, one row a clip, the newest first
 *   render  LIST.json OUT.mp4 [--around N] [--plain] [--sound]      the film, its sound and a receipt
 *   deliver LIST.json WORKDIR WxH STORYBOARD                        for build-reel.sh: a picture and a sound for every card
 */
import {execFile, execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {promisify} from 'node:util';

const require = createRequire(import.meta.url);
const {fileDigest, quote, spokenWords, takeRecord} = require('../../produce/references/scene-takes.js');
const {orderedSpeech} = require('../../storyboard/references/scene-direction.js');
const speech = require('../../_shared/speech-span.js');

const RATE = 48000;      // samples a second in the film's sound
const DECLICK = 480;     // 10 ms: no take starts or stops harder than this
const SOUND_RAMP = 6;    // frames over which a sound that crosses a cut comes and goes
const SHAPE = 0.03;      // a take may be stretched this much to fit the film; it is never cropped
const PEAK = 0.891;      // -1 dBFS
const ROW = ['shot', 'file', 'in', 'out', 'gainDb', 'join', 'card', 'takes', 'strip'];
const JOIN = ['picture', 'lead', 'tail', 'why', 'asked'];
const PICTURE = {cut: [], dissolve: ['frames'], black: ['out', 'hold', 'in']};

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8')), listDigest = list => createHash('sha256').update(JSON.stringify(list)).digest('hex');
/** One name for a cut: what is seen and heard of it, without the notes, strips and unused takes of its list. An audition of music remembers the cut it was heard with. */
const filmId = ({list, sources = {}}) => listDigest([list.fps, list.size, list.cuts.map(c => [c.shot, sources[c.file]?.sha256, c.in ?? 0, c.out ?? sources[c.file]?.frames, c.gainDb ?? 0,
  c.join ? ['picture', 'frames', 'out', 'hold', 'in', 'lead', 'tail'].map(k => c.join[k] ?? null) : null])]);
const ffmpeg = args => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args], {maxBuffer: 1 << 30});
const whole = n => Number.isInteger(n) && n >= 0;
const shortName = file => path.join(path.basename(path.dirname(file)), path.basename(file)).slice(-40);   // many folders hold an s0008.mp4
const clock = (frame, fps) => (tenths => `${Math.floor(tenths / 600)}:${(tenths % 600 / 10).toFixed(1).padStart(4, '0')}`)(Math.round(frame / fps * 10));
const brief = (text, limit = 150) => {
  const line = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!line) return '(not written)';
  return line.length > limit ? `${line.slice(0, limit).replace(/\s\S*$/, '')} …` : line;
};
const mostCommon = values => {
  const count = {};
  for (const v of values) count[v] = (count[v] ?? 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0];
};

// ---- Sums: frames in, a timeline out ----

/**
 * Only `hold` makes a film longer. inside(p, c): both cuts belong to one scene of a shot-video board.
 * around: the join of the whole film that this excerpt shows. Its number names a refusal, and sound may run past the edges of an excerpt.
 * `cuts` is the picture. `rows` is what is heard: a take keeps one offset between its picture and its sound.
 */
export function plan(list, info, fps = 24, inside = () => false, around = 0) {
  const samples = RATE / fps, fail = [], cuts = [];
  let at = 0;
  list.cuts.forEach((row, i) => {
    const prev = list.cuts[i - 1], before = cuts[i - 1], media = info[row.file];
    const no = text => fail.push(`${i ? `${i + (around || 1) - 1}  ${prev.shot} > ${row.shot}` : row.shot}: ${text}`);
    if (!media) {
      cuts.push(null);
      return no(row.card ? `this ${row.card} has no video yet: render it first, or delete the row` : 'choose a take');
    }
    if (!i && row.join) no('the first cut has no join');
    const joinFields = [...JOIN, ...(PICTURE[row.join?.picture ?? 'cut'] ?? Object.values(PICTURE).flat())];
    const unknown = [...Object.keys(row).filter(k => !ROW.includes(k)),
      ...Object.keys(row.join ?? {}).filter(k => !joinFields.includes(k)).map(k => `join.${k}`)];
    if (unknown.length) no(`${unknown.join(', ')} is not used here`);

    const cut = {gainDb: 0, ...row, in: row.in ?? 0, out: row.out ?? media.frames, used: 0};
    const length = cut.out - cut.in, join = cut.join = i ? {picture: 'cut', lead: 0, tail: 0, ...row.join} : null;
    if (!whole(cut.in) || !whole(cut.out) || length < 1 || cut.out > media.frames)
      no(`${cut.in}-${cut.out} is outside 0-${media.frames}`);
    if (!Number.isFinite(cut.gainDb)) no('gainDb is a number');
    if (join && before) {
      const dissolve = join.picture === 'dissolve' ? join.frames ?? 0 : 0, black = {out: 0, hold: 0, in: 0};
      if (join.picture === 'black') for (const k in black) black[k] = join[k] ?? 0;
      const spare = info[prev.file].frames - before.out;
      if (![dissolve, black.out, black.hold, black.in, join.lead, join.tail].every(whole)) no('lengths are whole frames, 0 or more');
      if (!PICTURE[join.picture]) no(`${join.picture} is not made here`);
      if (join.picture === 'dissolve' && !dissolve || join.picture === 'black' && !(black.out + black.hold + black.in))
        no(`${join.picture} has no length`);
      if (inside(prev, row) && join.picture !== 'cut' && !(typeof join.asked === 'string' && join.asked.trim()))
        no('inside a scene the picture is a straight cut (owner directive 2026-12-11); when the user asked for this one, "asked" holds their words');
      if (dissolve && dissolve > spare) no(`the dissolve needs ${dissolve} frames after ${before.out}, the take has ${spare}`);
      if (join.tail && join.tail > spare) no(`tail needs ${join.tail} frames after ${before.out}, the take has ${spare}`);
      if (join.tail && join.tail <= dissolve)
        no(`tail ${join.tail} ends inside the dissolve of ${dissolve}, where the sound fades with the picture: a longer tail holds it`);
      if (join.lead > cut.in) no(`lead needs ${join.lead} frames before ${cut.in}, the take has ${cut.in}`);
      at += black.hold;
      if (join.lead > at && !around) no(`lead ${join.lead} would start ${join.lead - at} frames before the film`);
      if (before.used + black.out > before.out - before.in) no('the edits into and out of the first shot are longer than the shot');
      Object.assign(join, {dissolve, black, spare});
      cut.used = Math.max(dissolve, black.in);
    }
    cuts.push(Object.assign(cut, {at}));
    at += length;
    if (cut.used > length) no('the edit into the shot is longer than the shot');
  });
  if (fail.length) return {fail};

  const ramp = frames => Math.max(DECLICK, frames * samples), end = r => r.at + r.out - r.in;
  const rows = cuts.map((c, i) => {
    const into = c.join, next = cuts[i + 1]?.join, lead = into?.lead ?? 0, tail = Math.max(next?.tail ?? 0, next?.dissolve ?? 0);
    return {shot: c.shot, file: c.file, in: c.in - lead, out: c.out + tail, at: c.at - lead, gainDb: c.gainDb,
      cutIn: into?.picture === 'cut', cutOut: next?.picture === 'cut',
      fadeIn: !into ? DECLICK : ramp(into.lead ? Math.min(into.lead, SOUND_RAMP) : into.dissolve || into.black.in),
      fadeOut: !next ? DECLICK : ramp(next.tail > next.dissolve ? Math.min(next.tail, SOUND_RAMP) : next.dissolve || next.black.out)};
  });
  rows.forEach((a, i) => {
    if (end(a) > at && !around) fail.push(`${a.shot}: its tail runs ${end(a) - at} frames past the end of the film`);
    for (const b of rows.slice(i + 1).filter(b => b.file === a.file)) {
      if (end(a) === b.at && a.out === b.in && a.cutOut && b.cutIn) { a.fadeOut = b.fadeIn = 0; continue; }   // the take simply runs on
      const from = Math.max(a.at, b.at), n = Math.min(end(a), end(b)) - from, x = a.in + from - a.at, y = b.in + from - b.at;
      if (n > 0 && x < y + n && y < x + n) fail.push(`${a.shot} > ${b.shot}: the same stretch of ${shortName(a.file)} would be heard twice at once`);
    }
  });
  return {cuts, rows, frames: at, fail};
}

/**
 * One row for every board card, in board order. A hold, a card, a cutaway or another stretch of a shot counts to the shot before it.
 * used: every stretch of the shot's takes in the film, its own first.
 */
export function shotRows({cuts, frames}, cards) {
  const rows = [], stretch = ({file, in: from, out}) => ({file, in: from, out});
  // The next shot can also lend a cutaway: this shot comes back after it, and only then does the next one play, from earlier in the take or from another.
  const follow = (from, ids) => ids.every(id => (from = cuts.findIndex((x, k) => k >= from && x.shot === id) + 1));
  const lent = (c, i, last) => {
    const back = last ? cuts.findIndex((x, k) => k > i && x.shot === last.shot) : -1;
    return back > 0 && follow(back, cards.slice(rows.length).map(s => s.id)) && cuts.slice(back).some(x => x.shot === c.shot && (x.file !== c.file || x.in < c.in));
  };
  cuts.forEach((c, i) => {
    const next = cards[rows.length], last = rows.at(-1);
    if (c.shot.includes('+')) throw Error(`${c.shot}: write one row for each shot, the same file split at the cut between them`);
    if (c.shot === next?.id && !lent(c, i, last)) rows.push({card: next.card, shot: c.shot, ...stretch(c), start: c.at});
    else if (!last) throw Error(`the film opens with ${c.shot}, the board opens with ${next.id}`);
    else if (c.shot === last.shot && c.file === last.file && c.in === last.out) last.out = c.out;
  });
  if (rows.length < cards.length) throw Error(`${cards[rows.length].id} is on the board but not in the list, or not in board order`);
  rows.forEach((r, i) => {
    r.frames = (rows[i + 1]?.start ?? frames) - r.start;
    r.used = [r, ...cuts.filter(c => c.shot === r.shot)].map(stretch);
  });
  return rows;
}

// ---- The board and its takes, read only ----

const AUTOMATIC = 'newest final, nobody chose it', REVIEW_PAGE = 'on the review page';
const PICKED = {user: 'chosen by the user', edit: 'approved edit', automatic: AUTOMATIC};
const boundClip = s => s.visual?.reuse?.clip ?? s.visual?.video?.clip ?? s.visual?.renderedFile ?? s.visual?.clip;

/** Which take each shot has. win: the board, report: video-production.js read(), dir: the storyboard folder. */
export function takesOf(win, report, dir) {
  const real = file => typeof file === 'string' && fs.existsSync(path.resolve(dir, file)) ? path.resolve(dir, file) : null;
  const refused = new Set(report.candidates.map(c => real(c.rejectedClip)).filter(Boolean).map(f => fs.realpathSync(f)));
  const rejected = file => refused.has(fs.realpathSync(file)), good = file => real(file) && !rejected(real(file)) ? real(file) : null;
  const records = new Map(), record = file => {
    if (!records.has(file)) records.set(file, file ? takeRecord(dir, report.candidates, file) : undefined);
    return records.get(file);
  };
  const original = file => real(record(file)?.clip) ?? file;                               // an upscaled file stands for the take it was made from
  const unitOf = (units, id) => Object.entries(units).find(([, unit]) => unit.shotIds.includes(id)) ?? [];
  const lines = shots => shots.flatMap(s => Array.isArray(s?.narration) ? orderedSpeech(s) : []);
  const madeFor = (s, file) => record(file)?.shotIds ?? [record(file)?.shotId ?? s.id];

  /** What the pictures of a take cannot show: whose take it is and what it says. */
  const mark = (s, file) => {
    const made = record(file);
    if (!made) return '';
    const shots = madeFor(s, file), own = shots.includes(s.id), said = made.dialogue ?? [];
    const asked = lines(own ? win.SCENES.filter(x => shots.includes(x.id)) : [s]);
    return [own ? '' : `made for ${shots.join('+')}`,
      made.dialogueChecks?.some(d => d.insertions || d.deletions || d.substitutions) ? 'its words were wrong when checked' : '',
      spokenWords(said) !== spokenWords(asked) ? `other words than the board: ${quote(said) || '(none)'}` : own && made.otherLines ? 'other acting or delivery than the board' : '',
      own && made.otherPicture ? 'made from an earlier picture of this shot' : ''].filter(Boolean).join('; ');
  };

  /** The plugin's checked selection; the user's pin while its file is unchanged; the card; the review page. The first hit wins. */
  const use = s => {
    const [key, unit] = unitOf(report.selectedPartVideos, s.id), pin = report.pinnedTakes[key];
    const recast = pin && report.candidates.some(c => c.planId === pin.planId && (c.otherLines || c.otherPicture)); // made for lines or a picture the shot no longer has
    const chosen = unit?.status === 'selected', pinned = pin && !recast && unit.shotIds.join() === pin.shotIds?.join() && good(pin.clip);
    const [file, by] = [
      [chosen && good(unit.delivery?.clip ?? unit.clip), PICKED[unit?.selection]],
      [pinned && fileDigest(pinned) === pin.sha256 && pinned, 'chosen by the user; the board or an input changed after that'],
      [good(boundClip(s)), recast ? 'on the card; the take the user chose no longer matches this shot' : 'on the card'],
      [good(win.SB_DOC?.shotReviewClips?.[s.id]?.[1]), REVIEW_PAGE],
    ].find(([found]) => found) ?? [null, null];
    const card = real(boundClip(s)), sameFile = !card || original(card) === original(file);          // a trim belongs to the file it was set on
    const ownTrim = file && by !== AUTOMATIC && by !== REVIEW_PAGE && !pin?.cutFrame && sameFile;
    return {file, by, trim: ownTrim ? s.edit ?? {} : {}};
  };

  /** The other finished takes: this shot's own first, then the newest. */
  const others = (s, file) => {
    const unit = s && unitOf(report.sceneTakes, s.id)[1];
    if (!unit) return [];
    const held = new Set(win.SCENES.filter(x => x !== s).map(boundClip).filter(Boolean)), own = f => madeFor(s, f).includes(s.id);
    return unit.takes.filter(t => ['take', 'shot', 'previous'].includes(t.scope) && !held.has(t.clip) && real(t.clip) && real(t.clip) !== file)
      .map(t => ({file: real(t.clip), at: t.at}))
      .filter(t => unit.shotIds.length === 1 || record(t.file) && own(t.file))        // a whole scene shares these; only a record says whose it is
      .sort((a, b) => own(b.file) - own(a.file) || b.at - a.at);
  };
  return {lines, mark, use, others, rejected, original, own: (s, file) => madeFor(s, file).includes(s.id), recorded: file => !!record(file)};
}

function openBoard(episode) {
  if (!episode) return null;
  const file = path.join(episode, 'storyboard/scenes.js'), dir = path.dirname(file);
  const win = require('../../_shared/scenes-vm.js').evaluateWindowScript(fs.readFileSync(file, 'utf8'));
  if (!win.SCENES?.length) throw Error(`${file} has no shots`);
  const {statedStates, isShotVideo} = require('../../storyboard/references/shot-video.js');
  const exits = require('../../storyboard/references/structure-contract.js').sceneBoundaries(win);
  const report = require('../../storyboard/references/video-production.js').read(dir, win, {verifyInputs: false});
  // The outro is added at delivery.
  const cards = require('../../storyboard/references/shot-direction.js').playbackEntries(win.SCENES).map(e => e.s).filter(s => s.type !== 'outro');
  const ids = cut => cut.shot.split('+'), find = id => win.SCENES.find(s => s.id === id);
  const card = cut => find(ids(cut)[0]), last = cut => find(ids(cut).at(-1));
  const scene = no => win.STRUCTURE?.scenes?.find(s => s.no === no) ?? {no};
  const position = shot => cards.indexOf(shot);
  return {
    ...takesOf(win, report, dir), win, file, cards, ids, find, card, last,
    shotVideo: isShotVideo(win),
    states: s => s ? statedStates(s) : {},
    kind: s => s.visual?.slide ? 'slide' : ['generated_video', 'stock_video', undefined].includes(s.shot?.render?.mode) ? null : s.shot.render.mode,
    inside: (p, c) => !!(last(p) && card(c) && last(p).scene === card(c).scene),
    time: s => scene(s.scene).time,
    /** The cut that stands before join i on the board: a card or a cutaway in between does not hide a scene change. */
    before: (cuts, i) => cuts.slice(Math.max(0, i - 2), i + 1).findLast(p => last(p) && position(last(p)) + 1 === position(card(cuts[i + 1])))
      ?? cuts.slice(0, i + 1).findLast(last) ?? cuts[i],
    /** Shots the board puts between two cuts: that join is not one of the finished episode. */
    skipped: (p, c) => {
      const a = position(last(p)), b = position(card(c));
      return a >= 0 && b > a ? cards.slice(a + 1, b) : [];
    },
    /** null inside a scene; otherwise both scenes and the exit somebody saved. An inferred one is nobody's choice. */
    change: (p, c) => {
      const a = last(p), b = card(c);
      if (!a || !b || a.scene === b.scene) return null;
      const exit = exits.find(x => x.left.no === a.scene && x.right.no === b.scene);
      return {left: scene(a.scene), right: scene(b.scene), exit: exit && exit.exitSource !== 'inferred' ? exit.exitTransition : null};
    },
  };
}

// ---- Pictures and sound of the takes ----

function probe(file) {
  const found = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_packets', '-show_streams', '-show_format', '-of', 'json', file]));
  const v = found.streams.find(s => s.codec_type === 'video'), start = Number(v?.start_time) || 0;
  if (!v) throw Error(`${file}: only a video file can be used`);
  return {native: +v.nb_read_packets, seconds: +(v.duration ?? found.format.duration) + start, w: v.width, h: v.height, rate: v.avg_frame_rate,
    steady: v.avg_frame_rate === v.r_frame_rate && !start, colour: [v.color_space, v.color_range].map(x => x && x !== 'unknown' ? x : '?').join('/'),
    sound: found.streams.find(s => s.codec_type === 'audio')?.channels ?? 0};
}

// The film's clock and size are fixed when the list is drafted. Every take is counted on that clock, whatever clock it has.
function filmOf(list, files) {
  const info = Object.fromEntries(files.map(f => [f, probe(f)])), takes = Object.values(info);
  const rate = String(list.fps ?? mostCommon(takes.map(t => t.rate))).replace(/^\d+$/, '$&/1'), size = list.size ?? mostCommon(takes.map(t => `${t.w}x${t.h}`));
  const [a, b = 1] = rate.split('/').map(Number), fps = a / b, [w, h] = size.split('x').map(Number);
  for (const t of takes) t.frames = Math.min(t.steady && t.rate === rate ? t.native : Infinity, Math.floor(t.seconds * fps + 0.01));
  return {info, fps, rate, size, w, h};
}

// A take's own sound as stereo floats, decoded once. ffmpeg would play a mono take 3 dB lower.
const decoded = new Map();
function soundOf(file, info) {
  if (!decoded.has(file)) {
    const raw = info[file].sound && ffmpeg(['-i', file, '-map', '0:a:0', '-af', `${info[file].sound === 1 ? 'pan=stereo|c0=c0|c1=c0,' : ''}aresample=${RATE}:first_pts=0`, '-ac', '2', '-f', 'f32le', '-']);
    decoded.set(file, raw ? new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)) : new Float32Array(2));
  }
  return decoded.get(file);
}
function level(sound, from, to) {
  let sum = 0, n = 0;
  for (let i = Math.max(0, Math.round(from)) * 2, end = Math.min(sound.length, Math.round(to) * 2); i < end; i++, n++) sum += sound[i] * sound[i];
  return n ? 20 * Math.log10(Math.sqrt(sum / n) + 1e-9) : -180;
}
// 100 ms levels of a stretch from quiet to loud. Its floor is the quietest of them, -70 dB at least.
function levels(sound, from, to) {
  const found = [];
  for (let i = from + 2400; i + 4800 <= to - 2400; i += 960) found.push(level(sound, i, i + 4800));
  return found.sort((a, b) => a - b);
}
const floorOf = sorted => Math.max(-70, sorted[0] ?? 0);

// Most generated takes open on 40-70 ms of nothing, which leaves a hole at every cut. Up to three such frames are skipped; a longer silence is
// somebody's choice, and what is louder than -60 dB is no silence. A frame goes only when what it takes of the first sound lies inside the 10 ms
// fade that every take starts with.
function silentHead(file, info, fps) {
  if (!info[file].sound) return 0;
  const sound = soundOf(file, info), quiet = Math.min(-60, floorOf(levels(sound, 0, sound.length / 2)) - 10);
  let t = 0;
  while (t < 9600 && level(sound, t, t + 216) < quiet) t += 96;
  const frames = Math.floor((t + DECLICK) / RATE * fps);
  return frames > 0 && frames < 4 ? frames : 0;
}

// Stretches of a take, in frames, that are as loud as its voice. The threshold is the one speech-span.js uses; pauses under four frames are bridged.
const heard = new Map();
function loudRuns(file, info, fps) {
  if (heard.has(file)) return heard.get(file);
  const sound = soundOf(file, info), step = RATE / fps;
  const frames = Array.from({length: info[file].frames}, (_, k) => level(sound, k * step, (k + 1) * step)), sorted = [...frames].sort((a, b) => a - b);
  const at = share => sorted[Math.floor(sorted.length * share)] ?? -180, threshold = Math.max(at(0.95) - 18, at(0.1) + 8, -50), runs = [];
  frames.forEach((dB, k) => {
    if (dB <= threshold) return;
    if (runs.length && k - runs.at(-1).to < 4) runs.at(-1).to = k + 1;
    else runs.push({from: k, to: k + 1});
  });
  heard.set(file, runs.filter(r => r.to - r.from > 2));
  return heard.get(file);
}

// Through a file: with raw sound on stdin, node and ffmpeg waited for each other for good, twice, on a busy Mac.
function writeWav(file, samples) {
  fs.writeFileSync(`${file}.raw`, samples);
  ffmpeg(['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', `${file}.raw`, '-c:a', 'pcm_s24le', file]);
  fs.rmSync(`${file}.raw`);
}

// Names are taken before the work starts, so two sessions can't write the same film. A refused or failed run leaves nothing behind;
// a killed one leaves its files, and the next try needs a new name.
function claim(files) {
  for (const f of files) if (fs.existsSync(f)) throw Error(`${f} exists; choose a new name`);
  fs.closeSync(fs.openSync(files.at(-1), 'wx'));
  process.on('exit', code => { if (code) for (const f of files) fs.rmSync(f, {force: true}); });
}

// ---- draft: the list ----

// Eight pictures of each take, `step` frames apart, one row a take.
function strips(takes, rate, out) {
  const height = Math.min(260, Math.floor(1600 / takes.length)), rows = takes.map((t, i) =>
    `[${i}:v]fps=${t.rate ?? rate}:start_time=0,select='not(mod(n\\,${t.step}))',scale=-2:${height},setsar=1,tile=8x1:nb_frames=8,scale=1600:-2[r${i}]`);
  ffmpeg([...takes.flatMap(t => ['-i', t.file]), '-filter_complex',
    `${rows.join(';')};${takes.map((_, i) => `[r${i}]`).join('')}${takes.length > 1 ? `vstack=${takes.length}` : 'null'}`, '-frames:v', '1', out]);
}
const localTime = at => new Date(at - new Date(at).getTimezoneOffset() * 6e4).toISOString().slice(0, 16).replace('T', ' ');

function finishedStretches(all, done) {
  const runs = [];
  all.forEach((r, i) => { if (done(r)) i && done(all[i - 1]) ? runs.at(-1).push(r) : runs.push([r]); });
  console.log(runs.length ? 'finished shots that stand side by side; give one of these as the range, or scenes (2, 1-3)' : 'no finished shot on this board');
  for (const run of runs) {
    const newest = Math.max(...run.map(r => fs.statSync(r.file ?? r.more[0].file).mtimeMs)), open = run.filter(r => !r.file).map(r => r.shot.id);
    console.log(`  ${run[0].shot.id}${run.length > 1 ? `-${run.at(-1).shot.id}` : ''}  ${run.length} shots, scenes ${
      [...new Set(run.map(r => r.shot.scene))].join(', ')}, newest take ${localTime(newest)}${open.length ? `; nobody chose a take for ${open.join(', ')}` : ''}`);
  }
}

function inRange(range, B) {
  const ids = B.cards.map(s => s.id), scenes = [...new Set(B.cards.map(s => s.scene))];
  if (range.includes(',')) {
    const wanted = range.split(',').map(x => x.trim()), lost = wanted.filter(x => !ids.includes(x));
    if (lost.length) throw Error(`not on this board: ${lost.join(', ')}`);
    return s => wanted.includes(s.id);
  }
  const [a, b = a] = range.split('-'), byShot = ids.includes(a), order = byShot ? ids : scenes, at = x => order.indexOf(byShot ? x : +x);
  if (at(a) < 0 || at(b) < 0) throw Error(`${range} is not on this board; it has scenes ${scenes.join(', ')} and shots ${ids[0]}-${ids.at(-1)}`);
  return s => order.indexOf(byShot ? s.id : s.scene) >= at(a) && order.indexOf(byShot ? s.id : s.scene) <= at(b);
}

function draft([episode, out, range]) {
  const B = openBoard(episode);
  const all = B.cards.map(shot => {
    const used = B.use(shot);
    return {shot, ...used, more: B.others(shot, used.file)};
  });
  const done = r => r.file || r.more.some(t => B.own(r.shot, t.file));
  all.forEach((r, i) => {                                                                  // s0043-s0044-v4.mp4 holds both shots
    const prev = all[i - 1];
    if (!done(r) && prev?.file && path.basename(prev.file).includes(`${prev.shot.id}-${r.shot.id}`)) Object.assign(r, {file: prev.file, by: prev.by});
  });
  if (!range) return finishedStretches(all, done);
  const wanted = inRange(range, B), rows = all.filter(r => wanted(r.shot));
  if (!rows.length) throw Error(`${range} runs backwards: the board plays scenes ${[...new Set(B.cards.map(s => s.scene))].join(', ')}`);
  fs.mkdirSync(path.dirname(path.resolve(out)), {recursive: true});
  claim([out]);

  const used = [...new Set(rows.map(r => r.file).filter(Boolean))], every = [...new Set([...used, ...rows.flatMap(r => r.more.map(t => t.file))])];
  const {rate, size} = every.length ? filmOf({}, used.length ? used : every) : {}, {info, fps} = every.length ? filmOf({fps: rate, size}, every) : {info: {}};
  const about = (shot, file, extra) => {
    const span = speech.measure(file), mark = B.mark(shot, file), frames = info[file].frames;
    return {file, ...extra, ...(mark ? {mark} : {}), frames, step: Math.max(1, Math.ceil(frames / 8)),
      loud: span && [Math.round(span.startSeconds * fps), Math.round(span.endSeconds * fps)]};
  };
  const cuts = [];
  let previous = null;                                                                     // what the row before was made of
  for (const {shot, file, by, trim, more} of rows) {
    const row = {shot: shot.id, file, ...(B.kind(shot) ? {card: B.kind(shot)} : {})}, media = info[file], before = cuts.at(-1);
    if (media) {                                                                           // the card's own trim, only where it really cuts
      const from = Math.ceil((trim.in ?? 0) * fps - 1e-6), to = trim.out == null ? media.frames : Math.min(media.frames, Math.round(trim.out * fps));
      if (from) row.in = from;
      if (to < media.frames) row.out = to;
      const silent = !row.in && rows[0].shot !== shot && silentHead(file, info, fps);
      if (silent) row.in = silent;
    }
    const source = file ?? more.map(t => t.file).join();
    if (source && previous === source && before.out === (trim.in ? row.in : undefined)) {  // one take over several cards stays one row
      before.shot += `+${shot.id}`;
      if (row.out) before.out = row.out; else delete before.out;
      continue;
    }
    previous = source;
    cuts.push({...row, takes: [...(file ? [about(shot, file, {picked: by})] : []), ...more.map(t => about(shot, t.file, {made: localTime(t.at)}))]});
  }

  for (const c of cuts) {
    if (!c.takes.length || c.file && c.takes.length < 2) continue;
    c.strip = `${out.replace(/\.json$/, '')}-${c.shot}.jpg`;
    strips(c.takes.slice(0, 6), rate, c.strip);
  }
  fs.writeFileSync(out, JSON.stringify({version: 1, episode: path.resolve(episode), fps: rate, size, cuts}, null, 1));

  const count = test => cuts.filter(test).length, picked = {};
  for (const c of cuts) if (c.file) picked[c.takes[0].picked] = (picked[c.takes[0].picked] ?? 0) + 1;
  const open = count(c => !c.file && c.takes.length), empty = count(c => !c.takes.length);
  console.log(`${out}: ${rate ? `${rate} frames a second, ${size}; ` : ''}${[`${cuts.length} rows`, ...Object.entries(picked).map(([by, n]) => `${n} ${by}`),
    ...(open ? [`${open} with finished takes to choose from`] : []), ...(empty ? [`${empty} without any (type its path)`] : [])].join(', ')}; ${count(c => c.strip)} strips`);
  for (const c of cuts.filter(c => c.takes.length > 6)) console.log(`  ${c.shot}: the strip shows 6 of ${c.takes.length} takes`);
}

// ---- The whole list is checked before anything is made ----

/** around: for one join, faults elsewhere are only named. storyboard, size: what the builder is making. */
function openList(file, {around = 0, storyboard, size} = {}) {
  const raw = readJson(file), list = {...raw.list ?? raw, ...(size ? {size} : {})}, notes = [];
  for (const c of list.cuts) if (c.file) c.file = path.resolve(c.file);
  if (storyboard) {
    const episode = path.dirname(storyboard);
    if (raw.part !== 'film') throw Error(`${path.basename(file)} holds ${raw.part ?? 'a list'}, not a film to deliver: render it, watch the film and give its receipt`);
    if (listDigest(raw.list) !== raw.listSha256) throw Error(`the list in ${path.basename(file)} was edited after the film was made: copy it out, render it under a new name and watch it`);
    if (!list.episode || fs.realpathSync(list.episode) !== fs.realpathSync(episode)) throw Error(`this list is for ${list.episode ?? 'no episode'}, the builder has ${episode}`);
    for (const {file: f} of list.cuts)
      if (!f || fileDigest(f) !== raw.sources?.[f]?.sha256) throw Error(`${f ? shortName(f) : 'a row without a take'} changed after the film was joined: join it again and watch it`);
  }
  const B = openBoard(list.episode), film = filmOf(list, [...new Set(list.cuts.map(c => c.file).filter(Boolean))]);
  if (!B) notes.push('no episode in the list: scene rules and the comparison with the board are off');
  const inside = B?.shotVideo ? B.inside : undefined, {fail} = plan(list, film.info, film.fps, inside);
  for (const c of list.cuts) if (c.file && B?.rejected(c.file)) fail.push(`${c.shot}: ${shortName(c.file)} is not the file its receipt names; choose another take`);
  const near = around ? list.cuts.slice(around - 1, around + 1).map(c => c.file) : Object.keys(film.info);
  const usual = mostCommon(Object.values(film.info).map(t => t.colour));
  for (const [f, t] of Object.entries(film.info).filter(([f]) => near.includes(f))) {
    const off = Math.abs(t.w * film.h / (t.h * film.w) - 1), small = t.w * t.h < film.w * film.h * 0.97, who = shortName(f);
    const change = [small ? 'enlarged' : '', off > 0.0005 ? `stretched by ${(off * 100).toFixed(1)}%` : ''].filter(Boolean).join(' and ');
    if (off > SHAPE) fail.push(`${who}: ${t.w}x${t.h} is another shape than ${film.size}`);
    else if (change) notes.push(`${who}: ${t.w}x${t.h} is ${change} to fit ${film.size}, nothing is cut off`);
    if (t.rate !== film.rate || !t.steady) notes.push(`${who}: ${t.steady ? t.rate : 'uneven'} frames a second, converted to ${film.rate}`);
    if (!t.sound) notes.push(`${who} has no soundtrack`);
    if (!`${t.colour}${usual}`.includes('?') && t.colour !== usual) notes.push(`${who}: colour tags ${t.colour} differ from ${usual}; the colour may jump`);
  }
  if (around) notes.push(...fail.map(text => `the whole list would be refused: ${text}`));
  else if (fail.length) throw Error(fail.join('\n'));
  return {list, B, ...film, inside, notes};
}

// ---- pairs: what each join has to decide ----

function sheet({cuts, info, fps, B}) {
  const spans = new Map(), span = file => spans.get(file) ?? spans.set(file, speech.measure(file) ?? {}).get(file);
  const says = s => (Array.isArray(s?.narration) ? s.narration : []).map(l =>
    `${l.speaker ?? ''}${l.delivery && l.delivery !== 'on_screen' ? ` (${l.delivery})` : ''}: ${l.tts ?? l.text ?? ''}`);
  // The trim that keeps a line and its margin, when it lies inside the stretch that is used.
  const margin = (s, c, end) => {
    const second = s && span(c.file).clipSeconds ? speech.suggestTrim(span(c.file), s, fps)?.edit[end] : null, frame = Math.round(second * fps);
    return second != null && frame > c.in && frame < c.out ? ` ("${end}": ${frame} keeps its margin)` : '';
  };
  const leaving = (s, c) => {
    const run = loudRuns(c.file, info, fps).findLast(r => r.from < c.out && r.to > c.in);
    if (!run) return '';
    if (run.to > c.out) return `the first shot is still loud at the cut, for ${run.to - c.out} more frames`;
    if (run.to === info[c.file].frames) return 'the first shot is loud up to the last frame of its take: a word may end there unfinished';
    return `the first shot is loud until ${c.out - run.to} frames before the cut${margin(s, c, 'out')}`;
  };
  const arriving = (s, c) => {
    const run = loudRuns(c.file, info, fps).find(r => r.from < c.out && r.to > c.in);
    if (!run) return '';
    if (run.from < c.in) return `the next shot is loud ${c.in - run.from} frames before its picture: a word may be cut`;
    if (!run.from) return 'the next shot is loud from the first frame of its take: a word may start before it';
    return `the next shot is loud from ${run.from - c.in} frames after the cut${margin(s, c, 'in')}`;
  };
  let at = 0;
  return cuts.slice(1).map((c, i) => {
    const p = cuts[i], a = B?.last(p), b = B?.card(c), prior = B?.before(cuts, i) ?? p, change = B?.change(prior, c);
    const skipped = (B?.skipped(prior, c) ?? []).map(s => s.id + (B.kind(s) ? ` (${B.kind(s)})` : ''));
    const last = says(a), next = says(b), note = [b?.edit?.reason, b?.edit?.continuity].filter(Boolean).join(' / ');
    const sound = [leaving(a, p), arriving(b, c)].filter(Boolean).join('; ');
    at += p.out - p.in + (c.join?.picture === 'black' ? c.join.hold ?? 0 : 0);
    const where = change ? `SCENE ${change.left.no} > ${change.right.no}` : a && b ? `inside scene ${b.scene}${B.time(b) ? `, ${brief(B.time(b), 80)}` : ''}` : 'not on the board';
    const text = [`${i + 1}  ${clock(at, fps)}  ${p.shot} > ${c.shot}  ${where}`];
    const line = (label, value) => text.push(`   ${label.padEnd(6)} ${value}`);
    if (skipped.length) line('apart', `the board has ${skipped.length > 4 ? `${skipped.length} shots` : skipped.join(', ')} between these two: not a cut of the finished episode`);
    if (change) {
      line('time', `${brief(change.left.time, 80)} > ${brief(change.right.time, 80)}`);
      line('cue', brief(change.right.timeCue, 200));
      line('board', change.exit ? `${change.exit.transition}: ${brief(change.exit.reason, 200)}` : 'nothing saved');
    }
    if (a && a === b) {
      line('shot', 'the same shot goes on: its middle was removed or another take continues it');
      if (last.length) line('says', `somewhere in it, ${brief(last.join(' / '), 200)}`);
    } else {
      if (a || b) line('plan', `${brief(B.states(a).after, 130)} > ${brief(B.states(b).before, 170)}`);
      if (note) line('note', brief(note, 220));
      if (change) {
        line('feel', `${brief(a?.shot?.feel, 90)} > ${brief(b?.shot?.feel, 90)}`);
        line('learn', brief(b?.shot?.info, 160));
      }
      const silent = '(no line on its card)';
      if (last.length || next.length) line('says', `${brief(last.at(-1) ?? silent, 110)} > ${brief(next[0] ?? silent, 110)}`);
    }
    if (sound) line('sound', sound);
    const more = B ? `; other finished takes: ${B.others(a, p.file).length} of ${p.shot}, ${B.others(b, c.file).length} of ${c.shot}` : '';
    line('film', `shots ${((p.out - p.in) / fps).toFixed(1)} s and ${((c.out - c.in) / fps).toFixed(1)} s; unused: ${
      info[p.file].frames - p.out} frames after the end of ${p.shot}, ${c.in} before the start of ${c.shot}${more}`);
    return text.join('\n');
  });
}

async function pairs([file]) {
  const {list, B, info, fps, rate, w, h} = openList(file), out = `${file.replace(/\.json$/, '')}-joins`;
  const cuts = list.cuts.map(c => ({...c, in: c.in ?? 0, out: c.out ?? info[c.file].frames}));
  console.log(!B ? 'no episode: no scene rules' : B.shotVideo ? 'shot-video board: inside a scene the picture cuts straight' : 'older board: any join may carry an edit');
  console.log(sheet({cuts, info, fps, B}).join('\n'));

  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pairs-'));
  process.on('exit', () => fs.rmSync(folder, {recursive: true, force: true}));
  const picture = (join, row) => path.join(folder, `${join}-${row}.png`);
  const wanted = cuts.slice(1).flatMap((c, i) => [[cuts[i].file, cuts[i].out - 1], [c.file, c.in], [c.file, Math.min(c.in + Math.round(fps / 2), c.out - 1)]]
    .map(([take, frame], row) => ['-i', take, '-frames:v', '1', '-vf', `fps=${rate}:start_time=0,select='eq(n\\,${frame})',scale=${w}:${h},scale=-2:300`, picture(i, row)]));
  await Promise.all(Array.from({length: 6}, async () => {
    while (wanted.length) await promisify(execFile)('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...wanted.shift()]);
  }));
  for (let from = 0, k = 1; from < cuts.length - 1; from += 7, k++) {
    const joins = [...Array(Math.min(7, cuts.length - 1 - from)).keys()], n = joins.length;
    const rows = [0, 1, 2].map(row => `${joins.map(x => `[${row * n + x}]`).join('')}${n > 1 ? `hstack=${n}` : 'null'}[r${row}]`);
    ffmpeg([...[0, 1, 2].flatMap(row => joins.flatMap(x => ['-i', picture(from + x, row)])), '-filter_complex', `${rows.join(';')};[r0][r1][r2]vstack=3`, `${out}-${k}.png`]);
    console.log(`${out}-${k}.png  joins ${from + 1}-${from + n}`);
  }
}

// ---- look: named frames of one file, two a second of all of it, or every clip of a folder ----

function lookThrough(folder, stem) {
  const clips = fs.readdirSync(folder).filter(f => /\.(mp4|mov|mkv|webm)$/i.test(f)).map(f => path.join(folder, f))
    .map(file => ({file, at: fs.statSync(file).mtimeMs, ...filmOf({}, [file]).info[file]})).sort((a, b) => b.at - a.at);
  if (!clips.length) throw Error(`no clip in ${folder}`);
  for (let k = 0; k * 8 < clips.length; k++) {
    const shown = clips.slice(k * 8, k * 8 + 8).map(c => ({...c, step: Math.max(1, Math.ceil(c.frames / 8))}));
    strips(shown, null, `${stem}-${k + 1}.jpg`);
    console.log(`${stem}-${k + 1}.jpg\n${shown.map((c, i) => `  row ${i + 1}  ${path.basename(c.file)}  ${c.frames} frames, ${c.w}x${c.h}, ${localTime(c.at)}`).join('\n')}`);
  }
}

function look([file, out, range, by]) {
  if (fs.statSync(file).isDirectory()) return lookThrough(file, out.replace(/\.jpg$/, ''));
  const {info, fps, rate} = filmOf({}, [file]), {frames} = info[file], [from, to = from] = (range ?? `0-${frames - 1}`).split('-').map(Number);
  const step = +(by ?? (range ? Math.max(1, Math.ceil((to - from + 1) / 24)) : Math.round(fps / 2))), stem = out.replace(/\.jpg$/, '');
  const last = Math.min(to, frames - 1), n = Math.floor((last - from) / step) + 1;
  if (![from, to, step].every(whole) || !step || n < 1) throw Error(`${range} is outside 0-${frames - 1}`);
  ffmpeg(['-i', file, '-vf', `fps=${rate}:start_time=0,select='between(n\\,${from}\\,${to})*not(mod(n-${from}\\,${step}))',scale=240:-2,setsar=1,`
    + `tile=8x${Math.min(8, Math.ceil(n / 8))}:padding=4:color=gray`, '-fps_mode', 'passthrough', '-q:v', '3', `${stem}-%d.jpg`]);
  for (let k = 0; k * 64 < n; k++) {
    const a = from + k * 64 * step, b = Math.min(a + 63 * step, from + (n - 1) * step);
    console.log(`${stem}-${k + 1}.jpg  frames ${a}-${b}, one in ${step}  ${clock(a, fps)}-${clock(b, fps)}`);
  }
  if (!range || !info[file].sound) return;
  const sound = soundOf(file, info), one = RATE / fps;
  console.log(`dB of each frame from ${from}: ${Array.from({length: last - from + 1}, (_, k) => level(sound, (from + k) * one, (from + k + 1) * one).toFixed(0)).join(' ')}`);
}

// ---- render and deliver: the film ----

/** scale: the factor another mix of this film was lowered by, for a part of it that keeps the same level. */
function mixSound({rows, frames}, info, fps, scale) {
  const samples = RATE / fps, total = Math.round(frames * samples), mix = new Float32Array(total * 2);
  for (const r of rows) {
    const sound = soundOf(r.file, info), from = Math.round(r.in * samples), n = Math.round(r.out * samples) - from, start = Math.round(r.at * samples);
    for (let k = 0; k < n; k++) {
      const t = start + k;
      if (t < 0 || t >= total || (from + k) * 2 + 1 >= sound.length) continue;
      let gain = 10 ** (r.gainDb / 20);
      if (k < r.fadeIn) gain *= Math.sin(Math.PI / 2 * (k + 0.5) / r.fadeIn);
      if (n - 1 - k < r.fadeOut) gain *= Math.sin(Math.PI / 2 * (n - k - 0.5) / r.fadeOut);
      mix[t * 2] += sound[(from + k) * 2] * gain;
      mix[t * 2 + 1] += sound[(from + k) * 2 + 1] * gain;
    }
  }
  let peak = 0;
  if (!scale) for (const v of mix) peak = Math.max(peak, Math.abs(v));
  const lowered = Math.max(0, 20 * Math.log10((peak + 1e-9) / PEAK));
  scale ??= lowered ? PEAK / peak : 1;
  if (scale !== 1) for (let i = 0; i < mix.length; i++) mix[i] *= scale;
  return {mix, lowered, scale};
}

/** What was done at each join, for the receipt, and what in the sound somebody should look at. */
function describeJoins(P, {B, info, fps, notes, first, mix, lowered}) {
  const samples = RATE / fps, sound = c => soundOf(c.file, info), used = c => levels(sound(c), c.in * samples, c.out * samples);
  const floor = c => floorOf(used(c)), loud = (c, from, to) => level(sound(c), from, to) > floor(c) + 15;
  const voice = c => (sorted => sorted[Math.floor(sorted.length * 0.9)] ?? -180)(used(c)) + c.gainDb;
  // A take that nobody recorded and nobody put on the card may say anything.
  const hasLines = c => !B?.card(c) || !B.recorded(c.file) && B.use(B.card(c)).file !== c.file || B.lines(B.ids(c).map(B.find)).length;
  const speaks = c => {
    const span = hasLines(c) && speech.measure(c.file);
    return span && Math.min(c.out, span.endSeconds * fps) - Math.max(c.in, span.startSeconds * fps) > fps / 2;
  };
  const loudMs = (c, from, to) => {
    let ms = 0;
    for (let s = from * samples; s < to * samples; s += 2400) if (loud(c, s, s + 2400)) ms += 50;
    return ms;
  };
  return P.cuts.slice(1).map((c, i) => {
    const p = P.cuts[i], join = c.join, {dissolve, black} = join, out = P.rows[i], into = P.rows[i + 1], n = first + i;
    const say = text => notes.push(`${n}  ${clock(c.at, fps)}  ${p.shot} > ${c.shot}: ${text}`);

    // Dead sound around a plain cut. A hole shorter than a frame can't be trimmed and is not named.
    const start = c.at * samples, quiet = Math.min(floor(p) + p.gainDb, floor(c) + c.gainDb) - lowered - 10;
    let ends = 0, opens = 0;
    for (let s = start - 7200; s < start + 7200; s += 96) if (level(mix, s, s + 216) < quiet) s < start ? ends += 2 : opens += 2;
    if (join.picture === 'cut' && ends + opens >= 40 && info[p.file].sound && info[c.file].sound)
      say([`${ends + opens} ms hole in the sound`,
        ...(ends > 20 && ends < 140 ? [`${p.shot} is silent at its end, "out": ${p.out - Math.ceil(ends / 1000 * fps)} drops it`] : []),
        ...(opens > 20 && opens < 140 ? [`${c.shot} is silent at its start, "in": ${c.in + Math.ceil(opens / 1000 * fps)} drops it`] : []),
        ...(join.spare > join.tail ? [`or "tail": ${p.shot} has ${join.spare} unused frames`] : []),
        ...(c.in > join.lead ? [`or "lead": ${c.shot} has ${c.in}`] : [])].join('; '));

    // Where each take really stops and starts being heard. A word also has 100 ms over -40 dB beside it; a rustle does not.
    const stop = out.out * samples, begin = into.in * samples;
    if (out.fadeOut || into.fadeIn) {
      if (loud(p, stop - 960, stop) && loud(p, stop, stop + 960) && level(sound(p), stop - 4800, stop) > -40) say('the first sound is loud where it stops, a word may be cut');
      if (loud(c, begin - 960, begin) && loud(c, begin, begin + 960) && level(sound(c), begin, begin + 4800) > -40) say('the next sound is loud where it starts, a word may be cut');
    }
    const sinks = join.tail > dissolve ? 0 : dissolve ? loudMs(p, p.out, p.out + dissolve) : loudMs(p, p.out - black.out, p.out);
    const rises = join.lead ? 0 : loudMs(c, c.in, c.in + (dissolve || black.in));
    if (sinks > 100) say(`${sinks} ms of loud sound of ${p.shot} sinks into the fade`);
    if (rises > 100) say(`${rises} ms of loud sound of ${c.shot} starts under the fade`);
    let both = 0;
    for (let t = Math.max(out.at, into.at) * samples, end = Math.min(out.at + out.out - out.in, into.at + into.out - into.in) * samples; t < end; t += 2400) {
      const x = (out.in - out.at) * samples + t, y = (into.in - into.at) * samples + t;
      if (loud(p, x, x + 2400) && loud(c, y, y + 2400)) both += 50;
    }
    if (both > 50) say(`both takes are loud together for ${both} ms`);
    if (p.file === c.file && p.in < c.out && c.in < p.out) say(`${Math.min(p.out, c.out) - Math.max(p.in, c.in)} frames of the same take play twice`);
    const apart = Math.abs(voice(p) - voice(c));
    if (apart > 4 && Math.min(voice(p), voice(c)) > -35 && speaks(p) && speaks(c))
      say(`the voices are ${apart.toFixed(1)} dB apart (${voice(p).toFixed(0)} and ${voice(c).toFixed(0)} dB)`);

    const prior = B?.before(P.cuts, i) ?? p, change = B?.change(prior, c), skipped = (B?.skipped(prior, c) ?? []).map(s => s.id);
    return {n, at: c.at, from: p.shot, to: c.shot,
      used: [join.picture === 'cut' ? 'cut' : dissolve ? `dissolve ${dissolve}` : `black ${black.out}/${black.hold}/${black.in}`,
        [join.lead ? `lead ${join.lead}` : '', join.tail ? `tail ${join.tail}` : ''].filter(Boolean).join(' ')].filter(Boolean).join(', '),
      why: join.why ?? null, ...(join.asked ? {asked: join.asked} : {}), ...(skipped.length ? {apart: skipped} : {}),
      ...(change ? {scenes: [change.left.no, change.right.no], time: [change.left.time ?? null, change.right.time ?? null],
        cue: change.right.timeCue ?? null, board: change.exit?.transition ?? null} : {})};
  });
}

/** Where the list and the board differ. */
function boardNotes({cuts}, B, whole) {
  const notes = [], ids = cuts.flatMap(B.ids), order = B.cards.map(s => s.id), at = ids.map(id => order.indexOf(id)).filter(k => k >= 0), unchecked = new Map();
  const missing = order.slice(Math.min(...at), Math.max(...at) + 1).filter(id => !ids.includes(id)), unknown = [...new Set(ids.filter(id => id !== 'card' && !B.find(id)))];
  if (missing.length && whole) notes.push(`on the board but not in this film: ${missing.join(', ')}`);
  if (unknown.length) notes.push(`not on the board, so no scene rules for them: ${unknown.join(', ')}`);
  for (const c of cuts.filter(B.card)) {
    const shot = B.card(c), take = B.original(c.file), now = B.use(shot).file, listed = B.others(shot, null).some(t => t.file === take), mark = B.mark(shot, c.file);
    if (now ? fileDigest(B.original(now)) !== fileDigest(take) : !listed)
      notes.push(`${c.shot}: ${listed ? `the board has another take (${shortName(now)})` : `${shortName(c.file)} is not one of the board's takes`}`);
    if (mark) notes.push(`${c.shot}: this take was ${mark.startsWith('made') ? mark : `recorded with ${mark}`}`);
    if (!B.recorded(c.file) && (now !== c.file || B.lines(B.ids(c).map(B.find)).length)) unchecked.set(c.file, c.shot);
  }
  if (unchecked.size)
    notes.push(`no record of the words asked for in ${unchecked.size > 6 ? `${unchecked.size} takes` : [...new Set(unchecked.values())].join(', ')}: nobody compared them with the board`);
  return notes;
}

/** The ffmpeg graph of the picture. end: the fade that closes the film, over whatever plays last. */
function pictureGraph({cuts, frames}, {fps, rate, size, w, h}, end) {
  const files = [...new Set(cuts.map(c => c.file))], uses = files.map(() => 0), trims = [], edits = [], film = [];
  const clean = `setpts=PTS-STARTPTS,setsar=1,format=yuv420p,settb=1/${fps}`;
  const piece = (file, from, to, fades = '') => {
    const k = files.indexOf(file), id = `${k}_${uses[k]++}`;
    trims.push(`[s${id}]trim=start_frame=${from}:end_frame=${to},scale=${w}:${h}:flags=lanczos,${clean}${fades}[c${id}]`);
    return `[c${id}]`;
  };
  cuts.forEach((c, i) => {
    const {dissolve = 0, black = {}} = c.join ?? {}, from = c.in + dissolve;
    const fadeOut = cuts[i + 1]?.join.black.out;
    if (black.hold) {
      edits.push(`color=black:s=${size}:r=${rate},trim=end_frame=${black.hold},${clean}[b${i}]`);
      film.push(`[b${i}]`);
    }
    if (dissolve) {
      const p = cuts[i - 1];
      edits.push(`${piece(p.file, p.out, p.out + dissolve)}${piece(c.file, c.in, from)}xfade=transition=fade:duration=${
        (dissolve / fps).toFixed(6)}:offset=0,format=yuv420p,settb=1/${fps}[x${i}]`);
      film.push(`[x${i}]`);
    }
    const fades = (black.in ? `,fade=t=in:s=0:n=${black.in}` : '') + (fadeOut ? `,fade=t=out:s=${c.out - from - fadeOut}:n=${fadeOut}` : '');
    if (c.out > from) film.push(piece(c.file, from, c.out, fades));
  });
  const splits = uses.map((n, k) => `[${k}:v]fps=${rate}:start_time=0,split=${n}${Array.from({length: n}, (_, i) => `[s${k}_${i}]`).join('')}`);
  const close = end ? `,fade=t=out:s=${frames - end.frames}:n=${end.frames}:c=${end.colour}` : '';
  return ['-filter_complex', [...splits, ...trims, ...edits, `${film.join('')}concat=n=${film.length}:v=1${close}[v]`].join(';'), '-map', '[v]'];
}
const X264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-fps_mode', 'cfr'];

function summary(P, joins, {fps, size, notes}) {
  const row = j => `  ${j.n}  ${clock(j.at, fps)}  ${j.from} > ${j.to}  `, block = (title, rows) => rows.length && console.log(`${title}\n${rows.join('\n')}`);
  const changes = joins.filter(j => j.scenes && !j.apart), edited = joins.filter(j => !changes.includes(j) && (j.used !== 'cut' || j.why));
  console.log(`${P.cuts.length} cuts, ${P.frames} frames, ${(P.frames / fps).toFixed(2)} s, ${size}`);
  block('scene changes', changes.map(j => `${row(j)}${brief(j.time[0], 40)} > ${brief(j.time[1], 40)}\n      used ${j.used}; board ${j.board ?? 'nothing saved'}; ${j.why ?? 'NO REASON WRITTEN'}`));
  block('other joins with an edit or a reason', edited.map(j => `${row(j)}${j.used}${j.asked ? `, the user asked: "${brief(j.asked, 80)}"` : ''}${j.why ? `; ${j.why}` : ''}`));
  block('not next to each other on the board', joins.filter(j => j.apart).map(j => `${row(j)}without ${j.apart.length > 4 ? `${j.apart.length} shots` : j.apart.join(', ')}`));
  if (notes.length) console.log(`look at\n  ${notes.join('\n  ')}`);
}

function render([listFile, out, ...options]) {
  const around = options.includes('--around') ? Number(options[options.indexOf('--around') + 1]) : null, plain = options.includes('--plain'), soundOnly = options.includes('--sound');
  const film = openList(listFile, {around}), {list, B, info, fps, rate, size, notes} = film, stem = out.replace(/\.mp4$/, ''), wav = `${stem}.wav`, receipt = `${stem}.receipt.json`;
  if (around !== null) {
    if (!(around >= 1) || !list.cuts[around]) throw Error(`no join ${around}`);
    list.cuts = list.cuts.slice(around - 1, around + 1);
    delete list.cuts[0].join;
  }
  if (plain) for (const c of list.cuts) {                                                  // lines carried over a cut stay whole
    const {picture, lead = 0, tail = 0} = c.join ?? {};
    if (picture && picture !== 'cut') c.join = {lead, tail, why: `${picture} taken out to compare`};
  }
  const P = plan(list, info, fps, film.inside, around ?? 0);
  if (P.fail.length) throw Error(P.fail.join('\n'));
  claim([out, wav, receipt]);
  const {mix, lowered} = mixSound(P, info, fps), files = [...new Set(list.cuts.map(c => c.file))];
  if (lowered) notes.push(`whole mix lowered ${lowered.toFixed(1)} dB so its peak stays at -1 dBFS`);
  writeWav(wav, mix);
  const joins = describeJoins(P, {...film, first: around ?? 1, mix, lowered});
  if (B) notes.push(...boardNotes(list, B, around === null));
  if (!soundOnly) {
    ffmpeg([...files.flatMap(f => ['-i', f]), '-i', wav, ...pictureGraph(P, film), '-map', `${files.length}:a`, ...X264, '-r', rate,
      '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]);
    const made = +execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', out]);
    if (made !== P.frames) throw Error(`wrote ${made} frames, planned ${P.frames}`);
  }
  const kept = {...list, fps: rate, size};
  fs.writeFileSync(receipt, JSON.stringify({list: kept, listSha256: listDigest(kept), part: soundOnly ? 'only the sound' : around !== null ? 'one join' : plain ? 'a comparison' : 'film',
    sources: Object.fromEntries(files.map(f => [f, {...info[f], sha256: fileDigest(f)}])), frames: P.frames, joins, ...(B ? {boardSha256: fileDigest(B.file)} : {}), notes}, null, 1));
  summary(P, joins, film);
}

/**
 * The clock of a joined film for the music tools, as one line of JSON from its receipt. Every check of a delivery runs and nothing is rendered.
 * own: the frames of a shot's first stretch. The rest of its row is a hold, a card, a cutaway or another stretch, which count to it.
 */
function filmClock([listFile, storyboard]) {
  const film = openList(listFile, {storyboard}), {list, info, fps} = film, P = plan(list, info, fps, film.inside), rows = shotRows(P, deliverable(film));
  console.log(JSON.stringify({fps, frames: P.frames, film: filmId(readJson(listFile)),
    shots: rows.map(r => ({shotId: r.shot, start: r.start, frames: r.frames, own: r.out - r.in}))}));
}

/** What the builder cannot make a film of, said before anything is made or bought for it. Returns the board's cards. */
function deliverable({B, fps, rate}) {
  if (RATE % fps) throw Error(`the builder needs whole samples in a frame, and ${rate} frames a second has none: write "fps": "24/1" or "30/1" in the list, render it under a new name and watch it`);
  const cards = B.win.SCENES.map((s, card) => ({...s, card})).filter(s => s.type !== 'outro');
  const other = cards.find(s => s.type === 'broll' || s.visual?.slide || s.visual?.reuse || s.visual?.video?.groupPlan || s.sound?.audioSource !== 'video' && s.narration?.some(n => n.tts?.trim()));
  if (other) throw Error(`${other.id} is a slide, an inserted or an imported clip, or has a separately recorded voice; this board is still built card by card`);
  return cards;
}

/** WORKDIR/joined belongs to one build. Prints the frame rate for the builder; its other files are cards.tsv, segs.tsv, joined/rows.json and joined/key.wav. */
function deliver([listFile, workdir, size, storyboard]) {
  const joined = path.join(workdir, 'joined'), film = openList(listFile, {storyboard, size}), {list, B, info, fps, rate, notes} = film, {SCENES} = B.win;
  const cards = deliverable(film), P = plan(list, info, fps, film.inside), files = [...new Set(list.cuts.map(c => c.file))];
  const rows = shotRows(P, cards), last = P.cuts.at(-1), leaves = require('../../storyboard/references/structure-contract.js').sceneExitPlan(B.win).ending.transition;
  const end = ['dip', 'dip:white'].includes(leaves)                                            // as long as the builder's own; the outro comes out of it
    ? {frames: Math.round(Math.min(0.3 * fps, (last.out - last.in) / 4)), colour: leaves === 'dip' ? 'black' : 'white'} : undefined;
  // The first joined build of a folder keeps the card tables somebody wrote for the board. Later ones only replace their own.
  if (!fs.existsSync(joined)) for (const f of ['cards.tsv', 'segs.tsv'].map(f => path.join(workdir, f))) if (fs.existsSync(f)) fs.renameSync(f, `${f}.board`);
  fs.rmSync(joined, {recursive: true, force: true});
  fs.mkdirSync(joined, {recursive: true});
  const {mix, lowered, scale} = mixSound(P, info, fps), bytes = RATE / fps * 8;
  if (lowered) notes.push(`whole mix lowered ${lowered.toFixed(1)} dB so its peak stays at -1 dBFS`);
  // The builder's ducker listens to this, not to the whole film: a rain or a crash in a shot nobody speaks in does not lower the music.
  // ponytail: a shot with a line keys from its first frame to its last, and a shout the board does not list is not heard. A voice detector would narrow it; speech-span.js cannot tell a voice from a loud effect.
  const spoken = new Set(cards.filter(s => s.narration?.some(n => n.tts?.trim())).map(s => s.id));
  writeWav(path.join(joined, 'key.wav'), mixSound({rows: P.rows.filter(r => spoken.has(r.shot)), frames: P.frames}, info, fps, scale).mix);
  describeJoins(P, {...film, first: 1, mix, lowered});
  notes.push(...boardNotes(list, B, true));
  for (const r of rows) {                       // a cue keeps its distance from the first frame of the shot, whatever the list cut out of it or put into it
    const s = SCENES[r.card], {effects, silence, musicGain} = s.sound ?? {}, ahead = P.cuts.filter(c => c.shot === r.shot && c.file === r.file && c.at >= r.start && c.at < r.start + r.frames)
      .map(c => c.in - (c.at - r.start) - Math.round((s.edit?.in ?? 0) * fps)).sort((a, b) => Math.abs(b) - Math.abs(a))[0];
    if (Math.abs(ahead) > 3 && (effects?.some(e => e.audience) || silence || musicGain || JSON.stringify(B.win.MUSIC?.$timeline ?? []).includes(`"${r.shot}"`)))
      notes.push(`${r.shot}: its picture runs up to ${Math.abs(ahead)} frames ${ahead > 0 ? 'ahead of' : 'behind'} its card, so effects and music timed inside it come that much ${
        ahead > 0 ? 'late' : 'early'}: listen to them, and move them on the board`);
  }
  ffmpeg([...files.flatMap(f => ['-i', f]), ...pictureGraph(P, film, end), ...X264, '-r', rate,          // the whole film once, split where the shots start
    '-force_key_frames', rows.map(r => Math.max(0, (r.start - 0.5) / fps).toFixed(6)).join(), '-f', 'segment', '-segment_format', 'mp4',
    ...(rows.length > 1 ? ['-segment_frames', rows.slice(1).map(r => r.start).join()] : ['-segment_time', '1e6']), '-reset_timestamps', '1', path.join(joined, 'p%d.mp4')]);
  rows.forEach((r, i) => {
    fs.renameSync(path.join(joined, `p${i}.mp4`), path.join(joined, `v${r.card}.mp4`));
    writeWav(path.join(joined, `n${r.card}.wav`), Buffer.from(mix.buffer, r.start * bytes, r.frames * bytes));
  });
  const lines = r => SCENES[r.card].narration?.length ? SCENES[r.card].narration : [{}];
  fs.writeFileSync(path.join(workdir, 'cards.tsv'), rows.map(r => `${r.card}\tjoined/n${r.card}.wav\t1\tnone\tsync=1\n`).join(''));
  fs.writeFileSync(path.join(workdir, 'segs.tsv'), rows.flatMap(r => lines(r).map((n, j) => `${r.card}\t${j}\t${r.file}\t${n.tts || ''}\t${n.sub ?? n.tts ?? ''}\n`)).join(''));
  fs.writeFileSync(path.join(joined, 'rows.json'), JSON.stringify({fps, storyboard, rows, files, film: filmId(readJson(listFile))}, null, 1));
  for (const n of notes) console.error(`join: ${n}`);
  console.log(fps);
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const commands = {draft, pairs, look, render, deliver, clock: filmClock}, [name, ...args] = process.argv.slice(2);
  try {
    if (!commands[name]) throw Error(`use one of ${Object.keys(commands).join(', ')}`);
    await commands[name](args);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
