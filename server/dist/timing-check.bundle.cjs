const __timingUrl = require('node:url').pathToFileURL(__filename).href;
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// ../skills/_shared/video-duration.js
var require_video_duration = __commonJS({
  "../skills/_shared/video-duration.js"(exports2, module2) {
    "use strict";
    function positive(value, name) {
      if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
        throw new Error(name + " must be finite positive seconds");
      return value;
    }
    function nonnegative(value, name) {
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0)
        throw new Error(name + " must be finite nonnegative seconds");
      return value;
    }
    function minimumDuration2(requiredSeconds, limits) {
      positive(requiredSeconds, "requiredSeconds");
      let durationSeconds, numFrames;
      if (limits.seconds) {
        durationSeconds = limits.seconds.find((seconds) => seconds >= requiredSeconds);
      } else if (limits.frameRate !== void 0) {
        const fps = positive(limits.frameRate, "frameRate");
        const offset = limits.frameOffset ?? 1;
        numFrames = Math.max(limits.min, offset + limits.step * Math.ceil((requiredSeconds * fps - offset) / limits.step));
        if (numFrames / fps < requiredSeconds) numFrames += limits.step;
        while (numFrames - limits.step >= limits.min && (numFrames - limits.step) / fps >= requiredSeconds)
          numFrames -= limits.step;
        if (numFrames <= limits.max) durationSeconds = numFrames / fps;
      } else {
        durationSeconds = Math.max(limits.min, Math.ceil(requiredSeconds));
        if (durationSeconds > limits.max) durationSeconds = void 0;
      }
      if (durationSeconds === void 0) throw new Error("Required " + requiredSeconds + "s exceeds this route's duration limit; split or replan the shot. No truncation or automatic model switch.");
      return {
        requiredSeconds,
        requestedSeconds: durationSeconds,
        excessSeconds: durationSeconds - requiredSeconds,
        ...numFrames === void 0 ? { durationSeconds } : { numFrames, frameRate: limits.frameRate }
      };
    }
    function shotTiming(scene, { performanceSeconds, audioSeconds, edit = {}, outputFps = 30 } = {}) {
      const plannedSeconds = positive(scene.duration, "scene.duration");
      const measured = [performanceSeconds, audioSeconds].filter((value) => value !== void 0 && value !== null);
      for (const value of measured) nonnegative(value, "measured duration");
      const pre = nonnegative(edit.pre ?? 0, "edit.pre");
      const post = nonnegative(edit.post ?? 0, "edit.post");
      const sourceIn = nonnegative(edit.in ?? scene.edit?.in ?? 0, "edit.in");
      const handle = nonnegative(edit.handle ?? 0, "outgoing handle");
      const fps = positive(outputFps, "outputFps");
      const body = Math.max(plannedSeconds, measured.length ? Math.max(...measured) + pre + post : plannedSeconds);
      const bodySeconds = Math.ceil(body * fps) / fps;
      const handleSeconds = Math.ceil(handle * fps) / fps;
      return {
        plannedSeconds,
        bodySeconds,
        sourceIn,
        handleSeconds,
        requiredSeconds: sourceIn + bodySeconds + handleSeconds
      };
    }
    module2.exports = { minimumDuration: minimumDuration2, shotTiming };
  }
});

// src/timing-check.ts
var timing_check_exports = {};
__export(timing_check_exports, {
  H3_DIRECT_OPERATIONS: () => H3_DIRECT_OPERATIONS,
  H3_DIRECT_TOOLS: () => H3_DIRECT_TOOLS,
  assessVideoDuration: () => assessVideoDuration,
  bindSelection: () => bindSelection,
  joinReview: () => joinReview,
  sceneTimingContext: () => sceneTimingContext,
  sceneVideoTiming: () => sceneVideoTiming,
  sceneVideoTool: () => sceneVideoTool,
  selectedVideoTool: () => selectedVideoTool,
  stable: () => stable
});
module.exports = __toCommonJS(timing_check_exports);
var import_node_module3 = require("node:module");

// src/project.ts
var nodeModule = __toESM(require("node:module"), 1);
var import_node_path = require("node:path");
var import_node_url = require("node:url");
var loadFromHere = nodeModule.createRequire(__timingUrl);
var helper = (0, import_node_path.resolve)((0, import_node_path.dirname)((0, import_node_url.fileURLToPath)(__timingUrl)), "../../skills/_shared/project-settings.js");
function requireReadyProject(target, options) {
  const project = loadFromHere(helper);
  return project.requireReadyProject((0, import_node_path.resolve)(target), void 0, options);
}

// ../skills/_shared/genai-scene-limits.json
var genai_scene_limits_default = {
  maxReferencedCharacters: 2,
  maxCharacterImages: 2,
  h3Frames: { min: 124, max: 345, step: 17, offset: 5, fps: 24 }
};

// src/genai-frames.ts
var GENAI_SCENE_MODELS = ["ltx-2.5-22b-distilled", "minimax-h3"];
var GENAI_SCENE_FRAMES = { min: 25, max: 361, step: 8 };
var H3_FRAMES = genai_scene_limits_default.h3Frames;
var H3_EXTEND_OVERLAP_FRAMES = 22;
var H3_EXTEND_FRAMES = {
  min: H3_FRAMES.min - H3_EXTEND_OVERLAP_FRAMES,
  max: H3_FRAMES.max - H3_EXTEND_OVERLAP_FRAMES,
  step: H3_FRAMES.step,
  offset: 0,
  fps: H3_FRAMES.fps
};
function genaiExtendFrames(frames, holdToMinDuration = false) {
  const rounded = H3_EXTEND_FRAMES.step * Math.ceil(Math.max(1, frames) / H3_EXTEND_FRAMES.step);
  return holdToMinDuration ? Math.max(H3_EXTEND_FRAMES.min, rounded) : rounded;
}
function genaiSceneFrames(frames, model, holdToMinDuration = false) {
  if (model === "minimax-h3") {
    const rounded = H3_FRAMES.step * Math.ceil(Math.max(0, frames - H3_FRAMES.offset) / H3_FRAMES.step) + H3_FRAMES.offset;
    return holdToMinDuration ? Math.max(H3_FRAMES.min, rounded) : rounded;
  }
  return Math.max(GENAI_SCENE_FRAMES.min, GENAI_SCENE_FRAMES.step * Math.ceil((frames - 1) / GENAI_SCENE_FRAMES.step) + 1);
}
function genaiV2Resolution(saved) {
  return saved;
}

// src/duration-check.ts
var import_node_module = require("node:module");
var import_video_duration = __toESM(require_video_duration(), 1);

// src/ltx-api-limits.ts
var LTX_API_RESOLUTIONS = {
  "720p": ["1280x720", "720x1280", "720x720", "1080x720", "720x1080"],
  "1080p": ["1920x1080", "1080x1920", "1080x1080", "1620x1080", "1080x1620"],
  "1440p": ["2560x1440", "1440x2560", "1440x1440", "2160x1440", "1440x2160"],
  "4k": ["3840x2160", "2160x3840", "2160x2160", "3240x2160", "2160x3240"]
};
var ltxApiTier = (resolution) => Object.entries(LTX_API_RESOLUTIONS).find(([, sizes]) => sizes.includes(resolution))?.[0];
function ltxApiSeconds(model, resolution, fps = 24) {
  const long = model === "ltx-2-5-fast" && ["720p", "1080p"].includes(ltxApiTier(resolution) ?? "") && fps <= 25;
  return long ? [6, 8, 10, 12, 14, 16, 18, 20] : [6, 8, 10];
}
var ltxApiAudioMax = (model, resolution) => model === "ltx-2-5-fast" && ["720p", "1080p"].includes(ltxApiTier(resolution) ?? "") ? 20 : 10;

// src/duration-check.ts
var H3_FRAMES2 = genai_scene_limits_default.h3Frames;
var load = (0, import_node_module.createRequire)(__timingUrl);
var timingCatalog = () => load("./timing-catalog.json");
function modelTiming(tool, model) {
  const adapter = timingCatalog().adapters[tool];
  return model && adapter?.models?.[model] || adapter;
}
var astraDurationTools = ["astra_text2video", "astra_img2video", "astra_keyframe_video", "astra_audio2video"];
function videoDurationLimits(tool, input = {}) {
  const {
    adapters,
    DEFAULT_SEEDANCE_MODEL,
    seedance,
    DESKTOP_SECONDS,
    minimax,
    MINIMAX_MAX_SECONDS,
    HEYGEN_SECONDS,
    GENAI_MSR_FRAMES,
    ASTRA_VIDEO_MIN_FRAMES,
    ASTRA_VIDEO_FRAME_LIMITS,
    ASTRA_VIDEO_FRAME_STEP,
    localFrames,
    FASTH3_MAX_RGB_BYTES
  } = timingCatalog();
  let limits;
  if (tool.startsWith("seedance_")) {
    const model = input.model ?? DEFAULT_SEEDANCE_MODEL;
    const spec = seedance[String(model)];
    if (!Array.isArray(spec)) throw new Error("Unknown Seedance model: " + String(model));
    limits = { min: spec[0], max: spec[1] };
  } else if (["astra_genai_desktop_text2video", "astra_genai_desktop_img2video", "astra_genai_desktop_keyframes"].includes(tool)) {
    limits = { seconds: DESKTOP_SECONDS };
  } else if (tool === "ltx_api_audio2video") {
    limits = { min: 2, max: ltxApiAudioMax(String(input.model), String(input.resolution ?? "1920x1080")) };
  } else if (tool === "ltx_api_img2video") {
    limits = { seconds: ltxApiSeconds(String(input.model ?? "ltx-2-5-pro"), String(input.resolution ?? "1920x1080"), Number(input.fps ?? 24)) };
  } else if (adapters[tool]?.seconds) {
    const adapter = adapters[tool];
    if (adapter.supported && input.model != null && !adapter.supported.includes(String(input.model))) {
      if (adapter.engine === "muse") throw new Error("Unknown Meta Muse model: " + String(input.model));
      const provider = adapter.engine[0].toUpperCase() + adapter.engine.slice(1);
      throw new Error(`video_engine_unsupported: unsupported ${provider} model "${input.model}" (available: ${adapter.supported.join(", ")})`);
    }
    limits = { seconds: input.lastImagePath && adapter.ending ? adapter.ending : modelTiming(tool, String(input.model ?? "")).seconds };
  } else if (tool.startsWith("minimax_")) {
    const spec = minimax[String(input.model ?? "MiniMax-H3")];
    if (!Number.isFinite(spec)) throw new Error("Unknown MiniMax model: " + String(input.model));
    limits = { min: spec, max: MINIMAX_MAX_SECONDS };
  } else if (tool.startsWith("heygen_")) {
    limits = { ...HEYGEN_SECONDS };
  } else if (tool === "astra_genai_msr") {
    limits = { ...GENAI_MSR_FRAMES, frameRate: input.frameRate ?? GENAI_MSR_FRAMES.frameRate };
  } else if (tool === "astra_genai_reference" || (tool === "astra_genai_text2video" || tool === "astra_genai_img2video") && input.model === "minimax-h3") {
    if (input.fps !== void 0 && input.fps !== H3_FRAMES2.fps)
      throw new Error("scene_video_fps: GenAI MiniMax H3 renders at " + H3_FRAMES2.fps + " fps");
    limits = { min: H3_FRAMES2.min, max: H3_FRAMES2.max, step: H3_FRAMES2.step, frameOffset: H3_FRAMES2.offset, frameRate: H3_FRAMES2.fps };
  } else if (tool === "astra_genai_scene") {
    if (input.model === "minimax-h3" && input.fps !== void 0 && input.fps !== H3_FRAMES2.fps)
      throw new Error("scene_video_fps: GenAI MiniMax H3 renders at " + H3_FRAMES2.fps + " fps");
    const h3Extend = input.model === "minimax-h3" && Boolean(input.extendReceiptPath || input.extendGenerationId || input.h3Extend);
    limits = input.model === "minimax-h3" ? h3Extend ? { min: H3_EXTEND_FRAMES.min, max: H3_EXTEND_FRAMES.max, step: H3_EXTEND_FRAMES.step, frameOffset: H3_EXTEND_FRAMES.offset, frameRate: H3_EXTEND_FRAMES.fps } : { min: H3_FRAMES2.min, max: H3_FRAMES2.max, step: H3_FRAMES2.step, frameOffset: H3_FRAMES2.offset, frameRate: H3_FRAMES2.fps } : { ...GENAI_MSR_FRAMES, frameRate: input.fps ?? GENAI_MSR_FRAMES.frameRate };
  } else if (astraDurationTools.includes(tool)) {
    const mode = tool === "astra_audio2video" ? "audio2video" : tool === "astra_keyframe_video" ? "keyframe" : input.tier === "guided" ? "guided" : input.tier === "fast" ? "guided_fast" : input.tier === "hq" ? "guided_hq" : "generate";
    const frameRate = input.frameRate ?? 24;
    if (typeof frameRate !== "number" || !Number.isFinite(frameRate) || frameRate < 1 || frameRate > 60)
      throw new Error("frameRate must be finite in 1..60");
    limits = { min: ASTRA_VIDEO_MIN_FRAMES, max: ASTRA_VIDEO_FRAME_LIMITS[mode], step: ASTRA_VIDEO_FRAME_STEP, frameRate };
  } else {
    const local = localFrames[tool === "mlx_video_generate" ? "ltx_video_generate" : tool];
    if (!local?.frameRate) return null;
    limits = { ...local };
    if (["fasth3_text2video", "fasth3_img2video", "fasth3_omni_reference", "fasth3_extend"].includes(tool)) {
      const width = input.width ?? 768, height = input.height ?? 448;
      if (typeof width !== "number" || typeof height !== "number" || width <= 0 || height <= 0)
        throw new Error("Invalid FastH3 dimensions");
      const offset = limits.frameOffset ?? 1;
      const nativeMax = offset + limits.step * Math.floor((Math.min(limits.max, Math.floor(FASTH3_MAX_RGB_BYTES / (width * height * 3))) - offset) / limits.step);
      const overlap = tool === "fasth3_extend" ? timingCatalog().FASTH3_EXTEND_OVERLAP_FRAMES ?? 1 : 0;
      limits.min = limits.min - overlap;
      limits.max = nativeMax - overlap;
      limits.frameOffset = offset - overlap;
    }
  }
  if (limits.frameRate !== void 0 && (typeof limits.frameRate !== "number" || !Number.isFinite(limits.frameRate) || limits.frameRate < 1 || limits.frameRate > 60))
    throw new Error("frameRate must be finite in 1..60");
  return limits;
}
function assessVideoDuration(tool, input, requiredSeconds) {
  const limits = videoDurationLimits(tool, input);
  if (!limits) return { status: "limits_unknown", tool, requiredSeconds, limits: null, maxSeconds: null };
  const maxSeconds = limits.seconds ? Math.max(...limits.seconds) : limits.max / (limits.frameRate ?? 1);
  const base = { tool, limits, maxSeconds, requiredSeconds };
  if (requiredSeconds === void 0) return { ...base, status: "timing_unknown" };
  if (!Number.isFinite(requiredSeconds) || requiredSeconds <= 0) throw new Error("requiredSeconds must be finite positive seconds");
  if (requiredSeconds > maxSeconds) return { ...base, status: "split_required" };
  return { ...base, status: "fits", request: (0, import_video_duration.minimumDuration)(requiredSeconds, limits) };
}
function acceptsLocalModel(tool, id) {
  if (tool === "ltx_video_generate" || tool === "mlx_video_generate") return /ltx/i.test(id);
  const catalog = timingCatalog();
  if (tool === "fasth3_omni_reference") return catalog.LOCAL_H3_MODELS.includes(id);
  if (tool === "fasth3_text2video" || tool === "fasth3_img2video") return (catalog.LOCAL_H3_FL2VA_MODELS ?? []).includes(id);
  if (tool === "fasth3_extend") return (catalog.LOCAL_H3_ALL_MODELS ?? catalog.LOCAL_H3_MODELS).includes(id);
  return false;
}

// src/prompt-language.ts
var import_node_module2 = require("node:module");
var QUOTED_SEGMENT = /"[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|«[^»\n]*»|‘[^\n]*?’(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])'[^\n]*?'(?![\p{L}\p{N}])/gu;
var delimiters = [['"', '"'], ["\u201C", "\u201D"], ["\u300C", "\u300D"], ["\u300E", "\u300F"], ["\xAB", "\xBB"], ["\u2018", "\u2019"], ["'", "'"]];
function onScreenInscription(before) {
  const line = before.slice(-1024).split("\n").at(-1) ?? "";
  const list = line.match(/\b(?:panel|screen|display|sign|card|page)\b(?:\s+[\w-]+){1,6}\s+(?:lines|rows|labels|entries)\s*[:,]\s*/iu);
  if (list && line.slice(list.index + list[0].length).split(QUOTED_SEGMENT).every((part) => /^\s*(?:[,·/]\s*)?(?:(?:then|and|finally|a|an|the|large|small|bold|gold|red|white|blue)\s+)*$/iu.test(part))) return true;
  const lead = line.split(/[.!?]/).at(-1) ?? "";
  const carrier = /\b(?:sign|label|lettering|inscription|engraving|poster|placard|screen|display|badge|note|page|card|paper|envelope|ticket|shirt|book|wall|door|tag|stamp|banner|plaque|key|panel|counter|clock|dial|token|ring)\b/iu;
  const marking = /\b(?:marked|engraved|printed|inscribed|painted|labelled|labeled|stamped)\s+(?:with\s+)?[:=]?\s*$/iu;
  if (marking.test(lead)) return true;
  const item = carrier.exec(lead);
  if (!item) return false;
  const ending = lead.slice(item.index + item[0].length);
  return /^\s+(?:reads?|says?|shows?|displays?|bears?|spells?|marked|printed|engraved|labeled|labelled|written|stamped|painted|reading)\s*[:=]?\s*$/iu.test(ending) || /\b(?:on|across)\s+(?:(?:an?|the|her|his|its)\s+)?(?:[\w-]+\s+){0,2}$/iu.test(lead.slice(0, item.index)) && /^\s+(?:is|are)\s*[:=]?\s*$/iu.test(ending);
}
function actionQuotation(before) {
  return /\b(?:on|upon|after|before|during|at|while|as|when|on hearing|at the words?|on the words?|at the line|on the line)\s*$/iu.test(before);
}
function* quotedSegments(prompt, lines = []) {
  const literals = [...new Set(lines.filter(Boolean))].sort((a, b) => b.length - a.length).flatMap((line) => delimiters.map(([open, close]) => (open + line + close).replace(/[$.*+?^{}()|[\]\\]/g, "\\$&")));
  const pattern = literals.length ? new RegExp(literals.join("|") + "|" + QUOTED_SEGMENT.source, "gu") : QUOTED_SEGMENT;
  for (const quote of prompt.matchAll(pattern)) {
    if (/^['‘]n['’]$/i.test(quote[0]) && /\brock[ \t]+$/i.test(prompt.slice(0, quote.index)) && /^[ \t]+roll\b/i.test(prompt.slice(quote.index + quote[0].length))) continue;
    yield quote;
  }
}
var load2 = (0, import_node_module2.createRequire)(__timingUrl);

// src/shot-lettering.ts
var actionSentences = (card) => {
  const { before, action, after } = card.shot?.videoDesign ?? {};
  return [before, action, after, ...(card.moments ?? []).flatMap((moment) => [moment.visible, moment.actionCue?.response, moment.actionCue?.consequence])].filter((words) => typeof words === "string" && !!words);
};
function letteringIn(prompt, cards) {
  const copies = cards.flatMap((card) => card.shot?.visibleText?.length ? actionSentences(card).flatMap((sentence) => {
    const starts = [];
    for (let at = prompt.indexOf(sentence); at >= 0; at = prompt.indexOf(sentence, at + 1)) starts.push(at);
    return starts.map((start) => ({ start, end: start + sentence.length, shown: card.shot.visibleText }));
  }) : []);
  return (quote) => {
    const lead = prompt.slice(0, quote.index);
    return onScreenInscription(lead) || actionQuotation(lead) || copies.some(({ start, end, shown }) => quote.index >= start && quote.index + quote[0].length <= end && shown.includes(quote[0].slice(1, -1)));
  };
}
function unplacedLettering(card) {
  const quotes = (words, placed = () => false) => typeof words === "string" ? [...quotedSegments(words)].filter((quote) => !placed(quote)).map((quote) => quote[0].slice(1, -1)) : [];
  const { cue, target, path, end } = card.shot?.cameraWork ?? {};
  const closing = card.shot?.videoDesign?.after;
  return {
    // video_plan reads a quotation here as speech, a cue taken from a line included.
    camera: [...new Set([cue, target, path, end, card.shot?.landing?.subject, card.shot?.landing?.crop].flatMap((words) => quotes(words)))],
    action: [...new Set(actionSentences(card).map((sentence) => sentence === closing ? "End on " + sentence : sentence).flatMap((sentence) => quotes(sentence, letteringIn(sentence, [card]))))]
  };
}

// src/timing-check.ts
var load3 = (0, import_node_module3.createRequire)(__timingUrl);
var shared = "../../skills/_shared/video-selection.js";
var structurePath = "../../skills/storyboard/references/structure-contract.js";
var partsPath = "../../skills/storyboard/references/scene-parts.js";
var shotVideo = () => load3("../../skills/storyboard/references/shot-video.js");
var actionExchanges = () => load3("../../skills/storyboard/references/action-exchanges.js");
var exitHandleSeconds = (owner) => load3("../../skills/produce/references/edit-plan.js").exitHandleSeconds(owner.exitTransition);
var joinBudget = (maxSeconds, handle, fps) => Math.max(0, maxSeconds - Math.ceil(handle * fps) / fps);
var sceneRouteTool = (engine) => Object.entries(timingCatalog().adapters).find(([, a]) => a.engine === engine && a.sceneRoute)?.[0];
var sceneParts = () => load3(partsPath);
var takeKey = (sceneNo, part) => sceneParts().takeKey(sceneNo, part);
var localH3Shared = () => load3("../../skills/_shared/local-h3.js");
var H3_DIRECT_OPERATIONS = /* @__PURE__ */ new Set(["text", "image", "reference"]);
var H3_DIRECT_TOOLS = /* @__PURE__ */ new Set(["astra_genai_text2video", "astra_genai_img2video", "astra_genai_reference"]);
function sceneVideoTool(selection, operation = selection.operation, explicit = false, route) {
  if (selection.engine === "astra-genai" && selection.model === "minimax-h3") {
    if (explicit && operation && H3_DIRECT_OPERATIONS.has(operation)) return selectedVideoTool(selection, operation);
    return sceneRouteTool(selection.engine);
  }
  const effective = selection.engine === "mlx" ? localH3Shared().renderSelection(selection, { ...route, operation }) : selection;
  return sceneRouteTool(effective.engine) ?? selectedVideoTool(effective, operation);
}
function selectedVideoTool(selection, operation = selection.operation, route) {
  const effective = selection.engine === "mlx" ? localH3Shared().renderSelection(selection, { ...route, operation }) : selection;
  if (operation === "image" && effective.engine === "mlx" && effective.model && acceptsLocalModel("ltx_video_generate", effective.model))
    return "ltx_video_generate";
  if (effective.engine === "astra-genai") {
    if (operation === "scene") return "astra_genai_scene";
    if (operation === "text") return "astra_genai_text2video";
    if (operation === "image") return "astra_genai_img2video";
    if (operation === "audio") return effective.model === "minimax-h3" ? void 0 : "astra_genai_audio2video";
    if (operation === "reference") {
      return effective.model === "minimax-h3" ? "astra_genai_reference" : "astra_genai_msr";
    }
    return void 0;
  }
  return Object.entries(timingCatalog().adapters).find(([name, a]) => a.engine === effective.engine && a.operation === operation && (a.engine !== "mlx" || !effective.model || acceptsLocalModel(name, effective.model)))?.[0];
}
function bindSelection(tool, input, selection, route) {
  const adapter = timingCatalog().adapters[tool];
  if (!adapter || adapter.engine !== selection.engine) throw new Error("model_selection_mismatch: tool does not match selected engine");
  const effective = selection.engine === "mlx" ? localH3Shared().renderSelection(selection, { ...route, operation: adapter.operation }) : selection;
  const local = timingCatalog().localFrames[tool] || tool === "mlx_video_generate";
  if (local && effective.model && !acceptsLocalModel(tool, effective.model)) throw new Error("model_selection_mismatch: model does not match video adapter");
  const args = { ...input };
  if (tool === "astra_audio2video") {
    if (args.maxAttempts !== void 0 && args.maxAttempts !== 1)
      throw new Error("Managed ASTRA audio permits one submission per request; reconcile it before creating another attempt");
    args.maxAttempts = 1;
  }
  if (effective.model && tool !== "astra_genai_msr") {
    if (args.model !== void 0 && args.model !== effective.model) throw new Error("model_selection_mismatch: model differs from saved selection");
    args.model = effective.model;
  }
  if (effective.engine === "mlx" && localH3Shared().localH3Tool(tool)) {
    if (effective.steps !== void 0 && args.steps === void 0) args.steps = effective.steps;
    if (effective.turbo !== void 0 && args.turbo === void 0) args.turbo = effective.turbo;
  }
  if (selection.resolution && selection.engine === "astra-genai-desktop" && ["astra_genai_desktop_extend", "astra_genai_desktop_retake"].includes(tool)) {
    const match = /^(\d+)x(\d+)$/.exec(selection.resolution);
    if (match) {
      const target = { width: Number(match[1]), height: Number(match[2]) };
      if (args.targetResolution !== void 0 && JSON.stringify(args.targetResolution) !== JSON.stringify(target)) throw new Error("model_selection_mismatch: targetResolution");
      args.targetResolution = target;
    }
  } else if (selection.resolution && tool !== "astra_video_retake" && tool !== "kling_draft_upgrade") {
    if (tool === "astra_genai_msr" || ["astra", "mlx"].includes(selection.engine)) {
      const match = /^(\d+)x(\d+)$/.exec(selection.resolution);
      if (!match) throw new Error("Local selection resolution must be WIDTHxHEIGHT");
      for (const [key, n] of [["width", Number(match[1])], ["height", Number(match[2])]]) {
        if (args[key] !== void 0 && args[key] !== n) throw new Error("model_selection_mismatch: dimensions");
        args[key] = n;
      }
    } else {
      const resolution = selection.engine === "astra-genai" ? genaiV2Resolution(selection.resolution) : selection.resolution;
      if (args.resolution !== void 0 && args.resolution !== resolution) throw new Error(`model_selection_mismatch: resolution (expected ${resolution})`);
      args.resolution = resolution;
    }
  }
  return args;
}
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, stable(v)]));
  return value;
}
function voicePolicy(tool, selection, route, board, nativeSpeech) {
  if (!tool) return;
  const policy = modelTiming(tool, selection.model);
  const h3 = tool === "astra_genai_scene" && selection.model === "minimax-h3";
  const localH3 = localH3Shared().localH3Speaks(tool, selection.model);
  const all = policy?.all || (h3 || localH3) && (nativeSpeech || board.STORY?.shotBoundaryVersion === 1);
  if (!all && (route.external || route.mode === "conditioned")) return { mode: "external", limit: 0 };
  if (!all && route.mode !== "reference" && tool !== "astra_genai_scene") return;
  if (policy?.voices > 0) return { mode: all ? "native_all" : "physical", limit: policy.voices };
}
function sameSelection(left, right) {
  return JSON.stringify(stable(left)) === JSON.stringify(stable(right));
}
function joinResolver(board, projected, snapshot, nativeSpeech, selectionError) {
  const { sceneSpeech, sceneSpeechRoute } = load3("../../skills/_shared/scene-cast.js");
  const { candidateView } = load3("../../skills/storyboard/references/shot-groups.js");
  const { resolveVideoChoice, videoSlot } = load3("../../skills/storyboard/references/production-mode.js");
  const { suppliedFootage } = load3("../../skills/storyboard/references/render-routing.js");
  const scenes = new Map(board.STRUCTURE?.scenes.map((scene) => [scene.no, scene]));
  const population = /* @__PURE__ */ new Map(), ordinal = /* @__PURE__ */ new Map();
  const choices = /* @__PURE__ */ new Map();
  const checked = /* @__PURE__ */ new Set();
  for (const card of board.SCENES ?? []) {
    if (!card?.scene || ["outro", "broll"].includes(card.type ?? "")) continue;
    const members = population.get(card.scene) ?? [];
    ordinal.set(card, members.length);
    members.push(card);
    population.set(card.scene, members);
  }
  return (cards) => {
    const shotIds = cards.map((c) => c.id);
    const unknown = (reason) => ({ status: "unknown", reason, shotIds });
    const conflict = (reason) => ({ status: "incompatible", reason, shotIds });
    const scene = scenes.get(cards[0]?.scene ?? -1);
    if (!scene || cards.length < 2 || cards.some((c, i) => c.scene !== scene.no || !ordinal.has(c) || ordinal.get(c) !== ordinal.get(cards[0]) + i || !c.id)) return { ...unknown("Current ordered members are unavailable."), stale: true };
    if (cards.some((c) => suppliedFootage(c) || !shotVideo().isGeneratedShot(scene, c))) return conflict("Separate media routes.");
    if (selectionError) return unknown(selectionError);
    try {
      const selections = cards.map((card) => {
        if (!choices.has(card)) choices.set(card, resolveVideoChoice(board.PRODUCTION ?? {}, card, snapshot).selection);
        return choices.get(card);
      });
      const selection = selections[0];
      if (selections.some((other) => !sameSelection(selection, other))) return conflict("Different model selections.");
      const slots = cards.map((c) => videoSlot(c) ?? {});
      const explicit = new Set(slots.map((v) => v.tool).filter(Boolean));
      const rates = new Set(slots.flatMap((v) => [v.fps, v.frameRate, scene.videoDirection?.fps ?? v.fps ?? v.frameRate ?? 24].filter((value) => value != null)));
      if (explicit.size > 1 || rates.size > 1) return conflict("Different tools or frame rates.");
      const takes = [...new Set(cards.map((c) => projected.get(c.id)))].filter((t) => !!t);
      const members = takes.flatMap((t) => t.cards);
      if (members.length !== cards.length || members.some((card, i) => card.id !== shotIds[i]) || takes.some((t) => !t.owner.shotUnit))
        return unknown("A proposed join must include every member of each take.");
      if (!checked.has(scene.no)) {
        sceneSpeech(scene, population.get(scene.no), true);
        checked.add(scene.no);
      }
      const candidate = candidateView(scene, takes);
      const route = sceneSpeechRoute(candidate.owner, candidate.cards, selection, false);
      const effective = selection.engine === "mlx" ? localH3Shared().renderSelection(selection, route) : selection;
      const tool = sceneVideoTool(selection, route.operation, false, route);
      if (!tool) return unknown("No adapter for the combined operation.");
      if (tool === "astra_genai_scene" && !GENAI_SCENE_MODELS.includes(String(selection.model)))
        return unknown("Unsupported scene model.");
      if (explicit.size && !explicit.has(tool)) return conflict("The combined operation would change an explicit tool.");
      const joinVoice = voicePolicy(tool, effective, route, board, nativeSpeech);
      const fps = candidate.owner.videoDirection?.fps ?? slots[0].fps ?? slots[0].frameRate ?? 24;
      const args = bindSelection(tool, { fps, frameRate: fps }, selection, route);
      const h3Extend = !!candidate.owner.videoDirection?.continuation || slots.some((v) => v.continuation);
      let { maxSeconds } = assessVideoDuration(tool, { ...args, h3Extend });
      if (maxSeconds && tool === "astra_genai_scene" && selection.model === "minimax-h3") {
        maxSeconds = joinBudget(maxSeconds, exitHandleSeconds(candidate.owner), fps);
        if (maxSeconds <= 0) return conflict("The outgoing transition consumes the available frames.");
      }
      const facts = { shotIds, tool, operation: route.operation, fps, maxSeconds, joinVoice };
      if (!maxSeconds || takes.some((t) => t.owner.videoDirection?.continuation || t.owner.videoDirection?.audio || t.owner.videoDirection?.sourceVideoPath || t.owner.videoDirection?.motionReferencePaths?.length) || slots.some((v) => v.continuation || v.sourceVideoPath || v.motionReferencePaths?.length))
        return { ...facts, status: "unknown", reason: "Confirm the combined operation and media inputs." };
      const changed = takes.some((t) => {
        const r = sceneSpeechRoute(t.owner, t.cards, selection, false);
        return sceneVideoTool(selection, r.operation, false, r) !== tool;
      });
      if (changed && (selection.operation && selection.operation !== route.operation || !compatibleReferences(tool, effective, candidate)))
        return { ...facts, status: "unknown", reason: "Check the combined picture and reference inputs." };
      return { ...facts, status: "verified" };
    } catch (error) {
      return unknown(error.message);
    }
  };
}
function compatibleReferences(tool, selection, candidate) {
  const { owner, cards } = candidate;
  const entry = load3("../../skills/_shared/video-catalog.json").adapters.find((row) => row.tool === tool);
  const inputs = entry?.pictureInputs?.[selection.model ?? "*"] ?? entry?.pictureInputs?.["*"];
  if (!inputs) return false;
  const images = /* @__PURE__ */ new Set();
  for (const [i, c] of cards.entries()) {
    const v = c.visual;
    if (c.timeline || v?.references?.length || v?.characterInputs?.length || v?.frames?.start && i || v?.frames?.end && (i !== cards.length - 1 || !inputs.end)) return false;
    if (c.referenceImage) images.add(c.referenceImage);
    for (const frame of c.visual?.guideFrames ?? []) if (frame.path) images.add(frame.path);
  }
  if (images.size && inputs.start === "none") return false;
  return images.size + (owner.speakerReferences?.length ?? 0) <= inputs.slots;
}
function sceneTimingContext(board, episode, only) {
  const { LOCAL_DESKTOP_ENGINE } = timingCatalog();
  const reader = load3(shared);
  let snapshot, nativeSpeech = false;
  let selectionError;
  try {
    const frozen = reader.readVideoSnapshot(episode);
    snapshot = frozen?.config.models.video;
    nativeSpeech = reader.nativeSpeechSelected(episode, frozen);
    if (!snapshot && (board.STORY?.scenePlaceVersion === 1 || shotVideo().isShotVideo(board))) {
      try {
        snapshot = requireReadyProject(episode).config?.models?.video;
      } catch {
      }
    }
  } catch (error) {
    selectionError = error.message;
  }
  const { resolveVideoChoice, videoSlot } = load3("../../skills/storyboard/references/production-mode.js");
  const { sceneSpeechRoute } = load3("../../skills/_shared/scene-cast.js");
  const { shotCoverageSeconds } = load3(structurePath);
  const { suppliedFootage } = load3("../../skills/storyboard/references/render-routing.js");
  const stillsOnly = ["no_video", "stills_only"].includes(String(board.PRODUCTION?.mode));
  const owners = board.STRUCTURE?.scenes;
  if (!Array.isArray(owners) || !Array.isArray(board.SCENES)) return { rows: [] };
  const takes = owners.filter((owner) => owner && (only === void 0 || owner.no === only)).flatMap((owner) => {
    try {
      const grouping = load3("../../skills/storyboard/references/shot-groups.js").readGroups(episode, owner.no);
      const units = sceneParts().sceneUnits(board, owner, (board.SCENES ?? []).filter((card) => card?.scene === owner.no), grouping);
      if (units.length) return units.map(({ key }) => {
        const view = sceneParts().partView(board, owner.no, key, grouping);
        return { view, owner: view.STRUCTURE.scenes.find((row) => row.no === owner.no), part: key };
      });
    } catch {
    }
    return [{ view: board, owner, part: void 0 }];
  });
  const projected = /* @__PURE__ */ new Map();
  const rows = takes.flatMap(({ view: board2, owner, part }) => {
    const members = (board2.SCENES ?? []).filter((card) => card?.scene === owner.no && (!owner.render || !["outro", "broll"].includes(card.type)));
    const cards = members.filter((card) => (!owner.render || !suppliedFootage(card)) && (card.shot?.render?.mode === "generated_video" || !stillsOnly && !card.shot?.render?.mode));
    if (!cards.length || cards.every((card) => suppliedFootage(card))) return [];
    const shotIds = members.map((card) => card.id);
    const take = { owner, cards };
    for (const card of cards) if (card.id) projected.set(card.id, take);
    const fps = owner.videoDirection?.fps ?? 24;
    const durations = members.map((card) => shotCoverageSeconds(card, fps));
    const sum = durations.reduce((total, n) => total + (n ?? 0), 0);
    const knownSeconds = Number(sum.toFixed(9));
    const base = { sceneNo: owner.no, ...part ? { part } : {}, shotIds, knownSeconds };
    const where = "scene " + takeKey(owner.no, part);
    if (cards.length !== members.length)
      return [{ ...base, status: "mixed_media", maxSeconds: null, reason: "This scene includes footage on a separate edit route." }];
    let finding;
    try {
      if (selectionError) throw new Error(selectionError);
      const choices = cards.map((card) => resolveVideoChoice(board2.PRODUCTION ?? {}, card, snapshot).selection);
      const selection = choices[0];
      if (choices.some((choice) => !sameSelection(choice, selection))) {
        throw new Error("scene_video_selection_conflict: scene members select different video models or operations");
      }
      const route = sceneSpeechRoute(owner, cards, selection, false);
      const effective = selection.engine === "mlx" ? localH3Shared().renderSelection(selection, route) : selection;
      const tool = sceneVideoTool(selection, route.operation, false, route);
      if (tool === "astra_genai_scene" && !GENAI_SCENE_MODELS.includes(String(selection.model)))
        throw new Error("scene_mode_model_unsupported: " + selection.model);
      const joinVoice = voicePolicy(tool, effective, route, board2, nativeSpeech);
      const video = videoSlot(cards[0]);
      const args = tool ? bindSelection(tool, {
        fps: owner.videoDirection?.fps ?? video?.fps ?? video?.frameRate ?? fps,
        frameRate: owner.videoDirection?.fps ?? video?.frameRate ?? fps
      }, selection, route) : {};
      const pacing = tool === "astra_genai_scene" && selection.model === "minimax-h3" ? owner.videoDirection?.h3Pacing : void 0;
      const h3 = tool === "astra_genai_scene" && selection.model === "minimax-h3";
      const h3Extend = h3 && Boolean(owner.videoDirection?.continuation || cards.some((card) => card.visual?.video?.continuation));
      const handle = h3 ? exitHandleSeconds(owner) : 0;
      const body = Math.max(pacing?.seconds ?? owner.videoDirection?.durationSeconds ?? 0, sum);
      const requested = h3 && (pacing || handle) ? (h3Extend ? genaiExtendFrames(Math.ceil(body * fps - 1e-6) + Math.ceil(handle * fps), true) : genaiSceneFrames(Math.ceil(body * fps - 1e-6) + Math.ceil(handle * fps), selection.model, true)) / fps : body;
      const exact = Math.round(requested * fps) / fps;
      const need = Math.abs(requested - exact) <= Number.EPSILON * Math.max(1, requested) * cards.length ? exact : requested;
      const fit = assessVideoDuration(tool ?? "", h3Extend ? { ...args, h3Extend: true } : args, need > 0 ? need : void 0);
      if (fit.status === "split_required") {
        let run = 0;
        const starts = durations.flatMap((seconds, i) => {
          const start = i && run <= fit.maxSeconds && !actionExchanges().exchangeAt(owner, cards, i) ? [shotIds[i] + " (A " + Number(run.toFixed(2)) + " s)"] : [];
          run += seconds ?? 0;
          return start;
        });
        finding = {
          level: "bad",
          code: "scene_duration_exceeded",
          where,
          what: "scene_duration_exceeded: " + where + " (" + shotIds.join(", ") + ") needs at least " + knownSeconds + "s" + (handle ? " plus " + handle + "s of outgoing picture" : "") + "; " + (selection.model ?? selection.engine) + " allows " + fit.maxSeconds + "s for one request. " + (part && shotVideo().isShotVideo(board2) ? "One shot is one model call here: shorten it or cut it into two shots at a completed action." : part ? "Move its part boundaries or add a part with story_scene parts." : "Generate it in parts: give story_scene parts the shot where part B starts, at a completed action, reaction or thought" + (starts.length ? ". Part A fits one call when B starts at " + starts.join(", ") + "." : "."))
        };
      }
      if (part && tool === "astra_genai_scene" && shotVideo().isShotVideo(board2)) {
        const native = h3 && (nativeSpeech || board2.STORY?.shotBoundaryVersion === 1);
        const voices = !native && route.external ? [] : [...new Set(cards.flatMap((card) => card.narration ?? []).filter((line) => line.tts?.trim() && line.speaker && (native || line.delivery !== "voiceover")).map((line) => line.speaker))];
        const { maxReferencedCharacters } = load3("../../skills/_shared/genai-scene-limits.json");
        if (voices.length > maxReferencedCharacters) {
          const what = "scene_cast_exceeded: " + where + " gives lines to " + voices.join(", ") + "; " + selection.model + " voices at most " + maxReferencedCharacters + " speakers in one call, so video_plan refuses it. Split the shot where the speaker changes.";
          finding = finding ? { ...finding, what: finding.what + " " + what } : { level: "warn", code: "scene_cast_exceeded", where, what };
        }
        const quoted = h3 && !finding ? cards.map((card) => ({ id: card.id, ...unplacedLettering(card) })).find((row) => row.camera.length || cards.length === 1 && row.action.length) : void 0;
        if (quoted) {
          const words = (list) => list.map((text) => '"' + text + '"').join(", ");
          const notes = [
            quoted.camera.length && "camera_quotes_text: " + quoted.id + " quotes " + words(quoted.camera) + " in its camera direction or landing, and video_plan can read a quotation there as speech. Describe the line or the object without quotation marks. Quote visible words in the action.",
            cards.length === 1 && quoted.action.length && "visible_text_undeclared: " + quoted.id + " quotes " + words(quoted.action) + " in its action or moments, and prompt_write reads that as speech. List words the viewer reads in shot_prompt.visibleText."
          ].filter((note) => typeof note === "string");
          finding = { level: "warn", code: quoted.camera.length ? "camera_quotes_text" : "visible_text_undeclared", where, what: notes.join(" ") };
        }
      }
      let status = fit.status;
      if (fit.status === "fits") {
        if (!pacing && !owner.videoDirection?.durationSeconds && durations.some((n) => n === void 0)) status = "timing_unknown";
        else if (cards.some((card) => suppliedFootage(card))) status = "mixed_media";
        else if (["astra-genai-desktop", LOCAL_DESKTOP_ENGINE].includes(selection.engine)) status = "limits_unknown";
      }
      return [{
        ...base,
        knownSeconds: Number(need.toFixed(9)),
        engine: selection.engine,
        model: selection.model,
        resolution: selection.resolution,
        fps,
        tool,
        status,
        maxSeconds: fit.maxSeconds,
        ...handle && fit.maxSeconds && { joinMaxSeconds: joinBudget(fit.maxSeconds, handle, fps) },
        ...joinVoice && { joinVoice },
        finding
      }];
    } catch (error) {
      const reason = error.message;
      const code = reason.split(":")[0];
      if (["scene_video_selection_conflict", "scene_video_fps"].includes(code))
        finding = { level: "bad", code, where, what: reason };
      return [{ ...base, status: "not_verified", maxSeconds: null, finding, reason }];
    }
  });
  const index = /* @__PURE__ */ new Map();
  for (const row of rows) for (const id of row.shotIds) {
    const key = JSON.stringify([row.sceneNo, id]);
    const list = index.get(key) ?? [];
    list.push(row);
    index.set(key, list);
  }
  return {
    rows,
    rowsFor: (card) => card.id ? index.get(JSON.stringify([card.scene, card.id])) ?? [] : [],
    resolveJoin: joinResolver(board, projected, snapshot, nativeSpeech, selectionError)
  };
}
function sceneVideoTiming(board, episode, only) {
  return sceneTimingContext(board, episode, only).rows;
}
function joinReview(context, rows = []) {
  const ids = /* @__PURE__ */ new Set();
  const joinContext = { rows, ...context, unverified: (cards) => {
    for (const card of cards) ids.add(card.id ?? "new shot");
  } };
  function notice(where) {
    return !ids.size ? [] : [{
      level: "warn",
      code: "cut_capacity_unverified",
      where,
      what: "cut_capacity_unverified: verify duration, delivery and voice capacity for " + [...ids].join(", ") + " before treating a proposed join as one model request."
    }];
  }
  return { joinContext, notice };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  H3_DIRECT_OPERATIONS,
  H3_DIRECT_TOOLS,
  assessVideoDuration,
  bindSelection,
  joinReview,
  sceneTimingContext,
  sceneVideoTiming,
  sceneVideoTool,
  selectedVideoTool,
  stable
});
