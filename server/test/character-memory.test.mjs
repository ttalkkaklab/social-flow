import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {manageProject} from '../dist/project.js';
import {setupProject} from './workflow-fixture.mjs';
import {readAuthoringStatus} from '../dist/production-workflow.js';
import {ROUTES} from '../dist/handlers.js';
import {assessKnowledge} from '../../skills/storyboard/references/story-knowledge.js';

const call = async (name,args)=>JSON.parse((await ROUTES['character_memory_'+name](args)).content[0].text);
const review={reader:'Editor',independent:true,performance:'Verified speech and timing',coverage:'Partial legacy record',roleSafety:'Checked both roles'};
const approve=(plan,preview)=>call('accept',{...plan,expectedDigest:preview.digest,approved:true,review});
function fixture(t) {
  const workspace=mkdtempSync(join(tmpdir(),'memory-'));
  t.after(()=>rmSync(workspace,{force:true,recursive:true}));
  setupProject(workspace);
  const cast=['alice','bob'].map(actor=>({actor,persona:actor}));
  function episode(topic) {
    const {episode}=manageProject({action:'episode',workspace,topic});
    const dir=join(episode,'storyboard');
    writeFileSync(join(dir,'cast.json'),JSON.stringify({characters:cast.map(({actor:id})=>({id,source:'../../../assets/characters/'+id+'/identity.md'}))}));
    writeFileSync(join(dir,'scenario.md'),'Alice sees a key. Bob returns it.');
    return episode;
  }
  const first=episode('first'),second=episode('second'), channel=dirname(dirname(first));
  for (const {actor} of cast) {
    const folder=join(channel,'assets','characters',actor);
    mkdirSync(folder,{recursive:true});
    writeFileSync(join(folder,'identity.md'),actor);
  }
  const base={episode:first,series:'series'};
  const key={holder:'alice',persona:'alice',via:'baseline',event:'key',quote:'Alice sees a key.',text:'A key is here.',kind:'seen',slot:'key',at:2};
  const entry={episode:first,baseline:true,start:1,end:3,cast,changes:[key]};
  const plan={...base,expectedHead:null,entries:[entry]};
  return {first,second,base,channel,key,entry,plan};
}

test('Draft isolation, stale acceptance, replay, and private prior evidence',async t=>{
  const {base,plan,second,channel,key}=fixture(t);
  const preview=await call('preview',plan);
  const staged=await call('stage',plan);
  assert.equal((await call('read',base)).head,null);
  await assert.rejects(call('read',{...base,edition:staged.memory.head}),/unapproved/);
  const pin={series:base.series,head:preview.head};
  const check=(character,causalAt,memory=pin)=>assessKnowledge({memory,kind:'fiction',cast:[{id:character}],beats:[{events:[
    {kind:'dialogue',character,key:'use',text:'There is a key.',causalAt,knowledge:{stance:'fact',unknown:'Who owns it?',
      prior:[{slot:'key',revision:preview.head,persona:'alice',event:'key',quote:key.text}]}}
  ]}]},{directory:join(second,'storyboard')}).findings;
  assert.deepEqual(check('alice',4,staged.memory),[]);
  const sheet=join(channel,'assets/characters/alice/identity.md');
  writeFileSync(sheet,'new');
  await assert.rejects(approve(plan,preview),/review_stale/);
  writeFileSync(sheet,'alice');
  await approve(plan,preview);
  await assert.rejects(approve(plan,preview),/memory_stale/);
  assert.deepEqual(check('alice',4),[]);
  assert.ok(check('bob',4).some(f=>f.code==='knowledge_prior'));
  assert.ok(check('alice',2).some(f=>f.code==='knowledge_prior'));
  assert.ok(check('alice',4,staged.memory).some(f=>f.code==='knowledge_history'));
  assert.ok(check('alice',4,{...staged.memory,base:preview.head}).some(f=>f.code==='knowledge_history'));
  writeFileSync(sheet,'new');
  const replacement={...plan,expectedHead:preview.head,replaceFrom:'first'};
  assert.equal((await call('preview',replacement)).head,preview.head);
  replacement.entries[0].cast[0].refreshIdentity=true;
  await approve(replacement,await call('preview',replacement));
  const past=await call('read',{...base,holder:'alice',edition:preview.head});
  assert.equal(past.identity.source,'alice');
  assert.equal((await call('read',{...base,holder:'alice'})).identity.source,'new');
  assert.ok(check('alice',4).some(f=>f.code==='knowledge_history'));
});

test('Unseen fulfillment leaves the holder view unchanged. Reject incomplete forks and damaged history.',async t=>{
  const {entry,key,second,plan,base,channel}=fixture(t);
  const one={...plan,entries:[{...entry,changes:[{...key,kind:'promise'}]}]};
  const {head}=await approve(one,await call('preview',one));
  const role={...base,holder:'alice',roleOnly:true};
  const before=await call('read',role);
  assert.deepEqual(before,{coverage:'partial',memories:[{kind:'promise',text:key.text}]});
  const two={...plan,expectedHead:head,entries:[{...entry,episode:second,start:4,end:6,changes:[
    {...key,holder:null,via:'world',kind:'world',at:5,text:'Key returned.',quote:'Bob returns it.'}]}]};
  const next=await approve(two,await call('preview',two));
  assert.deepEqual(await call('read',role),before);
  await assert.rejects(call('preview',{...one,replaceFrom:'first',expectedHead:next.head}),/incomplete_suffix/);
  writeFileSync(join(channel,'continuity','series',head+'.json'),'{}');
  await assert.rejects(call('read',base),/corrupt/);
});

test('An unreviewed episode can only preview. Reject overhearing and bind export bytes.',async t=>{
  const {entry,key,plan,first}=fixture(t);
  const file=join(first,'storyboard/scenario.md');
  const line={kind:'dialogue',key:'key',character:'bob',to:'alice',text:key.quote};
  const save=event=>writeFileSync(file,'\x60\x60\x60scenario-json\n'+JSON.stringify({beats:[{events:[event]}]})+'\n\x60\x60\x60\n');
  save(line);
  const media=join(first,'cut.mp4');
  writeFileSync(media,'first');
  const draft={...plan,entries:[{...entry,baseline:false,changes:[{...key,kind:'report',via:'heard'}],
    cut:{export:'cut.mp4',clips:[{file:'cut.mp4',trimIn:0,trimOut:1,mix:'original'}]}}]};
  const preview=await call('preview',draft);
  await assert.rejects(approve(draft,preview),/review_required/);
  writeFileSync(media,'second');
  await assert.rejects(approve(draft,preview),/review_stale/);
  save({...line,causalAt:3});
  await assert.rejects(call('preview',draft),/memory_event_time/);
  save({...line,delivery:'voiceover'});
  await assert.rejects(call('preview',draft),/memory_access/);

  // Simulate the story and storyboard receipts for a reviewed final cut.
  save(line);
  writeFileSync(file,'Alice listens.\n'+readFileSync(file,'utf8'));
  const board = {SCENES:[{scene:1,cut:1}]};
  writeFileSync(join(first,'storyboard/scenes.js'),'window.SCENES = '+JSON.stringify(board.SCENES)+';');
  writeFileSync(join(first,'storyboard/synopsis.md'),'Alice finds a key.');
  const {storyRevision:story,boardRevision:storyboard}=readAuthoringStatus(first,board);
  assert.ok(story && storyboard);
  writeFileSync(join(first,'.work/production-workflow.json'),JSON.stringify({authoring:{story,storyboard}}));
  const ready=await call('preview',draft);
  assert.deepEqual(ready.reasons,[]);
  await approve(draft,ready);
  assert.equal((await call('read',{episode:first,series:plan.series,holder:'alice'})).claims[0].kind,'report');
});
