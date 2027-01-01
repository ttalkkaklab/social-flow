#!/usr/bin/env node
/**
 * Assemble a bgPrompt from shot.size · shot.angle · shot.space (+ scene · mood · exclusions).
 *
 * Image models do not infer camera position or object-centric left/right from prose
 * (GenSpace 2025: ~60% on simple views, ~21% on allocentric). This script writes the
 * visible result — what is where in the frame, which way it faces — in the order the
 * still actually gets drawn. storyboard §5 calls it and stores the whole stdout as
 * `visual.bgPrompt`; produce reruns it when the shot, spoken meaning or grounding
 * changes (an unchanged regeneration resends the stored string). Motion prompts for
 * image→video do not go through here — the still already locked the space, and
 * re-describing it makes the engine redesign the scene.
 *
 *   node assemble-bg-prompt.js --size mcu --angle eye \
 *     --layout "person on the left third, door on the right" \
 *     --facing "person faces camera-right, three-quarter view" \
 *     --scene "a Korean woman at a kitchen counter" \
 *     --mood "warm tungsten, late afternoon" \
 *     --exclude "no text, no logos, no signage, face not visible"
 *
 *   node assemble-bg-prompt.js --from ./scenes.js --shot 1 \
 *     --scene "…" --mood "…" --exclude "…"
 *       # --shot <n> counts from 1 — the same number as the strip's "Shot n", script.md
 *       # and scene-<n>.png. (--index <i> is the raw array position, from 0.)
 *
 *       # With --from, the episode style (PRODUCTION.style, or the shot's user-approved
 *       # shot.style) is written into the prompt after the space sentence. A hand-assembled
 *       # still names it with --preset <name>; check-scenes.js refuses a still without it.
 *
 *   node assemble-bg-prompt.js --from ./scenes.js --shot 4 --space-only
 *       # only the "From the camera: …" sentence — for a quote speech clip, whose
 *       # size and framing come from the produce quote contract, not from here
 *
 *   node assemble-bg-prompt.js --clip --from ./scenes.js --shot 3 --engine seedance \
 *     --motion "steam curling off the cup, hair swaying gently" \
 *     --locks "the three lines on the notepad stay identical in every frame"
 *       # clip mode — the full generated-video prompt, assembled from the shot's
 *       # visual.camera four slots (framing, then speed movement, then ending on end —
 *       # the produce §3 recipe) + subject motion + positive locks + the visual.audio
 *       # sentence. Use this helper for a production request (scenes-schema §Video prompts);
 *       # produce sends it verbatim. --engine picks the machine checks: seedance blocks
 *       # timecodes (2.0 responds to shot numbers only) and digit seconds;
 *       # seedance-2.5 takes integer-second forms ("0-3 seconds", "[1s-4s]").
 *       # State changes are written in words on every route: "in under half a second".
 *       # Negative directives are blocked except the Audio: sentence ("no music, no
 *       # speech" is the established wording) and, on seedance routes, the vendor's
 *       # artifact classes (subtitles·text·logo·watermark·bgm — 2.0 guide templates
 *       # them). A seedance route takes two more rules:
 *       # **the body carries no Korean** (English only; Korean lives inside the
 *       # quotes of a dialogue line) and
 *       # **--locks is required** — the image lane closes with a consistency lock, which
 *       # is also the only place an exclusion can go on an engine with no negativePrompt
 *       # argument. --with-space prepends the From-the-camera sentence
 *       # (quote clips, which have no still behind them); --scene carries the subject
 *       # description (quote clips only — a motion background must not re-describe the
 *       # scene its PNG already drew). Slot overrides: --movement --speed --framing --end.
 *
 *   node assemble-bg-prompt.js --from ./scenes.js --shot 3 --no-person --scene "…"
 *       # a still with nobody in it — the size words describe the subject, not a body
 *
 *   node assemble-bg-prompt.js --check "left view of a car"   # exit 1 on banned language
 *   node assemble-bg-prompt.js --selftest
 *
 * Order of the output: size words · angle words · "From the camera: layout. facing.
 * line. light." · scene · mood · exclusions · tail ("the picture fills the frame from
 * the top edge to the bottom edge, even brightness top to bottom" unless --tail "").
 * Owner 2026-08-25: never ask for a letterbox / lower-third fade / top-bottom gradient.
 * The image tools (gpt_image_text2img, image_local_generate) have
 * no exclusion argument, so --exclude goes into the body as the short noun list the
 * profile requires.
 *
 * stdout is the assembled prompt (or OK on --check). Banned language anywhere in the
 * assembled prompt — the space slots, --scene, --mood, --exclude — prints to stderr and
 * exits 1. Directing-grammar §3.5 is the source of truth for the words. The same three
 * patterns live in storyboard-html-template.html (bannedSpaceHits) — --selftest fails if
 * the two copies drift.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { evaluateWindowScript } = require('../../_shared/scenes-vm.js');
const sourceContext = require('./source-context.js');

const SIZE_WORDS = {
  ...require('./film-techniques.js').SIZE_WORDS,
  ws: require('./film-techniques.js').SIZE_WORDS.ls,
  // Composition labels carry no crop of their own (film-techniques.js VALUES.size); each phrase says
  // what is in frame, in positive words, so the size icon still reaches the picture.
  insert: "insert, the object fills the frame",
  two: "two-shot, both people in frame",
  three: "three-shot, all three people in frame",
  ots: "over-the-shoulder shot, the near shoulder and the back of the head soft in the foreground, the far face toward the camera",
  pov: "point-of-view shot from the character eye height, showing what the character sees",
  back: "seen from behind, the back of the head and shoulders toward the camera",
  cutaway: "cutaway, a separate view away from the main action",
  reaction: "reaction close-up, the face of the one who reacts"
};

const {SIZE_WORDS_OBJECT, ANGLE_WORDS, anglePhrase, rollWords} = require('./scene-direction.js');

// Camera-inference ("left view of X"), allocentric ("from the car's right", "to her
// left"), and metric distances (digits or number words + m/metres). "from the camera",
// "from the camera's right", "facing left of frame", "camera-left", "seen from
// behind/above" are fine; so is a pronoun + back/front as a body part ("on his back").
// storyboard-html-template.html carries the same three regexes in bannedSpaceHits —
// keep them identical (the selftest checks).
const BANNED = [
  { re: /\b(?:left|right|front|back|rear) view of\b/i,
    why: "camera-inference — write the visible result (\"facing left of frame\"), not the camera's seat" },
  { re: /\b(?:from|to|on|at) (?:the |a |an )?(?:(?!(?:camera|viewer|frame|picture)(?:'s|’s))[\w-]+(?:'s|’s) (?:own )?(?:left|right|front|back|rear)|(?:his|her|its|their) (?:own )?(?:left|right))\b/i,
    why: "allocentric — models default to the camera's left/right and invert the object's" },
  { re: /\b(?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|half a|a few|several)\s*(?:m|meters?|metres?)\b/i,
    why: "metric distance — models ignore the number; put distance in shot.size, not metres" }
];

// ── Clip mode — the generated-video prompt checks ──
// Negative directives in the body draw the noun instead (measured 4 of 4 on images) —
// on Seedance an exclusion becomes a re-description plus positive locks. The Audio: sentence is exempt:
// "no music, no speech" is a state description, the established wording (scenes-schema
// §clip audio). Edit directives about cutting keep whichever negation word carries them.
// storyboard-html-template.html carries NEG_RE/NEG_OK verbatim (negHits) — the selftest
// checks the two copies match.
// The previz binding sentences are the vendor's own clay-model template (Seedance 2.5 prompt
// guide): the reference video supplies camera and motion, not its look or shot structure.
const NEG_OK = /^(cut|cuts|camera cuts|timecode|timecodes|timecode splits|reference its visual|reference the visual|change the shot|add new shots|alter the subject)\b/;
const NEG_RE = /\b(no|not|avoid|avoids|never|don't|dont|doesn't|won't)\b[ \t]*([a-z' \t-]{0,24})/gi;
// On a seedance route the vendor's own 2.0 guide templates directive negatives for the
// artifact classes only — subtitles, on-frame text, logos, watermarks (2.5 adds audio/BGM).
// Everything else stays positive re-description.
const ARTIFACT_OK = /(subtitle|caption|text|logo|watermark|bgm)/;
function negDirectiveHits(text, engine) {
  if (!text) return [];
  const out = [];
  const seedance = typeof engine === "string" && engine.indexOf("seedance") === 0;
  let m;
  NEG_RE.lastIndex = 0;
  while ((m = NEG_RE.exec(text)) !== null) {
    const tail = (m[2] || "").trim().toLowerCase();
    if (NEG_OK.test(tail.replace(/[^a-z ].*$/, "").trim())) continue;
    if (seedance && ARTIFACT_OK.test(tail)) continue;
    out.push((m[1] + " " + tail).trim());
    if (out.length >= 3) break;
  }
  return out;
}
// Timecodes and digit seconds. Seedance 2.0 self-reports unstable precision timing, so a
// Seedance-routed prompt takes neither (in-clip state changes are written in words:
// "in under half a second").
// Bracketed spans and zero-led clock times only — "9:16" is a ratio, not a timecode.
const TIMESTAMP_RE = /\[\d{1,2}:\d{2}(?:\s*[-–~]\s*\d{1,2}:\d{2})?\]|\b0\d?:\d{2}\b/;
const DIGIT_SECONDS_RE = /\b(\d{1,3})(?:\.\d+)?\s*(s|secs?|seconds?)\b/gi;
function timingHits(text, engine) {
  const hits = [];
  if (!text) return hits;
  if (TIMESTAMP_RE.test(text))
    hits.push("clock timecode — 2.0 responds to shot numbers, not timestamps; order beats by description and cut in the edit (on seedance-2.5 write integer-second forms)");
  if (engine === "seedance-2.5") return hits;   // 2.5 officially takes integer-second timestamps ("0-3 seconds", "[1s-4s]", "at the 2-second mark")
  let m;
  DIGIT_SECONDS_RE.lastIndex = 0;
  while ((m = DIGIT_SECONDS_RE.exec(text)) !== null) {
    // A bare "s" on a number over 19 is a decade ("80s film look"), not a length.
    if (m[2].toLowerCase() === "s" && Number(m[1]) > 19) continue;
    hits.push("digit seconds (\"" + m[0] + "\") — length lives in `duration`; an in-clip state change is written in words (\"in under half a second\")");
    break;
  }
  return hits;
}

// ── Prompt language (every engine) and the Seedance consistency lock ──
// Language: every video prompt is English (2026-10-31); Korean belongs only **inside the quotes
// of a dialogue line**. So Hangul outside quotes fails a seedance route here, and
// seedance-client.ts refuses the same call at the boundary.
const QUOTED_RE = /"[^"]*"|“[^”]*”|「[^」]*」/g;
const HANGUL_RE = /[가-힣]+(?:[ \t]+[가-힣]+)*/;
function isSeedance(engine) { return typeof engine === "string" && engine.indexOf("seedance") === 0; }
function hangulHits(text, engine) {
  if (!text) return [];   // every engine: video prompts are English
  const m = String(text).replace(QUOTED_RE, " ").match(HANGUL_RE);
  return m ? [m[0]] : [];
}
// Consistency lock: every seedance route in this pipeline is the image lane, and the vendor's
// pattern there is identity words + motion + a brief camera line + **a consistency lock** —
// the sentence that says what holds in every frame (video-model-selection §positive locks).
// It is also where an exclusion goes on this engine, since Seedance has no negativePrompt
// argument. The words are the holding verbs our own lock examples and the vendor's use.
const LOCK_RE = /\b(stays?|remains?|keeps?|holds?|unchanged|identical|consistent)\b/i;
function lockMissing(text, engine) {
  return isSeedance(engine) && !LOCK_RE.test(String(text || ""));
}

function clipAssemble(opts) {
  const original = opts.camera || {}, view = require('./shot-view.js').checked(original.view);
  const cam = view ? {...original, framing:require('./shot-view.js').instructions(view)} : original;
  // The produce §3 recipe: framing, then speed movement, then ending on end. A static
  // camera has no speed to state — "static camera" is the whole move, so that slot may stay empty.
  const isStatic = /^(static|fixed|locked)/i.test((cam.movement || "").trim());
  const missing = ["movement", "speed", "framing", "end"].filter(k => !(cam[k] && String(cam[k]).trim()) && !(k === "speed" && isStatic));
  const scene = (opts.scene || "").trim();
  const motion = (opts.motion || "").trim();
  const locks = (opts.locks || "").trim();
  const audio = (opts.audio || "").trim();
  const dot = s => s.replace(/[.!?\s]*$/, "") + ".";

  const parts = [];
  const catalogue = require('./film-techniques.js');
  const selected = (opts.techniques || []).filter(t => {
    const e = catalogue.byId[t.id];
    if (view && (e?.category === 'framing' || e?.fields.viewpoint)) return false;
    if (opts.angle && e?.fields.angle && e.fields.angle !== opts.angle) return false;
    return true;
  });
  const techniqueInstructions = catalogue.instructions({shot:{techniques:selected}});
  if (techniqueInstructions) parts.push(techniqueInstructions);
  const hasAngleTech = selected.some(t => catalogue.byId[t.id]?.fields?.angle && catalogue.byId[t.id].fields.angle === opts.angle);
  const orientWords = hasAngleTech ? rollWords(cam.rollDeg) : anglePhrase(opts.angle, cam.rollDeg);
  if (orientWords && !(opts.angle === 'eye' && cam.rollDeg === undefined) && !techniqueInstructions.toLowerCase().includes(orientWords.toLowerCase()))
    parts.push(dot(orientWords.charAt(0).toUpperCase() + orientWords.slice(1)));
  const space = opts.withSpace && !view ? spaceSentence(opts) : "";
  if (space) parts.push(space);
  if (opts.propPrompt) parts.push(opts.propPrompt);
  if (scene) parts.push(dot(scene));
  const move = isStatic ? "static camera" : ((cam.speed || "").trim() + " " + (cam.movement || "").trim()).trim();
  const span = [(cam.framing || "").trim(), cam.cue ? "on " + cam.cue + ", " + move : move,
                !isStatic && cam.path, cam.end ? "ending on " + String(cam.end).trim() : ""]
    .filter(Boolean).join(", ");
  if (span) parts.push(dot(span));
  const cameraInvariant = require('../../_shared/scene-acting.js').cameraLock(cam);
  if (cameraInvariant) parts.push(dot(cameraInvariant));
  const viewLock = view ? require('./shot-view.js').viewpointLock(view, { moving: !isStatic && cam.amplitude !== 'micro' }) : "";
  if (viewLock) parts.push(dot(viewLock));
  if (motion) parts.push(dot(motion));
  if (locks) parts.push(dot(locks));
  if (audio) parts.push(dot(/^audio\s*:/i.test(audio) ? audio : "Audio: " + audio));

  const prompt = parts.join(" ").replace(/\s+/g, " ").replace(/\s+\./g, ".").trim();
  // The Audio: sentence is exempt from the negative-directive check — split it off.
  const audioAt = prompt.search(/Audio\s*:/i);
  const body = audioAt >= 0 ? prompt.slice(0, audioAt) : prompt;
  return {
    prompt,
    hits: bannedHits(prompt),
    negHits: negDirectiveHits(body, opts.engine),
    timeHits: timingHits(body, opts.engine),
    hanHits: hangulHits(prompt, opts.engine),
    lockMissing: lockMissing(prompt, opts.engine),
    missing
  };
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json" || a === "--selftest" || a === "--help" || a === "--space-only" || a === "--no-person" ||
        a === "--clip" || a === "--with-space") { out[a.slice(2)] = true; continue; }
    if (a.startsWith("--") && i + 1 < argv.length && !argv[i + 1].startsWith("--")) {
      out[a.slice(2)] = argv[++i];
      continue;
    }
    if (a.startsWith("--")) { out[a.slice(2)] = true; continue; }
    out._.push(a);
  }
  return out;
}

function bannedHits(text) {
  if (!text) return [];
  text = sourceContext.withoutContext(text);
  const hits = [];
  for (const b of BANNED) {
    const m = text.match(b.re);
    if (m) hits.push({ match: m[0], why: b.why });
  }
  return hits;
}

function spaceSentence(opts) {
  const layout = (opts.layout || "").trim();
  const facing = (opts.facing || "").trim();
  const line = (opts.line || "").trim();
  const light = (opts.light || "").trim();
  const bits = [];
  const contract = require("./structure-contract.js");
  const eye = contract.eyelineText(opts.eyeline);
  if (layout) bits.push(layout.replace(/^from the camera[,:]\s*/i, ""));
  if (facing) bits.push(facing);
  if (eye && opts.eyeline.mode !== "none") bits.push(eye);
  const framing = contract.framingText(opts.framing, { eyeline: opts.eyeline, subject: opts.camera?.view?.subjectId });
  if (framing) bits.push(framing);
  else {
    const composition = contract.compositionText(opts.composition);
    if (composition) bits.push(composition);
  }
  const errors = opts.depth ? contract.validateDepth(opts.depth) : [];
  if (errors.length) throw new Error('shot_depth_invalid: '+errors.join('. '));
  const depth = contract.depthText(opts.depth);
  if (depth) bits.push(depth);
  if (line) bits.push("keep " + line + " true in this frame");
  if (light) bits.push(light);
  else if (opts.lighting) {
    const compiledLight = contract.lightingText(opts.lighting, { phase: opts.frame === 'end' ? 'after' : 'before' });
    if (compiledLight) bits.push(compiledLight);
  }
  return bits.length ? "From the camera: " + bits.join(". ") + "." : "";
}

function frameSizeWords(size, camera, noPerson, cutRole, framing) {
  const view = camera?.view;
  const kind = require('./shot-view.js').subjectKind(view, size, noPerson, cutRole);
  if (kind === 'person' && (view ? view.mode === 'rear' : camera?.rear)) {
    if (size === 'cu') return 'close-up, the back of the head and the top of the shoulders, crown lightly cropped';
    if (size === 'choker') return 'big close-up, the back of the head fills the frame';
  }
  const ladder = kind === 'person' ? SIZE_WORDS : SIZE_WORDS_OBJECT;
  let words = ladder[size] || SIZE_WORDS[size] || size || '';
  const headroom = framing?.mode !== 'none' ? framing?.headroom : undefined;
  const customEyeHeight = framing?.mode !== 'none' && typeof framing?.eyeHeight === 'number' && Math.abs(framing.eyeHeight - 1 / 3) > 0.1;
  if (size === 'mcu' && ((headroom && !['natural', 'na'].includes(headroom)) || customEyeHeight)) {
    words = words.replace(/,\s*eyes near the upper third/i, '');
  }
  return words;
}

// Keep the MCP frame path and the CLI on the same camera/composition inputs.
function frameOptions(scene, frame = 'start') {
  const sh = scene.shot || {}, visual = scene.visual || {}, camera = visual.camera || {}, sp = sh.space || {};
  const view = require('./shot-view.js').checked(camera.view);
  const end = frame === 'end', moving = camera.movement && !/^(static|fixed|locked)/i.test(String(camera.movement).trim());
  const endpoint = end && !!(camera.end || moving);
  const rack = require('./film-techniques.js').selected(scene).find(t => t.entry?.fields.focus === 'rack');
  const guide = visual.guideFrames?.find(g=>end ? g.cameraAnchor==='end' : g.cameraAnchor==='start' || g.triggers?.includes('opening'));
  const focus = guide?.imageDirection?.focus;
  const depth = focus ? require('./structure-contract.js').guideDepth(sh.depth?.mode,focus,rack)
    : rack && (end ? rack.to : rack.from)
    ? { mode: 'shallow', reads: 1, focus: end ? rack.to : rack.from }
    : sh.depth;
  const scope = require('./scene-direction.js');
  const framing = scope.framing(scene);
  return { frame, noPerson:require('./shot-view.js').withoutPeople(scene), cutRole:framing.cutRole, framingTerms:endpoint ? [] : scope.framingTerms(scene), omitFraming: endpoint, size: endpoint ? undefined : framing.size, angle: endpoint ? undefined : framing.angle,
    techniques: focus && rack ? sh.techniques.filter(t=>t.id!==rack.id) : sh.techniques, depth, camera, stillCamera: sh.render?.mode === 'still_camera' ? sh.render.camera : null,
    framing: sh.framing, lighting: sh.lighting,
    ownLight: Boolean(sh.light || (sh.lighting && sh.lighting.mode !== 'inherit_scene')),
    ...(end ? { endState: scope.closingState(scene) } : { layout: sp.layout, facing: sp.facing, line: sp.line, light: sh.light || sh.lighting ? undefined : sp.light,
      // A staged frame already places everyone. Words for a second placement would contradict Image 1.
      composition: visual.stagingPreview ? undefined : sh.composition, eyeline: sh.eyeline }),
    // A view replaces camera crop/orientation, never actor placement, framing balance or negative space.
    ...(view ? {
      facing: end ? undefined : String(sp.facing || '').split(/(?<=[.!?;])\s+/)
        .filter(clause => !/^(?:faces?|facing|view(?:ed)? from|seen from) (?:the )?(?:camera|front|back|behind)[.!;]?$/i.test(clause.trim())).join(' ') } : {}) };
}

// The image sees one instant of a continuous move. Keep the route, later subject
// and emotional explanation in the camera review.
function imageOptions(card, mark, focus, lensMm) {
  const start = !mark || mark.cameraAnchor === 'start' || mark.triggers?.includes('opening');
  const end = mark?.cameraAnchor === 'end';
  const options = start ? frameOptions(card) : {omitFraming:true, camera:{}};
  const row = mark || card.visual?.guideFrames?.find(g=>g.triggers?.includes('opening') || g.cameraAnchor==='start');
  focus ??= row?.imageDirection?.focus;
  const plan = require('./scene-direction.js').plannedCamera(undefined,card);
  const camera = {...options.camera};
  if (lensMm) camera.lensMm = lensMm;
  if (start && plan) {
    camera.movement = plan.value;
    camera.speed = plan.route?.amplitude==='micro' ? 'very slight' : plan.speed;
    delete camera.target;
  }
  const rack = require('./film-techniques.js').selected(card).find(t=>t.entry?.fields.focus==='rack');
  if (rack) {
    options.techniques = options.techniques?.filter(t=>t.id!==rack.id);
    if (end && rack.to) focus ??= rack.to;
  }
  if (focus) options.depth = require('./structure-contract.js').guideDepth(card.shot?.depth?.mode, focus,rack);
  if (options.depth) {
    const {reason, ...depth} = options.depth;
    options.depth = depth;
  }
  const framing = row?.framing;
  const crop = framing && [framing.subjectId, framing.position, framing.size].filter(Boolean).join(' ');
  const bounds = !start && end && card.shot?.landing?.crop;
  const terms = [...(options.framingTerms || [])];
  if (crop) terms.push('Frame at this instant: '+crop);
  if (bounds) terms.push('Landing crop: '+bounds);
  return {...options,camera,framingTerms:terms};
}

function cameraSourceInstructions(opts) {
  const cam = opts.camera || {}, end = opts.frame === 'end', parts = [];
  const view = require('./shot-view.js').checked(cam.view);
  if (view && !opts.omitFraming) parts.push(require('./shot-view.js').instructions(view, opts.omitViewAnchor ? { omitOts: true, omitPerspective: true } : {}));
  if (end && cam.end) parts.push('Closing composition: ' + cam.end + '. This closing view takes priority over the opening crop and viewpoint.');
  else if (!end && !view && cam.framing) parts.push('Opening composition: ' + cam.framing + '.');
  if (end && opts.endState) parts.push('Closing story state: ' + String(opts.endState).replace(/[.!?]+$/, '') + '.');
  if (!view && !(end && cam.end)) {
    if (cam.rear) parts.push('View the subject from behind.');
    if (cam.pov) parts.push('Point of view: ' + (typeof cam.pov === 'string' ? cam.pov : 'the named character') + '.');
  }
  const still = opts.stillCamera;
  if (still?.effect) {
    const guides = {
      pan: 'Include both the opening and closing regions in one continuous source canvas, with horizontal room for the crop window to travel.',
      tilt: 'Include both the lower and upper endpoint regions in one continuous source canvas, with vertical room for the crop window to travel.',
      push: 'Leave crop margin around the target so the playback window can tighten toward it.',
      approach: 'Leave crop margin around the target so the playback window can approach it.',
      pull: 'Include the wider surroundings that the playback window reveals as it pulls out.',
      'focus-in': 'Keep the final focus target detailed and readable in the source; playback applies the focus effect.',
      'rack-focus': 'Keep both focus regions detailed and readable in the source; playback applies the change of focus.',
      reveal: 'Include the concealed area and foreground boundary needed for the reveal.',
      parallax: 'Separate foreground, subject and background clearly for the planned parallax layers.',
      hold: 'Compose the final held view with no extra travel margin.'
    };
    parts.push('Source canvas for the ' + still.effect + ' still-camera effect: ' + (guides[still.effect] || 'preserve the planned crop regions.') +
      (still.target ? ' Effect target: ' + still.target + '.' : ''));
    return parts.join(' ');
  }
  const movement = String(cam.movement || '').trim().toLowerCase();
  if (!movement) return parts.join(' ');
  const fixed = /^(static|fixed|locked)/.test(movement);
  if (fixed) parts.push(end ? 'Keep camera position, angle and focal length fixed between the opening and closing images.'
    : 'This opening image establishes the camera position, angle and focal length for the shot.');
  else {
    parts.push('This is the ' + (end ? 'settled closing' : 'opening') + ' still for a ' + [cam.speed, movement].filter(Boolean).join(' ') +
      (cam.target ? ', with movement target ' + cam.target : '') + '; show one instant, with no motion trail or montage.');
    if (end) parts.push('Use the camera landing after that move; preserve world geometry and identity as perspective or crop changes.');
    else if (/pan|tilt/.test(movement)) parts.push('Frame the starting target and retain scene detail in the direction of travel for the later reveal.');
    else if (/dolly out|pull.?back|backward and upward/.test(movement)) parts.push('Begin near the subject, with coherent surrounding geometry for the wider closing view.');
    else if (/dolly zoom/.test(movement)) parts.push('Keep the subject at the planned screen size, with distinct foreground and background depth for the later perspective change.');
    else if (/dolly|zoom in/.test(movement)) parts.push('Begin at the opening crop with margin for the closer landing and readable foreground/background depth.');
    else if (/arc|truck|tracking/.test(movement)) parts.push('Keep foreground, subject and background spatially distinct, with clear travel room along the planned path.');
    if (!view && !end && /tracking from behind/.test(movement)) parts.push('Show the subject from behind at the start of the following path.');
    if (!view && !end && /backward in front|body-mounted/.test(movement)) parts.push('Show the subject facing the camera in the opening frame.');
    if (!view && !end && /truck parallel/.test(movement)) parts.push('Show the subject from the side with travel room alongside it.');
    if (!end && /crane up/.test(movement)) parts.push('Begin at the lower view, preserving the upper space the rising camera will reveal.');
  }
  return parts.join(' ');
}

function assemble(opts) {
  const size = opts.size || "";
  const angle = opts.angle || "eye";
  const scene = (opts.scene || "").trim();
  const mood = (opts.mood || "").trim();
  const exclude = (opts.exclude || "").trim();
  const tail = (opts.tail === undefined ? "the picture fills the frame from the top edge to the bottom edge" : opts.tail).trim();

  const view = require('./shot-view.js').checked(opts.camera?.view);
  const sizeWords = frameSizeWords(size, opts.camera, opts.noPerson, opts.cutRole, opts.framing || opts.composition);
  const rollDeg = opts.camera?.rollDeg;
  const angleWords = anglePhrase(angle, rollDeg) || ANGLE_WORDS[angle] || angle || ANGLE_WORDS.eye;
  const unknown = [];
  if (!opts.omitFraming) {
    const conflicts = require('./shot-view.js').framingConflicts(size, view || { crop: opts.camera?.framing }, scene, opts.noPerson);
    if (conflicts.length) throw new Error('shot_framing_conflict: ' + conflicts.join('; ') + ' — set size and view.crop together, and keep scene prose about the opening action');
  }
  if (size && !SIZE_WORDS[size]) unknown.push("size \"" + size + "\"");
  if (angle && !ANGLE_WORDS[angle]) unknown.push("angle \"" + angle + "\"");

  const space = spaceSentence(opts);
  const parts = [];
  if (!opts.omitFraming) {
    if (sizeWords) parts.push(sizeWords + ", " + angleWords + ".");
    else parts.push(angleWords + ".");
  }
  const techniques = require('./film-techniques.js');
  const selected = (opts.techniques || []).filter(t => {
    const e = techniques.byId[t.id];
    return !((size || view) && e?.category === 'framing') &&
      !(view && e?.fields.viewpoint) &&
      !(opts.angle && e?.fields.angle && e.fields.angle !== opts.angle);
  });
  parts.push(...(opts.framingTerms || []).map(term => term + '.'));
  const optics = require('./scene-direction.js').opticsWords(opts.camera);
  if (optics) parts.push(optics + '.');
  const sourceTechnique = techniques.sourceInstructions({shot:{techniques:selected}}, opts.frame, opts.omitFraming);
  if (sourceTechnique) parts.push(sourceTechnique);
  if (space) parts.push(space);
  const cameraWords = cameraSourceInstructions(opts);
  if (cameraWords) parts.push(cameraWords);
  if (opts.propPrompt) parts.push(opts.propPrompt);
  parts.push(...styleSentences(opts.style, { omitDefaultLighting: Boolean(opts.ownLight || opts.light || opts.lighting) }));
  if (scene) parts.push(scene.replace(/[.!?\s]*$/, "") + ".");
  if (mood) parts.push(mood.replace(/[.!?\s]*$/, "") + ".");
  if (exclude) parts.push(exclude.replace(/[.!?\s]*$/, "") + ".");
  if (opts.location) parts.push(opts.location.prompt);
  if (tail) parts.push(tail.replace(/[.!?\s]*$/, "") + ".");
  const editorial = sourceContext.guidance(opts.sourceContext);
  if (editorial) parts.push(editorial);

  const prompt = parts.join(" ").replace(/\s+/g, " ").replace(/\s+\./g, ".").trim();

  // Check visual directions, including --scene; quoted editorial context is not camera syntax.
  const hits = bannedHits(prompt);
  return { prompt, space, hits, unknown, size, angle, layout: opts.layout, facing: opts.facing, ...(opts.propSnapshot?.length ? {propSnapshot:opts.propSnapshot}:{}), sourceImageArgs:{referenced_image_paths:[...new Set([...(opts.location?.paths || []), ...(opts.sourceImageArgs?.referenced_image_paths || [])])]}, ...(opts.location ? {locationBinding:opts.location.binding}:{}) };
}

function loadShot(file, index) {
  const src = fs.readFileSync(file, "utf8");
  const win = evaluateWindowScript(src, { filename: file });
  const scenes = win.SCENES || [];
  const i = Number(index);
  if (!Number.isInteger(i) || i < 0 || i >= scenes.length) {
    throw new Error("index " + index + " is outside SCENES[0.." + (scenes.length - 1) + "]");
  }
  const s = scenes[i] || {};
  // The episode style, or this shot's user-approved override (production-mode.js shotStyle).
  const pm = require("./production-mode.js");
  const overrideProblems = pm.shotStyleErrors(s, i);
  if (overrideProblems.length) throw new Error(overrideProblems.join("; "));
  const style = pm.shotStyle(win, i);
  const sh = s.shot || {};
  const v = s.visual || {};
  const propSnapshot = require('./prop-continuity.js').snapshot(win, i);
  const propReferenceImages = propSnapshot.filter(p => p.visible).flatMap(p => p.references.map(r => path.resolve(path.dirname(file), r.path)));
  return {
    location: sh.location ? require('./location-assets.js').references(win, i, path.dirname(path.resolve(file))) : null,
    propPrompt: require('./prop-continuity.js').prompt(win, i),
    propSnapshot,
    sourceImageArgs: propReferenceImages.length ? { referenced_image_paths: propReferenceImages } : {},
    ...frameOptions(s),
    scene: typeof sh.videoDesign?.before === 'string' ? sh.videoDesign.before
      : sh.render?.mode === 'still_camera' && typeof v.action === 'string' ? v.action : undefined,
    sourceContext: sourceContext.context(s, win.STORY),
    audio: typeof v.audio === "string" ? v.audio : "",
    style: style.preset ? style : null,
    position: "SCENES[" + i + "] = shot " + (i + 1) + " of " + scenes.length + (s.type ? " (" + s.type + ")" : "") +
      (style.preset ? " · style " + style.preset + (style.override ? " (per-shot override)" : "") : "")
  };
}

// The style sentences a generated still carries (visual-style.md): the preset's treatment, then
// the episode materials, palette and lighting when the board wrote them. check-scenes.js refuses a
// generated still whose bgPrompt lacks the treatment sentence ([style-missing]).
function styleSentences(style, { omitDefaultLighting = false } = {}) {
  const { STYLES, stylePrompt } = require("./production-mode.js");
  if (!style || !STYLES[style.preset]) return [];
  const omit = Boolean(omitDefaultLighting || style.useUnlitTreatment);
  const treatment = style.useUnlitTreatment && STYLES[style.preset].unlitPrompt
    ? STYLES[style.preset].unlitPrompt
    : (stylePrompt ? stylePrompt(style.preset, { omitDefaultLighting: omit }) : STYLES[style.preset].prompt);
  const out = [treatment];
  for (const k of ["materials", "palette", "lighting"]) {
    if (k === "lighting" && omit) continue;
    if (typeof style[k] === "string" && style[k].trim())
      out.push(k[0].toUpperCase() + k.slice(1) + ": " + style[k].trim().replace(/[.!?\s]*$/, "") + ".");
  }
  return out;
}

const VALUE_FLAGS = ["size", "angle", "layout", "facing", "line", "light", "scene", "mood", "exclude", "tail", "from", "index", "shot",
  "motion", "locks", "engine", "audio", "movement", "speed", "framing", "end", "preset"];

function selftest() {
  let fail = 0;
  const eq = (name, got, want) => {
    if (got !== want) {
      console.error("FAIL " + name + "\n  got:  " + JSON.stringify(got) + "\n  want: " + JSON.stringify(want));
      fail++;
    }
  };
  const ok = (name, cond) => {
    if (!cond) { console.error("FAIL " + name); fail++; }
  };

  const a = assemble({
    size: "mcu", angle: "eye",
    layout: "person on the left third, kitchen door on the right",
    facing: "person faces camera-right, three-quarter view",
    scene: "a Korean woman at a kitchen counter",
    mood: "warm tungsten",
    exclude: "no text, no logos"
  });
  ok("prefix starts with size+angle",
    a.prompt.startsWith(SIZE_WORDS.mcu + ", at eye level. From the camera:"));
  // Every angle joins the size words as one readable sentence.
  eq("size words are the catalogue's", SIZE_WORDS.mcu, "medium close-up, chest up, frame bottom at mid-chest, eyes near the upper third");
  eq("high joins", assemble({ size: "ls", angle: "high", tail: "" }).prompt, SIZE_WORDS.ls + ", seen from above.");
  eq("overhead joins", assemble({ size: "ls", angle: "overhead", tail: "" }).prompt, SIZE_WORDS.ls + ", from straight overhead.");
  eq("low joins", assemble({ size: "fs", angle: "low", tail: "" }).prompt, SIZE_WORDS.fs + ", from a low angle, looking up.");
  const conflictingAngle = assemble({ size: "ms", angle: "high", techniques: [{ id: "camera.low", reason: "old" }], tail: "" });
  ok("conflicting angle technique does not emit opposite direction",
    conflictingAngle.prompt.includes("seen from above") && !/looking upward/i.test(conflictingAngle.prompt));
  const matchingAngle = assemble({ size: "ms", angle: "high", techniques: [{ id: "camera.high", reason: "floor" }], tail: "" });
  ok("matching angle technique still contributes its framing guidance",
    matchingAngle.prompt.includes("seen from above") && /looking down/i.test(matchingAngle.prompt));
  ok("layout is camera-framed", a.prompt.includes("person on the left third"));
  ok("facing is the visible result", a.prompt.includes("faces camera-right"));
  ok("scene follows space", /From the camera:.*a Korean woman/.test(a.prompt));
  ok("exclusions sit after the mood, before the tail",
    a.prompt.endsWith("warm tungsten. no text, no logos. the picture fills the frame from the top edge to the bottom edge."));
  eq("no banned hits on a good prompt", a.hits.length, 0);

  // Banned language in --scene / --mood / --exclude is caught too — it ships to the model.
  ok("flags left view of in --scene",
    assemble({ size: "ms", scene: "left view of a car" }).hits.length > 0);
  ok("flags metres in --mood",
    assemble({ size: "ms", scene: "a car", mood: "soft light from 3 meters" }).hits.length > 0);
  eq("the standard exclusions and tail are clean",
    assemble({ size: "ls", scene: "a vent box",
      exclude: "no text, no logos, no signage, no readable characters, face not visible, no flags, no national emblems, no maps, no government buildings" }).hits.length, 0);
  // Every size word on both ladders is clean.
  Object.keys(SIZE_WORDS).forEach(k => eq("size words clean: " + k, bannedHits(SIZE_WORDS[k]).length, 0));
  Object.keys(SIZE_WORDS_OBJECT).forEach(k => eq("object size words clean: " + k, bannedHits(SIZE_WORDS_OBJECT[k]).length, 0));
  ok("--no-person drops the body words",
    assemble({ size: "ls", noPerson: true, scene: "a vent box" }).prompt.startsWith("wide shot, the whole subject with room around it, at eye level."));

  eq("layout's own 'from the camera,' prefix is not doubled",
    spaceSentence({ layout: "from the camera, the right-hand door is on the right of frame" }),
    "From the camera: the right-hand door is on the right of frame.");
  eq("sentence ends are normalised",
    assemble({ size: "ms", scene: "is this it?", tail: "" }).prompt, SIZE_WORDS.ms + ", at eye level. is this it.");
  ok("out-of-vocabulary size is reported", assemble({ size: "xyz", scene: "x" }).unknown.length === 1);

  // No space written (an older scenes.js) — no dangling "From the camera." sentence.
  const bare = assemble({ size: "ls", angle: "eye", scene: "a street vent" });
  eq("no space → no From-the-camera sentence", bare.space, "");
  ok("no space → prompt has no dangling sentence", !/From the camera\./.test(bare.prompt));

  // --tail "" turns the tail off; --space-only gives just the sentence.
  eq("empty tail is honoured",
    assemble({ size: "ms", scene: "x", tail: "" }).prompt, SIZE_WORDS.ms + ", at eye level. x.");
  eq("space sentence alone (quote clip)",
    assemble({ size: "mcu", layout: "speaker centred", facing: "faces the camera" }).space,
    "From the camera: speaker centred. faces the camera.");

  // Banned forms — every example the docs list (directing-grammar §3.5 · scenes-schema §frame space).
  const banned = [
    ["camera-inference: left view of", "left view of a car"],
    ["camera-inference: right view of", "right view of X"],
    ["camera-inference: front view of", "front view of the desk"],
    ["camera-inference: back view of", "back view of the car"],
    ["allocentric: from the car's right door", "from the car's right door"],
    ["allocentric: from X's left (no article)", "from Minsu's left"],
    ["allocentric: to her right", "she looks to her right"],
    ["allocentric: on its left", "a bag on its left side"],
    ["allocentric: at his own right", "a lamp at his own right"],
    ["metric: 1.5 m", "two people 1.5 m apart"],
    ["metric: 3 meters", "from 3 meters"],
    ["metric: 3m", "3m away"],
    ["metric: three meters (word)", "stopping three meters away"],
    ["metric: two metres", "two metres from the door"],
    ["metric: half a metre", "half a metre apart"]
  ];
  banned.forEach(([name, text]) => ok("flags " + name, bannedHits(text).length > 0));

  // Allowed forms — the canonical camera-frame wording must pass untouched.
  const allowed = [
    "person facing left of frame, key from camera-left",
    "from the camera, A is on the left, B on the right",
    "faces camera-right, three-quarter view",
    "seen from behind, face turned away",
    "seen from above, the person small in the room",
    "the car faces left of frame",
    "the right-hand door is on the right of frame",
    "a 5 mm rim of light",                // not a distance
    "runs for 10 min",                    // not metres
    "on the left third, door on the right",
    "from the camera's right, the door",  // camera possessive is the camera frame
    "on the viewer's left",
    "a backpack on his back",             // a body part, not a direction
    "lying on her back, face up"
  ];
  allowed.forEach(text => eq("allows: " + text, bannedHits(text).length, 0));

  const line = assemble({
    size: "two", angle: "eye",
    layout: "A on the left, B on the right",
    facing: "both face each other in profile",
    line: "A left, B right"
  });
  ok("180 line is locked in the prefix", line.prompt.includes("keep A left, B right true in this frame"));

  // ── Clip mode ──
  const camA = { movement: "dolly in", speed: "very slow", framing: "chest-up on the subject", end: "subject centred at mid-frame" };
  const c1 = clipAssemble({ camera: camA, engine: "seedance",
    motion: "steam curling off the cup", locks: "the notepad's three lines stay identical in every frame",
    audio: "quiet room tone, no music, no speech" });
  eq("clip: the produce §3 recipe — framing, speed movement, ending on end",
    c1.prompt,
    "chest-up on the subject, very slow dolly in, ending on subject centred at mid-frame. steam curling off the cup. the notepad's three lines stay identical in every frame. Audio: quiet room tone, no music, no speech.");
  ok("clip: a move that does not travel (handheld) keeps the plain span",
    clipAssemble({ camera: { movement: "handheld", speed: "steady", framing: "chest-up", end: "the same" }, engine: "seedance" })
      .prompt.startsWith("chest-up, steady handheld, ending on the same."));
  eq("clip: 'no music, no speech' in the Audio sentence is exempt", c1.negHits.length, 0);
  eq("clip: clean prompt has no timing hits", c1.timeHits.length, 0);
  eq("clip: all four slots present", c1.missing.length, 0);

  ok("clip: static camera drops the speed word",
    clipAssemble({ camera: { movement: "static", speed: "n/a", framing: "wide on the desk", end: "unchanged" }, engine: "seedance" })
      .prompt.startsWith("wide on the desk, static camera, ending on unchanged."));
  ok("clip: missing end is reported",
    clipAssemble({ camera: { movement: "pan", speed: "slow", framing: "wide" }, engine: "seedance" }).missing.indexOf("end") >= 0);
  ok("clip: negative directive in the body is caught",
    clipAssemble({ camera: camA, engine: "seedance", motion: "no sudden moves, hands resting" }).negHits.length > 0);
  ok("clip: the cut line's negation is allowed",
    clipAssemble({ camera: camA, engine: "seedance", locks: "Sequence of cuts, no timecodes — cuts only at the specified points, the camera does not cut on its own" }).negHits.length === 0);
  ok("clip: timecode blocked on seedance",
    clipAssemble({ camera: camA, engine: "seedance", motion: "at [00:04] the door closes" }).timeHits.length > 0);
  ok("clip: digit seconds blocked",
    clipAssemble({ camera: camA, engine: "seedance", motion: "the light comes up over 2 seconds" }).timeHits.length > 0);
  eq("clip: a state change in words passes",
    clipAssemble({ camera: camA, engine: "seedance", motion: "the visor snaps shut in under half a second" }).timeHits.length, 0);
  eq("clip: 9:16 is a ratio, not a timecode",
    clipAssemble({ camera: camA, engine: "seedance", motion: "holds the vertical 9:16 composition" }).timeHits.length, 0);
  eq("clip: a decade is not a length",
    clipAssemble({ camera: camA, engine: "seedance", motion: "soft 80s film look on the highlights" }).timeHits.length, 0);
  ok("clip: --with-space prepends the From-the-camera sentence",
    clipAssemble({ camera: camA, engine: "seedance", withSpace: true, layout: "speaker centred", facing: "faces the camera" })
      .prompt.startsWith("From the camera: speaker centred. faces the camera."));
  ok("clip: banned space language still caught",
    clipAssemble({ camera: camA, engine: "seedance", motion: "left view of the desk" }).hits.length > 0);
  // Artifact-class negatives — vendor-templated on seedance (2.0 guide).
  eq("clip: 'avoid generating any text or subtitles' passes on seedance",
    clipAssemble({ camera: camA, engine: "seedance", locks: "avoid generating any text or subtitles, do not generate a watermark" }).negHits.length, 0);
  ok("clip: a non-artifact negative is still caught on seedance",
    clipAssemble({ camera: camA, engine: "seedance", motion: "no sudden moves" }).negHits.length > 0);
  // seedance-2.5 takes integer-second timestamp forms; the clock form stays blocked.
  eq("clip: integer-second forms pass on seedance-2.5",
    clipAssemble({ camera: camA, engine: "seedance-2.5", motion: "0-3 seconds the door opens, at the 4-second mark the lights die" }).timeHits.length, 0);
  ok("clip: clock timecode still blocked on seedance-2.5",
    clipAssemble({ camera: camA, engine: "seedance-2.5", motion: "at [00:04] the door closes" }).timeHits.length > 0);
  // The seedance lane's own two rules — the body's language, and the consistency lock.
  eq("clip: a clean seedance prompt carries its lock", c1.lockMissing, false);
  eq("clip: Korean in the body is caught on seedance",
    clipAssemble({ camera: camA, engine: "seedance", motion: "컵에서 김이 오른다",
      locks: "the notepad stays identical" }).hanHits.length, 1);
  eq("clip: Korean inside a dialogue quote passes",
    clipAssemble({ camera: camA, engine: "seedance", motion: "the man says \"딸깍\" once",
      locks: "the notepad stays identical" }).hanHits.length, 0);
  eq("clip: Korean in the body is caught on seedance-2.5 too",
    clipAssemble({ camera: camA, engine: "seedance-2.5", motion: "컵에서 김이 오른다",
      locks: "the notepad stays identical" }).hanHits.length, 1);
  eq("clip: a seedance clip with no lock is caught",
    clipAssemble({ camera: camA, engine: "seedance", motion: "steam curling off the cup" }).lockMissing, true);

  // Drift guard — storyboard-html-template.html carries the same three regexes.
  const tpl = path.join(__dirname, "storyboard-html-template.html");
  if (fs.existsSync(tpl)) {
    const html = fs.readFileSync(tpl, "utf8");
    BANNED.forEach((b, i) => ok("template carries BANNED[" + i + "] verbatim (source and flags)",
      html.includes("/" + b.re.source + "/" + b.re.flags)));
    ok("template carries NEG_RE verbatim", html.includes("/" + NEG_RE.source + "/" + NEG_RE.flags));
    ok("template carries NEG_OK verbatim", html.includes("/" + NEG_OK.source + "/"));
    ok("template carries ARTIFACT_OK verbatim", html.includes("/" + ARTIFACT_OK.source + "/"));
    ok("template carries TIMESTAMP_RE verbatim", html.includes("/" + TIMESTAMP_RE.source + "/"));
    ok("template carries QUOTED_RE verbatim", html.includes("/" + QUOTED_RE.source + "/" + QUOTED_RE.flags));
    ok("template carries HANGUL_RE verbatim", html.includes("/" + HANGUL_RE.source + "/"));
    ok("template carries LOCK_RE verbatim", html.includes("/" + LOCK_RE.source + "/" + LOCK_RE.flags));
    ok("template carries DIGIT_SECONDS_RE verbatim", html.includes("/" + DIGIT_SECONDS_RE.source + "/" + DIGIT_SECONDS_RE.flags));
  } else {
    console.error("WARN storyboard-html-template.html not found beside this file — drift guard skipped");
  }

  if (fail) {
    console.error(fail + " failed");
    process.exit(1);
  }
  console.log("assemble-bg-prompt selftest OK");
}

function main(argv) {
  const args = parseArgs(argv);
  if (args.help) {
    console.log(fs.readFileSync(__filename, "utf8").split("*/")[0].replace(/^[\s\S]*?\*\n/, ""));
    return;
  }
  if (args.selftest) { selftest(); return; }
  if (args.check !== undefined) {
    // `--check left view of a car` without quotes lands the first word in args.check and the
    // rest in args._ — check the whole thing.
    const text = [typeof args.check === "string" ? args.check : "", ...args._].join(" ").trim();
    if (!text) {
      console.error("usage: assemble-bg-prompt.js --check \"<text>\"");
      process.exit(2);
    }
    const hits = bannedHits(text);
    if (hits.length) {
      hits.forEach(h => console.error("banned: \"" + h.match + "\" — " + h.why));
      process.exit(1);
    }
    console.log("OK");
    return;
  }

  // A mistyped flag (--scen, --layoutt) would silently drop that value from the prompt.
  const KNOWN = new Set([...VALUE_FLAGS, "json", "selftest", "help", "space-only", "no-person", "check", "clip", "with-space", "_"]);
  const unknownFlags = Object.keys(args).filter(k => !KNOWN.has(k));
  if (unknownFlags.length) {
    console.error("assemble-bg-prompt: unknown flag --" + unknownFlags.join(", --") + " — see --help");
    process.exit(2);
  }
  // A value flag with no value, or a value left unquoted (its tail lands in args._), is a
  // mistake that would otherwise ship "true" or half a sentence to the model.
  const bare = VALUE_FLAGS.filter(k => args[k] === true);
  if (bare.length) {
    console.error("assemble-bg-prompt: --" + bare.join(", --") + " needs a value (quote it if it has spaces)");
    process.exit(2);
  }
  if (args._.length) {
    console.error("assemble-bg-prompt: stray words " + JSON.stringify(args._.join(" ")) + " — an unquoted value? quote it");
    process.exit(2);
  }
  let opts = {
    size: args.size, angle: args.angle,
    layout: args.layout, facing: args.facing,
    line: args.line, light: args.light,
    scene: args.scene, mood: args.mood, exclude: args.exclude, tail: args.tail
  };
  if (args.from) {
    let loaded;
    try {
      if (args.shot !== undefined && args.index !== undefined) throw new Error("give --shot (from 1) or --index (from 0), not both");
      if (args.shot === undefined && args.index === undefined) throw new Error("--from needs --shot <n> (from 1) or --index <i> (from 0) — no silent default to shot 1");
      const index = args.shot !== undefined ? Number(args.shot) - 1 : args.index;
      if (args.shot !== undefined && !(Number.isInteger(Number(args.shot)) && Number(args.shot) >= 1))
        throw new Error("--shot needs a whole number from 1 (the strip's \"Shot n\", scene-<n>.png)");
      loaded = loadShot(path.resolve(args.from), index);
    } catch (e) {
      console.error("assemble-bg-prompt: " + e.message);
      process.exit(1);
    }
    console.error("assemble-bg-prompt: " + loaded.position);
    delete loaded.position;
    opts = { ...loaded, ...Object.fromEntries(Object.entries(opts).filter(([, v]) => v !== undefined)) };
  } else if (args.shot !== undefined || args.index !== undefined) {
    console.error("assemble-bg-prompt: --shot/--index need --from <scenes.js>");
    process.exit(2);
  }
  opts.noPerson = !!args["no-person"];
  // --preset names the style on a hand-assembled still (no --from); with --from the board's
  // style (or the shot's approved override) is read, and --preset may not contradict it.
  if (args.preset !== undefined) {
    const { STYLES } = require("./production-mode.js");
    if (!STYLES[args.preset]) { console.error("assemble-bg-prompt: --preset must be one of " + Object.keys(STYLES).join(", ")); process.exit(2); }
    if (opts.style && opts.style.preset !== args.preset) {
      console.error("assemble-bg-prompt: --preset " + args.preset + " contradicts the board's style " + opts.style.preset +
        " — a shot leaves the episode style only through shot.style with the user's approval (visual-style.md)");
      process.exit(1);
    }
    opts.style = opts.style || { preset: args.preset };
  }

  if (args.clip) {
    if (args.engine !== "seedance" && args.engine !== "seedance-2.5") {
      console.error("assemble-bg-prompt: --clip needs --engine seedance|seedance-2.5 — the timing checks differ per route");
      process.exit(2);
    }
    // Slot overrides beat the file — the same precedence as the space flags above.
    const cam = { ...(opts.camera || {}) };
    ["movement", "speed", "framing", "end"].forEach(k => { if (args[k] !== undefined) cam[k] = args[k]; });
    const r = clipAssemble({
      angle: opts.angle, camera: cam, techniques: opts.techniques, engine: args.engine, propPrompt: opts.propPrompt,
      scene: opts.scene, motion: args.motion, locks: args.locks,
      audio: args.audio !== undefined ? args.audio : opts.audio,
      withSpace: !!args["with-space"],
      layout: opts.layout, facing: opts.facing, line: opts.line, light: opts.light, eyeline: opts.eyeline, composition: opts.composition, depth: opts.depth
    });
    if (r.missing.length)
      console.error("warning: visual.camera is missing " + r.missing.join(", ") +
        " — four filled slots is the contract (scenes-schema §camera); the prompt goes out without them");
    if (!r.prompt) { console.error("assemble-bg-prompt: nothing to assemble — no slots, motion, locks or audio"); process.exit(2); }
    let bad = 0;
    r.hits.forEach(h => { console.error("banned: \"" + h.match + "\" — " + h.why); bad++; });
    r.negHits.forEach(h => { console.error("banned: \"" + h + "\" — negative directive in the body; re-describe the scene and close with positive locks"); bad++; });
    r.timeHits.forEach(h => { console.error("banned: " + h); bad++; });
    r.hanHits.forEach(h => { console.error("banned: Korean in the body (\"" + h + "\") — video prompts are English; Korean goes inside the quotes of a dialogue line"); bad++; });
    if (r.lockMissing) {
      console.error("no consistency lock — a seedance clip closes with the sentence that says what holds in every frame " +
        "(\"the subject stays exactly consistent with the input frame; appearance, proportions and materials hold\"), " +
        "which is also the only place an exclusion can go on this engine. Write it in --locks (video-model-selection §positive locks)");
      bad++;
    }
    if (bad) process.exit(1);
    process.stdout.write((args.json ? JSON.stringify({ ...r, propSnapshot: opts.propSnapshot || [] }, null, 2) : r.prompt) + "\n");
    return;
  }

  const result = assemble(opts);
  const { prompt, space, hits, unknown } = result;
  if(opts.location && !args.json && !args["space-only"]){console.error("Bound locations require --json so actual reference image arguments are preserved");process.exit(1);}
  if (unknown.length) {
    console.error("warning: " + unknown.join(", ") + " outside the vocabulary (scenes-schema §shot) — sent to the model as written");
  }
  if (hits.length) {
    hits.forEach(h => console.error("banned: \"" + h.match + "\" — " + h.why));
    process.exit(1);
  }
  if (!space) {
    console.error("note: no shot.space on this shot — the prompt carries size and angle only; " +
      "on a generated still fill layout/facing first (directing-grammar §3.5)");
  }
  if(args.json){console.log(JSON.stringify(result,null,2));return;}
  process.stdout.write((args["space-only"] ? space : prompt) + "\n");
}

if (require.main === module) main(process.argv.slice(2));

module.exports = { assemble, frameSizeWords, frameOptions, imageOptions, clipAssemble, styleSentences, bannedHits, negDirectiveHits, timingHits, hangulHits, lockMissing, spaceSentence, SIZE_WORDS, SIZE_WORDS_OBJECT, ANGLE_WORDS, BANNED, NEG_RE, NEG_OK };
