/** What stands between a shot, or a whole storyboard, and its next step. This module only reads. */
import { createRequire } from 'node:module';
import { basename, dirname, join } from 'node:path';
import { assetCoverage } from './asset-coverage.js';
import { cameraInspection } from './scene-camera-review.js';
import { checkShotRun, composedWordsIssue } from './shot-composition.js';
import { pictureSlots, savedPictureGap, stagedPreview } from './shot-image-basis.js';
import { actingRequired, requireActingDirections } from './video-prompt.js';
import { sceneTimingContext } from './timing-check.js';
import { intentMessage, missingDirections } from './viewer-intent.js';
const load = createRequire(import.meta.url);
const reference = (name) => load('../../skills/storyboard/references/' + name + '.js');
/** Repair order. A later stage reads what an earlier one settles. */
const REPAIRS = {
    story: 'Finish the story and complete it with production_workflow authoringStage:"story" and an independent decisionRead.',
    outline: 'Correct the named field with story_sequence, story_scene, story_shot or shot_characters.',
    direction: 'Direct the shot with storyboard_shot, or shot_icons for its camera move.',
    timing: 'Set the duration or the edit with storyboard_apply shotPatches.',
    performance: 'Compare storyboard_read scenarioContinuity with the board, then correct the event, line or shot where they part.',
    staging: 'Bind the staging, then render still sheets with location_manage action:"animatic", clips:"none" and the shotId or sceneNo.',
    assets: 'Register the sheet or link it to the shot with storyboard_apply.',
    wording: 'Reword the named board field so it agrees with the planned camera move.',
    pictures: 'Restore the pinned file. Otherwise draw this slot again from the current guide under the existing authorization.',
    camera: 'Correct the named direction, then run scene_camera_review action:"prepare".',
    handoff: 'Give an independent reader the current revision. A shot exception covers one changed shot and both of its joins.',
    request: 'Read the refusal of the actual call. It lists what that request still needs.',
};
const STAGES = Object.keys(REPAIRS);
/** Turn a gate that throws into a finding. Its message stays whole. */
export function caught(run, target = {}) {
    try {
        run();
        return [];
    }
    catch (error) {
        return [{ ...target, what: error.message }];
    }
}
export function row(stage, found) {
    const code = found.code ?? /^([a-z][a-z0-9]*(?:_[a-z0-9]+)+)\b/.exec(found.what)?.[1] ?? stage + '_blocked';
    const scope = found.scope ?? (found.shotId ? 'shot' : found.sceneNo === undefined ? 'board' : 'scene');
    return { next: REPAIRS[stage], kind: 'blocker', ...found, scope, stage, code };
}
/** Clock, pacing and knowledge findings name a shot, a sequence, an event or a file in `where`. */
export function clockRows(stage, board, findings = []) {
    return findings.filter(f => f.level === 'bad').map(({ code, where, what }) => {
        const card = board.SCENES?.find(c => c.id === where);
        const sequence = !card && board.STRUCTURE?.sequences?.some(q => q.id === where);
        return row(stage, { code, what: code + ' ' + where + ' ' + what,
            ...(card ? { shotId: where, sceneNo: card.scene } : sequence ? { scope: 'sequence', field: 'STRUCTURE.sequences.' + where } : { field: where }) });
    });
}
/** Repair order first, then playback. The same finding in the same place appears once. */
export function ordered(board, rows) {
    const cards = board.SCENES ?? [];
    const at = (r) => r.shotId ? cards.findIndex(c => c.id === r.shotId) :
        r.sceneNo === undefined ? -1 : cards.findIndex(c => c.scene === r.sceneNo);
    const unique = new Map(rows.map(r => [JSON.stringify([r.scope, r.shotId, r.scope === 'shot' ? undefined : r.sceneNo, r.field, r.code, r.what]), r]));
    const list = [...unique.values()].sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) || at(a) - at(b));
    // A review or an open question waits for the first repair that reaches it.
    return list.map(r => {
        if (r.after || r.kind !== 'review' && r.kind !== 'unknown')
            return r;
        const first = list.find(b => b.kind === 'blocker' && (r.scope === 'board' || b.scope === 'board' || b.scope === 'sequence' ||
            (r.shotId && b.shotId ? b.shotId === r.shotId : b.sceneNo === r.sceneNo)));
        return first ? { ...r, after: first.code } : r;
    });
}
/** Reuse within one inspection of one board. Never keep it across calls. */
export function inspection(episode, board, handoff) {
    let timings;
    return { handoff, camera: cameraInspection(episode, board), timings: () => timings ??= sceneTimingContext(board, episode) };
}
function flowShot(episode, board, card) {
    try {
        const video = load('../../skills/_shared/video-selection.js').readVideoSnapshot(episode)?.config.models.video;
        const { engine, host, model } = reference('production-mode').resolveVideoChoice(board.PRODUCTION ?? {}, card, video).selection;
        return engine === 'host' && (host === 'google-flow' || String(model).startsWith('google-flow'));
    }
    catch {
        return false;
    } // An unreadable choice is reported where the video is planned.
}
/** Every independent check of one shot. The real call still revalidates all of them. */
export function shotReadiness(episode, board, shotId, context = inspection(episode, board)) {
    const card = board.SCENES?.find(c => c.id === shotId);
    if (!card)
        throw Error('readiness_scope: unknown shot ' + shotId);
    const dir = join(episode, 'storyboard'), sceneNo = card.scene, target = { shotId, sceneNo };
    const scene = board.STRUCTURE?.scenes.find(s => s.no === sceneNo);
    const rows = [];
    const add = (stage, ...found) => rows.push(...found.map(f => row(stage, { ...target, ...f })));
    if (scene) {
        add('timing', ...caught(() => {
            const timing = context.timings();
            checkShotRun(board, scene.no, shotId, timing.rows, false, timing);
        }));
        const missing = reference('action-exchanges').missingShots(scene, (board.SCENES ?? []).filter(c => c.scene === sceneNo));
        if (missing.length)
            add('outline', { scope: 'scene', shotId: undefined, code: 'action_shot_missing',
                what: 'action_shot_missing: scene ' + sceneNo + ' has no shot for ' + missing.join(', ') + '.' });
    }
    const policy = reference('story-pacing').cyclePolicy(dir);
    if (policy || reference('story-sequences').unified(board))
        rows.push(...clockRows('timing', board, reference('story-cycles').readCycles(dir, board, undefined, undefined, policy ? undefined : [shotId]).findings));
    if (missingDirections(board, [card]).length)
        add('direction', { what: intentMessage });
    if (reference('shot-video').missingCameraWork(board, sceneNo).includes(shotId))
        add('direction', { field: 'shot.cameraWork', what: 'shot_camera_required: state the camera work of ' + shotId + '. A held frame is camera.static with its reason.' });
    add('direction', ...caught(() => requireActingDirections([card])));
    // Branding and prerecorded cards take no staged picture of their own.
    const mode = scene?.render?.mode ?? card.shot?.render?.mode;
    if (!['broll', 'outro'].includes(card.type ?? '') && (!mode || mode === 'still_camera' || mode === 'generated_video')) {
        const locations = reference('location-assets');
        const sites = caught(() => locations.requireSites(board, dir, [shotId]));
        add('staging', ...sites);
        if (sites.length)
            add('staging', { kind: 'unknown', code: 'blender_previz_required', after: row('staging', sites[0]).code,
                what: 'blender_previz_required: the sheet of ' + shotId + ' cannot be judged before its set.' });
        else
            add('staging', ...caught(() => locations.requireStoryboardPreviz(board, dir, sceneNo, shotId)));
        const [assets] = assetCoverage(board, dir, [shotId]).reports;
        const excluded = Object.keys(card.visual?.assetReview?.excluded ?? {});
        for (const issue of assets?.issues ?? [])
            add('assets', { code: 'asset_coverage_required', what: 'asset_coverage_required: ' + shotId + ' ' + issue,
                ...(issue.includes('assetReview.basis') && { field: 'visual.assetReview.basis', next: 'Inspect the props, outfits and background of ' + shotId +
                        ' first' + (excluded.length ? ', and confirm the saved exclusions ' + excluded.join(', ') : '') +
                        '. Then save shotPatches:[{id:"' + shotId + '",patch:{visual:{assetReview:{basis:"' + assets.basis + '"}}}}].' }) });
        if (stagedPreview(card))
            for (const { key, file } of pictureSlots(board, card)) {
                const gap = savedPictureGap(board, card, key, file, dir);
                if (gap)
                    add('pictures', { kind: 'advice', code: 'staged_picture_required', field: 'visual.stagedPictures.' + key,
                        what: 'staged_picture_required: ' + file + ' cannot be edited or animated from slot ' + key + ': ' + gap + '.' });
            }
        const camera = context.camera(sceneNo, shotId);
        // The compiler meets these words on submission. New Flow work cannot pass them.
        const words = scene && reference('shot-moments').composed(board) && reference('shot-video').isGeneratedShot(scene, card) && composedWordsIssue(scene, card);
        const drafted = card.videoDirection?.prompt || card.visual?.video?.prompt || camera.status !== 'missing';
        if (words)
            add('wording', { kind: !drafted && flowShot(episode, board, card) ? 'blocker' : 'advice', what: words });
        add('camera', ...camera.problems.map(what => ({ what })));
        if (camera.status !== 'ready')
            add('camera', { kind: 'review', code: 'camera_review_required',
                what: 'camera_review_required: the camera review of ' + shotId + ' in scene ' + sceneNo + ' is ' + camera.status + '.' + (camera.reason ? ' ' + camera.reason : '') });
    }
    const refused = context.handoff ? caught(() => context.handoff([shotId])) :
        [{ what: 'authoring_handoff: read production_workflow status for the current handoff.', kind: 'unknown' }];
    for (const { what, kind } of refused) {
        const known = rows.find(r => r.kind === 'blocker' && what.startsWith(r.code));
        const review = /\b(?:cut|cycle)_review_required\b/.exec(what)?.[0];
        add('handoff', known ? { kind: 'unknown', code: 'authoring_handoff', after: known.code,
            what: 'authoring_handoff: the handoff of ' + shotId + ' cannot be judged before ' + known.code + '.' } :
            { what, kind: kind ?? (review ? 'review' : 'blocker'), ...(review && { code: review }) });
    }
    return rows;
}
/** Run one picture request. If it is refused, keep that refusal first and add what else stops the same shot.
 * Every picture call passes these checks except the acting of a line, which waits for the video. */
export function explained(boardDir, board, shotId, run, handoff) {
    try {
        return run();
    }
    catch (error) {
        if (error instanceof Error && basename(boardDir) === 'storyboard')
            try {
                const episode = dirname(boardDir), win = board();
                if (win.SCENES?.filter(c => c.id === shotId).length === 1) {
                    const seen = new Set(), more = ordered(win, shotReadiness(episode, win, shotId, inspection(episode, win, handoff)))
                        .filter(r => (r.kind === 'blocker' || r.kind === 'review') && !error.message.includes(r.code) && r.code !== actingRequired && !seen.has(r.what) && seen.add(r.what));
                    if (more.length)
                        error.message += '\nAlso open on ' + shotId + ':\n' + more.map((r, i) => '- ' + r.what + (more[i + 1]?.next === r.next ? '' : '\n  Next: ' + r.next)).join('\n');
                }
            }
            catch { /* The refusal itself stands. */ }
        throw error;
    }
}
