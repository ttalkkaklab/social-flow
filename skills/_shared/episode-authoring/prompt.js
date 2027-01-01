'use strict';

const { digest } = require('./revision.js');

// Detect new or revised prompt prose even when a general-purpose patch replaces a whole scene or shot.
function promptChanges(before, after, videoOnly = false) {
  const prompts = board => {
    const entries = [];
    const add = (sceneNo, owners, fields, shotId) => fields.forEach((value, i) => {
      if (value != null && value !== '') entries.push({sceneNo, shotId, keys:owners.map(owner => owner + ':' + i), value:digest(value)});
    });
    const members = new Map();
    for (const shot of board.SCENES || []) {
      if (!members.has(shot.scene)) members.set(shot.scene, []);
      members.get(shot.scene).push(shot.id);
      const visual = shot.visual || {};
      // A shot of a shot-video board keeps its own authored call prompt in videoDirection.prompt.
      add(shot.scene, ['shot:' + shot.id], videoOnly ? [visual.video?.prompt, visual.video?.negativePrompt, shot.videoDirection?.prompt] : [visual.bgPrompt, visual.endPrompt, visual.video?.prompt, visual.video?.negativePrompt, shot.videoDirection?.prompt,
        visual.prompt, visual.negativePrompt, ...((visual.guideFrames || []).map(guide => guide.prompt))], shot.id);
      // Removing an obsolete opening draft leaves other roles unchanged. Track
      // each role separately so only new or revised prose requires a handoff.
      if (!videoOnly) for (const [role,value] of Object.entries(visual.imagePromptDrafts || {}))
        add(shot.scene, ['shot:' + shot.id + ':imageDraft:' + role], [value], shot.id);
    }
    for (const scene of board.STRUCTURE?.scenes || []) {
      const keys = ['scene:' + scene.no], shots = members.get(scene.no);
      // A user-requested split renumbers later scenes without changing their shots or their prompt.
      if (shots?.length && shots.every(Boolean)) keys.push('members:' + JSON.stringify(shots));
      add(scene.no, keys, [scene.videoDirection?.prompt, scene.videoDirection?.promptDrafts]);
      for (const part of scene.parts || []) add(scene.no, ['part:' + part.from], [part.videoDirection?.prompt, part.videoDirection?.promptDrafts]);
    }
    return entries;
  };
  const existing = new Map(prompts(before).flatMap(({keys,value}) => keys.map(key => [key,value])));
  return prompts(after).filter(({keys,value}) => keys.every(key => existing.get(key) !== value));
}

function changedPromptScenes(before, after, videoOnly = false) {
  return [...new Set(promptChanges(before, after, videoOnly).map(entry => entry.sceneNo))];
}

function changedPromptShots(before, after) {
  const ids = promptChanges(before, after).flatMap(({shotId,sceneNo}) =>
    shotId ? [shotId] : (after.SCENES || []).filter(s=>s.scene===sceneNo).map(s=>s.id));
  return [...new Set(ids)];
}

function changedPrompts(before, after) { return changedPromptScenes(before, after).length > 0; }

module.exports = { changedPrompts, changedPromptScenes, changedPromptShots };
