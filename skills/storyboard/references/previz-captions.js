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

const VERSION = 3, BAND = 200, SHORT_SIDE = 720;
// capture-viewport.js stops at 16384 px, so a page holds up to 80 rows. ffmpeg cuts one page per run.
const ROWS = 60;
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const sameLanguage = (a, b) => localization.sameLanguage(a, b);
const plain = text => String(text ?? '').replace(/\[[^\]]*\]\s*/g, '').trim();
const hasLetters = text => /\p{L}/u.test(String(text ?? ''));

const UNIQUE_SCRIPT_MATCHERS = {
  ko: { own: /\p{Script=Hangul}/u, allowed: /^[\p{Script=Hangul}\p{Script=Han}\P{L}]+$/u },
  ja: { own: /[\p{Script=Hiragana}\p{Script=Katakana}]/u, allowed: /^[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}\P{L}]+$/u },
  he: { own: /\p{Script=Hebrew}/u, allowed: /^[\p{Script=Hebrew}\P{L}]+$/u },
  th: { own: /\p{Script=Thai}/u, allowed: /^[\p{Script=Thai}\P{L}]+$/u },
  el: { own: /\p{Script=Greek}/u, allowed: /^[\p{Script=Greek}\P{L}]+$/u },
  hy: { own: /\p{Script=Armenian}/u, allowed: /^[\p{Script=Armenian}\P{L}]+$/u },
  ka: { own: /\p{Script=Georgian}/u, allowed: /^[\p{Script=Georgian}\P{L}]+$/u },
};

function inferFieldNative(text, targetTag) {
  const info = localization.languageInfo(targetTag);
  if (!info) return false;
  const matcher = UNIQUE_SCRIPT_MATCHERS[info.language];
  if (!matcher) return false;
  return matcher.own.test(text) && matcher.allowed.test(text);
}

function readBundle(dir) {
  const file = path.join(dir, 'review-localization.json');
  return fs.existsSync(file) ? localization.validate(JSON.parse(fs.readFileSync(file, 'utf8'))) : null;
}

function uniformCastTtsLanguage(win) {
  const langs = new Set();
  const sheets = win.SB_DOC?.characters || {};
  const sheetList = Array.isArray(sheets) ? sheets : Object.values(sheets);
  for (const c of sheetList) {
    const tag = localization.canonicalLanguageTag(c?.tts?.language || c?.language);
    if (tag) langs.add(localization.languageInfo(tag).key);
  }
  for (const c of Object.values(win.PRODUCTION?.cast || {})) {
    const tag = localization.canonicalLanguageTag(c?.tts?.language || c?.language);
    if (tag) langs.add(localization.languageInfo(tag).key);
  }
  if (langs.size !== 1) return null;
  for (const c of [...sheetList, ...Object.values(win.PRODUCTION?.cast || {})]) {
    const tag = localization.canonicalLanguageTag(c?.tts?.language || c?.language);
    if (tag) return tag;
  }
  return null;
}

function buildBundleLookup(bundle) {
  const exact = new Map();
  const trimmed = new Map();
  const ambiguousTrimmed = new Set();
  for (const entry of bundle?.entries || []) {
    exact.set(entry.source, entry);
    const key = entry.source.trim();
    if (trimmed.has(key) && trimmed.get(key).source !== entry.source) {
      ambiguousTrimmed.add(key);
      trimmed.delete(key);
    } else if (!ambiguousTrimmed.has(key)) {
      trimmed.set(key, entry);
    }
  }
  return { exact, trimmed };
}

function speakerDirectory(win) {
  const sheetNames = new Map();
  const sheetIds = new Set();
  const sheets = win.SB_DOC?.characters || {};
  const sheetList = Array.isArray(sheets)
    ? sheets
    : Object.entries(sheets).map(([id, c]) => ({ id, ...(c && typeof c === 'object' ? c : {}) }));
  for (const c of sheetList) {
    if (!c || typeof c !== 'object') continue;
    const id = typeof c.id === 'string' && c.id.trim() ? c.id.trim() : null;
    if (id) sheetIds.add(id);
    const name = typeof c.name === 'string' && c.name.trim() ? c.name.trim() : null;
    if (id && name) sheetNames.set(id, name);
  }
  const castNames = new Map();
  const castIds = new Set();
  for (const [id, c] of Object.entries(win.PRODUCTION?.cast || {})) {
    castIds.add(id);
    const name = typeof c?.name === 'string' && c.name.trim() ? c.name.trim() : null;
    if (name) castNames.set(id, name);
  }
  const narratorId = typeof win.SB_DOC?.narratorCharacterId === 'string' && win.SB_DOC.narratorCharacterId.trim()
    ? win.SB_DOC.narratorCharacterId.trim()
    : null;
  return { sheetNames, sheetIds, castNames, castIds, narratorId };
}

function resolveSpeaker(line, dir) {
  const label = typeof line?.speakerLabel === 'string' && line.speakerLabel.trim() ? line.speakerLabel.trim() : '';
  const rawId = typeof line?.speaker === 'string' && line.speaker.trim() ? line.speaker.trim() : '';
  if (label) return { speakerId: rawId || null, displayName: label, unresolved: null };
  const lookupId = rawId || dir.narratorId || '';
  if (!lookupId) return { speakerId: null, displayName: '', unresolved: null };
  const resolved = dir.sheetNames.get(lookupId) || dir.castNames.get(lookupId);
  if (resolved) return { speakerId: lookupId, displayName: resolved, unresolved: null };
  if (dir.sheetIds.has(lookupId) || dir.castIds.has(lookupId)) {
    return {
      speakerId: lookupId,
      displayName: '',
      unresolved: {
        kind: 'speaker',
        code: 'speaker_name_missing',
        speakerId: lookupId,
        detail: `Character "${lookupId}" has no display name on the sheet or cast`,
      },
    };
  }
  // Legacy boards may store a literal display name directly in line.speaker.
  return { speakerId: rawId || null, displayName: lookupId, unresolved: null };
}

/** When each line of a shot is heard, in seconds from the shot's opening. Estimates, scaled to fit the shot. */
function lineTimes(shot, length, language, timelineFps) {
  const lines = (shot.narration || []).filter(line => {
    const rawTts = typeof line?.tts === 'string' ? line.tts.trim() : '';
    const rawSub = typeof line?.sub === 'string' ? line.sub.trim() : '';
    return Boolean(plain(rawSub) || plain(rawTts));
  });
  if (!lines.length) return { rows: [], tight: false };
  const spoken = line => {
    const basis = (typeof line.tts === 'string' && line.tts.trim()) ? line.tts : (line.sub || '');
    return Math.max(line.spokenSeconds || 0,
      acting.estimateSpeech(basis, language)?.seconds ?? Math.max(1, plain(basis).length / 12));
  };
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
  // Explicit null means the caller already confirmed the localization file is absent (never touch disk).
  // Undefined preserves legacy callers that ask captionPlan to read review-localization.json directly.
  const bundle = bundleOverride === undefined ? readBundle(dir) : bundleOverride;
  const storyLang = localization.canonicalLanguageTag(win.STORY?.language);
  const contentLang = localization.canonicalLanguageTag(win.SB_DOC?.contentLanguage);
  const bundleSourceLang = localization.canonicalLanguageTag(bundle?.sourceLanguage);
  const castLang = uniformCastTtsLanguage(win);
  const boardSource = storyLang || contentLang || bundleSourceLang || castLang || null;

  let target = null;
  if (language !== undefined && language !== null && String(language).trim() !== '') {
    const canon = localization.canonicalLanguageTag(language);
    if (!canon) throw new Error('subtitle language must be a valid BCP-47 tag such as ko or zh-Hans');
    target = canon;
  } else {
    target = boardSource;
  }

  const unresolved = [];
  if (storyLang && bundleSourceLang && !sameLanguage(storyLang, bundleSourceLang)) {
    unresolved.push({
      shotId: null,
      kind: 'language',
      code: 'source_language_conflict',
      detail: `review-localization.json sourceLanguage "${bundleSourceLang}" conflicts with STORY.language "${storyLang}"`,
    });
  }

  const bundleMatch = bundle && target
    ? localization.resolveBundleLanguage(bundle.languages, target)
    : { code: null, match: 'none' };
  const bundleLanguage = bundleMatch.code;
  if (bundleMatch.match === 'ambiguous') {
    unresolved.push({
      shotId: null,
      kind: 'language',
      code: 'ambiguous_bundle_language',
      detail: `Multiple compatible localization columns (${bundleMatch.candidates.join(', ')}) match "${target}"; pass a specific regional tag`,
    });
  }

  const lookup = buildBundleLookup(bundle);
  const speakers = speakerDirectory(win);
  const scenes = new Map((win.STRUCTURE?.scenes || []).map(sc => [sc.no, sc]));
  const shotIndexById = new Map((win.SCENES || []).map((s, idx) => [s.id, idx + 1]));
  const shotLanguages = win.SB_DOC?.shotLanguages && typeof win.SB_DOC.shotLanguages === 'object'
    ? win.SB_DOC.shotLanguages
    : {};

  const cues = [], spoken = [], untranslated = [], tight = [], dropped = [];
  const evidenceByShot = {};
  const recordEvidence = (shotId, item) => {
    if (!evidenceByShot[shotId]) evidenceByShot[shotId] = [];
    evidenceByShot[shotId].push(item);
  };
  const addUntranslated = (shotId, text, meta) => {
    if (!text) return;
    if (!untranslated.some(row => row.text === text && row.kind === meta.kind)) {
      untranslated.push({ shotId, text, kind: meta.kind, ...(meta.lineId ? { lineId: meta.lineId } : {}) });
    }
  };

  const lookupTranslation = (candidates) => {
    if (!bundle || !bundleLanguage) return null;
    const seen = new Set();
    const list = [];
    for (const value of candidates) {
      if (typeof value !== 'string' || !value.trim()) continue;
      if (!seen.has(value)) { seen.add(value); list.push(value); }
    }
    for (const candidate of list) {
      const entry = lookup.exact.get(candidate);
      const translated = entry?.translations?.[bundleLanguage];
      if (typeof translated === 'string' && translated.trim()) {
        return { matchedKey: entry.source, value: translated };
      }
    }
    for (const candidate of list) {
      const entry = lookup.trimmed.get(candidate.trim());
      const translated = entry?.translations?.[bundleLanguage];
      if (typeof translated === 'string' && translated.trim()) {
        return { matchedKey: entry.source, value: translated };
      }
    }
    return null;
  };

  const resolveField = (shotId, shotSource, displayText, candidates, meta) => {
    if (!displayText) return '';
    if (!hasLetters(displayText)) {
      recordEvidence(shotId, {
        ...meta,
        sourceText: displayText,
        sourceLanguage: shotSource,
        bundleLanguage,
        matchedKey: null,
        resolution: 'non_linguistic',
        outputText: displayText,
      });
      return displayText;
    }

    const hit = lookupTranslation(candidates);
    if (hit) {
      const resolution = hit.value === displayText ? 'explicit_identity' : 'translated';
      recordEvidence(shotId, {
        ...meta,
        sourceText: displayText,
        sourceLanguage: shotSource,
        bundleLanguage,
        matchedKey: hit.matchedKey,
        resolution,
        outputText: hit.value,
      });
      return hit.value;
    }

    if (!target) {
      recordEvidence(shotId, {
        ...meta,
        sourceText: displayText,
        sourceLanguage: shotSource,
        bundleLanguage,
        matchedKey: null,
        resolution: 'native',
        outputText: displayText,
      });
      return displayText;
    }

    if (shotSource && sameLanguage(target, shotSource)) {
      recordEvidence(shotId, {
        ...meta,
        sourceText: displayText,
        sourceLanguage: shotSource,
        bundleLanguage,
        matchedKey: null,
        resolution: 'native',
        outputText: displayText,
      });
      return displayText;
    }

    if (!shotSource && inferFieldNative(displayText, target)) {
      recordEvidence(shotId, {
        ...meta,
        sourceText: displayText,
        sourceLanguage: null,
        bundleLanguage,
        matchedKey: null,
        resolution: 'native_inferred',
        outputText: displayText,
      });
      return displayText;
    }

    addUntranslated(shotId, displayText, meta);
    recordEvidence(shotId, {
      ...meta,
      sourceText: displayText,
      sourceLanguage: shotSource,
      bundleLanguage,
      matchedKey: null,
      resolution: 'untranslated',
      outputText: displayText,
    });
    return displayText;
  };

  let base = 0, lines = 0;
  for (const { shotId, frames } of reel.shots) {
    const shot = (win.SCENES || []).find(s => s.id === shotId);
    if (!shot) continue;
    evidenceByShot[shotId] = [];
    const oneBased = shotIndexById.get(shotId);
    const shotOverrideLang = oneBased != null
      ? localization.canonicalLanguageTag(shotLanguages[oneBased] ?? shotLanguages[String(oneBased)])
      : null;
    const shotSource = shotOverrideLang || boardSource;
    const sceneFps = scenes.get(shot.scene)?.videoDirection?.fps;
    const timed = lineTimes(shot, frames / reel.fps, shotSource || storyLang || undefined, sceneFps);
    if (timed.tight) tight.push(shotId);
    const head = { shotId, scene: shot.scene ?? null };

    const allRows = timed.rows.map(row => {
      const { line } = row;
      const rawSub = typeof line.sub === 'string' ? line.sub.trim() : '';
      const rawTts = typeof line.tts === 'string' ? line.tts.trim() : '';
      const cleanSub = plain(rawSub);
      const cleanTts = plain(rawTts);
      const own = cleanSub || cleanTts;
      if (rawTts) spoken.push(line.tts);
      lines++;

      // When written subtitle differs from spoken TTS, only written-form keys may satisfy it.
      const textCandidates = cleanSub && cleanSub !== cleanTts
        ? [rawSub, cleanSub]
        : [rawSub, rawTts, cleanTts, own];

      const sp = resolveSpeaker(line, speakers);
      if (sp.unresolved) {
        unresolved.push({ shotId, ...sp.unresolved, ...(line.id ? { lineId: line.id } : {}) });
      }
      const speakerText = sp.displayName
        ? resolveField(shotId, shotSource, sp.displayName, [sp.displayName], {
            kind: 'speaker',
            ...(line.id ? { lineId: line.id } : {}),
            ...(sp.speakerId ? { speakerId: sp.speakerId } : {}),
          })
        : '';

      const dialogueText = resolveField(shotId, shotSource, own, textCandidates, {
        kind: 'dialogue',
        ...(line.id ? { lineId: line.id } : {}),
        ...(sp.speakerId ? { speakerId: sp.speakerId } : {}),
        rawTts: rawTts || null,
        rawSub: rawSub || null,
      });

      return {
        from: Math.min(frames - 1, Math.round(row.start * reel.fps)),
        to: Math.min(frames, Math.round((row.end + 0.4) * reel.fps)),
        speaker: speakerText,
        text: dialogueText,
      };
    }).sort((a, b) => a.from - b.from);

    if (allRows.length > frames) {
      dropped.push({ shotId, totalLines: allRows.length, visibleLines: frames });
      if (!tight.includes(shotId)) tight.push(shotId);
    }
    const rows = allRows.slice(0, frames);
    const rawSummary = typeof shot.summary === 'string' ? shot.summary.trim() : '';
    const summary = rows.length || !rawSummary
      ? ''
      : resolveField(shotId, shotSource, rawSummary, [shot.summary, rawSummary], { kind: 'summary' });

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

  return {
    version: VERSION,
    language: target,
    sourceLanguage: boardSource,
    bundleLanguage,
    cues,
    spoken,
    lines,
    untranslated,
    unresolved,
    tight,
    dropped,
    evidenceByShot,
  };
}

const captionKey = (clipSha256, plan) => crypto.createHash('sha256')
  .update(JSON.stringify([
    VERSION,
    clipSha256,
    plan.language ?? null,
    plan.bundleLanguage ?? null,
    plan.cues,
    plan.spoken,
    plan.evidenceByShot ?? {},
  ])).digest('hex');

/** The saved copy when it still shows the current lines, translations and picture. */
function current(win, dir, reel) {
  const saved = reel?.captioned;
  if (!saved?.clip) return undefined;
  const plan = captionPlan(win, dir, reel, saved.language), file = path.resolve(dir, saved.clip);
  return saved.key === captionKey(reel.sha256, plan) && fs.existsSync(file) && sha(file) === saved.sha256 ? saved : undefined;
}

function typographyForLanguage(language) {
  const info = localization.languageInfo(language);
  const lang = info?.language || '';
  const script = info?.script || '';
  let fontFamily = 'system-ui,-apple-system,"Noto Sans","Apple SD Gothic Neo",sans-serif';
  if (lang === 'ko') fontFamily = '"Apple SD Gothic Neo","Noto Sans CJK KR","Malgun Gothic",system-ui,sans-serif';
  else if (lang === 'ja') fontFamily = '"Hiragino Sans","Yu Gothic","Noto Sans CJK JP",system-ui,sans-serif';
  else if (lang === 'zh' && script === 'Hant') fontFamily = '"PingFang TC","Hiragino Sans CNS","Noto Sans CJK TC",system-ui,sans-serif';
  else if (lang === 'zh') fontFamily = '"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC",system-ui,sans-serif';
  else if (lang === 'th') fontFamily = '"Thonburi","Noto Sans Thai",system-ui,sans-serif';
  else if (lang === 'ar' || lang === 'fa' || lang === 'ur') fontFamily = '"Geeza Pro","Noto Sans Arabic",system-ui,sans-serif';
  else if (lang === 'he') fontFamily = '"Arial Hebrew","Noto Sans Hebrew",system-ui,sans-serif';
  else if (lang === 'hi') fontFamily = '"Kohinoor Devanagari","Noto Sans Devanagari",system-ui,sans-serif';
  return {
    canonical: info?.canonical || '',
    dir: info?.rtl ? 'rtl' : 'ltr',
    fontFamily,
    wordBreak: lang === 'ko' ? 'keep-all' : 'normal',
  };
}

function page(cues, width, language) {
  const esc = value => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const escAttr = value => esc(value).replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const typo = typographyForLanguage(language);
  const htmlAttrs = (typo.canonical ? ' lang="' + escAttr(typo.canonical) + '"' : '') + ' dir="' + typo.dir + '"';
  return '<!doctype html><html' + htmlAttrs + '><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}' +
    'body{width:' + width + 'px;background:#111;color:#fff;font-family:' + typo.fontFamily + '}' +
    'div{height:' + BAND + 'px;padding:12px 24px;overflow:hidden}' +
    'small{display:block;color:#9ab;font-size:22px;line-height:1.2;unicode-bidi:isolate}' +
    'b{display:block;color:#ffd58a;font-size:24px;line-height:1.2;unicode-bidi:isolate;overflow-wrap:anywhere}' +
    'p{font-size:34px;line-height:1.25;word-break:' + typo.wordBreak + ';overflow-wrap:anywhere;unicode-bidi:isolate}' +
    'p.s{color:#bbb;font-size:26px}</style>' +
    cues.map(c => '<div data-shot="' + escAttr(c.shotId) + '"><small dir="ltr">' + esc(c.shotId) + (c.scene == null ? '' : ' · #' + esc(c.scene)) + '</small>' +
      (c.text ? '<b dir="auto">' + esc(c.speaker) + '</b><p dir="auto">' + esc(c.text) + '</p>' : c.summary ? '<p class="s" dir="auto">' + esc(c.summary) + '</p>' : '') + '</div>').join('') +
    '<script>window.STORYBOARD_READY=(async()=>{if(document.fonts&&document.fonts.ready)await document.fonts.ready;const over=[];' +
    'for(const d of document.querySelectorAll("div")){const overflows=()=>d.scrollHeight>' + BAND + '||d.scrollWidth>d.clientWidth;' +
    'const shrink=(el,min)=>{if(!el)return;let n=Math.floor(parseFloat(getComputedStyle(el).fontSize)||min);while(overflows()&&n>min){n-=1;el.style.fontSize=n+"px";}};' +
    'shrink(d.querySelector("p"),12);shrink(d.querySelector("b"),14);shrink(d.querySelector("small"),14);' +
    'if(overflows())over.push(d.dataset.shot||"unknown");}' +
    'if(over.length)document.documentElement.dataset.captionOverflow=JSON.stringify([...new Set(over)]);})();</script></html>';
}

const ffmpeg = args => new Promise((resolve, reject) => execFile('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args],
  { timeout: 120_000 }, error => error ? reject(error) : resolve()));

/** Write animatic.<language>.mp4 beside the reel. A dialogue or translation change needs this step alone. */
async function write(win, dir, reel, language, planOverride, opts = {}) {
  const plan = planOverride || captionPlan(win, dir, reel, language);
  const key = captionKey(reel.sha256, plan);
  // The language names the file, and it can come from a board on disk.
  if (plan.language && !localization.canonicalLanguageTag(plan.language)) {
    throw new Error('subtitle language must be a valid BCP-47 tag such as ko or zh-Hans');
  }
  if (opts.strict && (plan.untranslated.length || plan.unresolved.length)) {
    throw new Error('caption_translations_required: ' + JSON.stringify({
      language: plan.language,
      untranslated: plan.untranslated,
      unresolved: plan.unresolved,
    }));
  }
  const summary = {
    language: plan.language,
    bundleLanguage: plan.bundleLanguage ?? null,
    lines: plan.lines,
    untranslated: plan.untranslated,
    unresolved: plan.unresolved ?? [],
    tight: plan.tight,
    dropped: plan.dropped ?? [],
  };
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
      fs.writeFileSync(html, page(cues, width, plan.language));
      const viewport = await capture({ chrome, url: pathToFileURL(html).href, output: strip, width, height: BAND * cues.length });
      if (viewport?.captionOverflow) {
        throw new Error('caption_layout_overflow: subtitle text could not fit in the caption band for shot(s) ' + viewport.captionOverflow);
      }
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
  return {
    record: {
      clip: path.relative(dir, dest),
      sha256: sha(dest),
      language: plan.language,
      ...(plan.bundleLanguage ? { bundleLanguage: plan.bundleLanguage } : {}),
      key,
    },
    report: { path: dest, ...summary },
  };
}

module.exports = {
  VERSION,
  sameLanguage,
  readBundle,
  lineTimes,
  captionPlan,
  captionKey,
  current,
  page,
  typographyForLanguage,
  write,
};
