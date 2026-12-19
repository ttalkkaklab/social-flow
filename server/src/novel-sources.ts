import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as nodeModule from 'node:module';
import * as path from 'node:path';
import { manageProject } from './project.js';
import { PLUGIN_ROOT } from './storyboard.js';

const load = nodeModule.createRequire(import.meta.url);
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const MAX_READ_BYTES = 10 * 1024 * 1024;

export interface NovelContext {
  workspace: string;
  channel: string;
  channelDir: string;
  episodesDir: string;
  novelsDir: string;
  assetsDir: string;
  profilePath: string;
  defaultLanguage: string;
}

export type EpisodeSourceClass =
  | 'reviewed_story'
  | 'legacy_prose'
  | 'legacy_board_only'
  | 'partial'
  | 'missing'
  | 'invalid';

export interface SourceAnomaly {
  code: string;
  severity: 'error' | 'warning';
  episode: string;
  detail: string;
}

export interface CollectedEvent {
  beatIndex: number;
  beatItem: string;
  key: string | null;
  kind: string;
  speaker: string | null;
  characterId: string | null;
  text: string;
  isCta: boolean;
  private: boolean;
}

export interface CollectedEpisode {
  topic: string;
  classification: EpisodeSourceClass;
  title: string | null;
  language: string | null;
  storyStages: Record<string, string> | null;
  synopsisProse: string | null;
  scenarioProse: string | null;
  events: CollectedEvent[];
  castIds: string[];
  hasScenesJs: boolean;
  sourceHashes: Record<string, string>;
  anomalies: SourceAnomaly[];
}

export interface CollectedCharacter {
  id: string;
  name: string;
  summary: string | null;
  sourcePath: string;
  sha256: string;
}

export interface MemorySlice {
  series: string;
  acceptedEdition: string | null;
  episodesInCanon: Array<{ episode: string; revision: string; start: number; end: number }>;
  povHolder: string | null;
  knowledgeBefore: number | null;
  coverage: 'empty' | 'partial' | 'recorded';
  claims: Array<{
    at: number;
    slot: string;
    holder: string | null;
    persona: string;
    kind: string;
    text: string;
    unknown?: string;
  }>;
}

export interface NovelSourcePacket {
  workspace: string;
  channel: string;
  defaultLanguage: string;
  orderingBasis: 'explicit' | 'approved_series_history';
  profileSummary: {
    name: string | null;
    language: string | null;
    tone: string | null;
    audience: string | null;
    sha256: string | null;
  };
  episodes: CollectedEpisode[];
  characters: CollectedCharacter[];
  memory: MemorySlice | null;
  anomalies: SourceAnomaly[];
  sourceDigest: string;
}

function sha256(bytes: Buffer | string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Guard every component from `root` to `relativeTarget` against traversal, absolute child paths,
 * symbolic links, dangling links, and unexpected file types (P0-3).
 */
export function assertSafeManagedPath(
  root: string,
  relativeTarget: string,
  expectedType: 'file' | 'directory',
  { mustExist = false }: { mustExist?: boolean } = {},
): string {
  if (!path.isAbsolute(root)) throw new Error('novel_path_root_not_absolute');
  if (typeof relativeTarget !== 'string' || !relativeTarget || path.isAbsolute(relativeTarget) || relativeTarget.includes('\0')) {
    throw new Error(`novel_path_invalid: ${relativeTarget}`);
  }
  const realRoot = fs.realpathSync(root);
  const parts = relativeTarget.split('/').filter(Boolean);
  if (!parts.length || parts.some(part => part === '.' || part === '..')) {
    throw new Error(`novel_path_traversal: ${relativeTarget}`);
  }
  let cursor = realRoot;
  for (let i = 0; i < parts.length; i++) {
    cursor = path.join(cursor, parts[i]);
    const isLast = i === parts.length - 1;
    let st: fs.Stats;
    try {
      st = fs.lstatSync(cursor);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        if (mustExist) throw new Error(`novel_path_missing: ${relativeTarget}`);
        // Remaining segments do not exist yet, and every existing ancestor was verified.
        return path.join(realRoot, ...parts);
      }
      throw err;
    }
    if (st.isSymbolicLink()) throw new Error(`novel_path_symlink: ${relativeTarget}`);
    if (isLast) {
      if (expectedType === 'directory' && !st.isDirectory()) throw new Error(`novel_path_not_directory: ${relativeTarget}`);
      if (expectedType === 'file' && !st.isFile()) throw new Error(`novel_path_not_file: ${relativeTarget}`);
    } else if (!st.isDirectory()) {
      throw new Error(`novel_path_parent_not_directory: ${relativeTarget}`);
    }
  }
  const finalReal = fs.realpathSync(cursor);
  if (finalReal !== realRoot && !finalReal.startsWith(realRoot + path.sep)) {
    throw new Error(`novel_path_escaped: ${relativeTarget}`);
  }
  return finalReal;
}

export function safeReadText(root: string, relativeFile: string, maxBytes = MAX_READ_BYTES): { content: string; sha256: string } | null {
  let target: string;
  try {
    target = assertSafeManagedPath(root, relativeFile, 'file', { mustExist: true });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('novel_path_missing:')) return null;
    throw err;
  }
  const st = fs.lstatSync(target);
  if (st.size > maxBytes) throw new Error(`novel_file_too_large: ${relativeFile} (${st.size} bytes)`);
  const bytes = fs.readFileSync(target);
  return { content: bytes.toString('utf8'), sha256: sha256(bytes) };
}

/**
 * Resolve a novel workspace safely without requiring `novels/` to pre-exist in `project-settings.js` (P0-3).
 * Rejects relative workspace paths, channel mismatches, symlinks, and missing project configuration.
 */
export function resolveNovelContext(input: { workspace: string; channel?: string }): NovelContext {
  if (typeof input.workspace !== 'string' || !path.isAbsolute(input.workspace)) {
    throw new Error('novel_workspace_must_be_absolute');
  }
  const wsStat = fs.lstatSync(input.workspace, { throwIfNoEntry: false });
  if (!wsStat || wsStat.isSymbolicLink() || !wsStat.isDirectory()) {
    throw new Error('novel_workspace_invalid');
  }
  const workspace = fs.realpathSync(input.workspace);
  const status = manageProject({ action: 'status', workspace }) as {
    status?: string;
    missing?: string[];
    config?: {
      project?: { channel?: string };
      languages?: { speech?: string };
    };
  };
  const configuredChannel = status.config?.project?.channel;
  if (!configuredChannel || !SLUG_RE.test(configuredChannel)) {
    throw new Error('novel_project_unconfigured: run project-init before compiling novels');
  }
  if (input.channel && input.channel !== configuredChannel) {
    throw new Error(`novel_channel_mismatch: requested "${input.channel}" but workspace is configured for "${configuredChannel}"`);
  }
  const channelDir = assertSafeManagedPath(workspace, `data/${configuredChannel}`, 'directory', { mustExist: true });
  const episodesDir = assertSafeManagedPath(workspace, `data/${configuredChannel}/episodes`, 'directory', { mustExist: true });
  const novelsDir = assertSafeManagedPath(workspace, `data/${configuredChannel}/novels`, 'directory', { mustExist: false });
  const assetsDir = assertSafeManagedPath(workspace, `data/${configuredChannel}/assets`, 'directory', { mustExist: false });
  const profilePath = assertSafeManagedPath(workspace, `data/${configuredChannel}/profile.md`, 'file', { mustExist: false });

  return {
    workspace,
    channel: configuredChannel,
    channelDir,
    episodesDir,
    novelsDir,
    assetsDir,
    profilePath,
    defaultLanguage: status.config?.languages?.speech || 'ko',
  };
}

function parseFrontmatterField(src: string, key: string): string | null {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(src);
  if (!fm) return null;
  const re = new RegExp(`^${key}\\s*:\\s*(.+)$`, 'im');
  const m = re.exec(fm[1]);
  return m ? m[1].replace(/\s+#.*$/, '').trim().replace(/^["']|["']$/g, '') : null;
}

function parseProfileField(src: string, labels: string[]): string | null {
  const alt = labels.join('|');
  const m = new RegExp(`^\\s*(?:[-*]\\s+)?(?:\\*\\*)?(?:${alt})(?:\\*\\*)?\\s*[:：]\\s*(.+)$`, 'im').exec(src);
  return m ? m[1].trim() : null;
}

function stripHtmlComments(text: string): { cleaned: string; hadComments: boolean } {
  const hadComments = /<!--[\s\S]*?-->/.test(text);
  return { cleaned: text.replace(/<!--[\s\S]*?-->/g, ''), hadComments };
}

function parseScenarioStrictly(
  topic: string,
  markdown: string,
): {
  classification: 'reviewed_story' | 'legacy_prose' | 'invalid';
  prose: string;
  events: CollectedEvent[];
  anomalies: SourceAnomaly[];
} {
  const anomalies: SourceAnomaly[] = [];
  const storyHelper = load(path.join(PLUGIN_ROOT, 'skills/_shared/episode-authoring/story.js'));
  const scenarioV2 = load(path.join(PLUGIN_ROOT, 'skills/storyboard/references/scenario-v2.js'));
  const performance = load(path.join(PLUGIN_ROOT, 'skills/storyboard/references/story-performance.js'));

  const { cleaned, hadComments } = stripHtmlComments(markdown);
  if (hadComments) {
    anomalies.push({
      code: 'hidden_html_comment',
      severity: 'warning',
      episode: topic,
      detail: 'Stripped hidden HTML comment(s) from scenario.md before compilation.',
    });
  }

  const parsed = storyHelper.readStory(cleaned);
  const hasContractFence = /^```scenario-json[ \t]*$/m.test(cleaned);
  const rawMarkers = [...cleaned.matchAll(/\{\{dialogue:([^{}\n]+)\}\}/g)];

  // P1-2: Detect malformed scenario-json explicitly instead of silently returning empty prose.
  if (hasContractFence) {
    if (!parsed.contracts.length) {
      anomalies.push({
        code: 'malformed_scenario_contract',
        severity: 'error',
        episode: topic,
        detail: 'scenario.md contains a scenario-json fence that could not be extracted.',
      });
      return { classification: 'invalid', prose: '', events: [], anomalies };
    }
    let contract: { beats?: Array<{ item?: string; events?: Array<Record<string, unknown>> }> };
    try {
      contract = scenarioV2.readContract(parsed.contracts.join('\n'));
    } catch (err) {
      anomalies.push({
        code: 'malformed_scenario_contract',
        severity: 'error',
        episode: topic,
        detail: `Invalid scenario-json contract: ${err instanceof Error ? err.message : String(err)}`,
      });
      return { classification: 'invalid', prose: '', events: [], anomalies };
    }

    const beats = Array.isArray(contract.beats) ? contract.beats : [];
    const seenKeys = new Set<string>();
    const duplicateKeys = new Set<string>();
    const events: CollectedEvent[] = [];

    beats.forEach((beat, beatIdx) => {
      const ordered = performance.orderedPerformance(beat.events || []) as Array<{ e: Record<string, unknown> }>;
      for (const { e } of ordered) {
        if (!e || typeof e !== 'object') continue;
        const kind = String(e.kind || '');
        const key = typeof e.key === 'string' && e.key ? e.key : null;
        if (key) {
          if (seenKeys.has(key)) duplicateKeys.add(key);
          seenKeys.add(key);
        }
        const rawText = typeof e.text === 'string' ? e.text : '';
        const isCta = kind === 'cta' || e.role === 'cta' || /\bcta\b/i.test(String(beat.item || ''));
        if (isCta) {
          anomalies.push({
            code: 'cta_excluded',
            severity: 'warning',
            episode: topic,
            detail: `Excluded CTA/video-promo event${key ? ` (${key})` : ''} from novel narrative stream.`,
          });
          continue;
        }
        if (!['action', 'dialogue', 'narration'].includes(kind) || !rawText.trim()) continue;
        const audience = (e.audience && typeof e.audience === 'object' ? e.audience : null) as { speaker?: string } | null;
        events.push({
          beatIndex: beatIdx + 1,
          beatItem: String(beat.item || `Beat ${beatIdx + 1}`),
          key,
          kind,
          speaker: audience?.speaker || (typeof e.character === 'string' ? e.character : null),
          characterId: typeof e.character === 'string' ? e.character : null,
          text: rawText.trim(),
          isCta: false,
          private: Boolean(e.private),
        });
      }
    });

    for (const dup of duplicateKeys) {
      anomalies.push({
        code: 'duplicate_event_key',
        severity: 'error',
        episode: topic,
        detail: `Duplicate scenario event key "${dup}" in scenario-json.`,
      });
    }

    // Check duplicate or unresolved {{dialogue:...}} references in the prose.
    const markerCounts = new Map<string, number>();
    for (const match of rawMarkers) {
      const key = match[1].trim();
      markerCounts.set(key, (markerCounts.get(key) || 0) + 1);
      if (!seenKeys.has(key)) {
        anomalies.push({
          code: 'unresolved_dialogue_marker',
          severity: 'error',
          episode: topic,
          detail: `Unresolved {{dialogue:${key}}} marker has no matching scenario-json event.`,
        });
      }
    }
    for (const [key, count] of markerCounts.entries()) {
      if (count > 1) {
        anomalies.push({
          code: 'duplicate_dialogue_marker',
          severity: 'warning',
          episode: topic,
          detail: `Dialogue marker {{dialogue:${key}}} appears ${count} times in scenario.md.`,
        });
      }
    }

    const doc = storyHelper.scenarioDocument(cleaned) as { prose: string; findings: Array<{ code: string; key?: string }> };
    for (const f of doc.findings || []) {
      anomalies.push({
        code: f.code || 'scenario_dialogue_finding',
        severity: f.code === 'invalid_dialogue_reference' ? 'error' : 'warning',
        episode: topic,
        detail: f.key ? `Dialogue reference issue for key "${f.key}".` : `Dialogue finding: ${f.code}`,
      });
    }
    // Strip any appended CTA text by rebuilding clean prose if CTA was flagged and doc.prose is empty.
    const finalProse = (doc.prose || parsed.prose || '').trim();
    return {
      classification: anomalies.some(a => a.severity === 'error') ? 'invalid' : 'reviewed_story',
      prose: finalProse,
      events,
      anomalies,
    };
  }

  // No scenario-json contract: legacy prose manuscript.
  if (rawMarkers.length) {
    for (const match of rawMarkers) {
      anomalies.push({
        code: 'unresolved_dialogue_marker',
        severity: 'error',
        episode: topic,
        detail: `Unresolved {{dialogue:${match[1].trim()}}} marker without a scenario-json contract.`,
      });
    }
    return { classification: 'invalid', prose: parsed.prose.trim(), events: [], anomalies };
  }

  return {
    classification: 'legacy_prose',
    prose: parsed.prose.trim(),
    events: [],
    anomalies,
  };
}

function readCharacterMemorySlice(
  channelDir: string,
  series: string,
  options: { edition?: string; povHolder?: string; knowledgeBefore?: number },
): MemorySlice {
  const memory = load(path.join(PLUGIN_ROOT, 'skills/_shared/character-memory.js'));
  const ledger = memory.store(channelDir, series);
  if (options.edition && !ledger.editions.some((e: { head: string }) => e.head === options.edition)) {
    throw new Error(`novel_memory_unapproved_edition: ${options.edition}`);
  }
  const chain = ledger.history(options.edition) as Array<{ episode: string; revision: string; start: number; end: number }>;
  if (!chain.length) {
    return {
      series,
      acceptedEdition: null,
      episodesInCanon: [],
      povHolder: options.povHolder ?? null,
      knowledgeBefore: options.knowledgeBefore ?? null,
      coverage: 'empty',
      claims: [],
    };
  }
  const state = memory.view(chain, options.povHolder ?? null, options.knowledgeBefore) as {
    partial?: boolean;
    claims: Array<{ at: number; slot: string; holder: string | null; persona: string; kind: string; text: string; unknown?: string }>;
  };
  return {
    series,
    acceptedEdition: chain.at(-1)?.revision ?? null,
    episodesInCanon: chain.map(({ episode, revision, start, end }) => ({ episode, revision, start, end })),
    povHolder: options.povHolder ?? null,
    knowledgeBefore: options.knowledgeBefore ?? null,
    coverage: state.partial ? 'partial' : 'recorded',
    claims: state.claims.map(({ at, slot, holder, persona, kind, text, unknown }) => ({
      at,
      slot,
      holder,
      persona,
      kind,
      text,
      ...(unknown ? { unknown } : {}),
    })),
  };
}

export interface CollectSourcesInput {
  workspace: string;
  channel?: string;
  episodes?: string[];
  series?: string;
  acceptedEdition?: string;
  povHolder?: string;
  knowledgeBefore?: number;
}

/**
 * Collect ordered episode sources, channel cast, and POV-safe character memory for novel compilation.
 * Requires either an explicit ordered `episodes` list or an approved `series` history (never blind `episodes: all`).
 */
export function collectNovelSources(input: CollectSourcesInput): NovelSourcePacket {
  const ctx = resolveNovelContext({ workspace: input.workspace, channel: input.channel });
  const anomalies: SourceAnomaly[] = [];

  let memory: MemorySlice | null = null;
  if (input.series) {
    if (!SLUG_RE.test(input.series)) throw new Error(`novel_invalid_series: ${input.series}`);
    memory = readCharacterMemorySlice(ctx.channelDir, input.series, {
      edition: input.acceptedEdition,
      povHolder: input.povHolder,
      knowledgeBefore: input.knowledgeBefore,
    });
  }

  let orderedTopics: string[];
  let orderingBasis: 'explicit' | 'approved_series_history';
  if (Array.isArray(input.episodes) && input.episodes.length > 0) {
    orderedTopics = input.episodes;
    orderingBasis = 'explicit';
  } else if (memory && memory.episodesInCanon.length > 0) {
    orderedTopics = memory.episodesInCanon.map(e => e.episode);
    orderingBasis = 'approved_series_history';
  } else {
    throw new Error(
      'novel_episodes_required: supply an explicit ordered episodes[] list or a series with approved character_memory history (blind "all" ordering is disallowed)',
    );
  }

  const seenTopics = new Set<string>();
  for (const topic of orderedTopics) {
    if (!SLUG_RE.test(topic)) throw new Error(`novel_invalid_episode_slug: ${topic}`);
    if (seenTopics.has(topic)) throw new Error(`novel_duplicate_episode: ${topic}`);
    seenTopics.add(topic);
  }

  // Read channel profile safely.
  const profileFile = safeReadText(ctx.workspace, `data/${ctx.channel}/profile.md`);
  const profileSummary = {
    name: profileFile ? parseFrontmatterField(profileFile.content, 'name') || /^#\s+(.+)$/m.exec(profileFile.content)?.[1]?.trim() || null : null,
    language: profileFile ? parseFrontmatterField(profileFile.content, 'language') || parseProfileField(profileFile.content, ['언어', 'Language']) : null,
    tone: profileFile ? parseProfileField(profileFile.content, ['톤', '분위기', 'Tone']) : null,
    audience: profileFile ? parseProfileField(profileFile.content, ['타겟', '독자', 'Audience']) : null,
    sha256: profileFile?.sha256 ?? null,
  };

  const plansHelper = load(path.join(PLUGIN_ROOT, 'skills/_shared/episode-authoring/synopsis-plan.js'));
  const storyHelper = load(path.join(PLUGIN_ROOT, 'skills/_shared/episode-authoring/story.js'));

  const episodes: CollectedEpisode[] = [];
  const referencedCharIds = new Set<string>();

  for (const topic of orderedTopics) {
    const epAnomalies: SourceAnomaly[] = [];
    const sourceHashes: Record<string, string> = {};
    const epBaseRel = `data/${ctx.channel}/episodes/${topic}`;
    let epExists = true;
    try {
      assertSafeManagedPath(ctx.workspace, epBaseRel, 'directory', { mustExist: true });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('novel_path_missing:')) {
        epExists = false;
      } else {
        throw err;
      }
    }

    if (!epExists) {
      epAnomalies.push({ code: 'episode_missing', severity: 'error', episode: topic, detail: `Episode directory ${topic} does not exist.` });
      anomalies.push(...epAnomalies);
      episodes.push({
        topic,
        classification: 'missing',
        title: null,
        language: null,
        storyStages: null,
        synopsisProse: null,
        scenarioProse: null,
        events: [],
        castIds: [],
        hasScenesJs: false,
        sourceHashes,
        anomalies: epAnomalies,
      });
      continue;
    }

    const stagesFile = safeReadText(ctx.workspace, `${epBaseRel}/storyboard/story-stages.json`);
    const synopsisFile = safeReadText(ctx.workspace, `${epBaseRel}/storyboard/synopsis.md`);
    const scenarioFile = safeReadText(ctx.workspace, `${epBaseRel}/storyboard/scenario.md`);
    const storyboardMd = safeReadText(ctx.workspace, `${epBaseRel}/storyboard/storyboard.md`);
    const castFile = safeReadText(ctx.workspace, `${epBaseRel}/storyboard/cast.json`);
    const modelSettingsFile = safeReadText(ctx.workspace, `${epBaseRel}/.work/model-settings.json`);
    const scenesFile = safeReadText(ctx.workspace, `${epBaseRel}/storyboard/scenes.js`);

    if (stagesFile) sourceHashes['story-stages.json'] = stagesFile.sha256;
    if (synopsisFile) sourceHashes['synopsis.md'] = synopsisFile.sha256;
    if (scenarioFile) sourceHashes['scenario.md'] = scenarioFile.sha256;
    if (storyboardMd) sourceHashes['storyboard.md'] = storyboardMd.sha256;
    if (castFile) sourceHashes['cast.json'] = castFile.sha256;
    if (scenesFile) sourceHashes['scenes.js'] = scenesFile.sha256;

    let storyStages: Record<string, string> | null = null;
    if (stagesFile) {
      try {
        const parsedStages = plansHelper.readStoryStages(stagesFile.content);
        storyStages = parsedStages?.storyStages ?? null;
      } catch (err) {
        epAnomalies.push({
          code: 'invalid_story_stages',
          severity: 'warning',
          episode: topic,
          detail: `Could not parse story-stages.json: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }

    let synopsisProse: string | null = null;
    if (synopsisFile) {
      const cleaned = stripHtmlComments(synopsisFile.content).cleaned;
      synopsisProse = storyHelper.synopsisProse(cleaned) || null;
    }

    const castIds: string[] = [];
    if (castFile) {
      try {
        const parsedCast = JSON.parse(castFile.content);
        const list = Array.isArray(parsedCast) ? parsedCast : Array.isArray(parsedCast?.characters) ? parsedCast.characters : [];
        for (const item of list) {
          const cid = typeof item === 'string' ? item : typeof item?.id === 'string' ? item.id : null;
          if (cid && SLUG_RE.test(cid)) {
            castIds.push(cid);
            referencedCharIds.add(cid);
          }
        }
      } catch {
        epAnomalies.push({ code: 'invalid_cast_json', severity: 'warning', episode: topic, detail: 'Could not parse storyboard/cast.json.' });
      }
    }

    let epLang: string | null = null;
    if (modelSettingsFile) {
      try {
        const parsed = JSON.parse(modelSettingsFile.content);
        epLang = parsed?.languages?.speech || parsed?.LANGUAGES?.speech || null;
      } catch {
        // Ignore non-critical model settings parse failure.
      }
    }

    let title: string | null = null;
    if (storyboardMd) {
      title = parseFrontmatterField(storyboardMd.content, 'title') || /^#\s+(.+)$/m.exec(storyboardMd.content)?.[1]?.trim() || null;
    }
    if (!title && scenarioFile) {
      title = /^#\s+(.+)$/m.exec(scenarioFile.content)?.[1]?.trim() || null;
    }

    let classification: EpisodeSourceClass;
    let scenarioProse: string | null = null;
    let events: CollectedEvent[] = [];

    if (scenarioFile) {
      const res = parseScenarioStrictly(topic, scenarioFile.content);
      classification = res.classification;
      scenarioProse = res.prose || null;
      events = res.events;
      epAnomalies.push(...res.anomalies);
      for (const ev of events) {
        if (ev.characterId && SLUG_RE.test(ev.characterId)) referencedCharIds.add(ev.characterId);
      }
    } else if (synopsisProse || storyStages) {
      classification = 'partial';
      epAnomalies.push({
        code: 'scenario_missing',
        severity: 'warning',
        episode: topic,
        detail: 'storyboard/scenario.md is missing; only synopsis/stages are available. Explicit reconstruction is required before drafting.',
      });
    } else if (scenesFile) {
      // P1-3: Never execute untrusted scenes.js automatically in bulk collection; flag as legacy_board_only.
      classification = 'legacy_board_only';
      epAnomalies.push({
        code: 'legacy_board_only',
        severity: 'warning',
        episode: topic,
        detail: 'Only storyboard/scenes.js exists without scenario.md. Inspect the board explicitly rather than assuming full narrative prose.',
      });
    } else {
      classification = 'missing';
      epAnomalies.push({
        code: 'episode_empty',
        severity: 'error',
        episode: topic,
        detail: 'Episode contains neither scenario.md, synopsis.md, story-stages.json, nor scenes.js.',
      });
    }

    anomalies.push(...epAnomalies);
    episodes.push({
      topic,
      classification,
      title,
      language: epLang,
      storyStages,
      synopsisProse,
      scenarioProse,
      events,
      castIds,
      hasScenesJs: Boolean(scenesFile),
      sourceHashes,
      anomalies: epAnomalies,
    });
  }

  // Collect character identities from channel assets/characters (safe read, no symlinks).
  const characters: CollectedCharacter[] = [];
  const charsRel = `data/${ctx.channel}/assets/characters`;
  let charIdsToRead: string[] = [];
  try {
    const charsDir = assertSafeManagedPath(ctx.workspace, charsRel, 'directory', { mustExist: true });
    const onDisk = fs
      .readdirSync(charsDir)
      .filter(name => SLUG_RE.test(name))
      .sort();
    charIdsToRead = referencedCharIds.size > 0
      ? [...new Set([...onDisk.filter(id => referencedCharIds.has(id)), ...onDisk])]
      : onDisk;
  } catch (err) {
    if (!(err instanceof Error && err.message.startsWith('novel_path_missing:'))) throw err;
  }

  for (const cid of charIdsToRead) {
    const idFile = safeReadText(ctx.workspace, `${charsRel}/${cid}/identity.md`);
    if (!idFile) continue;
    const heading = /^#\s+(.+)$/m.exec(idFile.content)?.[1]?.trim() || cid;
    const summary = parseProfileField(idFile.content, ['요약', '역할', 'Summary', 'Role']);
    characters.push({
      id: cid,
      name: heading,
      summary,
      sourcePath: `${charsRel}/${cid}/identity.md`,
      sha256: idFile.sha256,
    });
  }

  const digestPayload = JSON.stringify({
    channel: ctx.channel,
    orderingBasis,
    profileSha: profileSummary.sha256,
    episodes: episodes.map(e => ({ topic: e.topic, classification: e.classification, sourceHashes: e.sourceHashes })),
    characters: characters.map(c => ({ id: c.id, sha256: c.sha256 })),
    memoryEdition: memory?.acceptedEdition ?? null,
  });

  return {
    workspace: ctx.workspace,
    channel: ctx.channel,
    defaultLanguage: ctx.defaultLanguage,
    orderingBasis,
    profileSummary,
    episodes,
    characters,
    memory,
    anomalies,
    sourceDigest: sha256(digestPayload),
  };
}
