'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const settings = require('./model-settings.js');
const { evaluateWindowScript } = require('./scenes-vm.js');
const { videoSlot, resolveVideoChoice } = require('../storyboard/references/production-mode.js');
const { videoLines, shotSpeakerFinding, shotBoundaryFinding } = require('../storyboard/references/structure-contract.js');
const { projectSceneCast, sceneSpeechRoute } = require('./scene-cast.js');
const { orderedSpeech } = require('../storyboard/references/scene-direction.js');
const { productionPerformance } = require('./scene-acting.js');
const { framePlan, imageReferences } = require('../storyboard/references/render-routing.js');
const localH3 = require('./local-h3.js');

// Read image and performance intent before choosing any provider parameter names.
function storyboardInputs(members, scene) {
  const images = members.flatMap(shot => shot.timeline?.images ?? []);
  const frames = members.map(framePlan);
  const temporal = images.some(p => ['start', 'keyframe', 'end'].includes(p.role));
  const reference = scene?.frames === undefined && frames.some(f => f.mode === 'reference') ||
    images.some(p => ['face', 'outfit', 'prop', 'location'].includes(p.role)) ||
    members.some(shot => imageReferences(shot).some(ref => ['video', 'both'].includes(ref.use)));
  return {
    frames: temporal || frames.some(f => f.mode !== 'reference' && (f.start || f.end)),
    opening: frames.some(f => f.start) || images.some(p => p.role === 'start'),
    reference, guide:members.some(card => card.referenceImage), audio: scene?.videoDirection?.audio,
    continuation: Boolean(scene?.videoDirection?.continuation || members.some(card => card.visual?.video?.continuation)),
    sourceVideo: Boolean(scene?.videoDirection?.sourceVideoPath || members.some(card => card.visual?.video?.sourceVideoPath)),
    motionRefs: Boolean(scene?.videoDirection?.motionReferencePaths?.length || members.some(card => card.visual?.video?.motionReferencePaths?.length)),
    spoken: members.some(shot => (shot.narration ?? []).some(line =>
      line.tts?.trim() && ['on_screen', 'off_screen'].includes(line.delivery))),
    anySpeech: members.some(shot => (shot.narration ?? []).some(line => line.tts?.trim())),
  };
}

// Review movies never enter a generation request. Include old board records
// and the digests of renamed copies, without reading an optional movie. A new
// render replaces its board record, so each reel folder keeps its own digests.
function previewGateHashes(episodeDir) {
  const hashes = [];
  const collect = ep => {
    try {
      const gate = JSON.parse(fs.readFileSync(path.join(ep, '.work/video-routing/preview-gate.json'), 'utf8'));
      if (gate?.preview?.sha256) hashes.push(gate.preview.sha256);
      if (Array.isArray(gate?.renderedSha256s)) hashes.push(...gate.renderedSha256s);
      if (gate?.reviews && typeof gate.reviews === 'object') {
        for (const rev of Object.values(gate.reviews)) {
          if (rev?.preview?.sha256) hashes.push(rev.preview.sha256);
        }
      }
    } catch { /* no shot preview gate */ }
  };
  let real;
  try { real = fs.realpathSync(episodeDir); } catch { real = path.resolve(episodeDir); }
  collect(real);
  // Production copies under <parent>/.work/<copy> inherit parent preview hashes so renamed copies cannot slip into generation.
  for (let dir = real; dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const root = path.dirname(dir);
    if (path.basename(dir) === '.work' && fs.existsSync(path.join(root, 'storyboard/scenes.js'))) collect(root);
  }
  try {
    const parentName = fs.readFileSync(path.join(real, '.work/review-parent'), 'utf8').trim();
    if (parentName && !/[\\/]/.test(parentName) && parentName !== '.' && parentName !== '..') {
      const sibling = path.resolve(real, '..', parentName);
      if (fs.existsSync(path.join(sibling, 'storyboard/scenes.js'))) collect(sibling);
    }
  } catch { /* no review-parent marker */ }
  return hashes;
}

function renderedReels(directory) {
  let folders = [];
  try { folders = fs.readdirSync(directory).filter(name => name.startsWith('animatic-')); } catch { /* no storyboard folder */ }
  const hashes = folders.flatMap(name => {
    try { const reel = JSON.parse(fs.readFileSync(path.join(directory,name,'animatic.json'),'utf8')); return [reel.sha256, ...(reel.captioned ?? []), ...(reel.parts ?? []).map(part => part.sha256), ...(reel.shots ?? []).map(shot => shot.clipSha256)]; }
    catch { return []; }
  });
  hashes.push(...previewGateHashes(path.resolve(directory, '..')));
  return hashes.filter(Boolean);
}
function reviewMovies(board = {}, directory = '.') {
  const records = [...(board.SCENES ?? []).flatMap(s => [s.visual?.video?.previz, s.visual?.stagingPreview]),
    ...Object.values(board.SB_DOC?.stagingAnimatics ?? {}).flatMap(reel=>[reel,reel?.captioned,...(Array.isArray(reel?.parts)?reel.parts:[])])].filter(p => typeof p?.clip === 'string');
  const files = new Set(records.map(p => path.resolve(directory,p.clip)));
  const hashes = new Set([...records.map(p => p.sha256).filter(Boolean), ...renderedReels(directory)]);
  return (file, sha256) => {
    if (sha256 && hashes.has(sha256)) return true;
    if (typeof file !== 'string') return false;
    const normalized = path.resolve(directory,file.split(/[?#]/)[0]).replaceAll('\\','/');
    const relative = path.relative(directory,normalized);
    return files.has(normalized) || /^previz\/.*\.(?:mov|mp4)$/i.test(relative) ||
      /\/\.work\/shot-preview\/.*\.(?:mov|mp4)$/i.test(normalized) ||
      /\/(?:locations\/s\d+-(?:stage-|[^/]+-previz-)[^/]+\/[^/]+|animatic-[^/]+\/(?:animatic(?:\.[^/]+)?|part-[^/]+)|previz\/previz)\.(?:mov|mp4)$/i.test(normalized) ||
      /^(?:previz|shot-preview(?:-[^/]+)?|animatic(?:\.[a-z]{2,3}(?:-[a-z0-9]{2,8})*|\.source)?)\.(?:mp4|mov)$/i.test(path.basename(normalized));
  };
}

// Blender staging stills and proxy frames stay local to composition work and never ride as opted-in production stills.
function reviewStills(board = {}, directory = '.') {
  const previews = (board.SCENES ?? []).flatMap(s => {
    const {stagingPreview: p, video, location} = s?.visual ?? {};
    const legacy = video?.previz;
    const frames = legacy?.locationBinding || location?.renderer === 'blender' ? location?.frames : undefined;
    return [p, p?.start, p?.middle, p?.end, ...Object.values(p?.waypoints ?? {}),
      {path:legacy?.firstFrame, sha256:legacy?.locationBinding?.frameSha256}, frames?.start, frames?.end];
  }).filter(Boolean);
  const files = new Set(previews.filter(p => typeof p.path === 'string').map(p => path.resolve(directory, p.path)));
  const hashes = new Set(previews.map(p => p.sha256).filter(Boolean));
  return (file, sha256) => {
    if (sha256 && hashes.has(sha256)) return true;
    if (typeof file !== 'string') return false;
    const normalized = path.resolve(directory, file.split(/[?#]/)[0]).replaceAll('\\', '/');
    const relative = path.relative(directory, normalized).replaceAll('\\', '/');
    return files.has(normalized) || /^previz\/.*\.(?:png|jpe?g|webp|avif)$/i.test(relative) ||
      /(?:^|\/)(?:locations\/s\d+-(?:stage-|[^/]+-previz-)[^/]+\/[^/]+|animatic-[^/]+\/[^/]+)\.(?:png|jpe?g|webp|avif)$/i.test(relative) ||
      /^(?:previz|animatic|proxy)(?:[-_].*)?\.(?:png|jpe?g|webp|avif)$/i.test(path.basename(normalized));
  };
}

const proxyPrompt = text => /\b(?:clay[- ]model previz|model in video 1 is|proxies|(?:blender|3D) previ[sz]|previ[sz] (?:video|clip))\b/i.test(text);
function assertGenerationMedia(board, directory, args, inputs = {}) {
  const review = reviewMovies(board,directory);
  const fail = () => { throw new Error('previz_local_only: remove the preview movie and its prompt binding before generating video'); };
  for (const [file,digest] of Object.entries(inputs)) if (review(file,digest)) fail();
  function inspect(value,key) {
    if (Array.isArray(value)) return value.forEach(item => inspect(item,key));
    if (value && typeof value === 'object') return Object.entries(value).forEach(([k,v]) => inspect(v,k));
    if (typeof value !== 'string') return;
    if (/prompt/i.test(key)) {
      if (proxyPrompt(value)) fail();
    } else if (key !== 'outputPath' && key !== 'filename' && (/(?:path|url)s?$/i.test(key) || /\.(mp4|mov)(?:[?#]|$)/i.test(value)) && review(value)) fail();
  }
  inspect(args,'');
}

// Board media paths are relative to the storyboard. API callers may also pass absolute paths.
function seedanceMedia(shot, members = [shot], board = {SCENES:members}, directory = '.') {
  const slot = videoSlot(shot) || {};
  const fields = typeof slot.realFaceInput === 'boolean' ? {realFaceInput:slot.realFaceInput} : {};
  for (const key of ['omniReferenceTaskType', 'referenceVideoPaths', 'referenceVideoUrls', 'referenceVideoTaskIds', 'referenceAudioPaths', 'generateAudio'])
    if (slot[key] !== undefined) fields[key] = slot[key];
  const originals = [...new Set(members.flatMap(card => card.visual?.characterInputs ?? []).map(c => c.faceTaskId ?? c.face?.taskId).filter(Boolean))];
  if (originals.length) {
    if (fields.referenceVideoTaskIds !== undefined &&
        JSON.stringify(fields.referenceVideoTaskIds) !== JSON.stringify(originals))
      throw new Error('character_inputs_mismatch: use the cast’s declared face sources');
    fields.referenceVideoTaskIds = originals;
    fields.realFaceInput = true;
  }
  if (fields.generateAudio === undefined && shot.sound?.audioSource !== 'speech' &&
      shot.sound?.effects?.some(effect => ['auto','native'].includes(effect.delivery)) &&
      (shot.sound.audioSource === 'video' || !(shot.narration || []).some(line => line.tts?.trim())))
    fields.generateAudio = true;
  assertGenerationMedia(board,directory,fields);
  return fields;
}

const operationFor = {
  higgsfield: () => 'reference',
  seedance: input => input.spoken || input.reference ? 'reference' : input.frames ? 'image' : input.guide ? 'reference' : 'text',
  'gemini-omni': input => input.reference ? 'reference' : input.frames || input.opening ? 'image' : 'text',
  veo: input => input.frames ? 'image' : input.reference ? 'reference' : 'text',
  muse: input => {
    if (input.continuation && 'previousShotId' in input.continuation)
      throw new Error('scene_inputs_unsupported: continuation.previousShotId is supported only on gateway or local MLX MiniMax H3; use sourceVideoPath or previousVideoId on Muse.');
    return input.continuation ? 'extend' : input.anySpeech || input.reference || input.motionRefs || input.guide ? 'reference' : input.frames || input.opening ? 'image' : 'text';
  },
  wan: input => {
    if (input.continuation && 'previousShotId' in input.continuation)
      throw new Error('scene_inputs_unsupported: continuation.previousShotId is supported only on gateway or local MLX MiniMax H3; use sourceVideoPath on HappyWan.');
    return input.continuation ? 'extend' : input.sourceVideo ? 'edit' : input.anySpeech || input.reference || input.motionRefs ? 'reference' : input.frames ? 'image' : input.guide ? 'reference' : input.opening ? 'image' : 'text';
  },
  mlx: (input, model, choice) => {
    if (!localH3.isAnyLocalH3Model(model)) return input.frames || input.opening ? 'image' : 'text';
    const caps = localH3.packsOf(choice ?? { engine: 'mlx', model });
    if (input.continuation) return 'extend';
    if (input.spoken || input.reference || input.motionRefs) return caps.ref2va ? 'reference' : (input.frames || input.opening ? 'image' : 'text');
    if (input.frames || input.opening) return caps.fl2va ? 'image' : 'reference';
    return caps.fl2va ? 'text' : 'reference';
  },
  kling: (input, model) => model === 'kling-4.5-preview'
    ? (input.frames || input.opening ? 'image' : 'text')
    : (input.anySpeech || input.reference || input.motionRefs || input.guide ? 'reference' : input.frames || input.opening ? 'image' : 'text'),
  'ltx-desktop-local': input => input.audio || input.spoken ? 'audio' : input.frames || input.opening ? 'image' : 'text',
  'ltx-api': input => input.audio || input.spoken ? 'audio' : 'image',
  'astra-genai': (input, model) => {
    if (input.audio) return input.audio.mode === 'mix' ? 'image' : 'audio';
    if (input.frames || input.opening && !input.spoken) return 'image';
    if (input.reference && input.spoken && model === 'ltx-2.5-22b-distilled') return 'reference';
    return input.reference || input.opening ? 'image' : 'text';
  },
};

function selectOperation(choice, members, scene) {
  if (choice.operation || !Object.hasOwn(operationFor, choice.engine)) return choice;
  const inputs = storyboardInputs(members, scene);
  if (choice.engine === 'seedance' && members.some(shot => {
    const media = seedanceMedia(shot);
    return media.omniReferenceTaskType || media.referenceVideoPaths?.length || media.referenceVideoUrls?.length || media.referenceVideoTaskIds?.length || media.referenceAudioPaths?.length;
  })) inputs.reference = true;
  return { ...choice, operation: operationFor[choice.engine](inputs, choice.model, choice) };
}

// Older cards stored subject paths on the video settings. Normalize once so
// operation selection, shot binding and scene projection see identical inputs.
function withLegacyReferences(shot) {
  const visual = shot.visual;
  if (!visual || visual.references !== undefined) return shot;
  const references = imageReferences(shot);
  if (!references.length) return shot;
  const plan = framePlan(shot);
  const frames = visual.frames ?? (plan.start || plan.end ? plan : { mode: 'reference' });
  return { ...shot, visual: { ...visual, frames, references } };
}

const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');

class MissingSceneDirection extends Error {
  constructor(members, selection, board) {
    super('scene_video_direction_missing: author videoDirection with story_scene');
    Object.assign(this, { members, selection, board });
  }
}

function readVideoSnapshot(root) {
  const snapshotFile = path.join(root, settings.SNAPSHOT_FILE);
  if (!fs.existsSync(snapshotFile)) return undefined;
  const snapshot = JSON.parse(fs.readFileSync(snapshotFile, 'utf8'));
  settings.validateConfig(snapshot.config, true);
  if (snapshot.version !== 1 || snapshot.revision !== hash(snapshot.config) || typeof snapshot.source !== 'string')
    throw new Error('Invalid episode model snapshot');
  return snapshot;
}

function nativeSpeechSelected(episode, snapshot) {
  if (snapshot?.config.models.speech?.engine === 'none') return true;
  // Consult only the owning project's settings when reopening a frozen episode.
  for (let dir = episode; dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const file = path.join(dir, settings.SETTINGS_FILE);
    if ((!snapshot || file === snapshot.source) && fs.existsSync(file))
      return settings.readSettings(dir).config?.models?.speech?.engine === 'none';
  }
  return false;
}

// Preserve the original delivery on the board. The native prompt compiler understands
// off-camera speech and a vocal cue for the distinction between narration and thoughts.
function omniSpeechLine(line) {
  if (line.delivery !== 'voiceover') return line;
  const cue = line.voiceoverKind === 'inner_thought' ? 'Private inner voice, lips still.' : 'Off-camera narration, no lip movement.';
  return {...line, delivery:'off_screen', voiceoverKind:undefined, acting:{...line.acting, vocal:[cue,line.acting?.vocal].filter(Boolean).join(' ')}};
}

// Speech preparation can run before any scene artwork exists.
function speechRenderSelection(board, shot, episode, fallback) {
  // A scene generated in parts takes its speech route from the part the shot plays in.
  const parts = require('../storyboard/references/scene-parts.js'), letter = parts.shotPart(board, shot);
  if (letter) {
    board = parts.partView(board, shot.scene, letter);
    shot = board.SCENES.find(card => card.id === shot.id) ?? shot;
  }
  const snapshot = episode && readVideoSnapshot(episode);
  const production = board.PRODUCTION ?? {}, slot = videoSlot(shot);
  const authored = snapshot || slot?.engine || slot?.model || production.videoModel || production.videoProvider;
  const choice = card => resolveVideoChoice(production, card, snapshot?.config.models.video).selection;
  const saved = authored ? choice(shot) : fallback;
  if (!saved) return;
  const owner = board.STRUCTURE?.scenes?.find(scene => scene.no === shot.scene);
  const cards = owner ? board.SCENES.filter(card => card.scene === owner.no) : [shot];
  if (owner && authored && cards.some(card => JSON.stringify(choice(card)) !== JSON.stringify(saved)))
    throw new Error('scene_video_selection_conflict: the scene members select different video models or operations');
  const route = owner && sceneSpeechRoute(owner, cards, saved);
  const nativeEpisodeSpeech = Boolean(episode && nativeSpeechSelected(episode, snapshot));
  if (nativeEpisodeSpeech && route && saved.engine === 'mlx' && localH3.packsOf(saved).ref2va) {
    const allSpeakers = [...new Set(cards.flatMap(orderedSpeech).filter(line => line.tts?.trim()).map(line => line.speaker))];
    if (allSpeakers.length) {
      Object.assign(route, {
        speakers: allSpeakers,
        mode: 'reference',
        operation: route.operation === 'extend' ? 'extend' : 'reference',
        external: false,
        nativeAllDeliveries: true,
      });
    }
  }
  const ungrouped = !saved.operation && fallback?.engine === saved.engine && fallback.operation ?
    {...saved,operation:fallback.operation} : saved;
  const rawSelection = route ? {...saved,operation:route.operation} : selectOperation(ungrouped, cards, owner);
  const selection = rawSelection.engine === 'mlx' ? localH3.renderSelection(rawSelection, route) : rawSelection;
  if (snapshot) settings.validateModels({video:saved}, true, true);
  return {saved, selection, route, owner, cards, nativeEpisodeSpeech};
}

function readVideoContext(episode, shotId, sceneNo, selectionOnly = false, part = undefined, verifyScene, preview = false, proposal) {
  const { resolveShotCharacterInputs } = require('../channel/references/character-panels.js');
  const root = fs.realpathSync(episode);
  const boardFile = path.join(root, 'storyboard/scenes.js');
  const stored = fs.existsSync(boardFile) ? evaluateWindowScript(fs.readFileSync(boardFile, 'utf8'), { filename: boardFile }) : {};
  // One model call sees one part of a scene generated in parts (scene-parts.js).
  const parts = require('../storyboard/references/scene-parts.js');
  const shotOwner = sceneNo === undefined && (stored.SCENES || []).find(s => String(s.id ?? s.shot?.id) === shotId);
  const grouping = proposal ?? (sceneNo && require('../storyboard/references/shot-groups.js').readGroups(root,sceneNo));
  const epoch = grouping?.epochs?.[part];
  const board = sceneNo !== undefined ? parts.partView(stored, sceneNo, part, grouping)
    : shotOwner && parts.shotPart(stored, shotOwner) ? parts.partView(stored, shotOwner.scene, parts.shotPart(stored, shotOwner)) : stored;
  const production = board.PRODUCTION || {};
  const snapshot = readVideoSnapshot(root);
  const scenes = board.SCENES || [];
  let scene = sceneNo === undefined ? undefined : board.STRUCTURE?.scenes?.find(s => s.no === sceneNo);
  const storedMembers = sceneNo === undefined ? scenes.filter(s => String(s.id ?? s.shot?.id) === shotId)
    : scenes.filter(s => s.scene === sceneNo && (!scene?.render || !['broll','outro'].includes(s.type)));
  if (sceneNo === undefined && storedMembers.length !== 1) throw new Error('shotId must identify exactly one storyboard shot');
  if (scene?.speakers !== undefined && scene.frames === undefined && !storedMembers.some(card => card.timeline?.images?.some(pin => pin.role === 'start'))) scene = {...scene,frames:{}};
  if (sceneNo !== undefined && (!scene || !storedMembers.length)) throw new Error('sceneNo must identify a storyboard scene with shots');
  if (!selectionOnly) {
    const owner = scene || (shotOwner && !['broll','outro'].includes(shotOwner.type) && stored.STRUCTURE?.scenes?.find(row => row.no === shotOwner.scene));
    const routing = require('../storyboard/references/render-routing.js');
    const membership = owner && (scene || owner.render) ? (stored.SCENES || []).filter(card => card.scene === owner.no && !['broll','outro'].includes(card.type)) : storedMembers;
    const issue = routing.sceneVideoIssue(owner, membership);
    if (issue) throw new Error('scene_video_mixed_media: ' + issue);
  }
  // A shot planned as its own call (shot-video.js) states its camera work, length and action first; the camera review reads them.
  const unstated = scene?.shotUnit && storedMembers.map(require('../storyboard/references/shot-video.js').unstatedCall).find(Boolean);
  if (unstated && !selectionOnly) throw new Error(unstated);
  if (verifyScene && sceneNo !== undefined && stored.SCENES?.some(card => card.scene === sceneNo)) verifyScene(stored, sceneNo);
  for (const card of storedMembers) {
    const issue = shotSpeakerFinding(board, card, scenes.indexOf(card)) || shotBoundaryFinding(board, card, scenes.indexOf(card));
    if (issue) throw new Error(issue.what);
  }
  const choice = s => resolveVideoChoice(production, s, snapshot?.config.models.video);
  const { selection: savedSelection, source } = choice(storedMembers[0]);
  const h3Scene = scene && savedSelection.engine === 'astra-genai' && savedSelection.model === 'minimax-h3';
  if (scene?.shotUnit && storedMembers.length > 1 && !h3Scene)
    throw new Error('group_route: separate camera groups before switching away from gateway H3');
  const owner = scene ?? (selectionOnly && board.STRUCTURE?.scenes?.find(s => s.no === storedMembers[0].scene));
  const speechRoute = owner && sceneSpeechRoute(owner, scene ? storedMembers : scenes.filter(card => card.scene === owner.no),
    savedSelection);
  const effectiveOp = speechRoute?.operation ?? savedSelection.operation;
  const localH3NativeAll = Boolean(scene && savedSelection.engine === 'mlx' && localH3.packsOf(savedSelection).ref2va && nativeSpeechSelected(root, snapshot));
  const nativeAllEngine = Boolean(scene && (
    (savedSelection.engine === 'higgsfield' && savedSelection.model === 'muse_video_2_0') ||
    (savedSelection.engine === 'muse' && ['reference', 'extend'].includes(effectiveOp)) ||
    (savedSelection.engine === 'wan' && effectiveOp === 'reference') ||
    (savedSelection.engine === 'kling' && (savedSelection.model ?? 'kling-4.0') === 'kling-4.0' && effectiveOp === 'reference')
  ));
  const nativeEpisodeSpeech = (h3Scene && (board.STORY?.shotBoundaryVersion === 1 || nativeSpeechSelected(root, snapshot))) || nativeAllEngine || localH3NativeAll;
  if (nativeEpisodeSpeech && speechRoute && !nativeAllEngine) {
    const speakers = [...new Set(storedMembers.flatMap(orderedSpeech).filter(line => line.tts?.trim()).map(line => line.speaker))];
    if (speakers.length) Object.assign(speechRoute,{
      speakers,
      mode:'reference',
      operation:localH3NativeAll && speechRoute.operation === 'extend' ? 'extend' : 'reference',
      external:false,
      ...(localH3NativeAll ? {nativeAllDeliveries:true} : {}),
    });
  }
  if (scene && speechRoute?.external) {
    // Keep the original off-screen ownership on the board. The picture has no speaking mouth.
    for (let i = 0; i < storedMembers.length; i++)
      storedMembers[i] = {...storedMembers[i], narration:storedMembers[i].narration?.map(line =>
        line.delivery === 'off_screen' ? {...line,delivery:'voiceover'} : line)};
  }
  const genaiCast = scene && savedSelection.engine === 'astra-genai';
  const sourceCards = storedMembers.map((raw, index) => {
    const card = Object.hasOwn(operationFor, savedSelection.engine) ? withLegacyReferences(raw) : raw;
    if (!scene?.videoDirection?.stagedAction) return card;
    const outcome = index === storedMembers.length - 1 && scene.videoDirection.referenceContinuity?.closingReference;
    // A shot's own call opens on its start image alone (shot-video.js startImage); a scene call reads what stands in for one.
    const picture = scene.shotUnit ? require('../storyboard/references/shot-video.js').startImage(card)
      : card.referenceImage || (!index && scene.frames?.start) || framePlan(card).start ||
        card.timeline?.images?.find(pin => pin.role === 'start')?.path ||
        imageReferences(card).find(ref => ref.role === 'composition' && ['video','both'].includes(ref.use) &&
          (!outcome || ref.id !== outcome))?.path;
    if (!picture) throw new Error('action_composition_required: prepare the opening or changed pose for ' + card.id + ' with shot_image before rendering.');
    return {...card, referenceImage:picture};
  });
  const effectiveForCast = savedSelection.engine === 'mlx' ? localH3.renderSelection(savedSelection, speechRoute) : savedSelection;
  const cast = scene && projectSceneCast(scene, sourceCards, board, path.join(root,'storyboard'), savedSelection.engine, speechRoute?.mode === 'conditioned', false, effectiveForCast.model, speechRoute?.operation);
  if (cast) scene = {...scene, videoDirection:cast.direction};
  let members = (cast?.members ?? sourceCards).map(shotWithRefs => {
    const raw = Array.isArray(shotWithRefs.performance) ? {...shotWithRefs, performance:productionPerformance(shotWithRefs.performance)} : shotWithRefs;
    const seedance = savedSelection.engine === 'seedance';
    const keepCast = (selectionOnly && seedance || cast?.frameOnly) && !raw.visual?.characterInputs || genaiCast;
    let shot = keepCast ? raw : resolveShotCharacterInputs(raw, path.join(root, 'storyboard'), seedance, board.SB_DOC?.characters, cast?.identities, scene?.croppedPrincipals);
    if (savedSelection.engine === 'seedance' && ['quote', 'broll'].includes(shot.type)) {
      const slot = videoSlot(shot);
      if (slot) shot = { ...shot, visual: { ...shot.visual, video:slot } };
    }
    const frames = shot.visual?.frames;
    const guidedOp = speechRoute.operation === 'reference' || savedSelection.engine === 'muse' && speechRoute.operation === 'extend' || savedSelection.engine === 'wan' && speechRoute.operation === 'edit';
    if (scene && frames?.start && !frames.end && frames.mode === 'reference' && !guidedOp)
      shot = {...shot, visual:{...shot.visual,frames:{...frames,mode:'first'}}};
    if (scene && savedSelection.engine !== 'higgsfield' && scene.frames === undefined && !raw.timeline && frames?.start && !frames.end && frames.mode !== 'reference' && guidedOp)
      shot = {...shot, visual:{...shot.visual,frames:{...frames,mode:'reference'}}};
    return shot;
  });
  if (scene?.frames !== undefined && savedSelection.engine !== 'astra-genai') {
    const identities = new Map();
    for (const member of members) for (const ref of member.visual?.references ?? []) {
      if (ref.character && ref.use !== 'image') {
        const file = path.resolve(root, 'storyboard', ref.path);
        if (!identities.has(file)) identities.set(file, {...ref,scope:'scene'});
      }
    }
    for (const member of members) {
      const local = (member.visual?.references ?? []).filter(ref => !ref.character || ref.use === 'image');
      const own = new Map((member.visual?.references ?? []).filter(ref => ref.character && ref.use !== 'image')
        .map(ref => [path.resolve(root,'storyboard',ref.path),ref]));
      const shared = [...identities].map(([file,ref]) => own.has(file) ? {...own.get(file),scope:'scene'} : ref);
      member.visual = {...member.visual, references:[...shared, ...local]};
    }
    if (scene.videoDirection) {
      scene.videoDirection = {...scene.videoDirection, openingPositions:scene.videoDirection.openingPositions.map(row => ({
        ...row, images:[...identities.values()].flatMap((ref, i) => ref.character === row.character ? [i + 1] : [])
      }))};
    }
  }
  const route = speechRoute ? {...savedSelection, operation:speechRoute.operation} : selectOperation(savedSelection, members, scene);
  const routeForSheets = route.engine === 'mlx' ? localH3.renderSelection(route, speechRoute) : route;
  const omittedSheets = selectionOnly || cast?.frameOnly || members.some(card => card.visual?.video?.referenceLayout) ? undefined :
    require('./scene-cast.js').projectShotSheets(members, scene, board, path.join(root,'storyboard'), routeForSheets, preview, nativeEpisodeSpeech);
  let authoredTurns;
  if (scene && (savedSelection.engine === 'gemini-omni' || nativeAllEngine || (localH3NativeAll && speechRoute?.speakers?.length))) {
    const {speechRevision} = require('./speech-contract.js');
    authoredTurns = storedMembers.flatMap(card => orderedSpeech(card).filter(line => line.tts?.trim()).map(line => ({
      shotId:card.id, lineId:line.id, speaker:line.speaker, delivery:line.delivery, voiceoverKind:line.voiceoverKind,
      text:line.tts, speechRevision:speechRevision(line),
    })));
    if (savedSelection.engine === 'gemini-omni') {
      members = members.map(card => ({...card,narration:card.narration?.map(omniSpeechLine)}));
    }
  }
  const direction = scene?.videoDirection;
  const sceneSeconds = savedSelection.engine === 'astra-genai' && savedSelection.model === 'minimax-h3' ? undefined : direction?.durationSeconds;
  if (sceneSeconds && members.some(card => card.duration === undefined)) {
    // Allocate internal frame slots for untimed cards without writing them back to the board.
    const fps = direction.fps ?? 24;
    const missing = members.filter(card => card.duration === undefined).length;
    const known = members.reduce((total, card) => total + (card.duration ?? 0), 0);
    const frames = Math.round((sceneSeconds - known) * fps);
    if (frames < missing) throw new Error('scene_video_timing: the scene duration cannot cover every shot');
    let index = 0;
    members = members.map(card => {
      if (card.duration !== undefined) return card;
      const start = Math.round(frames * index / missing);
      const end = Math.round(frames * ++index / missing);
      return {...card, duration:(end - start) / fps};
    });
  }
  const first = members[0];
  let selection = route;
  let shot = first;
  let timed = false;
  // Older single-card scenes retain their original camera and duration calculation.
  const legacyCard = scene && !scene.videoDirection && scene.speakers === undefined && !board.STORY?.authoring &&
    members.length === 1 && !first.timeline && !first.visual?.frames?.keyframes && !first.visual?.frames?.storyboardKeyframes;
  if (scene && storedMembers.some(card => card.visual?.reuse))
    throw new Error('scene_video_mixed_media: keep reused footage on its authored edit route');
  if (scene && !legacyCard) {
    if (members.some(s => s.shot?.render?.mode && s.shot.render.mode !== 'generated_video'))
      throw new Error('scene_video_mixed_media: keep non-generated material on its authored edit route');
    if (members.some(s => JSON.stringify(choice(s).selection) !== JSON.stringify(savedSelection)))
      throw new Error('scene_video_selection_conflict: the scene members select different video models or operations');
    if (members.some(s => !s.id)) throw new Error('scene_video_timing: each scene member needs a stable shot id');
    if (members.some(s => !(h3Scene && s.duration === undefined) && (!Number.isFinite(s.duration) || s.duration <= 0)))
      throw new Error('scene_video_timing: shot durations must be positive');
    if (!scene.videoDirection) throw new MissingSceneDirection(members, selection, board);
    const visual = first.visual ?? {};
    const positions = scene.videoDirection.openingPositions;
    if (!Array.isArray(positions)) throw new Error('openingPositions: look at the opening picture and say where each person is in it. For a person it does not show, write that they start off screen and where they enter');
    const people = [...new Set(members.flatMap(s => [s.visual?.character ?? [], s.visual?.bystanders ?? []].flat()
      .map(c => typeof c === 'string' ? c : c.id)))];
    // A shot planned as its own call states its opening on the card (shot-video.js unstatedCall); a scene call lists each person.
    for (const id of (scene.shotUnit ? [] : scene.frames !== undefined ? cast.speakers : people)) if (!positions.some(p => p.character === id))
      throw new Error('openingPositions: describe where ' + id + ' starts, including an off-screen start');
    timed = Boolean(scene.frames !== undefined || members.some(s => s.referenceImage ||
      selection.engine === 'gemini-omni' && s.visual?.guideFrames?.some(frame => frame.required || frame.cameraAnchor)) || members.length > 1 || scene.videoDirection.audio || scene.videoDirection.keyframes?.length || scene.videoDirection.oneTake || scene.videoDirection.fps ||
      members.some(s => s.timeline || s.visual?.frames?.keyframes || s.visual?.frames?.storyboardKeyframes));
    const pinned = !scene.videoDirection.audio && selection.engine === 'astra-genai' && selection.model === 'ltx-2.5-22b-distilled' &&
      ['reference','image',undefined].includes(selection.operation);
    const authoredFrames = framePlan(first);
    // A shot unit's frames hold its start image and nothing else (shot-video.js shotCallView).
    const opening = scene.shotUnit ? scene.frames?.start
      : scene.frames?.start ?? first.timeline?.images?.find(p => p.role === 'start')?.path ?? authoredFrames.start;
    if (!timed && !opening && !['text','audio'].includes(selection.operation) && !(['veo', 'gemini-omni', 'seedance', 'higgsfield', 'muse', 'wan', 'kling', 'mlx'].includes(selection.engine) && ['reference', 'extend', 'edit', 'draft_upgrade'].includes(selection.operation))) throw new Error('scene_video_opening_required: select the first member’s opening image');
    if (scene.videoOpeningSha256 && (opening || scene.frames === undefined)) {
      if (!opening) throw new Error('openingPositions stale: the legacy scene opening is missing');
      const bytes = fs.readFileSync(path.resolve(root, 'storyboard', opening));
      if (crypto.createHash('sha256').update(bytes).digest('hex') !== scene.videoOpeningSha256)
        throw new Error('openingPositions stale: inspect the new opening frame and update story_scene.videoDirection');
    }
    // A timed scene maps each original member in the planner. Only legacy single shots use this projection.
    const frames = pinned && !timed && visual.frames?.mode === 'reference' ? { mode: 'first', start: opening }
      : visual.frames ?? (!timed && (opening || authoredFrames.end) ? authoredFrames : selection.engine === 'seedance' ? undefined : {});
    const refs = [...(visual.references ?? [])];
    let references = refs;
    if (pinned && !timed) {
      if (references.some(ref => ref.role !== 'background' && ['both', 'video'].includes(ref.use))) {
        references = references.filter(ref => ref.role !== 'background' || ref.use === 'image');
        references.push({id:'scene-opening-background',path:frames.start,role:'background',use:'video',purpose:'Opening setting and landmark positions.'});
      }
    }
    if (frames?.mode === 'reference' && frames.start && !['astra-genai', 'minimax', 'heygen', 'veo', 'gemini-omni', 'seedance', 'higgsfield', 'muse', 'wan', 'kling'].includes(selection.engine) &&
        !references.some(ref => ref.path === frames.start && ['video', 'both'].includes(ref.use))) {
      references.push({id:'scene-opening-frame',path:frames.start,role:'background',use:'video',purpose:'Opening composition and character positions.'});
    }
    shotId = first.id;
    const duration = h3Scene && scene.videoDirection.h3Pacing ? scene.videoDirection.h3Pacing.seconds
      : members.every(s => Number.isFinite(s.duration)) ? members.reduce((seconds, s) => seconds + s.duration, 0) : undefined;
    shot = { ...first, duration,
      narration: members.flatMap(require('../storyboard/references/scene-direction.js').orderedSpeech), performance: undefined, edit: undefined,
      visual: { ...visual, frames, ...(references.length || visual.references !== undefined || selection.operation !== 'text' && !(selection.engine === 'seedance' && selection.operation === 'reference') ? {references} : {}), lastImagePath: undefined, imagePair: undefined, video: { ...visual.video, lastImagePath: undefined, referenceImagePaths: undefined, promptSource: undefined, prompt: undefined,
        speakerBindings: undefined, openingPositions: positions, openingImageSha256: undefined } } };
  }
  if (legacyCard) shotId = first.id;
  const overrides = production.modelSettings?.overrides || [];
  // A retired engine loads here so video_plan can refuse it as video_engine_unsupported.
  for (const change of overrides) if (change.video) settings.validateModels({ video: change.video }, true, true);
  // Silent pictures and inner thoughts use I2V in an MSR project (2026-11-09), and likewise on the hosted
  // reference lanes (MiniMax, HeyGen) and the LTX API's audio lane, which only spoken shots take.
  const spoken = (shot.narration || []).filter(line => typeof line.tts === 'string' && line.tts.trim());
  const speechOnly = ['astra-genai', 'minimax', 'heygen'].includes(selection.engine) && selection.operation === 'reference' ||
    selection.engine === 'ltx-api' && selection.operation === 'audio';
  if (!speechRoute && speechOnly && !scene?.videoDirection?.audio &&
      !spoken.some(line => line.delivery === 'on_screen' || line.delivery === 'off_screen'))
    selection = { ...selection, operation: 'image' };
  if (snapshot || source.endsWith('_override')) settings.validateModels({ video: speechRoute ? savedSelection : selection }, true, true);
  const media = selection.engine === 'seedance' ? seedanceMedia(shot,members,stored,path.dirname(boardFile)) : {};
  const opening = scene?.frames !== undefined ? scene.frames.start : framePlan(first).start ||
    first.timeline?.images?.find(pin => pin.role === 'start' && pin.frame === 0)?.path;
  if (scene?.music?.decision === 'native' && !h3Scene && !selectionOnly)
    throw new Error('scene_native_music_unsupported: the native music decision requires gateway MiniMax H3. Choose a separate score or an unscored scene for this model.');
  const h3Music = h3Scene ? {sceneMusicDecision: scene.music?.decision} : {};
  return { episode: root, shotId, selection, source, ...h3Music, authoredTurns, ...(omittedSheets?.length ? {omittedSheets} : {}), nativeEpisodeSpeech, ...(cast?.unavailableActionFaces.length ? {unavailableActionFaces:cast.unavailableActionFaces} : {}),
    ...(speechRoute ? {speechRoute:{...speechRoute,opening}} : {}), snapshotRevision: snapshot?.revision || null,
    ...(scene ? {sceneNo, ...(scene.part ? {part:scene.part} : {}), sceneOwnsFrames:scene.frames !== undefined, timed, shotIds: members.map(s => s.id), sceneDirection: scene.videoDirection, sceneMembers: members} : {}),
    revision: hash({ ...(epoch ? {epoch} : {}), ...(Object.keys(media).length ? {seedanceMedia:media} : {}), ...(scene ? {sceneNo, ...(scene.part ? {part:scene.part} : {}), speakers:scene.speakers, direction: scene.videoDirection, directionDefaults:scene.directionDefaults, members:members.map(asPerformed)} : {}), selection, source, snapshotRevision: snapshot?.revision, overrides, imagePlan: { characterInputs:shot.visual?.characterInputs, frames: shot.visual?.frames, references: shot.visual?.references, bg: shot.visual?.bg }, shotPrompt: shot.visual?.video?.prompt, shotLines: videoLines(shot), authorization: production.videoAuthorization,
      ...h3Music, budget: production.videoBudgetUsd, approval: production.approval, maxAttempts: production.maxAttempts }),
    // `board` is the view one call sees. A picture's record is checked against the board as it is stored.
    lines: videoLines(shot), production, board, storedBoard: stored, shot };
}
/** visibleText says how a draft is read. Declaring it must not retire a finished take. */
function asPerformed(card) {
  if (!card.shot?.visibleText) return card;
  const { visibleText, ...shot } = card.shot;
  return {...card, shot};
}
module.exports = { proxyPrompt, reviewMovies, reviewStills, assertGenerationMedia, omniSpeechLine, readVideoContext, readVideoSnapshot, nativeSpeechSelected, speechRenderSelection, MissingSceneDirection, selectOperation, seedanceMedia };
