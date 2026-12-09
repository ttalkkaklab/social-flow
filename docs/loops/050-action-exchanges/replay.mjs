// Replays the base build against this build over live boards (rubric criterion 4).
//
//   git archive f1e38cba server/dist server/package.json skills | tar -x -C "$base"
//   ln -s "$PWD/server/node_modules" "$base/server/node_modules"
//   HOME=$(mktemp -d) node --import ./server/test/isolate.mjs docs/loops/050-action-exchanges/replay.mjs "$base" "$PWD" /path/to/boards
//
// Each scenes.js is copied alone into a private directory, so no live episode is touched. Both
// builds then apply the same no-op dry run and hash every card's start-image basis. The script
// prints the writes only one build accepts, the basis hashes that differ, and what this build
// would report on those boards.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const [baseRoot, nextRoot, boards] = process.argv.slice(2);
if (!boards) throw new Error('usage: replay.mjs <base build root> <this build root> <directory of boards>');
const load = async root => ({
  storyboard: await import(pathToFileURL(path.join(root, 'server/dist/storyboard.js')).href),
  basis: await import(pathToFileURL(path.join(root, 'server/dist/shot-image-basis.js')).href),
});
const base = await load(baseRoot), next = await load(nextRoot);
const action = createRequire(import.meta.url)(path.join(nextRoot, 'skills/storyboard/references/action-exchanges.js'));

const files = [];
const walk = dir => {
  let entries = [];
  try { entries = fs.readdirSync(dir, {withFileTypes:true}); } catch { return; }
  for (const entry of entries) {
    if (entry.name === 'node_modules') continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (entry.name === 'scenes.js') files.push(file);
  }
};
walk(boards);

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'action-replay-'));
const outcome = (build, dir) => {
  try {
    const board = build.storyboard.readBoard(dir);
    const result = build.storyboard.applyStoryboard({path:dir, expectedSha256:board.sha256, draft:true, dryRun:true});
    const bad = result.findings.filter(finding => finding.level === 'bad').map(finding => finding.code ?? finding.what.split(':')[0]);
    return bad.length ? 'bad: ' + [...new Set(bad)].sort().join(', ') : 'accepted';
  } catch (error) { return 'refused: ' + String(error.message).split(':')[0].slice(0, 80); }
};
const bases = (build, dir) => {
  try {
    const {win} = build.storyboard.readBoard(dir);
    return (win.SCENES ?? []).map(card => {
      try { return build.basis.startImageBasis(card, win.FORMAT, build.basis.sceneImageDirection(win, card)); }
      catch (error) { return 'error: ' + String(error.message).slice(0, 60); }
    });
  } catch { return []; }
};

const report = {boards:files.length, unreadable:0, newlyRefused:[], newlyAccepted:[], basisChanged:[], held:{}, heldScenes:[]};
for (const [index, file] of files.entries()) {
  const dir = path.join(scratch, String(index), 'storyboard');
  fs.mkdirSync(dir, {recursive:true});
  fs.copyFileSync(file, path.join(dir, 'scenes.js'));
  const before = outcome(base, dir), after = outcome(next, dir);
  if (before !== after) (before === 'accepted' ? report.newlyRefused : report.newlyAccepted).push({file, base:before, next:after});
  const old = bases(base, dir), current = bases(next, dir);
  if (!old.length && !current.length) report.unreadable++;
  if (JSON.stringify(old) !== JSON.stringify(current)) report.basisChanged.push(file);
  try {
    const {win} = next.storyboard.readBoard(dir);
    for (const scene of win.STRUCTURE?.scenes ?? []) {
      const issue = action.sceneIssue(scene, (win.SCENES ?? []).filter(card => card.scene === scene.no));
      if (!issue) continue;
      report.held[issue.code] = (report.held[issue.code] ?? 0) + 1;
      report.heldScenes.push(path.relative(boards, file) + ' S' + scene.no + ' ' + issue.what.slice(0, 160));
    }
  } catch { /* counted as unreadable above */ }
}
fs.rmSync(scratch, {recursive:true, force:true});
const verbose = process.env.REPLAY_VERBOSE === '1';
console.log(JSON.stringify({...report, heldScenes:verbose ? report.heldScenes : report.heldScenes.length}, null, 2));
process.exitCode = report.newlyRefused.length || report.basisChanged.length ? 1 : 0;
