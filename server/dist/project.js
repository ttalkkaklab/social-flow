import { existsSync, readFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const loadFromHere = nodeModule.createRequire(import.meta.url);
const helper = resolve(dirname(fileURLToPath(import.meta.url)), '../../skills/_shared/project-settings.js');
/** CLI and MCP use the same validation, locking and file operations. */
export function manageProject(args) {
    const project = loadFromHere(helper);
    return project.manageProject(args);
}
/** Absolute paths anywhere in a request, in the spelling their project saved. Everything else stays as it is. */
export function savedPaths(value) {
    if (Array.isArray(value))
        return value.map(savedPaths);
    if (value && typeof value === 'object')
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, savedPaths(item)]));
    return typeof value === 'string' ? loadFromHere(helper).savedSpelling(value) : value;
}
/** Resolve the work's own directory before writing a storyboard or starting production. */
export function requireReadyProject(target, options) {
    const project = loadFromHere(helper);
    return project.requireReadyProject(resolve(target), undefined, options);
}
/** The new-board handoff (FORMAT, PRODUCTION, LANGUAGES) from an episode's saved snapshot, or undefined when it has none. */
export function episodeHandoff(episode) {
    const file = join(episode, '.work/model-settings.json');
    if (!existsSync(file))
        return undefined;
    const project = loadFromHere(helper);
    try {
        return project.handoff({ ...JSON.parse(readFileSync(file, 'utf8')), file });
    }
    catch {
        return undefined;
    }
}
/** The channel's saved music direction and music model, read from the workspace the board lives in. */
export function projectMusic(boardDir) {
    let root = boardDir;
    while (!existsSync(join(root, '.social-flow/models.json')) && dirname(root) !== root)
        root = dirname(root);
    try {
        const config = manageProject({ action: 'status', workspace: root }).config;
        return { saved: !!config, direction: config?.production?.musicDirection ?? [], model: config?.models?.music };
    }
    catch {
        return { saved: false, direction: [] };
    }
}
