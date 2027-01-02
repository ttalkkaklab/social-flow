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

/** The caller's arguments did not fit the tool. Errors on stored records or provider replies never carry this class. */
export class InputError extends Error {}

type JsonNode = {
  type?: string | string[]; description?: string; const?: unknown; enum?: unknown[]; pattern?: string; minimum?: number;
  properties?: Record<string, JsonNode>; required?: string[]; additionalProperties?: boolean | JsonNode;
  items?: JsonNode | JsonNode[]; anyOf?: JsonNode[]; oneOf?: JsonNode[];
};
// 4,000 characters with the tool name index.ts puts in front.
const INPUT_ERROR_LIMIT = 3900;
// The same episode is addressed by a different key in different tools.
const ADDRESS_KEYS = ['path', 'episode', 'board'];
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const kindOf = (value: unknown) => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
const at = (value: unknown, path: (string | number)[]) =>
  path.reduce<unknown>((held, key) => held && typeof held === 'object' ? (held as Record<string, unknown>)[key] : undefined, value);

/** The union members the given value can still be, judged by its discriminators and never by which has fewer errors. */
function alternatives(node: JsonNode | undefined, value: unknown): JsonNode[] {
  const members = node?.anyOf ?? node?.oneOf;
  if (!members) return node ? [node] : [];
  const all = members.flatMap(member => alternatives(member, value));
  const open = all.filter(member => member.type !== 'null' && Object.entries(member.properties ?? {}).every(([key, field]) =>
    !('const' in field) || !isRecord(value) || value[key] === undefined || value[key] === field.const));
  return open.length ? open : all;
}

function childOf(node: JsonNode | undefined, key: string | number, value: unknown): JsonNode | undefined {
  const found = alternatives(node, value).flatMap(member => {
    const child = member.properties && Object.hasOwn(member.properties, key) ? member.properties[key]
      : Array.isArray(member.items) ? member.items[Number(key)] : member.items ?? member.additionalProperties;
    return isRecord(child) ? [child as JsonNode] : [];
  });
  return found.length > 1 ? {anyOf:found} : found[0];
}

function shapeOf(node: JsonNode | undefined, depth: number): string {
  if (!node) return 'any';
  if ('const' in node) return JSON.stringify(node.const);
  if (node.enum) return node.enum.map(value => JSON.stringify(value)).join(' | ');
  const members = node.anyOf ?? node.oneOf;
  if (members) return [...new Set(members.map(member => shapeOf(member, depth)))].join(' | ');
  if (Array.isArray(node.items)) return '[' + node.items.map(item => shapeOf(item, depth)).join(', ') + ']';
  if (node.type === 'array') return '[' + shapeOf(node.items as JsonNode | undefined, depth) + ', …]';
  if (node.type === 'object') {
    const fields = Object.entries(node.properties ?? {});
    if (!fields.length) return '{…}';
    return '{' + fields.map(([key, field]) => key + (node.required?.includes(key) ? '' : '?') + (depth > 0 ? ': ' + shapeOf(field, depth - 1) : '')).join(', ') + '}';
  }
  if (node.type === 'string' && node.pattern) return 'string matching ' + node.pattern;
  return Array.isArray(node.type) ? node.type.join(' | ') : node.type ?? 'any';
}
/** The accepted form in one line, with less detail the wider it is. */
export const inputShape = (node: JsonNode | undefined) => [2, 1, 0].map(depth => shapeOf(node, depth)).find(text => text.length <= 400) ?? shapeOf(node, 0);

/** The smallest value that fits. Placeholders stand where only the caller knows the content. */
function exampleOf(node: JsonNode | undefined): unknown {
  if (!node) return '…';
  if ('const' in node) return node.const;
  if (node.enum) return node.enum[0];
  const members = node.anyOf ?? node.oneOf;
  if (members) return exampleOf(members[0]);
  if (Array.isArray(node.items)) return node.items.map(exampleOf);
  if (node.type === 'array') return [exampleOf(node.items as JsonNode | undefined)];
  if (node.type === 'object') return Object.fromEntries((node.required ?? []).map(key => [key, exampleOf(node.properties?.[key])]));
  if (node.type === 'number' || node.type === 'integer') return node.minimum ?? 1;
  if (node.type === 'boolean') return true;
  return /a-f0-9|0-9a-f/.test(node.pattern ?? '') ? '<sha256>' : /^\^s(?:\\d|\[0-9\])/.test(node.pattern ?? '') ? 's0010' : '…';
}

/** A union failure becomes the failure of the one member that can apply, or stays a choice. */
function settledIssues(issue: z.ZodIssue): z.ZodIssue[] {
  if (issue.code !== 'invalid_union') return [issue];
  const possible = issue.unionErrors.filter(error => !error.issues.some(found =>
    found.code === 'invalid_type' && found.path.length === issue.path.length ||
    found.code === 'invalid_literal' && found.path.length === issue.path.length + 1 && found.received !== undefined));
  return possible.length === 1 ? possible[0].issues.flatMap(settledIssues) : [issue];
}

/** The problem at one place, and the schema's own note on it. */
function describeIssue(issue: z.ZodIssue, args: unknown, schema: JsonNode): [text: string, note?: string] {
  let node: JsonNode | undefined = schema, hint: string | undefined, optional = false;
  issue.path.forEach((key, depth) => {
    optional = !alternatives(node, at(args, issue.path.slice(0, depth))).some(member => member.required?.includes(String(key)));
    node = childOf(node, key, at(args, issue.path.slice(0, depth)));
    hint = node?.description ?? hint;
  });
  const value = at(args, issue.path), root = !issue.path.length;
  const sentences = hint?.match(/[^.]+(?:\.(?!\s|$)[^.]*)*(?:\.|$)\s*/g) ?? [];
  let note = '';
  for (const sentence of sentences) { if (note && note.length + sentence.length > 240) break; note += sentence; }
  note = note.trim().replace(/(?<![.!?])$/, '.').replace(/^\.$/, '');
  if (issue.code === 'unrecognized_keys') {
    const open = alternatives(node, value), accepted = [...new Set(open.flatMap(member => Object.keys(member.properties ?? {})))];
    const fixed = (member: JsonNode) => Object.entries(member.properties ?? {}).find(([, field]) => 'const' in field);
    const chosen = open.length === 1 && (node?.anyOf ?? node?.oneOf) ? fixed(open[0]) : undefined;
    const owners = issue.keys.flatMap(key => {
      const names = (node?.anyOf ?? node?.oneOf ?? []).filter(member => member.properties?.[key]).flatMap(member => {
        const field = fixed(member);
        return field ? [field[0] + ' ' + JSON.stringify(field[1].const)] : [];
      });
      return names.length ? [key + ' belongs to ' + names.join(', ')] : [];
    });
    const address = accepted.find(key => ADDRESS_KEYS.includes(key) && at(value, [key]) === undefined);
    const misnamed = root && address ? issue.keys.filter(key => ADDRESS_KEYS.includes(key)) : [];
    const near = issue.keys.filter(key => !misnamed.includes(key)).flatMap(key => {
      const close = accepted.find(name => Math.min(name.length, key.length) > 3 && (name.startsWith(key) || key.startsWith(name)));
      return close ? [`${key} is close to ${close}`] : [];
    });
    return [`unknown ${root ? 'argument' : 'key'}(s): ${issue.keys.join(', ')}. ` +
      (chosen ? `Accepted keys for ${chosen[0]} ${JSON.stringify(chosen[1].const)}: ` : root ? 'This tool accepts: ' : 'Accepted keys: ') + accepted.join(', ') + '.' +
      (owners.length ? ' ' + owners.join('. ') + '.' : '') +
      (misnamed.length ? ` Use ${address} instead of ${misnamed.join(', ')}.` : '') + (near.length ? ' ' + near.join('. ') + '.' : '') +
      (root ? ' An ignored argument would look applied, so the call is refused.' : ''), root ? undefined : note];
  }
  if (issue.code === 'custom') return [issue.message];
  // A message the schema's author wrote says more than the type does. Zod's own may repeat the rejected value.
  const own = issue.message !== z.defaultErrorMap(issue, {data:value, defaultError:''}).message ? issue.message.replace(/\.$/, '') + '. ' : '';
  const compound = alternatives(node, undefined).some(member => member.properties || member.type === 'array');
  const example = compound && !note.includes('{') && Object.keys(exampleOf(node) as object).length ? ' Example: ' + JSON.stringify(exampleOf(node)) : '';
  if (issue.code === 'invalid_type') {
    if (issue.received === 'undefined') return [(own || 'Required. ') + 'Expected ' + inputShape(node) + '.' + example, note];
    return [own + `expected ${issue.expected}, received ${kindOf(value)}.` + (compound ? ' Expected form: ' + inputShape(node) + '.' : '') +
      (value === null ? typeof issue.path.at(-1) === 'number' ? ' Remove the null entry or send a complete one.' : ' null does not clear it. Send the value it should hold.' + (optional ? ' Leave it out when nothing is saved there.' : '') : '') + example, note];
  }
  if (issue.code === 'invalid_enum_value' || issue.code === 'invalid_literal' || issue.code === 'invalid_union_discriminator') {
    const options = issue.code === 'invalid_literal' ? [issue.expected] : issue.options;
    return [(own || (value === undefined ? 'Required. ' : 'not an accepted value. ')) + 'Expected ' + options.map(option => JSON.stringify(option)).join(' | ') + '.', note];
  }
  if (issue.code === 'invalid_union') return [(own || (value === undefined ? 'Required. ' : 'matches no accepted form. ')) + 'Expected ' + inputShape({anyOf:alternatives(node, value)}) + '.', note];
  return [issue.message.replace(/\.$/, '') + '. Expected ' + inputShape(node) + '.' + (issue.code === 'too_small' ? example : ''), note];
}

/** What was refused, where, and what fits there. Rejected values stay out of the text. */
export function inputErrorText(error: Pick<z.ZodError, 'issues'>, args: unknown, publishedSchema: unknown): string {
  const rows = new Map<string, {text: string; note?: string; paths: string[]}>(), told = new Set<string>();
  for (const issue of error.issues.flatMap(settledIssues)) {
    const [text, note] = describeIssue(issue, args, publishedSchema as JsonNode);
    const key = issue.path.map(part => typeof part === 'number' ? '#' : part).join('.') + '\0' + text;
    const row = rows.get(key) ?? {text, note, paths:[]};
    row.paths.push(issue.path.join('.') || '(root)');
    rows.set(key, row);
  }
  let message = 'Invalid arguments — ', hidden = 0;
  for (const {text, note, paths} of rows.values()) {
    const line = (hidden || message.endsWith('— ') ? '' : '\n') + paths.slice(0, 6).join(', ') + (paths.length > 6 ? ` and ${paths.length - 6} more` : '') + ': ' + text +
      (note && !told.has(note) ? ' ' + note : '');
    if (hidden || message.length + line.length > INPUT_ERROR_LIMIT - 80) { hidden += paths.length; continue; }
    message += line;
    if (note) told.add(note);
  }
  return message + (hidden ? `\n${hidden} more problem(s) not shown. Fix these first and send the call again.` : '');
}

function parsedInput<T extends z.ZodTypeAny>(schema: T, args: unknown, strict: boolean): z.output<T> {
  const parsed = schema.safeParse(args), known = strict ? schemaTopLevelKeys(schema) : undefined;
  const issues = parsed.success ? [] : [...parsed.error.issues];
  const unknown = known && isRecord(args) ? Object.keys(args).filter(key => !known.has(key)) : [];
  if (unknown.length && !issues.some(issue => issue.code === 'unrecognized_keys' && !issue.path.length))
    issues.push({code:'unrecognized_keys', keys:unknown, path:[], message:'Unrecognized arguments'});
  if (issues.length) throw new InputError(inputErrorText({issues}, args, zodToJsonSchema(schema, {$refStrategy:'none'})));
  return (parsed as z.SafeParseSuccess<z.output<T>>).data;
}

/** Parse a tool's arguments where they enter. Only this and parseStrictArgs may call a failure an input error. */
export const parseInput = <T extends z.ZodTypeAny>(schema: T, raw: unknown): z.output<T> => parsedInput(schema, raw, false);

/**
 * parseInput that also refuses top-level arguments the schema does not name. Zod strips them silently,
 * and a model that sends another API's filter would then believe it was applied.
 */
export const parseStrictArgs = <T extends z.ZodTypeAny>(schema: T, args: unknown): z.output<T> => parsedInput(schema, args, true);

function assertNumericBounds(node: unknown, path: string): void {
  if (!node || typeof node !== 'object') return;
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if ((key === 'exclusiveMinimum' || key === 'exclusiveMaximum') && typeof value !== 'number') {
      throw new Error(`${path}.${key} must be a number for JSON Schema 2020-12 compatibility`);
    }
    assertNumericBounds(value, `${path}.${key}`);
  }
}

/** Supported zod-to-json-schema@3.25.2 conversion producing 2020-12 tuple prefixItems, numeric bounds and no $ref indirection. */
export function toMcpJsonSchema(schema: z.ZodTypeAny, name = 'schema'): Tool['inputSchema'] {
  const { $schema: _ignored, ...compiled } = zodToJsonSchema(schema, {
    target: 'jsonSchema7',
    $refStrategy: 'none',
    postProcess(node) {
      if (node && 'items' in node && Array.isArray(node.items)) {
        const { items, ...array } = node;
        return { ...array, prefixItems: items };
      }
      return node;
    },
  }) as Tool['inputSchema'] & { $schema?: unknown };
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
