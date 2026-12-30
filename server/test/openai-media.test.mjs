import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {raster,verifyOpenAIOutput} from '../dist/openai-media.js';
const fixture=(color,format)=>execFileSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','color='+color+':size=16x16:rate=5,format=rgba',
  '-frames:v',format==='gif'?'2':'1',...(format==='gif'?['-f','gif']:['-c:v','png','-f','image2pipe']),'-']);
test('mask and markup inspect decoded alpha, native size and MIME',()=>{
  const opaque=fixture('black','png'),clear=fixture('black@0','png');
  assert.throws(()=>raster(opaque,'image/png','mask'),/requires_alpha/);
  assert.equal(raster(clear,'image/png','mask').width,16);
  assert.throws(()=>raster(clear,'image/png','markup'),/requires_alpha/);
  assert.throws(()=>verifyOpenAIOutput(opaque,{size:'1024x1024',outputFormat:'png'}),/size_mismatch/);
  assert.throws(()=>verifyOpenAIOutput(opaque,{size:'auto',outputFormat:'jpeg'}),/mime_mismatch/);
});
test('SVG rejects active content, external paint references and DTDs, GIF verifies actual frame timing',()=>{
  const svg=s=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 256">'+s+'</svg>');
  const vector=bytes=>verifyOpenAIOutput(bytes,{outputFormat:'svg',size:'auto'});
  assert.equal(vector(svg('<path d="M0,0"/>')).height,256);
  for(const value of ['<script/>','<g onclick="alert(1)"/>','<image href="data:abc"/>','<use href="https://example.org"/>',
    '<path fill="url(file:///etc/hosts)"/>','<!DOCTYPE svg>','<foreignObject/>']){
    assert.throws(()=>vector(svg(value)),/svg_unsafe_or_invalid/);
  }
  const gif=fixture('blue','gif'),args={outputFormat:'gif',size:'16x16',frameCount:2};
  assert.deepEqual(verifyOpenAIOutput(gif,args).delays,[200,200]);
  assert.throws(()=>verifyOpenAIOutput(gif,{...args,frameDurationMs:60}),/gif_timing/);
});
