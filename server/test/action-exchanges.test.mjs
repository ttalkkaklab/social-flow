// An action scene plans each exchange as a start, a change and a reaction (user directive 2026-12-10).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const action = createRequire(import.meta.url)('../../skills/storyboard/references/action-exchanges.js');
const beat = (key, phase, opening = key + ' opening') => ({key, summary:key, opening, ...(phase ? {action:{exchange:'strike', phase}} : {})});
const strike = [beat('wind','start'), beat('land','change'), beat('fall','reaction')];
const scene = (pictureBeats, videoDirection = {stagedAction:true}) => ({no:3, pictureBeats, videoDirection});
const cards = keys => keys.map((key, i) => ({id:'s000' + (i + 1), scene:3, type:'points', pictureBeat:key}));

test('a staged scene needs one whole exchange in order', () => {
  const code = (...args) => action.sceneIssue(scene(...args), [])?.code;
  assert.equal(code(strike), undefined);
  assert.equal(code([...strike, beat('table','reaction')]), undefined);
  assert.equal(code([]), 'action_exchange_required');
  assert.equal(code([beat('plain')]), 'action_exchange_required');
  assert.equal(code(strike.slice(0,2)), 'action_exchange_incomplete');
  assert.equal(code([strike[1], strike[0], strike[2]]), 'action_exchange_incomplete');
  // Two phases cannot share one opening.
  assert.equal(code([strike[0], strike[1], beat('fall','reaction','land opening')]), 'action_exchange_incomplete');
  assert.equal(code(strike, {}), 'action_flag_required');
  assert.equal(code(strike, {stagedAction:false}), 'action_flag_required');
  assert.equal(code(strike, {stagedAction:true, oneTake:true}), 'action_one_take');
  assert.equal(code([], {stagedAction:true, oneTake:true}), 'action_one_take');
  // A part can carry the decision. A scene routed away from generated video stages nothing.
  assert.equal(action.sceneIssue({no:3, parts:[{from:'s0002', videoDirection:{stagedAction:true}}]}, [])?.code, 'action_exchange_required');
  assert.equal(action.sceneIssue({...scene([]), render:{mode:'still_camera'}}, []), undefined);
  // The shots cut in the order of the beats: a reaction card ahead of its change is refused.
  const whole = scene([beat('a', 'start'), beat('b', 'change'), beat('c', 'reaction')]), card = (id, pictureBeat) => ({id, scene:3, type:'points', pictureBeat});
  assert.equal(action.sceneIssue(whole, [card('s1', 'a'), card('s2', 'b'), card('s3', 'c')]), undefined);
  assert.equal(action.sceneIssue(whole, [card('s1', 'a'), card('s0', undefined), card('s2', 'b'), card('s3', 'c')]), undefined);
  assert.match(action.sceneIssue(whole, [card('s1', 'a'), card('s3', 'c'), card('s2', 'b')]).what, /action_order: scene 3 s2 shows the change .* after s3 shows its reaction/);
});

test('contact words in the English direction ask for a decision and an explicit answer settles it', () => {
  const code = (opening, videoDirection) => action.sceneIssue({no:3, pictureBeats:[beat('a', undefined, opening)], videoDirection}, [])?.code;
  for (const words of ['He punches the guard in the jaw.', 'The spear strikes the king in the chest.', 'She hurls the spear across the hall.', 'The ball hits the last pin.',
    'She wants to punch him.', 'The two swords clash.', 'The keeper catches the ball.',
    // Force on a person by noun or by name, a blow named as a thing, a hold, a chase and a save.
    'Mina throws the guard onto the table.', 'Mina slaps Jinsu.', 'She pushes him away.', 'Mina gives the guard a slap across the cheek.',
    'A hard blow to the jaw drops the guard.', 'Mina puts the guard in a headlock.', 'The guard grabs Mina by the throat.', 'Mina hurls the vase at the guard.',
    'The orc chases Jinsu through the gate.', 'The goalkeeper dives and saves the penalty.', 'A fist smacks flesh.'])
    assert.equal(code(words), 'action_decision_required', words);
  for (const words of ['She slams the door.', 'He says "I will punch you" and smiles.', 'The clock strikes the hour.', 'She hits the light switch.',
    'Crisp isolations on the supplied kick and snare.', 'She kicks her leg high on the beat.',
    'She pushes her chair in.', 'Mina throws Jinsu a towel.', 'She throws a quick glance at the guard.', 'At the knock Mina turns to the door.',
    'Her boots lift, swing and land in three steps.', 'A grin as she hits her final accent.', 'No fighting.'])
    assert.equal(code(words), undefined, words);
  assert.equal(code('He punches the guard.', {stagedAction:false}), undefined);
  // A scene that already read this way is held; a write that adds another contact word is not.
  const issue = words => action.sceneIssue({no:3, pictureBeats:[beat('a', undefined, words)]}, []);
  assert.equal(action.introduced(issue('He punches the guard.'), issue('He punches the guard and waits.')), false);
  assert.equal(action.introduced(issue('He punches the guard and kicks the shield.'), issue('He punches the guard.')), true);
  assert.equal(action.introduced(issue('He punches the guard.'), undefined), true);
  // A shot's action reads the same way, and a scene declared without action stays reported.
  const shot = {id:'s0001', scene:3, type:'points', visual:{action:'The orc kicks the shield away.'}};
  assert.equal(action.sceneIssue({no:3}, [shot])?.code, 'action_decision_required');
  assert.match(action.advice({no:3, videoDirection:{stagedAction:false}}, [shot])[0], /declared without staged action.*"kicks the shield"/);
  // The word list has a ceiling. A board with the version marker states the decision with every video direction, whatever the words.
  const marked = {actionDecisionVersion:1}, quiet = {no:3, videoDirection:{emotion:'Two friends settle a score behind the gym.'}};
  assert.equal(action.sceneIssue(quiet, []), undefined);
  assert.equal(action.sceneIssue(quiet, [], marked)?.code, 'action_decision_required');
  assert.equal(action.sceneIssue({no:3, parts:[{from:'s2', videoDirection:{}}]}, [], marked)?.code, 'action_decision_required');
  assert.equal(action.sceneIssue({no:3}, [], marked), undefined);
  assert.equal(action.sceneIssue({...quiet, videoDirection:{...quiet.videoDirection, stagedAction:false}}, [], marked), undefined);
  // A take is not planned for a scene with no decision, with or without a direction.
  assert.match(action.undecided({no:3}, marked), /action_decision_required: scene 3/);
  assert.equal(action.undecided({no:3}, {}), undefined);
  assert.equal(action.undecided({no:3, render:{mode:'still_camera'}}, marked), undefined);
  assert.equal(action.undecided({no:3, videoDirection:{stagedAction:false}}, marked), undefined);
});

test('parts and split hints keep an exchange whole', () => {
  const plan = scene([beat('look'), ...strike, beat('after')]), deck = cards(['look','wind','land','fall','after']);
  assert.deepEqual([1,2,3,4].map(index => action.exchangeAt(plan, deck, index)), [undefined, 'strike', 'strike', undefined]);
  assert.equal(action.safeStart(plan, deck, 3), 1);
  // An exchange that opens the scene moves the seam past its last reaction.
  assert.equal(action.safeStart(scene([...strike, beat('after')]), cards(['wind','land','fall','after']), 2), 3);
  assert.equal(action.safeStart(scene(strike), cards(['wind','land','fall']), 1), undefined);
  assert.match(action.partProblem({...plan, parts:[{from:'s0004'}]}, deck), /scene_part_action_split: s0004 .*"strike".*s0002 keeps it whole/);
  assert.equal(action.partProblem({...plan, parts:[{from:'s0002'}]}, deck), undefined);
  assert.deepEqual(action.missingShots(plan, deck.slice(0,3)), ['strike reaction (fall)']);
  assert.deepEqual(action.phaseOf(plan, deck[2]), {exchange:'strike', phase:'change', beat:'land', opening:'land opening'});
});

test('continuous action carries movement across exchanges without adding a rest',()=>{
 const s=scene(strike);
 assert.match(action.actionLead(s),/Dynamic, fast-paced action/);
 const insert = {moments:[{beatKey:'clock',visible:'A breath of silence separates the two exchanges.'}]};
 const run = {moments:[{beatKey:strike[0].key}]};
 assert.equal(action.actionLead(s,[insert]),'');
 assert.equal(action.actionLead(s,[run,insert]),'');
 assert.equal(action.actionLead(s,[run]),action.actionLead(s));
 const first=action.bindActionLead(s,'A hand rises.',false,false,[run]);
 assert.equal(action.bindActionLead(s,first,false,false,[insert]),'A hand rises.');
 assert.equal(action.actionLead(scene([],{actionPace:'continuous'}),[insert]),action.actionLead(s));
 assert.equal(action.actionLead(scene(strike,{stagedAction:true,actionPace:'authored'}),[run]),'');
 assert.equal(action.sceneIssue(scene(strike,{stagedAction:true,prompt:'A breath of silence.'}),[run])?.code,'action_pace_conflict');
 assert.notEqual(action.sceneIssue(s,[run,insert])?.code,'action_pace_conflict');
 assert.match(action.actionLead(s),/visible reaction/);
 assert.doesNotMatch(action.actionLead(s),/zero pause/);
 assert.match(action.actionLead(s),/follow-through/);
 assert.doesNotMatch(action.actionLead(s),/1\/2000s/);
 assert.doesNotMatch(action.actionLead(s),/\bno\b/i);
 for (const stalled of [
   'A breath of silence separates the two exchanges.',
   'The knight slowly swings his sword toward the giant.',
   'The orc holds the axe overhead while the knight approaches.',
 ]) {
   s.videoDirection.prompt=stalled;
   assert.equal(action.sceneIssue(s,[]).code,'action_pace_conflict');
 }
 s.videoDirection.actionPace='authored';
 assert.equal(action.actionLead(s),'');
 assert.equal(action.sceneIssue(s,[]),undefined);
});

test('action_density and action_ending_static report dense exchanges and static endings cleanly',()=>{
 const denseScene={no:1,videoDirection:{stagedAction:true,actionPace:'continuous'},pictureBeats:[
   {key:'b0',opening:'Start e1.',action:{exchange:'e1',phase:'start'}},
   {key:'b1',opening:'Change e1.',action:{exchange:'e1',phase:'change'}},
   {key:'b2',opening:'Reaction e1.',action:{exchange:'e1',phase:'reaction'}},
   {key:'b3',opening:'Start e2.',action:{exchange:'e2',phase:'start'}},
   {key:'b4',opening:'Change e2.',action:{exchange:'e2',phase:'change'}},
   {key:'b5',opening:'Reaction e2.',action:{exchange:'e2',phase:'reaction'}},
 ]};
 const denseCard=[{id:'s0001',type:'points',duration:4,moments:[
   {id:'m0',beatKey:'b0',visible:'Swing.'},{id:'m1',beatKey:'b1',visible:'Clash.'},{id:'m2',beatKey:'b2',visible:'Recoil.'},
   {id:'m3',beatKey:'b3',visible:'Raise.'},{id:'m4',beatKey:'b4',visible:'Slash.'},{id:'m5',beatKey:'b5',visible:'Settles low.'},
 ]}];
 const denseAdvice=action.advice(denseScene,denseCard);
 assert.ok(denseAdvice.some(line=>line.startsWith('action_density:')));
 assert.ok(denseAdvice.some(line=>line.startsWith('action_ending_static:')));

 const singleScene={no:1,videoDirection:{stagedAction:true,actionPace:'continuous'},pictureBeats:[
   {key:'b0',opening:'Start e1.',action:{exchange:'e1',phase:'start'}},
   {key:'b1',opening:'Change e1.',action:{exchange:'e1',phase:'change'}},
   {key:'b2',opening:'Reaction e1.',action:{exchange:'e1',phase:'reaction'}},
 ]};
 const cleanCard=[{id:'s0001',type:'points',duration:4,moments:[
   {id:'m0',beatKey:'b0',visible:'Swing.'},{id:'m1',beatKey:'b1',visible:'Clash.'},
   {id:'m2',beatKey:'b2',visible:'Still sliding into guard as dust billows.'},
 ]}];
 assert.deepEqual(action.advice(singleScene,cleanCard),[]);

 const falseHoldCard=[{id:'s0001',type:'points',duration:4,moments:[
   {id:'m0',beatKey:'b0',visible:'Holds his greatsword overhead and charges.'},
   {id:'m1',beatKey:'b1',visible:'Clash.'},{id:'m2',beatKey:'b2',visible:'Still sliding forward.'},
 ]}];
 assert.deepEqual(action.advice(singleScene,falseHoldCard),[]);

 const slowActionCard=[{id:'s0001',type:'points',duration:12,moments:[
   {id:'m0',beatKey:'b0',visible:'Swing.'},{id:'m1',beatKey:'b1',visible:'Clash.'},
   {id:'m2',beatKey:'b2',visible:'Still sliding forward.'},
 ]}];
 assert.ok(action.advice(singleScene,slowActionCard).some(line=>line.startsWith('action_pace_slow:')));
});

test('a long reaction deserves a staging note even without a static ending',()=>{
 const scene={no:1,videoDirection:{actionPace:'continuous'},pictureBeats:[]};
 const card={type:'points',id:'race',duration:12,moments:[
  {id:'a',visible:'They sprint.'},
  {id:'b',visible:'One slips.',readWindow:{start:1.35,end:6.9}},
  {id:'c',visible:'Both cross the line.'}]};
 assert.ok(action.advice(scene,[card]).some(s=>s.includes('action_gap') && s.includes('5.55') && s.includes('race/b')));
 card.moments[1].actionCue={response:'The other runner stumbles.',consequence:'Both change lanes.'};
 assert.ok(!action.advice(scene,[card]).some(s=>s.includes('action_gap')));
});

test('authored pacing flags uniform speed in direction and preserves the text',()=>{
 const scene={no:1,videoDirection:{actionPace:'authored'},pictureBeats:[]};
 const moment={id:'b',visible:'Both sprint with zero pause.'};
 const card={type:'points',id:'race',moments:[moment]};
 assert.ok(action.advice(scene,[card]).some(s=>s.includes('action_tempo_review: race/b')));
 assert.equal(moment.visible,'Both sprint with zero pause.');
});
