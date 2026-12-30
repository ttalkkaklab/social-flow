import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '../../skills/storyboard/references');
const { checkStory: inspectStory, storyHash, storySpeech } = require(path.join(root, 'story-contract.js'));
const { storyPerformance } = require(path.join(root, 'story-performance.js'));
// These unit cases explicitly exercise optional review diagnostics.
const checkStory = (win, options = {}) => inspectStory(win, { requireReview: true, ...options });
// story-v2: checkStory delegates to story-performance.js; meaning comes from ordered performance.
function board() {
  const w = { SCENES: [
    { type: 'cover', beat: 'hook', narration: [{tts: 'Have you eaten?', sub: 'Have you eaten?', speaker: 'child'}],
      performance: [{kind: 'dialogue', character: 'child', to: 'father', group: 1}] },
    { type: 'points', beat: 'drip', narration: [{tts: 'I ate earlier.', sub: 'I ate earlier.', speaker: 'father'}],
      performance: [{kind: 'dialogue', character: 'father', to: 'child', group: 1},
        {kind: 'action', character: 'child', text: 'The child sees the empty pot.'}] },
    { type: 'points', beat: 'cta', duration: 3, narration: [],
      performance: [{kind: 'action', character: 'child', text: 'The child shares the rice with the father.'}] }
  ], STORY: { version: 'story-v2', kind: 'fiction', expression: 'mixed', reveal: 'none', cta: 'none',
    viewerNeed: 'Recognize quiet care', thesis: 'Care becomes mutual.', basis: 'Invented family; consistent actions.',
    endingReason: 'A reciprocal action resolves the question.',
    cast: ['father', 'child'].map(id => ({ id, role: id, want: 'Protect the other', voice: 'Reserved', reason: 'The relationship changes', source: 'identity.md' })),
    beats: [1, 2, 3].map(shot => ({shot, change: 'Recognition develops', necessity: 'Connect care to action'})) }
  };
  const events = storyPerformance(w), ref = e => ({ shot: e.shot, event: e.event, quote: e.quote });
  w.STORY.opening = ref(events[0]); w.STORY.payoff = ref(events[2]); w.STORY.ending = ref(events[3]);
  w.STORY.review = { hash: storyHash(w), verdict: 'pass', unresolved: [],
    ...Object.fromEntries(['meaning','progression','payoff','grounding','character'].map(k => [k, { reason: 'Observed reciprocal care', refs: [ref(events[3])] }])) };
  return w;
}
test('readers retain original indices through invalid slots and never invent unresolved speech', () => {
  const win = { STORY:{version:'story-v2'}, SCENES:[null,
    { narration:[null, {tts:'Actual line'}], performance:[null, {kind:'dialogue',group:2,character:'child'},
      {kind:'dialogue',group:99}, {kind:'action',text:{intent:'Not observable text'}}, {kind:'unknown',group:2}] },
    42, {type:'broll', after:1, narration:[{tts:'Insert line'}], performance:[{kind:'dialogue',group:1,character:'child'}]}] };
  const rows = storyPerformance(win);
  assert.deepEqual(rows.map(r=>[r.shot,r.event]), [[2,1],[2,2],[2,3],[2,4],[2,5],[4,1]]);
  assert.equal(rows[1].quote,'Actual line');
  assert.ok([0,2,3,4].every(i=>rows[i].unresolved === true && rows[i].quote === ''));
  assert.deepEqual(storySpeech(win).map(r=>[r.shot,r.group]), [[2,2],[4,1]]);
});
test('unknown speakers, duplicate/missing speech, fabricated action quotes and malformed action text fail', () => {
  let w = board(); w.SCENES[0].narration[0].speaker = 'other';
  assert.match(checkStory(w).join(), /speaker/);
  w = board(); w.SCENES[0].performance.push({...w.SCENES[0].performance[0]});
  assert.match(checkStory(w).join(), /unique narration/);
  w = board(); w.STORY.ending.quote = 'They fly away.';
  assert.match(checkStory(w).join(), /exact observable/);
  w = board(); w.SCENES[2].performance[0].text = 12;
  assert.match(checkStory(w).join(), /action requires|exact observable/);
});
test('audience text hides production identities, uses audible words and preserves disclosed listeners', () => {
  const w = board(), s = w.SCENES[1];
  s.id = 'the-thief'; Object.assign(s.narration[0], {id:'father-confesses', sub:'The father confesses.', tts:'Stop.', delivery:'off_screen'});
  const read = () => storyPerformance(w, {audienceOnly:true})[1];
  assert.deepEqual(read(), { shot:2, event:1, kind:'dialogue', delivery:'off_screen', quote:'Stop.' });
  s.performance[0].audience = {speaker:'Distorted voice', listener:'Girl at the phone'};
  assert.equal(read().character, 'Distorted voice');
  assert.equal(read().to, 'Girl at the phone');
  assert.equal(storyPerformance(w)[1].character, 'father');
  assert.equal(storyPerformance(w)[1].quote, 'Stop.');
  assert.equal(storyPerformance(w)[1].displayText, 'The father confesses.');
});
test('a story-first shot with no performance reads from its action and lines', () => {
  const shot = extra => ({ type:'points', scene:1, visual:{action:'A hand closes on her wrist.'}, ...extra });
  const w = { STORY:{version:'story-v2', authoring:'story-first'}, SCENES:[
    shot({narration:[{speaker:'owner', tts:'어제 가져간 책이지?', delivery:'off_screen'}]}),
    shot({visual:{action:'She looks up.'}, narration:[{speaker:'seoyun', tts:'아니에요.', delivery:'on_screen'}]}),
    shot({performance:[{kind:'action', character:'owner', text:'He lets go.'}]})] };
  assert.deepEqual(storyPerformance(w, {audienceOnly:true}).map(e => [e.shot, e.kind, e.quote, e.character]), [
    [1,'action','A hand closes on her wrist.',undefined], [1,'dialogue','어제 가져간 책이지?',undefined],
    [2,'action','She looks up.',undefined], [2,'dialogue','아니에요.',undefined], [3,'action','He lets go.',undefined]]);
  assert.equal(storyPerformance(w)[3].character,'seoyun');
  assert.match(inspectStory(w).join(), /requires performance events/);
  w.SCENES.pop();
  assert.deepEqual(inspectStory(w).map(f => /^story-first board with no performance record/.test(f)), [true]);
  assert.deepEqual(storyPerformance({...w, STORY:{version:'story-v2'}}), []);
});
test('a public prefix keeps simultaneous action and speech together without disclosing a later group', t => {
  const dir = mkdtempSync(path.join(tmpdir(),'audience-prefix-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const w = board(), shot = w.SCENES[0];
  shot.narration.push({id:'the-thief', speaker:'father', tts:'Here I am.', sub:'The culprit speaks.'});
  shot.performance.unshift({kind:'action', character:'father', withGroup:2, text:'The caller removes the mask.'});
  shot.performance.push({kind:'dialogue', character:'father', to:'child', group:2});
  const file = path.join(dir,'scenes.js');
  writeFileSync(file, 'window.STORY = ' + JSON.stringify(w.STORY) + ';\nwindow.SCENES = ' + JSON.stringify(w.SCENES));
  const read = n => execFileSync(process.execPath,[path.join(root,'check-story.js'),file,'--text','--through='+n],{encoding:'utf8'});
  assert.match(read(1), /Have you eaten/);
  assert.doesNotMatch(read(1), /mask|Here I am|culprit|the-thief/);
  assert.match(read(2), /removes the mask/);
  assert.match(read(2), /Here I am/);
  assert.doesNotMatch(read(2), /culprit|the-thief|I ate earlier/);
  w.STORY.beats = [{start:{shot:1,event:2},end:{shot:1,event:1},change:'A voice becomes familiar.',necessity:'The child can ask about the mask.'}];
  assert.match(inspectStory(w).join(), /splits simultaneous evidence/);
  w.STORY.beats[0].end.event = 3;
  assert.doesNotMatch(inspectStory(w).join(), /splits simultaneous evidence/);
  shot.performance[0].withGroup = 9;
  assert.match(inspectStory(w).join(), /withGroup must identify/);
  writeFileSync(file, 'window.STORY = ' + JSON.stringify(w.STORY) + ';\nwindow.SCENES = ' + JSON.stringify(w.SCENES));
  assert.throws(() => read(1), /Repair its withGroup/);
  assert.doesNotMatch(JSON.stringify(storyPerformance(w,{audienceOnly:true})), /removes the mask/);
});
