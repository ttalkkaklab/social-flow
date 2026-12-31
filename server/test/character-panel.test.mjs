import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { characterPanelProgress, characterPanelRequest, recordCharacterPanel } from '../dist/character-panel.js';
import { manageCharacter } from '../dist/character-manage.js';
import { setupProject, png } from './workflow-fixture.mjs';
const settings = createRequire(import.meta.url)('../../skills/_shared/model-settings.js');

// A workspace (webtoon style, host image model) with one orc whose sheet has a body.
function orc(t) {
  const root = mkdtempSync(join(tmpdir(), 'sf-panel-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  setupProject(root);
  const identityPath = join(root, 'data/c/assets/characters/kardum/identity.md');
  manageCharacter({ identityPath, name: '카르둠', gender: '남성', species: '오크', age: '장년', role: '전사', summary: '전사', heightCm: 225,
    fields: { physical: { weightKg: 200, relativeScale: 'height measured to the top of the head; ears and gear not included', build: 'broad extremely muscular orc ' + 'with heavy shoulders '.repeat(12),
      proportions: 'about 7.5 heads tall, head not oversized', appearance: 'olive green skin, amber eyes', outfit: 'worn dark iron plate armor, heavy leather boots' } } });
  return { root, identityPath };
}

test('a panel size request keeps the framing and uses the selected image route', async t => {
  const { root, identityPath } = orc(t);
  const face = { identityPath, view:'face' };
  const { ROUTES } = await import('../dist/handlers.js');
  const result = await ROUTES.character_panel({...face,imageSize:'2K'});
  assert.match(result.content[0].text,/2048x2048/);
  assert.match(result.content[0].text,/registration pending for face.*remaining after registering face: front, side, back/);
  assert.equal(characterPanelRequest({...face,view:'front',references:[],imageSize:'2K'}).args.size,'2048x3072');
  assert.equal(characterPanelRequest(face).args.size,'1024x1024');
  const current = settings.readSettings(root);
  settings.saveSettings(root, {...current.config.models,image:{engine:'gemini-image',model:'gemini-nano-banana-3'}},
    {expectedRevision:current.revision,request:'Fixture: use Nano Banana for this panel'});
  assert.equal(characterPanelRequest({...face,imageSize:'8K'}).args.imageSize,'8K');
  assert.throws(()=>characterPanelRequest({...face,imageSize:'512px'}),/image_size_unsupported/);
  const request = characterPanelRequest({...face,imageSize:'2K'});
  assert.equal(request.args.imageSize,'2K');
  assert.equal(request.args.aspectRatio,'1:1');
  assert.equal(characterPanelRequest(face).args.imageSize,'2K');
  const {planImage} = await import('../dist/image-routing.js');
  const input = {directory:root,assetId:'kardum-face',operation:request.operation,requestId:request.requestId,args:request.args};
  assert.equal(planImage(input).execution,'host_handoff');
  assert.equal(planImage({...input,reserveUsd:0.12}).flow.apiFallback.outputUsd,0.0504);
  const {config} = await import('../dist/config.js');
  const old = config.geminiApiKey;
  config.geminiApiKey = 'fixture';
  t.after(()=>{config.geminiApiKey=old;});
  writeFileSync(join(root,'.social-flow/image-authorization.json'),JSON.stringify({reference:'Fixture',maxUsd:0.2}));
  writeFileSync(request.file,png);
  recordCharacterPanel(request);
  const post=t.mock.method(globalThis,'fetch',async (_,init)=>{
    const body=JSON.parse(init.body);
    assert.equal(body.response_format.image_size,'2K');
    assert.equal(body.response_format.aspect_ratio,'2:3');
    assert.equal(body.input[0].data,png.toString('base64'));
    const data=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=1664x2496','-frames:v','1','-f','image2pipe','-vcodec','png','-']).toString('base64');
    return Response.json({status:'completed',model:body.model,steps:[{type:'model_output',content:[{type:'image',data}]}]});
  });
  const front=await ROUTES.character_panel({identityPath,view:'front',imageSize:'2K',reserveUsd:0.12});
  assert.equal(post.mock.callCount(),0);
  const plan = front.structuredContent;
  assert.equal(plan.requestedSize,'2K');
  assert.equal(plan.handoff.apiFallback.apiPixels,'1664x2496');
  assert.deepEqual(plan.sheetProgress,{missing:['front','side','back'],requestedView:'front',registration:'pending',remainingAfterRegistration:['side','back'],complete:false});
  const next = {directory:root,planId:plan.id};
  const {structuredContent:quote} = await ROUTES.image_execute({...next,flowLimit:{reason:'generation_limit',evidence:'Daily limit',reserveUsd:0.12}});
  const resultApi = await ROUTES.image_execute({...next,apiApproval:{confirmCharge:true,quoteId:quote.quoteId,reference:'Fixture approval'}});
  assert.equal(resultApi.structuredContent.status,'completed',JSON.stringify(resultApi.content));
  assert.equal(post.mock.callCount(),1);
});

test('front and back use matching fitting clothes and the sheet build, independently of the character costume', (t) => {
  const { identityPath } = orc(t);
  const face = characterPanelRequest({ identityPath, view: 'face' });
  assert.deepEqual(face.inputs, []);
  assert.match(face.prompt, /Head-only identity portrait.*Character: olive green skin, amber eyes\..*Korean webtoon illustration/);
  assert.match(face.prompt, /No shoulders, torso or clothing/);
  assert.throws(() => characterPanelRequest({ identityPath, view: 'front' }), /character_panel_missing: make kardum's face panel first/);
  writeFileSync(face.file, png);
  recordCharacterPanel(face);
  assert.equal(JSON.parse(readFileSync(face.panelsFile, 'utf8')).panels.face.file, 'kardum-face-v1.png');
  const front = characterPanelRequest({ identityPath, view: 'front' });
  assert.deepEqual(front.inputs, [face.file]);
  assert.match(front.prompt, /Headless front.*225 cm tall; about 200 kg; broad extremely muscular orc/);
  assert.match(front.prompt, /fitted T-shirt and short mid-thigh shorts/);
  assert.doesNotMatch(front.prompt, /plate armor/);
  assert.equal(face.panel.wardrobe, undefined);
  assert.equal(front.requestId, 'kardum-front-v1');
  writeFileSync(front.file, png);
  recordCharacterPanel(front);
  // A face reference or "keep this character" left Qwen redrawing the front; the back turns the front alone around.
  const back = characterPanelRequest({ identityPath, view: 'back' });
  assert.deepEqual(back.inputs, [front.file]);
  assert.match(back.prompt, /^Turn this headless mannequin around 180 degrees/);
  assert.match(back.prompt, /fitted T-shirt and short mid-thigh shorts/);
  assert.equal(back.panel.wardrobe, 'fitting');
  assert.equal(JSON.parse(readFileSync(front.panelsFile)).panels.front.wardrobe, 'fitting');
  // The sheet's head words (relativeScale, "head not oversized") drew a head back onto the body panels.
  assert.doesNotMatch(back.prompt, /Character:[^.]*\b(head|ears)\b/);
  assert.match(back.prompt, /about 7\.5 heads tall/);
  assert.equal(back.warnings.some(w => /^head_count_missing/.test(w)), false);
});

test('the GenAI cap reports overlength without dropping style or identity', (t) => {
  const { root, identityPath } = orc(t);
  const current = settings.readSettings(root);
  settings.saveSettings(root, { ...current.config.models, image: { engine: 'astra-genai', model: 'z-image-turbo' } },
    { expectedRevision: current.revision, request: 'Fixture: the GenAI gateway image model' });
  assert.throws(() => characterPanelRequest({ identityPath, view: 'front', references: [] }), /image_prompt_too_long/);
  assert.throws(() => characterPanelRequest({ identityPath, view:'face', imageSize:'2K' }), /character_panel_size_unsupported/);
});

test('body panels rule the head out with a negative prompt on models that take one', (t) => {
  const { root, identityPath } = orc(t);
  const current = settings.readSettings(root);
  settings.saveSettings(root, { ...current.config.models, image: { engine: 'astra-genai-native', model: 'qwen-image-fast' } },
    { expectedRevision: current.revision, request: 'Fixture: the model-bound gateway image model' });
  const front = characterPanelRequest({ identityPath, view: 'front', references: [], negativePrompt: 'beard' });
  assert.match(front.args.negativePrompt, /^head, face, hair.*, beard$/);
  assert.equal(front.args.guidanceScale, 4, 'the gateway refuses a negative prompt without CFG');
  assert.equal(characterPanelRequest({ identityPath, view: 'face' }).args.negativePrompt.includes('head'), false);
  assert.match(characterPanelRequest({ identityPath, view: 'face' }).args.negativePrompt, /shoulders, torso, clothing, shirt/);
  assert.match(characterPanelRequest({ identityPath, view: 'back', references: [] }).args.negativePrompt, /^front view, chest, .*, head, face/);
  const side = characterPanelRequest({ identityPath, view: 'side', references: [] });
  assert.match(side.args.negativePrompt, /^front view, back view, .*, head, face/);
  assert.equal(side.panel.view, 'side');
});

test('OpenAI panel candidates stay inactive until explicit verified selection',async t=>{
  const {root,identityPath}=orc(t);
  const current=settings.readSettings(root);
  settings.saveSettings(root,{...current.config.models,image:{engine:'gpt-image',model:'gpt-image-2.6-sunburst',quality:'max'}},
    {expectedRevision:current.revision,request:'Fixture panel selection'});
  const {ROUTES}=await import('../dist/handlers.js');
  const {config}=await import('../dist/config.js');
  const prev=config.openaiApiKey;
  config.openaiApiKey='test-only';
  process.env.OPENAI_PROJECT_ID='proj_fixture';
  t.after(()=>{config.openaiApiKey=prev;delete process.env.OPENAI_PROJECT_ID;});
  writeFileSync(join(root,'.social-flow/image-authorization.json'),JSON.stringify({reference:'fixture',maxUsd:2,
    openai:{project:'proj_fixture',maxOutputs:2,reservePerOutputUsd:0.2}}));
  const b64_json=execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=1024x1024','-frames:v','1','-f','image2pipe','-vcodec','png','-']).toString('base64');
  const post=t.mock.method(globalThis,'fetch',async()=>Response.json({data:[{b64_json},{b64_json}]}));
  const face={identityPath,view:'face'};
  const planned=await ROUTES.character_panel({...face,action:'plan',openai:{n:2},reserveUsd:1});
  const planJson=JSON.parse(planned.content[0].text);
  assert.deepEqual(planJson.sheetProgress,{missing:['face','front','side','back'],requestedView:'face',registration:'pending',remainingAfterRegistration:['front','side','back'],complete:false});
  const result=await ROUTES.character_panel({...face,openai:{n:2},reserveUsd:1});
  assert.equal(result.structuredContent?.status,'completed',JSON.stringify(result.content).slice(0,200));
  assert.equal(result.structuredContent?.sheetProgress?.registration,'pending');
  const {planId}=result.structuredContent;
  const file=join(root,'data/c/assets/characters/kardum/panels.json');
  const panels=()=>{try{return JSON.parse(readFileSync(file,'utf8')).panels;}catch{return {};}};
  assert.equal(panels().face?.file,undefined);
  const selected=await ROUTES.character_panel({...face,action:'select',planId,index:1});
  assert.match(panels().face.file,/-02.png$/);
  assert.deepEqual(selected.structuredContent?.sheetProgress,{missing:['front','side','back'],requestedView:'face',registration:'registered',remainingAfterRegistration:['front','side','back'],complete:false});
  assert.match(selected.content[0].text,/Remaining sheet panels: front, side, back/);
  assert.equal(post.mock.callCount(),1);
});

test('panel progress never claims complete while pending and reports completion and retakes accurately', (t) => {
  const { identityPath } = orc(t), folder = join(identityPath, '..');
  for (const view of ['face', 'front', 'back']) {
    const req = characterPanelRequest({ identityPath, view, references: [] });
    writeFileSync(req.file, png);
    recordCharacterPanel(req);
  }
  assert.deepEqual(characterPanelProgress(folder, 'side', 'pending'), {
    missing: ['side'],
    requestedView: 'side',
    registration: 'pending',
    remainingAfterRegistration: [],
    complete: false,
  });
  const side = characterPanelRequest({ identityPath, view: 'side' });
  writeFileSync(side.file, png);
  recordCharacterPanel(side);
  assert.deepEqual(characterPanelProgress(folder, 'side', 'registered'), {
    missing: [],
    requestedView: 'side',
    registration: 'registered',
    remainingAfterRegistration: [],
    complete: true,
  });
  assert.deepEqual(characterPanelProgress(folder, 'front', 'pending'), {
    missing: [],
    requestedView: 'front',
    registration: 'pending',
    remainingAfterRegistration: [],
    complete: true,
  });
});
