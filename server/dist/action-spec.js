import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { z } from 'zod';
// Names are board vocabulary. Only grammar entries may introduce predicates.
const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/);
const label = z.string().regex(/^[A-Za-z][A-Za-z'-]*( [A-Za-z][A-Za-z'-]*){0,3}$/);
const revision = z.string().regex(/^[a-f0-9]{64}$/);
const words = {
    limb: ['hand', 'forearm', 'elbow', 'knee', 'foot'], side: ['left', 'right', 'both'],
    grip: ['left hand', 'right hand', 'both hands'], exit: ['left', 'right', 'upward', 'downward'],
    reach: ['extended', 'close'], pivot: ['inward', 'outward', 'none'], recovery: ['retract', 'land', 'continue'],
    gap: ['closing', 'steady', 'opening'], phase: ['rising', 'apex', 'descending', 'landing'],
    medium: ['light', 'water', 'fire', 'air'], spread: ['ray', 'area', 'projectile'],
    load: ['heavy', 'light', 'restrained'], role: ['active', 'waiting', 'down', 'offscreen', 'supporting'],
    traction: ['gripping', 'drifting', 'regaining'], flight: ['released', 'in flight'],
};
const profiles = {
    unarmed: ['limb', 'side', 'support', 'recovery'], sword: ['prop', 'grip', 'exit'], polearm: ['prop', 'grip', 'reach', 'tip'],
    kick: ['side', 'support', 'pivot', 'recovery'], dodge_counter: ['threat', 'clearance', 'reply'],
    rush_chase: ['destination', 'gap'], aerial: ['phase', 'support', 'recovery'], magic: ['source', 'medium', 'spread'],
    giant: ['comparator', 'load'], group: ['roster'], projectile: ['launcher', 'object', 'flight'], vehicle: ['vehicle', 'road', 'traction']
};
const profileNames = Object.keys(profiles);
const actions = {
    extract: 'pulls free', swing: 'swings', thrust: 'thrusts', kick: 'kicks', punch: 'punches', advance: 'advances', evade: 'sidesteps',
    leap: 'leaps', land: 'lands', cast: 'casts', release: 'releases', drive: 'drives', hold: 'holds position',
    turn: 'turns', fall: 'falls', brace: 'braces', carry: 'carries', slide: 'slides', descend: 'descends', raise: 'raises'
};
const outcomes = { miss: 'clears', block: 'stops against', deflect: 'glances off', contact: 'strikes', sustain: 'stays against',
    release: 'leaves', land: 'lands on', travel: 'reaches', hold: 'stays beside', hidden: 'disappears behind' };
const sounds = { air: 'Air whistles past', stone: 'Stone cracks', metal: 'Metal rings', cloth: 'Fabric rustles', step: 'A footstep sounds', wood: 'Wood snaps', breath: 'A breath catches' };
const response = { recoil: 'recoils', brace: 'braces', duck: 'ducks', step: 'steps back', turn: 'turns aside', hold: 'holds still', stagger: 'staggers', fall: 'falls' };
const state = { lodged: 'remains lodged', free: 'comes free', down: 'stays down', standing: 'stands upright', raised: 'stays raised', lowered: 'stays lowered', held: 'remains held', released: 'is released', airborne: 'is airborne', grounded: 'is grounded', descending: 'continues downward' };
const keys = (v) => Object.keys(v);
const delta = z.object({ entity: id, property: z.enum(['pose', 'custody', 'support', 'location']), before: id, after: id, observed: z.boolean().optional(), gapReason: z.string().trim().min(1).max(160).optional() }).strict();
const effect = z.object({ id, shot: id, moment: id, target: id.optional(), outcome: z.enum(keys(outcomes)).optional(),
    witness: id.optional(), response: z.enum(keys(response)).optional(), sound: z.enum(keys(sounds)).optional(),
    deltas: z.array(delta).max(8).optional() }).strict();
const motion = z.object({ id, shot: id, moment: id, actor: id.optional(), prop: id.optional(), cause: id.optional(),
    kind: z.enum(['directed', 'collision', 'solo', 'sustained', 'noncontact', 'ensemble', 'stillness']).optional(),
    profiles: z.array(z.enum(profileNames)).max(12).optional(),
    verb: z.enum(keys(actions)).optional(), path: z.enum(['left', 'right', 'forward', 'backward', 'upward', 'downward', 'in a rising arc', 'in a downward arc', 'in place']).optional(),
    rhythm: z.enum(['load', 'drive', 'brake', 'carry', 'hold']).optional(),
    attributes: z.record(id, id.or(z.string().max(32))).optional(),
    roster: z.array(z.object({ entity: id, role: z.enum(words.role) }).strict()).max(24).optional(),
    effects: z.array(effect).max(16).optional()
}).strict();
export const actionSpecSchema = z.object({
    version: z.literal(1), source: z.string().trim().min(1).max(480).optional(),
    entities: z.record(id, label), motions: z.array(motion).min(1).max(256),
    locks: z.array(z.object({ path: z.string().min(1).max(160), value: z.string().max(120), evidence: z.string().trim().min(1).max(240) }).strict()).max(128).optional(),
    reset: z.object({ keys: z.array(z.string().regex(/^[a-zA-Z0-9_-]+[.](pose|custody|location|support)$/)).min(1).max(64),
        evidence: z.string().trim().min(1).max(240) }).strict().optional(),
    texture: z.enum(['natural', 'muted', 'crisp']).optional()
}).strict();
const editValue = z.union([z.string().max(480), motion.shape.profiles.unwrap(), motion.shape.roster.unwrap(), motion.shape.effects.unwrap()]).nullable();
export const actionResolveSchema = z.object({ path: z.string().min(1), sceneNo: z.number().int().positive(), expectedSha256: revision,
    draft: actionSpecSchema.optional(), route: z.enum(['gateway_h3', 'google_flow', 'higgsfield_wan3_0', 'other']).optional(),
    previousDigest: revision.optional(), edits: z.array(z.object({ path: z.string().max(160), before: editValue, value: editValue }).strict()).min(1).max(64).optional()
}).strict();
export function actionDigest(value) {
    return createHash('sha256').update(JSON.stringify(value, (key, v) => key === 'profiles' && Array.isArray(v) ? [...v].sort() : v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v) ?? 'null').digest('hex');
}
export function actionSlice(scene, shot, board) {
    const spec = scene?.actionSpec;
    if (!spec)
        return;
    const motions = spec.motions.flatMap(m => {
        const effects = m.effects?.filter(e => e.shot === shot);
        if (m.shot === shot)
            return [{ ...m, effects }];
        if (effects?.length)
            return [{ id: m.id, actor: m.actor, prop: m.prop, effects }];
        return [];
    });
    if (!motions.length)
        return;
    if (!board)
        return actionDigest(motions);
    const prior = priorState(board, scene.no);
    for (const key of spec.reset?.keys ?? [])
        prior.delete(key);
    const used = new Set();
    for (const m of spec.motions) {
        if (m.shot !== shot && !m.effects?.some(e => e.shot === shot))
            continue;
        for (const name of [m.actor, m.prop, ...Object.values(m.attributes ?? {}), ...m.roster?.map(r => r.entity) ?? []])
            if (name)
                used.add(name);
        for (const e of m.effects ?? [])
            if (e.shot === shot) {
                for (const name of [e.target, e.witness, ...e.deltas?.flatMap(d => [d.entity, d.before, d.after]) ?? []])
                    if (name)
                        used.add(name);
            }
    }
    // Only effects earlier in playback are predecessors. A later binding of the same swing cannot stale its opening.
    for (const c of board.SCENES ?? []) {
        if (c.scene !== scene.no)
            continue;
        if (c.id === shot)
            break;
        for (const moment of c.moments ?? [])
            for (const m of spec.motions)
                for (const e of m.effects ?? []) {
                    if (e.shot !== c.id || e.moment !== moment.id)
                        continue;
                    for (const d of e.deltas ?? [])
                        prior.set(d.entity + '.' + d.property, { value: d.after, origin: m.id + '.' + e.id, observed: d.observed !== false });
                }
    }
    const inherited = Object.fromEntries([...prior].filter(([k]) => used.has(k.split('.')[0])));
    const names = Object.fromEntries(Object.entries(spec.entities).filter(([k]) => used.has(k)));
    return actionDigest([spec.version, spec.texture, names, inherited, motions]);
}
function fail(message) { throw Error('action_spec_conflict: ' + message); }
function editLeaf(spec, path) {
    if (path === 'source')
        return { row: spec, key: 'source' };
    const [owner, group, key, field, ...rest] = path.split('.');
    const m = spec.motions.find(row => row.id === owner);
    if (!m)
        fail(path);
    if (group === 'effects' && field === 'deltas' && rest.length === 2 && ['entity', 'property', 'before', 'after'].includes(rest[1]) && /^(0|[1-7])$/.test(rest[0])) {
        const delta = m.effects?.find(e => e.id === key)?.deltas?.[Number(rest[0])];
        if (delta)
            return { row: delta, key: rest[1] };
    }
    if (rest.length)
        fail(path);
    if (group === 'attributes' && key && !['prop', 'roster'].includes(key) && !field && Object.values(profiles).some(list => list.includes(key)))
        return { row: m.attributes ??= {}, key };
    if (group === 'effects' && field && ['target', 'outcome', 'witness', 'response', 'sound'].includes(field)) {
        const e = m.effects?.find(row => row.id === key);
        if (e)
            return { row: e, key: field };
    }
    if (!key && ['actor', 'prop', 'kind', 'verb', 'path', 'rhythm', 'cause', 'profiles', 'roster', 'effects'].includes(group))
        return { row: m, key: group };
    return fail(path);
}
export function resolveAction(board, sha, input) {
    if (sha !== input.expectedSha256)
        throw Error('head_moved: reread storyboard');
    const scene = board.STRUCTURE?.scenes.find(s => s.no === input.sceneNo);
    if (!scene)
        fail('unknown scene');
    const raw = input.draft ?? scene.actionSpec;
    if (!raw)
        return { status: 'needs_input', earliestStage: 'S0', profiles, words, choices: { verb: keys(actions), outcome: keys(outcomes) }, scene: scene.event,
            shots: board.SCENES?.filter(c => c.scene === scene.no).map(c => ({ id: c.id, moments: c.moments })) };
    const spec = actionSpecSchema.parse(raw);
    if (input.previousDigest && input.previousDigest !== actionDigest(spec))
        fail('stale draft digest');
    if (input.edits) {
        if (input.previousDigest !== actionDigest(spec))
            fail('stale draft digest');
        const seen = new Set();
        for (const edit of input.edits) {
            const { row, key } = editLeaf(spec, edit.path);
            if (seen.has(edit.path) || actionDigest(row[key] ?? null) !== actionDigest(edit.before))
                fail('stale or duplicate edit ' + edit.path);
            seen.add(edit.path);
            if (edit.value === null)
                delete row[key];
            else
                row[key] = edit.value;
        }
    }
    const result = compileAction(board, scene, actionSpecSchema.parse(spec), priorState(board, scene.no));
    const active = result.unresolved.filter(slot => slot.stage === result.earliestStage);
    const route = input.route ?? 'other';
    if (route === 'google_flow')
        for (const shot of result.shots) {
            if (actionSlice({ ...scene, actionSpec: spec }, shot.id) && shot.moments.filter(m => m.pictureNeed === 'required').length > 4)
                result.warnings.push('action_story_images_capacity: ' + shot.id + ' needs more than four guide moments. Check the five-image limit including the opening.');
        }
    return { ...result, nextChoices: active, digest: actionDigest(result.draft), expectedSha256: sha, route, requirements: route === 'gateway_h3'
            ? 'Check ordered stills including cast against nine slots. No motion movie or event timestamps.'
            : route === 'google_flow' ? 'Inspect one shot with flow_prepare and flow_session diff. Use Ingredients and ordered storyImages with noPreviz for required guides. Keep native dialogue and registered voices.'
                : route === 'higgsfield_wan3_0' ? 'External handoff only. Attach a dedicated cuboid track and live-action shot and cast references. Verify receipt.' : 'Preview only. Check the selected adapter.',
        invalidates: input.edits?.map(e => ({ path: e.path, recheck: e.path.endsWith('.sound') ? ['prompt', 'plan'] : ['dependent states', 'visual basis', 'prompt', 'plan'] })) };
}
const beat = (shot, moment) => shot + '/' + moment;
const capital = (s) => s[0].toUpperCase() + s.slice(1);
function compileAction(board, scene, spec, tracks) {
    if (board.STORY?.shotVideoVersion !== 2)
        fail('requires shotVideoVersion 2');
    const cards = board.SCENES?.filter(c => c.scene === scene.no) ?? [];
    if (!cards.length || cards.length > 8 || cards.some(c => !c.id || !c.moments?.length || c.moments.length > 32))
        fail('use one to eight existing continuous shots with moments');
    const order = cards.flatMap(c => c.moments.map(m => beat(c.id, m.id)));
    if (new Set(order).size !== order.length || Object.keys(spec.entities).length > 128)
        fail('duplicate moment or too many entities');
    const aliases = Object.values(spec.entities).map(v => v.toLowerCase());
    if (new Set(aliases).size !== aliases.length)
        fail('use distinct entity names');
    const named = (key) => Object.hasOwn(spec.entities, key) ? spec.entities[key] : fail('unknown entity ' + key);
    const slots = [];
    const need = (stage, path, choices, reason) => slots.push({ stage, path, choices, reason });
    const source = [scene.event, scene.summary, scene.turn, ...cards.map(c => c.summary), ...scene.pictureBeats?.map(b => b.opening) ?? []].filter((v) => typeof v === "string" && !!v);
    if (spec.reset) {
        if (!scene.timeCue?.includes(spec.reset.evidence))
            fail('state reset requires an authored time cue');
        for (const key of spec.reset.keys)
            tracks.delete(key);
    }
    if (!spec.source)
        need('S0', 'source', source, 'Choose a literal source span from the scene or shot.');
    else if (!source.some(s => s?.includes(spec.source)))
        fail('source evidence changed');
    for (const lock of [...(scene.actionSpec?.locks ?? []), ...(spec.locks ?? [])]) {
        const { row, key } = editLeaf(spec, lock.path);
        if (row[key] !== lock.value || !source.some(s => s?.includes(lock.evidence)) || !spec.locks?.some(l => actionDigest(l) === actionDigest(lock)))
            fail('locked fact ' + lock.path);
    }
    const clauses = [];
    const ids = new Map(), names = Object.keys(spec.entities);
    for (const m of spec.motions) {
        if (ids.has(m.id))
            fail('duplicate motion ' + m.id);
        ids.set(m.id, order.indexOf(beat(m.shot, m.moment)));
    }
    const changes = new Map();
    const guides = new Set();
    const sound = new Map();
    for (const m of spec.motions) {
        const at = beat(m.shot, m.moment), index = order.indexOf(at);
        if (index < 0 || m.cause && (ids.get(m.cause) ?? Infinity) >= index)
            fail('invalid binding, duplicate or non-earlier cause ' + m.id);
        const ask = (stage, field, choices, why) => need(stage, m.id + '.' + field, choices, why);
        if (!m.actor)
            ask('S0', 'actor', names, 'Bind the performer.');
        else
            named(m.actor);
        if (!m.kind)
            ask('S1', 'kind', motion.shape.kind.unwrap().options, 'Choose the interaction.');
        if (!m.profiles)
            ask('S1', 'profiles', profileNames, 'Combine applicable profiles or choose [] for generic motion.');
        const legalOutcomes = keys(outcomes).filter(v => m.kind === 'stillness' ? v === 'hold' : m.kind !== 'noncontact' || !['contact', 'block', 'deflect', 'land', 'sustain'].includes(v));
        if (!m.verb)
            ask('S2', 'verb', m.kind === 'stillness' ? ['hold'] : m.profiles?.includes('kick') ? ['kick'] : keys(actions), 'Choose the visible action.');
        if (!m.path)
            ask('S2', 'path', m.kind === 'stillness' ? ['in place'] : motion.shape.path.unwrap().options, 'Choose the trajectory.');
        if (!m.rhythm)
            ask('S2', 'rhythm', m.kind === 'stillness' ? ['hold'] : motion.shape.rhythm.unwrap().options, 'Choose the local pace.');
        if (m.prop)
            named(m.prop);
        if (m.kind === 'noncontact' && m.effects?.some(e => e.outcome && ['contact', 'block', 'deflect', 'land', 'sustain'].includes(e.outcome)))
            fail('noncontact interaction ' + m.id);
        if (m.kind === 'stillness' && m.effects?.some(e => e.outcome && e.outcome !== 'hold'))
            fail('stillness cannot cause a new action');
        if (m.actor && spec.motions.some(n => n !== m && n.actor === m.actor && n.shot === m.shot && n.moment === m.moment))
            fail('one motion owner per actor at ' + at);
        const a = m.attributes ?? {}, selected = [...m.profiles ?? []];
        if (new Set(selected).size !== selected.length)
            fail('duplicate profile ' + m.id);
        selected.sort();
        const fields = new Set(selected.flatMap(p => profiles[p]));
        if (Object.keys(a).some(k => !fields.has(k) || k === 'prop' || k === 'roster'))
            fail('inapplicable attribute ' + m.id);
        const extras = [];
        for (const field of fields) {
            if (field === 'prop') {
                if (!m.prop)
                    ask('S2', 'prop', names, 'Bind the weapon.');
                continue;
            }
            if (field === 'roster') {
                if (!m.roster?.length)
                    ask('S2', 'roster', words.role, 'Account for every participant.');
                else {
                    if (new Set(m.roster.map(r => r.entity)).size !== m.roster.length || !m.roster.some(r => r.entity === m.actor && r.role === 'active'))
                        fail('invalid group roster');
                    for (const other of spec.motions.filter(n => beat(n.shot, n.moment) === at && n.actor)) {
                        if (!m.roster.some(r => r.entity === other.actor && r.role === 'active'))
                            fail('unlisted active group member ' + other.actor);
                    }
                    for (const r of m.roster) {
                        named(r.entity);
                        if (r.role === 'active' && !spec.motions.some(other => other.actor === r.entity && beat(other.shot, other.moment) === at))
                            fail('missing concurrent actor ' + r.entity);
                        if (r.role !== 'active')
                            extras.push(named(r.entity) + ' ' + ({ down: 'remains down', waiting: 'waits', supporting: 'supports the group', offscreen: 'stays out of view' }[r.role]));
                    }
                }
                continue;
            }
            const v = a[field];
            let options = Object.hasOwn(words, field) ? words[field] :
                field === 'reply' ? ['none', ...spec.motions.filter(n => n.cause === m.id && n.actor === m.actor && (ids.get(n.id) ?? -1) > index).map(n => n.id)] : field === 'support' ? [...names, 'airborne'] : names;
            if (field === 'support' && a.phase)
                options = a.phase === 'landing' ? names : ['airborne'];
            if (field === 'pivot' && a.support === 'airborne')
                options = ['none'];
            if (field === 'side' && selected.includes('kick') && a.support && a.support !== 'airborne')
                options = ['left', 'right'];
            if (field === 'object')
                options = options.filter(v => v !== a.launcher && (!m.prop || m.prop === v));
            if (!v) {
                ask('S2', 'attributes.' + field, options, 'Required for ' + selected.filter(p => profiles[p].includes(field)).join(', '));
                continue;
            }
            if (!options.includes(v))
                fail(m.id + '.' + field + ' must use ' + options.join(', '));
            if (field === 'reply') {
                if (v !== 'none' && !spec.motions.some(n => n.id === v && n.cause === m.id))
                    fail('counter must follow dodge');
                continue;
            }
            const noun = () => named(v);
            const phrase = {
                support: () => v === 'airborne' ? 'airborne' : 'supported by ' + noun(), limb: () => 'using the ' + v, side: () => 'on the ' + v + ' side',
                grip: () => 'with ' + v, exit: () => 'the blade exiting ' + v, reach: () => 'at ' + v + ' range', tip: () => 'the tip passing ' + noun(),
                pivot: () => v === 'none' ? 'without a pivot' : 'pivoting ' + v, recovery: () => ({ retract: 'retracting afterward', land: 'settling on landing', continue: 'carrying through' }[v]),
                threat: () => 'avoiding ' + noun(), clearance: () => 'leaving space by ' + noun(), destination: () => 'toward ' + noun(), gap: () => 'the distance ' + v,
                phase: () => v === 'apex' ? 'at the apex' : v, source: () => 'from ' + noun(), medium: () => 'with ' + v, spread: () => ({ area: 'spreading outward', ray: 'in a ray', projectile: 'in a concentrated bolt' }[v]),
                comparator: () => 'towering over ' + noun(), load: () => ({ heavy: 'with heavy momentum', light: 'lightly', restrained: 'with restrained force' }[v]),
                launcher: () => 'from ' + noun(), object: () => 'guiding ' + noun(), flight: () => v === 'released' ? 'at release' : 'in flight',
                vehicle: () => 'in ' + noun(), road: () => 'along ' + noun(), traction: () => v === 'regaining' ? 'regaining grip' : v === 'gripping' ? 'maintaining grip' : 'drifting'
            };
            extras.push(phrase[field]());
        }
        if (selected.includes('kick') && m.verb && m.verb !== 'kick' || selected.includes('kick') && a.side === 'both' && a.support !== 'airborne' ||
            selected.includes('projectile') && a.object && m.prop && m.prop !== a.object ||
            m.roster && !fields.has('roster') || a.launcher && a.launcher === a.object ||
            selected.includes('aerial') && a.phase && a.phase !== 'landing' && a.support && a.support !== 'airborne' ||
            a.support === 'airborne' && a.pivot && a.pivot !== 'none' || m.kind === 'stillness' && (m.verb && m.verb !== 'hold' || m.path && m.path !== 'in place' || m.rhythm && m.rhythm !== 'hold'))
            fail('incompatible posture or profile ' + m.id);
        if (m.actor && m.verb && m.path && m.rhythm) {
            const pace = { load: 'gradually', drive: 'rapidly', brake: 'slowing down', carry: 'smoothly', hold: 'steadily' }[m.rhythm];
            const text = [named(m.actor), actions[m.verb], m.prop ? named(m.prop) : '', m.path, pace].filter(Boolean).join(' ');
            clauses.push({ at, origin: m.id, field: 'visible', text: [text, ...extras].join(', ') });
        }
        if (!m.effects)
            ask('S3', 'effects', legalOutcomes, 'Declare effects or [] for an ongoing motion.');
        const seen = new Set();
        let last = index;
        for (const e of m.effects ?? []) {
            const where = beat(e.shot, e.moment), pos = order.indexOf(where), origin = m.id + '.effects.' + e.id;
            if (pos < last || seen.has(e.id))
                fail('effect binding or order ' + origin);
            last = pos;
            seen.add(e.id);
            if (!e.target)
                need('S3', origin + '.target', names, 'Name the affected subject or surface.');
            if (!e.outcome)
                need('S3', origin + '.outcome', legalOutcomes, 'Resolve this target separately.');
            if (!e.witness)
                need('S3', origin + '.witness', names, 'Choose the visible landmark.');
            if (!e.target || !e.outcome || !e.witness)
                continue;
            named(e.target);
            named(e.witness);
            if (e.outcome === 'hidden' && (e.response || e.deltas?.some(d => d.observed !== false && d.before !== d.after)))
                fail('unseen effect cannot declare a visible change ' + origin);
            const hit = ['block', 'contact', 'deflect', 'land'].includes(e.outcome);
            if (hit && ['noncontact', 'stillness'].includes(m.kind ?? '') || !hit && ['stone', 'metal', 'wood'].includes(e.sound ?? '') ||
                e.outcome === 'miss' && ['recoil', 'stagger'].includes(e.response ?? ''))
                fail('incompatible outcome ' + origin);
            if (hit || ['release', 'miss'].includes(e.outcome))
                guides.add(where);
            if (m.actor && e.sound)
                sound.set(e.shot, [...sound.get(e.shot) ?? [], sounds[e.sound] + ' as ' + named(m.prop ?? m.actor) + ' ' + outcomes[e.outcome] + ' ' + named(e.target) + '.']);
            if (m.actor)
                clauses.push({ at: where, origin, field: 'response', text: named(m.prop ?? m.actor) + ' ' + outcomes[e.outcome] + ' ' + named(e.target) + ' by ' + named(e.witness) + (e.response ? ' as ' + named(e.target) + ' ' + response[e.response] : '') });
            for (const d of e.deltas ?? []) {
                const subject = named(d.entity);
                const describe = (v) => d.property === 'pose' ? Object.hasOwn(state, v) ? state[v] : fail('unknown pose ' + v) : named(v);
                describe(d.before);
                const value = describe(d.after);
                if (d.observed === false && d.before !== d.after && !d.gapReason)
                    fail('supply an observation gap reason ' + origin);
                changes.set(where, [...changes.get(where) ?? [], { origin, delta: d }]);
                if (d.observed !== false)
                    clauses.push({ at: where, origin, field: 'consequence', text: subject + ' ' + (d.property === 'pose' ? value : ({ custody: 'is held by ', location: 'is at ', support: 'rests on ' }[d.property] + value)) });
            }
        }
    }
    const warnings = [];
    for (const at of order) {
        const current = spec.motions.filter(m => beat(m.shot, m.moment) === at);
        for (const m of current) {
            for (const member of m.roster ?? []) {
                const posture = tracks.get(member.entity + '.pose');
                if (posture?.value === 'down' && !['down', 'offscreen'].includes(member.role))
                    fail('down member must stay down ' + member.entity);
            }
            for (const entity of [m.actor, m.prop, m.attributes?.object, m.attributes?.launcher, m.attributes?.vehicle]) {
                if (!entity)
                    continue;
                const pose = tracks.get(entity + '.pose');
                const custody = tracks.get(entity + '.custody');
                if (pose?.value === 'lodged' && m.verb !== 'hold' &&
                    !(m.verb === 'extract' && m.effects?.some(e => e.deltas?.some(d => d.entity === entity && d.property === 'pose' && d.before === 'lodged' && d.after === 'free'))))
                    throw Error('action_state_conflict: ' + entity + ' still lodged at ' + at + ' after ' + pose.origin);
                if (pose?.value === 'down' && m.verb !== 'hold' && m.verb !== 'raise')
                    fail(entity + ' is still down at ' + at);
                if (m.actor && entity !== m.actor && custody && custody.value !== m.actor)
                    fail('wrong holder for ' + entity + ' at ' + at);
            }
        }
        const retained = cards.find(c => c.id === at.split('/')[0])?.moments?.find(m => m.id === at.split('/')[1]);
        if (retained && !clauses.some(c => c.at === at)) {
            const prose = [retained.visible, retained.actionCue?.response, retained.actionCue?.consequence].join(' ').toLowerCase();
            for (const [key, previous] of tracks) {
                const [entity, property] = key.split('.');
                const name = (spec.entities[entity] ?? entity).toLowerCase().replace(/^the /, '');
                if (property !== 'custody' && !['lodged', 'down'].includes(previous.value))
                    continue;
                const value = property === 'custody' ? 'held by ' + (spec.entities[previous.value] ?? previous.value).toLowerCase() : previous.value;
                const mention = new RegExp('\\b' + name + '\\b');
                const passive = new RegExp('^(?:the )?' + name + ' (?:is|remains|stays) ' + value + '$');
                if (prose.split(/[.!?]/).some(sentence => mention.test(sentence) && !passive.test(sentence.trim())))
                    fail('bind the opening state for ' + entity + ' at ' + at);
            }
        }
        const writes = new Map();
        for (const { origin, delta: d } of changes.get(at) ?? []) {
            const key = d.entity + '.' + d.property, prev = tracks.get(key);
            if (prev && prev.value !== d.before || writes.has(key))
                throw Error('action_state_conflict: ' + key + ' ' + (writes.get(key) ?? prev)?.origin + ' -> ' + origin);
            if (prev?.observed === false || d.observed === false)
                warnings.push('Unobserved ' + key + ' at ' + at);
            writes.set(key, { value: d.after, origin, observed: d.observed !== false });
        }
        if (writes.size > 8)
            fail('too many simultaneous state writes');
        for (const [k, v] of writes)
            tracks.set(k, v);
        if (tracks.size > 64)
            fail('too many state keys');
    }
    const shots = cards.map(card => ({ id: card.id, scene: scene.no, summary: card.summary, moments: card.moments.map(m => {
            const at = beat(card.id, m.id), parts = clauses.filter(c => c.at === at);
            if (!parts.length)
                return m;
            if (guides.has(at) && (m.pictureNeed !== 'required' && !(m === card.moments[0] && m.pictureNeed === 'opening') || m.referenceUse !== undefined && m.referenceUse !== 'composition'))
                need('S4', at, ['required composition'], 'Use a delivered framing reference.');
            const line = (field) => {
                const text = parts.filter(p => p.field === field).map(p => p.text).join(field === 'visible' ? ' as ' : ' and ');
                return text ? capital(text) + '.' : undefined;
            };
            const visible = line('visible') ?? line('response') ?? m.visible;
            const response = line('visible') ? line('response') : undefined, consequence = line('consequence');
            const { actionCue: _, ...rest } = m;
            return { ...rest, visible, ...(response || consequence ? { actionCue: { ...(response && { response }), ...(consequence && { consequence }) } } : {}) };
        }) }));
    for (const c of cards)
        if (spec.motions.some(m => m.shot === c.id || m.effects?.some(e => e.shot === c.id))) {
            if (!c.shot?.size || !c.shot.cameraWork)
                need('S4', c.id + '.camera', [], 'Resolve framing and camera work on the existing shot.');
            if (c.duration != null && (c.duration <= 0 || c.duration > 14))
                fail('invalid continuous duration ' + c.id);
        }
    slots.sort((a, b) => a.stage.localeCompare(b.stage));
    return { status: slots.length ? 'needs_input' : 'preview_ready', earliestStage: slots[0]?.stage ?? 'S5', unresolved: slots, clauses, warnings,
        requiredGuides: [...guides], draft: spec, shots, finalTracks: Object.fromEntries(tracks), sound: Object.fromEntries(sound) };
}
function playbackScenes(board) {
    const scenes = board.STRUCTURE?.scenes ?? [];
    const order = board.STRUCTURE?.sequences?.flatMap(s => s.scenes) ?? [];
    const rank = (s) => order.includes(s.no) ? order.indexOf(s.no) : order.length;
    return [...scenes].sort((a, b) => rank(a) - rank(b));
}
function priorState(board, no) {
    const tracks = new Map();
    for (const scene of playbackScenes(board)) {
        if (scene.no === no)
            break;
        if (scene.actionSpec)
            compileAction(board, scene, actionSpecSchema.parse(scene.actionSpec), tracks);
    }
    return tracks;
}
export function actionReceipts(board) {
    return Object.fromEntries((board.STRUCTURE?.scenes ?? []).filter(s => s.actionSpec).map(s => [s.no, actionDigest(s.actionSpec)]));
}
export function verifyActionReceipts(board) {
    const recorded = board.STORY?.actionReceipts;
    if (actionDigest(recorded ?? {}) !== actionDigest(actionReceipts(board)))
        fail('stale or missing action adoption record');
}
export function verifyActionBoard(board, before, editedScene) {
    const tracks = new Map();
    for (const old of before?.STRUCTURE?.scenes ?? []) {
        if (!old.actionSpec)
            continue;
        const next = board.STRUCTURE?.scenes.find(s => s.no === old.no)?.actionSpec;
        if (!next && old.no === editedScene)
            continue;
        if (old.no !== editedScene && next && old.actionSpec.motions.some(m => !next.motions.some(n => n.id === m.id && n.shot === m.shot && n.moment === m.moment)))
            fail('cannot drop or move an adopted motion');
        if (!next || old.no !== editedScene && actionDigest(next) !== actionDigest(old.actionSpec))
            fail('use reviewed composition to change actionSpec');
    }
    for (const scene of playbackScenes(board)) {
        if (!scene.actionSpec)
            continue;
        if (before && !before.STRUCTURE?.scenes.find(s => s.no === scene.no)?.actionSpec && scene.no !== editedScene)
            fail('adopt via composition preview');
        const result = compileAction(board, scene, actionSpecSchema.parse(scene.actionSpec), tracks);
        if (result.unresolved.length)
            fail('resolve ' + result.unresolved[0].path);
        for (const shot of result.shots) {
            const current = board.SCENES?.find(c => c.id === shot.id);
            if (actionDigest(current?.moments) !== actionDigest(shot.moments))
                fail('projection drift ' + shot.id);
        }
    }
}
export function actionResidual(scene, shot) {
    if (!scene?.actionSpec || !actionSlice(scene, shot))
        return;
    const spec = scene.actionSpec;
    const cues = spec.motions.flatMap(m => m.effects?.filter(e => e.shot === shot && e.sound).map(e => sounds[e.sound] + ' as ' + spec.entities[m.prop ?? m.actor] + ' ' + outcomes[e.outcome] + ' ' + spec.entities[e.target] + '.') ?? []);
    return ['Keep ' + (spec.texture ?? 'natural') + ' location sound.', ...cues].join(' ');
}
export function checkProjection(board, sceneNo, spec, shots) {
    const scene = board.STRUCTURE?.scenes.find(s => s.no === sceneNo);
    if (!scene)
        fail('missing scene');
    const result = compileAction(board, scene, spec, priorState(board, sceneNo));
    if (result.unresolved.length)
        fail('resolve ' + result.unresolved[0].path);
    const snapshot = (c) => [c.id, c.scene, c.summary, c.moments];
    if (actionDigest(shots.map(snapshot)) !== actionDigest(result.shots.map(snapshot)))
        fail('use the complete ordered shots returned by action_resolve');
}
const load = createRequire(import.meta.url);
export function scriptedDraft(residual, card) {
    const lines = load('../../skills/storyboard/references/scene-direction.js').orderedSpeech(card);
    return residual + lines.filter(line => line.tts?.trim()).map(line => '\n"' + line.tts.trim() + '"').join('');
}
// Keep the same script order on adapters that insert speech between visible beats.
export function actionTurns(scene, card, turns, render) {
    const lead = [], embedded = new Map();
    let previous = -1;
    for (const line of turns) {
        const key = line.scenarioLine;
        if (key !== undefined && typeof key !== 'string')
            throw Error('action_projection_drift: invalid scenario line');
        const matching = key ? card.moments?.filter(m => scene.pictureBeats?.some(b => b.key === m.beatKey && b.scenarioEvents?.includes(key))) : [];
        // An unbound turn continues at the previous cue or leads into the opening.
        const index = !key ? previous : matching?.length === 1 ? card.moments.indexOf(matching[0]) : -1;
        if (key && index < 0)
            throw Error('action_projection_drift: ambiguous native speech moment ' + key);
        if (index < previous)
            throw Error('action_projection_drift: bind native turns in script order');
        previous = index;
        const text = render(line);
        if (index <= 0)
            lead.push(text);
        else {
            const id = card.moments[index].id;
            embedded.set(id, [embedded.get(id), text].filter(Boolean).join('\n'));
        }
    }
    return { lead, embedded };
}
