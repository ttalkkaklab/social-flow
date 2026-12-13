import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildGeminiImageBody, geminiImageSchema, geminiEditSchema, GEMINI_IMAGE_MODELS, GEMINI_IMAGE_SPECS } from '../dist/gemini-image.js';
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
