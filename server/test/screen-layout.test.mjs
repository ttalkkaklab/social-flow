import {test} from 'node:test';
import assert from 'node:assert/strict';
import layout from '../../skills/storyboard/references/screen-layout.js';
import { checkOrderedStates, orderedStates } from '../dist/shot-composition.js';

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

test('a hidden prop cannot supply a projected grip anchor',()=>{
  const {card,samples,guideFrames,sign}=staged();
  card.shot.location.staging.props=[{id:'ward'}];
  guideFrames[1].visibleSubjects.push('ward');
  samples[1].subjects.ward={...point(.6,2),visible:false};
  sign();
  assert.ok(!layout.projections(card)[2].anchors.some(p=>p.id==='ward'));
  samples[1].subjects.ward.visible=true;
  sign();
  assert.ok(layout.projections(card)[2].anchors.some(p=>p.id==='ward'));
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
  for(const patch of [{blockedBy:'wall'},{xy:[-.1,.3]},{depth:-1},{inFrame:false},{visible:false},{depth:NaN},{xy:[.3,null]}]){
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
