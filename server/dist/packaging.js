import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { z } from 'zod';
import { readCover, sha256File } from './cover.js';
import { PLUGIN_ROOT, readBoard, shotIdSchema } from './storyboard.js';
const load = createRequire(import.meta.url);
const line = z.string().trim().min(1).max(600);
const title = line.regex(/^[^<>\r\n\u2028\u2029]+$/).refine(v => Array.from(v).length <= 100, 'Maximum 100 characters');
const policy = z.object({ lockedTitle: title.optional(), avoid: z.array(line).max(100).default([]) }).strict();
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,32}$/);
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const surfaces = ['home', 'browse', 'suggested', 'search', 'subscriptions'];
const planSchema = z.object({
    viewer: line, surface: z.enum([...surfaces, 'grid']), mode: z.enum(['single', 'title', 'thumbnail', 'pair']),
    candidates: z.array(z.object({
        id, title, slot: z.enum(['a', 'b', 'c']), angle: line, stimulus: line, viewerReward: line, skipRisk: line, hypothesis: line, openingShot: shotIdSchema, payoffShot: shotIdSchema, proof: line,
    }).strict()).min(1).max(3),
}).strict();
const pct = z.number().finite().min(0).max(100);
const row = z.object({
    videoId: line, channel: line, format: z.literal('long'), surface: z.enum(surfaces), window: z.enum(['24h', '7d']),
    cohort: z.object({ language: line, audience: line, genre: line, durationBucket: z.enum(['under5', '5to15', 'over15']) }).strict(),
    complete: z.boolean(), paid: z.boolean(), edited: z.boolean(), activeTest: z.boolean(),
    impressions: z.number().int().positive().safe(), unit: z.literal('percent'), ctrPct: pct, introPct: pct.optional(),
}).strict();
const current = row.extend({ nativeWinner: line.optional() });
const selection = z.object({ revision: digest, candidateId: id, reason: line, masterSha256: digest.nullable() }).strict();
export const packagingSchema = z.object({
    action: z.enum(['brief', 'compare', 'select', 'read', 'diagnose']), path: z.string().min(1).optional(),
    plan: planSchema.optional(), revision: digest.optional(), candidateId: id.optional(), reason: line.optional(),
    finalCutReviewed: z.boolean().optional(), current: current.optional(), history: z.array(row).max(1000).optional(),
}).strict();
const fold = (v) => v.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu, '');
const graphemes = (v) => Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(v), t => t.segment);
const hash = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const round = (n) => Math.round(n * 1000) / 1000;
function distribution(values, observed) {
    if (!values.length)
        return null;
    values.sort((a, b) => a - b);
    const at = (p) => {
        const x = (values.length - 1) * p, i = Math.floor(x);
        return values[i] + (values[Math.ceil(x)] - values[i]) * (x - i);
    };
    return { n: values.length, q1: at(.25), median: at(.5), q3: at(.75), delta: observed == null ? null : round(observed - at(.5)) };
}
export function diagnose(target, history) {
    const eligible = (r) => r.complete && !r.paid && !r.edited && !r.activeTest;
    const peers = history.filter(r => eligible(r) && r.videoId !== target.videoId && r.surface === target.surface &&
        r.channel === target.channel && r.window === target.window && hash(r.cohort) === hash(target.cohort));
    if (new Set(peers.map(r => r.videoId)).size !== peers.length)
        throw new Error('packaging_duplicate_peer');
    const impressions = distribution(peers.map(r => r.impressions));
    const ctrPct = distribution(peers.map(r => r.ctrPct), target.ctrPct);
    const introPct = distribution(peers.flatMap(r => r.introPct === undefined ? [] : [r.introPct]), target.introPct);
    const exposure = impressions && target.impressions / impressions.median;
    const signal = !eligible(target) ? 'excluded'
        : peers.length < 5 || !impressions || !ctrPct || !exposure || Math.min(target.impressions, impressions.median) < 1000 || exposure < .5 ? 'limited'
            : exposure > 2 ? 'expansion'
                : !introPct || introPct.n < 5 || target.introPct === undefined ? 'retention_needed'
                    : target.introPct < introPct.q1 && target.introPct <= introPct.median - 3 ? 'review_opening'
                        : target.ctrPct < ctrPct.q1 && target.ctrPct <= ctrPct.median - .5 ? 'test_pair' : 'keep_control';
    return { signal: target.nativeWinner && eligible(target) ? 'keep_native_winner' : signal, nativeWinner: target.nativeWinner,
        matched: peers.length, excluded: history.length - peers.length, surface: target.surface, window: target.window,
        impressions, exposureRatio: exposure && round(exposure), ctrPct, introPct,
        caveat: 'Descriptive only. Rate deltas are percentage points. Intro is video-wide and cannot identify a traffic source or test arm.' };
}
// Fixed local names only. Check each existing component including dangling links.
function local(root, ...parts) {
    let path = root;
    for (const part of parts) {
        path = join(path, part);
        if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink())
            throw new Error('packaging_symlink: ' + path);
    }
    return path;
}
const exists = (file) => !!lstatSync(file, { throwIfNoEntry: false });
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
function save(file, body) {
    const tmp = file + '.' + randomUUID();
    try {
        writeFileSync(tmp, body, { flag: 'wx' });
        renameSync(tmp, file);
    }
    finally {
        rmSync(tmp, { force: true });
    }
}
function context(path) {
    const board = readBoard(path), sb = realpathSync(dirname(board.file)), ep = dirname(sb);
    const story = board.win.STORY;
    const format = board.win.FORMAT ?? 'shorts-9x16';
    const vertical = format === 'shorts-9x16';
    const shots = board.win.SCENES.map(({ id, summary }) => ({ id, summary }));
    const sources = [local(sb, 'packaging-policy.json')];
    if (basename(dirname(ep)) === 'episodes')
        sources.push(local(dirname(dirname(ep)), 'assets', 'branding', 'packaging-policy.json'));
    const rules = sources.filter(exists).map(f => policy.parse(read(f)));
    const locks = [...new Set(rules.flatMap(r => r.lockedTitle ? [r.lockedTitle.normalize('NFC')] : []))];
    const avoid = [...new Set(rules.flatMap(r => r.avoid))];
    const forbidden = (v) => avoid.some(term => fold(term) && fold(v).includes(fold(term)));
    if (locks.length > 1 || (locks[0] && forbidden(locks[0])))
        throw new Error('packaging_policy_conflict');
    const brief = { format, language: story?.language ?? 'ko', control: story?.titlePlan?.headline ?? story?.opening?.title,
        thumbnailCue: story?.titlePlan?.thumbnailCue ?? story?.opening?.thumbnail, searchTerm: story?.titlePlan?.searchTerm,
        opening: story?.opening, shotIds: shots.map(s => s.id).filter(Boolean), lockedTitle: locks[0], avoid,
        directions: ['Start with a disruptive premise and a viewer reward. Test rival stimuli against a skip option before revealing any plot. Verify the payoff afterward.',
            vertical ? 'Judge the still in discovery grids. Check first action separately.' : 'Confirm the premise in seven seconds. Compare the first 30 seconds with the tile.'] };
    return { sb, ep, brief, vertical, forbidden, boardHash: hash([brief, story?.titlePlan, shots]),
        folder: local(sb, 'packaging'), receipt: local(sb, 'packaging-selection.json') };
}
const role = { a: 'main', b: 'variant b', c: 'variant c' };
function inspect(ctx, plan) {
    const { ep, sb, brief, vertical } = ctx;
    const { mode, candidates } = plan;
    if ((mode === 'single') !== (candidates.length === 1))
        throw new Error('packaging_cardinality');
    if (vertical && (['pair', 'thumbnail'].includes(mode) || candidates.some(c => c.slot !== 'a')))
        throw new Error('packaging_vertical');
    if (!vertical && plan.surface === 'grid')
        throw new Error('packaging_surface');
    local(sb, 'cover.json');
    local(ep, 'output', 'cover', 'render.json');
    local(ep, 'output', 'youtube', 'meta.md');
    const cover = readCover(sb);
    if (cover.status !== 'fresh')
        throw new Error('packaging_cover_' + cover.status);
    const decision = cover.decision;
    if (!decision.layout && decision.template !== cover.channelTemplate)
        throw new Error('packaging_template_changed');
    const files = cover.files;
    const angles = new Set();
    const arms = candidates.map(c => {
        const matching = files.filter(f => f.role === role[c.slot]);
        const name = vertical ? 'cover-9x16.jpg' : 'thumbnail-16x9' + (c.slot === 'a' ? '' : '-' + c.slot) + '.jpg';
        const look = [decision, ...decision.variants]['abc'.indexOf(c.slot)];
        if (matching.length !== 1 || matching[0].name !== name || !look)
            throw new Error('packaging_slot_missing');
        const thumbnailFilePath = local(ep, 'output', 'cover', name);
        const { sha256: thumbnailSha256, width, height, bytes } = matching[0];
        if (sha256File(thumbnailFilePath) !== thumbnailSha256)
            throw new Error('packaging_image_changed');
        if (![c.openingShot, c.payoffShot].every(s => brief.shotIds.includes(s)))
            throw new Error('packaging_unknown_shot');
        const copy = look.copy?.text ?? '';
        const caption = look.copy?.caption ?? (look.copy && decision.template === 'stacked-headline' ? decision.titleBrief?.headline : '') ?? '';
        if ((brief.lockedTitle && brief.lockedTitle !== c.title.normalize('NFC')) || [c.title, copy, caption].some(ctx.forbidden))
            throw new Error('packaging_policy_violation');
        const warnings = [];
        if (angles.has(fold(c.angle)))
            warnings.push('repeated_angle');
        angles.add(fold(c.angle));
        if (graphemes(fold(copy)).length >= 3 && fold(c.title).includes(fold(copy)))
            warnings.push('repeated_copy');
        if (plan.surface === 'search' && brief.searchTerm) {
            const at = fold(c.title).indexOf(fold(brief.searchTerm));
            if (at < 0 || graphemes(fold(c.title).slice(0, at)).length >= (/^(ko|ja|zh)/i.test(brief.language) ? 15 : 30))
                warnings.push(at < 0 ? 'search_term_missing' : 'search_term_late');
        }
        if (/(?:\bep(?:isode)?(?:-l)?\.?\s*\d|제?\s*\d+\s*[화회話集]|tập\s*\d)/iu.test([c.title, copy, caption].join(' ')))
            warnings.push('episode_identifier');
        if (bytes > 2 * 1024 * 1024)
            warnings.push('check_upload_limit');
        return { ...c, copy, thumbnailFilePath, thumbnailSha256, width, height, warnings };
    });
    const distinct = (a) => new Set(a).size;
    if (distinct(arms.map(a => a.id)) !== arms.length)
        throw new Error('packaging_duplicate_id');
    if (distinct(arms.map(a => mode === 'thumbnail' ? a.title : fold(a.title))) !== (mode === 'thumbnail' ? 1 : arms.length) ||
        distinct(arms.map(a => a.thumbnailSha256)) !== (mode === 'title' ? 1 : arms.length))
        throw new Error('packaging_mode_mismatch');
    const revision = hash([1, ctx.boardHash, plan, decision, files.map(f => [f.role, f.name, f.sha256])]);
    return { revision, arms, warnings: cover.warnings, measurements: cover.measurements };
}
function blindIndices(check) {
    return check.arms.map((_, i) => i).sort((a, b) => hash([check.revision, a]).localeCompare(hash([check.revision, b])));
}
// A viewer who can only open images gets the final compressed pixels in the same order as the blind page.
function tileStrip(check, order, vertical) {
    const args = order.flatMap(i => ['-i', check.arms[i].thumbnailFilePath]);
    const filters = order.map((_, i) => '[' + i + ':v]scale=' + (vertical ? '135:240' : '160:90') +
        ':flags=lanczos,pad=iw+8:ih+8:4:4:color=0x222222[t' + i + ']');
    const labels = order.map((_, i) => '[t' + i + ']').join('');
    filters.push(labels + (order.length > 1 ? 'hstack=inputs=' + order.length : 'null'));
    return execFileSync('ffmpeg', ['-nostdin', '-v', 'error', ...args, '-filter_complex', filters.join(';'),
        '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', 'pipe:1'], { timeout: 30000 });
}
function preview(ctx, plan, check, blind = false) {
    const escape = (v) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
    const images = check.arms.map(a => {
        const bytes = readFileSync(a.thumbnailFilePath);
        if (createHash('sha256').update(bytes).digest('hex') !== a.thumbnailSha256)
            throw new Error('packaging_image_changed');
        return 'data:image/jpeg;base64,' + bytes.toString('base64');
    });
    const order = blind ? blindIndices(check) : check.arms.map((_, i) => i);
    const tiles = [160, 320].map(width => '<section style="--w:' + width + 'px">' + order.map((i, index) => {
        const a = check.arms[i];
        const img = '<img alt="" src="' + images[i] + '">';
        return '<article><small>' + (blind ? String(index + 1) : escape(a.id)) + '</small><div>' + img + (ctx.vertical ? '' : '<b>12:34</b>') +
            '</div><h3 dir="auto">' + escape(a.title) + '</h3>' + (ctx.vertical ? '<div class="grid">' + img + '</div>' : '') + '</article>';
    }).join('') + '</section>').join('');
    return '<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';img-src data:;style-src \'unsafe-inline\'">' +
        '<title>Title and thumbnail review</title><style>body{font:16px/1.45 system-ui;margin:0;color:#16181d}header,footer,section{padding:24px}section{display:flex;flex-wrap:wrap;gap:22px}section+section{color:white;background:#16181d}article{width:var(--w)}div{position:relative}img{display:block;width:100%;border-radius:8px}.grid img{aspect-ratio:4/5;object-fit:cover}b{position:absolute;bottom:4%;right:3%;background:#000d;color:white;border-radius:3px;padding:0 4px;font-size:calc(var(--w)*.05)}h3{font-size:14px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;margin:8px 0}footer{max-width:75ch}small{display:block;margin-bottom:6px}</style>' +
        '<header>' + (blind ? 'Choose one or skip all' : escape(plan.surface + ' · ' + plan.viewer)) + '</header>' + tiles + (blind ? '' : '<footer>' +
        check.arms.map(a => '<h2 dir="auto">' + escape(a.id + ' · ' + a.title) + '</h2><p>' + escape([a.angle, a.stimulus, a.viewerReward, a.skipRisk, a.hypothesis].join(' · ')) +
            '</p><p>' + escape(a.openingShot + ' → ' + a.payoffShot + ' · ' + a.proof) + '</p>').join('') + '</footer>');
}
function metaStatus(ctx, title) {
    const file = local(ctx.ep, 'output', 'youtube', 'meta.md');
    if (!exists(file))
        return 'missing';
    const { parseMeta } = load(join(PLUGIN_ROOT, 'skills/platform-guide/references/check-meta.js'));
    const text = readFileSync(file, 'utf8'), meta = parseMeta(text);
    return text.split(/\r?\n/).filter(s => /^#{1,6}\s+title\b/i.test(s)).length === 1 && !meta.titleExtra &&
        meta.title.normalize('NFC') === title.normalize('NFC') && ![meta.description, meta.tags].some(ctx.forbidden)
        ? 'matched' : 'mismatched';
}
export function episodePackaging(input) {
    const { action } = input;
    if (action === 'diagnose') {
        if (!input.current || !input.history)
            throw new Error('packaging_observations_required');
        return diagnose(input.current, input.history);
    }
    if (!input.path)
        throw new Error('packaging_path_required');
    const ctx = context(input.path);
    if (action === 'brief')
        return ctx.brief;
    const snapshot = (revision) => local(ctx.folder, digest.parse(revision) + '.json');
    if (action === 'compare') {
        if (!input.plan)
            throw new Error('packaging_plan_required');
        const plan = planSchema.parse(input.plan);
        const check = inspect(ctx, plan);
        const html = preview(ctx, plan, check);
        mkdirSync(ctx.folder, { recursive: true });
        const previewPath = local(ctx.folder, check.revision + '.html');
        const blindPath = local(ctx.folder, check.revision + '-blind.html');
        const tileStripPath = local(ctx.folder, check.revision + '-blind.png');
        const blindOrder = blindIndices(check);
        save(tileStripPath, tileStrip(check, blindOrder, ctx.vertical));
        save(blindPath, preview(ctx, plan, check, true));
        save(previewPath, html);
        save(snapshot(check.revision), JSON.stringify(plan, null, 2));
        return { ...check, previewPath, blindPath, tileStripPath,
            blindTitles: blindOrder.map(i => check.arms[i].title), blindOrder: blindOrder.map(i => check.arms[i].id) };
    }
    if (action === 'read' && !exists(ctx.receipt))
        return { status: exists(ctx.folder) ? 'incomplete' : 'legacy', rollbackSafe: false };
    try {
        const master = local(ctx.ep, 'output', 'video', 'video.mp4');
        const choice = action === 'read' ? selection.parse(read(ctx.receipt)) : selection.parse({
            revision: input.revision, candidateId: input.candidateId, reason: input.reason,
            masterSha256: input.finalCutReviewed ? sha256File(master) : null,
        });
        const plan = planSchema.parse(read(snapshot(choice.revision)));
        const check = inspect(ctx, plan);
        if (check.revision !== choice.revision)
            throw new Error('packaging_stale');
        const selected = check.arms.find(a => a.id === choice.candidateId);
        if (!selected)
            throw new Error('packaging_unknown_candidate');
        const { title, thumbnailFilePath, thumbnailSha256 } = selected;
        const draft = { title, thumbnailFilePath, thumbnailSha256 };
        const meta = metaStatus(ctx, title);
        const cut = !choice.masterSha256 ? 'unreviewed' : !exists(master) || sha256File(master) !== choice.masterSha256 ? 'changed' : 'reviewed';
        const ready = cut === 'reviewed' && meta === 'matched';
        if (action === 'select')
            save(ctx.receipt, JSON.stringify(choice, null, 2));
        return { status: ready ? 'ready' : 'draft', ...choice, draft, metaStatus: meta, cut,
            rollbackSafe: meta === 'matched' && plan.mode === 'single' && selected.slot === 'a' && title === ctx.brief.control,
            ...(ready ? { handoff: { ...draft, videoFilePath: master } } : {}),
            studioPlan: ctx.vertical || plan.mode === 'single' ? null :
                { mode: plan.mode, arms: [selected, ...check.arms.filter(a => a !== selected)], eligibility: 'check_in_studio' } };
    }
    catch (err) {
        if (action !== 'read')
            throw err;
        return { status: 'stale', rollbackSafe: false, reason: err.message, next: 'Check the cover, compare again and select the reviewed candidate.' };
    }
}
