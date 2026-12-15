import {test} from 'node:test';
import assert from 'node:assert/strict';
import layout from '../../skills/storyboard/references/screen-layout.js';
import {checkContinuousPrompt, checkOrderedStates, orderedStates} from '../dist/shot-composition.js';

const point=(x,depth,turn,right=false)=>({xy:[x,.5],inFrame:true,blockedBy:null,depth,turn,right});
const cast=['host','visitor','friend'];
function staged() {
  const moments=['The host waits.','The visitor looks over.','All three hold.'].map((visible,i)=>({
    visible,id:'m'+i,pictureNeed:i?'required':'opening'
  }));
  const guideFrames=moments.map(({id},i)=>({
    momentIds:[id],triggers:[i?'continuity':'opening'],visibleSubjects:cast.slice(0,i+1),
    ...(i===2?{cameraAnchor:'end'}:{})
  }));
  const sample=(frame,guides,subjects,landmarks)=>({frame,guides,subjects,landmarks});
  const samples=[
    sample(1,[],{host:point(.5,3,12)},{}),
    sample(17,[2],{host:point(.25,5,70,true),visitor:point(.7,2,151),friend:point(.01,3,42)},
      {shelf:point(.88,7),desk:{...point(.13,2),blockedBy:'host'}}),
    sample(60,[],{friend:point(.18,2,90,true),host:point(.45,6,5),visitor:point(.69,2.1,90)},
      {shelf:point(.80,7),desk:point(.16,2),lamp:point(.5,5)})];
  const location={staging:{camera:[{fromShot:true}]},mustShow:['desk','shelf'],blocking:{actors:cast.map(id=>({id}))}};
  const preview={frames:60,renderKey:'take',contact:{samples}};
  const card={id:'s0001',shot:{location},moments,visual:{camera:{},character:['host','visitor'],bystanders:['friend'],guideFrames,stagingPreview:preview}};
  const sign=()=>preview.layoutKey=layout.layoutKey(card,preview);
  sign();
  return {card,samples,guideFrames,preview,sign};
}

test('opening, unkeyed guide and landing use their own readable heads, body turns and selected furniture',()=>{
  const {card}=staged();
  const [open,first,pair,group]=layout.screenLayouts(card);
  assert.equal(open,first);
  assert.equal(first,'Screen positions from left to right: host (centre, facing the camera).');
  assert.equal(pair,'Screen positions from left to right: host (left, farthest, in profile facing right), visitor (right, nearest, back to camera). Set landmarks: shelf far right.');
  assert.equal(group,'Screen positions from left to right: friend (left, in profile facing right), host (centre, farthest, facing the camera), visitor (right, in profile facing left). Set landmarks: desk left, shelf right (desk nearest, shelf farthest).');
  const prompt=orderedStates(card,id=>'Image '+id.slice(1));
  assert.ok(prompt.includes('The visitor looks over. '+pair+' Then Image 2'));
  assert.ok(prompt.endsWith(group));
  checkOrderedStates(card,prompt);
  assert.throws(()=>checkOrderedStates(card,prompt.replace(pair,group)),/moment_order/);
});

test('no projection for old, altered or incomplete samples or a new camera with the old preview',()=>{
  for(const change of [
    ({preview})=>delete preview.layoutKey,
    ({samples})=>samples[1].subjects.visitor.depth=50,
    ({card})=>card.visual.camera.movement='rack focus',
    ({card})=>card.shot.location.blocking.actors.reverse(),
    ({card})=>card.moments[1].atFrame=28,
    ({card})=>card.duration=4,
    ({card})=>card.narration=[{tts:'Wait',spokenSeconds:2,acting:{leadInSeconds:2}}],
    ({guideFrames})=>guideFrames[1].cameraAnchor='end',
    ({samples,sign})=>{samples[2]=null;sign();},
    ({preview,sign})=>{delete preview.contact;sign();}
  ]) {
    const data=staged();
    change(data);
    assert.deepEqual(layout.screenLayouts(data.card),[]);
    assert.doesNotMatch(orderedStates(data.card),/Screen positions/);
  }
});

test('a partial crop, hidden centre, unknown identity or camera cannot add a person to a prompt',()=>{
  for(const change of [
    ({guideFrames:g})=>g[1]={...g[1],visibleSubjects:undefined,visibleHands:[{actor:'host',side:'left'}]},
    ({guideFrames:g})=>g[1]={...g[1],visibleSubjects:undefined,visibleRegions:[{actor:'host',part:'feet'}]},
    ({guideFrames:g})=>g[1].visibleSubjects=[],
    ({card:c})=>c.moments[1].referenceUse='pose',
    ({card:c})=>c.visual.camera.view={mode:'pov'},
    ({card:c})=>c.shot.size='insert',
    ({samples:s})=>s[1].guides=[],
  ]) {
    const data=staged();
    change(data);
    data.sign();
    assert.doesNotMatch(layout.screenLayouts(data.card)[2],/Screen positions/);
  }
  for(const patch of [{blockedBy:'wall'},{xy:[-.1,.3]},{depth:-1},{inFrame:false},{depth:NaN},{xy:[.3,null]}]){
    const {samples,card,sign}=staged();
    Object.assign(samples[1].subjects.visitor,patch);
    sign();
    assert.doesNotMatch(layout.screenLayouts(card)[2],/visitor|nearest|farthest/);
  }
  const {card,guideFrames,sign}=staged();
  card.visual.characterInputs=[{character:'host',visibility:'hands_only'}];
  card.visual.bystanders=[];
  guideFrames[1].visibleRegions=[{actor:'visitor',part:'face'}];
  sign();
  assert.match(layout.screenLayouts(card)[2],/visitor/);
  assert.doesNotMatch(layout.screenLayouts(card)[3],/host|friend/);
});

test('detail and POV views retain visible object positions without adding heads',()=>{
  for(const view of [{mode:'pov'},{subjectType:'object',subjectId:'desk',mode:'front'}]) {
    const {card,sign}=staged();
    card.visual.camera.view=view;
    sign();
    assert.equal(layout.screenLayouts(card)[3],'Set landmarks: desk left, shelf right (desk nearest, shelf farthest).');
  }
});

test('a pose reference selects the portrait for its still without directing the video',()=>{
  const {card,guideFrames,sign}=staged();
  card.moments[1].referenceUse='pose';
  guideFrames[1].visibleSubjects=['visitor'];
  sign();
  assert.deepEqual(layout.projections(card)[2].selected,['visitor']);
  assert.equal(layout.screenLayouts(card)[2],'');
  assert.doesNotMatch(orderedStates(card),/shelf far right|back to camera/);
});

test('a side camera distinguishes furniture depth even in the same screen band',()=>{
  const {card,sign,samples}=staged();
  const set=samples[2].landmarks;
  set.desk=point(.72,8);
  sign();
  assert.match(layout.screenLayouts(card)[3],/desk right, shelf right \(shelf nearest, desk farthest\)/);
  set.desk.depth=6;
  sign();
  assert.match(layout.screenLayouts(card)[3],/desk right, shelf right \(desk nearest, shelf farthest\)/);
  set.desk.depth=7.1;
  sign();
  assert.equal(layout.projections(card)[3].set,'Set landmarks: desk right, shelf right.');
});

test('the shot call keeps a person seen only while passing between two empty endpoints',async()=>{
  const {default:video}=await import('../../skills/storyboard/references/shot-video.js');
  for(const mark of [{visibleRegions:[{actor:'host',part:'head'}]},{framing:{subjectId:'host',size:'ms'}},{}]){
    const {card,guideFrames:g,sign}=staged();
    card.scene=1;
    card.duration=3;
    card.visual.locationFrame={headed:[]};
    card.visual.character=['host'];
    card.visual.bystanders=[];
    g[0].visibleSubjects=['desk'];
    g[2].visibleSubjects=['shelf'];
    delete g[1].visibleSubjects;
    Object.assign(g[1],mark,{cameraAnchor:'via'});
    sign();
    const board={STORY:{shotVideoVersion:2},SCENES:[card],STRUCTURE:{scenes:[{no:1}]}};
    const projected=video.shotCallView(board,1,card.id).SCENES[0];
    assert.deepEqual(projected.visual.character,['host']);
    assert.deepEqual(projected.visual.locationFrame.headed,['host']);
    assert.match(orderedStates(projected),/host \(left/);
    assert.equal(layout.laterAppearance(projected,'host'),true);
  }
});

test('the far right of a furnished room can hold the nearest object',()=>{
  const {card,sign,samples}=staged();
  const names=['window','lamp','sofa','door','table','shelf','armchair'];
  card.shot.location.mustShow=names;
  samples[2].landmarks=Object.fromEntries(names.map((id,i)=>[id,point((i+1)/8,[4,5,5,7,3,4,2][i])]));
  sign();
  assert.match(layout.projections(card)[3].set,/armchair far right \(armchair nearest, door farthest\)/);
});

test('only set IDs selected by this shot or a guide get a landmark ray',()=>{
  const {card,guideFrames}=staged();
  guideFrames[2].visibleSubjects.push('couch');
  const objects=['lamp','desk','couch','shelf'].map(id=>({id}));
  assert.deepEqual(layout.landmarks({b:card.shot.location,s:card,m:{objects}}),['desk','couch','shelf']);
});

test('a marked wide landing outgrows the opening crop and furniture survives an empty cast',()=>{
  const {card,guideFrames:g,sign}=staged();
  card.visual.camera.view={target:{point:[0,0,1.7],span:.3}};
  g[2].framing={size:'ws',subjectId:'host'};
  sign();
  const [opening,,,landing]=layout.screenLayouts(card);
  assert.equal(opening,'');
  assert.match(landing,/friend .*host .*visitor .*desk left/);
  delete card.visual.camera.view;
  g[2].visibleSubjects=['desk'];
  delete g[2].framing;
  card.visual.character=[];
  sign();
  assert.equal(layout.screenLayouts(card)[3],'Set landmarks: desk left, shelf right (desk nearest, shelf farthest).');
  assert.deepEqual(layout.selection({visibleSubjects:[]}),[]);
  assert.deepEqual(layout.selection({visibleSubjects:['desk'],visibleHands:[{actor:'friend'}]}),['desk','friend']);
});

test('changing duration invalidates an optional waypoint even without its picture',()=>{
  const {card,preview,sign}=staged();
  card.duration=2;
  card.moments[1].pictureNeed='optional';
  card.moments[1].atFrame=24;
  preview.frames=60;
  sign();
  assert.doesNotMatch(orderedStates(card),/back to camera/);
  card.visual.guideFrames[1].path='pair.png';
  const prior=orderedStates(card);
  assert.match(prior,/back to camera/);
  card.duration=4;
  assert.doesNotMatch(orderedStates(card),/back to camera/);
  assert.throws(()=>checkOrderedStates(card,prior),/moment_prompt_stale/);
});

test('a partial guide names only its participants and a measured crop overrides the stand-in',()=>{
  assert.deepEqual(layout.selection({visibleHands:[{actor:'giver',side:'right'}]}),['giver']);
  assert.deepEqual(layout.selection({visibleRegions:[{actor:'receiver',part:'chest'}]}),['receiver']);
  const detail={visibleRegions:[{actor:'giver',part:'face'}]};
  const sample={subjects:{receiver:point(.3,2),giver:point(.7,2)}};
  assert.deepEqual(layout.selection(detail,sample),['receiver','giver']);
  assert.deepEqual(layout.selection({...detail,visibleSubjects:['giver']},sample),['giver']);
  const nominal={id:'giver',depth:3,across:100,outside:false,partly:false};
  const cropped=layout.openingFigure(nominal,{giver:{...point(1.006,3),inFrame:false}});
  assert.ok(cropped.outside && cropped.partly);
  assert.equal(layout.openingFigure(nominal,{giver:{...point(.9,2),blockedBy:'wall'}}).obscured,true);
  const seated=layout.openingFigure(nominal,{giver:point(.25,2)});
  assert.deepEqual([seated.where,seated.across,seated.depth],['left of centre',25,2]);
});

test('a hand requirement keeps the other people and set marks in a wide reveal',()=>{
  const {card,guideFrames:g,sign}=staged();
  g[2].visibleHands=[{actor:'host',side:'right'}];
  sign();
  const group=layout.screenLayouts(card)[3];
  assert.match(group,/friend .*visitor .*desk left, shelf right/);
  assert.match(group,/host \(centre, farthest/);
});

test('an opening observer can be on camera at a marked wide landing',()=>{
  const {card,guideFrames,sign}=staged();
  card.visual.camera.view={viewerId:'friend',mode:'ots'};
  guideFrames[2].framing={size:'ws',subjectId:'host'};
  sign();
  assert.match(layout.screenLayouts(card)[3],/friend .*host .*visitor/);
});

test('a measured portrait preserves the other actor and a numbered set ID cannot become a frame clock',()=>{
  const {card,guideFrames:g,samples,sign}=staged();
  const id='window-frame-1';
  card.shot.location.mustShow.push(id);
  card.visual.camera.view={subjectId:'host',subjectType:'person',target:{point:[0,1,1.5],span:1.7}};
  g[1].visibleRegions=[{actor:'host',part:'face'}];
  g[1].framing={subjectId:'host',size:'ms'};
  samples[1].landmarks[id]=point(.44,3);
  sign();
  const prompt=orderedStates(card);
  assert.match(prompt,/host .*visitor .*shelf/);
  assert.doesNotMatch(prompt,/window-frame-1/);
  checkContinuousPrompt(prompt,[]);
  assert.throws(()=>checkContinuousPrompt('Follow the guide at frame 12.',[]),/moment_clock/);
});

test('adapter vocal notes preserve the geometry, speech timing changes invalidate it',()=>{
  const {card,sign}=staged();
  card.narration=[{speaker:'host',delivery:'voiceover',voiceoverKind:'inner_thought',tts:'Wait.',acting:{vocal:'Quietly.'}}];
  sign();
  const before=orderedStates(card);
  card.narration[0].acting.vocal='An internal voice.';
  assert.equal(orderedStates(card),before);
  card.narration[0].acting.leadInSeconds=2;
  assert.doesNotMatch(orderedStates(card),/Screen positions/);
});

test('generated furniture labels cannot become music or editing instructions on a silent shot',async()=>{
  const {assertUnscoredPrompt}=await import('../dist/h3-scene.js');
  const {card,samples,sign}=staged();
  for(const id of ['music-stand','score-board','cut-away']){
    card.shot.location.mustShow.push(id);
    samples[2].landmarks[id]=point(.4,2);
  }
  sign();
  const prompt=orderedStates(card);
  assert.match(prompt,/desk left, shelf right/);
  assertUnscoredPrompt(prompt,[]);
  checkContinuousPrompt(prompt,[]);
});
