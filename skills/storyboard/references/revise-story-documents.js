#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { storyStageFindings, savedSynopsis, sameStoryStages } = require('../../_shared/episode-authoring/synopsis-plan.js');
const { checkPath } = require('./check-scenario.js');
const { synopsisProse, tracksAuthoring } = require('../../_shared/episode-authoring/index.js');
const { validate } = require('./review-localization.js');
const { version } = require('../../../.claude-plugin/plugin.json');

const documents = new Set(['story-stages.json', 'synopsis.md', 'scenario.md', 'storyboard.md', 'script.md', 'review-localization.json', 'story-cycles.json']);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const validHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

function readDocument(file) {
  const info = fs.lstatSync(file, {throwIfNoEntry:false});
  if (!info) return {sha256:null, mode:0o644};
  if (!info.isFile()) throw Error('Expected a regular file: ' + file);
  return {sha256:digest(fs.readFileSync(file)), mode:info.mode & 0o777};
}

function prepare(directory, request) {
  if (!request || (request.expectedStoryboardSha256 !== null && !validHash(request.expectedStoryboardSha256)) || !Array.isArray(request.documents) || !request.documents.length)
    throw Error('Supply expectedStoryboardSha256 and at least one document');
  const boardSha256 = readDocument(path.join(directory, 'scenes.js')).sha256;
  if (boardSha256 !== request.expectedStoryboardSha256) throw Error('head_moved: reread the storyboard');
  const synopsisFile = path.join(directory, 'synopsis.md');
  if (Object.hasOwn(request, 'expectedSynopsisSha256')) {
    const expected = request.expectedSynopsisSha256;
    if (expected !== null && !validHash(expected)) throw Error('Supply a SHA-256 or null for expectedSynopsisSha256');
    const current = readDocument(synopsisFile).sha256;
    const submitted = request.documents.find(doc => doc?.name === 'synopsis.md');
    const sameDraft = typeof submitted?.content === 'string' && digest(submitted.content) === current;
    if (current !== expected && !sameDraft)
      throw Error('head_moved: reread the synopsis before saving the detailed story');
  }
  if (boardSha256 === null && request.documents.some(doc => !['story-stages.json', 'synopsis.md', 'scenario.md'].includes(doc?.name)))
    throw Error('Create the story documents before revising the board documents');
  if (request.documents.some(doc => doc?.name === 'scenario.md') && !request.documents.some(doc => doc?.name === 'synopsis.md')) {
    const episode = path.dirname(directory), state = path.join(episode, '.work', 'production-workflow.json');
    const saved = fs.existsSync(state) ? JSON.parse(fs.readFileSync(state, 'utf8')).authoring : undefined;
    const ordered = tracksAuthoring(episode, saved);
    if ((boardSha256 === null || ordered) && (!readDocument(synopsisFile).sha256 || !synopsisProse(fs.readFileSync(synopsisFile, 'utf8'))))
      throw Error('authoring_out_of_order: save the synopsis draft before the detailed story');
    if (ordered && !validHash(request.expectedSynopsisSha256))
      throw Error('expected_revision_required: pass the SHA-256 of the synopsis expanded by this writer');
  }
  const planned = request.documents.find(doc => doc?.name === 'story-stages.json');
  const writingProse = request.documents.some(doc => ['synopsis.md','scenario.md'].includes(doc?.name));
  if (planned && writingProse) throw Error('story_stages_first: save the five story stages before submitting prose');
  let plan;
  if (planned || writingProse) {
    const file = path.join(directory, 'story-stages.json');
    const head = readDocument(file).sha256;
    if (writingProse && !head) throw Error('story_stages_required: save lack, goal, obstacle, choice and change before writing prose');
    if (writingProse && request.expectedStoryStagesSha256 !== head)
      throw Error('head_moved: pass the current expectedStoryStagesSha256 from story_read');
    plan = JSON.parse(planned ? planned.content : fs.readFileSync(file, 'utf8'));
    const findings = storyStageFindings(plan);
    if (findings.length) throw Error(findings[0].code + ': ' + findings[0].what);
  }
  const seen = new Set(), warnings = [];
  const rows = request.documents.map(doc => {
    if (!doc || !documents.has(doc.name) || seen.has(doc.name)) throw Error('Unknown or duplicate document name');
    seen.add(doc.name);
    if ((!validHash(doc.expectedSha256) && doc.expectedSha256 !== null) || typeof doc.content !== 'string' || !doc.content.trim() || doc.content.includes('\0'))
      throw Error(doc.name + ' needs nonempty text and expectedSha256 (null for a new file)');
    const file = path.join(directory, doc.name), before = readDocument(file), afterSha256 = digest(doc.content);
    if ((doc.requireOriginal || before.sha256 !== afterSha256) && before.sha256 !== doc.expectedSha256)
      throw Error('head_moved: reread ' + doc.name);
    if (doc.name === 'synopsis.md' && !synopsisProse(doc.content))
      throw Error('synopsis.md needs a prose draft');
    if (doc.name === 'synopsis.md') {
      const result = savedSynopsis(doc.content,{archived:before.sha256 === afterSha256});
      if (before.sha256 !== afterSha256 && !result.presentation &&
          (result.option?.returnPlan !== undefined || /"returnPlan"\s*:/.test(doc.content)))
        throw Error('invalid_return_plan: '+result.findings.map(f=>f.where+' '+f.what).join(' / '));
      if (result.presentation && !result.option.storyStages && before.sha256 !== afterSha256)
        throw Error('story_stages_required: check the submitted synopsis with the current five properties');
      if (result.option?.storyStages && !sameStoryStages(result.option.storyStages,plan))
        throw Error('story_stages_changed: the submitted synopsis uses a different stage plan');
      warnings.push(...result.findings.map(f => ({...f,level:'warn'})));
      if (!request.documents.some(entry => entry.name === 'scenario.md'))
        warnings.push(...require('../../_shared/episode-authoring/story-promises.js').episodeCoverage(directory,
          {synopsis:doc.content,scenario:null}).findings);
    }
    if (doc.name === 'scenario.md') {
      if (!request.documents.some(entry => entry.name === 'synopsis.md') && fs.existsSync(synopsisFile)) {
        const selected = savedSynopsis(fs.readFileSync(synopsisFile, 'utf8')).option?.storyStages;
        if (selected && !sameStoryStages(selected,plan)) throw Error('story_stages_changed: update the synopsis before its detailed story');
      }
      const checked = checkPath(file, {authoring:true, draft:true, source:doc.content,
        synopsisSource:request.documents.find(entry => entry.name === 'synopsis.md')?.content});
      if (checked.violations) throw Error(checked.findings.filter(f => f.level === 'bad').map(f => f.what).join('\n'));
      warnings.push(...checked.findings);
    }
    if (doc.name === 'review-localization.json') validate(JSON.parse(doc.content));
    if (doc.name === 'story-cycles.json') {
      const board = require('../../autoproduce/references/cost-preview.js').readScenes(path.join(directory,'scenes.js'));
      if (require('./story-sequences.js').unified(board)) throw Error('sequence_conflict: edit STRUCTURE.sequences with storyboard_sequence');
      const {validateCycles,cycleTiming} = require('./story-cycles.js');
      const plan = JSON.parse(doc.content);
      const missing = validateCycles(plan, board);
      warnings.push(...cycleTiming(directory,board,plan.cycles).findings.map(f=>({...f,level:'warn'})));
      if (missing.length) warnings.push({level:'warn', code:'cycle_viewer_intent', shots:missing});
    }
    return {name:doc.name, file, beforeSha256:before.sha256, afterSha256, mode:before.mode, content:doc.content};
  });
  return {boardSha256, warnings, rows};
}

function writeChanges(directory, changed) {
  const staging = fs.mkdtempSync(path.join(directory, '.story-documents-'));
  const committed = [];
  try {
    for (const row of changed) {
      const staged = path.join(staging, row.name);
      if (row.beforeSha256 !== null) fs.copyFileSync(row.file, staged + '.before', fs.constants.COPYFILE_FICLONE);
      fs.writeFileSync(staged, row.content, {mode:row.mode});
      if (row.beforeSha256 !== null) fs.chmodSync(staged, row.mode);
    }
    for (const row of changed) {
      fs.renameSync(path.join(staging, row.name), row.file);
      committed.push(row);
    }
  } catch (error) {
    for (const row of committed.reverse()) {
      if (row.beforeSha256 === null) fs.unlinkSync(row.file);
      else fs.renameSync(path.join(staging, row.name + '.before'), row.file);
    }
    throw error;
  } finally {
    fs.rmSync(staging, {recursive:true, force:true});
  }
}

// Read inside the directory lock. A preview's afterSha256 belongs to the draft.
function storyReceipt(directory, boardSha256) {
  const receipt = {boardSha256,sha256:boardSha256};
  try {
    for (const [key,file] of [['storyStages','story-stages.json'],['synopsis','synopsis.md'],['detail','scenario.md']])
      receipt[key+'Sha256'] = readDocument(path.join(directory,file)).sha256;
    const file = path.join(directory,'scenes.js');
    const board = boardSha256 === null ? {} :
      require('../../_shared/scenes-vm.js').evaluateWindowScript(fs.readFileSync(file,'utf8'),{filename:file});
    const {storyRevision,boardRevision} = require('../../_shared/episode-authoring/index.js').episodeAuthoring(directory,board);
    Object.assign(receipt,{storyRevision,boardRevision});
  } catch (error) { receipt.receiptWarning = error.message; }
  return receipt;
}

function runLocked(directory, dryRun) {
  try {
    const request = JSON.parse(fs.readFileSync(0, 'utf8'));
    const {boardSha256, warnings, rows} = prepare(directory, request);
    const changed = rows.filter(row => row.beforeSha256 !== row.afterSha256);
    if (!dryRun && changed.length) writeChanges(directory, changed);
    const files = rows.map(({file, beforeSha256, afterSha256}) => ({
      path:file, beforeSha256, afterSha256,
      status:beforeSha256 === afterSha256 ? 'current' : dryRun ? 'wouldWrite' : 'written',
    }));
    process.stdout.write(JSON.stringify({pluginVersion:version, ...storyReceipt(directory,boardSha256),
      written:!dryRun && changed.length>0, dryRun, files, warnings}) + '\n');
  } catch (error) {
    let receipt;
    try { receipt = storyReceipt(directory,readDocument(path.join(directory,'scenes.js')).sha256); }
    catch (reason) { receipt = {receiptWarning:reason.message}; }
    fail(error,receipt);
  }
}

function fail(error,receipt) {
  process.stderr.write(JSON.stringify({error:error.message,...receipt}) + '\n');
  process.exitCode = 1;
}

if (require.main === module) {
  try {
    const [board, input, option, ...extra] = process.argv.slice(2);
    if (!board || !input || (option !== undefined && option !== '--dry-run') || extra.length)
      throw Error('Usage: revise-story-documents.js <storyboard directory> <request.json|-> [--dry-run]');
    const directory = fs.realpathSync(board);
    if (path.basename(directory) !== 'storyboard' || !fs.statSync(directory).isDirectory())
      throw Error('Supply the canonical episode storyboard directory');
    const bytes = fs.readFileSync(input === '-' ? 0 : input);
    // Hold the same directory flock as storyboard_apply throughout validation and rename.
    // The inherited descriptor closes automatically if the process is interrupted.
    const lock = [
      'import fcntl, os, sys',
      'directory = os.open(sys.argv[1], os.O_RDONLY)',
      'fcntl.flock(directory, fcntl.LOCK_EX)',
      'os.set_inheritable(directory, True)',
      'os.execv(sys.argv[2], sys.argv[2:])',
    ].join('\n');
    const entry = 'require(process.argv[1]).runLocked(process.argv[2], process.argv[3] === "preview")';
    const child = spawnSync('python3', ['-c',lock,directory,process.execPath,'-e',entry,__filename,directory,option ? 'preview' : 'write'],
      {input:bytes, stdio:['pipe','inherit','inherit']});
    if (child.error) throw child.error;
    process.exitCode = child.status ?? 1;
  } catch (error) {
    fail(error);
  }
}
module.exports = {prepare, runLocked};
