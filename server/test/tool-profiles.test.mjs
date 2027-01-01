import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { resolveToolGate } from '../dist/tool-gate.js';
import { isToolVisible } from '../dist/tool-profiles.js';
import { SNS_PLATFORM_BY_TOOL, TOOLS } from '../dist/tools.js';

const here = dirname(fileURLToPath(import.meta.url));
const bundle = join(here, '..', 'dist', 'bundle.js');

describe('tool profile resolution & hard-gate precedence', () => {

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
    assert.equal(zeroCredFullCount, 222);
    assert.equal(tools.length, 130);
    for (const name of ['action_resolve','action_rehearse','story_return_review','episode_packaging','commerce_parity','video_preview'])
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
