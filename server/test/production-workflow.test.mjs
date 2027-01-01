import locations from '../../skills/storyboard/references/location-assets.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { manageProject } from '../dist/project.js';
import { ROUTES } from '../dist/handlers.js';
import { readBoard } from '../dist/storyboard.js';
import { manageWorkflow, requireCycleHandoff, requirePromptHandoff } from '../dist/production-workflow.js';
import { reviewedFixture, setupProject, synopsisFixture, readFixture, fictionRead, cycle, ticketCutReview } from './workflow-fixture.mjs';
import prompts from '../../skills/_shared/episode-authoring/prompt.js';
import authoring from '../../skills/storyboard/references/episode-authoring.js';

test('text storyboard completion checks the stored hook and reports an unreviewed opening honestly', t => {
  const workspace = mkdtempSync(join(tmpdir(), 'sf-hook-workflow-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  setupProject(workspace);
  const { episode } = manageProject({ action: 'episode', workspace, topic: 'dumplings' });
  const boardDir = join(episode, 'storyboard');
  mkdirSync(boardDir, { recursive: true });
  const file = join(boardDir, 'scenes.js');
  const stage = { episode, stage: 'text_storyboard' };
  const saveStory = story => writeFileSync(file, 'window.SCENES = [];\nwindow.STORY = ' + JSON.stringify(story) + ';\n');

  saveStory({ version: 'story-v1', hookContractVersion: 1 });
  manageWorkflow({ ...stage, action: 'begin' });
  assert.throws(() => manageWorkflow({ ...stage, action: 'complete' }), /hook_type_required/);
  assert.equal(manageWorkflow({ episode, action: 'status' }).active.stage, stage.stage);

  saveStory({ version: 'story-v1', hookContractVersion: 1, primaryHookType: 'cause_mystery' });
  const finished = manageWorkflow({ ...stage, action: 'complete' });
  assert.equal(finished.openingReview.status, 'not_reviewed');
  assert.equal(finished.completed.at(-1).stage, stage.stage);

  saveStory({ version: 'story-v1' });
  manageWorkflow({ ...stage, action: 'begin' });
  assert.equal(manageWorkflow({ ...stage, action: 'complete' }).openingReview, undefined);
  const previz = {episode,stage:'blender_composition'};
  manageWorkflow({...previz,action:'begin'});
  assert.throws(()=>manageWorkflow({...previz,action:'complete'}),/blender_previz_required/);
  assert.equal(manageWorkflow({episode,action:'status'}).active.stage,previz.stage);
});

test('episode handoffs bind each role to reviewed sources and reject mixed or premature edits through the tools', async t => {
  t.mock.method(locations,'requireStoryboardPreviz',()=>{});
  const workspace = mkdtempSync(join(tmpdir(), 'sf-authoring-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  setupProject(workspace);
  const {episode} = manageProject({action:'episode', workspace, topic:'window'});
  const dir = join(episode, 'storyboard'), boardFile = join(dir, 'scenes.js');
  const identity = join(workspace, 'data/c/assets/characters/narrator');
  mkdirSync(identity, {recursive:true});
  writeFileSync(join(identity,'identity.md'), '# Narrator\n');
  writeFileSync(join(dir,'cast.json'), JSON.stringify({characters:[{id:'narrator',voiceOnly:true,
    source:'../../../assets/characters/narrator/identity.md'}]}));
  const tool = async (name, args) => {
    const result = await ROUTES[name](args);
    assert.ok(!result.isError, result.content[0].text);
    return result.content[0].text;
  };
  const workflow = async args => JSON.parse(await tool('production_workflow', {episode,...args}));
  const status = async () => (await workflow({action:'status'})).authoringStatus;
  const line = synopsisFixture().option.text;
  const complete = async (name, expectedRevision) => workflow({action:'complete',authoringStage:name,expectedRevision,
    ...(expectedRevision ? {decisionRead:readFixture(expectedRevision)} : {})});
  const sequences = [{id:'q1',title:'Return',purpose:'Discover who sent the letter.'}];
  const scene = {sequence:'q1',no:1,speakers:['narrator'],place:'Post office',time:'Morning',directionDefaults:{cameraMoves:[]},
    pictureBeats:[{key:'fare',summary:line,opening:'A courier at the window.',scenarioEvents:['fare','gift']}],
    event:'An envelope returns.',summary:'A torn envelope slides through the slot.', exitTransition:{transition:'end'}};
  const sequence = () => tool('story_sequence',{path:dir,sequences,primaryHookType:'in_medias_res'});
  assert.equal((await status()).nextRole, 'writer');
  assert.equal((await status()).nextTask,'story_stages');
  await tool('story_write',{episode,expectedStoryboardSha256:null,expectedStoryStagesSha256:null,storyStages:synopsisFixture().option.storyStages});
  assert.equal((await status()).nextTask,'synopsis');
  await assert.rejects(sequence(), /authoring_out_of_order/);
  assert.equal(existsSync(boardFile), false);
  writeFileSync(boardFile,'window.SCENES = [];\n');
  assert.equal(manageProject({action:'episode',workspace,topic:'window'}).status,'resumed');
  await assert.rejects(sequence(), /authoring_out_of_order/);
  rmSync(boardFile);
  writeFileSync(join(dir,'scenario.md'), 'The courier opens the parcel.');
  for (const draft of [
    'Synopsis\n  ========\n',
    '![Library cover][cover]\n\n[cover]: cover.jpg "Library return slot\n  photographed from the counter"',
    '![][cover]\n\n[cover]: cover.png\n',
    '---\ntitle: Post\n---\n# Letter\n<!-- Draft -->\n',
    '# Letter\n\n1.\n2.\n> - [x]\n',
    '# Letter\n\n[reference]: https://example.org/letter\n\n<span id="synopsis">&nbsp;</span>',
  ]) {
    writeFileSync(join(dir,'synopsis.md'), draft);
    assert.equal((await status()).nextTask, 'synopsis');
    await assert.rejects(complete('story'), /out_of_order/);
  }
  writeFileSync(join(dir,'synopsis.md'), 'A courier loses a letter.');
  writeFileSync(join(dir,'scenario.md'), '# Delivery\n<!-- Still unwritten -->\n');
  assert.equal((await status()).storyRevision, null);
  await assert.rejects(complete('story'), /out_of_order/);
  const scenario = {primaryHookType:'in_medias_res', beats:[{events:[{kind:'action',text:'A torn envelope slides through the slot.'}]}]};
  writeFileSync(join(dir,'scenario.md'), '---\nversion: scenario-v2\ndirection: D1\n---\n```scenario-json\n' + JSON.stringify(scenario) + '\n```\n');
  assert.equal((await status()).nextTask,'detailed_story');
  await assert.rejects(complete('storyboard'), /out_of_order/);
  await assert.rejects(complete('story'), /expected_revision_required/);
  const firstStory = (await status()).storyRevision;
  await assert.rejects(complete('story',firstStory),/synopsis_plan_required/);
  function savePlan(prefix, narrated = false) {
    const initial = synopsisFixture();
    const plan = prefix ? synopsisFixture({text:prefix + ' ' + initial.option.text}) : initial;
    writeFileSync(join(dir,'synopsis.md'),plan.document);
    const recorded=plan.events.map(e=>({...e,basis:'fact',claims:[1]}));
    const selected = {...scenario,kind:'evidence',synopsisRevision:plan.revision,synopsisBeatEvents:['fare','gift'],
      beats:[{events:narrated ? recorded.map(e=>({...e,kind:'narration',character:'narrator',delivery:'voiceover'})) : recorded}]};
    writeFileSync(join(dir,'scenario.md'),'---\nversion: scenario-v2\ndirection: D1\n---\n```scenario-json\n' + JSON.stringify(selected) + '\n```\n');
  }
  savePlan();
  await assert.rejects(complete('story',firstStory), /head_moved/);
  let currentStory = (await status()).storyRevision;
  await complete('story',currentStory);
  assert.equal((await status()).nextRole,'director');
  const planFile = join(dir,'story-stages.json'), previousPlan = readFileSync(planFile,'utf8');
  writeFileSync(planFile,JSON.stringify({...JSON.parse(previousPlan),choice:'She takes the bus herself.'}));
  assert.equal((await status()).nextTask,'synopsis');
  await assert.rejects(sequence(),/authoring_out_of_order/);
  writeFileSync(planFile,previousPlan);
  await sequence();
  const direction = {stagedAction:false,openingPositions:[],emotion:'Curiosity.',prompt:'Hold on the torn envelope as the courier picks it up. The narrator says “' + line + '”'};
  await assert.rejects(tool('story_scene',{path:dir,scenes:[{...scene,videoDirection:direction}]}), /authoring_out_of_order/);
  scene.videoDirection = {stagedAction:false,openingPositions:[],emotion:'Curiosity.'};
  await tool('story_scene',{path:dir,scenes:[scene]});
  await tool('story_shot',{path:dir,shots:[{scene:1,pictureBeat:'fare',summary:scene.summary,place:scene.place,feel:'Curiosity',info:'The envelope has been torn.'}]});
  await tool('shot_characters',{path:dir,shots:[{id:'s0001',characters:[]}]});
  await assert.rejects(complete('storyboard',(await status()).boardRevision),/framing/);
  await tool('shot_icons',{path:dir,shots:[{id:'s0001',size:'cu',angle:'eye',frames:{mode:'first'}}]});
  const reviseRoute = render => tool('storyboard_apply',{path:dir,draft:true,scenes:[{no:1,render}]});
  const report = async () => JSON.parse(await tool('storyboard_read',{path:dir,level:'scenes',includeTechniques:false})).sceneRenderFindings;
  const rejectHandoff = async pattern => {
    assert.match((await report()).map(f => f.where + ' ' + f.what).join(' '),pattern);
    await assert.rejects(complete('storyboard',(await status()).boardRevision),pattern);
    assert.equal((await status()).validatedRevisions.storyboard,null);
  };
  await rejectHandoff(/scene 1.*scenes\[\].render.mode/);
  await reviseRoute({mode:'generated_video',purpose:'motion_explanation',reason:'Show the delivery stages.'});
  await rejectHandoff(/motion_explanation calls for motion_html/);
  const setMode = mode => tool('storyboard_apply',{path:dir,draft:true,globals:{PRODUCTION:{...readBoard(dir).win.PRODUCTION,mode}}});
  await setMode('full_video');
  await tool('shot_prompt',{path:dir,id:'s0001',action:line});
  // A shot-video board is not directed until each generated shot states its camera work.
  const directedSource = readFileSync(boardFile,'utf8');
  writeFileSync(boardFile,directedSource + '\nwindow.STORY.shotVideoVersion = 1;\n');
  await assert.rejects(complete('storyboard',(await status()).boardRevision),/shot_camera_required: state the camera work of s0001 with shot_icons move/);
  writeFileSync(boardFile,directedSource);
  await complete('storyboard',(await status()).boardRevision);
  const priorModeApproval = (await status()).boardRevision;
  await setMode('video_50');
  assert.equal((await status()).nextRole,'director');
  assert.equal((await status()).validatedRevisions.storyboard,null);
  await assert.rejects(complete('storyboard',priorModeApproval),/head_moved/);
  await rejectHandoff(/motion_explanation calls for motion_html/);
  await reviseRoute({mode:'motion_html',purpose:'motion_explanation',reason:'Trace the return path.'});
  await rejectHandoff(/scene 1 shot s0001.*motionGraphic/);
  const graphic = {version:1,type:'process',intent:'Trace where the letter went.',evidence:'metaphor',style:{},
    beats:synopsisFixture().events.map((event,index) => ({at:index * 0.6,action:event.text}))};
  const graphicEdit = value => tool('shot_icons',{path:dir,shots:[{id:'s0001',motionGraphic:value}]});
  await graphicEdit({...graphic,beats:[]});
  await rejectHandoff(/ordered visible beats/);
  await graphicEdit({...graphic,beats:[graphic.beats[0],{at:0.6,action:'The arrow stops.'}]});
  await assert.rejects(complete('storyboard',(await status()).boardRevision),/synopsis_beat_shot_required/);
  await graphicEdit(graphic);
  assert.deepEqual(await report(),[]);
  await complete('storyboard',(await status()).boardRevision);
  const approvedGraphic = (await status()).boardRevision;
  await assert.rejects(tool('prompt_write',{episode,expectedSha256:readBoard(dir).sha256,expectedBoardRevision:approvedGraphic,
    videoPrompts:[{sceneNo:1,prompt:'Animate the letter.'}]}),/scene_video_mixed_media/);
  await tool('storyboard_scene',{path:dir,scenes:[{...scene,speakers:['narrator']}]});
  const graphicShot = readBoard(dir).win.SCENES[0];
  const recording = {...graphicShot,visual:{...graphicShot.visual,picture:'recording',source:'recording',
    clip:'footage/s1-envelope.mp4',shot:'The opened flap.',action:line}};
  const replaceShot = shot => tool('storyboard_apply',{path:dir,draft:true,shotsById:[{id:shot.id,shot}]});
  await replaceShot({...recording,narration:[{speaker:'narrator',delivery:'voiceover',tts:'The flap closes.'}]});
  await rejectHandoff(/s0001.*native soundtrack/);
  await replaceShot({...recording,narration:[]});
  assert.deepEqual(await report(),[]);
  await reviseRoute({mode:'generated_video',purpose:'live_action'});
  await rejectHandoff(/supplied footage s0001/);
  await reviseRoute(null);
  assert.equal(readBoard(dir).win.STRUCTURE.scenes[0].render,undefined);
  assert.deepEqual(await report(),[]);
  await complete('storyboard',(await status()).boardRevision);
  assert.deepEqual(JSON.parse(await tool('prompt_read',{episode})).videoPrompts,[]);
  await assert.rejects(tool('prompt_write',{episode,expectedSha256:readBoard(dir).sha256,expectedBoardRevision:(await status()).boardRevision,
    videoPrompts:[{sceneNo:1,prompt:'Generate the existing recording.'}]}),/scene_video_mixed_media/);
  await reviseRoute({mode:'motion_html',purpose:'motion_explanation',reason:'Trace the return path.'});
  await replaceShot(graphicShot);
  await tool('storyboard_scene',{path:dir,scenes:[scene]});
  await graphicEdit(null);
  await rejectHandoff(/motionGraphic/);
  await reviseRoute({mode:'generated_video',purpose:'live_action',reason:'Hold the flap in view as it swings shut.'});
  // The generated take now narrates the approved story. The graphic and recording above were silent.
  savePlan(undefined,true);
  currentStory = (await status()).storyRevision;
  await complete('story',currentStory);
  await tool('shot_dialogue',{path:dir,shots:[{id:'s0001',lines:[{speaker:'narrator',tts:line,delivery:'voiceover',spokenSeconds:3.6,acting:{direction:'Speak slowly.'}}]}]});
  const prompt = expectedBoardRevision => tool('shot_prompt',{path:dir,expectedBoardRevision,id:'s0001',action:'Hold as the flap opens.'});
  const apply = patch => tool('storyboard_apply',{path:dir,draft:true,expectedSha256:readBoard(dir).sha256,...patch});
  const patchShot = edit => {
    const shot = readBoard(dir).win.SCENES[0];
    return apply({shotsById:[{id:shot.id,shot:edit(shot)}]});
  };
  await prompt(); // Author the performed action before its director review.
  await assert.rejects(patchShot(shot=>({...shot, visual:{...shot.visual,bgPrompt:'An opened envelope.'}})),/authoring_out_of_order/);
  await assert.rejects(patchShot(shot=>({...shot, visual:{...shot.visual,imagePromptDrafts:{start:'An envelope under the slot.'}}})),/authoring_out_of_order/);
  const directed = (await status()).boardRevision;
  await tool('shot_icons',{path:dir,shots:[{id:'s0001',size:'ms'}]});
  await assert.rejects(complete('storyboard',directed), /head_moved/);
  const beforeSpeech = readFileSync(boardFile);
  const extra = readBoard(dir).win;
  delete extra.SCENES[0].narration[0].acting;
  writeFileSync(boardFile, Object.entries(extra).map(([key,value]) => 'window.' + key + '=' + JSON.stringify(value) + ';').join('\n'));
  await assert.rejects(complete('storyboard',(await status()).boardRevision), /shot_acting_required/);
  extra.SCENES[0].narration = [{speaker:'narrator',delivery:'voiceover',tts:'An invented confession.',acting:{direction:'Softly.'}}];
  writeFileSync(boardFile, Object.entries(extra).map(([key,value]) => 'window.' + key + '=' + JSON.stringify(value) + ';').join('\n'));
  await assert.rejects(complete('storyboard',(await status()).boardRevision), /scenario_speech_changed/);
  assert.equal((await status()).validatedRevisions.storyboard, null);
  writeFileSync(boardFile, beforeSpeech);
  await complete('storyboard',(await status()).boardRevision);
  const ready = await status();
  assert.equal(ready.nextRole,'implementer');
  assert.deepEqual(ready.validatedRevisions,{story:currentStory,storyboard:ready.boardRevision});
  assert.deepEqual(JSON.parse(await tool('storyboard_read',{path:dir,level:'outline',includeTechniques:false})).authoring,ready);
  await assert.rejects(prompt(), /expected_revision_required/);
  reviewedFixture(episode);
  await tool('story_scene',{path:dir,expectedBoardRevision:ready.boardRevision,scenes:[{...scene,videoDirection:direction}]});
  await prompt(ready.boardRevision);
  assert.equal((await status()).boardRevision, ready.boardRevision);
  await patchShot(shot=>({...shot,timeline:{startFrame:0,endFrame:24,framing:'Close on the flap.',transition:'open',action:'The courier catches the letter.'}}));
  const timed = (await status()).boardRevision;
  await complete('storyboard',timed);
  await patchShot(shot=>({...shot,timeline:{...shot.timeline,action:'The courier pushes the letter back.'}}));
  assert.equal((await status()).validatedRevisions.storyboard,null);
  await assert.rejects(complete('storyboard',timed), /head_moved/);
  await assert.rejects(prompt(timed), /head_moved/);
  await complete('storyboard',(await status()).boardRevision);
  const checkedAction = (await status()).validatedRevisions.storyboard;
  await tool('shot_prompt',{path:dir,id:'s0001',expectedBoardRevision:checkedAction,action:'The courier holds the envelope up.'});
  assert.equal((await status()).nextRole,'director');
  await assert.rejects(complete('storyboard',checkedAction),/head_moved/);
  await complete('storyboard',(await status()).boardRevision);
  await patchShot(shot => {
    const {timeline, ...untimed} = shot;
    const {videoDesign, ...plan} = untimed.shot;
    return {...untimed,shot:plan,visual:{...untimed.visual,video:{promptSource:{action:'The courier catches the letter.'}}}};
  });
  const legacyAction = (await status()).boardRevision;
  await complete('storyboard',legacyAction);
  await patchShot(shot=>({...shot,visual:{...shot.visual,video:{promptSource:{action:'The courier pushes the letter back.'}}}}));
  assert.equal((await status()).validatedRevisions.storyboard,null);
  await assert.rejects(complete('storyboard',legacyAction),/head_moved/);
  await assert.rejects(tool('prompt_write',{episode,expectedSha256:readBoard(dir).sha256,
    expectedBoardRevision:legacyAction,videoPrompts:[{sceneNo:1,prompt:'Hold the flap.'}]}), /authoring_out_of_order/);
  await complete('storyboard',(await status()).boardRevision);
  const source = readFileSync(boardFile);
  await assert.rejects(patchShot(shot=>({...shot,transitionCue:'Cut to the return address.',visual:{...shot.visual,bgPrompt:'The return address fills the frame.'}})),/authoring_out_of_order/);
  assert.deepEqual(readFileSync(boardFile),source);
  await tool('shot_icons',{path:dir,shots:[{id:'s0001',size:'ws'}]});
  assert.equal((await status()).validatedRevisions.storyboard,null);
  await assert.rejects(tool('prompt_write',{episode,expectedBoardRevision:ready.boardRevision,expectedSha256:readBoard(dir).sha256,
    imagePromptDrafts:[{id:'s0001',role:'start',prompt:'A torn envelope.'}]}), /authoring_out_of_order/);
  savePlan('Rain falls.',true);
  // The board follows a story that was approved once and is being edited. Prompts wait for both reads.
  const beforeEdit = readFileSync(boardFile);
  assert.equal((await status()).revising,true);
  await tool('story_scene',{path:dir,scenes:[{...scene,pictureBeats:[...scene.pictureBeats,{key:'phone',summary:'A phone lights up.',opening:'A phone on the counter.'}]}]});
  await tool('story_shot',{path:dir,shots:[{scene:1,pictureBeat:'phone',summary:'A phone lights up.',place:scene.place}]});
  assert.equal(readBoard(dir).win.SCENES.length,2);
  assert.throws(()=>requirePromptHandoff(episode,undefined,['s0002']),/authoring_out_of_order/);
  // Flow and video calls ask this check alone, and a factual board has no cut review to stop them.
  assert.throws(()=>requireCycleHandoff(episode,undefined,undefined,['s0002']),/complete the story and storyboard reads before production/);
  await assert.rejects(tool('prompt_write',{episode,expectedBoardRevision:(await status()).boardRevision,expectedSha256:readBoard(dir).sha256,
    imagePromptDrafts:[{id:'s0002',role:'start',prompt:'A lit phone.'}]}), /authoring_out_of_order/);
  writeFileSync(boardFile,beforeEdit);
  await patchShot(shot=>({...shot,summary:'Two envelopes arrive.'}));
  assert.equal(readBoard(dir).win.SCENES[0].summary,'Two envelopes arrive.');
  await assert.rejects(patchShot(shot=>({...shot,visual:{...shot.visual,bgPrompt:'Two envelopes.'}})), /authoring_out_of_order/);
  assert.deepEqual((await status()).validatedRevisions,{story:null,storyboard:null});
  await complete('story',(await status()).storyRevision);
  await complete('storyboard',(await status()).boardRevision);
  const revised = await status();
  const unchangedBoard = readFileSync(boardFile);
  await assert.rejects(prompt(ready.boardRevision), /head_moved/);
  await assert.rejects(tool('story_scene',{path:dir,expectedBoardRevision:ready.boardRevision,
    scenes:[{...scene,videoDirection:{...direction,prompt:'Keep the address visible.'}}]}), /head_moved/);
  await assert.rejects(apply({expectedBoardRevision:ready.boardRevision,imagePromptDrafts:[{id:'s0001',role:'start',prompt:'Show the torn corner.'}]}), /head_moved/);
  assert.deepEqual(readFileSync(boardFile), unchangedBoard);
  await prompt(revised.boardRevision);
  await tool('story_scene',{path:dir,scenes:[{...scene,pictureBeats:[...scene.pictureBeats,{key:'end',summary:'The slot shuts.',opening:'A closing mail slot.'}]}]});
  await tool('story_shot',{path:dir,shots:[{scene:1,pictureBeat:'end',summary:'The slot shuts.',place:scene.place}]});
  await tool('story_scene',{path:dir,split:{beforeShot:'s0002'},scenes:[
    {...scene,exitTransition:{transition:'cut'}}, {...scene,no:2,event:'The slot shuts.',summary:'The slot shuts.'}]});
  assert.deepEqual(readBoard(dir).win.SCENES.map(shot=>shot.scene),[1,2]);
  assert.equal((await status()).nextRole,'director');
});

test('scene and part revisions retain direction while an implementer can bind the prompt and reference files', t => {
  const dir = mkdtempSync(join(tmpdir(), 'sf-authoring-direction-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const board = {STRUCTURE:{scenes:[{no:1,videoDirection:{},parts:[{from:'s0002',videoDirection:{}}]}]},
    SCENES:[{id:'s0001',scene:1},{id:'s0002',scene:1}]};
  const revision = () => authoring.episodeAuthoring(dir,board).boardRevision;
  for (const direction of [board.STRUCTURE.scenes[0].videoDirection, board.STRUCTURE.scenes[0].parts[0].videoDirection]) {
    for (const [field,value] of Object.entries({action:'Wait at the window.', emotion:'She relaxes.', camera:'Hold the receipt.',
      sound:'A bell rings.', h3Pacing:{seconds:7,brief:'Rain darkens the window.'}, oneTake:true,
      referenceContinuity:{opening:'A closed envelope.',bridge:'A finger lifts the flap.',closing:'The envelope opens.'},
      audio:{cues:[{frame:12,action:'The truck passes.'}]}})) {
      const before = revision();
      direction[field] = value;
      assert.notEqual(revision(), before, field + ' must reopen the storyboard');
    }
    const approved = revision();
    Object.assign(direction,{prompt:'Raise the envelope.', openingPositions:[{character:'courier',images:[1],position:'By the desk.'}],
      keyframes:[{frame:1,path:'receipt.png'}], sourceVideoPath:'prior.mp4', motionReferencePaths:['motion.mp4']});
    direction.audio.path = 'track.wav';
    direction.referenceContinuity.closingReference = 'envelope-close';
    assert.equal(revision(), approved);
  }
});

test('renumbering a later directed scene carries its exact prompts through a split', () => {
  const board = (no,prompt) => ({STRUCTURE:{scenes:[{no,videoDirection:{prompt},
    parts:[{from:'s0003',videoDirection:{prompt:'Hold on the receipt.'}}]}]},
    SCENES:[{id:'s0002',scene:no},{id:'s0003',scene:no}]});
  const before = board(2,'Return the letter.');
  assert.equal(authoring.changedPrompts(before,board(3,'Return the letter.')),false);
  assert.equal(authoring.changedPrompts(before,board(3,'Open the letter.')),true);
  assert.deepEqual(prompts.changedPromptShots(before,board(3,'Open the letter.')),['s0002','s0003']);
  const after = structuredClone(before);
  after.SCENES[1].visual={prompt:'Only the broken seal is visible.'};
  assert.deepEqual(prompts.changedPromptShots(before,after),['s0003']);
});

test('removing an obsolete image draft does not count as new prompt prose',()=>{
  const before={STRUCTURE:{scenes:[{no:1}]},SCENES:[{id:'s0001',scene:1,
    visual:{imagePromptDrafts:{start:'An open envelope.',end:'The letter falls.'}}}]};
  const after=structuredClone(before);
  delete after.SCENES[0].visual.imagePromptDrafts.start;
  assert.deepEqual(prompts.changedPromptShots(before,after),[]);
  after.SCENES[0].visual.imagePromptDrafts.end='The letter tears.';
  assert.deepEqual(prompts.changedPromptShots(before,after),['s0001']);
  after.SCENES[0].visual.imagePromptDrafts.end='The letter falls.';
  after.SCENES[0].visual.imagePromptDrafts.start='A sealed envelope.';
  assert.deepEqual(prompts.changedPromptShots(before,after),['s0001']);
});

test('a legacy cut review follows the cycle and retained clue without enrolling the episode in authoring',t=>{
  const workspace=mkdtempSync(join(tmpdir(),'sf-cuts-'));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  setupProject(workspace);
  const {episode}=manageProject({action:'episode',workspace,topic:'fare'});
  const dir=join(episode,'storyboard'), file=join(episode,'.work/model-settings.json');
  const snapshot=JSON.parse(readFileSync(file,'utf8'));
  delete snapshot.authoringVersion;
  writeFileSync(file,JSON.stringify(snapshot));
  mkdirSync(dir,{recursive:true});
  const status=()=>manageWorkflow({episode,action:'status'}).authoringStatus;
  const cue=synopsisFixture().events[0].text;
  const shot={id:'s0001',scene:1,type:'points',duration:6,moments:[
    {id:'coin',visible:cue,requiresRead:true,readWindow:{start:1,end:3}}]};
  const save=()=>writeFileSync(join(dir,'scenes.js'),'window.STORY={kind:"fiction"};window.SCENES='+JSON.stringify([shot])+';');
  const plan=join(dir,'story-cycles.json');
  const group=cycle('first',[shot.id]);
  const writePlan=()=>writeFileSync(plan,JSON.stringify({version:1,cycles:[group]}));
  save();
  assert.equal(status().cutReview,undefined);
  writePlan();
  assert.equal(status().cutReview,'required');
  assert.throws(()=>requirePromptHandoff(episode),/cut_review_required/);
  const expectedRevision=status().boardRevision;
  const reads=args=>manageWorkflow({episode,action:'status',...args}).readiness.rows.filter(r=>r.stage==='handoff').map(r=>[r.kind,r.code]);
  const both=[{shotIds:[shot.id]},{authoringStage:'storyboard'}];
  for (const args of both) assert.deepEqual(reads(args),[['review','cut_review_required']]);
  const record=()=>manageWorkflow({episode,action:'review_cuts',expectedRevision,
    legacyCutRead:{readerId:'reader',cutReview:ticketCutReview()}});
  const result=record();
  assert.equal(result.authoring,undefined);
  assert.equal(result.authoringStatus.tracked,false);
  assert.equal(result.authoringStatus.cutReview,'recorded');
  shot.edit={in:0.5,out:4};
  save();
  assert.equal(status().boardRevision,expectedRevision);
  requirePromptHandoff(episode);
  for (const args of both) assert.deepEqual(reads(args),[]);
  shot.edit.out=2;
  save();
  assert.notEqual(status().boardRevision,expectedRevision);
  assert.throws(record,/head_moved/);
  assert.throws(()=>requirePromptHandoff(episode),/cut_review_required/);
  delete shot.edit;
  save();
  group.choice.text='He offers the last fare.';
  writePlan();
  assert.notEqual(status().boardRevision,expectedRevision);
  assert.throws(()=>requirePromptHandoff(episode),/cut_review_required/);
  rmSync(plan);
  assert.throws(()=>requirePromptHandoff(episode),/cut_review_required/);
});

test('a reader can flag an unlisted event and the concern survives resubmission, rewind and a new draft', t => {
  const root = mkdtempSync(join(tmpdir(),'sf-reader-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  setupProject(root);
  const {episode} = manageProject({action:'episode',workspace:root,topic:'fares'});
  const dir = join(episode,'storyboard'), plan = synopsisFixture();
  const draft = {primaryHookType:plan.option.primaryHookType,synopsisRevision:plan.revision,
    synopsisBeatEvents:['fare','gift'],...plan.fiction};
  const source = ['---','version: scenario-v2','direction: D1','---','```scenario-json',JSON.stringify(draft),'```',''].join('\n');
  writeFileSync(join(dir,'story-stages.json'),JSON.stringify(plan.option.storyStages));
  writeFileSync(join(dir,'synopsis.md'),plan.document);
  writeFileSync(join(dir,'scenario.md'),source);
  const call = (action,data={}) => manageWorkflow({episode,authoringStage:'story',action,...data});
  const status = () => call('status');
  const rev = status().transitionPacket.revision;
  const complete = (patch={},expectedRevision=rev) => call('complete',{expectedRevision,
    decisionRead:{...fictionRead(expectedRevision),...patch}});
  assert.throws(()=>complete({transitions:[]}),/transition_coverage/);
  // One refusal carries every independent disagreement and leaves the handoff alone.
  assert.throws(()=>complete({beatQuotes:fictionRead(rev).beatQuotes.map(()=>'Nobody moves.'),cost:'Nobody pays.',knowledge:[],transitions:[]}),
    e=>['story_read_evidence','story_read_cost','knowledge_read','transition_coverage'].every(code=>e.message.includes(code)));
  // A read of another revision explains every other difference, so it stands alone.
  assert.throws(()=>complete({revision:'0'.repeat(64),knowledge:[]}),
    e=>/^story_read_required/.test(e.message) && !e.message.includes('knowledge_read'));
  assert.equal(existsSync(join(episode,'.work/production-workflow.json')),false);
  assert.equal(complete().authoringStatus.validatedRevisions.story,rev);
  const report = {expectedRevision:rev,concernRead:{readerId:'reviewer',
    findings:[{at:'fare',reason:'Does the other rider see the fare?',verdict:'unclear'}]}};
  assert.throws(()=>call('record_concerns',{...report,expectedRevision:'0'.repeat(64)}),/head_moved/);
  assert.throws(()=>call('record_concerns',{...report,concernRead:{...report.concernRead,
    findings:[{...report.concernRead.findings[0],at:'absent'}]}}),/transition_id/);
  assert.equal(status().authoringStatus.validatedRevisions.story,rev);
  call('record_concerns',report);
  assert.equal(call('record_concerns',report).transitionIssues.length,1);
  assert.equal(status().authoringStatus.validatedRevisions.story,null);
  // Without a record the open concern is unresolved. The draft itself is in scope.
  assert.throws(()=>call('complete',{expectedRevision:rev}),e=>/transition_unresolved/.test(e.message) && !/transition_scope/.test(e.message));
  const objection = {knowledge:[],transitions:[{from:'fare',to:'gift',verdict:'missing',reason:'No sign of consent.'}]};
  const blocked = complete(objection);
  assert.equal(blocked.transitionStatus,'needs_revision');
  assert.match(blocked.readFindings,/knowledge_read/);
  assert.equal(blocked.transitionIssues.length,2);
  // A short answer to the same objection keeps the hold, every finding and the concerns whole.
  const held = call('complete',{compact:true,expectedRevision:rev,decisionRead:{...fictionRead(rev),...objection}});
  for (const key of ['transitionStatus','readFindings','transitionIssues','openConcerns','authoringStatus','next'])
    assert.deepEqual(held[key],blocked[key],key);
  assert.throws(()=>call('record_concerns',{...report,compact:true}),/workflow_compact/);
  call('rewind');
  assert.throws(()=>complete(),/transition_unresolved/);
  const resolutions = status().transitionIssues.map((item,i)=>({id:item.id,at:'gift',quote:plan.events[1].text,
    reason:'Her voluntary payment reveals the choice.',verdict:i?'repaired':'intentional'}));
  assert.throws(()=>complete({resolutions}),/transition_resolution/);
  assert.ok(status().transitionIssues.every(i=>!i.resolution));
  writeFileSync(join(dir,'scenario.md'),source+'\n');
  const next = status().transitionPacket.revision;
  assert.throws(()=>complete({},next),/transition_unresolved/);
  assert.throws(()=>complete({resolutions:[resolutions[0],resolutions[0]]},next),/transition_unresolved/);
  const saved = complete({readerId:'new-reader',resolutions},next);
  assert.equal(saved.authoringStatus.validatedRevisions.story,next);
  assert.equal(saved.transitionIssues[0].readerId,'reviewer');
  assert.equal(saved.transitionIssues[0].resolution.readerId,'new-reader');
  assert.equal(saved.transitionIssues[1].resolution.revision,next);
  assert.equal(saved.transitionIssues[1].transition.from,'fare');
  assert.deepEqual(status().transitionIssues,saved.transitionIssues);
  const {authoring:full,...rest} = status(), {authoring:brief,stateFile,...short} = call('status',{compact:true});
  assert.deepEqual(short,rest);
  assert.deepEqual(brief,{...full,storyRead:{readerId:'new-reader',revision:next}});
  assert.deepEqual(JSON.parse(readFileSync(stateFile,'utf8')).authoring,full);
  // A story the diagnosis cannot read still takes the reader's objection.
  const broken = structuredClone(draft);
  broken.beats[0].events[1].knowledge.evidence[0].via = {toString:'seen'};
  writeFileSync(join(dir,'scenario.md'),source.replace(JSON.stringify(draft),JSON.stringify(broken)));
  assert.equal(complete({transitions:[{from:'fare',to:'gift',verdict:'unclear',reason:'Who paid?'}]},
    status().transitionPacket.revision).transitionStatus,'needs_revision');
});

test('a cycle retake proves the approved board by restoring exactly one shot and rechecks its evidence', t => {
  const workspace=mkdtempSync(join(tmpdir(),'sf-cycle-retake-'));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  setupProject(workspace,{},'isekai-minimap');
  const {episode}=manageProject({action:'episode',workspace,topic:'ticket'});
  const dir=join(episode,'storyboard'), plan=synopsisFixture(), [fare,gift]=plan.events;
  const script=join(dir,'scenario.md'), file=join(dir,'scenes.js');
  writeFileSync(join(dir,'synopsis.md'),plan.document);
  writeFileSync(join(dir,'story-stages.json'),JSON.stringify(plan.option.storyStages));
  const pacing={version:2,profile:'fantasy',estimates:{fare:15,gift:15},
    turns:[{at:'gift',level:'cycle',change:'She gives away the coin.',question:'Who rides?',
      stakes:'Missing the last bus',answer:'The child rides.',next:'Who gets home?'}],
    links:[{from:null,at:'fare',because:'She needs a ride.'}]};
  writeFileSync(script,'---\nversion: scenario-v2\ndirection: D1\n---\n```scenario-json\n'+JSON.stringify({
    primaryHookType:'in_medias_res',synopsisRevision:plan.revision,synopsisBeatEvents:['fare','gift'],...plan.fiction,pacing})+'\n```\n');
  const [group]=ticketCutReview(2);
  delete group.cycle;
  Object.assign(group,{sequence:'first',
    comparison:{before:'She can ride.',after:'She has to walk.',axis:'cost',firstChange:{id:'s0002',quote:gift.text},verdict:'keep'},
    understanding:[{before:'gift',quotes:[fare.text],inference:'Only one rider can pay.',verdict:'clear'}]});
  const pause={kind:'action',text:'She looks at the child.'};
  const link={...fictionRead('', 'storyboard').transitions[0],fromQuote:pause.text};
  const status=()=>manageWorkflow({episode,action:'status'}).authoringStatus;
  const complete=authoringStage=>{
    const expectedRevision=authoringStage==='story' ? status().storyRevision : status().boardRevision;
    const pacingRead={observations:[{at:'gift',level:'cycle',engagement:'invested',interest:'Who gets home?',
      quote:gift.text,reading:'She gives up her seat.'}],links:[{from:null,at:'fare',quote:fare.text,cue:fare.text,
      motive:'She needs a ride.',reason:'She has a single fare.',clarity:'clear'}]};
    return manageWorkflow({episode,action:'complete',authoringStage,expectedRevision,decisionRead:{
      ...fictionRead(expectedRevision,authoringStage),pacingRead,...(authoringStage==='storyboard' && {cutReview:[group],transitions:[link]})}});
  };
  complete('story');
  const sequence={id:'first',title:'Catch the bus',actor:'Courier',purpose:'Choose who rides.',phase:'plan',
    question:'Who rides?',stakes:group.stakes,scenes:[1,2],answerEvent:'gift',
    steps:{goal:['fare'],attempt:['fare'],discovery:['fare'],judgment:['gift'],choice:['gift'],consequence:['gift']},
    mustUnderstand:[{before:'gift',fact:'One fare remains.',evidence:['fare']}]};
  const scenes=plan.events.map(({key,text},i)=>({no:i+1,place:'Station',time:'Morning',summary:text,
    render:{mode:'generated_video',purpose:'live_action',reason:'Watch the rider.'},directionDefaults:{cameraMoves:[]},
    pictureBeats:[{key,scenarioEvents:[key],opening:text}],exitTransition:{transition:i?'end':'cut'}}));
  const shots=plan.events.map((event,i)=>({id:'s000'+(i+1),scene:i+1,type:'points',duration:15,summary:event.text,
    shot:{size:'ms',angle:'eye',feel:'Hope',info:event.text,cameraWork:{technique:'camera.static',reason:'Hold the coin.'}},
    moments:[{id:'opening',beatKey:event.key,visible:event.text}],performance:[event],visual:{action:event.text,character:[]}}));
  const board={STORY:{kind:'fiction'},STRUCTURE:{version:'structure-v2',sequences:[sequence],scenes},SCENES:shots};
  const save=()=>writeFileSync(file,Object.entries(board).map(([k,v])=>'window.'+k+'='+JSON.stringify(v)+';').join('\n'));
  const [target,other]=shots;
  target.performance.push(pause);
  target.edit={in:0,out:15};
  save();
  const shotRead={...group.shots[0],readerId:'independent-retake'};
  const review=(params={})=>manageWorkflow({episode,action:'review_shot',expectedRevision:status().boardRevision,shotRead:{...shotRead,...params}});
  const handoff=(ids=[target.id])=>requirePromptHandoff(episode,undefined,ids);
  assert.throws(()=>review(),/cut_review_scope/);
  const staging=t.mock.method(locations,'requireStoryboardPreviz',()=>{});
  complete('storyboard');
  const approved=status().boardRevision;
  const backup='.work/before.js';
  writeFileSync(join(episode,backup),readFileSync(file));
  delete target.edit;
  save();
  assert.throws(()=>handoff(),/cycle_review_required/);
  const local=(shotIds=[target.id])=>manageWorkflow({episode,action:'status',shotIds}).readiness.rows
    .filter(r=>r.stage==='handoff').map(r=>[r.scope,r.kind,r.code]);
  assert.deepEqual(local(),[['shot','review','cycle_review_required']]);
  assert.throws(()=>review({quote:'No such cue.'}),/cut_review_quote/);
  assert.throws(()=>review({loss:group.shots[1].loss}),/cut_review_loss/);
  assert.throws(()=>review({previousBoard:'../outside.js'}),/cut_review_scope/);
  staging.mock.mockImplementationOnce(()=>{throw Error('blender_previz_required');});
  assert.throws(()=>review(),/blender_previz_required/);
  assert.equal(review().shotRead.baseRevision,approved);
  handoff();
  assert.deepEqual(staging.mock.calls.at(-1).arguments.slice(2),[target.scene,target.id]);
  // The exception covers this shot alone. Its neighbour and the pair still wait for the full read.
  assert.deepEqual(local(),[]);
  assert.deepEqual(local([other.id]),[['shot','review','cycle_review_required']]);
  staging.mock.mockImplementationOnce(()=>{throw Error('blender_previz_required');});
  assert.throws(()=>handoff(),/blender_previz_required/);
  assert.throws(()=>requireCycleHandoff(episode,board,()=>new Map([[target.id,1]]),[target.id]),/sequence_underrun/);
  const workflow=join(episode,'.work','production-workflow.json'), recorded=readFileSync(workflow,'utf8');
  for (const [field,error] of [['transitions',/transition_coverage/],['knowledge',/knowledge_/],['pacingRead',/pacing_|cycle_review_required/]]) {
    const invalid=JSON.parse(recorded);
    delete invalid.authoring.storyboardRead[field];
    writeFileSync(workflow,JSON.stringify(invalid));
    assert.throws(()=>handoff(),error);
  }
  writeFileSync(workflow,recorded);
  assert.equal(status().stage,'storyboard');
  for (const ids of [[],[other.id],[target.id,other.id]]) assert.throws(()=>handoff(ids),/cycle_review_required/);
  pause.text='She looks at the coin.';
  save();
  const replacement={...link,fromQuote:pause.text};
  assert.throws(()=>review(),/transition_quote:.*\n.*shotRead.transitions/);
  assert.throws(()=>review({transitions:[{...link,to:'s0003'}]}),/transition_scope/);
  assert.throws(()=>review({transitions:[replacement,replacement]}),/transition_scope/);
  assert.throws(()=>review({transitions:[{...replacement,toQuote:'Missing.'}]}),/transition_quote/);
  assert.deepEqual(review({transitions:[replacement]}).shotRead.transitions,[replacement]);
  handoff();
  const object=()=>review({transitions:[{...replacement,verdict:'unclear',reason:'Why does she pay?'}]});
  const held=object();
  assert.equal(held.transitionStatus,'needs_revision');
  const [{id,at}]=held.openConcerns;
  assert.ok(local().some(([,kind,code])=>kind==='review' && code==='transition_unresolved'));
  assert.deepEqual(object().openConcerns,held.openConcerns);
  assert.throws(()=>handoff(),/cycle_review_required/);
  assert.throws(()=>review({transitions:[replacement]}),/transition_unresolved/);
  const response={id,at,quote:gift.text,reason:'Her only fare buys the child a ride.'};
  assert.throws(()=>review({transitions:[replacement],resolutions:[{...response,verdict:'repaired'}]}),/transition_resolution/);
  review({transitions:[replacement],resolutions:[{...response,verdict:'rebutted'}]});
  handoff();
  pause.text=link.fromQuote;
  save();
  rmSync(join(episode,'.work','approved-shots',approved+'.json'));
  assert.throws(()=>review(),/previousBoard/);
  assert.throws(()=>review({previousBoard:'storyboard/scenes.js'}),/cut_review_scope/);
  review({previousBoard:backup});
  handoff();
  other.summary='An unrelated change.';
  save();
  assert.throws(()=>handoff(),/cycle_review_required/);
  assert.throws(()=>review({previousBoard:backup}),/cut_review_scope/);
  other.summary=gift.text;
  target.duration=1;
  save();
  assert.throws(()=>review({previousBoard:backup}),/sequence_underrun/);
  target.duration=15;
  save();
  writeFileSync(script,readFileSync(script,'utf8')+'\nA new ending.');
  assert.throws(()=>review({previousBoard:backup}),/cut_review_scope|cycle_review_required/);
});
