import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildGeminiImageBody, generateGeminiImage, geminiImageSchema, geminiEditSchema, GEMINI_IMAGE_MODELS, GEMINI_IMAGE_SPECS } from '../dist/gemini-image.js';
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

test('a billed but broken image keeps its usage and publishes no file',async t=>{
  const outputPath = mkdtempSync(join(tmpdir(),'gemini-invalid-'));
  const old = config.geminiApiKey;
  config.geminiApiKey = 'fixture';
  t.after(()=>{config.geminiApiKey=old;rmSync(outputPath,{recursive:true,force:true});});
  const args = geminiImageSchema.parse({outputPath,filename:'cup.png',prompt:'A cup.'});
  const usage = {total_input_tokens:100,total_output_tokens:1120};
  // A complete zlib stream and valid CRCs, but only one of two declared rows.
  const partial = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAACCAQAAAAziH6sAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
  const badCrc = Buffer.from(png);
  badCrc[badCrc.length - 13] ^= 1;
  const image = data => [{type:'model_output',content:[{type:'image',data}]}];
  let response;
  t.mock.method(globalThis,'fetch',async ()=>Response.json({model:args.model,status:'completed',usage,...response}));
  for (const data of [partial,badCrc.toString('base64'),Buffer.concat([png,png]).toString('base64')]) {
    response = {steps:image(data)};
    const result = await generateGeminiImage(args);
    assert.equal(result.isError,true);
    assert.equal(result.terminal,true);
    assert.deepEqual(result.imageReceipt.usage,usage);
    assert.equal(existsSync(join(outputPath,'cup.png')),false);
  }
  // An unknown status may still finish, so it never releases the reservation.
  response = {id:'billed',steps:image(png.toString('base64')),status:undefined};
  const unknown = await generateGeminiImage(args);
  assert.equal(unknown.terminal,false);
  assert.equal(unknown.imageReceipt.requestId,'billed');
  response = {steps:image(png.toString('base64'))};
  assert.equal((await generateGeminiImage(args)).isError,undefined);
  assert.equal(existsSync(join(outputPath,'cup.png')),true);
});

test('Nano Banana 3 saves an inline image without an interaction ID and retains usage',async t=>{
  const dir = mkdtempSync(join(tmpdir(),'gemini-inline-'));
  const oldKey = config.geminiApiKey;
  t.after(()=>{config.geminiApiKey=oldKey;rmSync(dir,{recursive:true,force:true});});
  config.geminiApiKey = 'fixture';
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
