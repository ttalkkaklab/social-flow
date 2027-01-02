import { createRequire } from 'node:module';
import { checkRead, detailsIn, faceCue, footCue, foreground, hasHand, sharedGesture, stripQuotes, visibleNow, type FrameView } from './frame-evidence.js';
import {
  compareOpeningSizes,
  depthIntentFindings,
  directingFromIntent,
  physicalOpening,
  physicalInterval,
  scaleContrast,
  emotionShiftAdvice,
  insertDetailAdvice,
  sizeIntentFindings,
  type DirectingHint,
} from './shot-size.js';
import {
  CYCLE_TURN_STEPS,
  type CycleGroupRef,
  type MomentEvidence,
  type Scale,
  type SequenceDirectingContext,
  type ShotDirectingContext,
} from './directing-context.js';
import {
  sameCameraSetup,
  isReciprocalOts,
  sameIntentMeaning,
  scaleBand,
  scaleRank,
  similarCameraSetup,
  validIntentMeaning,
} from './viewer-intent.js';

export type VisualNeed =
  | 'visible_cue'
  | 'spatial_relation'
  | 'contact'
  | 'clearance'
  | 'support'
  | 'footwork'
  | 'sustained_action'
  | 'body_consequence'
  | 'facial_response'
  | 'detail'
  | 'scale_reference';

export interface MomentRequirement {
  momentId: string;
  needs: readonly VisualNeed[];
  status: 'supported' | 'conflict' | 'unknown';
  note?: string;
  review?: string;
}

export interface DirectingFinding {
  code:
    | 'shot_size_intent'
    | 'shot_depth_intent'
    | 'shot_angle_intent'
    | 'shot_focus_intent'
    | 'shot_depth_crop'
    | 'shot_static_travel'
    | 'moment_framing_mismatch'
    | 'emotion_shift_cut_review'
    | 'dialogue_focus_review'
    | 'insert_cut_review'
    | 'moment_coverage_conflict'
    | 'moment_coverage_review'
    | 'cross_scene_setup_repeat'
    | 'cycle_camera_flatline'
    | 'staged_ensemble_repeat'
    | 'isolated_pov_review'
    | 'action_chaos_cinema_run'
    | 'action_missing_geography_setup'
    | 'action_vertical_pan_risk'
    | 'action_rhythm_flatline'
    | 'ecu_overuse_in_scene'
    | 'framing_center_bias_flat'
    | 'framing_leadroom_contradiction'
    | 'framing_9x16_ui_occlusion'
    | 'lighting_flat_cu_risk'
    | 'lighting_arc_flatline'
    | 'lighting_abstract_prose'
    | 'lighting_source_ungrounded';
  level: 'warn' | 'bad';
  scope: 'shot' | 'moment' | 'sequence';
  shotId?: string;
  momentId?: string;
  consequential?: boolean;
  relatedShotIds?: readonly string[];
  scenes?: readonly number[];
  cycleId?: string;
  message: string;
}

export interface ShotDirectingGuide {
  basis?: {priority:'physical'|'viewer'|'detail';videoType?:string;feel?:string;info?:string;openingCue?:string;actionKind?:string;phase?:string;alternatives?:ReturnType<typeof compareOpeningSizes>};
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
const FACIAL_RESPONSE_RE = /표정|눈빛|눈동자|눈물|얼굴|공포|경악|충격|질려|올려다보|미소|활짝 웃|입술|\b(face|expression|eyes?|gaze|tears?|lips?|smil(?:es?|ed|ing)|grin(?:s|ned|ning)?|terrified|horror|shock\w*|looks?\s+up|wide[- ]eyed|flinches?|grimaces?)\b/i;
const DETAIL_CUE_RE = /팔찌|손목|반지|목걸이|쪽지|메모|편지|열쇠|초침|방아쇠|칼날|휴대폰\s*화면|\b(bracelets?|wrists?|rings?|necklaces?|notes?|letters?|keys?|triggers?|blades?|second\s*hand|phone\s*screen)\b/i;
const FOOTWORK_RE = /발차기|디딤발|발뒤꿈치|발끝|발을\s*(?:딛|구르)|\b(?:kicks?|kicking|footwork|boots?|heels?|feet|toes?|planted foot|supporting foot)\b/i;
const WITHHELD_GEOGRAPHY_RE = /어둠|암흑|숨어|잠입|은신|화면\s*밖|손전등|안개|\b(darkness|hidden|stealth|infiltrat\w*|off[- ]screen|flashlight|unseen|ambush)\b/i;
const ISOLATION_ANXIETY_RE = /외로|고립|고독|막막|쓸쓸|불안|답답|막힘|압박|긴장|두려|공포|초조|슬픔|슬프|밀리|\b(lonel\w*|isolat\w*|despair|uneas\w*|anxiet\w*|anxious|trapped|pressure|claustrophob\w*|dread|fear\w*|tense|tension|grief|sad\w*)\b/i;
const RESTRAINED_CU_FEEL_RE = /참는|참아|눈물|울컥|긴장|불안|압박|충격|경악|고백|결심|결정|한계|슬픔|슬프|두려|공포|분노|말이 나오지|\b(hold\w*\s+back|tears?|tense|tension|uneas\w*|anxiet\w*|shock\w*|confess\w*|resolve|decision|limit|grief|sad\w*|dread|fear\w*|anger|speechless|restrain\w*)\b/i;
const SYMMETRY_REASON_RE = /대칭|공식|증명|대결|심문|감시|정면\s*호소|데드팬|\b(symmetr\w*|formal|confront\w*|deadpan|surveillance|passport|direct\s+address|interrogat\w*)\b/i;
const ABSTRACT_LIGHT_RE = /\b(dramatic|cinematic|moody|emotional|atmospheric|nice|good)\s+light(?:ing)?\b/i;
const CONCRETE_LIGHT_RE = /\b(left|right|back|rear|rim|side|top|overhead|under|window|neon|lamp|screen|sun|moon|candle|shadow|dark|silhouette|catchlight|falloff|practical|key|fill|spot|glow|spill)\b/i;
const STATIC_CAMERA_RE = /^(?:camera\.static|static|fixed|locked(?:[- ]off)?|hold)$/i;
const LIGHT_TENSION_FEEL_RE = /공포|두려|불안|긴장|불길|무서|초조|고립|고독|외로|슬픔|절망|충격|경악|분노|위압|위협|의심|배신|결심|서늘|\b(fear(?:ful)?|dread|terror|anxiety|anxious|suspense|tension|isolat\w*|lonel\w*|grief|despair|shock\w*|anger|angry|threat\w*|intimidat\w*|suspicion|betray\w*|confront\w*|menac\w*|ominous)\b/i;
const BRIGHT_COMEDY_FEEL_RE = /코미디|유쾌|웃음|발랄|환희|기쁨|명랑|맑|햇살|밝은\s*낮|따뜻한\s*아침|해방|\b(comedy|comedic|cheerful|bright\s+day\w*|sunny|daytime|joyful|playful|lighthearted|comic|slapstick|warm\s+morning|breezy)\b/i;
const loadResolverMod = createRequire(import.meta.url);
const lightingContractMod = () => loadResolverMod('../../skills/storyboard/references/lighting-contract.js') as {
  resolveShotLighting(scene: unknown, cards: unknown[], shotId?: string): {
    structured: boolean; source: string;
    spec?: {
      mode?: string; contrastLevel?: string; faceExposure?: string; backgroundFalloff?: string;
      backlight?: { sourceId?: string }; motivatedLightProp?: { propId?: string };
      inShotChange?: unknown;
    };
    sceneSpec?: {
      baseExposure?: string; arc?: string; motivatedSources?: Array<{ id?: string }>;
    };
  };
  isAbstractLightingProse(text: unknown): boolean;
};

const isStatic = (technique?: string) => !technique || STATIC_CAMERA_RE.test(technique.trim());

function classifyMomentNeeds(shot: ShotDirectingContext, m: MomentEvidence): VisualNeed[] {
  const text = visibleNow(m.visible,true);
  const response = visibleNow(m.response ?? '',true);
  const needs = new Set<VisualNeed>();

  if (shot.cutRole === 'insert') needs.add('detail');
  const physical = shot.actionKind !== 'stillness' && !shot.cutRole;
  const interval = !m.phase && physicalInterval(shot.actionKind,m.visible);
  const exchange = m.phase === 'start' || m.phase === 'change' || interval;
  if (physical && shot.actionEvidence !== 'unknown' && FOOTWORK_RE.test(text)) needs.add('footwork');
  if (physical && exchange) {
    if (shot.actionKind === 'solo') needs.add('support');
    else needs.add('spatial_relation');
    if (m.phase === 'change' || interval) {
      if (shot.actionKind === 'noncontact') needs.add('clearance');
      else if (shot.actionKind === 'sustained') needs.add('sustained_action');
      else if (!['solo','ensemble'].includes(shot.actionKind ?? '')) needs.add('contact');
    }
  } else {
    // A reaction can be an empty seat. Its editorial role says nothing
    // about which part of a body has to be in frame.
    if (FACIAL_RESPONSE_RE.test(text) || faceCue.test(text) || faceCue.test(response)) needs.add('facial_response');
    if (shot.cutRole !== 'insert' && shot.actionEvidence !== 'unknown' &&
        BODY_CONSEQUENCE_RE.test(text.replace(/\b(?:tears?|drops?) (?:falls?|drops?)\b/gi,''))) needs.add('body_consequence');
  }

  if (DETAIL_CUE_RE.test(text) || detailsIn(text).length || hasHand(text) || footCue.test(text)) needs.add('detail');
  if (scaleContrast.test(text)) needs.add('scale_reference');

  return [...needs];
}

function effectiveScaleAtMoment(shot: ShotDirectingContext, m: MomentEvidence, idx: number, total: number): Scale | undefined {
  if (m.compositionFraming?.size) return m.compositionFraming.size;
  if (idx === 0) return shot.openingSize ?? m.cameraSize;
  if (idx === total - 1 && shot.closingSize) return shot.closingSize;
  if (m.cameraSize) return m.cameraSize;
  if (isStatic(shot.camera.cameraTechnique)) return shot.openingSize;
  return undefined;
}

// Look for a change, not the mere presence of a face, eyeline or held pose.
const expressionChange = /\b(?:(?:lifts?|raises?) (?:her |his |their |the )?(?:eyes|gaze)|(?:eyes|gaze) (?:lift|rise|widen|squeeze shut|lifts|rises|widens|widening|lifting)|squeezes? (?:her |his |their )?eyes shut|loses? (?:her |his |their )?smile|(?:embarrassed|fading|emerging) smile|smile (?:emerges|appears|fades|falters|vanishes|drops|spreads|leaving|leaves|fading)|smiles|flinches|grimaces|(?:face|expression) falls|tears (?:well|fill|form|spill)|jaw clenches)\b/gi;

// A simple named subject is evidence. A nearby name, speaker or camera target
// cannot identify a pronoun, a second person's reaction or an ambiguous alias.
function namedPrincipal(subject: string, cast: string[], ctx: SequenceDirectingContext) {
  const key = subject.trim().toLowerCase();
  const ids = cast.filter(id => [id, ...(ctx.castNames?.get(id) ?? [])].some(name => name.toLowerCase() === key));
  return ids.length === 1 ? ids[0] : undefined;
}

function changingFaces(text: string, cast: string[], ctx: SequenceDirectingContext) {
  const subjects: Array<string | undefined> = [];
  for (const sentence of stripQuotes(text).split(/[.!?;\n,]|\b(?:but|then)\b/i)) {
    const cue = visibleNow(sentence, true);
    if (/\b(?:never|without|not|cannot)\b|n['’]t\b/i.test(cue)) continue;
    for (const match of cue.matchAll(expressionChange)) {
      const prefix = cue.slice(0, match.index).trim().replace(/['’]s$/i, '');
      subjects.push(namedPrincipal(prefix,cast,ctx));
    }
  }
  return subjects;
}

function faceInTime(ctx: SequenceDirectingContext, shot: ShotDirectingContext, m: MomentEvidence, index: number, cast: string[], person: string) {
  const size = effectiveScaleAtMoment(shot, m, index, shot.moments.length);
  if (!size || !FACIAL_READABLE_SCALES.has(size)) return false;
  const guide = m.compositionFraming;
  const view = shot.card.visual?.camera?.view as (FrameView & {subjectId?:string}) | undefined;
  if (guide?.size) {
    if (guide.subjectId) return guide.subjectId === person;
    return cast.length === 1 && faceCue.test(guide.evidence ?? '');
  }
  if (index && (!isStatic(shot.camera.cameraTechnique) || size !== shot.openingSize ||
      shot.closingSubject && namedPrincipal(shot.closingSubject,cast,ctx) !== person)) return false;
  if (guide?.subjectId && guide.subjectId !== person) return false;
  if (!view || view.subjectType === 'object' || view.subjectType === 'detail') return false;
  if (view.subjectId) return view.subjectId === person;
  return cast.length === 1 && faceCue.test([view.subject, view.crop].join(' '));
}

function dialogueFocus(ctx: SequenceDirectingContext, shot: ShotDirectingContext): DirectingFinding[] {
  const { card, scene } = shot;
  if (!ctx.isV2 || !Array.isArray(card.narration) || !card.moments?.length || scene?.videoDirection?.stagedAction ||
      !loadResolverMod('../../skills/storyboard/references/shot-video.js').isGeneratedShot(scene, card)) return [];
  const lines = loadResolverMod('../../skills/storyboard/references/scene-direction.js').orderedSpeech(card) as NonNullable<typeof card.narration>;
  if (!lines.some(line => typeof line?.tts === 'string' && line.tts.trim() && (line.delivery === 'on_screen' || line.delivery === 'off_screen') &&
    line.voiceoverKind !== 'inner_thought')) return [];

  const cast = [...new Set(contractCastOf(card))];
  const ids = new Set<string>(), rivals = new Set<string>();
  shot.moments.forEach((m, index) => {
    const visible = changingFaces(m.visible, cast, ctx);
    const response = changingFaces(m.response ?? '', cast, ctx);
    const faces = [...visible, ...response];
    if (!faces.length) return;
    const needs = classifyMomentNeeds(shot, m);
    // Eyes and lips can carry the expression itself. They still count as
    // detail for framing, but only a separate cue competes for attention.
    const evidence = visibleNow(m.visible, true);
    const detail = shot.cutRole === 'insert' || DETAIL_CUE_RE.test(evidence) || hasHand(evidence) ||
      footCue.test(evidence) || /\b(?:charm|cord|banner)\b/i.test(evidence) ||
      detailsIn(evidence).some(d => d.label !== 'lips' && d.label !== 'tears/eyes');
    const committed = response.length > 0 || shot.cutRole === 'reaction' || m.phase === 'reaction' ||
      (m.requiresRead && needs.includes('facial_response') && !detail);
    if (cast.length < 2 && !detail && !committed) return;
    if (faces.every(person => person && faceInTime(ctx, shot, m, index, cast, person))) return;
    ids.add(m.momentId);
    if (cast.length > 1) rivals.add('the other face');
    if (detail) rivals.add('hands or a moving detail');
  });
  if (!ids.size) return [];
  const rival = [...rivals].join(' and ') || 'the surrounding action';
  return [{code:'dialogue_focus_review', level:'warn', scope:'shot', shotId:shot.shotId,
    message:`At ${[...ids].join(', ')} — does the changing face draw the eye before the next line, even beside ${rival}? Compare holding the frame, moving attention in time and cutting. What would each lose?`}];
}

function evaluateMoment(
  shot: ShotDirectingContext,
  m: MomentEvidence,
  idx: number,
  total: number,
): MomentRequirement {
  const needs = classifyMomentNeeds(shot, m);
  if (!needs.length && !m.requiresRead) return { momentId: m.momentId, needs, status: 'unknown' };
  if (!needs.length) needs.push('visible_cue');

  const scale = effectiveScaleAtMoment(shot, m, idx, total);
  const cue = visibleNow(m.visible,true);
  const soleMove = total === 1 && !isStatic(shot.camera.cameraTechnique) && !!shot.closingSize;
  const review = (message:string):MomentRequirement =>
    ({momentId:m.momentId,needs,status:'unknown',review:message});
  if (!scale) {
    // Direction drafts can still be edited before an opening exists.
    // The camera review separately requires an authored opening size.
    if (!shot.openingSize && isStatic(shot.camera.cameraTechnique) && !m.phase)
      return {momentId:m.momentId,needs,status:'unknown'};
    if (m.requiresRead && needs.every(n=>n==='facial_response') &&
        shot.openingSize && shot.closingSize && [shot.openingSize,shot.closingSize].every(s=>FACIAL_READABLE_SCALES.has(s)))
      return review('Confirm the face stays in view through this interval or give the moment its own cameraSize.');
    const decisive = m.requiresRead || m.phase === 'change' || needs.includes('footwork') ||
      (!m.phase && physicalInterval(shot.actionKind,m.visible));
    return { momentId: m.momentId, needs, status: 'unknown',
      ...(decisive ? {note: `${m.momentId} needs ${needs.join('/')} during the move. Set cameraSize on this moment or bind a composition guide with framing.size. Neither a pose nor a later landing establishes this frame.`} : {}) };
  }

  const notes: string[] = [];
  const reviews: string[] = [];
  const wantsPhysical = needs.includes('spatial_relation') || needs.includes('body_consequence') || needs.includes('support');
  const wantsFace = needs.includes('facial_response');
  const wantsScale = needs.includes('scale_reference');

  const opening = idx===0 ? shot.card.visual?.camera?.view as FrameView | undefined : undefined;
  if (m.requiresRead) {
    const landing = idx > 0 && idx === total-1 ? shot.card.shot?.landing : undefined;
    const guide = m.compositionFraming;
    const view = opening ?? landing ??
      (guide?.evidence ? {subject:guide.subjectId,crop:guide.evidence} : undefined);
    const check = checkRead(cue,view,WIDE_SCALES.has(scale),TIGHT_SCALES.has(scale));
    if (check.conflict) {
      if (soleMove) reviews.push(check.conflict+' Identify when the moving frame reaches the detail.');
      else notes.push(check.conflict);
    }
    if (check.review) reviews.push(check.review);
    const window = m.readWindow;
    if (window && TIGHT_SCALES.has(scale)) {
      const overlap = shot.moments.find((other,j)=>{
        if (j>=idx || !other.requiresRead || !other.readWindow ||
            other.readWindow.end<=window.start || other.readWindow.start>=window.end) return false;
        const earlier = effectiveScaleAtMoment(shot,other,j,total);
        return earlier && TIGHT_SCALES.has(earlier) &&
          faceCue.test(visibleNow(other.visible,true)) !== faceCue.test(cue) &&
          (needs.includes('detail') || detailsIn(visibleNow(other.visible,true)).length);
      });
      if (overlap) reviews.push('Show how this cue shares the frame with '+overlap.momentId+' during their overlapping read windows.');
    }
  }

  if (needs.includes('footwork') && !['els','ls','ws','fs'].includes(scale)) {
    notes.push(`${m.momentId} requires footwork but ${scale} crops the feet. Frame the support and travel or isolate the detail in an insert.`);
  } else if (wantsPhysical && (TIGHT_SCALES.has(scale) || scale === 'mcu')) {
    notes.push(`${m.momentId} needs ${needs.join('/')} but is framed tightly (${scale}).`);
  }
  if (needs.includes('detail') && WIDE_SCALES.has(scale) && shot.cutRole === 'insert' && !foreground.test(cue+' '+(opening?.crop ?? ''))) {
    notes.push(`${m.momentId} is a detail insert in ${scale}. Verify the detail fills enough of the frame.`);
  }

  // Facial response at the end of a shot or on a static wide shot needs a tight framing or landing.
  if (wantsFace && WIDE_SCALES.has(scale)) {
    const laterTightLanding = idx < total - 1 && Boolean(shot.closingSize && FACIAL_READABLE_SCALES.has(shot.closingSize));
    if (m.requiresRead && ((scale==='mfs' && sharedGesture(cue)) || (soleMove && FACIAL_READABLE_SCALES.has(shot.closingSize!)))) {
      reviews.push('Verify the expression at delivery size during its read window. Name the other visible cue or the arrival of the close view.');
    } else if (m.requiresRead || (!laterTightLanding && (isStatic(shot.camera.cameraTechnique) || idx === total - 1))) {
      // A move can read the face close and then open onto the place. The words do not say whose face each moment
      // means, so unless the guides name two people an unprotected landing becomes a question. A protected one
      // stays a conflict.
      const person = m.compositionFraming?.subjectId;
      const readClose = !isStatic(shot.camera.cameraTechnique) && shot.moments.slice(0,idx).some((other,j)=>{
        const earlier = effectiveScaleAtMoment(shot,other,j,total), closeOn = other.compositionFraming?.subjectId;
        return !(person && closeOn && person !== closeOn) && earlier && FACIAL_READABLE_SCALES.has(earlier) && classifyMomentNeeds(shot,other).includes('facial_response');
      });
      if (readClose && !m.requiresRead)
        reviews.push(`${m.momentId} opens to ${scale} after a close view of a face. Check that the same person's change finishes while the frame is still close and that no new expression first appears here.`);
      else notes.push(`${m.momentId} needs facial_response but is wide (${scale}) when the expression must read.` +
        (readClose ? ' If this interval protects the place or the distance, describe that and leave the expression to the close moment.' : ''));
    }
  }

  if (wantsScale && TIGHT_SCALES.has(scale)) {
    notes.push(`${m.momentId} needs scale_reference but is framed tightly (${scale}), losing the size contrast.`);
  }

  if (notes.length) {
    return { momentId: m.momentId, needs, status: 'conflict', note: notes.join(' ') };
  }
  if (reviews.length) return review(reviews.join(' '));
  return { momentId: m.momentId, needs, status: 'supported' };
}

const FACE_CUE = /표정|눈빛|눈동자|눈물|얼굴|입술|미소|살짝 웃|눈가|볼이|시선|\b(?:faces?|expressions?|eyes?|gaze|tears?|lips?|smil\w*|blush\w*|cheeks?)\b/i;
const SCENERY = /벽면|벽돌|뒷벽|배경|커튼|바닥|천장|풍경|(?:^|\s)벽(?:이|에|을|$)|\b(?:walls?|bricks?|curtains?|ceiling|floor|scenery|background|backdrop)\b/i;
const HIDDEN = /보이지 않|화면 밖|숨겨|\b(?:hidden|unseen|off[- ]screen|out of frame|without|never|not)\b/i;

// Restrict travel conflicts to affirmative camera instructions. An actor can move in a held shot.
function commandsTravel(reason: string) {
  return reason.split(/[.!?;\n]|\bthen\s+/i).some(sentence => {
    const command = sentence.split(/\b(?:instead of|rather than|without|would|could|might)\b/i)[0].trim();
    if (/않|대신|말고|없이|금지/.test(command)) return false;
    return /^(?:(?:the )?camera\s+)?(?:(?:slowly|gently|quickly|gradually|small|slight|slow|gentle)\s+)?(?:doll(?:y|ies)\s+(?:from|toward|in|out|back|forward)|(?:pulls?|ease)\s+back|push(?:es)?\s+in|pans?\s+(?:left|right|to)|tilts?\s+(?:up|down)|zooms?\s+(?:in|out))\b/i.test(command)
      || /^(?:카메라(?:는|가|를)?\s*)?(?:돌리\s*(?:인|아웃)|줌\s*(?:인|아웃)|(?:왼쪽|오른쪽)으로\s*팬)/.test(command);
  });
}

// The opening subject cannot span head to toe inside a thigh-up crop. Do not
// interpret background extras, sound cues or a later reveal as the opening subject.
function fullHeightFocus(target: string) {
  const opening = target.split(/\b(?:then|later|eventually|at the end|before revealing)\b|이후|나중에/i)[0];
  if (HIDDEN.test(opening) || /배경|뒤쪽|소리|\b(?:background|behind|distant|sound|footsteps|audible)\b/i.test(opening)) return false;
  return /\b(?:head[- ]to[- ]toe|full[- ](?:body|length)|(?:head|eyes?|face|hair)\s+(?:down\s+)?to\s+(?:(?:his|her|their|the)\s+)?(?:shoes|toes?|feet|boots|heels))\b|(?:머리|눈|얼굴)부터\s*(?:발끝|구두|신발|부츠)까지/i.test(opening);
}

function alignmentFindings(shot: ShotDirectingContext, physical: boolean, sceneShots: readonly ShotDirectingContext[] = []): DirectingFinding[] {
  const findings: DirectingFinding[] = [];
  const flag = (code:DirectingFinding['code'],message:string) =>
    findings.push({code,level:'warn',scope:'shot',shotId:shot.shotId,consequential:true,message});
  const advise = (code:DirectingFinding['code'],message:string) =>
    findings.push({code,level:'warn',scope:'shot',shotId:shot.shotId,consequential:false,message});
  const camera = shot.camera;
  const cue = [shot.moments[0]?.visible,shot.info].map(s=>visibleNow(s ?? '')).join(' ');
  const focus = camera.focusTarget ?? '';
  const face = !physical && shot.cutRole !== 'insert' && FACE_CUE.test(cue) && !HIDDEN.test(cue);
  if (face && (['overhead','ground','worm'].includes(camera.angle) || camera.viewMode === 'rear')) {
    flag('shot_angle_intent','Check the sightline to the expression from this angle or rear view. Explain which facial cue remains visible.');
  }
  if (camera.depthMode === 'shallow' && !camera.rackFocus && (face || physical) &&
      SCENERY.test(focus) && !FACE_CUE.test(focus) && !HIDDEN.test(focus) &&
      !/인물|사람|선수|손|몸|실루엣|\b(?:people|person|actor|figure|fighter|body|hand|silhouette|reflection)\b/i.test(focus)) {
    flag('shot_focus_intent', 'Check whether focus on "' + focus + '" leaves the ' +
      (physical ? 'physical change' : 'expression') + ' readable at the intended instant.');
  }
  if (shot.openingSize && !['els','ls','ws','fs'].includes(shot.openingSize) &&
      shot.cutRole !== 'insert' && fullHeightFocus(focus.split(' | ')[0])) {
    flag('shot_depth_crop','The first sharp subject extends to the feet outside the ' + shot.openingSize +
      ' opening. Align the focus description with the crop or state which other subject or later frame shows the feet.');
  }
  if (isStatic(camera.cameraTechnique) && shot.holdReason && commandsTravel(shot.holdReason)) {
    flag('shot_static_travel','The hold reason directs camera travel. State the actual move or explain the fixed frame without commanding travel.');
  }
  // Advisory lighting source grounding check (always consequential: false — editorial prompts, never score gates).
  const lc = lightingContractMod();
  const sceneCards = sceneShots.length ? sceneShots.map(s => s.card) : [shot.card];
  const resolvedLight = lc.resolveShotLighting(shot.scene, sceneCards, shot.shotId);
  if (resolvedLight.structured) {
    const spec = resolvedLight.spec;
    const sources = resolvedLight.sceneSpec?.motivatedSources ?? [];
    if (spec?.backlight?.sourceId && sources.length > 0 && !sources.some(src => src.id === spec.backlight!.sourceId)) {
      advise('lighting_source_ungrounded',
        `${shot.shotId} backlight references sourceId "${spec.backlight.sourceId}" which is not listed in scene directionDefaults.lightingSpec.motivatedSources.`);
    }
    const rawProps = shot.card.visual?.props;
    const shotProps = Array.isArray(rawProps) ? rawProps.filter((p): p is string => typeof p === 'string') : [];
    if (spec?.motivatedLightProp?.propId && shotProps.length > 0 && !shotProps.includes(spec.motivatedLightProp.propId)) {
      advise('lighting_source_ungrounded',
        `${shot.shotId} motivatedLightProp "${spec.motivatedLightProp.propId}" is not in visual.props for this shot.`);
    }
  }
  return findings;
}

function evaluateShot(ctx: SequenceDirectingContext, shot: ShotDirectingContext): ShotDirectingGuide {
  const findings: DirectingFinding[] = [];
  const first = shot.moments[0];
  const physical = physicalOpening(shot.card.shot,first?.visible ?? '',first?.phase,shot.actionKind);
  const insert: DirectingHint | undefined = shot.cutRole === 'insert' ? {
    size:shot.openingSize==='ecu'?'ecu':'cu',
    why:'Make the decisive detail legible without revealing the next state.',
    angleHint:'Choose a clear line to the contact point. Use overhead for surface geometry.',
    moveHint:'Hold through contact unless a shift uncovers the evidence.',
    ...(shot.card.shot?.depth && shot.card.shot.depth.mode !== 'none' ? {depthHint:'Keep both edges of the interaction legible. Separate overlapping hands.'} : {}),
  } : undefined;
  const opening = insert ?? physical ?? directingFromIntent(shot.card.shot,first?.visible);
  const basis: ShotDirectingGuide['basis'] = {
    priority: insert ? 'detail' : physical ? 'physical' : 'viewer',
    videoType: ctx.videoType, feel:shot.feel, info:shot.info, openingCue:first?.visible,
    actionKind:shot.actionKind, phase:first?.phase,
    ...(!opening ? {alternatives:compareOpeningSizes(shot.feel,first?.visible || shot.info)} : {}),
  };
  const landing = shot.closingSize || shot.closingSubject
    ? { ...(shot.closingSubject ? { subject: shot.closingSubject } : {}), ...(shot.closingSize ? { size: shot.closingSize } : {}) }
    : undefined;

  // Defer guidance during intent_only stage so two-step viewer-intent authoring is never disrupted.
  if (!shot.photographic || shot.stage === 'intent_only') {
    return { ...(shot.photographic ? {basis} : {}), ...(opening ? { opening } : {}), moments: [], ...(landing ? { landing } : {}), findings };
  }

  const moments = shot.moments.map((m, i) => evaluateMoment(shot, m, i, shot.moments.length));

  const sameScene = ctx.shots.filter(other => other.sceneNo === shot.sceneNo);
  findings.push(...alignmentFindings(shot,!!physical,sameScene));
  findings.push(...dialogueFocus(ctx, shot));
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
    } else if (!physical) {
      for (const item of sizeIntentFindings(shot.card)) {
        findings.push({
          code: 'shot_size_intent',
          level: 'warn',
          scope: 'shot',
          shotId: shot.shotId,
          ...(item.consequential ? { consequential: true } : {}),
          message: item.message,
        });
      }
    } else if (shot.openingSize && TIGHT_SCALES.has(shot.openingSize)) {
      findings.push({
        code: 'shot_size_intent',
        level: 'warn',
        scope: 'shot',
        shotId: shot.shotId,
        consequential: true,
        message: `Action ${first?.phase ?? 'interval'} opens tightly (${shot.openingSize}); confirm the decisive change remains legible or open wider (${opening?.size ?? 'fs'}).`,
      });
    }
    for (const item of depthIntentFindings(shot.card, first?.visible ?? '', opening)) {
      findings.push({
        code: 'shot_depth_intent',
        level: 'warn',
        scope: 'shot',
        shotId: shot.shotId,
        ...(item.consequential ? { consequential: true } : {}),
        message: item.message,
      });
    }
    for (const message of emotionShiftAdvice(shot.card, ctx.isV2)) {
      findings.push({ code: 'emotion_shift_cut_review', level: 'warn', scope: 'shot', shotId: shot.shotId, consequential: true, message });
    }
    for (const message of insertDetailAdvice(shot.card, ctx.isV2)) {
      findings.push({ code: 'insert_cut_review', level: 'warn', scope: 'shot', shotId: shot.shotId, message });
    }
  }

  for (const [idx,m] of shot.moments.entries()) {
    if (!m.cameraSize) continue;
    const expected = [m.compositionFraming?.size,idx===0 ? shot.openingSize : undefined,
      idx===shot.moments.length-1 && idx>0 ? shot.closingSize : undefined];
    if (expected.some(size=>size && scaleRank(size)!==scaleRank(m.cameraSize))) {
      findings.push({code:'moment_framing_mismatch',level:'warn',scope:'moment',shotId:shot.shotId,
        momentId:m.momentId,consequential:true,
        message:`${m.momentId} cameraSize ${m.cameraSize} disagrees with its opening, landing or composition guide. Reconcile the planned crop.`});
    }
  }
  for (const [index,req] of moments.entries()) {
    if (req.review) {
      findings.push({code:'moment_coverage_review',level:'warn',scope:'moment',shotId:shot.shotId,
        momentId:req.momentId,consequential:true,message:req.review});
    }
    if (req.note) {
      findings.push({
        code: 'moment_coverage_conflict',
        level: shot.moments[index].requiresRead ? 'bad' : 'warn',
        scope: 'moment',
        shotId: shot.shotId,
        momentId: req.momentId,
        consequential: true,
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

  // Emotional framing & lighting advisories (non-gating unless a direct declaration-geometry contradiction exists).
  const plan = shot.card.shot;
  const fr = plan?.framing;
  const eyelineH = (plan?.eyeline as { horizontal?: string } | undefined)?.horizontal;
  const feelInfo = `${shot.feel ?? ''} ${shot.info ?? ''}`;
  if (fr?.leadRoom && fr.subjectPlacement?.horizontal && (eyelineH === 'left' || eyelineH === 'right')) {
    const onLeft = fr.subjectPlacement.horizontal === 'far-left' || fr.subjectPlacement.horizontal === 'left-third';
    const onRight = fr.subjectPlacement.horizontal === 'far-right' || fr.subjectPlacement.horizontal === 'right-third';
    const actuallyShortSided = (eyelineH === 'left' && onLeft) || (eyelineH === 'right' && onRight);
    const actuallyOpen = (eyelineH === 'left' && onRight) || (eyelineH === 'right' && onLeft);
    if (['short-sided', 'choked'].includes(fr.leadRoom.state) && actuallyOpen) {
      findings.push({
        code: 'framing_leadroom_contradiction',
        level: 'warn',
        scope: 'shot',
        shotId: shot.shotId,
        consequential: true,
        message: `${shot.shotId} declares leadRoom "${fr.leadRoom.state}" while eyeline is "${eyelineH}" and subjectPlacement is "${fr.subjectPlacement.horizontal}" (which actually leaves open look room). Pin the subject to the "${eyelineH}" edge or set leadRoom.state to "open".`,
      });
    } else if (fr.leadRoom.state === 'open' && actuallyShortSided) {
      findings.push({
        code: 'framing_leadroom_contradiction',
        level: 'warn',
        scope: 'shot',
        shotId: shot.shotId,
        consequential: true,
        message: `${shot.shotId} declares leadRoom "open" while eyeline is "${eyelineH}" and subjectPlacement is "${fr.subjectPlacement.horizontal}" (pinning gaze against the near edge). Place the subject on the opposite third or declare "short-sided".`,
      });
    }
  }

  if (
    shot.photographic &&
    shot.openingSize &&
    ['els', 'ls', 'ws', 'ms', 'mcu'].includes(shot.openingSize) &&
    ISOLATION_ANXIETY_RE.test(feelInfo) &&
    !shot.intentionalHoldMotif
  ) {
    const explicitCentered = fr?.balance === 'centered_formal' || fr?.subjectPlacement?.horizontal === 'center';
    const hasSymmetryReason = SYMMETRY_REASON_RE.test(`${fr?.reason ?? ''} ${shot.why ?? ''}`);
    if (explicitCentered && !hasSymmetryReason) {
      findings.push({
        code: 'framing_center_bias_flat',
        level: 'warn',
        scope: 'shot',
        shotId: shot.shotId,
        message: `${shot.shotId} (${shot.openingSize}) centers the subject on an isolation/anxiety beat without a symmetry rationale, risking a flat CCTV or passport-photo look. Consider edge_isolated, prop_counterweight, or short_sided framing with deliberate negative space.`,
      });
    }
  }

  if (ctx.format === 'shorts-9x16' && fr?.subjectPlacement) {
    const h = fr.subjectPlacement.horizontal;
    const v = fr.subjectPlacement.vertical;
    const rightUiHit = h === 'far-right' && v !== 'upper' && Boolean(shot.openingSize && ['ms', 'mcu', 'cu', 'mfs'].includes(shot.openingSize));
    const bottomUiHit = v === 'lower' && Boolean(shot.openingSize && ['els', 'ls', 'ws'].includes(shot.openingSize));
    if (rightUiHit || bottomUiHit) {
      findings.push({
        code: 'framing_9x16_ui_occlusion',
        level: 'warn',
        scope: 'shot',
        shotId: shot.shotId,
        message: rightUiHit
          ? `${shot.shotId} places the subject at far-right in shorts-9x16, overlapping the right-edge social UI buttons. Mirror short-siding to far-left so the face stays clear of overlays.`
          : `${shot.shotId} places a distant subject in the lower band of shorts-9x16, overlapping bottom captions/UI. Raise the subject to the mid-lower safe boundary (around y=0.56-0.63) and use the upper vertical expanse as negative space.`,
      });
    }
  }

  const lt = plan?.lighting;
  if (
    shot.photographic &&
    shot.openingSize &&
    TIGHT_SCALES.has(shot.openingSize) &&
    (RESTRAINED_CU_FEEL_RE.test(feelInfo) || LIGHT_TENSION_FEEL_RE.test(feelInfo)) &&
    !BRIGHT_COMEDY_FEEL_RE.test(feelInfo)
  ) {
    const flatDeclared = lt && (lt.mode === 'inherit_scene' || lt.contrastLevel === 'flat_neutral' || lt.faceExposure === 'even');
    const noOwnLight = !lt && !plan?.light;
    const justifiedEven = Boolean(lt?.reason && SYMMETRY_REASON_RE.test(lt.reason));
    if ((flatDeclared || noOwnLight) && !justifiedEven) {
      findings.push({
        code: 'lighting_flat_cu_risk',
        level: 'warn',
        scope: 'shot',
        shotId: shot.shotId,
        consequential: false,
        message: `${shot.shotId} (${shot.openingSize}) carries a tense or restrained emotional beat without directional light sculpture, risking a flat front-lit portrait. Author shot_icons.lighting (e.g. angle_and_exposure, rear-rim backlight, shadowed front face, pinpoint eye catchlight, dark background falloff) or explain why even lighting serves the beat.`,
      });
    }
  }

  const lightProse = [plan?.light, shot.sceneLightingText].filter((s): s is string => typeof s === 'string' && Boolean(s.trim()));
  if (lightProse.some(t => ABSTRACT_LIGHT_RE.test(t) && !CONCRETE_LIGHT_RE.test(t))) {
    findings.push({
      code: 'lighting_abstract_prose',
      level: 'warn',
      scope: 'shot',
      shotId: shot.shotId,
      consequential: false,
      message: `${shot.shotId} uses abstract lighting adjectives ("dramatic/cinematic/moody lighting") without naming a concrete light source, camera-relative direction, shadow ratio or background falloff.`,
    });
  }

  return {
    basis,
    ...(opening ? { opening } : {}),
    moments,
    ...(landing ? { landing } : {}),
    findings,
  };
}

function hasDistinctIntents(run: readonly ShotDirectingContext[]): boolean {
  const valid = run.map(s => s.camera).filter(validIntentMeaning);
  for (let i = 1; i < valid.length; i++) {
    if (!sameIntentMeaning(valid[0], valid[i])) return true;
  }
  return false;
}

// A change of pitch can leave the same two people at the same apparent scale.
// Compare the optical axes in the shared set, including across scene boundaries.
function repeatedEnsemble(run: readonly ShotDirectingContext[]): boolean {
  const first = run[0];
  if (!first.camera.size || !hasDistinctIntents(run)) return false;
  const axes: number[][] = [];
  let shared: string[] | undefined;
  let set: string | undefined;
  for (const [i, shot] of run.entries()) {
    const camera = shot.camera;
    if (shot.intentionalHoldMotif || !isStatic(camera.cameraTechnique) || camera.rackFocus ||
        camera.size !== first.camera.size || camera.depthMode !== first.camera.depthMode ||
        (i && isReciprocalOts(run[i-1].camera, camera))) return false;
    const location = shot.card.shot?.location as {id?:string; staging?:{
      actors?: {id:string}[]; camera?: {position:number[]; target:number[]}[]
    }} | undefined;
    if (!location?.id || (set && location.id !== set)) return false;
    set = location.id;
    const staging = location.staging;
    if (!Array.isArray(staging?.actors)) return false;
    const actors = new Set(staging.actors.map(a => a?.id).filter(Boolean));
    shared = shared ? shared.filter(id => actors.has(id)) : [...actors];
    if (shared.length < 2) return false;
    const key = staging.camera?.[0];
    if (!key || ![key.position,key.target].every(v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite))) return false;
    const axis = key.target.map((x,j) => x - key.position[j]);
    const length = Math.hypot(...axis);
    if (!length) return false;
    const unit = axis.map(x => x/length);
    if (axes.some(other => other.reduce((dot,x,j) => dot + x*unit[j],0) <= Math.cos(Math.PI/6))) return false;
    axes.push(unit);
  }
  return true;
}

function evaluateNarrativeCameraProgression(
  ctx: SequenceDirectingContext,
  active: readonly ShotDirectingContext[],
  group?: CycleGroupRef,
): DirectingFinding[] {
  const findings: DirectingFinding[] = [];
  const narrative = active.filter(s => s.cutRole !== 'insert');
  if (narrative.length < 2) return findings;

  const flatlineCoveredShots = new Set<string>();
  let run: ShotDirectingContext[] = [];

  const canExtendFlatRun = (prev: ShotDirectingContext, curr: ShotDirectingContext): boolean => {
    if (curr.intentionalHoldMotif || prev.intentionalHoldMotif) return false;
    if (!similarCameraSetup(prev.camera, curr.camera)) return false;
    if (curr.camera.angle !== run[0].camera.angle) return false;
    if (Math.abs((curr.camera.rollDeg ?? 0) - (run[0].camera.rollDeg ?? 0)) >= 5) return false;
    const baseTech = (run[0].camera.cameraTechnique ?? 'static').toLowerCase();
    const currTech = (curr.camera.cameraTechnique ?? 'static').toLowerCase();
    if (baseTech !== currTech) return false;
    // Check across the whole candidate run that neither depth mode nor scale spread breaks out.
    const candidate = [...run, curr];
    const depthModes = new Set(candidate.map(s => s.camera.depthMode).filter((d): d is string => Boolean(d)));
    if (depthModes.size > 1) return false;
    const ranks = candidate.map(s => scaleRank(s.camera.size)).filter((r): r is number => r !== undefined);
    if (ranks.length !== candidate.length) return false;
    const spread = Math.max(...ranks) - Math.min(...ranks);
    const bands = new Set(candidate.map(s => scaleBand(s.camera.size)).filter(Boolean));
    // Allow at most 1 rank spread, or within one shared band (e.g. fs/mfs/ms all in medium).
    return spread <= 1 || bands.size === 1;
  };

  const flushNarrativeRun = () => {
    if (run.length >= 3) {
      const scenes = [...new Set(run.map(s => s.sceneNo).filter((n): n is number => typeof n === 'number'))];
      const spansMultipleScenes = scenes.length >= 2;
      const withinCycleLongRun = Boolean(group?.cycleId) && run.length >= 4;
      const turnSteps = [...new Set(run.flatMap(s => (s.cycleSteps ?? []).filter(step => CYCLE_TURN_STEPS.has(step))))];
      const hasShift = run.some(s => emotionShiftAdvice(s.card, ctx.isV2).length > 0);
      const motivatedChangeNeeded = hasDistinctIntents(run) || turnSteps.length > 0 || hasShift;

      if ((spansMultipleScenes || withinCycleLongRun) && motivatedChangeNeeded) {
        const relatedShotIds = run.map(s => s.shotId);
        const sizes = [...new Set(run.map(s => s.camera.size).filter(Boolean))].join('/');
        const angle = run[0].camera.angle;
        const tech = run[0].camera.cameraTechnique ?? 'camera.static';
        const cycleNote = group?.cycleId
          ? ` in cycle ${group.cycleId}${turnSteps.length ? ` (${turnSteps.join(', ')})` : ''}`
          : '';
        const sceneNote = scenes.length >= 2 ? ` across scenes ${scenes.join(', ')}` : '';
        // Anchor a consequential finding on each shot from the 3rd shot onward (plus any earlier shot with an emotional shift)
        // so per-scene review of later/climactic scenes cannot ignore the flatline.
        run.forEach((member, idx) => {
          const isShiftShot = emotionShiftAdvice(member.card, ctx.isV2).length > 0;
          if (idx < 2 && !isShiftShot) return;
          flatlineCoveredShots.add(member.shotId);
          findings.push({
            code: 'cycle_camera_flatline',
            level: 'warn',
            scope: 'sequence',
            shotId: member.shotId,
            consequential: true,
            relatedShotIds,
            ...(scenes.length ? { scenes } : {}),
            ...(group?.cycleId ? { cycleId: group.cycleId } : {}),
            message:
              `Consecutive shots (${relatedShotIds.join(', ')})${sceneNote}${cycleNote} keep unvaried camera posture (${angle} angle, ${sizes} sizes, ${tech}) while viewer feel/info shifts. ` +
              `Differentiate shot size (e.g. step into mcu/cu for emotional turns or ws for spatial context), camera angle, optical depth/focus, or motivate a camera move; preserve camera.static with a specific reason where stillness itself carries the contrast.`,
          });
        });
      }
    }
    run = [];
  };

  for (const shot of narrative) {
    if (shot.intentionalHoldMotif || scaleRank(shot.camera.size) === undefined) {
      flushNarrativeRun();
      continue;
    }
    if (run.length && !canExtendFlatRun(run[run.length - 1], shot)) {
      // A wider leading view can end one run while its suffix begins another.
      const suffix = run.slice(1);
      flushNarrativeRun();
      run = suffix;
      while (run.length && !canExtendFlatRun(run[run.length - 1], shot)) run.shift();
    }
    run.push(shot);
  }
  flushNarrativeRun();

  for (let i = 2; i < narrative.length; i++) {
    const shotId = narrative[i].shotId;
    const trio = narrative.slice(i-2,i+1);
    if (!repeatedEnsemble(trio)) continue;
    flatlineCoveredShots.add(shotId);
    const relatedShotIds = trio.map(s => s.shotId);
    findings.push({
      code:'staged_ensemble_repeat', level:'warn', scope:'sequence', consequential:true,
      shotId, relatedShotIds, ...(group?.cycleId ? {cycleId:group.cycleId} : {}),
      message:`${relatedShotIds.join(', ')} hold the same scale on shared actors with Blender viewing directions less than 30 degrees apart. Compare a different setup at the emotional turn or explain what the repeated view reveals.`,
    });
  }

  // Cross-scene adjacent repeated setup (even for 2-shot transitions across scene boundaries).
  for (let i = 1; i < narrative.length; i++) {
    const prev = narrative[i - 1];
    const curr = narrative[i];
    if (flatlineCoveredShots.has(curr.shotId)) continue;
    if (prev.sceneNo === undefined || curr.sceneNo === undefined || prev.sceneNo === curr.sceneNo) continue;
    if (prev.intentionalHoldMotif || curr.intentionalHoldMotif) continue;
    if (!validIntentMeaning(prev.camera) || !validIntentMeaning(curr.camera)) continue;
    if (sameIntentMeaning(prev.camera, curr.camera)) continue;
    if (!sameCameraSetup(prev.camera, curr.camera)) continue;
    const cycleNote = group?.cycleId ? ` in cycle ${group.cycleId}` : '';
    findings.push({
      code: 'cross_scene_setup_repeat',
      level: 'warn',
      scope: 'sequence',
      shotId: curr.shotId,
      consequential: true,
      relatedShotIds: [prev.shotId, curr.shotId],
      scenes: [prev.sceneNo, curr.sceneNo],
      ...(group?.cycleId ? { cycleId: group.cycleId } : {}),
      message:
        `${prev.shotId} (scene ${prev.sceneNo}) and ${curr.shotId} (scene ${curr.sceneNo})${cycleNote} have distinct feel/info across a scene boundary but repeat the identical camera setup (${curr.camera.size}, ${curr.camera.angle}, ${curr.camera.cameraTechnique ?? 'camera.static'}). ` +
        `Adjust distance, angle, depth/focus, or movement for the new beat, or state why a matched static frame is intentional.`,
    });
  }

  return findings;
}

const loadContract = createRequire(import.meta.url);
const contractCastOf = (card: ShotDirectingContext['card']): string[] =>
  (loadContract('../../skills/storyboard/references/structure-contract.js').castOf(card) as string[] | undefined) ?? [];

function showsObserverOrReaction(neighbor: ShotDirectingContext | undefined, viewerId?: string): boolean {
  if (!neighbor || !neighbor.photographic || neighbor.stage === 'intent_only') return false;
  const neighborMode = neighbor.camera.viewMode?.trim().toLowerCase();
  if (neighborMode === 'pov' && (!viewerId || !neighbor.camera.viewViewerId || neighbor.camera.viewViewerId === viewerId)) {
    return false;
  }
  if (neighbor.cutRole === 'reaction' || neighbor.camera.cutRole === 'reaction') return true;
  if (viewerId) {
    if (neighbor.camera.viewSubjectId === viewerId) return true;
    if (neighborMode === 'ots' && neighbor.camera.viewViewerId === viewerId) return true;
    if (contractCastOf(neighbor.card).includes(viewerId)) return true;
    if (neighbor.moments.some(m => m.compositionFraming?.subjectId === viewerId)) return true;
    return false;
  }
  // Legacy POV without viewerId: accept an adjacent photographic shot showing a person or subject.
  return Boolean(neighbor.camera.viewSubjectId || contractCastOf(neighbor.card).length > 0);
}

function evaluateIsolatedPovRuns(allShots: readonly ShotDirectingContext[]): DirectingFinding[] {
  const findings: DirectingFinding[] = [];
  for (let i = 0; i < allShots.length;) {
    const shot = allShots[i];
    if (!shot.photographic || shot.stage === 'intent_only' || shot.camera.viewMode?.trim().toLowerCase() !== 'pov') {
      i++;
      continue;
    }
    const viewerId = shot.camera.viewViewerId;
    let end = i + 1;
    while (
      end < allShots.length &&
      allShots[end].photographic &&
      allShots[end].stage !== 'intent_only' &&
      allShots[end].sceneNo === shot.sceneNo &&
      allShots[end].camera.viewMode?.trim().toLowerCase() === 'pov' &&
      (allShots[end].camera.viewViewerId ?? '') === (viewerId ?? '')
    ) {
      end++;
    }
    const prev = i > 0 && allShots[i - 1].sceneNo === shot.sceneNo ? allShots[i - 1] : undefined;
    const next = end < allShots.length && allShots[end].sceneNo === shot.sceneNo ? allShots[end] : undefined;
    if (!showsObserverOrReaction(prev, viewerId) && !showsObserverOrReaction(next, viewerId)) {
      const observerNote = viewerId ? ` (${viewerId})` : '';
      for (let k = i; k < end; k++) {
        const member = allShots[k];
        findings.push({
          code: 'isolated_pov_review',
          level: 'warn',
          scope: 'sequence',
          shotId: member.shotId,
          consequential: false,
          ...(member.sceneNo !== undefined ? { scenes: [member.sceneNo] } : {}),
          ...(member.cycleId ? { cycleId: member.cycleId } : {}),
          message: `${member.shotId} uses a POV viewpoint${observerNote} without an immediately preceding or following observer or reaction shot in the same scene. Anchor subjective POV with an observer look-source or reaction cut unless disorientation is intentional.`,
        });
      }
    }
    i = end;
  }
  return findings;
}

function evaluateSequenceGroup(
  ctx: SequenceDirectingContext,
  shots: readonly ShotDirectingContext[],
  group?: CycleGroupRef,
): DirectingFinding[] {
  const findings: DirectingFinding[] = [];
  const active = shots.filter(s => s.photographic && s.stage !== 'intent_only');
  findings.push(...evaluateNarrativeCameraProgression(ctx, active, group));

  // Per-scene ECU restraint & lighting escalation arc checks (includes inserts for ECU count).
  const byScene = new Map<number, ShotDirectingContext[]>();
  for (const shot of active) {
    if (shot.sceneNo === undefined) continue;
    const list = byScene.get(shot.sceneNo) ?? [];
    list.push(shot);
    byScene.set(shot.sceneNo, list);
  }
  for (const [sceneNo, members] of byScene) {
    const steadyArc = members.some(s => s.sceneLightingArc === 'steady');
    const ranks = members.map(s => scaleRank(s.openingSize)).filter((r): r is number => r !== undefined);
    const escalatesTight = ranks.length >= 3 && Math.max(...ranks) - Math.min(...ranks) >= 2 && members.some(s => s.openingSize && TIGHT_SCALES.has(s.openingSize));
    const hasEmotionalBeat = members.some(s => RESTRAINED_CU_FEEL_RE.test(`${s.feel ?? ''} ${s.info ?? ''}`));
    const hasLightingModulation = members.some(s => Boolean(s.card.shot?.light || (s.card.shot?.lighting && s.card.shot.lighting.mode !== 'inherit_scene')));
    if (!steadyArc && escalatesTight && hasEmotionalBeat && !hasLightingModulation) {
      const tightShot = members.find(s => s.openingSize && TIGHT_SCALES.has(s.openingSize)) ?? members[members.length - 1];
      findings.push({
        code: 'lighting_arc_flatline',
        level: 'warn',
        scope: 'sequence',
        shotId: tightShot.shotId,
        relatedShotIds: members.map(s => s.shotId),
        scenes: [sceneNo],
        message: `Scene ${sceneNo} steps closer into ${tightShot.openingSize} across an emotional turn while every shot stays on uniform scene lighting. Deepen contrast, rim backlight, eye catchlight or background falloff on climactic close shots (or set lightingSpec.arc: "steady").`,
      });
    }
  }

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
        consequential: true,
        relatedShotIds: tightRun.map(s => s.shotId),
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
          consequential: true,
          relatedShotIds: flatRun.map(s => s.shotId),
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

function evaluateSceneEcuRestraint(allShots: readonly ShotDirectingContext[]): DirectingFinding[] {
  const byScene = new Map<number, ShotDirectingContext[]>();
  for (const shot of allShots) {
    if (!shot.photographic || shot.stage === 'intent_only' || shot.openingSize !== 'ecu' || shot.intentionalHoldMotif || shot.sceneNo === undefined) continue;
    byScene.set(shot.sceneNo, [...(byScene.get(shot.sceneNo) ?? []), shot]);
  }
  return [...byScene]
    .filter(([, ecuShots]) => ecuShots.length >= 2)
    .map(([sceneNo, ecuShots]) => ({
      code: 'ecu_overuse_in_scene' as const,
      level: 'warn' as const,
      scope: 'sequence' as const,
      shotId: ecuShots[ecuShots.length - 1].shotId,
      relatedShotIds: ecuShots.map(s => s.shotId),
      scenes: [sceneNo],
      message: `Scene ${sceneNo} uses ${ecuShots.length} extreme close-ups (${ecuShots.map(s => s.shotId).join(', ')}). Reserve ECU for one decisive moment per scene so its sensory shock does not fatigue the viewer; widen secondary beats to CU/MCU or justify each isolated detail.`,
    }));
}

export function resolveSequenceDirecting(ctx: SequenceDirectingContext): SequenceDirectingReport {
  const shots: Record<string, ShotDirectingGuide> = {};
  for (const shot of ctx.shots) {
    shots[shot.shotId] = evaluateShot(ctx, shot);
  }

  // Playback order wins over a stale saved cycle or a draft that inserts a shot.
  // Never join two shots across an intervening group or an unassigned card.
  const sequenceFindings: DirectingFinding[] = [];
  const groups = new Map(ctx.cycleGroups.map(group => [group.cycleId, group]));
  for (let first = 0; first < ctx.shots.length;) {
    const id = ctx.shots[first].cycleId;
    let end = first + 1;
    while (end < ctx.shots.length && ctx.shots[end].cycleId === id) end++;
    sequenceFindings.push(...evaluateSequenceGroup(ctx, ctx.shots.slice(first, end), id ? groups.get(id) : undefined));
    first = end;
  }
  sequenceFindings.push(...evaluateIsolatedPovRuns(ctx.shots));
  sequenceFindings.push(...evaluateSceneEcuRestraint(ctx.shots));

  // Advisory scene lighting arc flatline check for structured lightingSpec scenes that weren't already flagged above.
  const lc = lightingContractMod();
  const flaggedArcScenes = new Set(sequenceFindings.filter(f => f.code === 'lighting_arc_flatline').flatMap(f => f.scenes ?? []));
  const byScene = new Map<number, ShotDirectingContext[]>();
  for (const shot of ctx.shots) {
    if (!shot.photographic || shot.stage === 'intent_only' || shot.sceneNo === undefined) continue;
    const list = byScene.get(shot.sceneNo) ?? [];
    list.push(shot);
    byScene.set(shot.sceneNo, list);
  }
  for (const [sceneNo, list] of byScene) {
    if (list.length < 4 || flaggedArcScenes.has(sceneNo)) continue;
    const scene = list[0].scene;
    const sceneSpec = (scene?.directionDefaults as { lightingSpec?: { arc?: string } } | undefined)?.lightingSpec;
    if (!sceneSpec || !sceneSpec.arc || sceneSpec.arc === 'steady') continue;
    const cards = list.map(s => s.card);
    const sigs = new Set<string>();
    let hasShift = false;
    for (const s of list) {
      const r = lc.resolveShotLighting(scene, cards, s.shotId);
      if (!r.structured) { sigs.clear(); break; }
      if (r.spec?.inShotChange) hasShift = true;
      sigs.add([r.spec?.contrastLevel ?? '', r.spec?.faceExposure ?? '', r.spec?.backgroundFalloff ?? '', r.spec?.backlight ? 'rim' : ''].join('|'));
    }
    const distinctFeels = new Set(list.map(s => (s.feel ?? '').trim().toLowerCase()).filter(Boolean));
    if (sigs.size === 1 && !hasShift && distinctFeels.size >= 2) {
      sequenceFindings.push({
        code: 'lighting_arc_flatline',
        level: 'warn',
        scope: 'sequence',
        shotId: list[0].shotId,
        consequential: false,
        scenes: [sceneNo],
        relatedShotIds: list.map(s => s.shotId),
        message: `Scene ${sceneNo} declares lighting arc "${sceneSpec.arc}" across ${list.length} shots, but every shot resolves to identical contrast, face exposure and background falloff. Vary exposure or contrast as the beat turns.`,
      });
    }
  }

  return { shots, sequenceFindings };
}
