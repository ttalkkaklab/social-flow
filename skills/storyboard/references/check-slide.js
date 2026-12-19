#!/usr/bin/env node
/**
 * Machine check for slide files — produce §3.6 self-verification.
 *
 *   node check-slide.js <storyboard-dir>            # all files in slides/
 *   node check-slide.js <storyboard-dir> s12-*.html # a single slide
 *   node check-slide.js <storyboard-dir> --require-all # require every registered HTML file to exist
 *   node check-slide.js --selftest                     # rule regression tests
 *
 * What it checks (scenes-schema §Slide scenes · §Motion slide contract):
 *   1. Filename s<shot>-<slug>.html ↔ SLIDE_SHOT ↔ scenes.js visual.slide.file three-way match.
 *   2. Every Hangul string literal exists in scenes.js — blocks screen text that never passed
 *      the style gate (Hangul inside comments is allowed).
 *   3. Kind — diagram (default) · kinetic · character · camera. Motion diagrams use treatment
 *      to separate editorial (HTML designs the whole frame) from photo-action (the subject in
 *      the photo actually changes). footage (marks drawn over a generated clip) was retired by
 *      user directive 2026-09-05 — never draw on top of video. Cuts that need arrows, figures,
 *      or mechanisms use studio-plate HTML slides.
 *      Each kind starts from its own template. Every slide has motion:true — static slides are
 *      not allowed. character slides must list one action per group in visual.slide.acts; when
 *      acting out an event with multiple actors, use act objects with cast and target so who
 *      does what is fixed.
 *   4. Determinism — motion must be reproducible via seek. window.__seek is required, CSS
 *      transition is forbidden (it only creates an Animation after a property change, so seek
 *      cannot position it), and Date · Math.random · performance.now · requestAnimationFrame ·
 *      setTimeout/setInterval are forbidden. @keyframes, data-count, __paint painters, and
 *      <video> with data-rg are allowed — render-motion-slide.mjs positions all four at (g, t).
 *      Remote URLs are forbidden (webfonts, images, video) — if the network decides a frame,
 *      reproducibility is gone. Self-playing images are also forbidden — gif, apng, animated
 *      webp, and SVG SMIL do not create Animation objects, so __seek cannot position them and
 *      __meta().stray cannot catch them. Use png or jpg for stills.
 *   5. Material — box-shadow, text-shadow, and drop-shadow belong only in the template head's
 *      studio-plate rules (html.studio …). In the authored region or other head rules they are
 *      flagged as ⚠ warnings (same placement rule as gradients).
 *   6. Baked objects (slide.object · rendered-object.md) — sheet png and sidecar js exist,
 *      the slide loads the sidecar via <script src>, render mounts it with h.object(rg, id),
 *      and the ink bounding box stays inside the zone.
 *
 * Two severity levels (user directive 2026-10-16 — creative/design rules are guidance):
 *   ✗ Error   — missing file, filename/registry mismatch, text absent from scenes.js,
 *               template/runtime mismatch, retired footage treatment, out-of-vocabulary
 *               kind/treatment/act, determinism violations (seek/clock/remote/autoplay),
 *               and baked object sheet/sidecar/zone violations.
 *   ⚠ Warning — gradients, shadows, glass fills, rounded cards, flat h.stage("flat"),
 *               editorial role/motif, raster-only editorial, and slide-quality.js ADVISORY
 *               items (quality plan, per-group change count). Does not change the exit code.
 *
 * Exit codes: 0 pass (including ⚠ warnings) / 1 violations found / 2 argument or file error.
 */
const fs = require("fs");
const path = require("path");
const os = require("os");
const { FORMATS, DEFAULT_FORMAT } = require(path.join(__dirname, "../../platform-guide/references/formats.js"));   // Zone dimensions — used to check object ink bounds

const MSG = {
  name: "filename convention violation — expected s<shot>-<slug>.html",
  noShot: "missing SLIDE_SHOT constant",
  shotMismatch: (got, no) => `SLIDE_SHOT=${got} does not match filename s${no}`,
  notRegistered: (no, reg) => `scenes.js shot ${no} visual.slide.file does not point to this file (${reg || "none"})`,
  literal: t => `Hangul literal missing from scenes.js — "${t}"`,
  mustMotion: "visual.slide is missing motion:true — static slides are not allowed; start from motion-slide-template.html",
  webfont: "remote webfonts are forbidden — use the local font stack only",
  motionSeek: "motion slide is missing window.__seek — start from motion-slide-template.html",
  motionTransition: "CSS transition is forbidden on motion slides — it only creates an Animation after a property change and cannot be sought; use @keyframes",
  motionClock: "clocks, randomness, and timers are forbidden on motion slides (Date · Math.random · performance.now · requestAnimationFrame · setTimeout) — frames are driven by __seek(t, g); use __paint(rg, durMs, fn) for motion keyframes cannot express",
  remoteMedia: u => `remote URL forbidden — "${u}". Use local files alongside the slide for images and video; if the network decides a frame, the same (g, t) will not produce the same pixels`,
  videoPlayback: "autoplay and loop are forbidden on slide <video> elements — wall-clock playback breaks determinism; frames are driven by __seek(t, g)",
  videoDur: "motion slide <video> is missing data-vdur — playback duration in ms defaults to 0 and the video stays frozen on frame 1",
  videoGroup: "motion slide <video> is missing data-rg — unbound video is skipped by seek and stays frozen on frame 1 (set data-rg and data-vdur)",
  animatedImage: u => `self-playing image forbidden — "${u}". gif, apng, and animated webp advance on wall-clock time and cannot be sought by __seek (nor caught by document.getAnimations / stray). External .svg files are blocked too because this check cannot inspect SMIL inside them (inline data:image/svg+xml is allowed). Use png or jpg for stills, and __paint or <video> for motion`,
  smil: "SVG SMIL animation is forbidden (<animate · <animateTransform · <animateMotion · <set) — it runs on wall-clock time and cannot be sought by __seek; move it to CSS @keyframes or __paint",
  kindVocab: k => `slide.kind "${k}" is outside ${KINDS.join(" · ")}`,
  kindTemplate: (k, fn, tpl) => `kind:"${k}" is missing ${fn}() — start from ${tpl}`,
  treatmentMissing: "motion diagram is missing visual.slide.treatment — use editorial when HTML designs the whole frame, or photo-action when the subject in the photo actually changes",
  treatmentRetired: "treatment \"footage\" is retired (user directive 2026-09-05) — never draw marks over video; use a studio-plate editorial slide for explanation cuts, or an unmarked motion background / b-roll for events and places",
  treatmentVocab: t => `slide.treatment "${t}" is outside ${TREATMENTS.join(" · ")}`,
  editorialRole: r => `editorial slide.role "${r}" is outside ${EDITORIAL_ROLES.join(" · ")}`,
  editorialMotif: "editorial slide.motif is missing — state the visual device that ties the episode together",
  editorialRasterOnly: "editorial slide uses only a single raster image and text — photos are raw material; at least two HTML actors, relation lines, or document pieces should carry the visual logic",
  semanticPrimitive: (p, helper) => {
    const list = (Array.isArray(helper) ? helper : [helper]).map(n => `h.${n}()`).join(" · ");
    return `renderSlide() does not emit motionBeats primitive "${p}" — use ${list} or an equivalent data-primitive marker`;
  },
  artMove: m => `slide.arts move "${m}" is outside ${ART_MOVES.join(" · ")}`,
  artFile: f => `missing slide.arts file — ${f}`,
  artUnused: f => `slide.arts "${f}" is not used by render — mount it with h.fig(), h.art(), or class="art"`,
  artExt: f => `slide.arts "${f}" is not a png or jpg`,
  missingFile: f => `registered slide file is missing — ${f}`,
  generatedStyle: "avoid AI-slop styling (gradient text, glow, glass blur, stacked shadows) — use ink, paper, one accent, plates, and hairlines",
  gradientAuthored: "avoid gradients in the authored region (renderSlide, etc.) — plate and scrim gradients already live in the template head CSS (.plate · .scrim); keep text, bars, and shapes solid",
  roundedCard: r => `avoid rounded-card styling — replace border-radius:${r}px with whitespace and hairlines`,
  photoAction: "photo-action slide is missing visual.action — describe how the subject or evidence in the photo changes, not a camera move or overlay line",
  actsMissing: "kind:\"character\" is missing visual.slide.acts — specify one action per group",
  actsVocab: a => `act "${a}" is outside ${ACTS.join(" · ")} — hand-authored motion cannot be reproduced on the next render`,
  actsShort: (n, m) => `${n} act(s) for ${m} narration segment(s) — provide one action per segment to fill the clip`,
  actObject: "character act object requires an action string",
  castMissing: "multi-actor act objects require visual.slide.cast",
  castId: id => `character act actor/target "${id}" is not in visual.slide.cast`,
  objectFile: "slide.object is missing file — expected slides/assets/s<shot>-<slug>.png (bake-object.py --out)",
  objectSheet: "slide.object is missing sheet — expected slides/assets/s<shot>-<slug>.png (bake-blender.py --out, blender-objects.md)",
  objectExt: f => `slide.object sheet "${f}" is not a png — webp cannot be distinguished from animated webp by extension`,
  objectMissing: (f, tool = "bake-object.py") => `baked sheet is missing — ${f} (bake it first with ${tool}, see ${tool === "bake-object.py" ? "rendered-object.md" : "blender-objects.md"})`,
  objectSidecar: (f, tool = "bake-object.py") => `sidecar is missing — ${f} (written alongside the sheet by ${tool})`,
  objectSidecarBad: (f, e) => `failed to load sidecar — ${f}: ${e}`,
  objectInclude: f => `slide does not load its sidecar — add <script src="${f}"></script> after scenes.js`,
  objectUnused: "slide.object is declared but render never calls h.object(rg, id) — the object is missing from the frame",
  objectId: (got, want) => `h.object id "${got}" does not match sheet name "${want}" — the sidecar key is the filename`,
  objectZone: (side, px) => `object ink overflows the ${side} edge of the zone by ${px}px — adjust ${side === "top" || side === "bottom" ? "y" : "x"} in h.object (ink includes the shadow penumbra)`,
};

/* The four authored-screen kinds and closed character-act vocabulary. Source of truth is
   scenes-schema §Authored screen lane and the character-act-template.html header — adding a
   name here requires adding its matching keyframes to the template. */
const KINDS = ["diagram", "kinetic", "character", "camera"];
const TREATMENTS = ["editorial", "photo-action"];
const EDITORIAL_ROLES = ["evidence", "relationship", "mechanism", "timeline", "statistic", "transition", "verdict"];
const SEMANTIC_HELPERS = {
  "chart-reveal": "chart",
  "date-enter": "date", "range-grow": "range", "event-link": "link",
  "count-up": "count", "bar-grow": "bar", "dot-fill": "dots", "axis-draw": "axis",
  "flow-trace": "flow", "node-enter": "node", "state-transform": "state",
  "shape-enter": ["disk", "fig", "chamber"], "shape-draw": ["ring", "stem", "bus"],
  "shape-travel": ["press", "shift"],
  "object-move": "object",
};
const ART_MOVES = ["travel", "rise", "in", "drop", "press", "none"];
const ACTS = ["enter", "point", "nod", "shrug", "think", "wave", "cheer",
  "conceal", "signal", "inspect", "gather", "surround", "bind", "escort", "release"];
const KIND_FN = { diagram: "renderSlide", kinetic: "renderKinetic", character: "renderCharacter", camera: "renderCamera" };
const KIND_TPL = { diagram: "motion-slide-template.html", kinetic: "kinetic-type-template.html",
                   camera: "camera-slide-template.html", character: "character-act-template.html" };
const EDITORIAL_ASSEMBLY = /\bh\.(?:object|fig|art|stem|bus|ring|disk|press|shift|flow|node|state|date|range|link|count|bar|dots|axis)\s*\(|data-primitive\s*=|class\s*=\s*["'][^"']*\b(?:art|cast|folio|packet|archive|rail|signal|relation|actor)\b/i;

function checkDir(dir, only, opts) {
  const requireAll = !!(opts && opts.requireAll);
  global.window = {};
  const scenesFile = path.resolve(dir, "scenes.js");
  try { delete require.cache[require.resolve(scenesFile)]; require(scenesFile); }   // Cache key is the resolved path so repeated reads in one process (selftest) stay fresh
  catch (e) { console.error(`failed to read scenes.js — ${e.message}`); return 2; }
  const SCENES = require('./render-routing.js').sceneRenderShots(global.window) || [];
  const sot = JSON.stringify(SCENES) + JSON.stringify(global.window.THEME || {});

  const slidesDir = path.join(dir, "slides");
  let files = only.slice();
  if (!files.length && fs.existsSync(slidesDir))
    files = fs.readdirSync(slidesDir).filter(f => f.endsWith(".html"));
  // A missing slides/ directory is not an error — before produce §3.6, just report unauthored slides.

  let bad = 0;
  const fail = (f, msg) => { console.error(`✗ ${f}: ${msg}`); bad++; };
  const warn = (f, msg) => { console.error(`⚠ ${f}: ${msg}`); };   // Design/metadata guidance — does not change the exit code

  for (const f of files) {
    const base = path.basename(f);
    const src = fs.readFileSync(path.join(slidesDir, base), "utf8");

    // 1) Filename ↔ SLIDE_SHOT ↔ scenes.js
    const mName = base.match(/^s(\d+)-[a-z0-9-]+\.html$/);
    if (!mName) { fail(base, MSG.name); continue; }
    const no = parseInt(mName[1], 10);
    const mShot = src.match(/const SLIDE_SHOT\s*=\s*(\d+)/);
    if (!mShot) fail(base, MSG.noShot);
    else if (parseInt(mShot[1], 10) !== no) fail(base, MSG.shotMismatch(mShot[1], no));
    const scene = SCENES[no - 1];
    const slide = scene && scene.visual && scene.visual.slide;
    const reg = slide && slide.file;
    if (reg !== `slides/${base}`) fail(base, MSG.notRegistered(no, reg));
    const motion = !!(slide && slide.motion === true);
    const kind = (slide && slide.kind) || "diagram";

    if (scene?.shot?.render?.mode === 'motion_html' && slide?.renderer === 'motion-svg-v1') {
      const registry = require('./motion-graphics.js');
      registry.validateContent(scene,global.window.THEME?.motionGraphicTheme).forEach(message => fail(base, message));
      require('./render-routing.js').checkScene(scene).forEach(message => fail(base, message));
      const expected = fs.readFileSync(path.join(__dirname, 'motion-graphic-template.html'), 'utf8').replace('const SLIDE_SHOT = 1;', `const SLIDE_SHOT = ${no};`);
      if (src !== expected) fail(base, 'motion HTML must match the shared motion-graphic template');
      const fontRoot = path.resolve(__dirname, '../../channel', 'references', 'review-assets', 'fonts');
      for (const name of ['motion-graphics.js','motion-graphic-runtime.js','motion-font-data.js','motion-fonts.js','InterVariable.woff2','PretendardVariable.woff2',...fs.readdirSync(path.join(__dirname,'motion-fonts')).filter(n=>/\.(ttf|txt)$/.test(n))]) {
        const asset = path.join(slidesDir, 'assets', name);
        const original = path.join(name.endsWith('.woff2') ? fontRoot : /\.(ttf|txt)$/.test(name) ? path.join(__dirname,'motion-fonts') : __dirname, name);
        if (!fs.existsSync(asset) || !fs.readFileSync(asset).equals(fs.readFileSync(original))) fail(base, 'missing or stale motion asset: ' + name);
      }
      continue; // Canonical runtime above owns composition; do not apply inline-authoring heuristics.
    }

    // 2) Hangul literals — inspect only string literals after stripping comments
    const code = src
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    const lits = [];
    for (const m of code.matchAll(/"([^"\\\n]*[가-힣][^"\\\n]*)"|'([^'\\\n]*[가-힣][^'\\\n]*)'/g))
      lits.push(m[1] || m[2]);
    for (const t of lits)
      if (!sot.includes(t)) fail(base, MSG.literal(t));

    // 3) Kind — vocabulary, explicit motion flag, starter template
    if (KINDS.indexOf(kind) === -1) fail(base, MSG.kindVocab(kind));
    else if (kind !== "diagram") {
      if (!new RegExp("function\\s+" + KIND_FN[kind] + "\\s*\\(").test(code))
        fail(base, MSG.kindTemplate(kind, KIND_FN[kind], KIND_TPL[kind]));
    }
    if (kind === "character") {
      const acts = (slide && slide.acts) || null;
      if (!Array.isArray(acts) || !acts.length) fail(base, MSG.actsMissing);
      else {
        const cast = Array.isArray(slide.cast) ? slide.cast : [];
        const castIds = new Set(cast.map(a => a && a.id).filter(Boolean));
        acts.forEach(a => {
          const name = typeof a === "string" ? a : a && a.action;
          if (!name) { fail(base, MSG.actObject); return; }
          if (ACTS.indexOf(name) === -1) fail(base, MSG.actsVocab(name));
          if (typeof a === "object") {
            if (!cast.length) fail(base, MSG.castMissing);
            [a.actor, a.target].filter(Boolean).forEach(id => {
              if (!castIds.has(id)) fail(base, MSG.castId(id));
            });
          }
        });
        const segs = (scene.narration || []).length;
        if (segs && acts.length < segs) fail(base, MSG.actsShort(acts.length, segs));
      }
    }
    if (motion && kind === "diagram") {
      const quality = require('./slide-quality.js');
      quality.checkQuality(slide, (scene.narration || []).length)
        .forEach(message => (quality.ADVISORY.has(message) ? warn : fail)(base, message));
      if (slide.treatment === 'editorial' && /\bh\.stage\s*\([^)]*["']flat["']/.test(code))
        warn(base, 'editorial slides sit on the studio ground by default (slide-design.md §1); h.stage("flat") is the plain plate for camera and kinetic screens');
      const treatment = slide && slide.treatment;
      if (!treatment) fail(base, MSG.treatmentMissing);
      else if (treatment === "footage") fail(base, MSG.treatmentRetired);
      else if (TREATMENTS.indexOf(treatment) === -1) fail(base, MSG.treatmentVocab(treatment));
      else if (treatment === "editorial") {
        if (EDITORIAL_ROLES.indexOf(slide.role) === -1) warn(base, MSG.editorialRole(slide.role));
        if (!String(slide.motif || "").trim()) warn(base, MSG.editorialMotif);
      } else if (!String(scene.visual.action || "").trim()) {
        fail(base, MSG.photoAction);
      }
    }

    if (scene.shot?.render?.mode === 'still_camera') {
      require('./render-routing.js').checkScene(scene).forEach(message => fail(base, message));
      const expected = fs.readFileSync(path.join(__dirname, 'camera-slide-template.html'), 'utf8')
        .replace('const SLIDE_SHOT = 1;', `const SLIDE_SHOT = ${no};`);
      if (src !== expected) fail(base, 'camera HTML must match camera-slide-template.html');
      const asset = path.join(slidesDir, 'assets/still-camera.js');
      if (!fs.existsSync(asset) || !fs.readFileSync(asset).equals(fs.readFileSync(path.join(__dirname, 'still-camera.js'))))
        fail(base, 'missing or stale camera runtime: assets/still-camera.js');
    }

    // Charts use a versioned, shared renderer. A renamed number card cannot satisfy it.
    let canonicalChart = false;
    if (scene.shot?.render?.mode === 'data_graph' || slide?.chartRenderer != null) {
      require('./render-routing.js').checkScene(scene).forEach(message => fail(base, message));
      const expected = fs.readFileSync(path.join(__dirname, 'chart-slide-template.html'), 'utf8')
        .replace('const SLIDE_SHOT = 1;', `const SLIDE_SHOT = ${no};`);
      canonicalChart = src === expected;
      if (src !== expected) fail(base, 'chart HTML must match chart-slide-template.html; author values and focus in scenes.js, improve the shared template for layout changes');
      for (const name of ['chart-runtime.js', 'render-routing.js']) {
        const asset = path.join(slidesDir, 'assets', name);
        if (!fs.existsSync(asset) || !fs.readFileSync(asset).equals(fs.readFileSync(path.join(__dirname, name))))
          fail(base, 'missing or stale chart runtime: assets/' + name);
      }
    }

    // Editorial slides are not text placed over a single photo. Even when a photo is used,
    // HTML must carry the visual logic. This check does not replace visual review; it catches
    // obvious single-backdrop dependency upfront. kinetic is exempt because text is the graphic.
    if (motion && kind === "diagram" && slide && slide.treatment === "editorial") {
      const start = code.search(/function\s+renderSlide\s*\(/);
      const stop = code.indexOf("SEEK-RUNTIME-BEGIN", start >= 0 ? start : 0);
      const authored = start >= 0 ? code.slice(start, stop >= 0 ? stop : code.length) : "";
      const hasRaster = /<img\b|\burl\s*\(/i.test(authored);
      if (hasRaster && !EDITORIAL_ASSEMBLY.test(authored)) warn(base, MSG.editorialRasterOnly);
    }

    // timeline, statistic, and principle scenes cannot be motion in declaration only. Check
    // that renderSlide() actually invokes each motionBeats primitive; the renderer verifies
    // the per-group DOM markers afterwards.
    const infoType = scene && scene.shot && scene.shot.infoType;
    if (["timeline", "statistic", "principle"].indexOf(infoType) !== -1 && Array.isArray(slide && slide.motionBeats)) {
      const start = code.search(/function\s+renderSlide\s*\(/);
      const stop = code.indexOf("SEEK-RUNTIME-BEGIN", start >= 0 ? start : 0);
      const authored = start >= 0 ? code.slice(start, stop >= 0 ? stop : code.length) : "";
      [...new Set(slide.motionBeats.map(b => b && b.primitive).filter(Boolean))].forEach((primitive) => {
        const helper = SEMANTIC_HELPERS[primitive];
        if (!helper) return; // check-scenes.js owns the closed vocabulary error.
        const names = Array.isArray(helper) ? helper : [helper];
        const helperCall = names.some(n => new RegExp("\\bh\\." + n + "\\s*\\(").test(authored));
        const lit = primitive.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        // Markers come from either a literal attribute (data-primitive="…") or the rv helper option (primitive:"…") — both emit data-primitive in the DOM
        const marker = new RegExp("data-primitive\\s*=\\s*['\"]" + lit + "['\"]|\\bprimitive\\s*:\\s*['\"]" + lit + "['\"]");
        if (!helperCall && !marker.test(authored)) fail(base, MSG.semanticPrimitive(primitive, helper));
      });
    }

    // slide.arts — generated stills that move on the slide. File must exist by the produce
    // §3.6 check (generation happens before this). Principle sits them with h.fig; kinetic with h.art.
    if (Array.isArray(slide && slide.arts)) {
      const startFn = kind === "kinetic" ? /function\s+renderKinetic\s*\(/ :
        kind === "character" ? /function\s+renderCharacter\s*\(/ : /function\s+renderSlide\s*\(/;
      const start = code.search(startFn);
      const stop = code.indexOf("SEEK-RUNTIME-BEGIN", start >= 0 ? start : 0);
      const drawn = start >= 0 ? code.slice(start, stop >= 0 ? stop : code.length) : code;
      slide.arts.forEach((a) => {
        if (!a || !a.file) return;
        const f = String(a.file);
        if (a.move && ART_MOVES.indexOf(a.move) === -1) fail(base, MSG.artMove(a.move));
        if (!/\.(png|jpe?g)$/i.test(f.split("?")[0])) fail(base, MSG.artExt(f));
        if (!fs.existsSync(path.join(dir, f))) fail(base, MSG.artFile(f));
        const srcTail = f.replace(/^slides\//, "");
        const used = /\bh\.(art|fig)\s*\(/.test(drawn) || /class=["'][^"']*\bart\b/.test(drawn) ||
                     drawn.includes(srcTail);
        if (!used) fail(base, MSG.artUnused(f));
      });
    }

    // slide.object — baked object (rendered-object.md). Sheet and sidecar exist, slide loads
    // the sidecar, render mounts it, and the ink bounding box (including shadow penumbra) stays
    // inside the zone. With slot enabled, flow controls y so only x is checked. Non-literal x/y
    // skip the zone check.
    if (slide && slide.object && slide.object.renderer === 'mesh') {
      require('./mesh-preflight.js').checkMesh(dir, scene, code).forEach(message => fail(base, message));
    }
    // renderer:"blender" (blender-objects.md) — the mesh recipe is checked like the mesh lane's, and
    // the baked sheet plays through the sheet contract below; the sidecar must come from that recipe.
    const blender = Boolean(slide && slide.object && slide.object.renderer === 'blender');
    if (blender) {
      require('./mesh-preflight.js').checkRecipeFiles(dir, scene).forEach(message => fail(base, message));
    }
    if (slide && slide.object && slide.object.renderer !== 'mesh') {
      const ob = slide.object;
      const tool = blender ? "bake-blender.py" : "bake-object.py";
      const f = String((blender ? ob.sheet : ob.file) || "");
      if (!f) fail(base, blender ? MSG.objectSheet : MSG.objectFile);
      else {
        const id = path.basename(f).replace(/\.png$/i, "");
        if (!/\.png$/i.test(f)) fail(base, MSG.objectExt(f));
        if (!fs.existsSync(path.join(dir, f))) fail(base, MSG.objectMissing(f, tool));
        const side = f.replace(/\.png$/i, ".js");
        const sideAbs = path.resolve(dir, side);   // require treats relative paths as module names — resolve to absolute
        let meta = null;
        if (!fs.existsSync(sideAbs)) fail(base, MSG.objectSidecar(side, tool));
        else {
          const tail = side.replace(/^slides\//, "");
          if (!new RegExp("<script[^>]*\\bsrc\\s*=\\s*[\"']" + tail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[\"']").test(code))
            fail(base, MSG.objectInclude(tail));
          const keep = global.window; global.window = {};
          try { delete require.cache[require.resolve(sideAbs)]; require(sideAbs); meta = (global.window.SLIDE_OBJECTS || {})[id] || null; }
          catch (e) { fail(base, MSG.objectSidecarBad(side, e.message)); }
          global.window = keep;
          if (!meta) fail(base, MSG.objectSidecarBad(side, "missing window.SLIDE_OBJECTS[\"" + id + "\"]"));
          if (meta && slide.quality === 'object-state-v1') {
            if (blender) {
              if (meta.renderer !== 'blender') fail(base, 'object sidecar was not written by bake-blender.py; rebake the sheet');
              for (const key of ['engine', 'samples', 'fps']) {
                if (meta[key] !== ob[key]) fail(base, `object sidecar ${key} differs from scenes.js; rebake the sheet`);
              }
              const recipeRel = String(ob.file || '').replace(/^slides\//, '');
              const recipeAbs = path.resolve(dir, String(ob.file || ''));
              if (meta.recipe !== recipeRel) fail(base, 'object sidecar recipe differs from scenes.js; rebake the sheet');
              else if (fs.existsSync(recipeAbs) &&
                       meta.recipeSha256 !== require('crypto').createHash('sha256').update(fs.readFileSync(recipeAbs)).digest('hex'))
                fail(base, 'mesh recipe changed after the bake; rebake the sheet');
              const segments = (scene.narration || []).length;
              const groups = Object.keys(meta.ranges || {}).length;
              if (segments && groups !== segments)
                fail(base, `object sidecar has ${groups} frame groups for ${segments} narration segments; rebake with --segs`);
            } else {
              for (const key of ['shape', 'keys', 'frames']) {
                if (meta[key] !== ob[key]) fail(base, `object sidecar ${key} differs from scenes.js; rebake the sheet`);
              }
              let startFrame = 0;
              const expectedRanges = {};
              for (const token of String(ob.frames || '').split(/\s+/).filter(Boolean)) {
                const match = /^(\d+):(\d+)$/.exec(token);
                if (!match) continue;
                const endFrame = startFrame + Number(match[2]);
                expectedRanges[match[1]] = [startFrame, endFrame]; startFrame = endFrame;
              }
              if (JSON.stringify(meta.ranges) !== JSON.stringify(expectedRanges))
                fail(base, 'object sidecar ranges differ from the planned frame groups');
            }
            const expectedFile = f.replace(/^slides\//, '');
            if (meta.file !== expectedFile) fail(base, 'object sidecar file differs from scenes.js');
            try {
              require('./object-sheet.js').checkObjectSheet(meta, path.join(dir, f));
            } catch (error) {
              fail(base, String(error.stderr || error.message).trim());
            }
          }
        }
        const start = code.search(/function\s+renderSlide\s*\(|\brenderSlide\s*=\s*(?:async\s*)?\(?/);
        const stop = code.indexOf("SEEK-RUNTIME-BEGIN", start >= 0 ? start : 0);
        const drawn = start >= 0 ? code.slice(start, stop >= 0 ? stop : code.length) : code;
        const call = drawn.match(/\bh\.object\s*\(\s*\d+\s*,\s*["']([^"']+)["']\s*(?:,\s*\{([^}]*)\})?/);
        if (!call) fail(base, MSG.objectUnused);
        else if (call[1] !== id) fail(base, MSG.objectId(call[1], id));
        else if (meta && Array.isArray(meta.ink) && meta.ink.length === 4) {
          const opt = call[2] || "";
          const num = k => { const m = opt.match(new RegExp("\\b" + k + "\\s*:\\s*(-?\\d+(?:\\.\\d+)?)")); return m ? Number(m[1]) : null; };
          const x = num("x"), y = num("y"), slot = /\bslot\s*:(?!\s*false\b)/.test(opt);   // slot:false means absolute placement (matches runtime)
          const fmt = FORMATS[global.window.FORMAT || DEFAULT_FORMAT] || FORMATS[DEFAULT_FORMAT];
          const zw = fmt.canvas.w - 2 * fmt.zone.x, zh = fmt.canvas.h - fmt.zone.top - fmt.zone.bottom;
          if (x != null) {
            if (x + meta.ink[0] < 0) fail(base, MSG.objectZone("left", -(x + meta.ink[0])));
            if (x + meta.ink[2] > zw) fail(base, MSG.objectZone("right", x + meta.ink[2] - zw));
          }
          if (y != null && !slot) {
            if (y + meta.ink[1] < 0) fail(base, MSG.objectZone("top", -(y + meta.ink[1])));
            if (y + meta.ink[3] > zh) fail(base, MSG.objectZone("bottom", y + meta.ink[3] - zh));
          }
        }
      }
    }

    // 4) Determinism — per kind
    if (/@import|fonts\.googleapis|<link[^>]*font|@font-face[^}]*url\(\s*['"]?https?:/i.test(code))
      fail(base, MSG.webfont);
    /* Collect asset URLs in one pass. Check only slots that actually render images — source
       links in <a href> do not affect frames so they are excluded (review medium 6). Skip
       dynamically assembled values (`${…}` or string concatenation) since slides commonly
       build markup via innerHTML (review high 3).
       `${…}` and backticks mark template assembly; quote concatenation ('<img src="' + S.photo + '"')
       captures as empty string, and url("url(" + S.photo + ")") captures as a fragment with
       surrounding spaces around `+`. A bare `+` is common in filenames, so only leading/trailing
       `+` or ` + ` counts as concatenation. Values are trimmed first because CSS allows padding
       whitespace inside `url( a.gif )`. Spaces inside filenames (`my chart.gif`) and mid-name
       `+` (`chart+2024.png`) remain literal paths. */
    const dynamic = u => u === "" || /\$\{|`|^\+|\+$|\s\+\s/.test(u);
    // Image slots only — extension allowlist applies here, not to video sources.
    const imgUrls = [];
    for (const m of code.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']*)["']/gi)) imgUrls.push(m[1].trim());
    for (const m of code.matchAll(/<video\b[^>]*\bposter\s*=\s*["']([^"']*)["']/gi)) imgUrls.push(m[1].trim());
    /* Strip the body of inline SVG data URIs — internal references like filter="url(%23g)"
       inside grain tiles are same-document refs, not files. Only clear quoted data:image/svg+xml. */
    const codeNoData = code.replace(/url\(\s*(['"])data:image\/svg\+xml[\s\S]*?\1\s*\)/gi, "url($1data:image/svg+xml;utf8,$1)");
    for (const m of codeNoData.matchAll(/url\(\s*["']?([^"')]+)/gi)) imgUrls.push(m[1].trim());

    /* Remote assets are forbidden for every kind — if the network decides a frame,
       reproducibility is broken. Filter by exclusion rather than allowlisting tags so
       <script>, <iframe>, and <use> cannot slip through. Only source links (<a href>) are exempt. */
    const anchors = [...code.matchAll(/<a\b[^<>]*>/gi)].map(m => [m.index, m.index + m[0].length]);
    for (const m of code.matchAll(/(?<![-\w])(?:src|href)\s*=\s*["'](https?:\/\/[^"']+)["']|url\(\s*["']?(https?:\/\/[^"')]+)/gi)) {
      const u = (m[1] || m[2]).trim();
      // Source links do not affect frames — skip href inside <a …> tags; an <img src> nested
      // inside <a> is outside the opening tag and is still caught.
      if (anchors.some(([a, b]) => m.index >= a && m.index < b)) continue;
      if (/fonts\.googleapis|\.(woff2?|ttf|otf)(\?|$)/i.test(u)) continue;   // Webfonts are checked by the webfont rule
      fail(base, MSG.remoteMedia(u));
    }
    /* Self-playing images — restrict extensions to an allowlist. gif, apng, and animated webp
       create no Animation objects, so neither __seek nor __meta catches them. External .svg
       files are also blocked because this scan cannot inspect SMIL inside them (inline
       data:image/svg+xml is in the source and caught by the SMIL check below). */
    const IMG_OK = /\.(png|jpe?g)$/i;
    for (const u of imgUrls) {
      if (dynamic(u)) continue;
      if (/^https?:/i.test(u)) continue;                        // Remote URLs already caught above
      if (u.startsWith("#")) continue;                          // url(#id) — SVG fill, clip-path, marker (review high 2)
      if (/^data:image\/(png|jpe?g|svg\+xml)[;,]/i.test(u)) continue;
      if (/\.(woff2?|ttf|otf)(\?|$)/i.test(u)) continue;        // Local font files (with optional query)
      if (!IMG_OK.test(u.split("?")[0])) fail(base, MSG.animatedImage(u));
    }
    if (/<animate\b|<animateTransform\b|<animateMotion\b|<set\b/i.test(code)) fail(base, MSG.smil);
    // Match attributes only — avoid false positives on names like class="loop-diagram" (review medium 7)
    const videoTags = code.match(/<video\b[^>]*>/gi) || [];
    for (const tag of videoTags)
      if (/(?:^|\s)(?:autoplay|loop)(?=[\s>=/])/i.test(tag)) { fail(base, MSG.videoPlayback); break; }
    if (!motion) fail(base, MSG.mustMotion);
    else {
      if (!/window\.__seek\s*=/.test(code)) fail(base, MSG.motionSeek);
      if (/transition\s*:/.test(code)) fail(base, MSG.motionTransition);
      if (/Math\.random|new Date|Date\.now|performance\.now|requestAnimationFrame|setTimeout|setInterval/.test(code))
        fail(base, MSG.motionClock);
      for (const tag of videoTags) {
        if (!/\bdata-rg\s*=/.test(tag)) { fail(base, MSG.videoGroup); break; }
        if (!/\bdata-vdur\s*=/.test(tag)) { fail(base, MSG.videoDur); break; }
      }
      /* Gradients and shadows are scoped by location — template head CSS plates (light/scrim)
         and studio-plate material (box-shadow/text-shadow/drop-shadow in html.studio … rules)
         are broadcast-graphic base layers and allowed; the authored region (render function to
         SEEK-RUNTIME-BEGIN) is warned on because gradients/shadows there style text, bars,
         shapes, or cards. */
      {
        const fnName = kind === "kinetic" ? "renderKinetic" : kind === "character" ? "renderCharacter" : "renderSlide";
        /* Match arrow assignments (const renderSlide = (S, h) => {) as well — matching only
           function declarations left the authored slice empty and bypassed the check. Fall back
           to after </style> if not found. */
        const start = code.search(new RegExp("function\\s+" + fnName + "\\s*\\(|\\b" + fnName + "\\s*=\\s*(?:async\\s*)?\\(?"));
        const headEnd = code.indexOf("</style>");
        const from = start >= 0 ? start : (headEnd >= 0 ? headEnd : 0);
        const stop = code.indexOf("SEEK-RUNTIME-BEGIN", from);
        const authored = code.slice(from, stop >= 0 ? stop : code.length);
        /* Inspect head CSS too — the template tells authors to add component CSS in <head>.
           The template's own only gradient is the photo scrim rule, so strip just that rule.
           Head ends where the render function starts (so inline <style> strings inside render
           do not overlap). */
        const headCss = start > 0 ? code.slice(0, start).replace(/\.scrim\s*\{[^}]*\}/g, "") : "";
        // The canonical chart owns its optional liquid-glass material. Its exact
        // template/runtime checks above still prevent an episode-specific replacement.
        if (!canonicalChart && (/\b(?:linear|conic|radial)-gradient\s*\(/i.test(authored) ||
            /\b(?:linear|conic|radial)-gradient\s*\(/i.test(headCss))) warn(base, MSG.gradientAuthored);
        /* Material — exempt only rule blocks where every selector starts with html.studio.
           Mixing any other selector into the list subjects the block to the check. If no
           render function exists, scan the whole file. */
        const GEN = /background-clip\s*:\s*text|-webkit-background-clip\s*:\s*text|\bbox-shadow\s*:|\btext-shadow\s*:|\bbackdrop-filter\s*:|\bfilter\s*:\s*(?:drop-shadow|blur)\s*\(/i;
        /* Count rules only inside <style> so doctype/head/JS outside never attaches to the first selector. */
        const noMat = t => t.replace(/<style[^>]*>([\s\S]*?)<\/style>/g, (m, css) => "<style>" +
          css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/([^{}]+)\{[^{}]*\}/g, (r, sel) =>
            sel.replace(/^[\s\S]*;/, "").split(",").every(s => /^\s*html(?:\.[\w-]+)*\.studio(?![\w-])/.test(s)) ? "" : r) + "</style>");
        if (start >= 0 ? (GEN.test(authored) || GEN.test(noMat(headCss))) : GEN.test(noMat(code)))
          warn(base, MSG.generatedStyle);
      }
      const radii = [...code.matchAll(/border-radius\s*:\s*(\d+(?:\.\d+)?)px/gi)].map(m => Number(m[1]));
      const cardRadius = radii.find(r => r >= 8);
      if (cardRadius !== undefined) warn(base, MSG.roundedCard(cardRadius));
    }

    if (!bad) console.log(`✓ ${base}${motion ? " (motion · " + kind + ")" : ""}`);
  }

  // Reverse check from scenes.js. During review just list missing files; at production entry --require-all fails.
  SCENES.forEach((s, i) => {
    const sl = s.visual && s.visual.slide;
    if (sl && sl.file && !fs.existsSync(path.join(dir, sl.file))) {
      if (requireAll) fail(`shot ${i + 1}`, MSG.missingFile(sl.file));
      else console.log(`· shot ${i + 1}: ${sl.file} not authored yet (created during slide authoring)`);
    }
  });
  return bad ? 1 : 0;
}

/* ── selftest — pin the exact message string per rule (checking exit codes alone hides regressions) */
function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "check-slide-"));
  const slides = path.join(tmp, "slides"); fs.mkdirSync(slides);
  fs.writeFileSync(path.join(tmp, "scenes.js"), `
    window.SCENES = [
      { type: "points", title: "Static title", visual: { slide: { file: "slides/s1-static.html", labels: ["정지 라벨"] } } },
      { type: "points", title: "Motion title", visual: { slide: { file: "slides/s2-motion.html", motion: true, treatment: "editorial", role: "evidence", motif: "signal line", labels: ["motion label"] } } },
      { type: "points", title: "Kinetic title", visual: { slide: { file: "slides/s3-kinetic.html", kind: "kinetic", motion: true, labels: ["kinetic label"] } } },
      { type: "points", title: "Character title", narration: [{ tts: "one" }, { tts: "two" }],
        visual: { slide: { file: "slides/s4-char.html", kind: "character", motion: true, acts: ["enter", "nod"], labels: ["character label"] } } },
      { type: "points", title: "Kinetic without motion", visual: { slide: { file: "slides/s5-nomotion.html", kind: "kinetic", labels: ["label5"] } } },
      { type: "points", title: "Unknown kind", visual: { slide: { file: "slides/s6-badkind.html", kind: "collage", motion: true, labels: ["label6"] } } },
      { type: "points", title: "Unknown act", narration: [{ tts: "one" }],
        visual: { slide: { file: "slides/s7-badact.html", kind: "character", motion: true, acts: ["moonwalk"], labels: ["label7"] } } },
      { type: "points", title: "Too few acts", narration: [{ tts: "one" }, { tts: "two" }, { tts: "three" }],
        visual: { slide: { file: "slides/s8-fewacts.html", kind: "character", motion: true, acts: ["enter"], labels: ["label8"] } } },
      { type: "points", title: "Diagram without treatment", visual: { slide: { file: "slides/s9-notreatment.html", motion: true, labels: ["label9"] } } },
      { type: "points", title: "Editorial without role", visual: { slide: { file: "slides/s10-norole.html", motion: true, treatment: "editorial", labels: ["label10"] } } },
      { type: "points", title: "Photo without action", visual: { action: "", slide: { file: "slides/s11-noaction.html", motion: true, treatment: "photo-action", labels: ["label11"] } } },
      { type: "points", title: "Timeline", shot: { infoType: "timeline" }, narration: [{ tts: "date" }],
        visual: { slide: { file: "slides/s12-timeline.html", motion: true, treatment: "editorial", role: "timeline", motif: "date rail",
          motionBeats: [{ group: 1, primitive: "date-enter" }], labels: ["date"] } } },
      { type: "points", title: "Principle", shot: { infoType: "principle" }, narration: [{ tts: "circle" }],
        visual: { slide: { file: "slides/s13-principle.html", motion: true, treatment: "editorial", role: "mechanism", motif: "press",
          motionBeats: [{ group: 1, primitive: "shape-enter" }], labels: ["circle"] } } },
      { type: "points", title: "Press", shot: { infoType: "principle" }, narration: [{ tts: "press" }],
        visual: { slide: { file: "slides/s14-travel.html", motion: true, treatment: "editorial", role: "mechanism", motif: "press",
          motionBeats: [{ group: 1, primitive: "shape-travel" }], labels: ["press"] } } },
      { type: "points", title: "Kinetic art", visual: { slide: { file: "slides/s15-arts.html", kind: "kinetic", motion: true,
          arts: [{ file: "slides/assets/s15-stamp.png", prompt: "ink stamp", group: 1, move: "travel" }],
          labels: ["stamp"] } } },
      { type: "points", title: "Art move", visual: { slide: { file: "slides/s16-badmove.html", kind: "kinetic", motion: true,
          arts: [{ file: "slides/assets/s16-x.png", prompt: "x", group: 1, move: "spin" }],
          labels: ["x"] } } },
      { type: "points", title: "Stem", shot: { infoType: "principle" }, narration: [{ tts: "line" }],
        visual: { slide: { file: "slides/s17-stem.html", motion: true, treatment: "editorial", role: "mechanism", motif: "pipe",
          motionBeats: [{ group: 1, primitive: "shape-draw" }], labels: ["line"] } } },
      { type: "points", title: "Figure", shot: { infoType: "principle" }, narration: [{ tts: "person" }],
        visual: { slide: { file: "slides/s18-fig.html", motion: true, treatment: "editorial", role: "mechanism", motif: "cast",
          motionBeats: [{ group: 1, primitive: "shape-enter" }],
          arts: [{ file: "slides/assets/s18-person.png", prompt: "ink person", group: 1, move: "rise" }],
          labels: ["person"] } } },
      { type: "points", title: "Event act", narration: [{ tts: "gather" }, { tts: "bind" }],
        visual: { slide: { file: "slides/s19-story-act.html", kind: "character", motion: true,
          cast: [{ id: "masked", archetype: "masked" }, { id: "police", archetype: "police" }],
          acts: [{ action: "gather", actor: "masked" }, { action: "bind", actor: "police", target: "masked" }], labels: ["event"] } } },
      { type: "points", title: "Footage cut", narration: [{ tts: "one" }, { tts: "two" }],
        visual: { action: "riders enter", slide: { file: "slides/s20-footage.html", motion: true, treatment: "footage", plan: "x", labels: [],
          shots: [{ group: 1, clip: "slides/footage/s20-g1.mp4" }, { group: 2, clip: "slides/footage/s20-g2.mp4" }] } } },
      // 21 & 22 — placeholders to keep shot numbers aligned with array order (formerly footage fixtures)
      { type: "points", title: "Slot 21", narration: [{ tts: "one" }],
        visual: { slide: { file: "slides/s21-hold.html", motion: true, treatment: "editorial", role: "verdict", motif: "x", labels: [] } } },
      { type: "points", title: "Slot 22", narration: [{ tts: "one" }],
        visual: { slide: { file: "slides/s22-hold.html", motion: true, treatment: "editorial", role: "verdict", motif: "x", labels: [] } } },
      { type: "points", title: "Baked object", narration: [{ tts: "one" }, { tts: "two" }],
        visual: { slide: { file: "slides/s23-object.html", motion: true, treatment: "editorial", role: "statistic", motif: "disc", labels: ["object"],
          object: { file: "slides/assets/s23-obj.png", shape: "disc", keys: "0,16,0 0,16,45 0,16,241", frames: "1:5 2:5", plan: "x" } } } },
      { type: "points", title: "Blender object", narration: [{ tts: "one" }, { tts: "two" }],
        visual: { slide: { file: "slides/s24-blender.html", motion: true, treatment: "editorial", role: "mechanism", motif: "cart", labels: ["object"],
          object: { renderer: "blender", file: "slides/assets/s24-cart.json", sheet: "slides/assets/s24-cart.png",
                    style: "illustration3d", engine: "cycles", samples: 64, fps: 30, plan: "x" } } } },
    ];
    // Supply valid quality plans so each legacy fixture isolates its original rule.
    window.SCENES.forEach(s => {
      const sl = s.visual.slide;
      if (sl.treatment !== 'editorial') return;
      sl.quality = 'object-state-v1';
      sl.subject = {kind: sl.object ? 'object' : 'data', changes: (s.narration || []).map((_, i) =>
        ({group:i+1, before:'state '+i, after:'state '+(i+1), driver:sl.object?'surface':'relation'}))};
    });`);
  const SIDECAR = 'window.SLIDE_OBJECTS = Object.assign(window.SLIDE_OBJECTS || {}, {"s23-obj": {"file": "assets/s23-obj.png", "shape": "disc", "keys":"0,16,0 0,16,45 0,16,241", "frames":"1:5 2:5", "cell": [630, 600], "cols": 9, "n": 11, "ranges": {"1": [0, 5], "2": [5, 10]}, "ink": [49, 15, 629, 521]}});';
  const objectPNG = require('./object-sheet-fixture.js').makeSheet([630, 600], 9, 11);
  // The Blender lane's fixtures: the recipe the mesh contract accepts, the sheet the bake would write,
  // and a sidecar whose recipe hash matches — every mismatch case below mutates one field of this.
  const BLENDER_RECIPE = JSON.stringify({ version: 1, style: "illustration3d",
    camera: { position: [3, 2, 5], target: [0, 0, 0], fov: 35 },
    nodes: [{ id: "hinge" }, { id: "lid", parent: "hinge", geometry: { type: "roundedBox", size: [2, .2, 1] } }],
    states: [{ pose: { hinge: { rotation: [0, 0, 0] } } }, { pose: { hinge: { rotation: [0, 0, 70] } } },
             { pose: { hinge: { rotation: [0, 0, 20] } } }],
    groups: [{ group: 1, durationMs: 3000, ease: "smoother" }, { group: 2, durationMs: 3000, ease: "smoother" }] });
  const BLENDER_SHA = require('crypto').createHash('sha256').update(BLENDER_RECIPE).digest('hex');
  const blenderSidecar = (over = {}) => 'window.SLIDE_OBJECTS = Object.assign(window.SLIDE_OBJECTS || {}, ' +
    JSON.stringify({ "s24-cart": Object.assign({ file: "assets/s24-cart.png", renderer: "blender",
      recipe: "assets/s24-cart.json", recipeSha256: BLENDER_SHA, engine: "cycles", samples: 64, fps: 30,
      segs: { "1": 3000, "2": 3000 }, cell: [630, 600], cols: 9, n: 11,
      ranges: { "1": [0, 5], "2": [5, 10] }, ink: [49, 15, 629, 521] }, over) }) + ');';
  const BLENDER_SLIDE = `const SLIDE_SHOT = 24; window.__seek = 1; <script src="assets/s24-cart.js"></script> function renderSlide(S, h) { return h.object(1, "s24-cart", { x: 97, y: 0, slot: true }); }`;
  // W(msg) — design/metadata rules emit ⚠ warnings with exit 0; plain strings are ✗ errors (exit 1).
  const W = warn => ({ warn });
  const cases = [
    ["s1-static.html", `const SLIDE_SHOT = 1; const a = "정지 라벨";`, [MSG.mustMotion]],
    ["s1-static.html", `const SLIDE_SHOT = 1; <style>.x{animation:rise 1s}</style>`, [MSG.mustMotion]],
    ["s1-static.html", `const SLIDE_SHOT = 1; const t = Date.now();`, [MSG.mustMotion]],
    ["s1-static.html", `const SLIDE_SHOT = 1; const a = "없는 글자";`, [MSG.literal("없는 글자"), MSG.mustMotion]],
    ["s1-static.html", `const SLIDE_SHOT = 3;`, [MSG.shotMismatch("3", 1), MSG.mustMotion]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; <style>@keyframes rise{}</style> window.__seek = () => 1;`, []],
    ["s2-motion.html", `const SLIDE_SHOT = 2; <style>@keyframes rise{}</style>`, [MSG.motionSeek]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>.x{transition: opacity 1s}</style>`, [MSG.motionTransition]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>.x{backdrop-filter:blur(8px);box-shadow:0 8px 20px #000}</style>`, [W(MSG.generatedStyle)]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>.x{border-radius:18px}</style>`, [W(MSG.roundedCard(18))]],
    // Plate/scrim gradients sit in template head CSS (outside the authored region) and pass
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>.scrim{background:linear-gradient(to top,#000,transparent)}</style> function renderSlide(S, h) { return h.count(1, 3); }`, []],
    // Gradients in the authored region style text/bars and trigger a warning
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; function renderSlide(S, h) { return '<style>.hero{background:linear-gradient(90deg,#f00,#00f)}</style>' + h.count(1, 3); }`, [W(MSG.gradientAuthored)]],
    /* Arrow-function assignments must also locate the authored region (caught in review) */
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; const renderSlide = (S, h) => { return '<style>.hero{background:linear-gradient(90deg,#f00,#00f)}</style>' + h.count(1, 3); };`, [W(MSG.gradientAuthored)]],
    /* Gradients added to head CSS also warn — only the .scrim rule is exempt */
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>.scrim{background:linear-gradient(to top,#000,transparent)} .rule{background:linear-gradient(90deg,#f00,#00f)}</style> function renderSlide(S, h) { return h.count(1, 3); }`, [W(MSG.gradientAuthored)]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; function renderSlide(S, h) { return '<style>.x{background-clip:text}</style>'; }`, [W(MSG.generatedStyle)]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; requestAnimationFrame(step);`, [MSG.motionClock]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; @font-face{src:url("https://x/y.woff2")}`, [MSG.webfont]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <link rel="stylesheet" href="https://fonts.googleapis.com/css2">`, [MSG.webfont]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; window.__paint(2, 2400, function (t) {});`, []],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <img src="assets/a.png"><video data-rg="2" data-vdur="2000" src="assets/b.mp4"></video>`, []],
    // False positives caught in review — valid authoring must pass
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <svg><path fill="url(#g)" marker-end="url(#arrow)"/></svg>`, []],
    ["s2-motion.html", "const SLIDE_SHOT = 2; window.__seek = 1; out += `<img src=\"${S.photo}\">`;", []],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; el.style.backgroundImage = "url(" + S.photo + ")";`, []],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <video class="loop-diagram" data-rg="2" data-vdur="1200" src="assets/a.mp4"></video>`, []],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <a href="https://www.bok.or.kr/report">source</a>`, []],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>.x{background:url("data:image/svg+xml;utf8,<svg/>")}</style>`, []],
    // Grain tile — filter="url(%23g)" inside a data URI is an internal ref, not a file
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>.x{background:url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"><filter id="g"/><rect filter="url(%23g)"/></svg>')}</style>`, []],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>@font-face{src:url(fonts/x.woff2?v=2)}</style>`, []],
    // Regression caught in re-review — passed in 2923b7b, broke in iteration 1 (high A)
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; out += '<img src="' + S.photo + '" alt="">';`, []],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <img src="assets/chart+2024.png">`, []],
    // False negative caught in 3rd review — padded/spaced URLs bypassed extension check (medium 2)
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>.x{background:url( assets/spin.gif )}</style>`,
      [MSG.animatedImage("assets/spin.gif")]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <img src="assets/my chart.gif">`,
      [MSG.animatedImage("assets/my chart.gif")]],
    // String literal starting with <a was misread as an open anchor tag (low 1)
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; const OPEN = "<a class='src'"; <img src="https://cdn.example.com/x.png">`,
      [MSG.remoteMedia("https://cdn.example.com/x.png")]],
    // Real source link still passes
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <a href="https://www.bok.or.kr/x"><img src="assets/a.png"></a>`, []],
    // Non-fetching data attributes are not treated as remote media
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <div data-src="https://cdn.example.com/x.png"></div>`, []],
    // False negatives caught in re-review — remote check missed unlisted tags (high B)
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <script src="https://cdn.example.com/chart.js"></script>`,
      [MSG.remoteMedia("https://cdn.example.com/chart.js")]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <iframe src="https://example.com/widget"></iframe>`,
      [MSG.remoteMedia("https://example.com/widget")]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <svg><use href="https://cdn.example.com/icons.svg#star"/></svg>`,
      [MSG.remoteMedia("https://cdn.example.com/icons.svg#star")]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <link href="https://cdn.example.com/a.css" rel="stylesheet">`,
      [MSG.remoteMedia("https://cdn.example.com/a.css")]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <img src="https://cdn.example.com/a+b.png">`,
      [MSG.remoteMedia("https://cdn.example.com/a+b.png")]],
    // Cases that must always be caught
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <video data-rg="2" src="assets/a.mp4"></video>`, [MSG.videoDur]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <img src="assets/a.svg">`, [MSG.animatedImage("assets/a.svg")]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>@font-face{src:url(fonts/a.woff2)}</style><img src="https://cdn.example.com/z.png">`,
      [MSG.remoteMedia("https://cdn.example.com/z.png")]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <img src="assets/a.gif">`,
      [MSG.animatedImage("assets/a.gif")]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <img src="assets/a.webp">`,
      [MSG.animatedImage("assets/a.webp")]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <svg><animateTransform attributeName="transform"/></svg>`,
      [MSG.smil]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; function renderSlide(S, h) { return '<img src="../images/scene-3.png">'; }`,
      [W(MSG.editorialRasterOnly)]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; function renderSlide(S, h) { return h.fig(1, 0) + '<img class="art" src="assets/a.png">'; }`, []],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <img src="https://cdn.example.com/a.png">`,
      [MSG.remoteMedia("https://cdn.example.com/a.png")]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>.x{background:url(https://cdn.example.com/b.jpg)}</style>`,
      [MSG.remoteMedia("https://cdn.example.com/b.jpg")]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <video autoplay data-rg="2" data-vdur="500" src="assets/b.mp4"></video>`,
      [MSG.videoPlayback]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <video src="assets/b.mp4"></video>`, [MSG.videoGroup]],
    ["s1-static.html", `const SLIDE_SHOT = 1; <video src="assets/b.mp4"></video>`, [MSG.mustMotion]],
    ["s1-static.html", `const SLIDE_SHOT = 1; <img src="assets/a.png">`, [MSG.mustMotion]],
    ["s3-kinetic.html", `const SLIDE_SHOT = 3; window.__seek = 1; function renderKinetic(S, h) {}`, []],
    ["s3-kinetic.html", `const SLIDE_SHOT = 3; window.__seek = 1; function renderSlide(S, h) {}`,
      [MSG.kindTemplate("kinetic", "renderKinetic", "kinetic-type-template.html")]],
    ["s4-char.html", `const SLIDE_SHOT = 4; window.__seek = 1; function renderCharacter(S, h) {}`, []],
    ["s5-nomotion.html", `const SLIDE_SHOT = 5; function renderKinetic(S, h) {}`, [MSG.mustMotion]],
    ["s6-badkind.html", `const SLIDE_SHOT = 6; window.__seek = 1;`, [MSG.kindVocab("collage")]],
    ["s7-badact.html", `const SLIDE_SHOT = 7; window.__seek = 1; function renderCharacter(S, h) {}`, [MSG.actsVocab("moonwalk")]],
    ["s8-fewacts.html", `const SLIDE_SHOT = 8; window.__seek = 1; function renderCharacter(S, h) {}`, [MSG.actsShort(1, 3)]],
    ["s9-notreatment.html", `const SLIDE_SHOT = 9; window.__seek = 1;`, [MSG.treatmentMissing]],
    ["s10-norole.html", `const SLIDE_SHOT = 10; window.__seek = 1;`, [W(MSG.editorialRole(undefined)), W(MSG.editorialMotif)]],
    ["s11-noaction.html", `const SLIDE_SHOT = 11; window.__seek = 1;`, [MSG.photoAction]],
    ["s12-timeline.html", `const SLIDE_SHOT = 12; window.__seek = 1; function renderSlide(S, h) { return h.date(1, h.L(0)); }`, []],
    ["s12-timeline.html", `const SLIDE_SHOT = 12; window.__seek = 1; function renderSlide(S, h) { return h.rv(1, h.L(0)); }`,
      [MSG.semanticPrimitive("date-enter", "date")]],
    // The rv helper's primitive option also counts as a marker — the renderer sees the same data-primitive in the DOM
    ["s12-timeline.html", `const SLIDE_SHOT = 12; window.__seek = 1; function renderSlide(S, h) { return h.rv(1, h.L(0), { fx: "plate", primitive: "date-enter" }); }`, []],
    ["s13-principle.html", `const SLIDE_SHOT = 13; window.__seek = 1; function renderSlide(S, h) { return h.disk(1, {label:h.L(0)}); }`, []],
    ["s13-principle.html", `const SLIDE_SHOT = 13; window.__seek = 1; function renderSlide(S, h) { return h.fig(1, 0); }`, []],
    ["s13-principle.html", `const SLIDE_SHOT = 13; window.__seek = 1; function renderSlide(S, h) { return h.chamber(1, h.L(0)); }`, []],
    ["s13-principle.html", `const SLIDE_SHOT = 13; window.__seek = 1; function renderSlide(S, h) { return h.rv(1, h.L(0)); }`,
      [MSG.semanticPrimitive("shape-enter", ["disk", "fig", "chamber"])]],
    ["s14-travel.html", `const SLIDE_SHOT = 14; window.__seek = 1; function renderSlide(S, h) { return h.press(1); }`, []],
    ["s14-travel.html", `const SLIDE_SHOT = 14; window.__seek = 1; function renderSlide(S, h) { return h.shift(1, "<i></i>"); }`, []],
    ["s14-travel.html", `const SLIDE_SHOT = 14; window.__seek = 1; function renderSlide(S, h) { return h.rv(1, h.L(0)); }`,
      [MSG.semanticPrimitive("shape-travel", ["press", "shift"])]],
    ["s15-arts.html", `const SLIDE_SHOT = 15; window.__seek = 1; function renderKinetic(S, h) { return h.art(1, 0) + h.word(1, S.title, {fx:"in"}); }`, []],
    ["s15-arts.html", `const SLIDE_SHOT = 15; window.__seek = 1; function renderKinetic(S, h) { return h.word(1, S.title); }`,
      [MSG.artUnused("slides/assets/s15-stamp.png")]],
    ["s15-arts.html", `const SLIDE_SHOT = 15; window.__seek = 1; function renderKinetic(S, h) { return h.art(1, 0); }`,
      [MSG.artFile("slides/assets/s15-stamp.png")], "missing-asset"],
    ["s16-badmove.html", `const SLIDE_SHOT = 16; window.__seek = 1; function renderKinetic(S, h) { return h.art(1, 0); }`,
      [MSG.artMove("spin"), MSG.artFile("slides/assets/s16-x.png")]],
    ["s17-stem.html", `const SLIDE_SHOT = 17; window.__seek = 1; function renderSlide(S, h) { return h.stem(1); }`, []],
    ["s17-stem.html", `const SLIDE_SHOT = 17; window.__seek = 1; function renderSlide(S, h) { return h.bus(1); }`, []],
    ["s17-stem.html", `const SLIDE_SHOT = 17; window.__seek = 1; function renderSlide(S, h) { return h.ring(1); }`, []],
    ["s17-stem.html", `const SLIDE_SHOT = 17; window.__seek = 1; function renderSlide(S, h) { return h.rv(1, h.L(0)); }`,
      [MSG.semanticPrimitive("shape-draw", ["ring", "stem", "bus"])]],
    ["s18-fig.html", `const SLIDE_SHOT = 18; window.__seek = 1; function renderSlide(S, h) { return h.fig(1, 0); }`, []],
    ["s18-fig.html", `const SLIDE_SHOT = 18; window.__seek = 1; function renderSlide(S, h) { return h.disk(1); }`,
      [MSG.artUnused("slides/assets/s18-person.png")]],
    ["s19-story-act.html", `const SLIDE_SHOT = 19; window.__seek = 1; function renderCharacter(S, h) {}`, []],
    // footage — retired treatment (2026-09-05); blocked even if all clips exist and are mounted
    ["s20-footage.html", `const SLIDE_SHOT = 20; window.__seek = 1; function renderSlide(S, h) { const sh = S.visual.slide.shots; return h.footage(1, sh[0].clip) + h.mark.route(1, [[0,0],[1,1]]) + h.footage(2, sh[1].clip); }`, [MSG.treatmentRetired]],
    // Baked object — sheet, sidecar, include, h.object, zone (ink 49..629: x=97 gives 726 <= 728; x=100 overflows by 1px)
    ["s23-object.html", `const SLIDE_SHOT = 23; window.__seek = 1; <script src="assets/s23-obj.js"></script> function renderSlide(S, h) { return h.object(1, "s23-obj", { x: 97, y: 0, slot: true }); }`, []],
    ["s23-object.html", `const SLIDE_SHOT = 23; window.__seek = 1; <script src="assets/s23-obj.js"></script> function renderSlide(S, h) { return h.object(1, "s23-obj", { x: 100, y: 0, slot: true }); }`,
      [MSG.objectZone("right", 1)]],
    ["s23-object.html", `const SLIDE_SHOT = 23; window.__seek = 1; <script src="assets/s23-obj.js"></script> function renderSlide(S, h) { return h.object(1, "s23-obj", { x: 40, y: 700 }); }`,
      [MSG.objectZone("bottom", 61)]],
    // slot:false is the same as omitting slot — must not skip vertical bounds check (caught in review)
    ["s23-object.html", `const SLIDE_SHOT = 23; window.__seek = 1; <script src="assets/s23-obj.js"></script> function renderSlide(S, h) { return h.object(1, "s23-obj", { x: 40, y: 700, slot: false }); }`,
      [MSG.objectZone("bottom", 61)]],
    ["s23-object.html", `const SLIDE_SHOT = 23; window.__seek = 1; function renderSlide(S, h) { return h.object(1, "s23-obj", { x: 97, y: 0, slot: true }); }`,
      [MSG.objectInclude("assets/s23-obj.js")]],
    ["s23-object.html", `const SLIDE_SHOT = 23; window.__seek = 1; <script src="assets/s23-obj.js"></script> function renderSlide(S, h) { return h.count(1, 3); }`,
      [MSG.objectUnused]],
    ["s23-object.html", `const SLIDE_SHOT = 23; window.__seek = 1; <script src="assets/s23-obj.js"></script> function renderSlide(S, h) { return h.object(1, "disc", { x: 97, y: 0 }); }`,
      [MSG.objectId("disc", "s23-obj")]],
    ["s23-object.html", `const SLIDE_SHOT = 23; window.__seek = 1; function renderSlide(S, h) { return h.object(1, "s23-obj", { x: 97, y: 0 }); }`,
      [MSG.objectMissing("slides/assets/s23-obj.png"), MSG.objectSidecar("slides/assets/s23-obj.js")], "missing-asset"],
    // Blender-baked object — recipe follows the mesh contract, and the sidecar must prove the sheet came from that bake
    ["s24-blender.html", BLENDER_SLIDE, []],
    ["s24-blender.html", BLENDER_SLIDE, ["object sidecar was not written by bake-blender.py; rebake the sheet"], "sidecar-renderer"],
    ["s24-blender.html", BLENDER_SLIDE, ["mesh recipe changed after the bake; rebake the sheet"], "sidecar-sha"],
    ["s24-blender.html", BLENDER_SLIDE, ["object sidecar samples differs from scenes.js; rebake the sheet"], "sidecar-samples"],
    ["s24-blender.html", BLENDER_SLIDE, ["object sidecar has 1 frame groups for 2 narration segments; rebake with --segs"], "sidecar-groups"],
    // Material — html.studio rules in the template head pass; authored region and other head rules warn
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>html.studio .band{box-shadow:0 2px 0 #000} html.studio .stage{text-shadow:0 1px 0 #000} html.studio .marks .mk{filter:drop-shadow(0 1px 1px #000)}</style> function renderSlide(S, h) { return h.count(1, 3); }`, []],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>html.studio .band{box-shadow:0 2px 0 #000} .card{box-shadow:0 8px 20px #000}</style> function renderSlide(S, h) { return h.count(1, 3); }`, [W(MSG.generatedStyle)]],
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; function renderSlide(S, h) { return '<style>.n{text-shadow:0 4px 8px #000}</style>' + h.count(1, 3); }`, [W(MSG.generatedStyle)]],
    // Mixing html.studio into a selector list does not exempt the other selectors (caught in review)
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>.card, html.studio .band{box-shadow:0 24px 60px rgba(0,0,0,.5)}</style> function renderSlide(S, h) { return h.count(1, 3); }`, [W(MSG.generatedStyle)]],
    // slide-quality.js ADVISORY — editorial without quality plan, or change count mismatch, emits warnings
    ["s21-hold.html", `const SLIDE_SHOT = 21; window.__seek = 1; function renderSlide(S, h) { return h.count(1, 3); }`,
      [W("editorial slide requires quality: object-state-v1 and a subject change plan")], "no-quality"],
    ["s22-hold.html", `const SLIDE_SHOT = 22; window.__seek = 1; function renderSlide(S, h) { return h.count(1, 3); }`,
      [W("slide.subject.changes needs one before/after change per narration segment")], "fewer-changes"],
    // Other classes before .studio (like html.wide.studio) still count as studio rules
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>html.wide.studio .band{box-shadow:0 2px 0 #000}</style> function renderSlide(S, h) { return h.count(1, 3); }`, []],
    // A studio rule at the start of <style> is exempt — preceding doctype/head never attaches to its selector
    ["s2-motion.html", `<!doctype html><html><head><meta charset="utf-8"><style>html.studio .band{box-shadow:0 2px 0 #000}</style> const SLIDE_SHOT = 2; window.__seek = 1; function renderSlide(S, h) { return h.count(1, 3); }`, []],
    // CSS comments before a rule are not part of the selector
    ["s2-motion.html", `const SLIDE_SHOT = 2; window.__seek = 1; <style>/* material */ html.studio .band{box-shadow:0 2px 0 #000}</style> function renderSlide(S, h) { return h.count(1, 3); }`, []],
  ];
  let failed = 0;
  const realErr = console.error, realLog = console.log;
  const wipeSlides = () => {
    for (const f of fs.readdirSync(slides)) fs.rmSync(path.join(slides, f), { recursive: true, force: true });
  };
  for (const [name, body, expect, flag] of cases) {
    wipeSlides();
    const need = { "s15-arts.html": ["assets/s15-stamp.png"], "s18-fig.html": ["assets/s18-person.png"],
      "s20-footage.html": ["footage/s20-g1.mp4", "footage/s20-g2.mp4"],
      "s23-object.html": ["assets/s23-obj.png", "assets/s23-obj.js"],
      "s24-blender.html": ["assets/s24-cart.png", "assets/s24-cart.js", "assets/s24-cart.json"] }[name] || [];
    if (flag !== "missing-asset") for (const f of need) {
      fs.mkdirSync(path.dirname(path.join(slides, f)), { recursive: true });
      let body;
      if (f === 'assets/s24-cart.json') {
        body = flag === 'sidecar-sha' ? BLENDER_RECIPE.replace('"fov":35', '"fov":36') : BLENDER_RECIPE;
      } else if (f === 'assets/s24-cart.js') {
        body = blenderSidecar(flag === 'sidecar-renderer' ? { renderer: 'sheet' }
          : flag === 'sidecar-samples' ? { samples: 32 }
          : flag === 'sidecar-groups' ? { ranges: { "1": [0, 10] }, n: 11 } : {});
      } else body = f.endsWith(".js") ? SIDECAR : (f === 'assets/s23-obj.png' || f === 'assets/s24-cart.png') ? objectPNG : "x";
      fs.writeFileSync(path.join(slides, f), body);
    }
    fs.writeFileSync(path.join(slides, name), body);
    // ADVISORY fixture — check against a copy of scenes.js with its quality plan removed or emptied
    const scenesBody = fs.readFileSync(path.join(tmp, "scenes.js"), "utf8");
    if (flag === "no-quality" || flag === "fewer-changes") {
      const no = parseInt(name.match(/^s(\d+)-/)[1], 10);
      fs.writeFileSync(path.join(tmp, "scenes.js"), scenesBody + `
        { const sl = window.SCENES[${no - 1}].visual.slide;
          ${flag === "no-quality" ? "delete sl.quality; delete sl.subject;" : "sl.subject.changes = [];"} }`);
    }
    const got = [];
    console.error = m => got.push(String(m)); console.log = () => {};
    const code = checkDir(tmp, [name]);
    console.error = realErr; console.log = realLog;
    if (flag === "no-quality" || flag === "fewer-changes") fs.writeFileSync(path.join(tmp, "scenes.js"), scenesBody);
    // Plain strings are ✗ errors (exit 1); W(...) are ⚠ warnings (exit 0) — assert severity too
    const line = e => typeof e === "object" ? `⚠ ${name}: ${e.warn}` : `✗ ${name}: ${e}`;
    const wantCode = expect.some(e => typeof e === "string") ? 1 : 0;
    const ok = expect.length === got.length && expect.every((e, i) => got[i] === line(e)) && code === wantCode;
    if (!ok) { failed++; realErr(`✗ selftest ${name} — expected ${JSON.stringify(expect.map(line))} (exit ${wantCode}) got ${JSON.stringify(got)} (exit ${code})`); }
  }
  wipeSlides();
  const missing = [];
  console.error = m => missing.push(String(m)); console.log = () => {};
  const missingCode = checkDir(tmp, [], { requireAll: true });
  console.error = realErr; console.log = realLog;
  if (missingCode !== 1 || !missing.some(m => m.includes(MSG.missingFile("slides/s12-timeline.html")))) {
    failed++; realErr(`✗ selftest --require-all — missing registered files did not fail`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  realLog(failed ? `✗ selftest: ${failed}/${cases.length} failed` : `✓ selftest: ${cases.length}/${cases.length}`);
  return failed ? 1 : 0;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args[0] === "--selftest") process.exit(selftest());
  const dir = args[0];
  if (!dir) { console.error("usage: check-slide.js <storyboard-dir> [files...] [--require-all] | --selftest"); process.exit(2); }
  const requireAll = args.includes("--require-all");
  process.exit(checkDir(dir, args.slice(1).filter(a => a !== "--require-all"), { requireAll }));
}
