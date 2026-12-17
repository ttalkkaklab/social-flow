/**
 * Single-source & compatibility-mode tool definition helper (Phase 3).
 *
 * Supports two explicit schema modes:
 * - Mode 1 (`publishedSchema`): co-locates an existing JSON Schema with its runtime Zod
 *   validator so modularization causes zero unintended model-facing schema drift.
 * - Mode 2 (`derivedSchema`): derives JSON Schema from the Zod schema using locked
 *   zod-to-json-schema@3.25.2 (`target: 'jsonSchema7'`, `$refStrategy: 'none'`), verifying
 *   numeric exclusiveMinimum/exclusiveMaximum bounds.
 */
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';

export type ToolSideEffect = 'read_only' | 'filesystem_write' | 'external_write';

export interface DefinedToolResult {
  [key: string]: unknown;
  content: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

export interface DefinedToolEntry {
  tool: Tool;
  sideEffect: ToolSideEffect;
  runtimeSchema: z.ZodTypeAny;
  handler: (args: unknown) => Promise<DefinedToolResult>;
}

/** Extract top-level object keys from a Zod schema (unwrapping ZodEffects). */
export function schemaTopLevelKeys(schema: z.ZodTypeAny): Set<string> | undefined {
  let current: unknown = schema;
  for (let i = 0; i < 4; i++) {
    const def = (current as { _def?: { typeName?: string; shape?: unknown; schema?: unknown; innerType?: unknown } })._def;
    if (!def) return undefined;
    if (def.typeName === 'ZodObject' && typeof def.shape === 'function') {
      return new Set(Object.keys((def.shape as () => Record<string, unknown>)()));
    }
    current = def.schema ?? def.innerType;
    if (!current) return undefined;
  }
  return undefined;
}

/** Strict top-level argument parser matching handlers.ts parseArgs semantics. */
export function parseStrictArgs<T extends z.ZodTypeAny>(schema: T, args: unknown): z.infer<T> {
  const parsed = schema.safeParse(args);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    throw new Error(`Invalid arguments — ${issues}`);
  }
  const known = schemaTopLevelKeys(schema);
  if (known && args && typeof args === 'object' && !Array.isArray(args)) {
    const unknown = Object.keys(args as Record<string, unknown>).filter((k) => !known.has(k));
    if (unknown.length > 0) {
      throw new Error(
        `Invalid arguments — unknown argument(s): ${unknown.join(', ')}. ` +
          `This tool accepts: ${[...known].join(', ')}. ` +
          'Proceeding while ignoring an argument would make you believe a filter was applied when it was not, so the call is rejected.',
      );
    }
  }
  return parsed.data;
}

function assertNumericBounds(node: unknown, path: string): void {
  if (!node || typeof node !== 'object') return;
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if ((key === 'exclusiveMinimum' || key === 'exclusiveMaximum') && typeof value !== 'number') {
      throw new Error(`${path}.${key} must be a number for JSON Schema 2020-12 compatibility`);
    }
    assertNumericBounds(value, `${path}.${key}`);
  }
}

/** Supported zod-to-json-schema@3.25.2 conversion producing numeric bounds and no $ref indirection. */
export function toMcpJsonSchema(schema: z.ZodTypeAny, name = 'schema'): Tool['inputSchema'] {
  const compiled = zodToJsonSchema(schema, { target: 'jsonSchema7', $refStrategy: 'none' }) as Tool['inputSchema'];
  assertNumericBounds(compiled, name);
  return compiled;
}

export interface DefineToolSpec<TSchema extends z.ZodTypeAny> {
  name: string;
  title: string;
  description: string;
  annotations: Tool['annotations'];
  sideEffect: ToolSideEffect;
  runtimeSchema: TSchema;
  /** Mode 1 compatibility: preserve an exact handwritten inputSchema while co-locating the runtime validator. */
  publishedSchema?: Tool['inputSchema'];
  outputSchema?: Tool['outputSchema'];
  run: (parsed: z.infer<TSchema>) => Promise<DefinedToolResult>;
}

export function defineTool<TSchema extends z.ZodTypeAny>(spec: DefineToolSpec<TSchema>): DefinedToolEntry {
  const inputSchema = spec.publishedSchema ?? toMcpJsonSchema(spec.runtimeSchema, spec.name);
  assertNumericBounds(inputSchema, spec.name);

  if (spec.publishedSchema) {
    const pubKeys = new Set(Object.keys((spec.publishedSchema.properties ?? {}) as Record<string, unknown>));
    const runKeys = schemaTopLevelKeys(spec.runtimeSchema);
    if (runKeys) {
      const missingInRuntime = [...pubKeys].filter((k) => !runKeys.has(k));
      const missingInPublished = [...runKeys].filter((k) => !pubKeys.has(k));
      if (missingInRuntime.length || missingInPublished.length) {
        throw new Error(
          `Schema key mismatch for "${spec.name}": published-only=[${missingInRuntime.join(',')}], runtime-only=[${missingInPublished.join(',')}]`,
        );
      }
    }
  }

  const tool: Tool = {
    name: spec.name,
    title: spec.title,
    annotations: spec.annotations,
    description: spec.description,
    inputSchema,
    ...(spec.outputSchema ? { outputSchema: spec.outputSchema } : {}),
  };

  return {
    tool,
    sideEffect: spec.sideEffect,
    runtimeSchema: spec.runtimeSchema,
    handler: async (args: unknown) => spec.run(parseStrictArgs(spec.runtimeSchema, args)),
  };
}
