import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { deflateSync } from 'node:zlib';
import { buildGeminiImageBody, generateGeminiImage, geminiImageSchema, geminiEditSchema, pngChecksum, GEMINI_IMAGE_MODELS, GEMINI_IMAGE_SPECS } from '../dist/gemini-image.js';
import { config } from '../dist/config.js';
import { png } from './workflow-fixture.mjs';
import { imageQuote, imageUsageUsd } from '../dist/image-pricing.js';
import { priceOf } from '../dist/usage-ledger.js';

test('Nano Banana validates model-specific sizes, transparency, sources and output rates',()=>{
  const prices = new Map(readFileSync(new URL('../../skills/autoproduce/references/prices.tsv',import.meta.url),'utf8')
    .split('\n').map(row=>row.split('\t')).map(([key,,usd])=>[key,Number(usd)]));
  for (const model of GEMINI_IMAGE_MODELS) {
    for (const imageSize of Object.keys(GEMINI_IMAGE_SPECS[model].outputTokens)) {
      const args = geminiImageSchema.parse({model,prompt:'A cup.',imageSize});
      const body = buildGeminiImageBody(args);
      assert.deepEqual(body.input,[{type:'text',text:'A cup.'}]);
      assert.equal(body.store,false);
      assert.equal(prices.get(priceOf('gemini_image_text2img',args).key),imageQuote('gemini-image',model,1,imageSize).outputUsd);
    }
    assert.equal(imageUsageUsd(model,{total_output_tokens:1,total_input_tokens:5}),undefined);
  }
  assert.throws(()=>geminiImageSchema.parse({model:'gemini-nano-banana-2.1',prompt:'Edit.',background:'transparent'}));
  assert.throws(()=>geminiImageSchema.parse({model:'gemini-3-pro-image',prompt:'Edit.',imageSize:'8K'}));
  assert.throws(()=>geminiEditSchema.parse({model:'gemini-3.1-flash-lite-image',prompt:'Edit.',imagePath:'a',refImagePaths:['b']}));
});

test('a billed image with malformed metadata, partial rows or extra frames keeps usage without publishing a file',async t=>{
  const outputPath = mkdtempSync(join(tmpdir(),'gemini-invalid-'));
  const old = config.geminiApiKey;
  config.geminiApiKey = 'fixture';
  t.after(()=>{config.geminiApiKey=old;rmSync(outputPath,{recursive:true,force:true});});
  const args = geminiImageSchema.parse({outputPath,filename:'cup.png',prompt:'A cup.'});
  const usage = {total_input_tokens:100,total_output_tokens:1120};
  // A complete zlib stream and valid CRCs, but only one of two declared rows.
  const partial = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAACCAQAAAAziH6sAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
  const valid = png.toString('base64');
  const badCrc = Buffer.from(png);
  badCrc[badCrc.length - 13] ^= 1;
  const steps = data => [{type:'model_output',content:[{type:'image',data}]}];
  const compressed = png.subarray(41,-16);
  const makeChunk = (type,data) => {
    const chunk = Buffer.alloc(12+data.length);
    chunk.writeUInt32BE(data.length);
    chunk.write(type,4);
    data.copy(chunk,8);
    chunk.writeUInt32BE(pngChecksum(chunk.subarray(4,-4)),chunk.length-4);
    return chunk;
  };
  const changed = data => ({steps:steps(Buffer.concat([png.subarray(0,33),makeChunk('IDAT',data),png.subarray(-12)]).toString('base64'))});
  const header = Buffer.from(png.subarray(16,29));
  header[9] = 3;
  const indexed = (...chunks) => ({steps:steps(Buffer.concat([png.subarray(0,8),makeChunk('IHDR',header),...chunks,png.subarray(-12)]).toString('base64'))});
  const pixels = makeChunk('IDAT',deflateSync(Buffer.from([0,0])));
  const palette = makeChunk('PLTE',Buffer.alloc(3));
  const invalidIndex = [1,2,4,8].map(depth=>{
    header[8]=depth;
    return indexed(palette,makeChunk('IDAT',deflateSync(Buffer.from([0,1 << (8-depth)]))));
  });
  const background = value => makeChunk('bKGD',Buffer.from([value]));
  const transparent = value => makeChunk('tRNS',Buffer.from([value >> 8,value & 255]));
  header[9]=2;
  const rgb = (...metadata) => indexed(...metadata,makeChunk('IDAT',deflateSync(Buffer.alloc(4))));
  const intent = makeChunk('sRGB',Buffer.from([0]));
  const gamma = makeChunk('gAMA',Buffer.from([0,0,177,143]));
  const primaries = Buffer.alloc(32);
  [31270,32900,64000,33000,30000,60000,15000,6000].forEach((v,i)=>primaries.writeUInt32BE(v,i*4));
  const validRgb = rgb(makeChunk('cHRM',primaries),gamma,intent,makeChunk('sBIT',Buffer.from([8,8,8])),makeChunk('pHYs',Buffer.alloc(9)));
  const icc = (name,offset,signature=0x61) => {
    const profile = Buffer.alloc(152);
    profile.writeUInt32BE(profile.length);
    profile.write('RGB ',16);
    profile.write('acsp',36);
    profile[36]=signature;
    profile.writeUInt32BE(1,128);
    profile.write('desc',132);
    profile.writeUInt32BE(offset,136);
    profile.writeUInt32BE(8,140);
    return rgb(makeChunk('iCCP',Buffer.concat([Buffer.from(name+'\0\0'),deflateSync(profile)])));
  };
  const sharedCurve = (second='gTRC',offset=156,count=1) => {
    const profile = Buffer.alloc(184);
    profile.writeUInt32BE(profile.length);
    profile.write('RGB ',16);
    profile.write('acsp',36);
    profile.writeUInt32BE(2,128);
    for (const [p,key,pos] of [[132,'rTRC',156],[144,second,offset]]) {
      profile.write(key,p);
      profile.writeUInt32BE(pos,p+4);
      profile.writeUInt32BE(16,p+8);
      profile.write('curv',pos);
      profile.writeUInt32BE(count,pos+8);
    }
    return rgb(makeChunk('iCCP',Buffer.concat([Buffer.from('RGB\0\0'),deflateSync(profile)])));
  };
  const validShared = sharedCurve();
  const badColor = [rgb(intent,intent),rgb(makeChunk('sBIT',Buffer.from([9,8,8]))),rgb(makeChunk('sRGB',Buffer.from([4]))),
    rgb(makeChunk('gAMA',Buffer.alloc(2))),rgb(makeChunk('gAMA',Buffer.alloc(4))),
    rgb(makeChunk('cHRM',Buffer.alloc(1))),rgb(makeChunk('cHRM',Buffer.alloc(32,255))),
    rgb(makeChunk('pHYs',Buffer.alloc(1))),rgb(makeChunk('iCCP',Buffer.alloc(1))),
    icc('bad\nname',144),icc('RGB',144,0xe1),icc('RGB',156),icc('RGB',132),icc('RGB',148),
    sharedCurve('rTRC'),sharedCurve('gTRC',168),sharedCurve('gTRC',156,200000)];
  header[9]=0;
  const invalidGray = indexed(transparent(256),pixels);
  const validGray = indexed(transparent(255),pixels);
  header[9]=3;
  header[8]=1;
  const responses = [{steps:[null]}, {id:' ',steps:steps(valid)}, {model:undefined,steps:steps(valid)},
    {steps:[{type:'model_output',content:[{type:'image',data:valid,mime_type:''}]}]},
    {steps:[{type:'model_output',content:[{type:'image',data:valid},{type:'video',data:valid}]}]},
    {steps:[{type:'model_output',content:[{type:'image',data:valid},{type:'text',data:valid,mime_type:'image/png'}]}]},
    {steps:[{type:'model_output',content:[{type:'image',data:valid},{type:'text',text:'Test',uri:'extra'}]}]},
    ...['inline_data','inlineData','fileData'].map(key=>({steps:[{type:'model_output',content:[
      {type:'image',data:valid},{type:'text',text:'Test',[key]:{data:valid}}]}]})),
    ...badColor, ...invalidIndex, invalidGray, indexed(palette,background(1),pixels), indexed(background(0),palette,pixels),
    changed(compressed.subarray(0,-1)), changed(Buffer.concat([compressed,compressed])), changed(deflateSync(Buffer.alloc(6))),
    indexed(pixels), indexed(pixels,palette), indexed(palette,palette,pixels), indexed(makeChunk('PLTE',Buffer.alloc(2)),pixels),
    {steps:steps(Buffer.concat([png,png]).toString('base64'))}, {steps:steps(partial)}, {steps:steps(badCrc.toString('base64'))}];
  const count = responses.length;
  const post = t.mock.method(globalThis,'fetch',async ()=>Response.json({
    model:args.model,status:'completed',usage,...responses.shift(),
  }));
  for (let i=0;i<count;i++) {
    const result = await generateGeminiImage(args);
    assert.equal(result.isError,true);
    assert.equal(result.terminal,true);
    assert.deepEqual(result.imageReceipt.usage,usage);
    assert.equal(existsSync(join(outputPath,'cup.png')),false);
  }
  assert.equal(post.mock.callCount(),count);
  for (const invalid of [{model:null},{model:''},{usage:[]},{status:undefined}]) {
    responses.push({id:'billed',steps:steps(valid),...invalid});
    const result = await generateGeminiImage(args);
    assert.equal(result.isError,true);
    assert.equal(result.terminal,!('status' in invalid));
    assert.equal(result.imageReceipt.requestId,'billed');
    assert.deepEqual(result.imageReceipt.usage,invalid.usage ? undefined : usage);
    assert.equal(existsSync(join(outputPath,'cup.png')),false);
  }
  validRgb.steps[0].content.push({type:'text',text:'A cup.',mime_type:'text/plain; charset=utf-8'});
  responses.push(validShared,validRgb,validGray);
  assert.equal((await generateGeminiImage({...args,filename:'curve.png'})).isError,undefined);
  assert.equal((await generateGeminiImage({...args,filename:'rgb.png'})).isError,undefined);
  assert.equal((await generateGeminiImage({...args,filename:'gray.png'})).isError,undefined);
  header[12]=1;
  // The single pixel uses index zero. All seven padding bits may be set.
  responses.push(indexed(palette,background(0),makeChunk('IDAT',deflateSync(Buffer.from([0,127])))));
  assert.equal((await generateGeminiImage(args)).isError,undefined);
  assert.equal(existsSync(join(outputPath,'cup.png')),true);
});

test('Nano Banana 3 saves an inline image without an interaction ID and retains usage',async t=>{
  const dir = mkdtempSync(join(tmpdir(),'gemini-inline-'));
  const oldKey = config.geminiApiKey;
  t.after(()=>{config.geminiApiKey=oldKey;rmSync(dir,{recursive:true,force:true});});
  config.geminiApiKey = 'fixture';
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=','base64');
  const args = geminiImageSchema.parse({prompt:'A cup.',outputPath:dir,filename:'cup.png'});
  const usage = {total_output_tokens:1120};
  t.mock.method(globalThis,'fetch',async (_url,init)=>{
    assert.equal(JSON.parse(init.body).store,false);
    return Response.json({model:args.model,status:'completed',usage,steps:[
      {type:'model_output',content:[{type:'image',mime_type:'image/png',data:png.toString('base64')}]}]});
  });
  const result = await generateGeminiImage(args);
  assert.ok(!result.isError,JSON.stringify(result.content));
  assert.equal(result.imageReceipt.requestId,undefined);
  assert.deepEqual(result.imageReceipt.usage,usage);
  assert.deepEqual(readFileSync(join(dir,'cup.png')),png);
});

test('Nano Banana 3 upscale sends only the source, task and target size',t=>{
  const dir = mkdtempSync(join(tmpdir(),'gemini-image-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const imagePath = join(dir,'source.png');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=s=128x128','-frames:v','1','-threads','1',imagePath]);
  const args = {imagePath,imageSize:'2K',upscale:true};
  const body = buildGeminiImageBody(geminiEditSchema.parse(args));
  assert.deepEqual(body.generation_config,{image_config:{task:'upscale'}});
  assert.deepEqual(body.input.map(p=>p.type),['image']);
  assert.equal(body.response_format.image_size,'2K');
  assert.throws(()=>geminiEditSchema.parse({...args,prompt:'Change the subject.'}));
  assert.throws(()=>buildGeminiImageBody(geminiEditSchema.parse({...args,imageSize:'8K'})),/upscale_dimensions/);
});
