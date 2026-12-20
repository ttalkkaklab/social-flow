import {
  directingFromIntent,
  emotionShiftAdvice,
  insertDetailAdvice,
  sizeAdvice,
  type DirectingHint,
} from './shot-size.js';
import type {
  MomentEvidence,
  Scale,
  SequenceDirectingContext,
  ShotDirectingContext,
} from './directing-context.js';
import { sameCameraSetup } from './viewer-intent.js';

export type VisualNeed =
  | 'spatial_relation'
  | 'contact'
  | 'body_consequence'
  | 'facial_response'
  | 'detail'
  | 'scale_reference';

export interface MomentRequirement {
  momentId: string;
  needs: readonly VisualNeed[];
  status: 'supported' | 'conflict' | 'unknown';
  note?: string;
}

export interface DirectingFinding {
  code:
    | 'shot_size_intent'
    | 'emotion_shift_cut_review'
    | 'insert_cut_review'
    | 'moment_coverage_conflict'
    | 'action_chaos_cinema_run'
    | 'action_missing_geography_setup'
    | 'action_vertical_pan_risk'
    | 'action_rhythm_flatline';
  level: 'warn';
  scope: 'shot' | 'moment' | 'sequence';
  shotId?: string;
  momentId?: string;
  message: string;
}

export interface ShotDirectingGuide {
  /** Preserves DirectingHint.size contract for scene_camera_review consumers. */
  opening?: DirectingHint;
  moments: readonly MomentRequirement[];
  landing?: { subject?: string; size?: Scale };
  findings: readonly DirectingFinding[];
}

export interface SequenceDirectingReport {
  shots: Record<string, ShotDirectingGuide>;
  sequenceFindings: readonly DirectingFinding[];
}

const WIDE_SCALES = new Set<Scale>(['els', 'ls', 'ws', 'fs', 'mfs']);
const MEDIUM_OR_WIDER = new Set<Scale>(['els', 'ls', 'ws', 'fs', 'mfs', 'ms']);
const TIGHT_SCALES = new Set<Scale>(['cu', 'choker', 'ecu']);
const FACIAL_READABLE_SCALES = new Set<Scale>(['mcu', 'cu', 'choker', 'ecu']);
const HORIZONTAL_PAN_TECHNIQUES = new Set(['camera.pan-left', 'camera.pan-right', 'camera.whip-pan']);

const BODY_CONSEQUENCE_RE = /무릎|쓰러|넘어|밀려|날아|구르|바닥|벽에|균형|휘청|미끄러|주저앉|\b(kneels?|drops?\s+to|falls?|staggers?|skids?|flies?\s+back|slams?\s+into|loses?\s+balance|hits?\s+the\s+(?:floor|ground|wall)|crashes?)\b/i;
const FACIAL_RESPONSE_RE = /표정|눈빛|눈동자|눈물|얼굴|공포|경악|충격|질려|올려다보|미소|입술|굳는다|떨린다|\b(face|expression|eyes?|gaze|tears?|lips?|terrified|horror|shock\w*|looks?\s+up|wide[- ]eyed|flinches?|grimaces?)\b/i;
const DETAIL_CUE_RE = /팔찌|손목|반지|목걸이|쪽지|메모|편지|열쇠|초침|방아쇠|칼날|휴대폰\s*화면|\b(bracelets?|wrists?|rings?|necklaces?|notes?|letters?|keys?|triggers?|blades?|second\s*hand|phone\s*screen)\b/i;
const SCALE_CONTRAST_RE = /거대|괴수|거인|절벽|초고층|발밑|수백\s*미터|까마득|\b(giant|coloss\w*|kaiju|titan|towering|cliff|skyscraper|abyss|dwarfed|hundreds?\s+of\s+meters?)\b/i;
const WITHHELD_GEOGRAPHY_RE = /어둠|암흑|숨어|잠입|은신|화면\s*밖|손전등|안개|\b(darkness|hidden|stealth|infiltrat\w*|off[- ]screen|flashlight|unseen|ambush)\b/i;
const STATIC_CAMERA_RE = /^(?:camera\.static|static|fixed|locked(?:[- ]off)?|hold)$/i;

const isStatic = (technique?: string) => !technique || STATIC_CAMERA_RE.test(technique.trim());

function classifyMomentNeeds(shot: ShotDirectingContext, m: MomentEvidence): VisualNeed[] {
  const text = [m.visible, m.response, m.consequence].filter(Boolean).join(' ');
  const needs = new Set<VisualNeed>();

  if (m.phase === 'start') {
    needs.add('spatial_relation');
  } else if (m.phase === 'change') {
    needs.add('contact');
    if (shot.actionKind !== 'solo') needs.add('spatial_relation');
  } else if (m.phase === 'reaction') {
    const hasBody = BODY_CONSEQUENCE_RE.test(text);
    const hasFace = FACIAL_RESPONSE_RE.test(text);
    if (hasBody) needs.add('body_consequence');
    if (hasFace) needs.add('facial_response');
    if (!hasBody && !hasFace) {
      needs.add(shot.cutRole === 'reaction' ? 'facial_response' : 'body_consequence');
    }
  } else {
    if (shot.cutRole === 'reaction' || FACIAL_RESPONSE_RE.test(text)) needs.add('facial_response');
    if (BODY_CONSEQUENCE_RE.test(text) && shot.actionEvidence !== 'unknown') needs.add('body_consequence');
  }

  if (shot.cutRole === 'insert' || DETAIL_CUE_RE.test(text)) needs.add('detail');
  if (SCALE_CONTRAST_RE.test(text)) needs.add('scale_reference');

  return [...needs];
}

function effectiveScaleAtMoment(shot: ShotDirectingContext, m: MomentEvidence, idx: number, total: number): Scale | undefined {
  if (m.compositionFraming?.size) return m.compositionFraming.size;
  if (idx === 0) return shot.openingSize;
  if (idx === total - 1 && shot.closingSize) return shot.closingSize;
  if (isStatic(shot.camera.cameraTechnique)) return shot.openingSize;
  return undefined;
}

function evaluateMoment(
  shot: ShotDirectingContext,
  m: MomentEvidence,
  idx: number,
  total: number,
): MomentRequirement {
  const needs = classifyMomentNeeds(shot, m);
  if (!needs.length) return { momentId: m.momentId, needs, status: 'unknown' };

  const scale = effectiveScaleAtMoment(shot, m, idx, total);
  if (!scale) return { momentId: m.momentId, needs, status: 'unknown' };

  const notes: string[] = [];
  const wantsPhysical = needs.includes('spatial_relation') || needs.includes('body_consequence');
  const wantsFace = needs.includes('facial_response');
  const wantsScale = needs.includes('scale_reference');

  // Tight framing on a spatial/body beat hides stance, separation, or landing unless this is an explicit detail insert.
  if (wantsPhysical && shot.cutRole !== 'insert' && TIGHT_SCALES.has(scale)) {
    notes.push(`${m.momentId} needs ${needs.filter(n => n === 'spatial_relation' || n === 'body_consequence').join('/')} but is framed tightly (${scale}).`);
  }

  // Facial response at the end of a shot or on a static wide shot needs a tight framing or landing.
  if (wantsFace && WIDE_SCALES.has(scale)) {
    const laterTightLanding = idx < total - 1 && Boolean(shot.closingSize && FACIAL_READABLE_SCALES.has(shot.closingSize));
    if (!laterTightLanding && (isStatic(shot.camera.cameraTechnique) || idx === total - 1)) {
      notes.push(`${m.momentId} needs facial_response but remains wide (${scale}) without a tight landing.`);
    }
  }

  if (wantsScale && TIGHT_SCALES.has(scale)) {
    notes.push(`${m.momentId} needs scale_reference but is framed tightly (${scale}), losing the size contrast.`);
  }

  if (notes.length) {
    return { momentId: m.momentId, needs, status: 'conflict', note: notes.join(' ') };
  }
  return { momentId: m.momentId, needs, status: 'supported' };
}

function resolveOpeningHint(shot: ShotDirectingContext): DirectingHint | undefined {
  const first = shot.moments[0];
  const opensOnPhysicalExchange = Boolean(
    shot.cutRole !== 'reaction' &&
    shot.cutRole !== 'insert' &&
    (first?.phase === 'start' || first?.phase === 'change'),
  );

  const emotionHint = directingFromIntent(shot.card.shot, first?.visible ?? '');
  if (!opensOnPhysicalExchange) return emotionHint;

  const isSolo = shot.actionKind === 'solo';
  const targetSize: Scale = SCALE_CONTRAST_RE.test(first?.visible ?? '') ? 'ws' : 'fs';
  const angleHint = emotionHint?.angleHint ?? 'eye or slight low angle preserving stance and line of travel';
  const moveHint = isSolo
    ? 'track or hold cleanly so balance and travel remain legible'
    : 'steady track or hold keeping both subjects, separation and ground contact legible';
  const depthHint = 'deep focus keeping active bodies and spatial landmarks legible';
  const why = isSolo
    ? 'Keep full body, balance and spatial path legible before tightening onto a reaction.'
    : 'Keep both participants, separation and physical cause legible before tightening onto a reaction.';

  return { size: targetSize, angleHint, moveHint, depthHint, why };
}

function evaluateShot(ctx: SequenceDirectingContext, shot: ShotDirectingContext): ShotDirectingGuide {
  const findings: DirectingFinding[] = [];
  const opening = resolveOpeningHint(shot);
  const landing = shot.closingSize || shot.closingSubject
    ? { ...(shot.closingSubject ? { subject: shot.closingSubject } : {}), ...(shot.closingSize ? { size: shot.closingSize } : {}) }
    : undefined;

  // Defer guidance during intent_only stage so two-step viewer-intent authoring is never disrupted.
  if (!shot.photographic || shot.stage === 'intent_only') {
    return { ...(opening ? { opening } : {}), moments: [], ...(landing ? { landing } : {}), findings };
  }

  const moments = shot.moments.map((m, i) => evaluateMoment(shot, m, i, shot.moments.length));

  // Run existing sizeAdvice only when the shot does NOT open on a physical start/change exchange
  // (where wide/full framing is required even under anger/fear/tension feel).
  const firstPhase = shot.moments[0]?.phase;
  const physicalOpening = shot.cutRole !== 'reaction' && shot.cutRole !== 'insert' && (firstPhase === 'start' || firstPhase === 'change');
  if (shot.feel && shot.info) {
    if (shot.cutRole === 'insert' && shot.openingSize && TIGHT_SCALES.has(shot.openingSize)) {
      if (!shot.why) {
        findings.push({
          code: 'shot_size_intent',
          level: 'warn',
          scope: 'shot',
          shotId: shot.shotId,
          message: 'Explain in why what detail this insert isolates.',
        });
      }
    } else if (!physicalOpening) {
      for (const message of sizeAdvice(shot.card)) {
        findings.push({ code: 'shot_size_intent', level: 'warn', scope: 'shot', shotId: shot.shotId, message });
      }
    } else if (shot.openingSize && TIGHT_SCALES.has(shot.openingSize)) {
      findings.push({
        code: 'shot_size_intent',
        level: 'warn',
        scope: 'shot',
        shotId: shot.shotId,
        message: `Action ${firstPhase} opens tightly (${shot.openingSize}); confirm spatial relation and contact remain legible or open wider (${opening?.size ?? 'fs'}).`,
      });
    }
    for (const message of emotionShiftAdvice(shot.card, ctx.isV2)) {
      findings.push({ code: 'emotion_shift_cut_review', level: 'warn', scope: 'shot', shotId: shot.shotId, message });
    }
    for (const message of insertDetailAdvice(shot.card, ctx.isV2)) {
      findings.push({ code: 'insert_cut_review', level: 'warn', scope: 'shot', shotId: shot.shotId, message });
    }
  }

  for (const req of moments) {
    if (req.status === 'conflict' && req.note) {
      findings.push({
        code: 'moment_coverage_conflict',
        level: 'warn',
        scope: 'moment',
        shotId: shot.shotId,
        momentId: req.momentId,
        message: req.note,
      });
    }
  }

  // 9:16 vertical fast horizontal pan risk on active action shots (respects micro moves and intentional lineCrossings).
  if (
    ctx.format === 'shorts-9x16' &&
    shot.actionEvidence !== 'unknown' &&
    shot.camera.cameraTechnique &&
    HORIZONTAL_PAN_TECHNIQUES.has(shot.camera.cameraTechnique) &&
    shot.cameraAmplitude !== 'micro'
  ) {
    findings.push({
      code: 'action_vertical_pan_risk',
      level: 'warn',
      scope: 'shot',
      shotId: shot.shotId,
      message: `${shot.shotId} uses ${shot.camera.cameraTechnique} in shorts-9x16 action; fast horizontal pans narrow readability in vertical frames. Prefer Z-axis depth staging (dolly-in/out), vertical tilt, or an explicit micro-move.`,
    });
  }

  return {
    ...(opening ? { opening } : {}),
    moments,
    ...(landing ? { landing } : {}),
    findings,
  };
}

function evaluateSequenceGroup(shots: readonly ShotDirectingContext[]): DirectingFinding[] {
  const findings: DirectingFinding[] = [];
  const active = shots.filter(s => s.photographic && s.stage !== 'intent_only');
  const actionShots = active.filter(s => s.actionEvidence !== 'unknown' && s.cutRole !== 'insert');
  if (!actionShots.length) return findings;

  // 1. Missing geography setup on the opening action shot (unless pull-out or withheld/dark/stealth cue).
  const firstAction = actionShots[0];
  const firstText = [firstAction.feel, firstAction.info, ...firstAction.moments.map(m => m.visible)].filter(Boolean).join(' ');
  const opensAndStaysTight = Boolean(
    firstAction.openingSize &&
    TIGHT_SCALES.has(firstAction.openingSize) &&
    (!firstAction.closingSize || TIGHT_SCALES.has(firstAction.closingSize)) &&
    firstAction.camera.cameraTechnique !== 'camera.dolly-out',
  );
  if (opensAndStaysTight && !WITHHELD_GEOGRAPHY_RE.test(firstText)) {
    findings.push({
      code: 'action_missing_geography_setup',
      level: 'warn',
      scope: 'sequence',
      shotId: firstAction.shotId,
      message: `${firstAction.shotId} starts the action sequence tightly (${firstAction.openingSize}) without establishing positions or landmarks. Open wider (ws/fs/mfs) or pull out unless withholding geography deliberately.`,
    });
  }

  // 2. Chaos Cinema run: 3+ consecutive action shots with tight framing and no wider spatial reset.
  let tightRun: ShotDirectingContext[] = [];
  const flushTightRun = () => {
    if (tightRun.length >= 3) {
      const ids = tightRun.map(s => s.shotId).join(', ');
      findings.push({
        code: 'action_chaos_cinema_run',
        level: 'warn',
        scope: 'sequence',
        shotId: tightRun[0].shotId,
        message: `Consecutive tight action shots (${ids}) run without a wider spatial reset (ws/fs/mfs). Insert a wider framing or camera pull-back so positions stay legible.`,
      });
    }
    tightRun = [];
  };
  for (const shot of active) {
    if (shot.actionEvidence === 'unknown' || shot.cutRole === 'insert') {
      flushTightRun();
      continue;
    }
    const hasSpatialReset = Boolean(
      (shot.openingSize && MEDIUM_OR_WIDER.has(shot.openingSize)) ||
      (shot.closingSize && MEDIUM_OR_WIDER.has(shot.closingSize)),
    );
    const isTight = Boolean(shot.openingSize && TIGHT_SCALES.has(shot.openingSize));
    if (isTight && !hasSpatialReset) tightRun.push(shot);
    else flushTightRun();
  }
  flushTightRun();

  // 3. Action rhythm flatline: 4+ consecutive action shots sharing identical camera setup (sameCameraSetup respects reverse OTS!).
  let flatRun: ShotDirectingContext[] = [];
  const flushFlatRun = () => {
    if (flatRun.length >= 4) {
      const phases = new Set(flatRun.flatMap(s => s.moments.map(m => m.phase).filter(Boolean)));
      if (phases.size >= 2) {
        const ids = flatRun.map(s => s.shotId).join(', ');
        findings.push({
          code: 'action_rhythm_flatline',
          level: 'warn',
          scope: 'sequence',
          shotId: flatRun[0].shotId,
          message: `Action shots (${ids}) repeat the same camera setup (${flatRun[0].camera.size}, ${flatRun[0].camera.angle}, ${flatRun[0].camera.cameraTechnique ?? 'static'}) across distinct action phases. Vary scale, angle, or camera trajectory for rhythm.`,
        });
      }
    }
    flatRun = [];
  };
  for (const shot of actionShots) {
    if (!flatRun.length) {
      flatRun.push(shot);
    } else if (sameCameraSetup(flatRun[0].camera, shot.camera)) {
      flatRun.push(shot);
    } else {
      flushFlatRun();
      flatRun.push(shot);
    }
  }
  flushFlatRun();

  return findings;
}

export function resolveSequenceDirecting(ctx: SequenceDirectingContext): SequenceDirectingReport {
  const shots: Record<string, ShotDirectingGuide> = {};
  for (const shot of ctx.shots) {
    shots[shot.shotId] = evaluateShot(ctx, shot);
  }

  // Evaluate sequence findings per cycle when cycleGroups cover the shots, otherwise across the ordered list.
  const sequenceFindings: DirectingFinding[] = [];
  if (ctx.cycleGroups.length) {
    const byId = new Map(ctx.shots.map(s => [s.shotId, s]));
    const covered = new Set<string>();
    for (const group of ctx.cycleGroups) {
      const members = group.shotIds.map(id => byId.get(id)).filter((s): s is ShotDirectingContext => Boolean(s));
      for (const m of members) covered.add(m.shotId);
      if (members.length) sequenceFindings.push(...evaluateSequenceGroup(members));
    }
    const remainder = ctx.shots.filter(s => !covered.has(s.shotId));
    if (remainder.length) sequenceFindings.push(...evaluateSequenceGroup(remainder));
  } else {
    sequenceFindings.push(...evaluateSequenceGroup(ctx.shots));
  }

  return { shots, sequenceFindings };
}
