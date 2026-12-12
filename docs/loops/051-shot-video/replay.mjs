// Replays boards that never asked for shot video on one build, and prints what the build derives from them.
// Run it on the previous build and on this one, then diff the two outputs: they must not differ.
//
//   node docs/loops/051-shot-video/replay.mjs <build root> <mode> <boards.txt> > out.json
//
// <build root> is a checkout whose server/dist is built (git archive 8a191247 for the previous build).
// <boards.txt> lists one scenes.js path per line. Modes:
//   direction  the signed board direction and the authoring revisions of each board
//   reviews    the camera review packet of each scene of each episode that has reviews: status, revision and coverage
//   dry        the findings of a dry storyboard_apply with no change
//   plans      each saved video plan planned again from its stored request, with its plan id
// Nothing is written: plans are built with persist false, and the apply is a dry run.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const [ROOT, mode, listFile] = process.argv.slice(2);
const sha = value => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value) ?? 'undefined').digest('hex').slice(0, 16);
const { evaluateWindowScript } = require(ROOT + '/skills/_shared/scenes-vm.js');
const read = file => evaluateWindowScript(fs.readFileSync(file, 'utf8'), { filename: file });
const boards = fs.readFileSync(listFile, 'utf8').split('\n').filter(Boolean);
const out = {};
const attempt = fn => { try { return fn(); } catch (e) { return 'ERR ' + String(e.message).split('\n')[0].slice(0, 160); } };
if (mode === 'direction') {
  const { boardDirection } = require(ROOT + '/skills/_shared/episode-authoring/storyboard.js');
  const authoring = require(ROOT + '/skills/_shared/episode-authoring/index.js');
  for (const file of boards) {
    const win = attempt(() => read(file));
    if (typeof win === 'string') { out[file] = win; continue; }
    const dir = path.dirname(file), workflow = path.resolve(dir, '../.work/production-workflow.json');
    const saved = fs.existsSync(workflow) ? attempt(() => JSON.parse(fs.readFileSync(workflow, 'utf8')).authoring) : {};
    out[file] = { direction: attempt(() => sha(boardDirection(win))), authoring: attempt(() => sha(authoring.episodeAuthoring(dir, win, typeof saved === 'string' ? {} : saved ?? {}))) };
  }
} else if (mode === 'reviews') {
  const cr = await import(ROOT + '/server/dist/scene-camera-review.js');
  for (const file of boards) {
    const episode = path.resolve(path.dirname(file), '..');
    if (!fs.existsSync(path.join(episode, '.work/scene-camera-reviews'))) continue;
    const win = read(file);
    out[file] = Object.fromEntries((win.STRUCTURE?.scenes ?? []).map(scene => [scene.no, attempt(() => {
      const packet = cr.cameraReviewPacket(episode, win, scene.no);
      return [packet.status, packet.revision.slice(0, 12), packet.directionRevision.slice(0, 12), sha(packet.cameraCoverage), sha(packet.shots)].join(' ');
    })]));
  }
} else if (mode === 'dry') {
  const sb = await import(ROOT + '/server/dist/storyboard.js');
  for (const file of boards) {
    out[file] = attempt(() => { const r = sb.applyStoryboard({ path: file, dryRun: true });
      const codes = {}; for (const f of r.findings) { const key = f.level + ':' + (f.code ?? String(f.what).split(':')[0].slice(0, 48)); codes[key] = (codes[key] ?? 0) + 1; }
      return { findings: r.findings.length, sha: sha(r.findings.map(f => [f.level, f.code, f.where, f.what])), codes }; });
  }
} else if (mode === 'plans') {
  const vr = await import(ROOT + '/server/dist/video-routing.js');
  for (const file of boards) {
    const episode = path.resolve(path.dirname(file), '..'), plans = path.join(episode, '.work/video-routing/plans');
    if (!fs.existsSync(plans)) continue;
    out[file] = {};
    for (const name of fs.readdirSync(plans).filter(n => n.endsWith('.json')).sort()) {
      const saved = JSON.parse(fs.readFileSync(path.join(plans, name), 'utf8'));
      if (saved.sceneNo === undefined) continue;
      const key = saved.sceneNo + (saved.part ? '-' + saved.part : '') + ' ' + saved.requestId;
      out[file][key] = attempt(() => { const plan = vr.planVideo({ episode, sceneNo: saved.sceneNo, ...(saved.part ? { part: saved.part } : {}), requestId: saved.requestId,
        args: saved.sourceArgs ?? {}, ...(saved.purpose ? { purpose: saved.purpose } : {}), ...(saved.basedOnRequestId ? { basedOnRequestId: saved.basedOnRequestId } : {}),
        ...(saved.changeNote ? { changeNote: saved.changeNote } : {}), ...(saved.maxCostUsd === undefined ? {} : { maxCostUsd: saved.maxCostUsd }) }, false);
        return plan.id.slice(0, 16) + (plan.id === saved.id ? ' =saved' : '') + ' ' + sha(plan.promptGuidance?.advice ?? []); });
    }
  }
}
console.log(JSON.stringify(out, null, 1));
