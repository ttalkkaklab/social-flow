import { zodToJsonSchema } from 'zod-to-json-schema';
/** Extract top-level object keys from a Zod schema (unwrapping ZodEffects). */
export function schemaTopLevelKeys(schema) {
    let current = schema;
    for (let i = 0; i < 4; i++) {
        const def = current._def;
        if (!def)
            return undefined;
        if (def.typeName === 'ZodObject' && typeof def.shape === 'function') {
            return new Set(Object.keys(def.shape()));
        }
        current = def.schema ?? def.innerType;
        if (!current)
            return undefined;
    }
    return undefined;
}
/** Strict top-level argument parser matching handlers.ts parseArgs semantics. */
export function parseStrictArgs(schema, args) {
    const parsed = schema.safeParse(args);
    if (!parsed.success) {
        const issues = parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
        throw new Error(`Invalid arguments — ${issues}`);
    }
    const known = schemaTopLevelKeys(schema);
    if (known && args && typeof args === 'object' && !Array.isArray(args)) {
        const unknown = Object.keys(args).filter((k) => !known.has(k));
        if (unknown.length > 0) {
            throw new Error(`Invalid arguments — unknown argument(s): ${unknown.join(', ')}. ` +
                `This tool accepts: ${[...known].join(', ')}. ` +
                'Proceeding while ignoring an argument would make you believe a filter was applied when it was not, so the call is rejected.');
        }
    }
    return parsed.data;
}
function assertNumericBounds(node, path) {
    if (!node || typeof node !== 'object')
        return;
    for (const [key, value] of Object.entries(node)) {
        if ((key === 'exclusiveMinimum' || key === 'exclusiveMaximum') && typeof value !== 'number') {
            throw new Error(`${path}.${key} must be a number for JSON Schema 2020-12 compatibility`);
        }
        assertNumericBounds(value, `${path}.${key}`);
    }
}
/** Supported zod-to-json-schema@3.25.2 conversion producing numeric bounds and no $ref indirection. */
export function toMcpJsonSchema(schema, name = 'schema') {
    const compiled = zodToJsonSchema(schema, { target: 'jsonSchema7', $refStrategy: 'none' });
    assertNumericBounds(compiled, name);
    return compiled;
}
export function defineTool(spec) {
    const inputSchema = spec.publishedSchema ?? toMcpJsonSchema(spec.runtimeSchema, spec.name);
    assertNumericBounds(inputSchema, spec.name);
    if (spec.publishedSchema) {
        const pubKeys = new Set(Object.keys((spec.publishedSchema.properties ?? {})));
        const runKeys = schemaTopLevelKeys(spec.runtimeSchema);
        if (runKeys) {
            const missingInRuntime = [...pubKeys].filter((k) => !runKeys.has(k));
            const missingInPublished = [...runKeys].filter((k) => !pubKeys.has(k));
            if (missingInRuntime.length || missingInPublished.length) {
                throw new Error(`Schema key mismatch for "${spec.name}": published-only=[${missingInRuntime.join(',')}], runtime-only=[${missingInPublished.join(',')}]`);
            }
        }
    }
    const tool = {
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
        handler: async (args) => spec.run(parseStrictArgs(spec.runtimeSchema, args)),
    };
}
