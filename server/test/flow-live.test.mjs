import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import { verifyCast, drive, imageResult, editorBoundary, insertedTile, sharedCandidates, matches, pickerAssetTarget } from '../../skills/generate-cut-videos/references/flow-live.mjs';

function handoff(dir,job) {
  const prepared={...job,stop:join(dir,'STOP'),manifest:'b'.repeat(64),handoff:randomUUID(),handoffExpires:Date.now()+60000};
  writeFileSync(join(dir,'dispatch-'+prepared.handoff+'.sha256'),createHash('sha256').update(JSON.stringify(prepared)).digest('hex'));
  return prepared;
}

test('registered image IDs survive duplicate filenames in a virtualized gallery',async t=>{
  const expected=randomUUID(),other=randomUUID(),name='sf-0123456789abcdef01234567.png';
  const image=id=>({tagName:'IMG',dataset:{mediaId:id},src:'https://flow.google.com/asb/'+id});
  const tile=id=>({ariaLabel:name,innerText:'',querySelector:q=>q==='[data-media-id]'?image(id):null});
  const scroller={scrollTop:0,scrollHeight:1800,clientHeight:600};
  const unrelated={...tile(randomUUID()),ariaLabel:'constructor'};
  let pages=[[tile(other)],[unrelated,tile(other)],[tile(expected)]];
  const document={querySelector:q=>q==='.cdk-virtual-scrollable'?scroller:null,
    querySelectorAll:q=>q==='flow-grid-tile-container'?pages[Math.min(2,Math.floor(scroller.scrollTop/600))]:[]};
  for(const [key,value] of Object.entries({document,location:{pathname:'/project/film'}})) {
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
    Object.defineProperty(globalThis,key,{configurable:true,value});
  }
  t.after(()=>delete globalThis.__sfOffscreen);
  const page={evaluate:async(fn,arg)=>fn(arg)};
  assert.equal(await matches(page,{name,id:expected},{},{}),expected);
  assert.equal(scroller.scrollTop,0);
  pages=[[tile(other),tile(expected)],[tile(other)],[tile(expected)]];
  assert.equal(await matches(page,{name,id:expected},{},{}),expected);
  delete globalThis.__sfOffscreen;
  pages=[[tile(other)],[tile(other)],[tile(other)]];
  await assert.rejects(matches(page,{name,id:expected},{},{}),/remote_media_changed/);
  globalThis.__sfOffscreen={path:'/project/film',byName:{[name]:[{name,id:expected,type:'image',progress:null}]},
    byId:{[expected]:['https://flow.google.com/asb/'+expected]}};
  await assert.rejects(matches(page,{name,id:expected},{},{}),/remote_media_changed/);
  pages=[[tile(other),tile(expected)],[tile(other)],[tile(other)]];
  await assert.rejects(matches(page,{name},{},{}),/duplicate_tile/);
});

test('duplicate picker names require a unique freshly verified thumbnail',async t=>{
  const name='sf-0123456789abcdef01234567.png',a='https://flow.google.com/asb/a',b='https://flow.google.com/asb/b';
  const option=src=>({innerText:name+'\n이미지',src,selected:false,attrs:{},
    querySelector:q=>q==='img'?{src}:null,setAttribute(k,v){this.attrs[k]=v;},
    getAttribute(k){return k==='aria-selected'?String(this.selected):this.attrs[k];}});
  const one=option(a),two=option(b),options=[one,two];
  const old=Object.getOwnPropertyDescriptor(globalThis,'document');
  t.after(()=>old?Object.defineProperty(globalThis,'document',old):delete globalThis.document);
  Object.defineProperty(globalThis,'document',{configurable:true,value:{querySelectorAll:()=>options}});
  assert.deepEqual(pickerAssetTarget({name,token:'right',verifiedSrc:b}),{selected:false});
  assert.equal(two.attrs['data-flow-picker-token'],'right');
  assert.equal(one.attrs['data-flow-picker-token'],undefined);
  assert.equal(pickerAssetTarget({name,token:'missing',verifiedSrc:null}),null);
  assert.equal(pickerAssetTarget({name,token:'wrong',verifiedSrc:'https://flow.google.com/asb/c'}),null);
  options.splice(0,1);
  assert.equal(pickerAssetTarget({name,token:'single-wrong',verifiedSrc:a}),null);
  options.unshift(one);
  options.push(option(b));
  assert.equal(pickerAssetTarget({name,token:'ambiguous',verifiedSrc:b}),null);
  // Google Flow serves =s1600-rw on wide grid tiles while picker thumbnails use =s512-rw.
  const wideOpt=option('https://flow.google.com/asb/wide=s512-rw');
  options.splice(0,options.length,option('https://flow.google.com/asb/other=s512-rw'),wideOpt);
  assert.deepEqual(pickerAssetTarget({name,token:'resized',verifiedSrc:'https://flow.google.com/asb/wide=s1600-rw'}),{selected:false});
  assert.equal(wideOpt.attrs['data-flow-picker-token'],'resized');
  options.push(option('https://flow.google.com/asb/wide=w256-rw'));
  assert.equal(pickerAssetTarget({name,token:'resized-ambiguous',verifiedSrc:'https://flow.google.com/asb/wide=s1600-rw'}),null);
});

test('the editor consumes one prepared manifest and refuses direct, changed and replayed requests before opening Flow',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'flow-handoff-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  for(const action of ['sync','draft','generate','image']){
    const job={action,items:[{sha256:'c'.repeat(64)}],prompt:'Keep the original angle.'};
    await assert.rejects(drive(null,job),/flow_handoff_required/);
    for(const change of [{manifest:'f'.repeat(64)},{items:[]},{prompt:'Change the angle.'}]){
      const original=handoff(dir,job);
      await assert.rejects(drive(null,{...original,...change}),/flow_handoff_changed/);
      await assert.rejects(drive(null,original),/flow_handoff_required/);
    }
  }
});

test('a Flow image follows its own pending tile across reordering and rejects competing prompts',async t=>{
  const tile=(innerText,id)=>({innerText,isConnected:true,id,
    querySelector(q){
      if(q==='flow-pending-tile')return !this.id;
      if(q.startsWith('flow-image-tile') && this.id)return {dataset:{mediaId:this.id}};
    }});
  const prompt='A blue boat', own=tile(prompt), other=tile(prompt+' at dusk');
  let rows=[own,other],notify;
  const document={body:{},querySelectorAll:()=>rows};
  class MutationObserver {
    constructor(fn){notify=fn;}
    observe(){}
    disconnect(){}
  }
  for(const [name,value] of Object.entries({document,MutationObserver})) {
    const prev=Object.getOwnPropertyDescriptor(globalThis,name);
    t.after(()=>prev?Object.defineProperty(globalThis,name,prev):delete globalThis[name]);
    Object.defineProperty(globalThis,name,{value,configurable:true});
  }
  rows=[tile(prompt+'\nAt dusk')];
  const waiting=imageResult(prompt);
  rows[0].id=randomUUID();
  notify();
  rows=[own,other];
  notify();
  rows.reverse();
  other.id=randomUUID();
  notify();
  own.id=randomUUID();
  notify();
  assert.equal(await waiting,own.id);
  rows=[tile(prompt),tile(prompt)];
  assert.equal(await imageResult(prompt),null);
  rows=[tile(prompt)];
  const detached=imageResult(prompt);
  rows[0].isConnected=false;
  notify();
  assert.equal(await detached,null);
  const castTile=tile('강찬휘 '+prompt);
  rows=[castTile,tile(prompt+' extra')];
  const castWaiting=imageResult(['강찬휘 (owner) '+prompt,'강찬휘 '+prompt,prompt]);
  castTile.id=randomUUID();
  notify();
  assert.equal(await castWaiting,castTile.id);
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
    const replies=[identity,[item],'https://flow.google.com/asb/a',[item],identity,mediaMenu,true,{selected:false},{...form,...changes},proof,
      {...proof,title:job.name,alias:job.name},identity];
    return drive({url:async()=>origin+'/project/'+project,evaluate:async()=>replies.shift(),
      waitForFunction:async()=>{},waitForSelector:async()=>{},press:async()=>{},fill:async()=>{},
      click:async target=>clicks.push(target)},job);
  }
  for(const changes of [{account:'other@example.invalid'},{path:form.path+'/existing'},
    {path:'/project/'+randomUUID()+'/character'},{origin:'https://flow.google.com.invalid'}]) {
    await assert.rejects(open(changes),/flow_character_form_changed/);
    assert.equal(clicks.some(c=>c.includes('data-flow-picker-token')),false);
  }
  for(const mediaMenu of [false,true]) {
    assert.deepEqual(await open({},mediaMenu),{id:proof.path.split('/').at(-1),key:proof.key});
    assert.ok(clicks.some(c=>c.includes(mediaMenu?'캐릭터 만들기':'신규 캐릭터')));
  }
  assert.equal(clicks.filter(c=>c.includes('data-flow-picker-token')).length,1);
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
  const get=doc.querySelector;
  let quote='0 크레딧';
  doc.querySelector=q=>q.includes('g1_ai_credit_menu')?{innerText:quote}:q.includes('비율: 16:9')?{}:q.includes('모델 제품군 선택')?{innerText:'🍌 Nano Banana 3\n2K'}:get(q);
  const image={...guard,model:'Nano Banana 3',imageAspect:'16:9',imagePrompt:text,credits:0,revision:null};
  assert.equal(editorBoundary(image),false); // conflicting visible price
  doc.body.innerText='';
  assert.equal(typeof editorBoundary(image),'string');
  assert.equal(editorBoundary({...image,imageAspect:'9:16'}),false);
  quote='1 크레딧';
  assert.equal(editorBoundary(image),false);
  doc.querySelector=get;
  doc.body.innerText='생성 시 42 크레딧';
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
    'https://flow.google.com/asb/a', // freshly verified source
    {selected:false}, // picker option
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

test('detail history validates voice-only ID and tag representations separately without accepting stray tags',async t=>{
  const project=randomUUID(),account='owner@example.invalid',origin='https://flow.google.com',name='QA',home='/project/'+project;
  const binding={project,name,account:createHash('sha256').update(account).digest('hex')};
  const ref={name:'sf-0123456789abcdef01234567.png',id:randomUUID(),type:'image'};
  const voiceId=randomUUID(), voiceBytes=Buffer.from('RIFFtest'), voiceSha=createHash('sha256').update(voiceBytes).digest('hex');
  const voiceLink={name:'Mina',id:voiceId,standalone:true,sha256:voiceSha};
  const prompt='Empty room.';
  const accountEl={ariaLabel:'Google ('+account+')',getClientRects:()=>[1]};
  let pathname=home, extraMentions=[], refTags=[], audioChips=[], charChips=[];
  const videoEl={ariaLabel:'New clip',innerText:'',querySelector:s=>s==='flow-video-tile,video'?{}:null};
  const refEl={ariaLabel:ref.name,innerText:'',querySelector:s=>s==='[data-media-id]'?{tagName:'IMG',dataset:{mediaId:ref.id}}:null};
  const body={children:[videoEl,refEl]};
  videoEl.parentElement=refEl.parentElement=body;
  const imgNode={dataset:{mediaId:ref.id},src:'https://img/ref',closest:()=>null};
  const charId=randomUUID(), charTileId=randomUUID(), charPortrait='https://img/char-a', extraPortrait='https://img/char-b';
  const charTile={ariaLabel:'Mina',innerText:'',querySelector:s=>s==='[data-media-id]'?{tagName:'IMG',dataset:{mediaId:charTileId}}:s==='flow-character-tile'?{}:s==='flow-character-tile img'?{src:charPortrait+'=w128'}:null};
  const history='[aria-label="기록"] .prompt-text';
  const audioSrc='https://flow-content.google/audio/'+voiceId;
  const audioEl={currentSrc:audioSrc,readyState:4,isConnected:true};
  const previewPane={innerText:'voice\nMina',querySelector:s=>s==='audio'?audioEl:s==='input'?{value:'Mina'}:null,querySelectorAll:()=>[{value:'hi'},{value:'warm'}]};
  const origFetch=globalThis.fetch;
  globalThis.fetch=async()=>({ok:true,headers:{get:()=>'audio/wav'},arrayBuffer:async()=>voiceBytes.buffer.slice(voiceBytes.byteOffset,voiceBytes.byteOffset+voiceBytes.byteLength)});
  t.after(()=>{globalThis.fetch=origFetch;});
  const makeFaceChip=(...imgs)=>({imgs,querySelectorAll:s=>s==='img'?imgs:[]});
  const doc={
    body,
    querySelector:s=>{
      if(s==='input[aria-label="수정 가능한 텍스트"]')return {value:name};
      if(s==='flow-audio-ingredient-preview')return previewPane;
      if(s==='flow-audio-ingredient-preview audio')return audioEl;
      return null;
    },
    querySelectorAll:s=>{
      if(s==='a[aria-label*="@"]')return [accountEl];
      if(s==='flow-grid-tile-container')return body.children;
      if(s==='img[data-media-id],flow-video-tile img.thumbnail')return [imgNode];
      if(s===history)return [{textContent:prompt}];
      if(s===history+' .mention-chip')return extraMentions;
      if(s===history+' .reference-chip')return refTags.map(t=>typeof t==='string'?{textContent:t}:t);
      if(s==='[aria-label="기록"] img.chip-image')return [imgNode];
      if(s==='[aria-label="기록"] flow-character-ingredient-chip')return charChips;
      if(s==='[aria-label="기록"] flow-character-ingredient-chip img')return charChips.flatMap(c=>c.imgs);
      if(s==='[aria-label="기록"] flow-audio-ingredient-chip')return audioChips;
      if(s==='[aria-label="기록"] flow-audio-ingredient-chip button.chip-container')return audioChips;
      if(s==='flow-audio-ingredient-preview audio')return [audioEl];
      return [];
    },
  };
  for(const [k,v] of Object.entries({document:doc,location:{get origin(){return origin;},get pathname(){return pathname;}}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,k);
    t.after(()=>old?Object.defineProperty(globalThis,k,old):delete globalThis[k]);
    Object.defineProperty(globalThis,k,{configurable:true,value:v});
  }
  const page={
    url:async()=>origin+pathname,
    evaluate:async(fn,arg)=>fn(arg),
    waitForSelector:async()=>{},
    waitForFunction:async(fn,arg)=>assert.ok(fn(arg)),
    hover:async()=>{},
    click:async(_sel,opts)=>{
      if(opts.label==='Check Flow output history')pathname=home+'/edit/'+randomUUID();
      else pathname=home;
    },
  };
  const emptyJob={action:'observe',binding,stop:'/does-not-exist/STOP',items:[ref],characters:[],voiceLinks:[],prompt,approved:{before:[ref.id]}};
  extraMentions=[];refTags=[];audioChips=[];
  assert.equal((await drive(page,emptyJob)).state,'candidate');
  extraMentions=[{textContent:'Ghost',dataset:{entityId:randomUUID()}}];
  await assert.rejects(drive(page,emptyJob),/flow_result_characters/);
  extraMentions=[{textContent:'Ghost',dataset:{audioId:randomUUID()}}];
  await assert.rejects(drive(page,emptyJob),/flow_result_voices/);
  extraMentions=[];refTags=['Ghost'];
  await assert.rejects(drive(page,emptyJob),/flow_result_characters/);

  const makeAudioChip=(...audios)=>({
    querySelector:s=>s==='audio'?audios[0]??null:null,
    querySelectorAll:s=>s==='audio'?audios:[],
  });
  const voiceJob={...emptyJob,voiceLinks:[voiceLink]};
  const validChip=makeAudioChip(audioEl);
  extraMentions=[{textContent:'Mina',dataset:{audioId:voiceId}}];refTags=[];audioChips=[validChip];
  assert.equal((await drive(page,voiceJob)).state,'candidate');
  // Multiple audio elements, malformed URLs and foreign origins inside an audio chip are rejected.
  audioChips=[makeAudioChip(audioEl,audioEl)];
  await assert.rejects(drive(page,voiceJob),/flow_result_voices/);
  audioChips=[makeAudioChip({...audioEl,currentSrc:'not-a-url'})];
  await assert.rejects(drive(page,voiceJob),/flow_result_voices/);
  audioChips=[makeAudioChip({...audioEl,currentSrc:'https://evil.example/audio/'+voiceId})];
  await assert.rejects(drive(page,voiceJob),/flow_result_voices/);
  audioChips=[validChip];
  refTags=['Unrelated'];
  await assert.rejects(drive(page,voiceJob),/flow_result_characters/);
  extraMentions=[];refTags=['Mina'];
  assert.equal((await drive(page,voiceJob)).state,'candidate');
  // Partially annotated audio tag with matching referenceType + mentionId passes.
  refTags=[{textContent:'Mina',dataset:{referenceType:'audio',mentionId:voiceId}}];
  assert.equal((await drive(page,voiceJob)).state,'candidate');
  refTags=['Wrong'];
  await assert.rejects(drive(page,voiceJob),/flow_result_characters/);

  const charJob={...emptyJob,characters:[{id:charId,name:'Mina'}],approved:{before:[ref.id,createHash('sha256').update('character/Mina').digest('hex')]}};
  body.children=[videoEl,refEl,charTile];
  charTile.parentElement=body;
  extraMentions=[{textContent:'Mina',dataset:{entityId:charId}}];refTags=[];audioChips=[];
  charChips=[makeFaceChip({src:charPortrait+'=w128'})];
  assert.equal((await drive(page,charJob)).state,'candidate');
  // Correct UUID with another character's displayed name or contradictory textContent/innerText must be rejected.
  extraMentions=[{textContent:'Twin',dataset:{entityId:charId}}];
  await assert.rejects(drive(page,charJob),/flow_result_characters/);
  extraMentions=[{textContent:'Mina',innerText:'Min',dataset:{entityId:charId}}];
  await assert.rejects(drive(page,charJob),/flow_result_characters/);
  extraMentions=[{textContent:'Mina',innerText:'Mina',dataset:{entityId:charId}}];
  assert.equal((await drive(page,charJob)).state,'candidate');
  extraMentions=[{textContent:'Mina',dataset:{entityId:charId}}];
  charChips=[makeFaceChip({src:charPortrait+'=w128'}),makeFaceChip({src:extraPortrait+'=w128'})];
  await assert.rejects(drive(page,charJob),/flow_result_characters/);
  charChips=[makeFaceChip()];
  await assert.rejects(drive(page,charJob),/flow_result_characters/);

  // Portrait query parameters and matrix path parameters are identity-bearing; only trailing resize suffixes normalize.
  const queryTile={ariaLabel:'Mina',innerText:'',querySelector:s=>s==='[data-media-id]'?{tagName:'IMG',dataset:{mediaId:charTileId}}:s==='flow-character-tile'?{}:s==='flow-character-tile img'?{src:'https://img/photo?id=a'}:null};
  body.children=[videoEl,refEl,queryTile];
  queryTile.parentElement=body;
  charChips=[makeFaceChip({src:'https://img/photo?id=b'})];
  await assert.rejects(drive(page,charJob),/flow_result_characters/);
  charChips=[makeFaceChip({src:'https://img/photo=w128?id=a'})];
  assert.equal((await drive(page,charJob)).state,'candidate');
  const matrixTile={ariaLabel:'Mina',innerText:'',querySelector:s=>s==='[data-media-id]'?{tagName:'IMG',dataset:{mediaId:charTileId}}:s==='flow-character-tile'?{}:s==='flow-character-tile img'?{src:'https://img/photo;id=a=w128'}:null};
  body.children=[videoEl,refEl,matrixTile];
  matrixTile.parentElement=body;
  charChips=[makeFaceChip({src:'https://img/photo;id=b=w64'})];
  await assert.rejects(drive(page,charJob),/flow_result_characters/);
  charChips=[makeFaceChip({src:'https://img/photo;id=a=w64'})];
  assert.equal((await drive(page,charJob)).state,'candidate');
  // Matrix parameter values matching resize tokens (c, d, w128, w64), dot-segment URLs, and currentSrc mismatches.
  for (const [registered,historyImg,shouldPass] of [
    ['https://img/photo;id=c',{src:'https://img/photo;id=d'},false],
    ['https://img/photo;id=w128',{src:'https://img/photo;id=w64'},false],
    ['https://img/photo;id=c',{src:'https://img/photo;id=c=w64'},true],
    ['https://img/a/..=w128',{src:'https://img/b/..=w128'},false],
    ['https://img/a/%2e%2e=w128',{src:'https://img/b/%2e%2e=w128'},false],
    ['https://img/char-a=w128',{src:'https://img/char-a=w128',currentSrc:'https://img/char-b=w128'},false],
    ['https://img/char-a=w128',{src:'https://img/char-a=w128',currentSrc:'https://img/char-a=w256'},true],
    ['https://img/char-a=w128',{src:'https://[',currentSrc:'https://img/char-a=w128'},false],
  ]) {
    const tile={ariaLabel:'Mina',innerText:'',querySelector:s=>s==='[data-media-id]'?{tagName:'IMG',dataset:{mediaId:charTileId}}:s==='flow-character-tile'?{}:s==='flow-character-tile img'?{src:registered}:null};
    body.children=[videoEl,refEl,tile];
    tile.parentElement=body;
    extraMentions=[];refTags=['Mina'];
    charChips=[makeFaceChip(historyImg)];
    if(shouldPass) assert.equal((await drive(page,charJob)).state,'candidate');
    else await assert.rejects(drive(page,charJob),/flow_result_characters/);
  }
  // Conflicting or multi-image visible grid portrait must fail immediately without falling back to the picker.
  for (const badTile of [
    {ariaLabel:'Mina',innerText:'',querySelector:s=>s==='[data-media-id]'?{tagName:'IMG',dataset:{mediaId:charTileId}}:s==='flow-character-tile'?{}:s==='flow-character-tile img'?{src:'https://img/char-a=w128',currentSrc:'https://img/char-b=w128'}:null},
    {ariaLabel:'Mina',innerText:'',querySelector:s=>s==='[data-media-id]'?{tagName:'IMG',dataset:{mediaId:charTileId}}:s==='flow-character-tile'?{}:null,querySelectorAll:s=>s==='flow-character-tile img'?[{src:'https://img/char-a=w128'},{src:'https://img/char-b=w128'}]:[]},
  ]) {
    body.children=[videoEl,refEl,badTile];
    badTile.parentElement=body;
    extraMentions=[];refTags=['Mina'];
    charChips=[makeFaceChip({src:'https://img/char-b=w128'})];
    await assert.rejects(drive(page,charJob),/flow_result_characters/);
  }
  extraMentions=[{textContent:'Mina',dataset:{entityId:charId}}];refTags=[];
  body.children=[videoEl,refEl,charTile];
  charTile.parentElement=body;

  // Tag fallback accepts matching partial annotations, rejects contradictory attributes and invalid chips,
  // and entity mentions reject explicitly empty attributes.
  extraMentions=[];charChips=[makeFaceChip({src:charPortrait+'=w128'})];
  refTags=[{textContent:'Mina',dataset:{referenceType:'entity',mentionId:charId}}];
  assert.equal((await drive(page,charJob)).state,'candidate');
  refTags=[{textContent:'Mina',dataset:{entityId:randomUUID()}}];
  await assert.rejects(drive(page,charJob),/flow_result_characters/);
  refTags=[{textContent:'Mina',classList:{contains:c=>c==='mention-chip-invalid'}}];
  await assert.rejects(drive(page,charJob),/flow_result_characters/);
  refTags=[];
  extraMentions=[{textContent:'Mina',dataset:{entityId:charId,mentionId:''}}];
  await assert.rejects(drive(page,charJob),/flow_result_characters/);
  extraMentions=[{textContent:'Mina',dataset:{entityId:charId,referenceType:''}}];
  await assert.rejects(drive(page,charJob),/flow_result_characters/);

  const secondCharId=randomUUID(), secondTileId=randomUUID();
  const twinTile={ariaLabel:'Twin',innerText:'',querySelector:s=>s==='[data-media-id]'?{tagName:'IMG',dataset:{mediaId:secondTileId}}:s==='flow-character-tile'?{}:s==='flow-character-tile img'?{src:charPortrait+'=w128'}:null};
  const twinJob={...emptyJob,characters:[{id:charId,name:'Mina'},{id:secondCharId,name:'Twin'}],approved:{before:[ref.id,createHash('sha256').update('character/Mina').digest('hex'),createHash('sha256').update('character/Twin').digest('hex')]}};
  body.children=[videoEl,refEl,charTile,twinTile];
  twinTile.parentElement=body;
  extraMentions=[{textContent:'Mina',dataset:{entityId:charId}},{textContent:'Twin',dataset:{entityId:secondCharId}}];
  charChips=[makeFaceChip({src:charPortrait+'=w128'}),makeFaceChip({src:charPortrait+'=w128'})];
  assert.equal((await drive(page,twinJob)).state,'candidate');
  // Two portraits stuffed into the first chip with an empty second chip must be rejected.
  charChips=[makeFaceChip({src:charPortrait+'=w128'},{src:charPortrait+'=w128'}),makeFaceChip()];
  await assert.rejects(drive(page,twinJob),/flow_result_characters/);

  // Combined character + standalone voice ordering and contradictory mention attributes.
  const mixedJob={...charJob,voiceLinks:[voiceLink]};
  body.children=[videoEl,refEl,charTile];
  charTile.parentElement=body;
  charChips=[makeFaceChip({src:charPortrait+'=w128'})];
  audioChips=[validChip];
  extraMentions=[{textContent:'Mina',dataset:{entityId:charId}},{textContent:'Mina',dataset:{audioId:voiceId}}];
  assert.equal((await drive(page,mixedJob)).state,'candidate');
  extraMentions=[{textContent:'Mina',dataset:{audioId:voiceId}},{textContent:'Mina',dataset:{entityId:charId}}];
  await assert.rejects(drive(page,mixedJob),/flow_result_characters/);
  charChips=[];
  extraMentions=[{textContent:'Mina',dataset:{audioId:voiceId,entityId:charId}}];
  await assert.rejects(drive(page,voiceJob),/flow_result_characters/);
  extraMentions=[{textContent:'Mina',dataset:{audioId:voiceId,mentionId:randomUUID()}}];
  await assert.rejects(drive(page,voiceJob),/flow_result_voices/);
  extraMentions=[{textContent:'Mina',dataset:{audioId:voiceId,referenceType:'entity'}}];
  await assert.rejects(drive(page,voiceJob),/flow_result_voices/);

  // editorBoundary enforces single portrait per wrapper, currentSrc/src consistency, mention label/attribute consistency,
  // dot-segment safety, and rejects standalone .reference-chip elements before charging.
  let editorMentions=[], editorRefs=[], editorCharImgs=[{naturalWidth:128,src:'https://img/photo;id=c=w64'}], editorExtraImgs=[];
  const editorBox={
    children:[{innerText:prompt}],
    getClientRects:()=>[{width:10,height:10}],
    querySelectorAll:s=>{
      const parts=s.split(',').map(p=>p.trim());
      const out=[];
      if(parts.includes('.mention-chip'))out.push(...editorMentions);
      if(parts.includes('.reference-chip'))out.push(...editorRefs);
      return out;
    },
  };
  const charBtn={
    disabled:false,ariaBusy:'false',innerText:'',
    closest:s=>s==='flow-character-ingredient-chip'?charWrapper:null,
    querySelector:s=>s==='img'?editorCharImgs[0]??null:null,
    querySelectorAll:s=>s==='img'?editorCharImgs:[],
  };
  const charWrapper={
    querySelectorAll:s=>s==='button.chip-container'?[charBtn]:s==='img'?[...editorCharImgs,...editorExtraImgs]:[],
  };
  const prevDoc=globalThis.document;
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    querySelectorAll:s=>{
      if(s==='[contenteditable=true][role=textbox]')return [editorBox];
      if(s==='button.chip-container')return [charBtn];
      if(s==='flow-character-ingredient-chip')return [charWrapper];
      return [];
    },
    querySelector:s=>s==='button[aria-label="Flow 에이전트"]'?{getAttribute:()=>'false'}:s==='button[aria-label="생성 시작"]:not(:disabled)'?{}:s==='button[aria-label="설정 트리거"]'?{innerText:'9:16'}:null,
  }});
  try {
    editorMentions=[{textContent:'Mina',innerText:'Mina',classList:{contains:()=>false},dataset:{referenceType:'entity',entityId:charId,mentionId:charId}}];
    const okState=editorBoundary();
    assert.deepEqual(okState.mentions,[{id:charId,name:'Mina'}]);
    assert.deepEqual(okState.portraits,['https://img/photo;id=c']);
    editorCharImgs=[{naturalWidth:128,src:'https://img/photo;id=d'}];
    assert.deepEqual(editorBoundary().portraits,['https://img/photo;id=d']);
    // Multiple portraits inside button or beside button in wrapper, malformed src, and mismatched currentSrc fail closed.
    editorCharImgs=[{naturalWidth:128,src:'https://img/photo;id=c'},{naturalWidth:128,src:'https://img/photo;id=d'}];
    assert.deepEqual(editorBoundary().portraits,[null]);
    editorCharImgs=[{naturalWidth:128,src:'https://img/photo;id=c'}];
    editorExtraImgs=[{naturalWidth:128,src:'https://img/photo;id=d'}];
    assert.deepEqual(editorBoundary().portraits,[null]);
    editorExtraImgs=[];
    editorCharImgs=[{naturalWidth:128,src:'https://[',currentSrc:'https://img/char-a=w128'}];
    assert.deepEqual(editorBoundary().portraits,[null]);
    editorCharImgs=[{naturalWidth:128,src:'https://img/char-a=w128',currentSrc:'https://img/char-b=w128'}];
    assert.deepEqual(editorBoundary().portraits,[null]);
    editorCharImgs=[{naturalWidth:128,src:'https://img/char-a=w128',currentSrc:'https://img/char-a=w256'}];
    assert.deepEqual(editorBoundary().portraits,['https://img/char-a']);
    // Contradictory labels, mixed audioId/entityId, and standalone .reference-chip alongside a valid mention fail closed.
    editorMentions=[{textContent:'Other',innerText:'Mina',classList:{contains:()=>false},dataset:{referenceType:'entity',entityId:charId,mentionId:charId}}];
    assert.deepEqual(editorBoundary().mentions,[null]);
    editorMentions=[{textContent:'Mina',innerText:'Mina',classList:{contains:()=>false},dataset:{referenceType:'entity',entityId:charId,mentionId:charId,audioId:voiceId}}];
    assert.deepEqual(editorBoundary().mentions,[null]);
    editorMentions=[{textContent:'Mina',innerText:'Mina',classList:{contains:()=>false},dataset:{referenceType:'entity',entityId:charId,mentionId:charId}}];
    editorRefs=[{textContent:'Mina',innerText:'Mina',classList:{contains:c=>c==='reference-chip'},dataset:{referenceType:'entity',entityId:charId,mentionId:charId}}];
    assert.deepEqual(editorBoundary().mentions,[{id:charId,name:'Mina'},null]);
  } finally {
    Object.defineProperty(globalThis,'document',{configurable:true,value:prevDoc});
  }
});

test('virtualized offscreen gallery tiles resolve via previewAliases and verify in editorBoundary',async t=>{
  const {previewAliases}=await import('../../skills/generate-cut-videos/references/flow-live.mjs');
  const id=randomUUID(),src='https://flow.google.com/asb/offscreen-sheet';
  let scrollTop=0;
  const scroller={clientHeight:800,scrollHeight:2400,get scrollTop(){return scrollTop;},set scrollTop(v){scrollTop=v;}};
  const chipImg={src,naturalWidth:128,closest:()=>null};
  const chipBtn={disabled:false,ariaBusy:'false',closest:()=>null,querySelector:s=>s==='img'?chipImg:null};
  const prevDoc=globalThis.document;
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    querySelector:s=>s==='.cdk-virtual-scrollable'?scroller:s==='button[aria-label="Flow 에이전트"]'?{getAttribute:()=>'false'}:s==='button[aria-label="생성 시작"]:not(:disabled)'?{}:s==='button[aria-label="설정 트리거"]'?{innerText:'9:16'}:null,
    querySelectorAll:s=>{
      if(s.startsWith('flow-grid'))return scrollTop>=1000?[{src,dataset:{mediaId:id}}]:[];
      if(s==='button.chip-container img')return [chipImg];
      if(s==='button.chip-container')return [chipBtn];
      if(s==='[contenteditable=true][role=textbox]')return [{children:[{innerText:'Prompt'}],getClientRects:()=>[{width:10}],querySelectorAll:()=>[]}];
      return [];
    },
  }});
  try {
    const aliases=await previewAliases([id]);
    assert.equal(scrollTop,0,'scroller returns to top');
    assert.deepEqual(aliases,[{index:0,id,chip:src,tile:src,offscreen:true}]);
    assert.deepEqual(editorBoundary({aliases}).chips,[id]);
    assert.deepEqual(editorBoundary().chips,[null],'unverified offscreen chip fails closed without alias');
  } finally {
    Object.defineProperty(globalThis,'document',{configurable:true,value:prevDoc});
  }
});

test('originalDownloadTarget matches both v2.3+ @ref and legacy ref=/loc= snapshot lines strictly',async()=>{
  const {originalDownloadTarget}=await import('../../skills/generate-cut-videos/references/flow-live.mjs');
  const v23=[
    '    @100 role:menuitem[name="270p 애니메이션 GIF"] [collapsed]',
    '    @101 role:menuitem[name="720p 원본 크기"] [collapsed]',
    '    @102 role:menuitem[name="1080p 업스케일링됨"] [collapsed]',
    '    @103 role:menuitem[name="4K 업스케일 · 50크레딧"] [collapsed]',
  ].join('\n');
  assert.equal(originalDownloadTarget(v23,'720p'),'@101');
  assert.equal(originalDownloadTarget(v23,'360p'),null);
  const legacy='  menuitem ref=54 loc=role:menuitem[name="720p 원본 크기"]\n  menuitem ref=55 loc=role:menuitem[name="1080p 업스케일링됨"]';
  assert.equal(originalDownloadTarget(legacy,'720p'),'@54');
  assert.equal(originalDownloadTarget(v23+'\n    @199 role:menuitem[name="720p 원본 크기"]','720p'),null);
});

test('character registration restores all-media view even when the face tile is scrolled offscreen',async()=>{
  const project=randomUUID(),account='owner@example.invalid',origin='https://flow.google.com',name='QA';
  const identity={origin,project,account,name};
  const binding={project,name,account:createHash('sha256').update(account).digest('hex')};
  const item={name:'sf-0123456789abcdef01234567.png',id:randomUUID(),type:'image'};
  const charId=randomUUID(),key=randomUUID();
  const job={action:'character',binding,stop:'/does-not-exist/STOP',item,name:'Me Bo',expected:{id:charId,key}};
  const proof={origin,path:'/project/'+project+'/character/'+charId,account,title:'Me Bo',alias:'Me Bo',key,count:1,single:true};
  const replies=[identity,[item],'https://flow.google.com/asb/a',[{name:'Me Bo',id:charId,type:'character'}],identity,proof,proof,identity];
  let restoreChecked=false;
  const result=await drive({
    url:async()=>origin+'/project/'+project,
    evaluate:async()=>replies.shift(),
    waitForSelector:async()=>{},
    click:async()=>{},
    waitForFunction:async(fn,arg)=>{
      if(arg && typeof arg==='object' && 'itemName' in arg) {
        const prevDoc=globalThis.document;
        Object.defineProperty(globalThis,'document',{configurable:true,value:{
          querySelector:s=>s==='button[aria-label="전체 미디어"]'?{getAttribute:()=>'true'}:null,
          querySelectorAll:s=>s==='flow-grid-tile-container'?[{ariaLabel:'newer-upload.png',querySelector:()=>null}]:[],
        }});
        try {
          assert.equal(fn(arg),true);
          restoreChecked=true;
        } finally {
          Object.defineProperty(globalThis,'document',{configurable:true,value:prevDoc});
        }
      }
    },
  },job);
  assert.equal(restoreChecked,true);
  assert.deepEqual(result,{id:charId,key});
});
