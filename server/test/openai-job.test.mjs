import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {setupProject,png} from './workflow-fixture.mjs';
import {config} from '../dist/config.js';
import {assertShotOutputOrigin,planImage,imagePlanSummary,executeImage,imageStatus,routeLegacyImage} from '../dist/image-routing.js';
import {imageBatch} from '../dist/openai-batch.js';
import {imageAccess,imageFiles} from '../dist/openai-resources.js';
import {imageTransaction} from '../dist/image-state.js';
import {ROUTES} from '../dist/handlers.js';

const b64=png.toString('base64'), data=[{b64_json:b64}];
const generation={data,usage:{input_tokens_details:{text_tokens:10,image_tokens:0},output_tokens:200}};
const json=(v,id='req_x')=>Response.json(v,{headers:{'x-request-id':id}});
function fixture(t,model='gpt-image-2.6-sunburst'){
  const directory=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'sf-openai-')));
  const previous=[config.openaiApiKey,globalThis.fetch,process.env.OPENAI_PROJECT_ID,process.env.OPENAI_ORG_ID];
  const calls=[];
  config.openaiApiKey='test-only';
  process.env.OPENAI_PROJECT_ID='proj_example';process.env.OPENAI_ORG_ID='org_example';
  const image={engine:'gpt-image',model,quality:'high'};
  setupProject(directory,{image});
  const auth={reference:'fixture',maxUsd:10,maxAttempts:10,maxConcurrent:1,openai:{project:'proj_example',files:true,storage:true,
    batch:true,maxBatchItems:3,background:true,responses:['mainline'],maxOutputTokens:1000,reservePerOutputUsd:0.1,secondaryReserveUsd:0.2,maxOutputs:4}};
  fs.writeFileSync(path.join(directory,'.social-flow/image-authorization.json'),JSON.stringify(auth));
  const input=path.join(directory,'input.png');
  fs.writeFileSync(input,png);
  const target={kind:'path',value:input,role:'target'};
  const plan=(requestId,args={},operation='text',assetId='cup',reserveUsd=1)=>planImage({
    directory,assetId,requestId,reserveUsd,operation,args:{prompt:'private prompt',...args}});
  const run=p=>ROUTES.image_execute({directory,planId:p.id});
  const status=(requestId,action='read',extra={})=>imageStatus({directory,requestId,action,...extra});
  const respond=fn=>{globalThis.fetch=async(url,options)=>{calls.push(url);return fn(url.slice('https://api.openai.com/v1'.length),options);};};
  respond(()=>json(generation));
  t.after(()=>{
    fs.rmSync(directory,{recursive:true,force:true});
    [config.openaiApiKey,globalThis.fetch]=previous;
    for(const [name,value] of [['OPENAI_PROJECT_ID',previous[2]],['OPENAI_ORG_ID',previous[3]]])
      if(value===undefined)delete process.env[name];else process.env[name]=value;
  });
  return {directory,plan,run,calls,respond,status,target,input};
}

test('managed OpenAI slots keep secrets private, reject budget gaps and replay every verified output',async t=>{
  const f=fixture(t);
  await assert.rejects(routeLegacyImage('gpt_image_text2img',{prompt:'x',savePath:'/tmp/test.png'},()=>assert.fail()),/image_context_required/);
  assert.throws(()=>f.plan('low',{n:3},'text','cup',0.15),/reservation_floor/);
  const p=f.plan('two',{n:2});
  const publicPlan=fs.readFileSync(path.join(f.directory,'.work/image-routing/plans',p.id+'.json'),'utf8');
  assert.doesNotMatch(publicPlan+JSON.stringify(imagePlanSummary(p)),/private prompt/);
  f.respond(()=>json({...generation,data:[...data,...data]}));
  const r=await f.run(p);
  assert.equal(r.structuredContent.status,'completed',JSON.stringify(r));
  assert.equal(r.structuredContent.outputs.length,2);
  assert.equal(r.structuredContent.output,null);assert.equal(r.structuredContent.outputPath,null);
  assert.match(r.structuredContent.outputs[1].path,/two-02.png$/);
  assert.throws(()=>assertShotOutputOrigin(f.directory,p.openai.paths[1]),/shot_image_origin_mismatch/);
  assert.doesNotMatch(JSON.stringify(f.status('two')),/private prompt|b64_json|encrypted_edit_state/);
  assert.equal((await f.run(p)).structuredContent.outputs.length,2);
  fs.writeFileSync(p.openai.paths[1],Buffer.concat([png,Buffer.from('different')]));
  await assert.rejects(f.run(p),/cached_output_changed/);
  assert.equal(f.calls.length,1);
});

test('managed shots are rechecked on direct calls, execution and batch submission before billing',async t=>{
  const f=fixture(t,'gpt-image-2.5-sunburst'),directory=f.directory;
  const pending=f.plan('draft',{},'text','roof12-start'),batch=f.plan('roof',{mode:'batch'},'text','roof12-end');
  const {batchKey}=await imageBatch({action:'plan',directory,planIds:[batch.id]});
  fs.mkdirSync(path.join(directory,'storyboard'),{recursive:true});
  fs.writeFileSync(path.join(directory,'storyboard/scenes.js'),'window.STORY={authoring:"story-first"};window.SCENES=[{id:"s0001"}];window.SB_DOC={props:[{id:"cup"}]}');
  const imageContext={directory,assetId:'cup',requestId:'direct',reserveUsd:1};
  await assert.rejects(routeLegacyImage('gpt_image_img2img',{imageContext,prompt:'edit',sources:[f.target],
    savePath:path.join(directory,'storyboard/frames/edit.png')},()=>assert.fail('dispatched')),/shot_image_required/);
  await assert.rejects(f.run(pending),/shot_image_required/);
  await assert.rejects(imageBatch({action:'submit',directory,batchKey}),/shot_image_required/);
  assert.equal(f.calls.length,0);
  const board=path.join(directory,'storyboard/scenes.js'),source=fs.readFileSync(board);
  fs.unlinkSync(board);
  f.respond(url=>{
    assert.equal(url,'/files');
    fs.writeFileSync(board,source);
    return json({id:'file-input',purpose:'batch'});
  });
  await assert.rejects(imageBatch({action:'submit',directory,batchKey}),/shot_image_required/);
  assert.equal(f.calls.length,1);
  assert.equal(f.status('roof').spentUsd,0);
});

test('v1 in-flight job blocks v2 migration until the old writer finishes',async t=>{
  const f=fixture(t),p=f.plan('new'),dir=f.directory;
  const old={requestId:'old',planId:'legacy',assetId:'lamp',tool:'image_local_generate',outputFile:'old.png',
    reserveUsd:0,status:'submitting',updatedAt:new Date().toISOString()};
  imageTransaction(dir,0,state=>{state.jobs.old=old;});
  assert.throws(()=>imageTransaction(dir,0,state=>{state.jobs.another={...old,openai:{scope:'s',paths:[]}};}),/state_busy/);
  imageTransaction(dir,0,state=>{assert.equal(state.version,1);state.jobs.old.status='completed';});
  assert.equal((await f.run(p)).structuredContent.status,'completed');
  assert.ok(fs.existsSync(path.join(dir,'.work/image-routing/state.v1.json')));
});

test('ambiguous pre-header failure holds a reservation until operator reconciliation and never resends',async t=>{
  const f=fixture(t),p=f.plan('unknown');
  f.respond(()=>{throw new Error('connection lost');});
  assert.equal((await f.run(p)).structuredContent.status,'submission_unknown');
  await assert.rejects(f.run(p),/request_pending/);
  await assert.rejects(f.run(f.plan('next')),/concurrency_limit/);
  const released=f.status('unknown','reconcile',{executorStopped:true,retainReservation:true,evidence:'checked receipt manually'});
  assert.equal(released.status,'failed');assert.equal(released.spentUsd,undefined);
  assert.equal(released.reserveUsd,1);
  f.respond(()=>json(generation));
  assert.equal((await f.run(f.plan('next'))).structuredContent.status,'completed');
  assert.equal(f.calls.length,2);
});

test('ordered mixed locators, local digests, scope and private encrypted state govern follow-ups',async t=>{
  const f=fixture(t);
  assert.throws(()=>f.plan('bad',{sources:[{...f.target,role:'guide'},f.target]},'edit'),/only edit target/);
  assert.throws(()=>f.plan('bad',{sources:[{kind:'https',value:'https://example.com/x',role:'reference'}]},'edit'),/Invalid enum value|invalid_value|https/);
  const p=f.plan('capture',{continuation:{kind:'capture'}});
  f.respond(()=>json({data:[{...data[0],encrypted_edit_state:'private-state'}]}));
  await f.run(p);
  assert.doesNotMatch(JSON.stringify(f.status('capture')),/private-state/);
  const args={continuation:{kind:'state',requestId:'capture',index:0}};
  const next=f.plan('state',args,'edit');
  f.respond((url,o)=>{
    const body=JSON.parse(o.body);
    assert.equal(url,'/images/edits');assert.equal(body.encrypted_edit_state,'private-state');
    assert.equal(body.images[0].image_url,'data:image/png;base64,'+b64);
    return json(generation);
  });
  assert.equal((await f.run(next)).structuredContent.status,'completed');
  process.env.OPENAI_PROJECT_ID='other';
  assert.throws(()=>f.plan('wrong',args,'edit'),/project_mismatch/);
  process.env.OPENAI_PROJECT_ID='proj_example';
  fs.writeFileSync(p.outputFile,Buffer.concat([png,Buffer.from('drift')]));
  assert.throws(()=>f.plan('drift',args,'edit'),/parent_changed/);
});

test('stored edit uses x-request-id and no fresh image. Source drift stops the first submission',async t=>{
  const f=fixture(t),p=f.plan('save',{sources:[f.target],continuation:{kind:'save'}},'edit');
  fs.appendFileSync(f.input,'mutated');
  await assert.rejects(f.run(p),/plan_stale/);
  assert.equal(f.calls.length,0);fs.writeFileSync(f.input,png);
  await f.run(p);
  const next=f.plan('follow',{continuation:{kind:'stored',requestId:'save',index:0}},'edit');
  f.respond((_url,o)=>{
    const body=JSON.parse(o.body);assert.equal(body.previous_request_id,'req_x');assert.equal(body.store,true);
    assert.equal(body.images,undefined);return json(generation,'req_follow');
  });
  assert.equal((await f.run(next)).structuredContent.status,'completed');
});

test('Responses background keeps the mainline and image IDs separate, refresh and deletion never regenerate',async t=>{
  const f=fixture(t),p=f.plan('bg',{api:'responses',responses:{model:'mainline',action:'generate',store:true,maxOutputTokens:500},mode:'background'});
  f.respond((url,o)=>{
    if(o.method==='POST'){
      const body=JSON.parse(o.body);
      assert.equal(body.model,'mainline');assert.equal(body.background,true);assert.equal(body.tools[0].model,p.args.model);
      return json({id:'resp_a',status:'queued'});
    }
    assert.equal(url,'/responses/resp_a');
    return o.method==='DELETE'?json({id:'resp_a',deleted:true}):json({id:'resp_a',status:'completed',output:[
      {type:'image_generation_call',id:'ig_a',status:'completed',result:b64}]});
  });
  assert.equal((await f.run(p)).structuredContent.status,'pending');
  const done=await f.status('bg','refresh');
  assert.equal(done.status,'completed');assert.equal(done.openai.itemId,'ig_a');assert.equal(done.spentUsd,undefined);
  assert.equal((await f.status('bg','delete')).openai.deleted,true);
  assert.equal(f.calls.length,3);
});

const streamArgs=store=>({api:'responses',stream:true,responses:{model:'mainline',action:'generate',store,maxOutputTokens:500}});
const created={type:'response.created',response:{id:'resp_stream'}};
const completed={type:'response.completed',response:{id:'resp_stream',status:'completed',output:[
  {type:'image_generation_call',id:'ig_stream',status:'completed',result:b64}]}};
const stream=(...events)=>new Response(events.map(e=>'data: '+JSON.stringify(e)+'\n\n').join(''));

test('a busy state writer cannot drop the final stream event or a stored recovery ID',async t=>{
  const f=fixture(t),lock=path.join(f.directory,'.work/image-routing/state.lock');
  for(const key of ['complete','interrupted']){
    const p=f.plan(key,streamArgs(true),'text',key);
    f.respond((url,o)=>{
      if(o.method==='GET'){
        assert.equal(url,'/responses/resp_stream');
        return json(completed.response);
      }
      fs.writeFileSync(lock,'test');
      return key==='complete'?stream(created,completed):stream(created);
    });
    await assert.rejects(f.run(p),/image_state_busy/);
    fs.rmSync(lock);
    assert.throws(()=>f.status(key,'reconcile',{spentUsd:0,evidence:'connection closed'}),/refresh_delivery_first/);
    const recovered=await f.status(key,'refresh');
    assert.equal(recovered.openai.responseId,'resp_stream');
    if(key==='complete')assert.equal(recovered.status,'completed');
    else{
      assert.throws(()=>f.status(key,'reconcile',{executorStopped:true,retainReservation:true,evidence:'interrupted'}),/stopped_stateless/);
      assert.equal((await f.status(key,'refresh')).status,'completed');
    }
  }
  assert.equal(f.calls.length,3);
});

test('unstored interrupted Responses free a stopped slot while retaining the charge',async t=>{
  const f=fixture(t),p=f.plan('unstored',streamArgs(false));
  f.respond(()=>stream(created));
  await f.run(p);
  assert.equal(f.status('unstored').openai.responseId,'resp_stream');
  await assert.rejects(f.status('unstored','refresh'),/refresh_unsupported/);
  const job=f.status('unstored','reconcile',{executorStopped:true,retainReservation:true,evidence:'connection closed'});
  assert.equal(job.status,'failed');assert.equal(job.reserveUsd,1);assert.equal(job.spentUsd,undefined);
  f.respond(()=>json(generation));
  assert.equal((await f.run(f.plan('next'))).structuredContent.status,'completed');
  assert.equal(f.calls.length,2);
});

test('malformed Batch replies hold the reserve without blocking valid siblings or nullable prompts',async t=>{
  const f=fixture(t,'gpt-image-2.5-flare');
  const plans=['malformed','nullable','valid'].map(key=>f.plan(key,{mode:'batch'},'text',key));
  const {batchKey}=await imageBatch({action:'plan',directory:f.directory,planIds:plans.map(p=>p.id)});
  const call=action=>imageBatch({action,directory:f.directory,batchKey});
  f.respond(url=>{
    if(url==='/files')return json({id:'file-input',purpose:'batch'});
    if(url==='/batches')return json({id:'batch_a'});
    if(url==='/batches/batch_a')return json({id:'batch_a',input_file_id:'file-input',status:'completed',output_file_id:'file-output'});
    if(url==='/files/file-output/content')return new Response(plans.map((p,i)=>JSON.stringify({custom_id:p.id,
      response:{status_code:200,request_id:'req_'+i,body:[{data:'invalid'},{data:[{b64_json:b64,revised_prompt:null}]},generation][i]}})).join('\n'));
    assert.fail(url);
  });
  await call('submit');
  await call('refresh');
  const failed=f.status('malformed');
  assert.equal(failed.status,'failed');assert.equal(failed.providerId,'req_0');assert.equal(failed.evidence,'image_batch_invalid_response');
  assert.equal(failed.spentUsd,undefined);assert.equal(failed.reserveUsd,1);
  for(const key of ['nullable','valid'])assert.equal(f.status(key).status,'completed');
});

test('Batch claims every member once, adopts a lost acknowledgement and joins reverse-order output by ID',async t=>{
  const f=fixture(t,'gpt-image-2.5-flare');
  const plans=['one','two'].map(key=>f.plan(key,{mode:'batch'},'text',key));
  const call=(action,extra)=>imageBatch({action,directory:f.directory,...extra});
  const {batchKey}=await call('plan',{planIds:plans.map(p=>p.id)});
  const remote={id:'batch_1',input_file_id:'file-batch',metadata:{social_flow:batchKey},status:'completed',output_file_id:'file-output'};
  f.respond((url,o)=>{
    if(url==='/files'){
      assert.equal(o.body.get('purpose'),'batch');assert.equal(o.body.get('file').name,batchKey+'.jsonl');
      return json({id:'file-batch',purpose:'batch'});
    }
    if(url==='/batches')throw new Error('ack lost');
    if(url==='/batches?limit=100')return json({has_more:true,last_id:'batch_100',data:Array.from({length:100},(_,i)=>({id:'batch_'+i}))});
    if(url==='/batches?limit=100&after=batch_100')return json({has_more:false,data:[remote]});
    if(url==='/batches/batch_1')return json(remote);
    if(url==='/files/file-output/content')return new Response([...plans].reverse().map(p=>JSON.stringify({
      custom_id:p.id,response:{status_code:200,body:generation,request_id:'req_'+p.requestId}})).join('\n'));
    assert.fail(url);
  });
  await assert.rejects(call('submit',{batchKey}),/submission_unknown/);
  await assert.rejects(call('submit',{batchKey}),/already_claimed/);
  for(const charge of [{retainReservation:true},{spentUsd:0}]){
    assert.throws(()=>f.status('one','reconcile',{executorStopped:true,evidence:'lost acknowledgement',...charge}),/use_batch_status/);
  }
  assert.equal((await call('refresh',{batchKey})).status,'completed');
  assert.equal(f.status('one').providerId,'req_one');assert.equal(f.status('two').providerId,'req_two');
  assert.equal(f.calls.filter(url=>url.endsWith('/batches')).length,1);
});

test('OpenAI diagnostic and verified file registration never grant ownership of caller files',async t=>{
  const f=fixture(t);
  f.respond(url=>url==='/models'?json({data:[{id:'gpt-image-2.6-flare'}]}):
    url.endsWith('content')?new Response(png):json({id:'file-a',purpose:'vision',bytes:png.length}));
  assert.deepEqual((await imageAccess({})).visible,['gpt-image-2.6-flare']);
  const args={directory:f.directory,assetId:'cup',fileId:'file-a',confirm:true};
  const receipt=await imageFiles({...args,action:'register',path:f.input});
  assert.equal(receipt.owned,false);
  await assert.rejects(imageFiles({...args,action:'delete'}),/delete_denied/);
  f.plan('reused',{sources:[{role:'target',kind:'fileId',value:'file-a'}]},'edit');
  assert.equal(f.calls.length,3);
});

test('a paid reply survives a busy state writer and recovers offline once',async t=>{
  const f=fixture(t),p=f.plan('paid'),lock=path.join(f.directory,'.work/image-routing/state.lock');
  f.respond(()=>{fs.writeFileSync(lock,'test');return json(generation);});
  await assert.rejects(f.run(p),/image_state_busy/);
  fs.rmSync(lock);
  config.openaiApiKey='';
  assert.equal((await f.status('paid','refresh')).status,'completed');
  assert.equal((await f.status('paid','refresh')).status,'completed');
  assert.equal(f.calls.length,1);
});
test('a second batch operator cannot cancel, refresh or abandon a live submit',async t=>{
  const f=fixture(t,'gpt-image-2.5-sunburst'),p=f.plan('one',{mode:'batch'});
  const {batchKey}=await imageBatch({action:'plan',directory:f.directory,planIds:[p.id]});
  const op=action=>imageBatch({action,directory:f.directory,batchKey});
  let wait,ready;
  const entered=new Promise(resolve=>{ready=resolve;});
  const resume=new Promise(resolve=>{wait=resolve;});
  f.respond(async url=>{
    if(url==='/files')return json({purpose:'batch',id:'file-input'});
    if(url==='/batches'){ready();await resume;return json({id:'batch_a'});}
    assert.fail(url);
  });
  const submission=op('submit');await entered;
  try{
    for(const action of ['refresh','cancel','abandonUpload','submit'])await assert.rejects(op(action),/image_resource_busy/);
  }finally{wait();}
  assert.equal((await submission).batchId,'batch_a');
  assert.equal((await op('read')).batchId,'batch_a');
  assert.equal(f.calls.length,2);
});
test('provider echo mismatch and error payloads do not disclose private data or claim valid output',async t=>{
  const f=fixture(t);
  f.respond(()=>json({...generation,model:'gpt-image-2.6-flare',usage:{...generation.usage,secret:'private strings'}}));
  const mismatch=await f.run(f.plan('wrong'));
  assert.equal(mismatch.isError,true);assert.equal(mismatch.structuredContent.output,null);
  assert.doesNotMatch(JSON.stringify(mismatch),/private strings/);
  assert.equal(f.status('wrong').spentUsd,undefined);
  f.respond(()=>Response.json({error:{message:'do not repeat this',code:'blocked'}},{status:400}));
  const denied=await f.run(f.plan('denied'));
  assert.equal(denied.structuredContent.status,'failed');
  assert.doesNotMatch(JSON.stringify(denied),/do not repeat this/);
});
test('unacknowledged upload reconciles by exact filename and is abandoned only by explicit action',async t=>{
  const f=fixture(t,'gpt-image-2.5-flare'),p=f.plan('orphan',{mode:'batch'});
  const {batchKey,definition}=await imageBatch({action:'plan',directory:f.directory,planIds:[p.id]});
  const op=action=>imageBatch({action,directory:f.directory,batchKey});
  f.respond(url=>{
    if(url==='/files')throw new Error('lost upload acknowledgement');
    if(url.startsWith('/files?'))return json({data:[{id:'file-orphan',filename:batchKey+'.jsonl',bytes:definition.length}]});
    if(url.startsWith('/batches?'))return json({data:[]});
    if(url==='/files/file-orphan')return json({id:'file-orphan',deleted:true});
    assert.fail(url);
  });
  await assert.rejects(op('submit'),/submission_unknown/);
  assert.equal((await op('refresh')).status,'upload_recovered');
  assert.equal(f.status('orphan').spentUsd,undefined);
  assert.equal((await op('abandonUpload')).status,'upload_abandoned');
  assert.equal(f.status('orphan').spentUsd,0);
});

for(const rejected of ['/files','/batches']){
  test('definitive '+rejected+' rejection releases the whole group and refresh never resubmits',async t=>{
    const f=fixture(t,'gpt-image-2.5-flare');
    const keys=['a','b','c'];
    const compile=suffix=>imageBatch({action:'plan',directory:f.directory,planIds:
      keys.map(k=>f.plan(k+suffix,{mode:'batch'},'text',k).id)});
    const {batchKey}=await compile('1');
    const call=action=>imageBatch({action,directory:f.directory,batchKey});
    const lock=path.join(f.directory,'.work/image-routing/state.lock');
    f.respond(url=>{
      if(url===rejected){
        if(rejected==='/batches')fs.writeFileSync(lock,'busy');
        return Response.json({error:{code:'bad_input',message:'private prompt'}},{status:400,headers:{'x-request-id':'req_bad'}});
      }
      if(url==='/files')return json({purpose:'batch',id:'file-input'});
      assert.fail(url);
    });
    await assert.rejects(call('submit'),rejected==='/files'?/openai_http_400_bad_input/:/image_state_busy/);
    if(rejected==='/batches')fs.rmSync(lock);
    assert.equal((await call('refresh')).status,'rejected');
    await assert.rejects(call('submit'),/already_claimed/);
    for(const k of keys){
      const job=f.status(k+'1');
      assert.equal(job.status,'failed');assert.equal(job.providerId,'req_bad');
      assert.equal(job.evidence,'openai_http_400_bad_input');assert.equal(job.spentUsd,0);
    }
    assert.equal(f.calls.length,rejected==='/files'?1:2);
    const retry=await compile('2');
    f.respond(url=>url==='/files'?json({purpose:'batch',id:'file-next'}):json({id:'batch_next'}));
    assert.equal((await imageBatch({action:'submit',directory:f.directory,batchKey:retry.batchKey})).status,'pending');
  });
}

test('a temporarily invisible submitted batch keeps its reservation and cannot be abandoned',async t=>{
  const f=fixture(t,'gpt-image-2.5-sunburst'),p=f.plan('submitted',{mode:'batch'});
  const {batchKey}=await imageBatch({action:'plan',directory:f.directory,planIds:[p.id]});
  const call=action=>imageBatch({action,directory:f.directory,batchKey});
  f.respond(url=>{
    if(url==='/files')return json({purpose:'batch',id:'file-existing'});
    if(url==='/batches')return Response.json({error:{}},{status:503});
    if(url.startsWith('/batches?'))return json({data:[],has_more:false});
    assert.fail(url);
  });
  await assert.rejects(call('submit'),/submission_unknown/);
  await assert.rejects(call('refresh'),/batch_no_id/);
  await assert.rejects(call('abandonUpload'),/not_orphaned/);
  assert.equal((await call('read')).submissionStarted,true);
  assert.equal(f.status('submitted').spentUsd,undefined);
  assert.equal(f.status('submitted').reserveUsd,1);
  assert.equal(f.calls.length,3);
});

test('a local write conflict can recover a staged group without buying any further outputs',async t=>{
  const f=fixture(t),p=f.plan('later',{n:4});
  f.respond(()=>{
    fs.mkdirSync(path.dirname(p.outputFile),{recursive:true});
    fs.writeFileSync(p.openai.paths[1],'unrelated');
    return json({data:Array(4).fill(data[0])});
  });
  const pending=await f.run(p);
  assert.equal(pending.structuredContent.status,'pending');
  assert.equal(fs.readFileSync(p.openai.paths[1],'utf8'),'unrelated');
  fs.rmSync(p.openai.paths[1]);
  imageTransaction(f.directory,undefined,state=>{state.jobs.later.status='submission_unknown';});
  const results=await Promise.allSettled([f.status('later','refresh'),f.status('later','refresh')]);
  assert.ok(results.some(r=>r.status==='fulfilled'&&r.value.status==='completed'));
  for(const r of results)if(r.status==='rejected')assert.match(r.reason.message,/resource_busy/);
  assert.equal(f.status('later').openai.outputs.length,4);
  assert.equal(f.status('later').result.structuredContent.outputPath,null);
  assert.equal(f.calls.length,1);
});
