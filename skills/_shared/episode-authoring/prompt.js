'use strict';

const { digest } = require('./revision.js');

// Detect new or revised prompt prose even when a general-purpose patch replaces a whole scene or shot.
function changedPrompts(before, after) {
  const prompts = board => {
    const entries = [];
    const add = (owners, fields) => fields.forEach((value, i) => {
      if (value != null && value !== '') entries.push({keys:owners.map(owner => owner + ':' + i), value:digest(value)});
    });
    const members = new Map();
    for (const shot of board.SCENES || []) {
      if (!members.has(shot.scene)) members.set(shot.scene, []);
      members.get(shot.scene).push(shot.id);
      const visual = shot.visual || {}, design = shot.shot?.videoDesign || {};
      add(['shot:' + shot.id], [visual.bgPrompt, visual.endPrompt, visual.video?.prompt, visual.video?.negativePrompt,
        visual.prompt, visual.imagePromptDrafts, visual.negativePrompt, design.before, design.action, design.motion,
        design.after === visual.frames?.endState ? undefined : design.after, visual.action]);
    }
    for (const scene of board.STRUCTURE?.scenes || []) {
      const keys = ['scene:' + scene.no], shots = members.get(scene.no);
      // A user-requested split renumbers later scenes without changing their shots or their prompt.
      if (shots?.length && shots.every(Boolean)) keys.push('members:' + JSON.stringify(shots));
      add(keys, [scene.videoDirection?.prompt, scene.videoDirection?.promptDrafts]);
      for (const part of scene.parts || []) add(['part:' + part.from], [part.videoDirection?.prompt, part.videoDirection?.promptDrafts]);
    }
    return entries;
  };
  const existing = new Map(prompts(before).flatMap(({keys,value}) => keys.map(key => [key,value])));
  return prompts(after).some(({keys,value}) => keys.every(key => existing.get(key) !== value));
}

module.exports = { changedPrompts };
