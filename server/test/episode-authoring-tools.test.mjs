import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROUTES } from '../dist/handlers.js';
import { TOOLS } from '../dist/tools.js';
import { setupProject, synopsisFixture, storyStages, fictionRead, ticketCutReview } from './workflow-fixture.mjs';
import { manageProject } from '../dist/project.js';
import { readBoard } from '../dist/storyboard.js';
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
  const first = await write({detail,expectedSynopsisSha256:saved.synopsis.sha256});
  assert.equal((await read()).detail.content,detail.content);
  assert.equal(first.boardSha256,null);
  assert.equal(first.storyStagesSha256,expectedStoryStagesSha256);
  assert.equal(first.synopsisSha256,saved.synopsis.sha256);
  assert.equal(first.detailSha256,(await read()).detail.sha256);
  const revise = (edits,extra={}) => write({detail:{expectedSha256:first.detailSha256,edits},expectedSynopsisSha256:first.synopsisSha256,...extra});
  const edits = [{find:'A key',replace:'$& key'}, {find:'mail slot',replace:'gap aaa'}];
  const preview = await revise(edits,{dryRun:true});
  assert.equal(preview.written,false);
  assert.equal(preview.detailSha256,first.detailSha256);
  const next = await revise(edits);
  assert.equal(next.detailSha256,preview.files[0].afterSha256);
  assert.match((await read()).detail.content,/\$& key falls through the gap aaa/);
  await assert.rejects(revise(edits),/head_moved/);
  for (const terms of [['aa'],['key falls','falls through'],['gap','falls'],['absent'],['key','changed']]) {
    const detail = {expectedSha256:next.detailSha256,edits:terms.map(find=>({find,replace:'changed'}))};
    await assert.rejects(revise([],{detail}),/story_edit_conflict/);
  }
  await assert.rejects(revise([],{detail:{...detail,edits,expectedSha256:next.detailSha256}}));
  const synopsisEdit = {expectedSha256:first.synopsisSha256,edits:[{find:'courier',replace:'messenger'}]};
  assert.equal((await write({synopsis:synopsisEdit})).synopsisSha256,(await read()).synopsis.sha256);
  assert.equal((await read()).detail.sha256,next.detailSha256);
  writeFileSync(join(dir,'scenes.js'),'window.SCENES = [];');
  await assert.rejects(write({synopsis}), /head_moved/);
  await assert.rejects(call('story_read',{episode:workspace}), /episode/);
  await assert.rejects(call('story_read',{episode,previous:'../other'}), /episode folder/);
  rmSync(join(dir,'scenario.md'));
  symlinkSync(join(dir,'synopsis.md'),join(dir,'scenario.md'));
  await assert.rejects(read(), /regular file/);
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

  // A batch asks each shot for its approval. The scene reading of an edited board still covers the shots nobody touched.
  const camera = args => call('scene_camera_review',{episode,sceneNo:1,...args});
  const read = async (ids,shotId) => camera({action:'record',shotId,expectedRevision:(await camera({action:'prepare',shotId})).revision,
    review:{reviewer:'Independent reader',independent:true,verdict:'ready',assessments:ids.map(id=>({shotIds:[id],observation:'The key is lit in '+id+'.',alternative:'One wide hold for '+id+'.',reason:'The courier must be seen in '+id+'.'}))}});
  await read(['s0001','s0002']);
  const file = join(dir,'scenes.js');
  writeFileSync(file,readFileSync(file,'utf8').replace('The courier catches it.','The courier catches it late.'));
  const batch = async words => {
    const {sha256,boardRevision} = await call('prompt_read',{episode});
    return call('prompt_write',{episode,expectedSha256:sha256,expectedBoardRevision:boardRevision,videoPrompts:[
      {sceneNo:1,part:'s0001',prompt:'Hold the camera fixed for this setup. The key drops '+words+'.'},{sceneNo:1,part:'s0002',prompt:'The courier catches the key '+words+'.'}]});
  };
  const [status] = (await camera({action:'status'})).scenes;
  assert.deepEqual([status.status,status.recheckShotIds],['stale',['s0002']]);
  assert.deepEqual((await call('prompt_read',{episode})).cameraReviews[0].recheckShotIds,['s0002']);
  await assert.rejects(batch('late'),/camera_review_required/);
  await read(['s0002'],'s0002');
  assert.equal((await batch('late')).written,true);
});

test('prompt_read narrows every section to the named scenes and keeps their numbers', async t => {
  const {episode, dir} = fixture(t);
  const cards = [1,2,2].map((scene,i) => ({id:'s000'+(i+1),scene,summary:'The key moves.',shot:{size:i===2?'cu':'ms',angle:'eye',feel:'Quiet tension.',info:'The key sits on the desk.',...(i===2 && {light:'Neon backlight rim from camera-right, face in shadow with one small eye catchlight.'}),cameraWork:{technique:'camera.static',reason:'The desk waits.'}},
    visual:{imagePromptDrafts:{start:'A key on desk '+i}},...(i===2 && {narration:[{id:'l1',speaker:'mina',delivery:'voiceover',tts:'Got it.'}]})}));
  const scenes = [1,2].map(no => ({no,place:'Office',summary:'A letter arrives.',videoDirection:{sound:'Rain.',openingPositions:[]}}));
  writeFileSync(join(dir,'scenes.js'),Object.entries({STORY:{shotVideoVersion:1},SCENES:cards,STRUCTURE:{sequences:[{id:'q1',scenes:[1,2]}],scenes}})
    .map(([k,v])=>'window.'+k+' = '+JSON.stringify(v)+';').join('\n'));
  const whole = await call('prompt_read',{episode}), one = await call('prompt_read',{episode,sceneNos:[2]});
  assert.equal(whole.sceneNos,undefined);
  for (const key of ['cameraReviews','sceneCameraRanges','videoCameraPlans','videoPrompts'])
    assert.deepEqual(one[key],whole[key].filter(row => row.sceneNo === 2),key);
  assert.deepEqual(one.shotDirections,whole.shotDirections.filter(row => row.scene === 2));
  assert.deepEqual(one.shotDirections.map(row => [row.id,row.size,row.resolvedLighting]),
    [['s0002','ms',undefined],['s0003','cu','Neon backlight rim from camera-right, face in shadow with one small eye catchlight.']]);
  assert.ok(whole.videoPrompts.length > one.videoPrompts.length && one.videoPrompts[1].turns[0].cueIssue);
  assert.deepEqual(one.imagePromptDrafts.map(row => row.id),['s0002','s0003']);
  await assert.rejects(call('prompt_read',{episode,sceneNos:[7]}),/Unknown scene 7/);
  for (const sceneNos of [[],[2,2]]) await assert.rejects(call('prompt_read',{episode,sceneNos}),/sceneNos/);
});

test('prompt_read shows an acted turn with the cue its speaker line must sit under', async t => {
  const {episode, dir} = fixture(t);
  const cards = [{id:'s0001',scene:1,summary:'The courier answers.',shot:{cameraWork:{technique:'camera.static',reason:'The desk waits.'}},
    narration:[{id:'l1',speaker:'mina',delivery:'voiceover',tts:'Got it.',acting:{direction:'Dry, almost a whisper.'}},
      {id:'l2',speaker:'mina',delivery:'voiceover',tts:'확인.',acting:{direction:'Almost inaudible.',vocal:'낮게'}}]}];
  const boards = {STORY:{shotVideoVersion:1}, SCENES:cards,
    STRUCTURE:{sequences:[{id:'q1',scenes:[1]}],scenes:[{no:1,place:'Office',summary:'A letter arrives.',videoDirection:{sound:'Rain.',openingPositions:[]}}]}};
  writeFileSync(join(dir,'scenes.js'),Object.entries(boards).map(([k,v])=>'window.'+k+' = '+JSON.stringify(v)+';').join('\n'));
  const {videoPrompts:[shot]} = await call('prompt_read',{episode});
  // A cue in the story language is kept apart: a speaker line cannot carry it and Flow adds it itself.
  assert.deepEqual(shot.turns.map(turn => [turn.id,turn.words,turn.cue,!!turn.localCue,turn.cueIssue]),
    [['l1','Got it.','Dry, almost a whisper.',false,undefined],['l2','확인.',undefined,true,undefined]]);
  // A board with no acting at all used to hide every turn from the author.
  rmSync(join(episode,'.work/model-settings.json'));
  for (const line of cards[0].narration) delete line.acting;
  writeFileSync(join(dir,'scenes.js'),Object.entries(boards).map(([k,v])=>'window.'+k+' = '+JSON.stringify(v)+';').join('\n'));
  const read = await call('prompt_read',{episode});
  assert.deepEqual(read.videoPrompts[0].turns.map(t=>t.cueIssue.split(':')[0]),['shot_acting_required','shot_acting_required']);
  await assert.rejects(call('prompt_write',{episode,expectedSha256:read.sha256,expectedBoardRevision:read.boardRevision,
    videoPrompts:[{sceneNo:1,part:'s0001',prompt:'Mina whispers "Got it." then "확인."'}]}),/shot_acting_required.*s0001.*l1.*mina.*l2/);
  assert.equal(readBoard(dir).sha256,read.sha256);
});

test('camera status checks multiple scenes without changing decisions and exposes shot exceptions', async t => {
  const {episode,dir}=fixture(t);
  const boards={STORY:{shotVideoVersion:1},SCENES:[1,2].map(scene=>({
      scene,id:'s000'+scene,summary:'The key turns.',shot:{cameraWork:{technique:'camera.static',reason:'Keep the key in view.'}}})),
    STRUCTURE:{scenes:[{no:1},{no:2}]}};
  writeFileSync(join(dir,'scenes.js'),Object.entries(boards).map(([k,v])=>'window.'+k+' = '+JSON.stringify(v)+';').join('\n'));
  const invoke=args=>call('scene_camera_review',{episode,action:'status',...args});
  const {scenes}=await invoke({});
  assert.deepEqual(scenes.map(s=>[s.sceneNo,s.status]),[[1,'missing'],[2,'missing']]);
  assert.equal(scenes[1].revision,(await invoke({action:'prepare',sceneNo:2})).revision);
  assert.ok(!scenes[0].shots && !scenes[0].evidenceFiles);
  const scope={sceneNo:1,shotId:'s0001'};
  const {revision}=await invoke({...scope,action:'prepare'});
  await invoke({...scope,action:'record',expectedRevision:revision,review:{
    reviewer:'Director',independent:true,verdict:'needs_changes',assessments:[{shotIds:[scope.shotId],
      observation:'Her wrist covers the key.',alternative:'Tilt down to the lock.',reason:'The key must be readable.'}]}});
  const selected=await invoke({sceneNos:[2,1,2]});
  assert.deepEqual(selected.scenes.map(s=>s.sceneNo),[2,1]);
  assert.deepEqual(selected.scenes[1].shotOverrides,[{shotId:scope.shotId,status:'needs_changes',revision,blockedBy:[]}]);
  assert.equal((await invoke(scope)).scenes[0].status,'needs_changes');
  assert.equal(selected.scenes[1].status,'missing');
  await assert.rejects(invoke({sceneNo:2,shotId:scope.shotId}),/camera_review_scope/);
  await assert.rejects(invoke({sceneNos:[1],action:'prepare'}));
  await assert.rejects(invoke({expectedRevision:revision}));
});

test('a camera batch keeps each scope independent, stops once the board moves and shortens rows only on request', async t => {
  const {episode,dir,workspace}=fixture(t);
  const file=join(dir,'scenes.js');
  writeFileSync(join(dir,'key.png'),'one picture');
  const boards={STORY:{shotVideoVersion:1},SCENES:[1,2,2].map((scene,i)=>({scene,id:'s000'+(i+1),summary:'The key turns.',
    referenceImage:'key.png',visual:{props:['brass-key'],guideFrames:[{triggers:['opening'],picture:'The key in the lock.',path:'key.png'}]},
    shot:{cameraWork:{technique:'camera.static',reason:'Keep the key in view.'}}})),
    STRUCTURE:{sequences:[{id:'q1',title:'The door',scenes:[1]},{id:'q2',title:'The hall',scenes:[2]}],scenes:[{no:1},{no:2}]}};
  writeFileSync(file,Object.entries(boards).map(([k,v])=>'window.'+k+' = '+JSON.stringify(v)+';').join('\n'));
  const receipt=name=>join(episode,'.work/scene-camera-reviews',name+'.json');
  const invoke=async args=>{
    const {content,isError}=await ROUTES.scene_camera_review({episode,...args});
    return {isError,...JSON.parse(content[0].text)};
  };
  const review=(...shotIds)=>({reviewer:'Reader',independent:true,verdict:'ready',assessments:[{shotIds,
    observation:'The teeth of the key stay lit.',alternative:'Move closer to the lock.',reason:'The hand must stay visible.'}]});
  const old='0'.repeat(64), row={sceneNo:1,expectedRevision:old,review:review('s0001')};
  for (const refused of [
    {action:'prepare',sceneNo:1,items:[{sceneNo:2}]}, {action:'status',items:[{sceneNo:1}]}, {action:'status',compact:true},
    {action:'prepare',items:[]}, {action:'prepare',items:[row]}, {action:'prepare',items:[{sceneNo:1,note:'x'}]},
    {action:'record',items:[row,{sceneNo:2}]}, {action:'record',items:[row,row]},
    {action:'record',items:[{...row,sceneNo:2},{...row,sceneNo:2,shotId:'s0002'}]},
  ]) await assert.rejects(ROUTES.scene_camera_review({episode,...refused}),JSON.stringify(refused));
  assert.ok(!existsSync(join(episode,'.work/scene-camera-reviews')));

  const prepared=await invoke({action:'prepare',items:[{sceneNo:1},{sceneNo:9},{sceneNo:2,shotId:'s0003'}]});
  assert.equal(prepared.isError,true);
  assert.deepEqual(prepared.results.map(({index,target,ok,error})=>[index,target,ok,error?.code]),
    [[0,{sceneNo:1},true,undefined],[1,{sceneNo:9},false,'camera_review_scene_missing'],[2,{sceneNo:2,shotId:'s0003'},true,undefined]]);
  const [{value:first},,{value:third}]=prepared.results;
  assert.deepEqual(first,await call('scene_camera_review',{episode,action:'prepare',sceneNo:1}));
  assert.deepEqual([first.shots[0].props,first.sequenceContext.map(q=>q.id)],[['brass-key'],['q1']]);

  // An out-of-date second row fails alone and leaves the first receipt in place.
  const rows=[{...row,expectedRevision:first.revision},{sceneNo:2,shotId:'s0003',expectedRevision:old,review:review('s0003')}];
  const mixed=await invoke({action:'record',compact:true,items:rows});
  assert.equal(mixed.isError,true);
  const {reviewedAt,...saved}=mixed.results[0].value;
  assert.deepEqual(saved,{sceneNo:1,reviewer:'Reader',verdict:'ready',revision:first.revision,receipt:receipt('1'),approvedShotIds:['s0001']});
  assert.deepEqual(JSON.parse(readFileSync(receipt('1'),'utf8')).assessments,rows[0].review.assessments);
  assert.equal(mixed.results[1].error.code,'camera_review_stale');
  assert.ok(!existsSync(receipt('2-s0003')));
  rows[1].expectedRevision=third.revision;
  const retried=await invoke({action:'record',items:[rows[1]]});
  assert.equal(retried.isError,false);
  // The file keeps the narrower hash that every installed build compares against a rejected scope.
  const stored=JSON.parse(readFileSync(receipt('2-s0003'),'utf8'));
  assert.notEqual(stored.revision,third.revision);
  assert.deepEqual(retried.results[0].value,{...stored,revision:third.revision});

  // The short packet carries the same evidence and points to the earlier review instead of repeating it.
  const full=await call('scene_camera_review',{episode,action:'prepare',sceneNo:1});
  const short=await call('scene_camera_review',{episode,action:'prepare',sceneNo:1,compact:true});
  const {lastReview,pictures,shots,...same}=full, {priorReviews,media,shots:shortShots,...rest}=short;
  assert.deepEqual(rest,same);
  assert.deepEqual(priorReviews,[{reviewedAt,receipt:receipt('1')}]);
  assert.ok(!JSON.stringify(short).includes(lastReview.assessments[0].observation));
  assert.deepEqual(Object.fromEntries(media.flatMap(({path,sha256,slots})=>slots.map(slot=>[slot,{path,sha256}]))),pictures);
  assert.equal(media.length,1);
  assert.deepEqual(shortShots.map(s=>({...s,imageMarks:s.imageMarks.map(mark=>({...mark,picture:s.guideFrames[mark.guideFrame-1].picture}))})),shots);

  // Another writer saves the board while the first row is being recorded.
  const bin=join(workspace,'bin'), python=execFileSync('/usr/bin/which',['python3'],{encoding:'utf8'}).trim(), path=process.env.PATH;
  mkdirSync(bin);
  writeFileSync(join(bin,'python3'),'#!/bin/sh\necho >> "'+file+'"\nexec "'+python+'" "$@"\n',{mode:0o755});
  const before=readFileSync(receipt('1'),'utf8');
  process.env.PATH=bin+':'+path;
  t.after(()=>{process.env.PATH=path;});
  const raced=await invoke({action:'record',items:[rows[0],{sceneNo:2,shotId:'s0002',expectedRevision:old,review:review('s0002')}]});
  assert.deepEqual(raced.results.map(r=>[r.ok,r.error.code]),[[false,'head_moved'],[false,'not_attempted']]);
  assert.equal(raced.results[0].error.message,'head_moved: reread scenes.js');
  assert.equal(readFileSync(receipt('1'),'utf8'),before);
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
  assert.equal(receipt.boardSha256,next.sha256);
  assert.equal(receipt.boardRevision,next.boardRevision);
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
  const script = 'import {ROUTES} from ' + JSON.stringify(module) + '; console.log((await ROUTES.prompt_write(JSON.parse(process.argv[1]))).content[0].text);';
  const race = await Promise.allSettled(['First writer.', 'Second writer.'].map(prompt => promisify(execFile)(process.execPath,
    ['--input-type=module','-e',script,JSON.stringify({episode,expectedSha256:next.sha256,expectedBoardRevision:next.boardRevision,
      videoPrompts:[{sceneNo:1,part:'A',prompt}]})])));
  assert.equal(race.filter(result => result.status === 'fulfilled').length,1);
  assert.match(race.find(result => result.status === 'rejected').reason.stderr,/head_moved/);
  const winner=JSON.parse(race.find(result=>result.status==='fulfilled').value.stdout);
  assert.equal(winner.boardSha256,readBoard(dir).sha256);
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
  const savedStory = await call('story_read',{episode});
  assert.equal(savedStory.synopsisPresentation,plan.presentation);
  // The detailed story cites this revision, so a writer who did not save the synopsis reads it here.
  assert.equal(savedStory.synopsisRevision,plan.revision);
  const workflow = args => call('production_workflow',{episode,...args});
  const status = async () => (await workflow({action:'status'})).authoringStatus;
  const [review]=ticketCutReview(2);
  delete review.cycle;
  const cutReview=[{...review,sequence:'q1',
    comparison:{before:'Both need the bus.',after:'Only the child rides.',axis:'choice',
      firstChange:{id:'s0002',quote:plan.events[1].text},verdict:'keep'},
    understanding:[{before:'gift',quotes:[plan.events[0].text],inference:'The single fare cannot cover both riders.',verdict:'clear'}]}];
  const complete = (authoringStage,expectedRevision) => workflow({action:'complete',authoringStage,expectedRevision,decisionRead:{
    ...fictionRead(expectedRevision,authoringStage),...(authoringStage==='storyboard' && {cutReview})}});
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
test('glossary_read preserves legacy {} output and supports opt-in pattern queries',async ()=>{
  const legacy=await call('glossary_read',{});
  assert.deepEqual(Object.keys(legacy),['styles','techniques','guides','story','sound','composition']);
  const index=await call('glossary_read',{section:'patterns'});
  assert.equal(index.topics.length,10);
  const filtered=await call('glossary_read',{section:'patterns',topic:'deadpan_comedy',format:'9:16',limit:2});
  assert.equal(filtered.topic,'deadpan_comedy');
  assert.equal(filtered.format,'9:16');
  assert.ok(filtered.patterns.length>=1 && filtered.patterns.length<=2);
  assert.equal(typeof filtered.patterns[0].formatNote,'string');
  assert.equal('formatNotes' in filtered.patterns[0],false);
  await assert.rejects(()=>call('glossary_read',{topic:'deadpan_comedy'}),/section/);
  await assert.rejects(()=>call('glossary_read',{section:'patterns',topic:'unknown_topic'}),/Invalid enum value|invalid/i);
});

import {dialogueBoard,dialogueScript} from './workflow-fixture.mjs';

test('compact camera batches preserve the one dialogue question in the requested scope',async t=>{
  const {dir,episode}=fixture(t), board=dialogueBoard([['A'],['B']]);
  const first=board.SCENES[0];
  first.visual.character=['A','B'];
  first.moments[0].visible='Her smile fades.';
  writeFileSync(join(dir,'scenes.js'),dialogueScript(board));
  const prepare=compact=>call('scene_camera_review',{episode,action:'prepare',compact,
    items:board.SCENES.map(c=>({sceneNo:1,shotId:c.id}))});
  const full=await prepare(false),short=await prepare(true);
  for (const batch of [full,short]) {
    const [first,other]=batch.results.map(r=>r.value);
    assert.equal(first.advice.filter(a=>a.startsWith('dialogue_focus_review:')).length,1);
    assert.ok(!other.advice?.some(a=>a.startsWith('dialogue_focus_review:')));
    assert.ok(!first.unresolvedConflicts?.some(c=>c.code==='dialogue_focus_review'));
  }
  assert.equal(full.results[0].value.revision,short.results[0].value.revision);
});
