import { existsSync, readFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const loadFromHere = nodeModule.createRequire(import.meta.url);
const helper = resolve(dirname(fileURLToPath(import.meta.url)), '../../skills/_shared/project-settings.js');

/** CLI and MCP use the same validation, locking and file operations. */
export function manageProject(args: unknown): Record<string, unknown> {
  const project = loadFromHere(helper) as { manageProject(input: unknown): Record<string, unknown> };
  return project.manageProject(args);
}

/** Absolute paths anywhere in a request, in the spelling their project saved. Everything else stays as it is. */
export function savedPaths<T>(value: T): T {
  if (Array.isArray(value)) return value.map(savedPaths) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, savedPaths(item)])) as T;
  return typeof value === 'string' ? (loadFromHere(helper) as { savedSpelling(file: string): string }).savedSpelling(value) as T : value;
}

type ReadyProject = { config?: {models?: {video?: {engine:string; model?:string; operation?:string; resolution?:string; host?:string}}}; workspace: string; paths: { episodes: string } };

/** Resolve the work's own directory before writing a storyboard or starting production. */
export function requireReadyProject(target: string, options?: { allowVideoSnapshot: boolean }): ReadyProject {
  const project = loadFromHere(helper) as { requireReadyProject(path: string, output?: string, options?: { allowVideoSnapshot: boolean }): ReadyProject };
  return project.requireReadyProject(resolve(target), undefined, options);
}

type Handoff = { FORMAT?: string; PRODUCTION?: Record<string, unknown>; LANGUAGES?: { speech?: string }; hookFactors?: string[]; sns?: Record<string, { enabled?: boolean }> };
/** The new-board handoff (FORMAT, PRODUCTION, LANGUAGES) from an episode's saved snapshot, or undefined when it has none. */
export function episodeHandoff(episode: string): Handoff | undefined {
  const file = join(episode, '.work/model-settings.json');
  if (!existsSync(file)) return undefined;
  const project = loadFromHere(helper) as { handoff(snapshot: unknown): Handoff };
  try { return project.handoff({ ...JSON.parse(readFileSync(file, 'utf8')), file }); } catch { return undefined; }
}

/** The channel's saved music direction and music model, read from the workspace the board lives in. */
export function projectMusic(boardDir: string): { saved: boolean; direction: string[]; model?: unknown } {
  let root = boardDir;
  while (!existsSync(join(root, '.social-flow/models.json')) && dirname(root) !== root) root = dirname(root);
  try {
    const config = manageProject({ action: 'status', workspace: root }).config as { production?: { musicDirection?: string[] }; models?: { music?: unknown } } | undefined;
    return { saved: !!config, direction: config?.production?.musicDirection ?? [], model: config?.models?.music };
  } catch { return { saved: false, direction: [] }; }
}
