import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import { routingHash } from './routing-files.js';
const loadIntentContract = createRequire(import.meta.url);
const generated = (scene, card) => loadIntentContract('../../skills/storyboard/references/shot-video.js').isGeneratedShot(scene, card) &&
    !loadIntentContract('../../skills/storyboard/references/render-routing.js').suppliedFootage(card);
const clean = (value) => typeof value === 'string' ? value.normalize('NFC').toLowerCase().replace(/[\s\p{P}]+/gu, '') : '';
const usable = (s) => !!s && !/^(?:tbd|todo|none|null|na|미정|없음|placeholder|unknown|test|\d+)$/.test(s);
export function intentKey(card, scene) {
    const { feel, info } = card.shot ?? {};
    const emotion = clean(feel);
    if (!card.id || !usable(emotion) || !usable(clean(info)) ||
        [info, card.summary, scene?.turn, scene?.event, card.visual?.camera?.view?.subject].some(v => clean(v) === emotion))
        return;
    return createHash('sha256').update(JSON.stringify([card.id, feel, info])).digest('hex');
}
export const intentMessage = 'viewer_intent_required: first save only scene, summary, feel (viewer expectation) and info (visible evidence) with storyboard_shot. Then direct the saved shot ID.';
export function readyIntent(card, scene) {
    const key = intentKey(card, scene);
    return !!key && card.shot?.intentKey === key && card.shot?.directedFor === key;
}
export function managed(board) {
    const story = board.STORY;
    return !!story?.shotVideoVersion || story?.authoring === 'story-first';
}
export function missingDirections(board, cards) {
    if (!managed(board))
        return [];
    return cards.filter(card => {
        const scene = board.STRUCTURE?.scenes.find(s => s.no === card.scene);
        return generated(scene, card) && !readyIntent(card, scene);
    });
}
export function requireDirection(board, cards) {
    const missing = missingDirections(board, cards);
    if (missing.length)
        throw new Error(intentMessage + ' ' + missing.map(c => c.id).join(', '));
}
function direction(card) {
    const { feel, info, intentKey, directedFor, render, ...plan } = card?.shot ?? {};
    const v = card?.visual;
    return routingHash([plan, card?.moments, card?.boundaryBefore, card?.timeline, card?.performance,
        card?.narration?.map(l => l.acting).filter(Boolean) ?? [], v?.camera, v?.guideFrames?.filter(g => g.cameraAnchor || g.framing || g.momentIds) ?? [], v?.action, v?.expression, v?.lighting,
        v?.characterInputs, v?.composition, v?.blocking, v?.frames, card?.sound, card?.openingSound, card?.transitionCue]);
}
function sceneDirection(s) {
    const v = s?.videoDirection;
    const defaults = Object.entries(s?.directionDefaults ?? {}).filter(([, value]) => Array.isArray(value) ? value.length : !!value);
    return [defaults.length ? defaults : undefined, v?.camera, v?.action, v?.sound, v?.prompt, v?.openingPositions?.length ? v.openingPositions : undefined];
}
// Compare against the previous file, never against an earlier row of this request.
export function saveIntents(before, after) {
    if (!managed(after))
        return [];
    const errors = [];
    const changes = new Map();
    const priorCards = new Map(before.SCENES?.map(card => [card.id, card]));
    const reject = (where) => errors.push({ level: 'bad', code: 'viewer_intent_required', where, what: intentMessage });
    for (const scene of after.STRUCTURE?.scenes ?? []) {
        const oldScene = before.STRUCTURE?.scenes.find(s => s.no === scene.no);
        const sceneChange = !isDeepStrictEqual(sceneDirection(scene), sceneDirection(oldScene)) && sceneDirection(scene).some(Boolean);
        const cards = (after.SCENES ?? []).filter(c => c.scene === scene.no && generated(scene, c));
        if (sceneChange && !cards.length && (!scene.render || scene.render.mode === 'generated_video'))
            reject('scene ' + scene.no);
        for (const card of cards) {
            const old = priorCards.get(card.id);
            const key = intentKey(card, scene);
            const prior = key && old && key === intentKey(old, before.STRUCTURE?.scenes.find(s => s.no === old.scene)) && old.shot?.intentKey === key;
            const shotChange = direction(card) !== direction(old);
            const directed = shotChange || sceneChange;
            const revised = shotChange || sceneChange && (!isDeepStrictEqual(scene.directionDefaults, oldScene?.directionDefaults) ||
                scene.videoDirection?.action !== oldScene?.videoDirection?.action);
            const prompt = card.videoDirection?.prompt !== old?.videoDirection?.prompt || card.referenceImage !== old?.referenceImage ||
                !isDeepStrictEqual(card.visual?.video, old?.visual?.video) || !isDeepStrictEqual(card.visual?.imagePromptDrafts, old?.visual?.imagePromptDrafts);
            if ((!prior && (directed || prompt)) || (!key && (card.shot?.feel !== old?.shot?.feel || card.shot?.info !== old?.shot?.info)))
                reject(String(card.id));
            if (!card.shot)
                continue;
            const plan = { ...card.shot };
            changes.set(card, plan);
            delete plan.intentKey;
            delete plan.directedFor;
            if (key) {
                plan.intentKey = key;
                if (prior && (revised || old?.shot?.directedFor === key))
                    plan.directedFor = key;
            }
        }
    }
    if (!errors.length)
        for (const [card, plan] of changes)
            card.shot = plan;
    return errors;
}
