'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { hash, digest } = require('./revision.js');
const { synopsisProse, scenarioProse, scenarioDocument } = require('./story.js');
const { boardDirection } = require('./storyboard.js');
const { changedPrompts } = require('./prompt.js');
const { savedSynopsis } = require('./synopsis-plan.js');
const tabs = require('./tabs.json');

function documentText(file) {
  try { return fs.readFileSync(file, 'utf8'); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

function tracksAuthoring(episode, savedAuthoring) {
  if (savedAuthoring != null) return true;
  const snapshot = documentText(path.join(episode, '.work', 'model-settings.json'));
  return snapshot !== null && JSON.parse(snapshot).authoringVersion === 1;
}

function episodeAuthoring(dir, board = {}, saved = {}) {
  const synopsis = documentText(path.join(dir, 'synopsis.md')), scenario = documentText(path.join(dir, 'scenario.md'));
  const draft = synopsisProse(synopsis), {prose:detail, findings:dialogueFindings} = scenarioDocument(scenario);
  const storyRevision = draft && detail ? digest([synopsis, scenario]) : null;
  const boardRevision = board.SCENES?.length ? digest([storyRevision, boardDirection(board)]) : null;
  const storyComplete = !!storyRevision && saved.story === storyRevision;
  const boardComplete = storyComplete && !!boardRevision && saved.storyboard === boardRevision;
  const tab = boardComplete ? 'prompt' : storyComplete ? 'storyboard' : 'story';
  const stage = tab === 'prompt' ? 'prompts' : tab; // Existing workflow records use the plural stage.
  return { tab, stage, nextTask: !draft ? 'synopsis' : !storyComplete ? 'detailed_story' : !boardComplete ? 'storyboard' : 'prompts',
    nextRole: tabs.find(entry => entry.id === tab).role,
    validatedRevisions: {story: storyComplete ? storyRevision : null, storyboard: boardComplete ? boardRevision : null},
    storyRevision, boardRevision, synopsis: (draft && savedSynopsis(synopsis).presentation) || draft, scenario: detail,
    documentHashes: {'synopsis.md': synopsis === null ? null : hash(synopsis), 'scenario.md': scenario === null ? null : hash(scenario)},
    ...(dialogueFindings.length ? {dialogueFindings} : {}),
    documents: [synopsis && 'synopsis.md', scenario && 'scenario.md'].filter(Boolean) };
}

module.exports = { tabs, episodeAuthoring, changedPrompts, synopsisProse, scenarioProse, tracksAuthoring };
