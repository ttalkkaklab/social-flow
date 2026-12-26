import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import { verifyCast, drive, insertedTile, sharedCandidates } from '../../skills/generate-cut-videos/references/flow-live.mjs';

function handoff(dir,job) {
  const prepared={...job,stop:join(dir,'STOP'),manifest:'b'.repeat(64),handoff:randomUUID(),handoffExpires:Date.now()+60000};
  writeFileSync(join(dir,'dispatch-'+prepared.handoff+'.sha256'),createHash('sha256').update(JSON.stringify(prepared)).digest('hex'));
  return prepared;
}

test('the editor consumes one prepared manifest and refuses direct, changed and replayed requests before opening Flow',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'flow-handoff-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  for(const action of ['sync','draft','generate']){
    const job={action,items:[{sha256:'c'.repeat(64)}],prompt:'Keep the original angle.'};
    await assert.rejects(drive(null,job),/flow_handoff_required/);
    for(const change of [{manifest:'f'.repeat(64)},{items:[]},{prompt:'Change the angle.'}]){
      const original=handoff(dir,job);
      await assert.rejects(drive(null,{...original,...change}),/flow_handoff_changed/);
      await assert.rejects(drive(null,original),/flow_handoff_required/);
    }
  }
});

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
  // A neighbour was rendering at the click. Its failed or finished tile never stands in for this request.
  const hidden=createHash('sha256').update('pending/').digest('hex');
  Object.assign(job,{sharedGrid:true,approved:{before:[hidden,original]}});
  const failed={...video,type:'failed',name:'Neighbour'};
  assert.deepEqual(await invoke([pending,failed,input]),{state:'processing'});
  assert.deepEqual(await invoke([pending,pending,input]),{state:'processing'});
  assert.deepEqual(await invoke([failed,input]),{state:'unknown'}); // it failed in the neighbour's own row
  assert.deepEqual(await invoke([{...failed,name:'Mine'},failed,input]),{state:'unknown',reason:'flow_rejected_check_refund'});
  assert.deepEqual(await invoke([pending,failed]),{state:'unknown'}); // an earlier tile is missing
});

test('an unchanged editor can observe a fresh bound gallery without a second click',async()=>{
  const project=randomUUID(),id=randomUUID(),account='owner@example.invalid',name='Film';
  const identity={origin:'https://flow.google.com',project,account,name};
  const job={action:'observe',sharedGrid:true,items:[{id}],approved:{before:[id]},stop:'/does-not-exist/STOP',
    binding:{project,name,account:createHash('sha256').update(account).digest('hex')}};
  const input={id,type:'image',name:'one.png'};
  let closed=0;
  const page=(rows,who=identity)=>{
    const replies=[who,who,rows];
    return {url:async()=>identity.origin+'/project/'+project,evaluate:async()=>replies.shift(),
      waitForFunction:async()=>{},close:async()=>{closed++;},click:async()=>assert.fail('No generation or import')};
  };
  const run=(rows,who)=>drive(page([input]),job,async()=>page(rows,who));
  assert.deepEqual(await run([input]),{state:'unknown',reason:'flow_submission_unconfirmed'});
  assert.deepEqual(await run([{type:'pending',progress:'17%'},input]),{state:'processing',progress:'17%'});
  await assert.rejects(run([input],{...identity,project:randomUUID()}),/binding_changed/);
  assert.equal(closed,3);
});

test('rotated thumbnail URLs require byte-identical images and a unique gallery owner',async t=>{
  const {previewAliases}=await import('../../skills/generate-cut-videos/references/flow-live.mjs');
  const id=randomUUID(),base='https://flow.google.com/asb/',tile=base+'new',chip=base+'old';
  const media=[{src:tile,dataset:{mediaId:id}}],chips=[{src:chip,closest:()=>null}];
  let content='same';
  const doc={querySelectorAll:q=>q.startsWith('flow-grid')?media:chips};
  const fetchImage=async src=>new Response(src===tile?'same':content,{headers:{'content-type':'image/png'}});
  for(const [key,value] of Object.entries({document:doc,fetch:fetchImage})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
    Object.defineProperty(globalThis,key,{configurable:true,value});
  }
  assert.deepEqual(await previewAliases([id]),[{index:0,id,chip,tile}]);
  content='different';
  assert.deepEqual(await previewAliases([id]),[]);
  content='same';
  media.push({src:tile,dataset:{mediaId:randomUUID()}});
  assert.deepEqual(await previewAliases([id]),[]);
  media.pop();
  chips[0].src='https://other.example.invalid/asb/old';
  assert.deepEqual(await previewAliases([id]),[]);
});

test('a missing, ambiguous or insufficient account balance cannot send a request or open a purchase',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'flow-balance-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const project=randomUUID(),account='test@example.invalid',name='QA';
  const binding={project,name,account:createHash('sha256').update(account).digest('hex')};
  async function run(values,action='generate',backdrop=true) {
    const identity={origin:'https://flow.google.com',project,account,name};
    const replies=[identity,identity,values,backdrop,identity];
    const clicks=[];
    const result=await drive({url:async()=>identity.origin+'/project/'+project,
      evaluate:async()=>replies.shift(),waitForFunction:async()=>{},
      click:async selector=>clicks.push(selector),mouse:{click:async()=>assert.equal(backdrop,true)}},
      action==='generate'?handoff(dir,{action,binding,approved:{credits:15}}):{action,binding,stop:join(dir,'STOP')});
    assert.deepEqual(clicks,['[aria-label="계정 세부정보"]']);
    return result;
  }
  for(const values of [[],['50','50'],['5,1'],['-1']])
    assert.deepEqual(await run(values),{state:'not_sent',reason:'flow_balance_unverified'});
  assert.deepEqual(await run(['14']),{state:'not_sent',reason:'flow_insufficient_credits'});
  assert.deepEqual(await run(['99'],'generate',false),{state:'not_sent',reason:'flow_account_panel_changed'});
  assert.deepEqual(await run(['9,978'],'balance'),{credits:9978});
});

test('the unsaved character form must belong to the bound account and project before portrait selection',async()=>{
  const project=randomUUID(),account='owner@example.invalid',origin='https://flow.google.com',name='QA';
  const identity={origin,project,account,name};
  const binding={project,name,account:createHash('sha256').update(account).digest('hex')};
  const item={name:'sf-0123456789abcdef01234567.png',id:randomUUID(),type:'image'};
  const job={action:'character',binding,stop:'/does-not-exist/STOP',item,name:'Original King'};
  const form={origin,path:'/project/'+project+'/character',account};
  const proof={...form,path:form.path+'/'+randomUUID(),single:true,key:randomUUID()};
  const clicks=[];
  async function open(changes,mediaMenu=false) {
    clicks.length=0;
    const replies=[identity,[item],[item],identity,mediaMenu,true,{...form,...changes},proof,
      {...proof,title:job.name,alias:job.name},identity];
    return drive({url:async()=>origin+'/project/'+project,evaluate:async()=>replies.shift(),
      waitForFunction:async()=>{},waitForSelector:async()=>{},press:async()=>{},fill:async()=>{},
      click:async target=>clicks.push(target)},job);
  }
  for(const changes of [{account:'other@example.invalid'},{path:form.path+'/existing'},
    {path:'/project/'+randomUUID()+'/character'},{origin:'https://flow.google.com.invalid'}]) {
    await assert.rejects(open(changes),/flow_character_form_changed/);
    assert.equal(clicks.some(c=>c.includes(item.name)),false);
  }
  for(const mediaMenu of [false,true]) {
    assert.deepEqual(await open({},mediaMenu),{id:proof.path.split('/').at(-1),key:proof.key});
    assert.ok(clicks.some(c=>c.includes(mediaMenu?'캐릭터 만들기':'신규 캐릭터')));
  }
  assert.equal(clicks.filter(c=>c.includes(item.name)).length,1);
});

test('an opaque motion thumbnail requires the original media ID on the bound edit page',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'flow-motion-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const project=randomUUID(),account='owner@example.invalid',origin='https://flow.google.com',name='QA';
  const identity={origin,project,account,name};
  const binding={project,name,account:createHash('sha256').update(account).digest('hex')};
  const item={name:'sf-0123456789abcdef01234567.mp4',id:randomUUID(),sha256:'a'.repeat(64)};
  const job={action:'sync',binding,stop:'/does-not-exist/STOP',items:[item]};
  const row={name:item.name.slice(0,-4),type:'video',id:null};
  const path='/project/'+project+'/edit/'+randomUUID();
  const run=async changes=>{
    const replies=[identity,identity,[row],identity,{origin,path,ids:[item.id],...changes},identity];
    let open=false;
    return drive({url:async()=>origin+(open?path:'/project/'+project),
      evaluate:async()=>replies.shift(),waitForFunction:async()=>{},waitForSelector:async()=>{},
      click:async()=>{open=!open;}},handoff(dir,job));
  };
  assert.deepEqual((await run({})).items,[{id:item.id,sha256:item.sha256,uploaded:false}]);
  await assert.rejects(run({ids:[randomUUID()]}),/remote_media_changed/);
  for(const change of [{ids:[]},{ids:[item.id,item.id]},{path:path.replace(project,randomUUID())}])
    await assert.rejects(run(change),/motion_unverified/);
});

test('conditional activation rejects stale text, changed price and lost focus before a single click', async t=>{
  const {editorBoundary,finishVoiceAttempt}=await import('../../skills/generate-cut-videos/references/flow-live.mjs');
  const button={click(){clicks++;}};
  const account={ariaLabel:'Google (user@example.invalid)',getClientRects:()=>[1]};
  let clicks=0, text='Reviewed', focused=true, tiles=[];
  let tags=[], materials=[], inactive=false;
  const doc={hasFocus:()=>focused,body:{innerText:'생성 시 42 크레딧'},
    querySelectorAll:q=>q.includes('contenteditable')?[{getClientRects:()=>[1],querySelectorAll:()=>tags,children:[{innerText:text}]}]:
      q.includes('생성 시작')?[button]:q.includes('@')?[account]:q==='flow-grid-tile-container'?tiles:q==='button.chip-container'?materials:[],
    querySelector:q=>q.includes('수정 가능한')?{value:'Film'}:q.includes('생성 시작')?button:null};
  for(const [key,value] of Object.entries({document:doc,location:{origin:'https://flow.google.com',pathname:'/project/one'}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
    Object.defineProperty(globalThis,key,{configurable:true,value});
  }
  const guard={model:null,chosen:[],account:account.ariaLabel,expected:editorBoundary(null),credits:42,project:'one',name:'Film',expiresAt:Date.now()+60000};
  guard.revision=editorBoundary(guard);
  assert.equal(typeof guard.revision,'string');
  assert.equal(editorBoundary({...guard,model:'different'}),false);
  assert.equal(editorBoundary({...guard,chosen:[['x2']]}),false);
  text='Changed';assert.equal(editorBoundary(guard),false);
  text='Reviewed';assert.equal(editorBoundary({...guard,credits:41}),false);
  focused=false;assert.equal(editorBoundary(guard),false);
  focused=true;tiles=[{ariaLabel:'extra',querySelector:()=>null}]; // a neighbour's new tile changes nothing here
  assert.equal(editorBoundary({...guard,revision:null}),guard.revision);
  tiles=[];
  tags=[{innerText:'Reviewed',classList:{contains:()=>false},dataset:{entityId:'other',mentionId:'other',referenceType:'entity'}}];
  assert.equal(editorBoundary(guard),false);
  assert.equal(clicks,0);
  materials=[{closest:()=>true,innerText:'',querySelector:q=>q==='img'?{src:'portrait',naturalWidth:32}:inactive}];
  const castGuard={...guard,expected:editorBoundary(null),revision:null};
  castGuard.revision=editorBoundary(castGuard);
  assert.equal(typeof castGuard.revision,'string');
  inactive=true;
  assert.equal(editorBoundary(castGuard),false);
  inactive=false;
  tags[0].dataset.referenceType='voice';
  assert.equal(editorBoundary(castGuard),false);
  tags[0].dataset.referenceType='entity';
  tags[0].dataset.entityId=tags[0].dataset.mentionId='replaced';
  assert.equal(editorBoundary(castGuard),false);
  tags=[];
  assert.equal(editorBoundary(castGuard),false);
  assert.equal(clicks,0);
  materials=[];
  assert.equal(editorBoundary(guard),true);
  assert.equal(clicks,1);
  let validate,blocked=0;
  Object.assign(button,{dataset:{},addEventListener:(_,fn)=>{validate=fn;},removeEventListener:()=>{}});
  const native={...guard,native:'attempt-1'};
  const event={preventDefault:()=>blocked++,stopImmediatePropagation(){}};
  assert.equal(editorBoundary(native),true);
  assert.equal(button.dataset.flowApproval,native.native);
  assert.equal(finishVoiceAttempt('other'),undefined);
  doc.body.innerText='생성 시 43 크레딧';
  validate(event);
  assert.equal(blocked,1);
  assert.equal(finishVoiceAttempt(native.native),'blocked');
  doc.body.innerText='생성 시 42 크레딧';
  assert.equal(editorBoundary(native),true);
  validate(event);
  assert.equal(blocked,1);
  assert.equal(finishVoiceAttempt(native.native),'accepted');
  assert.equal(button.dataset.flowApproval,undefined);
  assert.equal(editorBoundary(native),true);
  assert.equal(finishVoiceAttempt(native.native),undefined);
  const now=Date.now();
  t.mock.method(Date,'now',()=>now);
  assert.equal(editorBoundary(native),true);
  Date.now.mock.mockImplementation(()=>now+5001);
  validate(event);
  assert.equal(finishVoiceAttempt(native.native),'blocked');
  assert.equal(blocked,2);
  assert.equal(clicks,1);
});

test('native click accepts an identical Generate-button hover tooltip quote and blocks conflicting quotes',async t=>{
  const {editorBoundary,finishVoiceAttempt}=await import('../../skills/generate-cut-videos/references/flow-live.mjs');
  let validate,blocked=0;
  const button={dataset:{},addEventListener:(_,fn)=>{validate=fn;},removeEventListener:()=>{}};
  const account={ariaLabel:'Google (user@example.invalid)',getClientRects:()=>[1]};
  const doc={hasFocus:()=>true,hidden:false,body:{innerText:'생성 시 36 크레딧이 사용됩니다'},
    querySelectorAll:q=>q.includes('contenteditable')?[{getClientRects:()=>[1],querySelectorAll:()=>[],children:[{innerText:'Reviewed'}]}]:
      q.includes('생성 시작')?[button]:q.includes('@')?[account]:
      q.includes('role=radio')?[{innerText:'16:9'},{innerText:'720p'}]:[],
    querySelector:q=>q.includes('수정 가능한')?{value:'Film'}:q.includes('생성 시작')?button:
      q.includes('모델 제품군 선택')?{innerText:'Omni 1.2 Flash'}:null};
  for(const [key,value] of Object.entries({document:doc,location:{origin:'https://flow.google.com',pathname:'/project/one'}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
    Object.defineProperty(globalThis,key,{configurable:true,value});
  }
  const guard={model:'Omni 1.2 Flash',chosen:[['16:9'],['720p']],account:account.ariaLabel,
    expected:editorBoundary(null),credits:36,project:'one',name:'Film',expiresAt:Date.now()+60000};
  guard.revision=editorBoundary(guard);
  const event={preventDefault:()=>blocked++,stopImmediatePropagation(){}};

  // Hovering the Generate button duplicates the exact approved quote in a tooltip.
  assert.equal(editorBoundary({...guard,native:'a1'}),true);
  doc.body.innerText='생성 시 36 크레딧이 사용됩니다\n생성 시 36 크레딧이 사용됩니다';
  validate(event);
  assert.equal(finishVoiceAttempt('a1'),'accepted');
  assert.equal(blocked,0);

  // Conflicting quotes must still be blocked.
  doc.body.innerText='생성 시 36 크레딧이 사용됩니다';
  assert.equal(editorBoundary({...guard,native:'a2'}),true);
  doc.body.innerText='생성 시 36 크레딧이 사용됩니다\n생성 시 48 크레딧이 사용됩니다';
  validate(event);
  assert.equal(finishVoiceAttempt('a2'),'blocked');
  assert.equal(blocked,1);
});

test('a repeated Flow title requires an unambiguous insertion, even after earlier duplicates',()=>{
  const find=(old,now)=>insertedTile([...old],[...now].map(id=>({type:'video',id})));
  assert.equal(find('abc','xabcde'),0);
  assert.equal(find('abc','xacbde'),-1);
  assert.equal(find('abc','xabcx'),-1);
  assert.equal(find('abc','cabc'),0);
  assert.equal(find('cabc','cabac'),3);
  assert.equal(find('abc','abbc'),-1);
  assert.equal(find('abc','cacb'),-1);
  assert.equal(find('abc','acdd'),-1);
});

test('prepareEditor rejects when a required registered character tile is missing from the live project',async()=>{
  const {prepareEditor}=await import('../../skills/generate-cut-videos/references/flow-live.mjs');
  const project=randomUUID(),account='owner@example.invalid',name='QA',mediaId=randomUUID();
  const binding={project,name,account:createHash('sha256').update(account).digest('hex')};
  const identity={origin:'https://flow.google.com',project,account,name};
  const job={binding,stop:'/does-not-exist/STOP',mode:'frames',aspect:'16:9',resolution:'720p',seconds:4,
    model:'Omni 1.2 Flash',prompt:'Hold still.',items:[{id:mediaId,name:'sf-0123456789abcdef01234567.png'}],
    requiredCharacters:['Mina']};
  const run=async tiles=>{
    const replies=[
      false,false,false, // ensureEditor checks
      {text:'Hold still.',chips:[mediaId],agent:'false',end:true,ready:true,summary:'4초'}, // initial composition
      'false', // return-silent-videos
      true, // hasModeRadios
      {chosen:[['동영상'],['프레임'],['16:9'],['720p'],['x1']],model:'Omni 1.2 Flash',credits:12,seconds:4,summary:'4초'}, // options state
      {text:'Hold still.',chips:[mediaId],agent:'false',end:true,ready:true,summary:'4초'}, // draft composition
      identity, // verify
      tiles, // grid
    ];
    return prepareEditor({
      evaluate:async()=>replies.shift(),
      click:async()=>{},
      waitForSelector:async()=>{},
      keyboard:{press:async()=>{}},
    },job,false);
  };
  await assert.rejects(run([{name:'sf-0123456789abcdef01234567.png',id:mediaId,type:'image',progress:null}]),/flow_character_missing/);
  const proof=await run([
    {name:'Mina',id:null,type:'character',progress:null},
    {name:'sf-0123456789abcdef01234567.png',id:mediaId,type:'image',progress:null},
  ]);
  assert.equal(proof.credits,12);
});

test('visible characters require active materials and exact ordered entity tags',async ()=>{
  const characters=['Mina','Lee'].map(name=>({name,id:randomUUID()}));
  const job={characters,mode:'ingredients'};
  const draft={mentions:characters.map(({id,name})=>({id,name})),portraits:['a','b']};
  verifyCast(job,draft);
  for(const change of [{mentions:[]},{mentions:[...draft.mentions].reverse()},{portraits:['a',null]},
    {mentions:[draft.mentions[0],null]},{portraits:['a','b','c']},{mentions:[draft.mentions[0],{id:randomUUID(),name:'Lee'}]}])
    assert.throws(()=>verifyCast(job,{...draft,...change}),/character_attachment_changed/);
  assert.throws(()=>verifyCast({...job,mode:'frames'},draft),/character_ingredients_required/);
  const framed={...job,mode:'frames',reviewedStart:'digest',items:[{sha256:'digest',uses:[{role:'start'}]}]};
  assert.throws(()=>verifyCast(framed,draft),/character_ingredients_required/);
  for(const action of ['draft','generate'])
    await assert.rejects(drive(null,{...framed,action}),/character_ingredients_required/);
  assert.throws(()=>verifyCast({...framed,reviewedStart:'stale'},draft),/character_ingredients_required/);
  assert.throws(()=>verifyCast({...job,characters:[...characters,...characters]},draft),/character_limit_exceeded/);
});

test('shared galleries exclude earlier videos and concurrent uploads and reject ambiguous history',()=>{
  const video=id=>({type:'video',id});
  const before=['old'];
  const rows=[video('first'),{type:'image',id:'upload'},video('other'),video('old')];
  assert.deepEqual(sharedCandidates(before,rows),[0,2]);
  assert.equal(sharedCandidates(before,rows.slice(0,-1)),null);
  // New tiles push the last rows out of the page. Rows below the earlier tiles are older takes.
  const long=['a','b','c','d'], pending=createHash('sha256').update('pending/').digest('hex');
  assert.deepEqual(sharedCandidates(long,[video('mine'),video('a'),video('b'),video('c')]),[0]);
  // A retake can carry the title of an earlier take, and a neighbour finishes in its own row.
  assert.deepEqual(sharedCandidates(long,[video('a'),video('a'),video('b'),video('c')]),[0]);
  assert.deepEqual(sharedCandidates([pending,...long],[video('mine'),video('neighbour'),video('a'),video('b'),video('c')]),[0]);
  assert.deepEqual(sharedCandidates(long,[video('a'),video('mine'),video('b'),video('c')]),[1]);
  assert.deepEqual(sharedCandidates(long,[video('mine'),video('a'),video('b'),video('c'),video('d'),video('older')]),[0]);
  assert.equal(sharedCandidates(long,[video('mine'),video('a'),video('c'),video('d')]),null);
  assert.equal(sharedCandidates(long,[video('mine'),video('b'),video('a')]),null);
  assert.equal(sharedCandidates(long,[video('d'),video('a'),video('b')]),null);
  assert.equal(sharedCandidates(before,[video('old'),...rows]),null);
});

test('revoking a camera review during browser preparation stops generation with zero Generate clicks', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-live-guard-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const receiptFile = join(dir, '1.json');
  const initialReceipt = JSON.stringify({ verdict: 'ready' });
  writeFileSync(receiptFile, initialReceipt);
  const receiptSha = createHash('sha256').update(initialReceipt).digest('hex');

  const project = randomUUID(), account = 'test@example.invalid', name = 'QA', mediaId = randomUUID();
  const binding = { project, name, account: createHash('sha256').update(account).digest('hex') };
  const identity = { origin: 'https://flow.google.com', project, account, name };
  const draftState = { text: 'Hold still.', chips: [mediaId], agent: 'false', end: true, ready: true, summary: '4초' };
  const options = { chosen: [['동영상'], ['프레임'], ['16:9'], ['720p'], ['x1']], model: 'Omni 1.2 Flash', credits: 12, seconds: 4, summary: '4초' };
  const tiles = [{ name: 'sf-0123456789abcdef01234567.png', id: mediaId, type: 'image', progress: null }];
  const readback = createHash('sha256').update(JSON.stringify({
    quote: options, draft: draftState,
  })).digest('hex');

  const clicks = [];
  let step = 0;
  const replies = [
    identity, // enter
    identity, // balance verify
    ['50'], // balance credits
    true, // backdrop close
    identity, // balance post-verify
    false, false, false, // ensureEditor
    draftState, // initial composition
    'false', // return-silent-videos
    true, // hasModeRadios
    options, // options state
    draftState, // post-options composition
    identity, // verify
    tiles, // grid
  ];
  const result = await drive({
    url: async () => identity.origin + '/project/' + project,
    evaluate: async () => {
      step++;
      // Simulate an independent reviewer revoking the camera review mid-preparation!
      if (step === 10) writeFileSync(receiptFile, JSON.stringify({ verdict: 'needs_changes' }));
      return replies.shift();
    },
    click: async selector => { clicks.push(selector); },
    waitForFunction: async () => {},
    waitForSelector: async () => {},
    mouse: { click: async () => {} },
    keyboard: { press: async () => {} },
  }, handoff(dir,{
    action: 'generate',
    binding,
    stop: '/does-not-exist/STOP',
    mode: 'frames',
    aspect: '16:9',
    resolution: '720p',
    seconds: 4,
    model: 'Omni 1.2 Flash',
    prompt: 'Hold still.',
    items: [{ id: mediaId, name: 'sf-0123456789abcdef01234567.png' }],
    approved: { credits: 12, readback, before: [mediaId], expiresAt: Date.now() + 60000 },
    maxCredits: 12,
    evidenceGuard: { [receiptFile]: receiptSha },
  }));
  assert.deepEqual(result, { state: 'not_sent', reason: 'flow_review_changed' });
  assert.equal(clicks.some(c => c.includes('생성 시작')), false);
});

test('off-screen voices must be active audio mentions in speaker order',()=>{
  const voiceLinks=['Mina','Kim'].map(name=>({name,id:randomUUID(),standalone:true}));
  const job={mode:'ingredients',voiceLinks};
  const mentions=voiceLinks.map(({id,name})=>({audioId:id,name}));
  const draft={mentions,voiceChips:[true,true]};
  const materials=voiceLinks.map(v=>v.id);
  verifyCast(job,draft,materials);
  assert.throws(()=>verifyCast(job,draft),/voice_attachment/);
  assert.throws(()=>verifyCast(job,draft,[...materials].reverse()),/voice_attachment/);
  assert.throws(()=>verifyCast(job,{...draft,voiceChips:[true,false]},materials),/voice_attachment/);
  assert.throws(()=>verifyCast(job,{...draft,mentions:[...mentions].reverse()},materials),/attachment_changed/);
  assert.throws(()=>verifyCast({...job,mode:'frames'},draft),/voice_ingredients/);
});

test('prepareEditor selects Veo 3.1 Lite [Lower Priority] with duration radio and verifies 0-credit quote',async()=>{
  const {prepareEditor}=await import('../../skills/generate-cut-videos/references/flow-live.mjs');
  const project=randomUUID(),account='owner@example.invalid',name='QA',mediaId=randomUUID();
  const binding={project,name,account:createHash('sha256').update(account).digest('hex')};
  const identity={origin:'https://flow.google.com',project,account,name};
  const summary='Veo 3.1 - Lite [Lower Priority]\n16:9\n6초\nx1';
  const job={binding,stop:'/does-not-exist/STOP',mode:'frames',aspect:'16:9',resolution:'720p',seconds:6,
    model:'Veo 3.1 - Lite [Lower Priority]',prompt:'Hold still.',
    items:[{id:mediaId,name:'sf-0123456789abcdef01234567.png'}]};
  const clicks=[];
  const replies=[
    false,false,false, // ensureEditor
    {text:'Hold still.',chips:[mediaId],agent:'false',end:true,ready:true,summary}, // initial composition
    'false', // return-silent-videos
    false, // hasModeRadios (current /animate popover omits mode radios)
    {chosen:[['16:9'],['6초'],['x1']],model:'Veo 3.1 - Lite [Lower Priority]',credits:0,seconds:6,summary}, // options state
    {text:'Hold still.',chips:[mediaId],agent:'false',end:true,ready:true,summary}, // draft composition
    identity, // verify
    [{name:'sf-0123456789abcdef01234567.png',id:mediaId,type:'image',progress:null}], // grid
  ];
  const proof=await prepareEditor({
    evaluate:async()=>replies.shift(),
    click:async selector=>{clicks.push(selector);},
    waitForSelector:async()=>{},
    keyboard:{press:async()=>{}},
  },job,false);
  assert.equal(proof.credits,0);
  // Edit path switches model dropdown from Omni 1.2 Flash to Veo 3.1 - Lite [Lower Priority] and picks the 6초 radio (no range press).
  const editClicks=[];
  let rangePressed=false;
  const editReplies=[
    false,false,false, // ensureEditor
    {text:'',chips:[],agent:'false',end:true,ready:false,summary:'Omni 1.2 Flash\n16:9\n4초\nx1'}, // initial empty composition
    'false', // return-silent-videos (edit options)
    'Omni 1.2 Flash', // currentModel
    false, // hasModeRadios
    ['true'], // choose 16:9
    ['false'], // choose 6초
    ['true'], // choose x1
    {chosen:[['16:9'],['6초'],['x1']],model:'Veo 3.1 - Lite [Lower Priority]',credits:0,seconds:6,summary}, // edit options state
    identity, // verify before attach
    [{name:'sf-0123456789abcdef01234567.png',id:mediaId,type:'image',progress:null}], // matches grid
    ['false'], // picker option
    true, // pickerMatches
    identity, // verify before picker click
    false, // listbox closed
    identity, // verify after attach
    true, // activeElement matches editor
    'false', // return-silent-videos (readback options)
    false, // hasModeRadios
    {chosen:[['16:9'],['6초'],['x1']],model:'Veo 3.1 - Lite [Lower Priority]',credits:0,seconds:6,summary}, // readback options state
    {text:'Hold still.',chips:[mediaId],agent:'false',end:true,ready:true,summary}, // draft composition
    identity, // verify
    [{name:'sf-0123456789abcdef01234567.png',id:mediaId,type:'image',progress:null}], // grid
  ];
  const editProof=await prepareEditor({
    evaluate:async()=>editReplies.shift(),
    click:async selector=>{editClicks.push(selector);},
    focus:async()=>{},
    fill:async()=>{},
    press:async()=>{rangePressed=true;},
    waitForSelector:async()=>{},
    waitForFunction:async()=>{},
    keyboard:{press:async()=>{},insertText:async()=>{}},
  },job,true);
  assert.equal(editProof.credits,0);
  assert.equal(rangePressed,false);
  assert.ok(editClicks.some(c=>c.includes('모델 제품군 선택')));
  assert.ok(editClicks.some(c=>c.includes('Veo 3.1 - Lite [Lower Priority]')));
  assert.ok(editClicks.some(c=>c.includes('6초')));
});
