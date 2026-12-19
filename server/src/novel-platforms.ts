import { markdownToXhtmlBlocks } from './novel-epub.js';

export const NOVEL_PLATFORMS = [
  'epub-generic',
  'munpia',
  'novelpia',
  'naver-challenge',
  'postype',
  'royalroad',
  'patreon',
  'substack',
  'kdp',
] as const;

export type NovelPlatformId = (typeof NOVEL_PLATFORMS)[number];

export type AutomationSupport = 'manual_only' | 'unsupported' | 'verified_draft_only';
export type ProvenanceKind = 'human' | 'ai_assisted' | 'ai_generated' | 'unknown' | 'none' | 'code_rendered';

export interface ArtifactProvenance {
  sourceScript: Exclude<ProvenanceKind, 'none' | 'code_rendered'>;
  chapterText: Exclude<ProvenanceKind, 'none' | 'code_rendered'>;
  translation: 'none' | 'human' | 'ai_assisted' | 'ai_generated' | 'unknown';
  coverArtwork: 'none' | 'human' | 'ai_assisted' | 'ai_generated' | 'unknown';
  coverTypography: 'none' | 'human' | 'code_rendered' | 'ai_generated';
  humanReview: 'pending' | 'reviewed';
  /** Append-only audit trail so prior AI generation history cannot be erased by relabeling. */
  history?: Array<{ at: string; field: string; from: string; to: string; note?: string }>;
}

export interface RightsAgreement {
  id: string;
  platform: string;
  kind: 'exclusive_digital' | 'kdp_select_ku' | 'novelpia_exclusive' | 'non_exclusive' | 'contest_exclusive';
  languages: string[];
  territories: string[];
  formats: string[];
  chapterIds?: string[];
  startDate: string;
  endDate?: string | null;
  autoRenew?: boolean;
  active: boolean;
  notes?: string;
}

export interface DistributionRecord {
  id: string;
  platform: string;
  editionId?: string;
  language: string;
  format: 'web_serial' | 'ebook' | 'newsletter' | 'membership' | 'print';
  scope: 'full' | 'partial' | 'stub';
  chapterIds?: string[];
  url?: string;
  active: boolean;
  observedAt: string;
}

export interface PlatformCapabilityProfile {
  id: NovelPlatformId;
  label: string;
  region: 'kr' | 'global';
  formatExport: boolean;
  browserAccess: 'manual_recommended' | 'unverified' | 'prohibited_bots';
  draftAutomation: AutomationSupport;
  releaseAutomation: AutomationSupport;
  policyVerifiedAt: string;
  policyEvidence: string[];
  supportedLanguages: string[] | 'any';
  unsupportedLanguages?: string[];
  minCharsNoSpacesPerChapter?: number;
  recommendedCharsRange?: [number, number];
  recommendedWordsRange?: [number, number];
  minChaptersForMonetization?: number;
  monetizationNote?: string;
  coverPolicy: {
    customCoverSupported: boolean;
    recommendedWidth?: number;
    recommendedHeight?: number;
    allowedMimeTypes?: string[];
    maxPixels?: number;
    note: string;
  };
  aiPolicy: {
    disclosureRequired: boolean;
    blocksAiGeneratedInPrograms?: string[];
    note: string;
  };
  profileVersion: string;
}

export const PLATFORM_PROFILE_VERSION = '2026-12-19';

export const PLATFORM_PROFILES: Record<NovelPlatformId, PlatformCapabilityProfile> = {
  'epub-generic': {
    id: 'epub-generic',
    label: 'Generic EPUB 3.3',
    region: 'global',
    formatExport: true,
    browserAccess: 'manual_recommended',
    draftAutomation: 'manual_only',
    releaseAutomation: 'manual_only',
    policyVerifiedAt: '2026-12-19',
    policyEvidence: ['https://www.w3.org/TR/epub-33/'],
    supportedLanguages: 'any',
    coverPolicy: {
      customCoverSupported: true,
      recommendedWidth: 1600,
      recommendedHeight: 2560,
      allowedMimeTypes: ['image/jpeg', 'image/png'],
      maxPixels: 4_000_000,
      note: 'Apple Books recommends keeping interior/embedded images under 4M pixels (5.6M max); validate with EPUBCheck.',
    },
    aiPolicy: {
      disclosureRequired: false,
      note: 'Store-level AI disclosures apply at distribution time (e.g., Apple Books requires AI contributor disclosure for material AI content).',
    },
    profileVersion: PLATFORM_PROFILE_VERSION,
  },
  munpia: {
    id: 'munpia',
    label: 'Munpia (문피아)',
    region: 'kr',
    formatExport: true,
    browserAccess: 'prohibited_bots',
    draftAutomation: 'unsupported',
    releaseAutomation: 'manual_only',
    policyVerifiedAt: '2026-12-19',
    policyEvidence: ['https://nhelp.munpia.com/faq?page=14'],
    supportedLanguages: ['ko'],
    recommendedCharsRange: [3000, 5500],
    coverPolicy: {
      customCoverSupported: true,
      recommendedWidth: 1200,
      recommendedHeight: 1800,
      allowedMimeTypes: ['image/jpeg', 'image/png'],
      note: 'Verify commercial rights and non-AI eligibility for Munpia casting/paid programs.',
    },
    aiPolicy: {
      disclosureRequired: true,
      blocksAiGeneratedInPrograms: ['casting', 'paid_promotion'],
      note: 'Munpia FAQ requires personal verified account operation and rejects directly AI-generated prose/covers for casting.',
    },
    profileVersion: PLATFORM_PROFILE_VERSION,
  },
  novelpia: {
    id: 'novelpia',
    label: 'Novelpia (노벨피아)',
    region: 'kr',
    formatExport: true,
    browserAccess: 'prohibited_bots',
    draftAutomation: 'unsupported',
    releaseAutomation: 'manual_only',
    policyVerifiedAt: '2026-12-19',
    policyEvidence: [
      'https://novelpia.com/page/terms_of_use',
      'https://novelpia.com/faq/all/view_4192599/',
      'https://novelpia.com/faq/197/view_6023277/',
    ],
    supportedLanguages: ['ko'],
    minCharsNoSpacesPerChapter: 3000,
    recommendedCharsRange: [3000, 6000],
    minChaptersForMonetization: 15,
    monetizationNote: 'PLUS application requires ≥15 serialized episodes (excluding prologue), ≥3,000 non-space chars each, and settlement registration.',
    coverPolicy: {
      customCoverSupported: true,
      recommendedWidth: 1200,
      recommendedHeight: 1800,
      allowedMimeTypes: ['image/jpeg', 'image/png'],
      note: 'PLUS commercial-use image rights and attribution rules apply.',
    },
    aiPolicy: {
      disclosureRequired: true,
      blocksAiGeneratedInPrograms: ['contest'],
      note: 'Novelpia major contests prohibit generative AI in prose and illustrations; general serialization rules must be verified per program.',
    },
    profileVersion: PLATFORM_PROFILE_VERSION,
  },
  'naver-challenge': {
    id: 'naver-challenge',
    label: 'Naver Challenge League (네이버 챌린지리그)',
    region: 'kr',
    formatExport: true,
    browserAccess: 'prohibited_bots',
    draftAutomation: 'unsupported',
    releaseAutomation: 'manual_only',
    policyVerifiedAt: '2026-12-19',
    policyEvidence: [
      'https://policy.naver.com/policy/service.html',
      'https://help.naver.com/service/5634/contents/17126?lang=ko&osType=COMMONOS',
      'https://help.naver.com/service/5634/contents/21245?lang=ko&osType=COMMONOS',
    ],
    supportedLanguages: ['ko'],
    recommendedCharsRange: [3000, 5500],
    coverPolicy: {
      customCoverSupported: false,
      note: 'Naver Challenge League uses genre-specific default covers; custom cover upload is unavailable at the Challenge stage.',
    },
    aiPolicy: {
      disclosureRequired: false,
      note: 'Automated login/posting violates Naver Terms without prior permission; handle registration manually and beware immediate publication when editing schedules.',
    },
    profileVersion: PLATFORM_PROFILE_VERSION,
  },
  postype: {
    id: 'postype',
    label: 'Postype (포스타입)',
    region: 'kr',
    formatExport: true,
    browserAccess: 'unverified',
    draftAutomation: 'manual_only',
    releaseAutomation: 'manual_only',
    policyVerifiedAt: '2026-12-19',
    policyEvidence: ['https://help.postype.com/hc/ko/articles/360000145354'],
    supportedLanguages: 'any',
    recommendedCharsRange: [2500, 6000],
    coverPolicy: {
      customCoverSupported: true,
      recommendedWidth: 1200,
      recommendedHeight: 1200,
      allowedMimeTypes: ['image/jpeg', 'image/png'],
      note: 'Configure native paywall boundary, points/price, and membership tier directly in Postype editor; Markdown markers alone do not enforce paywalls.',
    },
    aiPolicy: {
      disclosureRequired: false,
      note: 'External direct links avoid discovery fee surcharges; verify paid-post rules before publishing.',
    },
    profileVersion: PLATFORM_PROFILE_VERSION,
  },
  royalroad: {
    id: 'royalroad',
    label: 'Royal Road',
    region: 'global',
    formatExport: true,
    browserAccess: 'prohibited_bots',
    draftAutomation: 'unsupported',
    releaseAutomation: 'manual_only',
    policyVerifiedAt: '2026-12-19',
    policyEvidence: [
      'https://www.royalroad.com/tos',
      'https://www.royalroad.com/support/knowledgebase/84',
      'https://www.royalroad.com/support/knowledgebase/114',
    ],
    supportedLanguages: ['en'],
    recommendedWordsRange: [1500, 3500],
    coverPolicy: {
      customCoverSupported: true,
      recommendedWidth: 400,
      recommendedHeight: 600,
      allowedMimeTypes: ['image/jpeg', 'image/png'],
      note: 'Royal Road displays covers at 400x600 (2:3); new fictions submit with chapter 1 for moderation before scheduling is unlocked.',
    },
    aiPolicy: {
      disclosureRequired: true,
      note: 'Royal Road requires explicit AI-Assisted or AI-Generated tags when applicable and prohibits automated bot access under ToS §6.',
    },
    profileVersion: PLATFORM_PROFILE_VERSION,
  },
  patreon: {
    id: 'patreon',
    label: 'Patreon',
    region: 'global',
    formatExport: true,
    browserAccess: 'unverified',
    draftAutomation: 'manual_only',
    releaseAutomation: 'manual_only',
    policyVerifiedAt: '2026-12-19',
    policyEvidence: ['https://support.patreon.com/hc/en-us/articles/115004048046-Posting-to-your-Patreon'],
    supportedLanguages: 'any',
    recommendedWordsRange: [1500, 3500],
    coverPolicy: {
      customCoverSupported: true,
      recommendedWidth: 1200,
      recommendedHeight: 675,
      allowedMimeTypes: ['image/jpeg', 'image/png'],
      note: 'Configure tier IDs, email/push notifications, and early-access schedule at post creation time.',
    },
    aiPolicy: {
      disclosureRequired: false,
      note: 'Verify paid early-access distribution does not conflict with active exclusive ebook contracts (e.g., KDP Select).',
    },
    profileVersion: PLATFORM_PROFILE_VERSION,
  },
  substack: {
    id: 'substack',
    label: 'Substack',
    region: 'global',
    formatExport: true,
    browserAccess: 'unverified',
    draftAutomation: 'manual_only',
    releaseAutomation: 'manual_only',
    policyVerifiedAt: '2026-12-19',
    policyEvidence: ['https://support.substack.com/hc/en-us/articles/360037831771-How-do-I-publish-a-new-post-on-Substack'],
    supportedLanguages: 'any',
    recommendedWordsRange: [1200, 3500],
    coverPolicy: {
      customCoverSupported: true,
      recommendedWidth: 1456,
      recommendedHeight: 1048,
      allowedMimeTypes: ['image/jpeg', 'image/png'],
      note: 'Publishing on Substack sends irreversible emails/app alerts unless email delivery is explicitly disabled.',
    },
    aiPolicy: {
      disclosureRequired: false,
      note: 'Check email archive distribution against any active digital exclusivity agreements.',
    },
    profileVersion: PLATFORM_PROFILE_VERSION,
  },
  kdp: {
    id: 'kdp',
    label: 'Amazon KDP (Kindle eBook)',
    region: 'global',
    formatExport: true,
    browserAccess: 'unverified',
    draftAutomation: 'manual_only',
    releaseAutomation: 'manual_only',
    policyVerifiedAt: '2026-12-19',
    policyEvidence: [
      'https://kdp.amazon.com/en_US/help/topic/G200673300',
      'https://kdp.amazon.com/en_US/help/topic/G200672390',
      'https://kdp.amazon.com/en_US/help/topic/G200634560',
      'https://kdp.amazon.com/en_US/help/topic/G6GTK3T3NUHKLEFX',
      'https://kdp.amazon.com/en_US/help/topic/GD9PMU58BV24QFZ7',
    ],
    supportedLanguages: [
      'en', 'de', 'fr', 'es', 'it', 'pt', 'ja', 'nl', 'zh', 'sv', 'pl', 'da', 'nb', 'fi', 'ca', 'eu', 'gl',
    ],
    unsupportedLanguages: ['ko'],
    monetizationNote: 'US 70% royalty list-price band is $2.99–$12.99 (effective 2026-07-07, subject to eligibility and territory rules).',
    coverPolicy: {
      customCoverSupported: true,
      recommendedWidth: 1600,
      recommendedHeight: 2560,
      allowedMimeTypes: ['image/jpeg', 'image/tiff'],
      note: 'Upload marketing cover separately in Bookshelf (JPEG/TIFF, 1:1.6 ideal 1600x2560) and omit duplicate HTML cover pages inside the EPUB.',
    },
    aiPolicy: {
      disclosureRequired: true,
      note: 'KDP requires disclosing AI-generated text, images, or translations even after substantial human editing. Review in Kindle Previewer before submission.',
    },
    profileVersion: PLATFORM_PROFILE_VERSION,
  },
};

export interface TextMetrics {
  codePoints: number;
  graphemes: number;
  charsNoSpaces: number;
  words: number;
  paragraphs: number;
}

const graphemeSegmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  : null;

/** Unicode-safe grapheme, code-point, non-space char, and word metrics (avoids raw UTF-16 .length traps). */
export function measureNovelText(text: string): TextMetrics {
  const normalized = (text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const codePoints = Array.from(normalized).length;
  let graphemes = 0;
  let charsNoSpaces = 0;
  if (graphemeSegmenter) {
    for (const seg of graphemeSegmenter.segment(normalized)) {
      graphemes++;
      if (!/^\s+$/u.test(seg.segment)) charsNoSpaces++;
    }
  } else {
    for (const ch of normalized) {
      graphemes++;
      if (!/\s/u.test(ch)) charsNoSpaces++;
    }
  }
  const trimmed = normalized.trim();
  const words = trimmed ? trimmed.split(/\s+/u).filter(Boolean).length : 0;
  const paragraphs = trimmed ? trimmed.split(/\n{2,}/).map(p => p.trim()).filter(Boolean).length : 0;
  return { codePoints, graphemes, charsNoSpaces, words, paragraphs };
}

export function baseLanguageTag(lang: string): string {
  return (lang || '').trim().toLowerCase().split(/[-_]/)[0] || '';
}

export interface ReadinessFinding {
  code: string;
  severity: 'error' | 'warning' | 'info';
  scope: string;
  chapterId: string | null;
  evidence: Record<string, unknown>;
  remediation: string;
}

export type TargetReadiness = 'ready' | 'manual_only' | 'review_required' | 'blocked';

export interface PlatformCheckInput {
  target: NovelPlatformId;
  language: string;
  chapters: Array<{
    chapterId: string;
    order: number;
    title: string;
    isPrologue?: boolean;
    metrics: TextMetrics;
  }>;
  provenance: ArtifactProvenance;
  agreements: RightsAgreement[];
  distributionInventory: DistributionRecord[];
  coverMeta?: { width: number; height: number; mimeType: string; bytes: number; path: string } | null;
  program?: string | null;
}

export function evaluatePlatformReadiness(input: PlatformCheckInput): {
  status: TargetReadiness;
  findings: ReadinessFinding[];
  profile: PlatformCapabilityProfile;
} {
  const profile = PLATFORM_PROFILES[input.target];
  const findings: ReadinessFinding[] = [];
  const lang = baseLanguageTag(input.language);

  // 1. Supported language check (e.g. Korean blocked on Amazon KDP).
  if (profile.unsupportedLanguages?.includes(lang) || (profile.supportedLanguages !== 'any' && !profile.supportedLanguages.includes(lang))) {
    findings.push({
      code: 'unsupported_publication_language',
      severity: 'error',
      scope: input.target,
      chapterId: null,
      evidence: { language: input.language, supportedLanguages: profile.supportedLanguages },
      remediation: `Prepare an edition in a language supported by ${profile.label} before targeting this platform.`,
    });
  }

  // 2. Provenance / AI eligibility checks (P0-2).
  const hasAiText = input.provenance.chapterText === 'ai_generated' || input.provenance.translation === 'ai_generated';
  const hasAiCover = input.provenance.coverArtwork === 'ai_generated';
  const hasUnknownProvenance =
    input.provenance.chapterText === 'unknown' ||
    input.provenance.sourceScript === 'unknown' ||
    input.provenance.translation === 'unknown';

  if (hasUnknownProvenance && profile.aiPolicy.disclosureRequired) {
    findings.push({
      code: 'provenance_unverified',
      severity: 'error',
      scope: input.target,
      chapterId: null,
      evidence: { provenance: input.provenance },
      remediation: `Confirm chapter/source/translation provenance before releasing on ${profile.label} (disclosure is mandatory).`,
    });
  }
  if (input.program && profile.aiPolicy.blocksAiGeneratedInPrograms?.includes(input.program) && (hasAiText || hasAiCover)) {
    findings.push({
      code: 'ai_ineligible_for_program',
      severity: 'error',
      scope: input.target,
      chapterId: null,
      evidence: { program: input.program, chapterText: input.provenance.chapterText, coverArtwork: input.provenance.coverArtwork },
      remediation: `${profile.label} program "${input.program}" rejects directly AI-generated prose or cover artwork.`,
    });
  } else if (profile.aiPolicy.disclosureRequired && (hasAiText || hasAiCover || input.provenance.chapterText === 'ai_assisted')) {
    findings.push({
      code: 'ai_disclosure_required',
      severity: 'warning',
      scope: input.target,
      chapterId: null,
      evidence: {
        chapterText: input.provenance.chapterText,
        translation: input.provenance.translation,
        coverArtwork: input.provenance.coverArtwork,
      },
      remediation: profile.aiPolicy.note,
    });
  }

  // 3. Chapter count & length thresholds.
  const mainChapters = input.chapters.filter(c => !c.isPrologue);
  if (profile.minChaptersForMonetization && mainChapters.length < profile.minChaptersForMonetization) {
    findings.push({
      code: 'below_monetization_chapter_count',
      severity: 'warning',
      scope: input.target,
      chapterId: null,
      evidence: {
        eligibleChapters: mainChapters.length,
        requiredChapters: profile.minChaptersForMonetization,
      },
      remediation: profile.monetizationNote || `Add at least ${profile.minChaptersForMonetization - mainChapters.length} more chapters.`,
    });
  }
  if (profile.minCharsNoSpacesPerChapter) {
    for (const ch of mainChapters) {
      if (ch.metrics.charsNoSpaces < profile.minCharsNoSpacesPerChapter) {
        findings.push({
          code: 'chapter_below_min_chars',
          severity: 'warning',
          scope: input.target,
          chapterId: ch.chapterId,
          evidence: {
            chapterNo: ch.order,
            title: ch.title,
            charsNoSpaces: ch.metrics.charsNoSpaces,
            required: profile.minCharsNoSpacesPerChapter,
          },
          remediation: `Expand chapter ${ch.order} ("${ch.title}") to at least ${profile.minCharsNoSpacesPerChapter} non-space characters for ${profile.label}.`,
        });
      }
    }
  }

  // 4. Cover policy validation (P1-7).
  if (profile.coverPolicy.customCoverSupported) {
    if (!input.coverMeta) {
      findings.push({
        code: 'cover_missing',
        severity: input.target === 'kdp' ? 'error' : 'warning',
        scope: input.target,
        chapterId: null,
        evidence: { recommendedWidth: profile.coverPolicy.recommendedWidth, recommendedHeight: profile.coverPolicy.recommendedHeight },
        remediation: `Provide a verified cover image for ${profile.label}. ${profile.coverPolicy.note}`,
      });
    } else {
      if (profile.coverPolicy.allowedMimeTypes && !profile.coverPolicy.allowedMimeTypes.includes(input.coverMeta.mimeType)) {
        findings.push({
          code: 'cover_mime_incompatible',
          severity: 'error',
          scope: input.target,
          chapterId: null,
          evidence: { actualMimeType: input.coverMeta.mimeType, allowed: profile.coverPolicy.allowedMimeTypes, path: input.coverMeta.path },
          remediation: `Convert cover to one of [${profile.coverPolicy.allowedMimeTypes.join(', ')}] for ${profile.label}.`,
        });
      }
      const pixels = input.coverMeta.width * input.coverMeta.height;
      if (profile.coverPolicy.maxPixels && pixels > profile.coverPolicy.maxPixels) {
        findings.push({
          code: 'cover_exceeds_pixel_guideline',
          severity: 'warning',
          scope: input.target,
          chapterId: null,
          evidence: { width: input.coverMeta.width, height: input.coverMeta.height, pixels, maxPixels: profile.coverPolicy.maxPixels },
          remediation: `Downscale embedded cover below ${profile.coverPolicy.maxPixels.toLocaleString()} pixels for store delivery compatibility.`,
        });
      }
      if (
        profile.coverPolicy.recommendedWidth &&
        profile.coverPolicy.recommendedHeight &&
        (input.coverMeta.width < Math.round(profile.coverPolicy.recommendedWidth * 0.5) ||
          input.coverMeta.height < Math.round(profile.coverPolicy.recommendedHeight * 0.5))
      ) {
        findings.push({
          code: 'cover_resolution_low',
          severity: 'warning',
          scope: input.target,
          chapterId: null,
          evidence: {
            width: input.coverMeta.width,
            height: input.coverMeta.height,
            recommendedWidth: profile.coverPolicy.recommendedWidth,
            recommendedHeight: profile.coverPolicy.recommendedHeight,
          },
          remediation: `Use a higher-resolution cover near ${profile.coverPolicy.recommendedWidth}x${profile.coverPolicy.recommendedHeight} without silent upscaling.`,
        });
      }
    }
  } else if (input.coverMeta) {
    findings.push({
      code: 'custom_cover_unsupported',
      severity: 'info',
      scope: input.target,
      chapterId: null,
      evidence: { path: input.coverMeta.path },
      remediation: profile.coverPolicy.note,
    });
  }

  // 5. Rights & exclusivity conflicts across active agreements and live distribution (P0-8).
  const activeAgreements = input.agreements.filter(a => a.active);
  for (const ag of activeAgreements) {
    const langOverlap = ag.languages.includes('*') || ag.languages.map(baseLanguageTag).includes(lang);
    if (!langOverlap) continue;
    const isExclusive = ag.kind === 'kdp_select_ku' || ag.kind === 'exclusive_digital' || ag.kind === 'novelpia_exclusive' || ag.kind === 'contest_exclusive';
    if (!isExclusive) continue;

    // Conflict A: Targeting a DIFFERENT platform while an active exclusive agreement is held elsewhere.
    if (ag.platform !== input.target && input.target !== 'epub-generic') {
      findings.push({
        code: 'exclusivity_agreement_conflict',
        severity: 'error',
        scope: input.target,
        chapterId: null,
        evidence: { agreementId: ag.id, exclusivePlatform: ag.platform, kind: ag.kind, startDate: ag.startDate, endDate: ag.endDate ?? null },
        remediation: `Active ${ag.kind} agreement on "${ag.platform}" conflicts with distributing on "${input.target}". Resolve or wait until contract expiration.`,
      });
    }

    // Conflict B: Targeting the exclusive platform (e.g. KDP Select) while digital distribution is still active elsewhere.
    if (ag.platform === input.target) {
      const conflictingDistributions = input.distributionInventory.filter(
        d =>
          d.active &&
          d.platform !== input.target &&
          d.format !== 'print' &&
          (d.language === '*' || baseLanguageTag(d.language) === lang),
      );
      if (conflictingDistributions.length) {
        findings.push({
          code: 'active_external_distribution_conflict',
          severity: 'error',
          scope: input.target,
          chapterId: null,
          evidence: {
            agreementId: ag.id,
            kind: ag.kind,
            externalDistributions: conflictingDistributions.map(d => ({
              id: d.id,
              platform: d.platform,
              format: d.format,
              scope: d.scope,
              url: d.url ?? null,
            })),
          },
          remediation: `Terminate or verify contractual compliance for active external digital distributions (${conflictingDistributions.map(d => d.platform).join(', ')}) before enrolling or releasing under ${ag.kind}.`,
        });
      }
    }
  }

  // 6. Browser automation capability notice (P0-1).
  if (profile.browserAccess === 'prohibited_bots') {
    findings.push({
      code: 'manual_release_required_by_tos',
      severity: 'info',
      scope: input.target,
      chapterId: null,
      evidence: { browserAccess: profile.browserAccess, policyEvidence: profile.policyEvidence },
      remediation: `${profile.label} restricts automated posting under its Terms of Service. Export local payloads and upload manually in your signed-in browser.`,
    });
  }

  const hasError = findings.some(f => f.severity === 'error');
  const status: TargetReadiness = hasError
    ? 'blocked'
    : profile.releaseAutomation === 'manual_only'
      ? 'manual_only'
      : 'ready';
  return { status, findings, profile };
}

export interface SerialExportChapter {
  chapterId: string;
  order: number;
  title: string;
  part?: string | null;
  markdown: string;
  authorNote?: string | null;
  metrics: TextMetrics;
}

export interface PlatformExportFile {
  relativePath: string;
  content: string;
}

function stripMarkdownForPlainSerial(markdown: string): string {
  return markdown
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1$2')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/^(?:---+|\*\*\*+|___+)$/gm, '* * *')
    .trim();
}

/** Generate clean, platform-formatted chapter & metadata files ready for manual release handoff. */
export function buildPlatformExportFiles(
  platform: NovelPlatformId,
  meta: {
    title: string;
    subtitle?: string | null;
    author: string;
    language: string;
    synopsis: string;
    tags: string[];
    provenance: ArtifactProvenance;
  },
  chapters: SerialExportChapter[],
): PlatformExportFile[] {
  const profile = PLATFORM_PROFILES[platform];
  const files: PlatformExportFile[] = [];
  const sorted = [...chapters].sort((a, b) => a.order - b.order);

  if (platform === 'kdp') {
    files.push({
      relativePath: 'kdp/metadata.json',
      content:
        JSON.stringify(
          {
            platform: 'kdp',
            profileVersion: profile.profileVersion,
            title: meta.title,
            subtitle: meta.subtitle ?? null,
            author: meta.author,
            language: meta.language,
            description: meta.synopsis,
            keywords: meta.tags.slice(0, 7),
            aiDisclosure: {
              required: true,
              text: meta.provenance.chapterText,
              translation: meta.provenance.translation,
              images: meta.provenance.coverArtwork,
            },
            pricingNote: profile.monetizationNote,
            manualChecklist: [
              'Verify EPUB with EPUBCheck and Kindle Previewer before uploading.',
              'Upload separate marketing cover (JPEG/TIFF, 1600x2560 ideal) in Bookshelf.',
              'Complete KDP AI-generated content declaration accurately.',
              'Verify no active external digital distribution conflicts before enrolling in KDP Select.',
            ],
          },
          null,
          2,
        ) + '\n',
    });
    return files;
  }

  const manifestChapters: Array<Record<string, unknown>> = [];
  for (let i = 0; i < sorted.length; i++) {
    const ch = sorted[i];
    const seq = String(i + 1).padStart(3, '0');
    const isHtmlTarget = platform === 'royalroad' || platform === 'substack' || platform === 'patreon';
    const ext = platform === 'postype' ? 'md' : isHtmlTarget ? 'html' : 'txt';
    const filePath = `serial/${platform}/ch-${seq}.${ext}`;

    let body: string;
    if (isHtmlTarget) {
      const html = markdownToXhtmlBlocks(ch.markdown, `${platform}-ch-${seq}`);
      const noteBlock = ch.authorNote?.trim()
        ? `\n<!-- AUTHOR_NOTE -->\n<aside class="author-note"><p>${ch.authorNote.trim().replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c] || c))}</p></aside>`
        : '';
      body = `<!-- Title: ${ch.title} -->\n${html}${noteBlock}\n`;
    } else if (platform === 'postype') {
      const noteBlock = ch.authorNote?.trim() ? `\n\n---\n\n${ch.authorNote.trim()}\n` : '\n';
      body = `# ${ch.title}\n\n${ch.markdown.trim()}${noteBlock}`;
    } else {
      const plain = stripMarkdownForPlainSerial(ch.markdown);
      body = `${plain}\n`;
      if (ch.authorNote?.trim()) {
        files.push({
          relativePath: `serial/${platform}/ch-${seq}.author-note.txt`,
          content: `${ch.authorNote.trim()}\n`,
        });
      }
    }

    files.push({ relativePath: filePath, content: body });
    manifestChapters.push({
      chapterId: ch.chapterId,
      order: ch.order,
      title: ch.title,
      file: filePath,
      charsNoSpaces: ch.metrics.charsNoSpaces,
      graphemes: ch.metrics.graphemes,
      words: ch.metrics.words,
      hasAuthorNote: Boolean(ch.authorNote?.trim()),
    });
  }

  files.push({
    relativePath: `serial/${platform}/metadata.json`,
    content:
      JSON.stringify(
        {
          platform,
          label: profile.label,
          profileVersion: profile.profileVersion,
          releaseAutomation: profile.releaseAutomation,
          policyVerifiedAt: profile.policyVerifiedAt,
          policyEvidence: profile.policyEvidence,
          title: meta.title,
          subtitle: meta.subtitle ?? null,
          author: meta.author,
          language: meta.language,
          synopsis: meta.synopsis,
          tags: meta.tags,
          provenance: meta.provenance,
          chapters: manifestChapters,
        },
        null,
        2,
      ) + '\n',
  });
  return files;
}
