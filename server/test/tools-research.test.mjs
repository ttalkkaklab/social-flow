import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RESEARCH_ROUTES, RESEARCH_TOOL_ENTRIES, RESEARCH_TOOLS } from '../dist/tools-research.js';
import { ROUTES } from '../dist/handlers.js';

describe('tools-research domain extraction', () => {
  it('classifies 11 read-only tools and 1 filesystem-writing tool explicitly', () => {
    assert.equal(RESEARCH_TOOLS.length, 12);
    const readOnly = RESEARCH_TOOL_ENTRIES.filter((e) => e.sideEffect === 'read_only');
    const fsWrite = RESEARCH_TOOL_ENTRIES.filter((e) => e.sideEffect === 'filesystem_write');
    assert.equal(readOnly.length, 11);
    assert.deepEqual(fsWrite.map((e) => e.tool.name), ['datago_file_download']);
    assert.equal(fsWrite[0].tool.annotations?.readOnlyHint, false);
  });

  it('preserves strict validation, retired Naver notice, serviceKey guard, and saveDir safety', async () => {
    await assert.rejects(() => ROUTES.serp_web_search({ query: 'x', unknownArg: 1 }), /unknown argument\(s\): unknownArg/);
    await assert.rejects(() => ROUTES.naver_search({ query: 'x', type: 'book' }), /retired/i);
    await assert.rejects(
      () => ROUTES.datago_api_call({ path: '1360000/test', params: { serviceKey: 'secret' } }),
      /serviceKey is injected/,
    );
    await assert.rejects(
      () => ROUTES.datago_file_download({ publicDataPk: '123', publicDataDetailPk: 'uddi:abc', saveDir: 'relative/path' }),
      /absolute path/,
    );
    for (const tool of RESEARCH_TOOLS) {
      assert.equal(ROUTES[tool.name], RESEARCH_ROUTES[tool.name]);
    }
  });
});
