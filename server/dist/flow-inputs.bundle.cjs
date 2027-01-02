const __flowInputsUrl = require('node:url').pathToFileURL(__filename).href;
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

// src/flow-inputs.ts
var flow_inputs_exports = {};
__export(flow_inputs_exports, {
  entries: () => entries,
  episodeCast: () => episodeCast,
  flowInputs: () => flowInputs,
  localSources: () => localSources,
  sheetInventory: () => sheetInventory,
  takePictures: () => takePictures
});
module.exports = __toCommonJS(flow_inputs_exports);

// src/asset-research.ts
var import_node_child_process = require("node:child_process");
var import_node_fs3 = require("node:fs");
var import_node_path3 = __toESM(require("node:path"), 1);

// src/config.ts
var import_node_fs = require("node:fs");
var import_node_os = require("node:os");
var import_node_path = require("node:path");
function loadEnvFile(file = (0, import_node_path.join)(process.env.SNS_TOKEN_DIR || (0, import_node_path.join)((0, import_node_os.homedir)(), ".config", "social-flow"), ".env")) {
  for (const [key, value] of Object.entries(process.env)) {
    if (value && /^\$\{[A-Za-z_][A-Za-z0-9_]*(:-[^}]*)?\}$/.test(value)) delete process.env[key];
  }
  let text2;
  try {
    text2 = (0, import_node_fs.readFileSync)(file, "utf8");
  } catch {
    return [];
  }
  const filled2 = [];
  for (const raw of text2.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).replace(/^export\s+/, "").trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = line.slice(eq + 1).trim();
    const quote = value[0];
    if ((quote === '"' || quote === "'") && value.length >= 2 && value.endsWith(quote)) value = value.slice(1, -1);
    if (process.env[key]) continue;
    process.env[key] = value;
    filled2.push(key);
  }
  return filled2;
}
loadEnvFile();
var config = {
  /** SerpApi key (required by the serp_* research/fact-check tools) — https://serpapi.com/manage-api-key */
  serpApiKey: process.env.SERPAPI_API_KEY || "",
  /** Naver Open API credentials (required by the naver_search tool) — https://developers.naver.com/apps */
  naverClientId: process.env.NAVER_CLIENT_ID || "",
  naverClientSecret: process.env.NAVER_CLIENT_SECRET || "",
  /** data.go.kr auth key (required by datago_file_fetch/datago_api_call — search/detail/download need no auth) */
  dataGoKrApiKey: process.env.DATA_GO_KR_API_KEY || "",
  /** Pexels API key (optional — stock_search skips Pexels without it) — https://www.pexels.com/api/ */
  pexelsApiKey: process.env.PEXELS_API_KEY || "",
  /** Pixabay API key (optional — stock_search skips Pixabay without it) — https://pixabay.com/api/docs/ */
  pixabayApiKey: process.env.PIXABAY_API_KEY || "",
  /** Gemini API key (shared requirement of the tts_* speech and music_* music tools) — https://aistudio.google.com/apikey */
  geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "",
  /** OpenAI API key (required by the gpt_image_* image generation tools) — https://platform.openai.com/api-keys */
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  /** BytePlus ModelArk API key (required by the seedance_* video generation tools) — https://ai.byteplus.com/ark/region:ap-southeast-1/apikey */
  arkApiKey: process.env.ARK_API_KEY || "",
  /** Hosted video vendors (vendor-video.ts): the official LTX API, MiniMax H3, HeyGen Video 1 and Meta Muse Video 2. */
  googleCloudProject: process.env.GOOGLE_CLOUD_PROJECT || "",
  ltxApiKey: process.env.LTX_API_KEY || "",
  minimaxApiKey: process.env.MINIMAX_API_KEY || "",
  heygenApiKey: process.env.HEYGEN_API_KEY || "",
  metaModelApiKey: process.env.META_MODEL_API_KEY || "",
  metaModelBaseUrl: (process.env.META_MODEL_BASE_URL || "https://api.meta.ai/v1").replace(/\/+$/, ""),
  /** fal.ai Queue API key (required by wan_* and kling_* tools, plus kling_voice_register) */
  falApiKey: process.env.FAL_KEY || "",
  falQueueBaseUrl: (process.env.FAL_QUEUE_BASE_URL || "https://queue.fal.run").replace(/\/+$/, ""),
  falRestBaseUrl: (process.env.FAL_REST_BASE_URL || "https://rest.fal.ai").replace(/\/+$/, ""),
  /**
   * Suno API key (required by the suno_* music tools) — https://sunoapi.org/api-key
   *
   * Not an official Suno Inc. key. sunoapi.org (Kie.ai family) is a third-party
   * REST wrapper. Lyria (`music_*`) keeps working on GEMINI_API_KEY without this.
   */
  sunoApiKey: process.env.SUNO_API_KEY || "",
  /**
   * ElevenLabs API key (required by the tts_elevenlabs_* speech tools) — https://elevenlabs.io/app/settings/api-keys
   *
   * The hosted speech lane alongside Gemini (tts_generate).
   * Keys can be restricted per permission — synthesis needs
   * `text_to_speech`, the voice listing needs `voices_read`.
   */
  elevenLabsApiKey: process.env.ELEVENLABS_API_KEY || "",
  /**
   * ASTRA video API key (required by the astra_* video generation tools).
   *
   * The self-hosted LTX lane — our own box, so there is no vendor bill and no vendor
   * policy, but also only one render at a time. The env name has no _API_KEY suffix
   * because that is what the server's operators issue it under.
   */
  astraVideoApiKey: process.env.ASTRA_VIDEO || "",
  /** Unified gateway token; never substitute the legacy ASTRA_VIDEO key. */
  astraGenaiApiKey: process.env.ASTRA_GENAI_API_KEY || "",
  /**
   * YouTube Data API key (youtube_topic_scout's preferred public-query path).
   * Unlike OAuth it doesn't spend your channel's quota. Without it, falls back to
   * channel OAuth (youtube.readonly).
   * https://console.cloud.google.com/apis/credentials
   */
  youtubeApiKey: process.env.YOUTUBE_API_KEY || "",
  requestTimeoutMs: 15e3
};
var snsTokenDir = process.env.SNS_TOKEN_DIR || (0, import_node_path.join)((0, import_node_os.homedir)(), ".config", "social-flow");
var defaultSnsCredentialFiles = {
  THREADS: process.env.THREADS_TOKEN_FILE || (0, import_node_path.join)(snsTokenDir, "threads_token"),
  INSTAGRAM: process.env.INSTAGRAM_TOKEN_FILE || (0, import_node_path.join)(snsTokenDir, "instagram_token"),
  FACEBOOK: process.env.FACEBOOK_PAGE_TOKEN_FILE || (0, import_node_path.join)(snsTokenDir, "facebook_page_token"),
  YOUTUBE: process.env.YOUTUBE_OAUTH_FILE || (0, import_node_path.join)(snsTokenDir, "youtube-oauth-client.json"),
  TIKTOK: process.env.TIKTOK_OAUTH_FILE || (0, import_node_path.join)(snsTokenDir, "tiktok-oauth.json")
};
var disabledToolsFile = (0, import_node_path.join)(snsTokenDir, "disabled-tools.json");
function disabledToolPatterns(file = disabledToolsFile) {
  let raw;
  try {
    raw = (0, import_node_fs.readFileSync)(file, "utf8");
  } catch {
    return [];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every((entry) => typeof entry === "string")) {
      throw new Error("expected a JSON array of strings");
    }
    return parsed;
  } catch (error) {
    console.error(
      `[social-flow] ${file} ignored (${error instanceof Error ? error.message : String(error)}) \u2014 write a JSON array of tool names, e.g. ["seedance_*"]`
    );
    return [];
  }
}

// src/image-media.ts
var import_node_crypto = require("node:crypto");
var import_node_fs2 = require("node:fs");
function imageMetadata(bytes) {
  let width = 0, height = 0, mimeType = "";
  if (bytes.length >= 33 && bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")) && bytes.toString("ascii", 12, 16) === "IHDR") {
    width = bytes.readUInt32BE(16);
    height = bytes.readUInt32BE(20);
    mimeType = "image/png";
  } else if (bytes.length > 12 && bytes[0] === 255 && bytes[1] === 216) {
    mimeType = "image/jpeg";
    for (let i = 2; i + 8 < bytes.length; ) {
      if (bytes[i] !== 255) break;
      const marker = bytes[i + 1];
      if (marker === 255) {
        i++;
        continue;
      }
      if (marker === 217 || marker === 218) break;
      const length = bytes.readUInt16BE(i + 2);
      if (length < 2 || i + 2 + length > bytes.length) break;
      if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) {
        height = bytes.readUInt16BE(i + 5);
        width = bytes.readUInt16BE(i + 7);
        break;
      }
      i += 2 + length;
    }
  } else if (bytes.length >= 30 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    mimeType = "image/webp";
    const kind = bytes.toString("ascii", 12, 16);
    if (kind === "VP8X") {
      width = bytes.readUIntLE(24, 3) + 1;
      height = bytes.readUIntLE(27, 3) + 1;
    }
    if (kind === "VP8L" && bytes[20] === 47) {
      const bits = bytes.readUInt32LE(21);
      width = (bits & 16383) + 1;
      height = (bits >>> 14 & 16383) + 1;
    }
    if (kind === "VP8 " && bytes.subarray(23, 26).equals(Buffer.from([157, 1, 42]))) {
      width = bytes.readUInt16LE(26) & 16383;
      height = bytes.readUInt16LE(28) & 16383;
    }
  }
  if (!width || !height) throw new Error("image_invalid: expected a readable PNG, JPEG or WebP header");
  return { width, height, mimeType, bytes: bytes.length, sha256: (0, import_node_crypto.createHash)("sha256").update(bytes).digest("hex") };
}
function readImageMetadata(file) {
  return imageMetadata((0, import_node_fs2.readFileSync)(file));
}

// src/prompt-language.ts
var import_node_module = require("node:module");
var QUOTED_SEGMENT = /"[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|«[^»\n]*»|‘[^\n]*?’(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])'[^\n]*?'(?![\p{L}\p{N}])/gu;
var delimiters = [['"', '"'], ["\u201C", "\u201D"], ["\u300C", "\u300D"], ["\u300E", "\u300F"], ["\xAB", "\xBB"], ["\u2018", "\u2019"], ["'", "'"]];
function* quotedSegments(prompt, lines = []) {
  const literals = [...new Set(lines.filter(Boolean))].sort((a, b) => b.length - a.length).flatMap((line) => delimiters.map(([open, close]) => (open + line + close).replace(/[$.*+?^{}()|[\]\\]/g, "\\$&")));
  const pattern = literals.length ? new RegExp(literals.join("|") + "|" + QUOTED_SEGMENT.source, "gu") : QUOTED_SEGMENT;
  for (const quote of prompt.matchAll(pattern)) {
    if (/^['‘]n['’]$/i.test(quote[0]) && /\brock[ \t]+$/i.test(prompt.slice(0, quote.index)) && /^[ \t]+roll\b/i.test(prompt.slice(quote.index + quote[0].length))) continue;
    yield quote;
  }
}
var NON_LATIN_RUN = /[^\P{L}\p{Script=Latin}]+(?:[ \t]+[^\P{L}\p{Script=Latin}]+)*/u;
function nonEnglishOutsideQuotes(prompt, lines = []) {
  let start = 0;
  for (const quote of quotedSegments(prompt, lines)) {
    const outside = prompt.slice(start, quote.index).match(NON_LATIN_RUN);
    if (outside) return outside[0];
    start = quote.index + quote[0].length;
  }
  const match = prompt.slice(start).match(NON_LATIN_RUN);
  return match ? match[0] : null;
}
var load = (0, import_node_module.createRequire)(__flowInputsUrl);

// src/routing-files.ts
var import_node_path2 = __toESM(require("node:path"), 1);
var import_node_crypto2 = require("node:crypto");
function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, stable(v)]));
  return value;
}
var routingHash = (value) => (0, import_node_crypto2.createHash)("sha256").update(JSON.stringify(stable(value))).digest("hex");
function withinDirectory(root, file) {
  const relative2 = import_node_path2.default.relative(root, file);
  return relative2 === "" || !relative2.startsWith(".." + import_node_path2.default.sep) && relative2 !== ".." && !import_node_path2.default.isAbsolute(relative2);
}

// src/tool-gate.ts
var ALLOW_VAR = "SOCIAL_FLOW_TOOLS";
var DENY_VAR = "SOCIAL_FLOW_DISABLE_TOOLS";
var FLAGS_VAR = "SOCIAL_FLOW_TOOL_FLAGS";
var TOOL_VAR_PREFIX = "SOCIAL_FLOW_TOOL_";
var TRUE_VALUES = /* @__PURE__ */ new Set(["1", "true", "on", "yes", "enable", "enabled"]);
var FALSE_VALUES = /* @__PURE__ */ new Set(["0", "false", "off", "no", "disable", "disabled"]);
function read(env, key) {
  if (Object.prototype.hasOwnProperty.call(env, key)) return env[key];
  const upper = key.toUpperCase();
  if (upper !== key && Object.prototype.hasOwnProperty.call(env, upper)) return env[upper];
  return void 0;
}
function parsePatternList(raw) {
  if (!raw) return [];
  return raw.split(/[,\s]+/).map((item) => item.trim()).filter((item) => item.length > 0);
}
function toolOverrideVar(name) {
  return `${TOOL_VAR_PREFIX}${name.toUpperCase()}`;
}
function matchesPattern(name, pattern) {
  const needle = name.toLowerCase();
  const pat = pattern.trim().toLowerCase();
  if (!pat) return false;
  if (pat === "*") return true;
  if (pat.endsWith("*") && !pat.slice(0, -1).includes("*")) {
    return needle.startsWith(pat.slice(0, -1));
  }
  return needle === pat;
}
function matchesJsonPattern(name, pattern) {
  return pattern.endsWith("*") ? name.startsWith(pattern.slice(0, -1)) : name === pattern;
}
function listMatches(name, patterns) {
  return patterns.some((pattern) => matchesPattern(name, pattern));
}
function parseFlag(raw, source) {
  const value = raw.trim().toLowerCase();
  if (TRUE_VALUES.has(value)) return true;
  if (FALSE_VALUES.has(value)) return false;
  throw new Error(`Invalid ${source}="${raw}" \u2014 use 1/0, on/off, or true/false.`);
}
function parseToolFlags(raw) {
  const out = /* @__PURE__ */ new Map();
  if (!raw || !raw.trim()) return out;
  for (const item of parsePatternList(raw)) {
    const eq = item.indexOf("=");
    if (eq <= 0 || eq === item.length - 1) {
      throw new Error(
        `Invalid ${FLAGS_VAR} entry "${item}" \u2014 use name=on|off (example: suno_generate=0,seedance_*=off).`
      );
    }
    const key = item.slice(0, eq).trim();
    const value = item.slice(eq + 1).trim();
    out.set(key, value);
  }
  return out;
}
function flagFor(name, flags) {
  let prefixHit;
  for (const [pattern, raw] of flags) {
    if (!matchesPattern(name, pattern)) continue;
    const exact = pattern.toLowerCase() === name.toLowerCase();
    if (exact) return { pattern, raw };
    if (!prefixHit) prefixHit = { pattern, raw };
  }
  return prefixHit;
}
function resolveToolGate(name, opts = {}) {
  const env = opts.env ?? process.env;
  const jsonPatterns = opts.jsonPatterns ?? [];
  const jsonFile = opts.jsonFile;
  const overrideRaw = read(env, toolOverrideVar(name));
  if (overrideRaw !== void 0 && overrideRaw.trim() !== "") {
    const enabled = parseFlag(overrideRaw, toolOverrideVar(name));
    return {
      enabled,
      source: "override",
      reason: enabled ? `${toolOverrideVar(name)}=${overrideRaw.trim()}` : `${toolOverrideVar(name)}=${overrideRaw.trim()} (per-tool off)`
    };
  }
  const flags = parseToolFlags(read(env, FLAGS_VAR));
  const flag = flagFor(name, flags);
  if (flag) {
    const enabled = parseFlag(flag.raw, `${FLAGS_VAR}:${flag.pattern}`);
    return {
      enabled,
      source: "flag",
      reason: `${FLAGS_VAR} ${flag.pattern}=${flag.raw.trim()}`
    };
  }
  const allow = parsePatternList(read(env, ALLOW_VAR));
  const deny = parsePatternList(read(env, DENY_VAR));
  if (allow.length > 0 && !listMatches(name, allow)) {
    return { enabled: false, source: "allowlist", reason: `${ALLOW_VAR} allowlist does not include ${name}` };
  }
  if (deny.length > 0 && listMatches(name, deny)) {
    return { enabled: false, source: "denylist", reason: `${DENY_VAR} matches ${name}` };
  }
  const jsonHit = jsonPatterns.find((pattern) => matchesJsonPattern(name, pattern));
  if (jsonHit !== void 0) {
    const where = jsonFile ? `${jsonFile}` : "disabled-tools.json";
    return { enabled: false, source: "json", reason: `${where} matches ${jsonHit}` };
  }
  if (allow.length > 0) {
    return { enabled: true, source: "allowlist", reason: `${ALLOW_VAR} allowlist` };
  }
  return { enabled: true, source: "default", reason: "default on" };
}

// src/asset-research.ts
var filled = (s) => typeof s === "string" && !!s.trim();
var consentFile = (dir) => import_node_path3.default.join(dir, ".asset-search.json");
function assetSearchStatus(dir) {
  const enabled = (name) => resolveToolGate(name, { jsonPatterns: disabledToolPatterns() }).enabled;
  const available = filled(config.serpApiKey) && enabled("serp_image_search") || filled(config.naverClientId) && filled(config.naverClientSecret) && enabled("naver_search");
  const file = consentFile(dir);
  const saved = (0, import_node_fs3.existsSync)(file) ? JSON.parse((0, import_node_fs3.readFileSync)(file, "utf8")) : void 0;
  const waived = !!(saved?.directory === (0, import_node_fs3.realpathSync)(dir) && saved.action === "skip" && saved.hostSearchUnavailable === true && saved.confirmWithoutSearch === true && filled(saved.reason) && filled(saved.userReply));
  return { available, waived, next: waived ? "continue_without_search" : available ? "search" : "use_host_search_or_ask_user_once" };
}
var samples = /* @__PURE__ */ new Map();
function sample(file, hash2) {
  const hit = samples.get(hash2);
  if (hit) return hit;
  const pixels = (0, import_node_child_process.execFileSync)("ffmpeg", [
    "-nostdin",
    "-v",
    "error",
    "-xerror",
    "-abort_on",
    "empty_output",
    "-protocol_whitelist",
    "file,pipe",
    "-i",
    file,
    "-frames:v",
    "1",
    "-vf",
    "scale=32:32:flags=area",
    "-pix_fmt",
    "rgb24",
    "-f",
    "rawvideo",
    "pipe:1"
  ], { timeout: 3e4, stdio: ["ignore", "pipe", "pipe"] });
  if (pixels.length !== 32 * 32 * 3) throw Error("empty frame");
  if (samples.size >= 512) samples.clear();
  samples.set(hash2, pixels);
  return pixels;
}
function nearDuplicate(a, b) {
  let distance = 0;
  for (let i = 0; i < a.length; i++) distance += Math.abs(a[i] - b[i]);
  return distance / a.length < 3;
}
function checkedAssetResearch(entry, boardDir, decisionDir = boardDir) {
  const record = entry.research;
  const missing = (detail) => {
    throw new Error("asset_research_required: " + entry.id + " needs " + detail + ". Search and inspect three distinct real pictures per prop, outfit or background. Record query, sources[{url,image,observed}] and observed. If no search tool exists, check storyboard_read level=assets and ask once before saving assetSearch.");
  };
  if ((entry.research === void 0 || entry.research === "none") && assetSearchStatus(decisionDir).waived) return;
  if (!filled(record?.query)) return missing("the image search query");
  if (!filled(record.observed) || nonEnglishOutsideQuotes(record.observed))
    return missing("visual observations in English with any lettering in quotes");
  const pictures = [];
  const views = [];
  const root = (0, import_node_fs3.realpathSync)(boardDir);
  const channel = import_node_path3.default.basename(import_node_path3.default.dirname(import_node_path3.default.dirname(root))) === "episodes" ? import_node_path3.default.resolve(root, "../../../assets") : void 0;
  for (const source of Array.isArray(record.sources) ? record.sources : []) {
    if (!filled(source?.image) || !filled(source.url) || !/^https?:\/\//i.test(source.url) || !URL.canParse(source.url)) continue;
    if (import_node_path3.default.isAbsolute(source.image)) return missing("a sheet-relative image path");
    const url = new URL(source.url);
    url.hash = "";
    if (url.username || url.password) return missing("a public page URL");
    let file, sha256, pixels;
    try {
      file = (0, import_node_fs3.realpathSync)(import_node_path3.default.resolve(root, source.image));
      if (!withinDirectory(root, file) && !(channel && withinDirectory(channel, file)) || !(0, import_node_fs3.statSync)(file).isFile()) throw Error();
      const meta = readImageMetadata(file);
      sha256 = meta.sha256;
      pixels = sample(file, sha256);
    } catch {
      return missing("a decodable real reference picture at " + source.image);
    }
    if (!filled(source.observed)) return missing("an observation from each inspected picture");
    if (views.some((view) => nearDuplicate(view, pixels))) continue;
    views.push(pixels);
    pictures.push({ url: url.href, file, sha256, observed: source.observed.trim() });
  }
  if (pictures.length < 3) return missing("three distinct inspected web images (" + pictures.length + "/3)");
  return { assetId: entry.id, query: record.query, observed: record.observed.trim(), pictures };
}

// src/asset-coverage.ts
var import_node_module2 = require("node:module");
var continuity = () => (0, import_node_module2.createRequire)(__flowInputsUrl)("../../skills/storyboard/references/prop-continuity.js");
function currentPropPicture(board, card, row) {
  const entry = row;
  const index = board.SCENES?.findIndex((c) => c.id === card?.id) ?? -1;
  const snap = index >= 0 && entry.references?.length ? continuity().snapshot(board, index, [entry.id], { lenient: true })[0] : void 0;
  return propPicture(entry, snap);
}
function propPicture(entry, snapshot) {
  const refs = entry.references ?? [];
  return snapshot?.references[0]?.path ?? refs.find((r) => r.version === entry.appearanceVersion && !r.condition)?.path ?? entry.imageUrl ?? refs[0]?.path;
}

// node_modules/zod/v3/external.js
var external_exports = {};
__export(external_exports, {
  BRAND: () => BRAND,
  DIRTY: () => DIRTY,
  EMPTY_PATH: () => EMPTY_PATH,
  INVALID: () => INVALID,
  NEVER: () => NEVER,
  OK: () => OK,
  ParseStatus: () => ParseStatus,
  Schema: () => ZodType,
  ZodAny: () => ZodAny,
  ZodArray: () => ZodArray,
  ZodBigInt: () => ZodBigInt,
  ZodBoolean: () => ZodBoolean,
  ZodBranded: () => ZodBranded,
  ZodCatch: () => ZodCatch,
  ZodDate: () => ZodDate,
  ZodDefault: () => ZodDefault,
  ZodDiscriminatedUnion: () => ZodDiscriminatedUnion,
  ZodEffects: () => ZodEffects,
  ZodEnum: () => ZodEnum,
  ZodError: () => ZodError,
  ZodFirstPartyTypeKind: () => ZodFirstPartyTypeKind,
  ZodFunction: () => ZodFunction,
  ZodIntersection: () => ZodIntersection,
  ZodIssueCode: () => ZodIssueCode,
  ZodLazy: () => ZodLazy,
  ZodLiteral: () => ZodLiteral,
  ZodMap: () => ZodMap,
  ZodNaN: () => ZodNaN,
  ZodNativeEnum: () => ZodNativeEnum,
  ZodNever: () => ZodNever,
  ZodNull: () => ZodNull,
  ZodNullable: () => ZodNullable,
  ZodNumber: () => ZodNumber,
  ZodObject: () => ZodObject,
  ZodOptional: () => ZodOptional,
  ZodParsedType: () => ZodParsedType,
  ZodPipeline: () => ZodPipeline,
  ZodPromise: () => ZodPromise,
  ZodReadonly: () => ZodReadonly,
  ZodRecord: () => ZodRecord,
  ZodSchema: () => ZodType,
  ZodSet: () => ZodSet,
  ZodString: () => ZodString,
  ZodSymbol: () => ZodSymbol,
  ZodTransformer: () => ZodEffects,
  ZodTuple: () => ZodTuple,
  ZodType: () => ZodType,
  ZodUndefined: () => ZodUndefined,
  ZodUnion: () => ZodUnion,
  ZodUnknown: () => ZodUnknown,
  ZodVoid: () => ZodVoid,
  addIssueToContext: () => addIssueToContext,
  any: () => anyType,
  array: () => arrayType,
  bigint: () => bigIntType,
  boolean: () => booleanType,
  coerce: () => coerce,
  custom: () => custom,
  date: () => dateType,
  datetimeRegex: () => datetimeRegex,
  defaultErrorMap: () => en_default,
  discriminatedUnion: () => discriminatedUnionType,
  effect: () => effectsType,
  enum: () => enumType,
  function: () => functionType,
  getErrorMap: () => getErrorMap,
  getParsedType: () => getParsedType,
  instanceof: () => instanceOfType,
  intersection: () => intersectionType,
  isAborted: () => isAborted,
  isAsync: () => isAsync,
  isDirty: () => isDirty,
  isValid: () => isValid,
  late: () => late,
  lazy: () => lazyType,
  literal: () => literalType,
  makeIssue: () => makeIssue,
  map: () => mapType,
  nan: () => nanType,
  nativeEnum: () => nativeEnumType,
  never: () => neverType,
  null: () => nullType,
  nullable: () => nullableType,
  number: () => numberType,
  object: () => objectType,
  objectUtil: () => objectUtil,
  oboolean: () => oboolean,
  onumber: () => onumber,
  optional: () => optionalType,
  ostring: () => ostring,
  pipeline: () => pipelineType,
  preprocess: () => preprocessType,
  promise: () => promiseType,
  quotelessJson: () => quotelessJson,
  record: () => recordType,
  set: () => setType,
  setErrorMap: () => setErrorMap,
  strictObject: () => strictObjectType,
  string: () => stringType,
  symbol: () => symbolType,
  transformer: () => effectsType,
  tuple: () => tupleType,
  undefined: () => undefinedType,
  union: () => unionType,
  unknown: () => unknownType,
  util: () => util,
  void: () => voidType
});

// node_modules/zod/v3/helpers/util.js
var util;
(function(util2) {
  util2.assertEqual = (_) => {
  };
  function assertIs(_arg) {
  }
  util2.assertIs = assertIs;
  function assertNever(_x) {
    throw new Error();
  }
  util2.assertNever = assertNever;
  util2.arrayToEnum = (items) => {
    const obj = {};
    for (const item of items) {
      obj[item] = item;
    }
    return obj;
  };
  util2.getValidEnumValues = (obj) => {
    const validKeys = util2.objectKeys(obj).filter((k) => typeof obj[obj[k]] !== "number");
    const filtered = {};
    for (const k of validKeys) {
      filtered[k] = obj[k];
    }
    return util2.objectValues(filtered);
  };
  util2.objectValues = (obj) => {
    return util2.objectKeys(obj).map(function(e) {
      return obj[e];
    });
  };
  util2.objectKeys = typeof Object.keys === "function" ? (obj) => Object.keys(obj) : (object3) => {
    const keys2 = [];
    for (const key in object3) {
      if (Object.prototype.hasOwnProperty.call(object3, key)) {
        keys2.push(key);
      }
    }
    return keys2;
  };
  util2.find = (arr, checker) => {
    for (const item of arr) {
      if (checker(item))
        return item;
    }
    return void 0;
  };
  util2.isInteger = typeof Number.isInteger === "function" ? (val) => Number.isInteger(val) : (val) => typeof val === "number" && Number.isFinite(val) && Math.floor(val) === val;
  function joinValues(array, separator = " | ") {
    return array.map((val) => typeof val === "string" ? `'${val}'` : val).join(separator);
  }
  util2.joinValues = joinValues;
  util2.jsonStringifyReplacer = (_, value) => {
    if (typeof value === "bigint") {
      return value.toString();
    }
    return value;
  };
})(util || (util = {}));
var objectUtil;
(function(objectUtil2) {
  objectUtil2.mergeShapes = (first, second) => {
    return {
      ...first,
      ...second
      // second overwrites first
    };
  };
})(objectUtil || (objectUtil = {}));
var ZodParsedType = util.arrayToEnum([
  "string",
  "nan",
  "number",
  "integer",
  "float",
  "boolean",
  "date",
  "bigint",
  "symbol",
  "function",
  "undefined",
  "null",
  "array",
  "object",
  "unknown",
  "promise",
  "void",
  "never",
  "map",
  "set"
]);
var getParsedType = (data) => {
  const t = typeof data;
  switch (t) {
    case "undefined":
      return ZodParsedType.undefined;
    case "string":
      return ZodParsedType.string;
    case "number":
      return Number.isNaN(data) ? ZodParsedType.nan : ZodParsedType.number;
    case "boolean":
      return ZodParsedType.boolean;
    case "function":
      return ZodParsedType.function;
    case "bigint":
      return ZodParsedType.bigint;
    case "symbol":
      return ZodParsedType.symbol;
    case "object":
      if (Array.isArray(data)) {
        return ZodParsedType.array;
      }
      if (data === null) {
        return ZodParsedType.null;
      }
      if (data.then && typeof data.then === "function" && data.catch && typeof data.catch === "function") {
        return ZodParsedType.promise;
      }
      if (typeof Map !== "undefined" && data instanceof Map) {
        return ZodParsedType.map;
      }
      if (typeof Set !== "undefined" && data instanceof Set) {
        return ZodParsedType.set;
      }
      if (typeof Date !== "undefined" && data instanceof Date) {
        return ZodParsedType.date;
      }
      return ZodParsedType.object;
    default:
      return ZodParsedType.unknown;
  }
};

// node_modules/zod/v3/ZodError.js
var ZodIssueCode = util.arrayToEnum([
  "invalid_type",
  "invalid_literal",
  "custom",
  "invalid_union",
  "invalid_union_discriminator",
  "invalid_enum_value",
  "unrecognized_keys",
  "invalid_arguments",
  "invalid_return_type",
  "invalid_date",
  "invalid_string",
  "too_small",
  "too_big",
  "invalid_intersection_types",
  "not_multiple_of",
  "not_finite"
]);
var quotelessJson = (obj) => {
  const json = JSON.stringify(obj, null, 2);
  return json.replace(/"([^"]+)":/g, "$1:");
};
var ZodError = class _ZodError extends Error {
  get errors() {
    return this.issues;
  }
  constructor(issues) {
    super();
    this.issues = [];
    this.addIssue = (sub) => {
      this.issues = [...this.issues, sub];
    };
    this.addIssues = (subs = []) => {
      this.issues = [...this.issues, ...subs];
    };
    const actualProto = new.target.prototype;
    if (Object.setPrototypeOf) {
      Object.setPrototypeOf(this, actualProto);
    } else {
      this.__proto__ = actualProto;
    }
    this.name = "ZodError";
    this.issues = issues;
  }
  format(_mapper) {
    const mapper = _mapper || function(issue) {
      return issue.message;
    };
    const fieldErrors = { _errors: [] };
    const processError = (error) => {
      for (const issue of error.issues) {
        if (issue.code === "invalid_union") {
          issue.unionErrors.map(processError);
        } else if (issue.code === "invalid_return_type") {
          processError(issue.returnTypeError);
        } else if (issue.code === "invalid_arguments") {
          processError(issue.argumentsError);
        } else if (issue.path.length === 0) {
          fieldErrors._errors.push(mapper(issue));
        } else {
          let curr = fieldErrors;
          let i = 0;
          while (i < issue.path.length) {
            const el = issue.path[i];
            const terminal = i === issue.path.length - 1;
            if (!terminal) {
              curr[el] = curr[el] || { _errors: [] };
            } else {
              curr[el] = curr[el] || { _errors: [] };
              curr[el]._errors.push(mapper(issue));
            }
            curr = curr[el];
            i++;
          }
        }
      }
    };
    processError(this);
    return fieldErrors;
  }
  static assert(value) {
    if (!(value instanceof _ZodError)) {
      throw new Error(`Not a ZodError: ${value}`);
    }
  }
  toString() {
    return this.message;
  }
  get message() {
    return JSON.stringify(this.issues, util.jsonStringifyReplacer, 2);
  }
  get isEmpty() {
    return this.issues.length === 0;
  }
  flatten(mapper = (issue) => issue.message) {
    const fieldErrors = {};
    const formErrors = [];
    for (const sub of this.issues) {
      if (sub.path.length > 0) {
        const firstEl = sub.path[0];
        fieldErrors[firstEl] = fieldErrors[firstEl] || [];
        fieldErrors[firstEl].push(mapper(sub));
      } else {
        formErrors.push(mapper(sub));
      }
    }
    return { formErrors, fieldErrors };
  }
  get formErrors() {
    return this.flatten();
  }
};
ZodError.create = (issues) => {
  const error = new ZodError(issues);
  return error;
};

// node_modules/zod/v3/locales/en.js
var errorMap = (issue, _ctx) => {
  let message;
  switch (issue.code) {
    case ZodIssueCode.invalid_type:
      if (issue.received === ZodParsedType.undefined) {
        message = "Required";
      } else {
        message = `Expected ${issue.expected}, received ${issue.received}`;
      }
      break;
    case ZodIssueCode.invalid_literal:
      message = `Invalid literal value, expected ${JSON.stringify(issue.expected, util.jsonStringifyReplacer)}`;
      break;
    case ZodIssueCode.unrecognized_keys:
      message = `Unrecognized key(s) in object: ${util.joinValues(issue.keys, ", ")}`;
      break;
    case ZodIssueCode.invalid_union:
      message = `Invalid input`;
      break;
    case ZodIssueCode.invalid_union_discriminator:
      message = `Invalid discriminator value. Expected ${util.joinValues(issue.options)}`;
      break;
    case ZodIssueCode.invalid_enum_value:
      message = `Invalid enum value. Expected ${util.joinValues(issue.options)}, received '${issue.received}'`;
      break;
    case ZodIssueCode.invalid_arguments:
      message = `Invalid function arguments`;
      break;
    case ZodIssueCode.invalid_return_type:
      message = `Invalid function return type`;
      break;
    case ZodIssueCode.invalid_date:
      message = `Invalid date`;
      break;
    case ZodIssueCode.invalid_string:
      if (typeof issue.validation === "object") {
        if ("includes" in issue.validation) {
          message = `Invalid input: must include "${issue.validation.includes}"`;
          if (typeof issue.validation.position === "number") {
            message = `${message} at one or more positions greater than or equal to ${issue.validation.position}`;
          }
        } else if ("startsWith" in issue.validation) {
          message = `Invalid input: must start with "${issue.validation.startsWith}"`;
        } else if ("endsWith" in issue.validation) {
          message = `Invalid input: must end with "${issue.validation.endsWith}"`;
        } else {
          util.assertNever(issue.validation);
        }
      } else if (issue.validation !== "regex") {
        message = `Invalid ${issue.validation}`;
      } else {
        message = "Invalid";
      }
      break;
    case ZodIssueCode.too_small:
      if (issue.type === "array")
        message = `Array must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `more than`} ${issue.minimum} element(s)`;
      else if (issue.type === "string")
        message = `String must contain ${issue.exact ? "exactly" : issue.inclusive ? `at least` : `over`} ${issue.minimum} character(s)`;
      else if (issue.type === "number")
        message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
      else if (issue.type === "bigint")
        message = `Number must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${issue.minimum}`;
      else if (issue.type === "date")
        message = `Date must be ${issue.exact ? `exactly equal to ` : issue.inclusive ? `greater than or equal to ` : `greater than `}${new Date(Number(issue.minimum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.too_big:
      if (issue.type === "array")
        message = `Array must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `less than`} ${issue.maximum} element(s)`;
      else if (issue.type === "string")
        message = `String must contain ${issue.exact ? `exactly` : issue.inclusive ? `at most` : `under`} ${issue.maximum} character(s)`;
      else if (issue.type === "number")
        message = `Number must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
      else if (issue.type === "bigint")
        message = `BigInt must be ${issue.exact ? `exactly` : issue.inclusive ? `less than or equal to` : `less than`} ${issue.maximum}`;
      else if (issue.type === "date")
        message = `Date must be ${issue.exact ? `exactly` : issue.inclusive ? `smaller than or equal to` : `smaller than`} ${new Date(Number(issue.maximum))}`;
      else
        message = "Invalid input";
      break;
    case ZodIssueCode.custom:
      message = `Invalid input`;
      break;
    case ZodIssueCode.invalid_intersection_types:
      message = `Intersection results could not be merged`;
      break;
    case ZodIssueCode.not_multiple_of:
      message = `Number must be a multiple of ${issue.multipleOf}`;
      break;
    case ZodIssueCode.not_finite:
      message = "Number must be finite";
      break;
    default:
      message = _ctx.defaultError;
      util.assertNever(issue);
  }
  return { message };
};
var en_default = errorMap;

// node_modules/zod/v3/errors.js
var overrideErrorMap = en_default;
function setErrorMap(map) {
  overrideErrorMap = map;
}
function getErrorMap() {
  return overrideErrorMap;
}

// node_modules/zod/v3/helpers/parseUtil.js
var makeIssue = (params) => {
  const { data, path: path4, errorMaps, issueData } = params;
  const fullPath = [...path4, ...issueData.path || []];
  const fullIssue = {
    ...issueData,
    path: fullPath
  };
  if (issueData.message !== void 0) {
    return {
      ...issueData,
      path: fullPath,
      message: issueData.message
    };
  }
  let errorMessage = "";
  const maps = errorMaps.filter((m) => !!m).slice().reverse();
  for (const map of maps) {
    errorMessage = map(fullIssue, { data, defaultError: errorMessage }).message;
  }
  return {
    ...issueData,
    path: fullPath,
    message: errorMessage
  };
};
var EMPTY_PATH = [];
function addIssueToContext(ctx, issueData) {
  const overrideMap = getErrorMap();
  const issue = makeIssue({
    issueData,
    data: ctx.data,
    path: ctx.path,
    errorMaps: [
      ctx.common.contextualErrorMap,
      // contextual error map is first priority
      ctx.schemaErrorMap,
      // then schema-bound map if available
      overrideMap,
      // then global override map
      overrideMap === en_default ? void 0 : en_default
      // then global default map
    ].filter((x) => !!x)
  });
  ctx.common.issues.push(issue);
}
var ParseStatus = class _ParseStatus {
  constructor() {
    this.value = "valid";
  }
  dirty() {
    if (this.value === "valid")
      this.value = "dirty";
  }
  abort() {
    if (this.value !== "aborted")
      this.value = "aborted";
  }
  static mergeArray(status, results) {
    const arrayValue = [];
    for (const s of results) {
      if (s.status === "aborted")
        return INVALID;
      if (s.status === "dirty")
        status.dirty();
      arrayValue.push(s.value);
    }
    return { status: status.value, value: arrayValue };
  }
  static async mergeObjectAsync(status, pairs) {
    const syncPairs = [];
    for (const pair of pairs) {
      const key = await pair.key;
      const value = await pair.value;
      syncPairs.push({
        key,
        value
      });
    }
    return _ParseStatus.mergeObjectSync(status, syncPairs);
  }
  static mergeObjectSync(status, pairs) {
    const finalObject = {};
    for (const pair of pairs) {
      const { key, value } = pair;
      if (key.status === "aborted")
        return INVALID;
      if (value.status === "aborted")
        return INVALID;
      if (key.status === "dirty")
        status.dirty();
      if (value.status === "dirty")
        status.dirty();
      if (key.value !== "__proto__" && (typeof value.value !== "undefined" || pair.alwaysSet)) {
        finalObject[key.value] = value.value;
      }
    }
    return { status: status.value, value: finalObject };
  }
};
var INVALID = Object.freeze({
  status: "aborted"
});
var DIRTY = (value) => ({ status: "dirty", value });
var OK = (value) => ({ status: "valid", value });
var isAborted = (x) => x.status === "aborted";
var isDirty = (x) => x.status === "dirty";
var isValid = (x) => x.status === "valid";
var isAsync = (x) => typeof Promise !== "undefined" && x instanceof Promise;

// node_modules/zod/v3/helpers/errorUtil.js
var errorUtil;
(function(errorUtil2) {
  errorUtil2.errToObj = (message) => typeof message === "string" ? { message } : message || {};
  errorUtil2.toString = (message) => typeof message === "string" ? message : message?.message;
})(errorUtil || (errorUtil = {}));

// node_modules/zod/v3/types.js
var ParseInputLazyPath = class {
  constructor(parent, value, path4, key) {
    this._cachedPath = [];
    this.parent = parent;
    this.data = value;
    this._path = path4;
    this._key = key;
  }
  get path() {
    if (!this._cachedPath.length) {
      if (Array.isArray(this._key)) {
        this._cachedPath.push(...this._path, ...this._key);
      } else {
        this._cachedPath.push(...this._path, this._key);
      }
    }
    return this._cachedPath;
  }
};
var handleResult = (ctx, result) => {
  if (isValid(result)) {
    return { success: true, data: result.value };
  } else {
    if (!ctx.common.issues.length) {
      throw new Error("Validation failed but no issues detected.");
    }
    return {
      success: false,
      get error() {
        if (this._error)
          return this._error;
        const error = new ZodError(ctx.common.issues);
        this._error = error;
        return this._error;
      }
    };
  }
};
function processCreateParams(params) {
  if (!params)
    return {};
  const { errorMap: errorMap2, invalid_type_error, required_error, description } = params;
  if (errorMap2 && (invalid_type_error || required_error)) {
    throw new Error(`Can't use "invalid_type_error" or "required_error" in conjunction with custom error map.`);
  }
  if (errorMap2)
    return { errorMap: errorMap2, description };
  const customMap = (iss, ctx) => {
    const { message } = params;
    if (iss.code === "invalid_enum_value") {
      return { message: message ?? ctx.defaultError };
    }
    if (typeof ctx.data === "undefined") {
      return { message: message ?? required_error ?? ctx.defaultError };
    }
    if (iss.code !== "invalid_type")
      return { message: ctx.defaultError };
    return { message: message ?? invalid_type_error ?? ctx.defaultError };
  };
  return { errorMap: customMap, description };
}
var ZodType = class {
  get description() {
    return this._def.description;
  }
  _getType(input) {
    return getParsedType(input.data);
  }
  _getOrReturnCtx(input, ctx) {
    return ctx || {
      common: input.parent.common,
      data: input.data,
      parsedType: getParsedType(input.data),
      schemaErrorMap: this._def.errorMap,
      path: input.path,
      parent: input.parent
    };
  }
  _processInputParams(input) {
    return {
      status: new ParseStatus(),
      ctx: {
        common: input.parent.common,
        data: input.data,
        parsedType: getParsedType(input.data),
        schemaErrorMap: this._def.errorMap,
        path: input.path,
        parent: input.parent
      }
    };
  }
  _parseSync(input) {
    const result = this._parse(input);
    if (isAsync(result)) {
      throw new Error("Synchronous parse encountered promise.");
    }
    return result;
  }
  _parseAsync(input) {
    const result = this._parse(input);
    return Promise.resolve(result);
  }
  parse(data, params) {
    const result = this.safeParse(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  safeParse(data, params) {
    const ctx = {
      common: {
        issues: [],
        async: params?.async ?? false,
        contextualErrorMap: params?.errorMap
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    const result = this._parseSync({ data, path: ctx.path, parent: ctx });
    return handleResult(ctx, result);
  }
  "~validate"(data) {
    const ctx = {
      common: {
        issues: [],
        async: !!this["~standard"].async
      },
      path: [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    if (!this["~standard"].async) {
      try {
        const result = this._parseSync({ data, path: [], parent: ctx });
        return isValid(result) ? {
          value: result.value
        } : {
          issues: ctx.common.issues
        };
      } catch (err) {
        if (err?.message?.toLowerCase()?.includes("encountered")) {
          this["~standard"].async = true;
        }
        ctx.common = {
          issues: [],
          async: true
        };
      }
    }
    return this._parseAsync({ data, path: [], parent: ctx }).then((result) => isValid(result) ? {
      value: result.value
    } : {
      issues: ctx.common.issues
    });
  }
  async parseAsync(data, params) {
    const result = await this.safeParseAsync(data, params);
    if (result.success)
      return result.data;
    throw result.error;
  }
  async safeParseAsync(data, params) {
    const ctx = {
      common: {
        issues: [],
        contextualErrorMap: params?.errorMap,
        async: true
      },
      path: params?.path || [],
      schemaErrorMap: this._def.errorMap,
      parent: null,
      data,
      parsedType: getParsedType(data)
    };
    const maybeAsyncResult = this._parse({ data, path: ctx.path, parent: ctx });
    const result = await (isAsync(maybeAsyncResult) ? maybeAsyncResult : Promise.resolve(maybeAsyncResult));
    return handleResult(ctx, result);
  }
  refine(check, message) {
    const getIssueProperties = (val) => {
      if (typeof message === "string" || typeof message === "undefined") {
        return { message };
      } else if (typeof message === "function") {
        return message(val);
      } else {
        return message;
      }
    };
    return this._refinement((val, ctx) => {
      const result = check(val);
      const setError = () => ctx.addIssue({
        code: ZodIssueCode.custom,
        ...getIssueProperties(val)
      });
      if (typeof Promise !== "undefined" && result instanceof Promise) {
        return result.then((data) => {
          if (!data) {
            setError();
            return false;
          } else {
            return true;
          }
        });
      }
      if (!result) {
        setError();
        return false;
      } else {
        return true;
      }
    });
  }
  refinement(check, refinementData) {
    return this._refinement((val, ctx) => {
      if (!check(val)) {
        ctx.addIssue(typeof refinementData === "function" ? refinementData(val, ctx) : refinementData);
        return false;
      } else {
        return true;
      }
    });
  }
  _refinement(refinement) {
    return new ZodEffects({
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "refinement", refinement }
    });
  }
  superRefine(refinement) {
    return this._refinement(refinement);
  }
  constructor(def) {
    this.spa = this.safeParseAsync;
    this._def = def;
    this.parse = this.parse.bind(this);
    this.safeParse = this.safeParse.bind(this);
    this.parseAsync = this.parseAsync.bind(this);
    this.safeParseAsync = this.safeParseAsync.bind(this);
    this.spa = this.spa.bind(this);
    this.refine = this.refine.bind(this);
    this.refinement = this.refinement.bind(this);
    this.superRefine = this.superRefine.bind(this);
    this.optional = this.optional.bind(this);
    this.nullable = this.nullable.bind(this);
    this.nullish = this.nullish.bind(this);
    this.array = this.array.bind(this);
    this.promise = this.promise.bind(this);
    this.or = this.or.bind(this);
    this.and = this.and.bind(this);
    this.transform = this.transform.bind(this);
    this.brand = this.brand.bind(this);
    this.default = this.default.bind(this);
    this.catch = this.catch.bind(this);
    this.describe = this.describe.bind(this);
    this.pipe = this.pipe.bind(this);
    this.readonly = this.readonly.bind(this);
    this.isNullable = this.isNullable.bind(this);
    this.isOptional = this.isOptional.bind(this);
    this["~standard"] = {
      version: 1,
      vendor: "zod",
      validate: (data) => this["~validate"](data)
    };
  }
  optional() {
    return ZodOptional.create(this, this._def);
  }
  nullable() {
    return ZodNullable.create(this, this._def);
  }
  nullish() {
    return this.nullable().optional();
  }
  array() {
    return ZodArray.create(this);
  }
  promise() {
    return ZodPromise.create(this, this._def);
  }
  or(option) {
    return ZodUnion.create([this, option], this._def);
  }
  and(incoming) {
    return ZodIntersection.create(this, incoming, this._def);
  }
  transform(transform) {
    return new ZodEffects({
      ...processCreateParams(this._def),
      schema: this,
      typeName: ZodFirstPartyTypeKind.ZodEffects,
      effect: { type: "transform", transform }
    });
  }
  default(def) {
    const defaultValueFunc = typeof def === "function" ? def : () => def;
    return new ZodDefault({
      ...processCreateParams(this._def),
      innerType: this,
      defaultValue: defaultValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodDefault
    });
  }
  brand() {
    return new ZodBranded({
      typeName: ZodFirstPartyTypeKind.ZodBranded,
      type: this,
      ...processCreateParams(this._def)
    });
  }
  catch(def) {
    const catchValueFunc = typeof def === "function" ? def : () => def;
    return new ZodCatch({
      ...processCreateParams(this._def),
      innerType: this,
      catchValue: catchValueFunc,
      typeName: ZodFirstPartyTypeKind.ZodCatch
    });
  }
  describe(description) {
    const This = this.constructor;
    return new This({
      ...this._def,
      description
    });
  }
  pipe(target) {
    return ZodPipeline.create(this, target);
  }
  readonly() {
    return ZodReadonly.create(this);
  }
  isOptional() {
    return this.safeParse(void 0).success;
  }
  isNullable() {
    return this.safeParse(null).success;
  }
};
var cuidRegex = /^c[^\s-]{8,}$/i;
var cuid2Regex = /^[0-9a-z]+$/;
var ulidRegex = /^[0-9A-HJKMNP-TV-Z]{26}$/i;
var uuidRegex = /^[0-9a-fA-F]{8}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{4}\b-[0-9a-fA-F]{12}$/i;
var nanoidRegex = /^[a-z0-9_-]{21}$/i;
var jwtRegex = /^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]*$/;
var durationRegex = /^[-+]?P(?!$)(?:(?:[-+]?\d+Y)|(?:[-+]?\d+[.,]\d+Y$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:(?:[-+]?\d+W)|(?:[-+]?\d+[.,]\d+W$))?(?:(?:[-+]?\d+D)|(?:[-+]?\d+[.,]\d+D$))?(?:T(?=[\d+-])(?:(?:[-+]?\d+H)|(?:[-+]?\d+[.,]\d+H$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:[-+]?\d+(?:[.,]\d+)?S)?)??$/;
var emailRegex = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;
var _emojiRegex = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
var emojiRegex;
var ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
var ipv4CidrRegex = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/(3[0-2]|[12]?[0-9])$/;
var ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/;
var ipv6CidrRegex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
var base64Regex = /^([0-9a-zA-Z+/]{4})*(([0-9a-zA-Z+/]{2}==)|([0-9a-zA-Z+/]{3}=))?$/;
var base64urlRegex = /^([0-9a-zA-Z-_]{4})*(([0-9a-zA-Z-_]{2}(==)?)|([0-9a-zA-Z-_]{3}(=)?))?$/;
var dateRegexSource = `((\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|(02)-(0[1-9]|1\\d|2[0-8])))`;
var dateRegex = new RegExp(`^${dateRegexSource}$`);
function timeRegexSource(args) {
  let secondsRegexSource = `[0-5]\\d`;
  if (args.precision) {
    secondsRegexSource = `${secondsRegexSource}\\.\\d{${args.precision}}`;
  } else if (args.precision == null) {
    secondsRegexSource = `${secondsRegexSource}(\\.\\d+)?`;
  }
  const secondsQuantifier = args.precision ? "+" : "?";
  return `([01]\\d|2[0-3]):[0-5]\\d(:${secondsRegexSource})${secondsQuantifier}`;
}
function timeRegex(args) {
  return new RegExp(`^${timeRegexSource(args)}$`);
}
function datetimeRegex(args) {
  let regex = `${dateRegexSource}T${timeRegexSource(args)}`;
  const opts = [];
  opts.push(args.local ? `Z?` : `Z`);
  if (args.offset)
    opts.push(`([+-]\\d{2}:?\\d{2})`);
  regex = `${regex}(${opts.join("|")})`;
  return new RegExp(`^${regex}$`);
}
function isValidIP(ip, version) {
  if ((version === "v4" || !version) && ipv4Regex.test(ip)) {
    return true;
  }
  if ((version === "v6" || !version) && ipv6Regex.test(ip)) {
    return true;
  }
  return false;
}
function isValidJWT(jwt, alg) {
  if (!jwtRegex.test(jwt))
    return false;
  try {
    const [header] = jwt.split(".");
    if (!header)
      return false;
    const base64 = header.replace(/-/g, "+").replace(/_/g, "/").padEnd(header.length + (4 - header.length % 4) % 4, "=");
    const decoded = JSON.parse(atob(base64));
    if (typeof decoded !== "object" || decoded === null)
      return false;
    if ("typ" in decoded && decoded?.typ !== "JWT")
      return false;
    if (!decoded.alg)
      return false;
    if (alg && decoded.alg !== alg)
      return false;
    return true;
  } catch {
    return false;
  }
}
function isValidCidr(ip, version) {
  if ((version === "v4" || !version) && ipv4CidrRegex.test(ip)) {
    return true;
  }
  if ((version === "v6" || !version) && ipv6CidrRegex.test(ip)) {
    return true;
  }
  return false;
}
var ZodString = class _ZodString extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = String(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.string) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.string,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    const status = new ParseStatus();
    let ctx = void 0;
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        if (input.data.length < check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check.value,
            type: "string",
            inclusive: true,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        if (input.data.length > check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check.value,
            type: "string",
            inclusive: true,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "length") {
        const tooBig = input.data.length > check.value;
        const tooSmall = input.data.length < check.value;
        if (tooBig || tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          if (tooBig) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_big,
              maximum: check.value,
              type: "string",
              inclusive: true,
              exact: true,
              message: check.message
            });
          } else if (tooSmall) {
            addIssueToContext(ctx, {
              code: ZodIssueCode.too_small,
              minimum: check.value,
              type: "string",
              inclusive: true,
              exact: true,
              message: check.message
            });
          }
          status.dirty();
        }
      } else if (check.kind === "email") {
        if (!emailRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "email",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "emoji") {
        if (!emojiRegex) {
          emojiRegex = new RegExp(_emojiRegex, "u");
        }
        if (!emojiRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "emoji",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "uuid") {
        if (!uuidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "uuid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "nanoid") {
        if (!nanoidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "nanoid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cuid") {
        if (!cuidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cuid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cuid2") {
        if (!cuid2Regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cuid2",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "ulid") {
        if (!ulidRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "ulid",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "url") {
        try {
          new URL(input.data);
        } catch {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "url",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "regex") {
        check.regex.lastIndex = 0;
        const testResult = check.regex.test(input.data);
        if (!testResult) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "regex",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "trim") {
        input.data = input.data.trim();
      } else if (check.kind === "includes") {
        if (!input.data.includes(check.value, check.position)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { includes: check.value, position: check.position },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "toLowerCase") {
        input.data = input.data.toLowerCase();
      } else if (check.kind === "toUpperCase") {
        input.data = input.data.toUpperCase();
      } else if (check.kind === "startsWith") {
        if (!input.data.startsWith(check.value)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { startsWith: check.value },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "endsWith") {
        if (!input.data.endsWith(check.value)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: { endsWith: check.value },
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "datetime") {
        const regex = datetimeRegex(check);
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "datetime",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "date") {
        const regex = dateRegex;
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "date",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "time") {
        const regex = timeRegex(check);
        if (!regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_string,
            validation: "time",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "duration") {
        if (!durationRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "duration",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "ip") {
        if (!isValidIP(input.data, check.version)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "ip",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "jwt") {
        if (!isValidJWT(input.data, check.alg)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "jwt",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "cidr") {
        if (!isValidCidr(input.data, check.version)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "cidr",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "base64") {
        if (!base64Regex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "base64",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "base64url") {
        if (!base64urlRegex.test(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            validation: "base64url",
            code: ZodIssueCode.invalid_string,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  _regex(regex, validation, message) {
    return this.refinement((data) => regex.test(data), {
      validation,
      code: ZodIssueCode.invalid_string,
      ...errorUtil.errToObj(message)
    });
  }
  _addCheck(check) {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  email(message) {
    return this._addCheck({ kind: "email", ...errorUtil.errToObj(message) });
  }
  url(message) {
    return this._addCheck({ kind: "url", ...errorUtil.errToObj(message) });
  }
  emoji(message) {
    return this._addCheck({ kind: "emoji", ...errorUtil.errToObj(message) });
  }
  uuid(message) {
    return this._addCheck({ kind: "uuid", ...errorUtil.errToObj(message) });
  }
  nanoid(message) {
    return this._addCheck({ kind: "nanoid", ...errorUtil.errToObj(message) });
  }
  cuid(message) {
    return this._addCheck({ kind: "cuid", ...errorUtil.errToObj(message) });
  }
  cuid2(message) {
    return this._addCheck({ kind: "cuid2", ...errorUtil.errToObj(message) });
  }
  ulid(message) {
    return this._addCheck({ kind: "ulid", ...errorUtil.errToObj(message) });
  }
  base64(message) {
    return this._addCheck({ kind: "base64", ...errorUtil.errToObj(message) });
  }
  base64url(message) {
    return this._addCheck({
      kind: "base64url",
      ...errorUtil.errToObj(message)
    });
  }
  jwt(options) {
    return this._addCheck({ kind: "jwt", ...errorUtil.errToObj(options) });
  }
  ip(options) {
    return this._addCheck({ kind: "ip", ...errorUtil.errToObj(options) });
  }
  cidr(options) {
    return this._addCheck({ kind: "cidr", ...errorUtil.errToObj(options) });
  }
  datetime(options) {
    if (typeof options === "string") {
      return this._addCheck({
        kind: "datetime",
        precision: null,
        offset: false,
        local: false,
        message: options
      });
    }
    return this._addCheck({
      kind: "datetime",
      precision: typeof options?.precision === "undefined" ? null : options?.precision,
      offset: options?.offset ?? false,
      local: options?.local ?? false,
      ...errorUtil.errToObj(options?.message)
    });
  }
  date(message) {
    return this._addCheck({ kind: "date", message });
  }
  time(options) {
    if (typeof options === "string") {
      return this._addCheck({
        kind: "time",
        precision: null,
        message: options
      });
    }
    return this._addCheck({
      kind: "time",
      precision: typeof options?.precision === "undefined" ? null : options?.precision,
      ...errorUtil.errToObj(options?.message)
    });
  }
  duration(message) {
    return this._addCheck({ kind: "duration", ...errorUtil.errToObj(message) });
  }
  regex(regex, message) {
    return this._addCheck({
      kind: "regex",
      regex,
      ...errorUtil.errToObj(message)
    });
  }
  includes(value, options) {
    return this._addCheck({
      kind: "includes",
      value,
      position: options?.position,
      ...errorUtil.errToObj(options?.message)
    });
  }
  startsWith(value, message) {
    return this._addCheck({
      kind: "startsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  endsWith(value, message) {
    return this._addCheck({
      kind: "endsWith",
      value,
      ...errorUtil.errToObj(message)
    });
  }
  min(minLength, message) {
    return this._addCheck({
      kind: "min",
      value: minLength,
      ...errorUtil.errToObj(message)
    });
  }
  max(maxLength, message) {
    return this._addCheck({
      kind: "max",
      value: maxLength,
      ...errorUtil.errToObj(message)
    });
  }
  length(len, message) {
    return this._addCheck({
      kind: "length",
      value: len,
      ...errorUtil.errToObj(message)
    });
  }
  /**
   * Equivalent to `.min(1)`
   */
  nonempty(message) {
    return this.min(1, errorUtil.errToObj(message));
  }
  trim() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "trim" }]
    });
  }
  toLowerCase() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "toLowerCase" }]
    });
  }
  toUpperCase() {
    return new _ZodString({
      ...this._def,
      checks: [...this._def.checks, { kind: "toUpperCase" }]
    });
  }
  get isDatetime() {
    return !!this._def.checks.find((ch) => ch.kind === "datetime");
  }
  get isDate() {
    return !!this._def.checks.find((ch) => ch.kind === "date");
  }
  get isTime() {
    return !!this._def.checks.find((ch) => ch.kind === "time");
  }
  get isDuration() {
    return !!this._def.checks.find((ch) => ch.kind === "duration");
  }
  get isEmail() {
    return !!this._def.checks.find((ch) => ch.kind === "email");
  }
  get isURL() {
    return !!this._def.checks.find((ch) => ch.kind === "url");
  }
  get isEmoji() {
    return !!this._def.checks.find((ch) => ch.kind === "emoji");
  }
  get isUUID() {
    return !!this._def.checks.find((ch) => ch.kind === "uuid");
  }
  get isNANOID() {
    return !!this._def.checks.find((ch) => ch.kind === "nanoid");
  }
  get isCUID() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid");
  }
  get isCUID2() {
    return !!this._def.checks.find((ch) => ch.kind === "cuid2");
  }
  get isULID() {
    return !!this._def.checks.find((ch) => ch.kind === "ulid");
  }
  get isIP() {
    return !!this._def.checks.find((ch) => ch.kind === "ip");
  }
  get isCIDR() {
    return !!this._def.checks.find((ch) => ch.kind === "cidr");
  }
  get isBase64() {
    return !!this._def.checks.find((ch) => ch.kind === "base64");
  }
  get isBase64url() {
    return !!this._def.checks.find((ch) => ch.kind === "base64url");
  }
  get minLength() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxLength() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
};
ZodString.create = (params) => {
  return new ZodString({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodString,
    coerce: params?.coerce ?? false,
    ...processCreateParams(params)
  });
};
function floatSafeRemainder(val, step) {
  const valDecCount = (val.toString().split(".")[1] || "").length;
  const stepDecCount = (step.toString().split(".")[1] || "").length;
  const decCount = valDecCount > stepDecCount ? valDecCount : stepDecCount;
  const valInt = Number.parseInt(val.toFixed(decCount).replace(".", ""));
  const stepInt = Number.parseInt(step.toFixed(decCount).replace(".", ""));
  return valInt % stepInt / 10 ** decCount;
}
var ZodNumber = class _ZodNumber extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte;
    this.max = this.lte;
    this.step = this.multipleOf;
  }
  _parse(input) {
    if (this._def.coerce) {
      input.data = Number(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.number) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.number,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    let ctx = void 0;
    const status = new ParseStatus();
    for (const check of this._def.checks) {
      if (check.kind === "int") {
        if (!util.isInteger(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.invalid_type,
            expected: "integer",
            received: "float",
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "min") {
        const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
        if (tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            minimum: check.value,
            type: "number",
            inclusive: check.inclusive,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
        if (tooBig) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            maximum: check.value,
            type: "number",
            inclusive: check.inclusive,
            exact: false,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "multipleOf") {
        if (floatSafeRemainder(input.data, check.value) !== 0) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check.value,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "finite") {
        if (!Number.isFinite(input.data)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_finite,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  gte(value, message) {
    return this.setLimit("min", value, true, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, false, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, true, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, false, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new _ZodNumber({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check) {
    return new _ZodNumber({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  int(message) {
    return this._addCheck({
      kind: "int",
      message: errorUtil.toString(message)
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: 0,
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: 0,
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  finite(message) {
    return this._addCheck({
      kind: "finite",
      message: errorUtil.toString(message)
    });
  }
  safe(message) {
    return this._addCheck({
      kind: "min",
      inclusive: true,
      value: Number.MIN_SAFE_INTEGER,
      message: errorUtil.toString(message)
    })._addCheck({
      kind: "max",
      inclusive: true,
      value: Number.MAX_SAFE_INTEGER,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxValue() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
  get isInt() {
    return !!this._def.checks.find((ch) => ch.kind === "int" || ch.kind === "multipleOf" && util.isInteger(ch.value));
  }
  get isFinite() {
    let max = null;
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "finite" || ch.kind === "int" || ch.kind === "multipleOf") {
        return true;
      } else if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      } else if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return Number.isFinite(min) && Number.isFinite(max);
  }
};
ZodNumber.create = (params) => {
  return new ZodNumber({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodNumber,
    coerce: params?.coerce || false,
    ...processCreateParams(params)
  });
};
var ZodBigInt = class _ZodBigInt extends ZodType {
  constructor() {
    super(...arguments);
    this.min = this.gte;
    this.max = this.lte;
  }
  _parse(input) {
    if (this._def.coerce) {
      try {
        input.data = BigInt(input.data);
      } catch {
        return this._getInvalidInput(input);
      }
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.bigint) {
      return this._getInvalidInput(input);
    }
    let ctx = void 0;
    const status = new ParseStatus();
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        const tooSmall = check.inclusive ? input.data < check.value : input.data <= check.value;
        if (tooSmall) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            type: "bigint",
            minimum: check.value,
            inclusive: check.inclusive,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        const tooBig = check.inclusive ? input.data > check.value : input.data >= check.value;
        if (tooBig) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            type: "bigint",
            maximum: check.value,
            inclusive: check.inclusive,
            message: check.message
          });
          status.dirty();
        }
      } else if (check.kind === "multipleOf") {
        if (input.data % check.value !== BigInt(0)) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.not_multiple_of,
            multipleOf: check.value,
            message: check.message
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return { status: status.value, value: input.data };
  }
  _getInvalidInput(input) {
    const ctx = this._getOrReturnCtx(input);
    addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.bigint,
      received: ctx.parsedType
    });
    return INVALID;
  }
  gte(value, message) {
    return this.setLimit("min", value, true, errorUtil.toString(message));
  }
  gt(value, message) {
    return this.setLimit("min", value, false, errorUtil.toString(message));
  }
  lte(value, message) {
    return this.setLimit("max", value, true, errorUtil.toString(message));
  }
  lt(value, message) {
    return this.setLimit("max", value, false, errorUtil.toString(message));
  }
  setLimit(kind, value, inclusive, message) {
    return new _ZodBigInt({
      ...this._def,
      checks: [
        ...this._def.checks,
        {
          kind,
          value,
          inclusive,
          message: errorUtil.toString(message)
        }
      ]
    });
  }
  _addCheck(check) {
    return new _ZodBigInt({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  positive(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  negative(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: false,
      message: errorUtil.toString(message)
    });
  }
  nonpositive(message) {
    return this._addCheck({
      kind: "max",
      value: BigInt(0),
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  nonnegative(message) {
    return this._addCheck({
      kind: "min",
      value: BigInt(0),
      inclusive: true,
      message: errorUtil.toString(message)
    });
  }
  multipleOf(value, message) {
    return this._addCheck({
      kind: "multipleOf",
      value,
      message: errorUtil.toString(message)
    });
  }
  get minValue() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min;
  }
  get maxValue() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max;
  }
};
ZodBigInt.create = (params) => {
  return new ZodBigInt({
    checks: [],
    typeName: ZodFirstPartyTypeKind.ZodBigInt,
    coerce: params?.coerce ?? false,
    ...processCreateParams(params)
  });
};
var ZodBoolean = class extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = Boolean(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.boolean) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.boolean,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodBoolean.create = (params) => {
  return new ZodBoolean({
    typeName: ZodFirstPartyTypeKind.ZodBoolean,
    coerce: params?.coerce || false,
    ...processCreateParams(params)
  });
};
var ZodDate = class _ZodDate extends ZodType {
  _parse(input) {
    if (this._def.coerce) {
      input.data = new Date(input.data);
    }
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.date) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.date,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    if (Number.isNaN(input.data.getTime())) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_date
      });
      return INVALID;
    }
    const status = new ParseStatus();
    let ctx = void 0;
    for (const check of this._def.checks) {
      if (check.kind === "min") {
        if (input.data.getTime() < check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_small,
            message: check.message,
            inclusive: true,
            exact: false,
            minimum: check.value,
            type: "date"
          });
          status.dirty();
        }
      } else if (check.kind === "max") {
        if (input.data.getTime() > check.value) {
          ctx = this._getOrReturnCtx(input, ctx);
          addIssueToContext(ctx, {
            code: ZodIssueCode.too_big,
            message: check.message,
            inclusive: true,
            exact: false,
            maximum: check.value,
            type: "date"
          });
          status.dirty();
        }
      } else {
        util.assertNever(check);
      }
    }
    return {
      status: status.value,
      value: new Date(input.data.getTime())
    };
  }
  _addCheck(check) {
    return new _ZodDate({
      ...this._def,
      checks: [...this._def.checks, check]
    });
  }
  min(minDate, message) {
    return this._addCheck({
      kind: "min",
      value: minDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  max(maxDate, message) {
    return this._addCheck({
      kind: "max",
      value: maxDate.getTime(),
      message: errorUtil.toString(message)
    });
  }
  get minDate() {
    let min = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "min") {
        if (min === null || ch.value > min)
          min = ch.value;
      }
    }
    return min != null ? new Date(min) : null;
  }
  get maxDate() {
    let max = null;
    for (const ch of this._def.checks) {
      if (ch.kind === "max") {
        if (max === null || ch.value < max)
          max = ch.value;
      }
    }
    return max != null ? new Date(max) : null;
  }
};
ZodDate.create = (params) => {
  return new ZodDate({
    checks: [],
    coerce: params?.coerce || false,
    typeName: ZodFirstPartyTypeKind.ZodDate,
    ...processCreateParams(params)
  });
};
var ZodSymbol = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.symbol) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.symbol,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodSymbol.create = (params) => {
  return new ZodSymbol({
    typeName: ZodFirstPartyTypeKind.ZodSymbol,
    ...processCreateParams(params)
  });
};
var ZodUndefined = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.undefined) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.undefined,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodUndefined.create = (params) => {
  return new ZodUndefined({
    typeName: ZodFirstPartyTypeKind.ZodUndefined,
    ...processCreateParams(params)
  });
};
var ZodNull = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.null) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.null,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodNull.create = (params) => {
  return new ZodNull({
    typeName: ZodFirstPartyTypeKind.ZodNull,
    ...processCreateParams(params)
  });
};
var ZodAny = class extends ZodType {
  constructor() {
    super(...arguments);
    this._any = true;
  }
  _parse(input) {
    return OK(input.data);
  }
};
ZodAny.create = (params) => {
  return new ZodAny({
    typeName: ZodFirstPartyTypeKind.ZodAny,
    ...processCreateParams(params)
  });
};
var ZodUnknown = class extends ZodType {
  constructor() {
    super(...arguments);
    this._unknown = true;
  }
  _parse(input) {
    return OK(input.data);
  }
};
ZodUnknown.create = (params) => {
  return new ZodUnknown({
    typeName: ZodFirstPartyTypeKind.ZodUnknown,
    ...processCreateParams(params)
  });
};
var ZodNever = class extends ZodType {
  _parse(input) {
    const ctx = this._getOrReturnCtx(input);
    addIssueToContext(ctx, {
      code: ZodIssueCode.invalid_type,
      expected: ZodParsedType.never,
      received: ctx.parsedType
    });
    return INVALID;
  }
};
ZodNever.create = (params) => {
  return new ZodNever({
    typeName: ZodFirstPartyTypeKind.ZodNever,
    ...processCreateParams(params)
  });
};
var ZodVoid = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.undefined) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.void,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return OK(input.data);
  }
};
ZodVoid.create = (params) => {
  return new ZodVoid({
    typeName: ZodFirstPartyTypeKind.ZodVoid,
    ...processCreateParams(params)
  });
};
var ZodArray = class _ZodArray extends ZodType {
  _parse(input) {
    const { ctx, status } = this._processInputParams(input);
    const def = this._def;
    if (ctx.parsedType !== ZodParsedType.array) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      });
      return INVALID;
    }
    if (def.exactLength !== null) {
      const tooBig = ctx.data.length > def.exactLength.value;
      const tooSmall = ctx.data.length < def.exactLength.value;
      if (tooBig || tooSmall) {
        addIssueToContext(ctx, {
          code: tooBig ? ZodIssueCode.too_big : ZodIssueCode.too_small,
          minimum: tooSmall ? def.exactLength.value : void 0,
          maximum: tooBig ? def.exactLength.value : void 0,
          type: "array",
          inclusive: true,
          exact: true,
          message: def.exactLength.message
        });
        status.dirty();
      }
    }
    if (def.minLength !== null) {
      if (ctx.data.length < def.minLength.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minLength.value,
          type: "array",
          inclusive: true,
          exact: false,
          message: def.minLength.message
        });
        status.dirty();
      }
    }
    if (def.maxLength !== null) {
      if (ctx.data.length > def.maxLength.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxLength.value,
          type: "array",
          inclusive: true,
          exact: false,
          message: def.maxLength.message
        });
        status.dirty();
      }
    }
    if (ctx.common.async) {
      return Promise.all([...ctx.data].map((item, i) => {
        return def.type._parseAsync(new ParseInputLazyPath(ctx, item, ctx.path, i));
      })).then((result2) => {
        return ParseStatus.mergeArray(status, result2);
      });
    }
    const result = [...ctx.data].map((item, i) => {
      return def.type._parseSync(new ParseInputLazyPath(ctx, item, ctx.path, i));
    });
    return ParseStatus.mergeArray(status, result);
  }
  get element() {
    return this._def.type;
  }
  min(minLength, message) {
    return new _ZodArray({
      ...this._def,
      minLength: { value: minLength, message: errorUtil.toString(message) }
    });
  }
  max(maxLength, message) {
    return new _ZodArray({
      ...this._def,
      maxLength: { value: maxLength, message: errorUtil.toString(message) }
    });
  }
  length(len, message) {
    return new _ZodArray({
      ...this._def,
      exactLength: { value: len, message: errorUtil.toString(message) }
    });
  }
  nonempty(message) {
    return this.min(1, message);
  }
};
ZodArray.create = (schema, params) => {
  return new ZodArray({
    type: schema,
    minLength: null,
    maxLength: null,
    exactLength: null,
    typeName: ZodFirstPartyTypeKind.ZodArray,
    ...processCreateParams(params)
  });
};
function deepPartialify(schema) {
  if (schema instanceof ZodObject) {
    const newShape = {};
    for (const key in schema.shape) {
      const fieldSchema = schema.shape[key];
      newShape[key] = ZodOptional.create(deepPartialify(fieldSchema));
    }
    return new ZodObject({
      ...schema._def,
      shape: () => newShape
    });
  } else if (schema instanceof ZodArray) {
    return new ZodArray({
      ...schema._def,
      type: deepPartialify(schema.element)
    });
  } else if (schema instanceof ZodOptional) {
    return ZodOptional.create(deepPartialify(schema.unwrap()));
  } else if (schema instanceof ZodNullable) {
    return ZodNullable.create(deepPartialify(schema.unwrap()));
  } else if (schema instanceof ZodTuple) {
    return ZodTuple.create(schema.items.map((item) => deepPartialify(item)));
  } else {
    return schema;
  }
}
var ZodObject = class _ZodObject extends ZodType {
  constructor() {
    super(...arguments);
    this._cached = null;
    this.nonstrict = this.passthrough;
    this.augment = this.extend;
  }
  _getCached() {
    if (this._cached !== null)
      return this._cached;
    const shape = this._def.shape();
    const keys2 = util.objectKeys(shape);
    this._cached = { shape, keys: keys2 };
    return this._cached;
  }
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.object) {
      const ctx2 = this._getOrReturnCtx(input);
      addIssueToContext(ctx2, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx2.parsedType
      });
      return INVALID;
    }
    const { status, ctx } = this._processInputParams(input);
    const { shape, keys: shapeKeys } = this._getCached();
    const extraKeys = [];
    if (!(this._def.catchall instanceof ZodNever && this._def.unknownKeys === "strip")) {
      for (const key in ctx.data) {
        if (!shapeKeys.includes(key)) {
          extraKeys.push(key);
        }
      }
    }
    const pairs = [];
    for (const key of shapeKeys) {
      const keyValidator = shape[key];
      const value = ctx.data[key];
      pairs.push({
        key: { status: "valid", value: key },
        value: keyValidator._parse(new ParseInputLazyPath(ctx, value, ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (this._def.catchall instanceof ZodNever) {
      const unknownKeys = this._def.unknownKeys;
      if (unknownKeys === "passthrough") {
        for (const key of extraKeys) {
          pairs.push({
            key: { status: "valid", value: key },
            value: { status: "valid", value: ctx.data[key] }
          });
        }
      } else if (unknownKeys === "strict") {
        if (extraKeys.length > 0) {
          addIssueToContext(ctx, {
            code: ZodIssueCode.unrecognized_keys,
            keys: extraKeys
          });
          status.dirty();
        }
      } else if (unknownKeys === "strip") {
      } else {
        throw new Error(`Internal ZodObject error: invalid unknownKeys value.`);
      }
    } else {
      const catchall = this._def.catchall;
      for (const key of extraKeys) {
        const value = ctx.data[key];
        pairs.push({
          key: { status: "valid", value: key },
          value: catchall._parse(
            new ParseInputLazyPath(ctx, value, ctx.path, key)
            //, ctx.child(key), value, getParsedType(value)
          ),
          alwaysSet: key in ctx.data
        });
      }
    }
    if (ctx.common.async) {
      return Promise.resolve().then(async () => {
        const syncPairs = [];
        for (const pair of pairs) {
          const key = await pair.key;
          const value = await pair.value;
          syncPairs.push({
            key,
            value,
            alwaysSet: pair.alwaysSet
          });
        }
        return syncPairs;
      }).then((syncPairs) => {
        return ParseStatus.mergeObjectSync(status, syncPairs);
      });
    } else {
      return ParseStatus.mergeObjectSync(status, pairs);
    }
  }
  get shape() {
    return this._def.shape();
  }
  strict(message) {
    errorUtil.errToObj;
    return new _ZodObject({
      ...this._def,
      unknownKeys: "strict",
      ...message !== void 0 ? {
        errorMap: (issue, ctx) => {
          const defaultError = this._def.errorMap?.(issue, ctx).message ?? ctx.defaultError;
          if (issue.code === "unrecognized_keys")
            return {
              message: errorUtil.errToObj(message).message ?? defaultError
            };
          return {
            message: defaultError
          };
        }
      } : {}
    });
  }
  strip() {
    return new _ZodObject({
      ...this._def,
      unknownKeys: "strip"
    });
  }
  passthrough() {
    return new _ZodObject({
      ...this._def,
      unknownKeys: "passthrough"
    });
  }
  // const AugmentFactory =
  //   <Def extends ZodObjectDef>(def: Def) =>
  //   <Augmentation extends ZodRawShape>(
  //     augmentation: Augmentation
  //   ): ZodObject<
  //     extendShape<ReturnType<Def["shape"]>, Augmentation>,
  //     Def["unknownKeys"],
  //     Def["catchall"]
  //   > => {
  //     return new ZodObject({
  //       ...def,
  //       shape: () => ({
  //         ...def.shape(),
  //         ...augmentation,
  //       }),
  //     }) as any;
  //   };
  extend(augmentation) {
    return new _ZodObject({
      ...this._def,
      shape: () => ({
        ...this._def.shape(),
        ...augmentation
      })
    });
  }
  /**
   * Prior to zod@1.0.12 there was a bug in the
   * inferred type of merged objects. Please
   * upgrade if you are experiencing issues.
   */
  merge(merging) {
    const merged = new _ZodObject({
      unknownKeys: merging._def.unknownKeys,
      catchall: merging._def.catchall,
      shape: () => ({
        ...this._def.shape(),
        ...merging._def.shape()
      }),
      typeName: ZodFirstPartyTypeKind.ZodObject
    });
    return merged;
  }
  // merge<
  //   Incoming extends AnyZodObject,
  //   Augmentation extends Incoming["shape"],
  //   NewOutput extends {
  //     [k in keyof Augmentation | keyof Output]: k extends keyof Augmentation
  //       ? Augmentation[k]["_output"]
  //       : k extends keyof Output
  //       ? Output[k]
  //       : never;
  //   },
  //   NewInput extends {
  //     [k in keyof Augmentation | keyof Input]: k extends keyof Augmentation
  //       ? Augmentation[k]["_input"]
  //       : k extends keyof Input
  //       ? Input[k]
  //       : never;
  //   }
  // >(
  //   merging: Incoming
  // ): ZodObject<
  //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
  //   Incoming["_def"]["unknownKeys"],
  //   Incoming["_def"]["catchall"],
  //   NewOutput,
  //   NewInput
  // > {
  //   const merged: any = new ZodObject({
  //     unknownKeys: merging._def.unknownKeys,
  //     catchall: merging._def.catchall,
  //     shape: () =>
  //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
  //     typeName: ZodFirstPartyTypeKind.ZodObject,
  //   }) as any;
  //   return merged;
  // }
  setKey(key, schema) {
    return this.augment({ [key]: schema });
  }
  // merge<Incoming extends AnyZodObject>(
  //   merging: Incoming
  // ): //ZodObject<T & Incoming["_shape"], UnknownKeys, Catchall> = (merging) => {
  // ZodObject<
  //   extendShape<T, ReturnType<Incoming["_def"]["shape"]>>,
  //   Incoming["_def"]["unknownKeys"],
  //   Incoming["_def"]["catchall"]
  // > {
  //   // const mergedShape = objectUtil.mergeShapes(
  //   //   this._def.shape(),
  //   //   merging._def.shape()
  //   // );
  //   const merged: any = new ZodObject({
  //     unknownKeys: merging._def.unknownKeys,
  //     catchall: merging._def.catchall,
  //     shape: () =>
  //       objectUtil.mergeShapes(this._def.shape(), merging._def.shape()),
  //     typeName: ZodFirstPartyTypeKind.ZodObject,
  //   }) as any;
  //   return merged;
  // }
  catchall(index) {
    return new _ZodObject({
      ...this._def,
      catchall: index
    });
  }
  pick(mask) {
    const shape = {};
    for (const key of util.objectKeys(mask)) {
      if (mask[key] && this.shape[key]) {
        shape[key] = this.shape[key];
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  omit(mask) {
    const shape = {};
    for (const key of util.objectKeys(this.shape)) {
      if (!mask[key]) {
        shape[key] = this.shape[key];
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => shape
    });
  }
  /**
   * @deprecated
   */
  deepPartial() {
    return deepPartialify(this);
  }
  partial(mask) {
    const newShape = {};
    for (const key of util.objectKeys(this.shape)) {
      const fieldSchema = this.shape[key];
      if (mask && !mask[key]) {
        newShape[key] = fieldSchema;
      } else {
        newShape[key] = fieldSchema.optional();
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  required(mask) {
    const newShape = {};
    for (const key of util.objectKeys(this.shape)) {
      if (mask && !mask[key]) {
        newShape[key] = this.shape[key];
      } else {
        const fieldSchema = this.shape[key];
        let newField = fieldSchema;
        while (newField instanceof ZodOptional) {
          newField = newField._def.innerType;
        }
        newShape[key] = newField;
      }
    }
    return new _ZodObject({
      ...this._def,
      shape: () => newShape
    });
  }
  keyof() {
    return createZodEnum(util.objectKeys(this.shape));
  }
};
ZodObject.create = (shape, params) => {
  return new ZodObject({
    shape: () => shape,
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.strictCreate = (shape, params) => {
  return new ZodObject({
    shape: () => shape,
    unknownKeys: "strict",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
ZodObject.lazycreate = (shape, params) => {
  return new ZodObject({
    shape,
    unknownKeys: "strip",
    catchall: ZodNever.create(),
    typeName: ZodFirstPartyTypeKind.ZodObject,
    ...processCreateParams(params)
  });
};
var ZodUnion = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const options = this._def.options;
    function handleResults(results) {
      for (const result of results) {
        if (result.result.status === "valid") {
          return result.result;
        }
      }
      for (const result of results) {
        if (result.result.status === "dirty") {
          ctx.common.issues.push(...result.ctx.common.issues);
          return result.result;
        }
      }
      const unionErrors = results.map((result) => new ZodError(result.ctx.common.issues));
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      });
      return INVALID;
    }
    if (ctx.common.async) {
      return Promise.all(options.map(async (option) => {
        const childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        return {
          result: await option._parseAsync({
            data: ctx.data,
            path: ctx.path,
            parent: childCtx
          }),
          ctx: childCtx
        };
      })).then(handleResults);
    } else {
      let dirty = void 0;
      const issues = [];
      for (const option of options) {
        const childCtx = {
          ...ctx,
          common: {
            ...ctx.common,
            issues: []
          },
          parent: null
        };
        const result = option._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: childCtx
        });
        if (result.status === "valid") {
          return result;
        } else if (result.status === "dirty" && !dirty) {
          dirty = { result, ctx: childCtx };
        }
        if (childCtx.common.issues.length) {
          issues.push(childCtx.common.issues);
        }
      }
      if (dirty) {
        ctx.common.issues.push(...dirty.ctx.common.issues);
        return dirty.result;
      }
      const unionErrors = issues.map((issues2) => new ZodError(issues2));
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union,
        unionErrors
      });
      return INVALID;
    }
  }
  get options() {
    return this._def.options;
  }
};
ZodUnion.create = (types, params) => {
  return new ZodUnion({
    options: types,
    typeName: ZodFirstPartyTypeKind.ZodUnion,
    ...processCreateParams(params)
  });
};
var getDiscriminator = (type) => {
  if (type instanceof ZodLazy) {
    return getDiscriminator(type.schema);
  } else if (type instanceof ZodEffects) {
    return getDiscriminator(type.innerType());
  } else if (type instanceof ZodLiteral) {
    return [type.value];
  } else if (type instanceof ZodEnum) {
    return type.options;
  } else if (type instanceof ZodNativeEnum) {
    return util.objectValues(type.enum);
  } else if (type instanceof ZodDefault) {
    return getDiscriminator(type._def.innerType);
  } else if (type instanceof ZodUndefined) {
    return [void 0];
  } else if (type instanceof ZodNull) {
    return [null];
  } else if (type instanceof ZodOptional) {
    return [void 0, ...getDiscriminator(type.unwrap())];
  } else if (type instanceof ZodNullable) {
    return [null, ...getDiscriminator(type.unwrap())];
  } else if (type instanceof ZodBranded) {
    return getDiscriminator(type.unwrap());
  } else if (type instanceof ZodReadonly) {
    return getDiscriminator(type.unwrap());
  } else if (type instanceof ZodCatch) {
    return getDiscriminator(type._def.innerType);
  } else {
    return [];
  }
};
var ZodDiscriminatedUnion = class _ZodDiscriminatedUnion extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const discriminator = this.discriminator;
    const discriminatorValue = ctx.data[discriminator];
    const option = this.optionsMap.get(discriminatorValue);
    if (!option) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_union_discriminator,
        options: Array.from(this.optionsMap.keys()),
        path: [discriminator]
      });
      return INVALID;
    }
    if (ctx.common.async) {
      return option._parseAsync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    } else {
      return option._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
    }
  }
  get discriminator() {
    return this._def.discriminator;
  }
  get options() {
    return this._def.options;
  }
  get optionsMap() {
    return this._def.optionsMap;
  }
  /**
   * The constructor of the discriminated union schema. Its behaviour is very similar to that of the normal z.union() constructor.
   * However, it only allows a union of objects, all of which need to share a discriminator property. This property must
   * have a different value for each object in the union.
   * @param discriminator the name of the discriminator property
   * @param types an array of object schemas
   * @param params
   */
  static create(discriminator, options, params) {
    const optionsMap = /* @__PURE__ */ new Map();
    for (const type of options) {
      const discriminatorValues = getDiscriminator(type.shape[discriminator]);
      if (!discriminatorValues.length) {
        throw new Error(`A discriminator value for key \`${discriminator}\` could not be extracted from all schema options`);
      }
      for (const value of discriminatorValues) {
        if (optionsMap.has(value)) {
          throw new Error(`Discriminator property ${String(discriminator)} has duplicate value ${String(value)}`);
        }
        optionsMap.set(value, type);
      }
    }
    return new _ZodDiscriminatedUnion({
      typeName: ZodFirstPartyTypeKind.ZodDiscriminatedUnion,
      discriminator,
      options,
      optionsMap,
      ...processCreateParams(params)
    });
  }
};
function mergeValues(a, b) {
  const aType = getParsedType(a);
  const bType = getParsedType(b);
  if (a === b) {
    return { valid: true, data: a };
  } else if (aType === ZodParsedType.object && bType === ZodParsedType.object) {
    const bKeys = util.objectKeys(b);
    const sharedKeys = util.objectKeys(a).filter((key) => bKeys.indexOf(key) !== -1);
    const newObj = { ...a, ...b };
    for (const key of sharedKeys) {
      const sharedValue = mergeValues(a[key], b[key]);
      if (!sharedValue.valid) {
        return { valid: false };
      }
      newObj[key] = sharedValue.data;
    }
    return { valid: true, data: newObj };
  } else if (aType === ZodParsedType.array && bType === ZodParsedType.array) {
    if (a.length !== b.length) {
      return { valid: false };
    }
    const newArray = [];
    for (let index = 0; index < a.length; index++) {
      const itemA = a[index];
      const itemB = b[index];
      const sharedValue = mergeValues(itemA, itemB);
      if (!sharedValue.valid) {
        return { valid: false };
      }
      newArray.push(sharedValue.data);
    }
    return { valid: true, data: newArray };
  } else if (aType === ZodParsedType.date && bType === ZodParsedType.date && +a === +b) {
    return { valid: true, data: a };
  } else {
    return { valid: false };
  }
}
var ZodIntersection = class extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const handleParsed = (parsedLeft, parsedRight) => {
      if (isAborted(parsedLeft) || isAborted(parsedRight)) {
        return INVALID;
      }
      const merged = mergeValues(parsedLeft.value, parsedRight.value);
      if (!merged.valid) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.invalid_intersection_types
        });
        return INVALID;
      }
      if (isDirty(parsedLeft) || isDirty(parsedRight)) {
        status.dirty();
      }
      return { status: status.value, value: merged.data };
    };
    if (ctx.common.async) {
      return Promise.all([
        this._def.left._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        }),
        this._def.right._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        })
      ]).then(([left, right]) => handleParsed(left, right));
    } else {
      return handleParsed(this._def.left._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }), this._def.right._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      }));
    }
  }
};
ZodIntersection.create = (left, right, params) => {
  return new ZodIntersection({
    left,
    right,
    typeName: ZodFirstPartyTypeKind.ZodIntersection,
    ...processCreateParams(params)
  });
};
var ZodTuple = class _ZodTuple extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.array) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.array,
        received: ctx.parsedType
      });
      return INVALID;
    }
    if (ctx.data.length < this._def.items.length) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_small,
        minimum: this._def.items.length,
        inclusive: true,
        exact: false,
        type: "array"
      });
      return INVALID;
    }
    const rest = this._def.rest;
    if (!rest && ctx.data.length > this._def.items.length) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.too_big,
        maximum: this._def.items.length,
        inclusive: true,
        exact: false,
        type: "array"
      });
      status.dirty();
    }
    const items = [...ctx.data].map((item, itemIndex) => {
      const schema = this._def.items[itemIndex] || this._def.rest;
      if (!schema)
        return null;
      return schema._parse(new ParseInputLazyPath(ctx, item, ctx.path, itemIndex));
    }).filter((x) => !!x);
    if (ctx.common.async) {
      return Promise.all(items).then((results) => {
        return ParseStatus.mergeArray(status, results);
      });
    } else {
      return ParseStatus.mergeArray(status, items);
    }
  }
  get items() {
    return this._def.items;
  }
  rest(rest) {
    return new _ZodTuple({
      ...this._def,
      rest
    });
  }
};
ZodTuple.create = (schemas, params) => {
  if (!Array.isArray(schemas)) {
    throw new Error("You must pass an array of schemas to z.tuple([ ... ])");
  }
  return new ZodTuple({
    items: schemas,
    typeName: ZodFirstPartyTypeKind.ZodTuple,
    rest: null,
    ...processCreateParams(params)
  });
};
var ZodRecord = class _ZodRecord extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.object) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.object,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const pairs = [];
    const keyType = this._def.keyType;
    const valueType = this._def.valueType;
    for (const key in ctx.data) {
      pairs.push({
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, key)),
        value: valueType._parse(new ParseInputLazyPath(ctx, ctx.data[key], ctx.path, key)),
        alwaysSet: key in ctx.data
      });
    }
    if (ctx.common.async) {
      return ParseStatus.mergeObjectAsync(status, pairs);
    } else {
      return ParseStatus.mergeObjectSync(status, pairs);
    }
  }
  get element() {
    return this._def.valueType;
  }
  static create(first, second, third) {
    if (second instanceof ZodType) {
      return new _ZodRecord({
        keyType: first,
        valueType: second,
        typeName: ZodFirstPartyTypeKind.ZodRecord,
        ...processCreateParams(third)
      });
    }
    return new _ZodRecord({
      keyType: ZodString.create(),
      valueType: first,
      typeName: ZodFirstPartyTypeKind.ZodRecord,
      ...processCreateParams(second)
    });
  }
};
var ZodMap = class extends ZodType {
  get keySchema() {
    return this._def.keyType;
  }
  get valueSchema() {
    return this._def.valueType;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.map) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.map,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const keyType = this._def.keyType;
    const valueType = this._def.valueType;
    const pairs = [...ctx.data.entries()].map(([key, value], index) => {
      return {
        key: keyType._parse(new ParseInputLazyPath(ctx, key, ctx.path, [index, "key"])),
        value: valueType._parse(new ParseInputLazyPath(ctx, value, ctx.path, [index, "value"]))
      };
    });
    if (ctx.common.async) {
      const finalMap = /* @__PURE__ */ new Map();
      return Promise.resolve().then(async () => {
        for (const pair of pairs) {
          const key = await pair.key;
          const value = await pair.value;
          if (key.status === "aborted" || value.status === "aborted") {
            return INVALID;
          }
          if (key.status === "dirty" || value.status === "dirty") {
            status.dirty();
          }
          finalMap.set(key.value, value.value);
        }
        return { status: status.value, value: finalMap };
      });
    } else {
      const finalMap = /* @__PURE__ */ new Map();
      for (const pair of pairs) {
        const key = pair.key;
        const value = pair.value;
        if (key.status === "aborted" || value.status === "aborted") {
          return INVALID;
        }
        if (key.status === "dirty" || value.status === "dirty") {
          status.dirty();
        }
        finalMap.set(key.value, value.value);
      }
      return { status: status.value, value: finalMap };
    }
  }
};
ZodMap.create = (keyType, valueType, params) => {
  return new ZodMap({
    valueType,
    keyType,
    typeName: ZodFirstPartyTypeKind.ZodMap,
    ...processCreateParams(params)
  });
};
var ZodSet = class _ZodSet extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.set) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.set,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const def = this._def;
    if (def.minSize !== null) {
      if (ctx.data.size < def.minSize.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_small,
          minimum: def.minSize.value,
          type: "set",
          inclusive: true,
          exact: false,
          message: def.minSize.message
        });
        status.dirty();
      }
    }
    if (def.maxSize !== null) {
      if (ctx.data.size > def.maxSize.value) {
        addIssueToContext(ctx, {
          code: ZodIssueCode.too_big,
          maximum: def.maxSize.value,
          type: "set",
          inclusive: true,
          exact: false,
          message: def.maxSize.message
        });
        status.dirty();
      }
    }
    const valueType = this._def.valueType;
    function finalizeSet(elements2) {
      const parsedSet = /* @__PURE__ */ new Set();
      for (const element of elements2) {
        if (element.status === "aborted")
          return INVALID;
        if (element.status === "dirty")
          status.dirty();
        parsedSet.add(element.value);
      }
      return { status: status.value, value: parsedSet };
    }
    const elements = [...ctx.data.values()].map((item, i) => valueType._parse(new ParseInputLazyPath(ctx, item, ctx.path, i)));
    if (ctx.common.async) {
      return Promise.all(elements).then((elements2) => finalizeSet(elements2));
    } else {
      return finalizeSet(elements);
    }
  }
  min(minSize, message) {
    return new _ZodSet({
      ...this._def,
      minSize: { value: minSize, message: errorUtil.toString(message) }
    });
  }
  max(maxSize, message) {
    return new _ZodSet({
      ...this._def,
      maxSize: { value: maxSize, message: errorUtil.toString(message) }
    });
  }
  size(size, message) {
    return this.min(size, message).max(size, message);
  }
  nonempty(message) {
    return this.min(1, message);
  }
};
ZodSet.create = (valueType, params) => {
  return new ZodSet({
    valueType,
    minSize: null,
    maxSize: null,
    typeName: ZodFirstPartyTypeKind.ZodSet,
    ...processCreateParams(params)
  });
};
var ZodFunction = class _ZodFunction extends ZodType {
  constructor() {
    super(...arguments);
    this.validate = this.implement;
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.function) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.function,
        received: ctx.parsedType
      });
      return INVALID;
    }
    function makeArgsIssue(args, error) {
      return makeIssue({
        data: args,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_arguments,
          argumentsError: error
        }
      });
    }
    function makeReturnsIssue(returns, error) {
      return makeIssue({
        data: returns,
        path: ctx.path,
        errorMaps: [ctx.common.contextualErrorMap, ctx.schemaErrorMap, getErrorMap(), en_default].filter((x) => !!x),
        issueData: {
          code: ZodIssueCode.invalid_return_type,
          returnTypeError: error
        }
      });
    }
    const params = { errorMap: ctx.common.contextualErrorMap };
    const fn = ctx.data;
    if (this._def.returns instanceof ZodPromise) {
      const me = this;
      return OK(async function(...args) {
        const error = new ZodError([]);
        const parsedArgs = await me._def.args.parseAsync(args, params).catch((e) => {
          error.addIssue(makeArgsIssue(args, e));
          throw error;
        });
        const result = await Reflect.apply(fn, this, parsedArgs);
        const parsedReturns = await me._def.returns._def.type.parseAsync(result, params).catch((e) => {
          error.addIssue(makeReturnsIssue(result, e));
          throw error;
        });
        return parsedReturns;
      });
    } else {
      const me = this;
      return OK(function(...args) {
        const parsedArgs = me._def.args.safeParse(args, params);
        if (!parsedArgs.success) {
          throw new ZodError([makeArgsIssue(args, parsedArgs.error)]);
        }
        const result = Reflect.apply(fn, this, parsedArgs.data);
        const parsedReturns = me._def.returns.safeParse(result, params);
        if (!parsedReturns.success) {
          throw new ZodError([makeReturnsIssue(result, parsedReturns.error)]);
        }
        return parsedReturns.data;
      });
    }
  }
  parameters() {
    return this._def.args;
  }
  returnType() {
    return this._def.returns;
  }
  args(...items) {
    return new _ZodFunction({
      ...this._def,
      args: ZodTuple.create(items).rest(ZodUnknown.create())
    });
  }
  returns(returnType) {
    return new _ZodFunction({
      ...this._def,
      returns: returnType
    });
  }
  implement(func) {
    const validatedFunc = this.parse(func);
    return validatedFunc;
  }
  strictImplement(func) {
    const validatedFunc = this.parse(func);
    return validatedFunc;
  }
  static create(args, returns, params) {
    return new _ZodFunction({
      args: args ? args : ZodTuple.create([]).rest(ZodUnknown.create()),
      returns: returns || ZodUnknown.create(),
      typeName: ZodFirstPartyTypeKind.ZodFunction,
      ...processCreateParams(params)
    });
  }
};
var ZodLazy = class extends ZodType {
  get schema() {
    return this._def.getter();
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const lazySchema = this._def.getter();
    return lazySchema._parse({ data: ctx.data, path: ctx.path, parent: ctx });
  }
};
ZodLazy.create = (getter, params) => {
  return new ZodLazy({
    getter,
    typeName: ZodFirstPartyTypeKind.ZodLazy,
    ...processCreateParams(params)
  });
};
var ZodLiteral = class extends ZodType {
  _parse(input) {
    if (input.data !== this._def.value) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_literal,
        expected: this._def.value
      });
      return INVALID;
    }
    return { status: "valid", value: input.data };
  }
  get value() {
    return this._def.value;
  }
};
ZodLiteral.create = (value, params) => {
  return new ZodLiteral({
    value,
    typeName: ZodFirstPartyTypeKind.ZodLiteral,
    ...processCreateParams(params)
  });
};
function createZodEnum(values, params) {
  return new ZodEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodEnum,
    ...processCreateParams(params)
  });
}
var ZodEnum = class _ZodEnum extends ZodType {
  _parse(input) {
    if (typeof input.data !== "string") {
      const ctx = this._getOrReturnCtx(input);
      const expectedValues = this._def.values;
      addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      });
      return INVALID;
    }
    if (!this._cache) {
      this._cache = new Set(this._def.values);
    }
    if (!this._cache.has(input.data)) {
      const ctx = this._getOrReturnCtx(input);
      const expectedValues = this._def.values;
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      });
      return INVALID;
    }
    return OK(input.data);
  }
  get options() {
    return this._def.values;
  }
  get enum() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  get Values() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  get Enum() {
    const enumValues = {};
    for (const val of this._def.values) {
      enumValues[val] = val;
    }
    return enumValues;
  }
  extract(values, newDef = this._def) {
    return _ZodEnum.create(values, {
      ...this._def,
      ...newDef
    });
  }
  exclude(values, newDef = this._def) {
    return _ZodEnum.create(this.options.filter((opt) => !values.includes(opt)), {
      ...this._def,
      ...newDef
    });
  }
};
ZodEnum.create = createZodEnum;
var ZodNativeEnum = class extends ZodType {
  _parse(input) {
    const nativeEnumValues = util.getValidEnumValues(this._def.values);
    const ctx = this._getOrReturnCtx(input);
    if (ctx.parsedType !== ZodParsedType.string && ctx.parsedType !== ZodParsedType.number) {
      const expectedValues = util.objectValues(nativeEnumValues);
      addIssueToContext(ctx, {
        expected: util.joinValues(expectedValues),
        received: ctx.parsedType,
        code: ZodIssueCode.invalid_type
      });
      return INVALID;
    }
    if (!this._cache) {
      this._cache = new Set(util.getValidEnumValues(this._def.values));
    }
    if (!this._cache.has(input.data)) {
      const expectedValues = util.objectValues(nativeEnumValues);
      addIssueToContext(ctx, {
        received: ctx.data,
        code: ZodIssueCode.invalid_enum_value,
        options: expectedValues
      });
      return INVALID;
    }
    return OK(input.data);
  }
  get enum() {
    return this._def.values;
  }
};
ZodNativeEnum.create = (values, params) => {
  return new ZodNativeEnum({
    values,
    typeName: ZodFirstPartyTypeKind.ZodNativeEnum,
    ...processCreateParams(params)
  });
};
var ZodPromise = class extends ZodType {
  unwrap() {
    return this._def.type;
  }
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    if (ctx.parsedType !== ZodParsedType.promise && ctx.common.async === false) {
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.promise,
        received: ctx.parsedType
      });
      return INVALID;
    }
    const promisified = ctx.parsedType === ZodParsedType.promise ? ctx.data : Promise.resolve(ctx.data);
    return OK(promisified.then((data) => {
      return this._def.type.parseAsync(data, {
        path: ctx.path,
        errorMap: ctx.common.contextualErrorMap
      });
    }));
  }
};
ZodPromise.create = (schema, params) => {
  return new ZodPromise({
    type: schema,
    typeName: ZodFirstPartyTypeKind.ZodPromise,
    ...processCreateParams(params)
  });
};
var ZodEffects = class extends ZodType {
  innerType() {
    return this._def.schema;
  }
  sourceType() {
    return this._def.schema._def.typeName === ZodFirstPartyTypeKind.ZodEffects ? this._def.schema.sourceType() : this._def.schema;
  }
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    const effect2 = this._def.effect || null;
    const checkCtx = {
      addIssue: (arg) => {
        addIssueToContext(ctx, arg);
        if (arg.fatal) {
          status.abort();
        } else {
          status.dirty();
        }
      },
      get path() {
        return ctx.path;
      }
    };
    checkCtx.addIssue = checkCtx.addIssue.bind(checkCtx);
    if (effect2.type === "preprocess") {
      const processed = effect2.transform(ctx.data, checkCtx);
      if (ctx.common.async) {
        return Promise.resolve(processed).then(async (processed2) => {
          if (status.value === "aborted")
            return INVALID;
          const result = await this._def.schema._parseAsync({
            data: processed2,
            path: ctx.path,
            parent: ctx
          });
          if (result.status === "aborted")
            return INVALID;
          if (result.status === "dirty")
            return DIRTY(result.value);
          if (status.value === "dirty")
            return DIRTY(result.value);
          return result;
        });
      } else {
        if (status.value === "aborted")
          return INVALID;
        const result = this._def.schema._parseSync({
          data: processed,
          path: ctx.path,
          parent: ctx
        });
        if (result.status === "aborted")
          return INVALID;
        if (result.status === "dirty")
          return DIRTY(result.value);
        if (status.value === "dirty")
          return DIRTY(result.value);
        return result;
      }
    }
    if (effect2.type === "refinement") {
      const executeRefinement = (acc) => {
        const result = effect2.refinement(acc, checkCtx);
        if (ctx.common.async) {
          return Promise.resolve(result);
        }
        if (result instanceof Promise) {
          throw new Error("Async refinement encountered during synchronous parse operation. Use .parseAsync instead.");
        }
        return acc;
      };
      if (ctx.common.async === false) {
        const inner = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inner.status === "aborted")
          return INVALID;
        if (inner.status === "dirty")
          status.dirty();
        executeRefinement(inner.value);
        return { status: status.value, value: inner.value };
      } else {
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((inner) => {
          if (inner.status === "aborted")
            return INVALID;
          if (inner.status === "dirty")
            status.dirty();
          return executeRefinement(inner.value).then(() => {
            return { status: status.value, value: inner.value };
          });
        });
      }
    }
    if (effect2.type === "transform") {
      if (ctx.common.async === false) {
        const base = this._def.schema._parseSync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (!isValid(base))
          return INVALID;
        const result = effect2.transform(base.value, checkCtx);
        if (result instanceof Promise) {
          throw new Error(`Asynchronous transform encountered during synchronous parse operation. Use .parseAsync instead.`);
        }
        return { status: status.value, value: result };
      } else {
        return this._def.schema._parseAsync({ data: ctx.data, path: ctx.path, parent: ctx }).then((base) => {
          if (!isValid(base))
            return INVALID;
          return Promise.resolve(effect2.transform(base.value, checkCtx)).then((result) => ({
            status: status.value,
            value: result
          }));
        });
      }
    }
    util.assertNever(effect2);
  }
};
ZodEffects.create = (schema, effect2, params) => {
  return new ZodEffects({
    schema,
    typeName: ZodFirstPartyTypeKind.ZodEffects,
    effect: effect2,
    ...processCreateParams(params)
  });
};
ZodEffects.createWithPreprocess = (preprocess, schema, params) => {
  return new ZodEffects({
    schema,
    effect: { type: "preprocess", transform: preprocess },
    typeName: ZodFirstPartyTypeKind.ZodEffects,
    ...processCreateParams(params)
  });
};
var ZodOptional = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType === ZodParsedType.undefined) {
      return OK(void 0);
    }
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodOptional.create = (type, params) => {
  return new ZodOptional({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodOptional,
    ...processCreateParams(params)
  });
};
var ZodNullable = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType === ZodParsedType.null) {
      return OK(null);
    }
    return this._def.innerType._parse(input);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodNullable.create = (type, params) => {
  return new ZodNullable({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodNullable,
    ...processCreateParams(params)
  });
};
var ZodDefault = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    let data = ctx.data;
    if (ctx.parsedType === ZodParsedType.undefined) {
      data = this._def.defaultValue();
    }
    return this._def.innerType._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  removeDefault() {
    return this._def.innerType;
  }
};
ZodDefault.create = (type, params) => {
  return new ZodDefault({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodDefault,
    defaultValue: typeof params.default === "function" ? params.default : () => params.default,
    ...processCreateParams(params)
  });
};
var ZodCatch = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const newCtx = {
      ...ctx,
      common: {
        ...ctx.common,
        issues: []
      }
    };
    const result = this._def.innerType._parse({
      data: newCtx.data,
      path: newCtx.path,
      parent: {
        ...newCtx
      }
    });
    if (isAsync(result)) {
      return result.then((result2) => {
        return {
          status: "valid",
          value: result2.status === "valid" ? result2.value : this._def.catchValue({
            get error() {
              return new ZodError(newCtx.common.issues);
            },
            input: newCtx.data
          })
        };
      });
    } else {
      return {
        status: "valid",
        value: result.status === "valid" ? result.value : this._def.catchValue({
          get error() {
            return new ZodError(newCtx.common.issues);
          },
          input: newCtx.data
        })
      };
    }
  }
  removeCatch() {
    return this._def.innerType;
  }
};
ZodCatch.create = (type, params) => {
  return new ZodCatch({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodCatch,
    catchValue: typeof params.catch === "function" ? params.catch : () => params.catch,
    ...processCreateParams(params)
  });
};
var ZodNaN = class extends ZodType {
  _parse(input) {
    const parsedType = this._getType(input);
    if (parsedType !== ZodParsedType.nan) {
      const ctx = this._getOrReturnCtx(input);
      addIssueToContext(ctx, {
        code: ZodIssueCode.invalid_type,
        expected: ZodParsedType.nan,
        received: ctx.parsedType
      });
      return INVALID;
    }
    return { status: "valid", value: input.data };
  }
};
ZodNaN.create = (params) => {
  return new ZodNaN({
    typeName: ZodFirstPartyTypeKind.ZodNaN,
    ...processCreateParams(params)
  });
};
var BRAND = /* @__PURE__ */ Symbol("zod_brand");
var ZodBranded = class extends ZodType {
  _parse(input) {
    const { ctx } = this._processInputParams(input);
    const data = ctx.data;
    return this._def.type._parse({
      data,
      path: ctx.path,
      parent: ctx
    });
  }
  unwrap() {
    return this._def.type;
  }
};
var ZodPipeline = class _ZodPipeline extends ZodType {
  _parse(input) {
    const { status, ctx } = this._processInputParams(input);
    if (ctx.common.async) {
      const handleAsync = async () => {
        const inResult = await this._def.in._parseAsync({
          data: ctx.data,
          path: ctx.path,
          parent: ctx
        });
        if (inResult.status === "aborted")
          return INVALID;
        if (inResult.status === "dirty") {
          status.dirty();
          return DIRTY(inResult.value);
        } else {
          return this._def.out._parseAsync({
            data: inResult.value,
            path: ctx.path,
            parent: ctx
          });
        }
      };
      return handleAsync();
    } else {
      const inResult = this._def.in._parseSync({
        data: ctx.data,
        path: ctx.path,
        parent: ctx
      });
      if (inResult.status === "aborted")
        return INVALID;
      if (inResult.status === "dirty") {
        status.dirty();
        return {
          status: "dirty",
          value: inResult.value
        };
      } else {
        return this._def.out._parseSync({
          data: inResult.value,
          path: ctx.path,
          parent: ctx
        });
      }
    }
  }
  static create(a, b) {
    return new _ZodPipeline({
      in: a,
      out: b,
      typeName: ZodFirstPartyTypeKind.ZodPipeline
    });
  }
};
var ZodReadonly = class extends ZodType {
  _parse(input) {
    const result = this._def.innerType._parse(input);
    const freeze = (data) => {
      if (isValid(data)) {
        data.value = Object.freeze(data.value);
      }
      return data;
    };
    return isAsync(result) ? result.then((data) => freeze(data)) : freeze(result);
  }
  unwrap() {
    return this._def.innerType;
  }
};
ZodReadonly.create = (type, params) => {
  return new ZodReadonly({
    innerType: type,
    typeName: ZodFirstPartyTypeKind.ZodReadonly,
    ...processCreateParams(params)
  });
};
function cleanParams(params, data) {
  const p = typeof params === "function" ? params(data) : typeof params === "string" ? { message: params } : params;
  const p2 = typeof p === "string" ? { message: p } : p;
  return p2;
}
function custom(check, _params = {}, fatal) {
  if (check)
    return ZodAny.create().superRefine((data, ctx) => {
      const r = check(data);
      if (r instanceof Promise) {
        return r.then((r2) => {
          if (!r2) {
            const params = cleanParams(_params, data);
            const _fatal = params.fatal ?? fatal ?? true;
            ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
          }
        });
      }
      if (!r) {
        const params = cleanParams(_params, data);
        const _fatal = params.fatal ?? fatal ?? true;
        ctx.addIssue({ code: "custom", ...params, fatal: _fatal });
      }
      return;
    });
  return ZodAny.create();
}
var late = {
  object: ZodObject.lazycreate
};
var ZodFirstPartyTypeKind;
(function(ZodFirstPartyTypeKind2) {
  ZodFirstPartyTypeKind2["ZodString"] = "ZodString";
  ZodFirstPartyTypeKind2["ZodNumber"] = "ZodNumber";
  ZodFirstPartyTypeKind2["ZodNaN"] = "ZodNaN";
  ZodFirstPartyTypeKind2["ZodBigInt"] = "ZodBigInt";
  ZodFirstPartyTypeKind2["ZodBoolean"] = "ZodBoolean";
  ZodFirstPartyTypeKind2["ZodDate"] = "ZodDate";
  ZodFirstPartyTypeKind2["ZodSymbol"] = "ZodSymbol";
  ZodFirstPartyTypeKind2["ZodUndefined"] = "ZodUndefined";
  ZodFirstPartyTypeKind2["ZodNull"] = "ZodNull";
  ZodFirstPartyTypeKind2["ZodAny"] = "ZodAny";
  ZodFirstPartyTypeKind2["ZodUnknown"] = "ZodUnknown";
  ZodFirstPartyTypeKind2["ZodNever"] = "ZodNever";
  ZodFirstPartyTypeKind2["ZodVoid"] = "ZodVoid";
  ZodFirstPartyTypeKind2["ZodArray"] = "ZodArray";
  ZodFirstPartyTypeKind2["ZodObject"] = "ZodObject";
  ZodFirstPartyTypeKind2["ZodUnion"] = "ZodUnion";
  ZodFirstPartyTypeKind2["ZodDiscriminatedUnion"] = "ZodDiscriminatedUnion";
  ZodFirstPartyTypeKind2["ZodIntersection"] = "ZodIntersection";
  ZodFirstPartyTypeKind2["ZodTuple"] = "ZodTuple";
  ZodFirstPartyTypeKind2["ZodRecord"] = "ZodRecord";
  ZodFirstPartyTypeKind2["ZodMap"] = "ZodMap";
  ZodFirstPartyTypeKind2["ZodSet"] = "ZodSet";
  ZodFirstPartyTypeKind2["ZodFunction"] = "ZodFunction";
  ZodFirstPartyTypeKind2["ZodLazy"] = "ZodLazy";
  ZodFirstPartyTypeKind2["ZodLiteral"] = "ZodLiteral";
  ZodFirstPartyTypeKind2["ZodEnum"] = "ZodEnum";
  ZodFirstPartyTypeKind2["ZodEffects"] = "ZodEffects";
  ZodFirstPartyTypeKind2["ZodNativeEnum"] = "ZodNativeEnum";
  ZodFirstPartyTypeKind2["ZodOptional"] = "ZodOptional";
  ZodFirstPartyTypeKind2["ZodNullable"] = "ZodNullable";
  ZodFirstPartyTypeKind2["ZodDefault"] = "ZodDefault";
  ZodFirstPartyTypeKind2["ZodCatch"] = "ZodCatch";
  ZodFirstPartyTypeKind2["ZodPromise"] = "ZodPromise";
  ZodFirstPartyTypeKind2["ZodBranded"] = "ZodBranded";
  ZodFirstPartyTypeKind2["ZodPipeline"] = "ZodPipeline";
  ZodFirstPartyTypeKind2["ZodReadonly"] = "ZodReadonly";
})(ZodFirstPartyTypeKind || (ZodFirstPartyTypeKind = {}));
var instanceOfType = (cls, params = {
  message: `Input not instance of ${cls.name}`
}) => custom((data) => data instanceof cls, params);
var stringType = ZodString.create;
var numberType = ZodNumber.create;
var nanType = ZodNaN.create;
var bigIntType = ZodBigInt.create;
var booleanType = ZodBoolean.create;
var dateType = ZodDate.create;
var symbolType = ZodSymbol.create;
var undefinedType = ZodUndefined.create;
var nullType = ZodNull.create;
var anyType = ZodAny.create;
var unknownType = ZodUnknown.create;
var neverType = ZodNever.create;
var voidType = ZodVoid.create;
var arrayType = ZodArray.create;
var objectType = ZodObject.create;
var strictObjectType = ZodObject.strictCreate;
var unionType = ZodUnion.create;
var discriminatedUnionType = ZodDiscriminatedUnion.create;
var intersectionType = ZodIntersection.create;
var tupleType = ZodTuple.create;
var recordType = ZodRecord.create;
var mapType = ZodMap.create;
var setType = ZodSet.create;
var functionType = ZodFunction.create;
var lazyType = ZodLazy.create;
var literalType = ZodLiteral.create;
var enumType = ZodEnum.create;
var nativeEnumType = ZodNativeEnum.create;
var promiseType = ZodPromise.create;
var effectsType = ZodEffects.create;
var optionalType = ZodOptional.create;
var nullableType = ZodNullable.create;
var preprocessType = ZodEffects.createWithPreprocess;
var pipelineType = ZodPipeline.create;
var ostring = () => stringType().optional();
var onumber = () => numberType().optional();
var oboolean = () => booleanType().optional();
var coerce = {
  string: ((arg) => ZodString.create({ ...arg, coerce: true })),
  number: ((arg) => ZodNumber.create({ ...arg, coerce: true })),
  boolean: ((arg) => ZodBoolean.create({
    ...arg,
    coerce: true
  })),
  bigint: ((arg) => ZodBigInt.create({ ...arg, coerce: true })),
  date: ((arg) => ZodDate.create({ ...arg, coerce: true }))
};
var NEVER = INVALID;

// node_modules/zod-to-json-schema/dist/esm/parsers/string.js
var ALPHA_NUMERIC = new Set("ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvxyz0123456789");

// src/character-proportion.ts
var import_node_crypto3 = require("node:crypto");
var import_node_fs4 = require("node:fs");
var import_node_module4 = require("node:module");
var import_node_path5 = __toESM(require("node:path"), 1);

// src/project.ts
var nodeModule = __toESM(require("node:module"), 1);
var import_node_path4 = require("node:path");
var import_node_url = require("node:url");
var loadFromHere = nodeModule.createRequire(__flowInputsUrl);
var helper = (0, import_node_path4.resolve)((0, import_node_path4.dirname)((0, import_node_url.fileURLToPath)(__flowInputsUrl)), "../../skills/_shared/project-settings.js");

// src/outfit-frames.ts
var GARMENT_ASPECTS = ["neckline", "straps_or_sleeves", "layers", "fit", "length", "color_and_fabric"];
var SILHOUETTE_ASPECTS = ["shoulders", "chest", "waist", "hips", "limbs"];
var OUTFIT_ASPECTS = [...GARMENT_ASPECTS, ...SILHOUETTE_ASPECTS];
var MEASUREMENT = /\d\s*(?:cm|mm|kg|lbs?|inch(?:es)?|["″]|cups?\b|센티|인치|킬로|컵)|\b\d{2}[- ]?[A-H]\b/i;
var visibleWords = external_exports.string().trim().min(3).max(300).refine((words2) => !MEASUREMENT.test(words2), "outfit_measurement_refused: describe what is visible, without body sizes or units");
var outfitObservationSchema = external_exports.object({
  aspect: external_exports.enum(OUTFIT_ASPECTS),
  state: external_exports.enum(["match", "mismatch", "not_visible"]),
  observed: visibleWords
}).strict();
var staleOutfitMessage = (row) => `outfit_frame_stale: ${row.stale.map((item) => `${item.id} (${item.reasons.join(", ")})`).join("; ")}. Approve a frame from the clip selected now with character_proportion approve_outfit_frame, or retire the old one.`;

// src/scenes-vm.ts
var import_node_module3 = require("node:module");
var loadSceneRuntime = (0, import_node_module3.createRequire)(__flowInputsUrl);
var SCENES_VM_POLICY = Object.freeze({
  timeoutMs: 5e3,
  codeGeneration: Object.freeze({ strings: false, wasm: false })
});

// src/character-proportion.ts
var load2 = (0, import_node_module4.createRequire)(__flowInputsUrl);
var PROPORTION_MANIFEST_FILE = "proportion-references.json";
var PROPORTION_REVIEWS_DIR = ".work/proportion-reviews";
var FRAMINGS = [
  "full_body",
  "three_quarter_body",
  "upper_body",
  "medium_close_up",
  "outfit_preview",
  "close_up",
  "detail"
];
var BASELINE_FRAMINGS = [
  "full_body",
  "three_quarter_body",
  "upper_body",
  "medium_close_up",
  "outfit_preview"
];
var VIEWPOINTS = [
  "front",
  "three_quarter_front",
  "profile_left",
  "profile_right",
  "rear",
  "top_down",
  "worms_eye",
  "unknown"
];
var POSTURES = [
  "standing_upright",
  "seated",
  "crouched",
  "bent",
  "reclining",
  "dynamic",
  "unknown"
];
var OCCLUSIONS = [
  "none",
  "head",
  "crown_or_chin",
  "shoulders",
  "torso",
  "feet_or_legs",
  "foreground_object",
  "other_character",
  "bulky_garment",
  "hair_covering_shoulders"
];
var PERSPECTIVES = ["normal", "foreshortened", "extreme_angle", "wide_distortion"];
var DEFAULT_TOLERANCES = {
  headHeightToBodyHeight: 0.08,
  headWidthToShoulderWidth: 0.1,
  headHeightToTorsoHeight: 0.1,
  minConfidence: 0.7
};
var SHA256_RE = /^[a-f0-9]{64}$/;
var VERSION_RE = /^v[1-9]\d*$/;
var SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
var boxTuple = external_exports.tuple([
  external_exports.number().finite().min(0),
  external_exports.number().finite().min(0),
  external_exports.number().finite().positive(),
  external_exports.number().finite().positive()
]);
var landmarksSchema = external_exports.object({
  coordinateSpace: external_exports.enum(["normalized", "pixels"]).default("normalized"),
  headBox: boxTuple.optional().describe("[x, y, width, height] from crown to chin and cranium/face width"),
  bodyBox: boxTuple.optional().describe("[x, y, width, height] for full standing figure from crown to sole"),
  shoulderSpan: external_exports.object({
    leftX: external_exports.number().finite().min(0),
    rightX: external_exports.number().finite().min(0),
    y: external_exports.number().finite().min(0)
  }).strict().refine((s) => s.rightX > s.leftX, "shoulderSpan.rightX must exceed leftX").optional(),
  torsoBox: boxTuple.optional().describe("[x, y, width, height] from neck/shoulders to waist/hip")
}).strict();
var directMetricsSchema = external_exports.object({
  headHeightToBodyHeight: external_exports.number().finite().gt(0.05).lt(0.8).optional(),
  headsTall: external_exports.number().finite().min(1.5).max(12).optional(),
  headWidthToShoulderWidth: external_exports.number().finite().gt(0.1).lt(1.2).optional(),
  shoulderToHeadWidth: external_exports.number().finite().gt(0.8).lt(8).optional(),
  headHeightToTorsoHeight: external_exports.number().finite().gt(0.1).lt(1.5).optional()
}).strict();
var tolerancesSchema = external_exports.object({
  headHeightToBodyHeight: external_exports.number().finite().min(0.02).max(0.35).optional(),
  headWidthToShoulderWidth: external_exports.number().finite().min(0.02).max(0.35).optional(),
  headHeightToTorsoHeight: external_exports.number().finite().min(0.02).max(0.35).optional(),
  minConfidence: external_exports.number().finite().min(0.3).max(0.99).optional()
}).strict();
function sha256File(file) {
  return (0, import_node_crypto3.createHash)("sha256").update((0, import_node_fs4.readFileSync)(file)).digest("hex");
}
function safeLocalFile(folder, relativeOrName) {
  if (typeof relativeOrName !== "string" || !relativeOrName || import_node_path5.default.isAbsolute(relativeOrName)) return null;
  const resolved = import_node_path5.default.resolve(folder, relativeOrName);
  try {
    const realRoot = import_node_fs4.realpathSync.native(folder);
    const realTarget = import_node_fs4.realpathSync.native(resolved);
    if (!withinDirectory(realRoot, realTarget)) return null;
    if (!(0, import_node_fs4.statSync)(realTarget).isFile()) return null;
    return realTarget;
  } catch {
    return null;
  }
}
function readCharacterIdentityFacts(folder) {
  const identityPath = import_node_path5.default.join(folder, "identity.md");
  if (!(0, import_node_fs4.existsSync)(identityPath)) {
    throw new Error(`character_identity_missing: ${identityPath}`);
  }
  const source = (0, import_node_fs4.readFileSync)(identityPath, "utf8");
  const identitySha256 = (0, import_node_crypto3.createHash)("sha256").update(source).digest("hex");
  const catalog = load2("../../skills/_shared/character-identity.js");
  let heightCm = null;
  let declaredHeadsTall = null;
  let build = null;
  let proportionsText = null;
  let outfit = null;
  try {
    const character = catalog.identityCharacter(source, { ready: false });
    const physical = character.physical ?? {};
    if (physical.heightCm?.status === "confirmed" && typeof physical.heightCm.value === "number") {
      heightCm = physical.heightCm.value;
    }
    declaredHeadsTall = catalog.headsTall(character);
    if (physical.build?.status === "confirmed" && typeof physical.build.value === "string") {
      build = physical.build.value;
    }
    if (physical.proportions?.status === "confirmed" && typeof physical.proportions.value === "string") {
      proportionsText = physical.proportions.value;
    }
    if (physical.outfit?.status === "confirmed" && typeof physical.outfit.value === "string") {
      outfit = physical.outfit.value;
    }
  } catch {
  }
  const physicalFingerprint = routingHash({ heightCm, declaredHeadsTall, proportionsText, build });
  return { identityPath, identitySha256, physicalFingerprint, heightCm, declaredHeadsTall, build, proportionsText, outfit };
}
function computeBaselineFingerprint(b) {
  return routingHash({
    version: b.version,
    identitySha256: b.identitySha256,
    physicalFingerprint: b.physicalFingerprint ?? null,
    heightCm: b.heightCm,
    declaredHeadsTall: b.declaredHeadsTall,
    tolerances: b.tolerances,
    references: b.references.map((r) => ({
      id: r.id,
      framing: r.framing,
      viewpoint: r.viewpoint,
      file: r.file,
      sha256: r.sha256,
      showsFaceAndBody: r.showsFaceAndBody,
      measurements: r.measurements
    }))
  });
}
function readProportionManifest(characterFolder) {
  const file = import_node_path5.default.join(characterFolder, PROPORTION_MANIFEST_FILE);
  if (!(0, import_node_fs4.existsSync)(file)) return null;
  const safe = safeLocalFile(characterFolder, PROPORTION_MANIFEST_FILE);
  if (!safe) throw new Error("proportion_manifest_unsafe: manifest path escapes character folder");
  const parsed = JSON.parse((0, import_node_fs4.readFileSync)(safe, "utf8"));
  if (parsed?.schemaVersion !== 1 || !Array.isArray(parsed.baselines)) {
    throw new Error("proportion_manifest_invalid: expected schemaVersion:1 and baselines[]");
  }
  return parsed;
}
function inspectCharacterProportionBaseline(characterFolder) {
  const id3 = import_node_path5.default.basename(characterFolder);
  const manifest = readProportionManifest(characterFolder);
  if (!manifest || !manifest.activeVersion) {
    return {
      characterId: id3,
      folder: characterFolder,
      status: "missing",
      activeVersion: null,
      activeBaseline: null,
      baselineFingerprint: null,
      identityDrift: false,
      driftReasons: [],
      staleReferences: [],
      warnings: [],
      versions: []
    };
  }
  const active = manifest.baselines.find((b) => b.version === manifest.activeVersion) ?? null;
  if (!active || active.status !== "approved") {
    return {
      characterId: id3,
      folder: characterFolder,
      status: "stale",
      activeVersion: manifest.activeVersion,
      activeBaseline: active,
      baselineFingerprint: null,
      identityDrift: false,
      driftReasons: ["active_baseline_not_approved"],
      staleReferences: [],
      warnings: [`proportion_baseline_invalid: ${id3} activeVersion ${manifest.activeVersion} is not an approved baseline`],
      versions: manifest.baselines.map((b) => ({ version: b.version, status: b.status, approvedAt: b.approvedAt, referenceCount: b.references.length }))
    };
  }
  const minConf = active.tolerances?.minConfidence ?? DEFAULT_TOLERANCES.minConfidence;
  const staleReferences = [];
  for (const ref of active.references) {
    const local = safeLocalFile(characterFolder, ref.file);
    if (!local) {
      staleReferences.push({ id: ref.id, file: ref.file, reason: "file_missing_or_unsafe" });
      continue;
    }
    const actualSha = sha256File(local);
    if (actualSha !== ref.sha256) {
      staleReferences.push({ id: ref.id, file: ref.file, reason: "sha256_changed" });
    }
    if (typeof ref.measurements?.confidence !== "number" || ref.measurements.confidence < minConf) {
      staleReferences.push({ id: ref.id, file: ref.file, reason: "baseline_low_confidence" });
    }
  }
  const hasFullBodyFaceAnchor = active.references.some(
    (ref) => ref.framing === "full_body" && ref.showsFaceAndBody && !staleReferences.some((s) => s.id === ref.id)
  );
  if (!hasFullBodyFaceAnchor) {
    staleReferences.push({ id: "full_body", file: "", reason: "full_body_face_anchor_missing_or_stale" });
  }
  const driftReasons = [];
  let identityDrift = false;
  try {
    const facts = readCharacterIdentityFacts(characterFolder);
    if (active.heightCm !== null && facts.heightCm === null) {
      identityDrift = true;
      driftReasons.push(`heightCm_removed:${active.heightCm}->null`);
    } else if (active.heightCm !== null && facts.heightCm !== null && Math.abs(active.heightCm - facts.heightCm) > 0.01) {
      identityDrift = true;
      driftReasons.push(`heightCm_changed:${active.heightCm}->${facts.heightCm}`);
    } else if (active.heightCm === null && facts.heightCm !== null) {
      identityDrift = true;
      driftReasons.push(`heightCm_added:null->${facts.heightCm}`);
    }
    if (active.declaredHeadsTall !== null && facts.declaredHeadsTall === null) {
      identityDrift = true;
      driftReasons.push(`declaredHeadsTall_removed:${active.declaredHeadsTall}->null`);
    } else if (active.declaredHeadsTall !== null && facts.declaredHeadsTall !== null && Math.abs(active.declaredHeadsTall - facts.declaredHeadsTall) > 0.01) {
      identityDrift = true;
      driftReasons.push(`declaredHeadsTall_changed:${active.declaredHeadsTall}->${facts.declaredHeadsTall}`);
    } else if (active.declaredHeadsTall === null && facts.declaredHeadsTall !== null) {
      identityDrift = true;
      driftReasons.push(`declaredHeadsTall_added:null->${facts.declaredHeadsTall}`);
    }
    if (active.physicalFingerprint && active.physicalFingerprint !== facts.physicalFingerprint && !driftReasons.length) {
      identityDrift = true;
      driftReasons.push("physical_fields_changed");
    }
  } catch {
    identityDrift = true;
    driftReasons.push("identity_unreadable");
  }
  const warnings = [];
  if (staleReferences.length) {
    warnings.push(`proportion_reference_stale: ${id3} ${active.version} has stale reference(s): ${staleReferences.map((s) => `${s.id}(${s.reason})`).join(", ")}`);
  }
  if (identityDrift) {
    warnings.push(`proportion_baseline_drift: ${id3} identity.md changed since ${active.version} (${driftReasons.join(", ")})`);
  }
  const baselineFingerprint = active.baselineFingerprint ?? computeBaselineFingerprint(active);
  return {
    characterId: id3,
    folder: characterFolder,
    status: staleReferences.length || identityDrift ? "stale" : "ready",
    activeVersion: active.version,
    activeBaseline: active,
    baselineFingerprint,
    identityDrift,
    driftReasons,
    staleReferences,
    warnings,
    versions: manifest.baselines.map((b) => ({ version: b.version, status: b.status, approvedAt: b.approvedAt, referenceCount: b.references.length }))
  };
}
var baselineReferenceInputSchema = external_exports.object({
  id: external_exports.string().regex(SLUG_RE).describe("Unique reference slot id within this version, e.g. full-front, upper-front, outfit-vest"),
  framing: external_exports.enum(BASELINE_FRAMINGS),
  viewpoint: external_exports.enum(VIEWPOINTS).default("front"),
  file: external_exports.string().min(1).describe("Path to the approved reference image (inside the character folder or channel directory; external channel files are copied into proportion-refs/)"),
  showsFaceAndBody: external_exports.boolean().default(true).describe("Must be true for proportion baseline anchors where both face and body are visible together"),
  outfit: external_exports.string().trim().min(1).max(200).optional(),
  landmarks: landmarksSchema.optional(),
  measurements: directMetricsSchema.optional(),
  autoProbe: external_exports.boolean().optional().describe("Measure clean uniform-background studio figure automatically with ffmpeg"),
  confidence: external_exports.number().finite().min(0).max(1).optional()
}).strict();
var registerBaselineSchema = external_exports.object({
  action: external_exports.literal("register_baseline"),
  identityPath: external_exports.string().min(1).describe("<channel>/assets/characters/<id>/identity.md"),
  approvedBy: external_exports.string().trim().min(1).max(200),
  version: external_exports.string().regex(VERSION_RE).optional().describe("Explicit version tag like v1, v2; defaults to next sequential version"),
  tolerances: tolerancesSchema.optional(),
  note: external_exports.string().trim().min(1).max(1e3).optional(),
  references: external_exports.array(baselineReferenceInputSchema).min(1).max(12)
}).strict();
var inspectBaselineSchema = external_exports.object({
  action: external_exports.literal("inspect_baseline"),
  identityPath: external_exports.string().min(1),
  framing: external_exports.enum(FRAMINGS).optional(),
  viewpoint: external_exports.enum(VIEWPOINTS).optional(),
  outfit: external_exports.string().trim().min(1).optional()
}).strict();
var planOutfitPreviewSchema = external_exports.object({
  action: external_exports.literal("plan_outfit_preview"),
  identityPath: external_exports.string().min(1),
  outfitName: external_exports.string().trim().min(1).max(200),
  outfitDescription: external_exports.string().trim().min(1).max(2e3),
  framing: external_exports.enum(["full_body", "three_quarter_body", "upper_body"]).default("full_body"),
  viewpoint: external_exports.enum(["front", "three_quarter_front"]).default("front"),
  garmentReferences: external_exports.array(external_exports.string().min(1)).max(4).default([]),
  outputPath: external_exports.string().min(1).optional()
}).strict();
var characterObservationSchema = external_exports.object({
  characterId: external_exports.string().regex(SLUG_RE),
  framing: external_exports.enum(FRAMINGS),
  viewpoint: external_exports.enum(VIEWPOINTS).default("front"),
  posture: external_exports.enum(POSTURES).default("standing_upright"),
  occlusions: external_exports.array(external_exports.enum(OCCLUSIONS)).default([]),
  perspective: external_exports.enum(PERSPECTIVES).default("normal"),
  outfit: external_exports.string().trim().min(1).max(200).optional(),
  confidence: external_exports.number().finite().min(0).max(1).optional(),
  landmarks: landmarksSchema.optional(),
  measurements: directMetricsSchema.optional(),
  autoProbe: external_exports.boolean().optional().describe("Only for single-subject plain-background studio images"),
  outfitObservations: external_exports.array(outfitObservationSchema).min(1).max(OUTFIT_ASPECTS.length).optional()
}).strict();
var ATTACHMENT_ROLES = ["staging", "identity", "build", "wardrobe", "prop", "place", "style"];
var attachmentSchema = external_exports.object({
  file: external_exports.string().min(1),
  role: external_exports.enum(ATTACHMENT_ROLES),
  characterId: external_exports.string().regex(SLUG_RE).optional()
}).strict().refine(
  (row) => row.characterId || !["identity", "build", "wardrobe"].includes(row.role),
  "attachment_owner_required: name the character an identity, build or wardrobe picture belongs to"
);
var reviewProportionSchema = external_exports.object({
  action: external_exports.literal("review"),
  channelDir: external_exports.string().min(1).describe("Channel directory containing assets/characters/<id>/"),
  episodeDir: external_exports.string().min(1).optional().describe("Episode directory when reviewing a storyboard shot or episode costume image"),
  imagePath: external_exports.string().min(1).describe("Path to the generated, outfit-preview, or externally registered (e.g. Google Flow) image"),
  source: external_exports.enum(["shot_image", "outfit_preview", "google_flow", "external_import"]).default("shot_image"),
  target: external_exports.object({
    shotId: external_exports.string().trim().min(1).optional(),
    frame: external_exports.enum(["start", "end", "guide"]).optional(),
    guideFrame: external_exports.number().int().positive().optional(),
    propId: external_exports.string().trim().min(1).optional(),
    outfitName: external_exports.string().trim().min(1).optional()
  }).strict().optional(),
  previousImageSha256: external_exports.string().regex(SHA256_RE).optional().describe("SHA-256 of the prior rejected/failed candidate when re-reviewing after proportion correction"),
  supersedePriorReview: external_exports.boolean().optional().describe("Explicitly supersede an existing failed/rejected review on the exact same imageSha256 (e.g. after updating the baseline); cannot downgrade a prior failure to not_applicable"),
  attachments: external_exports.array(attachmentSchema).max(20).optional().describe("Pictures seen attached to the actual request, for google_flow and external_import"),
  characters: external_exports.array(characterObservationSchema).min(1).max(8)
}).strict();
var storedReceiptSchema = external_exports.object({
  schemaVersion: external_exports.literal(1),
  reviewId: external_exports.string().regex(SHA256_RE),
  reviewedAt: external_exports.string().min(1),
  source: external_exports.enum(["shot_image", "outfit_preview", "google_flow", "external_import"]),
  imagePath: external_exports.string().min(1),
  imageSha256: external_exports.string().regex(SHA256_RE),
  width: external_exports.number().int().positive(),
  height: external_exports.number().int().positive(),
  target: external_exports.record(external_exports.unknown()).optional(),
  characters: external_exports.array(external_exports.object({
    characterId: external_exports.string().regex(SLUG_RE),
    status: external_exports.enum(["pass", "fail", "manual_review", "not_applicable"]),
    baselineVersion: external_exports.string().nullable(),
    baselineIdentitySha256: external_exports.string().nullable(),
    baselineFingerprint: external_exports.string().nullable().optional(),
    referenceId: external_exports.string().nullable(),
    referenceFile: external_exports.string().nullable(),
    referenceSha256: external_exports.string().nullable(),
    framing: external_exports.enum(FRAMINGS),
    viewpoint: external_exports.enum(VIEWPOINTS),
    posture: external_exports.enum(POSTURES),
    occlusions: external_exports.array(external_exports.enum(OCCLUSIONS)),
    perspective: external_exports.enum(PERSPECTIVES),
    outfit: external_exports.string().optional(),
    confidence: external_exports.number().finite().min(0).max(1),
    method: external_exports.enum(["landmarks", "direct", "silhouette_probe", "none"]),
    comparisons: external_exports.array(external_exports.record(external_exports.unknown())),
    skippedMetrics: external_exports.array(external_exports.object({ metric: external_exports.string(), reason: external_exports.string() })),
    reasons: external_exports.array(external_exports.string()),
    recommendedCorrection: external_exports.record(external_exports.unknown()).optional(),
    outfitComparison: external_exports.object({
      frameId: external_exports.string(),
      frameSha256: external_exports.string().regex(SHA256_RE),
      frameFile: external_exports.string(),
      observations: external_exports.array(outfitObservationSchema),
      mismatches: external_exports.array(external_exports.enum(OUTFIT_ASPECTS)),
      manual: external_exports.array(external_exports.string())
    }).strict().optional()
  })).min(1),
  attachments: external_exports.array(external_exports.record(external_exports.unknown())).optional(),
  verdict: external_exports.enum(["pass", "fail", "manual_review"]),
  promotionAllowed: external_exports.boolean(),
  previousImageSha256: external_exports.string().regex(SHA256_RE).optional(),
  improvement: external_exports.array(external_exports.record(external_exports.unknown())).optional(),
  manualResolution: external_exports.object({
    decision: external_exports.enum(["approve", "reject"]),
    reviewer: external_exports.string().min(1),
    rationale: external_exports.string().min(5),
    reviewedAt: external_exports.string().min(1),
    imageSha256: external_exports.string().regex(SHA256_RE)
  }).optional(),
  history: external_exports.array(external_exports.record(external_exports.unknown())).optional()
});
function reviewReceiptPath(scopeRoot, imageSha256) {
  return import_node_path5.default.join(import_node_path5.default.resolve(scopeRoot), PROPORTION_REVIEWS_DIR, `${imageSha256}.json`);
}
function validateReceiptIntegrity(parsed, expectedSha256) {
  const checked = storedReceiptSchema.safeParse(parsed);
  if (!checked.success) return null;
  const receipt = checked.data;
  if (receipt.imageSha256 !== expectedSha256) return null;
  const expectedReviewId = routingHash({ imageSha256: receipt.imageSha256, verdict: receipt.verdict, characters: receipt.characters });
  if (receipt.reviewId !== expectedReviewId) return null;
  const expectedVerdict = receipt.characters.some((c) => c.status === "fail") ? "fail" : receipt.characters.some((c) => c.status === "manual_review") ? "manual_review" : "pass";
  if (receipt.verdict !== expectedVerdict) return null;
  const expectedAllowed = receipt.verdict === "pass" ? receipt.manualResolution?.decision !== "reject" : receipt.verdict === "manual_review" ? receipt.manualResolution?.decision === "approve" && receipt.manualResolution.imageSha256 === expectedSha256 : false;
  if (receipt.promotionAllowed !== expectedAllowed) return null;
  return receipt;
}
function readReceiptStatus(scopeRoot, imageSha256) {
  const file = reviewReceiptPath(scopeRoot, imageSha256);
  if (!(0, import_node_fs4.existsSync)(file)) return { path: file, exists: false, valid: true, receipt: null };
  try {
    const receipt = validateReceiptIntegrity(JSON.parse((0, import_node_fs4.readFileSync)(file, "utf8")), imageSha256);
    return { path: file, exists: true, valid: receipt !== null, receipt };
  } catch {
    return { path: file, exists: true, valid: false, receipt: null };
  }
}
var resolveManualReviewSchema = external_exports.object({
  action: external_exports.literal("resolve_manual"),
  channelDir: external_exports.string().min(1),
  episodeDir: external_exports.string().min(1).optional(),
  imagePath: external_exports.string().min(1),
  imageSha256: external_exports.string().regex(SHA256_RE),
  decision: external_exports.enum(["approve", "reject"]),
  reviewer: external_exports.string().trim().min(1).max(200),
  rationale: external_exports.string().trim().min(5).max(2e3)
}).strict();
var planCorrectionSchema = external_exports.object({
  action: external_exports.literal("plan_correction"),
  channelDir: external_exports.string().min(1),
  episodeDir: external_exports.string().min(1).optional(),
  imagePath: external_exports.string().min(1),
  characterIds: external_exports.array(external_exports.string().regex(SLUG_RE)).min(1).optional().describe("Optional subset of characters to adjust; defaults to all failed or rejected characters from the saved review"),
  preserveDetails: external_exports.string().trim().min(1).max(1e3).optional()
}).strict();
function resolveEpisodeScopes(episodeDir) {
  let cursor = import_node_fs4.realpathSync.native(import_node_path5.default.resolve(episodeDir));
  const original = cursor;
  let channelDir = null;
  let owningEpisodeDir = null;
  for (let depth = 0; depth < 12; depth++) {
    const parent = import_node_path5.default.dirname(cursor);
    if (import_node_path5.default.basename(parent) === "episodes") {
      owningEpisodeDir = cursor;
      channelDir = import_node_path5.default.dirname(parent);
      break;
    }
    if (parent === cursor) break;
    cursor = parent;
  }
  if (!channelDir) {
    cursor = original;
    for (let depth = 0; depth < 8; depth++) {
      if ((0, import_node_fs4.existsSync)(import_node_path5.default.join(cursor, "assets", "characters"))) {
        channelDir = cursor;
        break;
      }
      const parent = import_node_path5.default.dirname(cursor);
      if (parent === cursor) break;
      cursor = parent;
    }
  }
  const scopeRoots = [...new Set([original, owningEpisodeDir, channelDir].filter((x) => Boolean(x)))];
  return { channelDir, owningEpisodeDir, scopeRoots };
}
function isCanonicalExemptSheet(channelDir, realImage) {
  const charsRoot = import_node_path5.default.join(channelDir, "assets", "characters");
  if (!withinDirectory(charsRoot, realImage)) return false;
  const rel = import_node_path5.default.relative(charsRoot, realImage).split(import_node_path5.default.sep);
  const charId = rel[0];
  if (!charId || !SLUG_RE.test(charId)) return false;
  const folder = import_node_path5.default.join(charsRoot, charId);
  const panelsFile = import_node_path5.default.join(folder, "panels.json");
  if ((0, import_node_fs4.existsSync)(panelsFile)) {
    try {
      const panels = JSON.parse((0, import_node_fs4.readFileSync)(panelsFile, "utf8")).panels ?? {};
      for (const [slot, entry] of Object.entries(panels)) {
        if (!["face", "front", "side", "back", "msr"].includes(slot)) continue;
        if (entry?.purpose && entry.purpose !== "character_reference") continue;
        const f = entry?.file ? safeLocalFile(folder, entry.file) : null;
        if (f && f === realImage) return true;
      }
    } catch {
    }
  }
  const turnaround = safeLocalFile(folder, "flow-turnaround.png");
  if (turnaround && turnaround === realImage) return true;
  if (import_node_path5.default.basename(realImage).startsWith("sheet-") && import_node_path5.default.dirname(realImage) === import_node_fs4.realpathSync.native(folder)) return true;
  const inspection = inspectCharacterProportionBaseline(folder);
  if (inspection.status === "ready" && inspection.activeBaseline) {
    for (const ref of inspection.activeBaseline.references) {
      const f = safeLocalFile(folder, ref.file);
      if (f && f === realImage) return true;
    }
  }
  return false;
}
function checkOneImageAgainstGate(params) {
  const outfits = params.bodied && !params.role.startsWith("costume:") ? params.outfits ?? [] : [];
  const { channelDir, scopeRoots, imageFile, role, shotId, characterIds, bodied, evidenceFiles } = params;
  const realChannel = import_node_fs4.realpathSync.native(import_node_path5.default.resolve(channelDir));
  const baselinedChars = [];
  for (const id3 of characterIds) {
    if (!SLUG_RE.test(id3)) continue;
    const folder = import_node_path5.default.join(realChannel, "assets", "characters", id3);
    const manifestPath = import_node_path5.default.join(folder, PROPORTION_MANIFEST_FILE);
    const identityPath = import_node_path5.default.join(folder, "identity.md");
    if ((0, import_node_fs4.existsSync)(manifestPath)) {
      evidenceFiles[manifestPath] = sha256File(manifestPath);
      if ((0, import_node_fs4.existsSync)(identityPath)) evidenceFiles[identityPath] = sha256File(identityPath);
      const inspection = inspectCharacterProportionBaseline(folder);
      if (inspection.activeBaseline) {
        for (const ref of inspection.activeBaseline.references) {
          const refFile = safeLocalFile(folder, ref.file);
          evidenceFiles[refFile ?? import_node_path5.default.join(folder, ref.file)] = refFile ? sha256File(refFile) : null;
        }
      }
      baselinedChars.push({ id: id3, inspection });
    } else {
      evidenceFiles[manifestPath] = null;
    }
  }
  let realImage;
  try {
    realImage = import_node_fs4.realpathSync.native(imageFile);
    if (!withinDirectory(realChannel, realImage) || !(0, import_node_fs4.statSync)(realImage).isFile()) {
      if (bodied && baselinedChars.length) {
        return {
          code: "proportion_review_required",
          shotId,
          role,
          imagePath: imageFile,
          imageSha256: "",
          characters: baselinedChars.map((b) => b.id),
          message: `proportion_review_required: ${shotId ?? role} (${imageFile}) is unreadable or outside the channel directory`
        };
      }
      return null;
    }
  } catch {
    if (bodied && baselinedChars.length) {
      return {
        code: "proportion_review_required",
        shotId,
        role,
        imagePath: imageFile,
        imageSha256: "",
        characters: baselinedChars.map((b) => b.id),
        message: `proportion_review_required: ${shotId ?? role} (${imageFile}) is missing or unreadable`
      };
    }
    return null;
  }
  if (isCanonicalExemptSheet(realChannel, realImage)) return null;
  const imageSha256 = sha256File(realImage);
  if (role === "wardrobe" && characterIds.length === 1 && params.outfits?.some((row) => row.characterId === characterIds[0] && row.frames.some((frame2) => frame2.path === realImage && frame2.sha256 === imageSha256))) return null;
  const relPath = import_node_path5.default.relative(realChannel, realImage).split(import_node_path5.default.sep).join("/");
  const statuses = scopeRoots.map((root) => readReceiptStatus(root, imageSha256));
  for (const st of statuses) {
    evidenceFiles[st.path] = st.exists ? sha256File(st.path) : null;
  }
  const invalid = statuses.find((st) => st.exists && !st.valid);
  if (invalid) {
    return {
      code: "proportion_review_stale",
      shotId,
      role,
      imagePath: relPath,
      imageSha256,
      characters: characterIds,
      message: `proportion_review_stale: ${shotId ?? role} (${relPath}) has a corrupted or inconsistent proportion review receipt at ${invalid.path}; re-run character_proportion action:"review"`
    };
  }
  const validReceipts = statuses.map((st) => st.receipt).filter((r) => r !== null);
  if (validReceipts.length) {
    const byTimeDesc = [...validReceipts].sort((a, b) => Date.parse(b.reviewedAt) - Date.parse(a.reviewedAt));
    const failing = byTimeDesc.find((r) => r.verdict === "fail" || r.manualResolution?.decision === "reject");
    const passing = byTimeDesc.find((r) => r.promotionAllowed);
    const chosen = failing && (!passing || Date.parse(failing.reviewedAt) >= Date.parse(passing.reviewedAt)) ? failing : byTimeDesc[0];
    const isLegacyAdvisoryOnly = baselinedChars.length === 0 && chosen.verdict === "manual_review" && !chosen.manualResolution && chosen.characters.every((c) => c.status === "not_applicable" || c.status === "manual_review" && c.reasons.includes("baseline_missing") && !c.reasons.some((reason) => reason.startsWith("outfit_")));
    if (isLegacyAdvisoryOnly && !outfits.length) return null;
    if (chosen.verdict === "fail" || chosen.manualResolution?.decision === "reject") {
      const flagged = chosen.characters.filter((c) => c.status === "fail").map((c) => c.characterId);
      return {
        code: "proportion_out_of_spec",
        shotId,
        role,
        imagePath: relPath,
        imageSha256,
        characters: flagged.length ? flagged : characterIds,
        message: `proportion_out_of_spec: ${shotId ?? role} (${relPath}) failed character proportion review (${flagged.join(", ") || characterIds.join(", ")}); correct with character_proportion plan_correction / shot_image ${["fixProportion", "fixOutfit"].filter((_, i) => chosen.characters.some((c) => i ? c.outfitComparison?.mismatches.length : c.status === "fail" && (c.recommendedCorrection || !c.reasons.some((reason) => reason.startsWith("outfit_mismatch:"))))).join(" and ") || "editExisting with a prompt naming the change"} and re-review before promoting to video`
      };
    }
    if (!isLegacyAdvisoryOnly && chosen.verdict === "manual_review" && (!chosen.promotionAllowed || chosen.manualResolution?.decision !== "approve" || chosen.manualResolution.imageSha256 !== imageSha256)) {
      const pending = chosen.characters.filter((c) => c.status === "manual_review").map((c) => c.characterId);
      return {
        code: "proportion_manual_review_required",
        shotId,
        role,
        imagePath: relPath,
        imageSha256,
        characters: pending.length ? pending : characterIds,
        message: `proportion_manual_review_required: ${shotId ?? role} (${relPath}) has uncertain proportion measurements (${pending.join(", ") || characterIds.join(", ")}); inspect and resolve with character_proportion action:"resolve_manual" before promoting to video`
      };
    }
    if (bodied && baselinedChars.length) {
      const staleChars = [];
      for (const { id: id3, inspection } of baselinedChars) {
        const evalRow = chosen.characters.find((c) => c.characterId === id3);
        if (!evalRow) {
          staleChars.push(`${id3}(not_in_review)`);
          continue;
        }
        if (evalRow.status === "not_applicable") {
          staleChars.push(`${id3}(bodied_picture_cannot_use_${evalRow.framing}_exemption)`);
          continue;
        }
        if (inspection.status !== "ready" || !inspection.activeBaseline) {
          staleChars.push(`${id3}(baseline_stale)`);
          continue;
        }
        if (evalRow.baselineVersion !== inspection.activeBaseline.version || evalRow.baselineIdentitySha256 !== inspection.activeBaseline.identitySha256 || inspection.baselineFingerprint && evalRow.baselineFingerprint && evalRow.baselineFingerprint !== inspection.baselineFingerprint) {
          staleChars.push(`${id3}(baseline_updated:${evalRow.baselineVersion}->${inspection.activeBaseline.version})`);
        }
      }
      if (staleChars.length) {
        return {
          code: "proportion_review_stale",
          shotId,
          role,
          imagePath: relPath,
          imageSha256,
          characters: baselinedChars.map((b) => b.id),
          message: `proportion_review_stale: ${shotId ?? role} (${relPath}) review does not satisfy current approved proportion baselines (${staleChars.join(", ")}); re-run character_proportion action:"review"`
        };
      }
    }
    const unproven = outfits.filter((row) => !row.frames.some((frame2) => frame2.sha256 === chosen.characters.find((c) => c.characterId === row.characterId)?.outfitComparison?.frameSha256));
    if (unproven.length) {
      return {
        code: "proportion_review_stale",
        shotId,
        role,
        imagePath: relPath,
        imageSha256,
        characters: unproven.map((row) => row.characterId),
        message: `proportion_review_stale: ${shotId ?? role} (${relPath}) was not compared with the current outfit frame of ${unproven.map((row) => row.characterId).join(", ")}. ` + (unproven.find((row) => !row.frames.length) ? staleOutfitMessage(unproven.find((row) => !row.frames.length)) : 'Re-run character_proportion action:"review" with target.shotId and outfitObservations')
      };
    }
    return null;
  }
  if (bodied && baselinedChars.length) {
    return {
      code: "proportion_review_required",
      shotId,
      role,
      imagePath: relPath,
      imageSha256,
      characters: baselinedChars.map((b) => b.id),
      message: `proportion_review_required: ${shotId ?? role} (${relPath}) shows character(s) with approved proportion baselines (${baselinedChars.map((b) => b.id).join(", ")}) and has no proportion review for sha256 ${imageSha256.slice(0, 12)}; run character_proportion action:"review" before promoting to video`
    };
  }
  if (outfits.length) {
    const ids2 = outfits.map((row) => row.characterId);
    return {
      code: "proportion_review_required",
      shotId,
      role,
      imagePath: relPath,
      imageSha256,
      characters: ids2,
      message: `proportion_review_required: ${shotId ?? role} (${relPath}) shows ${ids2.join(", ")}, whose clothing has an approved frame, and has no review for sha256 ${imageSha256.slice(0, 12)}; run character_proportion action:"review" with target.shotId and outfitObservations`
    };
  }
  return null;
}
function checkCostumePictureForSync(channelDir, episodeDir, imageFile, wearerId, propId) {
  const { scopeRoots } = resolveEpisodeScopes(episodeDir);
  const evidenceFiles = {};
  return checkOneImageAgainstGate({
    channelDir,
    scopeRoots,
    imageFile,
    role: `costume:${propId}`,
    characterIds: [wearerId],
    bodied: true,
    evidenceFiles
  });
}
var checkGateSchema = external_exports.object({
  action: external_exports.literal("check_gate"),
  channelDir: external_exports.string().min(1),
  episodeDir: external_exports.string().min(1).optional(),
  shotIds: external_exports.array(external_exports.string().trim().min(1)).optional(),
  imagePath: external_exports.string().min(1).optional(),
  characterIds: external_exports.array(external_exports.string().regex(SLUG_RE)).optional()
}).strict();
var frameId = external_exports.string().min(1).max(200);
var approveOutfitSchema = external_exports.object({
  action: external_exports.literal("approve_outfit_frame"),
  episodeDir: external_exports.string().min(1),
  shotId: external_exports.string().trim().min(1),
  characterId: external_exports.string().regex(SLUG_RE),
  atSeconds: external_exports.number().finite().nonnegative(),
  viewpoint: external_exports.enum(VIEWPOINTS),
  framing: external_exports.enum(FRAMINGS),
  posture: external_exports.enum(POSTURES),
  shows: external_exports.object(Object.fromEntries(OUTFIT_ASPECTS.map((aspect) => [aspect, visibleWords.optional()]))).strict(),
  frameSha256: external_exports.string().regex(SHA256_RE).optional(),
  approvedBy: external_exports.string().trim().min(1).max(200).optional(),
  from: external_exports.string().trim().min(1).optional(),
  through: external_exports.string().trim().min(1).optional()
}).strict();
var outfitFramesSchema = external_exports.object({
  action: external_exports.literal("outfit_frames"),
  episodeDir: external_exports.string().min(1),
  shotId: external_exports.string().trim().min(1),
  framing: external_exports.enum(FRAMINGS).optional(),
  viewpoint: external_exports.enum(VIEWPOINTS).optional()
}).strict();
var retireOutfitSchema = external_exports.object({
  action: external_exports.literal("retire_outfit_frame"),
  episodeDir: external_exports.string().min(1),
  frameId,
  rationale: external_exports.string().trim().min(5).max(2e3)
}).strict();
var characterProportionSchema = external_exports.discriminatedUnion("action", [
  registerBaselineSchema,
  inspectBaselineSchema,
  planOutfitPreviewSchema,
  reviewProportionSchema,
  resolveManualReviewSchema,
  planCorrectionSchema,
  checkGateSchema,
  approveOutfitSchema,
  outfitFramesSchema,
  retireOutfitSchema
]);
var batchScope = { action: true, channelDir: true, episodeDir: true };
var proportionBatchSchema = external_exports.discriminatedUnion("action", [
  reviewProportionSchema.pick(batchScope).extend({ items: external_exports.array(reviewProportionSchema.omit(batchScope)).min(1).max(100) }),
  resolveManualReviewSchema.pick(batchScope).extend({ items: external_exports.array(resolveManualReviewSchema.omit(batchScope)).min(1).max(100) })
]);

// src/flow-inputs.ts
var import_node_crypto5 = require("node:crypto");
var import_node_fs6 = require("node:fs");
var import_node_module15 = require("node:module");
var import_node_path7 = require("node:path");
var import_node_util = require("node:util");

// src/shot-image-basis.ts
var import_node_crypto4 = require("node:crypto");

// src/shot-image-direction.ts
var import_node_module5 = require("node:module");
var load3 = (0, import_node_module5.createRequire)(__flowInputsUrl);
var visible = external_exports.string().trim().min(1).refine((s) => !nonEnglishOutsideQuotes(s), "Write visible cues in English.");
var imageDirectionSchema = external_exports.object({
  evidence: visible.optional().describe("The detail the viewer should notice now, in English. Leave later discoveries out."),
  focus: external_exports.union([visible, external_exports.array(visible).min(2).max(3)]).optional().describe("One sharp subject or two to three planes in order from near to far at this instant."),
  expression: external_exports.record(external_exports.string().min(1), visible.nullable()).optional().describe("Visible cues by actor ID at this instant. Use hold to continue the last cue or null to clear it.")
}).strict();
function openingMark(card) {
  return card.visual?.guideFrames?.find((g) => g.triggers?.includes("opening") || g.cameraAnchor === "start");
}
var isOpening = (mark) => !mark || mark.triggers?.includes("opening") || mark.cameraAnchor === "start";
function markDirection(card, mark) {
  const row = mark ?? openingMark(card);
  const index = row ? card.visual?.guideFrames?.indexOf(row) ?? -1 : -1;
  const cues = row?.imageDirection?.expression;
  const held = Object.fromEntries(Object.entries(cues ?? {}).filter(([, v]) => v === "hold").map(([id3]) => {
    for (let i = index - 1; i >= 0; i--) {
      const previous = card.visual?.guideFrames?.[i]?.imageDirection?.expression?.[id3];
      if (previous !== void 0 && previous !== "hold") return [id3, previous];
    }
    const initial = card.visual?.expression;
    return [id3, initial?.[id3] ?? initial?.[JSON.stringify(id3)] ?? null];
  }));
  return { row, held };
}
function imageMarkBasis(card, mark) {
  const { row, held } = markDirection(card, mark);
  const start = isOpening(row);
  const preview = card.visual?.stagingPreview;
  const index = row ? (card.visual?.guideFrames?.indexOf(row) ?? -1) + 1 : 0;
  const frame2 = start ? preview?.start : row?.cameraAnchor === "end" ? preview?.end : preview?.waypoints?.[index];
  const { imageDirection, framing, visibleHands, visibleRegions, visibleSubjects, momentIds, prompt, picture } = row ?? {};
  return {
    imageDirection,
    framing,
    visibleHands,
    visibleRegions,
    visibleSubjects,
    momentIds,
    prompt,
    picture,
    ...Object.keys(held).length ? { held } : {},
    source: frame2?.sha256
  };
}

// src/timing-check.ts
var import_node_module7 = require("node:module");

// ../skills/_shared/genai-scene-limits.json
var genai_scene_limits_default = {
  maxReferencedCharacters: 2,
  maxCharacterImages: 2,
  h3Frames: { min: 124, max: 345, step: 17, offset: 5, fps: 24 }
};

// src/genai-frames.ts
var H3_FRAMES = genai_scene_limits_default.h3Frames;
var H3_EXTEND_OVERLAP_FRAMES = 22;
var H3_EXTEND_FRAMES = {
  min: H3_FRAMES.min - H3_EXTEND_OVERLAP_FRAMES,
  max: H3_FRAMES.max - H3_EXTEND_OVERLAP_FRAMES,
  step: H3_FRAMES.step,
  offset: 0,
  fps: H3_FRAMES.fps
};

// src/duration-check.ts
var import_node_module6 = require("node:module");
var import_video_duration = __toESM(require_video_duration(), 1);
var H3_FRAMES2 = genai_scene_limits_default.h3Frames;
var load4 = (0, import_node_module6.createRequire)(__flowInputsUrl);

// src/timing-check.ts
var load5 = (0, import_node_module7.createRequire)(__flowInputsUrl);

// src/action-spec.ts
var import_node_module8 = require("node:module");
var id = external_exports.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/);
var label = external_exports.string().regex(/^[A-Za-z][A-Za-z'-]*( [A-Za-z][A-Za-z'-]*){0,3}$/);
var revision = external_exports.string().regex(/^[a-f0-9]{64}$/);
var words = {
  limb: ["hand", "forearm", "elbow", "knee", "foot"],
  side: ["left", "right", "both"],
  grip: ["left hand", "right hand", "both hands"],
  exit: ["left", "right", "upward", "downward"],
  reach: ["extended", "close"],
  pivot: ["inward", "outward", "none"],
  recovery: ["retract", "land", "continue"],
  gap: ["closing", "steady", "opening"],
  phase: ["rising", "apex", "descending", "landing"],
  medium: ["light", "water", "fire", "air"],
  spread: ["ray", "area", "projectile"],
  load: ["heavy", "light", "restrained"],
  role: ["active", "waiting", "down", "offscreen", "supporting"],
  traction: ["gripping", "drifting", "regaining"],
  flight: ["released", "in flight"]
};
var profiles = {
  unarmed: ["limb", "side", "support", "recovery"],
  sword: ["prop", "grip", "exit"],
  polearm: ["prop", "grip", "reach", "tip"],
  kick: ["side", "support", "pivot", "recovery"],
  dodge_counter: ["threat", "clearance", "reply"],
  rush_chase: ["destination", "gap"],
  aerial: ["phase", "support", "recovery"],
  magic: ["source", "medium", "spread"],
  giant: ["comparator", "load"],
  group: ["roster"],
  projectile: ["launcher", "object", "flight"],
  vehicle: ["vehicle", "road", "traction"]
};
var profileNames = Object.keys(profiles);
var actions = {
  extract: "pulls free",
  swing: "swings",
  thrust: "thrusts",
  kick: "kicks",
  punch: "punches",
  advance: "advances",
  evade: "sidesteps",
  leap: "leaps",
  land: "lands",
  cast: "casts",
  release: "releases",
  drive: "drives",
  hold: "holds position",
  turn: "turns",
  fall: "falls",
  brace: "braces",
  carry: "carries",
  slide: "slides",
  descend: "descends",
  raise: "raises"
};
var outcomes = {
  miss: "clears",
  block: "stops against",
  deflect: "glances off",
  contact: "strikes",
  sustain: "stays against",
  release: "leaves",
  land: "lands on",
  travel: "reaches",
  hold: "stays beside",
  hidden: "disappears behind"
};
var sounds = { air: "Air whistles past", stone: "Stone cracks", metal: "Metal rings", cloth: "Fabric rustles", step: "A footstep sounds", wood: "Wood snaps", breath: "A breath catches" };
var response = { recoil: "recoils", brace: "braces", duck: "ducks", step: "steps back", turn: "turns aside", hold: "holds still", stagger: "staggers", fall: "falls" };
var keys = (v) => Object.keys(v);
var delta = external_exports.object({ entity: id, property: external_exports.enum(["pose", "custody", "support", "location"]), before: id, after: id, observed: external_exports.boolean().optional(), gapReason: external_exports.string().trim().min(1).max(160).optional() }).strict();
var effect = external_exports.object({
  id,
  shot: id,
  moment: id,
  target: id.optional(),
  outcome: external_exports.enum(keys(outcomes)).optional(),
  witness: id.optional(),
  response: external_exports.enum(keys(response)).optional(),
  sound: external_exports.enum(keys(sounds)).optional(),
  deltas: external_exports.array(delta).max(8).optional()
}).strict();
var motion = external_exports.object({
  id,
  shot: id,
  moment: id,
  actor: id.optional(),
  prop: id.optional(),
  cause: id.optional(),
  kind: external_exports.enum(["directed", "collision", "solo", "sustained", "noncontact", "ensemble", "stillness"]).optional(),
  profiles: external_exports.array(external_exports.enum(profileNames)).max(12).optional(),
  verb: external_exports.enum(keys(actions)).optional(),
  path: external_exports.enum(["left", "right", "forward", "backward", "upward", "downward", "in a rising arc", "in a downward arc", "in place"]).optional(),
  rhythm: external_exports.enum(["load", "drive", "brake", "carry", "hold"]).optional(),
  attributes: external_exports.record(id, id.or(external_exports.string().max(32))).optional(),
  roster: external_exports.array(external_exports.object({ entity: id, role: external_exports.enum(words.role) }).strict()).max(24).optional(),
  effects: external_exports.array(effect).max(16).optional()
}).strict();
var actionSpecSchema = external_exports.object({
  version: external_exports.literal(1),
  source: external_exports.string().trim().min(1).max(480).optional(),
  entities: external_exports.record(id, label),
  motions: external_exports.array(motion).min(1).max(256),
  locks: external_exports.array(external_exports.object({ path: external_exports.string().min(1).max(160), value: external_exports.string().max(120), evidence: external_exports.string().trim().min(1).max(240) }).strict()).max(128).optional(),
  reset: external_exports.object({
    keys: external_exports.array(external_exports.string().regex(/^[a-zA-Z0-9_-]+[.](pose|custody|location|support)$/)).min(1).max(64),
    evidence: external_exports.string().trim().min(1).max(240)
  }).strict().optional(),
  texture: external_exports.enum(["natural", "muted", "crisp"]).optional()
}).strict();
var editValue = external_exports.union([external_exports.string().max(480), motion.shape.profiles.unwrap(), motion.shape.roster.unwrap(), motion.shape.effects.unwrap()]).nullable();
var actionResolveSchema = external_exports.object({
  path: external_exports.string().min(1),
  sceneNo: external_exports.number().int().positive(),
  expectedSha256: revision,
  draft: actionSpecSchema.optional(),
  route: external_exports.enum(["gateway_h3", "google_flow", "higgsfield_wan3_0", "other"]).optional(),
  previousDigest: revision.optional(),
  edits: external_exports.array(external_exports.object({ path: external_exports.string().max(160), before: editValue, value: editValue }).strict()).min(1).max(64).optional()
}).strict();
var load6 = (0, import_node_module8.createRequire)(__flowInputsUrl);

// src/shot-size.ts
var fear = /공포|두려|불안|긴장|불길|무서|초조|\b(fear(?:ful|ing|s)?|afraid|dread|terror|terrified|uneasy|unease|anxiety|anxious|suspense|tension|panic\w*)\b/i;
var loss = /슬픔|슬프|상실|고립|고독|외로|외롭|쓸쓸|절망|소외|연민|\b(grief|griev\w*|sad\w*|loss|lonel\w*|isolat\w*|despair|compassion)\b/i;
var face = /얼굴|표정|눈물|눈빛|시선|입술|미소|\b(face|expression|gaze|eyes|tears?|lips?|smile)\b/i;
var rules = [
  {
    intent: /경외|압도|무력|\b(awe|overwhelmed|powerless\w*)\b/i,
    cue: /풍경|지평선|광활|거대|\b(vast|tiny|dwarfed|horizon|landscape)\b/i,
    size: "els",
    why: "Keep a human reference against the full expanse. A closer view loses the scale difference."
  },
  {
    intent: loss,
    cue: /빈자리|빈 의자|텅 빈|혼자|홀로|\b(alone|empty|vacant|apart)\b/i,
    size: "ws",
    why: "Let the audience discover the absence in the space around the person. A face alone hides it."
  },
  {
    intent: fear,
    cue: /배경|뒤편|뒤에서|뒷문|복도|\b(background|behind|doorway|corridor|hallway)\b/i,
    size: "ws",
    why: "Keep the possible danger and the unaware person visible together so the audience can notice it first."
  },
  {
    intent: /웃음|코미디|민망|환희|기쁨|해방|\b(comedy|amusement|embarrass\w*|joy|triumph|freedom)\b/i,
    cue: /전신|발걸음|넘어|달려|춤|\b(trips?|falls?|runs?|danc\w*|feet|whole body)\b/i,
    size: "fs",
    why: "Keep the feet and the outcome of the movement in view. A face crop loses the physical payoff."
  },
  {
    intent: /분노|위압|대립|갈등|\b(anger|angry|rage|intimidat\w*|conflict)\b/i,
    cue: /다가|물러|뒤로|걸음|\b(steps?|advances?|backs away|recoils?)\b/i,
    size: "mfs",
    why: "Keep the change of stance and distance legible before isolating the reaction."
  },
  {
    intent: fear,
    cue: /손끝|초침|동공|땀방울|\b(fingertip|second hand|pupil|bead of sweat)\b/i,
    size: "ecu",
    why: "Isolate the minute change that sustains anticipation. It would disappear in a wider view."
  },
  {
    intent: /설렘|친밀|사랑|신뢰|긴장|갈등|위험|\b(love|trust|intima\w*|tension|conflict|danger)\b/i,
    cue: /두 사람|두 인물|둘이|\b(both (people|characters|riders|actors)|the pair|each other|between them)\b/i,
    size: "ms",
    why: "Hold both people and their gestures together so the audience can compare their reactions."
  },
  {
    intent: /안도|안심|설렘|망설|수치|죄책|\b(relief|relieved|hesitat\w*|shame|guilt|longing)\b/i,
    cue: /어깨|숨|호흡|고개|시선|\b(shoulders?|breath\w*|exhale\w*|gaze|head)\b/i,
    size: "mcu",
    why: "Read the expression and the release or hesitation in the upper body together. A tighter crop loses the posture."
  },
  ...[fear, loss, /분노|사랑|충격|경악|결심|\b(anger|love|shock\w*|resolve|determination)\b/i].map((intent) => ({
    intent,
    cue: face,
    size: "cu",
    why: "Let the audience read the change in expression. A wider shot would make that reaction harder to see."
  }))
];

// src/viewer-intent.ts
var import_node_module9 = require("node:module");
var loadIntentContract = (0, import_node_module9.createRequire)(__flowInputsUrl);

// src/directing-context.ts
var import_node_module10 = require("node:module");
var load7 = (0, import_node_module10.createRequire)(__flowInputsUrl);

// src/directing-resolver.ts
var import_node_module11 = require("node:module");
var loadResolverMod = (0, import_node_module11.createRequire)(__flowInputsUrl);
var loadContract = (0, import_node_module11.createRequire)(__flowInputsUrl);

// src/shot-composition.ts
var nodeModule2 = __toESM(require("node:module"), 1);

// src/video-prompt.ts
var import_node_module12 = require("node:module");

// src/scene-edit-grammar.ts
var material = "(?:brass|metal|glass|wooden|paper|stone|silver|gold|red|blue|green|black|white|brown|small|large|open|closed|left|right|front|back|wet|empty)";
var object = "(?:key|keys|door|doorway|window|lamp|light|desk|table|chair|counter|floor|wall|shelf|rail|hallway|corridor|street|alley|room|mirror|phone|letter|envelope|book|bag|cup|glass|bowl|box|clock|coat|peg|handle|latch|frame|foreground|background|hand|hands|face|eyes|shoulder|shoulders)";
var noun = "(?:the|a|an|her|his|their|its) (?:" + material + " ){0,3}" + object;
var figure = "(?:\u24C8(?:['\u2019]s (?:face|eyes|hands?|shoulders?|coat|back))?|\u24C2)";
var subject = "(?:" + figure + "|" + noun + ")";
var location = "(?:(?:at|by|near|beside|behind|past|through|across|towards?|in front of|away from) " + subject + ")";
var timing = "(?: (?:after|before|during|following) (?:the )?(?:first|second|third|fourth|next|last|final|opening|closing) (?:spoken )?(?:line|turn|sentence)| until \u24C8 (?:finishes|begins|ends) (?:her|his|their|the) (?:first |last |next |final )?(?:line|turn|sentence))?";
var action = "(?:steps? (?:back|forward|aside)|(?:is |are )?(?:standing|waiting) " + location + "|(?:waits?|stands?|walks?|moves?|leans?|stops?)(?: " + location + ")?|(?:watches?|sees?|greets?|approaches?) " + subject + "|(?:looks?|glances?|turns?) (?:at|to|towards?) " + subject + "|(?:nods?|smiles?|blinks?|frowns?|shrugs?|pauses?|hesitates?|turns? away)(?: slowly| briefly)?|(?:raises?|lowers?) (?:an eyebrow|her eyes|his eyes|their eyes|a hand)|(?:raises?|lifts?) (?:a|her|his|their) hand to answer the (?:door|phone)|exchanges? (?:a glance|glances|a look)(?: " + location + ")?)";
var stage = new RegExp("^(?:(?:hold on|open on|cut to|show|pan to|push in on|close on) " + subject + "|rack focus from " + subject + " to " + subject + "|keep " + figure + " (?:sharp|in focus|in frame|still)|use a (?:wide|medium|close|tracking) shot of " + figure + "(?: and " + figure + ")?|\u24C8(?: and \u24C8)? " + action + ")(?: (?:as|while) \u24C8 " + action + ")?" + timing + "$", "iu");

// src/higgsfield-contract.ts
var HIGGSFIELD_ORIGIN = "https://genai.astravision.co.kr";
var HIGGSFIELD_MUSE = "muse_video_2_0";
var HIGGSFIELD_MODELS = {
  seedance_2_5: { resolutions: ["480p", "720p", "1080p", "4k"], imageLimit: 30, audioLimit: 10, videoLimit: 10 },
  seedance_2_5_flash: { resolutions: ["480p", "720p"], imageLimit: 10, audioLimit: 5, videoLimit: 5 },
  magi_2: { resolutions: ["1080p"], imageLimit: 10, audioLimit: 5, videoLimit: 5 },
  [HIGGSFIELD_MUSE]: {
    resolutions: ["720p"],
    imageLimit: 20,
    audioLimit: 5,
    videoLimit: 5,
    modes: ["generate", "video_edit", "video_extend"],
    durationRange: [4, 30],
    minVideoSeconds: 4,
    maxVideoSecondsTotal: 30,
    nativeAllDeliveries: true,
    audioToggle: false,
    nativeAudio: true,
    openingImage: false,
    endingImage: false,
    referenceLabels: "at_compact",
    promptReference: "skills/generate-cut-videos/references/prompt-muse.md"
  }
};
var model = external_exports.enum(Object.keys(HIGGSFIELD_MODELS));
var ratios = external_exports.enum(["21:9", "16:9", "4:3", "1:1", "3:4", "9:16"]);
var higgsfieldOptions = external_exports.object({
  model: model.optional(),
  resolution: external_exports.string().optional(),
  aspectRatio: ratios.optional(),
  generateAudio: external_exports.boolean().optional(),
  maxCredits: external_exports.number().finite().nonnegative().optional(),
  reserveUsd: external_exports.number().finite().nonnegative().optional(),
  outputPath: external_exports.string().optional(),
  filename: external_exports.string().optional()
}).strict();
var roleSchema = external_exports.enum([
  "start_image",
  "end_image",
  "image_references",
  "audio_references",
  "video_references"
]);
var confirmedMedia = external_exports.object({
  role: roleSchema,
  value: external_exports.string().min(1),
  sha256: external_exports.string().regex(/^[a-f0-9]{64}$/)
});
var quoteSchema = external_exports.object({
  id: external_exports.string().uuid(),
  workspace_id: external_exports.string().min(1),
  request_key: external_exports.string().regex(/^[a-f0-9]{64}$/),
  quote_ref: external_exports.string().min(1),
  credits: external_exports.number().finite().nonnegative(),
  gateway_origin: external_exports.literal(HIGGSFIELD_ORIGIN),
  medias: external_exports.array(confirmedMedia)
});
var receiptSchema = quoteSchema.extend({
  status: external_exports.enum(["quoted", "submitting", "submitted", "completed", "failed"]),
  adjustments: external_exports.record(external_exports.unknown()).default({}),
  job_id: external_exports.string().min(1).nullable(),
  result_url: external_exports.string().nullable(),
  detail: external_exports.string().nullable()
});

// src/scene-prompt-profile.ts
var ordered = {
  cutTiming: "cut_order",
  referenceLabels: "indexed",
  allowsGeneratedVoice: false
};
var veo = { ...ordered, writer: "veo", cutTiming: "action_beats", allowsGeneratedVoice: true };
var omni = { ...ordered, writer: "omni", cutTiming: "action_beats", allowsGeneratedVoice: true };
var seedance = { ...ordered, writer: "seedance", cutTiming: "action_beats" };
var muse = { ...ordered, writer: "muse", cutTiming: "action_beats", referenceLabels: "at_compact" };
var wan = { ...ordered, writer: "wan", cutTiming: "action_beats", referenceLabels: "indexed" };
var kling = { ...ordered, writer: "kling", cutTiming: "action_beats", referenceLabels: "kling_compact" };
var pictureTags = { ...seedance, referenceLabels: "picture_audio_tags" };
var operations = {
  higgsfield_scene: { ...seedance, referenceLabels: "at_indexed", allowsGeneratedVoice: true },
  muse_text2video: muse,
  muse_img2video: muse,
  muse_reference: muse,
  muse_audio2video: { ...muse, writer: "recorded" },
  muse_extend: muse,
  wan_text2video: wan,
  wan_img2video: wan,
  wan_reference: wan,
  wan_edit: wan,
  wan_extend: wan,
  kling_text2video: kling,
  kling_img2video: kling,
  kling_reference: kling,
  kling_draft_upgrade: kling,
  gemini_omni_text2video: omni,
  gemini_omni_img2video: omni,
  gemini_omni_reference: omni,
  gemini_omni_extend: omni,
  veo_text2video: veo,
  veo_img2video: veo,
  veo_reference: veo,
  veo_extend: { ...veo, allowsGeneratedVoice: false },
  seedance_text2video: seedance,
  seedance_img2video: { ...seedance, allowsGeneratedVoice: true },
  seedance_reference: seedance,
  astra_genai_img2video: { ...ordered, writer: "ltx" },
  // A GenAI scene is composed as one LTX MSR render with an opening frame, as on the image lane.
  astra_genai_scene: { ...ordered, writer: "ltx" },
  astra_genai_text2video: { ...ordered, writer: "ltx" },
  astra_genai_audio2video: { ...ordered, writer: "recorded" },
  astra_genai_desktop_audio2video: { ...ordered, writer: "recorded" },
  astra_audio2video: { ...ordered, writer: "recorded" },
  ltx_api_audio2video: { ...ordered, writer: "recorded" },
  ltx_desktop_audio2video: { ...ordered, writer: "recorded" },
  ltx_desktop_img2video: { ...ordered, writer: "ltx" },
  ltx_desktop_text2video: { ...ordered, writer: "ltx" },
  ltx_api_img2video: { ...ordered, writer: "ltx" },
  minimax_img2video: { ...ordered, writer: "hostedH3" },
  heygen_img2video: { ...ordered, writer: "heygen" },
  ltx_video_generate: { ...ordered, writer: "ltx" },
  astra_genai_msr: { ...ordered, writer: "msr" },
  astra_genai_reference: { ...pictureTags, writer: "gatewayH3Ref" },
  minimax_reference: { ...ordered, writer: "hostedH3", cutTiming: "action_beats", referenceLabels: "reference_indexed" },
  fasth3_text2video: { ...ordered, writer: "fastH3", cutTiming: "action_beats", allowsGeneratedVoice: true },
  fasth3_img2video: { ...ordered, writer: "fastH3", cutTiming: "action_beats", allowsGeneratedVoice: true },
  fasth3_omni_reference: { ...pictureTags, writer: "fastH3" },
  fasth3_extend: { ...pictureTags, writer: "fastH3", allowsGeneratedVoice: true },
  heygen_reference: { ...pictureTags, writer: "heygen" }
};

// src/scene-prompt.ts
var transitions = {
  on_cue: "change view on the following cue",
  hard_cut: "cut directly",
  dissolve: "dissolve to the next view",
  fade: "fade to the next view",
  whip_pan: "whip-pan into the next view",
  foreground_wipe: "cut to the next view while the foreground fills the frame",
  dip: "dip to black before the next view",
  "dip:white": "dip to white before the next view",
  jcut: "bring in sound from the next shot before cutting to its picture",
  iris: "reveal the next view through a circular iris",
  blur: "blur into the next view",
  zoom: "zoom into the next view"
};
var transitionDirections = { l2r: "left to right", r2l: "right to left", u2d: "top to bottom", d2u: "bottom to top" };
var cutSentences = /* @__PURE__ */ new Set([
  ...Object.values(transitions),
  "hard cut to the next camera setup",
  ...Object.values(transitionDirections).flatMap((side) => ["whip-pan ", "push the frame "].map((move) => move + side + " into the next view"))
]);
var timeValue = String.raw`(?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen)`;
var shotSeconds = String.raw`(?:${timeValue}\s*(?:seconds?|secs?)|${timeValue}\s+s|1?\d(?:\.\d+)?s)\b`;
var shotSecondRange = String.raw`${timeValue}\s*(?:seconds?|secs?|s)?\s*(?:[-–—]|to)\s*${shotSeconds}`;
var minuteSecondCode = String.raw`0\d?:[0-5]\d(?:\.\d+)?`;
var bracketedCode = String.raw`\[\s*${minuteSecondCode}(?:\s*[-–—]\s*${minuteSecondCode})?\s*\]`;
var shotTimeOffset = String.raw`(?:${shotSecondRange}|${shotSeconds}|${bracketedCode}|${minuteSecondCode}\b|(?:the )?${timeValue}[- ]second mark\b|frame \d+\b)`;
var shotClock = new RegExp(String.raw`\b(?:at|by|for|over|within|after|from)\s+(?:about\s+)?${shotTimeOffset}(?:\s+into (?:this|the) (?:shot|scene|take))?|\[\s*${shotSecondRange}\s*\]|\b${shotSecondRange}|${bracketedCode}`, "gi");

// src/speech-acting.ts
var actingText = external_exports.string().trim().min(1).max(1e3);
var actingSchema = external_exports.object({
  context: actingText.optional(),
  intent: actingText.optional(),
  emotion: actingText.optional(),
  vocal: actingText.optional(),
  visual: actingText.optional(),
  leadInSeconds: external_exports.number().finite().min(0).max(5).optional(),
  tailOutSeconds: external_exports.number().finite().min(0).max(5).optional(),
  direction: external_exports.string().trim().min(1).max(500).regex(/^[^<>\[\]|\r\n]+$/, "Use plain delivery direction, without tag markup").optional(),
  tags: external_exports.array(external_exports.string().trim().min(1).max(60).regex(/^[A-Za-z][A-Za-z ,'-]*$/, "Use bare English vocal tag names")).max(6).optional()
}).strict();

// src/video-prompt.ts
var load8 = (0, import_node_module12.createRequire)(__flowInputsUrl);
var text = (value) => typeof value === "string" ? value.trim() : "";
var sentence = (value) => {
  const s = value.trim(), capped = s.charAt(0).toUpperCase() + s.slice(1);
  return !s ? "" : /[.!?]["'”’)]+$/.test(capped) ? capped : capped.replace(/[.!?]*$/, "") + ".";
};
var heldMove = /^(?:static|fixed|locked(?:[- ]off)?)(?: (?:camera|frame|shot))?[.!]?$/i;
var microMoves = {
  "dolly in": ["pushes in", "toward", ""],
  "dolly out": ["pulls back", "from", ""],
  "truck parallel to the subject": ["trucks sideways", "alongside", ""],
  handheld: ["moves handheld", "with", ", with only subtle breathing"]
};
function cameraLanding(camera) {
  const end = [text(camera.end), text(camera.landing)].filter(Boolean).join(" ");
  if (text(camera.end) || text(camera.amplitude) !== "micro") return end;
  const target = text(camera.target) || "the subject", scale = Number(camera.scale);
  const percent = Number.isFinite(scale) ? Math.round(Math.abs(scale - 1) * 100) : 0;
  const framing = percent ? "the same framing with " + target + " about " + percent + "% " + (scale > 1 ? "larger" : "smaller") : "the same framing on " + target;
  return [framing, end].filter(Boolean).join(". ");
}
function cameraMoveWords(camera) {
  const movement = text(camera.movement), speed = text(camera.speed), target = text(camera.target);
  if (!movement) return "";
  const cue = text(camera.cue);
  if (cue) return sentence("Camera cue: " + cue) + " " + cameraMoveWords({ ...camera, cue: void 0 });
  if (heldMove.test(movement)) return "The camera holds a static frame.";
  const micro = text(camera.amplitude) === "micro" && microMoves[movement.toLowerCase()];
  if (micro) {
    const wording = text(camera.wording);
    const size = wording === "h3" ? " with small amplitude at slow speed" : wording === "seedance25" ? " slightly" : "";
    return sentence("The camera " + (wording === "slow" ? "slowly " : "") + micro[0] + size + " " + micro[1] + " " + (target || "the subject") + micro[2]);
  }
  const catalogue = load8("../../skills/storyboard/references/film-techniques.js");
  const name = movement.toLowerCase().replace(/-/g, " ");
  const simpleMoves = { pan: "pans", tilt: "tilts", tracking: "tracks" };
  const entry = catalogue.entries.find((entry2) => entry2.fields.movement?.replace(/-/g, " ") === name);
  const dollyZoom = name === "dolly zoom in" ? "moves forward while zooming out, keeping {target} the same size as the background recedes" : name === "dolly zoom out" ? "moves back while zooming in, keeping {target} the same size as the background draws closer" : "";
  const move = dollyZoom || text(camera.path) && entry?.pathPrompt || entry?.prompt;
  const pace = { slow: "slowly", steady: "steadily", fast: "quickly" }[speed];
  const extent = text(camera.amplitude);
  const range = ["small", "medium", "large"].includes(extent) ? " with " + extent + " amplitude" : "";
  const purpose = text(camera.purpose);
  const legacyPath = !target && !camera.path && ["pan", "tracking"].includes(name) && !nonEnglishOutsideQuotes(purpose) && /^follow [^.!?;]+? (?:across|along|past|through|to) [^.!?;]+[.!]?$/i.test(purpose) ? purpose : "";
  const targetIsAction = /[;.!?]\s|^(?:after|when|once|follow|track|pan|tilt|dolly|orbit|keep|start|end)\b/i.test(target);
  const subject2 = targetIsAction ? "" : target;
  const verb = move?.replace("{target}", () => subject2 || "the subject") || simpleMoves[name];
  const direction = verb ? "The camera " + (pace ? pace + " " : "") + verb + (speed && !pace ? " at a " + speed + " pace" : "") : "Camera: " + [speed, movement].filter(Boolean).join(" ");
  const otherTarget = target && !targetIsAction && !move?.includes("{target}") ? "Camera target: " + target : "";
  return [...new Set([direction + range, targetIsAction ? target : otherTarget, text(camera.path) || legacyPath].filter(Boolean).map(sentence))].join(" ");
}
var moveName = "(?:(?:camera|lens|further|extra|any) )?(?:pan(?:s|ning)?|tilt(?:s|ing)?|zoom(?:s|ing)?|doll(?:y|ies|ying)|push(?:es|ing)?(?:[- ]ins?)?|pull(?:s|ing)?(?:[- ](?:back|out)s?)?|track(?:s|ing)?|truck(?:s|ing)?|cran(?:es?|ing)|orbit(?:s|ing)?|arc(?:s|ing)?|roll(?:s|ing)?|drift(?:s|ing)?|shake|sway|reframing|mov(?:es?|ing|ements?)|motion)(?: (?:camera|shot|movements?|moves?|motion))?";
var moveSides = "(?: (?:left|right|up|down|in|out)(?: (?:or|and|nor) (?:left|right|up|down|in|out))?)?";
var deniedMoves = new RegExp("\\b(?:no|zero|without)\\s+" + moveName + "\\b" + moveSides + "(?:(?:\\s*,\\s*(?:(?:and|or|nor)\\s+)?|\\s+(?:and|or|nor)\\s+|\\s*/\\s*)(?:(?:no|zero|without)\\s+)?" + moveName + "(?=\\s*(?:[,/]|$)|\\s+(?:and|or|nor|while|as|at|during|throughout|then)\\b))*", "gi");
var routeFillers = new Set("the a an this that his her its their our and or all between both each same one camera subject left right forward backward alongside beside parallel slowly fast steady close low high angle frame final opening end position height level point side screen keeping once until stop stopping visible at eye named then steadily foreground background out of view".split(" "));
var directions = () => load8("../../skills/storyboard/references/scene-direction.js");
function resolvedDirection(scene, cards) {
  return directions().resolve(scene, cards);
}
function attributeWords(key, row, camera = {}) {
  if (key === "soundPerspective") return row.value === "near" ? "Sound perspective: close to the subject." : "Sound perspective: hear the whole room.";
  if (key === "camera" && row.route) return cameraMoveWords({ ...row.route, movement: row.value, wording: row.wording }) + " " + sentence("Final composition: " + cameraLanding(row.route));
  if (key === "cameraPolicy") return sentence(row.value);
  if (key === "camera") return row.id || row.source === "shot" ? cameraMoveWords({ ...row.source === "shot" ? camera : {}, speed: row.speed, movement: row.source === "shot" ? row.value : directions().movement(row.id) }) : row.value;
  return nonEnglishOutsideQuotes(row.value) ? "" : sentence(directions().labels[key][1] + ": " + row.value);
}

// src/msr-opening.ts
var import_node_module13 = require("node:module");
var QUOTED_WORDS = '. Words the picture shows or a character says keep their own language inside quotation marks, e.g. a note reading "\u2026"';
var openingPositionsSchema = external_exports.array(external_exports.object({
  character: external_exports.string().trim().min(1).describe("Cast ID, or an English character name for a standalone render."),
  images: external_exports.array(external_exports.number().int().positive()).describe("1-based subject image numbers for this person, including clothing panels. Use [] for a bystander without a reference."),
  position: external_exports.string().trim().min(1).refine((value) => !nonEnglishOutsideQuotes(value), "Describe the opening position in English" + QUOTED_WORDS).describe("Where the viewer sees this person at the start: side, depth, posture or orientation, and a visible landmark. Describe an off-screen start explicitly.")
}).strict(), { required_error: "openingPositions required: inspect the opening image and describe each character and its reference images" }).describe("Required with MSR references. Identify every character in the opening scene, including silent listeners. Use [] only for a character-free scene.");
var sceneText = external_exports.string().trim().min(1).refine((value) => !nonEnglishOutsideQuotes(value), "Write scene direction in English" + QUOTED_WORDS);
var load9 = (0, import_node_module13.createRequire)(__flowInputsUrl);
var lightingText = external_exports.string().trim().min(1).superRefine((value, ctx) => {
  if (nonEnglishOutsideQuotes(value))
    ctx.addIssue({ code: external_exports.ZodIssueCode.custom, message: "Write lighting direction in English" + QUOTED_WORDS });
  if (/[{}]/.test(value))
    ctx.addIssue({ code: external_exports.ZodIssueCode.custom, message: "Do not place template placeholders ({...}) inside lighting fields" });
  const bg = load9("../../skills/storyboard/references/assemble-bg-prompt.js");
  const banned = bg.bannedHits(value);
  if (banned.length)
    ctx.addIssue({ code: external_exports.ZodIssueCode.custom, message: `Banned camera-relative lighting wording "${banned[0].match}": ${banned[0].why}` });
  const negs = bg.negDirectiveHits(value);
  if (negs.length)
    ctx.addIssue({ code: external_exports.ZodIssueCode.custom, message: `Avoid negative directive "${negs[0]}" in lighting; describe the visible light and shadow positively` });
});
var finiteCoord = external_exports.number().finite();
var motivatedSourceSchema = external_exports.object({
  id: external_exports.string().trim().min(1),
  kind: external_exports.enum(["practical", "window", "neon", "screen", "sky", "vehicle", "fire", "spill"]),
  positionInSet: lightingText,
  worldPosition: external_exports.tuple([finiteCoord, finiteCoord, finiteCoord]).optional().describe("Optional 3D set coordinate [x, y, z] in metres for Blender lighting geometry checks."),
  colorTemp: lightingText,
  movable: external_exports.boolean().optional()
}).strict();
var lightingSpecSchema = external_exports.object({
  ambientBase: lightingText.describe("Baseline scene light and darkness distribution in English."),
  baseExposure: external_exports.enum(["high_key", "balanced", "low_key"]).optional().default("balanced"),
  motivatedSources: external_exports.array(motivatedSourceSchema).min(1).refine(
    (rows) => new Set(rows.map((r) => r.id)).size === rows.length,
    "Each motivatedSources entry must have a unique id"
  ),
  arc: external_exports.enum(["steady", "deepening_contrast", "closing_in", "release_open", "motivated_shift"]),
  arcNote: external_exports.string().trim().min(1).optional().describe("Editorial rationale for how lighting tracks the scene emotion curve. Never sent to models.")
}).strict();
var lightingKeyDirectionEnum = external_exports.enum([
  "camera-left",
  "camera-right",
  "top-practical",
  "rear-left-rim",
  "rear-right-rim",
  "rear-backlight",
  "under-screen",
  "window-side",
  "ambient-diffused"
]);
var lightingContrastEnum = external_exports.enum(["flat_neutral", "natural_soft", "sculpted_3to1", "high_contrast_low_key", "silhouette_rim"]);
var lightingFaceEnum = external_exports.enum(["even", "side_shadow_half", "front_in_shadow_rim_only", "motivated_underlit", "not_applicable"]);
var lightingFalloffEnum = external_exports.enum(["match_subject", "soft_dim", "dark_suppressed", "void_isolation"]);
var lightingBacklightSchema = external_exports.object({
  sourceId: external_exports.string().trim().min(1),
  target: external_exports.enum(["hair_and_shoulders", "silhouette_edge", "rain_and_mist"]),
  colorTint: lightingText.optional()
}).strict();
var lightingEyeSchema = external_exports.object({
  mode: external_exports.enum(["natural", "pinpoint_catchlight", "screen_reflection", "window_reflection", "suppressed_threat", "not_applicable"]),
  detail: lightingText.optional()
}).strict();
var lightingPropSchema = external_exports.object({
  propId: external_exports.string().trim().min(1),
  castOn: external_exports.array(external_exports.enum(["eyes", "face", "hands", "table"])).min(1).refine(
    (rows) => new Set(rows).size === rows.length,
    "List each motivatedLightProp castOn target once"
  ),
  glow: lightingText
}).strict();
var lightingDarknessEnum = external_exports.enum(["none", "look_direction", "behind_subject", "enclosing_edges"]);
var lightingAfterStateSchema = external_exports.object({
  keyDirection: lightingKeyDirectionEnum.optional(),
  contrastLevel: lightingContrastEnum.optional(),
  faceExposure: lightingFaceEnum.optional(),
  backlight: lightingBacklightSchema.optional(),
  eyeLight: lightingEyeSchema.optional(),
  backgroundFalloff: lightingFalloffEnum.optional(),
  motivatedLightProp: lightingPropSchema.optional(),
  negativeSpaceDarkness: lightingDarknessEnum.optional()
}).strict();
var lightingChangeSchema = external_exports.object({
  before: lightingText,
  cue: lightingText.describe("Visible action or sound trigger; state what comes first."),
  after: lightingText,
  onMomentId: external_exports.string().trim().min(1).optional().describe("Stable moment ID in card.moments where the light shift begins, so guide frames resolve before/after accurately."),
  afterState: lightingAfterStateSchema.optional().describe("Optional structured physical overrides active after the cue for guide frames, Blender rigs, and carryToNext.")
}).strict();
var editorialNote = external_exports.string().trim().min(1).optional().describe("Why this lighting serves shot.feel and shot.info. Editorial only; never sent to models.");
var inheritSceneLightingSchema = external_exports.object({
  mode: external_exports.literal("inherit_scene"),
  keyDirection: lightingKeyDirectionEnum.optional(),
  contrastLevel: lightingContrastEnum.optional(),
  faceExposure: lightingFaceEnum.optional(),
  backlight: lightingBacklightSchema.optional(),
  eyeLight: lightingEyeSchema.optional(),
  backgroundFalloff: lightingFalloffEnum.optional(),
  motivatedLightProp: lightingPropSchema.optional(),
  negativeSpaceDarkness: lightingDarknessEnum.optional(),
  inShotChange: lightingChangeSchema.optional(),
  carryToNext: external_exports.boolean().optional(),
  reason: editorialNote
}).strict();
var sculptedShotLightingSchema = external_exports.object({
  mode: external_exports.enum(["angle_and_exposure", "motivated_change"]),
  keyDirection: lightingKeyDirectionEnum,
  contrastLevel: lightingContrastEnum,
  faceExposure: lightingFaceEnum,
  backlight: lightingBacklightSchema.optional(),
  eyeLight: lightingEyeSchema.optional(),
  backgroundFalloff: lightingFalloffEnum,
  motivatedLightProp: lightingPropSchema.optional(),
  negativeSpaceDarkness: lightingDarknessEnum.optional(),
  inShotChange: lightingChangeSchema.optional(),
  carryToNext: external_exports.boolean().optional().describe("When true, carries the terminal physical lighting state to the immediately following shot in the same scene unless that shot overrides or resets it."),
  reason: editorialNote
}).strict();
var shotLightingSchema = external_exports.discriminatedUnion("mode", [
  inheritSceneLightingSchema,
  sculptedShotLightingSchema
]);
var movingTechniqueOr = (whereAHoldGoes) => sceneText.refine((id3) => {
  const move = load9("../../skills/storyboard/references/scene-direction.js").movement(id3);
  return !!move && move !== "static";
}, "Choose a moving camera technique. " + whereAHoldGoes);
var movingTechnique = movingTechniqueOr("A beat that holds goes in cameraHolds or follows cameraRest.");
var MICRO_TECHNIQUES = ["camera.dolly-in", "camera.dolly-out", "camera.side-tracking", "camera.handheld"];
var cameraMoveShape = {
  technique: movingTechnique,
  cue: sceneText,
  target: sceneText,
  path: sceneText.optional().describe("Route of a full move. A micro move has none."),
  end: sceneText.optional().describe("Landing composition. Required on a full move; on a micro move it replaces the landing derived from scale."),
  speed: external_exports.enum(["slow", "steady", "fast"]).optional(),
  amplitude: external_exports.enum(["full", "micro"]).optional().describe("full (default) is a move the viewer notices and needs cue, target, path and end with drawn start and end guides. micro is a barely noticed push, pull, sideways truck or handheld breath with cue and target; it draws nothing more."),
  scale: external_exports.number().min(0.9).max(1.1).optional().describe("Subject size at the landing against the opening on a micro dolly: 1.06 pushes in 6%, 0.94 pulls back 6%. A push-in takes 1.01 to 1.10, a pull-back 0.90 to 0.99.")
};
function checkCameraMove(row, ctx) {
  const issue = (path4, message) => ctx.addIssue({ code: external_exports.ZodIssueCode.custom, path: [path4], message });
  if (row.amplitude !== "micro") {
    if (row.path === void 0) issue("path", "Required");
    if (row.end === void 0) issue("end", "Required");
    if (row.scale !== void 0) issue("scale", 'scale belongs to a micro dolly; set amplitude "micro"');
    return;
  }
  if (!MICRO_TECHNIQUES.includes(row.technique)) issue("technique", "A micro move is " + MICRO_TECHNIQUES.join(", "));
  if (row.path !== void 0) issue("path", "A micro move has no route; remove path");
  if (row.speed !== void 0 && row.speed !== "slow") issue("speed", "A micro move is slow");
  const dolly = row.technique === "camera.dolly-in" ? 1 : row.technique === "camera.dolly-out" ? -1 : 0;
  if (!dolly && row.scale !== void 0) issue("scale", "scale applies to camera.dolly-in and camera.dolly-out");
  if (dolly && row.scale === void 0) issue("scale", "A micro dolly needs scale between 0.90 and 1.10");
  if (dolly > 0 && row.scale !== void 0 && row.scale < 1.01) issue("scale", "A push-in grows the subject: use a scale from 1.01 to 1.10");
  if (dolly < 0 && row.scale !== void 0 && row.scale > 0.99) issue("scale", "A pull-back shrinks the subject: use a scale from 0.90 to 0.99");
}
var cameraMoveSchema = external_exports.object({
  pictureBeat: external_exports.string().trim().min(1).describe("Key of the scene picture beat containing this uninterrupted move"),
  ...cameraMoveShape
}).strict().superRefine(checkCameraMove);
var whyOnBoard = sceneText.optional().describe("One English sentence: why. Kept on the board and not sent to the video model.");
var shotMoveSchema = external_exports.object({ ...cameraMoveShape, technique: movingTechniqueOr("A held frame is camera.static with its reason."), reason: whyOnBoard }).strict().superRefine(checkCameraMove);
var shotHoldSchema = external_exports.object({
  technique: external_exports.literal("camera.static"),
  reason: sceneText.describe("One English sentence: why the audience stays in this held frame. Kept on the board and not sent to the video model.")
}).strict();
var shotCameraWorkInputSchema = external_exports.union([shotHoldSchema, shotMoveSchema]);
var shotCameraWorkSchema = external_exports.unknown().transform((value, ctx) => {
  const held = value?.technique === "camera.static";
  const parsed = (held ? shotHoldSchema : shotMoveSchema).safeParse(value);
  if (parsed.success) return parsed.data;
  for (const found of parsed.error.issues) ctx.addIssue(found);
  return external_exports.NEVER;
});
var sceneDefaultsSchema = external_exports.object({
  cameraMoves: external_exports.array(cameraMoveSchema).refine(
    (rows) => new Set(rows.map((row) => row.pictureBeat)).size === rows.length,
    "Give each moving setup one camera route"
  ).optional().describe("Scene-owned camera moves in viewing order. Use [] when no beat moves. A full move needs guideFrames marked cameraAnchor start, optional via, and end on its shot. A beat listed nowhere follows cameraRest."),
  cameraHolds: external_exports.array(external_exports.object({
    pictureBeat: external_exports.string().trim().min(1).describe("Key of the picture beat that holds"),
    reason: sceneText.describe("One English sentence: why the audience stays in this held frame. It is kept on the board and is not sent to the video model.")
  }).strict()).refine(
    (rows) => new Set(rows.map((row) => row.pictureBeat)).size === rows.length,
    "Give each held beat one reason"
  ).optional().describe("Beats that hold for a stated reason: what staying still does for the viewer, words to read on screen, a composition that repeats. Needs sceneCameraVersion 2."),
  cameraRest: external_exports.enum(["locked", "unset"]).optional().describe("What a beat in neither list gets. locked (default) sends the static-frame sentence; unset sends no camera sentence and leaves the camera to the video model. Needs sceneCameraVersion 2."),
  camera: sceneText.refine((id3) => !!load9("../../skills/storyboard/references/scene-direction.js").movement(id3), "Choose a movement ID from the camera catalogue").optional(),
  cameraPolicy: sceneText.optional(),
  depthPolicy: sceneText.optional(),
  lensPolicy: sceneText.optional(),
  soundPerspective: external_exports.enum(["near", "full"]).optional(),
  axis: sceneText.optional(),
  continuity: sceneText.optional().describe("Shared geography, wardrobe and props of the scene. A gateway H3 call for one unpaired shot is not sent it or axis: state what that shot needs in shot_prompt."),
  lighting: sceneText.optional().describe("The one usual light of this scene. A shot that opens in another light takes shot_icons.light or structured shot_icons.lighting; a change inside a shot goes in that moment or inShotChange."),
  lightingSpec: lightingSpecSchema.optional().describe("Structured scene lighting baseline, motivated light sources and emotional contrast arc. Optional; coexists with legacy lighting text."),
  attention: sceneText.optional()
}).strict().describe("Scene rules for camera, lenses, depth, lighting, geography and narrative disclosure. Write cameraMoves, cameraHolds and cameraRest for generated setups, axis for the initial screen side and soundPerspective for the default listening perspective. Older boards can have an inherited camera ID. Local focus, framing and state changes coexist with scene rules.");
var frame = external_exports.number().int().nonnegative();
var transitionCueSchema = sceneText.describe("Visible action or sound cue for the video model to enter this shot within the same take. Omit on scene and part openings.");
var shotTimelineSchema = external_exports.object({
  startFrame: frame,
  endFrame: frame.describe("Exclusive end, in zero-based scene frames."),
  transition: external_exports.enum(["open", "hard_cut", "dissolve", "fade", "whip_pan", "foreground_wipe"]),
  transitionCue: sceneText.optional().describe("For a whip pan, name the direction and what the camera lands on. For a foreground wipe, name what fills the frame and what it reveals. Required for both transitions."),
  framing: sceneText,
  action: sceneText,
  openingPositions: openingPositionsSchema.optional().describe("Positions at this shot opening. Image numbers refer to this shot\u2019s subject references."),
  dialogueCues: external_exports.array(external_exports.object({
    lineId: external_exports.string().trim().min(1),
    frame
  }).strict()).optional().describe("Exact speech onsets in scene frames for authored narration lines. Omit for model-paced speech."),
  images: external_exports.array(external_exports.object({
    path: external_exports.string().trim().min(1),
    frame,
    role: external_exports.enum(["start", "keyframe", "end", "face", "outfit"]),
    character: external_exports.string().trim().min(1).optional(),
    cue: sceneText.optional(),
    strength: external_exports.number().min(0).max(1).optional()
  }).strict()).optional()
}).strict().superRefine((shot, ctx) => {
  const issue = (message) => ctx.addIssue({ code: "custom", message });
  if (shot.startFrame >= shot.endFrame) issue("Shot needs a positive frame interval");
  if (["whip_pan", "foreground_wipe"].includes(shot.transition) && !shot.transitionCue)
    issue("Write a transitionCue for " + shot.transition);
  if (shot.transition === "open" && shot.transitionCue) issue("An opening shot has no incoming transition");
  const lines = /* @__PURE__ */ new Set();
  for (const cue of shot.dialogueCues ?? []) {
    if (cue.frame < shot.startFrame || cue.frame >= shot.endFrame) issue("Dialogue cue outside its shot: " + cue.lineId);
    if (lines.has(cue.lineId)) issue("Repeated dialogue cue: " + cue.lineId);
    lines.add(cue.lineId);
  }
  for (const image of shot.images ?? []) {
    if (image.frame < shot.startFrame || image.frame >= shot.endFrame) issue("Image frame outside its shot: " + image.path);
    if (image.role === "start" && image.frame !== shot.startFrame) issue("Start image must anchor the first frame of its shot");
    if (["face", "outfit"].includes(image.role) && !image.character) issue("Identify the owner of a face or outfit reference");
  }
});
var scenePromptDrafts = external_exports.array(external_exports.object({
  engine: external_exports.string().trim().min(1),
  model: external_exports.string().trim().min(1).optional(),
  operation: external_exports.string().trim().min(1),
  prompt: external_exports.string().min(1).max(32e3).refine((text2) => !!text2.trim(), "Enter a complete scene prompt")
}).strict()).refine(
  (drafts) => new Set(drafts.map((d) => JSON.stringify([d.engine, d.model, d.operation]))).size === drafts.length,
  "Keep one edited scene prompt per engine, model and operation"
);
var h3PacingSchema = external_exports.object({
  seconds: external_exports.number().positive().max(345 / 24),
  brief: external_exports.string().trim().min(1).optional().describe("English situation and mood when they differ from the scene direction."),
  endpoints: external_exports.object({
    openingSpeaker: external_exports.string().min(1).optional(),
    closingSpeaker: external_exports.string().min(1).optional(),
    speakerDescriptions: external_exports.record(sceneText).optional().describe("Name the person speaking when the picture is shared, distant or shows the listener."),
    beats: external_exports.array(external_exports.string().trim().min(1)).min(2).optional().describe("Older per-card notes. The compiler uses referenceContinuity.groups.")
  }).strict().optional().describe("Use only the opening and final compositions. Identify a distinct speaking person in each and describe each storyboard beat in order.")
}).strict();
var referenceContinuitySchema = external_exports.object({
  opening: sceneText.describe("What the opening picture establishes: identify the subjects and their screen positions or a fixed landmark."),
  bridge: sceneText.describe("The visible change connecting the two compositions, including travel or gaze direction when it changes."),
  closing: sceneText.describe("What the audience sees in the closing composition and where the subjects finish."),
  closingReference: external_exports.string().trim().min(1).optional().describe("For H3, the ID of a video composition reference on the final shot of this scene or part. Its picture guides the resulting pose after the action."),
  groups: external_exports.array(external_exports.object({
    throughCard: external_exports.number().int().positive().describe("Inclusive one-based position of the last story card in this dramatic beat."),
    action: sceneText.describe("The story event shared by these cards. Keep replies together while the situation holds.")
  }).strict()).min(1)
}).strict().refine(
  (value) => value.groups.every((group, i) => !i || group.throughCard > value.groups[i - 1].throughCard),
  "Reference continuity groups must end at increasing card numbers."
);
var sceneContinuationSchema = external_exports.union([
  external_exports.object({ sourceVideoPath: external_exports.string().trim().min(1) }).strict(),
  external_exports.object({ previousVideoId: external_exports.string().trim().min(1) }).strict(),
  external_exports.object({ previousShotId: external_exports.string().trim().min(1) }).strict()
]).describe("Explicit continuation from a prior clip (local path, verified provider video ID, or immediately preceding shot ID on gateway or local MLX MiniMax H3). Strict XOR.");
var actionGuidesSchema = external_exports.array(external_exports.string().trim().min(1)).min(1).max(9).describe("Ordered production stills for one continuous gateway H3 shot (matching guideFrames[].id, momentIds[0], guide-N or storyboard-relative path, starting with the opening).");
var sceneVideoDirectionSchema = external_exports.object({
  actionPace: external_exports.enum(["continuous", "authored"]).optional(),
  actionKind: external_exports.enum(["directed", "collision", "solo", "sustained", "noncontact", "ensemble", "stillness"]).optional(),
  actionGuides: actionGuidesSchema.optional(),
  stagedAction: external_exports.boolean().optional().describe("Set true for a fight, chase, sports play or other staged contact, and plan each exchange in pictureBeats as start, change and reaction with action {exchange, phase}. Version 2 keeps the phases on one shot with distinct required moment pictures when the camera continues within 14 seconds. Legacy boards give each phase its own shot and picture. Every new scene requires a decision. Set false when no contact is staged."),
  referenceContinuity: referenceContinuitySchema.optional().describe("For scene-based gateway H3 requests, plan the endpoint compositions, visible bridge and story beats before shot images. Shot video keeps these on each shot."),
  durationSeconds: external_exports.number().finite().positive().optional().describe("Total generation time for this scene or part, across its ordered shots."),
  h3Pacing: h3PacingSchema.optional().describe("Set seconds once for the H3 scene or part. Attach shot pictures and describe actions in order. H3 chooses when to change views."),
  sourceVideoPath: external_exports.string().trim().min(1).optional().describe("Explicit source MP4 to edit on gateway H3, HappyWan or Higgsfield Muse Video 2. A motion guide alone keeps the selected scene operation."),
  continuation: sceneContinuationSchema.optional(),
  motionReferencePaths: external_exports.array(external_exports.string().trim().min(1)).min(1).max(10).optional().describe("Local clips for camera movement and timing on a compatible reference route (up to 3 on FastH3/Seedance, 5 on Muse/Kling, 9 on Wan edit/extend, 10 on Wan reference). Paths are relative to the storyboard. An embedded soundtrack can consume a FastH3 audio slot."),
  prompt: external_exports.string().min(1).max(32e3).refine((text2) => !!text2.trim(), "Enter the complete scene prompt").optional().describe("One production prompt covering every shot in this scene, in storyboard order."),
  promptDrafts: scenePromptDrafts.optional().describe("Archived drafts on older boards. The video request is compiled from current attributes."),
  openingPositions: openingPositionsSchema,
  dialogueVoice: external_exports.literal("model_generated").optional().describe("Allow a synthesized speaking voice for this scene on Gemini Omni, Veo or Seedance first-frame video. Omit when the performance requires the selected voice sample."),
  fps: external_exports.number().int().positive().optional().describe("Frames per second on the scene timeline; defaults to 24."),
  keyframes: external_exports.array(external_exports.object({
    frame: frame.positive(),
    path: external_exports.string().trim().min(1),
    strength: external_exports.number().gt(0).max(1).optional()
  }).strict()).min(1).optional().describe("Images of specific action states at interior scene frames, numbered from zero. Use the scene endpoints for the first and last frames. Each image conditions the same scene request on a compatible adapter."),
  oneTake: external_exports.boolean().optional().describe("True only for an explicitly requested uninterrupted shot."),
  audio: external_exports.object({
    mode: external_exports.enum(["conditioning", "mix"]).optional().describe("Condition generation by default, or mix this track once with native shot sound."),
    path: external_exports.string().trim().min(1).describe("Scene-length track from frame zero, including any lead-in silence."),
    cues: external_exports.array(external_exports.object({ frame, action: sceneText }).strict()).optional()
  }).strict().optional(),
  emotion: sceneText.describe("The emotional change, naming each participant. For a factual scene give its visible subject and purpose."),
  action: sceneText.optional().describe("Only story-essential movement, tied to the same visible landmark as the opening position."),
  sound: sceneText.optional().describe("Room tone or sound from an essential action."),
  camera: sceneText.optional().describe("Scene camera rule on older boards. Use directionDefaults.cameraPolicy for new work.")
}).strict();
var shotVideoDirectionSchema = sceneVideoDirectionSchema.pick({ prompt: true, emotion: true, sound: true, sourceVideoPath: true, motionReferencePaths: true, continuation: true, actionGuides: true }).partial().strict();

// src/shot-composition.ts
var reference = nodeModule2.createRequire(__flowInputsUrl);
var shotComposition = () => reference("../../skills/storyboard/references/shot-moments.js");
var id2 = external_exports.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/);
var momentIdsSchema = external_exports.array(id2).length(1);
var frameSize = external_exports.enum(["els", "ls", "ws", "fs", "mfs", "ms", "mcu", "cu", "choker", "ecu"]);
var pictureWords = external_exports.string().trim().min(1).refine((words2) => !nonEnglishOutsideQuotes(words2), "Use English picture direction.");
var landingSchema = external_exports.object({
  subject: pictureWords.describe("The person, detail or space the audience sees at the end."),
  crop: pictureWords.describe("Final shot size or visible bounds, including context that must stay in frame.")
}).strict();
var observedReadsSchema = external_exports.object({
  mediaSha256: external_exports.string().regex(/^[a-f0-9]{64}$/),
  windows: external_exports.array(external_exports.object({
    momentId: id2,
    start: external_exports.number().finite().nonnegative(),
    end: external_exports.number().finite().positive(),
    observedFocus: external_exports.array(external_exports.object({
      subject: external_exports.string().trim().min(1),
      sharpness: external_exports.enum(["sharp", "soft", "unverified"])
    }).strict()).min(1).optional().describe("Inspect each required detail during playback. Use the exact target name from the guide or shot."),
    observedSize: frameSize.optional().describe("Actual crop in the selected clip during this interval. Report drift from the planned camera size.")
  }).strict().refine((w) => w.end > w.start, "Use a positive interval on the untrimmed source.")).min(1)
}).strict().describe("Observed readable intervals in seconds on the selected single-shot file, bound to its SHA-256. Recheck after replacing the take.");
var momentSchema = external_exports.object({
  id: id2,
  beatKey: external_exports.string().trim().min(1),
  atFrame: external_exports.number().int().nonnegative().nullable().optional().describe("Optional Blender preview sample. Omit it for ordered descriptions. Never a model time constraint."),
  actionCue: external_exports.object({
    response: external_exports.string().trim().min(1).optional().describe("Visible response while this event unfolds, including who notices the change."),
    consequence: external_exports.string().trim().min(1).optional().describe("Observable change that persists into the next event or the closing view.")
  }).strict().optional().describe("For directed action, keep the cause in visible and its response and lasting result here. Omit per-action timestamps; reflect speed in the shot duration."),
  visible: external_exports.string().trim().min(1).describe("The visible action or physical rebound chain at this beat in English, in the same continuous view (for physical action, write concrete limb, footwork, weapon-rebound and follow-through mechanics connecting straight into the next beat rather than a static frozen pose)."),
  pictureNeed: external_exports.enum(["opening", "required", "optional", "none"]),
  cameraSize: frameSize.optional().describe("Planned crop at this moment in the continuous take, especially during travel when a picture only supplies a pose. Must agree with any composition guide, opening or landing."),
  caption: external_exports.string().trim().min(1).optional().describe("Short local-language description below this reference, in performance order."),
  requiresRead: external_exports.boolean().optional().describe("Mark a decisive number, reveal or reaction whose readable interval must survive editing. Supply readWindow with it."),
  readWindow: external_exports.object({
    start: external_exports.number().finite().nonnegative(),
    end: external_exports.number().finite().positive()
  }).strict().refine((w) => w.end > w.start, "End the visible interval after its start.").optional().describe("Seconds in the untrimmed shot during which the audience must see this evidence. Editorial review only. Concurrent evidence may overlap."),
  referenceUse: external_exports.enum(["composition", "pose"]).optional().describe("Use pose for a body state from another angle. Only a composition can establish framing."),
  sourceShotId: external_exports.string().regex(/^s\d{4,}$/).optional(),
  sourceMomentId: id2.optional()
}).strict();
var momentsSchema = external_exports.array(momentSchema).min(1);
var boundaryBeforeSchema = external_exports.object({
  kind: external_exports.enum(["scene_start", "setup_cut", "time_cut", "editorial_cut", "duration_cut"]),
  keepCutReason: external_exports.string().trim().min(1).optional().describe("For a short continuous exchange, name the change a shared view would hide, make illegible or leave smaller than a competing face or action, or the production limit that requires this cut."),
  reason: external_exports.string().trim().min(1)
}).strict();
var nonEmpty = external_exports.string().trim().min(1);
var sourceSpan = external_exports.object({
  sentenceId: nonEmpty,
  source: nonEmpty,
  text: nonEmpty,
  start: external_exports.number().int().nonnegative(),
  end: external_exports.number().int().positive(),
  speaker: nonEmpty.optional().describe("Original speaker when the source identifies them. Keep this actor on every fragment of the line.")
}).strict();
var sourceSpeechSchema = sourceSpan.refine((span) => span.end <= span.source.length && span.source.slice(span.start, span.end) === span.text, "Use UTF-16 offsets into the exact source sentence");
function spansOf(source, text2) {
  const whole = (i) => !(/[\ud800-\udbff]/.test(source[i - 1] ?? "") && /[\udc00-\udfff]/.test(source[i] ?? ""));
  const found = [];
  for (let start = source.indexOf(text2); start >= 0; start = source.indexOf(text2, start + 1))
    if (whole(start) && whole(start + text2.length)) found.push({ start, end: start + text2.length });
  return found;
}
var authoredSourceSpeechSchema = sourceSpan.partial({ start: true, end: true }).transform((span, ctx) => {
  const places = spansOf(span.source, span.text), { start, end } = span;
  if (start === void 0 && end === void 0 && places.length === 1) return { ...span, ...places[0] };
  if (start !== void 0 && end !== void 0 && places.some((place) => place.start === start && place.end === end)) return { ...span, start, end };
  const listed = places.slice(0, 8).map((place) => place.start + " to " + place.end).join(", ") + (places.length > 8 ? " and " + (places.length - 8) + " more" : "");
  ctx.addIssue({ code: "custom", fatal: true, message: !places.length ? "text does not stand in source word for word. Copy it from source." : start === void 0 !== (end === void 0) ? "Give both start and end, or leave both out. text stands at " + listed + "." : start === void 0 ? "text stands in source more than once. Give start and end as UTF-16 offsets: " + listed + "." : "Use UTF-16 offsets into the exact source sentence. text stands at " + listed + "." });
  return external_exports.NEVER;
}).describe("The spoken words this picture carries. source is the whole line, text the part spoken here. Leave start and end out when text stands in source once. Otherwise give both as UTF-16 offsets.");
function checkSourceCoverage(beats, ctx) {
  const positions = /* @__PURE__ */ new Map();
  for (const [i, beat] of beats.entries()) {
    const span = beat.sourceSpeech;
    if (!span) continue;
    const prior = positions.get(span.sentenceId);
    if (prior && (prior.source !== span.source || prior.speaker !== span.speaker) || span.start < (prior?.end ?? 0) || span.source.slice(prior?.end ?? 0, span.start).trim()) {
      ctx.addIssue({ code: "custom", path: [i, "sourceSpeech"], message: "Keep the spans of each locked line complete, in order and from the same source." });
    }
    positions.set(span.sentenceId, { source: span.source, end: span.end, speaker: span.speaker });
  }
  for (const [id3, last] of positions) if (last.source.slice(last.end).trim())
    ctx.addIssue({ code: "custom", message: "Missing final words of locked sentence " + id3 });
}
var storedSources = external_exports.array(external_exports.object({ sourceSpeech: sourceSpeechSchema.optional() })).superRefine(checkSourceCoverage);

// src/shot-image-basis.ts
var import_node_fs5 = require("node:fs");
var import_node_path6 = require("node:path");
var import_node_module14 = require("node:module");
var load10 = (0, import_node_module14.createRequire)(__flowInputsUrl);
var lightingContract = () => load10("../../skills/storyboard/references/lighting-contract.js");
var productionEvents = (events) => load10("../../skills/_shared/scene-acting.js").productionPerformance(events);
function bystandersOf(shot) {
  const listed = shot.visual?.bystanders;
  return (Array.isArray(listed) ? listed : []).filter((id3) => typeof id3 === "string" && !!id3);
}
function imageDirections(win, shot) {
  const owner = win.STRUCTURE?.scenes.find((scene) => scene.no === shot.scene);
  if (!owner) return void 0;
  const sceneCards = (win.SCENES ?? []).filter((card) => card.scene === shot.scene);
  const at = sceneCards.indexOf(shot);
  return resolvedDirection(owner, sceneCards).shots[at >= 0 ? at : sceneCards.findIndex((card) => card.id !== void 0 && card.id === shot.id)];
}
function sceneRuleWords(win, shot, keys2) {
  const spatial = imageDirections(win, shot);
  return keys2.flatMap((key) => spatial?.[key] ? [attributeWords(key, spatial[key])] : []);
}
function sceneImageDirection(win, shot, frame2 = "start") {
  const words2 = sceneRuleWords(win, shot, ["axis", "continuity", "continuityChange", "lighting", "shotLight", "attention", "depthPolicy", "lensPolicy"]);
  const scene = win.STRUCTURE?.scenes.find((scene2) => scene2.no === shot.scene);
  const opening = frame2 === "start" && pictureOpening(shot, scene);
  if (opening) words2.push("Visible in this opening picture: " + opening);
  const phase = frame2 === "start" && actionPhase(shot, scene);
  if (phase) words2.push(load10("../../skills/storyboard/references/action-exchanges.js").phaseWords(scene, phase.phase, "image"));
  return words2.join(" ");
}
function actionPhase(shot, scene) {
  const { phaseOf } = load10("../../skills/storyboard/references/action-exchanges.js");
  return phaseOf(scene, shot);
}
function pictureOpening(shot, scene) {
  const { boundPictureBeat } = load10("../../skills/storyboard/references/structure-contract.js");
  return shot.moments?.[0]?.visible ?? boundPictureBeat(shot, scene)?.opening ?? "";
}
function guideImageBasis(card, guide, board, previousDepth = false) {
  const id3 = guide.momentIds?.[0];
  if (id3) return momentImageBasis(card, id3, board, previousDepth);
  return pictureBasis(card, guide, { id: guide.id, visible: guide.picture }, board, previousDepth);
}
function momentImageBasis(card, momentId, board, previousDepth = false) {
  const moment = card.moments?.find((m) => m.id === momentId);
  if (!moment) throw new Error("moment_missing: no moment " + momentId + " on " + card.id);
  const guide = card.visual?.guideFrames?.find((row) => row.momentIds?.includes(momentId));
  const { id: id3, beatKey, visible: visible2, atFrame, referenceUse } = moment;
  return pictureBasis(card, guide, { id: id3, beatKey, visible: visible2, atFrame, referenceUse }, board, previousDepth);
}
function resolvedStructuredLightingForBasis(card, guide, board) {
  const scene = board?.STRUCTURE?.scenes.find((row) => row.no === card.scene);
  const cards = (board?.SCENES ?? []).filter((row) => row.scene === card.scene);
  const resolved = lightingContract().resolveShotLighting(scene, cards.length ? cards : [card], card.id);
  if (!resolved.structured) return void 0;
  const phase = lightingContract().guideLightingPhase(card, guide);
  return { source: resolved.source, phase, spec: resolved.spec, sceneSpec: resolved.sceneSpec };
}
function pictureBasis(card, guide, state, board, previousDepth = false, omitLighting = false) {
  const { shot, visual } = card;
  if (guide && card.moments?.length) {
    const scene = board?.STRUCTURE?.scenes.find((row) => row.no === card.scene);
    const language = board?.STORY?.language;
    const plan = shotComposition();
    const { frames } = plan.timing(card, scene, language);
    const index = visual?.guideFrames?.indexOf(guide) ?? -1;
    const sample2 = plan.samplePositions(card, frames).get(index + 1);
    if (sample2 != null && sample2 > 0 && sample2 < 1) state.sample = sample2;
  }
  const rack = shot?.techniques?.find((t) => t.id === "camera.rack-focus");
  const structuredLight = omitLighting ? void 0 : resolvedStructuredLightingForBasis(card, guide, board);
  return (0, import_node_crypto4.createHash)("sha256").update(JSON.stringify({
    ...state,
    ...!previousDepth && guide?.cameraAnchor === "end" && !guide.imageDirection && rack?.to ? { landingFocus: rack.to } : {},
    ...guide?.imageDirection ? {
      mark: imageMarkBasis(card, guide),
      extras: visual?.extras,
      ...!previousDepth && !rack && !isOpening(guide) && guide.imageDirection.focus && shot?.depth?.mode === "moderate" ? { depthMode: "moderate" } : {},
      ...isOpening(guide) ? { expression: visual?.expression, depth: shot?.depth, optics: visual?.camera, techniques: shot?.techniques } : guide?.cameraAnchor === "end" ? { landing: shot?.landing, techniques: shot?.techniques } : {}
    } : {},
    ...!omitLighting && shot?.light ? { light: shot.light } : {},
    ...structuredLight ? { structuredLighting: structuredLight } : {},
    ...shot?.framing ? { shotFraming: shot.framing } : {},
    camera: shot?.cameraWork,
    location: shot?.location,
    angle: shot?.angle,
    ...visual?.camera && visual.camera.rollDeg !== void 0 ? { rollDeg: visual.camera.rollDeg } : {},
    size: shot?.size,
    azimuth: shot?.coverage?.azimuth,
    viewDescription: shot?.coverage?.viewDescription,
    cast: load10("../../skills/storyboard/references/structure-contract.js").castOf(card),
    bystanders: bystandersOf(card),
    background: visual?.locationId,
    props: visual?.props,
    anchor: guide?.cameraAnchor,
    subjects: guide?.visibleSubjects,
    hands: guide?.visibleHands,
    regions: guide?.visibleRegions,
    framing: guide?.framing
  })).digest("hex");
}
function openingImageStale(win, card, image) {
  const scene = win.STRUCTURE?.scenes.find((row) => row.no === card.scene);
  const source = Object.values(card.pictureSources ?? {}).find((pin) => pin.image === image);
  if (source && (source.opening !== pictureOpening(card, scene) || source.basis && source.basis !== startImageBasis(card, win.FORMAT, sceneImageDirection(win, card), win))) return true;
  return card.visual?.frames?.start === image && imageFramingStatus(card, win).status === "stale";
}
function startImageBasis(shot, format, imageContextWords, board, omitLighting = false) {
  const plan = shot.shot ?? {}, visual = shot.visual ?? {};
  const start = openingMark(shot);
  const owned = !!start?.imageDirection && !!shot.moments?.length;
  const structuredLight = omitLighting ? void 0 : board ? resolvedStructuredLightingForBasis(shot, start, board) : plan.lighting ? { source: "shot", phase: lightingContract().guideLightingPhase(shot, start), spec: lightingContract().physicalShotLighting(plan.lighting) } : void 0;
  return (0, import_node_crypto4.createHash)("sha256").update(JSON.stringify({
    format,
    ...start?.imageDirection ? { mark: imageMarkBasis(shot), cameraWork: plan.cameraWork, feel: plan.feel, info: plan.info } : {},
    ...imageContextWords ? { sceneStaging: imageContextWords } : {},
    size: plan.size,
    arrangement: plan.arrangement,
    cutRole: plan.cutRole,
    angle: plan.angle,
    azimuth: plan.coverage?.azimuth,
    viewDescription: plan.coverage?.viewDescription,
    ...!omitLighting && plan.light ? { light: plan.light } : {},
    ...structuredLight ? { structuredLighting: structuredLight } : {},
    ...plan.framing ? { shotFraming: plan.framing } : {},
    space: omitLighting && plan.space && typeof plan.space === "object" ? (({ light: _l, ...s }) => s)(plan.space) : plan.space,
    composition: plan.composition,
    eyeline: plan.eyeline,
    depth: plan.depth,
    techniques: plan.techniques,
    render: plan.render,
    camera: visual.camera,
    cast: load10("../../skills/storyboard/references/structure-contract.js").castOf(shot),
    location: visual.locationId,
    locationBinding: plan.location,
    props: visual.props,
    // Joined only when set, so a basis recorded before they existed still matches.
    ...bystandersOf(shot).length ? { bystanders: bystandersOf(shot) } : {},
    ...visual.extras ? { extras: visual.extras } : {},
    ...owned ? { instant: shot.moments?.[0]?.visible, before: plan.videoDesign?.before } : { action: visual.action, videoDesign: plan.videoDesign },
    ...visual.expression ? { expression: visual.expression } : {},
    ...owned ? {} : {
      performance: productionEvents(shot.performance),
      acting: shot.narration?.map((line) => line.acting?.visual)
    }
  })).digest("hex");
}
function imageFramingStatus(shot, win, boardDir) {
  const visual = shot.visual;
  const frames = visual?.frames;
  const availability = !boardDir ? void 0 : frames?.start && (0, import_node_fs5.existsSync)((0, import_node_path6.resolve)(boardDir, frames.start)) ? "present" : "missing";
  const promptHash = typeof visual?.bgPrompt === "string" ? (0, import_node_crypto4.createHash)("sha256").update(visual.bgPrompt).digest("hex") : null;
  const changed = !!frames?.startBasis && frames.startBasis !== startImageBasis(shot, win.FORMAT, sceneImageDirection(win, shot), win) || !!frames?.startPromptSha256 && frames.startPromptSha256 !== promptHash;
  return {
    id: shot.id,
    image: frames?.start,
    ...availability ? { availability } : {},
    status: changed ? "stale" : !frames?.startBasis || !frames.startPromptSha256 ? "unknown" : "current",
    visualReview: "not_reviewed",
    note: "Current means saved staging and prompt inputs match, not that the image obeys them. Inspect the pixels before reuse."
  };
}

// src/flow-inputs.ts
var load11 = (0, import_node_module15.createRequire)(__flowInputsUrl);
var object2 = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
var list = (value) => Array.isArray(value) ? value : [];
var word = (value) => typeof value === "string" ? value.trim() : "";
var turnaroundViews = (panels) => ["face", "front", ...word(object2(panels.side).file) ? ["side"] : [], "back"];
var ids = (value) => (typeof value === "string" ? [value] : list(value)).map(word).filter(Boolean);
var castIds = (value) => (typeof value === "string" ? [value] : list(value)).map((entry) => typeof entry === "string" ? word(entry) : word(object2(entry).id)).filter(Boolean);
var entries = (source) => Array.isArray(source) ? source.map(object2) : Object.entries(object2(source)).map(([id3, row]) => ({ ...object2(row), id: id3 }));
var hash = (bytes) => (0, import_node_crypto5.createHash)("sha256").update(bytes).digest("hex");
var MAX_BYTES = 64 * 1024 * 1024;
function localSources(episode) {
  const base = import_node_fs6.realpathSync.native(episode);
  const parent = (0, import_node_path7.dirname)(base);
  if ((0, import_node_path7.basename)(parent) !== "episodes") throw new Error("flow_channel_required: use a channel episodes directory");
  const channel = (0, import_node_path7.dirname)(parent), directory = (0, import_node_path7.join)(base, "storyboard");
  const seen = /* @__PURE__ */ new Map();
  function locate(file, from = directory) {
    if (!file || /^(?:[a-z]+:|\/\/)/i.test(file)) throw new Error("source_path_invalid");
    const path4 = import_node_fs6.realpathSync.native((0, import_node_path7.resolve)(from, file));
    if (!path4.startsWith(channel + import_node_path7.sep)) throw new Error("source_outside_channel");
    return path4;
  }
  function bytes(path4) {
    const fd = (0, import_node_fs6.openSync)(path4, import_node_fs6.constants.O_RDONLY | import_node_fs6.constants.O_NOFOLLOW | import_node_fs6.constants.O_NONBLOCK);
    try {
      const stat = (0, import_node_fs6.fstatSync)(fd);
      if (!stat.isFile() || !stat.size || stat.size > MAX_BYTES) throw new Error("source_size_or_type");
      return (0, import_node_fs6.readFileSync)(fd);
    } finally {
      (0, import_node_fs6.closeSync)(fd);
    }
  }
  function read2(file) {
    return bytes(locate(file)).toString("utf8");
  }
  function optional(file) {
    try {
      return object2(JSON.parse(read2(file)));
    } catch (e) {
      if (e.code === "ENOENT") return void 0;
      throw e;
    }
  }
  function inspect(file) {
    const path4 = locate(file);
    const prior = seen.get(path4);
    if (prior) return prior;
    const data = bytes(path4);
    const signature = data.toString("ascii", 0, 4), type = data.toString("ascii", 8, 12);
    const kind = data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" ? "png" : data.subarray(0, 3).toString("hex") === "ffd8ff" ? "jpg" : signature === "RIFF" && type === "WEBP" ? "webp" : data.toString("ascii", 4, 8) === "ftyp" && /^(isom|iso[2-9]|mp4[12]|avc1)$/.test(type) ? "mp4" : signature === "RIFF" && type === "WAVE" ? "wav" : "unknown";
    const result = { path: (0, import_node_path7.relative)(channel, path4), sha256: hash(data), size: data.length, kind };
    seen.set(path4, result);
    return result;
  }
  return { directory, base, channel, read: read2, optional, inspect, locate };
}
function staleGuideBasis(card, guide, board, previousDepth) {
  if (typeof guide.basis !== "string" || !guide.basis) return false;
  try {
    return guide.basis !== guideImageBasis(card, guide, board, previousDepth);
  } catch {
    return true;
  }
}
function flowInputs(files, board, localBlocking = false, previousCast = false, legacy = false, replay = false, previousAssets = replay, previousDepth = replay, projectBinding) {
  let review;
  const footage = (file) => {
    if (replay) return true;
    const isPreview = review ??= load11("../../skills/_shared/video-selection.js").reviewMovies(board, files.directory);
    if (isPreview(file)) return false;
    try {
      const source = files.inspect(file);
      return !isPreview((0, import_node_path7.resolve)(files.channel, source.path), source.sha256);
    } catch {
      return true;
    }
  };
  const doc = object2(board.SB_DOC);
  const cast = entries(files.optional("cast.json")?.characters);
  const people = entries(doc.characters), locations = entries(doc.locations), props = entries(doc.props);
  return (card, scene, shotBoard, speakers, blockers) => {
    if (!card.id) throw new Error("shot_id_required");
    const shotId = card.id;
    const inputs = [];
    const heights = [];
    const v = object2(card.visual), frames = object2(v.frames);
    const guides = list(v.guideFrames).map(object2);
    const opening = guides.find((g) => ids(g.triggers).includes("opening"));
    const refs = list(v.references).map(object2).filter((r) => ["both", "video"].includes(word(r.use)));
    function add(role, owner, slot, file, expected, detail) {
      const input = { role, owner, slot, detail };
      inputs.push(input);
      try {
        if (!word(file)) throw new Error("source_missing");
        const source = files.inspect(word(file));
        input.source = source;
        if (expected && source.sha256 !== expected) throw new Error("source_changed");
        if (role === "voice" ? source.kind !== "wav" : role === "motion" ? source.kind !== "mp4" : !["png", "jpg", "webp"].includes(source.kind))
          throw new Error("source_format_unverified");
        if (role !== "voice") input.alias = "sf-" + source.sha256.slice(0, 24);
      } catch (e) {
        const reason = e.message;
        input.problem = /^source_[a-z_]+$/.test(reason) ? reason : "source_unreadable";
        blockers.add(input.problem);
      }
      return input;
    }
    const start = shotBoard ? card.referenceImage : scene.frames?.start || frames.start || card.referenceImage;
    const first = add("start", card.id, card.id + ".image", start, opening?.sha256, { momentIds: opening?.momentIds });
    if (!legacy && word(start) && openingImageStale(board, card, word(start))) blockers.add("shot_image_stale");
    if (!legacy && opening && staleGuideBasis(card, opening, board, previousDepth)) blockers.add("moment_image_stale");
    if (opening?.path && opening.path !== start) blockers.add("opening_conflict");
    if (shotBoard && (frames.end || scene.frames?.end)) blockers.add("shot_end_unsupported");
    if (!shotBoard && (scene.frames?.end || frames.end))
      add("end", card.id, card.id + ".end", scene.frames?.end || frames.end);
    const textOnly = /* @__PURE__ */ new Set();
    for (const [index, g] of guides.entries()) {
      if (g === opening || !g.required && !g.path) continue;
      if (localBlocking && shotBoard && g.required && g.path === void 0 && g.sha256 === void 0 && word(g.picture)) {
        for (const id3 of ids(g.momentIds)) textOnly.add(id3);
        continue;
      }
      add(
        "guide",
        card.id,
        card.id + "-guide-" + (index + 1) + ".image",
        g.path,
        g.sha256,
        { guideId: g.id, momentIds: g.momentIds, required: g.required }
      );
      if (!legacy && staleGuideBasis(card, g, board, previousDepth)) blockers.add("moment_image_stale");
    }
    for (const m of card.moments ?? []) if (m.pictureNeed === "required" && !textOnly.has(m.id) && !inputs.some((input) => input.role === "guide" && ids(input.detail?.momentIds).includes(m.id))) blockers.add("moment_image_unbound");
    const explicit = list(v.characterInputs).map(object2);
    const readCast = previousCast ? ids : castIds;
    const shown = guides.flatMap((g) => [
      ...ids(g.visibleSubjects),
      ...previousCast ? [] : ids(g.visibleHands),
      ...list(g.visibleRegions).map((r) => word(object2(r).actor))
    ]);
    const charRefs = (previousCast ? refs : list(v.references).map(object2)).filter((r) => r.role === "character").map((r) => word(r.character));
    const visible2 = new Set([
      ...readCast(v.character),
      ...readCast(v.characters),
      ...readCast(v.bystanders),
      ...previousCast ? [] : ids(object2(v.locationFrame).headed),
      ...ids(card.characters).filter((id3) => !people.some((p) => p.id === id3 && p.voiceOnly)),
      ...(card.narration ?? []).filter((line) => line.delivery === "on_screen").map((line) => word(line.speaker)),
      ...explicit.map((r) => word(r.character)),
      ...shown.filter((id3) => people.some((p) => p.id === id3) || cast.some((p) => p.id === id3)),
      ...charRefs
    ].filter(Boolean));
    const voiceIds = new Set(speakers.filter(Boolean));
    for (const id3 of /* @__PURE__ */ new Set([...visible2, ...voiceIds])) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id3)) {
        blockers.add("invalid_character_id");
        continue;
      }
      const binding2 = cast.filter((p) => p.id === id3), matches = people.filter((p) => p.id === id3);
      if (binding2.length !== 1 || matches.length > 1) blockers.add("cast_binding_unverified");
      const person = { ...binding2[0], ...matches[0] };
      const folder = (0, import_node_path7.join)(files.channel, "assets/characters", id3);
      const identity = (0, import_node_path7.join)(folder, "identity.md");
      let source = "";
      try {
        source = files.read(identity);
        if ([binding2[0]?.source, person.source].some((p) => word(p).endsWith("identity.md") && files.locate(word(p)) !== files.locate(identity)) || person.identitySha256 && person.identitySha256 !== hash(Buffer.from(source))) blockers.add("identity_changed");
      } catch {
        blockers.add("identity_unverified");
      }
      if (visible2.has(id3)) {
        if (source && load11("../../skills/storyboard/references/action-exchanges.js").staged(scene)) {
          try {
            const height = load11("../../skills/_shared/character-identity.js").identityCharacter(source, { ready: false }).physical?.heightCm;
            if (height?.status === "confirmed" && Number.isFinite(height.value) && height.value > 0)
              heights.push({ id: id3, cm: height.value });
          } catch {
            if (source.includes('"heightCm"')) blockers.add("height_unverified");
          }
        }
        if (person.voiceOnly) blockers.add("voice_only_visible");
        const selected = explicit.filter((p) => p.character === id3);
        if (selected.length > 1) blockers.add("look_ambiguous");
        const input = selected[0] ?? {};
        let registry = {};
        try {
          registry = object2(files.optional((0, import_node_path7.join)(folder, "panels.json"))?.panels);
        } catch {
          blockers.add("panel_registry_invalid");
        }
        const panel = (view2) => {
          const record = object2(registry[view2]);
          const path4 = view2 === "face" ? object2(input.face).path : input.bodyPath;
          const saved = word(record.file) && (0, import_node_path7.resolve)(folder, word(record.file));
          const file = path4 || object2(person.panels)[view2] || saved;
          let registered = record.sha256;
          try {
            if (!saved || !files.inspect(saved).path.startsWith("assets/characters/" + id3 + "/")) throw new Error();
            registered ??= files.inspect(saved).sha256;
          } catch {
            blockers.add("panel_unverified");
          }
          const row = add(
            view2 === "face" ? "face" : "outfit",
            id3,
            id3 + "." + view2,
            file,
            registered,
            { view: view2, visibility: input.visibility, identitySha256: source ? hash(Buffer.from(source)) : void 0 }
          );
          if (row.source && !row.source.path.startsWith("assets/characters/" + id3 + "/")) blockers.add("panel_owner_unverified");
        };
        panel("face");
        const view = word(input.bodyView);
        if (view || input.bodyPath || input.visibility === "body_only") {
          if (view === "front" || view === "back") panel(view);
          else blockers.add("outfit_view_required");
        }
      }
      if (!voiceIds.has(id3)) continue;
      const voice = load11("../../skills/_shared/character-voice.js");
      let reference2 = object2(person.voiceReference), settings = person.tts;
      let flowAudioId;
      try {
        const pin = load11("../../skills/_shared/flow-voice.js").episodeVoice(files.directory, id3, projectBinding);
        if (pin) {
          flowAudioId = pin.flowVoice.flowAudioId;
          reference2 = pin.voiceReference;
          settings = pin.tts;
        } else if (!reference2.path && source) {
          const pinned = voice.identityVoice(source);
          if (settings && !(0, import_node_util.isDeepStrictEqual)(settings, pinned)) throw new Error();
          settings = pinned;
          const selected = load11("../../skills/channel/references/character-sheet.js").selectedVoiceReference(source, pinned, files.read);
          reference2 = object2(selected.voiceReference);
        }
        if (!reference2.sha256 || !settings || !(0, import_node_util.isDeepStrictEqual)(reference2.tts, settings) || !pin && object2(person.voiceSelection).audioSha256 && object2(person.voiceSelection).audioSha256 !== reference2.sha256)
          throw new Error();
      } catch {
        blockers.add("voice_pin_unverified");
      }
      const sample2 = add("voice", id3, id3 + ".voice", reference2.path, reference2.sha256, flowAudioId ? { localOnly: false, flowAudioId } : { localOnly: true });
      if (sample2.source && !sample2.problem) {
        try {
          const file = (0, import_node_path7.join)(files.channel, sample2.source.path);
          for (const sibling of ["audition.json", "sample.txt"]) {
            try {
              files.locate((0, import_node_path7.join)((0, import_node_path7.dirname)(file), sibling));
            } catch (e) {
              if (e.code !== "ENOENT") throw e;
            }
          }
          const warnings = [];
          load11("../../skills/_shared/scene-voice.js").voiceReference(
            { id: id3, tts: settings, voiceReference: { ...reference2, path: file } },
            files.directory,
            warnings,
            card,
            object2(board.STORY).language
          );
          if (warnings.length) blockers.add("voice_pin_unverified");
        } catch (e) {
          blockers.add(e.message.startsWith("voice_reference_language_mismatch") ? "voice_language_mismatch" : "voice_pin_unverified");
        }
      }
    }
    const binding = object2(card.shot?.location);
    const zone = previousAssets ? "" : word(binding.zoneId);
    const location2 = word(v.locationId) || (previousAssets ? "" : word(card.locationId) || word(scene.locationId) || zone && word(binding.id));
    if (location2) {
      const places = locations.filter((p) => p.id === location2);
      let sharedFolder = "";
      if (!places.length && /^[a-z0-9_-]+$/i.test(location2)) {
        sharedFolder = (0, import_node_path7.join)(files.channel, "assets/locations", location2);
        const shared2 = files.optional((0, import_node_path7.join)(sharedFolder, "background.json"));
        if (shared2 && (!shared2.id || shared2.id === location2)) places.push(shared2);
      }
      const place = places[0] ?? {};
      const panels = object2(place.panels);
      const view = zone ? zone + "-" + (word(object2(v.camera).backgroundView) || "front") : word(v.locationView);
      const linked = refs.filter((r) => ["background", "location"].includes(word(r.role)));
      const panel = view ? panels[view] : place.imageUrl || place.referenceImage;
      const path4 = linked.length === 1 ? linked[0].path : sharedFolder && word(panel) ? (0, import_node_path7.resolve)(sharedFolder, word(panel)) : panel;
      if (!linked.length && !view && path4) blockers.add("location_view_unverified");
      if (places.length !== 1 || !view && !linked.length && Object.keys(panels).length > 1) blockers.add("location_view_unverified");
      add("background", location2, location2 + ".image", path4, linked.length === 1 ? linked[0].sha256 : void 0, { view, lighting: place.lighting, views: Object.keys(panels) });
    }
    const usage = list(v.propUsage).map(object2);
    const objects = /* @__PURE__ */ new Set([...ids(v.props), ...previousAssets ? [] : ids(frames.endProps), ...usage.map((u) => word(u.propId)), ...shown.filter((id3) => props.some((p) => p.id === id3))]);
    for (const id3 of objects) {
      const records = props.filter((p) => p.id === id3);
      if (records.length !== 1) blockers.add("prop_unverified");
      const uses = usage.filter((u) => u.propId === id3);
      let picture = records[0]?.imageUrl;
      if (!previousAssets && records.length === 1) {
        if (uses.length && uses.every((u) => u.visible === false)) continue;
        try {
          picture = currentPropPicture(board, card, records[0]);
        } catch {
          blockers.add("prop_unverified");
        }
      }
      for (const use of uses.length ? uses : [{}])
        add("prop", id3, (word(use.instanceId) || id3) + ".image", picture, void 0, { usage: use });
    }
    for (const ref of refs) {
      if (location2 && ["location", "background"].includes(word(ref.role)) && inputs.some((i) => i.role === "background" && i.source && i.source.path === (0, import_node_path7.relative)(files.channel, (0, import_node_path7.resolve)(files.directory, word(ref.path))))) continue;
      add("reference", word(ref.character) || word(ref.id), word(ref.id) + ".image", ref.path, ref.sha256, { role: ref.role, purpose: ref.purpose });
    }
    const linkedProps = props.filter((p) => !objects.has(word(p.id)) && ids(p.shotIds).includes(shotId)).map((p) => p.id);
    if (linkedProps.length) blockers.add("check_linked_props");
    if (!first.source) blockers.add("shot_image_required");
    const shared = (scene.videoDirection?.motionReferencePaths ?? []).filter(footage);
    const motion2 = [...(card.videoDirection?.motionReferencePaths ?? []).filter(footage), ...shared];
    if (shotBoard && shared.length) blockers.add("motion_shot_required");
    if (motion2.length > 1) blockers.add("motion_reference_count");
    if (motion2.length === 1) add("motion", card.id, card.id + ".motion", motion2[0]);
    return { inputs, linkedProps, heights };
  };
}
function takePictures(episode, board) {
  const inputsFor = flowInputs(localSources(episode), board);
  const shotBoard = load11("../../skills/storyboard/references/shot-video.js").isShotVideo(board);
  return (sceneNo, part, shotIds) => {
    const view = part && !shotBoard ? load11("../../skills/storyboard/references/scene-parts.js").partView(board, sceneNo, part) : board;
    const scene = view.STRUCTURE.scenes.find((row) => row.no === sceneNo);
    return shotIds.flatMap((id3) => inputsFor(view.SCENES.find((card) => card.id === id3), scene, shotBoard, [], /* @__PURE__ */ new Set()).inputs).filter((input) => input.role !== "voice" && !(input.role === "guide" && input.problem === "source_missing")).map(({ role, source, problem }) => ({ role, sha256: problem ? void 0 : source?.sha256 }));
  };
}
function sheetInventory(files, board) {
  const doc = object2(board.SB_DOC);
  const pictures = [], issues = [];
  const voices = [];
  function directories(group) {
    const folder = (0, import_node_path7.join)(files.channel, "assets", group);
    try {
      return (0, import_node_fs6.readdirSync)(files.locate(folder), { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith(".")).map((e) => e.name).sort();
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
      return [];
    }
  }
  function picture(owner, role, slot, path4, folder, expected) {
    if (!word(path4)) return;
    try {
      const source = files.inspect((0, import_node_path7.resolve)(folder, word(path4)));
      if (folder !== files.directory && !source.path.startsWith((0, import_node_path7.relative)(files.channel, folder) + import_node_path7.sep))
        throw new Error("panel_owner_unverified");
      if (!["png", "jpg", "webp"].includes(source.kind)) throw new Error("source_format_unverified");
      if (expected && source.sha256 !== expected) throw new Error("source_changed");
      pictures.push({ role, owner, slot, source, alias: "sf-" + source.sha256.slice(0, 24) });
    } catch (e) {
      const code = e.message;
      issues.push({ owner, slot, problem: /^[a-z_]+$/.test(code) ? code : "source_unreadable" });
    }
  }
  for (const id3 of directories("characters")) {
    const folder = (0, import_node_path7.join)(files.channel, "assets/characters", id3);
    let source;
    try {
      source = files.read((0, import_node_path7.join)(folder, "identity.md"));
    } catch {
      issues.push({ owner: id3, slot: id3, problem: "identity_unverified" });
      continue;
    }
    try {
      const panels = object2(files.optional((0, import_node_path7.join)(folder, "panels.json"))?.panels);
      for (const view of ["face", "front", "side", "back"]) {
        const panel = object2(panels[view]);
        picture(id3, view === "face" ? "face" : "outfit", id3 + "." + view, panel.file, folder, panel.sha256);
      }
      const pair = files.optional((0, import_node_path7.join)(folder, "flow-turnaround.json"));
      if (pair) {
        const views = turnaroundViews(panels);
        const hashes = views.map((view) => pictures.find((p) => p.owner === id3 && p.slot === id3 + "." + view)?.source?.sha256);
        if (pair.file === "flow-turnaround.png" && typeof pair.sha256 === "string" && pair.sha256 && hashes.every((hash2, i) => hash2 && hash2 === pair[views[i]] && hash2 !== pair.sha256))
          picture(id3, "outfit", id3 + ".turnaround", pair.file, folder, pair.sha256);
        else issues.push({ owner: id3, slot: id3 + ".turnaround", problem: "turnaround_stale" });
      }
      const propManifest = files.optional((0, import_node_path7.join)(folder, "proportion-references.json"));
      if (propManifest) {
        const inspection = inspectCharacterProportionBaseline(folder);
        if (inspection.status !== "ready" || !inspection.activeBaseline) {
          issues.push({ owner: id3, slot: id3 + ".proportion", problem: "proportion_baseline_stale" });
        } else {
          for (const ref of inspection.activeBaseline.references) {
            if (!ref.showsFaceAndBody) continue;
            picture(id3, "outfit", id3 + ".proportion." + ref.id, ref.file, folder, ref.sha256);
          }
        }
      }
    } catch {
      issues.push({ owner: id3, slot: id3, problem: "panel_registry_invalid" });
    }
    try {
      const settings = load11("../../skills/_shared/character-voice.js").identityVoice(source);
      const ref = load11("../../skills/channel/references/character-sheet.js").selectedVoiceReference(source, settings, files.read).voiceReference;
      const sample2 = files.inspect(ref.path);
      if (sample2.kind !== "wav" || sample2.sha256 !== ref.sha256) throw new Error();
      voices.push({ owner: id3, sha256: sample2.sha256, status: "pinned", localOnly: true });
    } catch {
      voices.push({ owner: id3, status: "pending", localOnly: true });
    }
  }
  function researched(id3, record, folder) {
    try {
      checkedAssetResearch({ ...record, id: id3 }, folder, files.directory);
      return true;
    } catch (error) {
      issues.push({ owner: id3, slot: id3, problem: error.message });
      return false;
    }
  }
  function place(id3, record, folder) {
    if (!researched(id3, record, folder)) return;
    for (const [view, file] of Object.entries(object2(record.panels)))
      picture(id3, "background", id3 + "." + view, file, folder);
    picture(id3, "background", id3 + ".image", record.imageUrl || record.referenceImage, folder);
  }
  for (const id3 of directories("locations")) {
    const folder = (0, import_node_path7.join)(files.channel, "assets/locations", id3);
    const record = files.optional((0, import_node_path7.join)(folder, "background.json"));
    if (record && (!record.id || record.id === id3)) place(id3, record, folder);
    else if (record) issues.push({ owner: id3, slot: id3, problem: "location_unverified" });
  }
  for (const row of entries(doc.locations)) place(word(row.id), row, files.directory);
  for (const row of entries(doc.props)) {
    const id3 = word(row.id);
    if (!researched(id3, row, files.directory)) continue;
    const isCostume = row.kind === "costume" && word(row.wearerId);
    const checkCostume = (slot, picPath) => {
      if (!isCostume || !word(picPath)) return true;
      try {
        const resolved = (0, import_node_path7.resolve)(files.directory, word(picPath));
        const issue = checkCostumePictureForSync(files.channel, files.base, resolved, word(row.wearerId), id3);
        if (issue) {
          issues.push({ owner: id3, slot, problem: issue.code });
          return false;
        }
      } catch {
        issues.push({ owner: id3, slot, problem: "proportion_review_required" });
        return false;
      }
      return true;
    };
    const currentPic = currentPropPicture(board, void 0, row);
    if (checkCostume(id3 + ".image", currentPic)) picture(id3, "prop", id3 + ".image", currentPic, files.directory);
    for (const reference2 of list(row.references).map(object2)) {
      if (reference2.path === currentPic) continue;
      const slot = [id3, reference2.version, reference2.condition].filter(Boolean).join(".");
      if (checkCostume(slot, reference2.path)) picture(id3, "prop", slot, reference2.path, files.directory);
    }
  }
  return { pictures, voices, issues };
}
function episodeCast(files, board, extraOwners = []) {
  const doc = object2(board.SB_DOC);
  const cast = entries(files.optional("cast.json")?.characters);
  const people = entries(doc.characters);
  const known = new Set([...cast.map((c) => word(c.id)), ...people.map((c) => word(c.id))].filter(Boolean));
  const owners = new Set(known);
  for (const scene of board.STRUCTURE?.scenes ?? []) {
    for (const id3 of ids(scene.speakers)) owners.add(id3);
    for (const ref of list(scene.speakerReferences).map(object2)) {
      const id3 = word(ref.character);
      if (id3) owners.add(id3);
    }
  }
  for (const card of board.SCENES ?? []) {
    const v = object2(card.visual);
    const guides = list(v.guideFrames).map(object2);
    const shown = guides.flatMap((g) => [...ids(g.visibleSubjects), ...ids(g.visibleHands), ...list(g.visibleRegions).map((r) => word(object2(r).actor))]);
    for (const id3 of [
      ...castIds(v.character),
      ...castIds(v.characters),
      ...castIds(v.bystanders),
      ...ids(object2(v.locationFrame).headed),
      ...ids(card.characters),
      ...(card.narration ?? []).map((line) => word(line.speaker)),
      ...list(v.characterInputs).map((r) => word(object2(r).character)),
      ...list(v.references).map(object2).filter((r) => r.role === "character").map((r) => word(r.character)),
      ...shown.filter((id4) => known.has(id4))
    ]) if (id3) owners.add(id3);
  }
  for (const id3 of extraOwners) if (word(id3)) owners.add(word(id3));
  const result = [];
  for (const owner of owners) {
    if ((people.find((c) => c.id === owner)?.voiceOnly ?? cast.find((c) => c.id === owner)?.voiceOnly) === true) continue;
    const slot = owner + ".face";
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(owner)) {
      result.push({ owner, slot, problem: "invalid_character_id" });
      continue;
    }
    const folder = (0, import_node_path7.join)(files.channel, "assets/characters", owner);
    let face2;
    let panels;
    try {
      panels = object2(files.optional((0, import_node_path7.join)(folder, "panels.json"))?.panels);
      const faceRec = object2(panels.face);
      face2 = files.inspect(files.locate(word(faceRec.file), folder));
      if (!face2.path.startsWith("assets/characters/" + owner + "/") || !["png", "jpg", "webp"].includes(face2.kind) || word(faceRec.sha256) && faceRec.sha256 !== face2.sha256) {
        result.push({ owner, slot, problem: "face_changed" });
        continue;
      }
    } catch {
      result.push({ owner, slot, problem: "face_missing" });
      continue;
    }
    let turnaround;
    let problem;
    try {
      const pair = files.optional((0, import_node_path7.join)(folder, "flow-turnaround.json"));
      if (pair) {
        const viewHash = (view) => {
          const rec = object2(panels[view]);
          const file = word(rec.file);
          if (!file) return void 0;
          const inspected = files.inspect(files.locate(file, folder));
          if (!inspected.path.startsWith("assets/characters/" + owner + "/") || !["png", "jpg", "webp"].includes(inspected.kind) || word(rec.sha256) && rec.sha256 !== inspected.sha256) return void 0;
          return inspected.sha256;
        };
        const views = turnaroundViews(panels);
        const hashes = views.map((view) => view === "face" ? face2.sha256 : viewHash(view));
        if (pair.file === "flow-turnaround.png" && typeof pair.sha256 === "string" && pair.sha256 && hashes.every((h, i) => h && h === pair[views[i]] && h !== pair.sha256)) {
          const sheet = files.inspect(files.locate(pair.file, folder));
          if (sheet.path.startsWith("assets/characters/" + owner + "/") && ["png", "jpg", "webp"].includes(sheet.kind) && sheet.sha256 === pair.sha256) {
            turnaround = sheet.sha256;
          } else problem = "turnaround_stale";
        } else problem = "turnaround_stale";
      }
    } catch {
      problem = "turnaround_stale";
    }
    result.push({ owner, slot, face: face2.sha256, ...turnaround ? { turnaround } : {}, ...problem ? { problem } : {} });
  }
  return result;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  entries,
  episodeCast,
  flowInputs,
  localSources,
  sheetInventory,
  takePictures
});
