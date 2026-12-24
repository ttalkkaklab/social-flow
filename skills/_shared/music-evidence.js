'use strict';

// Evidence is local to the storyboard. It records an editor's audition, never
// a provider request or a claim that a machine listened to the performance.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {intentTrace, selectedRecording, evidenceBrief} = require('./music-spotting.js');
const digest = data => createHash('sha256').update(data).digest('hex');
const stable = value => Array.isArray(value) ? value.map(stable) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k,stable(value[k])])) : value;
const hash = value => digest(JSON.stringify(stable(value)));

function channelDirection(directory) {
  let root = directory;
  while (!fs.existsSync(path.join(root,'.social-flow/models.json')) && root !== path.dirname(root)) root = path.dirname(root);
  try { return require('./project-settings.js').manageProject({action:'status',workspace:root}).config?.production?.musicDirection ?? []; }
  catch { return []; }
}
// film: the cut the caller is scoring (filmClock().film). An audition heard with another cut is marked film:'changed'.
function passageEvidence(board, directory, direction = channelDirection(directory), film) {
  const trace = intentTrace(board), files = {}, music = board.MUSIC ?? {};
  const spans = new Map((music.$timeline ?? []).map(s => [s.id,s]));
  const shots = new Map((board.SCENES ?? []).map(s => [s.id,s]));
  function media(name) {
    if (!name || typeof name !== 'string') return;
    const file = path.resolve(name.startsWith('.work/') ? path.dirname(directory) : directory,name);
    if (!(file in files)) {
      try { files[file] = digest(fs.readFileSync(file)); } catch { files[file] = null; }
    }
    return files[file];
  }
  const state = path.resolve(directory,'../.work/video-routing/state.json');
  let pins = [];
  if (trace.passages.length) {
    files[state] = null;
    if (fs.existsSync(state)) {
      const bytes = fs.readFileSync(state);
      files[state] = digest(bytes);
      pins = Object.values(JSON.parse(bytes).selectedTakes ?? {});
    }
  }
  for (const passage of trace.passages) {
    const cue = music[passage.cue], span = spans.get(passage.id);
    const cards = passage.rows.map(row => shots.get(row.shotId));
    const selected = pins.filter(pin=>cards.some(s=>pin.shotIds?.includes(s.id) || (!pin.shotIds?.length && pin.sceneNo === s.scene)));
    const sources = cards.map(s => {
      const v = s.visual ?? {};
      return [v.video?.clip,v.reuse?.clip,v.clip,v.renderedFile,v.bg,v.frames?.start,
        ...(v.video?.groupPlan?.groups ?? []).map(g => g.clip),...(s.narration ?? []).map(l => l.audio?.path)]
        .filter(Boolean).map(name => [name,media(name)]);
    });
    sources.push(selected.filter(pin=>pin.clip).map(pin=>[pin.clip,media(pin.clip)]));
    const intent = hash([direction,passage.rows.map(r=>[r.shotId,r.feel,r.info,r.dialogue,r.locationSound,r.effects]),
      span.perspective,span.audienceChange,span.trigger,span.reason]);
    const realization = hash([cards.map(s => [s.duration,s.edit,s.visual,s.narration,s.sound,s.productionPlan]),selected,sources,span.start,span.end]);
    const edit = hash([span,cue,music.$mix,evidenceBrief(board,passage.cue)?.prompt]);
    passage.basis = {intent,realization,edit};
    passage.evidenceId = hash([1,passage.id,passage.basis]);
    passage.missingMedia = sources.some(group => group.some(([,value]) => !value));
    if (cue?.recording) {
      passage.selection = 'unverified';
      const file = evidenceFile(directory,passage.evidenceId);
      if (fs.existsSync(file)) {
        try {
          const saved = JSON.parse(fs.readFileSync(file,'utf8'));
          if (saved.evidenceId === passage.evidenceId && saved.spanId === span.id &&
              saved.observedOffset === passage.sourceStartSeconds && saved.sha256 === cue.recording.sha256 &&
              saved.songId === cue.recording.songId && saved.cue === span.cue && saved.durationSeconds > 0 &&
              saved.heard && !passage.missingMedia) {
            passage.selection = 'auditioned';
            passage.audition = saved;
            passage.timing = 'provisional';
            // Heard with another cut than the one being scored. The build still holds the audition to its clock, so a
            // changed length stops it; reuse and the report ask for a new listen.
            if (film && saved.film && saved.film !== film) passage.film = 'changed';
            const work = path.resolve(directory,'../.work');
            const resolved = path.join(work,'work/music-timeline-resolved.json');
            if (passage.film !== 'changed' && fs.existsSync(resolved)) {
              const proof = JSON.parse(fs.readFileSync(resolved,'utf8'));
              const item = proof.spans.find(s=>s.id===span.id);
              if (item?.auditionId === passage.evidenceId && Array.isArray(saved.clock) &&
                  Array.isArray(item.auditionClock) && hash(item.auditionClock) === hash(saved.clock) &&
                  proof.planSha256 === digest(fs.readFileSync(path.join(work,'music-timeline.json'))) &&
                  proof.renderedClockSha256 === digest(fs.readFileSync(path.join(work,'work/edit-timeline.tsv'))))
                passage.timing = 'rendered';
            }
          }
        } catch { passage.selection = 'unverified'; }
      }
    }
  }
  return {trace,files};
}
// The clock of the joined film somebody names by its receipt. The join tool refuses a receipt of another
// episode, an edited list and a take that changed since, and renders nothing.
function filmClock(directory, receipt) {
  const episode = path.dirname(directory), file = path.resolve(episode, receipt);
  const run = spawnSync(process.execPath, [path.join(__dirname,'../join-cut-videos/references/join-takes.mjs'),'clock',file,directory], {encoding:'utf8',maxBuffer:1<<26});
  if (run.status !== 0) throw new Error('music_film: '+((run.stderr || run.error?.message || 'the join tool did not run').trim()));
  const {fps,frames,film,shots} = JSON.parse(run.stdout.trim().split('\n').pop());
  // Whole milliseconds, rounded down: a length copied into an anchor then never passes the frame it stands for.
  const seconds = n => Math.floor(n/fps*1000+1e-6)/1000;
  // exactSeconds is for sums and limits; the rounded ones are what an anchor and an audition clock take.
  return {receipt:path.relative(episode,file), film, seconds:seconds(frames),
    shots:new Map(shots.map(s => [s.shotId,{durationSeconds:seconds(s.frames),ownSeconds:seconds(s.own),exactSeconds:s.frames/fps}]))};
}
function evidenceFile(directory,id) {
  return path.join(directory,'.music-history',id+'.json');
}

function selections(board,directory,direction,required,observations,metadata) {
  const {trace,files} = passageEvidence(board,directory,direction);
  const pending = [];
  const used = new Set();
  for (const name of required) {
    const cue = board.MUSIC[name];
    const file = selectedRecording(cue,directory);
    const audio = metadata(file);
    if (audio.sha256 !== cue.recording.sha256) throw new Error('music_selection_changed');
    files[file] = audio.sha256;
    const uses = trace.passages.filter(p=>p.cue === name);
    if (!uses.length) throw new Error('music_selection: spot the recording before attaching it');
    const seen = new Set();
    for (const p of uses) {
      const observed = observations.find(item=>item.spanId === p.id);
      const take = observed ?? p.audition;
      if (!take || p.missingMedia || take.observedOffset !== p.sourceStartSeconds ||
          take.sha256 !== audio.sha256 || take.songId !== cue.recording.songId)
        throw new Error('music_selection: audition the current excerpt for '+p.id+' including offset zero');
      if (used.has(p.id)) throw new Error('duplicate music selection');
      used.add(p.id);
      const offset = take.observedOffset;
      if (take.use === 'variation' && seen.has(offset)) throw new Error('variation needs different bars: '+p.id);
      if (take.use === 'replay' && !seen.has(offset)) throw new Error('replay needs an earlier matching excerpt: '+p.id);
      seen.add(offset);
      const duration = p.rows.reduce((sum,row,i) => {
        const timing = take.clock[i];
        if (timing?.shotId !== row.shotId) throw new Error('music_selection: missing shot clock '+row.shotId);
        const end = row.to === 'end' ? timing.durationSeconds : row.to;
        if (row.from >= end || end > timing.durationSeconds) throw new Error('music_selection: invalid anchors '+p.id);
        return sum + end - row.from;
      },0);
      if (take.clock.length !== p.rows.length || duration <= 0 || offset + duration > audio.durationSeconds + 0.001)
        throw new Error('music_selection: recording or clock does not cover '+p.id);
      const span = board.MUSIC.$timeline.find(s=>s.id===p.id);
      if ((span.fadeInSeconds ?? 0)+(span.fadeOutSeconds ?? 0)>duration+1e-9 ||
          (span.gain ?? []).some(g=>g.atSeconds>duration+1e-9)) throw new Error('music_selection: invalid fades or gain '+p.id);
      if (observed) pending.push({file:evidenceFile(directory,p.evidenceId),data:{
        ...observed,version:1,cue:name,evidenceId:p.evidenceId,basis:p.basis,durationSeconds:duration,
      }});
    }
  }
  if (observations.some(item=>!used.has(item.spanId)) || new Set(observations.map(s=>s.spanId)).size !== observations.length)
    throw new Error('music_selection: unknown or duplicate audition');
  return {files,pending};
}
module.exports = {passageEvidence,selections,filmClock};
