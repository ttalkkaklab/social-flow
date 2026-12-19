import {test} from 'node:test';
import assert from 'node:assert/strict';
import {imageActing,imageProjection,placementWords} from '../dist/shot-image-direction.js';
import {startImageBasis,guideImageBasis} from '../dist/shot-image-basis.js';
import bg from '../../skills/storyboard/references/assemble-bg-prompt.js';
import layout from '../../skills/storyboard/references/screen-layout.js';

test('an image directs only the current focus and camera position, including when no bearing was chosen',()=>{
  const shot={size:'ms',angle:'low',cameraWork:{technique:'camera.arc',speed:'fast',target:'the intruder',end:'The intruder steps out.'},
    feel:'dread', info:'The intruder is back.', techniques:[{id:'camera.rack-focus',from:'the key',to:'the intruder'}]};
  const card={shot,visual:{camera:{fStop:2.8}}};
  const words=(row,focus)=>bg.assemble(bg.imageOptions(card,row,focus,42)).prompt;
  assert.match(words(),/low angle/);
  assert.match(words(),/42 mm lens.*f\/2.8/);
  assert.match(words(),/fast arc/);
  assert.match(words(),/the key/);
  assert.doesNotMatch(words(),/intruder|dread/);
  assert.match(words({triggers:['result'],cameraAnchor:'end'}),/intruder/);
  const via=words({triggers:['continuity'],framing:{size:'cu',subjectId:'hand'}},['the bolt','the handle']);
  assert.match(via,/hand cu.*the bolt.*the handle/);
  assert.doesNotMatch(via,/low angle|the key|intruder/);
});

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

test('the mark measures visible heads, grip and set depth, flags excluded cast and ignores blocked points',()=>{
  const p=(depth)=>({inFrame:true,blockedBy:null,xy:[.2,.3],depth});
  const sample={frame:1,camera:{rotationQuaternion:[.5,Math.sqrt(.75),0,0]},subjects:{lead:p(2),guest:p(5),case:p(1),key:p(2)},landmarks:{desk:p(3),safe:p(4),door:{...p(4),blockedBy:'lead'}}};
  const preview={frames:1,contact:{samples:[sample]}};
  const mark={triggers:['opening'],visibleSubjects:['lead','case','desk']};
  const card={shot:{location:{staging:{props:[{id:'case'},{id:'key'}]},blocking:{actors:[{id:'lead'},{id:'guest'}]},mustShow:['door','desk','safe']}},
    visual:{props:['case','key'],character:['lead'],bystanders:['guest'],guideFrames:[mark],stagingPreview:preview}};
  preview.layoutKey=layout.layoutKey(card,preview);
  const m=imageProjection(card);
  assert.match(placementWords(m,['lead']),/30.0 degrees above/);
  sample.camera.rotationQuaternion=[1,0,0,0];
  preview.layoutKey=layout.layoutKey(card,preview);
  assert.match(placementWords(imageProjection(card),[]),/90.0 degrees below/);
  sample.camera.rotationQuaternion=[.5,Math.sqrt(.75),0,0];
  preview.layoutKey=layout.layoutKey(card,preview);
  assert.deepEqual(m.conflicts,['guest']);
  assert.deepEqual(m,imageProjection(card,mark));
  assert.doesNotMatch(m.imageText,/safe|door/);
  assert.deepEqual(m.anchors.map(a=>a.id),['case','lead','desk']);
  assert.match(placementWords(m,['lead']),/case grip 20% across, 70% down, 1.00 m/);
  const basis=()=>startImageBasis(card,'16x9','');
  const old=basis();
  mark.imageDirection={evidence:'Look at the key.'};
  assert.notEqual(basis(),old);
  card.visual.camera={view:{mode:'pov',viewerId:'guest'}};
  preview.layoutKey=layout.layoutKey(card,preview);
  assert.deepEqual(imageProjection(card).conflicts,[]);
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
