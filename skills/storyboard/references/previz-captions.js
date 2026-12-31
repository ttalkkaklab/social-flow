'use strict';
// The review copy of the silent previz reel: shot number, scene, speaker and line in a band under the picture.
// It is a local review file. The clean reel stays beside it, and neither one goes to a video model.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile, execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const acting = require('../../_shared/scene-acting.js');
const localization = require('./review-localization.js');

const VERSION = 2, BAND = 200, SHORT_SIDE = 720;
// capture-viewport.js stops at 16384 px, so a page holds up to 80 rows. ffmpeg cuts one page per run.
const ROWS = 60;
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
// ko and ko-KR read the same; zh and zh-Hant do not.
const script = tag => { try { const { language, script } = new Intl.Locale(tag).maximize(); return language + '-' + script; } catch { return String(tag); } };
const sameLanguage = (a, b) => script(a) === script(b);
const plain = text => String(text ?? '').replace(/\[[^\]]*\]\s*/g, '').trim();

function readBundle(dir) {
  const file = path.join(dir, 'review-localization.json');
  return fs.existsSync(file) ? localization.validate(JSON.parse(fs.readFileSync(file, 'utf8'))) : undefined;
}

/** When each line of a shot is heard, in seconds from the shot's opening. Estimates, scaled to fit the shot. */
function lineTimes(shot, length, language, timelineFps) {
  const lines = (shot.narration || []).filter(line => line?.tts?.trim());
  if (!lines.length) return { rows: [], tight: false };
  const spoken = line => Math.max(line.spokenSeconds || 0,
    acting.estimateSpeech(line.tts, language)?.seconds ?? Math.max(1, plain(line.tts).length / 12));
  let rows;
  try {
    // An action without a stated length leaves every later cue unknown, so only timed and overlapping actions count.
    const performance = (shot.performance || []).filter(e => e.kind !== 'action' || e.withGroup != null || e.durationSeconds != null);
    const sceneClock = Number.isFinite(timelineFps) && timelineFps > 0 ? { timelineFps } : {};
    rows = acting.planScenePerformance({ ...shot, ...sceneClock, narration: lines, performance }, spoken).performance
      .filter(beat => beat.kind !== 'action')
      .map(beat => ({ line: lines[beat.group - 1], start: beat.speechStartSeconds, end: beat.speechEndSeconds }));
  } catch { rows = undefined; }
  if (!rows || rows.length !== lines.length || rows.some(r => !Number.isFinite(r.start) || !Number.isFinite(r.end))) {
    let at = 0;
    rows = lines.map(line => ({ line, start: at, end: at += spoken(line) }));
  }
  const last = Math.max(...rows.map(r => r.end)), scale = Math.min(1, length / last);
  return { rows: rows.map(r => ({ ...r, start: r.start * scale, end: r.end * scale })), tight: scale < 1 };
}

/** One row per stretch of the reel. Silent shots keep their number so an edit note can name them. */
function captionPlan(win, dir, reel, language, bundleOverride) {
  const bundle = bundleOverride !== undefined ? bundleOverride : readBundle(dir), story = win.STORY?.language, source = bundle?.sourceLanguage || story;
  const target = language || source;
  const translate = value => bundle?.entries.find(entry => entry.source === value)?.translations[target];
  const native = !target || !source || sameLanguage(target, source);
  const sheets = win.SB_DOC?.characters || {};
  const names = new Map((Array.isArray(sheets) ? sheets : Object.entries(sheets).map(([id, c]) => ({ id, ...c }))).map(c => [c.id, c.name || c.id]));
  const scenes = new Map((win.STRUCTURE?.scenes || []).map(sc => [sc.no, sc]));
  const cues = [], spoken = [], untranslated = [], tight = [];
  // The source text stands in for a missing translation, and each one is listed once.
  const read = (shotId, text, ...sources) => {
    const found = [...sources, text].map(translate).find(Boolean);
    if (text && !found && !native && !untranslated.some(row => row.text === text)) untranslated.push({ shotId, text });
    return found || text;
  };
  let base = 0, lines = 0;
  for (const { shotId, frames } of reel.shots) {
    const shot = win.SCENES.find(s => s.id === shotId);
    const sceneFps = scenes.get(shot.scene)?.videoDirection?.fps;
    const timed = lineTimes(shot, frames / reel.fps, story, sceneFps);
    if (timed.tight) tight.push(shotId);
    const head = { shotId, scene: shot.scene ?? null };
    const rows = timed.rows.map(row => {
      const { line } = row, own = plain(line.sub || line.tts);
      spoken.push(line.tts);
      lines++;
      return { from: Math.min(frames - 1, Math.round(row.start * reel.fps)), to: Math.min(frames, Math.round((row.end + .4) * reel.fps)),
        speaker: read(shotId, names.get(line.speaker) || win.PRODUCTION?.cast?.[line.speaker]?.name || line.speaker || ''),
        text: read(shotId, own, line.tts, line.sub) };
    }).sort((a, b) => a.from - b.from).slice(0, frames);
    const summary = rows.length ? '' : read(shotId, shot.summary || '');
    let at = 0;
    rows.forEach((row, i) => {
      // Each later line keeps at least one frame, so no cue runs into the next shot.
      const left = rows.length - 1 - i, from = Math.max(at, Math.min(row.from, frames - 1 - left));
      const to = Math.min(frames - left, Math.max(from + 1, Math.min(row.to, rows[i + 1]?.from ?? frames)));
      if (from > at) cues.push({ ...head, from: base + at, to: base + from });
      cues.push({ ...head, from: base + from, to: base + to, speaker: row.speaker, text: row.text });
      at = to;
    });
    if (at < frames) cues.push({ ...head, from: base + at, to: base + frames, ...(summary ? { summary } : {}) });
    base += frames;
  }
  return { language: target, cues, spoken, lines, untranslated, tight };
}

const captionKey = (clipSha256, plan) => crypto.createHash('sha256')
  .update(JSON.stringify([VERSION, clipSha256, plan.language ?? null, plan.cues, plan.spoken])).digest('hex');

/** The saved copy when it still shows the current lines, translations and picture. */
function current(win, dir, reel) {
  const saved = reel?.captioned;
  if (!saved?.clip) return undefined;
  const plan = captionPlan(win, dir, reel, saved.language), file = path.resolve(dir, saved.clip);
  return saved.key === captionKey(reel.sha256, plan) && fs.existsSync(file) && sha(file) === saved.sha256 ? saved : undefined;
}

function page(cues, width) {
  const esc = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return '<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}' +
    'body{width:' + width + 'px;background:#111;color:#fff;font-family:"Apple SD Gothic Neo","Noto Sans CJK KR",system-ui,sans-serif}' +
    'div{height:' + BAND + 'px;padding:12px 24px;overflow:hidden}small{display:block;color:#9ab;font-size:22px}' +
    'b{display:block;color:#ffd58a;font-size:24px}p{font-size:34px;line-height:1.25;word-break:keep-all;overflow-wrap:anywhere}p.s{color:#bbb;font-size:26px}</style>' +
    cues.map(c => '<div><small>' + esc(c.shotId) + (c.scene == null ? '' : ' · #' + esc(c.scene)) + '</small>' +
      (c.text ? '<b dir="auto">' + esc(c.speaker) + '</b><p dir="auto">' + esc(c.text) + '</p>' : c.summary ? '<p class="s" dir="auto">' + esc(c.summary) + '</p>' : '') + '</div>').join('') +
    '<script>for(const d of document.querySelectorAll("div"))for(let p=d.querySelector("p"),n=34;p&&d.scrollHeight>' + BAND + '&&n>12;)p.style.fontSize=--n+"px"</script>';
}

const ffmpeg = args => new Promise((resolve, reject) => execFile('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args],
  { timeout: 120_000 }, error => error ? reject(error) : resolve()));

/** Write animatic.<language>.mp4 beside the reel. A dialogue or translation change needs this step alone. */
async function write(win, dir, reel, language, planOverride) {
  const plan = planOverride || captionPlan(win, dir, reel, language), key = captionKey(reel.sha256, plan);
  // The language names the file, and it can come from a board on disk.
  if (plan.language && !/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(plan.language)) throw new Error('subtitle language must be a tag such as ko or zh-Hans');
  const summary = { language: plan.language, lines: plan.lines, untranslated: plan.untranslated, tight: plan.tight };
  const source = path.resolve(dir, reel.clip), folder = path.dirname(source);
  const name = 'animatic.' + (plan.language || 'source') + '.mp4', dest = path.join(folder, name);
  const { capture } = require('../../produce/references/capture-viewport.js');
  const chrome = require('./location-guide.js').chrome();
  const size = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', source])).streams[0];
  const width = 2 * Math.round(size.width * SHORT_SIDE / Math.min(size.width, size.height) / 2);
  const height = 2 * Math.round(size.height * width / size.width / 2);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-captions-'));
  try {
    const pages = [];
    for (let i = 0; i < plan.cues.length; i += ROWS) pages.push(plan.cues.slice(i, i + ROWS));
    const draw = async (cues, i) => {
      const html = path.join(tmp, i + '.html'), strip = path.join(tmp, i + '.png'), out = path.join(tmp, i + '.mp4');
      fs.writeFileSync(html, page(cues, width));
      await capture({ chrome, url: pathToFileURL(html).href, output: strip, width, height: BAND * cues.length });
      const first = cues[0].from, last = cues.at(-1).to;
      const row = cues.map((c, k) => 'between(n,' + (c.from - first) + ',' + (c.to - first - 1) + ')*' + k * BAND).join('+');
      const graph = '[0:v]trim=start_frame=' + first + ':end_frame=' + last + ',setpts=PTS-STARTPTS,scale=' + width + ':' + height + ',setsar=1[v];' +
        '[1:v]loop=-1:1,setpts=N/' + reel.fps + '/TB,fps=' + reel.fps + ',setsar=1,crop=' + width + ':' + BAND + ":0:'" + row + "'[s];[v][s]vstack=shortest=1,format=yuv420p";
      await ffmpeg(['-i', source, '-i', strip, '-filter_complex', graph, '-an', '-r', String(reel.fps), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', out]);
      return out;
    };
    // Three pages at a time, and a failed batch finishes before its files are removed.
    const parts = [];
    for (let i = 0; i < pages.length; i += 3) {
      const batch = await Promise.allSettled(pages.slice(i, i + 3).map((cues, k) => draw(cues, i + k)));
      const failed = batch.find(row => row.status === 'rejected');
      if (failed) throw failed.reason;
      parts.push(...batch.map(row => row.value));
    }
    const list = path.join(tmp, 'parts.txt'), joined = path.join(tmp, 'joined.mp4');
    fs.writeFileSync(list, parts.map(file => "file '" + path.basename(file) + "'").join('\n') + '\n');
    await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', joined]);
    fs.copyFileSync(joined, dest);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return { record: { clip: path.relative(dir, dest), sha256: sha(dest), language: plan.language, key }, report: { path: dest, ...summary } };
}

module.exports = { sameLanguage, readBundle, lineTimes, captionPlan, captionKey, current, write };
