import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { z } from 'zod';
import { defineTool, InputError, parseInput, parseStrictArgs } from '../dist/tool-define.js';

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

const refusal = run => {
  try { run(); } catch (error) { assert.ok(error instanceof InputError, String(error)); return error.message; }
  assert.fail('accepted');
};

describe('input errors', () => {
  const row = z.object({ id: z.string().regex(/^s\d{4,}$/), patch: z.record(z.unknown()) }).strict();
  const patches = z.object({ path: z.string(), shotPatches: z.array(row).min(1).describe('Change saved shots: {id:"s0010", patch:{shot:{size:"cu"}}}.') });

  it('names every failing key, what it received, the accepted keys and an example', () => {
    const message = refusal(() => parseStrictArgs(patches, { board: '/x', shotPatches: [{ id: 's0001', size: 'cu' }, { id: 's0002', patch: null }] }));
    assert.match(message, /^Invalid arguments/);
    assert.match(message, /path: Required/);
    assert.match(message, /unknown argument\(s\): board/);
    assert.match(message, /Use path instead of board/);
    assert.match(message, /shotPatches\.0: unknown key\(s\): size\. Accepted keys: id, patch/);
    assert.match(message, /shotPatches\.1\.patch: expected object, received null/);
    assert.match(message, /patch:\{shot:\{size:"cu"\}\}/);
  });

  it('resolves the action before listing keys and says which action owns a misplaced one', () => {
    const actions = z.discriminatedUnion('action', [
      z.object({ action: z.literal('batch'), continueIndependent: z.literal(true).optional() }).strict(),
      z.object({ action: z.literal('image_batch'), plans: z.array(z.string()) }).strict(),
    ]);
    const misplaced = refusal(() => parseInput(actions, { action: 'image_batch', plans: [], continueIndependent: true }));
    assert.match(misplaced, /Accepted keys for action "image_batch": action, plans/);
    assert.match(misplaced, /continueIndependent belongs to action "batch"/);
    assert.match(refusal(() => parseInput(actions, { action: 'secret-value' })), /action: .*"batch" \| "image_batch"/);
  });

  it('keeps a message the schema wrote itself and says when an optional field can be left out', () => {
    const search = z.object({ type: z.enum(['news', 'web'], { errorMap: () => ({ message: 'Book search is retired.' }) }), sort: z.string().optional() });
    assert.match(refusal(() => parseInput(search, { type: 'book', sort: null })),
      /type: Book search is retired\. Expected "news" \| "web"\.[^]*sort: expected string, received null\. .*Leave it out/);
  });

  it('shows the alternatives of an ambiguous union and descends only when one can apply', () => {
    const either = z.object({ item: z.union([z.object({ text: z.string() }).strict(), z.object({ beat: z.number() }).strict()]) });
    assert.match(refusal(() => parseInput(either, { item: {} })), /item: matches no accepted form\. Expected \{text: string\} \| \{beat: number\}/);
    const listed = z.object({ steps: z.union([z.array(z.string()), z.object({ text: z.string() }).strict()]) });
    assert.match(refusal(() => parseInput(listed, { steps: { text: 1 } })), /steps\.text: expected string, received number/);
  });

  it('groups repeated rows, stays inside the limit and never repeats a rejected value', () => {
    const wide = z.object({ rows: z.array(z.object(Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['field' + i, z.enum(['first', 'second'])]))).strict()) });
    const bad = Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['field' + i, 'sk-private']));
    const message = refusal(() => parseInput(wide, { rows: Array.from({ length: 30 }, () => bad) }));
    assert.ok(message.length <= 4000, String(message.length));
    assert.match(message, /rows\.0\.field0, rows\.1\.field0.* and \d+ more/);
    assert.match(message, /\d+ more problem\(s\) not shown/);
    assert.doesNotMatch(message, /sk-private/);
  });
});
