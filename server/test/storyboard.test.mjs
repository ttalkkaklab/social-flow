import {offline, research} from './fixtures/asset-research.mjs';
/**
 * Storyboard tools — the sequence → scene → shot schemas, the in-memory patch, the file
 * round trip, and the check runner over check-scenes.js. No API is called; every board
 * lives in a temp directory.
 */

import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';

import { STRUCTURE_VERSION, applyPatch, applyStoryboard, savedFindings, checkScenario, checkComposition, compositionCheckSchema, checkStoryboard, contract, readBoard, readStoryboard, scenarioCheckSchema, serializeBoard, shotSchema, storyboardApplySchema, storyboardReadSchema, writeShotCharacters, writeShotDialogue, writeShotIcons, shotIconsSchema, writeShotPrompt, shotImageRequest, recordShotImage, storySceneSchema, storyShotSchema, writeStoryScenes, writeStorySequences, storySequenceSchema, writeStoryShots, storyMusicSchema, writeStoryMusic, writeStoryCliches } from '../dist/storyboard.js';
import * as storyboardImages from '../dist/storyboard.js';
import { withMomentGuides } from '../dist/shot-composition.js';
import { TOOLS } from '../dist/tools.js';
import { ROUTES } from '../dist/handlers.js';
import { readImageMetadata } from '../dist/image-media.js';
import editPlan from '../../skills/produce/references/edit-plan.js';
import sceneParts from '../../skills/storyboard/references/scene-parts.js';
import { setupProject, png, reviewedFixture, synopsisFixture, fictionRead } from './workflow-fixture.mjs';
import { manageProject } from '../dist/project.js';
import { manageWorkflow } from '../dist/production-workflow.js';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';

const dirs = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'sb-')); dirs.push(d); setupProject(d); return d; };
// storyboard/cast.json for these ids, each with identity.md and, unless voiceOnly, its face, front and back panels
// under <root>/assets/characters/<id>/.
const castFile = (dir, ids, { root = dir, voiceOnly = [] } = {}) => {
  const characters = ids.map((id) => {
    const sheet = join(root, 'assets/characters', id);
    mkdirSync(sheet, { recursive: true });
    writeFileSync(join(sheet, 'identity.md'), `# ${id}\n`);
    if (!voiceOnly.includes(id)) {
      for (const view of ['face', 'front', 'back']) writeFileSync(join(sheet, view + '.png'), png);
      writeFileSync(join(sheet, 'panels.json'), JSON.stringify({ panels: { face: { file: 'face.png' }, front: { file: 'front.png' }, back: { file: 'back.png' } } }));
    }
    return { id, source: relative(dir, join(sheet, 'identity.md')), ...(voiceOnly.includes(id) ? { voiceOnly: true } : {}) };
  });
  writeFileSync(join(dir, 'cast.json'), JSON.stringify({ characters }));
};
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

function finishStory(dir, primaryHookType = 'in_medias_res', hookFactors) {
  const episode = join(dir, '..');
  const plan = synopsisFixture({primaryHookType,hookFactors});
  writeFileSync(join(dir,'story-stages.json'),JSON.stringify(plan.option.storyStages));
  writeFileSync(join(dir,'synopsis.md'),plan.document);
  const scenario = {primaryHookType,hookFactors,synopsisRevision:plan.revision,synopsisBeatEvents:['fare','gift'],...plan.fiction};
  writeFileSync(join(dir, 'scenario.md'), '---\nversion: scenario-v2\ndirection: D1\n---\n```scenario-json\n' + JSON.stringify(scenario) + '\n```\n');
  const {storyRevision} = manageWorkflow({episode, action:'status'}).authoringStatus;
  manageWorkflow({episode, action:'complete', authoringStage:'story', expectedRevision:storyRevision,decisionRead:fictionRead(storyRevision)});
}

const scene = (no, extra = {}) => ({ no, place: '작업실', time: '낮', event: '한 사건이 벌어진다', charge: { open: '-', close: '+' }, turn: '모르던 것을 알게 된다', ...extra });
const structure = (scenes, sequences) => ({
  version: STRUCTURE_VERSION, scenes,
  sequences: sequences || [{ id: 'q1', title: '한 대목', purpose: '한 목적', scenes: scenes.map((s) => s.no) }],
});
const shot = (type, beat, no, extra = {}) => ({
  type, beat, duration: 6, scene: no, transition: 'jcut',
  shot: { feel: '궁금함', size: 'mcu', angle: 'eye', info: '새 정보 ' + Math.random().toString(36).slice(2, 6), infoType: 'other' },
  narration: [{ tts: '가', sub: '가' }], visual: {}, ...extra,
});
const board = () => [
  shot('cover', 'hook', 1, { hookType: 'curiosity', hookForm: 'gap', transition: undefined }),
  shot('points', 'drip', 1, { shot: { feel: '놀람', size: 'ls', angle: 'eye', info: '다른 정보', infoType: 'other' } }),
  shot('points', 'drip', 2),
  shot('points', 'cta', 2, { shot: { feel: '안심', size: 'ls', angle: 'eye', info: '마지막 정보', infoType: 'other', share: '하루 한 번이면 충분해요', shareType: 'line' } }),
];
const comprehension = { mode: 'informational', question: '무엇이 달라졌나요?', answer: '한 가지가 달라졌어요.', takeaway: '한 가지만 기억하면 돼요.', branches: [], terms: [] };

function timedShots({path,shots}) {
  writeStoryShots({path,shots:shots.map(({scene,place,summary})=>({scene,place,summary,feel:'Anticipation',info:summary}))});
  const cards=readBoard(path).win.SCENES;
  return writeStoryShots({path,shots:shots.map((shot,i)=>({...shot,id:cards[i].id}))});
}

it('an inserted shot comes back with its ID and the companion fields nobody supplied', () => {
  const dir=tmp(), timed=id=>({id,type:'points',scene:1,duration:5,visual:{character:[]}});
  const write=shots=>writeFileSync(join(dir,'scenes.js'),serializeBoard({STORY:{shotVideoVersion:2,assetInventoryVersion:1},STRUCTURE:structure([scene(1)]),SCENES:shots},[]));
  const insert=(shot={})=>applyStoryboard({path:dir,draft:true,dryRun:true,insertShots:[{after:1,shots:[{type:'points',scene:1,...shot}]}]})
    .findings.find(f=>f.code==='insert_companions');
  write([timed('s0001')]);
  const {level,where,what:line}=insert({shot:{size:'cu'}});
  assert.deepEqual([level,where],['warn','s0002']);
  for (const field of ['duration','shot.cameraWork','moments','visual.assetReview.basis','shotIds:["s0002"]']) assert.ok(line.includes(field),line);
  assert.ok(!insert({duration:4,moments:[{id:'a',visible:'A key turns.'}]}).what.includes('duration'));
  // A board without any directed shot is still being outlined.
  write([{id:'s0001',type:'points',scene:1}]);
  assert.equal(insert(),undefined);
});

it('guards staged picture roles and pins across a draft rewrite', () => {
  const dir=tmp(), id='s0001', start='start.png', end='end.png';
  const card={id,type:'points',scene:1,visual:{frames:{start,end},stagingPreview:{fingerprint:'old'}}};
  writeFileSync(join(dir,'scenes.js'),serializeBoard({STRUCTURE:structure([scene(1)]),SCENES:[card]},[]));
  const change=visual=>applyStoryboard({path:dir,draft:true,shotsById:[{id,shot:{...card,visual}}]});
  assert.throws(()=>change({...card.visual,stagedPictures:{start:{image:'invented'}}}),/staged_picture_required/);
  assert.throws(()=>change({frames:{start:end,end:start}}),/blender_previz_required/);
  assert.ok(change({frames:{start,end}}).written);
  assert.equal(readBoard(dir).win.SCENES[0].visual.requiresStaging,true);
  assert.throws(()=>change({frames:{start:'another.png'}}),/blender_previz_required/);
});

it('can move a staged scene boundary before the new camera is ready',()=>{
  const dir=tmp(), original=scene(1,{frames:{start:'prior.png',end:'landing.png'}});
  const shots=['s0001','s0002'].map(id=>({id,type:'points',scene:1,visual:{stagingPreview:{fingerprint:'prior'}}}));
  writeFileSync(join(dir,'scenes.js'),serializeBoard({STORY:{primaryHookType:'in_medias_res',hookContractVersion:1},STRUCTURE:structure([original]),SCENES:shots}));
  const write=frames=>applyStoryboard({path:dir,draft:true,set:{structure:structure([{...original,frames}]),shots:[shots[1],shots[0]]}});
  const moved=write(original.frames); assert.ok(moved.written,JSON.stringify(moved.findings));
  assert.deepEqual(readBoard(dir).win.SCENES.map(c=>c.id),['s0002','s0001']);
  assert.throws(()=>write({...original.frames,start:'replacement.png'}),/blender_previz_required/);
  const revised=applyStoryboard({path:dir,draft:true,set:{
    structure:structure([scene(1),{...original,no:2}]),
    shots:[{type:'points',scene:1},...shots.map(card=>({...card,scene:2}))],
  }});
  assert.ok(revised.written,JSON.stringify(revised.findings));
  assert.equal(readBoard(dir).win.STRUCTURE.scenes[1].frames.start,'prior.png');
});

describe('beat references through public shot edits', () => {
  it('keeps ranges attached to moved events and concurrent actions and flags a removed or ambiguous boundary', () => {
    const dir = tmp();
    const apply = patch => {
      const result = applyStoryboard(storyboardApplySchema.parse({path:dir, draft:true, ...patch}));
      assert.equal(result.written, true, JSON.stringify(result.findings));
      return result;
    };
    const read = () => readBoard(dir).win;
    const line = (id, tts) => ({id, speaker:'ada', tts});
    const dialogue = group => ({kind:'dialogue', character:'ada', group});
    const nod = withGroup => ({kind:'action', character:'ada', text:'She nods.', withGroup});
    const signal = {kind:'action', text:'The light goes out.'};
    const first = {id:'s0001', type:'points', scene:1, narration:[line('a','Hello.'),line('b','Bye.')],
      performance:[dialogue(1), nod(1), signal, dialogue(2), nod(2)]};
    const other = {id:'s0002', type:'points', scene:1, performance:[signal]};
    const notes = [{start:{shot:1,event:2}, end:{shotId:first.id,event:5}}, {shot:2}];
    apply({set:{structure:structure([scene(1)]), shots:[first,other]}, globals:{STORY:{primaryHookType:'in_medias_res',beats:notes}}});
    apply({insertShots:[{after:0, shots:[{type:'points',scene:1}]}]});
    assert.deepEqual(read().STORY.beats,[{start:{shot:2,event:2},end:{shotId:first.id,event:5}}, {shot:3}]);
    const [inserted, card, last] = read().SCENES;
    card.narration.reverse();
    card.performance = [{kind:'action',text:'A bell rings.'}, dialogue(2), signal, nod(2), nod(1), dialogue(1)];
    apply({set:{shots:[card, inserted, last]}, globals:{STORY:read().STORY}});
    assert.deepEqual(read().STORY.beats,[{start:{shot:1,event:4},end:{shotId:first.id,event:5}}, {shot:3}]);
    card.performance.splice(3, 1);
    card.performance.push(nod(1));
    const removed = apply({shotsById:[{id:card.id,shot:card}], removeShotIds:[last.id]});
    assert.equal(removed.written,true);
    assert.deepEqual(removed.findings.filter(f => f.code === 'edit_beat_reference').map(f => f.where),
      ['STORY.beats[0].start','STORY.beats[0].end','STORY.beats[1]']);
    assert.deepEqual(read().STORY.beats,[{start:{shot:1,event:0},end:{shotId:card.id,event:0}}, {shot:0}]);
    const explicit = [{start:{shotId:card.id,event:2},end:{shot:1,event:2}}];
    card.performance.unshift(signal);
    apply({shotsById:[{id:card.id,shot:card}], globals:{STORY:{...read().STORY, beats:explicit}}});
    assert.deepEqual(read().STORY.beats, explicit);
    const dropped = apply({removeShotIds:[card.id]});
    assert.equal(dropped.written,true);
    assert.deepEqual(read().STORY.beats,[{start:{shotId:card.id,event:2},end:{shotId:card.id,event:2}}]);
  });

  it('keeps quoted anchors and earlier review evidence on the original of two identical lines', () => {
    const dir = tmp(), admission = 'I signed the release.';
    const read = () => readBoard(dir).win;
    const apply = patch => {
      const result = applyStoryboard(storyboardApplySchema.parse({path:dir, draft:true, ...patch}));
      assert.equal(result.written, true, JSON.stringify(result.findings));
      return result;
    };
    const ref = (shot, event, quote) => ({shot,event,quote});
    const line = (speaker, id) => ({speaker, id, tts:admission});
    const says = (character, group) => ({kind:'dialogue', character, to:'audience', group});
    const action = (id, text) => ({id, scene:1, type:'points', duration:2, performance:[{kind:'action',text}]});
    const opening = ref(1,1,'The door opens.'), payoff = ref(2,1,admission), ending = ref(3,1,'The door closes.');
    const original = {id:'s0002',scene:1,type:'points',duration:2,narration:[line('guard','signature')],performance:[says('guard',1)]};
    const cards = [action('s0001',opening.quote), original, action('s0003',ending.quote)];
    const story = {primaryHookType:'in_medias_res', opening, payoff, ending,
      review:{hash:'the previous read', payoff:{reason:'The guard admitted it.', refs:[payoff]}}};
    apply({globals:{STORY:story}, set:{structure:structure([scene(1)]), shots:cards}});
    let guard = read().SCENES[1];
    guard.narration.unshift(line('guard','readback'));
    guard.performance = [says('guard',1), says('guard',2)];
    apply({shotsById:[{id:guard.id,shot:guard}]});
    const afterLines = read().STORY;
    assert.deepEqual(afterLines.payoff, ref(2,2,admission));
    assert.deepEqual(afterLines.review.payoff.refs,[afterLines.payoff]);
    apply({insertShots:[{after:0,shots:[action('s0004','A key turns.')] }], globals:{STORY:afterLines}});
    let board = read();
    assert.deepEqual([board.STORY.opening,board.STORY.payoff,board.STORY.ending], [
      ref(2,1,opening.quote),ref(3,2,admission),ref(4,1,ending.quote)]);
    assert.deepEqual(board.STORY.review.payoff.refs,[board.STORY.payoff]);
    assert.equal(board.STORY.review.hash,'the previous read');
    // Changing the earlier evidence to the readback in the same patch explicitly names the new ordinal.
    const explicit = ref(2,1,admission);
    const review = {...board.STORY.review,payoff:{reason:'The guard read it back.',refs:[explicit]}};
    apply({removeShotIds:['s0004'], globals:{STORY:{...board.STORY,payoff:explicit, review}}});
    board = read();
    assert.deepEqual(board.STORY.payoff,explicit);
    assert.deepEqual(board.STORY.review.payoff.refs,[explicit]);
    assert.deepEqual(board.STORY.ending,ending);
    guard = board.SCENES[1];
    guard.narration.shift();
    guard.performance = [says('guard',1)];
    const result = apply({shotsById:[{id:guard.id,shot:guard}],removeShotIds:['s0003']});
    assert.deepEqual(result.findings.filter(f => f.code === 'edit_story_reference').map(f => f.where),
      ['STORY.payoff','STORY.ending','STORY.review.payoff.refs[0]']);
    assert.deepEqual(read().STORY.payoff,ref(2,0,admission));
    assert.deepEqual(read().STORY.review.payoff.refs,[ref(2,0,admission)]);
    assert.deepEqual(read().STORY.ending,{event:1,quote:ending.quote,shotId:'s0003'});
  });

  it('keeps group-based evidence with legacy speech and its source transcript', () => {
    const dir = tmp(), read = () => readBoard(dir).win;
    const apply = patch => applyStoryboard({path:dir,draft:true,...patch});
    const speech = {type:'points',scene:1,id:'s0001',narration:[{id:'keeper',speaker:'guard',tts:'I did.'}]};
    const source = {type:'points',scene:1,id:'s0002',visual:{source:'recording',clip:'admission.wav'}};
    const live = {shot:2,source:'admission.wav',groups:[{speaker:'guard',text:'I did.',start:0,end:1}]};
    const payoff = {shot:1,group:1,quote:'I did.'}, ending = {shot:2,group:1,quote:'I did.'};
    assert.equal(apply({set:{structure:structure([scene(1)]),shots:[speech,source]},
      globals:{STORY:{primaryHookType:'in_medias_res',payoff,ending,transcripts:[live]}}}).written,true);
    const old = read(), spoken = old.SCENES[0];
    spoken.narration.unshift({id:'readback',speaker:'guard',tts:'I did.'});
    const edited = apply({set:{shots:[old.SCENES[1],spoken]},globals:{STORY:old.STORY}});
    assert.equal(edited.written,true,JSON.stringify(edited.findings));
    const after = read().STORY;
    assert.deepEqual(after.payoff,{...payoff,shot:2,group:2});
    assert.deepEqual(after.ending,{...ending,shot:1});
    assert.deepEqual(after.transcripts,[{...live,shot:1}]);
  });

  it('keeps legacy b-roll with its main shot through inserts and full reorders, and requires a new host after removal', () => {
    const dir = tmp(), read = () => readBoard(dir);
    const apply = patch => applyStoryboard(storyboardApplySchema.parse({path:dir,draft:true,...patch}));
    const main = id => ({id,scene:1,type:'points',duration:2,performance:[{kind:'action',text:'Main ' + id}]});
    const broll = (id,after) => ({...main(id),type:'broll',after});
    const ids = ['s0001','s0002','s0003','s0004','s0005','s0006'];
    const [one, host, three, cut, extra, secondCut] = ids;
    const hostOf = id => {
      const cards = read().win.SCENES;
      return cards[cards.find(card => card.id === id).after]?.id;
    };
    const cards = [main(one),main(host),main(three),broll(cut,1)];
    assert.equal(apply({set:{structure:structure([scene(1)]),shots:cards},globals:{STORY:{primaryHookType:'in_medias_res'}}}).written,true);
    assert.equal(apply({insertShots:[{after:0,shots:[main(extra)]},{after:4,shots:[broll(secondCut,0)]}]}).written,true);
    assert.equal(hostOf(cut),host);
    assert.equal(hostOf(secondCut),extra);
    const [newMain,first,owner,third,insert,otherInsert] = read().win.SCENES;
    assert.equal(apply({set:{shots:[third,newMain,first,insert,owner,otherInsert]}}).written,true);
    assert.equal(hostOf(cut),host);
    assert.equal(hostOf(secondCut),extra);
    const archive = read(), orphaned = apply({removeShotIds:[host]});
    assert.equal(orphaned.written,false);
    assert.ok(orphaned.findings.some(f => f.code === 'broll_host_missing' && f.where === cut));
    assert.equal(read().sha256,archive.sha256);
    // Editing the insert's summary does not choose it a new main shot.
    const summarised = apply({removeShotIds:[host],expectedSha256:archive.sha256,shotPatches:[{id:cut,patch:{summary:'A glove.'}}]});
    assert.ok(!summarised.written && summarised.findings.some(f => f.code === 'broll_host_missing'));
    const splice = archive.win.SCENES.find(card => card.id === cut);
    assert.equal(apply({removeShotIds:[host],shotsById:[{id:cut,shot:{...splice,after:0}}]}).written,true);
    assert.equal(hostOf(cut),three);
    assert.equal(apply({removeShotIds:[three,cut]}).written,true);
    assert.equal(hostOf(secondCut),extra);
    const remaining = read().win.SCENES;
    const spliceNo = remaining.findIndex(card => card.id === secondCut) + 1;
    const sameSlot = remaining[spliceNo - 1];
    const replacement = remaining[sameSlot.after + 1].id;
    const removeShots = [remaining.findIndex(card => card.id === extra) + 1];
    assert.equal(apply({removeShots}).written,false);
    assert.equal(apply({dryRun:true,removeShotIds:[extra],shotsById:[{id:secondCut,shot:sameSlot}]}).findings.some(f=>f.code==='broll_host_missing'),false);
    assert.equal(apply({removeShots,shots:[{no:spliceNo,shot:sameSlot}]}).written,true);
    assert.equal(hostOf(secondCut),replacement);
  });

  it('keeps a simultaneous action and its beat with the same line through the shot_dialogue MCP handler', async () => {
    const dir = tmp(), read = () => readBoard(dir).win;
    writeStorySequences({path:dir,primaryHookType:'in_medias_res',sequences:[{id:'q1',title:'The gate',purpose:'Identify the signer.'}]});
    writeStoryScenes({path:dir,scenes:[{sequence:'q1',no:1,place:'Gate',time:'Dusk',event:'The guard checks a signature.',summary:'The form changes hands.'}]});
    writeStoryShots({path:dir,shots:[{scene:1,place:'Gate', summary:'A guard signs the release.',feel:'Doubt',info:'The guard hesitates.'},{scene:1,place:'Gate', summary:'A witness waits.',feel:'Suspense',info:'Someone saw the signature.'}]});
    castFile(dir,['guard']);
    writeShotCharacters({path:dir,shots:['s0001','s0002'].map(id => ({id,characters:['guard']}))});
    // Archived multi-sentence boards still support group remapping during migration.
    const archive = read();
    delete archive.STORY.sceneCameraVersion;
    delete archive.STORY.shotBoundaryVersion;
    writeFileSync(join(dir,'scenes.js'),serializeBoard(archive));
    const line = (id, tts) => ({id,speaker:'guard',tts,acting:{direction:'Keep it clipped.'}});
    const probe = line('s0001-l1','Where is the form?'), admitted = line('s0001-l2','I signed the release.');
    writeShotDialogue({path:dir,shots:[{id:'s0001',lines:[probe,admitted]},{id:'s0002',lines:[line('a','Hold.'),line('b','Wait.')]}]});
    const before = read(), [first,second] = before.SCENES;
    const speech = group => ({kind:'dialogue',character:'guard',group,to:'self'});
    const lamp = {kind:'action',character:'guard',text:'The guard switches off the lamp.',withGroup:2};
    const same = {kind:'action',text:'The gate rattles.'};
    first.performance = [{...speech(1),audience:{speaker:'A clerk'}},{...speech(2),audience:{speaker:'The guard'}},lamp];
    second.performance = [same,speech(1),speech(2),same];
    const ref = (shot,event,quote) => ({shot,event,quote});
    const ending = ref(2,4,same.text), secondBeat = {start:{shot:2,event:1},end:{shot:2,event:4}};
    const story = {...before.STORY,payoff:ref(1,2,admitted.tts),ending,beats:[
      {start:{shot:1,event:3},end:{shot:1,event:3}},secondBeat]};
    assert.equal(applyStoryboard({path:dir,globals:{STORY:story},shotsById:[first,second].map(shot=>({id:shot.id,shot}))}).written,true);
    const edit = async lines => {
      const result = await ROUTES.shot_dialogue({path:dir,shots:[{id:first.id,lines}]});
      assert.ok(!result.isError, JSON.stringify(result.content));
      return read();
    };
    const opening = line(undefined,'Check the time.');
    let board = await edit([opening,{...probe,scenarioLine:'ask-for-form'},admitted]);
    assert.equal(board.SCENES[0].narration[1].scenarioLine,'ask-for-form');
    const inserted = board.SCENES[0].narration[0].id;
    assert.equal(inserted,'s0001-l3');
    assert.deepEqual(board.SCENES[0].performance.map(e=>e.group ?? e.withGroup),[1,2,3,3]);
    assert.equal(board.SCENES[0].performance[2].audience.speaker,'The guard');
    assert.deepEqual(board.STORY.payoff,ref(1,3,admitted.tts));
    assert.deepEqual(board.STORY.beats[0],{start:{shot:1,event:4},end:{shot:1,event:4}});
    assert.deepEqual(board.STORY.ending,ending);
    assert.deepEqual(board.STORY.beats[1],secondBeat);
    assert.deepEqual(board.SCENES[1].performance,second.performance);
    board = await edit([admitted,{...opening,id:inserted},probe]);
    assert.equal(board.SCENES[0].narration[2].scenarioLine,'ask-for-form');
    assert.deepEqual(board.STORY.payoff,ref(1,1,admitted.tts));
    assert.equal(board.SCENES[0].performance[3].withGroup,1);
    assert.deepEqual(board.SCENES[0].performance[0].audience,{speaker:'The guard'});
    assert.deepEqual(board.STORY.beats[0].start,{shot:1,event:4});
    board = await edit([{...opening,id:inserted},{...probe,scenarioLine:null}]);
    assert.ok(!('scenarioLine' in board.SCENES[0].narration[1]));
    assert.equal(board.SCENES[0].performance.at(-1).withGroup,0);
    assert.equal(board.STORY.beats[0].start.event,0);
    assert.equal(board.STORY.payoff.event,0);
    assert.deepEqual(board.STORY.ending,ending);
    // A replacement performance can explicitly bind the old action to the probe.
    const repaired = board.SCENES[0];
    repaired.performance.at(-1).withGroup = 2;
    assert.equal(applyStoryboard({path:dir,shotsById:[{id:repaired.id,shot:repaired}]}).written,true);
    board = await edit([probe,{...opening,id:inserted}]);
    assert.equal(board.SCENES[0].performance.at(-1).withGroup,1);
    const archived = board.SCENES[0];
    archived.narration = archived.narration.map(({id,delivery,...rest}) => rest);
    const legacyStory = {...board.STORY,payoff:ref(1,1,probe.tts),beats:[{start:{shot:1,event:3},end:{shot:1,event:3}},secondBeat]};
    assert.equal(applyStoryboard({path:dir,globals:{STORY:legacyStory},shotsById:[{id:archived.id,shot:archived}]}).written,true);
    board = await edit([opening,line(undefined,probe.tts)]);
    assert.ok(board.SCENES[0].narration.every(line => line.id));
    assert.deepEqual(board.STORY.payoff,ref(1,2,probe.tts));
    assert.equal(board.SCENES[0].performance.at(-1).withGroup,2);
    assert.deepEqual(board.STORY.beats[0].start,{shot:1,event:3});
    const revised = board.SCENES[0].narration.map(({id,speaker,tts})=>({id,speaker,tts}));
    const result = writeShotDialogue({path:dir,shots:[{id:first.id,lines:[{...revised[0],scenarioLine:'unknown-key'},revised[1]]}]});
    assert.ok(result.findings.some(row=>row.level==='warn' && row.what.includes('unknown-key')));
    assert.equal(read().SCENES[0].narration[0].scenarioLine,'unknown-key');
    board = await edit([{...revised[0],tts:'Look at the seal.'},revised[1]]);
    assert.ok(!('scenarioLine' in board.SCENES[0].narration[0]));
  });

  it('shot_dialogue requires direction before writing and returns the source note for repair', async () => {
    const dir = tmp();
    castFile(dir,['mina']);
    const card = {id:'s0001',type:'points',scene:1,visual:{character:['mina']},narration:[{id:'l1',speaker:'mina',tts:'Wait.',acting:{emotion:'resolve'}}]};
    writeFileSync(join(dir,'scenes.js'),serializeBoard({STRUCTURE:structure([scene(1)]),SCENES:[card],STORY:{primaryHookType:'in_medias_res',hookContractVersion:1}}));
    writeFileSync(join(dir,'scenario.md'),'---\nversion: scenario-v2\nchannel: c\ntopic: door\ndirection: D1\n---\n```scenario-json\n' + JSON.stringify({primaryHookType:'in_medias_res',cast:[],beats:[{item:'Door',events:[
      {kind:'dialogue',key:'d1',character:'mina',to:'self',text:'Wait.',basis:'invented',acting:{vocal:'낮게 다짐하듯'}}]}]}) + '\n```\n');
    const write = line => writeShotDialogue({path:dir,shots:[{id:'s0001',lines:[{id:'l1',speaker:'mina',tts:'Wait.',...line}]}]});
    const saved = () => readBoard(dir).win.SCENES[0].narration[0];
    const kept = finding => /kept its earlier acting/.test(finding.what);
    const before = readBoard(dir).sha256;
    const bare = write({});
    assert.equal(bare.written,false);
    assert.ok(bare.findings.some(f=>f.level==='bad' && f.code==='shot_acting_required' && f.where.includes('l1')));
    assert.deepEqual(bare.deliveryNotes.map(n => [n.shot,n.line,n.note]),[['s0001','l1','낮게 다짐하듯']]);
    assert.deepEqual(bare.delivery,{noted:1,open:1});
    assert.ok(!bare.findings.some(kept));
    // The handler returns text, so the note has to be in it.
    const shown = await ROUTES.shot_dialogue({path:dir,shots:[{id:'s0001',lines:[{id:'l1',speaker:'mina',tts:'Wait.'}]}]});
    assert.equal(shown.isError,true);
    assert.match(shown.content[0].text,/낮게 다짐하듯/);
    assert.equal(readBoard(dir).sha256,before);
    const acting = {direction:'Low, like a vow.'};
    const carried = write({acting});
    assert.equal(carried.deliveryNotes,undefined);
    assert.deepEqual(carried.delivery,{noted:1,open:0});
    assert.ok(!write({}).findings.some(kept));
    // The stored line names no listener, so the first one sent is not a change either.
    assert.ok(!write({to:'self'}).findings.some(kept));
    assert.deepEqual(saved().acting,acting);
    assert.ok(write({tts:'Stop.'}).findings.some(f => f.level === 'warn' && kept(f)));
    const revision = readBoard(dir).sha256;
    for (const invalid of [null,{}, {vocal:'Whisper.'}, {tags:['breathy']}, {direction:'   '}, {direction:'낮게'}, {direction:'TBD'}, {direction:'for 2 seconds'}, {direction:'Stop.'}]) {
      assert.equal(write({tts:'Stop.',acting:invalid}).written,false);
    }
    assert.equal(readBoard(dir).sha256,revision);
    assert.equal(writeShotDialogue({path:dir,shots:[{id:card.id,lines:[]}]}).written,true);
    assert.equal(saved(),undefined);
  });

  it('clears previous public roles and addressees when shot_dialogue changes the performer or delivery', async () => {
    const dir = tmp(), quote = 'I signed the release.';
    castFile(dir,['claimant','clerk']);
    const caller = {id:'admission',speaker:'claimant',delivery:'off_screen',tts:quote,acting:{direction:'Barely audible.'}};
    const reply = {id:'reply',speaker:'clerk',delivery:'on_screen',tts:'I heard you.',acting:{direction:'Flat and slow.'}};
    const card = {id:'s0001',type:'points',scene:1,visual:{character:['clerk']},narration:[caller,reply],performance:[
      {kind:'dialogue',group:1,character:'claimant',to:'clerk',audience:{speaker:'Voice on the intercom',listener:'The clerk'}},
      {kind:'dialogue',group:2,character:'clerk',to:'claimant',audience:{speaker:'The clerk',listener:'Voice on the intercom'}},
    ]};
    // Repair a historical two-speaker card in one edit.
    writeFileSync(join(dir,'scenes.js'),serializeBoard({STRUCTURE:structure([scene(1)]),SCENES:[card],STORY:{primaryHookType:'in_medias_res',hookContractVersion:1}}));
    const edit = async lines => {
      const result = await ROUTES.shot_dialogue({path:dir,shots:[{id:card.id,lines}]});
      assert.ok(!result.isError,JSON.stringify(result.content));
      assert.match(JSON.stringify(result.content),/edit_speech_roles/);
      return readBoard(dir).win;
    };
    const recast = {...caller,speaker:'clerk',delivery:'on_screen'};
    let board = await edit([recast,reply]);
    assert.deepEqual(board.SCENES[0].performance[0],{kind:'dialogue',group:1,character:'clerk',to:'unidentified'});
    assert.deepEqual(board.SCENES[0].performance[1],card.performance[1]);
    const {storyPerformance} = createRequire(import.meta.url)('../../skills/storyboard/references/story-performance.js');
    const publicRows = storyPerformance(board,{audienceOnly:true});
    assert.equal(publicRows[0].quote,quote);
    assert.equal(publicRows[0].character,undefined);
    assert.equal(publicRows[0].to,undefined);
    assert.equal(publicRows[1].character,'The clerk');
    board = await edit([recast,{...reply,delivery:'voiceover',voiceoverKind:'inner_thought'}]);
    assert.deepEqual(board.SCENES[0].performance[1],{kind:'narration',group:2,character:'clerk'});
  });
});

describe('applyPatch', () => {
  it('patches only the incoming effect, clears stale duration and preserves source objects', () => {
    const shots = board().map(shot => ({...shot, scene:1}));
    shots[2].edit = { transitionSeconds: .4, in: .2, post: .12, continuity: 'Same subject' };
    const win = { STRUCTURE: structure([scene(1)]), SCENES: shots };
    const patch = storyboardApplySchema.parse({ path: 'x', transitions: [{ no: 3, transition: 'dip', reason: 'Night begins' }] });
    const r = applyPatch(win, patch);
    assert.equal(r.findings.filter(f => f.level === 'bad').length, 0);
    assert.equal(r.win.SCENES[2].transition, 'dip');
    assert.deepEqual(r.win.SCENES[2].edit, { in: .2, post: .12, continuity: 'Same subject', reason: 'Night begins' });
    assert.deepEqual(r.win.SCENES[2].visual, shots[2].visual);
    assert.deepEqual(r.win.SCENES[2].narration, shots[2].narration);
    assert.equal(shots[2].transition, 'jcut');
    assert.equal(shots[2].edit.transitionSeconds, .4);
    const compiled = editPlan.compile(r.win.SCENES, r.win.SCENES.map((_, i) => `${i}\tvoice.wav\t0\tnone`).join('\n'));
    assert.equal(compiled.plan[1].exit, 'black');
    assert.equal(compiled.plan[2].enter, 'black');
    assert.equal(compiled.plan[2].join, 0);

  });
  it('refuses moving joins across reused, inserted and sync footage before saving', () => {
    const parse = transition => storyboardApplySchema.parse({ path: 'x', transitions: [{ no: 3, transition, reason: 'Scene changes' }] });
    for (const fixture of ['reuse', 'broll', 'syncBefore', 'syncAfter']) {
      const shots = board().map(s => ({ ...s, scene:1, transition: 'cut' }));
      if (fixture === 'reuse') shots[1].visual = { reuse: { clip: 'old.mp4' } };
      if (fixture === 'broll') shots[1].type = 'broll';
      if (fixture === 'syncBefore') shots[1].visual = { sync: true };
      if (fixture === 'syncAfter') shots[2].visual = { sync: true };
      const win = { STRUCTURE: structure([scene(1)]), SCENES: shots };
      assert.throws(() => applyPatch(win, parse('dissolve')), /carry|handles/, fixture);
      assert.equal(shots[2].transition, 'cut', 'a rejected patch leaves the source intact');
      if (fixture !== 'broll') {
        const result = applyPatch(win, parse('dip'));
        assert.equal(result.win.SCENES[2].transition, 'dip');
        const plan = editPlan.preview(result.win.SCENES);
        assert.equal(plan[1].exit, 'black');
        assert.equal(plan[2].enter, 'black');
      }
    }
  });
  it('routes edits on structured scenes to the scene and model cues to the incoming shot', () => {
    const cards = board().map((s, i) => ({...s, id:'s000'+(i+1)}));
    const win = {STRUCTURE:structure([scene(1,{videoDirection:{}, exitTransition:{transition:'dip',reason:'Night'}}),scene(2)]), SCENES:cards};
    const patch = changes => applyPatch(win, storyboardApplySchema.parse({path:'x', ...changes}));
    const entry = {no:1, exitTransition:{transition:'cut'}};
    const result = patch({sceneExits:[entry]});
    assert.deepEqual(result.win.STRUCTURE.scenes[0], {...win.STRUCTURE.scenes[0], exitTransition:entry.exitTransition});
    assert.deepEqual(result.win.SCENES.map(s => s.transition), cards.map(s => s.transition));
    assert.equal(win.STRUCTURE.scenes[0].exitTransition.transition,'dip');
    assert.throws(() => patch({sceneExits:[entry,{...entry,no:99}]}), /no surviving scene/);
    const edit = no => patch({transitions:[{no,transition:'cut'}]});
    assert.throws(() => edit(2), /transitionCue/);
    assert.throws(() => edit(3), /exitTransition/);
    const extra = {...cards[1], id:'s0099', transition:'dissolve'};
    assert.throws(() => patch({insertShots:[{afterId:cards[0].id, shots:[extra]}]}), /transitionCue/);
    const cue = 'Cut on the second strike.';
    cards[1].transitionCue = cue;
    const moved = patch({removeShotIds:[cards[0].id]});
    assert.equal(moved.win.SCENES[0].transitionCue, undefined);
    assert.equal(cards[1].transitionCue, cue);
    win.STRUCTURE.scenes[0].parts = [{from:'s0002'}];
    assert.throws(() => edit(2), /entryTransition/);
  });

  it('backfills a legacy board once from its current shot count', () => {
    const legacy = { STRUCTURE: structure([scene(1), scene(2)]), SCENES: board() };
    const r = applyPatch(legacy, storyboardApplySchema.parse({ path: 'x', globals: { FORMAT: 'shorts-9x16' } }));
    assert.deepEqual(r.win.SCENES.map((s) => s.id), ['s0005', 's0006', 's0007', 's0008']);
    assert.equal(r.win.STRUCTURE.nextShotId, 9);
    const again = applyPatch(r.win, storyboardApplySchema.parse({ path: 'x', globals: { FORMAT: 'shorts-9x16' } }));
    assert.deepEqual(again.win.SCENES.map((s) => s.id), ['s0005', 's0006', 's0007', 's0008']);
    assert.equal(again.win.STRUCTURE.nextShotId, 9);
  });
  it('positional upsert without id inherits the id at that position', () => {
    const base = applyPatch({}, storyboardApplySchema.parse({ path: 'x', set: { structure: structure([scene(1), scene(2)]), shots: board() } })).win;
    const changed = applyPatch(base, storyboardApplySchema.parse({ path: 'x', shots: [{ no: 2, shot: board()[1] }] }));
    assert.equal(changed.win.SCENES[1].id, 's0002');
    assert.equal(changed.win.STRUCTURE.nextShotId, 5);
  });
  it('shotsById replaces a shot by its id and keeps the id; an unknown id or a renamed id writes nothing (R7)', () => {
    const base = applyPatch({}, storyboardApplySchema.parse({ path: 'x', set: { structure: structure([scene(1), scene(2)]), shots: board() } })).win;
    const edited = applyPatch(base, storyboardApplySchema.parse({ path: 'x', shotsById: [{ id: 's0002', shot: { ...board()[1], title: 'edited by id' } }] }));
    assert.deepEqual(edited.win.SCENES.map((s) => s.id), ['s0001', 's0002', 's0003', 's0004']);
    assert.equal(edited.win.SCENES[1].title, 'edited by id');
    assert.equal(edited.win.STRUCTURE.nextShotId, 5, 'no id was spent');
    assert.throws(() => applyPatch(base, storyboardApplySchema.parse({ path: 'x', shotsById: [{ id: 's0099', shot: board()[1] }] })), /no shot with id s0099/);
    assert.throws(() => applyPatch(base, storyboardApplySchema.parse({ path: 'x', shotsById: [{ id: 's0002', shot: { ...board()[1], id: 's0003' } }] })), /not renamed through an upsert/);
    assert.throws(() => storyboardApplySchema.parse({ path: 'x', shotsById: [{ id: 'shot-2', shot: board()[1] }] }));
  });
  it('afterId inserts after that shot and removeShotIds drops by id — positions may shift, ids do not (R7)', () => {
    const base = applyPatch({}, storyboardApplySchema.parse({ path: 'x', set: { structure: structure([scene(1), scene(2)]), shots: board() } })).win;
    const r = applyPatch(base, storyboardApplySchema.parse({ path: 'x', removeShotIds: ['s0001'], insertShots: [{ afterId: 's0003', shots: [board()[0]] }] }));
    assert.deepEqual(r.win.SCENES.map((s) => s.id), ['s0002', 's0003', 's0005', 's0004']);
    assert.throws(() => applyPatch(base, storyboardApplySchema.parse({ path: 'x', removeShotIds: ['s0042'] })), /removeShotIds: no shot with id s0042/);
    assert.throws(() => applyPatch(base, storyboardApplySchema.parse({ path: 'x', insertShots: [{ afterId: 's0042', shots: [board()[0]] }] })), /insertShots.afterId: no shot with id s0042/);
    // an insert entry names exactly one anchor
    assert.throws(() => storyboardApplySchema.parse({ path: 'x', insertShots: [{ after: 1, afterId: 's0001', shots: [board()[0]] }] }), /exactly one of after/);
    assert.throws(() => storyboardApplySchema.parse({ path: 'x', insertShots: [{ shots: [board()[0]] }] }), /exactly one of after/);
  });
  it('a patch addresses shots by position or by id, never both (R7)', () => {
    const base = applyPatch({}, storyboardApplySchema.parse({ path: 'x', set: { structure: structure([scene(1), scene(2)]), shots: board() } })).win;
    assert.throws(() => applyPatch(base, storyboardApplySchema.parse({ path: 'x', shots: [{ no: 1, shot: board()[0] }], removeShotIds: ['s0002'] })), /not both/);
    assert.throws(() => applyPatch(base, storyboardApplySchema.parse({ path: 'x', removeShots: [1], insertShots: [{ afterId: 's0002', shots: [board()[0]] }] })), /not both/);
    const ok = applyPatch(base, storyboardApplySchema.parse({ path: 'x', shotsById: [{ id: 's0001', shot: board()[0] }], transitions: undefined }));
    assert.equal(ok.win.SCENES[0].id, 's0001');
  });
  it('refuses a sentence the write splits or adds and reports one already on the board', () => {
    const source = '좋네. 내일 신전에 같이 가서 확인해 보세.', part = '내일 신전에 같이 가서';
    const win = applyPatch({}, storyboardApplySchema.parse({ path: 'x', set: { structure: structure([scene(1), scene(2)]), shots: board() } })).win;
    win.STORY = {...win.STORY, shotBoundaryVersion:1, language:'ko'};
    win.STRUCTURE.scenes[0].pictureBeats = ['좋네.', part, '확인해 보세.'].map((text,i) => ({key:'b' + i, summary:'왕이 말한다', opening:'The king speaks.',
      sourceSpeech:{sentenceId:'go', source, text, start:source.indexOf(text), end:source.indexOf(text) + text.length}}));
    const bind = win => applyPatch(win, storyboardApplySchema.parse({ path: 'x', shotsById: [{ id: 's0001', shot: {...win.SCENES[0], pictureBeat:'b1'} }] }));
    const level = result => result.findings.find(f => f.code === 'shot_sentence_split')?.level;
    const introduced = bind(win);
    assert.equal(level(introduced), 'bad');
    assert.equal(level(bind(introduced.win)), 'warn');
    const twice = win => applyPatch(win, storyboardApplySchema.parse({ path: 'x', shotsById: [{ id: 's0003', shot: {...win.SCENES[2], narration:[{tts:'좋네. 가 보세.'}]} }] }));
    const twoSentences = result => result.findings.find(f => f.code === 'shot_multiple_sentences')?.level;
    const added = twice(win);
    assert.equal(twoSentences(added), 'bad');
    assert.equal(twoSentences(twice(added.win)), 'warn');
  });
  it('excuses a line that already strays from its source only as it was written', () => {
    const states = ['The king waits.', 'He raises a hand.', 'The door opens.'];
    const shot = withMomentGuides({ id: 's0001', scene: 1, type: 'points', duration: 4, narration: [{ id: 's0001-l1', speaker: 'king', tts: 'Open the dor.' }],
      shot: { videoDesign: { before: states[0], action: states[1], after: states[2] } }, visual: {}, boundaryBefore: { kind: 'scene_start', reason: 'Meet the king.' },
      moments: states.map((visible, i) => ({ id: 'm' + i, beatKey: 'door', visible, pictureNeed: i ? 'none' : 'opening' })) });
    const text = 'Open the door.';
    const win = { STORY: { shotVideoVersion: 2, language: 'en' }, SCENES: [shot], STRUCTURE: { sequences: [{ id: 'q1', title: 'Door', purpose: 'Enter.', scenes: [1] }], scenes: [{ no: 1, place: 'Hall', time: 'night', render: { mode: 'generated_video' },
      pictureBeats: [{ key: 'door', opening: states[0], summary: 'The door opens.', sourceSpeech: { sentenceId: 'go', speaker: 'king', source: text, text, start: 0, end: text.length } }] }] } };
    const prior = savedFindings(win, { path: 'x', draft: true });
    const say = tts => applyPatch(win, { path: 'x', draft: true, shotsById: [{ id: 's0001', shot: { ...shot, summary: 'A plea.', narration: [{ ...shot.narration[0], tts }] } }] }, { prior })
      .findings.find(f => f.code === 'shot_source_speech_changed')?.level;
    assert.deepEqual(['Open the dor.', 'Burn everything.', text].map(say), ['warn', 'bad', undefined]);
    // A clue already cut short may be edited, not cut shorter.
    const clue = structuredClone(win);
    clue.SCENES[0].narration = [];
    clue.STRUCTURE.scenes[0].pictureBeats[0].sourceSpeech = undefined;
    Object.assign(clue.SCENES[0].moments[2], { requiresRead: true, readWindow: { start: 3, end: 5 } });
    const short = savedFindings(clue, { path: 'x', draft: true });
    const last = duration => applyPatch(clue, { path: 'x', draft: true, shotsById: [{ id: 's0001', shot: { ...clue.SCENES[0], duration } }] }, { prior: short })
      .findings.find(f => f.code === 'moment_read_duration')?.level;
    assert.deepEqual([4, 1, 5].map(last), ['warn', 'bad', undefined]);
  });
  it('assigns ids to inserts and never reuses a deleted number', () => {
    const base = applyPatch({}, storyboardApplySchema.parse({ path: 'x', set: { structure: structure([scene(1), scene(2)]), shots: board() } })).win;
    const inserted = applyPatch(base, storyboardApplySchema.parse({ path: 'x', insertShots: [{ after: 0, shots: [board()[0]] }] }));
    assert.equal(inserted.win.SCENES[0].id, 's0005');
    const removed = applyPatch(inserted.win, storyboardApplySchema.parse({ path: 'x', removeShots: [1] }));
    const insertedAgain = applyPatch(removed.win, storyboardApplySchema.parse({ path: 'x', insertShots: [{ after: 0, shots: [board()[0]] }] }));
    assert.equal(insertedAgain.win.SCENES[0].id, 's0006');
    assert.equal(insertedAgain.win.STRUCTURE.nextShotId, 7);
  });
  it('preserves duplicate ids and reports one finding for the repeated shot', () => {
    const shots = board().map((s, i) => ({ ...s, id: `s${String(i + 1).padStart(4, '0')}` }));
    shots[2].id = 's0002';
    const r = applyPatch({}, storyboardApplySchema.parse({ path: 'x', set: { structure: structure([scene(1), scene(2)]), shots } }));
    const duplicates = r.findings.filter((f) => /duplicate s0002/.test(f.what));
    assert.equal(duplicates.length, 1);
    assert.equal(r.win.SCENES[2].id, 's0002');
  });
  it('upserts by key and removes by key', () => {
    const base = applyPatch({}, storyboardApplySchema.parse({ path: 'x', set: { structure: structure([scene(1), scene(2)]), shots: board() } })).win;
    const r = applyPatch(base, storyboardApplySchema.parse({
      path: 'x',
      scenes: [scene(2, { place: '옥상', time: '새벽' })],
      sequences: [{ id: 'q1', title: '앞', purpose: 'p', scenes: [1] }, { id: 'q2', title: '뒤', purpose: 'p2', question: '왜?', payoff: 2, scenes: [2] }],
    }));
    assert.deepEqual(r.findings.filter((f) => f.level === 'bad'), []);
    assert.equal(r.win.STRUCTURE.sequences.length, 2);
    assert.equal(r.win.SCENES[3].sceneSlug, '옥상 / 새벽');
    assert.equal(r.win.SCENES[3].sequence, '뒤');
    const gone = applyPatch(r.win, storyboardApplySchema.parse({ path: 'x', removeScenes: [2], removeSequences: ['q2'], removeShots: [3, 4] }));
    assert.equal(gone.win.SCENES.length, 2);
    assert.deepEqual(gone.win.STRUCTURE.scenes.map((s) => s.no), [1]);
    assert.deepEqual(gone.findings.filter((f) => f.level === 'bad'), []);
  });
  it('globals set the other window blocks but never SCENES or STRUCTURE', () => {
    const base = applyPatch({}, storyboardApplySchema.parse({ path: 'x', set: { structure: structure([scene(1), scene(2)]), shots: board() } })).win;
    const r = applyPatch(base, storyboardApplySchema.parse({ path: 'x', globals: { FORMAT: 'shorts-9x16', COMPREHENSION: comprehension } }));
    assert.equal(r.win.FORMAT, 'shorts-9x16');
    assert.throws(() => applyPatch(base, storyboardApplySchema.parse({ path: 'x', globals: { SCENES: [] } })), /dedicated fields/);
  });
});

it('writes one shot opening and keeps an archived result available on unrelated edits', () => {
  const opening = {triggers:['opening'],picture:'She holds the cup.'};
  const result = {triggers:['result'],picture:'Her hand is empty.'};
  const cards = board();
  cards[0] = {...cards[0],visual:{...cards[0].visual,guideFrames:[opening,result]}};
  const structurePlan = structure([scene(1),scene(2)]);
  const create = () => applyPatch({},storyboardApplySchema.parse({path:'x',set:{structure:structurePlan,shots:cards}}));
  assert.throws(create,/shot_opening_image/);
  cards[0].visual.guideFrames = [opening];
  const saved = create().win;
  saved.SCENES[0].visual.guideFrames.push(result);
  const readBack = applyPatch(saved,storyboardApplySchema.parse({path:'x',draft:true})).win;
  assert.deepEqual(readBack.SCENES[0].visual.guideFrames,[opening,result]);
});

describe('file round trip', () => {
  it('creates a board with set, refuses a patch on a missing file, patches an existing one, and drops the approval line', () => {
    const dir = tmp();
    assert.throws(() => applyStoryboard(storyboardApplySchema.parse({ path: dir, scenes: [scene(1)] })), /new board is written with `set`/);
    const created = applyStoryboard(storyboardApplySchema.parse({ path: dir, set: { structure: structure([scene(1), scene(2)]), shots: board() }, globals: { STORY: { primaryHookType: 'in_medias_res' }, FORMAT: 'shorts-9x16', COMPREHENSION: comprehension } }));
    assert.ok(created.written && created.created);
    const file = join(dir, 'scenes.js');
    writeFileSync(file, '// approved: 2026-09-10\n' + readFileSync(file, 'utf8'));
    const read = readBoard(dir);
    assert.deepEqual(read.header, ['// approved: 2026-09-10']);
    assert.equal(read.win.SCENES.length, 4);
    const patched = applyStoryboard(storyboardApplySchema.parse({ path: file, scenes: [scene(2, { place: '옥상', time: '밤' })] }));
    assert.ok(patched.written && patched.approvalDropped);
    assert.ok(!/approved/.test(readFileSync(file, 'utf8')));
    assert.equal(readBoard(dir).win.SCENES[3].sceneSlug, '옥상 / 밤');
  });
  it('patches one stored head across scenes, shots and sheets and confines compound drafts', async () => {
    const path=tmp(), file=join(path,'scenes.js');
    const shots=board().map((s,i)=>({...s,id:'s000'+(i+1),transition:undefined}));
    const scenes=[scene(1,{out:'She leaves.',exitTransition:{transition:'cut'}}),scene(2,{exitTransition:{transition:'end'}})];
    const props=[{id:'key',name:'Key',description:'Old'}, {id:'bag',name:'Bag'}];
    writeFileSync(file,serializeBoard({STRUCTURE:structure(scenes),SCENES:shots,STORY:{hookContractVersion:1,primaryHookType:'in_medias_res'},SB_DOC:{props}}));
    offline(path);
    const bytes=()=>readFileSync(file), hash=data=>createHash('sha256').update(data).digest('hex');
    const original=bytes(), expectedSha256=hash(original);
    const edits={
      scenePatches:[{no:1,patch:{charge:{open:'+'},out:null}}],
      sheetPatches:[{collection:'props',id:'key',patch:{description:'Brass'}}],
      shotPatches:[{id:'s0002',patch:{shot:{note:'Hold.'}}}],
    };
    const apply=args=>applyStoryboard(storyboardApplySchema.parse({path,expectedSha256,...args}));
    for(const invalid of [
      {scenePatches:[...edits.scenePatches,...edits.scenePatches]},
      {scenePatches:[{no:1,patch:{music:null}}]}, {scenePatches:[{no:1,patch:{}}]},
      {scenePatches:[{no:3,patch:{time:'Night'}}]}, {...edits,scenes:[scenes[0]]},
      {sheetPatches:[...edits.sheetPatches,...edits.sheetPatches]},
      {sheetPatches:[{collection:'props',id:'key',patch:{imageUrl:'fake'}}]},
      {shotPatches:[{id:'s0001',patch:{id:'s0001'}}]},
      {shotPatches:[{id:'s0001',patch:JSON.parse('{"shot":{"__proto__":{}}}')}]}]) assert.throws(()=>apply(invalid));
    const patchFile='board.draft.json', draft=join(path,patchFile);
    const put=data=>{writeFileSync(draft,data);return {patchFile,patchFileSha256:hash(data)};};
    for (const data of ['{}','{"path":"."}','{"patchFile":"nested.draft.json"}','{"dryRun":true}',Buffer.from([255]),Buffer.alloc(2097153)])
      assert.throws(()=>apply(put(data)));
    const refused=apply(put(JSON.stringify({...edits,shotPatches:[{id:'s0002',patch:{duration:-1}}]})));
    assert.equal(refused.written,false);
    assert.equal(refused.boardSha256,expectedSha256);
    const payload=put(JSON.stringify(edits));
    assert.throws(()=>apply({...payload,patchFile:'../board.draft.json'}));
    symlinkSync(draft,join(path,'link.draft.json'));
    assert.throws(()=>apply({...payload,patchFile:'link.draft.json'}),/patch_file_invalid/);
    assert.throws(()=>apply({...payload,patchFileSha256:'0'.repeat(64)}),/patch_file_changed/);
    assert.throws(()=>apply({...payload,...edits}),/patch_file_scope/);
    assert.equal(apply({...payload,dryRun:true}).boardSha256,expectedSha256);
    assert.deepEqual(bytes(),original);
    const response=await ROUTES.storyboard_apply({path,expectedSha256,...payload});
    assert.equal(response.isError,false,response.content[0].text);
    const receipt=response.structuredContent;
    assert.equal(receipt.boardSha256,hash(bytes()));
    assert.equal(receipt.sha256,receipt.boardSha256);
    assert.deepEqual(readFileSync(join(path,'.prop-history',expectedSha256+'.js')),original);
    const {win}=readBoard(path);
    assert.deepEqual(win.STRUCTURE.scenes[0].charge,{open:'+',close:'+'});
    assert.equal(Object.hasOwn(win.STRUCTURE.scenes[0],'out'),false);
    assert.equal(win.SCENES[1].shot.note,'Hold.');
    assert.equal(win.SCENES[1].shot.size,shots[1].shot.size);
    assert.deepEqual(win.SB_DOC.props,[{...props[0],description:'Brass'},props[1]]);
    assert.throws(()=>apply(edits),/head_moved/);
    const inserted=apply({expectedSha256:receipt.boardSha256,insertShots:[{after:0,shots:[board()[0]]}]});
    assert.equal(inserted.written,true,JSON.stringify(inserted.findings));
    assert.deepEqual(inserted.insertedShotIds,[readBoard(path).win.SCENES[0].id]);
    assert.equal(inserted.sha256,hash(bytes()));
  });
  it('an edit is refused for what it breaks, not for what the board already had', () => {
    const dir = tmp();
    const shots = board().map((shot, i) => ({...shot, id:'s000' + (i + 1), scene:1}));
    shots[0].duration = -1; // written by an earlier version
    writeFileSync(join(dir, 'scenes.js'), serializeBoard({ STRUCTURE: structure([scene(1)]), SCENES: shots }));
    const patch = (...shotPatches) => applyStoryboard({ path: dir, expectedSha256: readBoard(dir).sha256, shotPatches });
    const saved = patch({ id: 's0002', patch: { summary: 'The clerk waits.', shot: { note: 'kept' } } });
    assert.equal(saved.written, true);
    assert.ok(saved.findings.some(f => f.level === 'warn' && /duration/.test(f.what)));
    assert.equal(patch({ id: 's0002', patch: { duration: -1 } }).written, false);
    assert.throws(() => patch({ id: 's0002', patch: { shot: { light: 'Moonlight.' } } }), /shot_light_scope/);
    assert.equal(patch({ id: 's0001', patch: { duration: -200 } }).written, false);
    // The same words about another refused value are a new finding.
    const wrong = readBoard(dir).win;
    wrong.SCENES[0].scene = 8;
    const moved = scene => applyPatch(wrong, { path: dir, shotsById: [{ id: 's0001', shot: { ...wrong.SCENES[0], summary: 'Later.', scene } }] }, { prior: savedFindings(wrong, { path: dir }) });
    const refused = result => result.findings.filter(f => f.level === 'bad' && /scene reference/.test(f.what)).length;
    assert.deepEqual([refused(moved(8)), refused(moved(9))], [0, 1]);
    assert.equal(patch({ id: 's0002', patch: { shot: { note: null } } }).written, true);
    const card = readBoard(dir).win.SCENES[1];
    assert.equal(card.summary, 'The clerk waits.');
    assert.equal(card.shot?.note, undefined);
    assert.deepEqual(card.narration, shots[1].narration);
    assert.throws(() => patch({ id: 's0002', patch: { title: 'a' } }, { id: 's0002', patch: { title: 'b' } }), /once/);
    assert.throws(() => applyStoryboard({ path: dir, expectedSha256: '0'.repeat(64), shotPatches: [{ id: 's0002', patch: {} }] }), /head_moved/);
    // Two shots may not answer to one line ID.
    const line = id => [{ ...(shots.find(s => s.narration?.length)?.narration[0] ?? { speaker: 'clerk', tts: 'Hi.', sub: 'Hi.' }), id }];
    const twice = patch({ id: 's0002', patch: { narration: line('dup') } }, { id: 's0003', patch: { narration: line('dup') } });
    assert.ok(!twice.written && twice.findings.some(f => f.level === 'bad' && f.code === 'dialogue_id_duplicate'));
    const padded = patch({ id: 's0002', patch: { narration: line('dup') } }, { id: 's0003', patch: { narration: line(' dup ') } });
    assert.ok(!padded.written && padded.findings.some(f => f.code === 'dialogue_id_duplicate'));
    // The speech revision hashes key order, so a line sent back reordered stays the saved line.
    const acted = [{ ...line('acted')[0], acting: { direction: 'Softly.', tags: ['calm'] } }];
    assert.equal(patch({ id: 's0002', patch: { narration: acted } }).written, true);
    patch({ id: 's0002', patch: { title: 'Again', narration: [{ ...acted[0], acting: { tags: ['calm'], direction: 'Softly.' } }] } });
    assert.equal(JSON.stringify(readBoard(dir).win.SCENES[1].narration), JSON.stringify(acted));
    assert.throws(() => applyStoryboard({ path: dir, expectedSha256: readBoard(dir).sha256, set: { shots }, shotPatches: [{ id: 's0002', patch: {} }] }), /separate/);
    const removed = readBoard(dir).sha256;
    applyStoryboard({ path: dir, removeShotIds: ['s0003'], globals: { MUSIC: {} } });
    assert.ok(existsSync(join(dir, '.shot-history', removed + '.js')));
    // Two cards under one ID: nothing can be edited by that ID.
    const twins = readBoard(dir).win;
    twins.SCENES[1].id = twins.SCENES[0].id;
    writeFileSync(join(dir, 'scenes.js'), serializeBoard(twins));
    assert.throws(() => patch({ id: 's0001', patch: { title: 'One' } }), /2 shots/);
    assert.equal(applyStoryboard({ path: dir, shotsById: [{ id: 's0001', shot: { ...twins.SCENES[0], title: 'One' } }] }).written, false);
  });
  it('a violation writes nothing; a dry run writes nothing', () => {
    const dir = tmp();
    applyStoryboard(storyboardApplySchema.parse({ path: dir, set: { structure: structure([scene(1), scene(2)]), shots: board() }, globals: { STORY: { primaryHookType: 'in_medias_res' }, FORMAT: 'shorts-9x16', COMPREHENSION: comprehension } }));
    const before = readFileSync(join(dir, 'scenes.js'), 'utf8');
    const bad = applyStoryboard(storyboardApplySchema.parse({ path: dir, removeScenes: [2] }));
    assert.ok(!bad.written && bad.findings.some((f) => f.level === 'bad'));
    const dry = applyStoryboard(storyboardApplySchema.parse({ path: dir, dryRun: true, scenes: [scene(2, { place: '옥상', time: '밤' })] }));
    assert.ok(!dry.written && !dry.findings.some((f) => f.level === 'bad'));
    assert.equal(readFileSync(join(dir, 'scenes.js'), 'utf8'), before);
  });
});

describe('checkStoryboard', () => {
  it('counts an unsupported render route or a negative duration as a violation', () => {
    const dir = tmp();
    for (const shot of [{ type: 'points', shot: { render: { mode: 'made_up' } } }, { type: 'points', duration: -1 }]) {
      writeFileSync(join(dir, 'scenes.js'), 'window.SCENES=' + JSON.stringify([shot]) + ';');
      assert.ok(checkStoryboard({ path: dir, draft: true }).violations > 0, JSON.stringify(shot));
    }
  });
});

describe('story first, then characters and lines', () => {
  it('finds a missing cause before the first shot and follows sequence order across scenes', () => {
    const dir = tmp();
    const events = [{kind:'action', key:'gift', text:'She hands him the ring.'},
      {kind:'action', key:'wears-ring', requires:['gift'], text:'He wears it to the feast.'}];
    const save = () => writeFileSync(join(dir,'scenario.md'), '---\nversion: scenario-v2\ndirection: D1\n---\n```scenario-json\n' +
      JSON.stringify({primaryHookType:'in_medias_res', beats:[{events}]}) + '\n```\n');
    save();
    writeStorySequences({path:dir, sequences:[{id:'q1', title:'The gift', purpose:'He accepts'}]});
    const read = () => readStoryboard({path:dir, level:'outline', includeTechniques:false}).scenarioContinuity;
    assert.equal(read().links[0].status, 'missing_picture');
    const plan = (no, key) => writeStoryScenes({path:dir, scenes:[{sequence:'q1', no, place:'Hall', time:'Day',
      event:key, summary:key, exitTransition:{transition:'cut'}, pictureBeats:[{key:'opening', summary:key, opening:'A red ring.', scenarioEvents:[key]}]}]});
    plan(8, 'wears-ring');
    plan(2, 'gift');
    assert.equal(read().links[0].status, 'out_of_order');
    plan(8, 'gift');
    plan(2, 'wears-ring');
    assert.equal(read().links[0].status, 'missing_shot');
    writeStoryShots({path:dir, completeScene:2, shots:[]});
    writeStoryShots({path:dir, completeScene:8, shots:[]});
    assert.deepEqual(readBoard(dir).win.SCENES.find(shot => shot.scene === 8).visual.guideFrames,
      [{triggers:['opening'],picture:'A red ring.'}]);
    assert.equal(read().links[0].status, 'linked');
    assert.deepEqual(readBoard(dir).win.SCENES.map(s => s.scene), [8,2]);
    events[1].requires = [];
    save();
    assert.deepEqual([read().status, read().findings.length], ['none_declared',0]);
  });

  it('checks who can hear a prerequisite and assigns a separate utterance to each call', () => {
    const dir = tmp();
    const call = {kind:'dialogue', character:'guard', to:'elia', text:'Can you hear me?'};
    const events = [{...call, key:'first-call'}, {...call, key:'second-call'},
      {kind:'action', key:'opens', requires:['first-call','second-call'], text:'Elia opens the gate.'}];
    writeFileSync(join(dir,'scenario.md'), '```scenario-json\n' + JSON.stringify({beats:[{events}]}) + '\n```\n');
    const cue = {kind:'dialogue', character:'guard', to:'elia', group:1};
    const line = {tts:call.text, speaker:'guard', delivery:'off_screen'};
    const calls = {id:'s0001', scene:1, pictureBeat:'door', narration:[line], performance:[cue]};
    const board = {SCENES:[calls,{id:'s0002',scene:1,pictureBeat:'opens'}], STRUCTURE:{
      sequences:[{scenes:[1]}], scenes:[{no:1,pictureBeats:[
        {key:'door', scenarioEvents:['first-call','second-call']}, {key:'opens', scenarioEvents:['opens']},
      ]}],
    }};
    const {readScenarioContinuity} = createRequire(import.meta.url)('../../skills/storyboard/references/scenario-continuity.js');
    const statuses = () => readScenarioContinuity(dir, board).links.map(link => link.status);
    assert.deepEqual(statuses(), ['linked','check_speech']);
    calls.narration.push({...line});
    calls.performance.push({...cue,group:2});
    assert.deepEqual(statuses(), ['linked','linked']);
    calls.performance[1].to = 'someone-else';
    assert.deepEqual(statuses(), ['linked','check_speech']);
    calls.performance[1].to = 'elia';
    Object.assign(calls.narration[1], {delivery:'voiceover', voiceoverKind:'inner_thought'});
    assert.deepEqual(statuses(), ['linked','check_speech']);
    calls.narration.splice(0,1);
    calls.performance = [{kind:'narration',group:1,character:'guard',to:'elia'}];
    assert.deepEqual(statuses(), ['check_speech','check_speech']);
  });

  it('a linked line can continue past its picture on consecutive compatible shots before the response', () => {
    const dir = tmp();
    const spoken = {kind:'dialogue', key:'condition', character:'guard', to:'elia', delivery:'off_screen', text:'Wait here until the bell.'};
    const response = {kind:'action', key:'opens', requires:['condition'], text:'Elia opens the gate.'};
    writeFileSync(join(dir,'scenario.md'), '```scenario-json\n' + JSON.stringify({beats:[{events:[spoken,response]}]}) + '\n```\n');
    const shot = (id, pictureBeat, tts) => ({id, scene:1, pictureBeat,
      narration:[{speaker:'guard',delivery:'off_screen',tts}],
      performance:[{kind:'dialogue',group:1,character:'guard',to:'elia',key:'condition'}]});
    const first = shot('s0001','start','Wait here');
    const last = shot('s0002','continuation','until the bell.');
    const answer = {id:'s0003',scene:1,pictureBeat:'finish',performance:[response]};
    const board = {SCENES:[first,last,answer], STRUCTURE:{sequences:[{scenes:[1]}], scenes:[{no:1,pictureBeats:[
      {key:'start',scenarioEvents:['condition']},{key:'continuation'},{key:'finish',scenarioEvents:['opens']},
    ]}]}};
    const {readScenarioContinuity} = createRequire(import.meta.url)('../../skills/storyboard/references/scenario-continuity.js');
    const read = () => readScenarioContinuity(dir,board).links[0];
    const status = () => read().status;
    assert.equal(status(),'linked');
    assert.deepEqual(read().evidence.pictures[0].spokenShotIds,['s0001','s0002']);
    last.performance[0].key = 'another-line';
    assert.equal(status(),'check_speech');
    delete last.performance[0].key;
    assert.equal(status(),'linked');
    last.performance[0].to = 'someone-else';
    assert.equal(status(),'check_speech');
    last.performance[0].to = 'elia';
    last.narration[0].tts = 'until noon.';
    assert.equal(status(),'check_speech');
    last.narration[0].tts = 'until the bell.';
    board.SCENES.splice(1,0,{id:'silent',scene:1});
    assert.equal(status(),'check_speech');
    board.SCENES.splice(1,1);
    last.scene = 2;
    assert.equal(status(),'check_speech');
    last.scene = 1;
    board.SCENES = [first,{...answer,performance:[response,...last.performance],narration:last.narration}];
    assert.equal(status(),'out_of_order');
    board.SCENES[1].performance.reverse();
    assert.equal(status(),'linked');
    spoken.text='まだ間に合います。';
    writeFileSync(join(dir,'scenario.md'), '```scenario-json\n' + JSON.stringify({beats:[{events:[spoken,response]}]}) + '\n```\n');
    first.narration[0].tts='まだ';
    last.narration[0].tts='間に合います。';
    assert.equal(status(),'linked');
  });

  it('a board records its story language once and keeps it', () => {
    const dir = tmp(), sequences = [{ id: 'q1', title: 'Opening', purpose: 'They meet' }];
    writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', sequences });
    assert.equal(readBoard(dir).win.STORY.language, undefined);   // a board nobody named a language for reads as before
    writeStorySequences({ path: dir, language: 'ja', sequences });
    assert.deepEqual(readBoard(dir).win.STORY, { version: 'story-v2', authoring: 'story-first', sceneCameraVersion: 2, shotBoundaryVersion: 1, scenePlaceVersion: 1, wholeSetVersion: 1, pictureCoverageVersion: 1, scenarioContinuityVersion: 1, actionDecisionVersion: 1, actionPolicyVersion: 1, language: 'ja', audienceSoundVersion: 1, hookContractVersion: 1, primaryHookType: 'in_medias_res' });
    const other = writeStorySequences({ path: dir, language: 'en', sequences });
    assert.equal(readBoard(dir).win.STORY.language, 'ja');
    assert.ok(other.findings.some((f) => f.level === 'warn' && /^story_language/.test(f.what)));
    // A board written before the record existed is in the language of its shots, not of today's request.
    const old = tmp();
    writeStorySequences({ path: old, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: '발단', purpose: '만남' }] });
    writeStoryScenes({ path: old, scenes: [{ sequence: 'q1', no: 1, place: '숲', time: '낮', event: 'e', summary: '씬' }] });
    writeStoryShots({ path: old, shots: [{ scene: 1, place:'숲', summary: '샷' }] });
    const resumed = writeStorySequences({ path: old, language: 'en', sequences: [{ id: 'q1', title: '발단', purpose: '만남' }] });
    assert.equal(readBoard(old).win.STORY.language, undefined);
    assert.ok(resumed.findings.some((f) => f.level === 'warn' && /^story_language/.test(f.what)));
  });

  it('checks the series and number of a long-form episode directory', () => {
    const dir = join(tmp(), 'ep-l01-winter', 'storyboard');
    mkdirSync(dir, { recursive: true });
    const base = { path: dir, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: 'Opening', purpose: 'First song' }] };
    const plan = { episodeNumber: 1, type: 'scene', headline: 'Winter song', thumbnailCue: 'The singer raises her microphone' };
    const save = titlePlan => writeStorySequences(storySequenceSchema.parse({ ...base, titlePlan }));
    save(plan);
    assert.throws(() => save({ ...plan, episodeNumber: 2 }), /episode_number_mismatch/);
    assert.throws(() => save({ ...plan, episodePrefix: 'EP' }), /episode_number_mismatch/);
    assert.equal(readStoryboard(storyboardReadSchema.parse({ path: dir })).title, 'EP-L01 · Winter song');
  });

  it('each layer needs the one before it, and a new shot plays at the end of its scene', () => {
    const dir = tmp();
    assert.throws(() => writeStoryScenes({ path: dir, scenes: [{ sequence: 'q1', no: 1, place: '숲', time: '낮', event: 'e', summary: '씬' }] }), /story_order/);
    writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: '발단', purpose: '만남' }] });
    assert.throws(() => writeStoryShots({ path: dir, shots: [{ scene: 1, summary: '샷' }] }), /story_order/);
    writeStoryScenes({ path: dir, scenes: [1, 2].map((no) => ({ sequence: 'q1', no, place: '숲', time: '낮', event: 'e', summary: '씬 ' + no, directionDefaults:{cameraMoves:[]} })) });
    // A scene that moves in time is named at the write until it says what the viewer gets.
    const uncued = writeStoryScenes({ path: dir, scenes: [{ sequence: 'q1', no: 2, place: '숲', time: '이튿날 낮', event: 'e', summary: '씬 2' }] });
    assert.ok(uncued.board.some((line) => /^time moves at 1 of 1 scene joins .* no timeCue for scene 2/.test(line)));
    const cued = writeStoryScenes({ path: dir, scenes: [{ sequence: 'q1', no: 2, place: '숲', time: '이튿날 낮', timeCue: 'Snow lies on the path that was bare.', event: 'e', summary: '씬 2' }] });
    assert.ok(cued.board.some((line) => /each names its cue$/.test(line)));
    writeStoryScenes({ path: dir, scenes: [{ sequence: 'q1', no: 2, place: '숲', time: '낮', timeCue: null, event: 'e', summary: '씬 2' }] });
    assert.equal('timeCue' in readBoard(dir).win.STRUCTURE.scenes[1], false);
    writeStoryShots({ path: dir, shots: [{ scene: 2, place:'숲', summary: 'b',feel:'Fear',info:'A train departs.' }, { scene: 1, place:'숲', summary: 'a1',feel:'Hope',info:'The path is clear.' }, { scene: 1, place:'숲', summary: 'a2' }] });
    const { win } = readBoard(dir);
    assert.equal(win.STORY.version, 'story-v2');
    assert.deepEqual(win.SCENES.map((s) => s.summary), ['a1', 'a2', 'b']);
    assert.deepEqual(win.STRUCTURE.sequences[0].scenes, [1, 2]);
    const outside = writeStorySequences({ path: dir, sequences: [{ id: 'q1', title: '발단', purpose: '만남', question: '누가 오나', payoff: 9 }] });
    assert.deepEqual(outside.findings.filter((f) => /payoff/.test(f.what)).map((f) => f.level), ['warn']);
    writeStorySequences({ path: dir, sequences: [{ id: 'q1', title: '발단', purpose: '만남', question: '누가 오나', payoff: 2 }] });
    assert.deepEqual([readBoard(dir).win.STRUCTURE.sequences[0].payoff, readBoard(dir).win.STRUCTURE.sequences[0].scenes], [2, [1, 2]]);
    const third = win.SCENES[2];
    applyStoryboard({ path:dir, globals:{ STORY:{...win.STORY, beats:[
      {shot:1, change:'A choice', necessity:'It sends her to the station.'},
      {start:{shot:3,event:1}, end:{shotId:third.id,event:1}, change:'The train leaves', necessity:'She must walk.'},
    ]}}, shotsById:[{id:third.id, shot:{...third, performance:[{kind:'action', text:'The doors close.'}]}}] });
    writeStoryShots({ path: dir, shots: [{ id: 's0001', scene: 2, place:'숲', summary: 'a1 moved' }] });
    assert.deepEqual(readBoard(dir).win.SCENES.map((s) => [s.id, s.scene]), [['s0002', 1], ['s0003', 2], ['s0001', 2]]);
    // s0001 looks at s0003 (position 2); a shot added to scene 1 pushes s0003 to position 3.
    applyStoryboard({ path: dir, draft: true, shotsById: [{ id: 's0001', shot: { ...readBoard(dir).win.SCENES[2], shot: { ...readBoard(dir).win.SCENES[2].shot, eyeline: { matchShot: 2 } } } }] });
    writeStoryShots({ path: dir, shots: [{ scene: 1, place:'숲', summary: 'a3' }] });
    const moved = readBoard(dir).win.SCENES;
    const [whole, range] = readBoard(dir).win.STORY.beats;
    assert.equal(whole.shot, 4);
    assert.deepEqual([range.start, range.end], [{shot:3,event:1}, {shotId:third.id,event:1}]);
    assert.equal(moved.find((s) => s.id === 's0001').shot.eyeline.matchShot, moved.findIndex((s) => s.id === 's0003') + 1);
    assert.deepEqual(readStoryboard(storyboardReadSchema.parse({ path: dir })).playback.map((row) => row.summary), ['a2', 'a3', 'b', 'a1 moved']);
  });
  it('splits a scene and writes both prompts atomically at an existing shot', () => {
    const dir=tmp(), scene={exitTransition:{transition:'cut'}, sequence:'q1',no:1,place:'Workshop',time:'Day',event:'A handover',summary:'The key changes hands.',speakers:[]};
    writeStorySequences({path:dir,primaryHookType:'in_medias_res',sequences:[{id:'q1',title:'The handover',purpose:'Unlock the door'},{id:'q2',title:'Inside',purpose:'Find the room'}]});
    writeStoryScenes({path:dir,scenes:[scene,{...scene,no:2},{...scene,no:3,sequence:'q2'}]});
    const timeline=(start,end)=>({startFrame:start,endFrame:end,transition:start?'hard_cut':'open',framing:'Medium shot.',action:'Turn the key.'});
    timedShots({path:dir,shots:[{scene:1,place:'Workshop', summary:'Lift the key.',timeline:timeline(0,24)},
      {scene:1,place:'Workshop', summary:'Turn the key.',timeline:timeline(24,60)},{scene:2,place:'Workshop', summary:'Walk inside.'},{scene:3,place:'Workshop', summary:'Cross the hall.'}]});
    applyStoryboard({path:dir,draft:true,globals:{SB_DOC:{audioNotes:{2:'The door closes.',3:'A distant echo.'}}}});
    const specs=[{...scene,videoDirection:{stagedAction:false,emotion:'Expectant.',openingPositions:[],prompt:'Lift the key.'}},
      {...scene,no:2,videoDirection:{stagedAction:false,emotion:'Relief.',openingPositions:[],prompt:'Turn the key.'}}];
    const drafts=['first','second'].map(model=>({engine:'test',model,operation:'reference',prompt:model}));
    assert.throws(()=>writeStoryScenes({path:dir,scenes:[{...scene,videoDirection:{stagedAction:false,emotion:'Concern.',openingPositions:[],promptDrafts:drafts}}]}),/scene_split_required/);
    const before=readBoard(dir).sha256;
    assert.throws(()=>writeStoryScenes({path:dir,split:{beforeShot:'s0002'},scenes:specs.slice(1)}),/scene_split_prompts/);
    assert.equal(readBoard(dir).sha256,before);
    assert.throws(()=>writeStoryScenes({path:dir,split:{beforeShot:'s0002',newSceneNo:3},scenes:specs}),/scene_split_number/);
    writeStorySequences({path:dir,sequences:[{id:'q1',title:'The handover',purpose:'Unlock the door',payoff:2}]});
    writeFileSync(join(dir, 'turn.png'), png);
    writeFileSync(join(dir, 'close.png'), png);
    const legacy = readBoard(dir);
    legacy.win.SCENES[1].visual = {character:[],frames:{mode:'first',start:'turn.png',
      storyboardKeyframes:[{file:'turn.png',startFrame:24},{file:'close.png',startFrame:36}]}};
    // Scene 3 already reads as staged action with no exchange planned: the split renumbers it and it keeps writing.
    legacy.win.STRUCTURE.scenes[2].videoDirection = {stagedAction:true, emotion:'A sudden blow.', openingPositions:[]};
    writeFileSync(legacy.file, serializeBoard(legacy.win, legacy.header));
    // A split cannot introduce a staged scene without its exchange.
    assert.throws(()=>writeStoryScenes(storySceneSchema.parse({path:dir,split:{beforeShot:'s0002'},
      scenes:[specs[0],{...specs[1],videoDirection:{...specs[1].videoDirection,stagedAction:true}}]})),/action_exchange_required: scene 2/);
    const split = writeStoryScenes(storySceneSchema.parse({path:dir,split:{beforeShot:'s0002'},scenes:specs}));
    assert.ok(split.written, JSON.stringify(split.findings));
    assert.equal(readBoard(dir).win.STRUCTURE.scenes.find(s=>s.no===4).videoDirection.stagedAction, true);
    writeStoryScenes(storySceneSchema.parse({path:dir,split:{beforeShot:'s0002',newSceneNo:2},scenes:specs}));
    const {win}=readBoard(dir);
    assert.deepEqual(win.STRUCTURE.sequences[0].scenes,[1,2,3]);
    assert.equal(win.STRUCTURE.sequences[0].payoff,3);
    assert.deepEqual(win.STRUCTURE.sequences[1].scenes,[4]);
    assert.deepEqual(win.SB_DOC.audioNotes,{3:'The door closes.',4:'A distant echo.'});
    assert.deepEqual(win.SCENES.map(s=>[s.id,s.scene]),[['s0001',1],['s0002',2],['s0003',3],['s0004',4]]);
    // A scene that takes a shot from the held scene cannot declare action without its exchange.
    const borrowed = structuredClone(win.SCENES), structure = structuredClone(win.STRUCTURE);
    borrowed.splice(2, 0, {...borrowed.pop(), scene:3});
    structure.scenes.find(s=>s.no===3).videoDirection = {stagedAction:true, emotion:'A sudden blow.', openingPositions:[]};
    assert.throws(()=>applyStoryboard({path:dir,draft:true,dryRun:true,expectedSha256:readBoard(dir).sha256,set:{structure,shots:borrowed}}),/action_exchange_required: scene 3/);
    assert.deepEqual([win.SCENES[1].timeline.startFrame,win.SCENES[1].timeline.endFrame,win.SCENES[1].timeline.transition],[0,36,'open']);
    assert.equal(win.STRUCTURE.scenes.find(s=>s.no===2).frames.start, 'turn.png');
    assert.deepEqual(win.SCENES[1].visual.frames.storyboardKeyframes.map(pin => pin.startFrame), [0, 12]);
    assert.deepEqual([1,2].map(no=>win.STRUCTURE.scenes.find(s=>s.no===no).videoDirection.prompt),['Lift the key.','Turn the key.']);
  });
  it('story_scene writes the scene charge and refuses a sign the contract does not read', () => {
    const dir = tmp();
    writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: '발단', purpose: '만남' }] });
    const scene = { exitTransition:{transition:'cut'}, sequence: 'q1', no: 1, place: '숲', time: '낮', event: 'e', summary: '씬', turn: '믿음이 깨진다' };
    writeStoryScenes(storySceneSchema.parse({ path: dir, scenes: [{ ...scene, charge: { open: '-', close: '--' } }] }));
    assert.deepEqual(readBoard(dir).win.STRUCTURE.scenes[0].charge, { open: '-', close: '--' });
    const direction = { stagedAction: false, openingPositions: [], emotion: 'The empty courtroom falls quiet.' };
    writeStoryScenes(storySceneSchema.parse({path:dir,scenes:[{...scene,videoDirection:direction}]}));
    writeStoryScenes({path:dir,scenes:[scene]});
    assert.deepEqual(readBoard(dir).win.STRUCTURE.scenes[0].videoDirection,direction);
    writeStoryScenes({path:dir,scenes:[{...scene,videoDirection:{...direction,oneTake:true}}]});
    writeStoryShots({path:dir,shots:[{scene:1,place:'숲', summary:'Two people share the frame.',feel:'Curiosity',info:'The two strangers face each other.'}]});
    assert.throws(() => writeStoryShots({path:dir,shots:[{scene:1,summary:'A reverse.'}]}),/scene_one_take/);
    castFile(dir,['mina','joon']);
    writeShotCharacters({path:dir,shots:[{id:'s0001',characters:['mina','joon']}]});
    const before = readBoard(dir);
    const lines = [{speaker:'mina',tts:'Hello.'},{speaker:'joon',tts:'Hi.'}].map(l=>({...l,acting:{direction:'Softly.'}}));
    const refused = writeShotDialogue({path:dir,shots:[{id:'s0001',lines}]});
    assert.ok(refused.findings.some(f => f.code === 'shot_multiple_speakers'));
    assert.equal(refused.written,false);
    const bulk = applyStoryboard({path:dir,draft:true,shotsById:[{id:'s0001',shot:{...before.win.SCENES[0],narration:lines}}]});
    assert.ok(bulk.findings.some(f => f.code === 'shot_multiple_speakers'));
    for (const tts of ['Mina: Hello.\nJoon: Hi.', '[Mina]: Hello.\n[Joon]: Hi.', '[Mina]：Wait [Joon]：Go', '[Mina] Wait.\n[Joon] Go.', '**Mina:** Wait.\n**Joon:** Go.']) {
      const embedded = writeShotDialogue({path:dir,shots:[{id:'s0001',lines:[{speaker:'mina',tts,acting:{direction:'Softly.'}}]}]});
      assert.equal(embedded.written,false);
      assert.ok(embedded.findings.some(f => f.code === 'shot_multiple_speakers'));
    }
    assert.equal(readBoard(dir).sha256,before.sha256);
    assert.equal(storySceneSchema.safeParse({ path: dir, scenes: [{ ...scene, charge: { open: '+', close: '+++' } }] }).success, false);
    assert.deepEqual(TOOLS.find((t) => t.name === 'story_scene').inputSchema.properties.scenes.items.properties.charge.properties.close.enum, ['+', '-', '++', '--']);
  });
  it('keeps all speakers, a silent visual reference and exact shot anchors across storyboard writes', () => {
    const dir = tmp(), speakers = ['ada', 'bo', 'cy'], actors = [...speakers, 'dee'];
    castFile(dir, actors);
    writeStorySequences({path:dir, primaryHookType: 'in_medias_res', sequences:[{id:'q1',title:'The vote',purpose:'Reach a decision'}]});
    const scene = {exitTransition:{transition:'cut'}, sequence:'q1', no:1, place:'Office', time:'Day', event:'The vote begins', summary:'Three members vote while Dee watches.',
      speakers, speakerReferences:actors.map(character => ({character, path:`assets/characters/${character}/face.png`}))};
    writeStoryScenes(storySceneSchema.parse({path:dir, scenes:[scene]}), true);
    writeFileSync(join(dir, 'opening.png'), png);
    const cards = [0,1,2,3,4].map(i => ({scene:1, place:'Office',summary:'A member considers the vote.', timeline:{
      startFrame:i*24, endFrame:(i+1)*24, transition:i ? 'hard_cut' : 'open', framing:'Medium shot.', action:'A hand rises.',
      images:[{role:'start',path:i ? `view-${i}.png` : 'opening.png',frame:i*24}]} }));
    timedShots(storyShotSchema.parse({path:dir,shots:cards}));
    const ids = readBoard(dir).win.SCENES.map(card => card.id);
    writeShotCharacters({path:dir,shots:ids.map((id,i) => ({id,characters:[actors[i % actors.length]]}))});
    writeShotDialogue({path:dir,shots:speakers.map((speaker,i) => ({id:ids[i],lines:[{speaker,tts:'Aye.',acting:{direction:'Firmly.'}}]}))});
    writeStoryScenes({path:dir,scenes:[{...scene,videoDirection:{stagedAction:false,openingPositions:[],emotion:'Relief follows the vote.'}}]});
    const result = readBoard(dir).win, saved = result.STRUCTURE.scenes[0];
    assert.deepEqual(saved.speakers, speakers);
    assert.deepEqual(saved.speakerReferences, scene.speakerReferences);
    assert.deepEqual(result.SCENES.map(shot => shot.timeline.images), cards.map(shot => shot.timeline.images));
    assert.deepEqual(result.SCENES.flatMap(shot => shot.narration ?? []).map(line => line.speaker), speakers);
    assert.equal(saved.videoOpeningSha256, createHash('sha256').update(png).digest('hex'));
    assert.throws(() => writeStoryScenes({path:dir,scenes:[{...scene,speakers:speakers.slice(0,2)}]}), /scene_speaker_mismatch/);
    assert.throws(() => writeStoryScenes({path:dir,scenes:[{...scene,speakerReferences:[scene.speakerReferences[0],scene.speakerReferences[0]]}]}), /scene_reference_owner/);
  });
  it('generates a GenAI scene with a third speaker in parts only on an explicit request, keeping its number', () => {
    const root = mkdtempSync(join(tmpdir(),'sb-reference-')); dirs.push(root);
    setupProject(root,{video:{engine:'astra-genai',model:'ltx-2.5-22b-distilled',resolution:'576x1024'}});
    const dir = join(root,'data/c/episodes/handoff/storyboard');
    mkdirSync(dir,{recursive:true});
    finishStory(dir);
    castFile(dir,['ada','bo','cy','reader'],{root,voiceOnly:['reader']});
    writeStorySequences({path:dir, primaryHookType:'in_medias_res',sequences:[{id:'q1',title:'A key',purpose:'Follow the key'}]});
    const people = ['ada','bo','cy'];
    const makeScene = no => ({sequence:'q1',no,place:'Hall',time:'Day',event:'The key changes hands',summary:'Follow the key.'});
    writeStoryScenes({path:dir,scenes:[{...makeScene(1),speakers:['ada','bo','cy'],
      speakerReferences:people.map(character => ({character,path:relative(dir,join(root,'assets/characters',character,'face.png'))})),
      frames:{start:'first.png',end:'last.png'}},makeScene(2)]});
    for (const name of ['first','second','last']) writeFileSync(join(dir,name+'.png'),png);
    const timeline = (start, picture, people) => ({startFrame:start,endFrame:start+(start<48?24:48),transition:start?'hard_cut':'open',
      framing:'Medium shot.',action:'The key changes hands.',openingPositions:people.map(character=>({character,images:[],position:'Beside the door.'})),
      images:[{role:'start',frame:start,path:picture}]});
    timedShots({path:dir,shots:[{scene:1,place:'Hall', summary:'Ada hands Bo the key.',timeline:timeline(0,'first.png',['ada','bo'])},
      {scene:1,place:'Hall', summary:'Bo takes the key.',timeline:timeline(24,'first.png',['ada','bo'])},
      {scene:1,place:'Hall', summary:'Bo hands Cy the key.',timeline:timeline(48,'second.png',['bo','cy'])},{scene:2,place:'Hall', summary:'The gate opens.'}]});
    const archive = readBoard(dir);
    const seen = writeShotCharacters({path:dir,shots:[{id:'s0001',characters:['ada','bo']},{id:'s0002',characters:['ada','bo']},{id:'s0003',characters:['bo','cy']},{id:'s0004',characters:[]}]});
    assert.ok(seen.written,JSON.stringify(seen.findings));
    // Three people in view do not split the scene; the scene references the people it voices.
    assert.ok(!seen.findings.some(f=>f.code==='scene_reference_split'));
    assert.deepEqual(readBoard(dir).win.SCENES.map(card=>card.scene),[1,1,1,2]);
    const spoken = writeShotDialogue({path:dir,shots:[{id:'s0001',lines:[{speaker:'ada',tts:'Here.',acting:{direction:'Brightly.'}}]},{id:'s0002',lines:[{speaker:'bo',tts:'Got it.',acting:{direction:'Quickly.'}}]},
      {id:'s0003',lines:[{speaker:'cy',tts:'Thanks.',acting:{direction:'Warmly.'}}]}]});
    assert.ok(spoken.written,JSON.stringify(spoken.findings));
    // Cy is the third speaker. Bo is silent in the third shot.
    assert.ok(spoken.findings.some(f=>f.code==='scene_cast_exceeded'));
    assert.deepEqual(readBoard(dir).win.SCENES.map(card=>card.scene),[1,1,1,2]);
    const regrouped=applyStoryboard({path:dir,splitReferenceScenes:true,draft:true});
    assert.deepEqual(regrouped.findings.find(f=>f.code==='scene_reference_split').groups.map(g=>[g.sceneNo,g.part,g.shotIds,g.characters]),[
      [1,'A',['s0001','s0002'],['ada','bo']], [1,'B',['s0003'],['cy']]]);
    // The story keeps its scenes; the parts name where each model call starts.
    const saved=readBoard(dir).win;
    assert.deepEqual(saved.STRUCTURE.sequences[0].scenes,[1,2]);
    assert.deepEqual(saved.SCENES.map(card=>[card.id,card.scene]),[['s0001',1],['s0002',1],['s0003',1],['s0004',2]]);
    assert.deepEqual(saved.STRUCTURE.scenes[0].parts,[{from:'s0003'}]);
    assert.equal(saved.SCENES[2].timeline.startFrame,48);
    const call = letter => { const view = sceneParts.partView(saved,1,letter); return [view.STRUCTURE.scenes[0], view.SCENES.filter(card=>card.scene===1)]; };
    const [[first,firstCards],[second,secondCards]] = [call('A'),call('B')];
    assert.deepEqual([firstCards.map(card=>card.id),secondCards.map(card=>card.id)],[['s0001','s0002'],['s0003']]);
    assert.deepEqual([first.speakers,second.speakers],[['ada','bo'],['cy']]);
    // Bo is in view and silent in part B: the face the scene declared stays for engines that show silent people.
    assert.deepEqual(second.speakerReferences.map(ref=>ref.character),['bo','cy']);
    assert.deepEqual([first.frames,second.frames],[{start:'first.png'},{start:'second.png',end:'last.png'}]);
    const moved=secondCards[0].timeline;
    assert.deepEqual([moved.startFrame,moved.endFrame,moved.transition,moved.images[0].frame],[0,48,'open',0]);
    assert.throws(()=>sceneParts.partView(saved,1),/scene_part_required/);
    // An older board kept both pairs in one scene. Previewing its repair preserves the original file.
    archive.win.SCENES.forEach((card,i) => { card.visual = {...card.visual, character:saved.SCENES[i].visual.character}; card.narration = saved.SCENES[i].narration; });
    archive.win.STRUCTURE.scenes[0].videoDirection = {emotion:'The visitors relax.',openingPositions:['ada','bo'].map(character => ({character,images:[],position:'Beside the door.'})),
      keyframes:[{frame:72,path:'first.png'},{frame:48,path:'second.png'},{frame:47,path:'last.png'}]};
    archive.win.SCENES[2].visual.frames = {storyboardKeyframes:[{file:'second.png',startFrame:48},{file:'last.png',startFrame:95}]};
    archive.win.STRUCTURE.sequences[0].payoff=2;
    archive.win.SB_DOC={...archive.win.SB_DOC,sceneNotes:{2:'Unlock the gate.'}};
    const explicit=structuredClone(archive.win);
    explicit.STRUCTURE.scenes[0].videoDirection.prompt='Ada and Bo pass the key to Cy.';
    const authored=serializeBoard(explicit,archive.header);
    writeFileSync(join(dir,'scenes.js'),authored);
    const missingPrompts=applyStoryboard({path:dir,splitReferenceScenes:true,draft:true});
    assert.equal(missingPrompts.written,false);
    assert.ok(missingPrompts.findings.some(f=>f.code==='scene_split_prompts' && f.splitBefore.includes('s0003')));
    assert.equal(readFileSync(join(dir,'scenes.js'),'utf8'),authored);
    const source = serializeBoard(archive.win,archive.header);
    writeFileSync(join(dir,'scenes.js'),source);
    assert.equal(applyStoryboard({path:dir,dryRun:true,draft:true}).scenes,2);
    const repair = {path:dir,splitReferenceScenes:true,draft:true};
    const preview = applyStoryboard({...repair,dryRun:true});
    assert.equal(preview.scenes,2);
    assert.equal(preview.written,false);
    assert.equal(readFileSync(join(dir,'scenes.js'),'utf8'),source);
    assert.equal(applyStoryboard(repair).written,true);
    const repaired = readBoard(dir).win;
    // Scene numbers, the payoff and the notes stay put; each call rebases its own keyframes.
    assert.equal(repaired.STRUCTURE.sequences[0].payoff,2);
    assert.equal(repaired.SB_DOC.sceneNotes[2],'Unlock the gate.');
    assert.deepEqual(repaired.STRUCTURE.scenes[0].parts,[{from:'s0003'}]);
    const [a,b] = ['A','B'].map(letter => sceneParts.partView(repaired,1,letter));
    assert.deepEqual(b.SCENES[2].visual.frames.storyboardKeyframes.map(pin=>pin.startFrame),[0,47]);
    assert.equal(a.STRUCTURE.scenes[0].frames.end,'last.png');
    assert.equal(a.STRUCTURE.scenes[0].videoDirection.keyframes,undefined);
    assert.deepEqual(b.STRUCTURE.scenes[0].videoDirection.keyframes,[{frame:24,path:'first.png'}]);
    assert.deepEqual([...a.SCENES.slice(0,2),b.SCENES[2]].map(card=>[card.scene,card.timeline.startFrame,card.timeline.endFrame]),[[1,0,24],[1,24,48],[1,0,48]]);
  });
  it('story_scene parts mark where each model call starts and never move the scene', () => {
    const dir = tmp();
    writeStorySequences({path:dir, primaryHookType:'in_medias_res', sequences:[{id:'q1',title:'The key',purpose:'Follow the key'}]});
    const scene = {sequence:'q1',no:1,place:'Hall',time:'Day',event:'The key changes hands',summary:'Three people pass a key.'};
    writeStoryScenes({path:dir,scenes:[scene,{...scene,no:2}]});
    writeStoryShots({path:dir,shots:[1,1,1,2].map(no=>({scene:no,place:'Hall',summary:'The key moves on.'}))});
    for (const from of ['s0001','s0004']) assert.throws(()=>writeStoryScenes({path:dir,scenes:[{...scene,parts:[{from}]}]}),/scene_part_boundary/);
    writeStoryScenes({path:dir,scenes:[{...scene,parts:[{from:'s0003'}]}]});
    writeStoryScenes({path:dir,scenes:[scene]});
    const win = readBoard(dir).win;
    assert.deepEqual(win.STRUCTURE.scenes[0].parts,[{from:'s0003'}]);
    assert.deepEqual(win.SCENES.map(card=>card.scene),[1,1,1,2]);
    writeStoryScenes({path:dir,scenes:[{...scene,parts:null}]});
    assert.equal(readBoard(dir).win.STRUCTURE.scenes[0].parts,undefined);
  });
  it('characters wait for a complete story; lines wait for the shot\'s characters', () => {
    const dir = tmp();
    writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: '발단', purpose: '만남' }] });
    writeStoryScenes({ path: dir, scenes: [1, 2].map((no) => ({ sequence: 'q1', no, place: '숲', time: '낮', event: 'e', summary: '씬 ' + no })) });
    writeStoryShots({ path: dir, shots: [{ scene: 1, place:'숲', summary: 'a', feel:'Concern',info:'Mina looks up.' }] });
    castFile(dir, ['mina', 'joon', 'narrator'], { voiceOnly: ['narrator'] });
    assert.throws(() => writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina'] }] }), /story_order.*scene 2 has no shot/);
    writeStoryShots({ path: dir, shots: [{ scene: 2, place:'숲', summary: 'b', feel:'Dread',info:'The sun has set.' }] });
    assert.throws(() => writeShotDialogue({ path: dir, shots: [{ id: 's0001', lines: [{ speaker: 'mina', tts: '안녕' }] }] }), /story_order/);
    assert.throws(() => writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['ghost'] }] }), /cast_unknown/);
    assert.throws(() => writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['narrator'] }] }), /cast_voice_only/);
    // A story-first board takes its cast from cast.json alone, and every entry keeps its identity and panels.
    applyStoryboard({ path: dir, draft: true, globals: { SB_DOC: { characters: [{ id: 'ghost' }] } } });
    assert.throws(() => writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['ghost'] }] }), /cast_unknown/);
    rmSync(join(dir, 'assets/characters/joon/identity.md'));
    assert.throws(() => writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina'] }] }), /cast_source_missing: joon/);
    assert.throws(() => writeShotDialogue({ path: dir, shots: [{ id: 's0001', lines: [{ speaker: 'mina', tts: '안녕' }] }] }), /cast_source_missing: joon/);
    castFile(dir, ['mina', 'joon', 'narrator'], { voiceOnly: ['narrator'] });
    // An older snapshot keyed by id reads the same.
    const keyed = Object.fromEntries(JSON.parse(readFileSync(join(dir, 'cast.json'), 'utf8')).characters.map(({ id, ...rest }) => [id, rest]));
    writeFileSync(join(dir, 'cast.json'), JSON.stringify({ characters: keyed }));
    writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina'] }, { id: 's0002', characters: [] }] });
    assert.throws(() => writeShotDialogue({ path: dir, shots: [{ id: 's0001', lines: [{ speaker: 'joon', tts: '야', delivery: 'on_screen' }] }] }), /story_order/);
    const rejected = writeShotDialogue({path:dir,shots:[{id:'s0001',lines:[{speaker:'mina',tts:'Hello.',acting:{direction:'Brightly.'}},{speaker:'narrator',tts:'That night.',acting:{direction:'Solemnly.'}}]}]});
    assert.equal(rejected.written,false);
    assert.ok(rejected.findings.some(issue => issue.code === 'shot_multiple_speakers'));
    const thought = { id: 'private', speaker: 'mina', voiceoverKind: 'inner_thought', tts: 'She knows.', acting:{direction:'Whisper.'} };
    const writeLine = line => writeShotDialogue({path:dir, shots:[{id:'s0001',lines:[line]}]});
    const savedLine = () => readBoard(dir).win.SCENES[0].narration[0];
    writeLine(thought);
    assert.equal(savedLine().delivery, 'voiceover');
    writeLine({id:'private',speaker:'mina',tts:'She already knows.'});
    assert.equal(savedLine().voiceoverKind, 'inner_thought');
    assert.throws(() => writeLine({...thought, delivery:'on_screen'}), /requires voiceover/);
    writeLine({id:'private',speaker:'mina',tts:'She knows.',delivery:'on_screen'});
    assert.equal(savedLine().voiceoverKind, undefined);
    const twoSentences = writeShotDialogue({path:dir,shots:[{id:'s0001',lines:[{speaker:'mina',tts:'안녕',acting:{direction:'Warmly.'}},{speaker:'mina',tts:'괜찮아?',acting:{direction:'Softly.'}}]}]});
    assert.equal(twoSentences.written,false);
    assert.ok(twoSentences.findings.some(f => f.code === 'shot_multiple_sentences'));
    writeShotDialogue({ path: dir, shots: [{ id: 's0001', lines: [{ speaker: 'mina', tts: '괜찮아?', acting:{direction:'Softly.'} }] }, { id: 's0002', lines: [{ speaker: 'narrator', tts: '그날 밤.', acting:{direction:'Solemnly.'} }] }] });
    const shot = readBoard(dir).win.SCENES[0];
    assert.deepEqual(shot.visual.character, ['mina']);
    assert.deepEqual(shot.narration.map((l) => [l.id, l.speaker, l.delivery]), [['s0001-l1', 'mina', 'on_screen']]);
    const recast = writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['joon'] }] });
    assert.equal(recast.written, true);
    assert.deepEqual(recast.findings.filter((f) => f.where === 's0001' && !f.code).map((f) => f.level), ['warn']);
    assert.deepEqual(readBoard(dir).win.SCENES[0].narration.map((l) => [l.speaker, l.delivery]), [['mina', 'off_screen']]);
    const back = writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina'] }] });
    assert.ok(back.findings.some((f) => f.where === 's0001' && /off_screen lines/.test(f.what)));
    const bad = (patch) => applyStoryboard({ path: dir, draft: true, dryRun: true, ...patch }).findings.filter((f) => f.level === 'bad').map((f) => f.what);
    assert.match(bad({ shotsById: [{ id: 's0001', shot: { ...shot, visual: {} } }] }).join(), /story_order: lines before characters/);
    assert.match(bad({ insertShots: [{ after: 0, shots: [{ type: 'points', title: 'no story' }] }] }).join(), /story_order: no summary/);
  });
});

describe('music is decided scene by scene', () => {
  // Three scenes in one sequence whose question scene 2 answers; shots s0001 · s0002 s0003 · s0004.
  const outline = (dir = tmp()) => {
    writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: '발단', purpose: '만남', question: '편지는 누가 썼나', payoff: 2 }] });
    writeStoryScenes({ path: dir, scenes: [1, 2, 3].map((no) => ({ sequence: 'q1', no, place: '숲', time: '낮', event: 'e', summary: '씬 ' + no })) });
    writeStoryShots({ path: dir, shots: [{ scene: 1, place:'숲', summary: 'a' }, { scene: 2, place:'숲', summary: 'b' }, { scene: 2, place:'숲', summary: 'c' }, { scene: 3, place:'숲', summary: 'd' }] });
    return dir;
  };
  const tension = { name: 'tension', identity:{roles:['ostinato']}, direction: { instruments:'Low strings', tempo:'76 BPM', dialogueSpace:'Leave room for speech' }, reason: '오해가 깊어진다' };

  it('places suspense from the viewer perspective and reuses the returning threat', () => {
    const root = tmp(), dir = join(root,'storyboard');
    mkdirSync(dir);
    outline(dir);
    const identity = {roles:['leitmotif','ostinato'], motifSubject:'The unseen shark'};
    const cue = {...tension,identity};
    const spot = {scenes:[2],decision:'score',cue:'tension',reason:'Let the audience anticipate the threat',
      perspective:'The viewer sees the empty water',audienceChange:'Only the viewer expects an attack'};
    const place = extra => writeStoryMusic(storyMusicSchema.parse({path:dir,cues:[cue],spots:[{...spot,...extra}]}));
    assert.throws(() => place({}), /coverage/);
    assert.throws(() => place({coverage:'whole_scene',perspective:undefined}), /perspective/);
    assert.equal(storyMusicSchema.safeParse({path:dir,cues:[{...cue,identity:{roles:['leitmotif']}}]}).success,false);
    assert.throws(() => writeStoryMusic(storyMusicSchema.parse({path:dir,cues:[{...cue,identity:{roles:['stinger']}}],
      spots:[{...spot,coverage:'whole_scene'}]})), /stinger/);
    const once = place({id:'fin',trigger:'A ripple crosses the empty sea',start:{shotId:'s0002',atSeconds:0.2},end:{shotId:'s0003',atSeconds:1}});
    const returned = place({scenes:[3],coverage:'whole_scene',section:'the closing bars'});
    // A motif heard once has not returned yet; the second span answers the report.
    assert.ok(once.findings.some(f => f.code === 'leitmotif_once'));
    assert.ok(!returned.findings.some(f => f.code === 'leitmotif_once'));
    // The result reads each span back, and the bars a return names reach the brief.
    const [first, second] = [2, 3].map(no => returned.spotting.scenes.find(scene => scene.scene === no).plays[0]);
    assert.deepEqual([first.span, first.placement, first.bars, second.placement, second.bars, Array.isArray(second.underLines)], ['beat-2-fin', 'measured', "from the recording's first bar", 'whole scene', 'the closing bars', true]);
    assert.deepEqual(returned.spotting.planned, []);
    // On whole shots with a trigger a span is a plan until its take is measured; a brief in another script is reported.
    const plan = writeStoryMusic(storyMusicSchema.parse({path:outline(),cues:[{...cue,identity:{...identity,motifSubject:'보이지 않는 상어'}}],
      spots:[{...spot,id:'fin',trigger:'A ripple crosses the empty sea',start:{shotId:'s0002',atSeconds:0},end:{shotId:'s0003',atSeconds:'end'}}]}));
    assert.deepEqual([plan.spotting.planned, plan.findings.some(f => f.code === 'music_brief_language')], [['beat-2-fin'], true]);
    assert.ok(!returned.findings.some(f => f.code === 'music_brief_language'));
    assert.match(returned.spotting.cues[0].aceBrief, /Sections of the one recording, in story order: \(1\) the opening bars; \(2\) the closing bars\./);
    const board = readBoard(dir).win;
    assert.deepEqual(board.MUSIC.tension.identity,identity);
    assert.deepEqual(board.MUSIC.$timeline.map(s=>s.cue),['tension','tension']);
    assert.equal(board.MUSIC.$timeline[0].perspective,spot.perspective);
    assert.equal(board.MUSIC.$timeline[0].start.atSeconds,0.2);
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','sine=duration=9',join(dir,'approved.wav')]);
    const recording={songId:'so_theme',file:'approved.wav',sha256:createHash('sha256').update(readFileSync(join(dir,'approved.wav'))).digest('hex')};
    const attach = auditions => writeStoryMusic(storyMusicSchema.parse({path:dir,cues:[{name:'tension',recording}],
      replacePassages:{expectedBoardSha256:returned.spotting.boardSha256},auditions}));
    assert.throws(()=>attach([]),/audition/);
    const uses=returned.spotting.intentTrace.passages.map((p,i)=>({
      spanId:p.id,observedOffset:0,sha256:recording.sha256,songId:recording.songId,heard:'The pulse holds.',
      use:i?'replay':'statement',clock:p.rows.map(({shotId})=>({shotId,durationSeconds:4}))
    }));
    assert.throws(()=>attach([uses[0],{...uses[1],use:'variation'}]),/different bars/);
    const selected=attach(uses);
    assert.deepEqual(selected.spotting.intentTrace.passages.map(p=>p.selection),['auditioned','auditioned']);
    const work = join(root,'.work'), render = join(work,'work');
    mkdirSync(render,{recursive:true});
    const spans = selected.spotting.intentTrace.passages.map(p=>({id:p.id,auditionId:p.evidenceId,auditionClock:p.audition.clock}));
    const renderPlan = JSON.stringify({spans}), edit = '1\t4\n2\t4';
    const sha = text => createHash('sha256').update(text).digest('hex');
    writeFileSync(join(work,'music-timeline.json'),renderPlan);
    writeFileSync(join(render,'edit-timeline.tsv'),edit);
    writeFileSync(join(render,'music-timeline-resolved.json'),JSON.stringify({spans,planSha256:sha(renderPlan),renderedClockSha256:sha(edit)}));
    const timing = () => writeStoryMusic({path:dir}).spotting.intentTrace.passages.map(p=>p.timing);
    assert.deepEqual(timing(),['rendered','rendered']);
    uses[1].clock[0].durationSeconds = 5;
    writeStoryMusic(storyMusicSchema.parse({path:dir,replacePassages:{expectedBoardSha256:readBoard(dir).sha256},auditions:uses}));
    assert.deepEqual(timing(),['rendered','provisional']);
    assert.throws(()=>writeStoryMusic({path:dir,cues:[cue]}),/protected/);
    const attached = readBoard(dir).win.MUSIC.tension;
    assert.deepEqual(attached.identity,identity);
    assert.deepEqual(attached.direction,tension.direction);
    assert.deepEqual(attached.recording,recording);
    assert.equal(writeStoryMusic({path:dir}).spotting.cues[0].source,'ace');
    const lyria = {...recording,provider:'lyria',model:'lyria-4'};
    assert.deepEqual(storyMusicSchema.parse({path:dir,cues:[{name:'tension',recording:lyria}]}).cues[0].recording,lyria);
    const legacyBoard = readBoard(dir).win;
    legacyBoard.SCENES[1].edit={post:0.2};
    writeFileSync(join(dir,'scenes.js'),serializeBoard(legacyBoard));
    const edits=writeStoryMusic({path:dir}).spotting.intentTrace.passages;
    assert.deepEqual(edits.map(p=>p.selection),['unverified','auditioned']);
    legacyBoard.MUSIC.tension = {prompt:'Strings',reason:'An archived score'};
    writeFileSync(join(dir,'scenes.js'),serializeBoard(legacyBoard));
    assert.equal(writeStoryMusic({path:dir}).spotting.cues[0].source,'legacy_unknown');
  });

  it('holds an audition to the joined film it was heard with, and keeps the words of a song beside the brief', () => {
    const root = tmp(), dir = join(root, 'storyboard'), tool = join(import.meta.dirname, '../../skills/join-cut-videos/references/join-takes.mjs');
    mkdirSync(dir);
    outline(dir);
    // Every shot gets a two-second take; somebody speaks in the first one only.
    const board = readBoard(dir).win;
    board.SCENES.forEach((shot, i) => Object.assign(shot, { visual: { ...shot.visual, clip: `t${i}.mp4` }, sound: { audioSource: 'video' }, ...(i ? {} : { narration: [{ tts: 'Hello.' }] }) }));
    writeFileSync(join(dir, 'scenes.js'), serializeBoard(board));
    for (const i of [0, 1, 2, 3]) execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=64x96:rate=24:duration=2', '-f', 'lavfi', '-i', 'sine=300:duration=2', '-pix_fmt', 'yuv420p', join(dir, `t${i}.mp4`)]);
    const run = (...args) => assert.equal(spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8' }).status, 0, args[0]);
    mkdirSync(join(root, 'output'));
    run('draft', root, join(root, 'output/film.json'), '1-3'); run('render', join(root, 'output/film.json'), join(root, 'output/film.mp4'));
    const recut = JSON.parse(readFileSync(join(root, 'output/film.json'), 'utf8')); recut.cuts[0].out = 12;      // the same takes, the first one shorter
    writeFileSync(join(root, 'output/recut.json'), JSON.stringify(recut)); run('render', join(root, 'output/recut.json'), join(root, 'output/recut.mp4'));

    const film = 'output/film.receipt.json', lyrics = '비가 와요\n문을 열어요';
    const song = { name: 'song', identity: { roles: ['feature'] }, direction: { style: '1970s Seoul trot ballad', vocal: 'A tired woman, close and dry' }, lyrics, reason: 'The walk home is hers' };
    const spot = { decision: 'score', cue: 'song', coverage: 'whole_scene', reason: 'The song carries the walk', perspective: 'The viewer walks with her', audienceChange: 'The viewer hears what she lost' };
    const write = args => writeStoryMusic(storyMusicSchema.parse({ path: dir, ...args }));
    const codes = result => result.findings.map(f => f.code);
    assert.ok(codes(write({ cues: [song], spots: [{ ...spot, scenes: [1] }] })).includes('song_over_lines'));
    const placed = write({ film, spots: [{ scenes: [1], decision: 'none', reason: 'Her line is enough' }, { ...spot, scenes: [3] }] });
    assert.ok(!codes(placed).includes('song_over_lines'));
    const [passage] = placed.spotting.intentTrace.passages, brief = placed.spotting.cues[0].aceBrief;
    assert.deepEqual([placed.spotting.clock.source, passage.filmSeconds, passage.clock], ['joined film', 2, [{ shotId: 's0004', durationSeconds: 2 }]]);
    assert.match(brief, /^Style: 1970s Seoul trot ballad\. .*Sung: A tired woman, close and dry\. The words are supplied as lyrics\.$/);
    assert.equal(readBoard(dir).win.MUSIC.song.lyrics, lyrics);
    // A cue written again without words has none, and words cannot ride in with a recording.
    assert.equal(storyMusicSchema.safeParse({ path: dir, cues: [{ name: 'song', lyrics }] }).success, false);
    write({ cues: [{ ...song, lyrics: undefined, direction: { style: song.direction.style } }] });
    assert.equal(readBoard(dir).win.MUSIC.song.lyrics, undefined);

    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=duration=9', join(dir, 'approved.wav')]);
    const recording = { songId: 'so_song', file: 'approved.wav', sha256: createHash('sha256').update(readFileSync(join(dir, 'approved.wav'))).digest('hex') };
    const heard = { spanId: passage.id, observedOffset: 0, sha256: recording.sha256, songId: recording.songId, heard: 'The voice enters on the first step.', use: 'statement' };
    const attach = (audition, cut) => write({ cues: [{ name: 'song', recording }], replacePassages: { expectedBoardSha256: readBoard(dir).sha256 }, auditions: [audition], ...(cut ? { film: cut } : {}) });
    assert.throws(() => attach(heard), /name the joined film/);
    assert.throws(() => attach({ ...heard, clock: [{ shotId: 's0004', durationSeconds: 4 }] }, film), /differs from output\/film\.receipt\.json/);
    const [kept] = attach(heard, film).spotting.intentTrace.passages;
    assert.deepEqual([kept.selection, kept.audition.clock, typeof kept.audition.film, kept.film], ['auditioned', [{ shotId: 's0004', durationSeconds: 2 }], 'string', undefined]);
    // Another cut of the same takes: the audition keeps its clock for the build, and the report asks for a new listen.
    const other = writeStoryMusic({ path: dir, film: 'output/recut.receipt.json' });
    assert.deepEqual([other.spotting.intentTrace.passages[0].film, other.spotting.intentTrace.passages[0].selection, codes(other).includes('audition_other_cut')], ['changed', 'auditioned', true]);
  });

  it('keeps the evidence id of an audition when the ACE brief is reworded', () => {
    // These ids were computed before the brief was reordered on 2026-12-24. Every saved audition is filed under such an id.
    const board = { SCENES: [{ id: 's0001', scene: 1, duration: 4, narration: [{ tts: 'Hello' }] }, { id: 's0002', scene: 2, duration: 4 }],
      MUSIC: { bed: { identity: { roles: ['underscore', 'leitmotif'], motifSubject: 'the king' }, direction: { mood: 'Wary', instruments: 'Felt piano', tempo: '72 BPM', shape: 'Rises once', dialogueSpace: 'Leave room' } },
        $timeline: [{ id: 'a', cue: 'bed', start: { shotId: 's0001', atSeconds: 0 }, end: { shotId: 's0001', atSeconds: 'end' } },
          { id: 'b', cue: 'bed', section: 'the closing bars', start: { shotId: 's0002', atSeconds: 0 }, end: { shotId: 's0002', atSeconds: 'end' } }] } };
    const { passageEvidence } = createRequire(import.meta.url)('../../skills/_shared/music-evidence.js');
    assert.deepEqual(passageEvidence(board, tmp(), []).trace.passages.map(p => p.evidenceId),
      ['cb35c7d7bc39a14f7a8ccb06af4d9a2d75ba3c35ac679b1249b1312cdd6e783a', '0af31d079954c45c8881501d3021831be7b8e134c4508bc7c6f3220bffbd7afe']);
  });

  it('warns on missing direction.style and skips copied drafts when listing earlier episodes', () => {
    const channel = tmp(), episodes = join(channel, 'episodes');
    const makeEp = (name, style, recorded = false) => {
      const dir = join(episodes, name, 'storyboard');
      mkdirSync(dir, { recursive: true });
      outline(dir);
      const board = readBoard(dir).win;
      board.MUSIC = {
        theme: { identity: { roles: ['underscore'] }, direction: { ...(style ? { style } : {}), instruments: 'Upright bass' },
          ...(recorded ? { recording: { songId: 'so_' + name, file: 'a.wav', sha256: 'a'.repeat(64) } } : {}) },
        $timeline: [{ id: 'scene-1', cue: 'theme', coverage: 'whole_scene', perspective: 'viewer', audienceChange: 'shift',
          reason: 'sets pace', start: { shotId: 's0001', atSeconds: 0 }, end: { shotId: 's0001', atSeconds: 'end' } }],
      };
      writeFileSync(join(dir, 'scenes.js'), serializeBoard(board));
      return dir;
    };
    makeEp('ep01', '1960s Tokyo jazz trio', true);
    makeEp('ep02', '1980s synth funk', true);
    makeEp('ep02-copy', '1980s synth funk', false);
    makeEp('ep02-copy2', '1980s synth funk', false);
    const current = makeEp('ep03', undefined, false);
    const report = writeStoryMusic({ path: current });
    assert.ok(report.findings.some(f => f.code === 'music_style_missing'));
    const earlierEpisodes = report.spotting.earlier.map(row => row.episode);
    assert.deepEqual(earlierEpisodes.sort(), ['ep01', 'ep02']);
  });

  it('keeps independently timed beats in one scene and removes every owned beat when the scene goes dry', () => {
    const dir = outline(), point = atSeconds => ({shotId:'s0002',atSeconds});
    const beat = {scenes:[2], decision:'score', perspective:'listener', audienceChange:'The listener recognizes the letter', cue:'tension', reason:'Attention shifts to the speaker',
      id:'entrance', trigger:'One second before the first word', start:point(0.2), end:point(1.7),
      fadeInSeconds:0, fadeOutSeconds:0.5, gain:[{atSeconds:0,gainDb:0},{atSeconds:1,gainDb:-8}]};
    const write = (spots,cues) => writeStoryMusic(storyMusicSchema.parse({path:dir,spots,cues}));
    write([beat], [tension]);
    write([{...beat,id:'reply',start:point(3),end:point(4.5)}]);
    write([{...beat,start:point(0.3)}]);
    const rows = readBoard(dir).win.MUSIC.$timeline;
    assert.equal(rows.length,2);
    assert.equal(rows.find(row=>row.id==='beat-2-entrance').start.atSeconds,0.3);
    assert.deepEqual(rows.find(row=>row.id==='beat-2-reply').gain,beat.gain);
    assert.throws(()=>write([{...beat,trigger:undefined}]),/trigger/);
    assert.throws(()=>write([{...beat,gainDb:1}]),/gain curve/);
    const synced={...beat, start:undefined,end:undefined,fadeOutSeconds:undefined, gain:undefined,
      sync:{shotId:'s0002',atSeconds:2.4,leadSeconds:1,releaseSeconds:0.5}};
    write([synced]);
    const placed=readBoard(dir).win.MUSIC.$timeline.find(row=>row.id==='beat-2-entrance');
    assert.deepEqual([placed.start,placed.end,placed.fadeOutSeconds],[point(1.4),point(2.9),0.5]);
    assert.throws(()=>write([{...synced,sync:{...synced.sync,atSeconds:0.25}}]),/crosses a cut/);
    assert.throws(()=>write([{scenes:[2],decision:'none',reason:'Dry'}]),/replacePassages/);
    writeStoryMusic({path:dir,replacePassages:{expectedBoardSha256:readBoard(dir).sha256,
      removeIds:['beat-2-entrance','beat-2-reply'],dryDecisions:[{scene:2,decision:'none',reason:'Dry'}]}});
    assert.deepEqual(readBoard(dir).win.MUSIC.$timeline,[]);
    writeStoryMusic(storyMusicSchema.parse({path:dir,replacePassages:{
      expectedBoardSha256:readBoard(dir).sha256,upserts:[synced]}}));
    const [passage]=readBoard(dir).win.MUSIC.$timeline;
    assert.deepEqual([passage.id,passage.start,passage.end],['entrance',point(1.4),point(2.9)]);
  });

  it('retains both cross-scene owners and refuses stale or conflicting partial updates',()=>{
    const dir=outline(), point=(shotId,atSeconds)=>({shotId,atSeconds});
    const x={id:'X',scenes:[1,2],decision:'score',cue:'tension',perspective:'listener',audienceChange:'Danger',
      trigger:'Latch',reason:'Warn early',start:point('s0001',1),end:point('s0002',2)};
    const y={...x,id:'Y',scenes:[2,3],reason:'Release',start:point('s0002',3),end:point('s0004',1)};
    const apply=(edit,cues)=>writeStoryMusic(storyMusicSchema.parse({path:dir,cues,
      replacePassages:{expectedBoardSha256:readBoard(dir).sha256,...edit}}));
    const before=readBoard(dir).sha256;
    apply({upserts:[y,x]},[tension]);
    const now=readBoard(dir);
    assert.deepEqual(now.win.STRUCTURE.scenes.map(s=>s.music.spans),[['X'],['X','Y'],['Y']]);
    assert.throws(()=>apply({expectedBoardSha256:before,removeIds:['X']}),/head_moved/);
    assert.throws(()=>apply({removeIds:['X']}),/emptied/);
    assert.throws(()=>apply({dryDecisions:[{scene:2,decision:'none',reason:'dry'}]}),/conflicts/);
    assert.throws(()=>apply({upserts:[{...y,start:point('s0002',1)}]}),/overlap/);
    assert.equal(readBoard(dir).sha256,now.sha256);
    apply({removeIds:['X'],dryDecisions:[{scene:1,decision:'none',reason:'dry'}]});
    const updated=readBoard(dir).win;
    assert.equal(updated.STRUCTURE.scenes[1].music.reason,'Release');
    assert.deepEqual(updated.MUSIC.$timeline,[now.win.MUSIC.$timeline[1]]);
  });

  it('a scene replaced through storyboard_apply keeps the music decision story_music recorded', () => {
    const dir = outline();
    writeStoryMusic(storyMusicSchema.parse({ path: dir, spots: [{ scenes: [1], decision: 'none', reason: '대사만 듣게 한다' }] }));
    applyStoryboard({ path: dir, draft: true, scenes: [{ no: 1, place: '숲', time: '밤', event: 'e', summary: '씬 1', out: '문이 닫힌다' }] });
    const first = readBoard(dir).win.STRUCTURE.scenes.find((s) => s.no === 1);
    assert.deepEqual([first.time, first.music], ['밤', { decision: 'none', reason: '대사만 듣게 한다' }]);
  });

});

describe('clichés are chosen for the story and recorded on the board', () => {
  const lib = createRequire(import.meta.url)('../../skills/storyboard/references/cliches.js');
  const entries = lib.catalog().items;
  const plain = entries.find((item) => item.layer === 'device' && !item.caution && !item.quote && !item.analysis);
  const recorded = (dir) => readBoard(dir).win.CLICHES;

  it('on a type that recommends, a cliché enters the story only with the user\'s pick', () => {
    const dir = tmp();
    // The board's PRODUCTION as the episode snapshot hands it over: the type and the channel's saved choice.
    const type = (production) => { const { win, header } = readBoard(dir); writeFileSync(join(dir, 'scenes.js'), serializeBoard({ ...win, PRODUCTION: production }, header)); };
    writeStorySequences({ path: dir, language: 'en', primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: 'Intro', purpose: 'what it is' }] });
    type({ videoType: { id: 'explainer' } });
    assert.equal(recorded(dir), undefined, 'no open record on a type that only recommends');
    assert.throws(() => writeStoryCliches({ path: dir, uses: [{ id: plain.id }] }), /cliche_user_choice: this episode recommends clichés/);
    assert.equal(recorded(dir), undefined, 'a refused call writes nothing');

    const offered = writeStoryCliches({ path: dir, uses: [{ id: plain.id, offered: true }] });
    assert.deepEqual([offered.cliches.mode, offered.cliches.decision], ['offer', 'offer']);
    // An English story takes the catalogue's English name; a recommendation carries no basis.
    assert.deepEqual(recorded(dir).uses, [{ id: plain.id, name: plain.en, layer: plain.layer, need: plain.needs[0], offered: true }]);
    assert.match(offered.board.find((line) => line.startsWith('clichés:')), /none applied, 1 offered/);

    // The user picked it. A later revision of that use needs no second pick.
    writeStoryCliches({ path: dir, uses: [{ id: plain.id }], basis: 'user' });
    assert.deepEqual([recorded(dir).uses[0].basis, recorded(dir).uses[0].offered], ['user', undefined]);
    writeStoryCliches({ path: dir, uses: [{ id: plain.id, shift: 'the one who hides it is the father' }] });
    assert.deepEqual([recorded(dir).uses[0].shift, recorded(dir).uses[0].basis], ['the one who hides it is the father', 'user']);

    // The channel's saved choice overrides the type: off refuses the same way, on applies as the user's standing pick.
    type({ videoType: { id: 'drama' }, clicheUse: 'off' });
    assert.throws(() => writeStoryCliches({ path: dir, uses: [{ name: 'a borrowed umbrella' }] }), /cliche_user_choice: the channel's saved choice/);
    type({ videoType: { id: 'explainer' }, clicheUse: 'on' });
    writeStoryCliches({ path: dir, uses: [{ name: 'a borrowed umbrella' }] });
    assert.equal(recorded(dir).uses.find((use) => use.name === 'a borrowed umbrella').basis, 'user');

    // Nor can the saved choice be turned on from the board: a PRODUCTION patch keeps the value the snapshot gave.
    type({ videoType: { id: 'explainer' } });
    const forged = applyStoryboard({ path: dir, draft: true, globals: { PRODUCTION: { videoType: { id: 'explainer' }, clicheUse: 'on' } } }, { outline: true });
    assert.deepEqual([forged.findings.some((f) => f.code === 'cliche_choice_kept'), readBoard(dir).win.PRODUCTION.clicheUse], [true, undefined]);
    assert.throws(() => writeStoryCliches({ path: dir, uses: [{ name: 'another' }] }), /cliche_user_choice/);
    // A type change for one episode stays possible, since the user may ask for it; the write says what it does to clichés.
    const retyped = applyStoryboard({ path: dir, draft: true, globals: { PRODUCTION: { videoType: { id: 'drama' } } } }, { outline: true });
    assert.deepEqual([retyped.findings.some((f) => f.code === 'cliche_mode_changed'), writeStoryCliches({ path: dir }).cliches.mode], [true, 'apply']);
    // A change that leaves the mode alone says nothing.
    const same = applyStoryboard({ path: dir, draft: true, globals: { PRODUCTION: { videoType: { id: 'comedy' } } } }, { outline: true });
    assert.equal(same.findings.some((f) => f.code === 'cliche_mode_changed'), false);
    type({ videoType: { id: 'explainer' } });

    // storyboard_apply cannot put an applied use on the board: story_cliche owns the record. The block carried unchanged passes.
    const before = recorded(dir);
    assert.throws(() => applyStoryboard({ path: dir, draft: true, globals: { CLICHES: { version: 1, uses: [{ id: plain.id, name: 'unpicked' }] } } }, { outline: true }), /cliche_record/);
    assert.equal(applyStoryboard({ path: dir, draft: true, globals: { CLICHES: { uses: before.uses, version: before.version } } }, { outline: true }).written, true);
    assert.deepEqual(recorded(dir), before);
    // A hand-edited file is not refused, so it is reported: the use with no pick is named by the tool and by every board write.
    const file = join(dir, 'scenes.js');
    writeFileSync(file, readFileSync(file, 'utf8') + `window.CLICHES = ${JSON.stringify({ version: 1, uses: [{ id: plain.id, name: 'hand edit' }] })};\n`);
    assert.deepEqual(writeStoryCliches({ path: dir }).findings.filter((f) => f.code === 'cliche_unpicked').map((f) => f.where), [`#${plain.id} hand edit`]);
    assert.match(applyStoryboard({ path: dir, draft: true, globals: { THEME: { accent: '#123456' } } }, { outline: true }).board.join('\n'), /is in the story without the user's pick/);
  });

});

describe('icon attributes come after every shot\'s characters', () => {
  // A story-first board with two shots in one scene and mina in the cast.
  const storyBoard = (secondScene = false) => {
    const dir = tmp();
    writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: '발단', purpose: '만남' }] });
    const prior = readBoard(dir);
    delete prior.win.STORY.sceneCameraVersion;
    writeFileSync(prior.file,serializeBoard(prior.win,prior.header));
    writeStoryScenes({ path: dir, scenes: (secondScene ? [1, 2] : [1]).map(no => ({ sequence: 'q1', no, place: '숲', time: '낮', event: 'e', summary: '씬' })) });
    writeStoryShots({ path: dir, shots: [{ scene: 1, place:'숲', summary: 'a',feel:'Anxiety',info:'The trail ends here.' }, { scene: secondScene ? 2 : 1, place:'숲', summary: 'b',feel:'Relief',info:'The exit comes into sight.' }] });
    castFile(dir, ['mina']);
    return dir;
  };
  it('shot_icons reads a null image plan as an omitted one and refuses a row that says nothing else', async () => {
    const [nulls, omitted, empty] = [storyBoard(), storyBoard(), storyBoard()];
    const shots = ['s0001', 's0002'].map(id => ({ id, size: 'ms', angle: 'eye' }));
    for (const path of [nulls, omitted, empty]) writeShotCharacters({ path, shots: shots.map(({ id }) => ({ id, characters: ['mina'] })) });
    const result = await ROUTES.shot_icons({ path: nulls, shots: shots.map(row => ({ ...row, frames: null, depth: null })) });
    await ROUTES.shot_icons({ path: omitted, shots });
    assert.match(result.content.at(-1).text, /^Input normalized: .*shots\.0\.frames/);
    assert.deepEqual(readBoard(nulls).win.SCENES, readBoard(omitted).win.SCENES);
    const before = readBoard(empty).sha256;
    await assert.rejects(ROUTES.shot_icons({ path: empty, shots: [{ id: 's0001', frames: null }] }), /shots\.0\.frames/);
    await assert.rejects(ROUTES.shot_icons({ path: empty, shots: [{ id: 's0001', size: null }] }), /shots\.0\.size/);
    assert.equal(readBoard(empty).sha256, before);
  });
  it('a replacement scene cannot be cleared with null while a patch can clear a field', async () => {
    const dir = storyBoard(), scene = { sequence: 'q1', no: 1, place: '숲', time: '낮', event: 'e', summary: '씬', exitTransition: { transition: 'end' } };
    const before = readBoard(dir), write = extra => ROUTES.storyboard_scene({ path: dir, scenes: [{ ...scene, ...extra }] });
    await assert.rejects(write({ exitTransition: null }), /^Error: Invalid arguments — scenes\.0\.exitTransition: expected object, received null\..* Send the value/);
    await assert.rejects(write({ locationId: null }), /^Error: Invalid arguments — scenes\.0\.locationId: expected string, received null\..* Leave it out/);
    for (const row of [{ id: 's0001', title: 'Flat' }, { id: 's0001', patch: null }, { id: 's0001', patch: { title: 'Both' }, summary: 'x' }])
      await assert.rejects(ROUTES.storyboard_apply({ path: dir, expectedSha256: before.sha256, shotPatches: [row] }), /patch:\{shot:/);
    assert.equal(readBoard(dir).sha256, before.sha256);
    const patch = value => applyStoryboard(storyboardApplySchema.parse({ path: dir, draft: true, expectedSha256: readBoard(dir).sha256, shotPatches: [{ id: 's0001', patch: { title: value } }] }));
    patch('Exit');
    assert.equal(readBoard(dir).win.SCENES[0].title, 'Exit');
    patch(null);
    assert.equal('title' in readBoard(dir).win.SCENES[0], false);
  });
  it('stores the route on the scene and applies it to existing and later shots', () => {
    const dir = storyBoard();
    const scene = {sequence:'q1', no:1, place:'숲', time:'낮', event:'e', summary:'씬', exitTransition:{transition:'end'}};
    const render = {mode:'motion_html', purpose:'motion_explanation', reason:'Show the order of the handoffs.'};
    assert.ok(writeStoryScenes({path:dir, scenes:[{...scene, render}]}).written);
    assert.ok(writeStoryShots({path:dir, shots:[{scene:1, place:'숲', summary:'c'}]}).written);
    const board = readBoard(dir);
    assert.deepEqual(board.win.SCENES.map(card => card.shot.render), [render, render, render]);
    assert.equal(readFileSync(board.file, 'utf8').split('"motion_html"').length - 1, 1);
    assert.ok(writeStoryScenes({path:dir, scenes:[scene]}).written);
    const revised = {mode:'generated_video'};
    assert.ok(applyStoryboard({path:dir, draft:true, scenes:[{no:1, render:revised}]}).written);
    const current = readBoard(dir);
    assert.deepEqual(current.win.STRUCTURE.scenes[0], {...board.win.STRUCTURE.scenes[0], render:revised});
    assert.deepEqual(current.win.SCENES.map(card => card.shot.render), [revised, revised, revised]);
    const first = current.win.SCENES[0];
    assert.throws(() => applyStoryboard({path:dir, draft:true, shotsById:[{id:first.id, shot:{
      ...first, shot:{...first.shot, render:{mode:'still_camera'}}}}]}), /scene_render_conflict/);
    assert.equal(readBoard(dir).sha256, current.sha256);
  });
  it('a shot-video board asks each generated shot for its camera work and keeps call fields off its scenes', () => {
    const dir = storyBoard();
    writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina'] }, { id: 's0002', characters: [] }] });
    const video = { render: { mode: 'generated_video', reason: 'continuous action' }, size: 'ms', angle: 'eye' };
    const hold = { id: 'camera.static', reason: 'The line lands on a still frame.' };
    writeShotIcons({ path: dir, shots: [{ id: 's0001', ...video, move: { id: 'camera.dolly-in', reason: 'approach the reaction' } }, { id: 's0002', ...video }] });
    const patch = input => applyStoryboard(storyboardApplySchema.parse({ path: dir, draft: true, ...input }));
    const bad = result => result.findings.filter(f => f.level === 'bad').map(f => f.code);
    const card = () => readBoard(dir).win.SCENES[0];
    // A scene board directs the camera on the scene, so a shot cannot state its own.
    const refused = patch({ shotsById: [{ id: 's0001', shot: { ...card(), shot: { ...card().shot, cameraWork: { technique: 'camera.static', reason: hold.reason } } } }] });
    assert.deepEqual(bad(refused), ['shot_camera_work']);
    // A client's preview cuts the end of a long reply, so the reason comes right after the verdict.
    assert.ok(storyboardImages.renderApply(refused).split('\n')[1].includes(refused.findings.find(f => f.level === 'bad').what));

    const jobs = join(dir, '.work/video-routing/state.json');
    mkdirSync(dirname(jobs), { recursive: true });
    writeFileSync(jobs, JSON.stringify({ jobs: { one: { planId: 'p' } } }));
    assert.throws(() => writeStoryScenes(storySceneSchema.parse({ path: dir, shotVideoVersion: 1, scenes: [] })), /shot_video_raise_unsupported: this episode already has 1 video job /);
    rmSync(jobs);
    const raised = writeStoryScenes(storySceneSchema.parse({ path: dir, shotVideoVersion: 1, scenes: [] }));
    assert.equal(raised.written, true);
    assert.deepEqual(raised.shotVideoRaise.map(row => row.undecided), [['s0001', 's0002']]);
    // A host reads the tool's text, so the report is printed there.
    assert.match(storyboardImages.renderApply(raised), /Raised to one model call per shot — 2 shots from 1 calls[\s\S]*no camera work yet \(undecided\): s0001, s0002/);
    assert.deepEqual([readBoard(dir).win.STORY.shotVideoVersion, readBoard(dir).win.STORY.sceneCameraVersion], [1, undefined]);
    assert.equal(raised.findings.find(f => f.code === 'shot_camera_required')?.level, 'warn', 'a write reports the undirected shots and still succeeds');
    // A picture is composed against the camera work of its own scene: shot_image refuses a scene with an open
    // shot before any other gate, whichever frame is asked for.
    for (const frame of ['start', 'end'])
      assert.throws(() => shotImageRequest({ path: dir, id: 's0001', frame, prompt: 'p' }), /shot_camera_required: state the camera work of s0001, s0002 .* scene 1/);

    // shot_icons states the camera work of every generated shot it touches; a hold is a choice with its reason.
    assert.throws(() => writeShotIcons({ path: dir, shots: [{ id: 's0001', size: 'cu' }] }), /shot_camera_required: state the camera work of s0001/);
    assert.throws(() => writeShotIcons({ path: dir, shots: [{ id: 's0001', move: null }] }), /shot_camera_required/);
    assert.throws(() => writeShotIcons({ path: dir, shots: [{ id: 's0001', move: { id: 'camera.dolly-in', reason: 'approach' } }] }), /shot_camera_work/);
    assert.throws(() => writeShotIcons({ path: dir, shots: [{ id: 's0001', move: { id: 'camera.static' } }] }), /shot_camera_work: shot_icons s0001 move: reason/);
    writeShotIcons({ path: dir, shots: [{ id: 's0001', move: hold }, { id: 's0002', move: { id: 'camera.dolly-in', reason: 'She leans in.', on: 'She looks up.', target: 'Mina', amplitude: 'micro', scale: 1.06 } }] });
    assert.deepEqual(card().shot.cameraWork, { technique: 'camera.static', reason: hold.reason });
    assert.deepEqual(readBoard(dir).win.SCENES[1].shot.cameraWork, { technique: 'camera.dolly-in', cue: 'She looks up.', target: 'Mina', amplitude: 'micro', scale: 1.06, reason: 'She leans in.' });
    assert.deepEqual(readStoryboard(storyboardReadSchema.parse({ path: dir })).sceneCameraPlans[0].shots.map(shot => shot.state), ['hold', 'micro']);

    // A scene keeps what its shots share. What one call needed is refused there, and the marker stays.
    assert.deepEqual(bad(patch({ scenes: [{ no: 1, parts: [{ from: 's0002' }] }] })), ['shot_video_owner']);
    assert.deepEqual(bad(patch({ scenes: [{ no: 1, directionDefaults: { cameraMoves: [] } }] })), ['shot_video_owner']);
    const sceneDirection = { openingPositions: [], emotion: 'She gives in.', stagedAction: false };
    assert.ok(!bad(patch({ dryRun: true, scenes: [{ no: 1, videoDirection: sceneDirection }] })).includes('shot_video_owner'), 'the scene keeps its arc and its staged-action decision');
    for (const call of [{ prompt: 'One prompt for the scene.' }, { h3Pacing: { seconds: 8 } }, { openingPositions: [{ character: 'mina', images: [], position: 'At the door.' }] }])
      assert.deepEqual(bad(patch({ scenes: [{ no: 1, videoDirection: { ...sceneDirection, ...call } }] })), ['shot_video_owner'], Object.keys(call)[0]);
    assert.deepEqual(bad(patch({ scenes: [{ no: 1, frames: { start: 'images/s0001.png' } }] })), ['shot_video_owner']);
    assert.deepEqual(bad(patch({ globals: { STORY: { ...readBoard(dir).win.STORY, shotVideoVersion: undefined } } })), ['shot_video_version']);
    for (const sceneCameraVersion of [2, 0])
      assert.deepEqual(bad(patch({ globals: { STORY: { ...readBoard(dir).win.STORY, sceneCameraVersion } } })), ['shot_video_version']);
    assert.throws(() => patch({ expectedSha256: readBoard(dir).sha256, imagePromptDrafts: [{ id: 's0001', role: 'scene_start', prompt: 'The forest at noon.' }] }), /shot_video_owner/);
  });

  it('a move is a camera technique on a video cut and the still effect on a still cut', () => {
    const dir = storyBoard(true);
    writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina'] }] });
    assert.throws(() => writeShotIcons({ path: dir, shots: [{ id: 's0001', size: 'ms' }] }), /story_order.*s0002 has no characters/);
    writeShotCharacters({ path: dir, shots: [{ id: 's0002', characters: [] }] });
    assert.throws(() => writeShotIcons({ path: dir, shots: [{ id: 's0001', move: { id: 'camera.low', reason: 'x' } }] }), /not a camera move/);
    writeShotIcons({ path: dir, shots: [
      { id: 's0001', render: { mode: 'generated_video', reason: 'continuous action' }, size: 'ms', angle: 'eye',
        move: { id: 'camera.dolly-in', reason: 'approach the reaction' }, depth: { mode: 'shallow', reads: 1, focus: 'eyes' },
        frames: { mode: 'reference', reason: 'MSR keeps identity' } },
      { id: 's0002', render: { mode: 'still_camera', reason: 'quiet place' }, move: { id: 'push', reason: 'settle in' } },
    ] });
    const [video, still] = readBoard(dir).win.SCENES;
    assert.deepEqual(video.shot.techniques.map((t) => t.id), ['camera.dolly-in']);
    assert.equal(video.visual.camera.movement, 'dolly in');
    assert.equal(video.visual.frames.mode, 'reference');
    assert.equal(still.shot.render.camera.effect, 'push');
    assert.equal(still.shot.techniques, undefined);
    writeShotIcons({ path: dir, shots: [{ id: 's0001', move: { id: 'camera.whip-pan', reason: 'snap to the door', target: 'the door', speed:'steady', amplitude:'large', end:'Stop at the brass latch.' }, size: 'ms', why: 'her whole reaction' }] });
    writeShotIcons({path:dir, shots:[{id:'s0001', move:{id:'camera.whip-pan', reason:'Reveal the visitor', on:'the knock'}}]});
    assert.equal(readBoard(dir).win.SCENES[0].visual.camera.speed, 'steady');
    assert.equal(readBoard(dir).win.SCENES[0].visual.camera.end, 'Stop at the brass latch.');
    assert.equal(readBoard(dir).win.SCENES[0].visual.camera.amplitude, 'large');
    writeShotIcons({ path: dir, shots: [{ id: 's0001', move: { id: 'camera.dolly-in', reason: 'approach the reaction' }, size: 'cu' }] });
    assert.deepEqual([readBoard(dir).win.SCENES[0].visual.camera, readBoard(dir).win.SCENES[0].shot.why], [{ movement: 'dolly in' }, undefined]);
    writeShotIcons({ path: dir, shots: [{ id: 's0001', move: { id: 'camera.dolly-in', reason: 'closer', target: 'her eyes' } }] });
    writeShotIcons({ path: dir, shots: [{ id: 's0001', move: { id: 'camera.dolly-in', reason: 'closer still' } }] });
    assert.equal(readBoard(dir).win.SCENES[0].visual.camera.target, 'her eyes');
    applyStoryboard({path:dir, draft:true, scenes:[
      {no:1, render:{mode:'still_camera', reason:'a held look'}},
      {no:2, render:{mode:'generated_video', reason:'the door opens'}},
    ]});
    writeShotIcons({path:dir, shots:[{id:'s0001',frames:{mode:'first', reason:'one picture'}}]});
    const [held, opened] = readBoard(dir).win.SCENES;
    assert.deepEqual([held.shot.techniques, held.visual.camera, opened.shot.render.camera], [[], undefined, undefined]);
    // An authored camera move with no technique yet is the same move: its speed and target stay.
    applyStoryboard({ path: dir, draft: true, shotsById: [{ id: 's0002', shot: { ...opened, visual: { ...opened.visual, camera: { movement: 'dolly in', speed: 'slow', target: 'her eyes' } } } }] });
    writeShotIcons({ path: dir, shots: [{ id: 's0002', move: { id: 'camera.dolly-in', reason: 'approach her' } }] });
    assert.deepEqual(readBoard(dir).win.SCENES[1].visual.camera, { movement: 'dolly in', speed: 'slow', target: 'her eyes' });
    // A still effect keeps its target only while the effect stays the same.
    writeShotIcons({ path: dir, shots: [{ id: 's0001', move: { id: 'push', reason: 'settle in', target: 'the window' } }] });
    writeShotIcons({ path: dir, shots: [{ id: 's0001', move: { id: 'push', reason: 'settle in slowly' } }] });
    assert.equal(readBoard(dir).win.SCENES[0].shot.render.camera.target, 'the window');
    writeShotIcons({ path: dir, shots: [{ id: 's0001', move: { id: 'pan', reason: 'scan the room' } }] });
    assert.equal(readBoard(dir).win.SCENES[0].shot.render.camera.target, undefined);
  });
  it('board writes copy the cast identity, so the sheet height and name reach the board', () => {
    const dir = storyBoard();
    const f = (value) => ({ status: 'confirmed', value });
    const character = { schemaVersion: 1, version: 1, physical: { heightCm: f(160) },
      identity: { gender: f('female'), species: f('human'), age: f('20s'), role: f('lead'), summary: f('a young archer') } };
    writeFileSync(join(dir, 'assets/characters/mina/identity.md'), `# Mina\n\n\`\`\`json\n${JSON.stringify({ character })}\n\`\`\`\n`);
    writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina'] }] });
    const entry = readBoard(dir).win.SB_DOC.characters.find((c) => c.id === 'mina');
    assert.deepEqual([entry.name, entry.character.physical.heightCm.value, Object.keys(entry.panels).sort()], ['Mina', 160, ['back', 'face', 'front']]);
  });
  it('a shot that gets a new predecessor loses the join written for the old one', () => {
    const dir = storyBoard();
    writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina'] }, { id: 's0002', characters: [] }] });
    writeShotIcons({ path: dir, shots: [{ id: 's0001', next: { transition: 'whip:l2r', transitionSeconds: .3, reason: 'the answer is outside' } }] });
    // A new shot between the two: s0002's whip was the cut out of s0001, not out of the new shot.
    const r = applyStoryboard({ path: dir, draft: true, insertShots: [{ after: 1, shots: [{ type: 'points', scene: 1, place: '숲', summary: 'n' }] }] });
    const moved = readBoard(dir).win.SCENES.find((s) => s.id === 's0002');
    assert.deepEqual([moved.transition, moved.edit], [undefined, undefined]);
    assert.ok(r.findings.some((f) => f.level === 'warn' && f.where === 's0002' && /join \(whip:l2r\) was cleared/.test(f.what)));
    // A join set in the same patch stays.
    const kept = applyStoryboard({ path: dir, draft: true, removeShotIds: ['s0003'], transitions: [{ no: 2, transition: 'dip', reason: 'night' }] });
    assert.equal(kept.written, true);
    assert.equal(readBoard(dir).win.SCENES[1].transition, 'dip');
  });
  it('only a board started with story_sequence holds every writer to the order', () => {
    const dir = storyBoard();
    const shot = readBoard(dir).win.SCENES[0];
    const bad = (path, patch) => applyStoryboard({ path, draft: true, dryRun: true, ...patch }).findings.filter((f) => f.level === 'bad').map((f) => f.what).join();
    assert.match(bad(dir, { shotsById: [{ id: 's0001', shot: { ...shot, shot: { ...shot.shot, size: 'ms' } } }] }), /story_order: icon attributes before characters/);
    assert.match(bad(dir, { globals: { STORY: { version: 'story-v2' } } }), /story_order: STORY.authoring/);
    const legacy = tmp();
    applyStoryboard(storyboardApplySchema.parse({ path: legacy, set: { structure: structure([scene(1)]), shots: [{ type: 'points', scene: 1, shot: { size: 'ms' } }] }, globals: { STORY: { version: 'story-v2', primaryHookType: 'in_medias_res' } } }));
    assert.doesNotMatch(bad(legacy, { transitions: [{ no: 1, transition: 'cut', reason: 'opening' }] }), /story_order/);
  });
  it('a new board inside an episode starts with story_sequence', () => {
    const root = tmp(), episode = join(root, 'data/c/episodes/e'), dir = join(episode, 'storyboard');
    mkdirSync(dir, { recursive: true });
    assert.throws(() => applyStoryboard(storyboardApplySchema.parse({ path: dir, set: { structure: structure([scene(1)]), shots: [{ type: 'points', scene: 1 }] } })), /story_order: a new episode board/);
    const start = () => writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: '발단', purpose: '만남' }] });
    assert.throws(start, /cast_required/);
    writeFileSync(join(dir, 'scenes.js'), 'window.SCENES = [];\n');   // a hand-made empty board waits for the cast too
    assert.throws(start, /cast_required/);
    rmSync(join(dir, 'scenes.js'));
    castFile(dir, ['mina', 'narrator'], { root: join(root, 'data/c'), voiceOnly: ['narrator'] });
    rmSync(join(root, 'data/c/assets/characters/mina/back.png'));
    assert.throws(start, /character_panel_missing: mina has no back sheet panel/);
    writeFileSync(join(dir, 'cast.json'), JSON.stringify({ characters: [{ id: 'mina', source: '../../../assets/characters/narrator/identity.md' }] }));
    assert.throws(start, /cast_source_missing: mina/);
    castFile(dir, ['mina', 'narrator'], { root: join(root, 'data/c'), voiceOnly: ['narrator'] });
    assert.throws(start, /authoring_out_of_order/);
    createRequire(import.meta.url)('../../skills/_shared/model-settings.js').snapshotSettings(root,episode);
    assert.throws(start,/save the five story properties/);
    finishStory(dir);
    writeFileSync(join(dir, 'storyboard.md'), '---\ntitle: Key & lock <test>\n---\n');
    const saved = start();
    assert.equal(saved.written, true);
    assert.equal(saved.reviewWarning, undefined);
    // Existing three-panel cast stays writable and emits a non-blocking side advisory (voiceOnly excluded).
    assert.deepEqual(saved.findings.filter(f => f.code === 'character_side_missing').map(f => f.where), ['mina']);
    writeFileSync(join(dir, 'sheet-decisions.json'), JSON.stringify({ continueWith: { mina: ['side'] } }));
    const accepted = writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', expectedSha256: saved.sha256, sequences: [{ id: 'q1', title: '발단', purpose: '만남' }] });
    assert.deepEqual(accepted.findings.filter(f => f.code === 'character_side_missing'), []);
    const channel = join(root, 'data/c');
    assert.ok(existsSync(join(dir, 'review-files.js')));
    const alias = readFileSync(join(channel, 'storyboards/e/index.html'), 'utf8');
    assert.ok(alias.includes('<base href="../../episodes/e/storyboard/">'));
    assert.ok(alias.includes('<title>Key &amp; lock &lt;test&gt;</title>'));
    assert.ok(readFileSync(join(channel, 'storyboards/index.html'), 'utf8').includes('href="e/index.html"'));
    assert.ok(readFileSync(join(channel, 'index.html'), 'utf8').includes('href="storyboards/e/index.html"'));
    assert.ok(existsSync(join(channel, 'assets/review/review.js')));
    rmSync(join(root, 'data/c/assets/characters/mina/face.png'));
    assert.throws(() => writeStoryScenes({ path: dir, scenes: [{ sequence: 'q1', no: 1, place: '숲', time: '낮', event: 'e', summary: '씬' }] }), /character_panel_missing: mina has no face/);
  });
  it('direct story writes wait for the target project even inside a ready parent workspace', () => {
    const parent = tmp(), root = join(parent, 'another project');
    const board = join(root, 'data/c/episodes/test/storyboard');
    const write = () => writeStorySequences({ path: board, primaryHookType: 'in_medias_res', sequences: [{ id: 'opening', title: 'Opening', purpose: 'Introduce the guide' }] });
    assert.throws(write, /project_setup_required: workspace/);
    assert.throws(() => readFileSync(root), { code: 'ENOENT' });
    mkdirSync(board, { recursive: true });
    castFile(board, ['guide'], { root: join(root, 'data/c'), voiceOnly: ['guide'] });
    assert.throws(write, /project_setup_required/);
    const source = join(parent, 'scenes.js');
    writeFileSync(source, 'window.SCENES = [];\n');
    const link = join(board, 'scenes.js');
    symlinkSync(source, link);
    assert.throws(write, /project_setup_required/);
    assert.throws(() => applyStoryboard({ path: link, draft: true, globals: { FORMAT: 'shorts-9x16' } }), /project_setup_required/);
    rmSync(link);
    manageProject({ action: 'select', workspace: root, request: 'Use another project' });
    assert.throws(write, /models\.image/);
    assert.throws(() => readFileSync(join(board, 'scenes.js')), { code: 'ENOENT' });
    const ready = setupProject(root);
    finishStory(board);
    assert.equal(write().written, true);
    const captured = JSON.parse(readFileSync(join(board, '../.work/model-settings.json')));
    assert.equal(captured.config.workspace, ready.workspace);
    assert.deepEqual(readBoard(board).win.PRODUCTION.modelSettings.models, captured.config.models);
    const prior = readFileSync(join(board, 'scenes.js'));
    rmSync(join(root, '.social-flow/models.json'));
    assert.throws(write, /project_setup_required/);
    assert.deepEqual(readFileSync(join(board, 'scenes.js')), prior);
  });
  it('a story-first board inside an episode starts on the canvas and production its snapshot hands off', () => {
    const root = tmp();
    const ready = setupProject(root);
    const sns = { ...ready.config.sns, instagram: { ...ready.config.sns.instagram, enabled: true, status: 'pending' } };
    manageProject({ action: 'update', workspace: root, expectedRevision: ready.revision, request: 'Plan Reels for this episode', settings: { sns } });
    const dir = join(manageProject({ action: 'episode', workspace: root, topic: 'e1' }).episode, 'storyboard');
    castFile(dir, ['mina'], { root: join(root, 'data/c') });
    finishStory(dir);
    const started = writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: '발단', purpose: '만남' }] });
    assert.match(started.board.find((l) => l.startsWith('opening (')), /^opening \(short-form · Reels: skip rate counts the first 3 s\): no plan/);
    const { win } = readBoard(dir);
    assert.deepEqual([win.FORMAT, win.PRODUCTION?.mode, win.STORY.authoring], ['shorts-9x16', 'video_50', 'story-first']);
    // The saved languages.speech becomes the next board's story language.
    const { revision } = manageProject({ action: 'status', workspace: root });
    manageProject({ action: 'update', workspace: root, expectedRevision: revision, request: 'Vietnamese stories', settings: { languages: { speech: 'vi', subtitles: [], review: [] } } });
    const next = join(manageProject({ action: 'episode', workspace: root, topic: 'e2' }).episode, 'storyboard');
    castFile(next, ['mina'], { root: join(root, 'data/c') });
    finishStory(next);
    writeStorySequences({ path: next, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: 'Mở đầu', purpose: 'Gặp nhau' }] });
    assert.equal(readBoard(next).win.STORY.language, 'vi');
  });
});

describe('images and the video prompt follow the icon attributes', () => {
  // These image-adapter tests isolate composition and adoption. location.test renders the real prerequisite.
  beforeEach(t => {
    const locations=createRequire(import.meta.url)('../../skills/storyboard/references/location-assets.js');
    t.mock.method(locations,'requireStoryboardPreviz',()=>{});
    t.mock.method(locations,'requireSites',()=>{}); // These images isolate icon routing from the shared physical site.
  });
  // A project whose episode board has an MSR shot and a first_last shot with mina, her sheet panels and a room.
  const reviewCamera = dir => reviewedFixture(join(dir, '..'));
  const pictureBoard = () => {
    const root = tmp(), dir = join(root, 'data/c/episodes/e/storyboard'), sheet = join(root, 'data/c/assets/characters/mina');
    mkdirSync(sheet, { recursive: true }); mkdirSync(join(dir, 'places'), { recursive: true });
    for (const name of ['face', 'body', 'side', 'back']) writeFileSync(join(sheet, name + '.png'), png);
    writeFileSync(join(sheet, 'panels.json'), JSON.stringify({ panels: { face: { file: 'face.png' }, front: { file: 'body.png' }, side: { file: 'side.png' }, back: { file: 'back.png' } } }));
    writeFileSync(join(sheet, 'identity.md'), '# mina\n');
    writeFileSync(join(dir, 'cast.json'), JSON.stringify({ characters: [{ id: 'mina', source: '../../../assets/characters/mina/identity.md' }] }));
    writeFileSync(join(dir, 'places/room.png'), png);
    writeFileSync(join(dir, 'places/key.png'), png);
    // Restore the saved model selection of an episode created before editorial handoffs.
    createRequire(import.meta.url)('../../skills/_shared/model-settings.js').snapshotSettings(root, join(dir,'..'));
    writeFileSync(join(dir,'story-stages.json'),JSON.stringify(synopsisFixture().option.storyStages));
    writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: '발단', purpose: '만남' }] });
    const archive = readBoard(dir);
    delete archive.win.STORY.sceneCameraVersion;
    writeFileSync(archive.file,serializeBoard(archive.win,archive.header));
    const room={sequence:'q1',no:1,place:'Room',time:'밤',event:'e',summary:'씬'};
    writeStoryScenes({path:dir,scenes:[room]});
    writeStoryShots({path:dir,shots:[{scene:1,place:'Room',summary:'a',feel:'Suspense',info:'Mina hears the latch.'},
      {scene:1,place:'Room',summary:'b',feel:'Relief',info:'Mina knows the visitor.'}]});
    writeStoryScenes({path:dir,scenes:[{...room,directionDefaults:{cameraPolicy:'Hold a fixed frame unless the shot specifies movement.'}}]});
    offline(dir);
    applyStoryboard({ path: dir, draft: true, expectedSha256: readBoard(dir).sha256, globals: { SB_DOC: { locations: [{ id: 'room', name: '방', imageUrl: 'places/room.png' }],
      props: [{ id: 'key', name: '열쇠', imageUrl: 'places/key.png' }] } } });
    writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina'] }, { id: 's0002', characters: ['mina'] }] });
    writeShotDialogue({ path: dir, shots: [{ id: 's0002', lines: [{ speaker: 'mina', tts: '안녕', acting:{direction:'Warmly.'} }] }] });
    reviewCamera(dir);
    return { root, dir };
  };
  const chooseEpisodeImage = (dir, image, request) => {
    const production = readBoard(dir).win.PRODUCTION;
    const models = production.modelSettings;
    const changes = [...(models.overrides ?? []), { scope: 'episode', image, request }];
    applyStoryboard({ path: dir, draft: true, globals: {
      PRODUCTION: { ...production, modelSettings: { ...models, overrides: changes } },
    } });
  };
  const icons = (dir) => {
    const result = writeShotIcons({ path: dir, shots: [
      { id: 's0001', render: { mode: 'generated_video', purpose:'live_action', reason:'The reply follows the moving hand.' }, size: 'ms', angle: 'eye', move: { id: 'camera.dolly-in', reason: 'r' }, frames: { mode: 'reference', reason: 'MSR' } },
      { id: 's0002', render: { mode: 'generated_video', purpose:'live_action', reason:'The reply follows the moving hand.' }, size: 'mcu', angle: 'eye', frames: { mode: 'first_last', reason: 'r', endState: 'e' } },
    ] });
    reviewCamera(dir);
    return result;
  };
  it('batches host handoffs without dispatch and adopts only verified outputs in request order', async () => {
    const {dir}=pictureBoard();
    icons(dir);
    const items=[{id:'s0001',location:'room',prompt:'Mina waits.'},{id:'s0002',prompt:'Mina waves.'}];
    const batch=(action,items)=>ROUTES.shot_image({path:dir,action,items});
    for(const action of [undefined,'generate','select'])await assert.rejects(batch(action,items));
    for(const bad of [items[0],{...items[1],reserveUsd:1},{...items[1],frame:'start',guideFrame:2},{...items[1],action:'generate'}])
      await assert.rejects(batch('handoff',[items[0],bad]));
    assert.equal((await batch('plan',items)).isError,false);
    const wave=await batch('plan',[{...items[1],role:'shot_reference'},items[0]]);
    const [later,first]=JSON.parse(wave.content[0].text).results;
    assert.match(later.error,/unattempted.*opener s0001/);
    assert.equal(first.ok,true,first.error);
    const pending=await batch('handoff',items);
    assert.equal(pending.isError,false,pending.content[0].text);
    const {results}=JSON.parse(pending.content[0].text);
    const complete=results.map(({index,target,value})=>{
      assert.equal(target,items[index].id);
      assert.equal(value.status,'pending');
      assert.ok(!existsSync(value.outputFile));
      writeFileSync(value.outputFile,png);
      return {id:target,requestId:value.requestId,usedReferenceImages:value.handoff.referenceImages};
    });
    const reference=join(dir,'places/room.png');
    // The first shot uses the room. Change only that attachment and keep the other shot eligible.
    writeFileSync(reference,Buffer.concat([png,Buffer.from('changed')]));
    const partial=await batch('complete',complete);
    assert.equal(partial.isError,true);
    const rows=JSON.parse(partial.content[0].text).results;
    assert.match(rows[0].error,/shot_image_input_changed|shot_image_request_stale/);
    assert.equal(rows[1].ok,true,rows[1].error);
    assert.equal(rows[1].value.boardSha256,readBoard(dir).sha256);
    writeFileSync(reference,png);
    const mismatch=await batch('complete',[{...complete[0],usedReferenceImages:[]}]);
    assert.match(JSON.parse(mismatch.content[0].text).results[0].error,/shot_image_reference_mismatch/);
    const retry=await batch('complete',[complete[0]]);
    assert.equal(retry.isError,false,retry.content[0].text);
    assert.equal(JSON.parse(retry.content[0].text).results[0].value.boardSha256,readBoard(dir).sha256);
    chooseEpisodeImage(dir,{engine:'mlx',model:'Qwen-Image-2.1'},'Fixture server route');
    reviewCamera(dir);
    const blocked=await batch('handoff',[items[0]]);
    assert.equal(blocked.isError,true);
    assert.match(JSON.parse(blocked.content[0].text).results[0].error,/host_handoff_required/);
  });
  it('allows writing the first video prompt on a reviewed azimuth shot and stales the review afterward', async () => {
    const { cameraReviewPacket } = await import('../dist/scene-camera-review.js');
    const { dir } = pictureBoard();
    const episode = dirname(dir);
    icons(dir);
    writeStoryScenes(storySceneSchema.parse({ path: dir, shotVideoVersion: 1, scenes: [] }));
    writeShotIcons({ path: dir, shots: [
      { id: 's0001', move: { id: 'camera.static', reason: 'Hold on Mina.' } },
      { id: 's0002', move: { id: 'camera.static', reason: 'Hold on reply.' } },
    ] });
    const b1 = readBoard(dir);
    assert.ok(applyStoryboard({ path: dir, draft: true, expectedSha256: b1.sha256, shotsById: [
      { id: 's0001', shot: { ...b1.win.SCENES[0], shot: { ...b1.win.SCENES[0].shot, coverage: { azimuth: 120, viewDescription: 'Mina at screen left.', angleReason: 'Keep eye line.' } } } },
    ] }).written);
    reviewCamera(dir);
    const before = readBoard(dir);
    assert.equal(cameraReviewPacket(episode, before.win, 1).status, 'ready');
    const applied = applyStoryboard({ path: dir, draft: true, expectedSha256: before.sha256, shotsById: [
      { id: 's0001', shot: { ...before.win.SCENES[0], videoDirection: { prompt: 'Mina stands still facing screen right.' } } },
    ] });
    assert.equal(applied.written, true);
    const after = readBoard(dir);
    assert.equal(cameraReviewPacket(episode, after.win, 1).status, 'stale');
  });
  const make = (dir, id, frame = 'start', extra = {}) => {
    reviewCamera(dir);
    const args = { path: dir, id, frame, prompt: 'Mina waits by the window.', ...extra };
    const request = shotImageRequest(args);
    writeFileSync(request.file, png);   // the picture the image model returns
    recordShotImage(args, request);
    reviewCamera(dir);   // A replacement picture or a newly bound place can change the reviewed scene.
    return request;
  };
  it('fills only missing picture beats between existing cards and sends the visible evidence of each opening', () => {
    const {dir} = pictureBoard(); icons(dir);
    const pictureBeats = [
      {key:'threat', summary:'추격을 발견한다.', opening:'Two travelers turn toward the approaching crowd.'},
      {key:'failed', summary:'표시가 그대로다.', opening:'The white stripe on the stone still lines up with the root under both hands.'},
      {key:'choice', summary:'새 도구를 찾는다.', opening:'A fallen branch lies within reach beside the striped stone.'},
      {key:'result', summary:'무리가 돌아선다.', opening:'The approaching travelers recoil from the stone blocking the narrow trail.'},
    ];
    const scene = {sequence:'q1', no:1, place:'Room', time:'Day', event:'They clear the way.', exitTransition:{transition:'end'}, summary:'r', pictureBeats};
    const plan = () => writeStoryScenes(storySceneSchema.parse({path:dir, scenes:[scene]}));
    const complete = shots => writeStoryShots(storyShotSchema.parse({path:dir, completeScene:1, shots}));
    const read = () => readStoryboard({path:dir,level:'full',includeTechniques:false}).pictureCoverage[0];
    assert.ok(plan().written);
    assert.deepEqual(read().missing, pictureBeats.map(b => b.key));
    const original = readBoard(dir);
    assert.throws(() => complete([]), /picture_plan_unbound/);
    assert.equal(readBoard(dir).sha256, original.sha256);
    complete([{id:'s0001',scene:1,summary:'a',pictureBeat:'threat'}, {id:'s0002',scene:1,summary:'b',pictureBeat:'result'}]);
    const ids = ['s0001','s0003','s0004','s0002'];
    assert.deepEqual(read().beats.map(b => b.shotId), ids);
    assert.deepEqual(read().missing, []);
    const revised = readBoard(dir).win.SCENES;
    assert.deepEqual(revised[3].narration, original.win.SCENES[1].narration);
    assert.deepEqual(revised.slice(1,3).map(s => s.summary), pictureBeats.slice(1,3).map(b => b.summary));
    complete([]); assert.deepEqual(readBoard(dir).win.SCENES.map(s => s.id), ids);
    writeStoryShots({path:dir,shots:readBoard(dir).win.SCENES.filter(c=>!c.shot?.feel).map(({id,scene,summary})=>({id,scene,summary,feel:'Anticipation',info:summary}))});
    writeShotCharacters({path:dir, shots:[{id:'s0003',characters:[]},{id:'s0004',characters:[]}]});
    writeShotIcons({path:dir,shots:['s0003','s0004'].map(id => ({id, size:'ms',angle:'eye',frames:{mode:'first_last',reason:'changes',endState:'A shadow crosses the stone.'}}))});
    const req = make(dir, 's0003');
    assert.ok(req.prompt.includes(pictureBeats[1].opening));
    assert.ok(!req.prompt.includes(pictureBeats[2].opening));
    const end = shotImageRequest({path:dir,id:'s0003',frame:'end',prompt:'A shadow crosses the stone.'});
    assert.ok(!end.prompt.includes(pictureBeats[1].opening));
    pictureBeats[1] = {...pictureBeats[1], opening:'Two empty hands hover beside the unmoved stripe.'};
    plan();
    assert.equal(readStoryboard({path:dir,level:'shots'}).imageFraming.find(row => row.id === 's0003').status, 'stale');
    assert.ok(TOOLS.find(t => t.name === 'story_shot').inputSchema.properties.completeScene);
    assert.ok(TOOLS.find(t => t.name === 'story_scene').inputSchema.properties.scenes.items.properties.pictureBeats);
  });

  it('keeps public scene openings on their card and detects revised evidence on both image owners', async () => {
    const {dir} = pictureBoard(); icons(dir);
    const scene = {sequence:'q1',no:1,place:'Room',time:'Morning',event:'The box opens.',summary:'The box.',
      speakers:['mina'],exitTransition:{transition:'cut'},pictureBeats:[
        {key:'closed',summary:'A closed box.',opening:'The lid sits flush.'},
        {key:'open',summary:'The lid opens.',opening:'The lid stands upright.'},
      ]};
    const route = async (name,args) => {
      const result = await ROUTES[name]({path:dir,...args});
      assert.equal(result.isError,false,result.content[0].text);
    };
    const plan = () => route('story_scene',{scenes:[scene]});
    await plan();
    await route('story_shot',{completeScene:1,shots:scene.pictureBeats.map((beat,i) => ({
      id:'s000'+(i+1),scene:1,summary:beat.summary,pictureBeat:beat.key,
    }))});
    const first = make(dir,'s0001','start',{role:'scene_start'});
    const last = make(dir,'s0002');
    assert.equal(last.sceneImageRole,'shot_reference');
    make(dir,'s0002','end',{role:'scene_end'});
    const read = () => readStoryboard({path:dir,level:'shot',includeTechniques:false});
    const statuses = () => read().imageFraming.filter(row=>row.scope === 'picture_beat').map(row=>row.status);
    assert.deepEqual(statuses(),['current','current']);
    for (const beat of scene.pictureBeats) beat.opening += ' A red seal hangs from the hasp.';
    await plan();
    assert.deepEqual(statuses(),['stale','stale']);
    const args = {path:dir,id:'s0002',frame:'start',editExisting:true,prompt:'Correct the opening evidence.'};
    reviewCamera(dir);
    const edit = shotImageRequest(args);
    assert.ok(edit.prompt.includes(scene.pictureBeats[1].opening));
    assert.ok(edit.warnings.some(note=>note.what.includes('image_framing_stale')));
    writeFileSync(edit.file,png); recordShotImage(args,edit);
    assert.deepEqual(statuses(),['stale','stale']);
    make(dir,'s0002'); assert.deepEqual(statuses(),['stale','current']);
    scene.pictureBeats.unshift({key:'before',summary:'An empty shelf.',opening:'An empty shelf is visible.'});
    scene.pictureBeats.push({key:'after',summary:'The box leaves.',opening:'The shelf is bare again.'});
    await plan(); await route('story_shot',{completeScene:1,shots:[]});
    const board = readBoard(dir).win;
    assert.deepEqual(board.STRUCTURE.scenes[0].frames,{});
    assert.equal(board.SCENES[0].referenceImage,undefined);
    assert.equal(board.SCENES[1].referenceImage,relative(dir,first.file));
    assert.deepEqual(statuses(),['stale','current']);
    const next = {...scene,no:2,time:'Noon',speakers:[],pictureBeats:[{key:'empty',summary:'Empty.',opening:'The shelf is empty.'}]};
    await route('story_scene',{scenes:[next]}); await route('story_shot',{completeScene:2,shots:[]});
    const id = readBoard(dir).win.SCENES.at(-1).id;
    await route('story_shot',{shots:[{id,scene:2,summary:'Empty.',feel:'Loss',info:'The shelf is bare.'}]});
    await route('story_shot',{shots:[{id,scene:2,summary:'Empty.',pictureBeat:'empty',referenceImage:relative(dir,first.file)}]});
    assert.deepEqual(read().crossSceneSharedPictures[0].cards.map(card=>card.shotId),['s0001',id]);
  });

  it('tracks physical opening, performance and prompt changes without certifying inherited images', () => {
    const { dir } = pictureBoard(); icons(dir); make(dir, 's0001');
    const status = () => readStoryboard(storyboardReadSchema.parse({ path: dir, includeTechniques: false })).imageFraming[0];
    assert.equal(status().status, 'current');
    for (const change of [
      s => { s.shot.videoDesign = { before: 'Left hand holds the guard', after: 'Left hand releases' }; },
      s => { s.visual.action = 'She turns before he arrives'; },
      s => { s.performance = [{ kind: 'action', character: 'mina', text: 'She kneels', durationSeconds: 2 }]; },
      s => { s.visual.bgPrompt = 'A contradictory revised opening'; },
    ]) {
      const s = readBoard(dir).win.SCENES[0], image = s.visual.frames.start;
      change(s); applyStoryboard({ path: dir, shotsById: [{ id: s.id, shot: s }] });
      assert.equal(status().status, 'stale');
      assert.equal(readBoard(dir).win.SCENES[0].visual.frames.start, image);
      make(dir, 's0001'); assert.equal(status().status, 'current');
    }
    const s = readBoard(dir).win.SCENES[0];
    s.performance[0].audience = { speaker:'The caller', listener:'A guard' };
    const labels = applyStoryboard({ path:dir, shotsById:[{id:s.id, shot:s}] });
    assert.equal(status().status, 'current');
    assert.ok(!labels.findings.some(f => ['edit_staging_changed','edit_image_inherited'].includes(f.code)));
    assert.equal(readBoard(dir).win.SCENES[0].performance[0].audience.speaker, 'The caller');
    delete s.visual.frames.startPromptSha256;
    applyStoryboard({ path: dir, shotsById: [{ id: s.id, shot: s }] });
    assert.equal(status().status, 'unknown');
  });
  it('does not replace a usable start/end pair with an absent or invalid generated output', () => {
    const { dir } = pictureBoard(); icons(dir);
    make(dir, 's0002'); make(dir, 's0002', 'end');
    const before = readFileSync(join(dir, 'scenes.js'), 'utf8');
    const args = { path: dir, id: 's0002', frame: 'start', prompt: 'Mina returns.' };
    const request = shotImageRequest(args);
    assert.throws(() => recordShotImage(args, request), /shot_image_output_missing/);
    assert.equal(readFileSync(join(dir, 'scenes.js'), 'utf8'), before);
    writeFileSync(request.file, 'not an image');
    assert.throws(() => recordShotImage(args, request), /image_invalid/);
    assert.equal(readFileSync(join(dir, 'scenes.js'), 'utf8'), before);
  });
  it('reserves distinct host requests and completes exactly the saved output without another generation', () => {
    const { dir } = pictureBoard(); icons(dir);
    make(dir, 's0002'); make(dir, 's0002', 'end');
    const before = readFileSync(join(dir, 'scenes.js'), 'utf8');
    const args = { path: dir, id: 's0002', frame: 'start', prompt: 'Mina returns.' };
    const request = shotImageRequest(args);
    storyboardImages.deferShotImage(args, request);
    const next = shotImageRequest(args);
    storyboardImages.deferShotImage(args, next);
    assert.notEqual(next.file, request.file);
    assert.equal(readFileSync(join(dir, 'scenes.js'), 'utf8'), before);
    const complete = { path: dir, id: args.id, frame: args.frame, action: 'complete', usedReferenceImages: request.inputs, requestId: request.requestId };
    assert.throws(() => storyboardImages.completeShotImage(complete), /shot_image_output_missing/);
    writeFileSync(request.file, png);
    assert.equal(storyboardImages.completeShotImage(complete).written, true);
    const shot = readBoard(dir).win.SCENES[1];
    assert.equal(shot.visual.frames.start, relative(dir, request.file));
    assert.equal(shot.visual.frames.end, undefined);
    assert.equal(shot.visual.frames.startBasis, request.startBasis);
    assert.throws(() => storyboardImages.completeShotImage(complete), /already_completed/);
    writeFileSync(next.file, png);
    assert.throws(() => storyboardImages.completeShotImage({ ...complete, requestId: next.requestId }), /request_stale/);
  });
  it('uses the selected opening guide in the shot and the video take that begins there', () => {
    const {dir} = pictureBoard(); icons(dir);
    const board = readBoard(dir).win;
    const scene = board.STRUCTURE.scenes[0];
    scene.frames = {start:'places/room.png'};
    scene.parts = [{from:'s0002',frames:{start:'places/key.png'}}];
    for (const card of board.SCENES) {
      card.visual.guideFrames = [{triggers:['opening'],picture:'Mina stands by the window.'}];
    }
    writeFileSync(join(dir,'scenes.js'),serializeBoard(board));
    const a = make(dir,'s0001','start',{guideFrame:1});
    const b = make(dir,'s0002','start',{guideFrame:1});
    const verify = (letter, request) => {
      const saved = readBoard(dir).win;
      const part = sceneParts.partView(saved,1,letter);
      const card = part.SCENES.find(card => card.scene === 1);
      const selected = 'images/' + request.requestId + '.png';
      assert.equal(part.STRUCTURE.scenes[0].frames.start,selected);
      assert.equal(card.visual.guideFrames[0].path,selected);
      assert.equal(card.referenceImage,selected);
      assert.equal(card.pictureSources.shot_reference.image,selected);
      if (letter === 'A') assert.equal(card.pictureSources.scene_start.image,selected);
    };
    verify('A',a); verify('B',b);
    const replacement = make(dir,'s0002','start',{role:'shot_reference'});
    verify('A',a); verify('B',replacement);
  });
  it('checks old boards, records each v2 moment on its own guide and preserves the opening and edit', async () => {
    const {dir} = pictureBoard();
    icons(dir);
    chooseEpisodeImage(dir,{engine:'host',model:'host-managed',host:'codex'},'Match the earlier photographs of the same action.');
    const before = readBoard(dir);
    assert.throws(() => writeStoryScenes({path:dir,shotVideoVersion:2,scenes:[]}),/shot_video_raise_unsupported/);
    const refused = applyStoryboard({path:dir,expectedSha256:before.sha256,draft:true,globals:{
      STORY:{...before.win.STORY,shotVideoVersion:2}}});
    assert.ok(refused.findings.some(f=>f.code==='shot_video_raise_unsupported' && f.level==='bad'));
    assert.equal(readBoard(dir).sha256,before.sha256);
    const {withMomentGuides} = await import('../dist/shot-composition.js');
    const {momentImageBasis} = await import('../dist/shot-image-basis.js');
    // Supply a complete, already directed shot to the same host request and adoption path.
    const {win} = before;
    const id='s0002';
    win.STORY.shotVideoVersion=2;
    win.STORY.shotBoundaryVersion=1;
    const scene=win.STRUCTURE.scenes[0];
    scene.videoDirection={stagedAction:true,openingPositions:[],emotion:'Mina finally gets the window open.'};
    const states=['Mina reaches for the brass latch.','Mina grips the latch.','The window swings open.'];
    scene.pictureBeats=states.map((opening,i)=>({key:'b'+i,summary:opening,opening,
      action:{exchange:'window',phase:['start','change','reaction'][i]}}));
    const card=win.SCENES[1];
    card.shot.angle ??= 'eye';
    card.shot.depth ??= {mode:'shallow',focus:'the brass latch'};
    card.shot.cameraWork={technique:'camera.static',reason:'Her hand and the latch stay in view.'};
    card.shot.videoDesign={before:'Mina holds the wrong key.',action:'She opens the window.',after:states[2]};
    card.edit={in:0.1,out:4.5};
    card.duration=5;
    card.boundaryBefore={kind:'scene_start',reason:'The window opens.'};
    card.moments=states.map((visible,i)=>({id:'m'+i,beatKey:'b'+i,visible,pictureNeed:i?'required':'opening'}));
    const illustrated=withMomentGuides(card);
    const [start,grip]=illustrated.visual.guideFrames;
    start.picture='Mina stands outside.';
    illustrated.visual.imagePromptDrafts={start:start.picture,shot_reference:start.picture};
    grip.picture='Mina slides the bolt shut.';
    grip.prompt='Mina slides a rusty bolt.';
    win.SCENES=[withMomentGuides(illustrated)];
    assert.equal(win.SCENES[0].visual.guideFrames[1].prompt,undefined);
    assert.equal(win.SCENES[0].visual.imagePromptDrafts?.start,undefined);
    assert.equal(win.SCENES[0].visual.imagePromptDrafts?.shot_reference,undefined);
    win.SCENES[0].visual.guideFrames[1].prompt='Keep the wood grain visible.';
    win.SCENES[0].visual.expression={'"mina"':'Lips pressed tight.'};
    win.SCENES[0].visual.guideFrames[0].imageDirection={evidence:'A glint under the latch.',focus:'brass pin'};
    win.SCENES[0].visual.guideFrames[1].imageDirection={expression:{mina:'One eye closes.'},focus:'wood grain'};
    writeFileSync(join(dir,'scenes.js'),serializeBoard(win));
    const draw = (momentId,extra={}) => {
      reviewCamera(dir);
      return shotImageRequest({path:dir,id,frame:'start',momentId,...extra});
    };
    const adopted = (momentId,request) => {
      writeFileSync(request.file,png);
      const result=recordShotImage({path:dir,id,frame:'start',momentId},request);
      assert.ok(result.written,JSON.stringify(result.findings));
      return readBoard(dir).win.SCENES[0];
    };
    // The shot's own light replaces the scene's, keeps the picture words and returns with null.
    const lit=readBoard(dir).win;
    lit.STRUCTURE.scenes[0].directionDefaults={...lit.STRUCTURE.scenes[0].directionDefaults,lighting:'Noon sun fills the hall.'};
    writeFileSync(join(dir,'scenes.js'),serializeBoard(lit));
    const relight=light=>writeShotIcons(shotIconsSchema.parse({path:dir,shots:[{id,light}]}));
    const relit=relight('One candle, camera-left.');
    assert.deepEqual(relit.lighting,['scene 1: s0002 shot']);
    assert.ok(relit.findings.some(f=>f.code==='draft_light_check'));
    assert.equal(readBoard(dir).win.SCENES[0].visual.guideFrames[1].prompt,'Keep the wood grain visible.');
    const candle=draw('m0',{location:'room'}).prompt;
    assert.equal(candle.split('One candle').length,2);
    assert.doesNotMatch(candle,/Noon sun|colours,? (and )?light/);
    assert.doesNotMatch(draw('m1',{location:'room'}).prompt,/One candle|Noon sun/);
    assert.equal(shotIconsSchema.safeParse({path:dir,shots:[{id,light:'촛불 하나'}]}).success,false);
    relight(null);
    assert.equal(readBoard(dir).win.SCENES[0].shot.light,undefined);
    writeFileSync(join(dir,'scenes.js'),serializeBoard(win));
    const opening=draw('m0',{location:'room'});
    assert.match(opening.prompt,/Mina reaches for the brass latch/);
    assert.doesNotMatch(opening.prompt,/wrong key|One eye closes/);
    assert.match(opening.prompt,/glint under the latch/);
    assert.match(opening.prompt,/brass pin/);
    assert.match(opening.prompt,/Lips pressed tight/);
    const first=adopted('m0',opening);
    const direct=draw(undefined,{location:'room',guideFrame:1});
    const args={path:dir,id,frame:'start',guideFrame:1};
    assert.match(direct.prompt,/glint under the latch/);
    assert.match(direct.prompt,/brass pin/);
    assert.match(direct.prompt,/Lips pressed tight/);
    storyboardImages.deferShotImage(args,direct);
    writeFileSync(direct.file,png);
    const saved=storyboardImages.completeShotImage({...args,action:'complete',requestId:direct.requestId,usedReferenceImages:direct.inputs});
    assert.ok(saved.written,JSON.stringify(saved.findings));
    const updated=readBoard(dir).win;
    assert.equal(updated.STRUCTURE.scenes[0].frames?.start,undefined);
    assert.equal(updated.SCENES[0].referenceImage,updated.SCENES[0].visual.guideFrames[0].path);
    assert.equal(first.referenceImage,first.visual.guideFrames[0].path);
    const request=draw('m1');
    assert.equal(request.guideFrame,2);
    assert.equal(request.inputs.filter(file => file === direct.file).length,1);
    assert.match(request.prompt,/opening photograph of this shot/);
    assert.throws(()=>draw('m1',{matchShot:id}),/shot_image_match_missing/);
    assert.match(request.prompt,/Mina grips the latch/);
    assert.match(request.prompt,/Keep the wood grain visible/);
    assert.match(request.prompt,/One eye closes/);
    assert.doesNotMatch(request.prompt,/Lips pressed tight|brass pin|glint under/);
    assert.doesNotMatch(request.prompt,/rusty bolt/);
    const specific=draw('m1',{prompt:'Show the reflection.'});
    assert.match(specific.prompt,/Mina grips the latch/);
    assert.match(specific.prompt,/Show the reflection/);
    assert.doesNotMatch(request.prompt,/Mina reaches for the brass latch/);
    assert.throws(()=>draw('m1',{guideFrame:3}),/shot_image_guide_missing/);
    assert.throws(()=>draw('wrong'),/shot_image_guide_scope/);
    const second=adopted('m1',request);
    assert.equal(second.referenceImage,updated.SCENES[0].referenceImage);
    assert.equal(second.visual.guideFrames[2].path,undefined);
    assert.deepEqual(second.edit,card.edit);
    assert.deepEqual(second.narration,card.narration);
    const last=draw('m2');
    assert.deepEqual(last.continuity,[{shotId:id,index:0},{shotId:id,index:1}]);
    assert.ok(last.inputs.includes(direct.file) && last.inputs.includes(request.file));
    assert.match(last.prompt,/immediately preceding picture/);
    const changed=readBoard(dir).win;
    const mid=changed.SCENES[0].visual.guideFrames[1];
    mid.path=changed.SCENES[0].referenceImage;
    writeFileSync(join(dir,'scenes.js'),serializeBoard(changed));
    writeFileSync(last.file,png);
    assert.throws(()=>recordShotImage({path:dir,id,frame:'start',guideFrame:3},last),/shot_image_request_stale/);
    assert.throws(()=>draw('m2'),/action_picture_duplicate/);
    mid.path=second.visual.guideFrames[1].path;
    mid.sha256='0'.repeat(64);
    writeFileSync(join(dir,'scenes.js'),serializeBoard(changed));
    const stale=draw('m2');
    assert.ok(!stale.inputs.includes(request.file));
    assert.deepEqual(stale.continuity,[{shotId:id,index:0}]);
    const prior=structuredClone(second);
    prior.id='s0001';
    prior.scene=2;
    const {intentKey}=await import('../dist/viewer-intent.js');
    prior.shot.directedFor=prior.shot.intentKey=intentKey(prior);
    changed.STRUCTURE.scenes.unshift({...structuredClone(changed.STRUCTURE.scenes[0]),no:2});
    prior.visual.guideFrames.at(-1).path='places/key.png';
    prior.visual.guideFrames.at(-1).sha256=createHash('sha256').update(png).digest('hex');
    prior.visual.guideFrames.at(-1).basis=momentImageBasis(prior,'m2');
    changed.SCENES.unshift(prior);
    writeFileSync(join(dir,'scenes.js'),serializeBoard(changed));
    const match=draw('m2',{matchShot:prior.id});
    const publicImage=TOOLS.find(t=>t.name==='shot_image').inputSchema;
    assert.equal(publicImage.properties.matchShot.type,'string');
    assert.match(prior.id,new RegExp(publicImage.properties.matchShot.pattern));
    assert.equal(match.continuity[0].shotId,prior.id);
    assert.ok(match.originalInputs.includes(join(dir,'places/key.png')));
    assert.match(match.prompt,/last picture from the selected earlier shot/);
    const broken = Buffer.from('Missing picture');
    writeFileSync(join(dir,'places/broken.png'),broken);
    const final = prior.visual.guideFrames.at(-1);
    final.path='places/broken.png';
    final.sha256=createHash('sha256').update(broken).digest('hex');
    writeFileSync(join(dir,'scenes.js'),serializeBoard(changed));
    assert.throws(()=>draw('m2',{matchShot:prior.id}),/shot_image_match_missing/);
    for (const [i,row] of second.visual.guideFrames.slice(0,2).entries()) {
      assert.equal(row.sha256,createHash('sha256').update(png).digest('hex'));
      assert.equal(row.basis,momentImageBasis(second,'m'+i));
    }
  });

  it('generates an indexed guide from its own composition and adopts only that row on host completion', async () => {
    const {dir} = pictureBoard(); icons(dir);
    const id = 's0002';
    make(dir,id,'start',{location:'room'}); make(dir,id,'end');
    const board = readBoard(dir).win, card = board.SCENES[1];
    card.shot.videoDesign = {...card.shot.videoDesign,before:'Mina opens the green curtain.'};
    card.visual.guideFrames = [
      {triggers:['opening'],picture:'Mina opens the green curtain.',path:card.visual.frames.start},
      {triggers:['reaction'],picture:'Mina draws her hand back from a broken latch.'},
      {triggers:['result'],picture:'깨진 창문 고리'},
    ];
    writeFileSync(join(dir,'scenes.js'),serializeBoard(board));
    const episode = join(dir,'..');
    writeFileSync(join(dir,'synopsis.md'),'Mina discovers a broken window latch.');
    writeFileSync(join(dir,'scenario.md'),'---\nversion: scenario-v2\ndirection: D1\n---\n```scenario-json\n'+JSON.stringify({primaryHookType:'in_medias_res',beats:[
      {events:[{kind:'dialogue', character:'mina', text:'안녕'}]},
    ]})+'\n```\n');
    const status = () => manageWorkflow({episode,action:'status'}).authoringStatus;
    // This image test starts with a historically approved story.
    writeFileSync(join(episode,'.work','production-workflow.json'),JSON.stringify({version:2,completed:[],
      authoring:{story:status().storyRevision}}));
    assert.throws(()=>manageWorkflow({episode,action:'complete',authoringStage:'storyboard',expectedRevision:status().boardRevision}), /scene_exit_unconfirmed/);
    applyStoryboard({path:dir,draft:true,sceneExits:[{no:1,exitTransition:{transition:'end'}}]});
    const reviewed = status().boardRevision;
    // This image-only regression resumes a previously reviewed legacy board.
    writeFileSync(join(episode,'.work','production-workflow.json'),JSON.stringify({version:2,completed:[],
      authoring:{story:status().storyRevision,storyboard:reviewed}}));
    reviewCamera(dir);
    const generate = (guideFrame, extra={}) => ROUTES.shot_image({path:dir,id,guideFrame,...extra});
    const capture = async (guideFrame, extra={}) => {
      const r = await generate(guideFrame,extra);
      assert.equal(r.isError,false,r.content[0].text);
      const text = r.content[0].text, requestId = /Pending host request: ([^;]+)/.exec(text)[1];
      const usedReferenceImages = [...text.matchAll(/^  Image \d+: (.+)$/gm)].map(match => match[1]);
      assert.ok(usedReferenceImages.some(p=>p.endsWith('places/room.png')));
      assert.ok(usedReferenceImages.some(p=>p.endsWith('face.png')));
      assert.doesNotMatch(text,/Mina opens the green curtain/);
      return {text,requestId,complete:{path:dir,id,guideFrame,action:'complete',requestId,usedReferenceImages}};
    };
    await assert.rejects(generate(3),/image_prompt_language/);
    await assert.rejects(generate(4),/shot_image_guide_missing/);
    await assert.rejects(generate(2,{role:'shot_reference'}),/shot_image_guide_scope/);
    const a = await capture(2), duplicate = await capture(2);
    const b = await capture(3,{prompt:'The broken brass latch lies on the sill.'});
    assert.match(a.text,/Mina draws her hand back/);
    assert.match(b.text,/broken brass latch/);
    for (const row of [a,duplicate,b]) writeFileSync(join(dir,'images',row.requestId+'.png'),png);
    await assert.rejects(ROUTES.shot_image({...a.complete,guideFrame:3}),/request_required|request_mismatch/);
    for (const row of [b,a]) {
      const receipt = await ROUTES.shot_image(row.complete);
      assert.equal(receipt.isError,false,receipt.content[0].text);
    }
    const current = readBoard(dir).win.SCENES[1];
    const expected = structuredClone(card);
    expected.visual.guideFrames[1].path='images/'+a.requestId+'.png';
    expected.visual.guideFrames[2].path='images/'+b.requestId+'.png';
    assert.deepEqual(current,expected);
    assert.equal(status().validatedRevisions.storyboard,reviewed);
    await assert.rejects(ROUTES.shot_image(duplicate.complete),/request_stale/);
    const retouch=shotImageRequest({path:dir,id,frame:'start',guideFrame:2,editExisting:true,
      prompt:'Restore the brass finish.',preserve:'Keep the hand position.'});
    assert.ok(retouch.inputs.includes(join(dir,current.visual.guideFrames[1].path)));
    assert.ok(!retouch.inputs.includes(join(dir,current.visual.guideFrames[2].path)));
    const edit = async (guideFrame,prompt) => {
      const r = await generate(guideFrame,{editExisting:true,prompt});
      assert.equal(r.isError,false,r.content[0].text);
      const requestId = /Pending host request: ([^;]+)/.exec(r.content[0].text)[1];
      writeFileSync(join(dir,'images',requestId+'.png'),png);
      return {path:dir,id,guideFrame,action:'complete',requestId,usedReferenceImages:[...r.content[0].text.matchAll(/^  Image \d+: (.+)$/gm)].map(m => m[1])};
    };
    const first = await edit(2,undefined), second = await edit(3,'Darken the sill.');
    for (const row of [second,first]) assert.equal((await ROUTES.shot_image(row)).isError,false);
    assert.deepEqual(readBoard(dir).win.SB_DOC.imageEdits.map(e => [e.prompt,e.from.path,e.to.path]),
      [['Darken the sill.',expected.visual.guideFrames[2].path,'images/'+second.requestId+'.png'],
       ['Mina draws her hand back from a broken latch.',expected.visual.guideFrames[1].path,'images/'+first.requestId+'.png']]);
    assert.equal(status().validatedRevisions.storyboard,reviewed);
    // A document read before those edits cannot take them back.
    const stale = {...readBoard(dir).win.SB_DOC, imageEdits:[]};
    assert.equal(applyPatch(readBoard(dir).win,{path:dir,globals:{SB_DOC:stale}}).win.SB_DOC.imageEdits.length,2);
    expected.visual.guideFrames[1].path='images/'+first.requestId+'.png';
    const edited = await capture(2);
    // Guide 3 holds the same bytes, and its instruction stays its own.
    assert.match(edited.text,/prior_image_edits/);
    assert.doesNotMatch(edited.text,/Darken the sill/);
    // Another picture saved under the same name never went through that edit.
    writeFileSync(join(dir,'images',first.requestId+'.png'),Buffer.concat([png,Buffer.from('other')]));
    assert.doesNotMatch((await capture(2)).text,/prior_image_edits/);
    writeFileSync(join(dir,'images',first.requestId+'.png'),png);
    writeFileSync(join(dir,'images',edited.requestId+'.png'),png);
    const file = join(dir,expected.visual.guideFrames[1].path);
    writeFileSync(file,Buffer.concat([png,Buffer.from('revision')]));
    await assert.rejects(ROUTES.shot_image(edited.complete),/request_stale/);
    writeFileSync(file,png);
    const revision = readBoard(dir).win;
    revision.SCENES[1].visual.guideFrames[1].picture='A finger touches the splintered sill.';
    writeFileSync(join(dir,'scenes.js'),serializeBoard(revision));
    await assert.rejects(ROUTES.shot_image(edited.complete),/request_stale/);
  });
  it('refuses host completion after a plan or reference changes without relabelling its framing', () => {
    const { dir } = pictureBoard(); icons(dir);
    const args = { path: dir, id: 's0001', frame: 'start', prompt: 'Mina waits.' };
    const request = shotImageRequest(args);
    storyboardImages.deferShotImage(args, request); writeFileSync(request.file, png);
    writeShotIcons({ path: dir, shots: [{ id: args.id, size: 'cu' }] });
    const complete = { path: dir, id: args.id, frame: args.frame, action: 'complete', usedReferenceImages: request.inputs, requestId: request.requestId };
    assert.throws(() => storyboardImages.completeShotImage(complete), /request_stale/);
    reviewCamera(dir);
    const current = shotImageRequest(args);
    storyboardImages.deferShotImage(args, current); writeFileSync(current.file, png);
    writeFileSync(current.inputs[0], Buffer.concat([png, Buffer.from('changed')]));
    assert.throws(() => storyboardImages.completeShotImage({ ...complete, requestId: current.requestId, usedReferenceImages: current.inputs }), /input_changed/);
    assert.throws(() => storyboardImages.completeShotImage({ ...complete, requestId: '../outside' }), /request_required/);
    assert.throws(() => storyboardImages.completeShotImage({ ...complete, prompt: 'different' }), /completion_scope/);
  });
  it('checks the visible prop and background research when composing or editing a frame', () => {
    const {dir} = pictureBoard(); icons(dir);
    const board = readBoard(dir), doc = board.win.SB_DOC;
    applyStoryboard({path:dir, expectedSha256:board.sha256, assetSearch:{action:'restore'}});
    doc.props.push({ id: 'receipt', research: 'none' });
    doc.locations[0].layout = 'A shop sign hangs above the door.';
    const save = () => applyStoryboard({path:dir, draft:true, expectedSha256:readBoard(dir).sha256, globals:{SB_DOC:doc}});
    assert.throws(save,/asset_research_required: receipt/);
    writeFileSync(board.file,serializeBoard(board.win,board.header)); // Import a legacy board.
    const args = {path:dir, id:'s0001', frame:'start', prompt:'Mina waits.', location:'room'};
    assert.throws(() => shotImageRequest(args), /asset_research_required: room/);
    const observed = 'Two horizontal brackets hold the green sign above the door.';
    doc.locations[0].research = research(dir,observed);
    save();
    assert.throws(() => shotImageRequest({...args, props:['receipt']}), /asset_research_required: receipt/);
    const card = readBoard(dir).win.SCENES[0], at = {day:1, order:0};
    const visual = {...card.visual, props:['receipt'], propUsage:[{propId:'receipt', visible:false, start:at, end:at}]};
    assert.equal(applyStoryboard({path:dir, draft:true, shotsById:[{id:card.id, shot:{...card, visual}}]}).written, true);
    assert.ok(make(dir, 's0001', 'start', {location:'room'}).prompt.includes(observed));
    rmSync(join(dir, 'red-study.png'));
    assert.throws(() => shotImageRequest({path:dir, id:'s0001', frame:'start', editExisting:true, prompt:'Change the light.'}), /asset_research_required: room/);
  });
  it('refuses a missing reverse background and keeps end images based on their start', () => {
    const { dir } = pictureBoard();
    icons(dir);
    writeShotIcons({ path: dir, shots: [{ id: 's0002', backgroundView: 'back' }] });
    reviewCamera(dir);
    assert.throws(() => shotImageRequest({ path: dir, id: 's0002', frame: 'start', prompt: 'Mina waits.', location: 'room' }), /background_view_missing/);
    writeShotIcons({ path: dir, shots: [{ id: 's0002', backgroundView: 'front' }] });
    const start = make(dir, 's0002', 'start', { location: 'room' });
    assert.equal(start.inputs[0], join(dir, 'places/room.png'));
    assert.ok(start.warnings.some(f => /background_view_missing/.test(f.what)));
    const end = shotImageRequest({ path: dir, id: 's0002', frame: 'end', prompt: 'Mina leaves.' });
    assert.equal(end.inputs[0], start.file);
    assert.ok(!end.inputs.includes(join(dir, 'places/room.png')));
    assert.equal(shotIconsSchema.safeParse({ path: dir, shots: [{ id: 's0002', backgroundView: 'left' }] }).success, false);
  });
  it('updates an axis label and clears mutually exclusive neutral and crossing claims',()=>{
    const {dir}=pictureBoard();
    icons(dir);
    const write=patch=>writeShotIcons(shotIconsSchema.parse({path:dir,shots:[{id:'s0002',...patch}]}));
    const read=()=>readBoard(dir).win.SCENES[1].shot;
    const lineCrossing={method:'neutral',from:'old bank',to:'new bank',reason:'On-axis bridge.',bridgeShot:'s0001'};
    write({space:{line:'old bank'}});
    assert.equal(read().space.line,'old bank');
    write({lineNeutral:true});
    assert.equal(read().space?.line,undefined);
    write({lineCrossing});
    assert.equal(read().space.line,'new bank');
    assert.equal(read().lineNeutral,undefined);
    assert.throws(()=>write({lineNeutral:true,lineCrossing}),/shot_axis_conflict/);
    write({lineNeutral:true});
    assert.equal(read().lineCrossing,undefined);
  });
  it('separates optical and listening choices, retains sibling edits and rejects stored prompts on every card shape', () => {
    const {dir} = pictureBoard();
    icons(dir);
    const write = attrs => writeShotIcons({path:dir,shots:[{id:'s0001',...attrs}]});
    write({size:'ms',arrangement:'two',cutRole:'reaction',optics:{lensMm:50,fStop:2},soundPerspective:'full',
      depth:{mode:'shallow',reads:2,focus:'both faces at the same distance'},
      move:{id:'camera.dolly-in',reason:'Follow the note',target:'the note',path:'Slide past the shoulder.',on:'the bell rings'},
      focus:{id:'camera.rack-focus',reason:'Reveal the note',from:'two faces',to:'the note',on:'the seal breaks'}});
    write({optics:{lensMm:35}});
    const card = readBoard(dir).win.SCENES[0];
    assert.deepEqual([card.shot.size,card.shot.arrangement,card.shot.cutRole,card.shot.depth.sound,card.sound.perspective],
      ['ms','two','reaction',undefined,'full']);
    assert.deepEqual([card.visual.camera.lensMm,card.visual.camera.fStop,card.visual.camera.cue,card.shot.techniques.find(t=>t.id==='camera.rack-focus').on],
      [35,2,'the bell rings','the seal breaks']);
    for (const attrs of [{slide:{shots:[{group:1,prompt:'cached'}]}},{prompt:'cached'},{clip:{prompt:'cached'}},{video:{prompt:'cached'}},{video:{speechBinding:{videoPrompt:'cached'}}}]) {
      assert.throws(()=>applyStoryboard({path:dir,shotsById:[{id:card.id,shot:{...card,visual:{...card.visual,...attrs}}}]}),/video_prompt_deferred/);
    }
    assert.throws(()=>applyStoryboard({path:dir,shotsById:[{id:card.id,shot:{...card,shot:{...card.shot,size:'ots'}}}]}),/shot_size/);
    assert.equal(shotIconsSchema.safeParse({path:dir,shots:[{id:card.id,size:'insert'}]}).success,false);
    write({move:{id:'camera.dolly-in',reason:'Make the seal legible',speed:'slow'}});
    assert.equal(readBoard(dir).win.SCENES[0].visual.camera.path,'Slide past the shoulder.');
    assert.throws(()=>write({move:{id:'camera.static',path:'Slide past the shoulder.'}}),/move.path/);
    assert.throws(()=>write({move:{id:'camera.dolly-in',reason:'Look closer',path:'어깨를 지나간다'}}),/video_prompt_language/);
    write({move:{id:'camera.pan-right',reason:'Find the door'}});
    assert.equal(readBoard(dir).win.SCENES[0].visual.camera.path,undefined);
    write({soundPerspective:null,optics:null,move:null});
    const cleared = readBoard(dir).win.SCENES[0];
    assert.deepEqual([cleared.sound?.perspective,cleared.visual.camera?.lensMm,cleared.visual.camera?.cue],[undefined,undefined,undefined]);
  });
  it('MSR cast and frame changes synchronize sheet panels without waiting for shot_image', () => {
    const { root, dir } = pictureBoard();
    castFile(dir, ['mina', 'friend'], { root: join(root, 'data/c') });
    icons(dir);
    writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina', 'friend'] }] });
    let win = readBoard(dir).win;
    assert.deepEqual(win.SCENES[0].visual.references.map(r => r.id), [
      's0001-mina-face', 's0001-friend-face', 's0001-mina-front', 's0001-friend-front']);
    assert.ok(win.SCENES[0].visual.references.every(r => r.use === 'image'));
    const card = win.SCENES[0], references = card.visual.references.map(ref => ref.id === 's0001-friend-face'
      ? {...ref, character:'friend', use:'both'} : ref);
    applyStoryboard({path:dir,draft:true,shotsById:[{id:card.id,shot:{...card,visual:{...card.visual,references}}}]});
    make(dir,card.id,'start',{location:'room'});
    assert.deepEqual(readBoard(dir).win.SCENES[0].visual.references.find(ref => ref.id === 's0001-friend-face'),
      references.find(ref => ref.id === 's0001-friend-face'));
    assert.ok(win.SB_DOC.characters.find(c => c.id === 'friend').panels.face.endsWith('/friend/face.png'));
    writeShotIcons({ path: dir, shots: [{ id: 's0001', frames: { mode: 'first', reason: 'Frame route' } }] });
    writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['friend'] }] });
    writeShotIcons({ path: dir, shots: [{ id: 's0001', frames: { mode: 'reference', reason: 'MSR route' } }] });
    win = readBoard(dir).win;
    assert.deepEqual(win.SCENES[0].visual.references.filter(ref => ref.role === 'character').map(ref => ref.id).sort(),
      ['s0001-friend-back','s0001-friend-face','s0001-friend-front']);
  });
  it('sends canonical framing at delivery aspect and retains stale evidence across targeted edits', t => {
    const { root, dir } = pictureBoard();
    icons(dir);
    const view = { subject: 'Mina', reason: 'Read the reaction', crop: 'Mina centered', mode: 'front' };
    writeShotIcons({ path: dir, shots: [{ id: 's0001', size: 'mcu', view }] });
    const args = { path: dir, id: 's0001', frame: 'start', prompt: 'Mina waits.' };
    const start = make(dir, 's0001');
    assert.equal(start.args.prompt, start.prompt);
    assert.equal(start.args.size, '864x1536');
    assert.match(start.prompt, /chest up, frame bottom at mid-chest/);
    const status = () => readStoryboard({ path: dir, level: 'shot' }).imageFraming.find(row => row.id === 's0001');
    assert.equal(status().status, 'current');
    assert.equal(status().visualReview, 'not_reviewed');
    for (const crop of ['Full body, head to toe','ELS view. The crowd surrounds Mina.'])
      assert.throws(() => writeShotIcons({path:dir,shots:[{id:'s0001',size:'cu',view:{...view,crop}}]}),/shot_framing_conflict/);
    assert.equal(status().status, 'current');
    writeShotIcons({ path: dir, shots: [{ id: 's0001', size:'cu', view: { ...view, crop: 'Face and shoulder tops fill the frame' } }] });
    assert.equal(status().status, 'stale');
    reviewCamera(dir);
    assert.throws(() => shotImageRequest({ ...args, prompt: 'Wide shot of the room.' }), /shot_framing_conflict/);
    const editArgs = { ...args, editExisting: true, prompt: 'Make the coat blue.' };
    const edit = shotImageRequest(editArgs);
    assert.equal(edit.startBasis, start.startBasis);
    assert.ok(edit.warnings.some(f => /image_framing_stale/.test(f.what)));
    writeFileSync(edit.file, png); recordShotImage(editArgs, edit);
    reviewCamera(dir);
    assert.equal(status().status, 'stale');
    const reframeArgs = { ...args, editExisting: true, reframe: true, prompt: 'Mina looks left with closed relaxed lips.' };
    const reframe = shotImageRequest(reframeArgs);
    assert.deepEqual(reframe.inputs, [edit.file]);
    assert.match(reframe.prompt, /Opening crop: Face and shoulder tops/);
    assert.match(reframe.prompt, /looks left with closed relaxed lips/);
    assert.equal(reframe.args.prompt, reframe.prompt);
    assert.equal(reframe.args.size, '864x1536');
    assert.equal(reframe.startBasis, start.startBasis);
    assert.ok(reframe.warnings.some(f => /image_framing_stale/.test(f.what)));
    assert.throws(() => shotImageRequest({ ...reframeArgs, prompt: 'Full body, head to toe.' }), /shot_framing_conflict/);
    assert.throws(() => shotImageRequest({ ...args, reframe: true }), /image_edit_scope/);
    make(dir, 's0001');
    assert.equal(status().status, 'current');
    const bound = readBoard(dir).win.SCENES.find(shot => shot.id === 's0001');
    bound.shot.location = { id: 'room', revision: 1, stateId: 'day', cameraId: 'wide', mustShow: [],
      blocking: { actors: [{ id: 'mina', height: 1.7, start: { position: [0, 0, 0], rotationZDeg: 0 } }] } };
    applyStoryboard({ path: dir, shotsById: [{ id: bound.id, shot: bound }] });
    make(dir, 's0001');
    assert.equal(status().status, 'current');
    bound.shot.location.blocking.actors[0].start.position = [1, 0, 0];
    applyStoryboard({ path: dir, shotsById: [{ id: bound.id, shot: { ...readBoard(dir).win.SCENES.find(shot => shot.id === bound.id), shot: bound.shot } }] });
    reviewCamera(dir);
    assert.equal(status().status, 'stale');
    assert.ok(shotImageRequest(editArgs).warnings.some(f => /image_framing_stale/.test(f.what)));
    make(dir, 's0001');
    applyStoryboard({ path: dir, globals: { FORMAT: 'youtube-long-16x9' } });
    reviewCamera(dir);
    assert.equal(status().status, 'stale');
    assert.equal(shotImageRequest(args).args.size, '1536x864');
    // Exercise the fixed-size adapter while this historical model was available.
    t.mock.timers.enable({apis: ['Date'], now: new Date('2026-01-15T00:00:00Z')});
    chooseEpisodeImage(dir, { engine: 'gpt-image', model: 'gpt-image-1.5' }, 'Fixture: fixed size model');
    const fixed = shotImageRequest(args);
    assert.equal(fixed.args.size, '1536x1024');
    assert.ok(fixed.warnings.some(f => /image_aspect_mismatch/.test(f.what)));
  });
  it('asks once per episode before drawing from a sheet without every view', async () => {
    const {dir} = pictureBoard(); icons(dir);
    chooseEpisodeImage(dir,{engine:'gemini-image',model:'gemini-nano-banana-3',imageSize:'4K'},'Fixture: host shots');
    const args = {path:dir,id:'s0001',frame:'start',prompt:'Mina waits.'};
    const manifest = join(dir,'../../../assets/characters/mina/panels.json');
    const complete = JSON.parse(readFileSync(manifest,'utf8'));
    const without = (...views) => writeFileSync(manifest,JSON.stringify({...complete,
      panels:Object.fromEntries(Object.entries(complete.panels).filter(([view]) => !views.includes(view)))}));
    without('side');
    await assert.rejects(ROUTES.shot_image(args),/character_sheet_incomplete: mina has no side panel.*acceptIncompleteSheets: \["mina"\]/);
    // One question names the rest of the cast too.
    const cast = readFileSync(join(dir,'cast.json'),'utf8'), rows = JSON.parse(cast).characters;
    const folder = join(dir,'../../../assets/characters');
    cpSync(join(folder,'mina'),join(folder,'joon'),{recursive:true});
    writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:[...rows,{id:'joon',source:'../../../assets/characters/joon/identity.md'}]}));
    await assert.rejects(ROUTES.shot_image(args),/acceptIncompleteSheets: \["mina","joon"\]/);
    writeFileSync(join(dir,'cast.json'),cast);
    assert.ok(!(await ROUTES.shot_image({...args,acceptIncompleteSheets:['mina']})).isError);
    assert.ok(!(await ROUTES.shot_image(args)).isError);
    // Losing a body view is a new question, and the earlier answer does not cover it.
    without('side','back');
    await assert.rejects(ROUTES.shot_image({...args,acceptIncompleteSheets:['mina']}),/character_sheet_incomplete: mina has no side, back panel.*cannot be drawn/);
  });
  it('keeps the Nano Banana tier across a Flow shot, an API quote and an edit', async () => {
    const {dir} = pictureBoard(); icons(dir);
    chooseEpisodeImage(dir,{engine:'gemini-image',model:'gemini-nano-banana-3',imageSize:'4K'},'Fixture: 4K shots');
    const args = {path:dir,id:'s0001',frame:'start',prompt:'Mina waits.'};
    assert.equal(shotImageRequest({...args,size:'6120x10880'}).args.imageSize,'8K');
    assert.throws(()=>shotImageRequest({...args,size:'1080x1920'}),/image_size_unsupported/);
    const {structuredContent:plan} = await ROUTES.shot_image(args);
    assert.equal(plan.requestedSize,'4K');
    assert.equal(plan.handoff.aspectRatio,'9:16');
    const limit={reason:'upscale_limit',evidence:'Daily 4K upscale limit reached',reserveUsd:0.20};
    const base={directory:plan.directory,planId:plan.id};
    await assert.rejects(ROUTES.image_execute({...base,flowLimit:limit}),/upscale_source_required/);
    const original=join(dir,'original.png');
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=1530x2720','-frames:v','1',original]);
    const {structuredContent:quote} = await ROUTES.image_execute({...base,flowLimit:{...limit,upscaleSource:original}});
    assert.equal(quote.operation,'upscale');
    assert.equal(quote.sourceHash,createHash('sha256').update(readFileSync(original)).digest('hex'));
    assert.equal(quote.outputUsd,0.1134);
    const complete = {path:dir,id:args.id,action:'complete',requestId:plan.requestId,usedReferenceImages:plan.handoff.referenceImages};
    writeFileSync(plan.outputFile,png);
    await assert.rejects(ROUTES.shot_image(complete),/image_resolution_mismatch/);
    execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color=s=3060x5440','-frames:v','1',plan.outputFile]);
    assert.ok(!(await ROUTES.shot_image(complete)).isError);
    assert.equal(shotImageRequest({...args,editExisting:true,imageSize:'2K'}).args.imageSize,'2K');
  });
  it('refuses a paid fallback after the selected face changed but its previous file remains', async () => {
    const {root,dir} = pictureBoard(); icons(dir);
    chooseEpisodeImage(dir,{engine:'gemini-image',model:'gemini-nano-banana-3'},'Fixture: check the selected panel');
    const {structuredContent:plan} = await ROUTES.shot_image({path:dir,id:'s0002',frame:'start',prompt:'Mina waits.'});
    const base = {directory:plan.directory,planId:plan.id};
    const {structuredContent:quote} = await ROUTES.image_execute({...base,flowLimit:{
      reason:'generation_limit',evidence:'Daily limit reached',reserveUsd:0.20}});
    const folder = join(root,'data/c/assets/characters/mina');
    const file = join(folder,'panels.json');
    const data = JSON.parse(readFileSync(file,'utf8'));
    writeFileSync(join(folder,'new-face.png'),png);
    data.panels.face.file = 'new-face.png';
    writeFileSync(file,JSON.stringify(data));
    await assert.rejects(ROUTES.image_execute({...base,apiApproval:{
      quoteId:quote.quoteId,confirmCharge:true,reference:'Fixture approval'}}),/shot_image_request_stale/);
  });
  it('checks host attachments and restores a selected face without importing the sheet outfit', () => {
    const { dir, root } = pictureBoard(); icons(dir);
    const start = make(dir, 's0001');
    const args = { path: dir, id: 's0001', frame: 'start', editExisting: true, faceCharacter: 'mina', prompt: 'Correct her likeness.' };
    const request = shotImageRequest(args);
    const face = join(root, 'data/c/assets/characters/mina/face.png');
    assert.deepEqual(request.inputs, [start.file, face]);
    assert.match(request.prompt, /Image 2 is the registered face of mina/);
    assert.throws(() => shotImageRequest({ ...args, faceCharacter: 'unknown' }), /image_face_scope/);
    storyboardImages.deferShotImage(args, request);
    writeFileSync(request.file, png);
    const complete = { path: dir, id: args.id, frame: 'start', action: 'complete', requestId: request.requestId };
    for (const usedReferenceImages of [undefined, [start.file], [face, start.file]]) {
      assert.throws(() => storyboardImages.completeShotImage({ ...complete, usedReferenceImages }), /shot_image_reference_mismatch/);
    }
    assert.equal(readBoard(dir).win.SCENES[0].visual.frames.start, relative(dir, start.file));
    assert.equal(storyboardImages.completeShotImage({ ...complete, usedReferenceImages: request.inputs }).written, true);
  });
  it('prepares an inspected crop as the generation input without replacing the saved output', () => {
    const { dir } = pictureBoard();
    icons(dir);
    const start = make(dir, 's0001');
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=red:s=32x64', '-vf', 'drawbox=x=4:y=4:w=18:h=32:color=blue:t=fill', '-frames:v', '1', start.file]);
    const original = readFileSync(start.file);
    const args = { path: dir, id: 's0001', frame: 'start', editExisting: true, reframe: true,
      sourceCrop: { x: 4, y: 4, width: 18, height: 32 }, prompt: 'Mina waits.' };
    const request = shotImageRequest(args), prepared = request.inputs[0];
    assert.notEqual(prepared, start.file);
    assert.notEqual(prepared, request.file);
    assert.deepEqual(readFileSync(start.file), original);
    assert.equal(request.operation, 'edit');
    assert.equal(readImageMetadata(prepared).width, 864);
    assert.equal(readImageMetadata(prepared).height, 1536);
    const provenance = JSON.parse(readFileSync(prepared + '.source.json', 'utf8'));
    assert.deepEqual(provenance.crop, args.sourceCrop);
    assert.equal(provenance.sourceSha256, readImageMetadata(start.file).sha256);
    const pixel = execFileSync('ffmpeg', ['-v', 'error', '-i', prepared, '-vf', 'scale=1:1', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
    assert.ok(pixel[2] > 200 && pixel[0] < 25 && pixel[1] < 25, 'the selected blue region, not the surrounding red, reaches generation');
    assert.throws(() => shotImageRequest({ ...args, reframe: false }), /image_edit_scope/);
    assert.throws(() => shotImageRequest({ ...args, sourceCrop: { ...args.sourceCrop, x: 20 } }), /image_crop_bounds/);
    assert.throws(() => shotImageRequest({ ...args, sourceCrop: { ...args.sourceCrop, width: 20 } }), /image_crop_aspect/);
    storyboardImages.deferShotImage(args, request); writeFileSync(request.file, png);
    writeFileSync(start.file, Buffer.concat([original, Buffer.from('changed')]));
    assert.throws(() => storyboardImages.completeShotImage({ path: dir, id: args.id, frame: args.frame, action: 'complete', usedReferenceImages: request.inputs, requestId: request.requestId }), /input_changed/);
  });
  it('a group picture takes every body panel, and a small model gives those up before any face or the place', () => {
    const { root, dir } = pictureBoard(), cast = ['mina', 'friend', 'jun'];
    castFile(dir, cast, { root: join(root, 'data/c') });
    icons(dir);
    writeShotCharacters({ path: dir, shots: [{ id: 's0002', characters: cast }] });
    reviewCamera(dir);
    const plan = model => {
      chooseEpisodeImage(dir, { engine: 'mlx', model }, 'Fixture: ' + model);
      const { inputs, warnings } = shotImageRequest({ path: dir, id: 's0002', frame: 'start', prompt: 'p', location: 'room' });
      return { views: inputs.map(file => basename(file, '.png')).sort(), codes: warnings.map(w => w.code) };
    };
    const roomy = plan('Qwen-Image-2.1');
    assert.deepEqual(roomy.views, ['face', 'face', 'face', 'front', 'front', 'front', 'room']);
    assert.ok(!roomy.codes.includes('body_panel_omitted'));
    // One report names everyone without an approved head-and-body picture.
    assert.equal(roomy.codes.filter(code => code === 'proportion_baseline_missing').length, 1);
    const tight = plan('FLUX.2-klein-4B');
    assert.deepEqual(tight.views, ['face', 'face', 'face', 'room']);
    assert.ok(tight.codes.includes('body_panel_omitted'));
  });
  it('a sheet panel missing from panels.json or disk stops the frame instead of being dropped', () => {
    const { root, dir } = pictureBoard();
    icons(dir);
    const sheet = join(root, 'data/c/assets/characters/mina');
    rmSync(join(sheet, 'back.png'));
    assert.throws(() => shotImageRequest({ path: dir, id: 's0001', frame: 'start', prompt: 'p', location: 'room' }), /character_panel_missing: mina has no back panel/);
    writeFileSync(join(sheet, 'panels.json'), JSON.stringify({ panels: { face: { file: 'face.png' }, back: { file: 'back.png' } } }));
    assert.throws(() => shotImageRequest({ path: dir, id: 's0001', frame: 'start', prompt: 'p', location: 'room' }), /character_panel_missing: mina has no front panel/);
    // The sheet cast.json points at wins over the one found upward from the board.
    castFile(dir, ['mina'], { root: join(root, 'library') });
    assert.match(shotImageRequest({ path: dir, id: 's0001', frame: 'start', prompt: 'p', location: 'room' }).inputs[1], /library\/assets\/characters\/mina\/face\.png$/);
  });
  it('shot_characters allows five or more visible cast members across characters and bystanders', () => {
    const { root, dir } = pictureBoard();
    castFile(dir, ['mina', 'jun', 'sera', 'doyun', 'hana', 'tae'], { root: join(root, 'data/c') });
    writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina', 'jun', 'sera'], bystanders: ['doyun', 'hana', 'tae'] }] });
    const shot = readBoard(dir).win.SCENES[0];
    assert.deepEqual(shot.visual.character, ['mina', 'jun', 'sera']);
    assert.deepEqual(shot.visual.bystanders, ['doyun', 'hana', 'tae']);
    assert.throws(() => writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina', 'doyun'], bystanders: ['doyun'] }] }), /shot_bystander_listed/);
  });
  it('requires a composition for each shot and retains visible principals and scene anchor roles', () => {
    const {root,dir} = pictureBoard();
    castFile(dir,['mina','friend'],{root:join(root,'data/c')});
    const input = { sequence:'q1', no:1, place:'Room',time:'Night',event:'Meeting',summary:'Two people meet.' };
    writeStoryScenes({path:dir,scenes:[{...input,speakers:['mina'],frames:{}}]});
    icons(dir);
    const snapshot = () => readBoard(dir).win;
    const first = 's0001', last = 's0002';
    const {imageGaps}=createRequire(import.meta.url)('../../skills/storyboard/references/structure-contract.js');
    assert.deepEqual(imageGaps(snapshot()),['shot s0001 has no shot image','shot s0002 has no shot image']);
    assert.throws(()=>make(dir,last,'start',{role:'scene_start'}),/first card/);
    assert.throws(()=>make(dir,first,'start',{role:'shot_reference',bystanders:['mina']}),/scope/);
    const independentEnd = make(dir,last,'end',{role:'scene_end',location:'room'});
    assert.deepEqual(Object.keys(snapshot().STRUCTURE.scenes[0].frames),['end']);
    assert.doesNotMatch(independentEnd.prompt,/opens on Image 1|Image 1 supplies the opening/);
    const opening = make(dir,first,'start',{role:'scene_start',bystanders:['friend']});
    assert.ok(opening.inputs.some(file=>file.includes('/characters/friend/')));
    assert.deepEqual(imageGaps(snapshot()),['shot s0002 has no shot image']);
    const timed = snapshot();
    timed.SCENES[1].timeline = {startFrame:24, images:[{role:'start',frame:24,path:'places/key.png'}]};
    assert.deepEqual(imageGaps(timed),[]);
    timed.SCENES[1].timeline.images[0].frame++;
    assert.deepEqual(imageGaps(timed),['shot s0002 has no shot image']);
    writeShotCharacters({path:dir,shots:[{id:last,characters:['mina','friend']}]});
    for (const generated of [make(dir,last,'start',{role:'shot_reference'}),make(dir,last,'end',{role:'scene_end'})])
      assert.ok(generated.inputs.some(file=>file.includes('/characters/friend/')));

    const board=snapshot(), frames=board.STRUCTURE.scenes[0].frames;
    assert.match(frames.start,/scene_start/); assert.match(frames.end,/scene_end/);
    assert.match(board.SCENES[1].referenceImage,/shot_reference/);
    assert.deepEqual(imageGaps(board),[]);
    assert.ok(board.SCENES.every(card=>!card.visual.frames?.start && !card.visual.frames?.end));
    const direction = {stagedAction:false,openingPositions:[],emotion:'Hope returns.'};
    writeStoryScenes({path:dir,scenes:[{...input,videoDirection:direction}]});
    writeStoryScenes({path:dir,scenes:[{...input,frames:{start:'places/key.png'}}]});
    assert.equal(snapshot().STRUCTURE.scenes[0].videoOpeningSha256,createHash('sha256').update(png).digest('hex'));
    writeStoryScenes({path:dir,scenes:[{...input,frames:{}}]});
    assert.equal(snapshot().STRUCTURE.scenes[0].videoOpeningSha256,undefined);
    assert.throws(()=>writeStoryScenes({path:dir,scenes:[{...input,speakers:[]}]}),/scene_speaker_mismatch/);
    assert.throws(()=>writeStoryScenes({path:dir,scenes:[{...input,speakers:['mina'],speakerReferences:[{character:'extra',path:'places/key.png'}]}]}),/scene_reference_owner/);
  });
  it('reuses the opening’s scene geography without copying its crop or losing a reverse view', () => {
    const {dir} = pictureBoard();
    const scene = {sequence:'q1',no:1,place:'Room',time:'Night',event:'Meeting',summary:'They talk across a table.',
      speakers:['mina'], directionDefaults:{axis:'Keep the camera on the aisle end. Mina faces across the table.'}};
    writeStoryScenes({path:dir,scenes:[scene]});
    const {win,sha256} = readBoard(dir);
    applyStoryboard({path:dir,draft:true,expectedSha256:sha256,globals:{SB_DOC:{...win.SB_DOC,locations:[
      {id:'room',layout:'Separate seats sit on opposing sides of the grill.',invariants:'One green window beyond the table.',
        panels:{front:'places/room.png',back:'places/back.png'}},
      {id:'terrace',imageUrl:'places/back.png'},
    ]}}});
    chooseEpisodeImage(dir,{engine:'host',model:'host-managed',host:'codex'},'Fixture: inspect the actual host image inputs');
    writeFileSync(join(dir,'places/back.png'),png);
    icons(dir);
    writeShotIcons({path:dir,shots:[{id:'s0002',view:{mode:'three-quarter-left',subject:'Mina waiting',subjectId:'mina',
      crop:'Mina from the crown to mid-chest, with the aisle at right',reason:'Keep the glance readable.'}}]});
    const next = {path:dir,id:'s0002',role:'shot_reference',frame:'start',prompt:'Mina looks toward the other seat.'};
    reviewCamera(dir);
    const unanchored = shotImageRequest(next);
    assert.ok(unanchored.warnings.some(row=>row.what.startsWith('scene_composition_reference_missing:')));
    const first = make(dir,'s0001','start',{role:'shot_reference',location:'room'});
    assert.match(first.prompt,/Separate seats sit on opposing sides of the grill/);
    assert.match(first.prompt,/Keep the camera on the aisle end/);
    reviewCamera(dir);
    assert.equal(readBoard(dir).win.SCENES[0].visual.locationId,'room');
    const later = shotImageRequest(next);
    assert.equal(later.inputs[0], first.file);
    assert.deepEqual(later.args.referenceImages,later.inputs);
    assert.equal(later.refs[0].role,'continuity');
    assert.equal(later.refs[0].use,'image');
    assert.match(later.prompt,/Mina from the crown to mid-chest/);
    assert.match(later.prompt,/Use the current shot’s crop, camera side, visible cast, action phase and prop state/);
    assert.ok(later.inputHashes[first.file]);
    assert.throws(() => shotImageRequest({...next,location:'terrace'}), /scene_location_conflict/);

    writeShotIcons({path:dir,shots:[{id:'s0002',backgroundView:'back'}]});
    reviewCamera(dir);
    const reverse = shotImageRequest({...next,props:['key']});
    assert.deepEqual(reverse.inputs.slice(0,2),[join(dir,'places/back.png'),first.file]);
    assert.equal(reverse.inputs.length,5);
    assert.match(reverse.inputs[4],/reference-sheet-[a-f0-9]+\.png$/);
    assert.equal(readImageMetadata(reverse.inputs[4]).width,1024);
    assert.match(reverse.prompt,/Image 5, row 1, column 2 shows the key prop/);
    assert.ok(reverse.inputHashes[join(dir,'places/key.png')]);
    assert.ok(!reverse.prompt.includes("Keep Image 1's physical arrangement"));
    storyboardImages.deferShotImage(next, reverse);
    writeFileSync(reverse.file,png);
    make(dir,'s0001','start',{role:'shot_reference',location:'room'});
    const completion = {path:dir,id:next.id,frame:'start',action:'complete',usedReferenceImages:reverse.inputs,requestId:reverse.requestId};
    assert.throws(()=>storyboardImages.completeShotImage(completion),/shot_image_request_stale/);
    const finalOpening = make(dir,'s0002','start',{role:'shot_reference',location:'room'});
    const finalImage = make(dir,'s0002','end',{role:'scene_end'});
    assert.equal(finalImage.inputs[0],finalOpening.file);
    assert.match(finalImage.prompt,/final shot’s opening composition/);
  });
  it('retains the incoming landing and invalidates a cut when only waypoint bytes or focus change', () => {
    const {dir}=pictureBoard();
    icons(dir);
    const {file,win}=readBoard(dir);
    const [a,b]=win.SCENES;
    for (const name of ['start','via','end','other']) writeFileSync(join(dir,name+'.png'),name);
    a.referenceImage='start.png';
    b.referenceImage='other.png';
    a.visual.guideFrames=['start','via','end'].map(cameraAnchor=>({cameraAnchor,required:true,
      triggers:[cameraAnchor==='start'?'opening':'continuity'],picture:cameraAnchor,path:cameraAnchor+'.png'}));
    writeFileSync(file,serializeBoard(win));
    const args={path:dir,shotId:b.id};
    const before=checkComposition(args).shots[0];
    assert.equal(before.incoming.end.path,'end.png');
    assert.equal(before.incoming.guides[1].image.path,'via.png');
    args.reviewed=[{shotId:b.id,basis:before.basis}];
    const original=checkComposition({path:dir,shotId:a.id}).shots[0];
    assert.equal(original.pictureReview,'unverified');
    const reads=original.pictureChecks.map(check=>({shotId:a.id,basis:original.basis,slot:check.slot,
      sha256:check.sha256,reviewer:'Host',observation:'The envelope stays under the glass.',verdict:'consistent'}));
    const audit=()=>checkComposition({path:dir,shotId:a.id,pictureReads:reads}).shots[0];
    const landing=reads.at(-1);
    landing.hands=[{actor:'guest',side:'right',holding:'slip',height:'waist'}];
    const arrival={...landing,shotId:b.id,basis:before.basis,slot:before.pictureChecks[0].slot,
      sha256:before.pictureChecks[0].sha256,hands:[{actor:'mina',side:'left',holding:'slip',height:'chest'}]};
    const joinRead=()=>checkComposition({...args,pictureReads:[...reads,arrival]}).shots[0].joinChecks;
    assert.deepEqual(joinRead(),['prop_transfer_unseen slip']);
    arrival.hands.push({...landing.hands[0]});
    assert.deepEqual(joinRead(),['prop_contact_unverified slip']);
    arrival.hands.pop();
    arrival.hands[0].actor='guest';
    arrival.hands[0].side='right';
    assert.deepEqual(joinRead(),['prop_height_change slip waist chest']);
    arrival.verdict='conflict';
    assert.deepEqual(joinRead(),['prop_height_change slip waist chest']);
    arrival.verdict='consistent';
    reads[0].hands=landing.hands;
    delete landing.hands;
    assert.deepEqual(joinRead(),['prop_height_change slip waist chest']);
    const carry=checkComposition({...args,pictureReads:[...reads,arrival]}).shots[0].gripSources;
    assert.equal(carry[0].slot,reads[0].slot);
    assert.equal(carry[0].from,a.id);
    landing.departures=[{actor:'guest',side:'right',holding:'slip',edge:'bottom',cue:'The hand dips below the rail.'}];
    assert.deepEqual(joinRead(),['prop_path_unverified slip bottom']);
    landing.departures[0].side='left';
    assert.equal(audit().selection,'blocked');
    delete landing.departures;
    reads[0].details={wardrobe:'changed',prop:'match',set:'hidden'};
    assert.equal(audit().selection,'blocked');
    assert.equal(audit().pictureReview,'conflict');
    assert.equal(checkComposition({path:dir,shotId:a.id,pictureReads:reads}).selection,'blocked');
    delete reads[0].details;
    assert.equal(audit().selection,'unverified');
    assert.equal(audit().pictureReview,'consistent');
    assert.notEqual(audit().continuityDecision,'consistent');
    reads[0].verdict='conflict';
    assert.equal(audit().continuityDecision,'conflict');
    reads[0].verdict='consistent';
    writeFileSync(join(dir,'via.png'),'a different picture');
    assert.equal(audit().pictureReview,'unverified');
    assert.equal(checkComposition(args).shots[0].review,'stale');
    writeFileSync(join(dir,'via.png'),'via');
    a.shot.depth={mode:'shallow',focus:'The envelope'};
    writeFileSync(file,serializeBoard(win));
    assert.equal(checkComposition(args).shots[0].review,'stale');
    a.visual.guideFrames[1].path='absent.png';
    writeFileSync(file,serializeBoard(win));
    assert.equal(checkComposition(args).shots[0].review,'unverified');
  });
  it('rejects competing opening drafts and updates the same image through any existing shot alias',async()=>{
    const {patchImageDrafts}=await import('../dist/storyboard.js');
    const variants=TOOLS.find(t=>t.name==='storyboard_apply').inputSchema.properties.imagePromptDrafts.items.anyOf;
    assert.deepEqual(variants.map(v=>v.required),[['id','role','prompt'],['id','guideFrame','prompt']]);
    const id='s0001',scene={no:1,render:{mode:'generated_video'}};
    const card={id,scene:1,shot:{render:{mode:'generated_video'}},visual:{
      guideFrames:[{triggers:['opening'],prompt:'Old.'},{triggers:['reaction'],prompt:'Separate.'}],
      imagePromptDrafts:{start:'First.',shot_reference:'Second.'}}};
    const change=(shots,...drafts)=>patchImageDrafts(shots,[scene],drafts,true);
    const aliases=[{guideFrame:1},{role:'shot_reference'},{role:'start'}];
    for(const alias of aliases) {
      const shots=[structuredClone(card)];
      const draft={id,...alias,prompt:'Mina turns left.'};
      change(shots,draft);
      const {imagePromptDrafts,guideFrames}=shots[0].visual;
      assert.deepEqual(Object.values(imagePromptDrafts),[draft.prompt,draft.prompt]);
      assert.deepEqual(guideFrames.map(g=>g.prompt),[draft.prompt,'Separate.']);
      for(const other of aliases)
        assert.throws(()=>change([structuredClone(card)],draft,{id,...other,prompt:'Mina turns right.'}),/duplicate frame/);
    }
  });
  it('blocks a read of different bytes from the production opening or end',()=>{
    const {dir}=pictureBoard();
    icons(dir);
    const {file,win}=readBoard(dir);
    const a=win.SCENES[0];
    for (const name of ['start','end','other']) writeFileSync(join(dir,name+'.png'),name);
    a.referenceImage='start.png';
    a.visual.frames={mode:'first_last',start:'start.png',end:'end.png'};
    a.visual.guideFrames=['start','end'].map(cameraAnchor=>({cameraAnchor,required:true,
      triggers:[cameraAnchor==='start'?'opening':'result'],picture:cameraAnchor,path:'other.png'}));
    writeFileSync(file,serializeBoard(win));
    const check=()=>checkComposition({path:dir,shotId:a.id}).shots[0];
    const row=check();
    for(const phase of ['start','end']) assert.ok(row.findings.includes('guide_binding_conflict '+phase));
    assert.equal(row.selection,'blocked');
    a.visual.guideFrames[1].path='end.png';
    writeFileSync(join(dir,'other.png'),'start');
    writeFileSync(file,serializeBoard(win));
    assert.ok(!check().findings.some(f=>f.startsWith('guide_binding_conflict ')));
  });
  it('returns body sizes against the Blender guide without touching the basis or the selection',()=>{
    const {dir}=pictureBoard();
    icons(dir);
    const {file,win}=readBoard(dir), a=win.SCENES[0];
    for (const name of ['shot','guide']) writeFileSync(join(dir,name+'.png'),name);
    a.referenceImage='shot.png';
    a.visual.guideFrames=undefined;
    a.visual.stagingPreview={start:{path:'guide.png'}};
    writeFileSync(file,serializeBoard(win));
    const check=bodyReads=>checkComposition(compositionCheckSchema.parse({path:dir,shotId:a.id,...(bodyReads && {bodyReads})})).shots[0];
    const before=check(), [slot]=before.bodyChecks;
    assert.deepEqual([slot.slot,slot.status,slot.people.map(p=>p.id)],['start','unread',['mina']]);
    const read=size=>[{shotId:a.id,slot:'start',sha256:slot.sha256,guideSha256:slot.guide.sha256,
      people:[{id:'mina',guide:{crown:.2,feet:.8},picture:size,build:'match'}]}];
    const after=check(read({crown:.1,feet:.9}));
    assert.deepEqual([after.bodyChecks[0].findings,after.bodyChecks[0].redo],[['body_scale mina 1.333'],'picture']);
    const verdicts=({bodyChecks,...row})=>row;
    assert.deepEqual(verdicts(after),verdicts(before));
    assert.throws(()=>check(read({crown:.9,feet:.1})),/feet/);
  });
  it('checks a held prop at a waypoint and compares its face across a cut independently of the viewing side',()=>{
    const {dir}=pictureBoard();
    icons(dir);
    const {file,win}=readBoard(dir);
    const [a,b]=win.SCENES;
    for(const shot of [a,b]){
      shot.visual.locationId='room';
      shot.referenceImage=shot.id+'.png';
      writeFileSync(join(dir,shot.referenceImage),png);
    }
    const cam={position:[0,-3,1.5],target:[0,0,1.5],lensMm:50};
    const front={position:[0,-.5,1.3],normal:[0,-1,0],readers:['camera']};
    const hall={actors:{mina:{height:1.65,position:[0,0,0]}},
      cameras:{[a.id]:cam,[b.id]:{...cam,position:[0,-3.0000001,1.5]}},
      focusMarks:{[a.id]:{start:{props:{slip:front}}},
        [b.id]:{start:{props:{slip:{...front,normal:[0,1,0],readers:['mina']}}}}}};
    win.SB_DOC.spatialContinuity={version:1,places:{room:hall}};
    a.visual.guideFrames=['opening','continuity'].map(trigger=>({triggers:[trigger],picture:'Mina holds the slip.',path:a.referenceImage}));
    const read=(via=.18,arrival=.1,edit=()=>{})=>{
      writeFileSync(file,serializeBoard(win));
      const pictureReads=checkComposition({path:dir}).shots.flatMap(s=>s.pictureChecks.map(c=>({
        shotId:s.id,basis:s.basis,sha256:c.sha256,slot:c.slot,reviewer:'Host',verdict:'consistent',
        observation:'The slip rests between two fingertips.',
        hands:[{actor:'mina',holding:'slip',side:'left',forearmFrom:s.id===a.id?'left':'right',thumb:s.id===a.id?'near':'far',
          face:s.id===a.id?'front':'back',height:'chest'}],
        propSpans:[{id:'slip',width:s.id===b.id ? arrival : c.slot==='guide-2' ? via : .1}]})));
      edit(pictureReads);
      return checkComposition({path:dir,pictureReads}).shots;
    };
    const first=read();
    assert.match(first[0].joinChecks.join(),/prop_scale_change slip/);
    assert.match(first[1].joinChecks.join(),/prop_grip_change slip mina forearmFrom.*prop_grip_change slip mina thumb/);
    assert.match(first[1].joinChecks.join(),/prop_face_change slip/);
    assert.ok(first[1].joinChecks.includes('prop_turn_unverified slip front back'));
    assert.match(read(.09,.112)[1].joinChecks.join(),/prop_scale_change slip s0001 0.09 0.112/);
    hall.cameras[b.id].position=[0,3,1.5];
    hall.focusMarks[b.id].start.props.slip={...front,readers:['mina']};
    assert.deepEqual(read()[1].joinChecks,[]);
    const missing=read(.1,.1,rows=>{
      for (const r of rows) {
        delete r.hands[0].thumb;
        delete r.hands[0].face;
      }
    });
    assert.ok(missing[0].joinChecks.includes('prop_contact_unknown slip mina'));
    hall.cameras[b.id].position=[1,-3,1.5];
    hall.focusMarks[b.id].start.props.slip={...front,face:'front'};
    const sameSide=read(.1,.1)[1];
    assert.ok(sameSide.joinChecks.includes('prop_turn_unverified slip front back'));
    assert.equal(sameSide.selection,'blocked');
    a.visual.guideFrames.forEach((g,i)=>g.visibleHands=[{actor:'mina',side:'left',holding:'slip',
      height:'chest',face:i?'back':'front',thumb:i?'far':'near',forearmFrom:i?'upper_right':'left'}]);
    const jump=read(.1,.1,rows=>{ rows[1].hands=a.visual.guideFrames[1].visibleHands; })[0];
    assert.equal(jump.pictureReview,'consistent');
    assert.ok(jump.joinChecks.includes('prop_grip_change slip mina forearmFrom left upper_right'));
    assert.ok(jump.joinChecks.includes('prop_turn_unverified slip front back'));
    assert.equal(jump.selection,'blocked');
    delete hall.focusMarks;
    delete a.visual.guideFrames;
    const bare=read(.1,.1,rows=>{for (const r of rows) {
      delete r.hands[0].thumb;
      delete r.hands[0].face;
    }});
    assert.ok(bare[0].motionChecks.some(x=>x.startsWith('prop_form_unknown slip ')));
    const claim=read(.1,.1,rows=>{
      for (const r of rows.slice(0,1)) {
        const h=r.hands[0];
        delete h.face;
        delete h.thumb;
        h.form='solid';
      }
      rows[1].hands[0].form='flat';
    });
    assert.match(claim[0].motionChecks.join(),/prop_form_unknown/);
    assert.ok(claim[1].pictureChecks[0].findings.includes('picture_form_conflict slip'));
    assert.ok(read(.1,.1,rows=>rows.splice(0,1))[1].historyChecks.includes('history_unverified '+a.id));
    const unseen=read(.1,.1,rows=>{for (const r of rows) r.details={wardrobe:'match',set:'match',prop:'match'};});
    assert.ok(unseen[1].historyChecks.includes('history_unverified '+a.id));
    hall.cameras[b.id].position=[0,-3.0001,1.5];
    const moved=read(.1,.1,rows=>{rows.at(-1).hands[0].face='front'});
    assert.match(moved[1].joinChecks.join(),/prop_grip_change slip mina forearmFrom/);
    assert.ok(read(.1,.1)[1].motionChecks.includes('prop_turn_unverified slip front back'));
  });
  it('distinguishes reciprocal shoulders from a closer same-side view and binds both ends of the cut', () => {
    const {dir} = pictureBoard();
    icons(dir);
    const overShoulder = (viewerId, subjectId) => ({
      mode:'ots', viewerId, subjectId, subject:'The listener', crop:'Chest and face', reason:'Show the reaction.',
    });
    writeShotIcons({path:dir,shots:[
      {id:'s0001',view:overShoulder('mina','guest')}, {id:'s0002',view:overShoulder('guest','mina')},
    ]});
    const first = make(dir,'s0001','start',{role:'shot_reference',location:'room'});
    const args = {path:dir,id:'s0002',role:'shot_reference',frame:'start',prompt:'Mina glances away from the guest.'};
    reviewCamera(dir);
    const reverse = shotImageRequest(args);
    assert.equal(reverse.inputs[0],join(dir,'places/room.png'));
    assert.ok(reverse.warnings.some(f => f.what.includes('reverse_same_background_panel')));
    assert.match(reverse.prompt,/observer guest, looking toward mina/);
    make(dir,'s0002','start',{role:'shot_reference',location:'room'});
    const select = {path:dir,shotId:'s0002'};
    const shot = checkComposition(select).shots[0];
    assert.equal(shot.incoming.id,'s0001');
    assert.ok(shot.findings.includes('reverse_same_background_panel'));
    const reviewed = [{shotId:shot.id,basis:shot.basis}];
    assert.equal(checkComposition({...select,reviewed}).shots[0].review,'evidence_current');
    // Changing only angle invalidates that shot and its immediate playback successor, not unrelated later shots.
    const allReviewed = checkComposition({path:dir}).shots.map(row => ({shotId:row.id,basis:row.basis}));
    assert.equal(allReviewed.length,2);
    writeShotIcons({path:dir,shots:[{id:'s0001',angle:'high'}]});
    const afterAngle = checkComposition({path:dir,reviewed:allReviewed}).shots;
    assert.equal(afterAngle[0].direction.angle,'high');
    assert.equal(afterAngle[0].review,'stale');
    assert.equal(afterAngle[1].review,'stale');
    writeShotIcons({path:dir,shots:[{id:'s0001',angle:'eye'}]});
    assert.equal(checkComposition({...select,reviewed}).shots[0].review,'evidence_current');
    writeFileSync(first.file,'changed opening');
    assert.equal(checkComposition({...select,reviewed}).shots[0].review,'stale');
    writeShotIcons({path:dir,shots:[{id:'s0002',view:overShoulder('mina','guest')}]});
    assert.equal(checkComposition(select).shots[0].incoming.reverse,false);
    reviewCamera(dir);
    assert.equal(shotImageRequest(args).inputs[0],first.file);
    writeShotIcons({path:dir,shots:[{id:'s0002',view:overShoulder('guest','mina'),backgroundPlate:'places/key.png'}]});
    reviewCamera(dir);
    assert.equal(shotImageRequest(args).inputs[0],join(dir,'places/key.png'));
    assert.equal(checkComposition(select).shots[0].references.panel.path,'places/key.png');
    writeShotIcons({path:dir,shots:[{id:'s0002',backgroundPlate:null}]});
    reviewCamera(dir);
    assert.ok(shotImageRequest(args).warnings.some(f => f.what.includes('reverse_same_background_panel')));
    assert.throws(()=>checkComposition({path:dir,shotId:'unknown'}),/composition_shot_unknown/);
  });
  it('a frame composes the place, then the sheet panels, after every shot has its icons', () => {
    const { root, dir } = pictureBoard();
    assert.throws(() => shotImageRequest({ path: dir, id: 's0001', frame: 'start', prompt: 'p', location: 'room' }), /story_order.*no render route/);
    icons(dir);
    const start = make(dir, 's0001', 'start', { location: 'room' });
    assert.deepEqual(start.inputs.map((f) => f.split('/').slice(-2).join('/')), ['places/room.png', 'mina/face.png', 'mina/body.png', 'mina/back.png']);
    assert.match(start.prompt, /Image 1 shows the room location[;.].*Image 2 shows mina's face and hair\..*Medium shot, waist up, at eye level/);
    const shot = readBoard(dir).win.SCENES[0];
    assert.equal(shot.visual.frames.start, 'images/s0001-start-v1.png');
    assert.equal(shot.visual.bg, shot.visual.frames.start);
    assert.deepEqual(shot.visual.references.map((r) => [r.role, r.use]), [['character', 'image'], ['character', 'image'], ['character', 'image'], ['background', 'image']]);
    assert.throws(() => shotImageRequest({ path: dir, id: 's0001', frame: 'end', prompt: 'p' }), /story_order.*first_last/);
    assert.equal(make(dir, 's0001').requestId, 's0001-start-v2');
    chooseEpisodeImage(dir, { engine: 'astra-genai', model: 'z-image-turbo' }, 'Fixture: a one-picture image model');
    assert.throws(() => shotImageRequest({ path: dir, id: 's0002', frame: 'start', prompt: 'p', location: 'room' }), /image_references_unsupported/);
    chooseEpisodeImage(dir, { engine: 'mlx', model: 'FLUX.2-klein-4B' }, 'Fixture: an MLX edit pack with three references');
    assert.equal(shotImageRequest({ path: dir, id: 's0002', frame: 'start', prompt: 'p', location: 'room' }).inputs.length, 4);
    assert.throws(() => shotImageRequest({ path: dir, id: 's0002', frame: 'start', prompt: 'p', location: 'room', props: ['key'] }), /image_references_unsupported.*takes 4/);
    chooseEpisodeImage(dir, { engine: 'mlx', model: 'Qwen-Image-2.1' }, 'Fixture: an MLX edit pack with nine references');
    assert.equal(shotImageRequest({ path: dir, id: 's0002', frame: 'start', prompt: 'p', location: 'room', props: ['key'] }).inputs.length, 5);
    applyStoryboard({path:dir,draft:true,scenes:[{no:1,render:{mode:'motion_html',reason:'a diagram'}}]});
    reviewCamera(dir);
    assert.throws(() => shotImageRequest({ path: dir, id: 's0002', frame: 'start', prompt: 'p' }), /shot_image: s0002 is a motion_html cut/);
  });
  it('a frame takes each visible prop\'s picture in its condition at that end of the shot, with its description and state', () => {
    const { dir } = pictureBoard();
    for (const name of ['watch-intact', 'watch-cracked']) writeFileSync(join(dir, `places/${name}.png`), png);
    const board = readBoard(dir), { win } = board;
    const watch = { id: 'watch', name: '시계', tracking: 'continuity', description: 'a silver pocket watch', appearanceVersion: 'v2', references: [
      { path: 'places/key.png', version: 'v1' }, { path: 'places/watch-cracked.png', version: 'v2', condition: 'cracked' }, { path: 'places/watch-intact.png', version: 'v2', condition: 'intact' }] };
    const props = [watch, { id: 'key', imageUrl: 'places/key.png' }, { id: 'note', description: '접힌 쪽지', imageUrl:'places/key.png' },
      { id: 'cup', references: [{ path: 'places/key.png', version: 'v1', condition: 'full' }] }];
    const continuity = { version: 1, timelineId: 'main', initial: [{ propId: 'watch', at: { day: 1, order: 0 }, state: { ownerId: 'mina', holderId: 'mina', location: 'left hand', condition: 'intact' } }],
      events: [{ id: 'drop', propId: 'watch', kind: 'damage', at: { day: 1, order: 2 }, from: { condition: 'intact' }, to: { condition: 'cracked' }, shotIds: ['s0002'],
        reason: 'Mina drops it', recordedAt: '2026-11-02T00:00:00Z', recordedBy: 'author' }] };
    const visual = (id, extra) => ({ ...win.SCENES.find((s) => s.id === id).visual, ...extra });
    applyStoryboard({ path: dir, draft: true, expectedSha256: board.sha256, globals: { SB_DOC: { ...win.SB_DOC, characters: [{ id: 'mina' }] } }, propSheet: { props, continuity }, shotsById: [
      { id: 's0001', shot: { ...win.SCENES[0], visual: visual('s0001', { props: ['key', 'note', 'cup'], propUsage: [{ propId: 'key', start: { day: 1, order: 0 }, end: { day: 1, order: 0 }, visible: false }] }) } },
      { id: 's0002', shot: { ...win.SCENES[1], visual: visual('s0002', { props: ['watch'], propUsage: [{ propId: 'watch', start: { day: 1, order: 1 }, end: { day: 1, order: 2 } }] }) } }] });
    icons(dir);
    // The hidden key stays out. The visible props keep their references, even without an English description.
    const first = shotImageRequest({ path: dir, id: 's0001', frame: 'start', prompt: 'p', location: 'room' });
    assert.deepEqual(first.refs.filter((r) => r.role === 'prop').map((r) => [r.id, r.path]), [['s0001-prop-note', 'places/key.png'], ['s0001-prop-cup', 'places/key.png']]);
    assert.deepEqual(first.warnings.map((w) => w.what.split(' ').slice(0, 3).join(' ')).filter((w) => /prop\b/.test(w)), ["the note prop's"]);   // the hidden key is not drawn, so its missing look-up is not this frame's
    // The opening holds the intact watch of the current version; the closing, after the drop, the cracked one.
    const start = make(dir, 's0002', 'start', { location: 'room' });
    const prop = (request) => request.refs.find((r) => r.role === 'prop');
    assert.deepEqual([prop(start).path, prop(start).purpose], ['places/watch-intact.png', 'the watch prop: a silver pocket watch; held by mina; at left hand; condition intact']);
    assert.match(start.prompt, /Image 5 shows the watch prop: a silver pocket watch; held by mina; at left hand; condition intact\./);
    const end = make(dir, 's0002', 'end', { props: ['watch'] });
    assert.deepEqual([prop(end).path, /condition cracked/.test(prop(end).purpose)], ['places/watch-cracked.png', true]);
    // An error on another shot leaves this one's state alone.
    // Adding a prop to s0001 stales scene 1's camera review (P1-3), so re-review before requesting the next shot image.
    const other = readBoard(dir);
    applyStoryboard({ path: dir, draft: true, expectedSha256: other.sha256, shotsById: [{ id: 's0001', shot: { ...other.win.SCENES[0],
      visual: { ...other.win.SCENES[0].visual, props: [...other.win.SCENES[0].visual.props, 'watch'] } } }] });
    assert.throws(() => shotImageRequest({ path: dir, id: 's0002', frame: 'start', prompt: 'p', location: 'room' }), /camera_review_required.*stale/);
    reviewCamera(dir);
    const unaffected = shotImageRequest({ path: dir, id: 's0002', frame: 'start', prompt: 'p', location: 'room' });
    assert.deepEqual([prop(unaffected).path, unaffected.warnings.some((w) => /ledger/.test(w.what))], ['places/watch-intact.png', false]);
    // An error on this prop is reported and it still goes in, by its unconditioned picture and without a state.
    const broken = readBoard(dir);
    applyStoryboard({ path: dir, draft: true, expectedSha256: broken.sha256, propSheet: { props, continuity: { ...continuity, events: [{ ...continuity.events[0], from: { condition: 'cracked' } }] } } });
    const fallback = shotImageRequest({ path: dir, id: 's0002', frame: 'start', prompt: 'p', location: 'room' });
    assert.equal(prop(fallback).path, 'places/key.png');
    assert.ok(fallback.warnings.some((w) => /^the prop ledger has errors for the watch prop/.test(w.what)));
    assert.doesNotMatch(prop(fallback).purpose, /held by/);
  });
  it('action and sound are editable before images and inspected bindings follow their own shot', () => {
    const { dir } = pictureBoard();
    icons(dir);
    const early = writeShotPrompt({ path: dir, id: 's0001', action: 'Mina turns.', sound: 'Rain.' });
    assert.ok(early.written);
    assert.equal(early.prompt, undefined);
    assert.throws(() => writeShotPrompt({ path: dir, id: 's0001', action: 'Mina turns.', speakerBindings: [{speaker:'mina',screenPosition:'left',description:'Woman in blue'}] }), /shot opening/);
    make(dir, 's0001', 'start', { location: 'room' });
    make(dir, 's0002', 'start', { location: 'room' });
    assert.throws(() => shotImageRequest({ path: dir, id: 's0002', frame: 'end', prompt: 'p', location: 'room' }), /keeps its place/);
    const ended = make(dir, 's0002', 'end', { props: ['key'] });
    assert.match(ended.inputs[0], /images\/s0002-start-v1\.png$/);
    assert.deepEqual([ended.inputs.length, readBoard(dir).win.SCENES[1].visual.frames.endProps], [5, ['key']]);
    writeShotPrompt({ path: join(dir, 'scenes.js'), id: 's0001', action: 'Mina turns to the door.', openingPositions: [{ character: 'mina', images: [1], position: 'by the door on the left' }], speakerBindings: [
      { speaker: 'mina', screenPosition: 'left', description: 'the woman in blue' }
    ] });
    const bound = readBoard(dir).win.SCENES[0].visual.video;
    assert.equal(bound.prompt, undefined);
    assert.equal(readBoard(dir).win.SCENES[0].shot.videoDesign.action, 'Mina turns to the door.');
    assert.equal(bound.speakerBindings[0].screenPosition, 'left');
    assert.equal(bound.openingPositions[0].position, 'by the door on the left');
    assert.equal(bound.openingImageSha256, bound.speakerBindingImageSha256);
    assert.match(bound.speakerBindingImageSha256, /^[a-f0-9]{64}$/);
    writeShotPrompt({path:dir,id:'s0002',start:'Mina sits by the door, head down.',action:'Mina looks up.',end:'She smiles.',sound:'Rain on the window.'});
    const updated = readBoard(dir).win.SCENES[1];
    assert.deepEqual([updated.shot.videoDesign.before,updated.shot.videoDesign.action,updated.shot.videoDesign.after,updated.sound.diegetic,updated.visual.video?.prompt],
      ['Mina sits by the door, head down.','Mina looks up.','She smiles.','Rain on the window.',undefined]);
    const motion = {subject:'Mina',visibleChange:'She sits upright.',beats:[{state:'Shoulders low.'},{state:'Shoulders level.'}]};
    const revise = extra => writeShotPrompt({path:dir,id:'s0002',action:'Mina sits up.',motion,...extra});
    assert.throws(() => revise({end:'Arms raised.'}), /shot_motion_invalid/);
    assert.throws(() => revise({motion:{...motion,beats:[{state:'Shoulders low.',at:1},{state:'Shoulders level.',at:0}]}}), /seconds/);
    assert.equal(readBoard(dir).win.SCENES[1].shot.videoDesign.after, 'She smiles.');
    revise({});
    const revised = readBoard(dir).win.SCENES[1];
    assert.deepEqual(revised.shot.videoDesign.motion, {...motion,kind:'subject_action'});
    assert.equal(revised.shot.videoDesign.after, motion.beats[1].state);
    assert.equal(revised.visual.frames.endState, motion.beats[1].state);
    revise({action:'Mina waits.',motion:null});
    const held = readBoard(dir).win.SCENES[1];
    assert.equal(held.shot.videoDesign.motion, undefined);
    assert.equal(held.shot.videoDesign.after, undefined);
    assert.equal(held.visual.frames.endState, undefined);
    writeShotDialogue({path:dir,shots:[{id:'s0002',lines:[{speaker:'mina',tts:'잠깐!',acting:{direction:'Shout.'}}]}]});
    assert.deepEqual(contract().promptDrift(readBoard(dir).win.SCENES[1], () => false), []);
    assert.throws(() => writeShotPrompt({ path: dir, id: 's0002', action: '미나가 웃는다' }), /video_prompt_language/);
    // A new start image takes the end image edited from the old one off the shot.
    const again = { path: dir, id: 's0002', frame: 'start', prompt: 'Mina waits by the door.' };
    reviewCamera(dir);
    const remade = shotImageRequest(again);
    writeFileSync(remade.file, png);
    assert.deepEqual(recordShotImage(again, remade).findings.filter((f) => f.where === 's0002' && /end image/.test(f.what)).map((f) => f.level), ['warn']);
    assert.deepEqual([readBoard(dir).win.SCENES[1].visual.frames.end, readBoard(dir).win.SCENES[1].visual.frames.endProps, readBoard(dir).win.SCENES[1].visual.endPrompt], [undefined, undefined, undefined]);
    assert.ok(writeShotPrompt({ path: dir, id: 's0002', action: 'Mina looks up.' }).written);
    make(dir, 's0002', 'end');
    const replanned = writeShotIcons({ path: dir, shots: [{ id: 's0002', frames: { mode: 'reference', reason: 'MSR now' } }] });
    const msrShot = readBoard(dir).win.SCENES[1];
    assert.deepEqual(replanned.findings.filter((f) => f.where === 's0002').map((f) => /end image/.test(f.what) ? 'end' : /video prompt predates a change of frame plan/.test(f.what) ? 'prompt' : f.what), ['end']);
    assert.deepEqual([msrShot.visual.frames.end, msrShot.visual.frames.endState, msrShot.visual.endPrompt], [undefined, undefined, undefined]);
    assert.deepEqual([...new Set(msrShot.visual.references.filter((r) => r.role === 'character').map((r) => r.use))], ['image']);
    // A new cast leaves the start image behind; the tool says so. A departed panel goes by its folder or its shot_image id.
    const moved = readBoard(dir).win.SCENES[1];
    applyStoryboard({ path: dir, draft: true, shotsById: [{ id: 's0002', shot: { ...moved, visual: { ...moved.visual,
      references: moved.visual.references.map((r) => r.id === 's0002-mina-face' ? { ...r, path: 'references/mina-face.png' } : r) } } }] });
    const recast = writeShotCharacters({ path: dir, shots: [{ id: 's0002', characters: [] }] });
    assert.ok(recast.findings.some((f) => f.where === 's0002' && /start image/.test(f.what)));
    assert.equal(readBoard(dir).win.SCENES[1].visual.video?.prompt, undefined);
    assert.deepEqual(readBoard(dir).win.SCENES[1].visual.references.filter((r) => r.role === 'character'), []);
    const hand = readBoard(dir).win.SCENES[1];
    assert.throws(() => applyStoryboard({ path: dir, draft: true, shotsById: [{ id: 's0002', shot: { ...hand, visual: { ...hand.visual, video: { ...hand.visual.video, prompt: 'Start from the given first frame. Mina looks up slowly.' } } } }] }), /video_prompt_deferred/);
    assert.equal(readBoard(dir).win.SCENES[1].visual.video?.promptBasis, undefined);
    // A new size after the start image leaves that picture behind; the tool says so.
    const resized = writeShotIcons({ path: dir, shots: [{ id: 's0001', size: 'ecu' }] });
    assert.ok(resized.findings.some((f) => f.where === 's0001' && /start image was made for the previous size/.test(f.what)));
  });
  it('OpenAI shot planning binds the original board before execution and candidate selection',async t=>{
    const {dir}=pictureBoard();icons(dir);
    chooseEpisodeImage(dir,{engine:'gpt-image',model:'gpt-image-2.5-flare',quality:'xhigh'},'Fixture shot selection');
    const {ROUTES}=await import('../dist/handlers.js');
    const {config}=await import('../dist/config.js');
    const old=config.openaiApiKey;
    config.openaiApiKey='test-only';process.env.OPENAI_PROJECT_ID='proj_example';
    t.after(()=>{config.openaiApiKey=old;delete process.env.OPENAI_PROJECT_ID;});
    const board=readBoard(dir);
    applyStoryboard({path:dir,draft:true,globals:{PRODUCTION:{...board.win.PRODUCTION,imageAuthorization:{
      reference:'unit test',maxUsd:3,openai:{project:'proj_example',maxOutputs:2,reservePerOutputUsd:0.1}}}}});
    const shot={path:dir,id:'s0001',frame:'start'};
    const r=await ROUTES.shot_image({...shot,action:'plan',openai:{n:2},reserveUsd:1,prompt:'Mina waits.',location:'room'});
    const plan=JSON.parse(r.content[0].text);
    const b64_json=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s='+plan.openai.size,'-frames:v','1','-f','image2pipe','-vcodec','png','-']).toString('base64');
    const request=t.mock.method(globalThis,'fetch',async()=>Response.json({data:[{b64_json},{b64_json}]}));
    const result=await ROUTES.image_execute({directory:plan.directory,planId:plan.id});
    assert.equal(result.structuredContent?.status,'completed',JSON.stringify(result.content).slice(0,200));
    await ROUTES.shot_image({...shot,action:'select',planId:plan.id,index:0});
    assert.match(JSON.stringify(readBoard(dir).win.SCENES[0].visual),/-01.png/);
    assert.equal(request.mock.callCount(),1);
  });
  it('an existing staged GPT edit keeps the verified target first and the guide second',async()=>{
    const {stagedPictureBasis}=await import('../dist/shot-image-basis.js');
    const {dir}=pictureBoard();
    icons(dir);
    chooseEpisodeImage(dir,{engine:'gpt-image',model:'gpt-image-2',quality:'low'},'Fixture edit');
    const saved=make(dir,'s0001','start',{location:'room'});
    const board=readBoard(dir),card=board.win.SCENES[0];
    const guide=join(dir,'places','measured.png');
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=gray:s=36x64','-frames:v','1',guide]);
    const mark={path:relative(dir,guide),sha256:readImageMetadata(guide).sha256};
    card.visual.stagingPreview={start:mark,middle:mark,end:mark,fingerprint:'current'};
    const pin={shotId:card.id,guide:mark.sha256,fingerprint:'current',image:readImageMetadata(saved.file).sha256,
      basis:stagedPictureBasis(card,board.win,'start')};
    card.visual.stagedPictures={start:pin};
    writeFileSync(board.file,serializeBoard(board.win,board.header));
    reviewCamera(dir);
    const input={path:dir,id:card.id,frame:'start',editExisting:true,prompt:'Soften the shadow.'};
    const request=shotImageRequest(input);
    assert.deepEqual(request.inputs.slice(0,2),[saved.file,guide]);
    assert.deepEqual(request.args.sources.slice(0,2).map(s=>s.value),[saved.file,guide]);
    const swapped=structuredClone(request);
    swapped.args.sources.reverse();
    assert.throws(()=>storyboardImages.verifyShotImageInputs(dir,card.id,swapped),/shot_image_guide_required/);
    // The refusal names the file that cannot be edited and what it lost.
    const refused=(edit,why)=>{
      const changed=readBoard(dir);
      edit(changed.win.SCENES[0]);
      writeFileSync(board.file,serializeBoard(changed.win,changed.header));
      reviewCamera(dir);
      assert.throws(()=>shotImageRequest(input),e=>e.message.startsWith('staged_picture_required') &&
        e.message.includes(relative(dir,saved.file)) && why.test(e.message));
      writeFileSync(board.file,serializeBoard(board.win,board.header));
    };
    refused(c=>{delete c.visual.stagedPictures;},/never adopted/);
    refused(c=>{c.visual.stagingPreview.fingerprint='renewed';},/staging changed/);
    refused(()=>writeFileSync(saved.file,readFileSync(guide)),/not the picture/);
  });
  it('keeps the real place panel right after the Blender guide and refuses when capacity would drop it on wholeSetVersion 1',t=>{
    const locations=createRequire(import.meta.url)('../../skills/storyboard/references/location-assets.js');
    const {dir}=pictureBoard();
    icons(dir);
    writeStoryScenes(storySceneSchema.parse({ path: dir, shotVideoVersion: 1, scenes: [] }));
    writeShotIcons({ path: dir, shots: [
      { id: 's0001', move: { id: 'camera.static', reason: 'Hold on Mina.' } },
      { id: 's0002', move: { id: 'camera.static', reason: 'Hold on reply.' } },
    ] });
    chooseEpisodeImage(dir,{engine:'mlx',model:'flux-2-klein-9b'},'Fixture four-input limit');
    const guide=join(dir,'places','stage-start.png'),panel=join(dir,'places','living-front.png');
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=gray:s=36x64','-frames:v','1',guide]);
    writeFileSync(panel,png);
    const setManifest=join(dir,'places','location.json');
    writeFileSync(setManifest,'{}');
    const mark={path:relative(dir,guide),sha256:readImageMetadata(guide).sha256};
    const board=readBoard(dir);
    board.win.STORY.wholeSetVersion=1;
    board.win.SB_DOC.locations=[{id:'room',name:'방',manifest:relative(dir,setManifest),panels:{'living-front':relative(dir,panel)}}];
    board.win.SCENES[0].shot.location={id:'room',revision:1,manifest:relative(dir,setManifest),zoneId:'living',stateId:'day',cameraId:'living-front',staging:{camera:[{at:0,position:[0,-3,1.5],target:[0,0,1.2],lensMm:35}],actors:[],props:[],pins:[]}};
    board.win.SCENES[0].visual.stagingPreview={start:mark,middle:mark,end:mark,fingerprint:'fp1'};
    board.win.SCENES[0].visual.locationId='room';
    writeFileSync(board.file,serializeBoard(board.win,board.header));
    reviewCamera(dir);
    t.mock.method(locations,'shotFrame',()=>({id:'room',name:'room',revision:1,manifest:relative(dir,setManifest),zoneId:'living',survey:[],
      camera:{width:36,height:64},blocked:true,fingerprint:'fp1',renderer:'blender',masks:{},people:[],figures:[{id:'mina',turn:0}],entering:[],
      start:mark,end:mark,prompt:'Room layout.',endPrompt:'Room layout.',warnings:[]}));
    t.mock.method(locations,'panelMatch',()=>({views:{front:{status:'matched',score:1}}}));
    // Limit 4: guide + place + face + front fit once Mina's non-rear back panel yields before the place panel.
    const ok=shotImageRequest({path:dir,id:'s0001',frame:'start',prompt:'Mina waits by the door.'});
    assert.deepEqual(ok.inputs.slice(0,2),[guide,panel]);
    assert.equal(ok.inputs.length,4);
    assert.ok(!ok.inputs.some(file=>file.endsWith('back.png')));
    // Adding a prop pushes required inputs past 4: wholeSetVersion 1 refuses instead of dropping the place panel.
    assert.throws(()=>shotImageRequest({path:dir,id:'s0001',frame:'start',props:['key'],prompt:'Mina holds the key.'}),/location_panel_omitted/);
  });
});

describe('storyboard_read inspection', () => {
  const readWin = () => ({
    STORY: { version: 'story-v2', thesis: 'Trust is shown by returning a borrowed watch', review: { hash: 'old', verdict: 'pass' } },
    PRODUCTION: { cast: [{ id: 'child', image: 'characters/child.png' }] },
    SB_DOC: { characters: [{ id: 'child', source: 'identity.md' }], props: [{ id: 'watch', description: 'Silver watch' }] },
    SCENES: [
      { id: 's0001', type: 'points', narration: [], performance: [{ kind: 'action', character: 'child', text: 'She returns the watch.' }],
        shot: { location: { manifest: 'locations/workshop/location.json', stateId: 'day' } },
        visual: { character: 'child', props: ['watch'], propUsage: [{ propId: 'watch', start: { day: 1, order: 1 }, end: { day: 1, order: 2 } }], bg: 'images/scene-1.png' } },
      { id: 's0002', type: 'points', narration: [{ id: 'line-2', speaker: 'father', tts: 'I knew you would.', delivery: 'on_screen' }],
        performance: [{ kind: 'action', character: 'father', text: 'He smiles.' }, { kind: 'dialogue', character: 'father', to: 'child', group: 1 }] },
    ],
  });
  const withBoard = (fn, win = readWin()) => {
    const dir = tmp();
    writeFileSync(join(dir, 'scenes.js'), Object.entries(win).map(([key, value]) => `window.${key}=${JSON.stringify(value)};`).join('\n'));
    return fn(dir);
  };
  it('a read finds the one board an address names and a write asks for its own key', () => withBoard(async dir => {
    const episode = join(tmp(), 'episode'), path = join(episode, 'storyboard'), linked = join(tmp(), 'linked');
    cpSync(dir, path, { recursive: true });
    symlinkSync(path, linked);
    const json = async args => { const { content } = await ROUTES.storyboard_read({ level: 'summary', ...args }); return [JSON.parse(content[0].text).sha256, content[1]?.text]; };
    const [sha] = await json({ path });
    for (const args of [{ board: path }, { board: join(path, 'scenes.js') }, { episode }, { path: episode }]) {
      const [read, note] = await json(args);
      assert.equal(read, sha);
      assert.ok(note.startsWith('Input normalized: ' + Object.keys(args)[0] + ' read as path: ' + path), note);
    }
    assert.equal((await json({ path: join(path, 'scenes.js') }))[1], undefined);
    for (const args of [{ board: path, episode }, { board: linked + '/missing' }, { board: join(path, 'other.js') }])
      await assert.rejects(json(args), /Use path instead of /);
    assert.match((await ROUTES.storyboard_check({ board: path })).content.at(-1).text, /board read as path/);
    await assert.rejects(ROUTES.storyboard_apply({ board: path, shotPatches: [{ id: 's0001', patch: { title: 'x' } }] }), /Use path instead of board/);
    assert.equal(readBoard(path).sha256, sha);
  }));
  it('invalid performance group is visible and never silently receives invented dialogue', () => {
    const win = readWin(); win.SCENES[1].performance[1].group = 99;
    const event = contract().outline(win, 'shots').unplacedShots[1].performance[1];
    assert.equal(event.unresolvedGroup, true);
    assert.equal(event.text, null);
    assert.equal(event.speaker, null);
  });
  it('reviews a continued action across location aliases with the complete duration and shared ceiling', () => {
    const win = readWin();
    win.STORY.authoring = 'story-first';
    win.PRODUCTION.videoModel = {engine:'astra-genai', model:'minimax-h3'};
    win.STRUCTURE = structure([
      scene(1, {place:'Front hall', locationId:'doorway', time:'Evening', speakers:[]}),
      scene(2, {place:'At the door', locationId:'doorway', time:'바로 이어서', speakers:[]}),
    ]);
    win.SCENES = [
      {id:'s0001', type:'points', scene:1, duration:7, performance:[{kind:'action',text:'She stands.'},{kind:'action',text:'She reaches for his collar.'}]},
      {id:'s0002', type:'points', scene:2, timeline:{startFrame:0,endFrame:168,transition:'open',framing:'Medium shot',action:'She straightens his collar.'}, performance:[{kind:'action',text:'She straightens it.'},{kind:'action',text:'He leaves.'}]},
    ];
    withBoard(dir => {
      const before = readBoard(dir).sha256;
      const [join] = readStoryboard(storyboardReadSchema.parse({path:dir})).boundaryReview.sceneBoundaries;
      assert.deepEqual([join.reviewCandidate,join.left.lastAction,join.right.firstAction,join.combinedSeconds,join.maxSeconds],
        [true,'She reaches for his collar.','She straightens it.',14,345/24]);
      const finding = applyStoryboard({path:dir,dryRun:true,draft:true}).findings.find(f => f.code === 'scene_boundary_review');
      assert.equal(finding?.level,'warn');
      assert.equal(finding?.maxSeconds,345/24);
      assert.equal(readBoard(dir).sha256,before);
    }, win);
    win.SCENES[1].visual = {video:{engine:'veo',model:'veo-3.1-fast-generate-preview'}};
    withBoard(dir => {
      const [join] = readStoryboard(storyboardReadSchema.parse({path:dir})).boundaryReview.sceneBoundaries;
      assert.equal(join.combinedSeconds,14);
      assert.equal(join.maxSeconds,null);
    }, win);
    const next = win.STRUCTURE.scenes[1];
    next.time = 'The next morning';
    assert.equal(contract().sceneBoundaries(win)[0].reviewCandidate,false);
    win.STRUCTURE.scenes[0].time = 'The next morning';
    assert.equal(contract().sceneBoundaries(win)[0].reviewCandidate,true);
    next.time = 'same conversation';
    next.locationId = 'park';
    assert.equal(contract().sceneBoundaries(win)[0].reviewCandidate,false);
    delete win.SCENES[1].timeline;
    assert.equal(contract().sceneBoundaries(win)[0].combinedSeconds,null);
  });
  it('duplicate shot IDs fail targeted inspection instead of inspecting the wrong shot', () => {
    const win = readWin(); win.SCENES[1].id = 's0001';
    withBoard(dir => assert.throws(() => readStoryboard(storyboardReadSchema.parse({ path: dir, shotId: 's0001' })), /found 2/), win);
  });
  it('inspection neighbors follow b-roll placement and the closing outro, not storage order', () => {
    const win = readWin();
    win.SCENES.push({ id: 's0003', type: 'broll', after: 0, narration: [], performance: [{ kind: 'action', character: 'child', text: 'The watch falls.' }] });
    win.SCENES.push({ id: 's0004', type: 'outro', narration: [] });
    win.SCENES.push({ id: 's0005', type: 'broll', after: 99, narration: [] });
    withBoard(dir => {
      const result = readStoryboard(storyboardReadSchema.parse({ path: dir, shotId: 's0003' }));
      assert.deepEqual(result.playback.map(row => row.id), ['s0001','s0003','s0002','s0004']);
      assert.deepEqual(result.boundaryReview.shots.map(row => row.id), ['s0001','s0003','s0002','s0004']);
      assert.deepEqual(result.boundaryReview.boundaries.map(row => [row.from.id, row.to.id]),
        [['s0001','s0003'],['s0003','s0002'],['s0002','s0004']]);
      assert.ok(result.boundaryReview.boundaries.every(row => row.incoming === null && row.joinEvidence === 'inspect_splice_edit'));
      assert.deepEqual(result.unscheduledShots.map(row => row.id), ['s0005']);
      assert.deepEqual(result.selectedShot.previous, { id: 's0001', no: 1 });
      assert.deepEqual(result.selectedShot.next, { id: 's0002', no: 2 });
      assert.equal(result.selectedShot.playbackPosition, 2);
      const orphan = readStoryboard(storyboardReadSchema.parse({ path: dir, shotId: 's0005' }));
      assert.equal(orphan.selectedShot.playbackPosition, null);
      assert.equal(orphan.selectedShot.previous, null);
    }, win);
  });
});

describe('primary opening hook', () => {
  const sequences = [{ id: 'q1', title: 'The lock', purpose: 'Find the cause' }];
  const chosen = (dir, id, direction = 'D1') => writeFileSync(join(dir, 'scenario.md'),
    '---\nversion: scenario-v2\ndirection: ' + direction + '\n---\n```scenario-json\n' + JSON.stringify({primaryHookType:id}) + '\n```\n');
  const fails = (result, code) => {
    assert.equal(result.written, false);
    assert.ok(result.findings.some(finding => finding.code === code), JSON.stringify(result.findings));
  };

  it('inherits the selected scenario, rejects a diverging write and reconciles against the saved board revision', () => {
    const dir = tmp();
    const sequence = extra => writeStorySequences({ path: dir, sequences, ...extra });
    fails(sequence({}), 'hook_type_required');
    assert.equal(existsSync(join(dir, 'scenes.js')), false);
    chosen(dir, 'cause_mystery', 'D2');
    assert.equal(createRequire(import.meta.url)('../../skills/storyboard/references/opening-hook.js').readSelected(dir).direction, 'D2');
    fails(sequence({primaryHookType:'live_demonstration'}), 'hook_type_conflict');
    assert.equal(sequence({}).written, true);
    const {win, sha256} = readBoard(dir);
    assert.equal(win.STORY.primaryHookType, 'cause_mystery');
    assert.equal(win.STORY.hookContractVersion, 1);
    chosen(dir, 'live_demonstration');
    fails(sequence({}), 'hook_type_conflict');
    fails(sequence({primaryHookType:'live_demonstration'}), 'hook_type_conflict');
    const revise = {primaryHookType:'live_demonstration', previousPrimaryHookType:'cause_mystery', expectedSha256:sha256};
    assert.throws(() => sequence({...revise, expectedSha256:'0'.repeat(64)}), /head_moved/);
    assert.ok(sequence(revise).written);
    assert.equal(sequence({}).written, true);
    const current = readBoard(dir);
    assert.equal(current.win.STORY.primaryHookType, 'live_demonstration');
    fails(applyStoryboard({ path: dir, globals: { STORY: {authoring:'story-first'} } }, {outline:true}), 'hook_type_conflict');
    writeFileSync(join(dir, 'scenario.md'), 'malformed');
    fails(sequence({primaryHookType:'live_demonstration'}), 'hook_type_invalid');
    assert.ok(checkStoryboard({path:dir, draft:true}).structure.some(f=>f.code === 'hook_type_invalid'));
    assert.equal(readBoard(dir).sha256, current.sha256);
  });

  it('enrolls a raw draft and a promoted scaffold, and distinguishes archival repairs from opening rewrites', () => {
    const dir = tmp(), shot = {id:'s0001', type:'points', summary:'A lock clicks'};
    const raw = extra => applyStoryboard({path:dir, set:{shots:[shot]}, ...extra});
    fails(raw({}), 'hook_type_required');
    writeFileSync(join(dir,'scenes.js'), serializeBoard({SCENES:[]}));
    fails(raw({}), 'hook_type_required');
    const declare = STORY => applyStoryboard({path:dir,globals:{STORY}}, {outline:true});
    fails(declare({version:'story-v2',viewerNeed:'Why did the lock click?'}), 'hook_type_required');
    fails(declare({primaryHookType:['sensory_pattern']}), 'hook_type_invalid');
    assert.ok(raw({globals:{STORY:{primaryHookType:'sensory_pattern'}}}).written);
    const newBoard = readBoard(dir).win;
    assert.equal(newBoard.STORY.hookContractVersion, 1);
    fails(raw({globals:{STORY:{...newBoard.STORY,primaryHookType:'cause_mystery'}}}), 'hook_type_conflict');

    const old = tmp();
    writeFileSync(join(old,'scenes.js'), serializeBoard({SCENES:[shot]}));
    assert.equal(applyStoryboard({path:old, globals:{FORMAT:'shorts-9x16'}}).written, true);
    const revision = readBoard(old).sha256;
    const patch = {path:old,shotsById:[{id:shot.id,shot:{...shot,summary:'The door is already open'}}]};
    fails(applyStoryboard(patch), 'hook_type_required');
    fails(writeStorySequences({path:old,sequences,primaryHookType:'in_medias_res'}), 'hook_type_conflict');
    assert.ok(writeStorySequences({path:old,sequences,primaryHookType:'in_medias_res',previousPrimaryHookType:null,expectedSha256:revision}).written);
    assert.ok(applyStoryboard(patch).written);
    const damaged = readBoard(old).win;
    delete damaged.STORY.primaryHookType;
    delete damaged.STORY.hookContractVersion;
    writeFileSync(join(old,'scenes.js'), serializeBoard(damaged));
    writeFileSync(join(old,'opening-review.json'), '{}');
    fails(applyStoryboard({path:old,globals:{FORMAT:'shorts-9x16'}}), 'hook_type_required');
    assert.ok(checkStoryboard({path:old,draft:true}).structure.some(f=>f.code === 'hook_type_required'));
  });
});

describe('scenario_check runner', () => {
  it('checks every inline candidate before handoff without writing a project or requiring cast', () => {
    const option = synopsisFixture({primaryHookType:'sensory_pattern'}).option;
    const preflight = storyStages => checkScenario(scenarioCheckSchema.parse({storyStages}));
    assert.equal(preflight(option.storyStages).violations,0);
    assert.match(preflight({...option.storyStages,obstacle:' '}).findings[0].what,/obstacle/);
    const check = synopses => checkScenario(scenarioCheckSchema.parse({synopses}));
    assert.deepEqual(check([option, synopsisFixture({primaryHookType:'sensory_pattern',direction:'D2'}).option]).synopses.map(x => x.primaryHookType), ['sensory_pattern','sensory_pattern']);
    const file = join(tmp(),'synopses.json');
    for (const saved of [option,[option],{synopses:[option]}]) {
      writeFileSync(file,JSON.stringify(saved));
      assert.deepEqual(checkScenario(scenarioCheckSchema.parse({synopsesPath:file,format:'shorts-9x16'})).synopses,[option]);
    }
    writeFileSync(file,'"draft"');
    assert.ok(checkScenario(scenarioCheckSchema.parse({synopsesPath:file})).violations);
    writeFileSync(file,JSON.stringify({synopses:option}));
    assert.throws(()=>checkScenario(scenarioCheckSchema.parse({synopsesPath:file})));
    const result = check([option, {direction:'D1',text:' ',primaryHookType:['sensory_pattern']}]);
    assert.deepEqual(result.findings.map(f=>f.code), ['synopsis_direction','synopsis_text','hook_type_invalid']);
    assert.equal(result.synopses, undefined);
    assert.equal(check([{...option, arbitrary:true}]).findings[0].code, 'synopsis_field');
    for (const direction of ['D0',' D2','first']) assert.equal(check([{...option,direction}]).findings[0].code, 'synopsis_direction');
    assert.equal(check([{...option,primaryHookType:null}]).findings[0].code, 'hook_type_required');
    assert.equal(scenarioCheckSchema.safeParse({path:'scenario.md',synopses:[option]}).success, false);
  });
  it('returns the checker JSON on exit 1 and turns exit 3 stderr into an input error', () => {
    const dir = tmp();
    const checker = join(dir, 'check-scenario-fixture.js');
    writeFileSync(checker, `
const target = process.argv[2];
if (target === 'input-error') { console.error('check-scenario: target must be candidates/ or scenario.md'); process.exit(3); }
const result = { files: [target], violations: 1, warnings: 1, findings: [
  { level: 'bad', where: target, what: 'S1 missing direction' },
  { level: 'warn', where: target, what: 'S12 hook exceeds the length band' }
] };
console.log(JSON.stringify(result));
process.exit(1);
`);
    const parsed = checkScenario(scenarioCheckSchema.parse({ path: 'scenario.md' }), checker);
    assert.equal(parsed.violations, 1);
    assert.equal(parsed.warnings, 1);
    assert.match(parsed.findings[0].what, /^S1 /);
    assert.throws(
      () => checkScenario(scenarioCheckSchema.parse({ path: 'input-error' }), checker),
      /check-scenario\.js failed: check-scenario: target must be candidates\/ or scenario\.md/,
    );
  });
});

describe('shot camera MCP input', () => {
  const drone = () => ({ preset: 'drone-flythrough', variant: 'fpv', trajectory: {
    coordinateSpace: 'local-meters', seconds: 4, lensMm: 24,
    keys: [
      { at: 0, position: [0, -20, 8], target: [0, 0, 4], rollDeg: 0, label: 'the entrance' },
      { at: 2, position: [8, -5, 7], target: [2, 10, 4], rollDeg: 20, label: 'the ridge' },
      { at: 4, position: [0, 15, 6], target: [0, 25, 3], rollDeg: 0, label: 'the bridge' },
    ],
  } });
  it('accepts a camera draft before derived prompt slots and preserves visual handoff fields', () => {
    const visual = { camera: drone(), video: { engine: 'seedance', previz: { camera: { trajectoryBinding: 'kept' } } }, custom: { keep: true } };
    const parsed = shotSchema.parse({ ...board()[1], visual });
    assert.deepEqual(parsed.visual, visual);
    const win = { FORMAT: 'shorts-9x16', COMPREHENSION: comprehension, STRUCTURE: structure([scene(1), scene(2)]), SCENES: board() };
    const result = applyPatch(win, storyboardApplySchema.parse({ path: '.', shots: [{ no: 2, shot: parsed }] }));
    assert.ok(!result.findings.some(f => f.level === 'bad'), JSON.stringify(result.findings));
    assert.deepEqual(result.win.SCENES[1].visual, visual);
  });
});

describe('edit impact and uninterrupted scene evidence', () => {
  const fixture = () => ({ FORMAT: 'youtube-long-16x9', SCENES: [
    { id: 's0001', type: 'points', scene: 1, duration: 3,
      narration: [{ id: 'a', speaker: 'alice', delivery: 'on_screen', tts: 'Wait.', estimatedSeconds: 2, acting: { visual: 'Hold still' } }],
      performance: [{ kind: 'dialogue', character: 'alice', group: 1 }, { kind: 'action', character: 'alice', text: 'Turn', durationSeconds: 1 }],
      visual: { frames: { start: 'old.png' }, action: 'Turn' } },
    { id: 's0002', type: 'points', scene: 1, duration: 4,
      narration: [{ id: 'b', speaker: 'bob', delivery: 'on_screen', tts: 'I know.', estimatedSeconds: 3 }],
      performance: [{ kind: 'dialogue', character: 'bob', group: 1 }, { kind: 'action', character: 'bob', text: 'Nod', durationSeconds: 1 }] },
  ] });
  it('reports changed speech, inherited staging and dangling props but preserves an intact merge', () => {
    const win = fixture(), merged = structuredClone(win.SCENES[0]);
    merged.narration.push(...structuredClone(win.SCENES[1].narration));
    merged.performance.push(...structuredClone(win.SCENES[1].performance).map(e => e.kind === 'dialogue' ? { ...e, group: 2 } : e));
    const patch = { path: 'unused', shotsById: [{ id: merged.id, shot: merged }], removeShotIds: ['s0002'] };
    const r = applyPatch(win, patch);
    assert.ok(!r.findings.some(f => f.code === 'edit_speech_changed'));
    assert.ok(r.findings.some(f => f.code === 'edit_staging_changed'));
    assert.ok(r.findings.some(f => f.code === 'edit_image_inherited'));
    assert.equal(r.win.SCENES[0].visual.frames.start, 'old.png');
    assert.equal(win.SCENES.length, 2);
    const reordered = structuredClone(merged);
    const unmapped = structuredClone(merged);
    unmapped.performance = [{ kind: 'action', text: 'Wave', durationSeconds: 1 }];
    assert.ok(applyPatch({ SCENES: [merged] }, { path: 'unused', shotsById: [{ id: merged.id, shot: unmapped }] }).findings.some(f => f.code === 'edit_speech_order_unresolved'));
    reordered.performance = [merged.performance[2], merged.performance[0], merged.performance[1], merged.performance[3]];
    assert.ok(applyPatch({ SCENES: [merged] }, { path: 'unused', shotsById: [{ id: merged.id, shot: reordered }] }).findings.some(f => f.code === 'edit_speech_changed'));
    merged.narration[1].acting = { visual: 'Wave' };
    assert.ok(applyPatch(win, patch).findings.some(f => f.code === 'edit_speech_changed'));
    const drop = applyPatch({ ...win, SB_DOC: { propContinuity: { events: [{ id: 'handoff', shotIds: ['s0002'] }] } } }, { path: 'unused', removeShotIds: ['s0002'] });
    for (const code of ['edit_speech_changed', 'edit_action_removed', 'edit_prop_reference'])
      assert.ok(drop.findings.some(f => f.code === code), code);
    const legacy = { SCENES: [{ id: 's0001', type: 'points', narration: [], visual: { action: 'Pack the camera' } }, { id: 's0002', type: 'points' }] };
    assert.ok(applyPatch(legacy, { path: 'unused', removeShotIds: ['s0001'] }).findings.some(f => f.code === 'edit_action_removed'));

  });
});

it('keeps scene sound decisions through story and structure writes without marking old boards', () => {
  const dir = tmp(), sequences = [{ id: 'q1', title: 'The visit', purpose: 'Find the letter' }];
  const scenes = [1, 2].map(no => ({ ...scene(no), exitTransition:{transition:'cut'}, sequence: 'q1', summary: 'A hand reaches for the envelope.' }));
  const use = { decision: 'use', reason: 'A sustained tone carries the suspicion.' };
  const none = { decision: 'none', reason: 'Her answer lands in the room tone.' };
  const read = () => readStoryboard({ path: dir, level: 'outline', includeTechniques: false }).audienceSpotting;
  writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', sequences });
  const added = writeStoryScenes(storySceneSchema.parse({ path: dir, scenes: [scenes[0], { ...scenes[1], audienceSound: none }] }));
  assert.equal(added.written, true);
  assert.deepEqual(read().undecided, [1]);
  assert.deepEqual(readBoard(dir).win.STRUCTURE.scenes.map(s => s.audienceSound), [{ decision: 'undecided' }, none]);
  assert.equal(storySceneSchema.safeParse({ path: dir, scenes: [{ ...scenes[0], audienceSound: { decision: 'use' } }] }).success, false);
  writeStoryScenes({ path: dir, scenes: [{ ...scenes[0], audienceSound: use }] });
  const pending = writeStoryScenes({ path: dir, scenes });
  assert.ok(pending.board.some(line => line.includes('chosen but no cue')));
  assert.deepEqual(read().needsCue, [1]);
  const stripped = readBoard(dir).win.STRUCTURE;
  stripped.scenes = stripped.scenes.map(({ audienceSound, ...rest }) => rest);
  applyStoryboard({ path: dir, draft: true, structure: stripped });
  assert.deepEqual(read().scenes.map(s => s.reason), [use.reason, none.reason]);

  const old = tmp(), legacy = { STRUCTURE: structure([scene(1), scene(2)]), SCENES: board() };
  writeFileSync(join(old, 'scenes.js'), serializeBoard(legacy));
  const update = applyStoryboard({ path: old, scenes: [scene(1, { time: 'night' })] });
  assert.equal(update.written, true);
  assert.equal(readBoard(old).win.STORY, undefined);
  assert.equal(readBoard(old).win.STRUCTURE.scenes[0].audienceSound, undefined);
  const report = readStoryboard({ path: old, level: 'outline', includeTechniques: false }).audienceSpotting;
  assert.deepEqual(report.undecided, []);
  assert.deepEqual(report.scenes.map(s => s.decision), ['unrecorded', 'unrecorded']);
});

it('plans, retimes and removes only the audience event; take bytes and end shots bind the placement', () => {
  const dir = tmp(), shots = board();
  shots[0].visual = {video:{clip:'selected.mp4'}};
  shots[0].sound = {audioSource:'video',drop:true,effects:[{id:'door',sfx:'door'}]};
  writeFileSync(join(dir,'selected.mp4'),'take 1');
  applyStoryboard(storyboardApplySchema.parse({path:dir,globals: { STORY: { primaryHookType: 'in_medias_res' } }, set:{structure:structure([scene(1),scene(2, { audienceSound: { decision: 'none', reason: 'An unscored reply' } })]),shots}}));
  assert.deepEqual(readBoard(dir).win.STRUCTURE.scenes[0].audienceSound, {decision:'undecided'});
  const read = (extra = {}) => readStoryboard(storyboardReadSchema.parse({path:dir,includeTechniques:false,...extra}));
  const apply = (extra) => applyStoryboard(storyboardApplySchema.parse({path:dir,expectedSha256:readBoard(dir).sha256,...extra}));
  const key = {shotId:'s0001',id:'late'}, plan = {...key,op:'plan',sfx:'bend',intent:'embarrassment',trigger:'smile falls',description:'dry descending pluck',caseId:'063'};
  const raw = {...shots[0],sound:{effects:[{id:'late',audience:{intent:plan.intent},delivery:'auto'}]}};
  assert.equal(shotSchema.parse(raw).sound.effects[0].delivery,'post');
  raw.sound.effects[0].delivery='input';assert.throws(()=>shotSchema.parse(raw),/audience_delivery_conflict/);
  const data = {sfxEntries:{bend:{asset:'bend'}},audienceEffects:[plan]};
  const initial = readBoard(dir).sha256;
  assert.equal(apply({...data,dryRun:true}).written,false);
  assert.equal(readBoard(dir).sha256,initial);
  assert.equal(apply(data).written,true);
  assert.deepEqual(apply(data).changed,[]);
  assert.equal(apply(data).written,false);
  assert.throws(() => apply({...data,expectedSha256:initial}),/head_moved/);
  assert.equal(read().audienceEffects[0].status,'planned');
  const row=read({audienceEndFor:{...key,endShotId:'s0003'}}).audienceEffects[0];
  const placement = {...key,op:'place',atSeconds:1.4,timingBasis:row.proposedTimingBasis,end:{shotId:'s0003',atSeconds:1},fadeOutSeconds:0.2};
  apply({audienceEffects:[placement]});
  assert.equal(read().audienceEffects[0].status,'placed');
  assert.deepEqual(read().audienceSpotting.conflicts, [2]);
  assert.equal(read().audienceSpotting.scenes[1].cues[0].status, 'placed');
  assert.equal(read({level:'outline'}).audienceSpotting.scenes[1].cues[0].status, 'timing_unchecked');
  apply({audienceEffects:[{...placement, end:{shotId:'s0003',atSeconds:0}}]});
  assert.deepEqual(read().audienceSpotting.conflicts, []);
  apply({audienceEffects:[placement]});
  assert.equal(apply({audienceEffects:[placement]}).written,false);
  const placed=readBoard(dir).win;
  const timing=createRequire(import.meta.url)('../../skills/storyboard/references/audience-effects.js');
  // The mixer derives the outgoing handle from the next incoming transition length.
  placed.SCENES[1].edit={transitionSeconds:.48};
  assert.equal(timing.read(placed,dir)[0].status,'stale');
  writeFileSync(join(dir,'selected.mp4'),'take 2');
  assert.equal(read().audienceEffects[0].status,'stale');
  assert.throws(() => apply({audienceEffects:[placement]}),/audience_timing_stale/);
  const fresh = read({audienceEndFor:{...key,endShotId:null}}).audienceEffects[0];
  apply({audienceEffects:[{...placement,atSeconds:1.6,end:null,fadeOutSeconds:null,timingBasis:fresh.proposedTimingBasis}]});
  assert.equal(read().audienceEffects[0].atSeconds,1.6);
  const before = readBoard(dir).sha256;
  assert.throws(() => apply({audienceEffects:[{...key,op:'remove'},{...key,id:'door',op:'remove'}]}),/audience_id_conflict/);
  assert.equal(readBoard(dir).sha256,before);
  assert.throws(() => apply({sfxEntries:{bend:{asset:'other'}}}),/audience_id_conflict/);
  apply({audienceEffects:[{...key,op:'remove'}]});
  assert.equal(apply({audienceEffects:[{...key,op:'remove'}]}).written,false);
  assert.deepEqual(readBoard(dir).win.SCENES[0].sound,shots[0].sound);
});

it('refuses other sets and overlength scene totals atomically before image generation', () => {
  const root = tmp(), dir = join(root,'storyboard');
  mkdirSync(dir);
  writeStorySequences({path:dir,primaryHookType:'in_medias_res',sequences:[{id:'q1',title:'Keys',purpose:'Find the key'}]});
  const scene = {sequence:'q1',no:1,place:'Cafe',locationId:'cafe',time:'Day',event:'Handover',summary:'The key changes hands.',speakers:[]};
  assert.ok(writeStoryScenes({path:dir,scenes:[scene]}).written);
  const cards = [{scene:1,place:'Cafe',duration:8,summary:'The listener takes the key.'},
    {scene:1,locationId:'cafe',duration:7,summary:'Reverse angle on the same table.'}];
  const save = shots => writeStoryShots({path:dir,shots});
  assert.ok(save(cards).written);
  const before = readBoard(dir).sha256;
  for (const [edit, code] of [[{place:'Station'},'scene_location_conflict'],[{duration:7+1/24},'scene_duration_exceeded']]) {
    const failed = save([{...cards[1],id:'s0002',...edit}]);
    assert.ok(!failed.written && failed.findings.some(f => f.code === code),JSON.stringify(failed.findings));
    assert.equal(readBoard(dir).sha256,before);
  }
  const missing = save([{scene:1,summary:'The door opens.'}]);
  assert.ok(missing.findings.some(f => f.code === 'shot_place_required'));
  const combined = writeStoryScenes({path:dir,scenes:[{...scene,no:2,place:'Cafe → Station'}]});
  assert.ok(combined.findings.some(f => f.code === 'scene_location_conflict'));
  const bad = applyStoryboard({path:dir,draft:true,shotsById:[{id:'s0001',shot:{...readBoard(dir).win.SCENES[0],visual:{locationId:'station'}}}]});
  assert.ok(bad.findings.some(f=>f.code==='scene_location_conflict'));
  const insert = applyStoryboard({path:dir,draft:true,insertShots:[{after:1,shots:[{type:'broll',after:0,scene:1,
    shot:{render:{mode:'generated_video'}},summary:'The station entrance across town.'}]}]});
  assert.ok(insert.findings.some(f => f.code === 'shot_place_required'));
  assert.equal(readBoard(dir).sha256,before);
});

it('requires a named outgoing scene edit in the public tool and keeps it through a partial scene edit', () => {
  const dir = tmp();
  const record = {sequence:'q', no:1, place:'Dock', time:'Dawn', event:'The ferry leaves.', summary:'A passenger waits.'};
  const parse = scene => storySceneSchema.parse({path:dir, scenes:[scene]});
  const tool = TOOLS.find(t => t.name === 'story_scene');
  assert.ok(tool.inputSchema.properties.scenes.items.required.includes('exitTransition'));
  assert.throws(() => parse(record), /exitTransition/);
  assert.throws(() => parse({...record,exitTransition:{transition:'spin'}}));
  writeStorySequences({path:dir,primaryHookType:'in_medias_res',sequences:[{id:'q',title:'Crossing',purpose:'Catch the ferry'}]});
  const exitTransition = {transition:'dip',reason:'The lights go out.'};
  writeStoryScenes(parse({...record,exitTransition}));
  writeStoryShots({path:dir,shots:[{scene:1,place:'Dock',summary:'The passenger waits.'}]});
  const {sequence,...edit} = record;
  applyStoryboard({path:dir,scenes:[{...edit,summary:'A bell rings.'}]});
  assert.deepEqual(readBoard(dir).win.STRUCTURE.scenes[0].exitTransition,exitTransition);
});

it('adopting an image preserves unrelated legacy intent stamps without approving them',async()=>{
  const {intentKey,readyIntent,saveIntents}=await import('../dist/viewer-intent.js');
  const cards=['a','b'].map(id=>({id,type:'points',scene:1,shot:{feel:'Shyness',info:'Her eyes drop.'}}));
  cards[0].shot.directedFor=cards[0].shot.intentKey=intentKey(cards[0]);
  cards[1].shot.directedFor=cards[1].shot.intentKey='legacy';
  const board={STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[{no:1}]},SCENES:cards};
  const next=structuredClone(board);
  next.SCENES[0].referenceImage='images/a.jpg';
  assert.deepEqual(saveIntents(board,next,'a'),[]);
  assert.deepEqual(next.SCENES[1],cards[1]);
  assert.equal(readyIntent(next.SCENES[1]),false);
  next.SCENES[1].referenceImage='images/b.jpg';
  assert.equal(saveIntents(board,next,'a')[0].code,'viewer_intent_required');
});

it('a v2 intent revision needs visual direction or a renewed reason for a complete setup',async()=>{
  const {intentKey,readyIntent,saveIntents}=await import('../dist/viewer-intent.js');
  const card={id:'s0001',type:'points',scene:1,shot:{feel:'Shyness',info:'Her eyes drop.',why:'Keep both eyes in view.',
    size:'mcu',angle:'eye',depth:{mode:'shallow',focus:'her eyes'},cameraWork:{technique:'camera.static',reason:'Wait for the blink.'}}};
  card.shot.directedFor=card.shot.intentKey=intentKey(card);
  const board={STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[{no:1}]},SCENES:[card]};
  const next=structuredClone(board);
  next.SCENES[0].shot.feel='A sudden release of tension';
  assert.deepEqual(saveIntents(board,next),[]);
  assert.equal(readyIntent(next.SCENES[0]),false);
  for(const [patch,ready] of [[{sound:{diegetic:'Rain.'}},false],[{shot:{why:'OK'}},false],
    [{shot:{why:'Keep her shoulders and eyes together as she exhales.'}},true],[{shot:{angle:'high'}},true]]){
    const after=structuredClone(next);
    Object.assign(after.SCENES[0],patch,{shot:{...next.SCENES[0].shot,...patch.shot}});
    assert.deepEqual(saveIntents(next,after),[]);
    assert.equal(readyIntent(after.SCENES[0]),ready);
  }
});

it('shot_icons composes orthogonal angle and rollDeg, rejects invalid roll values and cleans conflicting legacy angle techniques', async () => {
  const dir = tmp();
  castFile(dir, ['mina']);
  writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: 'Test', purpose: 'Check angles' }] });
  writeStoryScenes({ path: dir, scenes: [{ sequence: 'q1', no: 1, place: 'Hall', time: 'Night', event: 'She stops.', summary: 'A pause.', exitTransition: { transition: 'cut' } }] });
  writeStoryShots({ path: dir, shots: [{ scene: 1, place: 'Hall', summary: 'She turns sharply.', feel: 'Tension', info: 'She spots the exit.' }] });
  writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina'] }] });
  // Seed a legacy angle technique (angle:'high' + camera.high) alongside a static move technique.
  const seeded = readBoard(dir).win;
  seeded.SCENES[0].shot = { ...(seeded.SCENES[0].shot ?? {}), size: 'mcu', angle: 'high', techniques: [{ id: 'camera.high', reason: 'Old high' }, { id: 'camera.static', reason: 'Hold' }] };
  seeded.SCENES[0].visual = { ...(seeded.SCENES[0].visual ?? {}), camera: { movement: 'static' } };
  const seededRes = applyStoryboard({ path: dir, draft: true, shotsById: [{ id: 's0001', shot: seeded.SCENES[0] }] });
  assert.equal(seededRes.written, true, JSON.stringify(seededRes.findings));

  // Compose angle:'low' + rollDeg:15 and verify legacy camera.high is stripped while camera.static remains.
  const iconRes = writeShotIcons(shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', size: 'mcu', why: 'Read resolve', angle: 'low', rollDeg: 15 }] }));
  assert.equal(iconRes.written, true, JSON.stringify(iconRes.findings));
  let card = readBoard(dir).win.SCENES[0];
  assert.equal(card.shot.angle, 'low');
  assert.equal(card.visual.camera.rollDeg, 15);
  assert.deepEqual(card.shot.techniques.map(t => t.id), ['camera.static']);

  // angle:'dutch' + rollDeg:-20 preserves an existing non-dutch angle ('low') instead of flattening to 'eye' (P1-3).
  writeShotIcons(shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', angle: 'dutch', rollDeg: -20 }] }));
  card = readBoard(dir).win.SCENES[0];
  assert.equal(card.shot.angle, 'low');
  assert.equal(card.visual.camera.rollDeg, -20);

  // Summary read exposes rollDeg (P1-8).
  const sum = readStoryboard({ path: dir, level: 'summary' });
  assert.equal(sum.shots[0].rollDeg, -20);

  // Legacy dutch card with camera.dutch technique strips camera.dutch on rollDeg:null (P1-4).
  writeShotIcons(shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', angle: 'dutch' }] }));
  const dutchBoard = readBoard(dir).win;
  dutchBoard.SCENES[0].shot.techniques = [{ id: 'camera.dutch', reason: 'Legacy tilt' }, { id: 'camera.static', reason: 'Hold' }];
  assert.equal(applyStoryboard({ path: dir, draft: true, shotsById: [{ id: 's0001', shot: dutchBoard.SCENES[0] }] }).written, true);
  writeShotIcons(shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', rollDeg: null }] }));
  card = readBoard(dir).win.SCENES[0];
  assert.equal(card.shot.angle, 'eye');
  assert.equal(card.visual.camera?.rollDeg, undefined);
  assert.deepEqual(card.shot.techniques.map(t => t.id), ['camera.static']);

  // viewer-intent treats dutch -> eye + rollDeg as normalization, never regression (P1-3).
  const { compareShotDirection } = await import('../dist/viewer-intent.js');
  assert.deepEqual(compareShotDirection({ angle: 'dutch' }, { angle: 'eye', rollDeg: -20 }).regressions, []);

  // rollDeg:null clears rollDeg; angle:'dutch' with rollDeg:null is refused; incompatible ots/pov angles are refused (P1-1).
  writeShotIcons(shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', angle: 'worm', rollDeg: null }] }));
  card = readBoard(dir).win.SCENES[0];
  assert.equal(card.shot.angle, 'worm');
  assert.equal(card.visual.camera?.rollDeg, undefined);
  assert.throws(() => writeShotIcons(shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', angle: 'dutch', rollDeg: null }] })), /cannot clear rollDeg/);
  assert.throws(() => writeShotIcons(shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', angle: 'hip', view: { subject: 'Mina listens', reason: 'Dialogue', crop: 'chest up', mode: 'ots', subjectId: 'mina', viewerId: 'jun' } }] })), /incompatible with view\.mode "ots"/);
  assert.throws(() => writeShotIcons(shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', angle: 'bird', view: { subject: 'Hallway', reason: 'POV', crop: 'hall', mode: 'pov', viewerId: 'mina' } }] })), /incompatible with view\.mode "pov"/);
  assert.throws(() => shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', rollDeg: 0 }] }));
  assert.throws(() => shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', rollDeg: 0.2 }] }));
  assert.throws(() => shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', rollDeg: 40 }] }));

  // stagedFramePrompt embeds inline rollPhrase for tilt_prompt mode without contradicting horizon clauses (P1-6).
  const { stagedFramePrompt } = createRequire(import.meta.url)('../../skills/storyboard/references/staged-frame-prompt.js');
  assert.match(stagedFramePrompt({ horizonMode: 'level' }).prompt, /framing and horizon,/);
  assert.match(stagedFramePrompt({ horizonMode: 'tilted' }).prompt, /framing and tilted horizon,/);
  assert.match(stagedFramePrompt({ horizonMode: 'tilt_prompt', rollPhrase: 'with the horizon tilted 15 degrees clockwise, right side lower' }).prompt, /tilting the whole frame with the horizon tilted 15 degrees clockwise, right side lower,/);
  assert.doesNotMatch(stagedFramePrompt({ horizonMode: 'tilt_prompt' }).prompt, /framing and horizon,/);

  // shot_icons writes first-class framing & lighting, clears them with null, and shot_image supports relight + guideFrame lighting.
  writeShotIcons(shotIconsSchema.parse({
    path: dir,
    shots: [{
      id: 's0001',
      framing: {
        balance: 'short_sided',
        subjectPlacement: { subjectId: 'mina', horizontal: 'far-left' },
        leadRoom: { state: 'short-sided', frontSpacePct: 12, backSpacePct: 58 },
        headroom: 'oppressive',
      },
      lighting: {
        mode: 'angle_and_exposure', keyDirection: 'rear-right-rim', contrastLevel: 'high_contrast_low_key',
        faceExposure: 'front_in_shadow_rim_only', eyeLight: { mode: 'pinpoint_catchlight' },
        backgroundFalloff: 'dark_suppressed',
      },
    }],
  }));
  card = readBoard(dir).win.SCENES[0];
  assert.equal(card.shot.framing.balance, 'short_sided');
  assert.equal(card.shot.lighting.faceExposure, 'front_in_shadow_rim_only');
  writeShotIcons(shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', framing: null, lighting: null }] }));
  card = readBoard(dir).win.SCENES[0];
  assert.equal(card.shot.framing, undefined);
  assert.equal(card.shot.lighting, undefined);
});

it('shot_icons validates, writes and clears shot.composition, and composition_check emits non-blocking framing_recentered_drift', () => {
  const dir = tmp();
  castFile(dir, ['mina']);
  writeStorySequences({ path: dir, primaryHookType: 'in_medias_res', sequences: [{ id: 'q1', title: 'Test', purpose: 'Check composition' }] });
  writeStoryScenes({ path: dir, scenes: [{ sequence: 'q1', no: 1, place: 'Hall', time: 'Night', event: 'She waits.', summary: 'A pause.', exitTransition: { transition: 'cut' } }] });
  writeStoryShots({ path: dir, shots: [{ scene: 1, place: 'Hall', summary: 'She stares at the wall.', feel: 'Isolation', info: 'She is trapped.' }] });
  writeShotCharacters({ path: dir, shots: [{ id: 's0001', characters: ['mina'] }] });

  const comp = {
    mode: 'intentional', subject: 'mina', subjectKind: 'face',
    position: 'far-left', eyeHeight: 0.45, headroom: 'tight',
    lookRoom: 'none', movement: 'stationary', leadRoom: 'none',
    reason: 'Short-side her against the left edge'
  };
  const written = writeShotIcons(shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', size: 'mcu', why: 'Show entrapment', angle: 'eye', composition: comp }] }));
  assert.equal(written.written, true, JSON.stringify(written.findings));
  assert.deepEqual(readBoard(dir).win.SCENES[0].shot.composition, comp);

  // Invalid composition is refused by writeShotIcons.
  assert.throws(() => writeShotIcons(shotIconsSchema.parse({
    path: dir, shots: [{ id: 's0001', composition: { ...comp, reason: undefined } }]
  })), /reason/i);

  // Null clears shot.composition cleanly.
  const cleared = writeShotIcons(shotIconsSchema.parse({ path: dir, shots: [{ id: 's0001', composition: null }] }));
  assert.equal(cleared.written, true);
  assert.equal(readBoard(dir).win.SCENES[0].shot.composition, undefined);

  // Non-blocking framing_recentered_drift advisory on composition_check when an off-center Blender actor drifts toward center.
  const { file, win } = readBoard(dir);
  const a = win.SCENES[0];
  a.visual.locationId = 'hall';
  a.referenceImage = 's0001.png';
  writeFileSync(join(dir, 's0001.png'), png);
  // Camera aimed right of Mina so Mina projects near x ~ 0.20 (far-left).
  win.SB_DOC.spatialContinuity = {
    version: 1,
    places: {
      hall: {
        actors: { mina: { height: 1.65, position: [-0.9, 0, 0] } },
        cameras: { s0001: { position: [0, -3.5, 1.5], target: [0.3, 0, 1.5], lensMm: 35, width: 960, height: 540 } }
      }
    }
  };
  writeFileSync(file, serializeBoard(win));
  const packet = checkComposition({ path: dir, shotId: a.id }).shots[0];
  const guideMina = packet.spatial.frames[0].points.find(p => p.id === 'mina');
  assert.ok(guideMina && guideMina.x < 0.35, `expected off-center guide x < 0.35, got ${guideMina?.x}`);
  const obs = x => [{
    shotId: a.id, basis: packet.basis,
    frames: [{ phase: 'start', guideFrame: packet.spatial.frames[0].guideFrame, points: [{ id: 'mina', x, y: guideMina.y }] }]
  }];
  const faithful = checkComposition({ path: dir, shotId: a.id, observations: obs(guideMina.x) }).shots[0];
  assert.equal(faithful.framingAdvice, undefined);
  // 0.11 inward drift stays inside spatial_drift (0.12) while emitting non-blocking framing_recentered_drift.
  const drifted = checkComposition({ path: dir, shotId: a.id, observations: obs(guideMina.x + 0.11) }).shots[0];
  assert.ok(drifted.framingAdvice?.some(line => line.startsWith('framing_recentered_drift mina ')));
  assert.equal(drifted.selection, faithful.selection);
  const deadCenter = checkComposition({ path: dir, shotId: a.id, observations: obs(0.50) }).shots[0];
  assert.ok(deadCenter.framingAdvice?.some(line => line.startsWith('framing_recentered_drift mina ')));
});

import {dialogueBoard,dialogueScript,durationBoard,insertBoard} from './workflow-fixture.mjs';
import {spawnSync as runChecker} from 'node:child_process';
import {fileURLToPath as checkerPath} from 'node:url';

it('saved joins retain only feasible co-staging signals and both file checks preserve their per-shot limits',()=>{
  const dir=tmp(), file=join(dir,'scenes.js');
  const cli=checkerPath(new URL('../../skills/storyboard/references/check-scenes.js',import.meta.url));
  const check=board=>{
    writeFileSync(file,dialogueScript(board));
    const run=runChecker(process.execPath,[cli,dir,'--json'],{encoding:'utf8'});
    assert.ok([0,1].includes(run.status),run.stderr);
    const found=JSON.parse(run.stdout);
    return {codes:found.findings.map(f=>f.code),passedExecution:!!found.format};
  };
  for (const paths of [false,true]) {
    for (const board of [dialogueBoard(undefined,paths),durationBoard(paths),insertBoard(paths),insertBoard(paths,false)]) {
      const result=check(board);
      assert.equal(result.passedExecution,true);
      assert.ok(!result.codes.includes('shot_merge_candidate'));
      const read=readStoryboard(storyboardReadSchema.parse({path:dir}));
      assert.ok(read.boundaryReview.boundaries.every(b=>!b.signals.includes('co_stage_exchange')));
      assert.ok(!read.shotCompositions[0].findings.some(f=>f.code==='shot_merge_candidate'));
    }
    const board=dialogueBoard([['A'],['B']],paths);
    assert.ok(check(board).codes.includes('shot_merge_candidate'));
    const read=readStoryboard(storyboardReadSchema.parse({path:dir}));
    assert.ok(read.boundaryReview.boundaries[0].signals.includes('co_stage_exchange'));
  }
  const data=durationBoard(true);
  data.SCENES[0].duration=data.SCENES[0].narration[0].spokenSeconds=10;
  const neighbor=data.SCENES.pop();
  assert.ok(!check(data).codes.includes('shot_over_route_limit'));
  data.SCENES.push(neighbor);
  assert.ok(!check(data).codes.includes('shot_over_route_limit'));
  data.SCENES[0].duration=15;
  assert.ok(check(data).codes.includes('shot_over_14s'));
});
