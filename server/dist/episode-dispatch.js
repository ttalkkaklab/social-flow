import { AsyncLocalStorage } from 'node:async_hooks';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { canonicalPath } from './routing-files.js';
// A tool argument cannot grant dispatch. Only the route which verified the plan runs in this context.
const dispatch = new AsyncLocalStorage();
export function managedDispatch(kind, send) {
    return dispatch.run(kind, send);
}
function* localPaths(value, key = '') {
    if (typeof value === 'string' && /paths?$/i.test(key) && value && !/^[a-z]+:/i.test(value))
        yield value;
    else if (Array.isArray(value))
        for (const item of value)
            yield* localPaths(item, key);
    else if (value && typeof value === 'object')
        for (const [k, item] of Object.entries(value))
            yield* localPaths(item, k);
}
/** Called only before a new submission. Existing receipts use the original recovery contract. */
export function requireEpisodeDispatch(kind, output, args) {
    if (dispatch.getStore() === kind)
        return;
    const visited = new Set();
    for (const file of [output, ...localPaths(args)]) {
        let dir = canonicalPath(path.resolve(file));
        while (!visited.has(dir)) {
            visited.add(dir);
            // Working copies beside episodes have no board of their own. The parent
            // episode must authorize a new take before it reaches a raw adapter.
            if (kind === 'video' && path.basename(dir) === 'production-units' && path.basename(path.dirname(path.dirname(dir))) === 'data' &&
                existsSync(path.join(dir, '../episodes')))
                throw Error('asset_route_required: submit production-unit shots through the reviewed source episode.');
            if (existsSync(path.join(dir, 'storyboard/scenes.js')) ||
                (path.basename(path.dirname(dir)) === 'assets' && ['props', 'locations'].includes(path.basename(dir))))
                throw Error('asset_route_required: use shot_image or image_plan for an asset sheet and video_plan for episode videos.');
            dir = path.dirname(dir);
        }
    }
}
