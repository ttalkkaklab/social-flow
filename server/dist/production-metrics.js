import { realpathSync, statSync } from 'node:fs';
import { resolve, isAbsolute } from 'node:path';
// Count completed MCP calls. No prompts, output bodies, request IDs or account data survive the call.
const tracked = new Set(['flow_prepare', 'flow_session', 'production_workflow', 'scene_camera_review',
    'storyboard_apply', 'storyboard_read', 'prompt_read', 'prompt_write', 'video_plan', 'video_status',
    'video_generate', 'location_manage', 'character_proportion', 'image_plan', 'image_status', 'image_generate']);
const actions = new Set(('prepare record readiness inspect status begin complete review_shot review_cuts ' +
    'animatic check_gate sheets preflight diff sync voice character draft batch generate observe download select_take').split(' '));
const episodes = new Map();
const startedAt = new Date().toISOString();
const watches = ['./bundle.js', '../../skills/storyboard/references/location-assets.js',
    '../../skills/storyboard/references/scene-direction.js', '../../skills/generate-cut-videos/references/flow-live.mjs',
    '../../skills/generate-cut-videos/references/flow-voice.mjs'];
function stamp() {
    return watches.map(file => {
        try {
            const s = statSync(new URL(file, import.meta.url));
            return [s.ino, s.size, s.mtimeMs].join('/');
        }
        catch {
            return '-';
        }
    }).join('|');
}
const loaded = stamp();
function episodeKey(episode) {
    try {
        return realpathSync.native(episode);
    }
    catch {
        return resolve(episode);
    }
}
export function productionMetrics(episode) {
    const stages = [...episodes.get(episodeKey(episode)) ?? []].map(([stage, row]) => ({ stage, ...row }));
    return { startedAt, restartRequired: stamp() !== loaded, stages: stages.sort((a, b) => b.ms - a.ms) };
}
export async function measureProductionCall(name, args, run) {
    const { episode, action } = args;
    if (!tracked.has(name) || typeof episode !== 'string' || !isAbsolute(episode) ||
        (name === 'flow_session' && action === 'checkpoint'))
        return run();
    const key = episodeKey(episode);
    const stage = typeof action === 'string' && actions.has(action) ? name + '.' + action : name;
    const start = performance.now();
    let result;
    try {
        result = await run();
        return result;
    }
    finally {
        const rows = episodes.get(key) ?? new Map();
        episodes.delete(key);
        episodes.set(key, rows);
        if (episodes.size > 16)
            episodes.delete(episodes.keys().next().value);
        const row = rows.get(stage) ?? { calls: 0, errors: 0, ms: 0, textBytes: 0 };
        row.calls++;
        if (!result || result.isError)
            row.errors++;
        row.ms += Math.round(performance.now() - start);
        for (const block of result?.content ?? [])
            if (block.type === 'text')
                row.textBytes += Buffer.byteLength(block.text);
        rows.set(stage, row);
    }
}
