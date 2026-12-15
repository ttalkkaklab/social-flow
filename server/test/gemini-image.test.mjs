import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildGeminiImageBody, generateGeminiImage, geminiImageSchema, geminiEditSchema, GEMINI_IMAGE_MODELS, GEMINI_IMAGE_SPECS } from '../dist/gemini-image.js';
import { config } from '../dist/config.js';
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
