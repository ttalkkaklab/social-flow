import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

// Run with node --import ./server/test/isolate.mjs to isolate project settings.
const source = fileURLToPath(new URL('../../../', import.meta.url));
const require = createRequire(join(source, 'server/package.json'));
const {Client} = require('@modelcontextprotocol/sdk/client/index.js');
const {StdioClientTransport} = require('@modelcontextprotocol/sdk/client/stdio.js');
const root = resolve(process.argv[2] || source);
const bundle = join(root, 'server/dist/bundle.js');
const workspace = mkdtempSync(join(tmpdir(), 'director-route-'));
const client = new Client({name:'director-readback',version:'1'});
try {
  await client.connect(new StdioClientTransport({command:process.execPath,args:[bundle]}));
  const discovery = (await client.listTools()).tools;
  const sceneTool = discovery.find(tool => tool.name === 'storyboard_scene');
  const sceneFields = sceneTool.inputSchema.properties.scenes.items.properties;
  const sceneRender = sceneFields.render;
  const heldCamera = sceneFields.directionDefaults?.properties?.cameraMoves ? {directionDefaults:{cameraMoves:[]}} : {};
  assert.ok(sceneRender.properties.mode.enum.includes('generated_video'));
  assert.ok(sceneRender.properties.purpose.enum.includes('motion_explanation'));
  assert.ok(discovery.find(t => t.name === 'shot_icons').inputSchema.properties.shots.items.properties.motionGraphic);
  for (const path of ['agents/episode-director.md','skills/storyboard/SKILL.md'])
    assert.match(readFileSync(join(root,path),'utf8'),/sceneRenderFindings/);
  const call = async (name, args, failure) => {
    const result = await client.callTool({name,arguments:args});
    const text = result.content[0].text;
    if (failure) {
      assert.ok(result.isError,text);
      assert.match(text,failure);
      return;
    }
    assert.ok(!result.isError,text);
    try { return JSON.parse(text); } catch { return text; }
  };
  await call('project_manage',{action:'select',workspace,request:'Use the temporary verification project.'});
  await call('project_manage',{action:'init',workspace,request:'Use these test settings.',
    profileMarkdown:'---\nname: Dispatch\nslug: c\n---\n# Dispatch\n',settings:{
      project:{name:'Dispatch',channel:'c'},videoType:{id:'drama'},style:{preset:'webtoon'},
      models:{image:{engine:'host',host:'codex',model:'host-managed'},video:{engine:'seedance',model:'dreamina-seedance-2-0-260128',resolution:'720p'},speech:{engine:'none'},music:{engine:'none'}},
      production:{mode:'video_50',renderRatioVersion:1,format:'shorts-9x16',episodeBudgetUsd:5},
      sns:Object.fromEntries(['threads','instagram','facebook','youtube'].map(p=>[p,{enabled:false,status:'disabled'}])),
    }});
  const {episode} = await call('project_manage',{action:'episode',workspace,topic:'parcel'});
  const path = join(episode,'storyboard');
  const identity = join(workspace,'data/c/assets/characters/narrator');
  mkdirSync(identity,{recursive:true});
  writeFileSync(join(identity,'identity.md'),'# Narrator');
  writeFileSync(join(path,'cast.json'),JSON.stringify({characters:[{id:'narrator',voiceOnly:true,source:'../../../assets/characters/narrator/identity.md'}]}));
  const actions = ['A package falls from a delivery cart.','A diagram traces the missed transfer.'];
  const words = 'The parcel missed the transfer.';
  const scenario = {primaryHookType:'in_medias_res',cast:[{id:'narrator',name:'Narrator',role:'Traces the parcel.'}],
    beats:[{item:'Dispatch',events:[...actions.map(text=>({kind:'action',text,basis:'invented'})),
      {kind:'narration',character:'narrator',delivery:'voiceover',text:words,basis:'invented'}]}]};
  await call('story_write',{episode,expectedStoryboardSha256:null,synopsis:{content:actions.join(' '),expectedSha256:null},
    detail:{content:'---\nversion: scenario-v2\ndirection: D1\n---\n```scenario-json\n'+JSON.stringify(scenario)+'\n```\n',expectedSha256:null}});
  const status = async () => (await call('production_workflow',{episode,action:'status'})).authoringStatus;
  const complete = async (stage,failure) => call('production_workflow',{episode,action:'complete',authoringStage:stage,
    expectedRevision:(await status())[stage === 'story' ? 'storyRevision' : 'boardRevision']},failure);
  await complete('story');
  await call('storyboard_sequence',{path,primaryHookType:'in_medias_res',sequences:[{id:'dispatch',title:'The missing parcel',purpose:'Explain the loss.'}]});
  const routes = [{mode:'generated_video',purpose:'live_action',reason:'Watch the parcel fall before the cart turns.'},
    {mode:'motion_html',purpose:'motion_explanation',reason:'Trace the failed transfer on a route diagram.'}];
  await call('storyboard_scene',{path,scenes:actions.map((summary,i)=>({no:i+1,sequence:'dispatch',place:i?'Route diagram':'Platform',
    time:'Day',summary,event:summary,speakers:['narrator'],...heldCamera,render:routes[i],exitTransition:{transition:i?'end':'cut'}}))});
  await call('storyboard_shot',{path,shots:actions.map((summary,i)=>({scene:i+1,place:i?'Route diagram':'Platform',duration:4,summary}))});
  await call('shot_characters',{path,shots:['s0001','s0002'].map(id=>({id,characters:[]}))});
  await call('shot_icons',{path,shots:[{id:'s0001',size:'cu',angle:'eye'}]});
  await complete('storyboard',/s0002.*motionGraphic/);
  const read = () => call('storyboard_read',{path,level:'scenes',includeTechniques:false});
  const hash = (await read()).sha256;
  await call('shot_icons',{path,shots:[{id:'s0002',render:routes[0]}]},/scene_render_conflict/);
  assert.equal((await read()).sha256,hash);
  await call('shot_icons',{path,shots:[{id:'s0002',motionGraphic:{version:1,type:'process',evidence:'metaphor',style:{},
    intent:'Locate the missed transfer.',beats:[{at:0,action:'A dot leaves the loading bay.'},{at:0.7,action:'The dot stops at the empty transfer bay.'}]}}]});
  const line = {speaker:'narrator',tts:words,delivery:'voiceover'};
  await call('shot_dialogue',{path,shots:[{id:'s0002',lines:[line]}]});
  await complete('storyboard',/scene 2 shot s0002.*native soundtrack/);
  const full = await call('storyboard_read',{path,level:'full',includeTechniques:false});
  const original = full.sequences[0].scenes[1].shots[0].raw;
  const recorded = {...original,visual:{...original.visual,source:'recording',picture:'recording',
    clip:'footage/s2-transfer.mp4',shot:'The dispatch screen.',action:'A cursor follows the parcel.'}};
  const replaceShot = shot => call('storyboard_apply',{path,draft:true,shotsById:[{id:original.id,shot}]});
  await replaceShot(recorded);
  await complete('storyboard',/scene 2 shot s0002.*native soundtrack/);
  await replaceShot(original);
  await call('shot_dialogue',{path,shots:[{id:'s0001',lines:[line]},{id:'s0002',lines:[]}]});
  await call('storyboard_scene',{path,scenes:[{no:2,sequence:'dispatch',place:'Route diagram',time:'Day',
    summary:actions[1],event:actions[1],speakers:[],exitTransition:{transition:'end'}}]});
  const board = await read();
  assert.deepEqual(board.sceneRenderFindings,[]);
  assert.deepEqual(board.sequences[0].scenes.map(sc=>sc.render),routes);
  assert.equal(board.runtime.loadedModuleSha256,createHash('sha256').update(readFileSync(bundle)).digest('hex'));
  await complete('storyboard');
  assert.equal((await status()).nextRole,'implementer');
  assert.deepEqual((await call('prompt_read',{episode})).videoPrompts.map(target=>target.sceneNo),[1]);
  const archival = {type:'points',scene:1,place:'Platform',summary:'Existing footage of the dispatch scanner.',
    narration:[],visual:{source:'recording',picture:'recording',clip:'footage/dispatch.mp4',shot:'The scanner.',action:'A hand scans the label.'}};
  await call('storyboard_apply',{path,draft:true,insertShots:[{afterId:'s0001',shots:[archival]}]});
  await call('shot_characters',{path,shots:[{id:'s0003',characters:[]}]});
  const mixed = await read();
  assert.match(mixed.sceneRenderFindings.map(f=>f.what).join(' '),/s0003.*s0001/);
  await complete('storyboard',/supplied footage s0003/);
  assert.deepEqual((await call('prompt_read',{episode})).videoPrompts,[]);
  const {readVideoContext} = require(join(root,'skills/_shared/video-selection.js'));
  assert.throws(() => readVideoContext(episode,undefined,1),/scene_video_mixed_media.*s0003/);
  await call('storyboard_apply',{path,draft:true,removeShotIds:['s0003']});
  await complete('storyboard');
  const current = await call('storyboard_read',{path,level:'scenes',includeContext:true,includeTechniques:false});
  await call('storyboard_apply',{path,draft:true,globals:{PRODUCTION:{...current.reviewContext.production,videoBudgetUsd:5}}});
  const selection = () => JSON.parse(execFileSync(process.execPath,
    [join(root,'skills/produce/references/check-production.js'),path,'--selection','--json'],{encoding:'utf8'}));
  assert.deepEqual(selection().errors,[]);
  await call('storyboard_apply',{path,draft:true,scenes:[{no:2,render:null}],
    shotsById:[{id:original.id,shot:{...recorded,narration:[]}}]});
  assert.deepEqual((await read()).sceneRenderFindings,[]);
  await complete('storyboard');
  assert.deepEqual((await call('prompt_read',{episode})).videoPrompts.map(target=>target.sceneNo),[1]);
  assert.deepEqual(selection().errors,[]);
  console.log(JSON.stringify({bundle:board.runtime.modulePath,sha256:board.runtime.loadedModuleSha256,
    modes:routes.map(r=>r.mode),missingGraphic:'blocked',conflictingShotEdit:'blocked',unownedSpeech:'blocked',suppliedFootageWithNewLine:'blocked',mixedTake:'blocked',suppliedPreflight:'passed',handoff:'implementer'}));
} finally {
  await client.close();
  rmSync(workspace,{recursive:true,force:true});
}
