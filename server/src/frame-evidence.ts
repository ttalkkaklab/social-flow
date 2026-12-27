import type { Shot } from './storyboard.js';

type Moment = NonNullable<Shot['moments']>[number];
export function requiredRead(m?: Moment) {
  return !!(m?.requiresRead || (m?.pictureNeed === 'required' && m.readWindow));
}

// A possessive apostrophe is not a quotation mark. Dialogue and a later reveal
// describe neither a visible subject nor the current crop.
export const stripQuotes = (s: string) => s.normalize('NFC').replace(
  /"[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|(?<![\p{L}\p{N}])['‘][^\n]*?['’](?![\p{L}\p{N}])/gu, ' ');

const hidden = /화면\s*밖|프레임\s*밖|숨겨|보이지\s*않|\b(?:no|without (?:showing|revealing|seeing|a view of)|hidden|unseen|off[- ]screen|out of (?:the )?frame|outside (?:the )?frame|excluded|cropped out)\b/i;
// Negative motion still needs a visible subject. Only a negated sightline
// or explicit exclusion removes the cue from consideration.
const negatedView = /(?:\b(?:not|never|cannot)|n['’]t)\s+(?:be\s+)?(?:visible|seen|shown|in (?:the )?(?:frame|shot|view)|on[- ]screen|show(?:ing)?|see|appear(?:ing)?|reveal(?:ing)?|include[ds]?|display(?:ed)?|enter (?:the )?frame)\b/i;
const later = /나중|그다음|이후|뒤늦게|\b(?:then|later|eventually|afterwards?|at the end|before revealing)\b/i;
export function visibleNow(text: string, wholeMoment=false) {
  const parts = stripQuotes(text).split(later);
  // Keep all required actions, but do not combine successive cues into
  // one simultaneous gesture or promote a later cue into the opening.
  return (wholeMoment ? parts : parts.slice(0,1)).map(part =>
    part.split(/[.?!;\n,]|\bbut\b/i).filter(c=>!hidden.test(c) && !negatedView.test(c)).join(' ')).join('; ')
    .replace(/\b(clock|watch) face\b/gi,'$1 dial')
    .replace(/\bdial face\b/gi,'dial')
    .replace(/\bfaces? (each other|one another)\b/gi,'look at $1')
    .replace(/\bfaces? (?:screen )?(?:left|right)\b/gi,' ')
    .replace(/\b(?:faces|face) (?=the |an? |toward|away from)/gi,' ')
    .replace(/\bkey (?:light|grip|point|role|moment|change)\b/gi,' ')
    .replace(/\b(?:phone|bell|alarm|doorbell) rings\b/gi,' ')
    .trim();
}

export const faceCue = /표정|눈빛|눈동자|눈가|눈물|눈매|얼굴|미소|입술|\b(?:faces?|expressions?|eyes?|gaze|tears?|lips?|cheeks?|smil(?:es?|ed|ing)|grin(?:s|ned|ning)?|grimaces?|jaw clenches)\b/i;
const handCue = /손(?:가락|끝|바닥|목|등|을|이|의|으로)|(?:오른|왼|두\s*)손|주먹|\b(?:hands?|fingers?|fingertips?|thumbs?|palms?|fists?|wrists?)\b/i;
export const footCue = /발끝|발뒤꿈치|디딤발|\b(?:feet|foot|toes?|heels?|boots?|shoes?)\b/i;
const low = /허리|총집|허벅지|\b(?:waist|hips?|holsters?|belt|thighs?|pockets?)\b/i;
const concurrent = /함께|동시에|한\s*화면|\b(?:both|while|together|as|simultaneously|at once)\b/i;
const clockHand = /\b(?:second|minute|hour|clock|watch) hands?\b/gi;
export const hasHand = (text:string) => handCue.test(text.replace(clockHand,' '));
export function sharedGesture(text: string) {
  return text.split(';').some(part=>faceCue.test(part) && hasHand(part) && concurrent.test(part));
}
export const atHip = (text:string) => low.test(text);

export interface DetailSpec {
  label: string;
  detect: RegExp;
  covered: RegExp;
}
// Use compound/word-safe patterns: avoid bare "손" (matches "손님") and bare "watch" (verb).
const NARRATIVE_DETAILS: DetailSpec[] = [
  { label: 'bracelet', detect: /팔찌|\bbracelets?\b/i, covered: /팔찌|\bbracelets?\b/i },
  { label: 'wrist', detect: /손목|\bwrists?\b/i, covered: /손목|팔찌|\b(wrists?|bracelets?)\b/i },
  { label: 'ring/necklace', detect: /반지|목걸이|\b(rings?|necklaces?|pendants?)\b/i, covered: /반지|목걸이|\b(rings?|necklaces?|pendants?)\b/i },
  { label: 'hand/fingers', detect: /손가락|손끝|손등|손바닥|두\s*손|한\s*손|손을|손이|손에|손의|손으로|\b(fingertips?|fingers?|palms?|knuckles?|thumbs?|hands?)\b/i,
    covered: /손가락|손끝|손등|손바닥|손목|손|\b(fingertips?|fingers?|palms?|knuckles?|thumbs?|hands?|wrists?)\b/i },
  { label: 'lips', detect: /입술|\blips?\b/i, covered: /입술|입가|\b(lips?|mouth)\b/i },
  { label: 'tears/eyes', detect: /눈물|동공|눈가|\b(tears?|pupils?)\b/i, covered: /눈물|동공|눈가|눈빛|눈|\b(tears?|pupils?|eyes?)\b/i },
  { label: 'note/letter', detect: /쪽지|메모|편지|\b(notes?|letters?|envelopes?)\b/i, covered: /쪽지|메모|편지|\b(notes?|letters?|envelopes?)\b/i },
  { label: 'phone/screen', detect: /휴대폰\s*화면|스마트폰\s*화면|핸드폰\s*화면|문자\s*화면|\b(phone\s*screen|text\s*message|screen\s*display)\b/i,
    covered: /화면|휴대폰|스마트폰|핸드폰|문자|\b(screen|phone|message|display)\b/i },
  { label: 'key', detect: /열쇠|\bkeys?\b/i, covered: /열쇠|\bkeys?\b/i },
  { label: 'wristwatch/clock', detect: /손목시계|시계\s*바늘|초침|\b(wristwatches?|pocket\s*watches?|second\s*hand|(?:clock|watch)\s*(?:face|dial))\b/i,
    covered: /시계|초침|\b(watch(?:es)?|clocks?|second\s*hand)\b/i },
];

export function detailsIn(text:string) {
  return NARRATIVE_DETAILS.filter(spec => spec.detect.test(spec.label==='hand/fingers' ? text.replace(clockHand,' ') : text));
}

const printOrPointer = /초침|각인|숫자|글자|시각|\b(?:inscription|digits?|numbers?|letters?|serial|second hand|engraved|legible|readable)\b/i;
const distant = /저 멀리|멀리|작게|\b(?:tiny|distant|far away|far distance|across the street|speck)\b/i;
export const foreground = /전경|가까이|\b(?:foreground|fills? (?:the |half the )?(?:frame|screen)|near (?:the )?lens)\b/i;
const portraitOnly = /얼굴만|\b(?:forehead to chin|face only|only (?:\S+ ){0,3}face|just (?:\S+ ){0,2}face)\b/i;
const exclusive = /\b(?:only|alone|nothing else|fills? (?:the )?(?:frame|screen))\b|만\s*(?:보|담)|가득/i;

export type ReadCheck = { conflict?:string; review?:string };
export type FrameView = { subject?:string; crop?:string; subjectType?:string };

// The visible action is the requirement. A guide's automatically copied
// picture is not separate evidence that the camera includes the subject.
export function checkRead(text:string, view:FrameView|undefined, wide:boolean, tight:boolean):ReadCheck {
  // Preserve the positive bounds in "face only without showing hands".
  const crop = visibleNow((view?.crop ?? '').replace(/\bwithout\b[^.;\n]*|\b(?:with )?(?:both |the |her |his )?(?:hands?|feet|fingers?) (?:out of (?:the )?frame|cropped out)\b/gi,' '));
  const frame = [visibleNow(view?.subject ?? ''),crop].join(' ').trim();
  const portrait = portraitOnly.test(crop) && (faceCue.test(crop) || /forehead to chin/i.test(crop));
  const isolated = portrait || exclusive.test(crop);
  const generic = /^(?:(?:it|the (?:subject|object|detail)) )?fills? (?:the )?(?:frame|screen)\b|^화면(?:을|에)?\s*가득/i.test(crop);
  const bounds = isolated && !generic ? crop : frame;
  const details = detailsIn(text);
  const missing = details.filter(spec=>!spec.covered.test(bounds));
  const face = faceCue.test(text);
  const feet = footCue.test(text);
  const hand = hasHand(text);
  const closeObject = tight && (view?.subjectType === 'detail' || view?.subjectType === 'object' ||
    (isolated && !portrait && !faceCue.test(crop)));
  if (portrait || (isolated && closeObject && bounds.trim())) {
    const excluded = feet && !footCue.test(bounds) ? 'feet' : hand && !hasHand(bounds) ? 'hand' : undefined;
    if (excluded) return {conflict:'The exclusive crop excludes the required '+excluded+'.'};
  }
  if (isolated && closeObject && face && !faceCue.test(bounds) && !/forehead|chin|brow|mouth|eyelid|pupil/i.test(bounds))
    return {conflict:'The isolated subject excludes the required expression.'};
  if (missing.length && (portrait || (closeObject && isolated))) {
    const named = missing.find(d=>!['tears/eyes','lips','hand/fingers','wrist'].includes(d.label));
    if (named && (printOrPointer.test(text) || !hasHand(bounds)))
      return {conflict:'The exclusive crop omits the required '+named.label+'.'};
  }
  if (wide && details.length && printOrPointer.test(text) && !foreground.test(frame+' '+text)) {
    if (distant.test(frame) || /\bdistant\b|멀리/i.test(text))
      return {conflict:'The required marking or clock hand is distant in the wide view.'};
    return {review:'Check the size and contrast of the marking or clock hand at delivery resolution.'};
  }
  if (sharedGesture(text) && atHip(text) && tight && !hasHand(frame))
    return {review:'Verify that the expression and the hand at hip height share the frame.'};
  if (closeObject && missing.length && printOrPointer.test(text))
    return {review:'Identify where the '+missing.map(d=>d.label).join(' and ')+' is legible in the crop.'};
  return {};
}
