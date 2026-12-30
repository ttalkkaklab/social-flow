#!/usr/bin/env node
/**
 * cost-preview.js — what this episode has already spent, and what its video slots will cost.
 *
 *   cost-preview.js <storyboard dir | scenes.js>            human-readable summary
 *   cost-preview.js <storyboard dir | scenes.js> --json     machine-readable, for SB_DOC.cost
 *   cost-preview.js <storyboard dir | scenes.js> --sbdoc    the SB_DOC.cost block, ready to paste
 *   cost-preview.js --selftest                              pins the routing table and the drift guard
 *
 * ## Why this exists
 *
 * Approval at storyboard §7 is the last free moment. After it, every generated-video
 * slot turns into an API call that bills, and one generated b-roll can cost more than
 * every image in the episode put together. So the approval screen has to say two
 * numbers: what has gone out already (images, from the ledger) and what saying yes
 * commits (the video slots, from scenes.js).
 *
 * ## Two files, two jobs
 *
 *   .work/cost-tally.tsv     the actual ledger — what was really spent (cost-tally.md)
 *   .work/cost-forecast.tsv  written here — the projection for this episode's video slots
 *
 * `--json` is the read-only lane and writes neither: board.js calls it once per episode to
 * draw a page, and observing a channel must not change every episode in it.
 *
 * `.work/cost-estimate.tsv` is a third file and belongs to the unattended cap check
 * (unattended-lifecycle.md#cap-check): a whole-episode projection used only for the cap
 * verdict. This script never reads or writes it, so an
 * unattended run's cap check and a storyboard's approval screen can't clobber each other.
 *
 * ## Prices come from one place and the maths from one calculator
 *
 * The projection is rows in `cost-tally.tsv` format, and the totals come from running
 * `cost-report.sh` — the same calculator the post-hoc report uses, reading the same
 * `prices.tsv`. Nothing here knows a unit price. If the estimate and the bill came from
 * different calculators, the estimate would mean nothing.
 *
 * ## What lands in the forecast — video slots only
 *
 * TTS and music stay out on purpose. `music.lyria-realtime` has no published unit price,
 * so its key is `?` in prices.tsv and the calculator refuses a verdict on any file
 * carrying it (exit 1, by design — a silent $0 shrinks the episode). Putting it in the
 * forecast would make every forecast unreadable. What is left — the stills and the video
 * slots — is where saying yes actually spends money.
 *
 * Exit codes follow cost-report.sh so a caller can branch the same way:
 *   0  ok
 *   1  verdict unavailable (unknown key, or a price still unconfirmed)
 *   3  input error (path missing, scenes.js unreadable)
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { evaluateWindowScript } = require('../../_shared/scenes-vm.js');
const { spawnSync } = require('child_process');

const SELF_DIR = __dirname;
const REPORT_SH = path.join(SELF_DIR, 'cost-report.sh');
const { scenePlan } = require('../../produce/references/seedance-route.js');

function die(msg, code) {
  process.stderr.write('cost-preview: ' + msg + '\n');
  process.exit(code === undefined ? 3 : code);
}

/**
 * Routing table — the route each slot is planned to leave the storyboard on.
 *
 * The source of truth for the rules is ../../produce/references/video-model-selection.md
 * §The four selection rules; what is frozen here is only the price key each route bills on.
 *
 *   Every slot defaults to Seedance 2.0 and bills the seconds actually requested. Veo left
 *   on 2026-10-31 (no voice reference); a board that still names it fails in scenePlan.
 *   A quote speech clip is planned by scenePlan on the fixed-voice reference route.
 */
const ROUTES = {
  'broll/seedance': {
    key: 'seedance.2-0.1080p',
    why: 'seedance_img2video · generateAudio true — the slot plays the clip\'s own sound'
  },
  'motion/seedance': {
    key: 'seedance.2-0.1080p',
    why: 'seedance_img2video · silent — the builder keeps only the video track'
  },
  /* The host lane (owner directive 2026-09-07): under Grok the CLI's own image_to_video takes
     the clip on the subscription allowance, so the row bills the requested seconds at $0 — the
     slot still shows on the approval page as a generated shot, with its 720p ceiling. A speech
     clip goes through reference_to_video, which takes 6 or 10 seconds; choose the smallest covering option. */
  'broll/host': {
    key: 'video.host',
    why: 'host image_to_video — the CLI\'s own video tool on the subscription allowance · 720p ceiling'
  },
  'motion/host': {
    key: 'video.host',
    why: 'host image_to_video · silent use — the builder keeps only the video track · 720p ceiling'
  },
  'quote/host': {
    key: 'video.host', supportedSeconds: [6, 10],
    why: 'host reference_to_video · 6 or 10 s, round up to cover the shot · a preset voice, 720p ceiling'
  },
  'footage/host': {
    key: 'video.host',
    why: 'host image_to_video — a footage slide clip on the CLI\'s own tool · 720p ceiling'
  },
  /* The astra lane: our own LTX-2.5 box (video-model-selection §ASTRA). Like the host rows it
     bills $0 — the cost is wall clock (66-184s a job, one at a time), which this forecast does not
     price. The slot still shows on the approval page as a generated shot. A speech clip goes
     through audio-driven generation, and that clip does not take its length from the track
     either — without an explicit frame count the box renders 121 frames whatever the audio is —
     so the forecast and the call both read the cut's approved seconds, not the take. */
  'broll/astra': {
    key: 'video.astra',
    why: 'astra_img2video — our own LTX-2.5 box · no per-second charge, one job at a time'
  },
  'motion/astra': {
    key: 'video.astra',
    why: 'astra_img2video · silent use — the builder keeps only the video track · our own LTX-2.5 box'
  },
  'quote/astra': {
    key: 'video.astra',
    why: 'astra_audio2video — the cut\'s own seconds; the clip does not inherit the track length · our own LTX-2.5 box'
  },
  'footage/astra': {
    key: 'video.astra',
    why: 'astra_img2video — a footage slide clip on our own LTX-2.5 box'
  },
  /* A footage slide (scenes-schema §footage treatment — retired 2026-09-05, priced only so an
     archived board's forecast still adds up) carries one generated clip per reveal
     group. The builder keeps only the video track, so the silent Seedance route applies — and
     it bills the seconds each shot asks for. These shots are outside generatedVideoMax; the
     forecast is where their spend becomes visible, and storyboard §5's gate is where it is approved. */
  'footage/seedance': {
    key: 'seedance.2-0.1080p',
    why: 'seedance_img2video · silent — a footage slide clip; the builder keeps only the video track'
  },
  /* Stills moved behind the approval gate on 2026-09-04 (owner directive — a plan the user
     rejects must cost nothing), so they are a projection now, not a ledger line. Every still
     bills on the saved image model (PRODUCTION.modelSettings.models.image — model-settings.md,
     2026-10-16): host → image.host, gpt-image → image.gpt-image-2.<quality>, zimage/mlx →
     image.local. Only a legacy board with no saved model keeps the old split — gpt high for the
     cover and every still a video engine reads, local for the rest. */
  'still/gpt': {
    key: 'image.gpt-image-2.high', fixedQty: 1,
    why: 'gpt_image_text2img — the saved image model (legacy boards: the cover and every still a video engine reads)'
  },
  'still/local': {
    key: 'image.local', fixedQty: 1,
    why: 'image_local_generate / mlx_image_generate — on-device, $0'
  },
  'still/host': {
    key: 'image.host', fixedQty: 1,
    why: 'host-provided image generation — included allowance, no separately billed image API'
  },
  'art/gpt': {
    key: 'image.gpt-image-2.high', fixedQty: 1,
    why: 'gpt_image_text2img — a slide art plate on the saved image model'
  },
  'art/local': {
    key: 'image.local', fixedQty: 1,
    why: 'image_local_generate — a slide art plate, $0'
  },
  'art/host': {
    key: 'image.host', fixedQty: 1,
    why: 'host image_gen — a slide art plate on the CLI\'s own tool, $0'
  }
};

/** The route a named engine resolves to: `host` is the CLI's own video tool (owner directive
    2026-09-07), the two API names pass through, anything else is the slot's type default. */
/* An engine name this forecast knows how to price. An unknown name falls back to the slot's
 * default — which is why a new engine has to be added here and in ROUTES on the same change:
 * a missing name does not error, it quietly bills the fallback vendor for a call we never make. */
function routeEngine(named, fallback) {
  return ['host', 'seedance', 'astra'].includes(named) ? named : fallback;
}

/**
 * Reads scenes.js with the shared literal-only parser — the same contract
 * format-resolve.js:readScenes and extract-text.js use. The file is a plain script
 * assigning window.SCENES / window.THEME at top level.
 */
function readScenes(file) {
  const src = fs.readFileSync(file, 'utf8');
  try {
    const win = evaluateWindowScript(src, { filename: file });
    if (!Array.isArray(win.SCENES)) die('scenes.js has no window.SCENES array');
    return win;
  } catch (e) {
    die('failed to evaluate scenes.js: ' + (e && e.message));
  }
}

/**
 * The episode's video slots, in shot order.
 *
 * This function and costFingerprint below decide the same thing — which shots cost money.
 * The fingerprint is duplicated into storyboard-html-template.html so the check strip can
 * tell a stale estimate from a fresh one; --selftest fails if the two copies drift.
 */
function videoSlots(scenes, production) {
  const slots = [];
  const creditScenes = new Map();
  scenes.forEach((shot, i) => {
    const s = shot || {};
    const v = s.visual || {};
    const shotNo = i + 1;
    if (v.reuse !== undefined) { scenePlan(s); return; } // Validated import, no paid slot.
    // A supplied file (a recording, or a free stock clip with its license record) bills nothing.
    if (s.type === 'outro' || (!v.video && (['recording', 'screencast'].includes(v.source) || v.picture === 'recording' ||
        (v.source === 'stock' && typeof v.clip === 'string')))) return;
    const plan = scenePlan(s, production);
    if (plan?.liveQuoteRequired) {
      const sceneNo = s.scene ?? shotNo;
      const previous = creditScenes.get(sceneNo);
      if (previous) {
        if (previous.plan.model !== plan.model || previous.plan.resolution !== plan.resolution)
          throw new Error('The Higgsfield forecast needs one model and resolution for scene ' + sceneNo);
        previous.duration += Number(s.duration);
        previous.plan.durationSeconds = previous.duration;
      } else {
        const slot = { shot:shotNo, sceneNo, kind:plan.kind, engine:plan.engine, duration:Number(s.duration), plan, label:'Higgsfield scene ' + sceneNo };
        creditScenes.set(sceneNo,slot);
        slots.push(slot);
      }
    } else if (plan && plan.priceKey) {
      slots.push({ shot: shotNo, kind: plan.kind, engine: plan.engine, duration: Number(s.duration),
        plan, label: plan.kind === 'motion' ? 'motion background' : plan.kind === 'quote' ? 'speech clip' : 'b-roll' });
    } else if (s.type === 'broll') {
      const engine = routeEngine(v.engine, 'seedance');
      slots.push({ shot: shotNo, kind: 'broll', engine, duration: Number(s.duration) || 0,
                   label: 'b-roll after scene ' + (s.after === undefined ? '?' : s.after) });
    } else if (v.video) {
      const engine = routeEngine(v.video.engine || v.engine, 'seedance');
      slots.push({ shot: shotNo, kind: 'motion', engine, duration: Number(s.duration) || 0,
                   label: 'motion background' });
    } else if (s.type === 'quote' && v.clip && typeof v.clip === 'object') {
      slots.push({ shot: shotNo, kind: 'quote', engine: routeEngine(v.clip.engine || v.engine, 'seedance'), duration: Number(s.duration) || 0,
                   label: 'speech clip' + (s.speaker ? ' · ' + s.speaker : '') });
    }
    const sl = v.slide;
    if (sl && sl.treatment === 'footage' && Array.isArray(sl.shots)) {
      sl.shots.forEach((sh, j) => {
        const shot = sh || {};
        if (shot.reuse) return;   // a reuse shot copies an existing clip (scenes-schema §Existing generated clip input) — no call, no slot
        const engine = routeEngine(shot.engine || v.engine, 'seedance');
        slots.push({ shot: shotNo, kind: 'footage', engine, duration: Number(shot.duration) || 0,
                     label: 'footage clip g' + (shot.group || j + 1) });
      });
    }
  });
  return slots;
}

/**
 * The episode's still slots, in shot order — the images produce §1.5 and §3.6 will generate.
 *
 * A scene needs a still exactly when it carries a `bgPrompt` (a slide scene has none — its
 * screen is HTML; a filmed scene has none — the screen is the recording). Slide art plates
 * are counted separately off `slide.arts`. Deliberately kept out of costFingerprint: the
 * fingerprint tracks the video slots the check strip warns about, and it is duplicated into
 * storyboard-html-template.html, where a still count would go stale for $0.
 */
/** The price route of the saved image model (model-settings.md); null when the board has none. */
function savedStillEngine(imageModel) {
  const e = imageModel && imageModel.engine;
  if (!e) return null;
  if (e === 'gemini-image') return {engine:e, model:imageModel.model};
  const engine = e === 'host' ? 'host' : e === 'gpt-image' ? 'gpt' : 'local';   // zimage · mlx — on-device, $0
  return { engine, ...(engine==='gpt'?{model:imageModel.model}:{}), quality: engine === 'gpt' ? imageModel.quality || 'high' : undefined };
}

function stillSlots(scenes, imageProvider, imageModel) {
  const saved = savedStillEngine(imageModel);
  /* Legacy boards only — no PRODUCTION.modelSettings (before 2026-10-16). There the stills a
     video engine reads as its input went to gpt high, never the local engine: a b-roll takes
     its source from the scene at its `after` index, and a motion-background scene feeds its
     own still to the engine. A saved model prices every still the same way instead
     (model-settings.md: no cover/points heuristic substitutes another model). */
  const videoSource = new Set();
  scenes.forEach((shot, i) => {
    const s = shot || {};
    const v = s.visual || {};
    if (s.type === 'broll') {
      const after = Number(s.after);
      if (Number.isInteger(after)) videoSource.add(after);
    } else if (v.video) videoSource.add(i);
  });

  const slots = [];
  scenes.forEach((shot, i) => {
    const s = shot || {};
    const v = s.visual || {};
    const shotNo = i + 1;
    if (v.reuse !== undefined) { scenePlan(s); return; } // Validated import, no paid slot.
    if (v.bgPrompt) {
      const isCover = s.type === 'cover';
      const engine = saved ? saved.engine
        : imageProvider === 'host' ? 'host' : isCover || videoSource.has(i) ? 'gpt' : 'local';
      slots.push({ shot: shotNo, kind: 'still', engine, quality: saved ? saved.quality : undefined, ...(saved?.model ? {model:saved.model} : {}), duration: 0,
                   label: isCover ? 'cover background'
                        : videoSource.has(i) ? 'scene still · video source' : 'scene still' });
    }
    const sl = v.slide;
    if (sl && Array.isArray(sl.arts)) {
      sl.arts.forEach((art, j) => {
        slots.push({ shot: shotNo, kind: 'art', engine: saved ? saved.engine : imageProvider === 'host' ? 'host' : 'local',
                     quality: saved ? saved.quality : undefined, ...(saved?.model ? {model:saved.model} : {}), duration: 0,
                     label: 'slide art ' + ((art && art.file) || j + 1) });
      });
    }
  });
  return slots;
}

/* ── DRIFT GUARD ───────────────────────────────────────────────────────────
   storyboard-html-template.html carries costFingerprint verbatim so the check strip can
   recompute it from the live SCENES and compare it against the SB_DOC.cost snapshot.
   Keep the two copies identical — --selftest fails when they drift. */
function costFingerprint(scenes) {
  var parts = [];
  for (var i = 0; i < scenes.length; i++) {
    var s = scenes[i] || {}, v = s.visual || {};
    if (v.reuse !== undefined) parts.push((i + 1) + ":reuse:" + encodeURIComponent(JSON.stringify(v.reuse)));
    var slot = null;
    var route = function (named, fallback) { return named === "host" || named === "seedance" ? named : fallback; };
    if (s.type === "broll") slot = ["broll", route(v.engine, "seedance"), Number(s.duration) || 0];
    else if (v.video) slot = ["motion", route(v.video.engine || v.engine, "seedance"), Number(s.duration) || 0];
    else if (s.type === "quote" && v.clip && typeof v.clip === "object") slot = ["quote", route(v.clip.engine || v.engine, "seedance"), Number(s.duration) || 8];
    if (slot) {
      var config = Object.assign({}, v, slot[0] === "motion" ? v.video : slot[0] === "quote" ? v.clip : {});
      var fields = ["model", "modelPurpose", "modelReason", "resolution", "generateAudio", "realFaceInput", "referenceImagePaths", "referenceAudioPaths", "previz", "frames", "references"];
      var settings = fields.map(function (key) { return config[key] === undefined ? null : config[key]; });
      var media = slot[0] === "broll" ? Object.assign({}, v.video, v) : config;
      var extra = {};
      ["referenceVideoPaths", "referenceVideoUrls", "referenceVideoTaskIds", "omniReferenceTaskType", "durationSeconds"].forEach(function (key) {
        if (media[key] !== undefined) extra[key] = media[key];
      });
      if (v.characterInputs !== undefined) extra.characterInputs = v.characterInputs;
      if (Object.keys(extra).length) settings.push(extra);
      parts.push((i + 1) + ":" + slot.join("/") + ":" + encodeURIComponent(JSON.stringify(settings)));
    }
    var sl = v.slide;
    if (sl && sl.treatment === "footage" && Array.isArray(sl.shots)) {
      for (var j = 0; j < sl.shots.length; j++) {
        var sh = sl.shots[j] || {};
        if (sh.reuse) continue;
        parts.push((i + 1) + "g" + (sh.group || j + 1) + ":footage/" + route(sh.engine || v.engine, "seedance") + "/" + (Number(sh.duration) || 0));
      }
    }
  }
  return parts.length ? parts.join(",") : "none";
}
/* ── end drift guard ─────────────────────────────────────────────────────── */

/** Turns the slots into cost-tally.tsv rows. */
function forecastRows(slots) {
  return slots.map((slot) => {
    const plan = slot.plan;
    if(slot.engine==='gpt'&&slot.model&&!['gpt-image-2','gpt-image-2-2026-04-21'].includes(slot.model)){
      const why='Use image_plan for '+slot.model+' with all inputs and outputs.';
      return {key:null,qty:1,liveQuoteRequired:true,memo:why,slot,route:{why}};
    }
    if (plan?.liveQuoteRequired) return {key:null, qty:slot.duration, liveQuoteRequired:true, memo:plan.reason, slot, route:{why:plan.reason}};
    const base = slot.engine === 'gemini-image' ? {key:'image.' + slot.model + '.1K', fixedQty:1, why:'Gemini 1K output only. Add input and thinking tokens.'} : plan ? { key: plan.priceKey, fixedSeconds: plan.billedSeconds || plan.durationSeconds,
      why: plan.tool + ' · ' + plan.model + ' · ' + plan.reason } : ROUTES[slot.kind + '/' + slot.engine];
    // A saved gpt-image model carries its quality tier; the table's `.high` key is the legacy default.
    // An unknown tier makes an unknown key, which cost-report.sh reports as exit 1 rather than $0.
    const route = slot.quality && slot.quality !== 'high'
      ? Object.assign({}, base, { key: base.key.replace(/\.high$/, '.' + slot.quality) }) : base;
    const qty = route.supportedSeconds ? require('../../_shared/video-duration.js').minimumDuration(slot.duration, { seconds: route.supportedSeconds }).requestedSeconds
      : route.fixedQty !== undefined ? route.fixedQty
      : route.fixedSeconds !== undefined ? route.fixedSeconds : slot.duration;
    return {
      key: route.key,
      qty,
      ...(Array.isArray(plan?.components) && plan.components.length ? { components: plan.components } : {}),
      memo: 'forecast: shot ' + slot.shot + ' ' + slot.label + ' — ' + route.why,
      slot,
      route
    };
  });
}

/**
 * Runs cost-report.sh and reads back the item lines and the total.
 * Parsing the report rather than the price table is what keeps one calculator.
 */
function runReport(tsvPath) {
  const r = spawnSync(REPORT_SH, [tsvPath], { encoding: 'utf8' });
  if (r.error) die('could not run cost-report.sh: ' + r.error.message);
  const out = (r.stdout || '') + (r.stderr || '');
  const items = [];
  let total = 0;
  let unresolved = [];
  out.split('\n').forEach((line) => {
    if (/^!!/.test(line)) { unresolved.push(line.trim()); return; }
    const totalMatch = line.match(/^total\s+([0-9]+(?:\.[0-9]+)?)\s*$/);
    if (totalMatch) { total = parseFloat(totalMatch[1]); return; }
    const item = line.match(/^(\S+)\s+(\S+)\s+([0-9.]+)\s+([0-9.]+)\s+(.*)$/);
    if (item && item[1] !== 'item') {
      items.push({ key: item[1], qty: item[2], unitUsd: parseFloat(item[3]),
                   subtotalUsd: parseFloat(item[4]), note: item[5].trim() });
    }
  });
  return { exit: r.status === null ? 3 : r.status, items, total, unresolved, raw: out };
}

/** Groups report items by price-key family — image / seedance / tts / music (veo · omni on earlier ledgers). */
function byFamily(items) {
  const acc = {};
  items.forEach((it) => {
    const fam = it.key.split('.')[0];
    acc[fam] = (acc[fam] || 0) + it.subtotalUsd;
  });
  return acc;
}

function usd(n) { return '$' + n.toFixed(2); }

/* ── Per-episode video budget (owner directive 2026-09-03) ──────────────────
   The channel profile's `video_budget_usd` (plugin default 10 — the same default
   check-scenes.js carries in its motion policy) caps what one episode may spend on
   generated video: b-roll, motion backgrounds, quote clips and footage shots, billed and
   projected together. Stills, TTS and music are outside it. Over the budget the verdict
   is `!!` and exit 1 — storyboard §5 fits the board first (scenes-schema §Channel true-motion policy,
   "Fitting the board to videoBudgetUsd", has the ladder) and asks the user only for a number that fits. */
const VIDEO_BUDGET_DEFAULT_USD = 10;
const VIDEO_FAMILIES = ['seedance', 'veo', 'omni', 'muse', 'wan', 'kling']; // veo · omni: spend on earlier ledgers still counts

function findProfile(startDir) {
  let dir = startDir;
  for (let i = 0; i < 7; i++) {
    const candidate = path.join(dir, 'profile.md');
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** Flat frontmatter — the same reader check-scenes.js uses for the motion policy. */
function frontmatter(file) {
  const src = fs.readFileSync(file, 'utf8');
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!m) return {};
  const out = {};
  m[1].split(/\r?\n/).forEach((line) => {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*?)\s*$/);
    if (kv) out[kv[1]] = kv[2].replace(/\s+#.*$/, '').trim().replace(/^(["'])(.*)\1$/, '$2');
  });
  return out;
}

/** null = the profile switched the budget off; otherwise a number (the plugin default when undeclared). */
function videoBudgetOf(profilePath) {
  const raw = profilePath ? frontmatter(profilePath).video_budget_usd : undefined;
  if (raw === undefined || raw === '') return VIDEO_BUDGET_DEFAULT_USD;
  if (raw === 'off' || raw === 'none') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : VIDEO_BUDGET_DEFAULT_USD;
}

function videoSpent(items) {
  return items.filter((it) => VIDEO_FAMILIES.indexOf(String(it.key).split('.')[0]) !== -1)
    .reduce((sum, it) => sum + it.subtotalUsd, 0);
}

function budgetVerdict(spentItems, forecastTotal, budgetUsd) {
  const spent = videoSpent(spentItems);
  const committed = spent + forecastTotal;
  const over = budgetUsd !== null && committed > budgetUsd + 1e-9;
  return { budgetUsd, spent, forecast: forecastTotal, committed, over,
           line: budgetUsd === null ? null
             : (over ? '!! ' : '   ') + 'video budget ' + usd(committed) + ' committed of ' + usd(budgetUsd) +
               (over ? ' — over by ' + usd(committed - budgetUsd) + '; fit the board before generating (storyboard §5 · scenes-schema §Channel true-motion policy ladder)'
                     : ' (' + usd(budgetUsd - committed) + ' headroom for regenerations)') };
}

function selftest() {
  let failed = 0;
  const ok = (name, cond) => {
    process.stdout.write((cond ? 'ok   ' : 'FAIL ') + name + '\n');
    if (!cond) failed++;
  };

  // Every route a slot can resolve to has a price key.
  ['broll/seedance', 'motion/seedance', 'footage/seedance']
    .forEach((r) => ok('route ' + r + ' has a price key', !!(ROUTES[r] && ROUTES[r].key)));

  // Every price key the routing table names exists in prices.tsv — an invented key
  // would only surface as exit 1 on a real episode.
  const prices = fs.readFileSync(path.join(SELF_DIR, 'prices.tsv'), 'utf8')
    .split('\n').filter((l) => l && !/^\s*#/.test(l))
    .map((l) => l.split('\t')[0].trim());
  Object.keys(ROUTES).forEach((r) => {
    ok('prices.tsv carries ' + ROUTES[r].key, prices.indexOf(ROUTES[r].key) !== -1);
  });

  // Seedance bills the seconds asked for.
  const motionRow = forecastRows([{ shot: 3, kind: 'motion', engine: 'seedance', duration: 6, label: 'x' }])[0];
  ok('a 6s silent Seedance motion background is forecast at 6 seconds', motionRow.qty === 6);

  // Slot detection: a still shot costs nothing, the three paid kinds are caught.
  const sample = [
    { type: 'cover', visual: { picture: 'still' } },
    { type: 'points', duration: 6, visual: { video: { prompt: 'x', realFaceInput: false } } },
    { type: 'quote', duration: 5, visual: { clip: { prompt: 'x', realFaceInput: false } } },
    { type: 'points', duration: 5, visual: { clip: '.work/x.mp4' } },
    { type: 'broll', after: 0, duration: 4, visual: { realFaceInput: false } }
  ];
  const slots = videoSlots(sample);
  ok('the still cover and a string clip path are not billed', slots.length === 3);
  ok('the motion background is detected', slots[0].kind === 'motion' && slots[0].engine === 'seedance');
  ok('the quote speech clip is detected', slots[1].kind === 'quote');
  ok('the b-roll is detected', slots[2].kind === 'broll' && slots[2].engine === 'seedance');
  // A footage slide bills one clip per shot, on the silent Seedance route unless the shot names another engine.
  const footage = videoSlots([{ type: 'points', visual: { slide: { treatment: 'footage', motion: true,
    shots: [{ group: 1, clip: 'slides/footage/s1-g1.mp4', duration: 5 }, { group: 2, clip: 'slides/footage/s1-g2.mp4', duration: 4, engine: 'host' }] } } }]);
  ok('footage shots are detected one per clip', footage.length === 2 && footage[0].kind === 'footage' && footage[0].engine === 'seedance' && footage[1].engine === 'host');
  ok('a 5s footage clip on Seedance is forecast at 5 seconds', forecastRows([footage[0]])[0].qty === 5);

  // The host lane (2026-09-07): the CLI's own video tool bills nothing and still shows as a slot.
  ['broll/host', 'motion/host', 'quote/host', 'footage/host', 'art/host']
    .forEach((r) => ok('route ' + r + ' has a price key', !!(ROUTES[r] && ROUTES[r].key)));
  const hostScenes = [
    { type: 'points', duration: 6, visual: { video: { engine: 'host', prompt: 'x' } } },
    { type: 'quote', duration: 5, visual: { clip: { prompt: 'x', engine: 'host' } } },
    { type: 'broll', after: 0, duration: 4, visual: { engine: 'host' } }
  ];
  const hostSlots = videoSlots(hostScenes);
  ok('engine:"host" resolves to the host route on every slot kind',
     hostSlots.length === 3 && hostSlots.every((x) => x.engine === 'host'));
  const hostRows = forecastRows(hostSlots);
  ok('a host motion background is forecast at the requested seconds on video.host',
     hostRows[0].key === 'video.host' && hostRows[0].qty === 6);
  ok('a 5s host speech clip books the minimum 6 seconds', hostRows[1].qty === 6);
  ok('a host b-roll bills its used length', hostRows[2].qty === 4);
  ok('switching a slot to the host engine changes the fingerprint',
     costFingerprint(hostScenes) !== costFingerprint(sample) && /1:motion\/host\/6/.test(costFingerprint(hostScenes)));
  const hostStills = stillSlots([{ type: 'cover', visual: { bgPrompt: 'p' } },
    { type: 'points', visual: { slide: { kind: 'principle', arts: [{ file: 'a.png' }] } } }], 'host');
  ok('imageProvider:host sends stills and slide arts to image.host',
     hostStills.length === 2 && forecastRows(hostStills).every((r) => r.key === 'image.host' && r.qty === 1));

  // the per-episode video budget (2026-09-03)
  const spentItems = [{ key: 'seedance.1-5-pro-silent.1080p', subtotalUsd: 2.09 }, { key: 'image.gpt-image-2.high', subtotalUsd: 0.44 },
                      { key: 'tts.elevenlabs', subtotalUsd: 0.22 }];
  ok('only video rows count as video spend', Math.abs(videoSpent(spentItems) - 2.09) < 1e-9);
  const overV = budgetVerdict(spentItems, 12.93, 10);
  ok('spent video plus the forecast over the budget is a !! line', overV.over && /^!! video budget \$15\.02 committed of \$10\.00/.test(overV.line));
  const underV = budgetVerdict(spentItems, 7.5, 10);
  ok('under the budget the line shows the headroom', !underV.over && /headroom/.test(underV.line));
  ok('a profile may switch the budget off', budgetVerdict(spentItems, 50, null).line === null && !budgetVerdict(spentItems, 50, null).over);
  ok('footage shots change the fingerprint',
     costFingerprint([{ type: 'points', visual: { slide: { treatment: 'footage', shots: [{ group: 1, duration: 5 }] } } }]) !== 'none');

  // The fingerprint moves when a slot's engine, length or position changes, and only then.
  const originalBoard = [{type:'cover', duration:5, visual:{video:{model:'dreamina-seedance-2-5-flash-261115'}}}];
  const withoutOriginal = costFingerprint(originalBoard);
  originalBoard[0].visual.characterInputs = [{character:'hero', faceTaskId:'cgt-original'}];
  ok('selecting a facial original invalidates the cached quote', costFingerprint(originalBoard) !== withoutOriginal);
  delete originalBoard[0].visual.characterInputs;
  originalBoard[0].visual.video.referenceVideoTaskIds = ['cgt-original'];
  ok('selecting a video task invalidates the cached quote', costFingerprint(originalBoard) !== withoutOriginal);
  const fpA = costFingerprint(sample);
  ok('an episode with no video slots fingerprints as none', costFingerprint([{ type: 'cover' }]) === 'none');
  const swapped = JSON.parse(JSON.stringify(sample));
  swapped[1].duration = 8;
  ok('changing a slot duration changes the fingerprint', costFingerprint(swapped) !== fpA);
  // a reuse footage shot is a copied file, not a call (2026-09-03)
  const reuseScenes = [{ type: 'points', visual: { slide: { treatment: 'footage', shots: [
    { group: 1, clip: 'slides/footage/s2-g1.mp4', duration: 4, reuse: 'slides/footage/s1-g1.mp4 — same wall' },
    { group: 2, clip: 'slides/footage/s2-g2.mp4', duration: 7 } ] } } }];
  ok('a reuse footage shot is not forecast', videoSlots(reuseScenes).length === 1 && videoSlots(reuseScenes)[0].label === 'footage clip g2');
  ok('a reuse footage shot is outside the fingerprint', costFingerprint(reuseScenes) === '1g2:footage/seedance/7');

  // Drift guard — the template carries the same fingerprint function. Leading indentation
  // differs (the template nests it inside the renderer IIFE), so the comparison strips it;
  // any change to the logic itself still fails here.
  const tpl = path.join(SELF_DIR, '..', '..', 'storyboard', 'references', 'storyboard-html-template.html');
  const deindent = (s) => s.split('\n').map((l) => l.trim()).join('\n');
  if (fs.existsSync(tpl)) {
    const html = deindent(fs.readFileSync(tpl, 'utf8'));
    ok('storyboard-html-template.html carries costFingerprint',
       html.indexOf(deindent(costFingerprint.toString())) !== -1);
  } else {
    process.stderr.write('WARN storyboard-html-template.html not found — drift guard skipped\n');
  }

  // Stills are a projection since 2026-09-04 — the storyboard generates nothing. These cases
  // pass no saved image model, so they pin the legacy cover/points split boards before
  // 2026-10-16 still get.
  const stills = stillSlots([
    { type: 'cover', visual: { bgPrompt: 'p' } },
    { type: 'points', visual: { bgPrompt: 'p' } },
    { type: 'points', visual: { slide: { kind: 'principle', arts: [{ file: 'a.png' }, { file: 'b.png' }] } } },
    { type: 'points', visual: { source: 'recording' } }
  ]);
  ok('one still per bgPrompt scene, none for a slide or a filmed scene',
     stills.filter((x) => x.kind === 'still').length === 2);
  ok('the cover still is gpt high and a plain points still is local',
     stills[0].engine === 'gpt' && stills[1].engine === 'local');

  // A still a video engine reads is gpt high wherever it sits — the b-roll's source scene and
  // the motion-background scene itself. Getting this wrong under-reports the approval screen.
  const sourced = stillSlots([
    { type: 'cover', visual: { bgPrompt: 'p' } },
    { type: 'points', visual: { bgPrompt: 'p' } },
    { type: 'points', visual: { bgPrompt: 'p', video: { prompt: 'x', realFaceInput: false } } },
    { type: 'broll', after: 1, visual: { src: 'images/scene-2.png', realFaceInput: false } }
  ]);
  ok('the scene a b-roll takes its source from is gpt high',
     sourced[1].engine === 'gpt' && /video source/.test(sourced[1].label));
  ok('a motion-background scene still is gpt high too', sourced[2].engine === 'gpt');
  ok('a b-roll scene carries no still of its own', sourced.length === 3);
  ok('slide art plates are counted one per art',
     stills.filter((x) => x.kind === 'art').length === 2);
  const stillRows = forecastRows(stills);
  ok('a still is billed as one image, not as seconds',
     stillRows[0].qty === 1 && stillRows[0].key === 'image.gpt-image-2.high' &&
     stillRows[1].key === 'image.local');
  ok('stills stay out of the fingerprint',
     costFingerprint([{ type: 'cover', visual: { bgPrompt: 'p' } }]) === 'none');

  // The saved image model (model-settings.md, 2026-10-16) prices every still — no cover/points split.
  const savedScenes = [
    { type: 'cover', visual: { bgPrompt: 'p' } },
    { type: 'points', visual: { bgPrompt: 'p' } },
    { type: 'points', visual: { bgPrompt: 'p', video: { prompt: 'x' } } },
    { type: 'points', visual: { slide: { kind: 'principle', arts: [{ file: 'a.png' }] } } }
  ];
  ok('a saved Z-Image model prices the cover and a video-source still local',
     stillSlots(savedScenes, 'api', { engine: 'zimage' }).every((x) => x.engine === 'local'));
  ok('a saved MLX model is the local $0 route too',
     stillSlots(savedScenes, 'api', { engine: 'mlx' }).every((x) => x.engine === 'local'));
  const gptLow = forecastRows(stillSlots(savedScenes, 'api', { engine: 'gpt-image', model: 'gpt-image-2', quality: 'low' }));
  ok('a saved gpt-image model prices every still and art plate at its saved quality',
     gptLow.length === 4 && gptLow.every((r) => r.key === 'image.gpt-image-2.low' && r.qty === 1));
  ok('a saved gpt-image model without a quality bills high',
     forecastRows(stillSlots(savedScenes, 'api', { engine: 'gpt-image' })).every((r) => r.key === 'image.gpt-image-2.high'));
  ok('a saved host image model is the host route even without imageProvider',
     stillSlots(savedScenes, undefined, { engine: 'host', host: 'codex' }).every((x) => x.engine === 'host'));

  if (failed) { process.stderr.write(failed + ' check(s) failed\n'); process.exit(1); }
  process.stdout.write('cost-preview selftest OK\n');
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.indexOf('--selftest') !== -1) return selftest();

  const wantJson = argv.indexOf('--json') !== -1;
  const wantSbdoc = argv.indexOf('--sbdoc') !== -1;
  const target = argv.filter((a) => !a.startsWith('--'))[0];
  if (!target) die('usage: cost-preview.js <storyboard dir | scenes.js> [--json|--sbdoc]');
  if (!fs.existsSync(target)) die('path not found: ' + target);

  const scenesPath = fs.statSync(target).isDirectory() ? path.join(target, 'scenes.js') : target;
  if (!fs.existsSync(scenesPath)) die('scenes.js not found: ' + scenesPath);
  const storyboardDir = path.dirname(path.resolve(scenesPath));
  const episodeDir = path.dirname(storyboardDir);
  const workDir = path.join(episodeDir, '.work');

  const win = readScenes(scenesPath);
  const scenes = win.SCENES;

  // Stills first, then the video slots — the order the money goes out in produce.
  let slots;
  try {
    slots = stillSlots(scenes, win.PRODUCTION?.imageProvider, win.PRODUCTION?.modelSettings?.models?.image)
      .concat(videoSlots(scenes, win.PRODUCTION));
  }
  catch (e) { die(e.message); }
  const rows = forecastRows(slots);
  const priced = rows.filter(row => !row.liveQuoteRequired);
  const pending = rows.filter(row => row.liveQuoteRequired).map(row => row.slot.sceneNo);
  const fingerprint = costFingerprint(scenes);

  // Write the projection where the ledger lives, in ledger format — except under --json, which
  // is the read-only lane. board.js calls it for every episode in a channel, and a page that
  // only observes must not leave a new file in a published episode's .work/ to do it. The
  // report cost-report.sh produces still needs a file, so --json gets a temp one.
  const forecastPath = wantJson
    ? path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cost-preview-')), 'cost-forecast.tsv')
    : path.join(workDir, 'cost-forecast.tsv');
  if (!wantJson) fs.mkdirSync(workDir, { recursive: true });
  const header = [
    '# Projected spend for this episode — stills, slide arts and generated video.',
    '# Not the ledger. What was actually spent lives in cost-tally.tsv; this file is what',
    '# approving the storyboard commits. Regenerate it after any change to the video slots.',
    '# fingerprint: ' + fingerprint,
    ''
  ].join('\n');
  fs.writeFileSync(forecastPath,
    header + (pending.length ? '# Higgsfield credit quotes pending for scenes ' + pending.join(', ') + '\n' : '') +
    priced.map((r) => [r.key, r.qty, r.memo].join('\t')).join('\n') + (priced.length ? '\n' : ''));

  const tallyPath = path.join(workDir, 'cost-tally.tsv');
  const spent = fs.existsSync(tallyPath)
    ? runReport(tallyPath)
    : { exit: 0, items: [], total: 0, unresolved: [], raw: '' };
  const forecast = priced.length
    ? runReport(forecastPath)
    : { exit: 0, items: [], total: 0, unresolved: [], raw: '' };

  const spentFamilies = byFamily(spent.items);
  const channelProfile = findProfile(path.dirname(episodeDir));
  let productionCost = null;
  try { if (win.PRODUCTION) productionCost = require('./production-cost.js').quote(win); }
  catch (e) { die(e.message); }
  const retryForecast = productionCost?.options[win.PRODUCTION.mode]?.retryHighUsd;
  const budget = budgetVerdict(spent.items, retryForecast === undefined ? videoSpent(forecast.items)
    : Math.max(0, retryForecast - videoSpent(spent.items)),
    win.PRODUCTION?.videoAuthorization?.maxUsd ?? win.PRODUCTION?.videoBudgetUsd ?? videoBudgetOf(channelProfile));
  const result = {
    generated: new Date().toISOString().slice(0, 10),
    fingerprint,
    productionCost,
    spent: {
      total: spent.total,
      byFamily: spentFamilies,
      images: spentFamilies.image || 0,
      lines: spent.items.length,
      unresolved: spent.unresolved
    },
    forecast: {
      total: forecast.total,
      ...(pending.length ? {pendingCreditScenes:pending} : {}),
      slots: rows.length,
      rows: rows.map((r) => ({
        shot: r.slot.shot, kind: r.slot.kind, engine: r.slot.engine,
        generation: r.slot.plan || null,
        key: r.key, qty: r.qty, label: r.slot.label, why: r.route.why
      })),
      unresolved: forecast.unresolved
    },
    committed: spent.total + forecast.total,
    videoBudget: { usd: budget.budgetUsd, spentUsd: budget.spent, forecastUsd: budget.forecast,
                   committedUsd: budget.committed, over: budget.over,
                   profile: channelProfile ? path.relative(process.cwd(), channelProfile) : null },
    tally: path.relative(episodeDir, tallyPath),
    // Where the projection belongs, not where this run put it — under --json it went to a
    // temp file that is deleted below.
    forecastFile: path.join('.work', 'cost-forecast.tsv')
  };

  if (wantJson) fs.rmSync(path.dirname(forecastPath), { recursive: true, force: true });

  // Over the video budget is a warn-grade verdict (exit 1): the board is fittable, the money
  // is not yet spent, and storyboard §5 owns the fitting.
  const worstExit = Math.max(spent.exit === 3 ? 0 : spent.exit, forecast.exit === 3 ? 0 : forecast.exit,
                             budget.over ? 1 : 0);

  if (wantJson) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    process.exitCode = worstExit;
    return;
  }

  if (wantSbdoc) {
    const block = [
      '  // Cost snapshot — regenerate with',
      '  //   node ${CLAUDE_PLUGIN_ROOT}/skills/autoproduce/references/cost-preview.js . --sbdoc',
      '  // The check strip recomputes the fingerprint from SCENES and flags a stale snapshot.',
      '  cost: {',
      ...(pending.length ? ['    pendingCreditScenes: ' + JSON.stringify(pending) + ','] : []),
      ...(productionCost ? ['    productionCost: ' + JSON.stringify(productionCost) + ','] : []),
      '    spentUsd: ' + spent.total.toFixed(4) + ',            // already billed — the .work/cost-tally.tsv ledger',
      '    imagesUsd: ' + (spentFamilies.image || 0).toFixed(4) + ',           // of that, images — 0 unless the episode predates 2026-09-04',
      '    forecastUsd: ' + forecast.total.toFixed(4) + ',         // stills, slide arts and video slots, if approved',
      '    stillsUsd: ' + (byFamily(forecast.items).image || 0).toFixed(4) + ',           // of that, the stills and slide arts',
      '    slots: ' + rows.length + ',',
      '    videoBudgetUsd: ' + (budget.budgetUsd === null ? 'null' : budget.budgetUsd.toFixed(2)) + ',      // profile video_budget_usd (plugin default 10)',
      '    videoUsd: ' + budget.committed.toFixed(4) + ',           // generated video billed + projected — the number the budget caps',
      '    fingerprint: "' + fingerprint + '",',
      '    asOf: "' + result.generated + '"',
      '  },'
    ].join('\n');
    process.stdout.write(block + '\n');
    process.exitCode = worstExit;
    return;
  }

  const out = [];
  out.push('Episode cost — ' + path.basename(episodeDir));
  out.push('');
  out.push('Already billed (' + result.tally + ')');
  if (!spent.items.length) {
    out.push('  nothing in the ledger yet');
  } else {
    Object.keys(spentFamilies).sort().forEach((fam) => {
      out.push('  ' + fam.padEnd(12) + usd(spentFamilies[fam]));
    });
    out.push('  ' + 'total'.padEnd(12) + usd(spent.total));
  }
  spent.unresolved.forEach((u) => out.push('  ' + u));
  out.push('');
  out.push('Approving commits (' + result.forecastFile + ')');
  if (!rows.length) {
    out.push('  no generated-video slots — nothing more to spend on video');
  } else {
    rows.forEach((r) => {
      if (r.liveQuoteRequired) { out.push('  ' + r.slot.label + ' — ' + r.memo); return; }
      const item = forecast.items.find((it) => it.key === r.key);
      const each = item ? item.unitUsd * r.qty : null;
      out.push('  shot ' + String(r.slot.shot).padStart(2) + '  ' + r.slot.label);
      out.push('        ' + r.key + ' × ' + r.qty +
               (each === null ? '' : '  = ' + usd(each)) + '  · ' + r.route.why);
    });
    out.push('  ' + 'total'.padEnd(12) + usd(forecast.total));
  }
  forecast.unresolved.forEach((u) => out.push('  ' + u));
  if (budget.line) {
    out.push('');
    out.push('Video budget (' + (channelProfile ? path.relative(episodeDir, channelProfile) : 'plugin default') + ')');
    out.push('  ' + budget.line.replace(/^   /, ''));
  }
  out.push('');
  out.push('Committed by approval: ' + usd(result.committed) +
           '  (' + usd(spent.total) + ' spent + ' + usd(forecast.total) + ' projected)');
  if (pending.length) out.push('Higgsfield workspace credits are quoted separately by video_plan for scenes ' + pending.join(', '));
  if (worstExit === 1) {
    out.push('');
    out.push('Verdict incomplete — the !! lines above have to be resolved before these totals');
    out.push('can be read as this episode\'s cost. Carry them onto the approval screen as they are.');
  }
  process.stdout.write(out.join('\n') + '\n');
  process.exitCode = worstExit;
}

module.exports = { readScenes, videoSlots, forecastRows, runReport, videoSpent, videoBudgetOf, findProfile, budgetVerdict };
if (require.main === module) main();
