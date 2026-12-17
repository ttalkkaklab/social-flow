import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { z } from 'zod';
import { defineTool, parseStrictArgs, toMcpJsonSchema } from '../dist/tool-define.js';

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

  it('derives JSON Schema draft-07 with numeric exclusiveMinimum in Mode 2', () => {
    const schema = z.object({ seconds: z.number().gt(0).describe('Positive seconds') });
    const compiled = toMcpJsonSchema(schema, 'demo_derived');
    const props = compiled.properties;
    assert.equal(typeof props.seconds.exclusiveMinimum, 'number');
    assert.equal(props.seconds.exclusiveMinimum, 0);
  });

  it('rejects unknown top-level arguments cleanly in parseStrictArgs', () => {
    const schema = z.object({ query: z.string().min(1) });
    assert.throws(() => parseStrictArgs(schema, { query: 'hi', filter: 'bad' }), /unknown argument\(s\): filter/);
  });
});
