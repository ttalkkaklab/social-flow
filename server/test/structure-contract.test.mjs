import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { applyPatch, storyboardApplySchema } from '../dist/storyboard.js';
import structure from '../../skills/storyboard/references/structure-contract.js';

describe('eyeline', () => {
  const eye = (extra = {}) => ({ mode: 'exchange', subject: 'A', target: 'B', horizontal: 'right', vertical: 'up', targetDistance: 'near', matchShot: 2, ...extra });
  const shot = (eyeline) => ({ type: 'points', scene: 1, shot: { size: 'mcu', space: { line: 'A left, B right' }, ...(eyeline === undefined ? {} : { eyeline }) } });
  const pair = () => [shot(eye()), shot(eye({ subject: 'B', target: 'A', horizontal: 'left', vertical: 'down', matchShot: 1 }))];
  test('insert remaps references without mutating input and removal refuses dangling references', () => {
    const win = { SCENES: pair() }, before = JSON.stringify(win);
    const r = applyPatch(win, storyboardApplySchema.parse({ path: 'unused', insertShots: [{ after: 0, shots: [{ type: 'points', scene: 1, shot: { size: 'ls' } }] }] }));
    assert.equal(r.win.SCENES[1].shot.eyeline.matchShot, 3);
    assert.equal(r.win.SCENES[2].shot.eyeline.matchShot, 2);
    assert.equal(JSON.stringify(win), before);
    assert.throws(() => applyPatch(win, storyboardApplySchema.parse({ path: 'unused', removeShots: [2] })), /target was removed/);
  });
  test('removeShotIds remaps references like a positional remove and refuses a dropped target (R7)', () => {
    const ids = (xs) => xs.map((s, i) => ({ ...s, id: `s000${i + 1}` }));
    // [s0001, s0002, s0003(matchShot:2)] — dropping s0001 by id must move the reference to 1, not leave it at 2 (itself).
    const base = { SCENES: ids([shot(undefined), shot(undefined), shot(eye({ mode: 'reaction', subject: 'B', target: 'A', matchShot: 2 }))]) };
    const r = applyPatch(base, storyboardApplySchema.parse({ path: 'unused', removeShotIds: ['s0001'] }));
    assert.deepEqual(r.win.SCENES.map((s) => s.id), ['s0002', 's0003']);
    assert.equal(r.win.SCENES[1].shot.eyeline.matchShot, 1);
    assert.throws(() => applyPatch(base, storyboardApplySchema.parse({ path: 'unused', removeShotIds: ['s0002'] })), /target was removed/);
  });
  test('draft rejects a supplied dangling reference while omitted creative metadata stays optional', () => {
    const xs = pair(); xs[0].shot.eyeline.matchShot = 9;
    const STRUCTURE = { version: 'structure-v1', sequences: [{ id: 'q1', title: 'Conversation', purpose: 'Will B answer?', scenes: [1] }], scenes: [{ no: 1, place: 'Kitchen', time: 'Day', event: 'B refuses the request', charge: { open: '+', close: '-' }, turn: 'A loses trust' }] };
    const r = applyPatch({ SCENES: xs, STRUCTURE }, storyboardApplySchema.parse({ path: 'unused', draft: true }));
    assert.ok(r.findings.some(f => f.level === 'bad' && f.what.includes('matchShot')));
  });
});

describe('shot ids', () => {
  const board = ids => ({ SCENES: ids.map(id => ({ ...(id === undefined ? {} : { id }), type: 'points', narration: [] })) });
  const idFindings = findings => findings.filter(f => /^id:/.test(f.what));
  test('shared ID syntax matches the server for defined IDs, including spliced shots and absent structure', () => {
    const invalid = ['return', 's123', 42, null, '', 's0001x', 'S0001'];
    const win = board(invalid); win.SCENES[0].type = 'broll';
    const original = JSON.stringify(win);
    const findings = idFindings(structure.check(win, { draft: true }));
    assert.equal(findings.length, invalid.length);
    assert.ok(findings.every(f => f.level === 'bad'));
    assert.equal(JSON.stringify(win), original);
    assert.deepEqual(idFindings(structure.check(board([undefined, 's0001', 's12345']), { draft: true })), []);
    const duplicate = idFindings(structure.check(board(['s0002', 's0002']), { draft: true }));
    assert.equal(duplicate.length, 1);
    assert.equal(duplicate[0].where, 'shot 2');
    assert.match(duplicate[0].what, /duplicate s0002 \(already used by shot 1\)/);
  });
});

test('editorial ranges can begin inside a shooting scene without moving its takes or numbering inserts', () => {
  const sequences = [{id:'arrival',scenes:[1]}, {id:'answer',scenes:[2],fromShot:'s0002'}];
  const win = {STRUCTURE:{scenes:[], sequences}, SCENES:[
    {type:'cover',id:'s0001',scene:1}, {type:'outro',id:'s0004'}, {type:'points',id:'s0002',scene:1},
    {type:'points',id:'s0003',scene:2}, {type:'broll',id:'s0005',after:0}]};
  const ranges = () => structure.sequenceRanges(win);
  assert.deepEqual(ranges().ranges.map(r => [r.first,r.last,r.shots]), [[1,1,1],[3,4,2]]);
  assert.deepEqual(sequences.map(q => q.scenes), [[1],[2]]);
  for (const id of ['lost','s0004','s0005','s0001']) {
    sequences[1].fromShot = id;
    assert.ok(ranges().findings.length, id);
    assert.deepEqual(ranges().ranges, []);
  }
  sequences[1].fromShot = 's0002';
  sequences[1].scenes = [];
  win.SCENES[3].scene = 1;
  assert.ok(!structure.outlineGaps(win).some(f => f.includes('has no scene')));
  assert.deepEqual(ranges().ranges.map(r => r.sceneNumbers), [[1],[1]]);
  sequences[1].scenes = [2];
  win.SCENES[3].scene = 2;
  sequences[1].fromShot = null;
  assert.deepEqual(ranges().ranges.map(r => [r.first,r.last,r.shots]), [[1,3,2],[4,4,1]]);
});

test('a generated shot has one whole spoken sentence and one camera setup', () => {
  const board = {STORY:{shotBoundaryVersion:1,language:'ko'}};
  const finding = (tts, visual) => structure.shotBoundaryFinding(board,{id:'s0001',narration:[{tts}],visual},0)?.code;
  assert.equal(finding('문이 열렸어. 누가 왔어.'),'shot_multiple_sentences');
  assert.equal(finding('문이 열려 있어서 먼저 들어간 사람이 누구였는지 다시 보러 왔어'),undefined);
  assert.equal(finding('Dr. Kim paid 3.5.'),undefined);
  assert.equal(finding('열렸어…'),undefined);
  assert.equal(finding('',{guideFrames:[{triggers:['opening']},{triggers:['angle']}]}),'shot_setup_change');
  assert.equal(finding('',{action:'She whispers, cut to a close-up of her hand.'}),'shot_setup_change');
  assert.equal(finding('',{action:'She lifts the cup. Close-up of her fingers on the rim.'}),'shot_setup_change');
  assert.match(structure.shotBoundaryFinding(board,{id:'s0001',narration:[{tts:''}],visual:{action:'Wide shot of the door. Cut to a close-up of her hand.'}},0).what,/reads as a cut: "Cut to/);
  assert.equal(finding('',{action:'She whispers "Cut to the chase."'}),undefined);
  assert.equal(finding('',{action:'Orbit the table and settle above her hand.'}),undefined);
  assert.equal(finding('',{action:'Push in from the doorway to a close-up of her hand.'}),undefined);
  assert.equal(finding('',{action:'Close-up of the dial. Wide shot at the end as the camera pulls back.'}),undefined);

  const source = '좋네. 내일 신전에 같이 가서 확인해 보세.';
  const split = (text) => structure.shotSentenceFinding({STORY:board.STORY, STRUCTURE:{scenes:[{no:1,pictureBeats:[
    {key:'line',sourceSpeech:{sentenceId:'go',source,text,start:source.indexOf(text),end:source.indexOf(text)+text.length}}]}]}},
    {id:'s0001',scene:1,pictureBeat:'line',narration:[{tts:text}]},0);
  assert.equal(split('좋네.'),undefined);
  assert.equal(split('내일 신전에 같이 가서 확인해 보세.'),undefined);
  assert.deepEqual([split('내일 신전에 같이 가서')?.level,split('확인해 보세.')?.code],['warn','shot_sentence_split']);
});

test('locked sentence fragments cover the source in order and retain punctuation across cuts', async () => {
  const {pictureBeatsSchema} = await import('../dist/storyboard.js');
  const source = 'Keep still, then turn.';
  const beat = (key,start,end) => ({key,summary:key,opening:'A hand on the rail.',
    sourceSpeech:{sentenceId:'line',source,start,end,text:source.slice(start,end)}});
  const [left,right] = [beat('hand',0,11),beat('turn',12,source.length)];
  assert.ok(pictureBeatsSchema.safeParse([left,right]).success);
  assert.equal(pictureBeatsSchema.safeParse([right,left]).success,false);
  assert.equal(pictureBeatsSchema.safeParse([left]).success,false);
  assert.equal(pictureBeatsSchema.safeParse([left,beat('turn',14,source.length)]).success,false);
  const board = {STORY:{shotBoundaryVersion:1,language:'en'}};
  const issue = structure.shotBoundaryFinding(board,{narration:[{tts:'Go. stop.'}]},0);
  assert.deepEqual(issue.suggestedSentences,['Go.','stop.']);
});

test('an old framing label remains readable until a focus edit or new generation', () => {
  const old={id:'s0001',type:'points',scene:1,shot:{depth:{mode:'shallow',focus:'민혁 미디엄'}}};
  const patch=shot=>applyPatch({SCENES:[old]},storyboardApplySchema.parse({path:'unused',draft:true,shotsById:[{id:old.id,shot}]}));
  assert.equal(structure.checkDepths([old])[0].level,'warn');
  assert.equal(patch({...old,summary:'Changed line.'}).win.SCENES[0].shot.depth.focus,old.shot.depth.focus);
  assert.throws(()=>patch({...old,shot:{depth:{mode:'shallow',focus:'hands close-up'}}}),/shot_depth_invalid/);
  assert.deepEqual(patch({...old,shot:{depth:{mode:'moderate',focus:'the offered palm'}}}).win.SCENES[0].shot.depth,
    {mode:'moderate',focus:'the offered palm'});
});

test('a shot-video board without the story-first marker still hears of a time jump with no cue', () => {
  const win={STORY:{shotVideoVersion:2},SCENES:[{id:'s0001',scene:1,type:'points',shot:{}},{id:'s0002',scene:2,type:'points',shot:{}}],
    STRUCTURE:{sequences:[{id:'q1',scenes:[1,2]}],scenes:[{no:1,place:'Home',time:'Evening'},{no:2,place:'Shop',time:'Years later'}]}};
  assert.match(structure.timeDigest(win)[0],/no timeCue for scene 2/);
  assert.deepEqual(structure.timeDigest({...win,STORY:{}}),[]);
});

test('composition supports far-edge positions, eye-line ownership, and intentional short-siding warnings', () => {
  const base = {
    mode: 'intentional', subject: 'c_mina', subjectKind: 'face',
    position: 'far-left', eyeHeight: 0.48, headroom: 'tight',
    lookRoom: 'none', movement: 'stationary', leadRoom: 'none',
    reason: 'Pin her against the left edge.'
  };
  assert.deepEqual(structure.validateComposition(base), []);
  assert.deepEqual(structure.validateComposition({ ...base, position: 'far-right' }), []);
  assert.equal(structure.compositionSide('far-left'), 'left');
  assert.equal(structure.compositionSide('far-right'), 'right');
  assert.equal(structure.compositionSide('center'), 'center');
  assert.equal(structure.ownsEyeLine(base), true);
  assert.equal(structure.ownsEyeLine({ ...base, mode: 'standard', eyeHeight: 0.33, headroom: 'natural', reason: undefined }), false);
  const text = structure.compositionText(base);
  assert.match(text, /at the far left edge of the frame/);
  assert.match(text, /framing intent: Pin her against the left edge\. Keep/);
  assert.doesNotMatch(text, /\.\./);
  assert.match(structure.compositionText({ ...base, position: 'far-right' }), /at the far right edge of the frame/);
  const shortSided = [{ id: 's0001', type: 'points', scene: 1, shot: { size: 'mcu', composition: base } }];
  assert.ok(!structure.checkCompositions(shortSided).some(f => f.what.includes('short-sided frame sets lookRoom none')));
  const sameEdge = [{ id: 's0001', type: 'points', scene: 1, shot: { size: 'mcu', composition: { ...base, lookRoom: 'left' } } }];
  assert.ok(structure.checkCompositions(sameEdge).some(f => f.level === 'warn' && f.what.includes('short-sided frame sets lookRoom none')));
});

import {dialogueBoard} from './workflow-fixture.mjs';
import {sceneTimingContext} from '../dist/timing-check.js';

test('two scenes may describe one event even when a detail or listener needs a second view',()=>{
  const board=dialogueBoard([['A'],['B']]);
  board.STORY.authoring='story-first';
  const [left,right]=board.SCENES, scene=board.STRUCTURE.scenes[0];
  board.STRUCTURE.scenes.push({...scene,no:2,time:'Immediately after',pictureBeats:scene.pictureBeats.slice(1)});
  board.STRUCTURE.sequences[0].scenes.push(2);
  scene.pictureBeats=scene.pictureBeats.slice(0,1);
  right.scene=2;
  right.boundaryBefore.kind='scene_start';
  const codes=()=>structure.sceneBoundaryFindings(board).map(f=>f.code);
  assert.deepEqual(codes(),['shot_merge_candidate']);
  right.shot.cutRole='insert';
  right.moments[0].requiresRead=true;
  assert.deepEqual(codes(),['scene_boundary_review']);
  right.shot.cutRole='reaction';
  right.moments[0].visible='Her eyes widen.';
  right.boundaryBefore.reason='His shoulder hides her face.';
  assert.deepEqual(codes(),['scene_boundary_review']);
  delete right.moments[0].requiresRead;
  assert.deepEqual(codes(),['shot_merge_candidate']);
  left.shot.cutRole='insert';
  left.boundaryBefore.reason='The date is too small to read.';
  assert.deepEqual(codes(),['scene_boundary_review']);
  delete left.shot.cutRole;
  const rows=board.SCENES.map(s=>({sceneNo:s.scene,shotIds:[s.id],maxSeconds:5}));
  assert.deepEqual(structure.continuityReviews(board,undefined,undefined,{rows}),[]);
});

test('a scoped scene review honors earlier reservations across single-shot scenes',()=>{
  const board=dialogueBoard([['A'],['B'],['C']]);
  board.STORY.authoring='story-first';
  const [base]=board.STRUCTURE.scenes;
  board.STRUCTURE.scenes=board.SCENES.map((card,i)=>{
    card.scene=i+1;
    card.boundaryBefore.kind='scene_start';
    return {...base,no:card.scene,pictureBeats:[base.pictureBeats[i]],speakers:card.visual.character};
  });
  board.STRUCTURE.sequences[0].scenes=[1,2,3];
  const rows=board.SCENES.map(c=>({sceneNo:c.scene,shotIds:[c.id],maxSeconds:14,joinVoice:{mode:'physical',limit:2}}));
  const scoped=no=>structure.continuityReviews(board,no,rows,{rows}).map(f=>f.where);
  assert.deepEqual(scoped(2),['scene 2']);
  assert.deepEqual(scoped(3),[]);
  assert.deepEqual(structure.sceneBoundaryFindings(board,rows,{rows}).map(f=>[f.code,f.where]),
    [['shot_merge_candidate','scene 2'],['scene_boundary_review','scene 3']]);
  rows[0].maxSeconds=5;
  assert.deepEqual(scoped(3),['scene 3']);

  for (const card of board.SCENES) card.duration=card.narration[0].spokenSeconds=7;
  const [a,b,c]=board.STRUCTURE.scenes;
  a.exitTransition={transition:'cut'};
  b.exitTransition={transition:'dissolve',transitionSeconds:0.5};
  c.exitTransition={transition:'end'};
  const check=()=>{
    const ctx=sceneTimingContext(board,'.');
    assert.deepEqual(ctx.rows.map(r=>r.maxSeconds),[345/24,345/24,345/24]);
    assert.equal(ctx.rows[1].joinMaxSeconds,333/24);
    const result=structure.sceneBoundaryFindings(board,ctx.rows,ctx);
    assert.deepEqual(result,structure.sceneBoundaryFindings(board,ctx.rows));
    return result.filter(f=>f.code==='shot_merge_candidate').map(f=>f.where);
  };
  assert.deepEqual(check(),[]);
  board.SCENES[1].duration=board.SCENES[1].narration[0].spokenSeconds=333/24-7;
  assert.deepEqual(check(),['scene 2']);
});
