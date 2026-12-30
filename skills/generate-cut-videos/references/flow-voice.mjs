// Drive only the bound Flow UI. Keep account labels, media URLs and audio bytes inside Ego Lite.
import {createHash} from 'node:crypto';
import {existsSync,writeFileSync} from 'node:fs';
const sha=data=>createHash('sha256').update(data).digest('hex');
const requireProof=(ok,issue)=>{if(!ok)throw new Error('flow_voice_'+issue);};
const origin='https://flow.google.com';
const search='input[placeholder="애셋 검색"]';
const pane='flow-voice-preview-pane';
const title=pane+' input[placeholder="음성 이름을 입력하세요"]';
const direction=pane+' textarea[placeholder="음성 성능 스타일을 설명해 주세요…"]';
const audioHost='https://flow-content.google';
const characterVoice='flow-character-voice-button';

async function scope(page,job,character=false){
  const proof=await page.evaluate(()=>{
    const accounts=[...document.querySelectorAll('a[aria-label*="@"]')].filter(a=>a.getClientRects().length && a.ariaLabel.includes('Google'));
    return {origin:location.origin,path:location.pathname.replace(/\/$/,''),
      account:accounts.length===1 && accounts[0].ariaLabel.match(/[^\s()<>]+@[^\s()<>]+/)?.[0],
      name:document.querySelector('input[placeholder="캐릭터 이름"]')?.value};
  });
  const path='/project/'+job.binding.project+(character?'/character/'+job.characterId:'');
  requireProof(!existsSync(job.stop) && proof.origin===origin && proof.path===path && proof.account &&
    sha(proof.account.toLowerCase())===job.binding.account && (!character || proof.name===job.characterName),'scope_changed');
}

async function openCharacter(page,job) {
  requireProof(/^[a-f0-9-]{36}$/i.test(job.characterId) && /^[a-f0-9-]{36}$/i.test(job.binding.project),'identity_invalid');
  await page.goto(origin+'/project/'+job.binding.project+'/character/'+job.characterId);
  await page.waitForFunction(()=>document.querySelector('img.preview-image')?.naturalWidth &&
    document.querySelector('flow-character-voice-button button'),null,{timeout:15000});
  await scope(page,job,true);
}

async function characterSample(page,job,expected) {
  await scope(page,job,true);
  if(await page.evaluate(()=>document.querySelector('flow-character-voice-button')?.innerText.trim().endsWith('음성 선택')))return null;
  const sample=await capture(page,characterVoice,expected);
  await scope(page,job,true);
  return sample;
}

// A player can retain the previous source briefly after a name or style changes.
async function capture(page,selector,expected) {
  await page.waitForFunction(({selector,expected})=>{
    const el=document.querySelector(selector+' audio');
    const url=el?.currentSrc && new URL(el.currentSrc);
    return el?.readyState>=2 && url?.origin==='https://flow-content.google' &&
      /^\/audio\/[\da-f-]{36}$/i.test(url.pathname) && (!expected || url.pathname==='/audio/'+expected);
  },{selector,expected},{timeout:12000}).catch(()=>requireProof(false,'preview_unavailable'));
  const result=await page.evaluate(async ({selector,host})=>{
    const root=document.querySelector(selector);
    const el=root?.querySelector('audio');
    if(!el?.currentSrc || document.querySelectorAll(selector+' audio').length!==1)return null;
    const src=el.currentSrc,url=new URL(src);
    if(url.origin!==host || !/^\/audio\/[a-f0-9-]{36}$/i.test(url.pathname))return null;
    const describe=()=>({voiceName:root.querySelector('input')?.value || root.innerText.split('\n')[1],
      sampleText:root.querySelectorAll('textarea')[0]?.value,direction:root.querySelectorAll('textarea')[1]?.value});
    const info=describe();
    const response=await fetch(src,{redirect:'error'});
    if(!response.ok || !/^audio\/(?:x-)?wav\b/i.test(response.headers.get('content-type')||''))return null;
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(bytes.length>16*1024*1024 || !el.isConnected || el.currentSrc!==src ||
      JSON.stringify(info)!==JSON.stringify(describe()))return null;
    let binary='';
    for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
    return {...info,flowAudioId:url.pathname.slice(7),body:btoa(binary)};
  },{selector,host:audioHost});
  requireProof(result && (!expected || expected===result.flowAudioId),'preview_changed');
  const {body,...metadata}=result,bytes=Buffer.from(body,'base64');
  return {...metadata,bytes,audioSha256:sha(bytes)};
}

async function library(page) {
  await page.click('button[aria-label="프롬프트 상자에 소재 추가"]',{label:'Open Flow asset picker'});
  await page.click('css=[role="tab"]:has-text("음성")',{label:'Inspect Flow voice library'});
  await page.waitForSelector(pane,{timeout:8000});
}

async function choose(page,name,custom) {
  requireProof(/^[\p{L}\p{N} _-]{1,64}$/u.test(name),'invalid_name');
  await page.fill(search,name);
  const exact=({name,custom})=>{
    const options=[...document.querySelectorAll('[role=option]')];
    const rows=options.filter(el=>{
      const text=el.innerText.trim().split('\n');
      return text.includes('voice_selection') && text.includes('settings_2')===custom && text.includes(name);
    });
    return rows.length===1 ? options.indexOf(rows[0])+1 : 0;
  };
  await page.waitForFunction(exact,{name,custom},{timeout:6000}).catch(()=>requireProof(false,'missing_or_ambiguous'));
  const row=await page.evaluate(exact,{name,custom});
  requireProof(row,'selection_changed');
  await page.hover('[role=option] >> nth='+(row-1));
  if(custom)await page.waitForFunction(name=>document.querySelector('flow-voice-preview-pane input')?.value===name,name,{timeout:5000});
  else await page.waitForFunction(name=>{
    const src=document.querySelector('flow-voice-preview-pane audio')?.currentSrc;
    return src && new URL(src).pathname.endsWith('/'+name+'.wav');
  },name,{timeout:5000});
  requireProof(await page.evaluate(exact,{name,custom})===row,'selection_changed');
}

async function existing(page,name,expected) {
  // Start with a known non-custom preview when the library alone supplies the ID.
  if(!expected)await choose(page,'Achernar',false);
  await choose(page,name,true);
  const selected=await capture(page,pane,expected);
  requireProof(selected.voiceName===name && selected.sampleText && selected.direction,'metadata_missing');
  return selected;
}

async function create(page,job) {
  const voice=job.voice;
  await choose(page,voice.preset,false);
  await page.fill(direction,voice.direction);
  await page.fill(pane+' textarea >> nth=0',voice.sampleText);
  await page.fill(title,voice.voiceName);
  const checkDesign=async()=>{
    await scope(page,job);
    requireProof(await page.evaluate(v=>{
      const p=document.querySelector('flow-voice-preview-pane');
      return p?.querySelector('input')?.value===v.voiceName &&
        p.querySelectorAll('textarea')[0]?.value===v.sampleText && p.querySelectorAll('textarea')[1]?.value===v.direction &&
        document.querySelector('input[placeholder="애셋 검색"]')?.value===v.preset &&
        ![...p.querySelectorAll('button')].some(b=>/크레딧|credit/i.test(b.innerText));
    },voice),'design_changed');
  };
  await checkDesign();
  await page.click(pane+' button[aria-label="미리보기 재생"]',{label:'Generate approved voice preview'});
  const generated=await capture(page,pane);
  await checkDesign();
  await page.click(pane+' button:has-text("새 음성 저장")',{label:'Save verified custom voice'});
  await page.waitForFunction(()=>!document.querySelector('flow-voice-preview-pane') ||
    !document.querySelector('flow-voice-preview-pane')?.innerText.includes('새 음성 저장'),null,{timeout:12000});
  if(await page.evaluate(()=>!!document.querySelector('flow-voice-preview-pane')))await page.keyboard.press('Escape');
  await page.waitForSelector(pane,{state:'hidden'});
  await library(page);
  return generated;
}

export async function flowVoice(page,job){
  const {voice,characterId}=job;
  const character=!!characterId;
  const inspect=voice.operation==='inspect', useLibrary=inspect && !!voice.voiceName;
  const attaching=voice.operation==='attach'||voice.operation==='create';
  requireProof(await page.evaluate(()=>!document.querySelector('[contenteditable=true]')?.innerText.trim() &&
    !document.querySelector('button.chip-container')),'existing_draft');
  let current;
  if(character && !useLibrary) {
    await openCharacter(page,job);
    current=await characterSample(page,job);
    await page.goto(origin+'/project/'+job.binding.project);
    await page.waitForSelector('button[aria-label="프롬프트 상자에 소재 추가"]');
    await scope(page,job);
    if(!current && !attaching)return {missing:true};
    if(attaching && current && current.flowAudioId!==voice.flowAudioId)
      requireProof(voice.confirmReplace,'replace_confirmation_required');
  }
  const name=voice.voiceName || current?.voiceName;
  requireProof(name,'name_required');
  await scope(page,job);
  await library(page);
  const generated=voice.operation==='create'?await create(page,job):null;
  const selected=await existing(page,name,generated?.flowAudioId || voice.flowAudioId || current?.flowAudioId);
  requireProof(!voice.audioSha256 || selected.audioSha256===voice.audioSha256,'sample_changed');
  requireProof(!generated || generated.audioSha256===selected.audioSha256,'save_changed');
  await scope(page,job);
  await page.keyboard.press('Escape');
  await page.waitForSelector(pane,{state:'hidden'});
  if(character && !useLibrary){
    await openCharacter(page,job);
    const before=await characterSample(page,job);
    requireProof(before?.flowAudioId===current?.flowAudioId,'link_changed');
    if(attaching && before?.flowAudioId!==selected.flowAudioId) {
      await page.click(before?'flow-character-voice-button button.voice-card-start-btn':'flow-character-voice-button button',
        {label:'Choose character voice'});
      const found=await existing(page,name,selected.flowAudioId);
      requireProof(found.audioSha256===selected.audioSha256,'sample_changed');
      await scope(page,job,true);
      await page.click('loc=role:button[name="캐릭터에 추가"]',{label:'Attach verified voice'});
      await page.waitForSelector(pane,{state:'hidden'});
      await characterSample(page,job,selected.flowAudioId);
      await scope(page,job,true);
      await page.click('loc=role:button[name="완료"]',{label:'Save character voice'});
      await page.waitForSelector('button[aria-label="캐릭터"]');
      await openCharacter(page,job);
    }
    const saved=await characterSample(page,job,selected.flowAudioId);
    requireProof(saved?.audioSha256===selected.audioSha256 && saved?.voiceName===name,'link_changed');
    await page.goto(origin+'/project/'+job.binding.project);
    await page.waitForSelector('button[aria-label="캐릭터"]');
  }
  await scope(page,job);
  const {bytes,...metadata}=selected;
  writeFileSync(job.file,bytes,{mode:0o600,flag:'wx'});
  return {...metadata,characterId:useLibrary?null:characterId};
}

export async function verifyVoiceLinks(job,newPage){
  const speakers=(job.voiceLinks||[]).filter(v=>!v.standalone || v.linkedActor);
  if(!speakers.length)return;
  requireProof(newPage,'verification_unavailable');
  const page=await newPage();
  try {
    for(const v of speakers){
      const actor=v.linkedActor ?? job.characters.find(c=>c.owner===v.owner && c.id===v.characterId);
      requireProof(actor && actor.owner===v.owner && actor.id===v.characterId,'character_changed');
      const target={...job,characterId:actor.id,characterName:actor.name};
      await openCharacter(page,target);
      const sample=await characterSample(page,target,v.id);
      requireProof(sample?.audioSha256===v.sha256 && sample?.voiceName===v.name,'link_changed');
    }
  } finally { await page.close(); }
}

export async function insertVoices(page,job,suffix) {
  for(const v of (job.voiceLinks||[]).filter(v=>v.standalone)){
    const prefix=v.name+' (voice of '+v.owner+')';
    requireProof(suffix.startsWith(prefix+' '),'prompt_changed');
    await page.keyboard.insertText('@');
    await page.waitForSelector(search);
    await page.click('css=[role="tab"]:has-text("음성")',{label:'Choose registered voice'});
    const selected=await existing(page,v.name,v.id);
    requireProof(selected.audioSha256===v.sha256,'sample_changed');
    await scope(page,job);
    await page.click('loc=role:button[name="프롬프트에 추가"]',{label:'Insert verified voice mention'});
    await page.waitForFunction(id=>[...document.querySelectorAll('[contenteditable=true] .mention-chip')].at(-1)?.dataset.audioId===id &&
      document.activeElement?.matches('[contenteditable=true]'),v.id,{timeout:6000});
    await page.keyboard.insertText('(voice of '+v.owner+') ');
    suffix=suffix.slice(prefix.length+1);
  }
  return suffix;
}

// A typed mention and its attached material are separate controls. The editor
// exposes the material UUID only in the player that appears on hover.
export async function materialIds(page,job,history=false) {
  const voices=(job.voiceLinks??[]).filter(v=>v.standalone);
  if(!voices.length)return [];
  const selector=(history?'[aria-label="기록"] ':'')+'flow-audio-ingredient-chip button.chip-container';
  const player='flow-audio-ingredient-preview';
  const away=history?'[aria-label="기록"] .prompt-text':'[contenteditable=true][role=textbox]';
  const ids=[];
  try {
    requireProof(await page.evaluate(s=>document.querySelectorAll(s).length,selector)===voices.length,'material_count');
    for(const [index,voice] of voices.entries()){
      await page.hover(away);
      await page.waitForSelector(player,{state:'hidden',timeout:3000});
      await page.hover(selector+' >> nth='+index);
      const sample=await capture(page,player,voice.id);
      requireProof(sample.audioSha256===voice.sha256,'sample_changed');
      ids.push(sample.flowAudioId);
    }
    await page.hover(away);
    return ids;
  } catch {throw new Error(history?'flow_result_voices':'flow_voice_attachment_changed');}
}
