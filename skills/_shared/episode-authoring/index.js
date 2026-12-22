'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { hash, digest } = require('./revision.js');
const { synopsisProse, scenarioProse, scenarioDocument } = require('./story.js');
const { performanceRevision, cycleDocuments } = require('./storyboard.js');
const { changedPrompts } = require('./prompt.js');
const { savedSynopsis, readStoryStages, sameStoryStages } = require('./synopsis-plan.js');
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

function episodeAuthoring(dir, board = {}, saved = {}, {interactiveEvidence = false} = {}) {
  const synopsis = documentText(path.join(dir, 'synopsis.md')), scenario = documentText(path.join(dir, 'scenario.md'));
  const stageSource = documentText(path.join(dir, 'story-stages.json'));
  const stageData = readStoryStages(stageSource);
  const {storyStages} = stageData;
  const draft = synopsisProse(synopsis), {prose:detail, findings:dialogueFindings} = scenarioDocument(scenario);
  const reviewed = draft ? savedSynopsis(synopsis) : null;
  // The synopsis includes the selected plan. A later plan edit reopens the synopsis;
  // adding properties to an older reviewed story preserves its audience reading.
  const selectedPlan = reviewed?.option?.storyStages;
  const needsSynopsis = selectedPlan && !sameStoryStages(selectedPlan,storyStages);
  const storyRevision = draft && detail && !needsSynopsis ? digest([synopsis, scenario]) : null;
  const cycleHashes = cycleDocuments(dir,board);
  const boardRevision = board.SCENES?.length ? performanceRevision(dir,board,storyRevision,scenario,cycleHashes) : null;
  // A pinned draft loses its approval when the approved prefix changes.
  let memoryCurrent = true;
  if (scenario?.includes('"memory"') && scenario.includes('scenario-json')) {
    let pin;
    try { pin = require('../../storyboard/references/scenario-v2.js').readContract(scenario).memory; }
    catch { /* Scenario validation reports malformed contracts. */ }
    if (pin) {
      try { require('../character-memory.js').priorResolver(dir,pin); }
      catch { memoryCurrent = false; }
    }
  }
  const storyComplete = memoryCurrent && !!storyRevision && saved.story === storyRevision;
  const boardComplete = storyComplete && !!boardRevision && saved.storyboard === boardRevision;
  const tab = boardComplete ? 'prompt' : storyComplete ? 'storyboard' : 'story';
  const stage = tab === 'prompt' ? 'prompts' : tab; // Existing workflow records use the plural stage.
  return { tab, stage, ...stageData, nextTask: !storyStages && !storyComplete ? 'story_stages' : !draft || needsSynopsis ? 'synopsis' : !storyComplete ? 'detailed_story' : !boardComplete ? 'storyboard' : 'prompts',
    nextRole: tabs.find(entry => entry.id === tab).role,
    validatedRevisions: {story: storyComplete ? storyRevision : null, storyboard: boardComplete ? boardRevision : null},
    storyRevision, boardRevision, synopsis: (interactiveEvidence ? reviewed?.throughBeats : reviewed?.presentation) || draft, scenario: detail,
    documentHashes: {...cycleHashes, 'story-stages.json': stageSource === null ? null : hash(stageSource), 'synopsis.md': synopsis === null ? null : hash(synopsis), 'scenario.md': scenario === null ? null : hash(scenario)},
    ...(dialogueFindings.length ? {dialogueFindings} : {}),
    documents: [stageSource && 'story-stages.json', synopsis && 'synopsis.md', scenario && 'scenario.md'].filter(Boolean) };
}

module.exports = { tabs, episodeAuthoring, changedPrompts, synopsisProse, scenarioProse, tracksAuthoring };
