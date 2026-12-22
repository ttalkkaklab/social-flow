import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { applyPatch, storyboardApplySchema } from '../dist/storyboard.js';
import { TOOLS } from '../dist/tools.js';
import structure from '../../skills/storyboard/references/structure-contract.js';

test('performed evidence can advance within a sustained mood and sustain overlapping audience questions', () => {
  const actions = ['A phone buzzes.', 'She uncovers a bare finger.', 'She stops the pen.'];
  const win = {STORY:{version:'story-v2'}, FORMAT:'shorts-9x16',
    STRUCTURE:{version:'structure-v1', sequences:[{id:'q1', title:'Letter', purpose:'Find its sender', scenes:[1], payoff:1, question:'누구나 본 편지를 숨긴 사람은 누구인가?'}],
      scenes:[{no:1, place:'Hall', time:'Day', event:actions[2], summary:actions.join(' '), turn:'Checks the hand', charge:{open:'-',close:'-'}}]},
    SCENES:actions.map(text => ({type:'points',scene:1,shot:{feel:'Anxious'},performance:[{kind:'action',text}]}))};
  const wording = structure.guidedCheck(win, {draft:true}).map(f => f.what).join('\n');
  assert.doesNotMatch(wording,/flat stretch|a nonevent|asks two things/);
});

test('a move in time needs a cue the viewer gets, and a compound slugline can continue', () => {
  const scene = (no, time, extra = {}) => ({no, place:'책방', time, event:'e', summary:'s', ...extra});
  const board = scenes => ({STORY:{version:'story-v2', authoring:'story-first'}, FORMAT:'shorts-9x16',
    STRUCTURE:{version:'structure-v1', sequences:[{id:'q1', title:'t', purpose:'p', scenes:scenes.map(row => row.no)}], scenes},
    SCENES:scenes.map(row => ({type:'points', scene:row.no, summary:'x'}))});
  const win = board([scene(1,'목요일 오후'), scene(2,'일주일 전 오후'), scene(3,'같은 자리 · 바로 이어서'), scene(4,'다음 날 오후', {timeCue:'She wears her school uniform and the display holds a second book.'})]);
  win.SCENES[3].transition = 'dissolve';
  win.SCENES[1].shot = {videoDesign:{action:'The same shelf a week earlier, in sun.'}};
  // Three movements, two covering ground, and six counted steps: 4.8 s of movement overfills 3 s and fits 6 s.
  // A camera phrase and adjectives that share a verb's spelling are not movement.
  Object.assign(win.SCENES[0], {duration:1, timeline:{action:'Close on the open front of her raincoat; a drop of rain at the tip of her hood.'}});
  Object.assign(win.SCENES[2], {duration:3, timeline:{action:'She squeezes his shoulder, walks the six steps to the door, looks back and goes out.'}});
  Object.assign(win.SCENES[3], {duration:6, timeline:{action:'She squeezes his shoulder, walks the six steps to the door, looks back and goes out.'}});
  assert.deepEqual(structure.timeMoves(win).map(move => [move.to, !!move.cue, move.transition]), [[2,false,'dip'],[4,true,'dissolve']]);
  assert.deepEqual(structure.sceneBoundaries(win).map(join => join.timeContinues), [false,true,false]);
  const named = structure.guidedCheck(win, {draft:true}).filter(f => /no timeCue/.test(f.what));
  assert.deepEqual(named.map(f => [f.level, f.where]), [['warn','scene 2']]);
  const [moves, words, crowded] = structure.timeDigest(win);
  assert.match(moves, /^time moves at 2 of 3 scene joins \(into scene 2 by dip, 4 by dissolve\) — no timeCue for scene 2:/);
  assert.match(words, /^shot sentences name time the picture cannot show: shot 2 "a week earlier"/);
  assert.match(crowded, /^shots whose action outruns their length: shot 3 about 4\.8 s of movement in 3 s —/);
  // A board the story tools did not start keeps its older layout checks and gets no cue report.
  assert.deepEqual(structure.timeDigest({...win, STORY:{version:'story-v2'}}), []);
});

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

test('composition, depth and eyeline MCP schemas are shared across every write route', () => {
  const p = TOOLS.find(t => t.name === 'storyboard_apply').inputSchema.properties;
  for (const s of [p.set.properties.shots.items, p.shots.items.properties.shot, p.insertShots.items.properties.shots.items]) {
    const fields = s.properties.shot.properties;
    assert.equal(fields.composition.additionalProperties, true);
    assert.equal(fields.depth.additionalProperties, true);
    assert.equal(fields.eyeline.properties.matchShot.minimum, 1);
  }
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


test('shared English staging words do not certify duplicated story information', () => {
  const win = { STORY: { version: 'story-v2' }, STRUCTURE: { version: 'structure-v1',
    sequences: [{ id: 'q1', scenes: [1], title: 'Night', purpose: 'Find a friend' }],
    scenes: [{ no: 1, place: 'Club', time: 'Night', event: 'A friend arrives', summary: 'A friend arrives' }] }, SCENES: [
    { id: 's0001', type: 'points', scene: 1, shot: { info: 'Jeong-eun faces the lens of her tripod camcorder, standing left of the nightclub entrance at night; the closed heavy door is visible behind her right shoulder.' } },
    { id: 's0002', type: 'points', scene: 1, shot: { info: 'Tight close-up of Kang Jin-su speaking seriously to a person outside frame, then glancing toward his friend outside frame. Only Jin-su face and shoulders are visible, warm lounge lights blurred behind him.' } },
  ] };
  const findings = structure.check(win, { draft: true });
  assert.ok(!findings.some(f => /shot.info.*(already|repeats|repeated|says)/.test(f.what)));
  win.SCENES[1].shot.info = win.SCENES[0].shot.info;
  assert.ok(structure.check(win, { draft: true }).some(f => /repeated shot.info text/.test(f.what)));
});

test('a medium shot can frame people or objects without a face requirement in either language', () => {
  const shot = (id, cast, layout) => ({ id, type: 'points', scene: 1, visual: { character: cast }, shot: { size: 'ms', space: { layout } } });
  const win = { STORY: { version: 'story-v2' }, STRUCTURE: { version: 'structure-v1',
    sequences: [{ id: 'q1', scenes: [1], title: 'Night', purpose: 'Find a friend' }],
    scenes: [{ no: 1, place: 'Club', time: 'Night', event: 'A friend arrives', summary: 'A friend arrives' }] },
    SCENES: [shot('s0001', ['mina'], 'Mina stands left of the door, waist up'), shot('s0002', [], 'two cups on a table by the window')] };
  const noPerson = structure.check(win, { draft: true }).filter(f => /layout has no person/.test(f.what)).map(f => f.where);
  assert.deepEqual(noPerson, []);
});

test('a shot with a structured opening view owes no composition record', () => {
  const shot = (camera) => ({ type: 'points', scene: 1, visual: { camera }, shot: { size: 'cu' } });
  assert.deepEqual([structure.compositionNeeded(shot({})), structure.compositionNeeded(shot({ view: { subject: 's', reason: 'r', crop: 'c', mode: 'front' } }))], [true, false]);
});

test('a scene sentence is matched by wording only against performance text in the same script', () => {
  const board = (event, out) => ({ STORY: { version: 'story-v2' }, STRUCTURE: { version: 'structure-v1',
    sequences: [{ id: 'q1', scenes: [1], title: 'Night', purpose: 'Find a friend' }],
    scenes: [{ no: 1, place: 'Club', time: 'Night', event, out, summary: 's' }] },
    SCENES: [{ id: 's0001', type: 'points', scene: 1, visual: { character: ['mina'], action: 'Mina opens the door.' },
      performance: [{ kind: 'action', character: 'mina', text: 'Mina opens the door.', durationSeconds: 2 }], shot: { size: 'ms', space: { layout: 'Mina at the door' } } }] });
  const flagged = (win) => structure.check(win, { draft: true }).filter(f => /has no matching layout|is absent from the last shot/.test(f.what)).length;
  assert.deepEqual([flagged(board('미나가 문을 연다', '미나가 문을 연다')), flagged(board('A storm floods the harbour', 'The roof caves in'))], [0, 2]);
});

test('coverage checks respect frame scale, participant arrangement, viewpoint and cut role independently', () => {
  const card = (shot, view) => ({type:'points', scene:1, shot, visual:{camera:view ? {view} : {}}});
  const checks = s => [structure.compositionNeeded(s), structure.depthNeeded(s), structure.eyelineNeeded(s)];
  for (const arrangement of ['two','three']) {
    assert.deepEqual(checks(card({size:'ms',arrangement})), checks(card({size:arrangement})));
    assert.deepEqual(checks(card({size:'ms',arrangement})), [true,false,false]);
  }
  assert.deepEqual(checks(card({size:'ms',cutRole:'reaction'})), checks(card({size:'reaction'})));
  assert.deepEqual(checks(card({size:'ms',cutRole:'insert'})), checks(card({size:'insert'})));
  assert.deepEqual(checks(card({size:'ms'}, {mode:'ots'})), [false,false,true]);
  const view = id => ({subjectId:id, subject:id, mode:'front', crop:'waist up', reason:'recognition'});
  const shots = [card({size:'ms'},view('mina')), card({size:'ms'},view('jun'))];
  const board = {STRUCTURE:{version:'structure-v1',scenes:[{no:1}],sequences:[{id:'q1',scenes:[1]}]},SCENES:shots};
  const cuts = () => structure.check(board, {draft:true}).filter(f => /adjacent picture cut/.test(f.what)).length;
  assert.equal(cuts(), 0);
  shots[1].visual.camera.view = view('mina');
  assert.equal(cuts(), 1);
  shots[1].shot.coverage = {action:'She turns the page.'};
  assert.equal(cuts(), 0);
});

test('location identity follows the physical set across angles, sheet aliases and archive revisions', () => {
  function board(place='Cafe', locationId='cafe') {
    return {STRUCTURE:{scenes:[{no:1,place,locationId}]},STORY:{scenePlaceVersion:1},SCENES:[
      {id:'s0001',type:'points',scene:1,place,shot:{location:{id:'station-set',manifest:'sets/station.json'}}}]};
  }
  const issues = value => structure.sceneGeography(value,1).findings.map(f => f.code);
  const value = board();
  assert.ok(issues(value).includes('scene_location_conflict'));
  value.SB_DOC = {locations:[{id:'cafe',name:'Cafe',manifest:'sets/station.json'}]};
  assert.deepEqual(issues(value),[]);
  value.SCENES[0].summary='INT. CAFE - DAY. She reads "EXT. STATION - NIGHT" aloud.';
  assert.deepEqual(issues(value),[]);
  value.SCENES[0].summary='INT. CAFE - DAY. Cut to: EXT. STATION - NIGHT.';
  assert.ok(issues(value).includes('scene_location_conflict'));
  value.SCENES = [];
  for (const place of ['From the café to the station','카페에서 역으로','카페와 승강장','Cafe and Station','Cafe/Station','Cafe → Station','Cafe to Station','Kitchen to Street']) {
    value.STRUCTURE.scenes[0].place=place;
    assert.ok(issues(value).includes('scene_location_conflict'),place);
  }
  for (const place of ['Arts and Crafts Studio','24/7 Diner','AC/DC Rehearsal Studio','Road to Hana']) {
    value.STRUCTURE.scenes[0].place=place;
    assert.deepEqual(issues(value),[],place);
  }
  delete value.STORY;
  value.SCENES=[{type:'points',scene:1},{type:'points',scene:1}];
  assert.deepEqual(issues(value),[]);
  value.SCENES[1].visual={locationId:'station'};
  assert.ok(issues(value).includes('scene_location_conflict'));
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

test('a mid-scene turn drives the shot labels and the outline tree, and preserves the production scene', () => {
  const win = {STRUCTURE:{sequences:[{id:'who',title:'Search',scenes:[1]}, {id:'why',title:'Answer',fromShot:'s0002',scenes:[2]}],
    scenes:[{no:1,place:'Pier',time:'Dawn'},{no:2,place:'Inn',time:'Day'}]}, SCENES:[1,1,2].map((scene,i) => ({id:'s000'+(i+1),type:'points',scene}))};
  structure.sync(win);
  assert.deepEqual(win.SCENES.map(c=>c.sequence),['Search','Answer','Answer']);
  const answer = structure.outline(win,'scenes').sequences[1];
  assert.deepEqual(answer.scenes.map(s=>[s.no,s.shots]),[[1,[2]],[2,[3]]]);
  assert.deepEqual(answer.productionScenes,[2]);
  win.SCENES[2].shot = {videoDesign:{before:'Match the door in shot 1.'}};
  assert.match(structure.replayReferences(win)[0].what,/currently s0001/);
  win.SCENES[2].shot.videoDesign.before = 'Match the door in shot 1 (s0001).';
  assert.deepEqual(structure.replayReferences(win),[]);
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

test('director review pairs the outgoing picture with the next sound and identifies inherited decisions', () => {
  const board = {STRUCTURE:{sequences:[{scenes:[4,2]}], scenes:[
    {no:4,exitTransition:{transition:'jcut',reason:'The bell reaches the listener first.'}},
    {no:2,parts:[{from:'c',entryTransition:{transition:'jcut',reason:'Hear a second bell.'}}]},
  ]}, SCENES:[
    {id:'a',scene:4,summary:'The listener turns.'},
    {id:'b',scene:2,summary:'The gate opens.'},
    {id:'c',scene:2,openingSound:{description:'A second bell rings.',atSeconds:0}},
  ]};
  const review = () => structure.sceneEditReview(board);
  const codes = () => structure.sceneEditFindings(review()).map(row=>row.code);
  assert.deepEqual(codes(),['jcut_audio_missing','scene_exit_unconfirmed']);
  const edit = review()[0];
  assert.deepEqual([edit.outgoing.shotId,edit.incoming.shotId,edit.nextScene,edit.timing.movingHandleSeconds],['a','b',2,.24]);
  board.SCENES[1].narration = [{id:'g1',speaker:'guard',tts:'Open it.'}];
  board.SCENES[1].timeline = {startFrame:48,dialogueCues:[{lineId:'g1',frame:60}]};
  assert.ok(codes().includes('jcut_audio_missing'));
  board.SCENES[1].timeline.dialogueCues[0].frame = 50;
  board.STRUCTURE.scenes[1].exitTransition = {transition:'dip'};
  assert.equal(review()[1].timing.insertedHoldSeconds,0);
  board.STRUCTURE.scenes[1].exitTransition.reason = 'Night falls.';
  assert.deepEqual(codes(),[]);
  const opening = board.SCENES[1], part = board.SCENES[2];
  delete opening.timeline;
  for (const incoming of [opening,part]) {
    delete incoming.sound;
    delete incoming.openingSound;
    incoming.narration = [{id:'g1',speaker:'guard',tts:'Open it.',acting:{leadInSeconds:1}}];
    const findings = () => structure.sceneEditFindings(review()).filter(f => f.code === 'jcut_audio_missing');
    assert.equal(findings().length,1);
    incoming.performance = [{kind:'action',text:'The guard searches his pocket.',durationSeconds:2},{kind:'dialogue',group:1,character:'guard'}];
    const endpoint = () => incoming === part ? review()[1].partJoins[0].incoming : review()[0].incoming;
    assert.equal(endpoint().dialogue[0].atSeconds,3);
    assert.equal(findings().length,1);
    delete incoming.performance[0].durationSeconds;
    assert.equal(endpoint().dialogue[0].atSeconds,null);
    for (const diegetic of ['Silence throughout.', 'No music.', '음악과 대사 없이 정적만 흐른다.',
      'After a second of silence, the bicycle bell rings.', 'Bell at 2 seconds.', 'A bell rings.']) {
      incoming.sound = {diegetic};
      assert.equal(findings().length,1);
    }
    incoming.openingSound = {description:'Rain hits the brass gate.', atSeconds:.30};
    assert.equal(findings().length,1);
    incoming.openingSound.atSeconds=.239999;
    assert.ok(codes().includes('jcut_lead_review'));
    incoming.openingSound.atSeconds=.05;
    assert.ok(!codes().includes('jcut_lead_review'));
    assert.equal(findings().length,0);
    incoming.edit = {in:2,out:3};
    assert.equal(findings().length,1);
    incoming.openingSound.atSeconds = 2.08;
    assert.equal(findings().length,0);
    delete incoming.edit;
    delete incoming.openingSound;
    incoming.sound = {effects:[{description:'A bell rings.',trigger:'Gate opens',atSeconds:.5}]};
    assert.equal(findings().length,1);
    incoming.sound.effects[0].atSeconds=.05;
    for (const delivery of [undefined,'auto','native','input','post']) {
      incoming.sound.effects[0].delivery = delivery;
      assert.equal(findings().length,1);
    }
    delete incoming.sound;
    delete incoming.performance;
    incoming.narration[0].acting.leadInSeconds=.08;
    assert.equal(findings().length,0);
  }
  board.STRUCTURE.scenes[1].exitTransition.continuity = '검은 화면을 1초 유지한다.';
  assert.deepEqual(codes(),['dip_timing_review']);
  delete board.STRUCTURE.scenes[0].exitTransition;
  board.SCENES[1].transition = 'cut';
  assert.equal(review()[0].source,'legacy_shot');
  delete board.SCENES[1].transition;
  assert.equal(review()[0].source,'inferred');
});

test('optical targets name a detail, including a shared band of action', () => {
  const band={mode:'moderate',planes:['offered palm','faltering smile'],planeIds:['palm','host'],reason:'Conceal the witness.'};
  for (const d of [band,{mode:'moderate',focus:'the hand at medium distance'},
    {mode:'shallow',focus:'both faces on one plane',reads:2},{mode:'shallow',focus:'the shot glass'},
    {mode:'shallow',focus:'marble bust'},{mode:'shallow',focus:'eyes open wide'},{mode:'moderate',focus:'이슬 맺힌 풀'},{mode:'shallow',focus:'석고 바스트'}])
    assert.deepEqual(structure.validateDepth(d),[]);
  assert.match(structure.depthText(band),/Moderate.*offered palm and faltering smile.*crisp/);
  assert.doesNotMatch(structure.depthText(band),/witness|out of focus/);
  for (const d of [{mode:'moderate'},{...band,focus:'hand'},{...band,planeIds:['palm']},
      {...band,planes:['Palm',' palm ']},{...band,planeIds:['a','a']},{...band,mode:'none'},
      {mode:'deep',planes:['투비와 이준 투 샷','Mina']},{mode:'deep',focus:'a hand'}]) {
    assert.ok(structure.validateDepth(d).length);
    assert.equal(structure.depthText(d),'');
  }
  for (const focus of ['민혁 미디엄','바스트 샷','이준을 따라가는 미디엄','바닥 낮은 시점','손과 설명서 클로즈업',
      '눈금 높이 고정 구도','CU','Mina medium shot','two-shot','Medium close-up','wide shot']) {
    const d={mode:'shallow',focus};
    assert.match(structure.validateDepth(d).join(),/framing/,focus);
    assert.equal(structure.depthText(d),'');
  }
  assert.equal(structure.depthText({mode:'none',reason:'Flat card'}),'');
  assert.deepEqual(structure.checkDepths([{scene:1,shot:{size:'cu'}},{scene:1,shot:{depth:band}}]),[]);
  const group = Array.from({length:4},(_,i)=>({scene:i+1,type:'points',shot:{size:'cu'}}));
  assert.deepEqual(structure.checkDepths(group),[]);
  for (const card of group.slice(0,3)) card.shot.depth=band;
  assert.deepEqual(structure.checkDepths(group).map(f=>[f.where,f.level]),[['storyboard','warn']]);
  for (const effect of ['rack-focus','focus-in']) {
    const shot={depth:band,render:{mode:'still_camera',camera:{effect}}};
    assert.match(structure.checkDepths([{shot}])[0].what,/blurs every plane/);
  }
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
