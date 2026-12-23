import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { z } from 'zod';
import { defineTool } from '../dist/tool-define.js';

describe('tool-define helper', () => {
  it('supports Mode 1 publishedSchema compatibility and catches key mismatches', () => {
    const schema = z.object({ query: z.string().min(1), limit: z.number().int().optional() });
    const entry = defineTool({
      name: 'demo_compat',
      title: 'Demo compat tool',
      description: 'Compatibility mode tool keeping published JSON schema verbatim.',
      annotations: { readOnlyHint: true, openWorldHint: false },
      sideEffect: 'read_only',
      runtimeSchema: schema,
      publishedSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Query text' },
          limit: { type: 'number', description: 'Max items' },
        },
        required: ['query'],
      },
      run: async (parsed) => ({ content: [{ type: 'text', text: JSON.stringify(parsed) }] }),
    });
    assert.equal('$schema' in entry.tool.inputSchema, false);
    assert.throws(
      () =>
        defineTool({
          name: 'demo_mismatch',
          title: 'Mismatch',
          description: 'Mismatched published and runtime keys should fail fast.',
          annotations: { readOnlyHint: true, openWorldHint: false },
          sideEffect: 'read_only',
          runtimeSchema: schema,
          publishedSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
          run: async () => ({ content: [{ type: 'text', text: 'ok' }] }),
        }),
      /Schema key mismatch/,
    );
  });

});
