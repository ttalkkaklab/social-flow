import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {checkRecipe} = require('../../skills/storyboard/references/mesh-contract.js');
const recipe = () => ({version:1, style:'illustration3d', camera:{position:[3,2,5],target:[0,0,0],fov:35},
  nodes:[{id:'hinge'}, {id:'lid',parent:'hinge',geometry:{type:'roundedBox',size:[2,.2,1]}}],
  states:[{pose:{hinge:{rotation:[0,0,0]}}},{pose:{hinge:{rotation:[0,0,70]}}},{pose:{hinge:{rotation:[0,0,20]}}}],
  groups:[{group:1,durationMs:3000,ease:'smoother'},{group:2,durationMs:3000,ease:'smoother'}]});
test('recipe rejects missing actors, unsafe assets, fake photoreal and static changes', () => {
  assert.deepEqual(checkRecipe(recipe(),2),[]);
  for(const source of ['../model.glb','https://host/model.glb','/model.glb','a.gltf']) {
    const r=recipe(); r.nodes[0].source=source; assert.match(checkRecipe(r).join(),/local GLB/);
  }
  const r=recipe(); r.style='photoreal3d'; assert.match(checkRecipe(r).join(),/imported GLB/);
  r.style='illustration3d'; r.states[1]=structuredClone(r.states[0]); assert.match(checkRecipe(r).join(),/unchanged/);
  r.states[1]={pose:{missing:{position:[1,2,3]}}}; assert.match(checkRecipe(r).join(),/unknown target/);
  r.states[1]={pose:{lid:{scale:[0,1,1]}}}; assert.match(checkRecipe(r).join(),/positive/);
});
