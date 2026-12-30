import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '../../skills/storyboard/references');
const { checkScenarioV2 } = require(path.join(root, 'scenario-v2.js'));
const meta = { version: 'scenario-v2', channel: 'test', topic: 'bowl', direction: 'D1' };
const pool = [{ id: 'father', source: 'identity.md' }, { id: 'child', source: 'identity.md' }];
function candidate() {
  return { kind: 'fiction', expression: 'mixed', engine: 'empathy', reveal: 'none',
    premise: 'A child notices a parent going hungry.', viewerExperience: 'Recognize care in a small action.',
    message: 'Care becomes mutual.', endingReason: 'The child reciprocates.', difference: 'Recognition through the empty pot.',
    cta: 'none', setups: [], cast: pool.map(c => ({ id: c.id, role: c.id, want: 'Protect the other', voice: 'Reserved', reason: 'The relationship changes' })),
    beats: ['훅', '전개 #1', '전개 #2', '전개 #3', '마무리', 'CTA'].map((item, i) => ({ item,
      expectation: 'The parent has eaten', change: 'The child notices', necessity: 'Build recognition',
      events: i === 5 ? [] : [{ kind: 'action', character: i % 2 ? 'child' : 'father', text: i % 2 ? 'The child passes a bowl.' : 'The father shares the rice.', basis: 'invented' }] })) };
}
const body = c => '```scenario-json\n' + JSON.stringify(c) + '\n```\n';
const run = (c, research) => checkScenarioV2(meta, body(c), research, { pool }).findings;
test('scenario prerequisites follow performed events, including an action simultaneous with speech', () => {
  const c = candidate();
  const proof = {kind:'dialogue', key:'private-words', character:'child', to:'father', group:1, text:'The blue stitch.', basis:'invented'};
  const choice = {kind:'action', key:'trust', requires:['private-words'], withGroup:1, character:'father', text:'He hands over the seal.', basis:'invented'};
  c.beats[0].events = [choice, proof];
  assert.deepEqual(run(c), []);
  delete choice.withGroup;
  assert.equal(run(c).filter(f => f.level === 'warn').length, 1);
  c.beats[0].events = [proof, choice];
  assert.deepEqual(run(c), []);
  choice.requires = ['absent'];
  assert.equal(run(c).filter(f => f.level === 'warn').length, 1);
  choice.requires = [proof.key];
  c.beats[1].events[0].key = proof.key;
  assert.ok(run(c).some(f => f.level === 'warn'));
});
test('payoffs use actual narrative beat positions and repeated performance survives renamed intent', () => {
  const c = candidate();
  c.beats.splice(5, 0, {...c.beats[1], item:'The reply'});
  c.setups = [{ open:1, pay:6, detail:'empty pot', reinterpretation:'there was no supper' }];
  assert.deepEqual(run(c), []);
  c.beats[2] = {...c.beats[1], item:'Another name', change:'A different author explanation'};
  assert.match(JSON.stringify(run(c)), /Beat 3 repeats the preceding observable events/);
  c.setups[0].pay = 7;
  assert.match(JSON.stringify(run(c)), /existing narrative beats/); // CTA
  c.beats.length = 4; c.setups[0].pay = 5;
  assert.match(JSON.stringify(run(c)), /existing narrative beats/);
});
test('blind scenario prefix excludes private cast, evidence and author questions', t => {
  const d=mkdtempSync(path.join(tmpdir(),'scenario-prefix-'));
  t.after(() => rmSync(d,{recursive:true,force:true}));
  const c=candidate(), f=path.join(d,'scenario.md');
  c.beats[0].events=[{kind:'dialogue',character:'secret-father',to:'secret-child',basis:'invented',text:'Wait.',audience:{speaker:'Muffled voice'}}];
  writeFileSync(f,body(c));
  const r=spawnSync(process.execPath,[path.join(root,'check-scenario.js'),f,'--text','--through=1'],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);
  assert.equal(r.stdout.trim(),'[beat-1/e1 · dialogue · Muffled voice] Wait.');
  const unfinished = structuredClone(c);
  unfinished.beats.splice(1,0,{events:[]});
  writeFileSync(f,body(unfinished));
  const partialRead = n => spawnSync(process.execPath,[path.join(root,'check-scenario.js'),f,'--text','--through='+n],{encoding:'utf8'});
  assert.equal(partialRead(1).stdout,r.stdout);
  assert.equal(partialRead(2).status,3);
  c.beats[0].events = [
    {kind:'action', withGroup:2, text:'The second lock clicks.', basis:'invented'},
    {kind:'dialogue',character:'father',to:'child',group:1,text:'Wait.',basis:'invented'},
    {kind:'dialogue',character:'child',to:'father',group:2,delivery:'off_screen',text:'It is open.',basis:'invented'},
  ];
  assert.deepEqual(run(c), []);
  writeFileSync(f, body(c));
  const read = n => spawnSync(process.execPath,[path.join(root,'check-scenario.js'),f,'--text','--through='+n],{encoding:'utf8'}).stdout;
  assert.doesNotMatch(read(1), /second lock|It is open/);
  assert.match(read(2), /second lock clicks[\s\S]*off_screen[\s\S]*It is open/);
  c.beats[0].events[0].withGroup=3;
  assert.match(JSON.stringify(run(c)), /withGroup must identify speech/);
  writeFileSync(f, body(c));
  const broken = spawnSync(process.execPath,[path.join(root,'check-scenario.js'),f,'--text','--through=1'],{encoding:'utf8'});
  assert.equal(broken.status,3); assert.equal(broken.stdout,'');
  c.beats[0].events = [{kind:'dialogue',character:'father',to:'child',delivery:'off_screen',text:'Open it.',basis:'invented'}];
  c.beats[1].events = [{...c.beats[0].events[0], delivery:'on_screen'}];
  assert.doesNotMatch(JSON.stringify(run(c)),/repeats the preceding observable/);
});
test('factual and adapted claims cannot bypass evidence; inventions stay explicitly marked', () => {
  const c = candidate(); c.kind = 'evidence';
  assert.match(JSON.stringify(run(c)), /invented events/);
  c.kind = 'fiction'; c.beats[0].events[0].basis = 'fact'; c.beats[0].events[0].claims = [1];
  assert.match(JSON.stringify(run(c)), /Verified/);
  const research = '## Verified\n| # | Claim | Source |\n|---|---|---|\n| 1 | Real event | official record |\n';
  assert.deepEqual(run(c, research), []);
  c.kind = 'adapted'; assert.match(JSON.stringify(run(c, research)), /adaptationBoundary/);
  c.adaptationBoundary = 'First event documented; the family and dialogue are invented.';
  assert.deepEqual(run(c, research), []);
});
test('unknown cast, missing events and unearned held reveals fail', () => {
  const c = candidate(); c.beats[0].events[0].character = 'stranger';
  assert.match(JSON.stringify(run(c)), /not cast/);
  c.beats[0].events = []; assert.match(JSON.stringify(run(c)), /observable/);
  c.reveal = 'held'; assert.match(JSON.stringify(run(c)), /planted/);
});
test('malformed events and speech in a visual candidate fail without throwing', () => {
  for (const expression of ['dialogue', 'narration']) {
    const malformed = candidate(); malformed.expression = expression; malformed.beats[0].events = [null];
    assert.match(JSON.stringify(run(malformed)), /events need kind and text/);
  }
  const c = candidate(); c.expression = 'visual';
  c.beats[0].events[0] = {kind:'dialogue',character:'father',to:'child',text:'Eat.',basis:'invented'};
  assert.match(JSON.stringify(run(c)), /must not contain speech/);
});
test('candidate CLI accepts one readable candidate despite creative metadata gaps but rejects unreadable input', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'scenario-guidance-'));
  try {
    mkdirSync(path.join(dir,'candidates')); writeFileSync(path.join(dir,'identity.md'),'# Character');
    writeFileSync(path.join(dir,'cast.json'),JSON.stringify({characters:pool}));
    const file=path.join(dir,'candidates/d1.md'), c=candidate();
    delete c.viewerExperience; delete c.message; c.beats.pop();
    writeFileSync(file,'---\nversion: scenario-v2\nchannel: test\ntopic: bowl\ndirection: D1\n---\n'+body(c));
    const cli=()=>spawnSync(process.execPath,[path.join(root,'check-scenario.js'),path.dirname(file),'--json'],{encoding:'utf8'});
    const result=cli(); assert.equal(result.status,0,result.stdout);
    assert.equal(JSON.parse(result.stdout).files.length,1);
    assert.ok(JSON.parse(result.stdout).warnings > 0);
    const authoring = () => spawnSync(process.execPath, [path.join(root,'check-scenario.js'), path.dirname(file), '--json','--authoring'], {encoding:'utf8'});
    assert.ok(JSON.parse(authoring().stdout).findings.some(f => f.code === 'hook_type_required' && f.level === 'bad'));
    c.primaryHookType = 'everyday_frustration';
    writeFileSync(file,'---\nversion: scenario-v2\nchannel: test\ntopic: bowl\ndirection: D1\n---\n'+body(c));
    assert.equal(authoring().status, 0);
    c.hookFactors = ['motion','motion'];
    writeFileSync(file,'---\nversion: scenario-v2\nchannel: test\ntopic: bowl\ndirection: D1\n---\n'+body(c));
    assert.ok(JSON.parse(authoring().stdout).findings.some(f => f.code === 'hook_factor_invalid' && f.level === 'bad'));
    c.hookFactors = ['motion'];
    c.primaryHookType = 'empathy';
    writeFileSync(file,'---\nversion: scenario-v2\nchannel: test\ntopic: bowl\ndirection: D1\n---\n'+body(c));
    assert.ok(JSON.parse(authoring().stdout).findings.some(f => f.code === 'hook_type_invalid' && f.level === 'bad'));
    writeFileSync(file,'---\nversion: scenario-v2\n---\n```scenario-json\n{broken\n```');
    assert.equal(cli().status,1);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('compare the complete scenario soundtrack across cuts and repeats, including unkeyed lines', () => {
  const {compareScenarioSpeech} = createRequire(import.meta.url)('../../skills/storyboard/references/scenario-speech.js');
  const event = (text, speaker='sam') => ({kind:'dialogue',text,character:speaker,delivery:'on_screen'});
  const card = (id,text,speaker='sam') => ({id, type:'points', narration:[{speaker,tts:text,delivery:'on_screen'}]});
  const beats = [{events:[event('Bring the letter.'), event('Here.', 'lee'), event('Here.', 'lee')]}];
  const board = {SCENES:[card('s0001','Bring the'),card('s0002','letter.'),card('s0003','Here. Here.','lee')]};
  const read = () => compareScenarioSpeech(beats,board);
  assert.equal(read().status,'matched');
  board.SCENES[2].narration[0].tts = 'Here.';
  assert.deepEqual(read().findings.map(f => [f.code,f.event]), [['missing_or_changed',3]]);
  board.SCENES[2].narration[0].tts = 'Here. Here.';
  board.SCENES.unshift(board.SCENES.pop());
  assert.ok(read().findings.some(f => f.code === 'out_of_order'));
  board.SCENES.push(board.SCENES.shift());
  board.SCENES[2].narration[0].speaker = 'sam';
  assert.equal(read().status,'different');
  board.SCENES[2].narration[0].speaker = 'lee';
  board.SCENES[2].narration[0].delivery = 'off_screen';
  assert.equal(read().status,'different');
  board.SCENES[2].narration[0].delivery = 'on_screen';
  board.SCENES.push({...card('s0004','Bring the letter.'),type:'outro'});
  assert.equal(read().status,'matched');
  beats.push({item:'CTA'});
  assert.equal(read().status,'matched');
  board.SCENES[0].narration[0].tts = 'later';
  assert.equal(read().status,'different');
  const japanese = {SCENES:[card('s0001','まだ'),card('s0002','間に合います。')]};
  assert.equal(compareScenarioSpeech([{events:[event('まだ間に合います。')]}], japanese).status, 'matched');
  const two = {...card('s0001','One'), narration:[card('', 'One').narration[0], card('', 'Two').narration[0]],
    performance:[{kind:'dialogue',group:2},{kind:'dialogue',group:1}]};
  assert.equal(compareScenarioSpeech([{events:[event('One'),event('Two')]}],{SCENES:[two]}).status,'different');
  const thought = {...event('Maybe.'),delivery:'voiceover',voiceoverKind:'inner_thought'};
  const legacy = {SB_DOC:{narratorCharacterId:'sam'},SCENES:[{id:'s0001',narration:[{tts:'Maybe.'}]}]};
  assert.equal(compareScenarioSpeech([{events:[thought]}],legacy).status,'different');
  legacy.SCENES[0].narration[0].voiceoverKind = 'inner_thought';
  assert.equal(compareScenarioSpeech([{events:[thought]}],legacy).status,'matched');
  assert.equal(compareScenarioSpeech([null], board),null);
});

test('explicit scenario pronunciation controls the audible line without relaxing the assigned voice',()=>{
  const {compareScenarioSpeech} = createRequire(import.meta.url)('../../skills/storyboard/references/scenario-speech.js');
  const event={kind:'dialogue',character:'guest',delivery:'off_screen',text:'H08.',tts:'H zero eight.'};
  const line={speaker:'guest',delivery:'off_screen',sub:'H08.',tts:'H zero eight.'};
  const read=()=>compareScenarioSpeech([{events:[event]}],{SCENES:[{id:'s0001',type:'points',narration:[line]}]});
  assert.equal(read().status,'matched');
  line.speaker='clerk';
  assert.equal(read().status,'different');
  line.speaker='guest';
  line.tts='H zero seven.';
  assert.equal(read().status,'different');
  delete event.tts;
  assert.equal(read().status,'different');
});

test('openDelivery pairs distinct writer notes, opposite board directions, blank tags and different-speaker lines', () => {
  const {openDelivery} = createRequire(import.meta.url)('../../skills/storyboard/references/scenario-speech.js');
  const beats = [{events:[
    {kind:'dialogue',key:'d1',character:'dad',delivery:'on_screen',text:'It is getting cold.',acting:{vocal:'Flat, holding back tears.',direction:'Quiet breath on the last word.'}},
    {kind:'dialogue',key:'d2',character:'mom',delivery:'on_screen',text:'It is getting cold.',acting:{vocal:'Warm.',direction:'Warm.'}},
    {kind:'dialogue',key:'d3',character:'dad',delivery:'on_screen',text:'Take this.',acting:{vocal:'Low.'}},
  ]}];
  const board = {
    SCENES:[
      {id:'s0001',type:'points',scene:1,narration:[{id:'l1',speaker:'dad',delivery:'on_screen',tts:'It is getting cold.',acting:{direction:'Sobbing loudly on every word.'}}]},
      {id:'s0002',type:'points',scene:1,narration:[{id:'l2',speaker:'mom',delivery:'on_screen',tts:'It is getting cold.',acting:{tags:[' ', '']}}]},
      {id:'s0003',type:'points',scene:1,narration:[{speaker:'dad',delivery:'on_screen',tts:'Take this.',acting:{vocal:'Low.',tags:['soft']}}]},
    ],
  };
  const result = openDelivery(beats, board);
  assert.equal(result.noted, 3);
  // Vocal detail and tags still appear in pairs, but neither supplies a direction.
  assert.deepEqual(result.open.map(issue=>issue.shot), ['s0002','s0003']);
  assert.equal(result.open[0].line, 'l2');
  assert.deepEqual(result.pairs[0], {
    beat:1, event:1, key:'d1', speaker:'dad',
    sourceNotes:['Flat, holding back tears.', 'Quiet breath on the last word.'],
    lines:[{shot:'s0001', line:'l1', boardDirection:'Sobbing loudly on every word.'}],
    repeated:false,
  });
  assert.deepEqual(result.pairs[1], {
    beat:1, event:2, key:'d2', speaker:'mom',
    sourceNotes:['Warm.'],
    lines:[{shot:'s0002', line:'l2', boardDirection:null}],
    repeated:false,
  });
  assert.deepEqual(result.pairs[2].lines, [{shot:'s0003', line:null, boardDirection:'Low. / [soft]'}]);
});

test('openDelivery exposes missing acting on split lines and preserves unmatched required notes in pairs', () => {
  const {openDelivery} = createRequire(import.meta.url)('../../skills/storyboard/references/scenario-speech.js');
  const beats = [{events:[
    {kind:'dialogue',key:'d1',character:'dad',delivery:'on_screen',text:'Wait here please.',acting:{direction:'Steady, hiding worry.'}},
    {kind:'dialogue',key:'d2',character:'dad',delivery:'on_screen',text:'Do not turn back.',acting:{vocal:'Barely audible.'}},
  ]}];
  const board = {
    SCENES:[
      {id:'s0001',type:'points',scene:1,narration:[{id:'l1',speaker:'dad',delivery:'on_screen',tts:'Wait here',acting:{direction:'Steady, hiding worry.'}}]},
      {id:'s0002',type:'points',scene:1,narration:[{id:'l2',speaker:'dad',delivery:'on_screen',tts:'please.'}]},
    ],
  };
  const result = openDelivery(beats, board);
  assert.equal(result.noted, 1);
  assert.deepEqual(result.open, [{shot:'s0002',line:'l2',key:'d1',speaker:'dad',note:'Steady, hiding worry.'}]);
  assert.deepEqual(result.pairs, [
    {
      beat:1, event:1, key:'d1', speaker:'dad',
      sourceNotes:['Steady, hiding worry.'],
      lines:[
        {shot:'s0001', line:'l1', boardDirection:'Steady, hiding worry.'},
        {shot:'s0002', line:'l2', boardDirection:null},
      ],
      repeated:false,
    },
    {
      beat:1, event:2, key:'d2', speaker:'dad',
      sourceNotes:['Barely audible.'],
      lines:[],
      repeated:false,
    },
  ]);
});

test('readScenarioContinuity forwards repeated delivery pairs end-to-end', () => {
  const {openDelivery} = createRequire(import.meta.url)('../../skills/storyboard/references/scenario-speech.js');
  const {readScenarioContinuity} = createRequire(import.meta.url)('../../skills/storyboard/references/scenario-continuity.js');
  const beats = [{events:[
    {kind:'dialogue',key:'d1',character:'dad',delivery:'on_screen',text:'Eat before you go.'},
    {kind:'dialogue',key:'d2',character:'dad',delivery:'on_screen',text:'Eat before you go.',acting:{vocal:'Warm, gentle.'}},
  ]}];
  const board = {
    SCENES:[
      {id:'s0001',type:'points',scene:1,narration:[{id:'l1',speaker:'dad',delivery:'on_screen',tts:'Eat before you go.'}]},
      {id:'s0002',type:'points',scene:1,narration:[{id:'l2',speaker:'dad',delivery:'on_screen',tts:'Eat before you go.',acting:{direction:'Warm, gentle.'}}]},
    ],
  };
  const expected = openDelivery(beats, board);
  assert.equal(expected.pairs.length, 1);
  assert.equal(expected.pairs[0].repeated, true);
  const dir = mkdtempSync(path.join(tmpdir(), 'sf-speech-pairs-'));
  try {
    const scenario = '---\nversion: scenario-v2\n---\n```scenario-json\n' + JSON.stringify({
      primaryHookType:'cause_mystery', cast:[],
      beats:[{item:'Scene 1', events:beats[0].events}],
    }) + '\n```\n';
    writeFileSync(path.join(dir, 'scenario.md'), scenario);
    const continuity = readScenarioContinuity(dir, board);
    assert.equal(continuity.delivery.noted, 1);
    assert.equal(continuity.delivery.open, 0);
    assert.deepEqual(continuity.delivery.pairs, expected.pairs);
  } finally { rmSync(dir, {recursive:true, force:true}); }
});
