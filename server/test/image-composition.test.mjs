import {test} from 'node:test';
import assert from 'node:assert/strict';
import {COMPOSITIONS,imageComposition} from '../dist/image-composition.js';
import {IMAGE_ADAPTERS, imageTool, parseImageArgs} from '../dist/image-registry.js';
import {GEMINI_IMAGE_SPECS} from '../dist/gemini-image.js';

const picture = {file:'/tmp/fixture.png',width:1536,height:864,inputs:[],prompt:'A cup.'};
test('all installed image adapters translate a frame into their declared size fields',()=>{
  const engines = new Set(Object.values(IMAGE_ADAPTERS).map(a=>a.engine));
  assert.deepEqual(new Set(Object.keys(COMPOSITIONS)),new Set([...engines,'host']));
  for (const [engine,model] of [['astra-genai-native','qwen-image-fast'],['astra-genai','z-image-turbo'],
    ['gpt-image','gpt-image-2'],['zimage'],['ideogram-local'],['mlx','Qwen-Image-2.1']]) {
    const raw = imageComposition({engine,model}).render(picture);
    const args = parseImageArgs(imageTool(engine,'text'),{prompt:picture.prompt,...raw,...(model ? {model} : {})});
    assert.equal(args.size?.replace('*','x') ?? args.width+'x'+args.height,'1536x864',engine);
  }
  for (const [model,spec] of Object.entries(GEMINI_IMAGE_SPECS)) {
    const adapter=imageComposition({engine:'gemini-image',model});
    for (const imageSize of Object.keys(spec.outputTokens)) {
      const args=adapter.render({...picture,imageSize,inputs:['source.png']});
      assert.equal(args.imageSize,imageSize);
      assert.equal(args.aspectRatio,'16:9');
      assert.equal(args.imagePath,'source.png');
    }
  }
});
test('MLX H3 edits inherit source dimensions while common gateway H3 accepts an explicit resolution',()=>{
  const mlx=imageComposition({engine:'mlx',model:'ddalcu/MiniMax-H3-Image-MLX-Serve-4bit'});
  const native=imageComposition({engine:'astra-genai-native',model:'minimax-h3-image'});
  const edit={...picture,inputs:['a.png','b.png']};
  assert.equal(mlx.max,10);
  assert.equal(native.max,7);
  assert.equal(mlx.render(edit).width,undefined);
  assert.deepEqual(mlx.render(edit).refImagePaths,['b.png']);
  assert.throws(()=>mlx.render({...edit,size:'1536x864'}),/image_edit_size/);
  assert.equal(native.render({...edit,size:'1536x864'}).size,'1536x864');
});
