import {test} from 'node:test';
import assert from 'node:assert/strict';
import {text2ImageSchema,img2ImgSchema} from '../dist/image-client.js';
import {encodeOpenAI,requestImage,decodeReply} from '../dist/openai-transport.js';
import {assertImageModelAvailable} from '../dist/image-models.js';
import {config} from '../dist/config.js';
import {png} from './workflow-fixture.mjs';
const model='gpt-image-2.6-sunburst';
const b64=png.toString('base64');
const target={kind:'dataUrl',value:'data:image/png;base64,'+b64,role:'target'};
const common={model,prompt:'Change the sky.',quality:'max'};
test('exact model capabilities and custom sizes reject unsupported options before encoding',()=>{
  for(const m of ['gpt-image-2.5-sunburst','gpt-image-2.5-flare','gpt-image-2.6-sunburst','gpt-image-2.6-flare',
    'gpt-image-2.5-sunburst-2026-09-08','gpt-image-2.5-flare-2026-09-08']){
    const args=text2ImageSchema.parse({...common,model:m,size:'3840x2160'});
    assert.equal(encodeOpenAI(args,false).body.model,m);
  }
  for(const fields of [{model:'gpt-image-2'},{size:'3840x2176'},{model:'gpt-image-2.5-flare',complexity:'low'},
    {model:'gpt-image-2.5-flare',outputFormat:'svg'},{mode:'batch'},{partialImages:2},{n:11},{outputFormat:'gif',stream:true},
    {prompt:'x'.repeat(32001)},{outputFormat:'svg',n:2},{model:'gpt-image-2.6-sunburst-2099-01-01'}]){
    assert.equal(text2ImageSchema.safeParse({...common,...fields}).success,false,JSON.stringify(fields).slice(0,80));
  }
  assert.throws(()=>assertImageModelAvailable('gpt-image-2-2026-04-21',new Date('2027-02-10')),/retired/);
});
test('JSON and multipart edits preserve zero values, ordered roles, individual file parts and markup',async()=>{
  const a=img2ImgSchema.parse({...common,outputFormat:'webp',outputCompression:0,complexity:'low',sources:[target,{...target,role:'guide'}],
    markup:{kind:target.kind,value:target.value}});
  const json=encodeOpenAI(a,true);
  assert.equal(json.route,'/images/edits');assert.equal(json.body.output_compression,0);
  assert.equal(json.body.store,false);
  assert.deepEqual(json.body.markup,{image_url:target.value});
  const form=encodeOpenAI({...a,encoding:'multipart'},true).body;
  assert.equal(form.getAll('image[]').length,2);
  assert.equal(form.get('output_compression'),'0');
  assert.deepEqual(Buffer.from(await form.get('markup').arrayBuffer()),png);
  assert.equal(form.has('store'),false);
  const legacy=img2ImgSchema.parse({...common,sourceImagesBase64:[b64]});
  assert.equal(encodeOpenAI(legacy,true).body.get('image').type,'image/png');
  for(const fields of [{inputFidelity:'high'},{maskBase64:b64},{sourceImagesBase64:[b64]},{api:'responses'}])
    assert.equal(img2ImgSchema.safeParse({...a,...fields}).success,false);
});
test('Responses conversation and selected item use distinct fields and reject ambiguous tool outputs',()=>{
  const a=img2ImgSchema.parse({...common,api:'responses',responses:{model:'mainline',action:'edit',store:true,maxOutputTokens:100},
    continuation:{kind:'response',index:0,requestId:'first'}});
  const body=encodeOpenAI(a,true,{response:'resp_first'}).body;
  assert.equal(body.previous_response_id,'resp_first');
  assert.equal(body.tools[0].n,undefined);
  assert.equal(body.tools[0].model,model);
  assert.equal(body.max_tool_calls,1);
  const item=encodeOpenAI(a,true,{item:'ig_first'}).body;
  assert.deepEqual(item.input[1],{type:'item_reference',id:'ig_first'});
  const call={type:'image_generation_call',id:'ig_a',result:b64,status:'completed'};
  for(const output of [[],[call,call],[{...call,status:'failed'}],[{...call,action:'generate'}]]){
    assert.equal(decodeReply(a,{id:'resp_id',status:'completed',output}).success,false);
  }
});
test('fragmented SSE deduplicates previews, requires completion and drops interrupted preview-only streams',async t=>{
  const oldKey=config.openaiApiKey,oldFetch=globalThis.fetch;
  t.after(()=>{config.openaiApiKey=oldKey;globalThis.fetch=oldFetch;});
  config.openaiApiKey='test-only';
  const a=text2ImageSchema.parse({...common,stream:true,partialImages:2}),wire=encodeOpenAI(a,false);
  const events=[{type:'image_generation.partial_image',partial_image_index:0,b64_json:b64}];
  const seen=[];
  globalThis.fetch=async()=>new Response(new ReadableStream({start(c){
    const str=[events[0],...events].map(x=>'data: '+JSON.stringify(x)+'\r\n\r\n').join('');
    for(let i=0;i<str.length;i+=5)c.enqueue(Buffer.from(str.slice(i,i+5)));
    c.close();
  }}));
  assert.equal((await requestImage(a,wire,x=>seen.push(x))).success,false);
  assert.equal(seen.length,1);
  events.push({type:'image_generation.completed',b64_json:b64});
  assert.equal((await requestImage(a,wire)).success,true);
});
