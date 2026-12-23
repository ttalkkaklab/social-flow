import locations from '../../skills/storyboard/references/location-assets.js';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROUTES } from '../dist/handlers.js';
import { TOOLS } from '../dist/tools.js';
import { reviewedFixture, setupProject, synopsisFixture, storyStages, fictionRead, ticketCutReview } from './workflow-fixture.mjs';
import { manageProject } from '../dist/project.js';
import { readBoard } from '../dist/storyboard.js';
import glossary from '../../skills/_shared/episode-authoring/glossary.js';
import review from '../../skills/storyboard/references/storyboard-html.js';

async function call(name, args) {
  const result = await ROUTES[name](args);
  assert.ok(!result.isError, result.content[0].text);
  return JSON.parse(result.content[0].text);
}
function fixture(t) {
  const workspace = mkdtempSync(join(tmpdir(), 'episode-tools-'));
  t.after(() => rmSync(workspace, {recursive:true,force:true}));
  setupProject(workspace);
  const {episode} = manageProject({action:'episode', workspace, topic:'key'});
  return {episode, dir:join(episode,'storyboard'), workspace};
}

const detail = {content:'---\nversion: scenario-v2\nchannel: c\ntopic: key\ndirection: D1\n---\n```scenario-json\n' +
    JSON.stringify({primaryHookType:'in_medias_res',cast:[],beats:[{item:'Key',events:[
      {kind:'action',text:'A key falls through the mail slot.',basis:'invented'}]}]}) + '\n```\n', expectedSha256:null};

test('Story routes enforce episode scope, document order and atomic batch preconditions', async t => {
  const {episode,dir,workspace} = fixture(t);
  const read = () => call('story_read',{episode});
  let expectedStoryStagesSha256 = null;
  const write = args => call('story_write',{episode,expectedStoryboardSha256:null,expectedStoryStagesSha256,...args});
  const original = await read();
  assert.deepEqual(original, {storyStages:null,storyStagesSha256:null,synopsis:{content:null,sha256:null},detail:{content:null,sha256:null},boardSha256:null});
  const synopsis = {content:'The courier finds a key.',expectedSha256:null};
  writeFileSync(join(dir,'cast.json'), JSON.stringify({characters:[]}));
  await assert.rejects(write({detail}), /out_of_order/);
  await assert.rejects(write({synopsis}), /story_stages_required/);
  await assert.rejects(write({storyStages,synopsis}), /story_stages_first/);
  await assert.rejects(write({storyStages:{...storyStages,lack:'  '}}));
  await write({storyStages,dryRun:true});
  assert.deepEqual(await read(),original);
  const file = join(dir,'story-stages.json');
  writeFileSync(file,'{');
  const damaged = await read();
  assert.equal(damaged.storyStageFindings[0].code,'story_stages_invalid');
  assert.equal(damaged.storyStages,null);
  assert.equal((await call('production_workflow',{episode,action:'status'})).authoringStatus.nextTask,'story_stages');
  expectedStoryStagesSha256 = damaged.storyStagesSha256;
  const planned = await write({storyStages});
  expectedStoryStagesSha256 = planned.files[0].afterSha256;
  assert.deepEqual((await read()).storyStages,storyStages);
  await assert.rejects(write({synopsis,expectedStoryStagesSha256:'f'.repeat(64)}), /head_moved/);
  await write({synopsis,dryRun:true});
  assert.equal((await read()).synopsis.content,null);
  await write({synopsis});
  const saved = await read();
  await assert.rejects(write({detail}), /expected_revision_required/);
  await assert.rejects(write({detail,expectedSynopsisSha256:'f'.repeat(64)}), /head_moved/);
  await assert.rejects(write({synopsis:{...synopsis,content:'Stale revision.'}, detail}), /head_moved/);
  await assert.rejects(write({synopsis:{content:'Edited story.',expectedSha256:saved.synopsis.sha256},
    detail:{...detail,content:'Missing scenario contract.'}}), /scenario-v2/);
  assert.deepEqual(await read(),saved);
  await write({detail,expectedSynopsisSha256:saved.synopsis.sha256});
  assert.equal((await read()).detail.content,detail.content);
  writeFileSync(join(dir,'scenes.js'),'window.SCENES = [];');
  await assert.rejects(write({synopsis}), /head_moved/);
  await assert.rejects(call('story_read',{episode:workspace}), /episode/);
  rmSync(join(dir,'scenario.md'));
  symlinkSync(join(dir,'synopsis.md'),join(dir,'scenario.md'));
  await assert.rejects(read(), /regular file/);
});

test('a scheduled B-roll breaks the camera range between consecutive storyboard shot numbers', async t => {
  const {episode, dir} = fixture(t);
  const cards = [{id:'first',scene:1},{id:'second',scene:1},{id:'insert',type:'broll',after:0}];
  const scene = {no:1,directionDefaults:{cameraMoves:[]},videoDirection:{prompt:'[Shot 1] The gate opens.'}};
  writeFileSync(join(dir,'scenes.js'),'window.SCENES = '+JSON.stringify(cards)+';\nwindow.STRUCTURE = '+
    JSON.stringify({scenes:[scene],sequences:[{id:'q1',scenes:[1]}]})+';');
  const direction = await call('storyboard_read',{path:dir,level:'direction'});
  const prompts = await call('prompt_read',{episode});
  assert.deepEqual(prompts.sceneCameraRanges,direction.sceneCameraRanges);
  assert.deepEqual(prompts.sceneCameraRanges[0].moves[0].ranges, [{firstShot:1,lastShot:1},{firstShot:2,lastShot:2}]);
  assert.deepEqual(prompts.videoCameraPlans[0].shots.map(shot => shot.shotId), ['first','second']);
  assert.match(prompts.videoCameraPlans[0].cameraPromptIssue,/expected 2 numbered shot paragraphs/);
  writeFileSync(join(dir,'scenes.js'),'window.STORY = {shotVideoVersion:2};\nwindow.SCENES = '+JSON.stringify(cards)+
    ';\nwindow.STRUCTURE = {scenes:[{no:1}],sequences:[{id:"q1",scenes:[1]}]};');
  const perShot = await call('prompt_read',{episode});
  assert.deepEqual(perShot.videoPrompts.map(p => p.part),['first','second']);
  assert.deepEqual(perShot.videoCameraPlans.map(p => p.part),['first','second']);
});

test('a shot-video board reads and saves one video prompt per shot, bound to that shot\'s camera work', async t => {
  const {episode, dir} = fixture(t);
  const cards = [{id:'s0001',scene:1,summary:'The key drops.',shot:{cameraWork:{technique:'camera.static',reason:'The desk waits.'}}},
    {id:'s0002',scene:1,summary:'The courier catches it.',shot:{cameraWork:{technique:'camera.side-tracking',cue:'The key bounces.',target:'the courier',amplitude:'micro'}}}];
  const boards = {STORY:{shotVideoVersion:1}, SCENES:cards,
    STRUCTURE:{sequences:[{id:'q1',scenes:[1]}],scenes:[{no:1,place:'Office',summary:'A letter arrives.',videoDirection:{sound:'Rain.',openingPositions:[]}}]}};
  writeFileSync(join(dir,'scenes.js'),Object.entries(boards).map(([k,v])=>'window.'+k+' = '+JSON.stringify(v)+';').join('\n'));
  rmSync(join(episode,'.work/model-settings.json'));
  const first = await call('prompt_read',{episode});
  assert.deepEqual(first.videoCameraPlans.map(({part,shots}) => [part,shots.map(s=>[s.shotId,s.technique])]),
    [['s0001',[['s0001','camera.static']]], ['s0002',[['s0002','camera.side-tracking']]]]);
  assert.deepEqual(first.videoPrompts, [{sceneNo:1,part:'s0001',prompt:null},{sceneNo:1,part:'s0002',prompt:null}]);
  assert.equal(first.videoPromptScope,'shot');
  assert.equal((await call('storyboard_read',{path:dir,level:'direction'})).videoPromptScope,first.videoPromptScope);
  const packet = await call('scene_camera_review',{action:'prepare',episode,sceneNo:1});
  await call('scene_camera_review',{action:'record',episode,sceneNo:1,expectedRevision:packet.revision,review:{reviewer:'Independent reader',independent:true,verdict:'ready',
    assessments:[{shotIds:['s0001','s0002'],observation:'The desk holds, then the camera drifts with the key.',alternative:'One wide hold.',reason:'The drift carries the eye to the courier.'}]}});
  const write = videoPrompts => call('prompt_write',{episode,expectedSha256:first.sha256,expectedBoardRevision:first.boardRevision,videoPrompts});
  await assert.rejects(write([{sceneNo:1,prompt:'The key drops.'}]), /scene_shot_required/);
  await assert.rejects(write([{sceneNo:1,part:'B',prompt:'The key drops.'}]), /scene_shot_required/);
  await assert.rejects(write([{sceneNo:1,part:'s0002',prompt:'The camera stays locked off while the courier catches the key.'}]), /scene_camera_conflict/);
  review.storyboardHtml(dir);
  const page = join(dir,'storyboard.html'), tabs = join(dir,'episode-review-tabs.js');
  const alias = join(episode,'../../storyboards/key/index.html');
  const current = readFileSync(page,'utf8').replace(/<title>.*?<\/title>/,'<title>The key</title>');
  writeFileSync(page,current.replace('function promptCardsFor(', 'function obsoleteCards('));
  writeFileSync(tabs,'// Old review renderer');
  writeFileSync(join(dir,'video-production-data.js'),'// Outdated take selection');
  const receipt = await write([{sceneNo:1,part:'s0002',prompt:'The courier catches the key.'}]);
  assert.equal(receipt.reviewWarning,undefined);
  assert.ok(readFileSync(page,'utf8') === current);
  assert.match(readFileSync(alias,'utf8'),/<title>The key<\/title>[\s\S]*function promptCardsFor/);
  assert.ok(readFileSync(tabs).equals(readFileSync(new URL('../../skills/storyboard/references/episode-review-tabs.js',import.meta.url))));
  assert.match(readFileSync(join(dir,'video-production-data.js'),'utf8'),/^window.VIDEO_PRODUCTION = /);
  assert.deepEqual(review.storyboardHtml(dir,true),[]);
  const saved = readBoard(dir).win;
  assert.match(saved.SCENES[1].videoDirection.prompt,/^\[Storyboard camera\] [^\n]*the courier[^\n]*\nThe courier catches the key\.$/);
  assert.equal(saved.SCENES[0].videoDirection, undefined);
  assert.equal(saved.STRUCTURE.scenes[0].videoDirection.prompt, undefined);
  // The sentences a plan writes for a held shot are accepted as that shot's prompt.
  const next = await call('prompt_read',{episode});
  writeFileSync(alias,'<p>Hand-authored review</p>');
  const savedWithWarning = await call('prompt_write',{episode,expectedSha256:next.sha256,expectedBoardRevision:next.boardRevision,
    videoPrompts:[{sceneNo:1,part:'s0001',prompt:'Hold the camera fixed for this setup. The key drops.\nPlay the described actions in order.'}]});
  assert.equal(savedWithWarning.written,true);
  assert.match(savedWithWarning.reviewWarning,/hand-authored/);
  assert.equal(readFileSync(alias,'utf8'),'<p>Hand-authored review</p>');
  assert.match(readBoard(dir).win.SCENES[0].videoDirection.prompt,/^\[Storyboard camera\] [^\n]*\nHold the camera fixed for this setup\. The key drops\.\nPlay the described actions in order\.$/);
});

test('Prompt routes compare both revisions and save only the requested frames, scene and parts', async t => {
  const {episode, dir} = fixture(t);
  const file = join(dir,'scenes.js');
  const boards = {SCENES:[1,2,3].map(i => ({id:'s000'+i,scene:1,summary:'The key turns.',visual:{bg:'existing.png'}})),
    STRUCTURE:{sequences:[{id:'q1',scenes:[1]}],scenes:[{no:1, place:'Office', summary:'A letter arrives.',
      videoDirection:{emotion:'Surprise',openingPositions:[],camera:'Hold',prompt:'Opening'},
      parts:[{from:'s0002',frames:{start:'part.png'},videoDirection:{action:'Wait',camera:'pan right',prompt:'Second'}},
        {from:'s0003',videoDirection:{sound:'Wind',prompt:'Third'}}]}]}, OTHER:{preserved:true}};
  writeFileSync(file,Object.entries(boards).map(([k,v])=>'window.'+k+' = '+JSON.stringify(v)+';').join('\n'));
  const read = () => call('prompt_read',{episode});
  const first = await read();
  assert.equal(first.videoPromptScope,'scene_or_part');
  assert.deepEqual(first.videoCameraPlans.map(({part,shots}) => [part,shots.map(s=>[s.shotId,s.technique])]), [
    ['A',[['s0001','camera.static']]], ['B',[['s0002','camera.pan-right']]], ['C',[['s0003','camera.static']]],
  ]);
  assert.deepEqual(first.sceneCameraRanges[0].moves.map(({technique,ranges}) => [technique,ranges]), [
    ['camera.static',[{part:'A',firstShot:1,lastShot:1},{part:'C',firstShot:3,lastShot:3}]],
    ['camera.pan-right',[{part:'B',firstShot:2,lastShot:2}]],
  ]);
  const direction = await call('storyboard_read',{path:dir,level:'direction'});
  assert.deepEqual(direction.sceneCameraRanges,first.sceneCameraRanges);
  const write = args => call('prompt_write',{episode,expectedSha256:first.sha256,expectedBoardRevision:first.boardRevision,...args});
  const imagePromptDrafts = [{id:'s0001',role:'scene_start',prompt:'A brass key.'}];
  await assert.rejects(write({imagePromptDrafts}), /authoring_out_of_order/);
  // An existing episode without the ordered handoff still compares both revisions.
  rmSync(join(episode,'.work/model-settings.json'));
  const source = readFileSync(file,'utf8');
  await assert.rejects(write({imagePromptDrafts, expectedBoardRevision:'a'.repeat(64)}), /head_moved/);
  await assert.rejects(write({imagePromptDrafts, expectedSha256:undefined}), /expectedSha256/);
  await assert.rejects(write({imagePromptDrafts, expectedBoardRevision:undefined}), /expectedBoardRevision/);
  await assert.rejects(write({imagePromptDrafts, videoPrompts:[{sceneNo:1,part:'D',prompt:'Invalid.'}]}), /Unknown scene part/);
  await assert.rejects(write({videoPrompts:[{sceneNo:1,part:'B-roll',prompt:'Invalid.'}]}), /Unknown scene part/);
  await assert.rejects(write({imagePromptDrafts:[{...imagePromptDrafts[0],id:'s0002'}]}), /scene_image_scope/);
  await assert.rejects(write({videoPrompts:[{sceneNo:1,prompt:'One'},{sceneNo:1,part:'A',prompt:'Two'}]}), /Duplicate/);
  assert.equal(readFileSync(file,'utf8'),source);
  const videoPrompts = [{sceneNo:1,prompt:'The key drops.'},{sceneNo:1,part:'B',prompt:'The courier catches the key.'}];
  await assert.rejects(write({imagePromptDrafts,videoPrompts}), /camera_review_required: scene 1 is missing/);
  const prepare = () => call('scene_camera_review',{action:'prepare',episode,sceneNo:1});
  const packet = await prepare();
  const review = {reviewer:'Independent reader',independent:true,verdict:'ready',assessments:[{shotIds:['s0001','s0002','s0003'],
    observation:'The desk stays visible as the key arrives.',alternative:'Travel with the falling key.',reason:'The hold keeps the waiting courier visible.'}]};
  await assert.rejects(call('scene_camera_review',{action:'record',episode,sceneNo:1,expectedRevision:packet.revision,
    review:{...review,assessments:[{...review.assessments[0],shotIds:['s0001']}]}}),/camera_review_coverage/);
  await call('scene_camera_review',{action:'record',episode,sceneNo:1,expectedRevision:packet.revision,review});
  const receipt = await write({imagePromptDrafts,videoPrompts});
  assert.notEqual(receipt.sha256,first.sha256);
  const next = await read();
  assert.equal(receipt.sha256,next.sha256);
  assert.equal(next.boardRevision,first.boardRevision);
  assert.deepEqual(next.imagePromptDrafts,imagePromptDrafts);
  const [held,panned,untouched] = next.videoPrompts;
  assert.match(held.prompt,/\[Storyboard camera\] The camera holds a static frame\. \[\/Storyboard camera\]\nThe key drops\./);
  assert.match(panned.prompt,/\[Storyboard camera\] [^\n]*right[^\n]*\nThe courier catches the key\./);
  assert.deepEqual(untouched,{sceneNo:1,part:'C',prompt:'Third'});
  boards.SCENES[0].visual.imagePromptDrafts = {scene_start:'A brass key.'};
  boards.STRUCTURE.scenes[0].videoDirection.prompt = held.prompt;
  boards.STRUCTURE.scenes[0].parts[0].videoDirection.prompt = panned.prompt;
  assert.deepEqual(readBoard(dir).win,boards);
  await assert.rejects(write({videoPrompts}), /head_moved/);

  // Two MCP processes use the same refreshed hash. Only one can replace the board.
  const module = new URL('../dist/handlers.js',import.meta.url).href;
  const script = 'import {ROUTES} from ' + JSON.stringify(module) + '; await ROUTES.prompt_write(JSON.parse(process.argv[1]));';
  const race = await Promise.allSettled(['First writer.', 'Second writer.'].map(prompt => promisify(execFile)(process.execPath,
    ['--input-type=module','-e',script,JSON.stringify({episode,expectedSha256:next.sha256,expectedBoardRevision:next.boardRevision,
      videoPrompts:[{sceneNo:1,part:'A',prompt}]})])));
  assert.equal(race.filter(result => result.status === 'fulfilled').length,1);
  assert.match(race.find(result => result.status === 'rejected').reason.stderr,/head_moved/);
  assert.match((await read()).videoPrompts[0].prompt,/static frame\. \[\/Storyboard camera\]\n(?:First|Second) writer\.$/);
});

async function reviewedSequence(t) {
  const {workspace,episode,dir} = fixture(t);
  const identity = join(workspace,'data/c/assets/characters/narrator');
  mkdirSync(identity,{recursive:true});
  writeFileSync(join(identity,'identity.md'),'# Narrator');
  writeFileSync(join(dir,'cast.json'), JSON.stringify({characters:[{id:'narrator',voiceOnly:true,
    source:'../../../assets/characters/narrator/identity.md'},{id:'courier',voiceOnly:true,
    source:'../../../assets/characters/courier/identity.md'}]}));
  mkdirSync(join(identity,'../courier'),{recursive:true});
  writeFileSync(join(identity,'../courier/identity.md'),'# Courier');
  const plan = synopsisFixture(), action = plan.option.text;
  const scenario = {primaryHookType:plan.option.primaryHookType,synopsisRevision:plan.revision,synopsisBeatEvents:['fare','gift'],
    ...plan.fiction};
  const planned = await call('story_write',{episode,expectedStoryboardSha256:null,expectedStoryStagesSha256:null,storyStages});
  await call('story_write',{episode,expectedStoryboardSha256:null,expectedStoryStagesSha256:planned.files[0].afterSha256,
    synopsis:{content:plan.document,expectedSha256:null},
    detail:{content:'---\nversion: scenario-v2\nchannel: c\ntopic: fare\ndirection: D1\n---\n```scenario-json\n'+JSON.stringify(scenario)+'\n```',expectedSha256:null}});
  assert.equal((await call('story_read',{episode})).synopsisPresentation,plan.presentation);
  const workflow = args => call('production_workflow',{episode,...args});
  const status = async () => (await workflow({action:'status'})).authoringStatus;
  const [review]=ticketCutReview(2);
  delete review.cycle;
  const cutReview=[{...review,sequence:'q1',
    comparison:{before:'Both need the bus.',after:'Only the child rides.',axis:'choice',
      firstChange:{id:'s0002',quote:plan.events[1].text},verdict:'keep'},
    understanding:[{before:'gift',quotes:[plan.events[0].text],inference:'The single fare cannot cover both riders.',verdict:'clear'}]}];
  const complete = (authoringStage,expectedRevision) => workflow({action:'complete',authoringStage,expectedRevision,decisionRead:{
    ...fictionRead(expectedRevision),...(authoringStage==='storyboard' && {cutReview})}});
  await assert.rejects(workflow({action:'complete',authoringStage:'story',expectedRevision:(await status()).storyRevision}),/knowledge_read/);
  await complete('story',(await status()).storyRevision);
  const board = async (name,args) => {
    const result = await ROUTES[name]({path:dir,...args});
    assert.ok(!result.isError,result.content[0].text);
  };
  await board('storyboard_sequence',{primaryHookType:'in_medias_res',sequences:[{id:'q1',title:'Return',purpose:'Find the key.'}]});
  return {episode,dir,board,action,workflow,status,complete};
}

test('a reviewed v2 proposal writes one shot for multiple story beats with no per-picture clock', async t => {
  const {episode,dir,board} = await reviewedSequence(t);
  await board('storyboard_scene',{shotVideoVersion:2,scenes:[]});
  await board('storyboard_scene',{scenes:[{no:1,sequence:'q1',place:'Bus stop',time:'Morning',speakers:[],
    render:{mode:'generated_video',purpose:'live_action',reason:'See the same coin change hands.'},
    pictureBeats:[
      {key:'fare',summary:'One bus fare, two riders;',opening:'A coin balances on a fingertip.',scenarioEvents:['fare']},
      {key:'gift',summary:'she pays his, walks home.',opening:'The child closes his hand.',scenarioEvents:['gift']}],
    summary:'She gives her fare to the child.',event:'The child takes the coin.',exitTransition:{transition:'end'}}]});
  const empty = await call('prompt_read',{episode});
  assert.equal(empty.videoPromptScope,'shot');
  assert.deepEqual(empty.videoPrompts,[]);
  assert.deepEqual(empty.videoCameraPlans,[]);
  const draft = [{scene:1,summary:'She gives him the coin and walks home.',place:'Bus stop',duration:14,
    feel:'Anxious until the child closes his hand.',info:'He has the fare before the driver notices.',
    cameraWork:{technique:'camera.static',reason:'Both hands remain in view.'},
    boundaryBefore:{kind:'scene_start',reason:'Show both riders and the fare.'},
    moments:[{id:'palm',beatKey:'fare',visible:'A coin balances on a fingertip.',pictureNeed:'opening'},
      {id:'pass',beatKey:'fare',visible:'The coin lies between their palms.',pictureNeed:'required'},
      {id:'gift',beatKey:'gift',visible:'The child closes his hand.',pictureNeed:'required'}]}];
  const {scene,summary,feel,info}=draft[0];
  await assert.rejects(board('storyboard_shot',{shots:draft}),/viewer_intent_required/);
  await board('storyboard_shot',{shots:[{scene,summary,feel,info,place:'Bus stop'}]});
  let expectedSha256=readBoard(dir).sha256;
  draft[0].id=readBoard(dir).win.SCENES[0].id;
  const preview = draft => call('shot_composition_preview',{path:dir,sceneNo:1,expectedSha256,draft});
  const confirm = (shots,proposalId) => board('storyboard_shot',{shots,completeScene:1,expectedSha256,proposalId});
  const schema = TOOLS.find(tool => tool.name === 'storyboard_shot').inputSchema.properties.shots.items.properties;
  assert.ok(schema.moments && schema.boundaryBefore && schema.feel && schema.info);
  const previewSchema = TOOLS.find(tool=>tool.name === 'shot_composition_preview').inputSchema.properties.draft.items.properties;
  for (const {cameraWork} of [schema,previewSchema]) {
    assert.ok(cameraWork.anyOf.some(option=>option.properties.technique.const === 'camera.static'));
    assert.ok(cameraWork.anyOf.some(option=>option.properties.target && option.properties.path));
  }
  for (const input of [schema,previewSchema]) assert.ok(input.size.enum.includes('ws'));
  const fear = {...draft[0],feel:'공포',moments:[{...draft[0].moments[0],
    visible:'Her face is in front of a figure in the doorway.'}, ...draft[0].moments.slice(1)]};
  const danger = {...fear,info:'The audience sees the figure in the doorway first.'};
  const missingIntent = await preview([{...danger,size:'ws',info:null}]);
  assert.equal(missingIntent.status,'blocked');
  assert.ok(missingIntent.findings.some(f=>f.code==='shot_size_intent'));
  const choose=async ({id,scene,summary,feel,info})=>{
    await board('storyboard_shot',{shots:[{id,scene,summary,feel,info,place:'Bus stop'}]});
    expectedSha256=readBoard(dir).sha256;
  };
  assert.equal((await preview([danger])).status,'blocked');
  await choose(danger);
  const wide = await preview([danger]);
  assert.equal(wide.groups[0].size,'ws');
  assert.match(wide.groups[0].why,/danger/);
  await choose({...fear,info:'Read her face first.'});
  const close = await preview([{...fear,info:'Read her face first.'}]);
  assert.equal(close.groups[0].size,'cu');
  await choose({...fear,info:'The danger stays off-screen.'});
  assert.equal((await preview([{...fear,info:'The danger stays off-screen.'}])).groups[0].size,undefined);
  await choose(danger);
  assert.equal((await preview([{...danger,size:'ms',why:'Keep her gesture.'}])).groups[0].size,'ms');
  await assert.rejects(confirm([{...danger,size:'cu'}],wide.proposalId),/shot_plan_stale/);
  await choose(draft[0]);
  const proposed = await preview(draft);
  assert.equal(proposed.status,'ready',JSON.stringify(proposed.findings));
  assert.equal(proposed.groups[0].frames,336);
  assert.equal(proposed.groups[0].feel,draft[0].feel);
  await assert.rejects(confirm([{...draft[0],feel:'Fear.'}],proposed.proposalId),/shot_plan_stale/);
  assert.equal(proposed.groups[0].requiredImages,3);
  const longer = [{...draft[0],duration:337/24}];
  assert.equal((await preview(longer)).status,'blocked');
  assert.equal((await preview([{...draft[0],duration:null}])).status,'needs_direction');
  assert.equal((await preview([{...draft[0],actionGuides:['palm','pass','gift']}])).status,'ready');
  assert.equal((await preview([{...draft[0],actionGuides:['pass','palm']}])).status,'blocked');
  assert.equal((await preview([{...draft[0],actionGuides:['palm','unknown']}])).status,'blocked');
  await assert.rejects(confirm([{...draft[0],duration:13}],proposed.proposalId), /shot_plan_stale/);
  await assert.rejects(board('storyboard_shot',{completeScene:1,shots:[]}), /moment_missing/);
  assert.equal(readBoard(dir).sha256,expectedSha256);
  review.storyboardHtml(dir);
  const page = join(dir,'storyboard.html');
  writeFileSync(page,readFileSync(page,'utf8').replace('function promptCardsFor(', 'function obsoleteCards('));
  await confirm(draft,proposed.proposalId);
  assert.ok(readFileSync(page,'utf8').includes('function promptCardsFor('));
  assert.ok(readFileSync(join(episode,'../../storyboards/key/index.html'),'utf8').includes('function promptCardsFor('));
  const {win} = readBoard(dir);
  assert.equal(win.SCENES.length,1);
  const prompts = await call('prompt_read',{episode});
  assert.deepEqual(prompts.videoPrompts,[{sceneNo:1,part:win.SCENES[0].id,prompt:null}]);
  assert.deepEqual(win.SCENES[0].moments,draft[0].moments);
  assert.equal(win.SCENES[0].shot.size,proposed.groups[0].size);
  assert.equal(win.SCENES[0].shot.size,'ecu');
  assert.equal(win.SCENES[0].shot.why,proposed.groups[0].why);
  assert.match(win.SCENES[0].shot.why,/anticipation/);
  assert.equal(win.SCENES[0].shot.feel,draft[0].feel);
  assert.equal(win.SCENES[0].shot.info,draft[0].info);
  assert.deepEqual(win.SCENES[0].visual.guideFrames.map(g=>g.momentIds),[['palm'],['pass'],['gift']]);
  assert.equal(win.SCENES[0].shot.cameraWork.technique,'camera.static');
  const current=readBoard(dir);
  const baseCard=current.win.SCENES[0];
  const actionRehearsal={tool:'seedance_img2video',model:'dreamina-seedance-2-0-260128',kind:'sustained',
    boardRevision:current.sha256,resetReason:'First scene of the fare exchange.',
    shots:[{id:baseCard.id,duration:14,beats:baseCard.moments.map((m,i)=>({id:m.id,motion:m.visible,rhythm:'carry',
      ...(i===2 && {consequence:'The coin is no longer visible.'})}))}]};
  const enriched=await call('action_rehearse',actionRehearsal);
  const changes=[{id:baseCard.id,scene:baseCard.scene,summary:baseCard.summary,moments:baseCard.moments.map((m,i)=>({...m,...enriched.proposals[0].moments[i]}))}];
  const guard={expectedSha256:current.sha256,preserveAction:true,actionRehearsal};
  const previewEdit=(more={})=>call('shot_composition_preview',{path:dir,sceneNo:1,draft:changes,...guard,...more});
  const locked=await previewEdit();
  assert.equal(locked.status,'ready',JSON.stringify(locked.findings));
  await assert.rejects(previewEdit({actionRehearsal:{...actionRehearsal,tool:'google_flow_frames'}}),/Flow editor/);
  const supported=structuredClone(actionRehearsal);
  supported.shots[0].beats[0].support='Her arm rests on the rail.';
  await assert.rejects(previewEdit({actionRehearsal:supported}),/omit support/);
  await assert.rejects(previewEdit({draft:[{...changes[0],place:'Side street'}]}),/action_changed/);
  await assert.rejects(previewEdit({actionRehearsal:{...actionRehearsal,pace:'continuous'}}),/action_changed/);
  await assert.rejects(previewEdit({actionRehearsal:{...actionRehearsal,shots:[{...actionRehearsal.shots[0],duration:6}]}}),/action_changed/);
  const lost=structuredClone(changes);lost[0].moments[1].visible='She drops the fare.';
  await assert.rejects(previewEdit({draft:lost}),/action_changed/);
  await assert.rejects(previewEdit({actionRehearsal:{...actionRehearsal,tool:'seedance_reference'}}),/action_changed/);
  await assert.rejects(board('storyboard_shot',{shots:changes,proposalId:locked.proposalId,expectedSha256:current.sha256}),/shot_plan_stale/);
  assert.equal(readBoard(dir).sha256,current.sha256);
  await board('storyboard_shot',{...guard,shots:changes,proposalId:locked.proposalId});
  assert.deepEqual(readBoard(dir).win.SCENES[0].moments,changes[0].moments);
  assert.deepEqual(readBoard(dir).win.SCENES[0].visual.guideFrames,baseCard.visual.guideFrames);
  await assert.rejects(confirm(draft,proposed.proposalId),/head_moved/);
  await assert.rejects(preview(draft),/head_moved/);
  {
    const cur=readBoard(dir).sha256;
    const optedDraft=[{...draft[0],size:win.SCENES[0].shot.size,why:win.SCENES[0].shot.why,actionGuides:['opening','pass','gift']}];
    const optedPreview=await call('shot_composition_preview',{path:dir,sceneNo:1,expectedSha256:cur,draft:optedDraft});
    assert.equal(optedPreview.status,'ready');
    await board('storyboard_shot',{shots:optedDraft,completeScene:1,expectedSha256:cur,proposalId:optedPreview.proposalId});
    assert.deepEqual(readBoard(dir).win.SCENES[0].videoDirection,{actionGuides:['opening','pass','gift']});
    const afterOpt=readBoard(dir).sha256;
    const motionDraft=[{...optedDraft[0],actionGuides:null,motionReferencePaths:['motion/s0001-cuboid.mp4']}];
    const motionPreview=await call('shot_composition_preview',{path:dir,sceneNo:1,expectedSha256:afterOpt,draft:motionDraft});
    assert.equal(motionPreview.status,'ready');
    await board('storyboard_shot',{shots:motionDraft,completeScene:1,expectedSha256:afterOpt,proposalId:motionPreview.proposalId});
    assert.deepEqual(readBoard(dir).win.SCENES[0].videoDirection,{motionReferencePaths:motionDraft[0].motionReferencePaths});
    const afterMotion=readBoard(dir).sha256;
    const clearedDraft=[{...motionDraft[0],motionReferencePaths:null}];
    const clearedPreview=await call('shot_composition_preview',{path:dir,sceneNo:1,expectedSha256:afterMotion,draft:clearedDraft});
    assert.equal(clearedPreview.status,'ready');
    await board('storyboard_shot',{shots:clearedDraft,completeScene:1,expectedSha256:afterMotion,proposalId:clearedPreview.proposalId});
    assert.equal(readBoard(dir).win.SCENES[0].videoDirection,undefined);
  }
  const landing={subject:'The closed fist',crop:'Both wrists still visible.'};
  const observedReads={mediaSha256:'a'.repeat(64),windows:[{momentId:'gift',start:2,end:3}]};
  await board('shot_characters',{shots:[{id:win.SCENES[0].id,characters:[]}]});
  const icons = details=>board('shot_icons',{shots:[{id:win.SCENES[0].id,...details}]});
  assert.equal(win.SCENES[0].shot.autoSize,true);
  await icons({size:'ecu'});
  await icons({feel:'Relief',info:'His shoulders relax.'});
  assert.equal(readBoard(dir).win.SCENES[0].shot.size,'ecu');
  await icons({feel:draft[0].feel,info:draft[0].info});
  await icons({size:'cu',angle:'eye',why:'Show his thumb hiding the coin.',landing,
    view:{mode:'front',subject:'Both hands',crop:'Close-up of both hands.',reason:'See the coin change hands.'}});
  const saved=readBoard(dir).win.SCENES[0];
  assert.equal(saved.shot.size,'cu');
  assert.equal(saved.shot.why,'Show his thumb hiding the coin.');
  assert.deepEqual(saved.shot.landing,landing);
  assert.equal(saved.shot.info,draft[0].info);
  assert.match(JSON.stringify((await call('prompt_read',{episode})).videoCameraPlans),/closed fist/);
  const {createHash}=await import('node:crypto');
  const clip='local.mp4', sha256=createHash('sha256').update('selected bytes').digest('hex');
  writeFileSync(join(dir,clip),'selected bytes');
  writeFileSync(join(dir,'selected-part-videos.json'),JSON.stringify({parts:{['1-'+saved.id]:{shotIds:[saved.id],status:'selected',clip,sha256}}}));
  const before=readBoard(dir).sha256;
  const packet=await call('scene_camera_review',{episode,sceneNo:1,action:'prepare'});
  const observe=(read,expectedRevision=packet.revision)=>call('scene_camera_review',{episode,sceneNo:1,action:'observe',
    expectedRevision,observation:{shotId:saved.id,observedReads:read}});
  await assert.rejects(observe({...observedReads,windows:[{momentId:'gone',start:0,end:1}]}),/observed_read_moment/);
  await assert.rejects(observe(observedReads),/observed_read_stale/);
  const marked=await observe({...observedReads,mediaSha256:sha256});
  assert.equal(marked.shots[0].observedReads.mediaSha256,sha256);
  assert.notEqual(marked.revision,packet.revision);
  await assert.rejects(observe(null),/camera_review_stale/);
  assert.equal((await observe(null,marked.revision)).shots[0].observedReads,undefined);
  assert.equal(readBoard(dir).sha256,before);
  await assert.rejects(icons({feel:null}),/viewer_intent_required/);
  assert.equal(readBoard(dir).win.SCENES[0].shot.feel,draft[0].feel);
  assert.equal(readBoard(dir).win.SCENES[0].observedReads,undefined);
  const spec={version:1,source:'The child takes the coin.',entities:{coin:'the coin',child:'the child',palm:'the palm'},
    motions:[{id:'give',shot:saved.id,moment:'pass',actor:'coin',kind:'solo',profiles:[],verb:'slide',
      path:'forward',rhythm:'carry',effects:[{id:'take',shot:saved.id,moment:'gift',outcome:'travel',target:'child',witness:'palm'}]}]};
  const request={path:dir,sceneNo:1,expectedSha256:before};
  const result=await call('action_resolve',{...request,draft:spec});
  assert.equal(result.status,'preview_ready');
  const approval=await call('shot_composition_preview',{...request,actionSpec:result.draft,draft:result.shots});
  assert.equal(approval.status,'ready',JSON.stringify(approval.findings));
  const write={expectedSha256:before,proposalId:approval.proposalId,shots:result.shots};
  await assert.rejects(board('storyboard_shot',{...write,actionSpec:{...spec,texture:'crisp'}}),/shot_plan_stale/);
  await board('storyboard_shot',{...write,actionSpec:result.draft});
  assert.deepEqual(readBoard(dir).win.STRUCTURE.scenes[0].actionSpec,result.draft);
  assert.match((await call('prompt_read',{episode})).videoPrompts[0].structuredPrompt,/location sound/);
  await assert.rejects(board('storyboard_shot',{shots:[],completeScene:1,actionSpec:spec}),/shot_plan_stale/);
  await assert.rejects(board('storyboard_shot',{shots:[{id:saved.id,scene:1,summary:saved.summary,moments:saved.moments}]}),/projection drift/);
  const exit={...request,expectedSha256:readBoard(dir).sha256,actionSpec:null};
  const released=await call('shot_composition_preview',{...exit,draft:result.shots});
  await board('storyboard_shot',{shots:result.shots,actionSpec:null,expectedSha256:exit.expectedSha256,proposalId:released.proposalId});
  assert.equal(readBoard(dir).win.STRUCTURE.scenes[0].actionSpec,undefined);
});

test('Canonical storyboard routes hand a reviewed episode to the prompt writer', async t => {
  const {episode,dir,board,action,workflow,status,complete} = await reviewedSequence(t);
  await board('storyboard_scene',{scenes:[{render:{mode:'generated_video',purpose:'live_action',reason:'See the key drop through the slot.'},no:1,sequence:'q1',place:'Post office',time:'Morning',speakers:[],
    pictureBeats:[{key:'fare',summary:action,opening:'A coin in an open hand.',scenarioEvents:['fare','gift']}],
    summary:'The key drops.',event:'The key drops through the slot.',directionDefaults:{cameraMoves:[]},exitTransition:{transition:'end'},
    videoDirection:{stagedAction:false,openingPositions:[],emotion:'The missing key suggests a visitor.'}}]});
  await board('storyboard_shot',{shots:[{scene:1,pictureBeat:'fare',place:'Post office',summary:'The key drops through the mail slot.',feel:'Unease',info:'Someone has access to the key.'}]});
  await board('shot_characters',{shots:[{id:'s0001',characters:[]}]});
  await board('shot_icons',{shots:[{id:'s0001',size:'cu',angle:'eye',frames:{mode:'first'},
    move:{id:'camera.static',reason:'Keep the key and the slot in view as the key drops.'}}]});
  await board('shot_prompt',{id:'s0001',action:'She quietly waits.'});
  await assert.rejects(complete('storyboard',(await status()).boardRevision),/knowledge_placement/);
  await board('shot_prompt',{id:'s0001',action});
  const changeExit = exitTransition => board('storyboard_apply',{draft:true,sceneExits:[{no:1,exitTransition}]});
  await changeExit({transition:'dissolve',reason:'The next room overlaps.'});
  await assert.rejects(complete('storyboard',(await status()).boardRevision), /final_scene_exit/);
  const {sceneExits,sceneExitFindings} = await call('storyboard_read',{path:dir,level:'direction'});
  assert.equal(sceneExits[0].source,'scene');
  assert.equal(sceneExitFindings[0].code,'final_scene_exit');
  await changeExit({transition:'end'});
  await assert.rejects(complete('storyboard',(await status()).boardRevision), /blender_previz_required/);
  t.mock.method(locations,'requireStoryboardPreviz',()=>{});
  await assert.rejects(complete('storyboard',(await status()).boardRevision), /cut_review_plan/);
  await board('storyboard_shot',{shots:[{scene:1,place:'Post office',summary:'The courier gives up the fare.',
    feel:'Relief for the child',info:'Only the child can ride.'}]});
  await board('shot_characters',{shots:[{id:'s0002',characters:[]}]});
  await board('shot_icons',{shots:[{id:'s0002',size:'ms',angle:'eye',frames:{mode:'first'},
    move:{id:'camera.static',reason:'Hold both hands in frame through the exchange.'}}]});
  const first=readBoard(dir);
  assert.equal(first.win.STRUCTURE.version,'structure-v2');
  // A full sequence needs two requests at this provider's 15-second limit.
  const {events}=synopsisFixture();
  const structure=first.win.STRUCTURE;
  structure.scenes[0].parts=[{from:'s0002'}];
  structure.scenes[0].pictureBeats=events.map(({key,text})=>({
    key,summary:text,opening:text,scenarioEvents:[key],scenarioEvidence:{[key]:text}}));
  const shots=events.map(({key,kind,text},i)=>({...first.win.SCENES[i],duration:15,
    pictureBeat:key,performance:[{key,kind,text}],visual:{...first.win.SCENES[i].visual,action:text}}));
  await board('storyboard_apply',{draft:true,expectedSha256:first.sha256,set:{structure,shots}});
  const expectedSha256=readBoard(dir).sha256;
  await board('storyboard_sequence',{expectedSha256,sequences:[{id:'q1',question:'Who rides?',stakes:'One will walk.',
    actor:'Courier',answerEvent:'gift',mustUnderstand:[{before:'gift',fact:'There is one fare.',evidence:['fare']}],
    steps:{goal:['fare'],attempt:['fare'],discovery:['fare'],judgment:['gift'],choice:['gift'],consequence:['gift']}}]});
  const next=readBoard(dir);
  assert.notEqual(next.sha256,expectedSha256);
  await board('storyboard_sequence',{expectedSha256:next.sha256,sequences:[{id:'q1',steps:{judgment:{text:'She can walk.',events:['gift']}}}]});
  const directed=await call('storyboard_read',{path:dir,level:'direction'});
  assert.equal(directed.sequences[0].steps.goal.text,synopsisFixture().events[0].text);
  assert.equal(directed.sequences[0].steps.judgment.text,'She can walk.');
  assert.equal(directed.sequences[0].question,'Who rides?');
  await complete('storyboard',(await status()).boardRevision);
  const read = () => call('prompt_read',{episode});
  const reviewed = await read();
  const write = (expectedSha256) => call('prompt_write',{episode,expectedSha256,
    expectedBoardRevision:reviewed.validatedRevisions.storyboard,videoPrompts:[{sceneNo:1,part:'A',prompt:'Hold on the fallen key.'}]});
  reviewedFixture(episode,readBoard(dir).win,1);
  await write(reviewed.sha256);
  const updated = await read();
  assert.deepEqual(updated.validatedRevisions,reviewed.validatedRevisions);
  assert.match(updated.videoPrompts[0].prompt,/static frame\. \[\/Storyboard camera\]\nHold on the fallen key\.$/);
  await workflow({action:'rewind',authoringStage:'storyboard'});
  await assert.rejects(write(updated.sha256),/authoring_out_of_order/);
  await changeExit({transition:'cut'});
  await board('storyboard_scene',{scenes:[{no:2,sequence:'q1',place:'Street',time:'Morning',event:'A visitor arrives.',
    summary:'A visitor arrives.',speakers:[],exitTransition:{transition:'end'}}]});
  await board('storyboard_shot',{shots:[{scene:2,place:'Street',summary:'The courier approaches.',feel:'Anticipation',info:'The courier is early.'},
    {scene:2,place:'Street',summary:'The visitor turns.',feel:'Doubt',info:'The visitor recognizes him.'}]});
  await board('shot_characters',{shots:[{id:'s0003',characters:[]},{id:'s0004',characters:[]}]});
  const prepare = async () => call('scene_camera_review',{episode,sceneNo:1,action:'prepare'});
  reviewedFixture(episode,readBoard(dir).win,1);
  await board('shot_icons',{shots:[{id:'s0004',angle:'high'}]});
  assert.equal((await prepare()).status,'ready');
  await board('shot_icons',{shots:[{id:'s0003',angle:'overhead',arrangement:'two',soundPerspective:'near'}]});
  const changed = await prepare();
  assert.equal(changed.status,'stale');
  assert.deepEqual([changed.sceneEdit.incoming.angle,changed.sceneEdit.incoming.arrangement,changed.sceneEdit.incoming.soundPerspective],
    ['overhead','two','near']);
  reviewedFixture(episode,readBoard(dir).win,1);
  await board('storyboard_scene',{scenes:[{no:2,sequence:'q1',place:'Street',time:'Morning',event:'A visitor arrives.',
    summary:'A visitor arrives.',speakers:[],exitTransition:{transition:'end'},directionDefaults:{cameraPolicy:'Hold at wheel height.'}}]});
  const inherited = await prepare();
  assert.equal(inherited.status,'stale');
  assert.equal(inherited.sceneEdit.incoming.direction.cameraPolicy.value,'Hold at wheel height.');
  const guide = picture => board('storyboard_shot',{shots:[{id:'s0003',scene:2,summary:'The courier approaches.',feel:'Anticipation',info:'The courier is early.',
    guideFrames:[{triggers:['opening'],picture}]}]});
  await guide('The courier waits on the left of the frame.');
  reviewedFixture(episode,readBoard(dir).win,1);
  await guide('The courier waits on the right of the frame.');
  const reframed = await prepare();
  assert.equal(reframed.status,'stale');
  assert.equal(reframed.sceneEdit.incoming.picture,'The courier waits on the right of the frame.');
  await changeExit({transition:'jcut',reason:'Hear the bell over the falling key.'});
  const readEdit = () => call('storyboard_read',{path:dir,level:'direction'});
  assert.ok((await readEdit()).sceneExitFindings.some(f=>f.code==='jcut_audio_missing'));
  await board('storyboard_shot',{shots:[{id:'s0003',scene:2,summary:'The courier approaches.',feel:'Anticipation',info:'The courier is early.',
    openingSound:{description:'A bicycle bell rings.',atSeconds:.08}}]});
  assert.equal((await readEdit()).sceneExitFindings.some(f=>f.code==='jcut_audio_missing'),false);
  assert.equal((await readEdit()).sceneExits[0].incoming.openingSound.atSeconds,.08);
});

test('Storyboard aliases share their handlers and schemas, and Glossary returns the published catalogs', async () => {
  for (const suffix of ['sequence','scene','shot']) {
    const canonical = 'storyboard_'+suffix, legacy = 'story_'+suffix;
    assert.equal(ROUTES[canonical], ROUTES[legacy]);
    const tool = name => TOOLS.find(entry => entry.name === name);
    assert.deepEqual(tool(canonical).inputSchema,tool(legacy).inputSchema);
    assert.notEqual(tool(canonical).description,tool(legacy).description);
    await assert.rejects(ROUTES[canonical]({}),/path/);
  }
  const terms = await call('glossary_read',{});
  assert.deepEqual(terms,glossary.readGlossary());
  assert.ok(terms.styles.some(style => style.id === 'webtoon'));
  assert.ok(terms.techniques.some(term => term.id === 'camera.static'));
  assert.ok(terms.guides.angle);
});

test('story_write changes one line by event position and guards its source revision', async t => {
  const {episode,dir} = fixture(t);
  writeFileSync(join(dir,'cast.json'), JSON.stringify({characters:[{id:'clerk',source:'clerk.md'}]}));
  writeFileSync(join(dir,'clerk.md'),'A clerk.');
  const event = {key:'gate',kind:'dialogue',character:'clerk',to:'audience',text:'The gate is shut.',basis:'invented'};
  const data = {primaryHookType:'in_medias_res',cast:[{id:'clerk',role:'clerk',want:'Enter',reason:'Duty',voice:'Plain'}],
    beats:[{item:'Gate',events:[event]}]};
  const manuscript = '---\nversion: scenario-v2\nchannel: c\ntopic: key\ndirection: D1\n---\n## 1. Gate\n\n“The gate is shut.”\n\n```scenario-json\n' + JSON.stringify(data) + '\n```\n';
  writeFileSync(join(dir,'synopsis.md'),'A clerk tests the gate.');
  writeFileSync(join(dir,'scenario.md'),manuscript);
  const initial = await call('story_read',{episode});
  const planned = await call('story_write',{episode,expectedStoryboardSha256:null,expectedStoryStagesSha256:null,storyStages});
  const edit = {episode,expectedStoryboardSha256:null,expectedStoryStagesSha256:planned.files[0].afterSha256,expectedSynopsisSha256:initial.synopsis.sha256,
    detail:{expectedSha256:initial.detail.sha256,lineEdit:{beat:1,event:1,text:'The gate is open.'}}};
  const preview = await call('story_write',{...edit,dryRun:true});
  assert.equal(preview.files[0].status,'wouldWrite');
  assert.equal((await call('story_read',{episode})).detail.content,manuscript);
  await call('story_write',edit);
  const updated = await call('story_read',{episode});
  assert.match(updated.detail.content,/“The gate is open\.”/);
  assert.match(updated.detail.content,/"text": "The gate is open\."/);
  assert.equal(updated.dialogueFindings, undefined);
  await assert.rejects(call('story_write',edit),/head_moved/);
  writeFileSync(join(dir,'scenario.md'),manuscript.replace('“The gate is shut.”','“I lost the gate key.”'));
  assert.equal((await call('story_read',{episode})).dialogueFindings[0].scene,'Gate');
});

test('root episode mirror requires both channel files to share identity',async t=>{
  const {workspace,episode}=fixture(t);
  const mirror=join(workspace,'episodes','key');
  mkdirSync(join(mirror,'storyboard'),{recursive:true});
  mkdirSync(join(workspace,'assets'),{recursive:true});
  const read=()=>call('story_read',{episode:mirror});
  for (const file of ['profile.md','assets/catalog.md']) {
    await assert.rejects(read,/configured project/);
    linkSync(join(episode,'..','..',file),join(workspace,file));
  }
  assert.equal((await read()).boardSha256,null);
});
