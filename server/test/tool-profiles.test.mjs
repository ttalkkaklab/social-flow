import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { resolveToolGate } from '../dist/tool-gate.js';
import {
  TOOL_PROFILE_VAR,
  classifyTool,
  isAutoAvailable,
  isToolVisible,
  profileAllowsTool,
  resolveToolProfile,
} from '../dist/tool-profiles.js';
import { SNS_PLATFORM_BY_TOOL, TOOLS } from '../dist/tools.js';

const here = dirname(fileURLToPath(import.meta.url));
const bundle = join(here, '..', 'dist', 'bundle.js');

describe('tool profiles partition & counts', () => {
  it('assigns every registered tool to exactly one group with expected counts', () => {
    const counts = {};
    for (const tool of TOOLS) {
      const group = classifyTool(tool.name);
      counts[group] = (counts[group] ?? 0) + 1;
    }
    assert.deepEqual(counts, {
      G1_core: 121,
      G2_platform_sns: 17,
      G3_image_adapters: 13,
      G4a_video_adapters: 55,
      G4b_video_ops: 7,
      G5a_tts_direct: 8,
      G5b_tts_compat: 1,
      G6a_music_refused: 9,
      G6b_suno_aux: 2,
      G7_legacy_aliases: 3,
    });
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    assert.equal(total, TOOLS.length);
  });

  it('keeps mandatory operational and discovery tools visible across managed profiles', () => {
    for (const profile of ['auto', 'managed_compat', 'managed']) {
      for (const name of [
        'video_catalog', 'video_plan', 'video_approve', 'video_execute', 'video_status',
        'image_catalog', 'image_plan', 'image_execute', 'image_status', 'image_batch', 'image_files', 'image_access',
        'tts_catalog', 'tts_plan', 'tts_execute', 'tts_status',
        'tts_elevenlabs_voices', 'character_voice_audition',
        'action_resolve', 'action_rehearse', 'character_memory_read', 'character_memory_stage', 'character_memory_preview', 'character_memory_accept',
        'music_catalog', 'music_plan', 'music_list_options',
        'astra_genai_catalog', 'astra_genai_jobs',
      ]) {
        assert.equal(profileAllowsTool(name, profile, {}), true, `${name} hidden under ${profile}`);
      }
    }
    for (const opTool of [
      'astra_genai_h3_upscale', 'astra_genai_video_status', 'astra_genai_desktop_status',
      'astra_video_list_uploads', 'astra_video_delete_upload', 'astra_video_capabilities', 'astra_video_upscale',
    ]) {
      assert.equal(profileAllowsTool(opTool, 'managed_compat', {}), true, `${opTool} hidden under managed_compat`);
      assert.equal(profileAllowsTool(opTool, 'managed', {}), true, `${opTool} hidden under managed`);
    }
    assert.equal(profileAllowsTool('gpt_image_text2img', 'managed_compat', {}), true);
    assert.equal(profileAllowsTool('gpt_image_text2img', 'managed', {}), false);
  });
});

describe('tool profile resolution & hard-gate precedence', () => {
  it('defaults to full and falls back safely to full with a warning on unknown values', () => {
    assert.deepEqual(resolveToolProfile({}), { requested: undefined, active: 'full' });
    assert.equal(resolveToolProfile({ [TOOL_PROFILE_VAR]: 'MANAGED' }).active, 'managed');
    const bad = resolveToolProfile({ [TOOL_PROFILE_VAR]: 'bogus' });
    assert.equal(bad.active, 'full');
    assert.equal(bad.requested, 'bogus');
    assert.match(bad.warning ?? '', /unknown/i);
  });

  it('gives winning hard-gate enables precedence over profile hiding while keeping disables and SNS gating authoritative', () => {
    const enableOverride = resolveToolGate('seedance_text2video', { env: { SOCIAL_FLOW_TOOL_SEEDANCE_TEXT2VIDEO: '1' } });
    assert.equal(isToolVisible('seedance_text2video', { hardGate: enableOverride, snsAvailable: true, profile: 'managed', env: {} }), true);

    const flagEnable = resolveToolGate('suno_credits', { env: { SOCIAL_FLOW_TOOL_FLAGS: 'suno_*=on' } });
    assert.equal(isToolVisible('suno_credits', { hardGate: flagEnable, snsAvailable: true, profile: 'managed', env: {} }), true);

    // Override=0 beats flag=on
    const overrideDisable = resolveToolGate('suno_credits', {
      env: { SOCIAL_FLOW_TOOL_FLAGS: 'suno_*=on', SOCIAL_FLOW_TOOL_SUNO_CREDITS: '0' },
    });
    assert.equal(isToolVisible('suno_credits', { hardGate: overrideDisable, snsAvailable: true, profile: 'managed', env: {} }), false);

    // SNS missing token still hides even when override=1
    const snsEnable = resolveToolGate('threads_publish', { env: { SOCIAL_FLOW_TOOL_THREADS_PUBLISH: '1' } });
    assert.equal(isToolVisible('threads_publish', { hardGate: snsEnable, snsAvailable: false, profile: 'full', env: {} }), false);
  });
});

describe('auto profile provider availability predicates', () => {
  it('matches ASTRA GenAI lane URL/key override rules and non-key URL refusals', () => {
    // Base key + image URL override without image key -> image unavailable
    assert.equal(isAutoAvailable('astra_genai_image_generate', {
      ASTRA_GENAI_API_KEY: 'base-k', ASTRA_GENAI_IMAGE_URL: 'http://127.0.0.1:18081',
    }), false);
    // Image key without image URL or base key -> unavailable
    assert.equal(isAutoAvailable('astra_genai_image_generate', { ASTRA_GENAI_IMAGE_API_KEY: 'img-k' }), false);
    // Matching image and desktop URLs + image key -> desktop available
    assert.equal(isAutoAvailable('astra_genai_desktop_text2video', {
      ASTRA_GENAI_IMAGE_URL: 'http://127.0.0.1:18081/',
      ASTRA_GENAI_DESKTOP_URL: 'http://127.0.0.1:18081',
      ASTRA_GENAI_IMAGE_API_KEY: 'img-k',
    }), true);
    // Desktop URL override + base key only -> desktop unavailable
    assert.equal(isAutoAvailable('astra_genai_desktop_text2video', {
      ASTRA_GENAI_API_KEY: 'base-k', ASTRA_GENAI_DESKTOP_URL: 'http://127.0.0.1:18082',
    }), false);
    // LTX Desktop URL without key -> unavailable; with key -> available
    assert.equal(isAutoAvailable('ltx_desktop_text2video', { LTX_DESKTOP_BASE_URL: 'http://127.0.0.1:41954' }), false);
    assert.equal(isAutoAvailable('ltx_desktop_text2video', { LTX_DESKTOP_API_KEY: 'k' }), true);
    // ASTRA_VIDEO_URL alone supplies no credential
    assert.equal(isAutoAvailable('astra_text2video', { ASTRA_VIDEO_URL: 'http://127.0.0.1:8000' }), false);
    assert.equal(isAutoAvailable('astra_text2video', { ASTRA_VIDEO: 'tok' }), true);
    // Higgsfield requires GenAI base key
    assert.equal(isAutoAvailable('higgsfield_scene', {}), false);
    assert.equal(isAutoAvailable('higgsfield_scene', { ASTRA_GENAI_API_KEY: 'k' }), true);
    // tts_generate_checked supports multiple backends
    assert.equal(isAutoAvailable('tts_generate_checked', {}), false);
    assert.equal(isAutoAvailable('tts_generate_checked', { ELEVENLABS_API_KEY: 'el-k' }), true);
    // Historical refused music adapters stay hidden under auto; suno aux follows SUNO_API_KEY
    assert.equal(isAutoAvailable('suno_generate', { SUNO_API_KEY: 's-k' }), false);
    assert.equal(isAutoAvailable('suno_credits', { SUNO_API_KEY: 's-k' }), true);
    // Meta Muse Video 2 tools follow META_MODEL_API_KEY only (no generic MODEL_API_KEY fallback)
    for (const tool of ['muse_text2video', 'muse_img2video', 'muse_reference', 'muse_audio2video', 'muse_extend']) {
      assert.equal(isAutoAvailable(tool, {}), false, tool);
      assert.equal(isAutoAvailable(tool, { MODEL_API_KEY: 'wrong-key' }), false, tool);
      assert.equal(isAutoAvailable(tool, { META_MODEL_API_KEY: 'LLM_ok' }), true, tool);
    }
    // Alibaba HappyWan & Kuaishou Kling tools (including G1_core kling_voice_register) follow FAL_KEY only
    for (const tool of [
      'wan_text2video', 'wan_img2video', 'wan_reference', 'wan_edit', 'wan_extend',
      'kling_text2video', 'kling_img2video', 'kling_reference', 'kling_draft_upgrade', 'kling_voice_register',
    ]) {
      assert.equal(isAutoAvailable(tool, {}), false, tool);
      assert.equal(isAutoAvailable(tool, { FAL_KEY: 'fal-ok' }), true, tool);
    }
  });
});

describe('installed bundle subprocess profile verification', () => {
  it('applies SOCIAL_FLOW_TOOL_PROFILE=managed in ListTools while keeping hidden routes callable', async (t) => {
    const client = new Client({ name: 'tool-profile-check', version: '1' });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [bundle],
      env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', SOCIAL_FLOW_TOOL_PROFILE: 'managed' },
      stderr: 'pipe',
    });
    t.after(() => client.close());
    await client.connect(transport);

    const { tools } = await client.listTools();
    const zeroCredFullCount = TOOLS.length - Object.keys(SNS_PLATFORM_BY_TOOL).length;
    assert.equal(zeroCredFullCount, 219);
    assert.equal(tools.length, 128);
    for (const name of ['action_resolve','action_rehearse','story_return_review','episode_packaging'])
      assert.ok(tools.some(tool => tool.name === name), name);
    assert.equal(tools.some((x) => x.name === 'seedance_text2video'), false);
    assert.equal(tools.some((x) => x.name === 'video_plan'), true);

    const status = await client.callTool({ name: 'capability_status', arguments: {} });
    assert.ok(!status.isError);
    assert.match(status.content[0].text, /tool profile\s+managed/);

    // Direct call to hidden tool still executes its handler (not MCP InvalidParams -32602).
    const hiddenCall = await client.callTool({ name: 'seedance_text2video', arguments: {} });
    assert.equal(hiddenCall.isError, true);
    assert.match(hiddenCall.content[0].text, /project_setup_required|model|required/i);
  });
});
