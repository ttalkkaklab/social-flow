#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const carry = /^(jcut|dissolve|iris|blur|zoom|push:(l2r|r2l|u2d|d2u)|whip:(l2r|r2l|u2d|d2u))$/;
const {MOVING_JOIN_SECONDS} = require('../../storyboard/references/structure-contract.js');
function exitHandleSeconds(exit) {
  return carry.test(exit?.transition) ? exit.transitionSeconds ?? MOVING_JOIN_SECONDS[exit.transition.split(':')[0]] : 0;
}
function seconds(value, fallback, label, max=2) {
  const n = value === undefined ? fallback : value;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > max) throw new Error(label + ' must be seconds in 0..' + max);
  return n;
}
// The builder delays the separate voice track by this margin at the start of the card.
function narrationPre(edit, transition, sync) {
  return seconds(edit.pre, sync ? 0 : transition.startsWith('dip') ? .30 : 0, 'edit.pre');
}
function parseOptions(text) {
  const out = {};
  for (const part of (text || '').split(',').filter(Boolean)) {
    const eq = part.indexOf('=');
    if (eq < 1 || Object.hasOwn(out, part.slice(0,eq))) throw new Error('Invalid or duplicate card option: ' + part);
    out[part.slice(0,eq)] = part.slice(eq+1);
  }
  return out;
}
function wanGeneratedCard(board, scene, shot, snapshotVideo) {
  if (shot?.visual?.slide || shot?.visual?.reuse !== undefined ||
      ['recording','screencast'].includes(shot?.visual?.source) || shot?.visual?.picture === 'recording') return false;
  const renderMode = scene?.render?.mode ?? shot?.shot?.render?.mode ?? (shot?.visual?.video ? 'generated_video' : undefined);
  if (renderMode !== 'generated_video') return false;
  const production = Array.isArray(board) ? {} : (board?.PRODUCTION ?? {});
  try {
    const {resolveVideoChoice} = require('../../storyboard/references/production-mode.js');
    return resolveVideoChoice(production, shot, snapshotVideo)?.selection?.engine === 'wan';
  } catch {
    return (shot?.visual?.video?.engine ?? production?.videoModel?.engine ?? snapshotVideo?.engine) === 'wan';
  }
}
function compile(board, text, {videoWarningsApproved=false, final=false, snapshotVideo}={}){
  const scenes = Array.isArray(board) ? board : board.SCENES;
  const {sceneExitPlan, joinOwner} = require('../../storyboard/references/structure-contract.js');
  const exits = Array.isArray(board) ? undefined : sceneExitPlan(board);
  const rows = text.split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#')).map(l=>l.split('\t'));
  const shots = scenes.map((s,i)=>({s,i})).filter(({s})=>!['broll','outro'].includes(s.type));
  const authored = board.STRUCTURE?.scenes?.some(scene => scene?.exitTransition);
  if (final && authored) {
    const declared = [...exits.exits.keys()];
    const playback = shots.map(({s}) => s.scene).filter((no,k) => !k || no !== shots[k-1].s.scene);
    if (declared.length !== playback.length || declared.some((no,k) => no !== playback[k]))
      throw new Error('Scene exits need shots in declared scene order. Expected ' + declared.join(', ') + ', found ' + playback.join(', '));
  }
  const insertions = new Set(scenes.filter(s => s.type === 'broll').map(s => s.after));
  if (rows.length !== shots.length || rows.some((r,k)=>r[0]!==String(shots[k].i))) throw new Error('Edit plan card order differs from SCENES');
  const wanCards = shots.map(({s}) => wanGeneratedCard(board, board.STRUCTURE?.scenes?.find(row => row.no === s.scene), s, snapshotVideo));
  const plan = shots.map(({s,i},k)=>{
    const opts = parseOptions(rows[k][4]);
    const scene = board.STRUCTURE?.scenes?.find(row => row.no === s.scene);
    const owner = joinOwner(scene, shots[k - 1]?.s, s, board);
    const entry = owner === 'part' && scene.parts.find(part => part.from === s.id)?.entryTransition;
    const exit = exits?.incoming.get(i) ?? (entry || undefined);
    let edit = s.edit === undefined ? {} : s.edit;
    if (!edit || typeof edit !== 'object' || Array.isArray(edit)) throw new Error('shot '+(i+1)+': edit must be an object');
    for (const key of Object.keys(edit)) if (!['in','out','pre','post','transitionSeconds','reason','continuity'].includes(key)) throw new Error('Unknown edit field: '+key);
    if (exit) edit = {...edit, reason:exit.reason, continuity:exit.continuity ?? edit.continuity, transitionSeconds:exit.transitionSeconds};
    // A card trim of a generated take already contains its model-directed cut.
    const plainJoin = ['opening','model','part'].includes(owner);
    if (plainJoin && !exit) edit = {...edit, transitionSeconds:undefined, reason:undefined, continuity:undefined};
    const t = exit?.transition ?? (plainJoin || owner === 'editor' ? 'cut' : s.transition) ?? 'cut';
    if (!(carry.test(t) || ['cut','dip','dip:white'].includes(t))) throw new Error('shot '+(i+1)+': unknown transition "'+t+'"; choose a transition in scenes.js');
    if (k===0 && carry.test(t)) throw new Error('First shot cannot carry a previous picture');
    const cardZoom = (rows[k][3] || '').trim();
    if (wanCards[k]) {
      const postZoomOpt = ['span','focus','pan','drift'].find(opt => opts[opt] !== undefined);
      if (cardZoom !== 'none' || postZoomOpt)
        throw new Error(`post_zoom_forbidden: shot ${i+1} (${s.id || 'wan'}) uses HappyWan generated video; post-production zoom/pan (${postZoomOpt ? postZoomOpt+'='+opts[postZoomOpt] : 'zoom='+cardZoom}) is forbidden — set zoom=none and direct framing or camera movement in the shot`);
    }
    if (t === 'zoom' && (wanCards[k] || (k > 0 && wanCards[k - 1])))
      throw new Error(`post_zoom_forbidden: shot ${i+1} (${s.id || 'wan'}) cannot use a post-production zoom transition on a HappyWan generated cut`);
    const enter = t==='dip'?'black':t==='dip:white'?'white':t;
    const join = seconds(edit.transitionSeconds, exitHandleSeconds({transition:t}), 'transitionSeconds', .8);
    if (carry.test(t) && join<.08) throw new Error('A moving transition needs at least 0.08 seconds');
    if (!carry.test(t) && edit.transitionSeconds!==undefined) throw new Error('transitionSeconds applies only to moving transitions');
    const start = seconds(edit.in,0,'edit.in',3600);
    const pre = narrationPre(edit, t, opts.sync==='1');
    const post = seconds(edit.post,.12,'edit.post');
    if (carry.test(t) && pre!==0) throw new Error('A split edit must start the next voice at the card boundary (pre=0)');
    if (start && s.visual?.slide) throw new Error('Slide reveal timing cannot use edit.in; author the source animation timing');
    // An embedded soundtrack or a verified slice of the original conditioning WAV
    // follows the same source interval as its footage.
    const binding = s.visual?.video?.speechBinding;
    const ownVoice = s.sound?.audioSource==='video' || (opts.sync==='1' && binding?.mode==='audio_conditioned' && Boolean(binding.conditioningAudioSha256));
    const clip = s.visual?.video?.clip || s.visual?.clip || s.visual?.renderedFile;
    const separateVoice = !ownVoice && opts.sync!=='1' && !s.visual?.slide && !s.visual?.reuse && !s.visual?.video?.groupPlan &&
      typeof clip==='string' && /\.(mp4|mov|m4v|webm)$/i.test(clip);
    if (edit.out!==undefined && (!(ownVoice || separateVoice) || typeof edit.out!=='number' || !Number.isFinite(edit.out) || edit.out<=start))
      throw new Error('shot '+(i+1)+': edit.out needs a source clip and must be later than edit.in');
    if (opts.sync==='1' && ((start && !ownVoice) || pre || edit.post>0 || (carry.test(t) && s.sound?.audioSource!=='video'))) throw new Error('Sync footage requires cut, in=0 and no audio margins');
    return {card:i, transition:t, enter, join, handle:0, in:start, ...(separateVoice && edit.out!==undefined ? {out:edit.out} : {}), pre:opts.sync==='1'?0:pre, post:opts.sync==='1'?0:post, exit:'cut', opts,
      reason:edit.reason||'', continuity:edit.continuity||''};
  });
  const insertExits = {};
  function fadeAfter(card, color) {
    if (insertions.has(card.card)) insertExits[card.card] = color;
    else card.exit = color;
  }
  plan.forEach((p,k)=>{
    if (!k) return;
    const prev=plan[k-1];
    if (carry.test(p.transition)) {
      if (insertions.has(prev.card)) throw new Error('A moving carry cannot bridge an inserted recording; choose cut or dip');
      if (prev.opts.sync==='1' && !(shots[k-1].s.sound?.audioSource==='video' && Number.isFinite(shots[k-1].s.edit?.out)))
        throw new Error('Moving carry after sync footage needs a native soundtrack with edit.out after the line and enough remaining picture for the handle; otherwise use cut or dip');
      prev.handle=p.join;
    }
    if (p.enter==='black'||p.enter==='white') fadeAfter(prev,p.enter);
  });
  const last = plan.at(-1);
  if (last && exits?.finalNo !== undefined && scenes[last.card].scene === exits.finalNo) {
    const closing = exits.ending.transition;
    if (closing === 'dip' || closing === 'dip:white') fadeAfter(last, closing === 'dip' ? 'black' : 'white');
    else if (final && !['cut','end'].includes(closing)) throw new Error('Final scene ' + exits.finalNo + ' needs end, cut, dip or dip:white');
  }
  plan.forEach((p,k)=>{
    if (!videoWarningsApproved && shots[k].s.visual?.reuse !== undefined && (p.in !== 0 || p.handle !== 0))
      throw new Error('Reused clips cannot use edit.in or outgoing live handles; supply the complete trimmed file and use cut or dip after it');
  });
  const resolved=plan.map((p,k)=>{
    if (p.opts.out!==undefined && p.out===undefined) throw new Error('cards.tsv out contradicts scenes.js');
    const expected={enter:p.enter,exit:p.exit,join:p.join,handle:p.handle,in:p.in,...(p.out===undefined?{}:{out:p.out}),pre:p.pre,post:p.post};
    for (const [key,value] of Object.entries(expected)) {
      let actual=p.opts[key];
      if (['enter','exit'].includes(key)) actual=actual==='0'?'cut':actual==='1'?'black':actual;
      if (actual!==undefined && (typeof value==='number' ? actual.trim()==='' || Number(actual)!==value : String(actual)!==String(value))) throw new Error('shot '+(p.card+1)+': cards.tsv '+key+' contradicts scenes.js; update the source edit plan');
    }
    return [...rows[k].slice(0,4),Object.entries({...p.opts,...expected}).map(([key,value])=>key+'='+value).join(',')].join('\t');
  }).join('\n')+'\n';
  return {cards:resolved, insertExits, ending:exits?.ending.transition ?? 'end', endingSource:exits?.sources.get(exits.finalNo) ?? 'inferred', plan:plan.map(({opts,...p})=>p)};
}
// JOINED: the join list decided which take each shot plays, where it starts and stops, and how it is joined. Read it over the board in memory;
// scenes.js is not written. Only the way out of the last scene stays the board's: it leads to the outro.
function joined(win) {
  if (!process.env.JOINED_ROWS) return win;
  const {rows, fps, storyboard} = JSON.parse(fs.readFileSync(process.env.JOINED_ROWS,'utf8'));
  const same = (a, b) => fs.existsSync(a) && fs.realpathSync(a) === fs.realpathSync(b);
  const {finalNo} = require('../../storyboard/references/structure-contract.js').sceneExitPlan(win);
  for (const r of rows) {
    const s = win.SCENES[r.card];
    Object.assign(s, {duration:r.frames/fps, transition:'cut', edit:s.sound?.audioSource==='video' ? {in:r.in/fps, out:r.out/fps} : {}});
    // What the card says about its clip, a speech binding for one, is true of that file only.
    if (s.visual?.video && !same(path.resolve(storyboard,s.visual.video.clip ?? ''), r.file)) s.visual = {...s.visual, video:{clip:path.relative(storyboard,r.file)}};
  }
  for (const scene of win.STRUCTURE?.scenes ?? []) {
    if (scene.exitTransition && scene.no !== finalNo) scene.exitTransition = {transition:'cut'};
    for (const part of scene.parts ?? []) delete part.entryTransition;
  }
  return win;
}
function write(work, scenes, options) {
  const source=fs.readFileSync(path.join(work,'cards.tsv'),'utf8');
  const result=compile(scenes,source,{...options,final:true});
  fs.writeFileSync(path.join(work,'cards.resolved.tsv'),result.cards);
  fs.writeFileSync(path.join(work,'edit-plan.json'),JSON.stringify({version:1, cardsSha256:createHash('sha256').update(result.cards).digest('hex'), ending:result.ending, endingSource:result.endingSource, insertExits:result.insertExits, shots:result.plan},null,2)+'\n');
  return result;
}
function preview(board, options) {
  const scenes = Array.isArray(board) ? board : board.SCENES;
  const cards=scenes.flatMap((s,i)=>['broll','outro'].includes(s.type)?[]:[`${i}\tvoice.wav\t0\tnone\t${s.visual?.sync===true || s.sound?.audioSource==='video'?'sync=1':''}`]).join('\n');
  return compile(board,cards,options).plan;
}
module.exports={joined,compile,write,carry,preview,parseOptions,narrationPre,exitHandleSeconds};
if(require.main===module){try{
  const board=path.resolve(process.argv[2]||'storyboard');
  const win=require('../../autoproduce/references/cost-preview.js').readScenes(path.join(board,'scenes.js'));
  console.log(JSON.stringify(preview(win),null,2));
}catch(e){console.error('edit plan: '+e.message);process.exitCode=1;}}
