'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');

// Several parts can verify the same large source while listing the episode's history.
const digests = new Map();
function fileDigest(file) {
  const identity = stat => [stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join('/');
  const key = identity(fs.statSync(file,{bigint:true}));
  if (digests.has(key)) return digests.get(key);
  const value = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  if (key !== identity(fs.statSync(file,{bigint:true}))) throw new Error('Media changed while reading: '+file);
  if (digests.size >= 2048) digests.delete(digests.keys().next().value);
  digests.set(key,value);
  return value;
}

// An approved edit may combine generations with different score instructions.
function editedMusic(sources, candidates) {
  const settings = sources.map(source => {
    const take = candidates.find(c => c.mediaSha256 === source.sha256 && c.providerId === source.generationId);
    if (typeof take?.h3BackgroundMusic === 'boolean') return take.h3BackgroundMusic;
    // Read explicit producer directives only. Dialogue or source music is not a score receipt.
    const lines = (source.submittedPrompt ?? '').split(/(?<=[.!?])\s+|\n/).map(s=>s.trim());
    const dry = lines.some(line=>/^No background music[.!]?$/i.test(line));
    const scored = lines.some(line=>/^(?:Include|Use|Add|Play) (?:an? )?(?:[\w-]+ ){0,6}background (?:music|score)\b/i.test(line));
    if (scored) return true;
    return dry ? false : null;
  });
  return settings.includes(true) ? true : settings.length && settings.every(value => value === false) ? false : null;
}

// Whole-scene assemblers consume this array once, in board order. Card-based
// assembly can use observed non-overlapping intervals from the same bound file.
function selectedSceneTakes(board, shots, {strict=true}={}) {
  const episode=fs.realpathSync(path.dirname(path.resolve(board)));
  const file=path.join(episode,'.work/video-routing/state.json');
  const {selectedTakes={},shotGroups,jobs={}}=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
  const results=[];
  const report=fs.existsSync(path.join(board,'scenes.js')) ? require('../../storyboard/references/video-production.js').read(board) : undefined;
  // One take is pinned per generation unit (scene-parts.js sceneUnits): a part of a scene generated in parts, or a shot of a shot-video board.
  const {sceneUnits,takeKey}=require('../../storyboard/references/scene-parts.js');
  let win;
  const unitsOf=no=>{
    if(win===undefined) {
      const scenes=path.join(path.resolve(board),'scenes.js');
      win=fs.existsSync(scenes)?require('../../_shared/scenes-vm.js').evaluateWindowScript(fs.readFileSync(scenes,'utf8')):null;
    }
    const all=shots.filter(s=>s.scene===no);
    try { return sceneUnits(win,win?.STRUCTURE?.scenes?.find(scene=>scene.no===no),all,shotGroups?.[no]); } catch { return null; }
  };
  for (const [key,pin] of Object.entries(selectedTakes)) {
    const units=unitsOf(pin.sceneNo);
    const ids=units?.length ? units.find(unit=>unit.key===pin.part)?.shotIds ?? [] : pin.part || !units ? [] : shots.filter(s=>s.scene===pin.sceneNo).map(s=>s.id);
    if(takeKey(pin.sceneNo,pin.part)!==key || !ids.length || JSON.stringify(ids)!==JSON.stringify(pin.shotIds)) {
      // A saved plan can prove this pin was for an earlier cut. It has no claim on the new shot group.
      const historical=report?.candidates.some(c=>c.historicalScene && c.planId===pin.planId && c.requestId===pin.requestId &&
        JSON.stringify(c.shotIds)===JSON.stringify(pin.shotIds));
      if(historical && (!strict || !report.selectedPartVideos[key] || report.selectedPartVideos[key].status==='selected'))continue;
      throw new Error('scene_take_stale: scene membership changed for '+key);
    }
    if(jobs[pin.requestId]?.tool==='google_flow_video' || pin.clip?.startsWith('videos/google-flow/')) {
      const verified=report?.selectedPartVideos[key];
      if(verified?.status!=='selected' || verified.planId!==pin.planId || verified.sha256!==pin.sha256)
        throw new Error('scene_take_stale: Flow receipt, board or input changed for '+key);
    }
    const source=fs.realpathSync(path.resolve(board,pin.clip));
    if(!source.startsWith(episode+path.sep) || fileDigest(source)!==pin.sha256)
      throw new Error('scene_take_stale: selected file changed in scene '+key);
    const pair=shotGroups?.[pin.sceneNo]?.groups.find(g=>g.key===pin.part);
    const pairFrames=pin.pairFrames ?? pair?.frames;
    if(pair && (!Number.isInteger(pin.cutFrame) || !(pin.cutFrame>0 && pin.cutFrame<pairFrames)))
      throw new Error('group_spans: select the observed cut in '+key);
    results.push({...pin,source,...(pair?{pairFrames}:{})});
  }
  // Clearing a selection can leave the same clip on both cards. Never assemble it twice.
  if(strict) for(const [no,record] of Object.entries(shotGroups ?? {})) {
    for(const pair of record.groups) {
      const key=takeKey(Number(no),pair.key), pin=selectedTakes[key], row=report?.selectedPartVideos[key];
      if(!pin || row?.status!=='selected' || row.planId!==pin.planId)
        throw new Error('group_spans: select a verified take and its observed cut in '+key);
    }
  }
  if(report) {
    for(const [key,row] of Object.entries(report.selectedPartVideos)) {
      if(row.status!=='selected')continue;
      const [number,part]=key.split('-');
      const index=results.findIndex(pin=>takeKey(pin.sceneNo,pin.part)===key);
      const candidate=report.candidates.find(c=>c.planId===row.planId);
      const media=row.delivery || row;
      const entry={...(index<0?{}:results[index]),sceneNo:Number(number),...(part?{part}:{}),shotIds:row.shotIds,
        clip:media.clip,source:fs.realpathSync(path.resolve(board,media.clip)),sha256:media.sha256,selection:row.selection,
        requestId:candidate?.requestId || row.sources[0]?.requestId || row.sources[0]?.generationId,
        ...(candidate?.selection?.engine==='google-flow'?{flow:true}:{}),
        ...(row.planId?{planId:row.planId}:{}),...(row.delivery?{delivery:row.delivery}:{}),
        ...(candidate?{nativeSpeechShotIds:candidate.nativeSpeechShotIds,h3BackgroundMusic:candidate.h3BackgroundMusic}:{})};
      if(row.selection==='edit') entry.h3BackgroundMusic = editedMusic(row.sources, report.candidates);
      if(index<0)results.push(entry);
      else results[index]=entry;
    }
  }
  results.sort((a,b)=>shots.findIndex(s=>s.id===a.shotIds[0])-shots.findIndex(s=>s.id===b.shotIds[0]));
  if(strict) require('../../storyboard/references/action-policy.js').assembly(episode,results);
  return results;
}

// A finish must descend from the pinned take, including the level-1 hop to 4K.
function finishedTakeReceipt(original, candidate) {
  function read(file, parent) {
    const receiptFile = file + '.astra-genai.json';
    if (!fs.existsSync(file) || !fs.existsSync(receiptFile)) return;
    let receipt = JSON.parse(fs.readFileSync(receiptFile,'utf8'));
    if (receipt.model !== 'minimax-h3' || receipt.baseUrl !== 'https://genai.astravision.co.kr' ||
        typeof receipt.videoPath !== 'string' || !fs.existsSync(receipt.videoPath) ||
        fs.realpathSync.native(receipt.videoPath) !== fs.realpathSync.native(file) || !receipt.jobId) return;
    if (receipt.status !== 'completed') {
      const recoveryFile = file + '.worker-recovery.json';
      if (!parent || receipt.h3Stage !== 2 || receipt.operation !== 'h3-upscale' || !fs.existsSync(recoveryFile)) return;
      const recovered = JSON.parse(fs.readFileSync(recoveryFile,'utf8')), worker = recovered.workerResult;
      if (recovered.status !== 'completed' || recovered.gatewayStatus !== 'failed' ||
          !recovered.gatewayReceipt || !fs.existsSync(recovered.gatewayReceipt) ||
          fs.realpathSync.native(recovered.gatewayReceipt) !== fs.realpathSync.native(receiptFile) ||
          !['jobId','sourceJobId','baseUrl','fingerprint','operation','h3Stage','model','videoPath'].every(k => recovered[k] === receipt[k]) ||
          worker?.workerStatus !== 'succeeded' || worker.workflow !== 'upscale_4k' ||
          !worker.upstreamId || !worker.parentUpstreamId || worker.parentSha256 !== parent.sha256 ||
          !receipt.expected?.frames || worker.frames !== receipt.expected.frames || worker.sha256 !== recovered.sha256) return;
      receipt = {...receipt, status:'completed', sha256:recovered.sha256};
    }
    if (fileDigest(file) === receipt.sha256) return receipt;
  }
  let parent = read(original), file = original;
  if (!parent || ![0,1].includes(parent.h3Stage)) return;
  while (parent.h3Stage < 2) {
    const level = parent.h3Stage + 1;
    file = file.replace(/\.mp4$/i,'') + '.level' + level + '.mp4';
    const child = read(file,parent);
    if (!child || child.operation !== 'h3-upscale' || child.h3Stage !== level || child.sourceJobId !== parent.jobId) return;
    if (fs.existsSync(candidate) && fs.realpathSync.native(file) === fs.realpathSync.native(candidate)) return child;
    parent = child;
  }
}

function isFinishedTake(original, candidate) {
  return Boolean(finishedTakeReceipt(original, candidate));
}

// H3, Gemini Omni and Google Flow takes carry their own speech. Match the actual board clip and
// ordered lines before allowing its soundtrack to replace an external recording.
function selectedNativeSpeech(board, win) {
  const verified=new Map(), shots=win.SCENES ?? [];
  if(!shots.some(shot=>shot.sound?.audioSource==='video') ||
     !fs.existsSync(path.join(board,'../.work/video-routing')))return verified;
  const report=require('../../storyboard/references/video-production.js').read(board,win,{verifyInputs:false});
  const {orderedSpeech}=require('../../storyboard/references/scene-direction.js');
  const {speechRevision}=require('../../_shared/speech-contract.js');
  for(const row of Object.values(report.selectedPartVideos)) {
    if(row.status!=='selected' || !row.planId)continue;
    const candidate=report.candidates.find(item=>item.planId===row.planId);
    if(!candidate?.nativeSceneDialogue)continue;
    const original=fs.realpathSync(path.resolve(board,row.clip));
    for(const id of row.shotIds) {
      const shot=shots.find(item=>item.id===id);
      if(shot?.sound?.audioSource!=='video')continue;
      const turns=candidate.nativeSceneDialogue.filter(turn=>turn.shotId===id);
      if(!turns.length)continue;
      const lines=orderedSpeech(shot).filter(line=>line.tts?.trim());
      // An older mixed take only spoke its physical lines. It still needs the
      // existing external speech path for any narration on the same card.
      if(!turns.some(turn=>turn.speechRevision) && lines.some(line=>line.delivery==='voiceover') && turns.every(turn=>turn.delivery!=='voiceover'))continue;
      if(turns.length!==lines.length || turns.some((turn,index)=>{
        const line=lines[index];
        return turn.lineId && turn.lineId!==line.id || turn.speaker!==line.speaker || turn.text!==line.tts ||
          turn.delivery && turn.delivery!==line.delivery || turn.voiceoverKind!==line.voiceoverKind ||
          turn.speechRevision && turn.speechRevision!==speechRevision(line);
      }))throw new Error('scene_take_soundtrack: selected dialogue differs from the current script on '+id);
      // A Flow selection lives in the take ledger. Verify the file chosen
      // there without rewriting the board that the request signed.
      if(candidate.selection?.engine==='google-flow') {
        if(!row.sha256 || row.sha256!==fileDigest(original) || candidate.mediaSha256!==row.sha256)
          throw new Error('scene_take_soundtrack: Flow source changed on '+id);
        verified.set(id,{source:original,sha256:row.sha256});
        continue;
      }
      const clip=shot.visual?.video?.clip || shot.visual?.renderedFile || shot.visual?.clip;
      if(!clip)throw new Error('scene_take_soundtrack: attach the selected scene clip to '+id);
      const source=fs.realpathSync(path.resolve(board,clip));
      if(source!==original && !(row.delivery && fs.realpathSync(path.resolve(board,row.delivery.clip))===source) && !isFinishedTake(original,source))
        throw new Error('scene_take_soundtrack: attached clip differs from the selected take on '+id);
      verified.set(id,{source,sha256:fileDigest(source)});
    }
  }
  return verified;
}

async function deliverySources(board, shots, level) {
  // The CLI loads this CJS file from skills/. Inside the ESM server bundle,
  // require is anchored at server/dist, alongside the separately shipped runtime.
  const runtime = typeof __dirname === 'string' ? '../../../server/dist/astra-shot-runtime.bundle.js' : './astra-shot-runtime.bundle.js';
  const {h3UploadPath}=await import(require('node:url').pathToFileURL(require.resolve(runtime)).href);
  const selected=selectedSceneTakes(board,shots);
  const pins=new Map(selected.flatMap(t=>t.shotIds.map(id=>[id,t])));
  const files=new Map();
  for(const shot of shots) {
    const clip=shot.visual?.reuse?.clip || shot.visual?.video?.clip || shot.visual?.renderedFile || shot.visual?.clip;
    const pin=pins.get(shot.id);
    const source=pin?.source || (typeof clip==='string' && require('./check-production.js').assetPath(board,clip));
    if(pin?.delivery?.level >= level) { files.set(source,source); continue; }
    if(pin?.delivery && !fs.existsSync(source+'.astra-genai.json')) {
      if(pin.delivery.level && pin.delivery.level<level)throw new Error('Rebuild the selected edit at delivery level '+level);
      files.set(source,source);continue;
    }
    if(!source || !fs.existsSync(source+'.astra-genai.json')) continue;
    if(!files.has(source)) files.set(source,await h3UploadPath(source,level));
  }
  return [...files].map(([selected,delivery])=>({selected,delivery,clip:path.relative(board,delivery)}));
}

module.exports={editedMusic,fileDigest,selectedSceneTakes,selectedNativeSpeech,finishedTakeReceipt,isFinishedTake,deliverySources};
if(require.main===module) {
  (async()=>{
    const board=path.resolve(process.argv[2]);
    const win=require('../../_shared/scenes-vm.js').evaluateWindowScript(fs.readFileSync(path.join(board,'scenes.js'),'utf8'));
    if(process.argv[3]==='--for-upscale') {
      const report=require('../../storyboard/references/video-production.js').read(board,win,{verifyInputs:false});
      console.log(JSON.stringify({storyboardPath:board,parts:report.selectedPartVideos},null,2));
      return;
    }
    const level=Number(process.argv[4] || 2);
    if(![1,2].includes(level)) throw new Error('Expected H3 delivery level 1 or 2.');
    const result=process.argv[3]==='--for-upload' ? await deliverySources(board,win.SCENES,level) : selectedSceneTakes(board,win.SCENES,{strict:false});
    console.log(JSON.stringify(result,null,2));
  })().catch(error=>{console.error(error.message);process.exitCode=1;});
}
