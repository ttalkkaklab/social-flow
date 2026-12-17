import type { Shot } from './storyboard.js';

type Plan = NonNullable<Shot['shot']>;
type Scale = NonNullable<NonNullable<NonNullable<Shot['visual']>['guideFrames']>[number]['framing']>['size'];
type Choice = {size:Scale; why:string};
type Rule = Choice & {intent:RegExp; cue:RegExp};

// The author reads the full scene in any language. These conservative defaults cover
// missing opening decisions only. Never infer the opening from the last picture.
const fear = /공포|두려|불안|긴장|불길|무서|초조|\b(fear\w*|afraid|dread|terror|terrified|uneasy|unease|anxiety|anxious|suspense|tension|panic\w*)\b/i;
const loss = /슬픔|슬프|상실|고독|외로|외롭|쓸쓸|절망|소외|연민|\b(grief|griev\w*|sad\w*|loss|lonel\w*|isolat\w*|despair|compassion)\b/i;
const face = /얼굴|표정|눈물|눈빛|시선|입술|미소|\b(face|expression|gaze|eyes|tears?|lips?|smile)\b/i;
const rules: Rule[] = [
  {intent:/경외|압도|무력|\b(awe|overwhelmed|powerless\w*)\b/i, cue:/풍경|지평선|광활|거대|\b(vast|tiny|dwarfed|horizon|landscape)\b/i,
    size:'els', why:'Keep a human reference against the full expanse. A closer view loses the scale difference.'},
  {intent:loss, cue:/빈자리|빈 의자|텅 빈|혼자|홀로|\b(alone|empty|vacant|apart)\b/i,
    size:'ws', why:'Let the audience discover the absence in the space around the person. A face alone hides it.'},
  {intent:fear, cue:/배경|뒤편|뒤에서|뒷문|복도|\b(background|behind|doorway|corridor|hallway)\b/i,
    size:'ws', why:'Keep the possible danger and the unaware person visible together so the audience can notice it first.'},
  {intent:/웃음|코미디|민망|환희|기쁨|해방|\b(comedy|amusement|embarrass\w*|joy|triumph|freedom)\b/i, cue:/전신|발걸음|넘어|달려|춤|\b(trips?|falls?|runs?|danc\w*|feet|whole body)\b/i,
    size:'fs', why:'Keep the feet and the outcome of the movement in view. A face crop loses the physical payoff.'},
  {intent:/분노|위압|대립|갈등|\b(anger|angry|rage|intimidat\w*|conflict)\b/i, cue:/다가|물러|뒤로|걸음|\b(steps?|advances?|backs away|recoils?)\b/i,
    size:'mfs', why:'Keep the change of stance and distance legible before isolating the reaction.'},
  {intent:fear, cue:/손끝|초침|동공|땀방울|\b(fingertip|second hand|pupil|bead of sweat)\b/i,
    size:'ecu', why:'Isolate the minute change that sustains anticipation. It would disappear in a wider view.'},
  {intent:/설렘|친밀|사랑|신뢰|긴장|갈등|위험|\b(love|trust|intima\w*|tension|conflict|danger)\b/i, cue:/두 사람|두 인물|둘이|\b(both (people|characters|riders|actors)|the pair|each other|between them)\b/i,
    size:'ms', why:'Hold both people and their gestures together so the audience can compare their reactions.'},
  {intent:/안도|안심|설렘|망설|수치|죄책|\b(relief|relieved|hesitat\w*|shame|guilt|longing)\b/i, cue:/어깨|숨|호흡|고개|시선|\b(shoulders?|breath\w*|exhale\w*|gaze|head)\b/i,
    size:'mcu', why:'Read the expression and the release or hesitation in the upper body together. A tighter crop loses the posture.'},
  ...[fear,loss,/분노|사랑|충격|경악|결심|\b(anger|love|shock\w*|resolve|determination)\b/i].map(intent=>({intent,cue:face,
    size:'cu' as const, why:'Let the audience read the change in expression. A wider shot would make that reaction harder to see.'})),
];

export function sizeFromIntent(plan:Plan, opening = ''):Choice|undefined {
  if (!plan.feel || !plan.info) return;
  // Avoid guessing from a negated cue or a future reveal. Prefer the actual opening
  // when the information line describes a change later in the same camera run.
  const cue = opening || plan.info;
  const excluded = /\b(no|not|never|without|hidden|unseen|off[- ]screen)\b|않|없|숨겨|화면 밖/i;
  if ([plan.feel,plan.info,cue].some(s=>excluded.test(s))) return;
  const relevant = rules.filter(rule=>rule.intent.test(plan.feel!));
  const specified = relevant.filter(rule=>rule.cue.test(plan.info!));
  const matches = (specified.length ? specified : relevant).filter(rule=>rule.cue.test(cue));
  if (!matches.length || matches.some(m=>m.size!==matches[0].size)) return;
  const {size,why} = matches[0];
  return {size,why};
}

type Guides = NonNullable<Shot['visual']>['guideFrames'];
const openingScale = (marks:Guides) => marks?.find(g=>
  (g.cameraAnchor==='start' || g.triggers.includes('opening')))?.framing?.size;

// Once the author fixes a view, changing the crop requires a coordinated view edit.
export function applyIntentSize(plan:Plan, old:Shot|undefined, opening:string|undefined, guides:Guides) {
  if (plan.autoSize && old?.shot && plan.size===old.shot.size && plan.why===old.shot.why) {
    delete plan.size;
    delete plan.why;
  }
  delete plan.autoSize;
  if (plan.size || !plan.feel || !plan.info) return;
  const pinned = openingScale(guides);
  const choice = sizeFromIntent(plan,opening);
  if (pinned) plan.size = pinned;
  if (choice && (!pinned || pinned===choice.size)) {
    plan.size = choice.size;
    if (!pinned && !plan.why) plan.autoSize = true;
    plan.why ??= choice.why;
  }
}

export function sizeAdvice(card:Shot):string[] {
  const p = card.shot;
  if (!p?.feel || !p.info) return [];
  const advice:string[] = [];
  const marks = card.visual?.guideFrames ?? [];
  const start = openingScale(marks);
  const end = marks.find(g=>g.cameraAnchor==='end')?.framing?.size;
  if (!p.size || !p.why) advice.push('Choose an opening size from feel and info. Explain in why what the alternative would hide or reveal too soon.');
  if (start && p.size && (start==='ls'?'ws':start)!==(p.size==='ls'?'ws':p.size))
    advice.push('Opening guide '+start+' differs from shot size '+p.size+'. Check the first visible cue.');
  if (end && p.size && end!==p.size && p.cameraWork?.technique==='camera.static')
    advice.push('Check that subject movement within the hold accounts for the change from '+p.size+' to '+end+'.');
  return advice;
}
