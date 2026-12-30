import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import locations from '../../skills/storyboard/references/location-assets.js';
import {assetCoverage,requireAssets} from '../dist/asset-coverage.js';
import {manageProject} from '../dist/project.js';
import {manageWorkflow,requirePromptHandoff} from '../dist/production-workflow.js';
import {requireSceneCameraReviews} from '../dist/scene-camera-review.js';
import {explained,shotReadiness} from '../dist/shot-readiness.js';
import {savedPictureGap} from '../dist/shot-image-basis.js';
import {readBoard,shotImageRequest,verifyShotImageInputs} from '../dist/storyboard.js';
import {TOOLS} from '../dist/tools.js';
import {setupProject,synopsisFixture} from './workflow-fixture.mjs';

// Two sequences of one shot each. The second shot was just inserted and has no time yet.
function fixture(t,models) {
  const workspace=mkdtempSync(join(tmpdir(),'sf-readiness-'));
  t.after(()=>rmSync(workspace,{recursive:true,force:true}));
  setupProject(workspace,models);
  const {episode}=manageProject({action:'episode',workspace,topic:'ticket'});
  const dir=join(episode,'storyboard'), file=join(dir,'scenes.js'), plan=synopsisFixture();
  mkdirSync(dir,{recursive:true});
  writeFileSync(join(dir,'synopsis.md'),plan.document);
  writeFileSync(join(dir,'story-stages.json'),JSON.stringify(plan.option.storyStages));
  writeFileSync(join(dir,'scenario.md'),'---\nversion: scenario-v2\ndirection: D1\n---\n```scenario-json\n'+JSON.stringify({
    primaryHookType:'in_medias_res',synopsisRevision:plan.revision,synopsisBeatEvents:['fare','gift'],...plan.fiction})+'\n```\n');
  const steps=key=>Object.fromEntries(['goal','attempt','discovery','judgment','choice','consequence'].map(name=>[name,[key]]));
  const sequences=plan.events.map(({key},i)=>({id:'q'+(i+1),title:'Part '+(i+1),actor:'Courier',purpose:'Choose who rides.',phase:'plan',
    question:'Who rides?',stakes:'One rider will walk.',scenes:[i+1],answerEvent:key,steps:steps(key),mustUnderstand:[]}));
  const scenes=plan.events.map(({key,text},i)=>({no:i+1,place:'Station',time:'Morning',summary:text,
    render:{mode:'generated_video',purpose:'live_action',reason:'Watch the rider.'},directionDefaults:{cameraMoves:[]},
    pictureBeats:[{key,scenarioEvents:[key],opening:text}],exitTransition:{transition:i?'end':'cut'}}));
  const shots=plan.events.map((event,i)=>({id:'s000'+(i+1),scene:i+1,type:'points',...(i ? {} : {duration:15}),summary:event.text,
    shot:{size:'ms',angle:'eye',feel:'Hope',info:event.text,cameraWork:{technique:'camera.static',reason:'Hold the coin.'}},
    moments:[{id:'opening',beatKey:event.key,visible:event.text}],performance:[event],visual:{action:event.text,character:[]}}));
  const board={STORY:{kind:'fiction',shotVideoVersion:2,assetInventoryVersion:1},STRUCTURE:{version:'structure-v2',sequences,scenes},SCENES:shots};
  const save=()=>writeFileSync(file,Object.entries(board).map(([k,v])=>'window.'+k+'='+JSON.stringify(v)+';').join('\n'));
  save();
  const report=args=>manageWorkflow({episode,action:'status',...args}).readiness;
  return {episode,dir,file,board,save,report};
}
const tree=root=>readdirSync(root,{recursive:true}).sort().map(name=>{
  const file=join(root,name);
  return statSync(file).isFile() ? name+':'+createHash('sha256').update(readFileSync(file)).digest('hex') : name;
});
const codes=(rows,match=()=>true)=>new Set(rows.filter(match).map(r=>r.code));
const refusal=run=>{ try { run(); } catch (error) { return error.message; } return ''; };

test('one status names every blocker of a shot, keeps another sequence out of it and writes nothing',t=>{
  const {episode,dir,file,report}=fixture(t), before=tree(episode);
  const local=report({shotIds:['s0001']}), sha256=createHash('sha256').update(readFileSync(file)).digest('hex');
  assert.equal(local.scope,'shots');
  assert.equal(local.boardSha256,sha256);
  assert.equal(local.boardRevision,manageWorkflow({episode,action:'status'}).authoringStatus.boardRevision);
  for (const row of local.rows) {
    assert.ok(row.what && row.next && ['blocker','review','advice','unknown'].includes(row.kind),JSON.stringify(row));
    if (row.scope==='shot') assert.equal(row.shotId,'s0001');
  }
  // Each gate alone stops at its first complaint. The report carries all of them.
  const board=readBoard(dir).win, seen=codes(local.rows);
  for (const gate of [()=>requireAssets(board,dir,['s0001']),()=>locations.requireStoryboardPreviz(board,dir,1,'s0001'),
    ()=>requireSceneCameraReviews(episode,board,[1],undefined,false,'s0001'),()=>requirePromptHandoff(episode,board,['s0001'])]) {
    const code=/^[a-z_]+/.exec(refusal(gate))?.[0];
    assert.ok(code && seen.has(code),code+' missing from '+[...seen]);
  }
  assert.ok(!seen.has('sequence_unknown_time'));
  // The asset row hands over the basis that a reviewer records after looking.
  const [{basis}]=assetCoverage(board,dir,['s0001']).reports;
  const asset=local.rows.find(r=>r.field==='visual.assetReview.basis');
  assert.ok(asset.kind==='blocker' && asset.next.includes(basis));
  assert.equal(board.SCENES[0].visual.assetReview,undefined);
  // A review waits for the repairs before it.
  const camera=local.rows.find(r=>r.code==='camera_review_required');
  assert.equal(camera.kind,'review');
  assert.equal(camera.after,local.rows.find(r=>r.kind==='blocker').code);
  assert.ok(local.rows.some(r=>r.kind==='unknown' && r.stage==='request'));

  const untimed=report({shotIds:['s0002']}).rows.find(r=>r.code==='sequence_unknown_time');
  assert.deepEqual([untimed.shotId,untimed.kind],['s0002','blocker']);
  assert.deepEqual(tree(episode),before);
});

test('storyboard readiness lists what completion would refuse, in repair order, beside the shot checks',t=>{
  const {episode,board,save,report}=fixture(t);
  board.SCENES[0].shot.cameraWork=undefined;
  save();
  const full=report({authoringStage:'storyboard'});
  assert.equal(full.scope,'storyboard');
  assert.ok(codes(full.rows,r=>r.shotId==='s0002').has('sequence_unknown_time'));
  assert.ok(codes(full.rows,r=>r.shotId==='s0001').has('shot_camera_required'));
  assert.ok(codes(full.rows,r=>r.sceneNo===1).has('blender_previz_required'));
  // The story has no approval yet, so its row leads and the board read comes after the repairs.
  assert.equal(full.rows[0].stage,'story');
  const read=full.rows.find(r=>r.kind==='review' && r.stage==='handoff');
  assert.ok(read.after && full.rows.indexOf(read)>full.rows.findIndex(r=>r.code==='sequence_unknown_time'));
  const both=report({authoringStage:'storyboard',shotIds:['s0001']});
  assert.equal(both.scope,'both');
  assert.ok(codes(both.rows,r=>r.shotId==='s0002').has('sequence_unknown_time'));
  assert.ok(codes(both.rows,r=>r.shotId==='s0001').has('asset_coverage_required'));
  const keys=both.rows.map(r=>[r.scope,r.shotId,r.sceneNo,r.code,r.what].join('|'));
  assert.equal(new Set(keys).size,keys.length);
  assert.ok(!('readiness' in manageWorkflow({episode,action:'status'})));
  assert.ok(!('readiness' in manageWorkflow({episode,action:'status',authoringStage:'story'})));
});

test('storyboard readiness compares the performance only where completion still would, without asking for a read',t=>{
  const {episode,dir,report}=fixture(t), file=join(dir,'scenario.md');
  // An unmarked line of fiction passes as an archive and stops a new handoff.
  writeFileSync(file,readFileSync(file,'utf8').replace(/```scenario-json\n(.*)\n```/,(_,json)=>{
    const data=JSON.parse(json), [{witnesses,...fare}]=data.beats[0].events;
    data.beats[0].events=[fare,{key:'gift',kind:'dialogue',character:'courier',text:'Take my coin.',basis:'invented'}];
    return '```scenario-json\n'+JSON.stringify(data)+'\n```';
  }));
  mkdirSync(join(episode,'.work'),{recursive:true});
  const state=authoring=>writeFileSync(join(episode,'.work','production-workflow.json'),JSON.stringify({version:2,completed:[],authoring}));
  const performance=()=>codes(report({authoringStage:'storyboard'}).rows,r=>r.stage==='performance');
  state({});
  const pending=performance();
  assert.ok(pending.has('knowledge_required') && ![...pending].some(code=>code.endsWith('_read')),[...pending].join());
  const {storyRevision:story,boardRevision:storyboard}=manageWorkflow({episode,action:'status'}).authoringStatus;
  state({story,storyboard});
  assert.deepEqual([...performance()].filter(code=>/^(knowledge|pacing|synopsis)_/.test(code)),[]);
});

test('a finished picture that lost its pin and an unusable request are named before anyone calls the tool',t=>{
  const {episode,dir,board,save,report}=fixture(t), [card]=board.SCENES;
  writeFileSync(join(dir,'finished.png'),'finished');
  Object.assign(card,{referenceImage:'finished.png'});
  card.visual.stagingPreview={fingerprint:'now',start:{path:'guide.png',sha256:'g'}};
  save();
  const row=report({shotIds:['s0001']}).rows.find(r=>r.code==='staged_picture_required');
  assert.deepEqual([row.kind,row.stage,row.shotId],['advice','pictures','s0001']);
  assert.ok(row.what.includes('finished.png'));

  const {properties}=TOOLS.find(tool=>tool.name==='production_workflow').inputSchema;
  assert.equal(properties.shotIds.type,'array');
  for (const args of [{shotIds:[]},{shotIds:['s0001','s0001']},{shotIds:['s9999']},{shotIds:['s0001'],stage:'video'},
    {shotIds:['s0001'],authoringStage:'story'}]) assert.throws(()=>report(args),undefined,JSON.stringify(args));
  assert.throws(()=>manageWorkflow({episode,action:'complete',authoringStage:'storyboard',shotIds:['s0001']}),/readiness_scope/);
  assert.equal(existsSync(join(episode,'.work/production-workflow.json')),false);
});

test('a board names files and shots as data: no file outside its folder is read and no ID runs as a pattern',t=>{
  const {dir,board,save,report}=fixture(t);
  const outside=join(dir,'..','secret.png');
  writeFileSync(outside,'private');
  symlinkSync(outside,join(dir,'link.png'));
  mkdirSync(join(dir,'folder.png'));
  for (const file of ['../secret.png',outside,'link.png','folder.png'])
    assert.equal(savedPictureGap(board,board.SCENES[0],'start',file,dir),'the file is missing or outside the storyboard folder',file);
  // As a pattern this ID would match any finding, or never return from one.
  delete board.SCENES[1].shot.size;
  board.SCENES.unshift({...structuredClone(board.SCENES[0]),id:'(\\w+\\s?)+'});
  save();
  const framing=report({authoringStage:'storyboard'}).rows.find(r=>r.what==='shot s0002 needs its framing or graphic direction');
  assert.equal(framing?.shotId,'s0002');
});

test('early wording is advice once a draft exists and a blocker for new work on Flow',t=>{
  const {episode,dir,board,save}=fixture(t,{video:{engine:'host',host:'google-flow',model:'google-flow'}}), [card]=board.SCENES;
  const row=()=>shotReadiness(episode,readBoard(dir).win,'s0001').find(r=>r.stage==='wording');
  assert.equal(row(),undefined);
  card.moments[0].visible+=' Cut to a close-up of the coin.';
  save();
  assert.deepEqual([row().kind,row().code],['blocker','shot_setup_change']);
  card.videoDirection={prompt:'The courier waits at the counter.'};
  save();
  assert.equal(row().kind,'advice');
  delete card.videoDirection;
  board.PRODUCTION={videoModel:{engine:'veo',model:'veo-3.1-generate-001'}};
  save();
  assert.equal(row().kind,'advice');
});

test('a refused picture request keeps its own code first and adds what else that shot still needs',t=>{
  const {episode,dir,board,save}=fixture(t);
  const check=(error,first)=>{
    assert.match(error,new RegExp('^'+first));
    const [,rest]=error.split('\nAlso open on s0001:\n');
    for (const code of ['asset_coverage_required','camera_review_required']) assert.ok(rest?.includes(code),rest);
    assert.ok(!rest.includes(first) && !rest.includes('sequence_unknown_time'));
  };
  const request={path:dir,id:'s0001',frame:'start',prompt:'The courier waits at the counter.'};
  check(refusal(()=>shotImageRequest(request)),'sequence_underrun');
  check(refusal(()=>verifyShotImageInputs(dir,'s0001',{sourceBasis:'an older plan',inputs:[],inputHashes:{},props:[],refs:[],requestId:'r1',args:{}})),'shot_image_request_stale');
  // A picture never waits for the acting of a line. Only the video does.
  const spoken=structuredClone(board);
  spoken.SCENES[0].narration=[{id:'l1',speaker:'courier',tts:'One coin.'}];
  assert.ok(codes(shotReadiness(episode,spoken,'s0001')).has('shot_acting_required'));
  const added=refusal(()=>explained(dir,()=>spoken,'s0001',()=>{ throw Error('image_size: too small'); }));
  assert.ok(added.includes('asset_coverage_required') && !added.includes('shot_acting_required'),added);
  // A shot that the board does not hold has nothing to add.
  assert.doesNotMatch(refusal(()=>shotImageRequest({...request,id:'s0404'})),/Also open/);
  board.SCENES[1].id='s0001';
  save();
  assert.doesNotMatch(refusal(()=>shotImageRequest(request)),/Also open/);
});
