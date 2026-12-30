'use strict';

const path = require('node:path');
const { referenceOwners, sceneReferenceGroups, referenceConflict } = require('../../_shared/scene-references.js');
const { readVideoSnapshot } = require('../../_shared/video-selection.js');
const { resolveVideoChoice } = require('./production-mode.js');
const { partView, sceneParts, takeKey, spoken, rebaseStoryboardKeyframes, splitOpening, assignGroups } = require('./scene-parts.js');

function waitingForCast(scene, cards) {
  return scene.speakerReferences?.length && cards.some(card => card.visual?.character === undefined &&
    card.visual?.characters === undefined && !card.timeline?.images?.some(pin => pin.character) && !spoken([card]).length);
}

function usesGenai(board, cards, saved) {
  return cards.length && cards.every(card => {
    if (card.shot?.render?.mode && card.shot.render.mode !== 'generated_video') return false;
    try { return resolveVideoChoice(board.PRODUCTION ?? {}, card, saved).selection.engine === 'astra-genai'; }
    catch { return false; } // Incomplete legacy outlines have no selected video engine.
  });
}

function renumberSceneNotes(board, numbers) {
  const globals = {};
  if (board.SB_DOC) {
    const notes = {...board.SB_DOC};
    for (const key of ['sceneNotes', 'audioNotes', 'privacy']) {
      const value = notes[key];
      if (value && typeof value === 'object' && !Array.isArray(value))
        notes[key] = Object.fromEntries(Object.entries(value).map(([id, entry]) => [numbers.get(Number(id)) ?? id, entry]));
    }
    if (JSON.stringify(notes) !== JSON.stringify(board.SB_DOC)) globals.SB_DOC = notes;
  }
  if (Array.isArray(board.CLICHES?.uses)) {
    const uses = board.CLICHES.uses.map(use => Array.isArray(use?.scenes)
      ? {...use, scenes:use.scenes.map(no => numbers.get(no) ?? no)} : use);
    if (JSON.stringify(uses) !== JSON.stringify(board.CLICHES.uses)) globals.CLICHES = {...board.CLICHES, uses};
  }
  return globals;
}

// Called inside the storyboard's compare-and-rename transaction. Shot order, IDs and scene numbers never change:
// a scene that needs more voices than one GenAI call binds is generated in parts (scene-parts.js).
function splitReferenceScenes(board, previous, boardDir, includeExisting = false) {
  if (!board.STRUCTURE?.scenes?.length || !board.SCENES?.length) return [];
  // A shot-video board has no parts to start. sceneVideoTiming reports a shot whose lines need too many voices.
  if (require('./shot-video.js').isShotVideo(board)) return [];
  const structure = board.STRUCTURE;
  const saved = readVideoSnapshot(path.dirname(boardDir))?.config.models.video;
  const registry = referenceOwners(board, boardDir);
  const findings = [];
  const scenes = [];
  const referenced = new Set(structure.scenes.map(scene => scene.referenceSplitFrom).filter(Boolean));
  for (const original of structure.scenes) {
    const cards = board.SCENES.filter(card => card.scene === original.no);
    if (!usesGenai(board, cards, saved)) { scenes.push(original); continue; }
    let scene = original;
    const prior = previous.STRUCTURE?.scenes?.find(row => row.no === scene.no);
    const before = (previous.SCENES ?? []).filter(card => card.scene === scene.no);
    if ((scene.referenceSplitFrom || referenced.has(scene.no)) && scene.speakers && JSON.stringify(spoken(before)) !== JSON.stringify(spoken(cards)))
      scene = {...scene, speakers:spoken(cards)};
    scenes.push(scene);
    // The outline declares faces before its cards have cast assignments. Wait for those assignments before distributing them.
    if (!includeExisting && waitingForCast(scene, cards)) continue;
    if (scene.parts?.length) {
      // Each part is its own call. Report a part that still binds too many voices; never move its boundaries.
      let parts = [];
      try { parts = sceneParts(scene, cards); } catch { continue; } // board writes name the boundary
      for (const {letter} of parts) {
        const view = partView({...board, STRUCTURE:{...structure, scenes:structure.scenes.map(row => row.no === scene.no ? scene : row)}}, scene.no, letter);
        const own = view.STRUCTURE.scenes.find(row => row.no === scene.no), members = view.SCENES.filter(card => card.scene === scene.no);
        const conflict = referenceConflict(own, sceneReferenceGroups(own, members, registry), members);
        if (conflict) findings.push({...conflict, level:'warn', where:'scene ' + takeKey(scene.no, letter),
          what:conflict.message.replace('scene ' + scene.no, 'scene ' + takeKey(scene.no, letter))});
      }
      continue;
    }
    const groups = sceneReferenceGroups(scene, cards, registry);
    const conflict = referenceConflict(scene, groups, cards);
    if (!conflict) continue;
    // An unrelated edit does not recut an archived board. An explicit repair can apply the same parts.
    if (!includeExisting && prior && usesGenai(previous, before, saved) && !waitingForCast(prior, before) && JSON.stringify(groups) === JSON.stringify(sceneReferenceGroups(prior, before, referenceOwners(previous, boardDir))) &&
        prior.videoDirection?.oneTake === scene.videoDirection?.oneTake) continue;
    // Do not duplicate a continuous track across takes. Its editor must supply each part's audio.
    if (!conflict.splitBefore.length || scene.videoDirection?.audio) {
      const message = scene.videoDirection?.audio ? conflict.message + ' Divide the scene-length audio at the same cut and give each part its track.' : conflict.message;
      findings.push({level:'bad', where:String(conflict.shotId), what:message, ...conflict});
      continue;
    }
    if (!includeExisting) {
      findings.push({...conflict, level:'warn', where:'scene ' + scene.no,
        what:'The selected model cannot voice this scene in one call. Generate it in parts: start part B at ' + conflict.splitBefore.join(', ') + ' with story_scene parts.'});
      continue;
    }
    if (scene.videoDirection?.prompt?.trim()) {
      findings.push({...conflict, level:'bad', code:'scene_split_prompts', where:String(conflict.shotId),
        what:'Start parts at ' + conflict.splitBefore.join(', ') + ' with story_scene parts and give part A (on the scene) and each later part its own prompt.'});
      continue;
    }
    require('../../_shared/scene-cast.js').sceneCast(scene, cards);
    scenes[scenes.length - 1] = {...scene, parts:conflict.splitBefore.map(from => ({from}))};
    findings.push({level:'warn', code:'scene_reference_split', where:'scene ' + scene.no,
      what:'Generated in parts starting at ' + conflict.splitBefore.join(', ') + ' to keep two speaking characters per GenAI call. The scene keeps its number. Inspect each part\'s opening.',
      groups:groups.map((group, i) => ({sceneNo:scene.no, part:String.fromCharCode(65 + i), ...group}))});
  }
  board.STRUCTURE = {...structure, scenes};
  return findings;
}

module.exports = {splitReferenceScenes, renumberSceneNotes, rebaseStoryboardKeyframes, splitOpening, assignGroups};
