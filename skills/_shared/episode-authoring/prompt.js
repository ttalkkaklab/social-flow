'use strict';

const { digest } = require('./revision.js');

// Detect new or revised prompt prose even when a general-purpose patch replaces a whole scene or shot.
function changedPromptScenes(before, after, videoOnly = false) {
  const prompts = board => {
    const entries = [];
    const add = (sceneNo, owners, fields) => fields.forEach((value, i) => {
      if (value != null && value !== '') entries.push({sceneNo, keys:owners.map(owner => owner + ':' + i), value:digest(value)});
    });
    const members = new Map();
    for (const shot of board.SCENES || []) {
      if (!members.has(shot.scene)) members.set(shot.scene, []);
      members.get(shot.scene).push(shot.id);
      const visual = shot.visual || {};
      // A shot of a shot-video board keeps its own authored call prompt in videoDirection.prompt.
      add(shot.scene, ['shot:' + shot.id], videoOnly ? [visual.video?.prompt, visual.video?.negativePrompt, shot.videoDirection?.prompt] : [visual.bgPrompt, visual.endPrompt, visual.video?.prompt, visual.video?.negativePrompt, shot.videoDirection?.prompt,
        visual.prompt, visual.imagePromptDrafts, visual.negativePrompt, ...((visual.guideFrames || []).map(guide => guide.prompt))]);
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
  return [...new Set(prompts(after).filter(({keys,value}) => keys.every(key => existing.get(key) !== value)).map(entry => entry.sceneNo))];
}

function changedPrompts(before, after) { return changedPromptScenes(before, after).length > 0; }

module.exports = { changedPrompts, changedPromptScenes };
