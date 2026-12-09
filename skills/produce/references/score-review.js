'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { evaluateWindowScript } = require('../../_shared/scenes-vm.js');
const { assetPath } = require('./check-production.js');
const { selectedRecording } = require('../../_shared/music-spotting.js');

const digestCache = new Map();
function hash(file) {
  const stat = fs.statSync(file, {bigint:true});
  const key = [stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join(':');
  if (digestCache.has(key)) return digestCache.get(key);
  const digest = createHash('sha256');
  const buffer = Buffer.alloc(256 * 1024);
  const fd = fs.openSync(file, 'r');
  try {
    let count;
    while ((count = fs.readSync(fd, buffer)) > 0) digest.update(buffer.subarray(0, count));
    const value = digest.digest('hex');
    if (digestCache.size >= 512) digestCache.clear();
    digestCache.set(key,value);
    return value;
  } finally { fs.closeSync(fd); }
}

function episodeFile(directory, file) {
  if (typeof file !== 'string' || !file.trim()) throw new Error('Expected a local media path');
  const resolved = fs.realpathSync(path.resolve(directory, file));
  if (!resolved.startsWith(fs.realpathSync(path.dirname(directory)) + path.sep) || !fs.statSync(resolved).isFile())
    throw new Error('Media is outside this episode');
  return resolved;
}

function read(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
function save(file, value) {
  const tmp = file + '.' + randomUUID();
  try {
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { flag:'wx' });
    fs.renameSync(tmp, file);
  } finally { fs.rmSync(tmp, {force:true}); }
}

// The editor exports its actual cue list and master digest at mixdown. This attests the
// manifest, never the absence of music in a native soundtrack or an acoustic listening result.
function playbackEvidence(board, directory) {
  const proofFile = directory && path.resolve(directory, '../output/video/delivery-proof.json');
  const hasProof = proofFile && fs.existsSync(proofFile);
  const video = board?.SB_DOC?.playback?.video || (hasProof && '../output/video/video.mp4');
  if (!video) return {status:'no_master'};
  if (!directory || !fs.existsSync(path.join(directory, 'score-export.json'))) {
    if (hasProof) {
      try {
        const proof = read(proofFile);
        const master = episodeFile(directory, video);
        if (proof.version !== 1 || proof.kind !== 'storyboard' || !proof.editCheckSha256 || !proof.assembledSha256 ||
            !Array.isArray(proof.music) || proof.outputs?.['video.mp4'] !== hash(master) ||
            proof.scenesSha256 !== hash(path.join(directory,'scenes.js'))) throw new Error('Delivery proof differs from the selected master or storyboard');
        if (!Array.isArray(board.MUSIC?.$timeline)) throw new Error('No authored score timeline for this master');
        const findings = require('./delivery-proof.js').scoreFindings(board.MUSIC,board.SCENES,proof,directory);
        if (findings.length) return {status:'mismatch',findings};
        if (proof.music.length && !proof.musicEdit) throw new Error('No frame clock for the delivered score');
        return {status:'manifest_matched', source:'standard_delivery', cues:proof.music};
      } catch (error) { return {status:'unverified', reason:error.message}; }
    }
    return {status:'unverified', reason:'No final editor cue manifest bound to this master'};
  }
  try {
    const manifest = read(path.join(directory, 'score-export.json'));
    const master = episodeFile(directory, video);
    if (manifest.masterSha256 !== hash(master)) throw new Error('The master has changed since the cue export');
    if (!Array.isArray(manifest.scoreCues) || !Array.isArray(manifest.clock) || !manifest.clock.length)
      throw new Error('Expected final scoreCues and a nonempty frame clock');
    const { compileTimeline, resolveTimeline, comparePlaybackScore } = require('./music-timeline.js');
    const seconds = Number(execFileSync('ffprobe', ['-v','error','-show_entries','format=duration','-of','csv=p=0',master], {encoding:'utf8'}));
    const last = manifest.clock.at(-1);
    const length = (Number(last[1]) + Number(last[2])) / manifest.fps;
    if (!Number.isFinite(seconds) || Math.abs(length - seconds) > 1 / manifest.fps + 0.03) throw new Error('Frame clock differs from master duration');
    if (!Array.isArray(board.MUSIC?.$timeline)) throw new Error('No authored score timeline for this master');
    const plan = compileTimeline(board.MUSIC, board.SCENES, () => undefined);
    const spans = resolveTimeline(plan, manifest.clock, manifest.fps, length);
    const findings = comparePlaybackScore(board.MUSIC, manifest.scoreCues, spans, manifest.fps, directory);
    return {status:findings.length ? 'mismatch' : 'manifest_matched', findings, masterSha256:manifest.masterSha256};
  } catch (error) { return {status:'unverified', reason:error.message}; }
}

function comparisonBasis(boardFile, from, to) {
  const directory = path.dirname(boardFile);
  const board = evaluateWindowScript(fs.readFileSync(boardFile,'utf8'));
  const start = board.SCENES.findIndex(s => s.id === from), end = board.SCENES.findIndex(s => s.id === to);
  if (start < 0 || end < start) throw new Error('Invalid comparison range');
  const sources = new Set(), slides = new Set();
  for (const shot of board.SCENES.slice(start, end + 1)) {
    const v = shot.visual || {};
    if (v.slide?.file) slides.add(assetPath(directory,v.slide.file));
    for (const file of [v.reuse?.clip, v.video?.clip, v.renderedFile, v.clip, v.frames?.start, v.bg,
      ...(v.video?.groupPlan?.groups || []).map(g => g.clip), ...(shot.narration || []).map(line => line.audio?.path)]) {
      if (file) sources.add(file);
    }
  }
  for (const cue of [...Object.values(board.MUSIC || {}), ...Object.values(board.SFX || {})]) {
    if (cue?.recording) selectedRecording(cue, directory);
  }
  const slideInputs = Object.assign({},...[...slides].map(file => require('./slide-render-proof.js').inputs(file)));
  return {boardSha256:hash(boardFile), ...(slides.size ? {slideInputs} : {}), takes:[...sources].map(file => [file, hash(assetPath(directory,file))])};
}

function writeComparison(boardFile, from, to, work) {
  const dir = path.dirname(boardFile);
  const media = ['off','on'].map(mode => {
    const relative = path.relative(dir,path.join(work,'music-' + mode + '.mov'));
    return {file:relative, sha256:hash(path.resolve(dir,relative))};
  });
  // The checked build includes the actual slide renders, source clips and speech used in the edit.
  const receipt = path.join(work,'build-plan-check.json');
  const inputs = fs.existsSync(receipt) ? {...read(receipt).mediaSha256} : {};
  for (const [planFile,field] of [['music-timeline.json','file'],['sfx-spans.json','assetPath']]) {
    const file = path.join(work,planFile);
    if (!fs.existsSync(file)) continue;
    for (const span of read(file).spans || []) {
      if (span[field]) {
        const source = path.resolve(work,span[field]);
        inputs[source] = span.sourceSha256 || hash(source);
      }
    }
  }
  // These are the card-timed cue lists actually consumed by the common mixer.
  // Older edit workspaces may retain the authored TSV without the resolved list.
  for (const [resolvedList, authoredList] of [['work/ambcue.list','amb.tsv'],['work/bgmcue.list','bgm.tsv']]) {
    if (authoredList === 'bgm.tsv' && fs.existsSync(path.join(work,'music-timeline.json'))) continue;
    const list = [resolvedList,authoredList].map(name => path.join(work,name)).find(file => fs.existsSync(file));
    if (!list) continue;
    inputs[list] = hash(list);
    for (const row of fs.readFileSync(list,'utf8').split(/\r?\n/)) {
      const source = row.split('\t')[1];
      if (!row.startsWith('#') && source && source !== '-') {
        const file = path.resolve(work,source);
        inputs[file] = hash(file);
      }
    }
  }
  const comparison = {from,to,basis:comparisonBasis(boardFile,from,to),inputs,media};
  verifyComparison(boardFile,comparison);
  save(path.join(work,'music-comparison.json'),comparison);
}

function verifyComparison(boardFile, comparison) {
  const dir = path.dirname(boardFile);
  if (JSON.stringify(comparison.basis) !== JSON.stringify(comparisonBasis(boardFile,comparison.from,comparison.to)))
    throw new Error('The storyboard, take or recording changed');
  for (const [file,expected] of Object.entries(comparison.inputs || {})) {
    if (hash(file) !== expected) throw new Error('A source used by the compared edit changed');
  }
  if (comparison.media?.length !== 2 || comparison.media.some(m => hash(path.resolve(dir,m.file)) !== m.sha256))
    throw new Error('The compared audio or picture changed');
}
function savedReviews(directory) {
  const file = path.join(directory,'score-listening.json');
  if (!fs.existsSync(file)) return [];
  const stored = read(file);
  return stored.reviews || [stored];
}

function listeningEvidence(directory) {
  if (!directory) return {status:'not_reviewed'};
  try {
    const reviews = savedReviews(directory).map(({comparison,choice,reason}) => {
      const info = {from:comparison.from, to:comparison.to, choice, reason};
      try {
        if (!['on','off'].includes(choice) || !reason?.trim()) throw new Error('Missing listening decision');
        verifyComparison(path.join(directory,'scenes.js'),comparison);
        return {...info,status:'reviewed'};
      } catch (error) { return {...info,status:'stale',detail:error.message}; }
    });
    if (!reviews.length) return {status:'not_reviewed'};
    return {...reviews.at(-1),status:reviews.some(row => row.status === 'stale') ? 'stale' : 'reviewed',reviews};
  } catch (error) { return {status:'stale', reason:error.message}; }
}

function recordListening(boardFile, comparison, choice, reason) {
  const directory = path.dirname(boardFile);
  verifyComparison(boardFile, comparison);
  const archive = path.join(directory,'.score-reviews');
  fs.mkdirSync(archive,{recursive:true});
  const media = comparison.media.map(item => {
    const file = path.join(archive,item.sha256 + '.mov');
    if (!fs.existsSync(file) || hash(file) !== item.sha256) {
      const tmp = file + '.' + randomUUID();
      try {
        fs.copyFileSync(path.resolve(directory,item.file),tmp,fs.constants.COPYFILE_FICLONE);
        if (hash(tmp) !== item.sha256) throw new Error('The preview changed while recording the listening decision');
        fs.renameSync(tmp,file);
      } finally { fs.rmSync(tmp,{force:true}); }
    }
    return {...item,file:path.relative(directory,file)};
  });
  const reviews = savedReviews(directory).filter(row => row.comparison.from !== comparison.from || row.comparison.to !== comparison.to);
  reviews.push({comparison:{...comparison,media},choice,reason});
  save(path.join(directory,'score-listening.json'),{reviews});
}
module.exports = {playbackEvidence, listeningEvidence, writeComparison};

if (require.main === module) {
  try {
    const [boardFile, comparisonFile, choice, ...words] = process.argv.slice(2);
    if (!['on','off'].includes(choice) || !words.join(' ').trim())
      throw new Error('Usage: score-review.js BOARD/scenes.js MUSIC-COMPARISON.json on|off "What changed for the viewer"');
    const comparison = read(comparisonFile);
    recordListening(boardFile, comparison, choice, words.join(' '));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
