(function (root) {
'use strict';
// An exchange shows three phases (user directive 2026-12-10): the move
// starting, the change it makes (the blow landing, the ball caught) and the reaction (the face, the
// body hitting the table). The scene plans them as picture beats carrying `action: {exchange, phase}`,
// and a shot-video v2 card can show several phases on one camera run.
const moments = () => typeof module === 'object' && module.exports ? require('./shot-moments.js') : root.SHOT_MOMENTS;

const PHASES = ['start', 'change', 'reaction'];
const IMAGE_WORDS = {
  start: 'Action start: the move has begun and nothing has been touched yet. Show the body committed to the move and its target still as it was.',
  change: 'Action contact: this picture is the instant of contact itself. Show the blow, catch or collision landing in frame, not the moment before it.',
  reaction: 'Action reaction: the contact is over. Show its visible result on the one who received it.',
};
const VIDEO_WORDS = {
  start: 'This shot opens as the move begins, before any contact, as its composition picture shows.',
  change: 'This shot opens on the instant of contact, as its composition picture shows.',
  reaction: 'This shot opens after the contact, on its visible result, as its composition picture shows.',
};
function phaseWords(scene,phase,medium) {
  const kind=scene?.videoDirection?.actionKind;
  if (!['noncontact','solo','sustained','ensemble','stillness'].includes(kind))
    return (medium==='image'?IMAGE_WORDS:VIDEO_WORDS)[phase];
  const event={
    start:'the cue that starts the action',
    change:kind==='sustained'?'the visible change while the interaction continues':'the decisive change in the subject’s state',
    reaction:kind==='ensemble'?'the group response at the intended instant':'the visible consequence, allowing the response to overlap the change',
  }[phase];
  return (medium==='image'?'Show ':'This shot opens on ')+event+'.';
}
const conflicts = /\b(?:their momentum meets|both bodies (?:visibly )?(?:jolt|recoil) together|(?:collide|crash|bump) (?:with|into) (?:each other|one another)|stumbles? under (?:his|her|its|their) own weight|falls? (?:on (?:his|her|its|their) own|for no reason))\b|서로\s*(?:부딪|부딫)|제\s*무게에\s*(?:넘어|비틀)/iu;
const prose = value => String(value ?? '').replace(/"[^"]*"|“[^”]*”|「[^」]*」/gu,' ');
const eventKinds = ['directed','collision','solo','sustained','noncontact','ensemble','stillness'];
const main = card => card && card.type !== 'broll' && card.type !== 'outro';
const planned = scene => (scene?.pictureBeats ?? []).filter(beat => beat?.action);

/** The scene's exchanges in the order their first beat appears, each with its beats in viewing order. */
function exchanges(scene) {
  const rows = new Map();
  for (const beat of planned(scene)) {
    const row = rows.get(beat.action.exchange) ?? {key:beat.action.exchange, beats:[]};
    row.beats.push({key:beat.key, phase:beat.action.phase, opening:String(beat.opening ?? '')});
    rows.set(row.key, row);
  }
  return [...rows.values()];
}

function structureProblem(scene) {
  for (const {key, beats} of exchanges(scene)) {
    const order = beats.map(beat => beat.phase);
    if (order.length < 3 || order.some((phase, i) => phase !== (PHASES[i] ?? 'reaction')))
      return `exchange "${key}" reads ${order.join(', ')}. Plan one start, one change and at least one reaction, in that order`;
    if (new Set(beats.map(beat => beat.opening.trim())).size !== beats.length)
      return `exchange "${key}" repeats an opening. Each phase shows its own instant`;
  }
}

/** The shots of an exchange cut in the order of its beats: a card that shows an earlier phase never follows a later one. */
function orderProblem(scene, cards) {
  const beats = planned(scene), last = new Map();
  for (const card of cards.filter(main)) for (const key of moments().keys(card)) {
    const at = beats.findIndex(beat => beat.key === key);
    if (at < 0) continue;
    const {exchange, phase} = beats[at].action, earlier = last.get(exchange);
    if (earlier && at < earlier.at)
      return `${card.id} shows the ${phase} of the exchange "${exchange}" after ${earlier.id} shows its ${earlier.phase}. Order the shots as the beats run: start, change, reaction`;
    last.set(exchange, {at, id:card.id, phase});
  }
}

/** The author's decision: true, false, or undefined while nobody has decided. A part can carry it. */
function staged(scene) {
  const own = scene?.videoDirection?.stagedAction;
  if (own !== undefined) return own;
  return (scene?.parts ?? []).some(part => part?.videoDirection?.stagedAction) ? true : undefined;
}

// ponytail: an English word list over the direction fields the schema keeps in English. It misses
// story-language summaries and oblique wording, and it flags a door slammed in anger. A "kick",
// "punch" or "slap" with no object is left alone: on the live boards those were a drum, a bass line
// and a sheet of paper. It only asks for a decision; the author's stagedAction true or false is the
// record. Widen the lists when a missed scene turns up.
const BLOW = 'punch(?:es|ed|ing)?|kick(?:s|ed|ing)?|slap(?:s|ped|ping)?|strik(?:e|es|ing)|struck|hit(?:s|ting)?|knock(?:s|ed|ing)?|smash(?:es|ed|ing)?|stab(?:s|bed|bing)?|slash(?:es|ed|ing)?|elbow(?:s|ed|ing)?|bit(?:e|es|ing)|smack(?:s|ed|ing)?|whack(?:s|ed|ing)?|pierc(?:e|es|ed|ing)|impal(?:e|es|ed|ing)|chok(?:e|es|ed|ing)|trip(?:s|ped|ping)?';
// Force used on a person. These verbs also move a chair or a page, so they count only with a person as their object.
const FORCE = 'push(?:es|ed|ing)?|flip(?:s|ped|ping)?|throws?|threw|hurls?|flings?|toss(?:es|ed)?|slams?|yanks?|drags?|grabs?|seiz(?:e|es)|chops?|clobbers?|wallops?|batters?|shoots?|chas(?:e|es|ed|ing)|pursu(?:e|es|ing)';
// With a name as the object only the third person counts: "At the knock Mina turns" is no blow.
const NAMED = 'punches|kicks|slaps|strikes|hits|knocks|smashes|stabs|slashes|elbows|bites|smacks|whacks|pierces|impales|chokes|trips|pushes|flips|throws|hurls|flings|tosses|slams|yanks|drags|grabs|seizes|chops|clobbers|wallops|batters|shoots|chases|pursues';
const PERSON = 'guard|man|woman|boy|girl|soldier|knight|orc|goblin|king|queen|prince|princess|enemy|opponent|thief|robot|monster|player|defender|keeper|goalkeeper|boxer|fighter|rival|attacker|thug|bandit|warrior|runner|captain|officer|stranger|intruder|assassin|giant|dragon|beast|creature|wolf|bully|villain';
const BODY = 'face|jaw|chest|head|stomach|gut|nose|cheek|ribs?|arm|leg|back|neck|throat|shoulder|temple|chin|shin|skull|mouth|belly|spine|hand|wrist|knee|ankle|ear|eye|groin|side|body';
const TARGET = PERSON + '|' + BODY + '|shield|helmet|armou?r|ball|shuttlecock|shuttle|puck|pins?|target|door';
const WEAPON = 'spear|sword|blade|axe|fist|knuckles?|arrow|bolt|ball|shuttlecock|shuttle|puck|bullet|club|hammer|racket|bat|javelin|dagger|knife|rock|stone|whip|staff|mace|lance|bottle';
const ARRIVING = 'blow|punch|kick|strike|slash|thrust|attack|tackle|' + WEAPON;
const ATTACK = 'swing|' + ARRIVING;
const HIT = 'slap|blow|punch|kick|jab|hook|uppercut|headbutt|chop|shove|smack|whack|beating|haymaker|strike';
const DET = '(?:(?:the|a|an|his|her|their|its)\\s+(?:[\\w\'’-]+\\s+){0,2}?)';
// "pushes her away" and "throws him." name a person; "pushes her chair" and "throws him a towel" do not.
const THEM = '(?:him|her|them)(?=\\s*(?:[.,;:!?)]|$)|\\s+(?:to|onto|into|against|across|over|down|back|away|aside|off|out|through|by|with|from|hard|and|before|as|while|so|until|in|on|at|up|again|once|twice)\\b)';
const HANDED = '(?!\\s+(?:a|an|the|his|her|their|some)\\s)';
const SOMEONE = `(?:${THEM}|${DET}(?:${PERSON})\\b${HANDED})`;
const NOT_A_NAME = 'Play|Enter|Send|Record|Start|Stop|Pause|Space|Save|Return|Escape|Delete|Tab|Shift|Publish|Upload|Like|Subscribe|Shot|Image|Audio|Video';
const WORDS = [
  // Verbs and holds that are contact wherever they stand.
  /\b(?:punch(?:ed|ing)|kick(?:ed|ing)|slap(?:ped|ping)|stab(?:bed|bing)|slash(?:ed|ing)|tackl(?:e|es|ed|ing)|headbutt(?:s|ed|ing)?|uppercuts?|shov(?:e|es|ed|ing)|pummel(?:s|ed|ing)?|parr(?:y|ies|ied|ying)|strangl(?:e|es|ed|ing)|wrestl(?:e|es|ed|ing)|grappl(?:e|es|ed|ing)|brawl(?:s|ed|ing)?|duel(?:s|ed|ing)?|sword ?fight(?:s|ing)?|fist ?fight(?:s|ing)?|counterattack(?:s|ed|ing)?|headlocks?|choke ?holds?|strangleholds?|arm ?locks?|arm ?bars?|suplex(?:es)?|takedowns?|haymakers?|body-?check(?:s|ed|ing)?|karate chops?|judo throws?)\b/gi,
  /\b(?:by|around)\s+(?:the|his|her|their)\s+(?:throat|collar|scruff|hair)\b/gi,
  // A blow at a person, by pronoun, by noun or by name.
  new RegExp(`\\b(?:${BLOW})\\s+${THEM}`, 'gi'),
  new RegExp(`\\b(?:${BLOW})\\s+${DET}(?:${TARGET})\\b`, 'gi'),
  new RegExp(`\\b(?:${FORCE})\\s+${SOMEONE}`, 'gi'),
  new RegExp(`\\b(?:${NAMED})\\s+(?!(?:${NOT_A_NAME})\\b)[A-Z][a-z-]+\\b(?!['’]s)${HANDED}`, 'g'),
  new RegExp(`\\b(?:fires?|shoots?|swings?|lunges?|charges?|leaps?|strikes?|slash(?:es)?|stabs?|swipes?|claws?)\\s+at\\s+${SOMEONE}`, 'gi'),
  new RegExp(`\\b(?:runs?|races?|sprints?|rush(?:es)?|charges?)\\s+after\\s+${SOMEONE}`, 'gi'),
  // A blow named as a thing: "a slap across the cheek", "gives the guard a kick".
  new RegExp(`\\b(?:${HIT})\\s+(?:to|across|on|in|into|at|against)\\s+${DET}(?:${BODY})\\b`, 'gi'),
  new RegExp(`\\b(?:giv(?:e|es|ing)|deal(?:s|ing)?|deliver(?:s|ing)?|land(?:s|ing)?|throw(?:s|ing)?|tak(?:e|es|ing)|aim(?:s|ing)?)\\s+(?:[\\w'’-]+\\s+){0,3}?(?:a|an|the|another|one|two|three)\\s+(?:[\\w-]+\\s+){0,2}?(?:${HIT})s?\\b(?!\\s+(?:drum|of|line|bag|card|pad|stand|flip|start|off)\\b)`, 'gi'),
  /\b(?:slams?|crash(?:es|ed)?|smash(?:es|ed)?|collides?|clash(?:es|ed)?)\s+(?:into|against|through|with)\b/gi,
  // A weapon, a ball or a blow that arrives.
  new RegExp(`\\b(?:${ARRIVING})s?\\b[^.!?,;]{0,40}?\\b(?:strikes?|hits?|lands?|pierces?|slams?|smash(?:es)?|smacks?|cracks?|thuds?|crunch(?:es)?|meets?|sinks?|connects?|clash(?:es)?)\\b`, 'gi'),
  // A weapon or a ball sent on its way, something thrown at a person, and an attack met.
  new RegExp(`\\b(?:throws?|hurls?|flings?|swings?|fires?|shoots?|looses|launch(?:es)?|serves?|spikes?|dunks?|smash(?:es)?|bowls?|pitch(?:es)?)\\s+${DET}?(?:${WEAPON}|punch|kick)\\b`, 'gi'),
  new RegExp(`\\b(?:throws?|threw|hurls?|flings?|toss(?:es)?|lobs?|swings?|fires?|shoots?)\\s+(?:[\\w'’-]+\\s+){1,4}?at\\s+(?:(?:him|her|them)\\b|${DET}(?:${PERSON})\\b)`, 'gi'),
  new RegExp(`\\b(?:blocks?|dodg(?:e|es)|duck(?:s)? under|catch(?:es)?|deflects?)\\s+${DET}(?:${ATTACK})\\b`, 'gi'),
  /\b(?:throws?|hurls?|flings?|slams?|pins?|drags?)\s+(?:him|her|them)\s+(?:to|onto|across|into|against|over|down)\b/gi,
  // A fight by name.
  /\b(?:fight(?:s|ing)?|fought|spar(?:s|red|ring)?|attack(?:s|ed|ing)?|trad(?:e|es|ed|ing)\s+blows|exchang(?:e|es|ed|ing)\s+blows|(?:right|left)\s+hook|roundhouse|body ?slam(?:s|med)?|knock(?:s|ed)?\s+(?:him|her|them)\s+(?:out|down|over|back))\b/gi,
  // A sports play.
  /\b(?:scor(?:e|es|ed|ing)\s+(?:(?:a|an|the)\s+)?(?:[\w-]+\s+)?(?:goal|point|basket|run|touchdown|try)|home run|slam dunk|(?:shoots?|shot)\s+at\s+(?:the\s+)?goal|heads?\s+the\s+ball|(?:ball|puck|shuttlecock|shuttle)\b[^.!?]{0,40}?\b(?:into|in|past|over)\s+the\s+(?:net|goal|hoop|basket|fence|keeper|pins?))\b/gi,
  /\b(?:(?:sav(?:e|es|ed|ing)|block(?:s|ed|ing)?|tak(?:e|es|ing)|miss(?:es|ed|ing)?|return(?:s|ed|ing)?)\s+(?:the|a|an|his|her|their)\s+(?:[\w-]+\s+)?(?:penalty|free kick|corner kick|header|spike|serve|volley)|intercept(?:s|ed|ing)?\s+(?:the|a)\s+pass|penalty (?:kick|shot|shoot-?out)|free kick|corner kick|dribbl(?:e|es|ed|ing)\s+past|volley(?:s|ed|ing)|serv(?:e|es|ed|ing)\s+an\s+ace|strik(?:e|es)\s+(?:him|her|them)?\s*out)\b/gi,
];

// Not contact: "No fighting.", a mover's own body ("kicks her leg high", "bites his lip", "elbows their way through"), a feeling
// ("fights back tears"), footsteps ("boot strikes land on the steps") and a look ("throws a glance at the guard").
// "battle" and "combat" stay off the list: on the live boards they were "after the battle", "battle gear" and "no combat".
const OWN = /\b(?:(?:no|not|never|without|neither(?:\s+\w+){0,2})\s+(?:fight(?:s|ing)?|attack(?:s|ing)?)|fight(?:s|ing)?\s+(?:back\s+)?(?:tears|a smile|a laugh|the urge|sleep|for breath)|(?:heart|panic|asthma)\s+attack|(?:boot|foot|heel|shoe|hoof)\s?(?:steps?|falls?|strikes?)|(?:throws?|shoots?|casts?|fires?|toss(?:es)?|flash(?:es)?|giv(?:e|es))\s+(?:[\w'’-]+\s+){0,3}?(?:glance|look|smile|wink|glare|grin|nod|kiss|question|laugh|shout|word|sentence|line|answer|insult|accusation|warning|order|reply|remark|joke)s?\b|kick(?:s|ed|ing)?\s+(?:his|her|their)\s+(?:own\s+)?(?:legs?|foot|feet|heels?)|bit(?:e|es|ing)\s+(?:his|her|their)\s+(?:\w+\s+)?(?:lips?|nails?|tongue)|elbow(?:s|ed|ing)?\s+(?:his|her|their)\s+way)\b/gi;
const quoted = words => words.slice(0, 5).map(word => '"' + word + '"').join(', ');

/** Words in the scene's English direction that read as staged contact. */
function actionWords(texts) {
  const found = new Set();
  for (const text of texts) {
    const prose = String(text).replace(/"[^"]*"|“[^”]*”/gu, ' ').replace(OWN, ' ');
    for (const pattern of WORDS) for (const match of prose.matchAll(pattern)) found.add(match[0].toLowerCase().replace(/\s+/g, ' '));
  }
  return [...found];
}

function directionTexts(scene, cards) {
  const continuity = direction => {
    const plan = direction?.referenceContinuity;
    return plan ? [plan.opening, plan.bridge, plan.closing, ...(plan.groups ?? []).map(group => group?.action)] : [];
  };
  return [
    ...(scene?.pictureBeats ?? []).map(beat => beat?.opening),
    ...[scene?.videoDirection, ...(scene?.parts ?? []).map(part => part?.videoDirection)]
      .flatMap(direction => [direction?.emotion, direction?.action, direction?.sound, direction?.prompt, ...continuity(direction)]),
    ...cards.filter(main).flatMap(card => [card.videoDirection?.prompt, ...(card.moments ?? []).flatMap(m => [m?.visible,m?.actionCue?.response,m?.actionCue?.consequence]), card.shot?.videoDesign?.action, card.shot?.videoDesign?.before, card.shot?.videoDesign?.after,
      card.visual?.video?.promptSource?.action, card.visual?.video?.prompt, card.visual?.action, card.timeline?.action, card.sound?.diegetic,
      ...(card.visual?.guideFrames ?? []).map(frame => frame?.picture)]),
  ].filter(value => typeof value === 'string' && value.trim());
}

const continuousLead = 'Dynamic, fast-paced action in real time. Vary the rhythm with each change of balance. Carry the visible reaction and follow-through into the next movement, keeping changes in position and distance.';
// A scene can interleave action exchanges and a quiet insert. A whole-call lead
// would override the insert, or a shot's own authored action cues.
function actionLead(scene, cards = []) {
  if (scene?.actionSpec?.motions?.some(m=>cards.some(c=>c.id===m.shot||m.effects?.some(e=>e.shot===c.id)))) return '';
  if (cards.some(card => card.moments?.some(m=>m.actionCue))) return '';
  const d=scene?.videoDirection;
  if (planned(scene).length && cards.some(card => card.moments?.length && !moments().phases(scene,card).length)) return '';
  if(!d || d.actionPace==='authored' || d.actionKind==='stillness' ||
    !(d.actionPace==='continuous' || d.actionKind==='directed' || staged(scene))) return '';
  return continuousLead;
}
// Only replace a standalone line emitted by a previous compiler.
const legacyLead = 'Dynamic, fast-paced action in real time. Every blocked strike or parry rebounds explosively into the next attack with zero pause—chain committed footwork, full torso torque, heavy weapon momentum, and full follow-through arcs continuously from contact into the next move through the final frame.';
function bindActionLead(scene, prompt, legacy=false, authored=false, cards=[]) {
  const lead = authored ? '' : actionLead(scene,legacy ? [] : cards);
  if (legacy) return lead && !prompt.includes(legacyLead) ? legacyLead + '\n' + prompt : prompt;
  const body = prompt.split('\n').filter(line => line.trim() !== legacyLead && (lead || line.trim() !== continuousLead)).join('\n');
  return lead && !body.includes(lead) ? lead + '\n' + body : body;
}
function paceConflict(scene,words) {
  if(!actionLead(scene))return false;
  return words.some(w=>/\b(?:a breath of silence|pause between (?:the )?(?:moves|exchanges)|hold (?:that |the )?(?:exact )?pose to the end|waits? (?:to be|for (?:the )?next move|for the)|slowly loses height|(?:slowly|gently|gradually)\s+(?:swings?|strikes?|slashes?|lifts?|raises?|lowers?|approaches?|moves?)|holds?\s+(?:the\s+|his\s+|her\s+|their\s+)?(?:axe|sword|blade|weapon)\s+overhead)\b|공방 사이에?\s*(?:한 호흡의 )?정적|끝까지 자세를 유지|천천히\s*(?:휘두르|내려치|베|공격|다가)|멈춰\s*서서\s*기다리/iu.test(prose(w)));
}
/**
 * What a board write may not introduce on a generated scene, as {code, what}. A scene that already
 * reads this way keeps writing and is reported: its pictures and takes may exist.
 */
function sceneIssue(scene, cards, story) {
  const scoped = cards.filter(card => card.moments?.length);
  const conflict = scoped.length && planned(scene).length ?
    paceConflict(scene,[scene.videoDirection?.prompt ?? '']) || scoped.some(card => actionLead(scene,[card]) &&
    paceConflict(scene,directionTexts({pictureBeats:planned(scene).filter(b=>moments().keys(card).includes(b.key))},[card]))) :
    paceConflict(scene,directionTexts(scene,cards));
  if(conflict)
    return {code:'action_pace_conflict',what:'Connect the visible responses without an inserted delay. Use authored pacing only for a deliberate timing instruction.'};
  if (!scene || scene.render?.mode && scene.render.mode !== 'generated_video') return;
  const issue = (code, detail) => ({code, what:`${code}: scene ${scene.no} ${detail}`});
  const kind=scene.videoDirection?.actionKind;
  if(kind!=='collision' && directionTexts(scene,cards).some(value=>conflicts.test(prose(value))))
    return issue('action_changed','substitutes shared motion or an independent fall for the cause. Restore the source action and response. Only an intentional accident uses actionKind collision.');
  const continuous = story?.shotVideoVersion===2 && cards.filter(main).length===1 && cards.find(main)?.moments?.length;
  const decision = staged(scene), oneTake = scene.videoDirection?.oneTake && !continuous;
  const interval = ['noncontact','solo','sustained','ensemble','stillness'].includes(scene.videoDirection?.actionKind);
  if(interval && !planned(scene).length && decision !== undefined) return;
  const takeWords = 'is one uninterrupted take, which cannot hold the start, change and reaction shots of an action. Remove oneTake, or set videoDirection.stagedAction false when no contact is staged.';
  if (planned(scene).length) {
    if (oneTake) return issue('action_one_take', takeWords);
    if (decision !== true) return issue('action_flag_required', 'plans an action exchange. Set videoDirection.stagedAction true so every phase picture is kept for the video request.');
    const problem = structureProblem(scene);
    if (problem) return issue('action_exchange_incomplete', problem + '.');
    const order = orderProblem(scene, cards);
    return order ? issue('action_order', order + '.') : undefined;
  }
  if (decision === true) {
    if (oneTake) return issue('action_one_take', takeWords);
    return issue('action_exchange_required', 'stages action. Plan each exchange in pictureBeats as three beats in order, each with action {exchange, phase}: "start" (the move begins), "change" (the instant of contact) and "reaction" (its visible result). Assign the moments to camera runs on a v2 board. Older boards use story_shot completeScene.');
  }
  if (decision === undefined) {
    const words = actionWords(directionTexts(scene, cards));
    if (words.length) return {words, ...issue('action_decision_required', `describes ${quoted(words)}. Set videoDirection.stagedAction true and plan the exchange in pictureBeats, or false when no physical contact is staged.`)};
    // The word list has a ceiling, so a board that carries actionDecisionVersion states the decision with every video direction.
    if (story?.actionDecisionVersion === 1 && [scene.videoDirection, ...(scene.parts ?? []).map(part => part?.videoDirection)].some(Boolean))
      return issue('action_decision_required', 'has a video direction with ' + DECIDE);
  }
}

const DECIDE = 'no stagedAction decision. Set videoDirection.stagedAction true and plan each exchange in pictureBeats, or false when the scene stages no fight, chase, sports play or other physical contact.';

/** On a board that carries actionDecisionVersion, a generated scene states its decision before a take is planned. */
function undecided(scene, story) {
  if (story?.actionDecisionVersion !== 1 || !scene || scene.render?.mode && scene.render.mode !== 'generated_video') return;
  if (staged(scene) === undefined) return `action_decision_required: scene ${scene.no} has ${DECIDE}`;
}

/** Whether a write introduced this issue: another code than the scene had, or contact words it did not have. */
function introduced(issue, before) {
  return !!issue && (issue.code !== before?.code || (issue.words ?? []).some(word => !(before.words ?? []).includes(word)));
}

/** The action phase a card shows, from the picture beat it is bound to. */
function phaseOf(scene, card) {
  if (!main(card) || !card.pictureBeat) return;
  const beat = planned(scene).find(row => row.key === card.pictureBeat);
  return beat && {exchange:beat.action.exchange, phase:beat.action.phase, beat:beat.key, opening:String(beat.opening ?? '')};
}

/** Planned phases that no card shows yet. */
function missingShots(scene, cards) {
  return planned(scene).filter(beat => !cards.some(card => main(card) && moments().keys(card).includes(beat.key)))
    .map(beat => `${beat.action.exchange} ${beat.action.phase} (${beat.key})`);
}

/** Each exchange's first and last card position among the given cards. */
function spans(scene, cards) {
  return exchanges(scene).flatMap(({key, beats}) => {
    const keys = new Set(beats.map(beat => beat.key));
    const at = cards.flatMap((card, index) => main(card) && moments().keys(card).some(beat => keys.has(beat)) ? [index] : []);
    return at.length ? [{key, from:Math.min(...at), through:Math.max(...at)}] : [];
  });
}
const within = (rows, index) => rows.find(span => span.from < index && index <= span.through);

/** The exchange a part starting at this card would cut through. */
function exchangeAt(scene, cards, index) { return within(spans(scene, cards), index)?.key; }

/** The nearest card at or before `index` where a part can start with every exchange whole, else the first one after. */
function safeStart(scene, cards, index) {
  const rows = spans(scene, cards);
  let at = index;
  for (let span; (span = within(rows, at));) at = span.from;
  if (at > 0) return at;
  at = index;
  for (let span; (span = within(rows, at));) at = span.through + 1;
  return at < cards.length ? at : undefined;
}

/** A part that starts inside an exchange, as a message. */
function partProblem(scene, cards) {
  for (const part of scene?.parts ?? []) {
    const index = cards.findIndex(card => card.id === part.from);
    const exchange = index > 0 ? exchangeAt(scene, cards, index) : undefined;
    if (!exchange) continue;
    const safe = safeStart(scene, cards, index);
    return `scene_part_action_split: ${part.from} is inside the exchange "${exchange}" of scene ${scene.no}. A part starts at an exchange's first shot or after its last reaction` +
      (safe !== undefined ? `; ${cards[safe].id} keeps it whole.` : '.');
  }
}

/** Each exchange with the card and picture of every phase, for storyboard_read and the plan report. */
function coverage(scene, cards) {
  return exchanges(scene).map(({key, beats}) => ({exchange:key, phases:beats.map(beat => {
    const card = cards.find(row => main(row) && moments().keys(row).includes(beat.key));
    if (card?.moments) {
      const frames = moments().phases(scene, card).filter(p => p.beat === beat.key);
      return {phase:beat.phase,beat:beat.key,shotId:card.id,image:frames[0]?.image ?? null,moments:frames};
    }
    return {phase:beat.phase, beat:beat.key, shotId:card?.id ?? null, image:card?.referenceImage ?? null};
  })}));
}

/** What every board write prints about a scene's action. */
function advice(scene, cards) {
  const lines = [];
  const issue = sceneIssue(scene, cards);
  if (issue) lines.push(issue.what);
  const missing = missingShots(scene, cards);
  if (missing.length) lines.push(`Scene ${scene.no} has no shot for ${missing.join(', ')}. Group the missing beats into camera runs before drawing their pictures.`);
  if (staged(scene) === false) {
    const words = actionWords(directionTexts(scene, cards));
    if (words.length) lines.push(`Scene ${scene.no} is declared without staged action and describes ${quoted(words)}. Its impact and reaction reach the video model as words only.`);
  }
  if (actionLead(scene) || scene?.videoDirection?.actionPace === 'authored') {
    for (const card of cards.filter(main)) {
      const m = card.moments ?? [];
      const dur = typeof card.duration === 'number' && card.duration > 0 ? card.duration : 6;
      // A long reading window is a review clue only. Never turn it into a model clock.
      for (const [i,moment] of m.entries()) {
        if (/\b(?:zero pause|at (?:top|maximum) speed throughout)\b/i.test(prose(moment.visible ?? '')))
          lines.push('action_tempo_review: ' + card.id + '/' + moment.id +
            ' prescribes uniform speed. Check that the reaction and the next change of pace remain visible.');
        const cue = moment.actionCue;
        const window = moment.readWindow;
        const span = window ? window.end - window.start : 0;
        if (m.length >= 3 && span >= 3 && span > dur / 3 && !cue?.response && !cue?.consequence)
          lines.push('action_gap: ' + card.id + '/' + moment.id + ' spans ' + Number(span.toFixed(3)) +
            's. Check what changes for the other subject and what persists. Keep a deliberate hold if motivated.');
      }
      if (!actionLead(scene)) continue;
      const changes = new Set(
        m.map(item => planned(scene).find(b => b.key === item.beatKey))
          .filter(b => b?.action?.phase === 'change')
          .map(b => b.action.exchange)
      ).size;
      if (changes >= 2 && m.length / dur > 1) {
        lines.push(`action_density: shot ${card.id} packs ${m.length} states across ${changes} contact exchanges into ${dur}s; split at an exchange boundary so each cut has room for acceleration and follow-through.`);
      }
      if (m.length >= 2 && dur >= 8 && dur / m.length > 2.2) {
        lines.push(`action_pace_slow: shot ${card.id} stretches ${m.length} states across ${dur}s; shorten the total duration (around 1–1.5s per fast beat) so the model does not slow down the action.`);
      }
      const tail = m.at(-1)?.visible || card.shot?.videoDesign?.after || '';
      if (tail && /\b(?:settles|rests|holds still|stands still|remains still)\b/i.test(tail) && !/\b(?:slid\w*|roll\w*|billow\w*|reel\w*|dripp?\w*|swirl\w*|lung\w*|charg\w*)\b/i.test(tail)) {
        lines.push(`action_ending_static: shot ${card.id} ends with a static settle; phrase the final state progressively (e.g. "still sliding into guard as dust billows") to prevent a trailing freeze.`);
      }
    }
  }
  return lines;
}

const api = {actionLead,bindActionLead,paceConflict,eventKinds,conflicts,prose,phaseWords, PHASES, IMAGE_WORDS, VIDEO_WORDS, exchanges, staged, actionWords, directionTexts, sceneIssue, undecided, orderProblem, introduced, phaseOf,
  missingShots, spans, exchangeAt, safeStart, partProblem, coverage, advice};
if (typeof module === 'object' && module.exports) module.exports = api;
else root.ACTION_EXCHANGES = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
