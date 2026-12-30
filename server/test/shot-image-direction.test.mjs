import {test} from 'node:test';
import assert from 'node:assert/strict';
import { imageActing } from '../dist/shot-image-direction.js';
import {startImageBasis,guideImageBasis} from '../dist/shot-image-basis.js';

test('match quoted IDs, require an explicit hold, distinguish a listener, an occluded face and a cleared cue',()=>{
  const ids=['first-guard','guest'];
  const rows=[{triggers:['opening']},{triggers:['reaction'],imageDirection:{expression:{guest:'Eyes narrow.'}}},
    {triggers:['continuity'],imageDirection:{expression:{guest:'hold','first-guard':null}}}];
  const card={visual:{character:['first-guard'],bystanders:['guest'],expression:{'"first-guard"':'Jaw set.'},guideFrames:rows}};
  const warnings=[];
  const expressions=(row,hidden=[])=>imageActing(card,row,ids,ids,hidden,warnings).expressions;
  assert.deepEqual(expressions(),{'first-guard':'Jaw set.'});
  assert.deepEqual(warnings.map(w=>w.code),['shot_expression_quoted','expression_missing']);
  assert.deepEqual(expressions(rows[1]),{guest:'Eyes narrow.'});
  assert.deepEqual(expressions(rows[2]),{guest:'Eyes narrow.'});
  assert.deepEqual(expressions(rows[2],['guest']),{});
  rows[2].visibleRegions=[{actor:'guest',part:'eyes'}];
  assert.deepEqual(expressions(rows[2],['guest']),{});
  assert.deepEqual(expressions(rows[2]),{guest:'Eyes narrow.'});
  imageActing(card,rows[2],ids,['first-guard'],[],warnings);
  assert.ok(warnings.some(w=>w.code==='image_direction_unseen'));
  const before=guideImageBasis(card,rows[2]);
  rows[1].imageDirection.expression.guest='Lips tighten.';
  assert.notEqual(guideImageBasis(card,rows[2]),before);
  card.visual.expression['first-guard']='Smiles.';
  assert.throws(()=>expressions(),/shot_expression_conflict/);
});

test('a pre-existing intent key keeps legacy pictures valid until a mark opts in',()=>{
  const row={triggers:['opening'],picture:'The key on a table.'};
  const card={shot:{cameraWork:{technique:'camera.static'}},visual:{guideFrames:[row]},moments:[{id:'m0',visible:row.picture}]};
  const start=()=>startImageBasis(card,'16x9','');
  const before=start();
  card.shot.intentKey='direction';
  assert.equal(start(),before);
  const old=guideImageBasis({...card,moments:undefined},row);
  row.imageDirection={focus:'the key'};
  assert.notEqual(start(),before);
  assert.notEqual(guideImageBasis({...card,moments:undefined},row),old);
  const focused=start();
  card.visual.guideFrames.push({triggers:['reaction'],imageDirection:{focus:'the visitor'}});
  assert.equal(start(),focused);
});
