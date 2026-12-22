import {offline,research} from './fixtures/asset-research.mjs';
import { png, setupProject } from './workflow-fixture.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import { assertShotOutputOrigin, planImage, imagePlanSummary, executeImage, imageStatus, routeLegacyImage } from '../dist/image-routing.js';
import { imageTransaction } from '../dist/image-state.js';
import { config } from '../dist/config.js';
function fixture(t, image = { engine: 'zimage' }, auth) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'image-route-'));
  setupProject(dir, { image });
  fs.mkdirSync(path.join(dir, 'storyboard'));
  const board = { modelSettings: { models: { image } }, ...(auth ? { imageAuthorization: auth } : {}) };
  const write = () => fs.writeFileSync(path.join(dir, 'storyboard/scenes.js'), 'window.PRODUCTION = ' + JSON.stringify(board));
  write();
  const original = process.env.MFLUX_ZIMAGE_BIN;
  process.env.MFLUX_ZIMAGE_BIN = process.execPath;
  t.after(() => { fs.rmSync(dir, { recursive: true, force: true }); if (original === undefined) delete process.env.MFLUX_ZIMAGE_BIN; else process.env.MFLUX_ZIMAGE_BIN = original; });
  const plan = (requestId = 'attempt-1', args = {}, extra = {}) => planImage({ directory: dir, assetId: 'shot-1', requestId, operation: 'text', args: { prompt: 'a cup', ...args }, ...extra });
  return { dir, board, write, plan, run: (p, dispatch) => executeImage({ directory: dir, planId: p.id }, dispatch) };
}
function output(args) {
  const file = args.savePath || path.join(args.outputPath, args.filename);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, png);
  return { content: [{ type: 'text', text: 'ok' }] };
}

test('generic image calls cannot replace shot_image for a staged shot or a pending plan',async t=>{
  const f=fixture(t);
  const prior=f.plan('s0001-start-v1',{}, {assetId:'s0001'});
  fs.appendFileSync(path.join(f.dir,'storyboard/scenes.js'),';window.SCENES=[{id:"s0001",shot:{location:{staging:{}}}}]');
  assert.throws(()=>f.plan('a',{}, {assetId:'s0001'}),/shot_image_required/);
  assert.throws(()=>f.plan('s0001-shot_reference-v2'),/shot_image_required/);
  assert.throws(()=>f.plan('b',{filename:'s0001-opening.png'}),/shot_image_required/);
  assert.throws(()=>f.plan('roof12-start',{outputPath:'.work/studies'}),/shot_image_required/);
  await assert.rejects(f.run(prior,()=>assert.fail('dispatched')),/shot_image_required/);
  assert.doesNotThrow(()=>f.plan('room-front'));
});

test('an override cannot create a shot alias and a sheet cannot own a shot destination',async t=>{
  const f=fixture(t),dir=path.join(f.dir,'storyboard');
  f.board.modelSettings.overrides=['roof12-start','shop-front','s0001-cover'].map(shotId=>({
    scope:'shot',shotId,image:{engine:'zimage'},request:'Use this model'}));
  f.write();
  const plan=(assetId,args={})=>f.plan(assetId+'-v1',args,{assetId});
  const pending=plan('roof12-start',{outputPath:'.work/roof'});
  fs.appendFileSync(path.join(dir,'scenes.js'),';window.STORY={authoring:"story-first"};window.SCENES=[{id:"s0001",visual:{bg:"../output/pinned.png"}}];window.SB_DOC={locations:[{id:"shop"}]}');
  offline(dir);
  fs.mkdirSync(path.join(dir,'frames'));
  fs.symlinkSync(path.join(dir,'frames'),path.join(f.dir,'alias'),'dir');
  for (const asset of ['roof12-start','unrelated'])
    assert.throws(()=>plan(asset,{outputPath:'.work/roof'}),/shot_image_required/);
  await assert.rejects(f.run(pending,()=>assert.fail('dispatched')),/shot_image_required/);
  for (const outputPath of ['storyboard/images','storyboard/frames/sub','alias/sub'])
    assert.throws(()=>plan('shop-front',{outputPath}),/shot_image_required/);
  assert.throws(()=>plan('shop-front',{outputPath:'output',filename:'pinned.png'}),/shot_image_required/);
  assert.throws(()=>plan('shop-front',{filename:'s0001-start.png'}),/shot_image_required/);
  assert.throws(()=>planImage({directory:dir,assetId:'cover',requestId:'test',args:{prompt:'Override',outputPath:'images'}}),/shot_image_required/);
  assert.doesNotThrow(()=>plan('shop-front'));
  assert.doesNotThrow(()=>plan('s0001-cover'));
  assert.doesNotThrow(()=>plan('cover-bg'));
});

test('a registered non-shot output cannot become a shot through a copy or rename',async t=>{
  const f=fixture(t),p=f.plan('cover-v1',{}, {assetId:'cover-bg'});
  await f.run(p,async(_,args)=>output(args));
  const check=file=>assert.throws(()=>assertShotOutputOrigin(f.dir,file),/shot_image_origin_mismatch/);
  check(p.outputFile);
  const file=path.join(f.dir,'s0001-start.png');
  fs.copyFileSync(p.outputFile,file);
  check(file);
  const episode=path.join(f.dir,'episodes/next');
  fs.mkdirSync(episode,{recursive:true});
  const imported=path.join(episode,'opening.png');
  fs.copyFileSync(file,imported);
  assert.throws(()=>assertShotOutputOrigin(episode,imported),/shot_image_origin_mismatch/);
  fs.unlinkSync(file);
  fs.renameSync(p.outputFile,file);
  check(file);
  fs.appendFileSync(file,'other download');
  assert.doesNotThrow(()=>assertShotOutputOrigin(f.dir,file));
  const request={episode:f.dir,assetId:'s0001',requestId:'s0001-start-v2',args:{prompt:'a cup',outputPath:'storyboard/images'}};
  const shot=planImage({directory:f.dir,operation:'text',assetId:request.assetId,requestId:request.requestId,args:request.args},request);
  await executeImage({directory:f.dir,planId:shot.id},async(_,args)=>output(args),request);
  assert.doesNotThrow(()=>assertShotOutputOrigin(f.dir,shot.outputFile));
});

test('a managed episode can request declared inserts and slide art without granting access to shots',t=>{
  const f=fixture(t);
  const scenes=[{id:'s0001',type:'points',visual:{slide:{arts:[{file:'slides/assets/s1-stamp.png'},{id:'map',file:'slides/assets/s1-map.png'}]}}},
    {id:'insert',type:'broll',after:0}];
  fs.appendFileSync(path.join(f.dir,'storyboard/scenes.js'),';window.STORY={authoring:"story-first"};window.SCENES='+JSON.stringify(scenes));
  const plan=(assetId,args={})=>f.plan(assetId+'-v1',args,{assetId});
  for (const assetId of ['insert','s1-stamp','map']) {
    assert.doesNotThrow(()=>plan(assetId));
    assert.throws(()=>plan(assetId,{outputPath:'storyboard/images'}),/shot_image_required/);
    assert.throws(()=>plan(assetId,{filename:'s0001-start.png'}),/shot_image_required/);
  }
  for (const assetId of ['insert-copy','broll-fake','s1-stamp-extra','slide-map'])
    assert.throws(()=>plan(assetId),/shot_image_required/);
});

test('the episode detects copied output receipts billed directly to registered channel sheets',async t=>{
  for (const [group,name] of [['locations','background.json'],['props','prop.json']]) {
    const f=fixture(t),channel=path.join(f.dir,'data/c'),episode=path.join(channel,'episodes/e1');
    const directory=path.join(channel,'assets',group,'gate');
    fs.mkdirSync(directory,{recursive:true});
    fs.mkdirSync(episode,{recursive:true});
    fs.writeFileSync(path.join(directory,name),JSON.stringify({id:'gate'}));
    offline(directory);
    const p=planImage({directory,assetId:'gate',requestId:'gate-v1',operation:'text',args:{prompt:'Gate.'}});
    await executeImage({directory,planId:p.id},async(_,args)=>output(args));
    const file=path.join(episode,'opening.png');
    fs.copyFileSync(p.outputFile,file);
    assert.throws(()=>assertShotOutputOrigin(episode,file),/shot_image_origin_mismatch/);
  }
});

test('recognized sheet images require searched visual evidence and pass the observations to the selected engine', async t => {
  const f = fixture(t), dir = path.join(f.dir, 'storyboard');
  const sheet = { id: 'shop', layout: 'A neon sign above the doorway.', research: 'none' };
  const board = path.join(dir, 'scenes.js');
  const save = () => { f.write(); fs.appendFileSync(board, ';window.SB_DOC=' + JSON.stringify({
    locations: [sheet], props: [{id: 'cash-1'}, {id: 'p2', name: '계약서'}, {id: 'custom', researchRequired: true}]
  })); };
  const plan = assetId => f.plan('attempt-1', {}, {assetId});
  save();
  for (const id of ['cash-1', 'p2', 'custom', 'shop', 'shop-front', 'shop-back'])
    assert.throws(() => plan(id), /asset_research_required/);
  assert.doesNotThrow(() => plan('another-asset'));
  sheet.researchRequired = false;
  for (const layout of ['A blank wall without signage.', '간판이 없는 벽']) {
    sheet.layout = layout; save();
    assert.throws(() => plan('shop-front'), /asset_research_required/);
  }
  sheet.layout = 'A blank wall without signage. A neon sign above the opposite doorway.'; save();
  assert.throws(() => plan('shop-front'), /asset_research_required/);
  const source = {url: 'https://example.test/shop', image: 'real.png', observed:'Two brackets.'};
  const observed = 'A narrow board on two brackets above the doorway.';
  sheet.research = {query: 'Seoul shop sign brackets', sources: [source]};
  save(); assert.throws(() => plan('shop-front'), /visual observations/);
  sheet.research.observed = observed; save();
  assert.throws(() => plan('shop-back'), /decodable/);
  fs.writeFileSync(path.join(dir, source.image), 'a page returned by the image host');
  assert.throws(() => plan('shop-back'), /decodable/);
  fs.writeFileSync(path.join(dir, source.image), png);
  assert.throws(() => plan('shop-back'), /1\/3/);
  sheet.research = research(dir,observed); save();
  source.image=sheet.research.sources[0].image;
  const front = plan('shop-front'), back = plan('shop-back');
  assert.ok(front.args.prompt.includes(observed) && back.args.prompt.includes(observed));
  assert.equal(front.research[0].pictures[0].file, fs.realpathSync(path.join(dir, source.image)));
  const host = fixture(t, {engine:'host',host:'codex',model:'host-managed'});
  assert.equal(imagePlanSummary(host.plan('prop',{size:'2048x2048'},{assetId:'cup'})).requestedSize,'2048x2048');
  const hostBoard = path.join(host.dir, 'storyboard');
  fs.appendFileSync(path.join(hostBoard, 'scenes.js'), ';window.SB_DOC=' + JSON.stringify({locations:[sheet]}));
  research(hostBoard);
  const handoff = imagePlanSummary(host.plan('back', {}, {assetId:'shop-back'})).handoff;
  assert.ok(handoff.prompt.includes(observed));
  assert.deepEqual(handoff.researchImages, sheet.research.sources.map(s=>fs.realpathSync(path.join(hostBoard,s.image))));
  const flow=fixture(t,{engine:'gemini-image',model:'gemini-nano-banana-3',imageSize:'2K'});
  const studyDir=path.join(flow.dir,'storyboard');
  research(studyDir);
  fs.appendFileSync(path.join(studyDir,'scenes.js'),';window.SB_DOC='+JSON.stringify({locations:[sheet]}));
  const prompt=imagePlanSummary(flow.plan('front',{}, {assetId:'shop-front'})).handoff;
  assert.equal(prompt.operation,'edit');
  assert.deepEqual(prompt.referenceImages,prompt.researchImages);
  assert.equal(prompt.referenceImages.length,3);
  sheet.research.sources[0].url = 'https://example.test/corrected'; save();
  await assert.rejects(f.run(front, () => assert.fail('must not dispatch')), /plan_stale/);
  const folder = path.join(f.dir, 'assets/locations/shop');
  fs.mkdirSync(folder, {recursive:true});
  fs.writeFileSync(path.join(folder, 'background.json'), JSON.stringify(sheet));
  assert.throws(() => planImage({directory:folder, assetId:'shop-back', requestId:'back', operation:'text', args:{prompt:'Reverse view.'}}), /decodable/);
  research(folder);
  assert.equal(planImage({directory:folder, assetId:'shop-back', requestId:'back', operation:'text', args:{prompt:'Reverse view.'}}).research[0].pictures[0].file, fs.realpathSync(path.join(folder, source.image)));
});

test('the same shared background honors consent only inside the episode that gave it',t=>{
  const f=fixture(t);
  const folder=path.join(f.dir,'assets/locations/shop');
  fs.mkdirSync(folder,{recursive:true});
  fs.writeFileSync(path.join(folder,'background.json'),JSON.stringify({id:'shop'}));
  const plan=directory=>planImage({directory,assetId:'shop-back',requestId:'back',operation:'text',args:{prompt:'Reverse view.'}});
  for (const topic of ['first','second']) {
    const dir=path.join(f.dir,'episodes',topic);
    fs.mkdirSync(path.join(dir,'storyboard'),{recursive:true});
    fs.writeFileSync(path.join(dir,'storyboard/scenes.js'),'window.SCENES=[];');
    assert.throws(()=>plan(dir),/asset_research_required/);
    if (topic==='first') {
      offline(path.join(dir,'storyboard'));
      assert.doesNotThrow(()=>plan(dir));
    }
  }
  assert.throws(()=>plan(folder),/asset_research_required/);
});

test('managed success verifies actual image and reuses one receipt without another dispatch', async t => {
  const f = fixture(t); const p = f.plan(); let calls = 0;
  const dispatch = async (_tool, args) => { calls++; return output(args); };
  const first = await f.run(p, dispatch);
  assert.equal(first.imageReceipt.output.width, 1);
  assert.equal(first.imageReceipt.review, 'not_reviewed');
  assert.equal(first.structuredContent.outputPath, p.outputFile);
  assert.equal(first.structuredContent.readiness.decoding, 'verified');
  assert.equal(first.structuredContent.readiness.visualReview, 'not_reviewed');
  assert.deepEqual(await f.run(p, dispatch), first); assert.equal(calls, 1);
  imageTransaction(f.dir, undefined, state => { delete state.jobs[p.requestId].result.structuredContent; });
  assert.deepEqual((await f.run(p, dispatch)).structuredContent, first.structuredContent);
  const job = imageStatus({ directory: f.dir, requestId: p.requestId });
  assert.equal(job.status, 'completed'); assert.equal(job.reserveUsd, 0);
  fs.writeFileSync(p.outputFile, 'corrupt');
  await assert.rejects(f.run(p, dispatch)); assert.equal(calls, 1);
});

test('plan rejects mismatch, unknown fields, invalid operations and escaped outputs before any dispatch', t => {
  const f = fixture(t);
  assert.throws(() => f.plan('a', { surprise: true }), /argument_unsupported/);
  assert.throws(() => f.plan('a', {}, { tool: 'gpt_image_text2img' }), /selection_mismatch/);
  assert.throws(() => f.plan('a', {}, { engine: 'gpt-image' }), /image_selection_mismatch: engine/);
  assert.equal(f.plan('a', {}, { engine: 'zimage' }).id, f.plan('a').id);
  assert.throws(() => f.plan('a', {}, { operation: 'edit' }), /operation_unsupported/);
  assert.throws(() => f.plan('a', { outputPath: '../outside' }), /output_outside/);
  assert.throws(() => f.plan('a', { filename: 'state.json' }));
  fs.symlinkSync(os.tmpdir(), path.join(f.dir, 'escape'));
  assert.throws(() => f.plan('a', { outputPath: 'escape' }), /output_outside/);
});

test('selection/input changes stale a plan; configured raw calls cannot bypass context', async t => {
  const f = fixture(t, { engine: 'mlx', model: 'Krea-2-Turbo' });
  fs.writeFileSync(path.join(f.dir, 'source.png'), png);
  const p = f.plan('a', { imagePath: 'source.png', strength: 0.5 }, { operation: 'variation' });
  fs.appendFileSync(path.join(f.dir, 'source.png'), 'changed');
  await assert.rejects(f.run(p, async () => assert.fail('must not dispatch')), /plan_stale/);
  await assert.rejects(routeLegacyImage('image_local_generate', { prompt: 'x', outputPath: f.dir }, async () => assert.fail()), /context_required/);
  f.board.modelSettings.overrides = [{ scope: 'episode', request: 'Use host images', image: { engine: 'host', host: 'codex', model: 'host-managed' } }]; f.write();
  await assert.rejects(f.run(p, async () => assert.fail()), /plan_stale/);
  const host = f.plan('host'); assert.equal(host.execution, 'host_handoff');
  await assert.rejects(f.run(host, async () => assert.fail()), /host_handoff_required/);
});

test('ambiguous failure retains reservation and blocks resubmission until explicit reconciliation', async t => {
  const f = fixture(t); const p = f.plan(); let calls = 0;
  assert.equal((await f.run(p, async () => { calls++; throw new Error('timeout'); })).structuredContent.status, 'submission_unknown');
  assert.equal(imageStatus({ directory: f.dir, requestId: p.requestId }).status, 'submission_unknown');
  await assert.rejects(f.run(p, async () => { calls++; return {}; }), /request_pending/);
  await assert.rejects(f.run(f.plan('next'), async () => assert.fail()), /concurrency_limit/);
  assert.throws(() => imageStatus({ directory: f.dir, requestId: p.requestId, action: 'reconcile' }), /requires_billing/);
  imageStatus({ directory: f.dir, requestId: p.requestId, action: 'reconcile', spentUsd: 0, evidence: 'Local child exited without output' });
  assert.equal(calls, 1);
  assert.equal((await f.run(f.plan('after'), async (_tool,args) => output(args))).isError, undefined);
});

test('paid reservation is atomic and measured tokens settle without assuming cached input discounts', async t => {
  const previous = config.openaiApiKey; config.openaiApiKey = 'test-only'; t.after(() => { config.openaiApiKey = previous; });
  const f = fixture(t, { engine: 'gpt-image', model: 'gpt-image-2', quality: 'low' }, { reference: 'test authorization', maxUsd: 1, maxConcurrent: 2, maxAttempts: 3 });
  assert.throws(() => f.plan(), /quote_required/);
  const unfunded = fixture(t, {engine:'gpt-image',model:'gpt-image-2',quality:'low'});
  await assert.rejects(unfunded.run(unfunded.plan('guide', {}, {reserveUsd:0.35}), async()=>assert.fail('unexpected dispatch')), /image_authorization_required/);
  const p = f.plan('paid', {}, { reserveUsd: 0.6 });
  let release; const ready = new Promise(resolve => { release = resolve; });
  const run = f.run(p, async (_tool, args) => { await ready; return { ...output(args), imageReceipt: { requestId: 'provider-1', usage: { input_tokens_details: { text_tokens: 100, image_tokens: 200 }, output_tokens: 1000 } } }; });
  await assert.rejects(f.run(f.plan('second', {}, { reserveUsd: 0.6 }), async () => assert.fail()), /budget_exceeded/);
  release(); await run;
  const job = imageStatus({ directory: f.dir, requestId: 'paid' });
  assert.equal(job.providerId, 'provider-1'); assert.ok(Math.abs(job.spentUsd - 0.0321) < 1e-10);
});

test('state lock, corrupt state and historical spending fail closed', async t => {
  const f = fixture(t); const p = f.plan();
  const folder = path.join(f.dir, '.work/image-routing');
  fs.writeFileSync(path.join(folder, 'state.lock'), 'owner');
  assert.throws(() => imageTransaction(f.dir, undefined, () => {}), /state_busy/);
  fs.unlinkSync(path.join(folder, 'state.lock'));
  fs.writeFileSync(path.join(f.dir, '.work/cost-tally.tsv'), 'image.gpt-image-2.high\t1\told\n');
  await assert.rejects(f.run(p, async () => assert.fail()), /history_unreconciled/);
  fs.writeFileSync(path.join(folder, 'state.json'), '{"version":1,"openingSpendUsd":-1,"jobs":{}}');
  await assert.rejects(f.run(p, async () => assert.fail()));
});

test('interrupted submitting requests require stopped executor evidence; prototype IDs stay usable', async t => {
  const f = fixture(t); const p = f.plan('constructor');
  imageTransaction(f.dir, 0, () => {});
  assert.equal(imageStatus({ directory: f.dir, requestId: 'constructor' }).status, 'not_started');
  await f.run(p, async (_tool, args) => output(args));
  imageTransaction(f.dir, undefined, state => { state.jobs.constructor.status = 'submitting'; });
  const reconcile = { directory: f.dir, requestId: 'constructor', action: 'reconcile', spentUsd: 0, evidence: 'Provider terminal and executor checked' };
  assert.throws(() => imageStatus(reconcile), /requires_executor_stopped/);
  assert.throws(() => imageStatus({ ...reconcile, executorStopped: true }), /executor_still_running/);
  imageTransaction(f.dir, undefined, state => { delete state.jobs.constructor.ownerPid; delete state.jobs.constructor.ownerHost; });
  assert.equal(imageStatus({ ...reconcile, executorStopped: true }).status, 'failed');
  await f.run(f.plan('next'), async (_tool, args) => output(args));
});

test('GenAI image planning requires a reservation and recovery preserves provider evidence', async t => {
  const { astraGenaiBaseUrl } = await import('../dist/astra-genai-client.js');
  const f = fixture(t, { engine:'astra-genai', model:'z-image-turbo' }, { reference:'fixture',maxUsd:1 });
  const key=config.astraGenaiApiKey;config.astraGenaiApiKey='fixture';t.after(()=>config.astraGenaiApiKey=key);
  assert.throws(()=>f.plan(),/quote_required/);
  const p=f.plan('genai',{}, {reserveUsd:0.1});assert.equal(p.tool,'astra_genai_text2img');
  const interrupted = await f.run(p,async (_tool,args)=>{
    output(args);
    const { readImageMetadata } = await import('../dist/image-media.js');
    const imagePath=path.join(args.outputPath,args.filename);
    fs.writeFileSync(imagePath+'.astra-genai.json',JSON.stringify({baseUrl:astraGenaiBaseUrl(),fingerprint:'fixture',imagePath,status:'completed',requestId:'image-provider-1',output:readImageMetadata(imagePath),usage:{image_count:1}}));
    throw new Error('interrupted');
  });
  assert.equal(interrupted.structuredContent.status,'submission_unknown');
  const job=await imageStatus({directory:f.dir,requestId:'genai',action:'refresh'});
  assert.equal(job.status,'completed');assert.equal(job.providerId,'image-provider-1');assert.equal(job.reserveUsd,0.1);
  await f.run(p,async()=>assert.fail('must reuse recovered image'));
});

test('GenAI edit plans bind source and mask files and refuse stale inputs', async t => {
  const f = fixture(t, { engine: 'astra-genai', model: 'z-image-turbo' }, { reference: 'fixture', maxUsd: 1 });
  fs.writeFileSync(path.join(f.dir, 'source.png'), png); fs.writeFileSync(path.join(f.dir, 'mask.png'), png);
  const badMask = Buffer.from(png); badMask.writeUInt32BE(2, 16);
  fs.writeFileSync(path.join(f.dir, 'bad-mask.png'), badMask);
  assert.throws(() => f.plan('invalid', { mode: 'inpaint', imagePath: 'source.png', maskPath: 'bad-mask.png' }, { operation: 'edit', reserveUsd: 0.1 }), /dimensions/);
  assert.equal(fs.existsSync(path.join(f.dir, '.work/image-routing/state.json')), false);
  const plan = f.plan('edit', { mode: 'inpaint', imagePath: 'source.png', maskPath: 'mask.png', steps: 9 }, { operation: 'edit', reserveUsd: 0.1 });
  assert.equal(plan.tool, 'astra_genai_edit'); assert.equal(Object.keys(plan.inputs).length, 2);
  assert.equal(plan.args.size, undefined); assert.equal(plan.quote.reserveUsd, 0.1);
  fs.writeFileSync(path.join(f.dir, 'mask.png'), Buffer.concat([png, Buffer.from('changed')]));
  await assert.rejects(f.run(plan, async () => assert.fail('stale input must not generate')), /stale/);
});

test('confirmed provider failure releases concurrency but retains unknown billing and request identity', async t => {
  const { GenaiRequestError } = await import('../dist/astra-genai-client.js');
  const f = fixture(t); const p = f.plan();
  const failed = await f.run(p, async () => { throw new GenaiRequestError('provider failed', true, 500); });
  assert.equal(failed.isError, true); assert.equal(failed.structuredContent.status, 'failed');
  assert.equal(imageStatus({ directory:f.dir,requestId:p.requestId }).spentUsd, undefined);
  await assert.rejects(f.run(p, async () => assert.fail()), /request_pending/);
  assert.equal((await f.run(f.plan('next'), async (_tool,args) => output(args))).structuredContent.status, 'completed');
});
test('received output that cannot decode is failed, not an unknown submission', async t => {
  const f=fixture(t); const p=f.plan();
  const result=await f.run(p,async (_tool,args)=>{output(args);fs.writeFileSync(p.outputFile,'broken');return {content:[]};});
  assert.equal(result.structuredContent.status,'failed');
  assert.equal(result.structuredContent.readiness.decoding,'not_verified');
  assert.equal(imageStatus({directory:f.dir,requestId:p.requestId}).status,'failed');
});

test('completed provider generation with failed download releases the slot and preserves usage for recovery', async t => {
  const { GenaiImageOutputError }=await import('../dist/astra-genai-image.js');
  const f=fixture(t),p=f.plan();
  const result=await f.run(p,async()=>{throw new GenaiImageOutputError('download failed','remote-1',{image_count:1});});
  assert.equal(result.structuredContent.status,'failed');assert.equal(result.structuredContent.providerId,'remote-1');
  assert.deepEqual(result.structuredContent.usage,{image_count:1});
  assert.equal((await f.run(f.plan('next'),async (_tool,args)=>output(args))).structuredContent.status,'completed');
  assert.equal(imageStatus({directory:f.dir,requestId:p.requestId,action:'reconcile',spentUsd:0,evidence:'billing receipt'}).status,'failed');
});

test('native gateway selection routes model-bound edits with hashed references and explicit reservation', async t => {
  const f=fixture(t,{engine:'astra-genai-native',model:'qwen-image-fast'},{reference:'test',maxUsd:1});
  fs.writeFileSync(path.join(f.dir,'source.png'),png);
  const p=f.plan('native',{imagePath:'source.png',refImagePaths:['source.png'],loras:[{id:'style',scale:0}]},{operation:'edit',reserveUsd:0});
  assert.equal(p.tool,'astra_genai_image_edit');assert.equal(p.args.model,'qwen-image-fast');assert.equal(Object.keys(p.inputs).length,1);
  const key=config.astraGenaiApiKey;config.astraGenaiApiKey='fixture';t.after(()=>{config.astraGenaiApiKey=key;});
  await f.run(p,async(tool,args)=>{assert.equal(tool,p.tool);assert.equal(args.refImagePaths[0],path.join(f.dir,'source.png'));return output(args);});
});

test('refresh of an interrupted H3 request releases concurrency on terminal worker or delivery failure', async t => {
  const { generateNativeImage } = await import('../dist/astra-genai-native-image.js');
  const model = 'minimax-h3-image';
  const f = fixture(t, { engine: 'astra-genai-native', model }, { reference: 'test', maxUsd: 1 });
  const originalFetch = globalThis.fetch;
  const key = config.astraGenaiApiKey;
  config.astraGenaiApiKey = 'fixture';
  t.after(() => { globalThis.fetch = originalFetch; config.astraGenaiApiKey = key; });
  const job = { id: 'c'.repeat(32), kind: 'image', model, mode: 'scene',
    status: 'queued', created_at: '2026-11-26T10:00:00Z', outputs: [] };
  let terminal;
  let submissions = 0;
  globalThis.fetch = async (url, options) => {
    if (options.method === 'POST') {
      submissions++;
      return Response.json(job, { status: 202 });
    }
    if (!terminal) throw new Error('interrupted before status');
    if (String(url).includes('/v1/files/')) throw new Error('interrupted during download');
    return Response.json({ ...job, ...terminal });
  };
  const plan = f.plan('h3', {}, { reserveUsd: 0.1 });
  assert.equal(plan.gatewayRoute, '/v1/generations');
  const result = await f.run(plan, async (_tool, args) => generateNativeImage(args));
  assert.equal(result.structuredContent.status, 'submission_unknown');
  terminal = { status: 'failed', error: { code: 'generation_failed', message: 'worker failed' } };
  const refreshed = await imageStatus({ directory: f.dir, requestId: plan.requestId, action: 'refresh' });
  assert.equal(refreshed.status, 'failed');
  assert.equal(refreshed.reserveUsd, 0.1);
  assert.equal(refreshed.spentUsd, undefined);
  assert.equal(submissions, 1);

  terminal = undefined;
  const next = f.plan('h3-delivery', {}, { reserveUsd: 0.1 });
  const interrupted = await f.run(next, async (_tool, args) => generateNativeImage(args));
  assert.equal(interrupted.structuredContent.status, 'submission_unknown');
  terminal = { status: 'succeeded', outputs: [{ kind: 'image', mime_type: 'image/png',
    authentication: 'signed_url', url: '/v1/files/' + job.id + '.png?exp=12&sig=signed' }],
    usage: { quantity: 1, unit: 'image' } };
  const undelivered = await imageStatus({ directory: f.dir, requestId: next.requestId, action: 'refresh' });
  assert.equal(undelivered.status, 'failed');
  assert.equal(undelivered.providerId, job.id);
  assert.deepEqual(undelivered.usage, terminal.usage);
  assert.equal(undelivered.reserveUsd, 0.1);
  assert.equal(submissions, 2);
  assert.equal((await f.run(f.plan('next', {}, { reserveUsd: 0.1 }), async (_tool, args) => output(args))).structuredContent.status, 'completed');
});

test('a billed image whose save failed is kept from the returned bytes', async t => {
  const f = fixture(t); const p = f.plan();
  const result = await f.run(p, async () => ({ content: [{ type: 'text', text: 'File save failed' }, { type: 'image', data: png.toString('base64'), mimeType: 'image/png' }] }));
  assert.equal(result.structuredContent.status, 'completed');
  assert.equal(fs.readFileSync(p.outputFile).equals(png), true);
});

test('an adapter failure marked terminal is failed and does not hold the concurrency slot', async t => {
  const f = fixture(t); const p = f.plan();
  const failed = await f.run(p, async () => ({ isError: true, terminal: true, content: [{ type: 'text', text: 'rejected' }] }));
  assert.equal(failed.structuredContent.status, 'failed');
  assert.equal((await f.run(f.plan('next'), async (_tool, args) => output(args))).structuredContent.status, 'completed');
});

test('direct H3 refresh recovers the approved render after a lost reply without a second dispatch', async t => {
  const f = fixture(t, {engine:'mlx', model:'ddalcu/MiniMax-H3-Image-MLX-Serve-4bit'});
  const url = process.env.MLX_SERVE_URL;
  process.env.MLX_SERVE_URL = 'http://127.0.0.1:1';
  t.after(() => { if (url === undefined) delete process.env.MLX_SERVE_URL; else process.env.MLX_SERVE_URL = url; });
  const p = f.plan('attempt-1',{width:256,height:256});
  assert.deepEqual(p.mlxSize,{width:256,height:256});
  let calls = 0;
  const lost = await f.run(p, async (_tool,args) => {
    calls++;
    fs.mkdirSync(args.outputPath,{recursive:true});
    execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=256x256','-frames:v','1','-threads','1',path.join(args.outputPath,args.filename)]);
    throw new Error('lost response');
  });
  assert.equal(lost.structuredContent.status, 'submission_unknown');
  const query = {directory:f.dir, requestId:p.requestId, action:'refresh'};
  const recovered = await imageStatus(query);
  assert.equal(calls,1);
  assert.equal(recovered.status,'completed');
  assert.equal(recovered.result.imageReceipt.mlxEndpoint,p.mlxEndpoint);
  assert.equal(recovered.result.imageReceipt.planId,p.id);
  assert.ok(fs.existsSync(p.outputFile));
  await f.run(p,async () => assert.fail('completed request must be reused'));
  fs.writeFileSync(p.outputFile,'corrupt');
  await assert.rejects(imageStatus(query));
  const wrong = f.plan('wrong-size');
  const rejected = await f.run(wrong,async (_tool,args) => output(args));
  assert.match(rejected.content[0].text,/image_output_size_mismatch/);
  assert.ok(!fs.existsSync(wrong.outputFile));
});

const limit = {reason:'generation_limit',evidence:'Daily generation limit reached'};
async function approveApi(plan,reserveUsd) {
  const input = {directory:plan.directory,planId:plan.id};
  const response = await executeImage({...input,flowLimit:{...limit,reserveUsd}},()=>assert.fail());
  assert.equal(response.structuredContent.status,'awaiting_api_approval');
  return {...input,apiApproval:{quoteId:response.structuredContent.quoteId,confirmCharge:true,reference:'User approval for '+plan.requestId}};
}

test('Flow always precedes API billing, including legacy tools. Quotes bind one request and do not authorize another',async t=>{
  const model = 'gemini-nano-banana-3';
  const f = fixture(t,{engine:'gemini-image',model,imageSize:'4K'},{reference:'Fixture',maxUsd:1});
  const plan=f.plan('four',{aspectRatio:'16:9'},{reserveUsd:1});
  const summary=imagePlanSummary(plan);
  assert.equal(summary.execution,'host_handoff');
  assert.equal(summary.quote.reserveUsd,0);
  assert.equal(summary.handoff.native,'2K');
  assert.equal(summary.handoff.download,'4K');
  assert.equal(summary.handoff.apiFallback.apiPixels,'5440x3060');
  assert.equal(summary.handoff.apiFallback.outputUsd,0.1134);
  assert.equal((await f.run(plan,()=>assert.fail())).structuredContent.status,'flow_handoff');
  const legacy=await routeLegacyImage('gemini_image_text2img',{imageContext:{directory:f.dir,assetId:'cup',requestId:'cup'},prompt:'Cup'},()=>assert.fail());
  assert.equal(legacy.structuredContent.status,'flow_handoff');
  await assert.rejects(routeLegacyImage('gemini_image_text2img',{prompt:'Cup'},()=>assert.fail()),/context_required/);
  const input={directory:f.dir,planId:plan.id};
  await assert.rejects(executeImage({...input,flowLimit:{...limit,reserveUsd:0.08}},()=>assert.fail()),/quote_required/);
  await assert.rejects(approveApi(plan,0.113401),/quote_required/);
  const approval=await approveApi(plan,0.2);
  await assert.rejects(executeImage({...approval,flowLimit:{...limit,reserveUsd:0.2}},()=>assert.fail()),/approval_scope/);
  await assert.rejects(executeImage({...approval,planId:f.plan('other').id},()=>assert.fail()),/quote_mismatch/);
  await assert.rejects(executeImage({...input,apiApproval:{...approval.apiApproval,confirmCharge:false}},()=>assert.fail()));
  assert.equal(imageStatus({directory:f.dir,requestId:'four'}).status,'not_started');
  fs.mkdirSync(path.dirname(plan.outputFile),{recursive:true});
  fs.writeFileSync(plan.outputFile,png);
  await assert.rejects(executeImage(approval,()=>assert.fail()),/output_exists/);
});

test('expired consent, changed boards and unresolved sibling jobs stop paid dispatch',async t=>{
  const f=fixture(t,{engine:'gemini-image',model:'gemini-nano-banana-3'},{reference:'Fixture',maxUsd:1,maxConcurrent:4});
  const old=config.geminiApiKey;
  config.geminiApiKey='fixture';
  t.after(()=>{config.geminiApiKey=old;});
  const stale=await approveApi(f.plan('old'),0.2);
  fs.appendFileSync(path.join(f.dir,'storyboard/scenes.js'),'\n// newer storyboard revision');
  await assert.rejects(executeImage(stale,()=>assert.fail()),/image_plan_stale/);
  const now=Date.now();
  t.mock.timers.enable({apis:['Date'],now});
  const expired=await approveApi(f.plan('expire'),0.2);
  t.mock.timers.tick(16*60_000);
  await assert.rejects(executeImage(expired,()=>assert.fail()),/image_api_quote_expired/);
  const first=await approveApi(f.plan('first'),0.2);
  const second=await approveApi(f.plan('second'),0.2);
  const lost=await executeImage(first,async()=>{throw new Error('lost connection')});
  assert.equal(lost.structuredContent.status,'submission_unknown');
  assert.throws(()=>f.plan('third'),/image_asset_pending/);
  await assert.rejects(executeImage(second,()=>assert.fail()),/image_asset_pending/);
  const reconcile={directory:f.dir,action:'reconcile',requestId:'first',evidence:'Operator inspected the lost synchronous call'};
  assert.throws(()=>imageStatus({...reconcile,retainReservation:true}),/requires_stopped/);
  const retained=imageStatus({...reconcile,executorStopped:true,retainReservation:true});
  assert.equal(retained.spentUsd,undefined);
  assert.equal(retained.reserveUsd,0.2);
  assert.equal(imageStatus({...reconcile,spentUsd:0.05}).spentUsd,0.05);
  const episode=path.join(f.dir,'data/c/episodes/e');
  fs.mkdirSync(episode,{recursive:true});
  const sibling=planImage({directory:episode,assetId:'cup',requestId:'sibling',operation:'text',args:{prompt:'A cup'}});
  const cross=await approveApi(sibling,0.2);
  cross.apiApproval.reference=first.apiApproval.reference;
  await assert.rejects(executeImage(cross,()=>assert.fail()),/image_api_consent_reused/);
  second.apiApproval.reference=first.apiApproval.reference;
  await assert.rejects(executeImage(second,()=>assert.fail()),/image_api_consent_reused/);
});

test('a Flow upscale quote pins the exact download and can only send an upscale',async t=>{
  const model='gemini-nano-banana-3';
  const f=fixture(t,{engine:'gemini-image',model,imageSize:'4K'});
  const old=config.geminiApiKey;
  config.geminiApiKey='fixture';
  t.after(()=>{config.geminiApiKey=old;});
  const plan=f.plan('upscale',{aspectRatio:'1:1'});
  const original=path.join(f.dir,'original.png');
  const make=color=>execFileSync('ffmpeg',['-y','-v','error','-f','lavfi','-i','color=c='+color+':s=2048x2048','-frames:v','1',original]);
  make('red');
  const base={directory:f.dir,planId:plan.id};
  const {structuredContent:quote}=await executeImage({...base,flowLimit:{reason:'upscale_limit',upscaleSource:original,
    evidence:'4K limit reached',reserveUsd:0.2}},()=>assert.fail());
  assert.equal(quote.operation,'upscale');
  const approved={...base,apiApproval:{quoteId:quote.quoteId,reference:'Approve this upscale',confirmCharge:true}};
  make('blue');
  await assert.rejects(executeImage(approved,()=>assert.fail()),/quote_stale/);
  make('red');
  const {ROUTES}=await import('../dist/handlers.js');
  const post=t.mock.method(globalThis,'fetch',async (_,init)=>{
    const body=JSON.parse(init.body);
    assert.equal(body.generation_config.image_config.task,'upscale');
    assert.equal(body.response_format.image_size,'4K');
    assert.equal(body.input.length,1);
    assert.equal(body.input[0].data,fs.readFileSync(original).toString('base64'));
    return Response.json({model,status:'completed',steps:[{type:'model_output',content:[body.input[0]]}]});
  });
  const mismatch=await ROUTES.image_execute(approved);
  assert.equal(mismatch.structuredContent.status,'failed');
  assert.match(mismatch.structuredContent.error,/image_resolution_mismatch/);
  assert.ok(fs.existsSync(plan.outputFile));
  assert.equal(imageStatus({directory:f.dir,requestId:plan.requestId}).tool,'gemini_image_img2img');
  await assert.rejects(ROUTES.image_execute(approved),/image_request_pending/);
  assert.equal(post.mock.callCount(),1);
});

test('a completed stateless Nano Banana response without an ID saves and settles exactly once', async t => {
  const { ROUTES } = await import('../dist/handlers.js');
  const model = 'gemini-nano-banana-3';
  const f = fixture(t,{engine:'gemini-image',model});
  const old = config.geminiApiKey;
  config.geminiApiKey = 'fixture';
  t.after(()=>{config.geminiApiKey=old;});
  const rendered = execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=5440x3060','-frames:v','1','-f','image2pipe','-vcodec','png','-']);
  const plan = f.plan('no-id',{imageSize:'4K',aspectRatio:'16:9'},{reserveUsd:0.2});
  assert.equal(imagePlanSummary(plan).requestedSize,'4K');
  const usage = {total_input_tokens:344, total_output_tokens:3780, total_thought_tokens:1200,
    output_tokens_by_modality:[{modality:'image',tokens:3780}]};
  const post = t.mock.method(globalThis,'fetch',async (_,init)=>{
    assert.equal(JSON.parse(init.body).store,false);
    return Response.json({model,status:'completed',usage,steps:[
      {type:'thought'}, {type:'model_output',content:[{type:'image',mime_type:'image/png',data:rendered.toString('base64')}]}]});
  });
  const approval = await approveApi(plan,0.20);
  const execute = () => ROUTES.image_execute(approval);
  for (let i=0;i<2;i++) {
    const {structuredContent:result} = await execute();
    assert.equal(result.status,'completed');
    assert.equal(result.requestId,'no-id');
    assert.equal(result.providerId,null);
    assert.deepEqual(result.usage,usage);
  }
  assert.deepEqual(fs.readFileSync(plan.outputFile),rendered);
  assert.equal(post.mock.callCount(),1);
  const job = imageStatus({directory:f.dir,requestId:'no-id'});
  assert.equal(job.spentUsd,0.122916);
  assert.deepEqual(job.apiApproval,approval.apiApproval);
});

test('a completed Gemini interaction with an ID and no model charges usage against the budget', async t=>{
  const {ROUTES} = await import('../dist/handlers.js');
  const f = fixture(t,{engine:'gemini-image',model:'gemini-nano-banana-3'},{reference:'Fixture',maxUsd:0.08});
  const old = config.geminiApiKey;
  config.geminiApiKey = 'fixture';
  t.after(()=>{config.geminiApiKey=old;});
  const rendered = execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=1024x1024','-frames:v','1','-f','image2pipe','-vcodec','png','-']);
  const usage = {total_input_tokens:10,total_output_tokens:1120,total_thought_tokens:5000,
    output_tokens_by_modality:[{modality:'image',tokens:1120}]};
  const post = t.mock.method(globalThis,'fetch',async ()=>Response.json({
    id:'paid',status:'completed',usage,steps:[{type:'model_output',content:[{type:'image',data:rendered.toString('base64')}]}],
  }));
  const plan = f.plan('no-model',{imageSize:'1K'},{reserveUsd:0.04});
  const result = await ROUTES.image_execute(await approveApi(plan,0.04));
  assert.equal(result.structuredContent.status,'completed');
  const job = imageStatus({directory:f.dir,requestId:'no-model'});
  assert.equal(job.providerId,'paid');
  assert.ok(Math.abs(job.spentUsd-0.071115)<1e-10);
  await assert.rejects(executeImage(await approveApi(f.plan('next',{imageSize:'1K'}),0.04),()=>assert.fail()),/image_budget_exceeded/);
  assert.equal(post.mock.callCount(),1);
});

test('Gemini model mismatch preserves usage and the approved reservation without pricing a different model', async t=>{
  const {ROUTES} = await import('../dist/handlers.js');
  const f = fixture(t,{engine:'gemini-image',model:'gemini-nano-banana-3'},{reference:'Fixture',maxUsd:0.20});
  const old = config.geminiApiKey;
  config.geminiApiKey = 'fixture';
  t.after(()=>{config.geminiApiKey=old;});
  const usage = {total_input_tokens:100,total_output_tokens:1120,total_thought_tokens:10,
    output_tokens_by_modality:[{modality:'image',tokens:1120}]};
  const post = t.mock.method(globalThis,'fetch',async ()=>Response.json({
    model:'gemini-3-pro-image',status:'completed',usage,
    steps:[{type:'model_output',content:[{type:'image',data:png.toString('base64')}]}],
  }));
  const plan = f.plan('mismatch',{},{reserveUsd:0.15});
  const result = await ROUTES.image_execute(await approveApi(plan,0.15));
  assert.equal(result.structuredContent.status,'failed');
  const job = imageStatus({directory:f.dir,requestId:'mismatch'});
  assert.deepEqual(job.usage,usage);
  assert.equal(job.spentUsd,undefined);
  assert.equal(fs.existsSync(plan.outputFile),false);
  await assert.rejects(executeImage(await approveApi(f.plan('next',{imageSize:'1K'}),0.15),()=>assert.fail()),/image_budget_exceeded/);
  assert.equal(post.mock.callCount(),1);
});

test('Nano Banana uses saved models, hashes the ordered sources and settles only reported token usage', async t => {
  const { ROUTES } = await import('../dist/handlers.js');
  const { imageCall } = await import('../dist/storyboard.js');
  const model = 'gemini-nano-banana-3';
  const f = fixture(t,{engine:'gemini-image',model},{reference:'Fixture',maxUsd:0.25});
  const source = path.join(f.dir,'input.png'), other = path.join(f.dir,'second.png');
  fs.writeFileSync(source,png);
  fs.writeFileSync(other,png);
  const call = imageCall({directory:f.dir, assetId:'shot-1',inputs:[source,other],width:1088,height:1920,prompt:'Combine the cups',
    outDir:path.join(f.dir,'storyboard'),stem:'cup',what:'fixture'});
  assert.equal(call.args.aspectRatio,'9:16');
  assert.equal(call.tool,'gemini_image_img2img');
  assert.equal(f.plan('zero',{}, {reserveUsd:0}).quote.reserveUsd,0);
  assert.throws(()=>f.plan('wrong',{model:'gemini-nano-banana-2.1'},{reserveUsd:1}),/image_selection_mismatch/);
  const make = id => f.plan(id,{...call.args, imageSize:'4K', background:'transparent'},{operation:'edit',reserveUsd:0.2});
  const rendered = execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=3060x5440','-frames:v','1','-f','image2pipe','-vcodec','png','-']);
  const plan = make('first');
  assert.equal(plan.flow.apiFallback.outputUsd,0.1134);
  assert.deepEqual(Object.keys(plan.inputs).map(file=>path.basename(file)),['input.png','second.png']);
  const old = config.geminiApiKey;
  config.geminiApiKey = 'fixture';
  t.after(()=>{config.geminiApiKey=old;});
  let calls = 0;
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    calls++;
    assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/interactions');
    assert.equal(init.headers['x-goog-api-key'],'fixture');
    const body = JSON.parse(init.body);
    assert.equal(body.model,model);
    assert.deepEqual(body.input.map(row=>row.type),['image','image','text']);
    assert.deepEqual(body.response_format,{type:'image', mime_type:'image/png', aspect_ratio:'9:16', image_size:'4K',background:'transparent'});
    return Response.json({id:'paid-image', model,status:'completed',steps:[
      {type:'user_input',content:body.input},{type:'thought',content:[{type:'image',data:'bad'}]},
      {type:'model_output',content:[{type:'image',mime_type:'image/png',data:rendered.toString('base64')}]}],
      usage:{total_input_tokens:100,total_output_tokens:3780,output_tokens_by_modality:[{modality:'image',tokens:3780}],total_thought_tokens:100}});
  });
  const approval = await approveApi(plan,0.20);
  const execute = () => ROUTES.image_execute(approval);
  const first = await execute();
  assert.equal(first.structuredContent.status,'completed',JSON.stringify(first.content));
  assert.equal((await execute()).structuredContent.providerId,'paid-image');
  assert.equal(calls,1);
  assert.deepEqual(fs.readFileSync(plan.outputFile),rendered);
  assert.equal(imageStatus({directory:f.dir,requestId:'first'}).spentUsd,0.1143);
  assert.ok(!JSON.stringify(first).includes(png.toString('base64')));
  const second = f.plan('next',{},{reserveUsd:0.2});
  await assert.rejects(executeImage(await approveApi(second,0.20),()=>assert.fail()),/image_budget_exceeded/);
});

test('a saved local Ideogram selection plans 4-step snapback edits, composes sheet pictures at 12 and runs through image_execute', async t => {
  const { ROUTES } = await import('../dist/handlers.js');
  const { imageCall } = await import('../dist/storyboard.js');
  const f = fixture(t, { engine: 'ideogram-local', model: 'ideogram-4.6-dev' });
  const source = path.join(f.dir, 'input.png'), face = path.join(f.dir, 'face.png');
  fs.writeFileSync(source, png); fs.writeFileSync(face, png);
  const call = imageCall({ directory: f.dir, assetId: 'shot-1', inputs: [source, face], width: 1088, height: 1920, prompt: 'Two people at a table',
    outDir: path.join(f.dir, 'storyboard'), stem: 'shot', what: 'fixture' });
  assert.equal(call.tool, 'ideogram_local_edit');
  assert.deepEqual([call.args.steps, call.args.snapback, call.args.refImagePaths], [12, false, [face]]);
  const edit = f.plan('edit-1', { imagePath: source, prompt: 'Make the cup blue' }, { operation: 'edit' });
  assert.deepEqual([edit.tool, edit.args.steps, edit.args.snapback, edit.args.model], ['ideogram_local_edit', 4, true, 'ideogram-4.6-dev']);
  const text = f.plan('text-1');
  assert.equal(text.args.steps, 10);
  await assert.rejects(f.run(text, () => assert.fail('must not dispatch')), /image_provider_unconfigured: Ideogram/);
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'ideogram-bin-')), model = path.join(bin, 'model');
  fs.mkdirSync(model);
  fs.writeFileSync(path.join(model, 'model_index.json'), JSON.stringify({ _class_name: 'Ideogram46Pipeline' }));
  fs.writeFileSync(path.join(bin, 'python'), `#!${process.execPath}
const fs = require('node:fs'); const r = JSON.parse(fs.readFileSync(0, 'utf8'));
fs.writeFileSync(r.output, Buffer.from(${JSON.stringify(png.toString('base64'))}, 'base64'));
console.log(JSON.stringify({ width: 1, height: 1 }));`, { mode: 0o755 });
  Object.assign(process.env, { IDEOGRAM46_PYTHON: path.join(bin, 'python'), IDEOGRAM46_MODEL_PATH: model });
  t.after(() => { delete process.env.IDEOGRAM46_PYTHON; delete process.env.IDEOGRAM46_MODEL_PATH; fs.rmSync(bin, { recursive: true, force: true }); });
  const done = await ROUTES.image_execute({ directory: f.dir, planId: edit.id });
  assert.ok(!done.isError, JSON.stringify(done.content));
  assert.equal(done.structuredContent.status, 'completed');
  assert.ok(fs.existsSync(edit.outputFile));
});

test('P0-1: unstaged managed shots require shot_image and revoking camera review blocks reusing a pending Flow handoff', async t => {
  const { createRequire } = await import('node:module');
  t.mock.method(createRequire(import.meta.url)('../../skills/storyboard/references/location-assets.js'), 'requireStoryboardPreviz', () => {});
  const { ROUTES } = await import('../dist/handlers.js');
  const { readBoard } = await import('../dist/storyboard.js');
  const { cameraReviewPacket, recordSceneCameraReview } = await import('../dist/scene-camera-review.js');
  const { intentKey } = await import('../dist/viewer-intent.js');
  const f = fixture(t, { engine: 'gemini-image', model: 'gemini-nano-banana-3', imageSize: '2K' });
  const ep = path.join(f.dir, 'data/c/episodes/e1');
  const boardDir = path.join(ep, 'storyboard');
  fs.mkdirSync(boardDir, { recursive: true });
  const scene = { no: 1, render: { mode: 'generated_video' } };
  const shot = {
    id: 's0001', scene: 1, type: 'points', summary: 'Mina opens the door.',
    shot: { feel: 'Dread', info: 'The lock is broken.', size: 'mcu', angle: 'eye', cameraWork: { technique: 'camera.static', reason: 'Hold on lock.' } },
    visual: {},
  };
  shot.shot.directedFor = shot.shot.intentKey = intentKey(shot, scene);
  const boardSource =
    'window.PRODUCTION = ' + JSON.stringify(f.board) + ';\n' +
    'window.STORY = { authoring: "story-first", shotVideoVersion: 1, language: "en" };\n' +
    'window.STRUCTURE = { version: 1, sequences: [{ id: "q1", title: "Open", purpose: "Start", scenes: [1] }], scenes: ' + JSON.stringify([scene]) + ' };\n' +
    'window.SCENES = ' + JSON.stringify([shot]) + ';\n';
  fs.writeFileSync(path.join(boardDir, 'scenes.js'), boardSource);

  // Counterexample B: unstaged managed shot or storyboard/images target cannot bypass shot_image via generic image_plan.
  assert.throws(() => planImage({ directory: ep, assetId: 's0001', requestId: 'a', operation: 'text', args: { prompt: 'lock' } }), /shot_image_required/);
  assert.throws(() => planImage({ directory: ep, assetId: 'custom', requestId: 'b', operation: 'text', args: { prompt: 'lock', outputPath: path.join(ep, 'storyboard/images'), filename: 'custom.png' } }), /shot_image_required/);

  // Without a ready camera review, shot_image refuses.
  await assert.rejects(ROUTES.shot_image({ path: boardDir, id: 's0001', frame: 'start', prompt: 'Close view of broken lock.' }), /camera_review_required/);

  // Counterexample A: obtain a ready camera review and Flow handoff via shot_image, then revoke the review to needs_changes.
  const reviewBoard = readBoard(boardDir).win;
  const initialPacket = cameraReviewPacket(ep, reviewBoard, 1);
  recordSceneCameraReview(ep, reviewBoard, 1, initialPacket.revision, {
    reviewer: 'Independent QA', independent: true, verdict: 'ready',
    assessments: [{ shotIds: ['s0001'], observation: 'Lock visible.', alternative: 'Wider door.', reason: 'Focus on latch.' }],
  });
  const shotRes = await ROUTES.shot_image({ path: boardDir, id: 's0001', frame: 'start', prompt: 'Close view of broken lock.' });
  const planId = shotRes.content[0].text.match(/"planId":"([a-f0-9]{64})"/)?.[1];
  assert.ok(planId, shotRes.content[0].text);
  const beforeRevoke = await ROUTES.image_execute({ directory: ep, planId });
  assert.equal(beforeRevoke.structuredContent?.status, 'flow_handoff');

  // Revoke camera review to needs_changes without changing the board.
  const revokedPacket = cameraReviewPacket(ep, reviewBoard, 1);
  recordSceneCameraReview(ep, reviewBoard, 1, revokedPacket.revision, {
    reviewer: 'Independent QA', independent: true, verdict: 'needs_changes',
    assessments: [{ shotIds: ['s0001'], observation: 'Angle hides latch.', alternative: 'Low angle.', reason: 'Re-stage first.' }],
  });
  await assert.rejects(ROUTES.image_execute({ directory: ep, planId }), /camera_review_required/);
});
