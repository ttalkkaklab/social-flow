import assert from 'node:assert/strict';
import {test} from 'node:test';
import {actionResolveSchema,resolveAction,verifyActionBoard,actionResidual,checkProjection} from '../dist/action-spec.js';

function fixture(){
  const board={STORY:{shotVideoVersion:2},STRUCTURE:{scenes:[{no:1,event:'The guard dodges the axe.'}]},
    SCENES:['s0001','s0002'].map(id=>({id,scene:1,shot:{size:'fs',cameraWork:{technique:'camera.static'}},summary:'The axe lodges in stone.',moments:['a','b','c'].map((key,i)=>
      ({id:key,beatKey:key,visible:'Guard waits.',pictureNeed:i?'required':'opening'}))}))};
  const draft={version:1,source:'The guard dodges',entities:{giant:'the giant',axe:'the axe',guard:'the guard',stone:'the paving',gate:'the gate'},
    motions:[{id:'swing',actor:'giant',prop:'axe',shot:'s0001',moment:'a',kind:'directed',profiles:['giant','aerial','group'],
      roster:[{entity:'giant',role:'active'}],verb:'swing',rhythm:'drive',path:'downward',
      attributes:{comparator:'gate',load:'heavy',phase:'descending',support:'airborne',recovery:'land'},
      effects:[{id:'pass',shot:'s0001',moment:'b',target:'guard',outcome:'miss',witness:'gate'},
        {id:'hit',shot:'s0001',moment:'c',target:'stone',outcome:'contact',witness:'gate',sound:'stone',
          deltas:[{entity:'axe',property:'pose',before:'descending',after:'lodged'}]}]}]};
  const sha='a'.repeat(64);
  const run=(more={})=>resolveAction(board,sha,actionResolveSchema.parse({path:'.',expectedSha256:sha,sceneNo:1,draft,...more}));
  return {board,draft,run,m:draft.motions[0]};
}

test('one airborne swing misses a guard, contacts stone and carries only the lodged state',()=>{
  const {board,draft,run,m}=fixture();
  const answer=run();
  assert.equal(answer.status,'preview_ready');
  assert.equal(answer.finalTracks['axe.pose'].value,'lodged');
  assert.deepEqual(answer.requiredGuides,['s0001/b','s0001/c']);
  assert.equal(answer.shots[1].moments[1].visible,'Guard waits.');
  assert.equal(answer.clauses.filter(c=>c.text.includes('swings')).length,1);
  assert.match(actionResidual({actionSpec:draft},'s0001'),/Stone cracks/);
  checkProjection(board,board.STRUCTURE.scenes[0].no,draft,answer.shots);
  board.SCENES=answer.shots.map((s,i)=>({...board.SCENES[i],...s}));
  board.STRUCTURE.scenes[0].actionSpec=draft;
  verifyActionBoard(board);
  board.SCENES[0].moments[1].visible='The guard falls.';
  assert.throws(()=>verifyActionBoard(board),/projection drift/);
  m.effects[0].sound='metal';
  assert.throws(()=>run(),/incompatible outcome/);
});
test('stages return actionable missing slots, locked and stale edits fail closed',()=>{
  const {draft,m,run}=fixture();
  delete m.attributes.support;
  assert.equal(run().earliestStage,'S2');
  m.attributes.support='airborne';
  const e=m.effects[0];
  delete e.witness;
  const partial=run();
  assert.equal(partial.earliestStage,'S3');
  const edits=[{path:'swing.effects.pass.witness',before:null,value:'gate'}];
  assert.throws(()=>run({edits}),/stale/);
  const next=run({draft:partial.draft,previousDigest:partial.digest,edits});
  assert.equal(next.status,'preview_ready');
  assert.equal(e.witness,undefined);
  draft.locks=[{path:'swing.effects.pass.outcome',value:'miss',evidence:'guard dodges'}];
  e.outcome='contact';
  assert.throws(()=>run(),/locked fact/);
});
test('parallel actors cannot assign competing state or reference a future cause',()=>{
  const {run,m,draft}=fixture();
  const other={...structuredClone(m),id:'reply',actor:'guard',profiles:[],attributes:{},roster:undefined};
  m.roster.push({entity:'guard',role:'active'});
  draft.motions.push(other);
  assert.throws(()=>run(),/action_state_conflict/);
  other.cause='swing';
  assert.throws(()=>run(),/non-earlier cause/);
  m.roster.pop();
  other.shot='s0002';
  for(const e of other.effects)e.shot='s0002';
  assert.throws(()=>run(),/action_state_conflict/);
  other.effects=[];
  assert.throws(()=>run(),/still lodged/);
  other.prop=undefined;other.verb='evade';
  assert.equal(run().status,'preview_ready');
});

test('lodged equipment needs a witnessed extraction even after a camera cut',()=>{
 const {board,run,draft}=fixture();
 board.SCENES[1].moments[0].visible='The giant raises the axe freely.';
 assert.throws(()=>run(),/opening state/);
 draft.motions.unshift({id:'extract',actor:'giant',prop:'axe',shot:'s0002',moment:'a',kind:'directed',profiles:[],
   verb:'extract',path:'upward',cause:'swing',rhythm:'drive',effects:[{id:'pull',shot:'s0002',moment:'b',target:'stone',outcome:'release',witness:'gate',
    deltas:[{entity:'axe',property:'pose',before:'lodged',after:'free'}]}]});
 assert.equal(run().finalTracks['axe.pose'].value,'free');
});
test('attribute profile catalog offers only the missing properties of the chosen mechanics',()=>{
 const {m,run}=fixture();
 delete m.roster;
 m.attributes={};
 for(const [profile,slot] of Object.entries({kick:'pivot',unarmed:'limb',sword:'grip',polearm:'tip',dodge_counter:'threat',
   rush_chase:'gap',aerial:'phase',magic:'medium',giant:'load',group:'roster',projectile:'launcher',vehicle:'traction'})){
   m.profiles=[profile];m.verb=profile==='kick'?'kick':'advance';
   assert.ok(run().nextChoices.some(row=>row.path.endsWith('.'+slot)),profile);
 }
});

test('stable action slices follow playback order and isolate future effects and unordered profiles',async()=>{
 const {actionDigest,actionSlice,actionReceipts,verifyActionReceipts}=await import('../dist/action-spec.js');
 const {board,draft,run,m}=fixture(),scene=board.STRUCTURE.scenes[0];
 const release={id:'pull',shot:'s0002',moment:'b',target:'stone',outcome:'release',witness:'gate',
   deltas:[{entity:'axe',property:'pose',before:'lodged',after:'free'}]};
 draft.motions.unshift({id:'extract',actor:'giant',prop:'axe',shot:'s0002',moment:'a',kind:'directed',profiles:[],
   verb:'extract',path:'upward',cause:'swing',rhythm:'drive',effects:[release]});
 const before=actionDigest(draft);
 m.profiles.reverse();
 assert.equal(before,actionDigest(draft));
 scene.actionSpec=run().draft;
 const slice=id=>actionSlice(scene,id,board);
 const first=slice('s0001'),second=slice('s0002');
 scene.actionSpec.motions[0].effects[0].deltas[0].after='raised';
 assert.equal(slice('s0001'),first);
 scene.actionSpec.motions[0].effects[0].deltas[0].after='free';
 scene.actionSpec.motions[1].effects[1].deltas[0].after='down';
 assert.notEqual(slice('s0002'),second);
 board.STORY.actionReceipts=actionReceipts(board);
 verifyActionReceipts(board);
 delete scene.actionSpec;
 assert.throws(()=>verifyActionReceipts(board),/adoption/);
});
test('stable action edits expose scoped choices and preserve uncertainty across hidden transitions',()=>{
 const {m,run,board}=fixture();
 const delta=m.effects[1].deltas[0];
 delta.observed=false;
 assert.throws(()=>run(),/observation gap/);
 delta.gapReason='Cloud of dust.';
 assert.equal(run().finalTracks['axe.pose'].observed,false);
 board.SCENES[1].moments[1].visible='The axe swings again.';
 assert.throws(()=>run(),/bind the opening/);
 board.SCENES[1].moments[1].visible='A guard waits.';
 const initial=run();
 const edits=[{path:'swing.profiles',before:m.profiles,value:['aerial','giant','group']},
   {path:'swing.effects.hit.deltas.0.after',before:'lodged',value:'grounded'}];
 assert.equal(run({previousDigest:initial.digest,edits}).finalTracks['axe.pose'].value,'grounded');
 m.kind='noncontact';m.effects=[{id:'pass',shot:'s0001',moment:'b',target:'guard',witness:'gate'}];
 const choices=run().nextChoices[0].choices;
 assert.ok(choices.includes('miss')&&!choices.includes('contact'));
});

test('stable action distinguishes passive continuity from reactivation and checks opening references',()=>{
 const {board,draft,run}=fixture();
 draft.entities.axe='the bow';
 const later=board.SCENES[1].moments[0];
 later.visible='The elbow bends. The bow remains lodged.';
 assert.equal(run().status,'preview_ready');
 later.visible+=' The bow flies free.';
 assert.throws(()=>run(),/bind the opening/);
 later.visible='Guard waits.';
 board.SCENES[0].moments[1].pictureNeed='opening';
 assert.equal(run().earliestStage,'S4');
});

test('stable action carries state across playback scenes and resets only with time evidence',()=>{
 const {board,draft,m}=fixture();
 board.STRUCTURE.sequences=[{scenes:[1,2]}];
 board.STRUCTURE.scenes[0].actionSpec=draft;
 const scene={no:2,event:'The giant moves.'};
 board.STRUCTURE.scenes.unshift(scene);
 board.SCENES[1].scene=2;
 const next={id:'move',actor:'giant',prop:'axe',shot:'s0002',moment:'a',kind:'solo',profiles:[],verb:'advance',path:'forward',rhythm:'carry',effects:[]};
 const second={...draft,source:scene.event,motions:[next]},sha='a'.repeat(64);
 const run=()=>resolveAction(board,sha,actionResolveSchema.parse({draft:second,path:'.',sceneNo:2,expectedSha256:sha}));
 assert.throws(run,/still lodged/);
 second.reset={keys:['axe.pose'],evidence:'Later'};
 assert.throws(run,/time cue/);
 scene.timeCue='Later that day';
 assert.equal(run().status,'preview_ready');
 delete second.reset;
 Object.assign(m.effects[1].deltas[0],{property:'custody',before:'guard',after:'giant'});
 delete next.actor;
 assert.equal(run().earliestStage,'S0');
 next.actor='guard';
 assert.throws(run,/wrong holder/);
});

test('Flow warns about a fifth guide before the editor receives a shot',()=>{
  const {run,board}=fixture();
  const moments=board.SCENES[0].moments;
  for(const id of ['d','e','f'])moments.push({...moments[2],id});
  assert.match(run({route:'google_flow'}).warnings.join(),/action_story_images_capacity: s0001/);
  assert.deepEqual(run({route:'gateway_h3'}).warnings,[]);
  moments.pop();
  assert.deepEqual(run({route:'google_flow'}).warnings,[]);
});
