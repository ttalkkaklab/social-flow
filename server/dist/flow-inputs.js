import { checkedAssetResearch } from './asset-research.js';
import { currentPropPicture } from './asset-coverage.js';
import { checkCostumePictureForSync, inspectCharacterProportionBaseline } from './character-proportion.js';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, openSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { guideImageBasis, openingImageStale } from './shot-image-basis.js';
const load = createRequire(import.meta.url);
const object = (value) => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const list = (value) => Array.isArray(value) ? value : [];
const word = (value) => typeof value === 'string' ? value.trim() : '';
/** The panels a Flow turnaround must match. A sheet with a side panel needs a turnaround that shows it. */
const turnaroundViews = (panels) => ['face', 'front', ...(word(object(panels.side).file) ? ['side'] : []), 'back'];
const ids = (value) => (typeof value === 'string' ? [value] : list(value)).map(word).filter(Boolean);
const castIds = (value) => (typeof value === 'string' ? [value] : list(value))
    .map(entry => typeof entry === 'string' ? word(entry) : word(object(entry).id)).filter(Boolean);
export const entries = (source) => Array.isArray(source) ? source.map(object)
    : Object.entries(object(source)).map(([id, row]) => ({ ...object(row), id }));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const MAX_BYTES = 64 * 1024 * 1024;
// Resolve the canonical destination before reading. Older channel layouts have
// an assets symlink outside data/<channel> pointing back into this same tree.
export function localSources(episode) {
    // Resolve through the OS so decomposed and composed macOS paths agree.
    const base = realpathSync.native(episode);
    const parent = dirname(base);
    if (basename(parent) !== 'episodes')
        throw new Error('flow_channel_required: use a channel episodes directory');
    const channel = dirname(parent), directory = join(base, 'storyboard');
    const seen = new Map();
    function locate(file, from = directory) {
        if (!file || /^(?:[a-z]+:|\/\/)/i.test(file))
            throw new Error('source_path_invalid');
        const path = realpathSync.native(resolve(from, file));
        if (!path.startsWith(channel + sep))
            throw new Error('source_outside_channel');
        return path;
    }
    function bytes(path) {
        const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
        try {
            const stat = fstatSync(fd);
            if (!stat.isFile() || !stat.size || stat.size > MAX_BYTES)
                throw new Error('source_size_or_type');
            return readFileSync(fd);
        }
        finally {
            closeSync(fd);
        }
    }
    function read(file) { return bytes(locate(file)).toString('utf8'); }
    function optional(file) {
        try {
            return object(JSON.parse(read(file)));
        }
        catch (e) {
            if (e.code === 'ENOENT')
                return undefined;
            throw e;
        }
    }
    function inspect(file) {
        const path = locate(file);
        const prior = seen.get(path);
        if (prior)
            return prior;
        const data = bytes(path);
        const signature = data.toString('ascii', 0, 4), type = data.toString('ascii', 8, 12);
        const kind = data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'png'
            : data.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'jpg'
                : signature === 'RIFF' && type === 'WEBP' ? 'webp'
                    : data.toString('ascii', 4, 8) === 'ftyp' && /^(isom|iso[2-9]|mp4[12]|avc1)$/.test(type) ? 'mp4'
                        : signature === 'RIFF' && type === 'WAVE' ? 'wav' : 'unknown';
        const result = { path: relative(channel, path), sha256: hash(data), size: data.length, kind };
        seen.set(path, result);
        return result;
    }
    return { directory, base, channel, read, optional, inspect, locate };
}
function staleGuideBasis(card, guide, board, previousDepth) {
    if (typeof guide.basis !== 'string' || !guide.basis)
        return false;
    try {
        return guide.basis !== guideImageBasis(card, guide, board, previousDepth);
    }
    catch {
        return true;
    }
}
export function flowInputs(files, board, localBlocking = false, previousCast = false, legacy = false, replay = false, previousAssets = replay, previousDepth = replay, projectBinding) {
    let review;
    const footage = (file) => {
        if (replay)
            return true;
        const isPreview = review ??= load('../../skills/_shared/video-selection.js').reviewMovies(board, files.directory);
        if (isPreview(file))
            return false;
        try {
            const source = files.inspect(file);
            return !isPreview(resolve(files.channel, source.path), source.sha256);
        }
        catch {
            return true;
        } // add() reports unreadable supplied footage.
    };
    const doc = object(board.SB_DOC);
    const cast = entries(files.optional('cast.json')?.characters);
    const people = entries(doc.characters), locations = entries(doc.locations), props = entries(doc.props);
    return (card, scene, shotBoard, speakers, blockers) => {
        if (!card.id)
            throw new Error('shot_id_required');
        const shotId = card.id;
        const inputs = [];
        const heights = [];
        const v = object(card.visual), frames = object(v.frames);
        const guides = list(v.guideFrames).map(object);
        const opening = guides.find(g => ids(g.triggers).includes('opening'));
        const refs = list(v.references).map(object).filter(r => ['both', 'video'].includes(word(r.use)));
        function add(role, owner, slot, file, expected, detail) {
            const input = { role, owner, slot, detail };
            inputs.push(input);
            try {
                if (!word(file))
                    throw new Error('source_missing');
                const source = files.inspect(word(file));
                input.source = source;
                if (expected && source.sha256 !== expected)
                    throw new Error('source_changed');
                if (role === 'voice' ? source.kind !== 'wav' : role === 'motion' ? source.kind !== 'mp4' : !['png', 'jpg', 'webp'].includes(source.kind))
                    throw new Error('source_format_unverified');
                if (role !== 'voice')
                    input.alias = 'sf-' + source.sha256.slice(0, 24);
            }
            catch (e) {
                const reason = e.message;
                input.problem = /^source_[a-z_]+$/.test(reason) ? reason : 'source_unreadable';
                blockers.add(input.problem);
            }
            return input;
        }
        const start = shotBoard ? card.referenceImage : scene.frames?.start || frames.start || card.referenceImage;
        const first = add('start', card.id, card.id + '.image', start, opening?.sha256, { momentIds: opening?.momentIds });
        if (!legacy && word(start) && openingImageStale(board, card, word(start)))
            blockers.add('shot_image_stale');
        if (!legacy && opening && staleGuideBasis(card, opening, board, previousDepth))
            blockers.add('moment_image_stale');
        if (opening?.path && opening.path !== start)
            blockers.add('opening_conflict');
        if (shotBoard && (frames.end || scene.frames?.end))
            blockers.add('shot_end_unsupported');
        if (!shotBoard && (scene.frames?.end || frames.end))
            add('end', card.id, card.id + '.end', scene.frames?.end || frames.end);
        // A written blocking cue can be local without a rendered pose. Never
        // waive a declared file, a pinned digest or the opening composition.
        const textOnly = new Set();
        for (const [index, g] of guides.entries()) {
            if (g === opening || !g.required && !g.path)
                continue;
            if (localBlocking && shotBoard && g.required && g.path === undefined && g.sha256 === undefined && word(g.picture)) {
                for (const id of ids(g.momentIds))
                    textOnly.add(id);
                continue;
            }
            add('guide', card.id, card.id + '-guide-' + (index + 1) + '.image', g.path, g.sha256, { guideId: g.id, momentIds: g.momentIds, required: g.required });
            if (!legacy && staleGuideBasis(card, g, board, previousDepth))
                blockers.add('moment_image_stale');
        }
        for (const m of card.moments ?? [])
            if (m.pictureNeed === 'required' && !textOnly.has(m.id) &&
                !inputs.some(input => input.role === 'guide' && ids(input.detail?.momentIds).includes(m.id)))
                blockers.add('moment_image_unbound');
        const explicit = list(v.characterInputs).map(object);
        // Reconstruct the original attachment list only for an existing receipt.
        const readCast = previousCast ? ids : castIds;
        const shown = guides.flatMap(g => [...ids(g.visibleSubjects), ...(previousCast ? [] : ids(g.visibleHands)),
            ...list(g.visibleRegions).map(r => word(object(r).actor))]);
        const charRefs = (previousCast ? refs : list(v.references).map(object)).filter(r => r.role === 'character').map(r => word(r.character));
        const visible = new Set([...readCast(v.character), ...readCast(v.characters), ...readCast(v.bystanders),
            ...(previousCast ? [] : ids(object(v.locationFrame).headed)),
            ...ids(card.characters).filter(id => !people.some(p => p.id === id && p.voiceOnly)),
            ...(card.narration ?? []).filter(line => line.delivery === 'on_screen').map(line => word(line.speaker)),
            ...explicit.map(r => word(r.character)),
            ...shown.filter(id => people.some(p => p.id === id) || cast.some(p => p.id === id)),
            ...charRefs].filter(Boolean));
        const voiceIds = new Set(speakers.filter(Boolean));
        for (const id of new Set([...visible, ...voiceIds])) {
            if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
                blockers.add('invalid_character_id');
                continue;
            }
            const binding = cast.filter(p => p.id === id), matches = people.filter(p => p.id === id);
            if (binding.length !== 1 || matches.length > 1)
                blockers.add('cast_binding_unverified');
            const person = { ...binding[0], ...matches[0] };
            const folder = join(files.channel, 'assets/characters', id);
            const identity = join(folder, 'identity.md');
            let source = '';
            try {
                source = files.read(identity);
                // Some older boards cite a story document in source. Only a sheet
                // link identifies the cast folder. Check the episode binding first.
                if ([binding[0]?.source, person.source].some(p => word(p).endsWith('identity.md') && files.locate(word(p)) !== files.locate(identity)) ||
                    person.identitySha256 && person.identitySha256 !== hash(Buffer.from(source)))
                    blockers.add('identity_changed');
            }
            catch {
                blockers.add('identity_unverified');
            }
            if (visible.has(id)) {
                if (source && load('../../skills/storyboard/references/action-exchanges.js').staged(scene)) {
                    try {
                        const height = load('../../skills/_shared/character-identity.js').identityCharacter(source, { ready: false }).physical?.heightCm;
                        if (height?.status === 'confirmed' && Number.isFinite(height.value) && height.value > 0)
                            heights.push({ id, cm: height.value });
                    }
                    catch {
                        if (source.includes('"heightCm"'))
                            blockers.add('height_unverified');
                    }
                }
                if (person.voiceOnly)
                    blockers.add('voice_only_visible');
                const selected = explicit.filter(p => p.character === id);
                if (selected.length > 1)
                    blockers.add('look_ambiguous');
                const input = selected[0] ?? {};
                let registry = {};
                try {
                    registry = object(files.optional(join(folder, 'panels.json'))?.panels);
                }
                catch {
                    blockers.add('panel_registry_invalid');
                }
                const panel = (view) => {
                    const record = object(registry[view]);
                    const path = view === 'face' ? object(input.face).path : input.bodyPath;
                    const saved = word(record.file) && resolve(folder, word(record.file));
                    const file = path || object(person.panels)[view] || saved;
                    // Legacy sheets pin the registered filename without a stored digest.
                    // Freeze its current bytes and require the chosen panel to match.
                    let registered = record.sha256;
                    try {
                        if (!saved || !files.inspect(saved).path.startsWith('assets/characters/' + id + '/'))
                            throw new Error();
                        registered ??= files.inspect(saved).sha256;
                    }
                    catch {
                        blockers.add('panel_unverified');
                    }
                    const row = add(view === 'face' ? 'face' : 'outfit', id, id + '.' + view, file, registered, { view, visibility: input.visibility, identitySha256: source ? hash(Buffer.from(source)) : undefined });
                    if (row.source && !row.source.path.startsWith('assets/characters/' + id + '/'))
                        blockers.add('panel_owner_unverified');
                };
                panel('face');
                const view = word(input.bodyView);
                if (view || input.bodyPath || input.visibility === 'body_only') {
                    if (view === 'front' || view === 'back')
                        panel(view);
                    else
                        blockers.add('outfit_view_required');
                }
            }
            if (!voiceIds.has(id))
                continue;
            const voice = load('../../skills/_shared/character-voice.js');
            let reference = object(person.voiceReference), settings = person.tts;
            let flowAudioId;
            try {
                const pin = load('../../skills/_shared/flow-voice.js').episodeVoice(files.directory, id, projectBinding);
                if (pin) {
                    flowAudioId = pin.flowVoice.flowAudioId;
                    reference = pin.voiceReference;
                    settings = pin.tts;
                }
                else if (!reference.path && source) {
                    const pinned = voice.identityVoice(source);
                    if (settings && !isDeepStrictEqual(settings, pinned))
                        throw new Error();
                    settings = pinned;
                    const selected = load('../../skills/channel/references/character-sheet.js').selectedVoiceReference(source, pinned, files.read);
                    reference = object(selected.voiceReference);
                }
                if (!reference.sha256 || !settings || !isDeepStrictEqual(reference.tts, settings) ||
                    !pin && object(person.voiceSelection).audioSha256 && object(person.voiceSelection).audioSha256 !== reference.sha256)
                    throw new Error();
            }
            catch {
                blockers.add('voice_pin_unverified');
            }
            const sample = add('voice', id, id + '.voice', reference.path, reference.sha256, flowAudioId ? { localOnly: false, flowAudioId } : { localOnly: true });
            if (sample.source && !sample.problem) {
                try {
                    // The shared resolver also reads the audition and optional transcript.
                    // Limit those lookups to the sample directory and this channel.
                    const file = join(files.channel, sample.source.path);
                    for (const sibling of ['audition.json', 'sample.txt']) {
                        try {
                            files.locate(join(dirname(file), sibling));
                        }
                        catch (e) {
                            if (e.code !== 'ENOENT')
                                throw e;
                        }
                    }
                    const warnings = [];
                    load('../../skills/_shared/scene-voice.js').voiceReference({ id, tts: settings, voiceReference: { ...reference, path: file } }, files.directory, warnings, card, object(board.STORY).language);
                    if (warnings.length)
                        blockers.add('voice_pin_unverified');
                }
                catch (e) {
                    blockers.add(e.message.startsWith('voice_reference_language_mismatch') ?
                        'voice_language_mismatch' : 'voice_pin_unverified');
                }
            }
        }
        const binding = object(card.shot?.location);
        const zone = previousAssets ? '' : word(binding.zoneId);
        const location = word(v.locationId) || (previousAssets ? '' : word(card.locationId) || word(scene.locationId) || (zone && word(binding.id)));
        if (location) {
            const places = locations.filter(p => p.id === location);
            let sharedFolder = '';
            if (!places.length && /^[a-z0-9_-]+$/i.test(location)) {
                sharedFolder = join(files.channel, 'assets/locations', location);
                const shared = files.optional(join(sharedFolder, 'background.json'));
                if (shared && (!shared.id || shared.id === location))
                    places.push(shared);
            }
            const place = places[0] ?? {};
            const panels = object(place.panels);
            const view = zone ? zone + '-' + (word(object(v.camera).backgroundView) || 'front') : word(v.locationView);
            const linked = refs.filter(r => ['background', 'location'].includes(word(r.role)));
            const panel = view ? panels[view] : place.imageUrl || place.referenceImage;
            const path = linked.length === 1 ? linked[0].path : sharedFolder && word(panel) ? resolve(sharedFolder, word(panel)) : panel;
            if (!linked.length && !view && path)
                blockers.add('location_view_unverified');
            if (places.length !== 1 || !view && !linked.length && Object.keys(panels).length > 1)
                blockers.add('location_view_unverified');
            add('background', location, location + '.image', path, linked.length === 1 ? linked[0].sha256 : undefined, { view, lighting: place.lighting, views: Object.keys(panels) });
        }
        const usage = list(v.propUsage).map(object);
        const objects = new Set([...ids(v.props), ...(previousAssets ? [] : ids(frames.endProps)), ...usage.map(u => word(u.propId)), ...shown.filter(id => props.some(p => p.id === id))]);
        for (const id of objects) {
            const records = props.filter(p => p.id === id);
            if (records.length !== 1)
                blockers.add('prop_unverified');
            const uses = usage.filter(u => u.propId === id);
            let picture = records[0]?.imageUrl;
            if (!previousAssets && records.length === 1) {
                if (uses.length && uses.every(u => u.visible === false))
                    continue;
                try {
                    picture = currentPropPicture(board, card, records[0]);
                }
                catch {
                    blockers.add('prop_unverified');
                }
            }
            for (const use of uses.length ? uses : [{}])
                add('prop', id, (word(use.instanceId) || id) + '.image', picture, undefined, { usage: use });
        }
        for (const ref of refs) {
            if (location && ['location', 'background'].includes(word(ref.role)) &&
                inputs.some(i => i.role === 'background' && i.source && i.source.path === relative(files.channel, resolve(files.directory, word(ref.path)))))
                continue;
            add('reference', word(ref.character) || word(ref.id), word(ref.id) + '.image', ref.path, ref.sha256, { role: ref.role, purpose: ref.purpose });
        }
        const linkedProps = props.filter(p => !objects.has(word(p.id)) && ids(p.shotIds).includes(shotId)).map(p => p.id);
        if (linkedProps.length)
            blockers.add('check_linked_props');
        if (!first.source)
            blockers.add('shot_image_required');
        const shared = (scene.videoDirection?.motionReferencePaths ?? []).filter(footage);
        const motion = [...(card.videoDirection?.motionReferencePaths ?? []).filter(footage), ...shared];
        if (shotBoard && shared.length)
            blockers.add("motion_shot_required");
        if (motion.length > 1)
            blockers.add('motion_reference_count');
        if (motion.length === 1)
            add('motion', card.id, card.id + '.motion', motion[0]);
        return { inputs, linkedProps, heights };
    };
}
/** The pictures a take's shots call for today, resolved the way a Flow request resolves them. */
export function takePictures(episode, board) {
    const inputsFor = flowInputs(localSources(episode), board);
    const shotBoard = load('../../skills/storyboard/references/shot-video.js').isShotVideo(board);
    return (sceneNo, part, shotIds) => {
        const view = part && !shotBoard ? load('../../skills/storyboard/references/scene-parts.js').partView(board, sceneNo, part) : board;
        const scene = view.STRUCTURE.scenes.find(row => row.no === sceneNo);
        return shotIds.flatMap(id => inputsFor(view.SCENES.find(card => card.id === id), scene, shotBoard, [], new Set()).inputs)
            // A guide nobody has drawn yet asks for nothing. Any other picture that cannot be read matches no take.
            .filter(input => input.role !== 'voice' && !(input.role === 'guide' && input.problem === 'source_missing'))
            .map(({ role, source, problem }) => ({ role, sha256: problem ? undefined : source?.sha256 }));
    };
}
// Enumerate only registered pictures. Never infer an upload from a directory
// listing of media, a free-form prompt or a voice audition.
export function sheetInventory(files, board) {
    const doc = object(board.SB_DOC);
    const pictures = [], issues = [];
    const voices = [];
    function directories(group) {
        const folder = join(files.channel, 'assets', group);
        try {
            return readdirSync(files.locate(folder), { withFileTypes: true })
                .filter(entry => entry.isDirectory() && !entry.name.startsWith('.')).map(e => e.name).sort();
        }
        catch (e) {
            if (e.code !== 'ENOENT')
                throw e;
            return [];
        }
    }
    function picture(owner, role, slot, path, folder, expected) {
        if (!word(path))
            return;
        try {
            const source = files.inspect(resolve(folder, word(path)));
            if (folder !== files.directory && !source.path.startsWith(relative(files.channel, folder) + sep))
                throw new Error('panel_owner_unverified');
            if (!['png', 'jpg', 'webp'].includes(source.kind))
                throw new Error('source_format_unverified');
            if (expected && source.sha256 !== expected)
                throw new Error('source_changed');
            pictures.push({ role, owner, slot, source, alias: 'sf-' + source.sha256.slice(0, 24) });
        }
        catch (e) {
            const code = e.message;
            issues.push({ owner, slot, problem: /^[a-z_]+$/.test(code) ? code : 'source_unreadable' });
        }
    }
    for (const id of directories('characters')) {
        const folder = join(files.channel, 'assets/characters', id);
        let source;
        try {
            source = files.read(join(folder, 'identity.md'));
        }
        catch {
            issues.push({ owner: id, slot: id, problem: 'identity_unverified' });
            continue;
        }
        try {
            const panels = object(files.optional(join(folder, 'panels.json'))?.panels);
            for (const view of ['face', 'front', 'side', 'back']) {
                const panel = object(panels[view]);
                picture(id, view === 'face' ? 'face' : 'outfit', id + '.' + view, panel.file, folder, panel.sha256);
            }
            const pair = files.optional(join(folder, 'flow-turnaround.json'));
            if (pair) {
                const views = turnaroundViews(panels);
                const hashes = views.map(view => pictures.find(p => p.owner === id && p.slot === id + '.' + view)?.source?.sha256);
                if (pair.file === 'flow-turnaround.png' && typeof pair.sha256 === 'string' && pair.sha256 &&
                    hashes.every((hash, i) => hash && hash === pair[views[i]] && hash !== pair.sha256))
                    picture(id, 'outfit', id + '.turnaround', pair.file, folder, pair.sha256);
                else
                    issues.push({ owner: id, slot: id + '.turnaround', problem: 'turnaround_stale' });
            }
            const propManifest = files.optional(join(folder, 'proportion-references.json'));
            if (propManifest) {
                const inspection = inspectCharacterProportionBaseline(folder);
                if (inspection.status !== 'ready' || !inspection.activeBaseline) {
                    issues.push({ owner: id, slot: id + '.proportion', problem: 'proportion_baseline_stale' });
                }
                else {
                    for (const ref of inspection.activeBaseline.references) {
                        if (!ref.showsFaceAndBody)
                            continue;
                        picture(id, 'outfit', id + '.proportion.' + ref.id, ref.file, folder, ref.sha256);
                    }
                }
            }
        }
        catch {
            issues.push({ owner: id, slot: id, problem: 'panel_registry_invalid' });
        }
        try {
            const settings = load('../../skills/_shared/character-voice.js').identityVoice(source);
            const ref = load('../../skills/channel/references/character-sheet.js').selectedVoiceReference(source, settings, files.read).voiceReference;
            const sample = files.inspect(ref.path);
            if (sample.kind !== 'wav' || sample.sha256 !== ref.sha256)
                throw new Error();
            voices.push({ owner: id, sha256: sample.sha256, status: 'pinned', localOnly: true });
        }
        catch {
            voices.push({ owner: id, status: 'pending', localOnly: true });
        }
    }
    function researched(id, record, folder) {
        try {
            checkedAssetResearch({ ...record, id }, folder, files.directory);
            return true;
        }
        catch (error) {
            issues.push({ owner: id, slot: id, problem: error.message });
            return false;
        }
    }
    function place(id, record, folder) {
        if (!researched(id, record, folder))
            return;
        for (const [view, file] of Object.entries(object(record.panels)))
            picture(id, 'background', id + '.' + view, file, folder);
        picture(id, 'background', id + '.image', record.imageUrl || record.referenceImage, folder);
    }
    for (const id of directories('locations')) {
        const folder = join(files.channel, 'assets/locations', id);
        const record = files.optional(join(folder, 'background.json'));
        if (record && (!record.id || record.id === id))
            place(id, record, folder);
        else if (record)
            issues.push({ owner: id, slot: id, problem: 'location_unverified' });
    }
    for (const row of entries(doc.locations))
        place(word(row.id), row, files.directory);
    for (const row of entries(doc.props)) {
        const id = word(row.id);
        if (!researched(id, row, files.directory))
            continue;
        const isCostume = row.kind === 'costume' && word(row.wearerId);
        const checkCostume = (slot, picPath) => {
            if (!isCostume || !word(picPath))
                return true;
            try {
                const resolved = resolve(files.directory, word(picPath));
                const issue = checkCostumePictureForSync(files.channel, files.base, resolved, word(row.wearerId), id);
                if (issue) {
                    issues.push({ owner: id, slot, problem: issue.code });
                    return false;
                }
            }
            catch {
                issues.push({ owner: id, slot, problem: 'proportion_review_required' });
                return false;
            }
            return true;
        };
        const currentPic = currentPropPicture(board, undefined, row);
        if (checkCostume(id + '.image', currentPic))
            picture(id, 'prop', id + '.image', currentPic, files.directory);
        for (const reference of list(row.references).map(object)) {
            if (reference.path === currentPic)
                continue;
            const slot = [id, reference.version, reference.condition].filter(Boolean).join('.');
            if (checkCostume(slot, reference.path))
                picture(id, 'prop', slot, reference.path, files.directory);
        }
    }
    return { pictures, voices, issues };
}
// Every non-voiceOnly character in the episode cast must be registered in Google Flow
// before any shot sync, image work, draft, video generation or batch.
export function episodeCast(files, board, extraOwners = []) {
    const doc = object(board.SB_DOC);
    const cast = entries(files.optional('cast.json')?.characters);
    const people = entries(doc.characters);
    const known = new Set([...cast.map(c => word(c.id)), ...people.map(c => word(c.id))].filter(Boolean));
    const owners = new Set(known);
    for (const scene of board.STRUCTURE?.scenes ?? []) {
        for (const id of ids(scene.speakers))
            owners.add(id);
        for (const ref of list(scene.speakerReferences).map(object)) {
            const id = word(ref.character);
            if (id)
                owners.add(id);
        }
    }
    for (const card of board.SCENES ?? []) {
        const v = object(card.visual);
        const guides = list(v.guideFrames).map(object);
        const shown = guides.flatMap(g => [...ids(g.visibleSubjects), ...ids(g.visibleHands), ...list(g.visibleRegions).map(r => word(object(r).actor))]);
        for (const id of [
            ...castIds(v.character), ...castIds(v.characters), ...castIds(v.bystanders),
            ...ids(object(v.locationFrame).headed),
            ...ids(card.characters),
            ...(card.narration ?? []).map(line => word(line.speaker)),
            ...list(v.characterInputs).map(r => word(object(r).character)),
            ...list(v.references).map(object).filter(r => r.role === 'character').map(r => word(r.character)),
            ...shown.filter(id => known.has(id)),
        ])
            if (id)
                owners.add(id);
    }
    for (const id of extraOwners)
        if (word(id))
            owners.add(word(id));
    const result = [];
    for (const owner of owners) {
        if ((people.find(c => c.id === owner)?.voiceOnly ?? cast.find(c => c.id === owner)?.voiceOnly) === true)
            continue;
        const slot = owner + '.face';
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(owner)) {
            result.push({ owner, slot, problem: 'invalid_character_id' });
            continue;
        }
        const folder = join(files.channel, 'assets/characters', owner);
        let face;
        let panels;
        try {
            panels = object(files.optional(join(folder, 'panels.json'))?.panels);
            const faceRec = object(panels.face);
            face = files.inspect(files.locate(word(faceRec.file), folder));
            if (!face.path.startsWith('assets/characters/' + owner + '/') ||
                !['png', 'jpg', 'webp'].includes(face.kind) ||
                (word(faceRec.sha256) && faceRec.sha256 !== face.sha256)) {
                result.push({ owner, slot, problem: 'face_changed' });
                continue;
            }
        }
        catch {
            result.push({ owner, slot, problem: 'face_missing' });
            continue;
        }
        let turnaround;
        let problem;
        try {
            const pair = files.optional(join(folder, 'flow-turnaround.json'));
            if (pair) {
                const viewHash = (view) => {
                    const rec = object(panels[view]);
                    const file = word(rec.file);
                    if (!file)
                        return undefined;
                    const inspected = files.inspect(files.locate(file, folder));
                    if (!inspected.path.startsWith('assets/characters/' + owner + '/') ||
                        !['png', 'jpg', 'webp'].includes(inspected.kind) ||
                        (word(rec.sha256) && rec.sha256 !== inspected.sha256))
                        return undefined;
                    return inspected.sha256;
                };
                const views = turnaroundViews(panels);
                const hashes = views.map(view => view === 'face' ? face.sha256 : viewHash(view));
                if (pair.file === 'flow-turnaround.png' && typeof pair.sha256 === 'string' && pair.sha256 &&
                    hashes.every((h, i) => h && h === pair[views[i]] && h !== pair.sha256)) {
                    const sheet = files.inspect(files.locate(pair.file, folder));
                    if (sheet.path.startsWith('assets/characters/' + owner + '/') &&
                        ['png', 'jpg', 'webp'].includes(sheet.kind) && sheet.sha256 === pair.sha256) {
                        turnaround = sheet.sha256;
                    }
                    else
                        problem = 'turnaround_stale';
                }
                else
                    problem = 'turnaround_stale';
            }
        }
        catch {
            problem = 'turnaround_stale';
        }
        result.push({ owner, slot, face: face.sha256, ...(turnaround ? { turnaround } : {}), ...(problem ? { problem } : {}) });
    }
    return result;
}
