import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { z } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { imageMetadata } from './image-media.js';
import { buildEpub, buildOfflineReaderHtml, EPUB_GENERATOR_VERSION } from './novel-epub.js';
import { buildPlatformExportFiles, evaluatePlatformReadiness, measureNovelText, NOVEL_PLATFORMS, PLATFORM_PROFILE_VERSION, PLATFORM_PROFILES, } from './novel-platforms.js';
import { assertSafeManagedPath, collectNovelSources, resolveNovelContext, safeReadText, } from './novel-sources.js';
import { atomicJson, withFileLock } from './routing-files.js';
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SHA256_RE = /^[a-f0-9]{64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}
function nowIso() {
    return new Date().toISOString();
}
function bookDirRel(ctx, bookSlug) {
    if (!SLUG_RE.test(bookSlug))
        throw new Error(`novel_invalid_book_slug: ${bookSlug}`);
    return `data/${ctx.channel}/novels/${bookSlug}`;
}
function ensureSafeDir(workspace, relDir) {
    const parts = relDir.split('/').filter(Boolean);
    let cursor = '';
    let resolved = workspace;
    for (const part of parts) {
        cursor = cursor ? `${cursor}/${part}` : part;
        resolved = assertSafeManagedPath(workspace, cursor, 'directory', { mustExist: false });
        if (!fs.existsSync(resolved))
            fs.mkdirSync(resolved);
    }
    return resolved;
}
function readBook(ctx, bookSlug) {
    const relDir = bookDirRel(ctx, bookSlug);
    const file = safeReadText(ctx.workspace, `${relDir}/book.json`);
    if (!file)
        throw new Error(`novel_not_found: ${bookSlug}`);
    const parsed = JSON.parse(file.content);
    if (parsed?.schemaVersion !== 1 || parsed.slug !== bookSlug) {
        throw new Error(`novel_corrupt_book_json: ${bookSlug}`);
    }
    const bookPath = assertSafeManagedPath(ctx.workspace, `${relDir}/book.json`, 'file', { mustExist: true });
    return { book: parsed, bookPath, relDir };
}
function saveBook(ctx, relDir, book) {
    ensureSafeDir(ctx.workspace, relDir);
    const bookPath = assertSafeManagedPath(ctx.workspace, `${relDir}/book.json`, 'file', { mustExist: false });
    atomicJson(bookPath, book);
    return bookPath;
}
function defaultProvenance() {
    return {
        sourceScript: 'unknown',
        chapterText: 'unknown',
        translation: 'none',
        coverArtwork: 'none',
        coverTypography: 'none',
        humanReview: 'pending',
        history: [],
    };
}
function mergeProvenance(current, patch, note) {
    const history = [...(current.history || [])];
    const next = { ...current, history };
    const keys = [
        'sourceScript',
        'chapterText',
        'translation',
        'coverArtwork',
        'coverTypography',
        'humanReview',
    ];
    const ts = nowIso();
    for (const key of keys) {
        const incoming = patch[key];
        if (incoming !== undefined && incoming !== current[key]) {
            history.push({ at: ts, field: key, from: String(current[key]), to: String(incoming), ...(note ? { note } : {}) });
            next[key] = incoming;
        }
    }
    return next;
}
function resolveCoverMeta(ctx, relDir, relativeCoverPath) {
    if (!relativeCoverPath)
        return null;
    if (path.isAbsolute(relativeCoverPath) || relativeCoverPath.includes('..')) {
        throw new Error(`novel_cover_path_invalid: ${relativeCoverPath}`);
    }
    const relFile = `${relDir}/${relativeCoverPath}`;
    const abs = assertSafeManagedPath(ctx.workspace, relFile, 'file', { mustExist: false });
    if (!fs.existsSync(abs))
        return null;
    const bytes = fs.readFileSync(abs);
    const meta = imageMetadata(bytes);
    // P1-7: Reject extension/MIME mismatch (e.g. a PNG renamed to .jpg).
    const ext = path.extname(abs).toLowerCase();
    if ((ext === '.jpg' || ext === '.jpeg') && meta.mimeType !== 'image/jpeg') {
        throw new Error(`novel_cover_mime_mismatch: ${relativeCoverPath} has extension ${ext} but bytes are ${meta.mimeType}`);
    }
    if (ext === '.png' && meta.mimeType !== 'image/png') {
        throw new Error(`novel_cover_mime_mismatch: ${relativeCoverPath} has extension ${ext} but bytes are ${meta.mimeType}`);
    }
    if (ext === '.webp' && meta.mimeType !== 'image/webp') {
        throw new Error(`novel_cover_mime_mismatch: ${relativeCoverPath} has extension ${ext} but bytes are ${meta.mimeType}`);
    }
    return { ...meta, bytesBuffer: bytes, path: relativeCoverPath, absPath: abs };
}
function readChapterBody(ctx, relDir, chapter) {
    const file = safeReadText(ctx.workspace, `${relDir}/${chapter.file}`);
    if (!file)
        return null;
    return { body: file.content, actualSha256: file.sha256 };
}
function detectStaleEpisodes(ctx, book) {
    const stale = [];
    for (const ep of book.source.orderedEpisodes) {
        const savedHashes = book.source.episodeHashes[ep];
        if (!savedHashes)
            continue;
        for (const [name, expected] of Object.entries(savedHashes)) {
            const current = safeReadText(ctx.workspace, `data/${ctx.channel}/episodes/${ep}/storyboard/${name}`);
            if (!current || current.sha256 !== expected) {
                stale.push(ep);
                break;
            }
        }
    }
    return stale;
}
// ── Schemas ──────────────────────────────────────────────────────────────────
const platformEnum = z.enum(NOVEL_PLATFORMS);
const provenancePatchSchema = z
    .object({
    sourceScript: z.enum(['human', 'ai_assisted', 'ai_generated', 'unknown']).optional(),
    chapterText: z.enum(['human', 'ai_assisted', 'ai_generated', 'unknown']).optional(),
    translation: z.enum(['none', 'human', 'ai_assisted', 'ai_generated', 'unknown']).optional(),
    coverArtwork: z.enum(['none', 'human', 'ai_assisted', 'ai_generated', 'unknown']).optional(),
    coverTypography: z.enum(['none', 'human', 'code_rendered', 'ai_generated']).optional(),
    humanReview: z.enum(['pending', 'reviewed']).optional(),
    note: z.string().max(300).optional(),
})
    .strict();
const agreementSchema = z
    .object({
    id: z.string().min(1).max(80),
    platform: z.string().min(1).max(64),
    kind: z.enum(['exclusive_digital', 'kdp_select_ku', 'novelpia_exclusive', 'non_exclusive', 'contest_exclusive']),
    languages: z.array(z.string().min(1)).min(1),
    territories: z.array(z.string().min(1)).min(1),
    formats: z.array(z.string().min(1)).min(1),
    chapterIds: z.array(z.string()).optional(),
    startDate: z.string().min(4),
    endDate: z.string().nullable().optional(),
    autoRenew: z.boolean().optional(),
    active: z.boolean(),
    notes: z.string().max(500).optional(),
})
    .strict();
const distributionSchema = z
    .object({
    id: z.string().min(1).max(80),
    platform: z.string().min(1).max(64),
    editionId: z.string().optional(),
    language: z.string().min(1),
    format: z.enum(['web_serial', 'ebook', 'newsletter', 'membership', 'print']),
    scope: z.enum(['full', 'partial', 'stub']),
    chapterIds: z.array(z.string()).optional(),
    url: z.string().url().optional(),
    active: z.boolean(),
    observedAt: z.string().min(4),
})
    .strict();
export const novelSourceCollectSchema = z
    .object({
    workspace: z.string().min(1).describe('Absolute workspace directory containing .social-flow/models.json.'),
    channel: z.string().regex(SLUG_RE).optional().describe('Optional channel slug assertion; must match configured workspace channel.'),
    episodes: z.array(z.string().regex(SLUG_RE)).min(1).optional().describe('Explicit ordered list of episode slugs to compile.'),
    series: z.string().regex(SLUG_RE).optional().describe('Optional character-memory series ID to resolve ordered canon and POV-safe memory.'),
    acceptedEdition: z.string().regex(SHA256_RE).optional().describe('Optional accepted character-memory edition SHA-256.'),
    povHolder: z.string().regex(SLUG_RE).optional().describe('Optional POV character ID for POV-safe memory slicing.'),
    knowledgeBefore: z.number().int().positive().optional().describe('Exclusive causal tick cutoff for POV-safe memory.'),
})
    .strict();
export const novelManageSchema = z
    .object({
    action: z.enum(['init', 'status', 'list', 'update_meta', 'update_rights', 'update_provenance', 'write_bible']),
    workspace: z.string().min(1).describe('Absolute workspace directory.'),
    channel: z.string().regex(SLUG_RE).optional(),
    book: z.string().regex(SLUG_RE).optional().describe('Novel slug (kebab-case). Required for all actions except list.'),
    expectedRevision: z.number().int().positive().optional().describe('Optimistic lock revision for mutating actions.'),
    title: z.string().trim().min(1).max(200).optional(),
    subtitle: z.string().trim().max(240).nullable().optional(),
    author: z.string().trim().min(1).max(120).optional(),
    publisher: z.string().trim().max(120).nullable().optional(),
    language: z.string().trim().min(2).max(16).optional(),
    sourceLanguages: z.array(z.string().trim().min(2).max(16)).optional(),
    rights: z.string().trim().max(300).nullable().optional(),
    genre: z.string().trim().max(80).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(50)).max(30).optional(),
    ageRating: z.enum(['all', '15+', '19+']).optional(),
    synopsis: z.string().max(8000).optional(),
    pov: z.enum(['first', 'third_limited', 'third_omniscient', 'mixed']).optional(),
    tense: z.enum(['past', 'present']).optional(),
    dialoguePolicy: z.enum(['preserve_canonical', 'translated_with_source_links', 'adapted']).optional(),
    chaptering: z.enum(['serial_and_book', 'serial_only', 'book_only']).optional(),
    series: z.string().regex(SLUG_RE).nullable().optional(),
    acceptedEdition: z.string().regex(SHA256_RE).nullable().optional(),
    orderedEpisodes: z.array(z.string().regex(SLUG_RE)).optional(),
    targets: z.array(platformEnum).optional(),
    targetOptions: z.record(platformEnum, z.object({ program: z.string().nullable().optional(), coverPath: z.string().nullable().optional() }).strict()).optional(),
    cover: z
        .object({
        masterPath: z.string().nullable().optional(),
        ebookPath: z.string().nullable().optional(),
        serialPath: z.string().nullable().optional(),
        squarePath: z.string().nullable().optional(),
    })
        .strict()
        .optional(),
    provenance: provenancePatchSchema.optional(),
    agreements: z.array(agreementSchema).optional(),
    distributionInventory: z.array(distributionSchema).optional(),
    bibleContent: z.string().optional(),
})
    .strict();
export const novelChapterWriteSchema = z
    .object({
    action: z.enum(['write', 'read', 'reorder', 'delete']).default('write'),
    workspace: z.string().min(1),
    channel: z.string().regex(SLUG_RE).optional(),
    book: z.string().regex(SLUG_RE),
    expectedBookRevision: z.number().int().positive().optional().describe('Required for write, reorder, and delete.'),
    chapterId: z.string().regex(UUID_RE).optional().describe('Stable chapter UUID (omit to create a new chapter).'),
    expectedSha256: z.string().regex(SHA256_RE).nullable().optional().describe('Pass null when creating a chapter; pass current bodySha256 when updating.'),
    order: z.number().int().positive().optional(),
    title: z.string().trim().min(1).max(200).optional(),
    part: z.string().trim().max(120).nullable().optional(),
    isPrologue: z.boolean().optional(),
    body: z.string().min(1).optional(),
    authorNote: z.string().max(4000).nullable().optional(),
    sourceSpans: z
        .array(z
        .object({
        episode: z.string().regex(SLUG_RE),
        beats: z.array(z.number().int().positive()).optional(),
        eventKeys: z.array(z.string().min(1)).optional(),
    })
        .strict())
        .optional(),
    status: z.enum(['draft', 'revised', 'locked']).optional(),
    orderedChapterIds: z.array(z.string().regex(UUID_RE)).min(1).optional().describe('For reorder: complete ordered list of chapterIds.'),
})
    .strict();
export const novelCheckSchema = z
    .object({
    workspace: z.string().min(1),
    channel: z.string().regex(SLUG_RE).optional(),
    book: z.string().regex(SLUG_RE),
    targets: z.array(platformEnum).optional().describe('Optional subset of targets to check; defaults to book.targets.'),
})
    .strict();
export const novelPackageSchema = z
    .object({
    workspace: z.string().min(1),
    channel: z.string().regex(SLUG_RE).optional(),
    book: z.string().regex(SLUG_RE),
    targets: z.array(platformEnum).optional().describe('Platforms to export into this immutable release; defaults to book.targets.'),
    releaseLabel: z.string().regex(/^[a-z0-9][a-z0-9._-]{0,47}$/).optional(),
    includeOfflineReader: z.boolean().default(true),
})
    .strict();
export const novelReleaseSchema = z
    .object({
    action: z.enum(['read', 'prepare', 'reserve', 'record_observation', 'reconcile', 'record_manual_outcome', 'cancel_pending']),
    workspace: z.string().min(1),
    channel: z.string().regex(SLUG_RE).optional(),
    book: z.string().regex(SLUG_RE),
    operationId: z.string().regex(UUID_RE).optional(),
    releaseId: z.string().min(1).optional(),
    platform: platformEnum.optional(),
    accountId: z.string().min(1).max(160).optional(),
    publicationId: z.string().min(1).max(160).optional(),
    remoteWorkId: z.string().min(1).max(160).optional(),
    remoteWorkUrl: z.string().url().optional(),
    chapterId: z.string().regex(UUID_RE).nullable().optional(),
    operationAction: z
        .enum(['register_work', 'upload_draft', 'submit_review', 'schedule_release', 'publish_live', 'send_newsletter', 'manual_handoff'])
        .optional(),
    visibility: z.enum(['draft', 'private', 'unlisted', 'scheduled', 'paid', 'public']).optional(),
    audienceIds: z.array(z.string()).optional(),
    notifications: z.object({ email: z.boolean(), push: z.boolean() }).strict().optional(),
    scheduledAt: z.string().nullable().optional(),
    timeZone: z.string().min(1).max(64).optional(),
    approvalReference: z.string().min(1).max(200).optional().describe('External human authorization reference for manual handoff or verified release.'),
    observedStatus: z.enum(['draft_verified', 'review_pending', 'scheduled', 'live_verified', 'unknown', 'failed']).optional(),
    remoteChapterUrl: z.string().url().optional(),
    observedRemoteState: z.record(z.unknown()).optional(),
    note: z.string().max(1000).optional(),
})
    .strict();
// ── Core Operations ──────────────────────────────────────────────────────────
export function novelManage(raw) {
    const input = novelManageSchema.parse(raw);
    const ctx = resolveNovelContext({ workspace: input.workspace, channel: input.channel });
    if (input.action === 'list') {
        if (!fs.existsSync(ctx.novelsDir))
            return { workspace: ctx.workspace, channel: ctx.channel, books: [] };
        const entries = fs
            .readdirSync(ctx.novelsDir)
            .filter(slug => SLUG_RE.test(slug))
            .sort();
        const books = [];
        for (const slug of entries) {
            try {
                const { book } = readBook(ctx, slug);
                books.push({
                    slug: book.slug,
                    bookId: book.bookId,
                    title: book.metadata.title,
                    language: book.metadata.language,
                    revision: book.revision,
                    chapters: book.chapters.length,
                    targets: book.targets,
                    latestReleaseId: book.latestReleaseId,
                    updatedAt: book.updatedAt,
                });
            }
            catch {
                // Ignore broken sibling entries in list summary; status surfaces exact error.
            }
        }
        return { workspace: ctx.workspace, channel: ctx.channel, books };
    }
    if (!input.book)
        throw new Error('novel_book_slug_required');
    const relDir = bookDirRel(ctx, input.book);
    if (input.action === 'init') {
        const existing = safeReadText(ctx.workspace, `${relDir}/book.json`);
        if (existing)
            throw new Error(`novel_already_exists: ${input.book}`);
        if (!input.title)
            throw new Error('novel_title_required');
        const author = input.author || ctx.channel;
        const language = input.language || ctx.defaultLanguage;
        const bookId = randomUUID();
        const editionId = randomUUID();
        const ts = nowIso();
        let sourceDigest = null;
        const episodeHashes = {};
        const orderedEpisodes = input.orderedEpisodes ?? [];
        if (orderedEpisodes.length > 0 || input.series) {
            const collected = collectNovelSources({
                workspace: ctx.workspace,
                channel: ctx.channel,
                episodes: orderedEpisodes.length ? orderedEpisodes : undefined,
                series: input.series ?? undefined,
                acceptedEdition: input.acceptedEdition ?? undefined,
            });
            sourceDigest = collected.sourceDigest;
            for (const ep of collected.episodes) {
                episodeHashes[ep.topic] = ep.sourceHashes;
            }
        }
        const targets = input.targets?.length ? [...new Set(input.targets)] : ['epub-generic'];
        const book = {
            schemaVersion: 1,
            bookId,
            slug: input.book,
            editionId,
            revision: 1,
            createdAt: ts,
            updatedAt: ts,
            metadata: {
                title: input.title,
                subtitle: input.subtitle ?? null,
                author,
                publisher: input.publisher ?? null,
                language,
                sourceLanguages: input.sourceLanguages?.length ? input.sourceLanguages : [language],
                identifier: `urn:uuid:${bookId}`,
                rights: input.rights ?? null,
                genre: input.genre ?? null,
                tags: input.tags ?? [],
                ageRating: input.ageRating ?? 'all',
                synopsis: input.synopsis ?? '',
            },
            editorial: {
                pov: input.pov ?? 'third_limited',
                tense: input.tense ?? 'past',
                dialoguePolicy: input.dialoguePolicy ?? 'preserve_canonical',
                chaptering: input.chaptering ?? 'serial_and_book',
            },
            source: {
                series: input.series ?? null,
                acceptedEdition: input.acceptedEdition ?? null,
                orderedEpisodes: orderedEpisodes.length ? orderedEpisodes : Object.keys(episodeHashes),
                sourceDigest,
                episodeHashes,
            },
            chapters: [],
            targets,
            targetOptions: input.targetOptions ?? {},
            cover: {
                masterPath: input.cover?.masterPath ?? null,
                ebookPath: input.cover?.ebookPath ?? null,
                serialPath: input.cover?.serialPath ?? null,
                squarePath: input.cover?.squarePath ?? null,
            },
            provenance: input.provenance ? mergeProvenance(defaultProvenance(), input.provenance, input.provenance.note) : defaultProvenance(),
            agreements: input.agreements ?? [],
            distributionInventory: input.distributionInventory ?? [],
            latestReleaseId: null,
        };
        ensureSafeDir(ctx.workspace, `${relDir}/chapters`);
        ensureSafeDir(ctx.workspace, `${relDir}/cover`);
        ensureSafeDir(ctx.workspace, `${relDir}/.work`);
        const bookPath = saveBook(ctx, relDir, book);
        if (input.bibleContent !== undefined) {
            const biblePath = assertSafeManagedPath(ctx.workspace, `${relDir}/bible.md`, 'file', { mustExist: false });
            fs.writeFileSync(biblePath, input.bibleContent, 'utf8');
        }
        if (book.metadata.synopsis) {
            const synPath = assertSafeManagedPath(ctx.workspace, `${relDir}/synopsis.md`, 'file', { mustExist: false });
            fs.writeFileSync(synPath, `# ${book.metadata.title}\n\n${book.metadata.synopsis}\n`, 'utf8');
        }
        return { status: 'initialized', bookPath, book };
    }
    const { book } = readBook(ctx, input.book);
    if (input.action === 'status') {
        const staleEpisodes = detectStaleEpisodes(ctx, book);
        const totalCharsNoSpaces = book.chapters.reduce((sum, c) => sum + c.metrics.charsNoSpaces, 0);
        const totalWords = book.chapters.reduce((sum, c) => sum + c.metrics.words, 0);
        const chapterDrift = [];
        for (const ch of book.chapters) {
            const onDisk = readChapterBody(ctx, relDir, ch);
            if (!onDisk || onDisk.actualSha256 !== ch.bodySha256)
                chapterDrift.push(ch.chapterId);
        }
        return {
            workspace: ctx.workspace,
            channel: ctx.channel,
            book,
            summary: {
                chapterCount: book.chapters.length,
                totalCharsNoSpaces,
                totalWords,
                staleEpisodes,
                chapterDrift,
            },
        };
    }
    if (input.expectedRevision !== undefined && input.expectedRevision !== book.revision) {
        throw new Error(`novel_revision_conflict: expected revision ${input.expectedRevision} but current is ${book.revision}`);
    }
    const lockDir = ensureSafeDir(ctx.workspace, `${relDir}/.work`);
    return withFileLock(path.join(lockDir, 'book.lock'), 'novel_book_busy', () => {
        const fresh = readBook(ctx, input.book).book;
        if (input.expectedRevision !== undefined && input.expectedRevision !== fresh.revision) {
            throw new Error(`novel_revision_conflict: expected revision ${input.expectedRevision} but current is ${fresh.revision}`);
        }
        if (input.action === 'write_bible') {
            if (input.bibleContent === undefined)
                throw new Error('novel_bible_content_required');
            const biblePath = assertSafeManagedPath(ctx.workspace, `${relDir}/bible.md`, 'file', { mustExist: false });
            fs.writeFileSync(biblePath, input.bibleContent, 'utf8');
            fresh.revision += 1;
            fresh.updatedAt = nowIso();
            saveBook(ctx, relDir, fresh);
            return { status: 'bible_updated', revision: fresh.revision, biblePath, sha256: sha256(input.bibleContent) };
        }
        if (input.action === 'update_provenance') {
            if (!input.provenance)
                throw new Error('novel_provenance_required');
            fresh.provenance = mergeProvenance(fresh.provenance, input.provenance, input.provenance.note);
            fresh.revision += 1;
            fresh.updatedAt = nowIso();
            saveBook(ctx, relDir, fresh);
            return { status: 'provenance_updated', revision: fresh.revision, provenance: fresh.provenance };
        }
        if (input.action === 'update_rights') {
            if (input.agreements !== undefined)
                fresh.agreements = input.agreements;
            if (input.distributionInventory !== undefined)
                fresh.distributionInventory = input.distributionInventory;
            fresh.revision += 1;
            fresh.updatedAt = nowIso();
            saveBook(ctx, relDir, fresh);
            return {
                status: 'rights_updated',
                revision: fresh.revision,
                agreements: fresh.agreements,
                distributionInventory: fresh.distributionInventory,
            };
        }
        // action === 'update_meta'
        if (input.title !== undefined)
            fresh.metadata.title = input.title;
        if (input.subtitle !== undefined)
            fresh.metadata.subtitle = input.subtitle;
        if (input.author !== undefined)
            fresh.metadata.author = input.author;
        if (input.publisher !== undefined)
            fresh.metadata.publisher = input.publisher;
        if (input.language !== undefined)
            fresh.metadata.language = input.language;
        if (input.sourceLanguages !== undefined)
            fresh.metadata.sourceLanguages = input.sourceLanguages;
        if (input.rights !== undefined)
            fresh.metadata.rights = input.rights;
        if (input.genre !== undefined)
            fresh.metadata.genre = input.genre;
        if (input.tags !== undefined)
            fresh.metadata.tags = input.tags;
        if (input.ageRating !== undefined)
            fresh.metadata.ageRating = input.ageRating;
        if (input.synopsis !== undefined) {
            fresh.metadata.synopsis = input.synopsis;
            const synPath = assertSafeManagedPath(ctx.workspace, `${relDir}/synopsis.md`, 'file', { mustExist: false });
            fs.writeFileSync(synPath, `# ${fresh.metadata.title}\n\n${input.synopsis}\n`, 'utf8');
        }
        if (input.pov !== undefined)
            fresh.editorial.pov = input.pov;
        if (input.tense !== undefined)
            fresh.editorial.tense = input.tense;
        if (input.dialoguePolicy !== undefined)
            fresh.editorial.dialoguePolicy = input.dialoguePolicy;
        if (input.chaptering !== undefined)
            fresh.editorial.chaptering = input.chaptering;
        if (input.targets !== undefined)
            fresh.targets = [...new Set(input.targets)];
        if (input.targetOptions !== undefined)
            fresh.targetOptions = { ...fresh.targetOptions, ...input.targetOptions };
        if (input.cover !== undefined) {
            fresh.cover = {
                masterPath: input.cover.masterPath !== undefined ? input.cover.masterPath : fresh.cover.masterPath,
                ebookPath: input.cover.ebookPath !== undefined ? input.cover.ebookPath : fresh.cover.ebookPath,
                serialPath: input.cover.serialPath !== undefined ? input.cover.serialPath : fresh.cover.serialPath,
                squarePath: input.cover.squarePath !== undefined ? input.cover.squarePath : fresh.cover.squarePath,
            };
        }
        if (input.orderedEpisodes !== undefined)
            fresh.source.orderedEpisodes = input.orderedEpisodes;
        if (input.series !== undefined)
            fresh.source.series = input.series;
        if (input.acceptedEdition !== undefined)
            fresh.source.acceptedEdition = input.acceptedEdition;
        fresh.revision += 1;
        fresh.updatedAt = nowIso();
        saveBook(ctx, relDir, fresh);
        return { status: 'updated', revision: fresh.revision, book: fresh };
    });
}
export function novelChapterWrite(raw) {
    const input = novelChapterWriteSchema.parse(raw);
    const ctx = resolveNovelContext({ workspace: input.workspace, channel: input.channel });
    const { book, relDir } = readBook(ctx, input.book);
    if (input.action === 'read') {
        if (!input.chapterId) {
            return {
                book: book.slug,
                revision: book.revision,
                chapters: book.chapters.map(c => ({
                    chapterId: c.chapterId,
                    order: c.order,
                    title: c.title,
                    part: c.part,
                    isPrologue: c.isPrologue,
                    bodySha256: c.bodySha256,
                    metrics: c.metrics,
                    status: c.status,
                })),
            };
        }
        const found = book.chapters.find(c => c.chapterId === input.chapterId);
        if (!found)
            throw new Error(`novel_chapter_not_found: ${input.chapterId}`);
        const onDisk = readChapterBody(ctx, relDir, found);
        if (!onDisk)
            throw new Error(`novel_chapter_file_missing: ${found.file}`);
        return {
            book: book.slug,
            revision: book.revision,
            chapter: found,
            body: onDisk.body,
            actualSha256: onDisk.actualSha256,
            manualEditDetected: onDisk.actualSha256 !== found.bodySha256,
        };
    }
    if (input.expectedBookRevision === undefined) {
        throw new Error('novel_expected_book_revision_required');
    }
    const lockDir = ensureSafeDir(ctx.workspace, `${relDir}/.work`);
    return withFileLock(path.join(lockDir, 'book.lock'), 'novel_book_busy', () => {
        const fresh = readBook(ctx, input.book).book;
        if (fresh.revision !== input.expectedBookRevision) {
            throw new Error(`novel_revision_conflict: expected ${input.expectedBookRevision}, current is ${fresh.revision}`);
        }
        if (input.action === 'reorder') {
            const ids = input.orderedChapterIds;
            if (!ids)
                throw new Error('novel_ordered_chapter_ids_required');
            if (ids.length !== fresh.chapters.length || new Set(ids).size !== fresh.chapters.length) {
                throw new Error('novel_reorder_mismatch: orderedChapterIds must list every existing chapterId exactly once');
            }
            const byId = new Map(fresh.chapters.map(c => [c.chapterId, c]));
            fresh.chapters = ids.map((id, idx) => {
                const entry = byId.get(id);
                if (!entry)
                    throw new Error(`novel_chapter_not_found: ${id}`);
                return { ...entry, order: idx + 1 };
            });
            fresh.revision += 1;
            fresh.updatedAt = nowIso();
            saveBook(ctx, relDir, fresh);
            return { status: 'reordered', revision: fresh.revision, chapters: fresh.chapters.map(c => ({ chapterId: c.chapterId, order: c.order, title: c.title })) };
        }
        if (input.action === 'delete') {
            if (!input.chapterId)
                throw new Error('novel_chapter_id_required');
            const idx = fresh.chapters.findIndex(c => c.chapterId === input.chapterId);
            if (idx < 0)
                throw new Error(`novel_chapter_not_found: ${input.chapterId}`);
            const target = fresh.chapters[idx];
            const onDisk = readChapterBody(ctx, relDir, target);
            if (onDisk && input.expectedSha256 && onDisk.actualSha256 !== input.expectedSha256) {
                throw new Error(`novel_chapter_sha_conflict: chapter on disk was modified (actual ${onDisk.actualSha256})`);
            }
            const absFile = assertSafeManagedPath(ctx.workspace, `${relDir}/${target.file}`, 'file', { mustExist: false });
            if (fs.existsSync(absFile))
                fs.rmSync(absFile);
            fresh.chapters.splice(idx, 1);
            fresh.chapters.forEach((c, i) => { c.order = i + 1; });
            fresh.revision += 1;
            fresh.updatedAt = nowIso();
            saveBook(ctx, relDir, fresh);
            return { status: 'deleted', revision: fresh.revision, deletedChapterId: target.chapterId };
        }
        // action === 'write'
        if (!input.body)
            throw new Error('novel_chapter_body_required');
        ensureSafeDir(ctx.workspace, `${relDir}/chapters`);
        const normalizedBody = input.body.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimEnd() + '\n';
        const newSha = sha256(normalizedBody);
        const metrics = measureNovelText(normalizedBody);
        const ts = nowIso();
        if (input.chapterId) {
            const existing = fresh.chapters.find(c => c.chapterId === input.chapterId);
            if (!existing)
                throw new Error(`novel_chapter_not_found: ${input.chapterId}`);
            const onDisk = readChapterBody(ctx, relDir, existing);
            const currentSha = onDisk?.actualSha256 ?? existing.bodySha256;
            if (input.expectedSha256 === undefined || input.expectedSha256 !== currentSha) {
                throw new Error(`novel_chapter_sha_conflict: supply current body sha256 (${currentSha}) to overwrite chapter ${existing.chapterId}; manual edits are preserved`);
            }
            const absFile = assertSafeManagedPath(ctx.workspace, `${relDir}/${existing.file}`, 'file', { mustExist: false });
            const tmp = `${absFile}.tmp-${process.pid}-${Date.now()}`;
            fs.writeFileSync(tmp, normalizedBody, 'utf8');
            fs.renameSync(tmp, absFile);
            if (input.title !== undefined)
                existing.title = input.title;
            if (input.part !== undefined)
                existing.part = input.part;
            if (input.isPrologue !== undefined)
                existing.isPrologue = input.isPrologue;
            if (input.authorNote !== undefined)
                existing.authorNote = input.authorNote;
            if (input.sourceSpans !== undefined)
                existing.sourceSpans = input.sourceSpans;
            if (input.status !== undefined)
                existing.status = input.status;
            existing.bodySha256 = newSha;
            existing.metrics = metrics;
            existing.updatedAt = ts;
            fresh.revision += 1;
            fresh.updatedAt = ts;
            saveBook(ctx, relDir, fresh);
            return { status: 'updated', revision: fresh.revision, chapter: existing };
        }
        // Creating a new chapter requires expectedSha256 === null (or omitted treated strictly if not null).
        if (input.expectedSha256 !== undefined && input.expectedSha256 !== null) {
            throw new Error('novel_new_chapter_requires_null_sha256');
        }
        if (!input.title)
            throw new Error('novel_chapter_title_required');
        const chapterId = randomUUID();
        const relFile = `chapters/${chapterId}.md`;
        const absFile = assertSafeManagedPath(ctx.workspace, `${relDir}/${relFile}`, 'file', { mustExist: false });
        fs.writeFileSync(absFile, normalizedBody, 'utf8');
        const order = input.order && input.order <= fresh.chapters.length ? input.order : fresh.chapters.length + 1;
        const entry = {
            chapterId,
            order,
            file: relFile,
            title: input.title,
            part: input.part ?? null,
            isPrologue: Boolean(input.isPrologue),
            sourceSpans: input.sourceSpans ?? [],
            authorNote: input.authorNote ?? null,
            bodySha256: newSha,
            metrics,
            status: input.status ?? 'draft',
            updatedAt: ts,
        };
        fresh.chapters.splice(order - 1, 0, entry);
        fresh.chapters.forEach((c, idx) => { c.order = idx + 1; });
        fresh.revision += 1;
        fresh.updatedAt = ts;
        saveBook(ctx, relDir, fresh);
        return { status: 'created', revision: fresh.revision, chapter: entry };
    });
}
export function novelCheck(raw) {
    const input = novelCheckSchema.parse(raw);
    const ctx = resolveNovelContext({ workspace: input.workspace, channel: input.channel });
    const { book, relDir } = readBook(ctx, input.book);
    const targets = input.targets?.length ? [...new Set(input.targets)] : book.targets;
    const findings = [];
    if (!book.chapters.length) {
        findings.push({
            code: 'no_chapters',
            severity: 'error',
            scope: 'localPackage',
            chapterId: null,
            evidence: {},
            remediation: 'Draft and save at least one chapter with novel_chapter_write before packaging.',
        });
    }
    const chapterDigests = [];
    const episodeSlugs = book.source.orderedEpisodes.filter(s => s.length >= 4);
    for (const ch of [...book.chapters].sort((a, b) => a.order - b.order)) {
        const onDisk = readChapterBody(ctx, relDir, ch);
        if (!onDisk) {
            findings.push({
                code: 'chapter_file_missing',
                severity: 'error',
                scope: 'localPackage',
                chapterId: ch.chapterId,
                evidence: { file: ch.file, order: ch.order },
                remediation: `Restore or rewrite missing chapter file ${ch.file}.`,
            });
            continue;
        }
        chapterDigests.push({ chapterId: ch.chapterId, order: ch.order, sha256: onDisk.actualSha256 });
        if (onDisk.actualSha256 !== ch.bodySha256) {
            findings.push({
                code: 'manual_edit_unrecorded',
                severity: 'warning',
                scope: 'editorial',
                chapterId: ch.chapterId,
                evidence: { recordedSha256: ch.bodySha256, actualSha256: onDisk.actualSha256 },
                remediation: 'Read back the chapter and re-save via novel_chapter_write or re-sync metrics before final packaging.',
            });
        }
        // Structural leak checks (errors — never brittle creative vocabulary bans).
        if (/\{\{dialogue:[^}]+\}\}/.test(onDisk.body)) {
            findings.push({
                code: 'unresolved_dialogue_placeholder',
                severity: 'error',
                scope: 'localPackage',
                chapterId: ch.chapterId,
                evidence: { order: ch.order, title: ch.title },
                remediation: 'Replace all {{dialogue:...}} placeholders with adapted novel prose.',
            });
        }
        if (/^```(?:scenario-json|synopsis-json)/m.test(onDisk.body)) {
            findings.push({
                code: 'internal_contract_block_leaked',
                severity: 'error',
                scope: 'localPackage',
                chapterId: ch.chapterId,
                evidence: { order: ch.order, title: ch.title },
                remediation: 'Remove internal scenario-json / synopsis-json code blocks from novel prose.',
            });
        }
        if (/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(onDisk.body)) {
            findings.push({
                code: 'illegal_xml_control_character',
                severity: 'error',
                scope: 'localPackage',
                chapterId: ch.chapterId,
                evidence: { order: ch.order, title: ch.title },
                remediation: 'Strip non-printable XML 1.0 control characters from chapter text.',
            });
        }
        for (const slug of episodeSlugs) {
            const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            if (new RegExp(`(?:^|[^a-z0-9-])${escaped}(?:$|[^a-z0-9-])`, 'i').test(onDisk.body + '\n' + ch.title)) {
                findings.push({
                    code: 'internal_episode_slug_leaked',
                    severity: 'error',
                    scope: 'localPackage',
                    chapterId: ch.chapterId,
                    evidence: { order: ch.order, leakedSlug: slug },
                    remediation: `Remove internal episode identifier "${slug}" from public chapter title or prose.`,
                });
            }
        }
        // Contextual editorial warnings (never hard execution gates).
        if (/^\s*(?:SHOT\s*\d+|SCENE\s*\d+|CAMERA:|ANGLE:|\[(?:CU|MCU|MS|WS|ECU|PAN|DOLLY|TILT)\])/im.test(onDisk.body)) {
            findings.push({
                code: 'possible_script_direction_jargon',
                severity: 'warning',
                scope: 'editorial',
                chapterId: ch.chapterId,
                evidence: { order: ch.order, title: ch.title },
                remediation: 'Review script/camera cues in chapter prose and rewrite them into narrative description.',
            });
        }
    }
    const staleEpisodes = detectStaleEpisodes(ctx, book);
    if (staleEpisodes.length) {
        findings.push({
            code: 'stale_source_episodes',
            severity: 'warning',
            scope: 'editorial',
            chapterId: null,
            evidence: { staleEpisodes },
            remediation: 'One or more source episodes changed after book initialization; review affected chapters for canon drift.',
        });
    }
    // Validate configured covers at byte level.
    const coverCache = new Map();
    const loadCover = (relPath) => {
        if (!relPath)
            return null;
        if (coverCache.has(relPath))
            return coverCache.get(relPath);
        try {
            const meta = resolveCoverMeta(ctx, relDir, relPath);
            coverCache.set(relPath, meta);
            return meta;
        }
        catch (err) {
            findings.push({
                code: 'cover_invalid',
                severity: 'error',
                scope: 'localPackage',
                chapterId: null,
                evidence: { path: relPath, error: err instanceof Error ? err.message : String(err) },
                remediation: 'Provide a valid PNG, JPEG, or WebP cover whose bytes match its file extension.',
            });
            coverCache.set(relPath, null);
            return null;
        }
    };
    const readiness = {};
    readiness.epubConformance = 'unchecked';
    // Validate primary ebook/master cover upfront even if no platform target selects it.
    loadCover(book.cover.ebookPath ?? book.cover.masterPath);
    for (const target of targets) {
        const opt = book.targetOptions[target];
        const coverRel = opt?.coverPath ??
            (target === 'kdp' || target === 'epub-generic'
                ? book.cover.ebookPath ?? book.cover.masterPath
                : target === 'postype' || target === 'patreon' || target === 'substack'
                    ? book.cover.squarePath ?? book.cover.masterPath
                    : book.cover.serialPath ?? book.cover.masterPath);
        const coverMeta = loadCover(coverRel);
        const res = evaluatePlatformReadiness({
            target,
            language: book.metadata.language,
            chapters: book.chapters.map(c => ({
                chapterId: c.chapterId,
                order: c.order,
                title: c.title,
                isPrologue: c.isPrologue,
                metrics: c.metrics,
            })),
            provenance: book.provenance,
            agreements: book.agreements,
            distributionInventory: book.distributionInventory,
            coverMeta: coverMeta
                ? { width: coverMeta.width, height: coverMeta.height, mimeType: coverMeta.mimeType, bytes: coverMeta.bytes, path: coverMeta.path }
                : null,
            program: opt?.program ?? null,
        });
        readiness[target] = res.status;
        findings.push(...res.findings);
    }
    const localErrors = findings.some(f => f.scope === 'localPackage' && f.severity === 'error');
    const editorialWarnings = findings.some(f => f.scope === 'editorial' && (f.severity === 'warning' || f.severity === 'error'));
    readiness.editorial = editorialWarnings || book.provenance.humanReview === 'pending' ? 'review_required' : 'ready';
    readiness.localPackage = localErrors ? 'blocked' : 'ready';
    const manuscriptDigest = sha256(JSON.stringify({ revision: book.revision, chapters: chapterDigests }));
    return {
        workspace: ctx.workspace,
        channel: ctx.channel,
        book: book.slug,
        bookRevision: book.revision,
        sourceDigest: book.source.sourceDigest,
        manuscriptDigest,
        readiness,
        findings,
    };
}
export function novelPackage(raw) {
    const input = novelPackageSchema.parse(raw);
    const ctx = resolveNovelContext({ workspace: input.workspace, channel: input.channel });
    const { book, relDir } = readBook(ctx, input.book);
    const targets = input.targets?.length ? [...new Set(input.targets)] : book.targets;
    const checkResult = novelCheck({ workspace: ctx.workspace, channel: ctx.channel, book: book.slug, targets });
    if (checkResult.readiness.localPackage === 'blocked') {
        const errors = checkResult.findings.filter(f => f.scope === 'localPackage' && f.severity === 'error');
        throw new Error(`novel_package_blocked: fix localPackage errors first (${errors.map(e => e.code).join(', ')})`);
    }
    const sortedChapters = [...book.chapters].sort((a, b) => a.order - b.order);
    const loadedChapters = sortedChapters.map(ch => {
        const onDisk = readChapterBody(ctx, relDir, ch);
        if (!onDisk)
            throw new Error(`novel_chapter_file_missing: ${ch.file}`);
        return {
            chapterId: ch.chapterId,
            order: ch.order,
            title: ch.title,
            part: ch.part,
            markdown: onDisk.body,
            authorNote: ch.authorNote,
            sha256: onDisk.actualSha256,
            metrics: measureNovelText(onDisk.body),
        };
    });
    const ebookCoverPath = book.cover.ebookPath ?? book.cover.masterPath;
    const ebookCover = resolveCoverMeta(ctx, relDir, ebookCoverPath);
    const builtAt = nowIso();
    const stamp = builtAt.replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const releaseId = input.releaseLabel
        ? `${input.releaseLabel}-${stamp}`
        : `r${book.revision}-${stamp}-${randomUUID().slice(0, 8)}`;
    const workDir = ensureSafeDir(ctx.workspace, `${relDir}/.work`);
    const distDir = ensureSafeDir(ctx.workspace, `${relDir}/dist`);
    const stagingRel = `${relDir}/.work/stage-${releaseId}`;
    const stagingDir = ensureSafeDir(ctx.workspace, stagingRel);
    const finalDir = assertSafeManagedPath(ctx.workspace, `${relDir}/dist/${releaseId}`, 'directory', { mustExist: false });
    const artifacts = [];
    const writeArtifact = (relativePath, data, kind) => {
        const abs = assertSafeManagedPath(stagingDir, relativePath, 'file', { mustExist: false });
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
        fs.writeFileSync(abs, buf);
        artifacts.push({ path: relativePath, sha256: sha256(buf), bytes: buf.length, kind });
    };
    try {
        // 1. Generic EPUB 3.3
        const genericEpub = buildEpub({
            identifier: book.metadata.identifier,
            title: book.metadata.title,
            subtitle: book.metadata.subtitle,
            author: book.metadata.author,
            language: book.metadata.language,
            publisher: book.metadata.publisher,
            rights: book.metadata.rights,
            description: book.metadata.synopsis,
            modifiedIso: builtAt,
            chapters: loadedChapters.map(c => ({ id: c.chapterId, order: c.order, title: c.title, part: c.part, markdown: c.markdown })),
            cover: ebookCover ? { bytes: ebookCover.bytesBuffer, alt: `${book.metadata.title} cover` } : null,
            omitHtmlCoverPage: false,
        });
        writeArtifact(`${book.slug}.epub`, genericEpub.bytes, 'epub-generic');
        // 2. Offline sanitized HTML reader preview
        if (input.includeOfflineReader) {
            const readerHtml = buildOfflineReaderHtml({
                identifier: book.metadata.identifier,
                title: book.metadata.title,
                subtitle: book.metadata.subtitle,
                author: book.metadata.author,
                language: book.metadata.language,
                description: book.metadata.synopsis,
                chapters: loadedChapters.map(c => ({ id: c.chapterId, order: c.order, title: c.title, part: c.part, markdown: c.markdown })),
            });
            writeArtifact('reader.html', readerHtml, 'offline-reader');
        }
        // 3. Per-platform release bundles (skip blocked targets cleanly without poisoning local artifacts).
        const exportedPlatforms = [];
        const skippedBlockedPlatforms = [];
        for (const target of targets) {
            if (target === 'epub-generic') {
                exportedPlatforms.push(target);
                continue;
            }
            if (checkResult.readiness[target] === 'blocked') {
                skippedBlockedPlatforms.push({
                    platform: target,
                    reasons: checkResult.findings.filter(f => f.scope === target && f.severity === 'error').map(f => f.code),
                });
                continue;
            }
            if (target === 'kdp') {
                // KDP recommends omitting an extra XHTML cover page so marketing + internal cover don't duplicate.
                const kdpEpub = buildEpub({
                    identifier: book.metadata.identifier,
                    title: book.metadata.title,
                    subtitle: book.metadata.subtitle,
                    author: book.metadata.author,
                    language: book.metadata.language,
                    publisher: book.metadata.publisher,
                    rights: book.metadata.rights,
                    description: book.metadata.synopsis,
                    modifiedIso: builtAt,
                    chapters: loadedChapters.map(c => ({ id: c.chapterId, order: c.order, title: c.title, part: c.part, markdown: c.markdown })),
                    cover: ebookCover ? { bytes: ebookCover.bytesBuffer, alt: `${book.metadata.title} cover` } : null,
                    omitHtmlCoverPage: true,
                });
                writeArtifact(`kdp/${book.slug}.epub`, kdpEpub.bytes, 'epub-kdp');
            }
            const platformFiles = buildPlatformExportFiles(target, {
                title: book.metadata.title,
                subtitle: book.metadata.subtitle,
                author: book.metadata.author,
                language: book.metadata.language,
                synopsis: book.metadata.synopsis,
                tags: book.metadata.tags,
                provenance: book.provenance,
            }, loadedChapters);
            for (const f of platformFiles)
                writeArtifact(f.relativePath, f.content, `platform-${target}`);
            exportedPlatforms.push(target);
        }
        const releaseDigest = sha256(JSON.stringify({
            bookId: book.bookId,
            bookRevision: book.revision,
            manuscriptDigest: checkResult.manuscriptDigest,
            artifacts: artifacts.map(a => ({ path: a.path, sha256: a.sha256, bytes: a.bytes })),
        }));
        const manifest = {
            schemaVersion: 1,
            releaseId,
            releaseDigest,
            builtAt,
            bookId: book.bookId,
            slug: book.slug,
            editionId: book.editionId,
            bookRevision: book.revision,
            sourceDigest: book.source.sourceDigest,
            manuscriptDigest: checkResult.manuscriptDigest,
            generatorVersion: EPUB_GENERATOR_VERSION,
            platformProfileVersion: PLATFORM_PROFILE_VERSION,
            provenance: book.provenance,
            exportedPlatforms,
            skippedBlockedPlatforms,
            validation: {
                readiness: checkResult.readiness,
                epubConformance: 'unchecked',
                kindleConversionReviewed: false,
                appleDeliveryValidated: false,
            },
            chapters: loadedChapters.map(c => ({
                chapterId: c.chapterId,
                order: c.order,
                title: c.title,
                sha256: c.sha256,
                charsNoSpaces: c.metrics.charsNoSpaces,
                words: c.metrics.words,
            })),
            artifacts,
        };
        writeArtifact('manifest.json', JSON.stringify(manifest, null, 2) + '\n', 'manifest');
        // Atomic finalization: rename completed staging directory into immutable dist/<release-id>.
        fs.renameSync(stagingDir, finalDir);
        withFileLock(path.join(workDir, 'book.lock'), 'novel_book_busy', () => {
            const fresh = readBook(ctx, book.slug).book;
            fresh.latestReleaseId = releaseId;
            fresh.updatedAt = nowIso();
            saveBook(ctx, relDir, fresh);
        });
        return {
            status: 'packaged',
            releaseId,
            releaseDir: path.join(distDir, releaseId),
            releaseDigest,
            exportedPlatforms,
            skippedBlockedPlatforms,
            artifacts,
            validation: manifest.validation,
        };
    }
    catch (err) {
        fs.rmSync(stagingDir, { recursive: true, force: true });
        throw err;
    }
}
// ── Crash-Safe Release Ledger (P0-5, P0-6, P0-7) ─────────────────────────────
function readReleaseLedger(ctx, relDir, book) {
    const file = safeReadText(ctx.workspace, `${relDir}/.work/release-state.json`);
    if (!file) {
        return { schemaVersion: 1, bookId: book.bookId, slug: book.slug, updatedAt: nowIso(), works: {}, operations: [] };
    }
    return JSON.parse(file.content);
}
function renderPublishLogMarkdown(book, ledger) {
    const lines = [
        `<!-- Generated read-only projection from .work/release-state.json; do not edit manually -->`,
        `# Publish Log — ${book.metadata.title} (\`${book.slug}\`)`,
        '',
        `- **Book ID:** \`${book.bookId}\``,
        `- **Latest Release:** \`${book.latestReleaseId ?? 'none'}\``,
        `- **Updated:** ${ledger.updatedAt}`,
        '',
        '## Registered Platform Works',
        '',
    ];
    const workEntries = Object.entries(ledger.works);
    if (!workEntries.length) {
        lines.push('_No platform works recorded yet._', '');
    }
    else {
        lines.push('| Platform | Account | Remote Work ID | URL | Updated |', '| --- | --- | --- | --- | --- |');
        for (const [platform, w] of workEntries) {
            if (!w)
                continue;
            lines.push(`| ${platform} | ${w.accountId ?? '—'} | ${w.remoteWorkId ?? '—'} | ${w.remoteWorkUrl ?? '—'} | ${w.updatedAt} |`);
        }
        lines.push('');
    }
    lines.push('## Release Operations', '');
    if (!ledger.operations.length) {
        lines.push('_No release operations recorded yet._', '');
    }
    else {
        lines.push('| Operation ID | Release | Platform | Action | Chapter | Visibility | Status | Updated |', '| --- | --- | --- | --- | --- | --- | --- | --- |');
        for (const op of ledger.operations) {
            lines.push(`| \`${op.operationId.slice(0, 8)}\` | \`${op.releaseId}\` | ${op.platform} | ${op.action} | ${op.chapterId ? `\`${op.chapterId.slice(0, 8)}\`` : 'book'} | ${op.visibility} | **${op.status}** | ${op.updatedAt} |`);
        }
        lines.push('');
    }
    return lines.join('\n');
}
function persistReleaseLedger(ctx, relDir, book, ledger, event) {
    const workDir = ensureSafeDir(ctx.workspace, `${relDir}/.work`);
    ledger.updatedAt = nowIso();
    atomicJson(path.join(workDir, 'release-state.json'), ledger);
    const eventsPath = assertSafeManagedPath(ctx.workspace, `${relDir}/.work/release-events.jsonl`, 'file', { mustExist: false });
    fs.appendFileSync(eventsPath, JSON.stringify({ at: ledger.updatedAt, ...event }) + '\n', 'utf8');
    const logPath = assertSafeManagedPath(ctx.workspace, `${relDir}/publish-log.md`, 'file', { mustExist: false });
    fs.writeFileSync(logPath, renderPublishLogMarkdown(book, ledger), 'utf8');
}
export function novelRelease(raw) {
    const input = novelReleaseSchema.parse(raw);
    const ctx = resolveNovelContext({ workspace: input.workspace, channel: input.channel });
    const { book, relDir } = readBook(ctx, input.book);
    if (input.action === 'read') {
        const ledger = readReleaseLedger(ctx, relDir, book);
        return {
            book: book.slug,
            latestReleaseId: book.latestReleaseId,
            works: ledger.works,
            operations: ledger.operations,
            unresolvedUnknown: ledger.operations.filter(op => op.status === 'unknown').map(op => op.operationId),
        };
    }
    const workDir = ensureSafeDir(ctx.workspace, `${relDir}/.work`);
    return withFileLock(path.join(workDir, 'release.lock'), 'novel_release_busy', () => {
        const ledger = readReleaseLedger(ctx, relDir, book);
        if (input.action === 'prepare') {
            if (!input.platform)
                throw new Error('novel_release_platform_required');
            const releaseId = input.releaseId || book.latestReleaseId;
            if (!releaseId)
                throw new Error('novel_release_package_required: run novel_package first');
            const manifestFile = safeReadText(ctx.workspace, `${relDir}/dist/${releaseId}/manifest.json`);
            if (!manifestFile)
                throw new Error(`novel_release_manifest_missing: ${releaseId}`);
            const manifest = JSON.parse(manifestFile.content);
            if (!manifest.exportedPlatforms.includes(input.platform)) {
                throw new Error(`novel_release_platform_not_in_package: ${input.platform} was not exported in release ${releaseId}`);
            }
            // P0-7: Refuse creating a new operation if an ambiguous `unknown` op exists for the same platform+chapter.
            const blockingUnknown = ledger.operations.find(op => op.platform === input.platform && op.chapterId === (input.chapterId ?? null) && op.status === 'unknown');
            if (blockingUnknown) {
                throw new Error(`novel_release_unknown_pending: operation ${blockingUnknown.operationId} has status "unknown" — reconcile remote state before retrying`);
            }
            let payloadSha = manifest.releaseDigest;
            if (input.chapterId) {
                const ch = manifest.chapters.find(c => c.chapterId === input.chapterId);
                if (!ch)
                    throw new Error(`novel_release_chapter_not_in_manifest: ${input.chapterId}`);
                payloadSha = ch.sha256;
            }
            const profile = PLATFORM_PROFILES[input.platform];
            const opAction = input.operationAction ?? (profile.releaseAutomation === 'manual_only' ? 'manual_handoff' : 'upload_draft');
            const op = {
                operationId: randomUUID(),
                releaseId,
                releaseDigest: manifest.releaseDigest,
                platform: input.platform,
                accountId: input.accountId ?? ledger.works[input.platform]?.accountId ?? null,
                publicationId: input.publicationId ?? ledger.works[input.platform]?.publicationId ?? null,
                remoteWorkId: input.remoteWorkId ?? ledger.works[input.platform]?.remoteWorkId ?? null,
                remoteWorkUrl: input.remoteWorkUrl ?? ledger.works[input.platform]?.remoteWorkUrl ?? null,
                chapterId: input.chapterId ?? null,
                action: opAction,
                payloadSha256: payloadSha,
                approvalReference: input.approvalReference ?? null,
                visibility: input.visibility ?? 'draft',
                audienceIds: input.audienceIds ?? [],
                notifications: input.notifications ?? { email: false, push: false },
                scheduledAt: input.scheduledAt ?? null,
                timeZone: input.timeZone ?? 'Asia/Seoul',
                status: 'prepared',
                createdAt: nowIso(),
                updatedAt: nowIso(),
                attempts: [{ at: nowIso(), status: 'prepared', note: input.note || 'Prepared release intent from immutable manifest.' }],
                observedRemoteState: null,
            };
            ledger.operations.push(op);
            persistReleaseLedger(ctx, relDir, book, ledger, { type: 'prepare', operationId: op.operationId, platform: op.platform });
            return {
                status: 'prepared',
                platformCapability: {
                    releaseAutomation: profile.releaseAutomation,
                    browserAccess: profile.browserAccess,
                    policyVerifiedAt: profile.policyVerifiedAt,
                },
                operation: op,
            };
        }
        if (!input.operationId)
            throw new Error('novel_release_operation_id_required');
        const op = ledger.operations.find(o => o.operationId === input.operationId);
        if (!op)
            throw new Error(`novel_release_operation_not_found: ${input.operationId}`);
        if (input.action === 'reserve') {
            if (op.status === 'unknown') {
                throw new Error('novel_release_unknown_blocked: cannot re-reserve an unknown operation; reconcile first');
            }
            if (op.status !== 'prepared' && op.status !== 'authorized') {
                throw new Error(`novel_release_invalid_transition: cannot reserve from ${op.status}`);
            }
            const profile = PLATFORM_PROFILES[op.platform];
            if (op.action !== 'manual_handoff' && (profile.releaseAutomation === 'manual_only' || profile.draftAutomation === 'unsupported')) {
                throw new Error(`novel_release_automation_unsupported: ${profile.label} requires manual release (${profile.browserAccess}); use manual_handoff + record_manual_outcome`);
            }
            if (!input.approvalReference && !op.approvalReference) {
                throw new Error('novel_release_approval_reference_required: bind an explicit external approval reference before reserving');
            }
            if (input.approvalReference)
                op.approvalReference = input.approvalReference;
            op.status = 'submitting';
            op.updatedAt = nowIso();
            op.attempts.push({ at: op.updatedAt, status: 'submitting', note: input.note || 'Reserved external release attempt.' });
            persistReleaseLedger(ctx, relDir, book, ledger, { type: 'reserve', operationId: op.operationId });
            return { status: 'submitting', operation: op };
        }
        if (input.action === 'record_manual_outcome' || input.action === 'record_observation' || input.action === 'reconcile') {
            if (!input.observedStatus)
                throw new Error('novel_release_observed_status_required');
            if (input.action === 'reconcile' && op.status !== 'unknown' && op.status !== 'submitting') {
                throw new Error(`novel_release_reconcile_invalid: operation is ${op.status}, expected unknown or submitting`);
            }
            if (input.accountId)
                op.accountId = input.accountId;
            if (input.publicationId)
                op.publicationId = input.publicationId;
            if (input.remoteWorkId)
                op.remoteWorkId = input.remoteWorkId;
            if (input.remoteWorkUrl)
                op.remoteWorkUrl = input.remoteWorkUrl;
            if (input.observedRemoteState)
                op.observedRemoteState = input.observedRemoteState;
            op.status = input.observedStatus;
            op.updatedAt = nowIso();
            op.attempts.push({
                at: op.updatedAt,
                status: op.status,
                note: input.note || `Recorded ${input.action} -> ${op.status}`,
                remoteUrl: input.remoteChapterUrl ?? input.remoteWorkUrl ?? null,
            });
            if (op.remoteWorkId || op.remoteWorkUrl || op.accountId) {
                ledger.works[op.platform] = {
                    accountId: op.accountId,
                    publicationId: op.publicationId,
                    remoteWorkId: op.remoteWorkId,
                    remoteWorkUrl: op.remoteWorkUrl,
                    updatedAt: op.updatedAt,
                };
            }
            persistReleaseLedger(ctx, relDir, book, ledger, { type: input.action, operationId: op.operationId, status: op.status });
            return { status: op.status, operation: op };
        }
        if (input.action === 'cancel_pending') {
            if (op.status !== 'prepared' && op.status !== 'authorized') {
                throw new Error(`novel_release_cancel_invalid: cannot cancel operation in status ${op.status}`);
            }
            op.status = 'cancelled';
            op.updatedAt = nowIso();
            op.attempts.push({ at: op.updatedAt, status: 'cancelled', note: input.note || 'Cancelled pending release operation.' });
            persistReleaseLedger(ctx, relDir, book, ledger, { type: 'cancel_pending', operationId: op.operationId });
            return { status: 'cancelled', operation: op };
        }
        throw new Error(`novel_release_unsupported_action: ${String(input.action)}`);
    });
}
// ── MCP Tool Definitions & Routes ────────────────────────────────────────────
export const NOVEL_TOOLS = [
    {
        name: 'novel_source_collect',
        title: 'Collect episode canon for a novel',
        description: 'Read channel profile, explicit ordered episodes (or approved series memory history), cast identities, and POV-safe character memory into a compilation packet. Classifies each episode source, strips hidden HTML comments, excludes CTA events, and reports contract or dialogue anomalies without mutating files.',
        inputSchema: zodToJsonSchema(novelSourceCollectSchema, { $refStrategy: 'none' }),
        annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
        name: 'novel_manage',
        title: 'Manage novel metadata, bible and rights',
        description: 'Initialize, inspect, list, or update a channel novel under data/<channel>/novels/<book>. Stores schema-v1 book.json, continuity bible.md, synopsis.md, immutable-history AI provenance, rights agreements, and external distribution inventory with optimistic revision locking.',
        inputSchema: zodToJsonSchema(novelManageSchema, { $refStrategy: 'none' }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    {
        name: 'novel_chapter_write',
        title: 'Read, write or reorder novel chapters',
        description: 'Create, read, update, reorder, or delete novel chapters stored under chapters/<chapterId>.md with stable UUID identities, Unicode grapheme/non-space character metrics, and optimistic book-revision plus SHA-256 locking so manual edits are never silently overwritten.',
        inputSchema: zodToJsonSchema(novelChapterWriteSchema, { $refStrategy: 'none' }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    {
        name: 'novel_check',
        title: 'Check novel readiness and platform rules',
        description: 'Evaluate editorial status, local packaging integrity, cover byte/MIME validity, AI provenance disclosures, rights/exclusivity conflicts, and dated platform policies (Munpia, Novelpia, Naver Challenge, Postype, Royal Road, Patreon, Substack, Amazon KDP). Read-only; blocked platforms never stop local EPUB builds.',
        inputSchema: zodToJsonSchema(novelCheckSchema, { $refStrategy: 'none' }),
        annotations: { readOnlyHint: true, openWorldHint: false },
    },
    {
        name: 'novel_package',
        title: 'Build immutable EPUB 3.3 and bundles',
        description: 'Atomically build an immutable novel release under dist/<release-id>/ containing a pure-Node EPUB 3.3 archive, sanitized offline HTML reader preview, per-platform serial/KDP handoff bundles for non-blocked targets, and a SHA-256 release manifest.',
        inputSchema: zodToJsonSchema(novelPackageSchema, { $refStrategy: 'none' }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    {
        name: 'novel_release',
        title: 'Track novel release handoffs and state',
        description: 'Manage crash-safe novel release intents, manual handoff outcomes, and remote reconciliation in .work/release-state.json with a read-only publish-log.md projection. Enforces platform automation limits and blocks automatic retries after ambiguous unknown states.',
        inputSchema: zodToJsonSchema(novelReleaseSchema, { $refStrategy: 'none' }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
];
const jsonResult = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] });
export const NOVEL_ROUTES = {
    novel_source_collect: async (args) => jsonResult(collectNovelSources(novelSourceCollectSchema.parse(args))),
    novel_manage: async (args) => jsonResult(novelManage(args)),
    novel_chapter_write: async (args) => jsonResult(novelChapterWrite(args)),
    novel_check: async (args) => jsonResult(novelCheck(args)),
    novel_package: async (args) => jsonResult(novelPackage(args)),
    novel_release: async (args) => jsonResult(novelRelease(args)),
};
