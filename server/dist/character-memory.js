import * as fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import * as nodeModule from 'node:module';
import { z } from 'zod';
import { requireReadyProject } from './project.js';
import { atomicJson, canonicalPath, replaceBoardFile, withinDirectory } from './routing-files.js';
import { readAuthoringStatus } from './production-workflow.js';
const load = nodeModule.createRequire(import.meta.url);
const memory = () => load('../../skills/_shared/character-memory.js');
const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const text = z.string().trim().min(1);
const tick = z.number().int().positive().safe();
const base = z.object({ episode: text, series: id }).strict();
export const memoryRead = base.extend({ edition: hash.optional(), holder: id.optional(), before: tick.optional(),
    roleOnly: z.boolean().optional() });
const change = z.object({
    at: tick, slot: id, holder: id.nullable(), persona: id, subject: id.optional(),
    kind: z.enum(['world', 'seen', 'report', 'belief', 'doubt', 'correction', 'relationship', 'promise', 'resolved', 'alias', 'ignorance', 'forget']),
    text, event: text, quote: text, via: z.enum(['seen', 'heard', 'baseline', 'world']), unknown: text.optional()
}).strict();
const entry = z.object({ episode: text, start: tick, end: tick, baseline: z.boolean().optional(),
    cast: z.array(z.object({ actor: id, persona: id, refreshIdentity: z.literal(true).optional() }).strict()).min(1),
    changes: z.array(change), cut: z.object({ export: text, clips: z.array(z.object({
            file: text, trimIn: z.number().nonnegative(), trimOut: z.number().positive(), mix: text, audio: text.optional()
        }).strict()).min(1) }).strict().optional() }).strict();
export const memoryPreview = base.extend({ expectedHead: hash.nullable(), replaceFrom: text.optional(), entries: z.array(entry).min(1) });
export const memoryAccept = memoryPreview.extend({ approved: z.literal(true), expectedDigest: hash,
    review: z.object({ reader: text, independent: z.literal(true), performance: text, coverage: text, roleSafety: text }).strict() });
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
function channelFor(episode) {
    const dir = requireReadyProject(episode).paths.episodes;
    if (path.dirname(fs.realpathSync(episode)) !== dir || !fs.lstatSync(episode).isDirectory())
        throw Error('memory_episode');
    return path.dirname(dir);
}
function query(chain, input) {
    const { holder, before, roleOnly } = input;
    if (roleOnly && !holder)
        throw Error('memory_holder');
    const state = memory().view(chain, holder ?? null, before);
    if (roleOnly) {
        if (!state.identity)
            throw Error('memory_identity_gap');
        return { coverage: state.partial ? 'partial' : 'recorded', memories: state.claims.map((c) => ({ kind: c.kind, text: c.text, unknown: c.unknown })) };
    }
    return { edition: chain.at(-1)?.revision ?? null, episodes: chain.map(({ episode, revision, start, end }) => ({ episode, revision, start, end })), ...state };
}
export function readMemory(input) {
    const ledger = memory().store(channelFor(input.episode), input.series);
    if (input.edition && !ledger.editions.some((e) => e.head === input.edition))
        throw Error('memory_unapproved');
    const result = query(ledger.history(input.edition), input);
    return input.roleOnly ? result : { ...result, head: ledger.head };
}
function mediaDigest(root, file, sources) {
    const name = path.resolve(root, file);
    if (!withinDirectory(root, canonicalPath(name)) || !fs.lstatSync(name).isFile() || !fs.statSync(name).size)
        throw Error('memory_media');
    const fd = fs.openSync(name, 'r'), buffer = Buffer.alloc(1024 * 1024), digest = createHash('sha256');
    try {
        let n;
        while ((n = fs.readSync(fd, buffer, 0, buffer.length, null)))
            digest.update(buffer.subarray(0, n));
        return sources[name] = digest.digest('hex');
    }
    finally {
        fs.closeSync(fd);
    }
}
function validateChanges(item, chain, events, scenario) {
    const active = new Map();
    const moments = new Map();
    let last = item.start;
    for (const c of item.changes) {
        if (c.at < last || c.at > item.end)
            throw Error('memory_order');
        last = c.at;
        if (c.holder === null ? c.kind !== 'world' || c.via !== 'world' :
            c.kind === 'world' || c.via === 'world' || !item.cast.some(s => s.actor === c.holder && s.persona === c.persona))
            throw Error('memory_holder');
        if (item.baseline) {
            if (!scenario.includes(c.quote) || c.holder && c.via !== 'baseline')
                throw Error('memory_baseline');
        }
        else {
            const cues = events.filter(e => e.key === c.event);
            const e = cues[0];
            if (cues.length !== 1 || e.text !== c.quote)
                throw Error('memory_evidence');
            if ((e.causalAt !== undefined && e.causalAt !== c.at) || (moments.has(c.event) && moments.get(c.event) !== c.at))
                throw Error('memory_event_time');
            moments.set(c.event, c.at);
            if (c.holder && !(c.via === 'seen' && e.kind === 'action' && Array.isArray(e.witnesses) && e.witnesses.includes(c.holder) ||
                c.via === 'heard' && e.kind === 'dialogue' && e.to === c.holder && e.character !== c.holder &&
                    !e.private && e.delivery !== 'voiceover' && !e.voiceoverKind && item.cast.some(s => s.actor === e.character)))
                throw Error('memory_access');
            if (c.via === 'heard' && c.kind === 'seen' || c.kind === 'report' && c.via !== 'heard')
                throw Error('memory_certainty');
        }
        const key = c.holder ?? '';
        if (!active.has(key))
            active.set(key, new Map(memory().view(chain, c.holder).claims.map((v) => [v.slot, v.kind])));
        const slots = active.get(key);
        if (['forget', 'correction', 'resolved'].includes(c.kind) && !slots.has(c.slot))
            throw Error('memory_missing_slot');
        if (c.kind === 'relationship' && !c.subject)
            throw Error('memory_relationship_subject');
        if (c.kind === 'resolved' && slots.get(c.slot) !== 'promise')
            throw Error('memory_promise');
        if (c.kind === 'forget')
            slots.delete(c.slot);
        else
            slots.set(c.slot, c.kind);
    }
}
function prepare(input, staging = false) {
    const channel = channelFor(input.episode);
    const ledger = memory().store(channel, input.series);
    if (ledger.head !== input.expectedHead)
        throw Error('memory_stale');
    const chain = ledger.history();
    const removed = input.replaceFrom === undefined ? [] : chain.splice(chain.findIndex(e => e.episode === input.replaceFrom));
    if (input.replaceFrom !== undefined && (removed[0]?.episode !== input.replaceFrom ||
        removed.some((r, i) => !(staging && i >= input.entries.length) && r.episode !== path.basename(input.entries[i]?.episode ?? ''))))
        throw Error('memory_incomplete_suffix');
    const objects = new Map();
    const reasons = [];
    const sources = { [ledger.headFile]: ledger.headHash };
    for (const item of input.entries) {
        const root = fs.realpathSync(item.episode), episode = path.basename(root);
        if (channelFor(item.episode) !== channel || chain.some(r => r.episode === episode))
            throw Error('memory_episode');
        if (item.start <= (chain.at(-1)?.end ?? 0) || item.start > item.end)
            throw Error('memory_order');
        if (item.baseline && (chain.some(r => !r.baseline) || removed.some(r => r.episode === episode && !r.baseline)))
            throw Error('memory_baseline_order');
        const dir = path.join(root, 'storyboard');
        const read = (file) => {
            if (canonicalPath(file) !== file || !withinDirectory(channel, file) || !fs.lstatSync(file).isFile())
                throw Error('memory_path');
            const bytes = fs.readFileSync(file);
            const digest = sha(bytes);
            if (Object.hasOwn(sources, file) && sources[file] !== digest)
                throw Error('memory_source_changed');
            sources[file] = digest;
            return bytes.toString('utf8');
        };
        const scenario = read(path.join(dir, 'scenario.md'));
        const cast = read(path.join(dir, 'cast.json'));
        const actors = JSON.parse(cast).characters;
        if (new Set(item.cast.map(s => s.actor)).size !== item.cast.length)
            throw Error('memory_duplicate');
        const sheets = item.cast.map(s => {
            const row = actors.find((a) => a.id === s.actor);
            const file = path.join(channel, 'assets', 'characters', s.actor, 'identity.md');
            if (!row || path.resolve(dir, row.source) !== file)
                throw Error('memory_cast');
            const pinned = removed.find(r => r.episode === episode)?.sheets.find(sheet => sheet.actor === s.actor);
            const source = pinned && !s.refreshIdentity ? pinned.source : read(file);
            return { actor: s.actor, persona: s.persona, source };
        });
        if (item.baseline && scenario.includes('scenario-json')) {
            const legacy = load('../../skills/storyboard/references/scenario-v2.js').readContract(scenario);
            if (legacy.memory || legacy.beats?.some((b) => b.events?.some((e) => e.knowledge)))
                throw Error('memory_annotated_baseline');
        }
        const data = item.baseline ? null : load('../../skills/storyboard/references/scenario-v2.js').readContract(scenario);
        const events = data?.beats.flatMap((b) => b.item === 'CTA' ? [] : b.events ?? []) ?? [];
        validateChanges(item, chain, events, scenario);
        const parent = chain.at(-1)?.revision ?? null;
        let revisions;
        if (!item.baseline) {
            const filename = path.join(dir, 'scenes.js');
            const board = fs.existsSync(filename) ? load('../../skills/_shared/scenes-vm.js').evaluateWindowScript(read(filename), { filename }) : {};
            const state = path.join(root, '.work/production-workflow.json');
            if (fs.existsSync(state))
                read(state);
            else
                sources[state] = null;
            const status = readAuthoringStatus(root, board);
            for (const [name, value] of Object.entries(status.documentHashes)) {
                const file = path.join(dir, name);
                if (Object.hasOwn(sources, file) && sources[file] !== value)
                    throw Error('memory_source_changed');
                sources[file] = value;
            }
            revisions = status.validatedRevisions;
            if (!revisions.story || !revisions.storyboard)
                reasons.push(episode + ':review_required');
            if ((parent || data.memory) && (data.memory?.series !== input.series || data.memory?.head !== parent))
                reasons.push(episode + ':memory_stale');
            if (data.memory && Object.hasOwn(data.memory, 'base') && data.memory.base !== input.expectedHead)
                reasons.push(episode + ':draft_stale');
            if (events.some((e) => e.knowledge?.prior && (!parent || !Number.isSafeInteger(e.causalAt) ||
                e.causalAt < item.start || e.causalAt > item.end)))
                reasons.push(episode + ':invalid_prior');
            if (data.memory && parent) {
                const resolve = (actor, ref, before) => {
                    const found = memory().view(chain, actor, before).claims.find((c) => c.revision === ref.revision && c.slot === ref.slot && c.event === ref.event && c.persona === ref.persona && c.text === ref.quote);
                    if (!found || item.changes.some(c => c.holder === actor && c.slot === ref.slot && c.at < before))
                        throw Error('memory_inaccessible');
                };
                for (const e of events)
                    for (const ref of e.knowledge?.prior ?? [])
                        resolve(e.character, ref, e.causalAt);
            }
            if (!item.cut)
                reasons.push(episode + ':cut_required');
        }
        const cut = item.cut && { export: mediaDigest(root, item.cut.export, sources), clips: item.cut.clips.map(c => {
                if (c.trimOut <= c.trimIn)
                    throw Error('memory_trim');
                return { ...c, file: mediaDigest(root, c.file, sources), audio: c.audio && mediaDigest(root, c.audio, sources) };
            }) };
        const record = { version: 1, series: input.series, episode, parent, start: item.start, end: item.end,
            baseline: !!item.baseline, sheets, changes: item.changes, scenario, cast, revisions, cut };
        const bytes = JSON.stringify(record), revision = sha(bytes);
        objects.set(revision, bytes);
        chain.push({ ...record, revision });
    }
    const head = chain.at(-1).revision;
    return { ledger, chain, objects, head, reasons, sources, digest: sha(JSON.stringify([input.expectedHead, head])) };
}
export function previewMemory(input) {
    const { chain, digest, reasons, head } = prepare(input);
    return { digest, head, reasons, ...query(chain, input), holders: [...new Set(chain.flatMap(e => e.sheets.map(s => s.actor)))]
            .map(holder => ({ holder, claims: memory().view(chain, holder).claims })) };
}
export function stageMemory(input) {
    const { ledger, objects, head, reasons } = prepare(input, true);
    installObjects(ledger.root, objects);
    const receipt = { series: input.series, head, base: ledger.head, replaceFrom: input.replaceFrom ?? null,
        episodes: input.entries.map(e => path.basename(e.episode)) };
    const stage = sha(JSON.stringify(receipt));
    atomicJson(path.join(ledger.root, 'stage-' + stage + '.json'), receipt);
    return { memory: { series: input.series, head, base: ledger.head, stage }, reasons };
}
export function acceptMemory(input) {
    const { ledger, objects, head, digest, reasons, sources } = prepare(input);
    if (digest !== input.expectedDigest)
        throw Error('memory_review_stale');
    if (reasons.length)
        throw Error(reasons.join(', '));
    const root = ledger.root;
    installObjects(root, objects);
    const pending = path.join(root, randomUUID() + '.tmp');
    try {
        atomicJson(pending, { head, editions: [...ledger.editions, { head, digest, review: input.review }] });
        replaceBoardFile(root, pending, ledger.headFile, sources);
    }
    finally {
        fs.rmSync(pending, { force: true });
    }
    return { head, digest, accepted: true };
}
function installObjects(root, objects) {
    fs.mkdirSync(root, { recursive: true });
    if (canonicalPath(root) !== root)
        throw Error('memory_path');
    for (const [revision, bytes] of objects) {
        const file = path.join(root, revision + '.json');
        if (fs.existsSync(file)) {
            if (!fs.lstatSync(file).isFile() || sha(fs.readFileSync(file)) !== revision)
                throw Error('memory_corrupt');
            continue;
        }
        const temp = path.join(root, randomUUID() + '.tmp');
        try {
            const fd = fs.openSync(temp, 'wx', 0o600);
            try {
                fs.writeFileSync(fd, bytes);
                fs.fsyncSync(fd);
            }
            finally {
                fs.closeSync(fd);
            }
            fs.renameSync(temp, file);
        }
        finally {
            fs.rmSync(temp, { force: true });
        }
    }
}
