/**
 * Soft ListTools visibility profiles layered on top of tool-gate.ts.
 *
 * Profiles filter ListTools only — every hidden tool remains live in ROUTES and
 * callable directly, and any winning explicit hard-gate enable overrides profile
 * hiding (SNS credential gating remains ANDed on top).
 */
import { existsSync } from 'node:fs';
import { config, mfluxZImageBin, mlxServeConfigured } from './config.js';
import { ideogramConfigured } from './ideogram-local.js';
import { IMAGE_ADAPTERS } from './image-registry.js';
import { localVoxConfigured } from './local-voxcpm2.js';
import { MUSIC_ADAPTERS } from './music-registry.js';
import type { EnvMap, ToolGateDecision } from './tool-gate.js';
import { SNS_PLATFORM_BY_TOOL } from './tools.js';
import { VIDEO_ADAPTERS } from './video-registry.js';

export const TOOL_PROFILE_VAR = 'SOCIAL_FLOW_TOOL_PROFILE';
export const VALID_TOOL_PROFILES = ['full', 'auto', 'managed_compat', 'managed'] as const;
export type ToolProfile = (typeof VALID_TOOL_PROFILES)[number];

export type ToolProfileGroup =
  | 'G1_core'
  | 'G2_platform_sns'
  | 'G3_image_adapters'
  | 'G4a_video_adapters'
  | 'G4b_video_ops'
  | 'G5a_tts_direct'
  | 'G5b_tts_compat'
  | 'G6a_music_refused'
  | 'G6b_suno_aux'
  | 'G7_legacy_aliases';

export interface ResolvedToolProfile {
  requested: string | undefined;
  active: ToolProfile;
  warning?: string;
}

const G4B_VIDEO_OPS = new Set([
  'astra_video_upscale',
  'astra_video_capabilities',
  'astra_video_list_uploads',
  'astra_video_delete_upload',
  'astra_genai_desktop_status',
  'astra_genai_video_status',
  'astra_genai_h3_upscale',
]);

const G5A_TTS_DIRECT = new Set([
  'tts_local_voxcpm2',
  'tts_astra_genai',
  'tts_generate_checked',
  'tts_generate',
  'tts_gemini_38',
  'tts_multi_speaker',
  'tts_elevenlabs_generate',
  'tts_elevenlabs_dialogue',
]);

const G5B_TTS_COMPAT = new Set(['tts_route']);
const G6B_SUNO_AUX = new Set(['suno_generate_lyrics', 'suno_credits']);
const G7_LEGACY_ALIASES = new Set(['story_sequence', 'story_scene', 'story_shot']);

const hasEnv = (env: EnvMap, key: string): boolean => Boolean(env[key]?.trim());

/**
 * Resolve ASTRA GenAI lane credential availability matching astra-genai-client.ts:22-53
 * without network I/O.
 */
function hasAstraGenaiLaneKey(lane: 'base' | 'image' | 'speech' | 'desktop', env: EnvMap): boolean {
  const baseKey = env.ASTRA_GENAI_API_KEY?.trim() || (env === process.env ? config.astraGenaiApiKey : '');
  if (lane === 'base') return Boolean(baseKey);
  if (lane === 'image') {
    const url = env.ASTRA_GENAI_IMAGE_URL?.trim();
    return url ? hasEnv(env, 'ASTRA_GENAI_IMAGE_API_KEY') : Boolean(baseKey);
  }
  if (lane === 'speech') {
    const url = env.ASTRA_GENAI_SPEECH_URL?.trim();
    return url ? hasEnv(env, 'ASTRA_GENAI_SPEECH_API_KEY') : Boolean(baseKey);
  }
  const desktopUrl = env.ASTRA_GENAI_DESKTOP_URL?.replace(/\/+$/, '').trim();
  if (!desktopUrl) return Boolean(baseKey);
  if (hasEnv(env, 'ASTRA_GENAI_DESKTOP_API_KEY')) return true;
  const imageUrl = env.ASTRA_GENAI_IMAGE_URL?.replace(/\/+$/, '').trim();
  return Boolean(imageUrl && desktopUrl === imageUrl && hasEnv(env, 'ASTRA_GENAI_IMAGE_API_KEY'));
}

function hasLtxDesktopKey(env: EnvMap): boolean {
  const value = env.LTX_DESKTOP_BASE_URL || 'http://127.0.0.1:41954';
  if (!/^http:\/\/(127\.0\.0\.1|\[::1\])(:[0-9]+)?\/?$/.test(value)) return false;
  return hasEnv(env, 'LTX_DESKTOP_API_KEY');
}

function hasMlxLocal(env: EnvMap): boolean {
  if (env === process.env) return mlxServeConfigured();
  return hasEnv(env, 'MLX_SERVE_URL');
}

export function classifyTool(name: string): ToolProfileGroup {
  if (Object.hasOwn(SNS_PLATFORM_BY_TOOL, name)) return 'G2_platform_sns';
  if (Object.hasOwn(IMAGE_ADAPTERS, name)) return 'G3_image_adapters';
  if (Object.hasOwn(VIDEO_ADAPTERS, name)) return 'G4a_video_adapters';
  if (G4B_VIDEO_OPS.has(name)) return 'G4b_video_ops';
  if (G5A_TTS_DIRECT.has(name)) return 'G5a_tts_direct';
  if (G5B_TTS_COMPAT.has(name)) return 'G5b_tts_compat';
  if (Object.hasOwn(MUSIC_ADAPTERS, name)) return 'G6a_music_refused';
  if (G6B_SUNO_AUX.has(name)) return 'G6b_suno_aux';
  if (G7_LEGACY_ALIASES.has(name)) return 'G7_legacy_aliases';
  return 'G1_core';
}

export function resolveToolProfile(env: EnvMap = process.env): ResolvedToolProfile {
  const raw = env[TOOL_PROFILE_VAR]?.trim();
  if (!raw) return { requested: undefined, active: 'full' };
  const normalized = raw.toLowerCase();
  if ((VALID_TOOL_PROFILES as readonly string[]).includes(normalized)) {
    return { requested: raw, active: normalized as ToolProfile };
  }
  return {
    requested: raw,
    active: 'full',
    warning: `${TOOL_PROFILE_VAR}="${raw}" is unknown (valid: ${VALID_TOOL_PROFILES.join(', ')}); falling back to "full".`,
  };
}

/** Provider-specific availability predicate used under profile="auto" (no network I/O). */
export function isAutoAvailable(name: string, env: EnvMap = process.env): boolean {
  // Kling voice registration is a G1_core utility but requires FAL_KEY, so gate it before the G1_core early return.
  if (name === 'kling_voice_register') return hasEnv(env, 'FAL_KEY');
  const group = classifyTool(name);
  if (group === 'G1_core' || group === 'G2_platform_sns' || group === 'G5b_tts_compat' || group === 'G7_legacy_aliases') {
    return true;
  }
  if (group === 'G6a_music_refused') return false;
  if (group === 'G6b_suno_aux') return hasEnv(env, 'SUNO_API_KEY');

  const hasGemini = hasEnv(env, 'GEMINI_API_KEY') || hasEnv(env, 'GOOGLE_API_KEY');
  if (name.startsWith('gpt_image_')) return hasEnv(env, 'OPENAI_API_KEY');
  if (name === 'image_local_generate') {
    const bin = env.MFLUX_ZIMAGE_BIN?.trim() || (env === process.env ? mfluxZImageBin() : '');
    return Boolean(bin && existsSync(bin));
  }
  if (name.startsWith('ideogram_local_')) return env === process.env ? ideogramConfigured() : false;
  if (name.startsWith('mlx_image_') || name === 'mlx_video_generate' || name === 'ltx_video_generate' || name === 'fasth3_omni_reference') {
    return hasMlxLocal(env);
  }
  if (name.startsWith('gemini_image_') || name.startsWith('gemini_omni_')) return hasGemini;
  if (name.startsWith('seedance_')) return hasEnv(env, 'ARK_API_KEY');
  if (name.startsWith('veo_')) return hasEnv(env, 'GOOGLE_CLOUD_PROJECT');
  if (name.startsWith('ltx_api_')) return hasEnv(env, 'LTX_API_KEY');
  if (name.startsWith('ltx_desktop_')) return hasLtxDesktopKey(env);
  if (name.startsWith('minimax_')) return hasEnv(env, 'MINIMAX_API_KEY');
  if (name.startsWith('heygen_')) return hasEnv(env, 'HEYGEN_API_KEY');
  if (name.startsWith('muse_')) return hasEnv(env, 'META_MODEL_API_KEY');
  if (name.startsWith('wan_') || name.startsWith('kling_')) return hasEnv(env, 'FAL_KEY');
  if (name === 'higgsfield_scene') return hasAstraGenaiLaneKey('base', env);
  if (name.startsWith('astra_genai_desktop_')) return hasAstraGenaiLaneKey('desktop', env);
  if (name === 'astra_genai_image_generate' || name === 'astra_genai_image_edit' || name === 'astra_genai_text2img' || name === 'astra_genai_edit') {
    return hasAstraGenaiLaneKey('image', env);
  }
  if (name === 'tts_astra_genai') return hasAstraGenaiLaneKey('speech', env);
  if (name.startsWith('astra_genai_')) return hasAstraGenaiLaneKey('base', env);
  if (name.startsWith('astra_')) return hasEnv(env, 'ASTRA_VIDEO');
  if (name === 'tts_local_voxcpm2') return env === process.env ? localVoxConfigured() : false;
  if (name === 'tts_elevenlabs_generate' || name === 'tts_elevenlabs_dialogue') return hasEnv(env, 'ELEVENLABS_API_KEY');
  if (name === 'tts_generate' || name === 'tts_gemini_38' || name === 'tts_multi_speaker') return hasGemini;
  if (name === 'tts_generate_checked') {
    return (
      hasGemini ||
      hasEnv(env, 'ELEVENLABS_API_KEY') ||
      hasAstraGenaiLaneKey('speech', env) ||
      (env === process.env && localVoxConfigured())
    );
  }
  return true;
}

export function profileAllowsTool(name: string, profile: ToolProfile, env: EnvMap = process.env): boolean {
  if (profile === 'full') return true;
  const group = classifyTool(name);
  if (profile === 'auto') return isAutoAvailable(name, env);
  if (profile === 'managed_compat') {
    return group === 'G1_core' || group === 'G2_platform_sns' || group === 'G3_image_adapters' || group === 'G4b_video_ops';
  }
  // profile === 'managed'
  return group === 'G1_core' || group === 'G2_platform_sns' || group === 'G4b_video_ops';
}

export function isToolVisible(
  name: string,
  opts: {
    hardGate: ToolGateDecision;
    snsAvailable: boolean;
    profile: ToolProfile;
    env?: EnvMap;
  },
): boolean {
  if (!opts.hardGate.enabled || !opts.snsAvailable) return false;
  const winningExplicitEnable =
    opts.hardGate.source === 'override' ||
    opts.hardGate.source === 'flag' ||
    opts.hardGate.source === 'allowlist';
  return winningExplicitEnable || profileAllowsTool(name, opts.profile, opts.env);
}
