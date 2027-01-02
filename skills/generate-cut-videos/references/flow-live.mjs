// Imported by the fixed Ego Lite Node program. Only the visible desktop
// editor is used. Neither account labels nor media URLs leave this module.
import {flowVoice,insertVoices,verifyVoiceLinks,materialIds} from './flow-voice.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync, existsSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
const sha = bytes=>createHash('sha256').update(bytes).digest('hex');
const key = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;
const fail = code=>{ throw new Error('flow_'+code); };
const check = (ok,code)=>{if(!ok) fail(code);};
const home = 'https://flow.google.com';
const button = label=>'button[aria-label="'+label+'"]';
const editor = '[contenteditable="true"][role="textbox"]';
const settings = button('설정 트리거');
const click = (page,target,label)=>page.click(target,{label});
const esc = page=>page.keyboard.press('Escape');
const same = (a,b)=>JSON.stringify(a)===JSON.stringify(b);

function checkHandoff(job,consume=true) {
  check(key.test(job.handoff) && /^[a-f0-9]{64}$/.test(job.manifest) &&
    Number.isSafeInteger(job.handoffExpires) && Date.now()<job.handoffExpires &&
    typeof job.stop==='string','handoff_required');
  const receipt=join(dirname(job.stop),'dispatch-'+job.handoff+'.sha256');
  let expected;
  try {
    expected=readFileSync(receipt,'utf8');
    // Only one caller can remove the receipt, even across browser processes.
    if(consume || expected!==sha(JSON.stringify(job)))unlinkSync(receipt);
  } catch { fail('handoff_required'); }
  check(expected===sha(JSON.stringify(job)),'handoff_changed');
}

function verifyEvidence(job) {
  const guard = job?.evidenceGuard;
  if (!guard || typeof guard !== 'object') return true;
  for (const [file, expected] of Object.entries(guard)) {
    if (expected === null) {
      if (existsSync(file)) return false;
    } else {
      if (!existsSync(file)) return false;
      try { if (sha(readFileSync(file)) !== expected) return false; }
      catch { return false; }
    }
  }
  return true;
}

async function identity(page) {
  const state = await page.evaluate(()=>{
    const account = [...document.querySelectorAll('a[aria-label*="@"]')].filter(a=>a.getClientRects().length && a.ariaLabel.includes('Google'));
    return {origin:location.origin,project:location.pathname.match(/^\/project\/([^/]+)\/?$/)?.[1],
      account:account.length===1 ? account[0].ariaLabel.match(/[^\s()<>]+@[^\s()<>]+/)?.[0] : null,
      name:document.querySelector('input[aria-label="수정 가능한 텍스트"]')?.value};
  });
  check(state.origin===home && key.test(state.project) && state.account && state.name,'project_unverified');
  return {project:state.project,account:sha(state.account.toLowerCase()),name:state.name};
}

export async function grid(page) {
  const rows=await page.evaluate(()=>[...document.querySelectorAll('flow-grid-tile-container')].map(tile=>{
    const media=tile.querySelector('[data-media-id]');
    const video=tile.querySelector('flow-video-tile,video');
    const type=tile.querySelector('flow-error-tile')?'failed':
      tile.querySelector('flow-character-tile')?'character':tile.querySelector('flow-pending-tile')?'pending':
      video?'video':media?.tagName==='IMG'?'image':'pending';
    return {name:tile.ariaLabel||'',id:media?.dataset.mediaId||null,
      type,
      progress:tile.innerText.match(/\d+%/)?.[0]??null};
  }));
  // Flow assigns a title to completed videos. Only the detail view exposes
  // their IDs. A name fingerprint is useful only for comparing grid snapshots.
  return rows.map(r=>r.type==='pending' && !r.id ? {...r,id:sha('pending/')} : ['character','video','failed'].includes(r.type) && r.name?{...r,id:sha((r.type==='video'?'tile/':r.type+'/')+r.name)}:r);
}

async function verify(page,job) {
  const bound=await identity(page);
  check(bound.account===job.binding.account && bound.project===job.binding.project && bound.name===job.binding.name,'binding_changed');
  check(!existsSync(job.stop),'stopped');
  return bound;
}

async function enter(page,job) {
  check(!existsSync(job.stop),'stopped');
  if (job.action==='create') {
    check(new URL(await page.url()).origin===home && new URL(await page.url()).pathname==='/','home_required');
    const account = await page.evaluate(()=>document.querySelector('a[aria-label*="@"]')?.ariaLabel.match(/[^\s()<>]+@[^\s()<>]+/)?.[0]);
    check(account,'signin_required');
    if (!await page.evaluate(()=>document.querySelector('[role=tabpanel]')?.innerText.includes('새 프로젝트')))
      await click(page,"loc=role:tab[name*='프로젝트']",'Open Flow projects');
    await click(page,"loc=role:button[name*='새 프로젝트']",'Create dedicated Flow project');
    const title='input[aria-label="수정 가능한 텍스트"]';
    await page.waitForSelector(title,{timeout:18000});
    check((await identity(page)).account===sha(account.toLowerCase()),'account_changed');
    await page.fill(title,job.name);
    await page.press(title,'Enter');
    await page.waitForFunction(name=>document.title.includes(name),job.name,{timeout:10000});
  }
  if (job.action==='create' || job.action==='bind') {
    const binding=await identity(page);
    check(binding.name===job.name,'project_name_mismatch');
    return {binding};
  }
  if (await page.url()==='about:blank') {
    check(key.test(job.binding.project),'project_invalid');
    await page.goto(home+'/project/'+job.binding.project);
    await page.waitForSelector('input[aria-label="수정 가능한 텍스트"]',{timeout:18000});
  }
  await verify(page,job);
}

async function ensureEditor(page,job) {
  if (await page.evaluate(()=>!!document.querySelector('button[aria-label="세션 기록 열기"]'))) {
    check(await page.evaluate(()=>!document.querySelector('[contenteditable=true]')?.innerText.trim()),'existing_draft');
    await click(page,button('닫기'),'Close agent side panel');
  }
  if (await page.evaluate(()=>document.querySelector('button[aria-label="Flow 에이전트"]')?.getAttribute('aria-pressed')==='true')) {
    check(await page.evaluate(()=>!document.querySelector('[contenteditable=true]')?.innerText.trim()),'existing_draft');
    await click(page,button('Flow 에이전트'),'Use standard Flow composer');
  }
  const slashNeeded=await page.evaluate(()=>![...document.querySelectorAll('button[aria-label="설정 트리거"]')].some(b=>b.getClientRects().length) && !!document.querySelector('[contenteditable=true][role=textbox]'));
  if (slashNeeded) {
    check(await page.evaluate(()=>!document.querySelector('[contenteditable=true][role=textbox]')?.innerText.trim()),'existing_draft');
    const cmd=job?.action==='image'?'/image':job?.mode==='frames'?'/animate':'/video';
    await click(page,editor,'Focus Flow composer for direct command');
    await page.keyboard.insertText('/');
    const opt='loc=role:option[name*="'+cmd+'"]';
    await page.waitForSelector(opt,{timeout:5000});
    await click(page,opt,'Select Flow direct command');
    await page.waitForFunction(()=>[...document.querySelectorAll('button[aria-label="설정 트리거"]')].some(b=>b.getClientRects().length),null,{timeout:8000});
  } else await page.waitForSelector(settings,{timeout:8000});
}

// A refreshed project can serve an opaque thumbnail URL. The actual clip
// has a stable media UUID, distinct from the editor's document UUID.
async function motionIdentity(page,job,name) {
  check(/^sf-[a-f0-9]{24}(?:\.mp4)?$/.test(name),'motion_name');
  await verify(page,job);
  await click(page,'flow-grid-tile-container[aria-label="'+name+'"] flow-video-tile','Verify the uploaded motion clip');
  try {
    await page.waitForFunction(()=>document.querySelector('video')?.currentSrc.startsWith('https://flow-content.google/video/'),null,{timeout:18000});
    const proof=await page.evaluate(()=>({path:location.pathname,origin:location.origin,
      ids:[...document.querySelectorAll('video')].map(v=>v.currentSrc.match(/^https:\/\/flow-content\.google\/video\/([a-f0-9-]{36})(?:\?|$)/)?.[1]).filter(Boolean)}));
    const [root,project,id,view,doc,...rest]=proof.path.split('/');
    check(proof.origin===home && !root && project==='project' && id===job.binding.project &&
      view==='edit' && key.test(doc) && !rest.length && proof.ids.length===1 && key.test(proof.ids[0]),'motion_unverified');
    return proof.ids[0];
  } finally {
    if(new URL(await page.url()).pathname.startsWith('/project/'+job.binding.project+'/edit/')) {
      await click(page,button('이전 페이지로 이동하는 뒤로 버튼'),'Return to the verified project');
      await page.waitForSelector('flow-video-tile',{timeout:15000});
      await verify(page,job);
    }
  }
}

export async function matches(page,item,job,status) {
  const motion=item.name.endsWith('.mp4');
  let rows=(await grid(page)).filter(row=>row.name===item.name || motion && row.name===item.name.slice(0,-4));
  if (status) status.onScreen=item.id && !motion ? rows.some(row=>row.id===item.id) : rows.length>0;
  if (!motion && item.id && !rows.some(row=>row.id===item.id)) {
      const scrollInfo=await page.evaluate(id=>{
        if(globalThis.__sfOffscreen?.liveById) delete globalThis.__sfOffscreen.liveById[id];
        const s=typeof document.querySelector==='function'?document.querySelector('.cdk-virtual-scrollable'):null;
        return s && s.scrollHeight>s.clientHeight?{saved:s.scrollTop,height:s.scrollHeight,step:Math.max(600,Math.floor(s.clientHeight*0.8))}:null;
      },item.id);
      if(scrollInfo){
        const seen=new Map();
        const harvest=name=>{
          const c=(globalThis.__sfOffscreen && typeof location==='object' && globalThis.__sfOffscreen.path===location.pathname)
            ? globalThis.__sfOffscreen
            : (globalThis.__sfOffscreen={path:typeof location==='object'?location.pathname:'',byId:{}});
          let hitPending=false;
          const matchesHere=[];
          for(const tile of document.querySelectorAll('flow-grid-tile-container')){
            const label=tile.ariaLabel||'';
            if(!label)continue;
            const media=tile.querySelector('[data-media-id]');
            const id=media?.dataset?.mediaId||null;
            const settledImg=media?.tagName==='IMG' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id||'') && !/\d+%/.test(tile.innerText||'');
            const type=tile.querySelector('flow-error-tile')?'failed':
              tile.querySelector('flow-character-tile')?'character':
              tile.querySelector('flow-video-tile,video')?'video':
              settledImg?'image':
              tile.querySelector('flow-pending-tile')?'pending':
              media?.tagName==='IMG'?'image':'pending';
            if(type==='image' && id && media?.src){
              c.byId[id]=Array.from(new Set([...(c.byId[id]||[]),media.src]));
              (c.liveById??={})[id]=media.src;
            }
            if(label===name){
              if(type==='pending' && !id)hitPending=true;
              else matchesHere.push({name:label,id,type,progress:tile.innerText.match(/\d+%/)?.[0]??null});
            }
          }
          return {hitPending,matchesHere};
        };
        try {
          for(let y=0;y<=scrollInfo.height+scrollInfo.step;y+=scrollInfo.step){
            const curHeight=await page.evaluate(pos=>{
              const s=document.querySelector('.cdk-virtual-scrollable');
              if(!s)return 0;
              s.scrollTop=pos;
              return s.scrollHeight;
            },y);
            if(curHeight>scrollInfo.height)scrollInfo.height=curHeight;
            await new Promise(r=>setTimeout(r,90));
            let res=await page.evaluate(harvest,item.name);
            for(let w=0;w<4 && res.hitPending && !res.matchesHere.length;w++){
              await new Promise(r=>setTimeout(r,100));
              res=await page.evaluate(harvest,item.name);
            }
            for(const m of res.matchesHere)seen.set((m.id||'')+':'+m.type,m);
            if(seen.has(item.id+':image'))break;
          }
        } finally {
          await page.evaluate(pos=>{
            const s=document.querySelector('.cdk-virtual-scrollable');
            if(s)s.scrollTop=pos;
          },scrollInfo.saved);
          await new Promise(r=>setTimeout(r,120));
        }
        rows=[...rows,...seen.values()];
      }
  }
  if (!motion && item.id) {
    const exact=rows.filter(row=>row.id===item.id);
    if(exact.length) rows=exact;
    else if(rows.length) check(false,'remote_media_changed');
  }
  check(rows.length<=1,'duplicate_tile');
  if (!rows.length) return null;
  const row=rows[0];
  check(row.type===(motion?'video':'image'),'remote_media_changed');
  const id=motion?await motionIdentity(page,job,row.name):row.id;
  check(key.test(id) && (!item.id || id===item.id),'remote_media_changed');
  return id;
}

async function sync(page,job) {
  const result=[];
  for (const item of job.items) {
    await verify(page,job);
    let found=await matches(page,item,job);
    if (!found && (item.id || item.pair)) {
      // Another editor may have uploaded it a moment ago. Refresh the shared gallery view when the composer is empty.
      if(typeof page.reload==='function' && await page.evaluate(()=>!document.querySelector('[contenteditable=true][role=textbox]')?.innerText.trim() && !document.querySelectorAll('button.chip-container').length)){
        await page.reload();
        await page.waitForSelector('input[aria-label="수정 가능한 텍스트"]',{timeout:15000});
        await verify(page,job);
      } else {
        await page.waitForFunction(name=>[...document.querySelectorAll('flow-grid-tile-container')]
          .some(e=>e.ariaLabel===name || e.ariaLabel===name.replace(/\.mp4$/,'')),item.name,{timeout:15000}).catch(()=>{});
      }
      found=await matches(page,item,job);
    }
    if (found) {
      check(item.id || item.pair===found,'unpaired_tile');
      result.push({sha256:item.sha256,id:found,uploaded:false});
      continue;
    }
    check(!item.id && !item.pair,'tile_missing');
    check(sha(readFileSync(item.file))===item.sha256,'image_changed');
    const hasMediaMenu=await page.evaluate(()=>!!document.querySelector('button[aria-label="미디어 메뉴 추가"]'));
    await click(page,button(hasMediaMenu?'미디어 메뉴 추가':'프롬프트 상자에 소재 추가'),'Open project upload menu');
    if(!hasMediaMenu)await click(page,'loc=role:tab[name*="업로드"]','Select uploads in the asset picker');
    const waiting=page.waitForFileChooser({timeout:10000});
    await click(page,hasMediaMenu?'loc=role:menuitem[name*="업로드"]':'loc=role:button[name*="미디어 업로드"]','Choose approved project image');
    const chooser=await waiting;
    await verify(page,job);
    check(verifyEvidence(job),'review_changed');
    check(sha(readFileSync(item.file))===item.sha256,'image_changed');
    await chooser.setFiles(item.file);
    await page.waitForFunction(name=>document.querySelector('[role=dialog]') ||
      [...document.querySelectorAll('flow-grid-tile-container')].some(e=>e.ariaLabel===name || /\d+%/.test(e.innerText)),
      item.name,{timeout:15000}).catch(()=>{});
    if (await page.evaluate(()=>/이 (?:이미지|동영상)을?를? 사용할 권리/.test(document.querySelector('[role=dialog]')?.innerText))) {
      check(job.rights===true,'rights_required');
      await click(page,'loc=role:button[name="동의"]','Confirm rights for this upload');
    }
    if(item.name.endsWith('.mp4')) {
      await page.waitForFunction(name=>[...document.querySelectorAll('flow-grid-tile-container')].some(e=>
        [name,name.slice(0,-4)].includes(e.ariaLabel) && e.querySelector('flow-video-tile img.thumbnail')?.naturalWidth &&
        !e.querySelector('flow-pending-tile')),item.name,{timeout:120000});
    } else await page.waitForFunction(name=>[...document.querySelectorAll('flow-grid-tile-container')]
      .some(e=>e.ariaLabel===name && e.querySelector('flow-image-tile img[data-media-id]')?.naturalWidth>0 && /^[0-9a-f-]{36}$/i.test(e.querySelector('img[data-media-id]').dataset.mediaId) && !e.querySelector('flow-pending-tile')),item.name,{timeout:90000});
    await verify(page,job);
    const id=await matches(page,item,job);
    check(id,'upload_unconfirmed');
    if(!hasMediaMenu && await page.evaluate(()=>[...document.querySelectorAll("button")].some(b=>b.getClientRects().length && b.innerText.includes("미디어 업로드"))))
      await page.keyboard.press('Escape');
    result.push({sha256:item.sha256,id,uploaded:true});
  }
  return {items:result};
}

async function choose(page,text) {
  const selector='loc=role:radio[name*="'+text+'"]';
  const selected=await page.evaluate(t=>[...document.querySelectorAll('button[role=radio]')]
    .filter(b=>b.getClientRects().length && b.innerText.split('\n').includes(t)).map(b=>b.getAttribute('aria-checked')),text);
  check(selected.length===1,'setting_unavailable');
  if (selected[0]!=='true') await click(page,selector,'Set Flow generation option');
}

async function options(page,job,edit) {
  await click(page,button('설정'),'Check native video sound');
  const sound=await page.evaluate(()=>document.querySelector('button[name="return-silent-videos"]')?.getAttribute('aria-checked'));
  await esc(page);
  check(sound==='false','silent_output_enabled');
  await click(page,settings,'Read Flow video settings');
  try {
    const veoLite=typeof job.model==='string' && job.model.startsWith('Veo 3.1 - Lite');
    if (edit) {
      const currentModel=await page.evaluate(()=>document.querySelector('button[aria-label="모델 제품군 선택"]')?.innerText.split('\n')[0].trim() ?? null);
      if (job.model && currentModel && currentModel!==job.model) {
        await click(page,button('모델 제품군 선택'),'Select Flow video model');
        const modelOpt='loc=role:menuitem[name="'+job.model+'"]';
        await page.waitForSelector(modelOpt,{timeout:5000});
        await click(page,modelOpt,'Choose Flow video model');
        await page.waitForFunction(expected=>document.querySelector('button[aria-label="모델 제품군 선택"]')?.innerText.split('\n')[0].trim()===expected,
          job.model,{timeout:5000});
      }
    }
    const mode=job.mode==='frames'?'프레임':'소재';
    const hasModeRadios=await page.evaluate(t=>[...document.querySelectorAll('button[role=radio]')].some(b=>b.getClientRects().length && b.innerText.split('\n').includes(t)),mode);
    const modelRequired=veoLite?[job.aspect,job.seconds+'초','x1']:[job.aspect,job.resolution,'x1'];
    const required=hasModeRadios?['동영상',mode,...modelRequired]:modelRequired;
    if (edit) {
      for (const t of required) await choose(page,t);
      if (!veoLite) {
        const length='input[type=range][aria-label="길이"]';
        const current=await page.evaluate(()=>document.querySelector('button[aria-label="설정 트리거"]').innerText.match(/(\d+)초/)?.[1]);
        if (Number(current)!==job.seconds) {
          await page.press(length,'Home');
          for (let i=3;i<job.seconds;i++) await page.press(length,'ArrowRight');
        }
      }
    }
    const state=await page.evaluate(()=>{
      const label=document.querySelector('button[aria-label="설정 트리거"]')?.innerText;
      const credits=[...document.body.innerText.matchAll(/생성 시\s*([\d,]+)\s*크레딧/g)];
      return {chosen:[...document.querySelectorAll('button[role=radio][aria-checked=true]')].map(e=>e.innerText.split('\n')),
        model:document.querySelector('button[aria-label="모델 제품군 선택"]')?.innerText.split('\n')[0].trim(),
        credits:credits.length===1?Number(credits[0][1].replaceAll(',','')):null,
        seconds:Number(label?.match(/(\d+)초/)?.[1]),summary:label};
    });
    if (!edit && job.items.some(i=>i.name.endsWith('.mp4'))) {
      const duration=await page.evaluate(()=>document.body.innerText.match(/소재 기반 길이\s*·\s*(\d+)초/)?.[1]);
      check(Number(duration)===job.seconds && job.mode==='ingredients','motion_duration_changed');
      // Flow hides the model selector when a video fixes the source duration.
      if(!state.model) state.model='source-video';
    }
    check(required.every(t=>state.chosen.some(group=>group.includes(t))) &&
      state.seconds===job.seconds && (state.model===job.model || state.model==='source-video'),'settings_changed');
    check(Number.isSafeInteger(state.credits) && state.credits>=0,'quote_unavailable');
    if(job.model==='Veo 3.1 - Lite [Lower Priority]')check(state.credits===0,'free_quote_changed');
    return state;
  } finally { await esc(page); }
}

// Flow can rotate a gallery preview URL while a chip keeps the previous URL.
// Compare the actual image bytes for that slot only. Keep URLs in this browser
// round and recheck both ends synchronously at the click.
export async function previewAliases(ids) {
  const media=[...document.querySelectorAll('flow-grid-tile-container img[data-media-id]')];
  const chips=[...document.querySelectorAll('button.chip-container img')].filter(img=>
    !img.closest('flow-character-ingredient-chip,flow-audio-ingredient-chip'));
  const digest=async src=>{
    const url=new URL(src);
    if(url.origin!=='https://flow.google.com' || !url.pathname.startsWith('/asb/'))return;
    const response=await fetch(src,{redirect:'error',signal:AbortSignal.timeout(5000)});
    if(!response.ok || !response.headers.get('content-type')?.startsWith('image/'))return;
    const bytes=await response.arrayBuffer();
    if(bytes.byteLength)return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].join(',');
  };
  const offscreen=new Map();
  const cache=(typeof location==='object' && location?.pathname && globalThis.__sfOffscreen?.path===location.pathname)?globalThis.__sfOffscreen:null;
  const onScreenWanted=[...new Set(ids.filter(id=>id && media.some(img=>img.dataset.mediaId===id)))];
  const missingIds=[...new Set(ids.filter(id=>id && !media.some(img=>img.dataset.mediaId===id)))];
  if(cache?.byId){
    for(const id of missingIds){
      const urls=cache.byId[id];
      if(Array.isArray(urls) && urls.length)offscreen.set(id,new Set(urls));
    }
  }
  const stillMissing=missingIds.filter(id=>!offscreen.has(id));
  const scroller=stillMissing.length && typeof document.querySelector==='function'?document.querySelector('.cdk-virtual-scrollable'):null;
  if(scroller && scroller.scrollHeight>scroller.clientHeight){
    const saved=scroller.scrollTop, wanted=new Set(stillMissing);
    try {
      for(let y=0;y<=scroller.scrollHeight;y+=Math.max(600,Math.floor(scroller.clientHeight*0.8))){
        scroller.scrollTop=y;
        await new Promise(r=>setTimeout(r,70));
        for(const img of document.querySelectorAll('flow-grid-tile-container img[data-media-id]')){
          const id=img.dataset.mediaId;
          if(!id || !img.src)continue;
          if(cache?.byId)cache.byId[id]=Array.from(new Set([...(cache.byId[id]||[]),img.src]));
          if(!wanted.has(id))continue;
          if(!offscreen.has(id))offscreen.set(id,new Set());
          offscreen.get(id).add(img.src);
        }
        if(stillMissing.every(id=>offscreen.has(id)))break;
      }
    } finally {
      scroller.scrollTop=saved;
      await new Promise(r=>setTimeout(r,80));
      for(let wait=0;wait<3 && onScreenWanted.length;wait++){
        const restored=[...document.querySelectorAll('flow-grid-tile-container img[data-media-id]')];
        if(onScreenWanted.every(id=>restored.some(img=>img.dataset.mediaId===id && img.src)))break;
        await new Promise(r=>setTimeout(r,80));
      }
    }
  }
  const pairs=[];
  for(const [index,id] of ids.entries()){
    if(!id)continue;
    const chip=chips[index]?.src;
    if(!chip)continue;
    const matches=media.filter(img=>img.dataset.mediaId===id);
    if(matches.length===1){
      if(media.some(img=>img.src===chip))continue;
      const tile=matches[0].src;
      if(!tile || media.filter(img=>img.src===tile).length!==1)continue;
      try {
        const [a,b]=await Promise.all([digest(chip),digest(tile)]);
        if(a && a===b)pairs.push({index,id,chip,tile});
      } catch { /* An unverified thumbnail stays unresolved. */ }
      continue;
    }
    if(matches.length===0 && offscreen.get(id)?.size===1){
      const [tile]=[...offscreen.get(id)];
      if(tile===chip){
        pairs.push({index,id,chip,tile,offscreen:true});
        continue;
      }
      try {
        const [a,b]=await Promise.all([digest(chip),digest(tile)]);
        if(a && a===b)pairs.push({index,id,chip,tile,offscreen:true});
      } catch { /* An unverified thumbnail stays unresolved. */ }
    }
  }
  return pairs;
}

// Re-read the editor in the same browser task as activation. A thrown
// evaluation after click is ambiguous and must never be retried.
export function editorBoundary(guard) {
    const boxes=[...document.querySelectorAll('[contenteditable=true][role=textbox]')].filter(el=>el.getClientRects().length);
    const media=[...document.querySelectorAll('flow-grid-tile-container img[data-media-id],flow-video-tile img.thumbnail')];
    const ingredients=[...document.querySelectorAll('button.chip-container')];
    const isCharacter=el=>!!el.closest('flow-character-ingredient-chip');
    const isVoice=el=>!!el.closest('flow-audio-ingredient-chip');
    const voiceChips=ingredients.filter(isVoice).map(el=>!el.disabled && !el.querySelector('.inactive') &&
      !el.innerText.includes('error') && el.ariaBusy!=='true' ? el.style?.cssText || true : null);
    const portraitKey=src=>{
      if(!src)return null;
      try {
        const url=new URL(src);
        const resize=/=(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+)(?:-(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+))*$/i;
        const slash=url.pathname.lastIndexOf('/'), dir=url.pathname.slice(0,slash+1), seg=url.pathname.slice(slash+1);
        const semi=seg.lastIndexOf(';');
        const nextSeg=semi>=0
          ? (()=>{ const head=seg.slice(0,semi+1), param=seg.slice(semi+1), eq=param.indexOf('=');
              return head+(eq>=0?param.slice(0,eq+1)+param.slice(eq+1).replace(resize,''):param.replace(resize,'')); })()
          : seg.replace(resize,'');
        if(nextSeg && !/^(?:\.|%2e){1,2}$/i.test(nextSeg)) {
          const orig=url.pathname;
          url.pathname=dir+nextSeg;
          if(url.pathname!==dir+nextSeg)url.pathname=orig;
        }
        return url.href;
      } catch { return null; }
    };
    const portraitFromImg=img=>{
      if(!img)return null;
      const hasSrc=typeof img.src==='string' && img.src.length>0;
      const srcKey=hasSrc?portraitKey(img.src):null;
      if(hasSrc && !srcKey)return null;
      const hasCurrent=typeof img.currentSrc==='string' && img.currentSrc.length>0;
      if(!hasCurrent)return srcKey;
      const curKey=portraitKey(img.currentSrc);
      if(!curKey)return null;
      return srcKey?(srcKey===curKey?curKey:null):curKey;
    };
    const charWrappers=[...document.querySelectorAll('flow-character-ingredient-chip')];
    const portraits=charWrappers.length
      ? charWrappers.map(wrapper=>{
          const btns=typeof wrapper.querySelectorAll==='function'?[...wrapper.querySelectorAll('button.chip-container')]:[wrapper.querySelector?.('button.chip-container')].filter(Boolean);
          const imgs=typeof wrapper.querySelectorAll==='function'?[...wrapper.querySelectorAll('img')]:[wrapper.querySelector?.('img')].filter(Boolean);
          const el=btns.length===1?btns[0]:null, img=imgs.length===1?imgs[0]:null;
          return el && !el.disabled && !el.querySelector?.('.inactive') && !el.innerText.includes('error') &&
            el.ariaBusy!=='true' && img?.naturalWidth ? portraitFromImg(img) : null;
        })
      : ingredients.filter(isCharacter).map(el=>{
          const wrapper=el.closest('flow-character-ingredient-chip');
          const host=wrapper && typeof wrapper.querySelectorAll==='function'?wrapper:el;
          const imgs=typeof host.querySelectorAll==='function'?[...host.querySelectorAll('img')]:[el.querySelector('img')].filter(Boolean);
          const img=imgs.length===1?imgs[0]:null;
          return !el.disabled && !el.querySelector('.inactive') && !el.innerText.includes('error') &&
            el.ariaBusy!=='true' && img?.naturalWidth ? portraitFromImg(img) : null;
        });
    const mentions=boxes.length===1 ? [...boxes[0].querySelectorAll('.mention-chip, .reference-chip')].map(el=>{
      if(el.classList?.contains?.('mention-chip-invalid') || el.classList?.contains?.('reference-chip') || el.matches?.('.reference-chip'))return null;
      const ds=el.dataset ?? {};
      const hasText=typeof el.textContent==='string', hasInner=typeof el.innerText==='string';
      if((!hasText && !hasInner) || (hasText && hasInner && el.textContent!==el.innerText))return null;
      const name=hasInner?el.innerText:el.textContent;
      const hasAudio=Object.hasOwn(ds,'audioId'), hasEntity=Object.hasOwn(ds,'entityId');
      if(ds.referenceType==='audio' && hasAudio && ds.audioId && !hasEntity && ds.audioId===ds.mentionId)
        return {audioId:ds.audioId,name};
      if(ds.referenceType==='entity' && hasEntity && ds.entityId && !hasAudio && ds.entityId===ds.mentionId)
        return {id:ds.entityId,name};
      return null;
    }) : [];
    const chips=ingredients.filter(el=>!isCharacter(el) && !isVoice(el)).map((el,index)=>{
      const img=el.querySelector('img');
      const alias=guard?.aliases?.find(a=>a.index===index && a.chip===img?.src);
      const owners=media.filter(i=>i.src===img?.src ||
        (alias && i.src===alias.tile && i.dataset.mediaId===alias.id));
      if(owners.length===1 && img.naturalWidth && el.ariaBusy!=='true')
        return owners[0].dataset.mediaId || owners[0].closest('flow-grid-tile-container')?.ariaLabel.replace(/\.mp4$/,'');
      if(!owners.length && alias?.offscreen && alias.id && alias.chip===img?.src && img?.naturalWidth && el.ariaBusy!=='true')
        return alias.id;
      return null;
    });
    const state={text:boxes.length===1?[...boxes[0].children].map(p=>p.innerText).join('\n').replace(/\r/g,'').trim():null,
      ...(voiceChips.length?{voiceChips}:{}),
      ...(portraits.length || mentions.length ? {portraits,mentions} : {}),
      chips,agent:document.querySelector('button[aria-label="Flow 에이전트"]')?.getAttribute('aria-pressed') ?? (document.querySelector('button[aria-label="명령어 삭제"]')?'false':null),
      end:[...document.querySelectorAll('button')].some(b=>b.innerText==='종료'),
      ready:!!document.querySelector('button[aria-label="생성 시작"]:not(:disabled)'),
      summary:document.querySelector('button[aria-label="설정 트리거"]')?.innerText};
    if(!guard?.expected) return state;
    const {expected,project,name,account,credits,expiresAt}=guard;
    const buttons=[...document.querySelectorAll('button[aria-label="생성 시작"]:not(:disabled)')];
    const accounts=[...document.querySelectorAll('a[aria-label*="@"]')].filter(a=>a.getClientRects().length && a.ariaLabel.includes('Google'));
    const prices=[...document.body.innerText.matchAll(/생성 시\s*([\d,]+)\s*크레딧/g)];
    if(guard.imageAspect) {
      if([...document.querySelectorAll('flow-grid-tile-container')].some(t=>
        t.querySelector('flow-pending-tile') && t.innerText.includes(guard.imagePrompt)))return false;
      const quote=document.querySelector('a[href*="g1_ai_credit_menu"]')?.innerText.trim();
      if(quote!=='0 크레딧' || !document.querySelector('button[aria-label="가로세로 비율: '+guard.imageAspect+'"]'))return false;
      prices.push(['','0']);
    }
    const uniquePrices=[...new Set(prices.map(p=>Number(p[1].replaceAll(',',''))))];
    const chosen=[...document.querySelectorAll('button[role=radio][aria-checked=true]')].map(e=>e.innerText.split('\n'));
    const model=document.querySelector('button[aria-label="모델 제품군 선택"]')?.innerText.split('\n')[0].replace(/^🍌\s*/u,'').trim() ||
      (guard.model==='source-video'?'source-video':null);
    if(model!==guard.model || JSON.stringify(chosen)!==JSON.stringify(guard.chosen)) return false;
    const revision=JSON.stringify([state,chosen,model,
      [...document.querySelectorAll('button.chip-container img')].map(i=>i.src)]);
    if(buttons.length!==1 || accounts.length!==1 || !document.hasFocus() || document.hidden ||
       location.origin!=='https://flow.google.com' || location.pathname.replace(/\/$/,'')!=='/project/'+project ||
       document.querySelector('input[aria-label="수정 가능한 텍스트"]')?.value!==name ||
       accounts[0].ariaLabel!==account || JSON.stringify(expected)!==JSON.stringify(state) ||
       uniquePrices.length!==1 || uniquePrices[0]!==credits || Date.now()>=expiresAt) return false;
    if(!guard.revision) return revision;
    if(guard.revision!==revision) return false;
    if(guard.native) {
      // A synthetic click can dismiss the popover without submitting a voice
      // take. Guard the exact button at the native click, including its price.
      if(document.flowVoiceAttempt) return false;
      const target=buttons[0], deadline=Math.min(expiresAt,Date.now()+5000);
      const attempt={id:guard.native,finish(){
        target.removeEventListener('click',validate,true);
        delete target.dataset.flowApproval;
        delete document.flowVoiceAttempt;
        return attempt.result;
      }};
      const validate=event=>{
        let valid=false;
        try {
          valid=!attempt.result && Date.now()<deadline && target.dataset.flowApproval===attempt.id &&
            document.querySelector('button[aria-label="생성 시작"]:not(:disabled)')===target &&
            editorBoundary({...guard,revision:null})===revision;
        } finally {
          if(!valid) {
            event.preventDefault();
            event.stopImmediatePropagation();
          }
          attempt.result ??= valid?'accepted':'blocked';
          delete target.dataset.flowApproval;
        }
      };
      document.flowVoiceAttempt=attempt;
      target.dataset.flowApproval=attempt.id;
      target.addEventListener('click',validate,true);
      return true;
    }
    buttons[0].click();
    return true;
}

// A submitted button may already be gone when the driver returns.
export function finishVoiceAttempt(id) {
  const attempt=document.flowVoiceAttempt;
  return attempt?.id===id ? attempt.finish() : undefined;
}

function composition(page) {
  return page.evaluate(editorBoundary,null);
}

async function guardedClick(page,job,proof) {
  const account=await page.evaluate(()=>[...document.querySelectorAll('a[aria-label*="@"]')]
    .find(a=>a.getClientRects().length && a.ariaLabel.includes('Google'))?.ariaLabel);
  const email=account?.match(/[^\s()<>]+@[^\s()<>]+/)?.[0];
  check(email && sha(email.toLowerCase())===job.binding.account,'account_changed');
  await click(page,settings,'Verify final Flow quote');
  const guard={account,aliases:proof.aliases,name:job.binding.name,project:job.binding.project,credits:proof.credits,
    expiresAt:job.approved.expiresAt,expected:proof.editor,model:proof.model,chosen:proof.chosen};
  const revision=await page.evaluate(editorBoundary,guard);
  // Neighbours add and finish tiles at any time. The result is matched by its own history, so only this editor must hold still.
  if(!revision || existsSync(job.stop) || !verifyEvidence(job)) return false;
  const native=job.voiceLinks?.some(v=>v.linkedActor) ? randomUUID() : undefined;
  if(!await page.evaluate(editorBoundary,{...guard,revision,native}))return false;
  if(native) {
    let result;
    try {
      await click(page,button('생성 시작')+'[data-flow-approval="'+native+'"]','Generate approved voice take');
    } finally {
      result=await page.evaluate(finishVoiceAttempt,native);
    }
    check(result==='accepted' || result==='blocked','activation_unconfirmed');
    return result==='accepted';
  }
  return true;
}

// The picker can close over the motion tile and replace its thumbnail
// with a playing video without a poster. Restore the grid once, then let
// attach and prepareEditor check the actual thumbnail and the full order.
export async function restoreMotionTile(page,job,name) {
  const playing=await page.evaluate(name=>{
    const tiles=[...document.querySelectorAll('flow-grid-tile-container')].filter(t=>
      t.ariaLabel?.replace(/\.mp4$/,'')===name);
    return tiles.length===1 && !!tiles[0].querySelector('flow-video-tile video') &&
      !tiles[0].querySelector('img.thumbnail');
  },name);
  if(!playing)return;
  await verify(page,job);
  await click(page,button('이미지'),'Refresh the media grid after video playback');
  await page.waitForFunction(()=>!document.querySelector('flow-video-tile'),null,{timeout:5000});
  await verify(page,job);
  await click(page,button('전체 미디어'),'Return to all project media');
  await page.waitForSelector('flow-video-tile img.thumbnail',{timeout:10000});
  await verify(page,job);
}

// A duplicate filename is safe only when one picker thumbnail matches the
// freshly observed registered media ID URL (modulo Google resize suffixes
// such as =s512-rw vs =s1600-rw) in this project.
export function pickerAssetTarget({name,token,verifiedSrc,requireVerified=true}) {
  const options=[...document.querySelectorAll('[role=option]')].filter(e=>e.innerText.split('\n').includes(name));
  let candidates=options;
  if(requireVerified || options.length>1) {
    if(!verifiedSrc)return null;
    const mediaKey=urlStr=>{
      if(!urlStr)return null;
      try {
        const url=new URL(urlStr);
        const resize=/=(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+)(?:-(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+))*$/i;
        const slash=url.pathname.lastIndexOf('/'), dir=url.pathname.slice(0,slash+1), seg=url.pathname.slice(slash+1);
        const semi=seg.lastIndexOf(';');
        const nextSeg=semi>=0
          ? (()=>{ const head=seg.slice(0,semi+1), param=seg.slice(semi+1), eq=param.indexOf('=');
              return head+(eq>=0?param.slice(0,eq+1)+param.slice(eq+1).replace(resize,''):param.replace(resize,'')); })()
          : seg.replace(resize,'');
        if(nextSeg && !/^(?:\.|%2e){1,2}$/i.test(nextSeg)) {
          const orig=url.pathname;
          url.pathname=dir+nextSeg;
          if(url.pathname!==dir+nextSeg)url.pathname=orig;
        }
        return url.href;
      } catch { return urlStr; }
    };
    const wantKey=mediaKey(verifiedSrc);
    candidates=options.filter(e=>{
      const src=e.querySelector('img')?.src;
      return src===verifiedSrc || (wantKey && mediaKey(src)===wantKey);
    });
  }
  if(candidates.length!==1)return null;
  const target=candidates[0];
  target.setAttribute('data-flow-picker-token',token);
  return {selected:target.getAttribute('aria-selected')==='true'};
}

export function pickerVerifiedSource({id,onScreen}) {
  if(onScreen)return [...document.querySelectorAll('flow-grid-tile-container img[data-media-id]')].find(img=>img.dataset.mediaId===id)?.src||null;
  return globalThis.__sfOffscreen?.path===location.pathname ? globalThis.__sfOffscreen?.liveById?.[id]||null : null;
}

async function attach(page,job,item) {
  const motion=item.name.endsWith('.mp4');
  const status={onScreen:true};
  if(motion)item={...item,name:item.name.slice(0,-4)};
  else check(await matches(page,item,job,status)===item.id,'asset_missing');
  const verifiedSrc=motion?null:await page.evaluate(pickerVerifiedSource,{id:item.id,onScreen:status.onScreen});
  const frame=item.uses?.some(u=>u.role==='end')?'종료':'시작';
  await click(page,job.mode==='frames'?'loc=role:button[name="'+frame+'"]':button('프롬프트 상자에 소재 추가'),'Open Flow image picker');
  if (job.mode==='ingredients') await click(page,'loc=role:tab[name*="업로드"]','Choose project uploads');
  const query='input[placeholder="애셋 검색"]';
  await page.waitForSelector(query);
  // The search box can appear before the current project name on a cold page.
  const pickerMatches=name=>{
    const el=document.querySelector('[aria-label="프로젝트 선택"]');
    return !el || el.innerText.trim()===name;
  };
  await page.waitForFunction(pickerMatches,job.binding.name,{timeout:8000}).catch(()=>fail('picker_project_changed'));
  await page.fill(query,item.name.split('.')[0]);
  const target='loc=role:option[name*="'+item.name+'"]';
  await page.waitForSelector(target,{timeout:10000});
  const token=randomUUID();
  let selected=await page.evaluate(pickerAssetTarget,{name:item.name,token,verifiedSrc,requireVerified:!motion});
  for(let retry=0;!selected && retry<15;retry++){
    await new Promise(r=>setTimeout(r,120));
    selected=await page.evaluate(pickerAssetTarget,{name:item.name,token,verifiedSrc,requireVerified:!motion});
  }
  check(selected,'picker_ambiguous');
  check(await page.evaluate(pickerMatches,job.binding.name),'picker_project_changed');
  await verify(page,job);
  const exact='[data-flow-picker-token="'+token+'"]';
  if (!selected.selected) await click(page,exact,'Select exact asset revision');
  // Ingredients can attach immediately. Frames can require a confirmation.
  await page.waitForFunction(()=>!document.querySelector('[role=listbox]') ||
    document.querySelector('[role=option][aria-selected=true]'),null,{timeout:5000});
  if(await page.evaluate(()=>!!document.querySelector('[role=listbox]'))) {
    check(await page.evaluate(token=>document.querySelector('[data-flow-picker-token="'+token+'"]')?.getAttribute('aria-selected')==='true',token),'selection_unverified');
    await click(page,'loc=role:button[name="프롬프트에 추가"]','Attach verified Flow image');
    await page.waitForFunction(()=>!document.querySelector('[role=listbox]'));
  }
  if(motion)await restoreMotionTile(page,job,item.name);
  const slotIndex=job.items.indexOf(item);
  const attachedIds=slotIndex>=0?job.items.slice(0,slotIndex+1).map(i=>i.id):job.items.map(i=>i.id);
  if(status.onScreen || motion){
    await page.waitForFunction(({id,name})=>{
      const src=[...document.querySelectorAll('img[data-media-id],flow-video-tile img.thumbnail')].find(img=>
        img.dataset.mediaId===id || name && img.closest('flow-grid-tile-container')?.ariaLabel.replace(/\.mp4$/,'')===name)?.src;
      return [...document.querySelectorAll('button.chip-container img')].some(img=>img.naturalWidth>0 && img.src===src);
    },{id:item.id,name:motion?item.name:null},{timeout:10000}).catch(async error=>{
      if(motion)throw error;
      const aliases=await page.evaluate(previewAliases,attachedIds);
      check(aliases.some(pair=>pair.id===item.id),'attachments_changed');
    });
  } else {
    await page.waitForFunction(count=>{
      const chips=[...document.querySelectorAll('button.chip-container img')].filter(img=>
        !img.closest('flow-character-ingredient-chip,flow-audio-ingredient-chip'));
      return count>0 && chips.length>=count && chips.every(img=>img.naturalWidth>0);
    },slotIndex>=0?slotIndex+1:1,{timeout:10000});
  }
}

// Selecting a Character result inserts both a structured entity and a material.
// Typing a name or attaching a portrait alone does neither.
export async function insertCast(page,job) {
  let suffix=job.prompt;
  for(const {name,owner,id} of job.characters ?? []) {
    const prefix=name+' ('+owner+')';
    check(suffix.startsWith(prefix),'character_prompt_changed');
    const query='input[placeholder="애셋 검색"]';
    await page.keyboard.insertText('@');
    await page.waitForSelector(query,{timeout:5000});
    // Flow remembers the last tab, including Uploads used by attach.
    await click(page,'loc=role:tab[name*="전체"]','Show typed asset results');
    await page.fill(query,name);
    await page.waitForFunction(name=>[...document.querySelectorAll('flow-add-menu-asset-item')]
      .some(e=>e.innerText.trim()===name+'\n캐릭터'),name,{timeout:8000}).catch(()=>fail('character_missing'));
    const pick=await page.evaluate(name=>{
      const portraitKey=src=>{
        if(!src)return null;
        try {
          const url=new URL(src);
          const resize=/=(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+)(?:-(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+))*$/i;
          const slash=url.pathname.lastIndexOf('/'), dir=url.pathname.slice(0,slash+1), seg=url.pathname.slice(slash+1);
          const semi=seg.lastIndexOf(';');
          const nextSeg=semi>=0
            ? (()=>{ const head=seg.slice(0,semi+1), param=seg.slice(semi+1), eq=param.indexOf('=');
                return head+(eq>=0?param.slice(0,eq+1)+param.slice(eq+1).replace(resize,''):param.replace(resize,'')); })()
            : seg.replace(resize,'');
          if(nextSeg && !/^(?:\.|%2e){1,2}$/i.test(nextSeg)) {
            const orig=url.pathname;
            url.pathname=dir+nextSeg;
            if(url.pathname!==dir+nextSeg)url.pathname=orig;
          }
          return url.href;
        } catch { return null; }
      };
      const portraitFromImg=img=>{
        if(!img)return null;
        const hasSrc=typeof img.src==='string' && img.src.length>0;
        const srcKey=hasSrc?portraitKey(img.src):null;
        if(hasSrc && !srcKey)return null;
        const hasCurrent=typeof img.currentSrc==='string' && img.currentSrc.length>0;
        if(!hasCurrent)return srcKey;
        const curKey=portraitKey(img.currentSrc);
        if(!curKey)return null;
        return srcKey?(srcKey===curKey?curKey:null):curKey;
      };
      const all=[...document.querySelectorAll('flow-add-menu-asset-item')];
      const matches=all.filter(e=>e.innerText.trim()===name+'\n캐릭터');
      if(matches.length!==1)return null;
      const item=matches[0];
      const imgs=typeof item.querySelectorAll==='function'?[...item.querySelectorAll('img')]:[item.querySelector('img')].filter(Boolean);
      return {src:imgs.length===1?portraitFromImg(imgs[0]):null};
    },name);
    check(pick?.src,'character_ambiguous');
    await verify(page,job);
    const selected=await page.evaluate(({src,name,project})=>{
      const portraitKey=urlStr=>{
        if(!urlStr)return null;
        try {
          const url=new URL(urlStr);
          const resize=/=(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+)(?:-(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+))*$/i;
          const slash=url.pathname.lastIndexOf('/'), dir=url.pathname.slice(0,slash+1), seg=url.pathname.slice(slash+1);
          const semi=seg.lastIndexOf(';');
          const nextSeg=semi>=0
            ? (()=>{ const head=seg.slice(0,semi+1), param=seg.slice(semi+1), eq=param.indexOf('=');
                return head+(eq>=0?param.slice(0,eq+1)+param.slice(eq+1).replace(resize,''):param.replace(resize,'')); })()
            : seg.replace(resize,'');
          if(nextSeg && !/^(?:\.|%2e){1,2}$/i.test(nextSeg)) {
            const orig=url.pathname;
            url.pathname=dir+nextSeg;
            if(url.pathname!==dir+nextSeg)url.pathname=orig;
          }
          return url.href;
        } catch { return null; }
      };
      const portraitFromImg=img=>{
        if(!img)return null;
        const hasSrc=typeof img.src==='string' && img.src.length>0;
        const srcKey=hasSrc?portraitKey(img.src):null;
        if(hasSrc && !srcKey)return null;
        const hasCurrent=typeof img.currentSrc==='string' && img.currentSrc.length>0;
        if(!hasCurrent)return srcKey;
        const curKey=portraitKey(img.currentSrc);
        if(!curKey)return null;
        return srcKey?(srcKey===curKey?curKey:null):curKey;
      };
      if(document.querySelector('[aria-label="프로젝트 선택"]')?.innerText.trim()!==project)return false;
      // Search completion can reorder tiles between inspection and selection.
      const matches=[...document.querySelectorAll('flow-add-menu-asset-item')].filter(t=>t.innerText.trim()===name+'\n캐릭터');
      if(matches.length!==1)return false;
      const item=matches[0];
      const imgs=typeof item.querySelectorAll==='function'?[...item.querySelectorAll('img')]:[item.querySelector('img')].filter(Boolean);
      if(item?.innerText.trim()!==name+'\n캐릭터' || imgs.length!==1 || portraitFromImg(imgs[0])!==src)return false;
      item.querySelector('.asset-title').click();
      return true;
    },{...pick,name,project:job.binding.name});
    check(selected,'character_changed');
    const confirm='loc=role:button[name="프롬프트에 추가"]';
    if(await page.evaluate(()=>!!document.querySelector('input[placeholder="애셋 검색"]')))
      await click(page,confirm,'Attach registered character');
    await page.waitForFunction(({id,src})=>{
      const portraitKey=urlStr=>{
        if(!urlStr)return null;
        try {
          const url=new URL(urlStr);
          const resize=/=(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+)(?:-(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+))*$/i;
          const slash=url.pathname.lastIndexOf('/'), dir=url.pathname.slice(0,slash+1), seg=url.pathname.slice(slash+1);
          const semi=seg.lastIndexOf(';');
          const nextSeg=semi>=0
            ? (()=>{ const head=seg.slice(0,semi+1), param=seg.slice(semi+1), eq=param.indexOf('=');
                return head+(eq>=0?param.slice(0,eq+1)+param.slice(eq+1).replace(resize,''):param.replace(resize,'')); })()
            : seg.replace(resize,'');
          if(nextSeg && !/^(?:\.|%2e){1,2}$/i.test(nextSeg)) {
            const orig=url.pathname;
            url.pathname=dir+nextSeg;
            if(url.pathname!==dir+nextSeg)url.pathname=orig;
          }
          return url.href;
        } catch { return null; }
      };
      const portraitFromImg=img=>{
        if(!img)return null;
        const hasSrc=typeof img.src==='string' && img.src.length>0;
        const srcKey=hasSrc?portraitKey(img.src):null;
        if(hasSrc && !srcKey)return null;
        const hasCurrent=typeof img.currentSrc==='string' && img.currentSrc.length>0;
        if(!hasCurrent)return srcKey;
        const curKey=portraitKey(img.currentSrc);
        if(!curKey)return null;
        return srcKey?(srcKey===curKey?curKey:null):curKey;
      };
      const tag=[...document.querySelectorAll('[contenteditable=true] .mention-chip')].at(-1);
      const chip=[...document.querySelectorAll('flow-character-ingredient-chip')].at(-1);
      const imgs=chip && typeof chip.querySelectorAll==='function'?[...chip.querySelectorAll('img')]:[chip?.querySelector?.('img')].filter(Boolean);
      const img=imgs.length===1?imgs[0]:null;
      return tag?.dataset.entityId===id && img?.naturalWidth && portraitFromImg(img)===src;
    },{id,src:pick.src},{timeout:6000}).catch(()=>fail('character_attachment_changed'));
    check(await page.evaluate(s=>document.activeElement?.matches(s),editor),'editor_focus_lost');
    suffix=suffix.slice(prefix.length);
    const separator=suffix[0];
    check(separator===' ' || separator==='\n','character_prompt_changed');
    await page.keyboard.insertText('('+owner+')'+separator);
    suffix=suffix.slice(1);
  }
  await page.keyboard.insertText(await insertVoices(page,job,suffix));
}

export function verifyCast(job,draft,materials=[]) {
  const cast=job.characters ?? [];
  check(!cast.length || job.mode==='ingredients','character_ingredients_required');
  check(cast.length<=3,'character_limit_exceeded');
  const voices=(job.voiceLinks??[]).filter(v=>v.standalone);
  check(!job.voiceLinks?.length || job.mode==='ingredients','voice_ingredients_required');
  check((draft.voiceChips?.length??0)===voices.length && !draft.voiceChips?.some(active=>!active) &&
    same(materials,voices.map(v=>v.id)),'voice_attachment_changed');
  check(new Set(cast.map(c=>c.id)).size===cast.length &&
    same(draft.mentions ?? [],[...cast.map(({id,name})=>({id,name})),...voices.map(({id,name})=>({audioId:id,name}))]) &&
    (draft.portraits?.length ?? 0)===cast.length && !draft.portraits?.some(src=>!src),
    'character_attachment_changed');
}

// The gallery is virtualized. Attached characters disappear from the picker,
// so verify remaining episode registrations in its project Characters tab.
export async function checkProjectCast(page,job,tiles,newPage) {
  const present=new Set(tiles.filter(t=>t.type==='character').map(t=>t.name));
  for(const c of job.characters ?? [])present.add(c.name);
  const missing=(job.requiredCharacters ?? []).filter(name=>!present.has(name));
  if(!missing.length)return;
  // Large projects can exceed the picker's visible list. Keep the composer
  // intact while checking the bound project's Characters gallery.
  if(newPage) {
    const gallery=await newPage();
    try {
      await enter(gallery,job);
      await click(gallery,button('캐릭터'),'Check registered project characters');
      await gallery.waitForFunction(names=>{
        const visible=[...document.querySelectorAll('flow-grid-tile-container')]
          .filter(t=>t.querySelector('flow-character-tile')).map(t=>t.ariaLabel);
        return names.every(name=>visible.filter(n=>n===name).length===1);
      },missing,{timeout:10000}).catch(()=>fail('character_missing'));
      await verify(gallery,job);
    } finally {await gallery.close();}
    await verify(page,job);
    return;
  }
  await click(page,button('프롬프트 상자에 소재 추가'),'Check project characters');
  try {
    await click(page,'loc=role:tab[name*="캐릭터"]','Check registered characters');
    await page.waitForFunction(({project,missing})=>{
      const names=[...document.querySelectorAll('flow-add-menu-asset-item .asset-title')].map(e=>e.innerText.trim());
      return document.querySelector('[aria-label="프로젝트 선택"]')?.innerText.trim()===project &&
        !!document.querySelector('[role=tab][aria-selected=true]')?.innerText.includes('캐릭터') &&
        missing.every(name=>names.filter(n=>n===name).length===1);
    },{project:job.binding.name,missing},{timeout:6000});
  } catch {fail('character_missing');}
  finally {await esc(page);}
}

export async function prepareEditor(page,job,edit,newPage) {
  await ensureEditor(page,job);
  const initial=await composition(page);
  check(initial.agent==='false','agent_enabled');
  if (edit) check(initial.text==='' && !initial.chips.length && !initial.portraits?.length && !initial.voiceChips?.length,'existing_draft');
  const motion=job.items.find(i=>i.name.endsWith('.mp4'));
  if(edit && motion)check(await matches(page,motion,job)===motion.id,'motion_unverified');
  if (edit) {
    await options(page,job,true);
    for (const item of job.items) { await verify(page,job); await attach(page,job,item); }
    await verify(page,job);
    await page.focus(editor);
    check(await page.evaluate(s=>document.activeElement?.matches(s),editor),'editor_focus_lost');
    await insertCast(page,job);
  }
  const quote=await options(page,job,false);
  let draft=await composition(page);
  let aliases;
  if(draft.chips.includes(null)) {
    aliases=await page.evaluate(previewAliases,job.items.map(i=>i===motion?null:i.id));
    draft=await page.evaluate(editorBoundary,{aliases});
  }
  verifyCast(job,draft,await materialIds(page,job));
  check(draft.text===job.prompt && draft.agent==='false' && draft.ready && draft.summary===quote.summary,'prompt_changed');
  check(same(draft.chips,job.items.map(i=>i===motion?i.name.slice(0,-4):i.id)) && (job.mode!=='frames'||draft.end===(job.items.length===1)),'attachments_changed');
  await verify(page,job);
  if(motion) {
    const src=await page.evaluate(()=>[...document.querySelectorAll('button.chip-container img')].filter(i=>!i.closest('flow-character-ingredient-chip,flow-audio-ingredient-chip')).at(-1)?.src);
    check(src,'motion_unverified');
    draft.motionThumbnail=sha(src);
  }
  const tiles=await grid(page);
  await checkProjectCast(page,job,tiles,newPage);
  // A tile still in progress changes its title or ID when it finishes.
  const before=tiles.map(t=>t.id && (t.type==='pending' || t.progress) ? sha('pending/') : t.id);
  check(before.every(id=>key.test(id)||/^[a-f0-9]{64}$/.test(id)),'busy_project');
  const {motionThumbnail,...editorState}=draft;
  return {...(job.protectedAction || (job.action==='generate' && (job.characters?.length || job.voiceLinks?.length))?{editor:editorState,model:quote.model,chosen:quote.chosen,aliases}:{}),credits:quote.credits,before,readback:sha(JSON.stringify({quote,draft,...(job.voiceLinks?.length?{voiceLinks:job.voiceLinks}:{})}))};
}

async function balance(page,job) {
  await verify(page,job);
  try { await click(page,'[aria-label="계정 세부정보"]','Check available Flow credits'); }
  catch { await click(page,'button[aria-label="설정"]','Check available Flow credits'); }
  try {
    await page.waitForFunction(()=>/Google Flow 크레딧\s*[\d,]+개/.test(document.querySelector('[role=dialog]')?.innerText),null,{timeout:5000});
    const values=await page.evaluate(()=>[...document.querySelector('[role=dialog]').innerText.matchAll(/Google Flow 크레딧\s*([\d,]+)개/g)].map(m=>m[1]));
    check(values.length===1 && /^(?:\d+|\d{1,3}(,\d{3})+)$/.test(values[0]),'balance_unverified');
    const credits=Number(values[0].replaceAll(',',''));
    check(Number.isSafeInteger(credits),'balance_unverified');
    return {credits};
  } finally {
    // The credit label can appear before the backdrop receives pointer events.
    const backdrop=()=>document.elementFromPoint(4,4)?.classList.contains('cdk-overlay-backdrop');
    await page.waitForFunction(backdrop,null,{timeout:4000}).catch(()=>fail('account_panel_changed'));
    check(await page.evaluate(backdrop),'account_panel_changed');
    await page.mouse.click(4,4);
    await page.waitForFunction(()=>!document.querySelector('[role=dialog]'),null,{timeout:4000});
    await verify(page,job);
  }
}

// The gallery is shared by every editor. Follow the pending tile with this
// exact prompt to its media ID. Position in the grid never identifies a shot.
export async function imageResult(prompt) {
  const accepted=new Set((Array.isArray(prompt)?prompt:[prompt]).filter(Boolean));
  return new Promise(resolve=>{
    const tiles=()=>[...document.querySelectorAll('flow-grid-tile-container')];
    const matches=()=>tiles().filter(tile=>{
      const pending=tile.querySelector('flow-pending-tile');
      if(!pending)return false;
      // Never match one line inside a different, longer prompt. Flow can
      // display a progress percentage next to the full text.
      const text=tile.innerText.replace(/\r/g,'').trim();
      if(accepted.has(text))return true;
      const progress=pending.innerText?.trim();
      if(!/^\d{1,3}%$/.test(progress))return false;
      return [...accepted].some(p=>text===progress+'\n'+p || text===p+'\n'+progress);
    });
    const before=new Set(tiles().map(t=>t.querySelector('flow-image-tile img[data-media-id]')?.dataset.mediaId).filter(Boolean));
    let tile,title;
    const finish=id=>{clearTimeout(timer);observer.disconnect();resolve(id);};
    const inspect=()=>{
      const pending=matches();
      if(pending.length>1)return finish(null);
      if(!tile && pending[0]) {
        tile=pending[0];
        title=tile.ariaLabel;
      }
      if(!tile)return;
      if(!tile.isConnected || tile.ariaLabel!==title || tile.querySelector('flow-error-tile') || pending.some(t=>t!==tile))return finish(null);
      const id=tile.querySelector('flow-image-tile img[data-media-id]')?.dataset.mediaId;
      if(id && !tile.querySelector('flow-pending-tile'))finish(before.has(id)?null:id);
    };
    const observer=new MutationObserver(inspect);
    const timer=setTimeout(()=>finish(null),105000);
    observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-media-id']});
    inspect();
  });
}

async function generateImage(page,job,newPage) {
  let clicking=false;
  try {
    await ensureEditor(page,job);
    const initial=await composition(page);
    check(initial.text==='' && !initial.chips.length && !initial.mentions?.length && initial.agent==='false','existing_draft');
    await click(page,settings,'Check Flow image settings');
    const model=button('모델 제품군 선택');
    await page.waitForSelector(model);
    if(await page.evaluate(()=>[...document.querySelectorAll('button[role=radio]')].some(e=>e.innerText==='이미지')))
      await choose(page,'이미지');
    if(!await page.evaluate(name=>document.querySelector('button[aria-label="모델 제품군 선택"]')?.innerText.split('\n')[0].replace(/^🍌\s*/u,'').trim()===name,job.model)) {
      await click(page,model,'Select the approved image model');
      const menuLabel=await page.evaluate(name=>[...document.querySelectorAll('[role=menuitem]')].map(e=>e.innerText.split('\n')[0].trim()).find(t=>t.replace(/^🍌\s*/u,'').trim()===name)??null,job.model);
      check(menuLabel,'model_unavailable');
      await click(page,'loc=role:menuitem[name="'+menuLabel+'"]','Choose the exact model');
    }
    await choose(page,job.tier);
    await choose(page,'x1');
    const aspect='button[aria-label^="가로세로 비율:"]';
    if(!await page.evaluate(value=>!!document.querySelector('button[aria-label="가로세로 비율: '+value+'"]'),job.aspect)) {
      await click(page,aspect,'Choose the approved aspect ratio');
      await click(page,'[role=menuitemradio]:has-text("'+job.aspect+' ")','Set image aspect');
    }
    await esc(page);
    for(const item of job.items)await attach(page,job,item);
    await page.focus(editor);
    const prompt=job.characters.map(c=>c.name+' ('+c.owner+') ').join('')+job.prompt;
    await insertCast(page,{...job,prompt});
    const ids=job.items.map(i=>i.id);
    let draft=await composition(page),aliases;
    if(draft.chips.includes(null)) {
      aliases=await page.evaluate(previewAliases,ids);
      draft=await page.evaluate(editorBoundary,{aliases});
    }
    verifyCast(job,draft);
    check(draft.text===prompt && draft.agent==='false' && draft.ready,'prompt_changed');
    check(same(draft.chips,ids),'attachments_changed');
    await checkProjectCast(page,job,await grid(page),newPage);
    await verify(page,job);
    check(verifyEvidence(job),'review_changed');
    await click(page,settings,'Verify the image settings and zero credit quote');
    const proof=await page.evaluate(()=>({
      chosen:[...document.querySelectorAll('button[role=radio][aria-checked=true]')].map(e=>e.innerText.split('\n')),
      account:[...document.querySelectorAll('a[aria-label*="@"]')].find(a=>a.getClientRects().length && a.ariaLabel.includes('Google'))?.ariaLabel
    }));
    check(proof.chosen.flat().includes('x1') && proof.chosen.flat().includes(job.tier),'image_settings_changed');
    const email=proof.account?.match(/[^\s()<>]+@[^\s()<>]+/)?.[0];
    check(email && sha(email.toLowerCase())===job.binding.account,'account_changed');
    const guard={...proof,aliases,expected:draft,model:job.model,project:job.binding.project,name:job.binding.name,
      imageAspect:job.aspect,imagePrompt:job.prompt,credits:0,expiresAt:job.handoffExpires};
    const revision=await page.evaluate(editorBoundary,guard);
    check(revision && !existsSync(job.stop) && verifyEvidence(job),'image_quote_changed');
    // Only the winner of this unlink can activate the editor. If the
    // transport fails earlier the server can still revoke the permission.
    clicking=true;
    checkHandoff(job);
    const native=randomUUID();
    if(!await page.evaluate(editorBoundary,{...guard,revision,native}))
      return {state:'not_sent',reason:'flow_image_quote_changed'};
    let result;
    try {
      await click(page,button('생성 시작')+'[data-flow-approval="'+native+'"]','Generate approved Flow image');
    } finally {
      result=await page.evaluate(finishVoiceAttempt,native);
    }
    if(result==='blocked')return {state:'not_sent',reason:'flow_image_quote_changed'};
    check(result==='accepted','activation_unconfirmed');
    const tilePrompt=job.characters.map(c=>c.name+' ').join('')+job.prompt;
    const id=await page.evaluate(imageResult,tilePrompt===prompt?prompt:[prompt,tilePrompt,job.prompt]);
    check(key.test(id),'image_unconfirmed');
    return {state:'candidate',id};
  } catch(error) {
    if(clicking)throw error;
    return {state:'not_sent',reason:/^flow_[a-z_]+$/.test(error.message)?error.message:'flow_image_preflight_failed'};
  }
}

async function downloadImage(page,job) {
  check(key.test(job.id) && ['1K','2K'].includes(job.tier),'image_unconfirmed');
  const tile='flow-grid-tile-container:has(flow-image-tile img[data-media-id="'+job.id+'"])';
  await page.hover(tile);
  await click(page,tile+' '+button('옵션 더보기'),'Open this image menu');
  await page.hover('[role=menuitem]:has-text("다운로드")');
  const original='loc=role:menuitem[name="'+job.tier+' 원본 크기('+job.tier+')"]';
  await page.waitForSelector(original);
  await verify(page,job);
  const [file]=await Promise.all([page.waitForEvent('download',{timeout:40000}),click(page,original,'Download native image')]);
  await file.saveAs(job.file);
  return {id:job.id};
}

export async function drive(page,job,newPage) {
  if((job.action==='draft'||job.action==='generate') && job.characters?.length)
    check(job.mode==='ingredients','character_ingredients_required');
  if(['sync','draft','generate','image'].includes(job.action)) {
    checkHandoff(job,job.action!=='image');
    if(!verifyEvidence(job)) {
      if(job.action==='generate')return {state:'not_sent',reason:'flow_review_changed'};
      fail('review_changed');
    }
  }
  const binding=await enter(page,job);
  if(binding) return binding;
  if(job.action==='image')return generateImage(page,job,newPage);
  if(job.action==='imageDownload')return downloadImage(page,job);
  if(job.action==='voice')return flowVoice(page,job);
  if(job.action==='balance')return balance(page,job);
  if(job.action==='character')return character(page,job);
  if(job.action==='inventory') return {items:(await grid(page)).filter(r=>/^sf-[\da-f]{24}\.(png|jpg|webp)$/.test(r.name) || r.type==='video' && /^sf-[\da-f]{24}(?:\.mp4)?$/.test(r.name) && key.test(r.id))};
  if(job.action==='sync') {
    check(verifyEvidence(job),'review_changed');
    return sync(page,job);
  }
  if(job.action==='draft') {
    await verifyVoiceLinks(job,newPage);
    check(verifyEvidence(job),'review_changed');
    return prepareEditor(page,job,!job.resume,newPage);
  }
  if(job.action==='generate') {
    let proof;
    try {
      const available=await balance(page,job);
      check(available.credits>=job.approved.credits,'insufficient_credits');
      await verifyVoiceLinks(job,newPage);
      proof=await prepareEditor(page,job,false,newPage);
      check(job.approved.readback===proof.readback && proof.credits===job.approved.credits &&
        proof.credits<=job.maxCredits && Date.now()<job.approved.expiresAt,'quote_changed');
      check(!existsSync(job.stop),'stopped');
      check(verifyEvidence(job),'review_changed');
    } catch (error) {
      // A failure before the only click is distinguishable from a lost reply.
      return {state:'not_sent',reason:/^flow_[a-z_]+$/.test(error.message)?error.message:'flow_preflight_failed'};
    }
    if(job.protectedAction || job.characters?.length || job.voiceLinks?.length) {
      if(!await guardedClick(page,job,proof)) return {state:'not_sent',reason:verifyEvidence(job)?'flow_revision_changed':'flow_review_changed'};
    } else {
      if(!verifyEvidence(job)) return {state:'not_sent',reason:'flow_review_changed'};
      await click(page,button('생성 시작'),'Generate one approved Flow video');
    }
    await page.waitForFunction(count=>document.querySelectorAll('flow-grid-tile-container').length>count ||
      !!document.querySelector('flow-pending-tile,flow-error-tile'),
      proof.before.length,{timeout:20000}).catch(()=>{});
    // Match the result against the gallery at the click, not the older one at the draft.
    const result=await observe(page,{...job,approved:{...job.approved,before:proof.before}});
    if(result.state==='unknown' && !result.reason && (await composition(page)).text===job.prompt)
      result.reason='flow_submission_unconfirmed';
    return {...result,before:proof.before};
  }
  if(job.action==='observe') return observe(page,job,newPage);
  if(job.action==='download') return download(page,job,newPage);
  fail('unknown_action');
}

// Flow truncates video names. With a repeated label, require exactly one
// possible insertion into the original sequence. The detail page must still
// match the full prompt, ordered reference images, account and project.
export function insertedTile(before,current) {
  // A new first tile can expose another row at the bottom of the virtual grid.
  // Require the entire previous sequence unchanged, then verify result history in detail.
  if(before.length && current.length>before.length+1 && current[0].type==='video' &&
      current[0].id && !before.includes(current[0].id) &&
      before.every((id,i)=>id && current[i+1].id===id) &&
      current.slice(before.length+1).every(row=>row.id && row.id!==current[0].id && !row.progress && row.type!=='pending'))
    return 0;
  if(current.length!==before.length+1) return -1;
  const remaining=new Map();
  for(const id of before) remaining.set(id,(remaining.get(id)??0)+1);
  const extras=[];
  current.forEach(({id},i)=>{
    if(remaining.get(id)) remaining.set(id,remaining.get(id)-1);
    else extras.push(i);
  });
  if(extras.length!==1) return -1;
  const id=current[extras[0]].id;
  if(!before.includes(id)) return extras[0];
  const positions=current.flatMap((row,i)=>row.type==='video' && row.id===id &&
    before.every((old,j)=>old===current[j+(j>=i?1:0)].id)?[i]:[]);
  return positions.length===1?positions[0]:-1;
}

// Rows that joined the gallery after `before`. The page keeps a limited number of rows, so new
// tiles push the last ones out. A pending tile gets its real identity when it finishes.
function addedRows(before,current) {
  const pending=sha('pending/');
  const known=before.filter(id=>id!==pending);
  if(!known.length)return current.map((_,i)=>i);
  // Usually the old rows only moved down together. Position then also tells two equal titles apart.
  const starts=current.map((_,start)=>start).filter(start=>{
    const rows=before.slice(0,current.length-start);
    return rows.filter(id=>id!==pending).length>=Math.min(3,known.length) &&
      rows.every((id,i)=>id===pending || current[start+i].id===id);
  });
  if(starts.length>1)return null;
  if(starts.length)return current.slice(0,starts[0]).map((_,i)=>i);
  // Otherwise something joined in between. Keep the old order and refuse a gap or a repeated title:
  // titles are not stable IDs, and either could hide a previous take.
  const kept=new Set();
  let last=-1;
  for(const id of known) {
    const next=current.findIndex((row,i)=>i>last && row.id===id);
    if(next<0)break;
    kept.add(last=next);
  }
  const rest=current.map((_,i)=>i).filter(i=>!kept.has(i));
  if(!kept.size || rest.some(i=>known.includes(current[i].id)))return null;
  // A row below the last earlier tile is older than the request.
  return rest.filter(i=>i<last);
}

export function sharedCandidates(before,current) {
  return addedRows(before,current)?.filter(i=>current[i].type==='video' && current[i].id && !current[i].progress) ?? null;
}

async function observe(page,job,newPage) {
  await verify(page,job);
  const current=await grid(page);
  // The editor may keep its pre-click gallery after another client has
  // received the result. Read a fresh project view once, without resending.
  if(newPage && job.sharedGrid && same(current.map(t=>t.id),job.approved.before)) {
    const gallery=await newPage();
    try {
      await enter(gallery,job);
      await gallery.waitForFunction(ids=>[...document.querySelectorAll('flow-grid-tile-container')]
        .some(t=>ids.includes(t.querySelector('[data-media-id]')?.dataset.mediaId)),
        job.items.map(i=>i.id),{timeout:10000}).catch(()=>{});
      // The initial paint uses pending tiles even for finished videos.
      await gallery.waitForFunction(()=>!document.querySelector('flow-pending-tile'),null,{timeout:4000}).catch(()=>{});
      const found=await observe(gallery,job);
      if(found.state==='unknown' && !found.reason)found.reason='flow_submission_unconfirmed';
      return found;
    } finally {await gallery.close();}
  }
  const index=insertedTile(job.approved.before,current);
  const unknown={state:'unknown'};
  // A neighbour that was still rendering at the click changes its tile too, so position proves nothing then.
  const alone=index>=0 && !(job.sharedGrid && job.approved.before.includes(sha('pending/')));
  let mismatch;
  if(alone) {
    try { return await inspectTile(page,job,current,index); }
    catch(error) {
      if(!job.sharedGrid || !otherResult(error))throw error;
      mismatch=error;
    }
  }
  if(!job.sharedGrid) return unknown;
  // Concurrent episodes can add inputs and finish in either order. Inspect
  // only new videos, never assign a result by grid position alone.
  const candidates=sharedCandidates(job.approved.before,current);
  if(!candidates) return unknown;
  let match;
  for(const i of candidates) {
    let found;
    try { found=await inspectTile(page,{...job,action:'observe'},current,i); }
    catch(error) {
      if(otherResult(error))continue;
      throw error;
    }
    if(found.state!=='candidate')continue;
    if(match) return unknown;
    match={found,i};
  }
  if(match)return job.action==='download'?inspectTile(page,job,current,match.i):match.found;
  if(current.some(row=>row.type==='pending'||row.progress))return {state:'processing'};
  // Nothing is rendering and no new video is this one. A new failed tile is then the only trace left.
  if(addedRows(job.approved.before,current).some(i=>current[i].type==='failed'))
    return {state:'unknown',reason:'flow_rejected_check_refund'};
  if(mismatch)throw mismatch;
  return unknown;
}

const otherResult=error=>/^flow_result_(characters|prompt|images|voices)$/.test(error.message);

async function inspectTile(page,job,current,index) {
  const unknown={state:'unknown'};
  const row=current[index];
  if (row.type==='failed')return {state:'unknown',reason:'flow_rejected_check_refund'};
  if (row.type==='pending' || row.progress) return {state:'processing',progress:row.progress};
  if(row.type!=='video'||!row.id) return unknown;
  const selector=await page.evaluate(({index,names})=>{
    const rows=[...document.querySelectorAll('flow-grid-tile-container')];
    if(rows.length!==names.length || rows.some((t,i)=>(t.ariaLabel||'')!==names[i]))return null;
    const el=rows[index];
    if(!el) return null;
    const parts=['flow-video-tile'];
    for(let p=el;p&&p!==document.body;p=p.parentElement)
      parts.unshift(':nth-child('+([...p.parentElement.children].indexOf(p)+1)+')');
    return 'body > '+parts.slice(0,-1).join(' > ')+' flow-video-tile';
  },{index,names:current.map(t=>t.name)});
  let refs=await page.evaluate(items=>{
    const c=(typeof location==='object' && globalThis.__sfOffscreen?.path===location.pathname)?globalThis.__sfOffscreen:null;
    return items.map(({id,name})=>{
      const dom=[...document.querySelectorAll('img[data-media-id],flow-video-tile img.thumbnail')].find(img=>
        img.dataset.mediaId===id || name.endsWith('.mp4') && img.closest('flow-grid-tile-container')?.ariaLabel.replace(/\.mp4$/,'')===name.slice(0,-4))?.src;
      if(dom)return dom;
      const cached=id && c?.byId?.[id];
      return Array.isArray(cached) && cached.length===1?cached[0]:null;
    });
  },job.items.map(({id,name})=>({id,name})));
  if(selector && refs.some(r=>!r)){
    const scrollInfo=await page.evaluate(()=>{
      const s=typeof document.querySelector==='function'?document.querySelector('.cdk-virtual-scrollable'):null;
      return s && s.scrollHeight>s.clientHeight?{saved:s.scrollTop,height:s.scrollHeight,step:Math.max(600,Math.floor(s.clientHeight*0.8))}:null;
    });
    if(scrollInfo){
      const found=new Map();
      try {
        for(let y=0;y<=scrollInfo.height+scrollInfo.step;y+=scrollInfo.step){
          const curHeight=await page.evaluate(pos=>{
            const s=document.querySelector('.cdk-virtual-scrollable');
            if(!s)return 0;
            s.scrollTop=pos;
            return s.scrollHeight;
          },y);
          if(curHeight>scrollInfo.height)scrollInfo.height=curHeight;
          await new Promise(r=>setTimeout(r,90));
          const entries=await page.evaluate(()=>{
            const c=(globalThis.__sfOffscreen && typeof location==='object' && globalThis.__sfOffscreen.path===location.pathname)
              ? globalThis.__sfOffscreen
              : (globalThis.__sfOffscreen={path:typeof location==='object'?location.pathname:'',byId:{}});
            const list=[];
            for(const img of document.querySelectorAll('img[data-media-id],flow-video-tile img.thumbnail')){
              const id=img.dataset?.mediaId;
              if(id && img.src){
                c.byId[id]=Array.from(new Set([...(c.byId[id]||[]),img.src]));
                list.push([id,img.src]);
              }
            }
            return list;
          });
          for(const [id,src] of entries)if(!found.has(id))found.set(id,src);
          if(job.items.every(({id},i)=>refs[i] || (id && found.has(id))))break;
        }
      } finally {
        await page.evaluate(pos=>{
          const s=document.querySelector('.cdk-virtual-scrollable');
          if(s)s.scrollTop=pos;
        },scrollInfo.saved);
        for(let w=0;w<15;w++){
          await new Promise(r=>setTimeout(r,100));
          const ok=await page.evaluate(names=>{
            const rows=[...document.querySelectorAll('flow-grid-tile-container')];
            return rows.length===names.length && rows.every((t,i)=>(t.ariaLabel||'')===names[i]);
          },current.map(t=>t.name));
          if(ok)break;
        }
      }
      const restoredOk=await page.evaluate(names=>{
        const rows=[...document.querySelectorAll('flow-grid-tile-container')];
        return rows.length===names.length && rows.every((t,i)=>(t.ariaLabel||'')===names[i]);
      },current.map(t=>t.name));
      refs=restoredOk?job.items.map(({id},i)=>refs[i] || (id?found.get(id):null) || null):[];
    }
  }
  check(selector && refs.length && refs.every(Boolean),'references_missing');
  const portraitKey=src=>{
    if(!src)return null;
    try {
      const url=new URL(src);
      const resize=/=(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+)(?:-(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+))*$/i;
      const slash=url.pathname.lastIndexOf('/'), dir=url.pathname.slice(0,slash+1), seg=url.pathname.slice(slash+1);
      const semi=seg.lastIndexOf(';');
      const nextSeg=semi>=0
        ? (()=>{ const head=seg.slice(0,semi+1), param=seg.slice(semi+1), eq=param.indexOf('=');
            return head+(eq>=0?param.slice(0,eq+1)+param.slice(eq+1).replace(resize,''):param.replace(resize,'')); })()
        : seg.replace(resize,'');
      if(nextSeg && !/^(?:\.|%2e){1,2}$/i.test(nextSeg)) {
        const orig=url.pathname;
        url.pathname=dir+nextSeg;
        if(url.pathname!==dir+nextSeg)url.pathname=orig;
      }
      return url.href;
    } catch { return null; }
  };
  const portraitFromImg=img=>{
    if(!img)return null;
    const hasSrc=typeof img.src==='string' && img.src.length>0;
    const srcKey=hasSrc?portraitKey(img.src):null;
    if(hasSrc && !srcKey)return null;
    const hasCurrent=typeof img.currentSrc==='string' && img.currentSrc.length>0;
    if(!hasCurrent)return srcKey;
    const curKey=portraitKey(img.currentSrc);
    if(!curKey)return null;
    return srcKey?(srcKey===curKey?curKey:null):curKey;
  };
  const gridPortraits=await page.evaluate(names=>names.map(name=>{
    const rows=[...document.querySelectorAll('flow-grid-tile-container')].filter(t=>t.ariaLabel===name && t.querySelector('flow-character-tile'));
    if(rows.length===0)return {status:'absent'};
    if(rows.length!==1)return {status:'invalid'};
    const imgs=typeof rows[0].querySelectorAll==='function'?[...rows[0].querySelectorAll('flow-character-tile img')]:[rows[0].querySelector('flow-character-tile img')].filter(Boolean);
    return imgs.length===1?{status:'present',img:{src:imgs[0].src,currentSrc:imgs[0].currentSrc}}:{status:'invalid'};
  }),(job.characters??[]).map(c=>c.name));
  const portraits=gridPortraits.map(entry=>{
    if(entry.status==='absent')return null;
    check(entry.status==='present','result_characters');
    const resolved=portraitFromImg(entry.img);
    check(resolved,'result_characters');
    return resolved;
  });
  // Older character tiles can be outside the virtualized grid. Resolve missing
  // portraits in this project's character picker, retaining the ordered history check.
  if (portraits.some(src=>!src)) {
    await click(page,button('프롬프트 상자에 소재 추가'),'Find registered character portraits');
    try {
      await click(page,'loc=role:tab[name*="캐릭터"]','Check project portraits');
      const names=job.characters.map(c=>c.name);
      await page.waitForFunction(names=>names.every(name=>[...document.querySelectorAll('flow-add-menu-asset-item')]
        .some(e=>e.querySelector('.asset-title')?.innerText.trim()===name && e.querySelector('img')?.src)),names,{timeout:6000});
      const sources=(await page.evaluate(({project,names})=>{
        if(document.querySelector('[aria-label="프로젝트 선택"]')?.innerText.trim()!==project ||
          !document.querySelector('[role=tab][aria-selected=true]')?.innerText.includes('캐릭터'))return [];
        const items=[...document.querySelectorAll('flow-add-menu-asset-item')];
        return names.map(name=>{
          const matches=items.filter(e=>e.querySelector('.asset-title')?.innerText.trim()===name);
          if(matches.length!==1)return null;
          const imgs=typeof matches[0].querySelectorAll==='function'?[...matches[0].querySelectorAll('img')]:[matches[0].querySelector('img')].filter(Boolean);
          return imgs.length===1?{src:imgs[0].src,currentSrc:imgs[0].currentSrc}:null;
        });
      },{names,project:job.binding.name})).map(portraitFromImg);
      check(names.every((_,i)=>sources[i] && (!portraits[i] || portraits[i]===sources[i])),'result_characters');
      portraits.splice(0,portraits.length,...sources);
    } finally {await esc(page);}
    await verify(page,job);
  }
  await click(page,selector,'Check Flow output history');
  try {
    const id=await detail(page,job,refs,portraits);
    if(!id || job.resultId && job.resultId!==id) return unknown;
    if(job.action==='download') {
      await click(page,button('미디어 다운로드'),'Check Flow original sizes');
      // The accessible name can span two lines. Select the exact original
      // size from the visible menu and never a neighbouring upscale or GIF.
      await page.waitForSelector('[role=menuitem]',{timeout:5000});
      const target=originalDownloadTarget(await page.snapshot(),job.resolution);
      check(target,'original_missing');
      check(!existsSync(job.stop) && await detail(page,job,refs,portraits,false)===id,'result_changed');
      const pending=page.waitForEvent('download',{timeout:90000}).catch(()=>null);
      await click(page,target,'Download original Flow video');
      const file=await pending;
      check(file && /\.mp4$/i.test(file.suggestedFilename()),'original_missing');
      // The menu overlay blocks the audio preview. Check it before opening
      // the menu and once more after it closes, before saving the file.
      if(job.voiceLinks?.some(v=>v.standalone)) {
        await page.waitForSelector('[role=menuitem]',{state:'hidden',timeout:5000});
        check(await detail(page,job,refs,portraits)===id,'result_changed');
      }
      await file.saveAs(job.file);
      check(!existsSync(job.stop),'stopped');
      return {id};
    }
    return {state:'candidate',id,promptMatches:true};
  } finally {
    if(new URL(await page.url()).pathname.startsWith('/project/'+job.binding.project+'/edit/')) {
      if(job.action==='download' && await page.evaluate(()=>!!document.querySelector('[role=menuitem]')))await esc(page);
      await click(page,button('이전 페이지로 이동하는 뒤로 버튼'),'Return to bound Flow project');
      await page.waitForSelector('flow-video-tile',{timeout:15000});
      await verify(page,job);
    }
  }
}

export function originalDownloadTarget(snapshot,resolution) {
  const needle='role:menuitem[name="'+resolution+' 원본 크기"]';
  const targets=String(snapshot ?? '').split('\n')
    .filter(line=>line.includes(needle))
    .map(line=>line.match(/(?:^|\s)@(\d+)\b|\bref=(\d+)\b/)?.slice(1).find(Boolean));
  return targets.length===1 && targets[0] ? '@'+targets[0] : null;
}

async function detail(page,job,refs,portraits,inspectAudio=true) {
  const history='[aria-label="기록"] .prompt-text';
  await page.waitForSelector(history,{timeout:15000});
  const proof=await page.evaluate(({history,prompt,refs,characters,names,portraits,voices})=>{
    const account=[...document.querySelectorAll('a[aria-label*="@"]')].filter(a=>a.ariaLabel.includes('Google'));
    const prompts=[...document.querySelectorAll(history)];
    const chips=[...document.querySelectorAll('[aria-label="기록"] img.chip-image')]
       .filter(img=>!img.closest('flow-character-ingredient-chip,flow-audio-ingredient-chip'));
    const portraitKey=src=>{
      if(!src)return null;
      try {
        const url=new URL(src);
        const resize=/=(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+)(?:-(?:[whs]\d+|d|no|nu|c|p|k|r[jwp]|l\d+|fv|fh|cc|ci|rp|e\d+|v\d+))*$/i;
        const slash=url.pathname.lastIndexOf('/'), dir=url.pathname.slice(0,slash+1), seg=url.pathname.slice(slash+1);
        const semi=seg.lastIndexOf(';');
        const nextSeg=semi>=0
          ? (()=>{ const head=seg.slice(0,semi+1), param=seg.slice(semi+1), eq=param.indexOf('=');
              return head+(eq>=0?param.slice(0,eq+1)+param.slice(eq+1).replace(resize,''):param.replace(resize,'')); })()
          : seg.replace(resize,'');
        if(nextSeg && !/^(?:\.|%2e){1,2}$/i.test(nextSeg)) {
          const orig=url.pathname;
          url.pathname=dir+nextSeg;
          if(url.pathname!==dir+nextSeg)url.pathname=orig;
        }
        return url.href;
      } catch { return null; }
    };
    const portraitFromImg=img=>{
      if(!img)return null;
      const hasSrc=typeof img.src==='string' && img.src.length>0;
      const srcKey=hasSrc?portraitKey(img.src):null;
      if(hasSrc && !srcKey)return null;
      const hasCurrent=typeof img.currentSrc==='string' && img.currentSrc.length>0;
      if(!hasCurrent)return srcKey;
      const curKey=portraitKey(img.currentSrc);
      if(!curKey)return null;
      return srcKey?(srcKey===curKey?curKey:null):curKey;
    };
    const mentions=[...document.querySelectorAll(history+' .mention-chip')];
    const ids=mentions.filter(e=>Object.hasOwn(e.dataset ?? {},'entityId')).map(e=>e.dataset.entityId);
    const audio=mentions.filter(e=>Object.hasOwn(e.dataset ?? {},'audioId')).map(e=>e.dataset.audioId);
    const typedMentions=mentions.map(el=>{
      if(el.classList?.contains?.('mention-chip-invalid'))return null;
      const ds=el.dataset ?? {};
      const hasText=typeof el.textContent==='string', hasInner=typeof el.innerText==='string';
      if((!hasText && !hasInner) || (hasText && hasInner && el.textContent!==el.innerText))return null;
      const label=hasText?el.textContent:el.innerText;
      const hasAudio=Object.hasOwn(ds,'audioId'), hasEntity=Object.hasOwn(ds,'entityId');
      const hasMention=Object.hasOwn(ds,'mentionId'), hasType=Object.hasOwn(ds,'referenceType');
      if(hasAudio) return ds.audioId && !hasEntity && (!hasType || ds.referenceType==='audio') && (!hasMention || ds.mentionId===ds.audioId) ? {kind:'audio',id:ds.audioId,name:label} : null;
      if(hasEntity) return ds.entityId && (!hasType || ds.referenceType==='entity') && (!hasMention || ds.mentionId===ds.entityId) ? {kind:'entity',id:ds.entityId,name:label} : null;
      return null;
    });
    const refEls=[...document.querySelectorAll(history+' .reference-chip')];
    const tags=refEls.map(t=>t.textContent);
    const faceChips=[...document.querySelectorAll('[aria-label="기록"] flow-character-ingredient-chip')];
    const faces=[...document.querySelectorAll('[aria-label="기록"] flow-character-ingredient-chip img')].map(portraitFromImg);
    // Some history views replace editor entity IDs with ordered tags and portraits.
    // Never substitute labels when an ID is present but mismatched, and never mix representations.
    const voiceNames=voices.map(v=>v.name);
    const expectedMentions=[...characters.map((id,i)=>({kind:'entity',id,name:names[i]})),...voices.map(v=>({kind:'audio',id:v.id,name:v.name}))];
    const expectedTags=[...names,...voiceNames];
    const idBased=mentions.length>0;
    const tagBased=!idBased && tags.length>0;
    const mentionsOrdered=typedMentions.length===expectedMentions.length &&
      typedMentions.every((m,i)=>m && m.kind===expectedMentions[i].kind && m.id===expectedMentions[i].id && m.name===expectedMentions[i].name);
    const tagsValid=refEls.length===expectedTags.length && refEls.every((el,i)=>{
      if(el.textContent!==expectedTags[i] || (typeof el.innerText==='string' && el.innerText!==el.textContent) || el.classList?.contains?.('mention-chip-invalid'))return false;
      const ds=el.dataset ?? {};
      const exp=expectedMentions[i];
      if(!exp)return false;
      if(Object.hasOwn(ds,'entityId') && (exp.kind!=='entity' || ds.entityId!==exp.id))return false;
      if(Object.hasOwn(ds,'audioId') && (exp.kind!=='audio' || ds.audioId!==exp.id))return false;
      if(Object.hasOwn(ds,'referenceType') && ds.referenceType!==exp.kind)return false;
      if(Object.hasOwn(ds,'mentionId') && ds.mentionId!==exp.id)return false;
      return true;
    });
    const portraitsOrdered=faceChips.length===characters.length && faces.length===characters.length &&
      portraits.length===characters.length && portraits.every(Boolean) &&
      faceChips.every((chip,i)=>{
        const imgs=[...chip.querySelectorAll('img')];
        return imgs.length===1 && portraitFromImg(imgs[0])===portraits[i];
      });
    const match=tagBased && ids.length===0 && portraitsOrdered &&
      new Set(portraits).size===characters.length && tagsValid;
    // Names are reusable. A history view without audio IDs cannot prove which voice was used.
    const materials=[...document.querySelectorAll('[aria-label="기록"] flow-audio-ingredient-chip')];
    const idsFromAudio=materials.map(el=>{
      const audios=typeof el.querySelectorAll==='function'?[...el.querySelectorAll('audio')]:[el.querySelector('audio')].filter(Boolean);
      if(audios.length>1)return 'invalid';
      const source=audios[0]?.currentSrc;
      if(!source)return '';
      try {
        const url=new URL(source);
        return url.origin==='https://flow-content.google' && url.pathname.match(/^\/audio\/([a-f0-9-]{36})$/i)?.[1] || 'invalid';
      } catch { return 'invalid'; }
    });
    const voiceProof=voices.length
      ? (idBased ? (tags.length===0 && mentionsOrdered) : (tagBased && tagsValid)) &&
        materials.length===voices.length && idsFromAudio.every((id,i)=>!id || id===voices[i].id)
      : audio.length===0 && materials.length===0 && (!idBased || (tags.length===0 && mentionsOrdered));
    const cast=characters.length
      ? ((idBased && tags.length===0 && mentionsOrdered && (!faceChips.length || portraitsOrdered)) || match)
      : ids.length===0 && faceChips.length===0 && faces.length===0 && (tags.length===0 || (tagBased && voices.length>0 && tagsValid));
    // Each registered character can occupy up to 2 backend reference slots (face + turnaround) out of Flow's 10-image budget,
    // so history retains all character/audio chips and the leading image chips in exact attachment order.
    const charSlots=faceChips.length||characters.length, voiceSlots=materials.length||voices.length;
    const minVisibleRefs=refs.length?Math.min(refs.length,Math.max(1,10-2*charSlots-voiceSlots)):0;
    return {voiceProof,cast,
      account:account.length===1 && account[0].ariaLabel.match(/[^\s()<>]+@[^\s()<>]+/)?.[0],
      exact:prompts.length===1 && prompts[0].textContent===prompt,
      images:chips.length>=minVisibleRefs && chips.length<=refs.length && chips.every((img,i)=>img.src===refs[i]),
      origin:location.origin,path:location.pathname};
  },{history,voices:(job.voiceLinks??[]).filter(v=>v.standalone),prompt:job.prompt,refs,portraits,names:(job.characters??[]).map(c=>c.name),characters:(job.characters??[]).map(c=>c.id)});
  const [,section,project,view,id,...extra]=proof.path.split('/');
  check(proof.origin===home && section==='project' && project===job.binding.project && view==='edit' &&
    !extra.length && key.test(id) && proof.account && sha(proof.account.toLowerCase())===job.binding.account,'result_scope');
  check(proof.cast,'result_characters');
  check(proof.voiceProof,'result_voices');
  if(job.voiceLinks?.some(v=>v.standalone) && inspectAudio) await materialIds(page,job,true);
  check(proof.exact,'result_prompt');
  check(proof.images,'result_images');
  return id;
}

async function download(page,job,newPage) {
  check(key.test(job.resultId),'result_unconfirmed');
  const transfer=await observe(page,job,newPage);
  check(!transfer.state && transfer.id===job.resultId,'result_changed');
  return transfer;
}

// Save one portrait revision per character. Never rename an existing remote
// character or infer an identity from a matching display name alone.
async function character(page,job) {
  const {item,expected,name}=job;
  const itemStatus={};
  check(await matches(page,item,job,itemStatus)===item.id,'asset_missing');
  const itemSrc=await page.evaluate(pickerVerifiedSource,{id:item.id,onScreen:itemStatus.onScreen});
  const rows=(await grid(page)).filter(t=>t.name===name);
  check(rows.length===(expected?1:0) && rows.every(r=>r.type==='character'),'character_pair_required');
  const title='input[placeholder="캐릭터 이름"]';
  const alias='input[placeholder="제목 없는 캐릭터"]';
  const tile='flow-grid-tile-container[aria-label="'+name+'"] flow-character-tile';
  await verify(page,job);
  const {body}=job;
  const bodyStatus={};
  let bodySrc=null;
  if(body){
    check(await matches(page,body,job,bodyStatus)===body.id,'asset_missing');
    bodySrc=await page.evaluate(pickerVerifiedSource,{id:body.id,onScreen:bodyStatus.onScreen});
  }
  async function pick(item,suffix='',verifiedSrc=null) {
    await click(page,'loc=role:button[name*="프로젝트에서 추가"]','Choose a registered face');
    await click(page,'loc=role:tab[name*="업로드"]','Find project portraits');
    const query='input[placeholder="애셋 검색"]';
    await page.waitForSelector(query);
    await page.fill(query,item.name.split('.')[0]);
    const target='loc=role:option[name*="'+item.name+'"]';
    await page.waitForSelector(target,{timeout:10000});
    check(await page.evaluate(project=>document.querySelector('[aria-label="프로젝트 선택"]')?.innerText.trim()===project,job.binding.name),'picker_project_changed');
    const token=randomUUID();
    check(await page.evaluate(pickerAssetTarget,{name:item.name,token,verifiedSrc}),'picker_ambiguous');
    // The unsaved form has its own route and no project title input.
    const form=await page.evaluate(()=>{
      const account=[...document.querySelectorAll('a[aria-label*="@"]')].filter(a=>a.getClientRects().length && a.ariaLabel.includes('Google'));
      return {origin:location.origin,path:location.pathname,
        account:account.length===1 && account[0].ariaLabel.match(/[^\s()<>]+@[^\s()<>]+/)?.[0]};
    });
    check(form.origin===home && form.path==='/project/'+job.binding.project+'/character'+suffix &&
      form.account && sha(form.account.toLowerCase())===job.binding.account,'character_form_changed');
    check(!existsSync(job.stop),'stopped');
    await click(page,'[data-flow-picker-token="'+token+'"]','Register this character image');
  }
  if(expected) {
    await click(page,button('캐릭터'),'Show the character library');
    await page.waitForSelector(tile,{timeout:10000});
    await click(page,tile,'Inspect linked Flow character');
  } else {
    const hasMediaMenu=await page.evaluate(()=>!!document.querySelector('button[aria-label="미디어 메뉴 추가"]'));
    await click(page,button(hasMediaMenu?'미디어 메뉴 추가':'캐릭터'),'Open character creation menu');
    await click(page,hasMediaMenu?'loc=role:menuitem[name*="캐릭터 만들기"]':'text=신규 캐릭터','Create original Flow character');
    await pick(item,'',itemSrc);
  }
  await page.waitForSelector(title,{timeout:18000});
  const read=async(index=0)=>{
    await page.waitForFunction(()=>document.querySelector('img.preview-image')?.naturalWidth &&
      document.querySelector('img.image.clickable[data-media-id]')?.naturalWidth,null,{timeout:15000});
    const proof=await page.evaluate(({title,alias,index})=>{
      const history=[...document.querySelectorAll('img.image.clickable[data-media-id]')];
      const pics=[...document.querySelectorAll('img.slot-thumbnail')];
      const account=[...document.querySelectorAll('a[aria-label*="@"]')].filter(a=>a.ariaLabel.includes('Google'));
      return {origin:location.origin,path:location.pathname,title:document.querySelector(title)?.value,
        alias:document.querySelector(alias)?.value,key:history.length===1 && history[0].dataset.mediaId,
        count:pics.length,single:pics.length<=2 && pics[index]?.src===document.querySelector('img.preview-image')?.src,
        account:account.length===1 && account[0].ariaLabel.match(/[^\s()<>]+@[^\s()<>]+/)?.[0]};
    },{title,alias,index});
    const [,base,project,view,id,...rest]=proof.path.split('/');
    check(proof.origin===home && base==='project' && project===job.binding.project && view==='character' &&
      key.test(id) && !rest.length && proof.account && sha(proof.account.toLowerCase())===job.binding.account &&
      proof.single && key.test(proof.key) && !existsSync(job.stop),'character_unverified');
    return {id,key:proof.key,count:proof.count,title:proof.title,alias:proof.alias};
  };
  if(expected && body)await click(page,'flow-slot-chip-button:first-of-type button','Inspect portrait');
  const start=await read();
  if(!expected) {
    await page.fill(title,name);
    await page.press(title,'Enter');
    await page.waitForFunction(({alias,name})=>document.querySelector(alias)?.value===name,{alias,name},{timeout:6000});
  }
  const final=await read();
  const valid=final.id===(expected??start).id && final.key===(expected??start).key && final.title===name && final.alias===name;
  let bodyKey;
  if(body) {
    check(valid && (expected?.bodyKey?final.count===2:final.count===1),'character_changed');
    await click(page,'flow-slot-chip-button:nth-of-type(2) button','Inspect body reference');
    if(!expected?.bodyKey)await pick(body,'/'+final.id,bodySrc);
    await page.waitForFunction(()=>document.querySelectorAll('img.slot-thumbnail')[1]?.src===document.querySelector('img.preview-image')?.src &&
      document.querySelectorAll('img.slot-thumbnail').length===2,null,{timeout:15000});
    const second=await read(1);
    bodyKey=second.key;
    check(second.id===final.id && bodyKey!==final.key && (!expected?.bodyKey || expected.bodyKey===bodyKey),'character_changed');
  } else check(!final.count || final.count===1,'character_changed');
  await click(page,'loc=role:button[name="완료"]','Return to the project');
  await page.waitForSelector(tile,{timeout:15000});
  await click(page,button('전체 미디어'),'Restore project media');
  await page.waitForFunction(({itemName,charName})=>{
    const allBtn=document.querySelector('button[aria-label="전체 미디어"]');
    const tiles=[...document.querySelectorAll('flow-grid-tile-container')];
    return (!allBtn || allBtn.getAttribute('aria-pressed')==='true') &&
      tiles.some(t=>t.ariaLabel===itemName || t.ariaLabel===charName || !t.querySelector('flow-character-tile'));
  },{itemName:item.name,charName:name},{timeout:10000});
  await verify(page,job);
  check(valid,'character_changed');
  return {id:final.id,key:final.key,...(bodyKey?{bodyKey}:{})};
}
