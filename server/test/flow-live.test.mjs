import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {drive} from '../../skills/generate-cut-videos/references/flow-live.mjs';

test('observation can see progress without a video ID but never guesses between results or across a changed gallery',async()=>{
  const project=randomUUID(),original=randomUUID(),name='QA',account='test@example.invalid';
  const binding={project,name,account:createHash('sha256').update(account).digest('hex')};
  const job={action:'observe',binding,approved:{before:[original]},stop:'/does-not-exist/STOP'};
  const input={id:original,type:'image',name:'start.png'};
  const pending={id:null,type:'pending',progress:'8%'};
  const video={id:null,type:'video',name:'New clip'};
  const invoke=(rows,changes={})=>{
    const replies=[{origin:'https://flow.google.com',project,account,name,...changes}];
    replies.push(replies[0],rows);
    return drive({url:async()=> 'https://flow.google.com/project/'+project,
      evaluate:async()=>replies.shift(),click:async()=>assert.fail('No candidate should open')},job);
  };
  assert.deepEqual(await invoke([pending,input]),{state:'processing',progress:'8%'});
  assert.deepEqual(await invoke([{...video,type:'failed'},input]),{state:'unknown',reason:'flow_rejected_check_refund'});
  for (const rows of [[input],[pending],[video,video,input],[video,{...video,name:'Other clip'},input]])
    assert.deepEqual(await invoke(rows),{state:'unknown'});
  for(const changes of [{name:'Other'},{account:'changed@example.invalid'},{project:randomUUID()}])
    await assert.rejects(invoke([pending,input],changes),/binding_changed/);
  await assert.rejects(invoke([],{origin:'https://flow.google.com.invalid'}),/project_unverified/);
});

test('a missing, ambiguous or insufficient account balance cannot send a request or open a purchase',async()=>{
  const project=randomUUID(),account='test@example.invalid',name='QA';
  const binding={project,name,account:createHash('sha256').update(account).digest('hex')};
  async function run(values,action='generate') {
    const identity={origin:'https://flow.google.com',project,account,name};
    const replies=[identity,identity,values,true,identity];
    const clicks=[];
    const result=await drive({url:async()=>identity.origin+'/project/'+project,
      evaluate:async()=>replies.shift(),waitForFunction:async()=>{},
      click:async selector=>clicks.push(selector),mouse:{click:async()=>{}}},
      {action,binding,approved:{credits:15},stop:'/does-not-exist/STOP'});
    assert.deepEqual(clicks,['[aria-label="계정 세부정보"]']);
    return result;
  }
  for(const values of [[],['50','50'],['5,1'],['-1']])
    assert.deepEqual(await run(values),{state:'not_sent',reason:'flow_balance_unverified'});
  assert.deepEqual(await run(['14']),{state:'not_sent',reason:'flow_insufficient_credits'});
  assert.deepEqual(await run(['9,978'],'balance'),{credits:9978});
});
