import { createRequire } from 'node:module';
import { effectiveShotDirection } from './viewer-intent.js';
const load = createRequire(import.meta.url);
const VALID_SCALES = new Set(['els', 'ls', 'ws', 'fs', 'mfs', 'ms', 'mcu', 'cu', 'choker', 'ecu']);
const asScale = (value) => typeof value === 'string' && VALID_SCALES.has(value) ? value : undefined;
const trimText = (value) => typeof value === 'string' && value.trim() ? value.trim() : undefined;
export function normalizeTargetFormat(board) {
    const raw = trimText(board.FORMAT)?.toLowerCase();
    if (!raw)
        return 'unknown';
    if (/9x16|9:16|shorts|reels|vertical|tiktok/.test(raw))
        return 'shorts-9x16';
    if (/16x9|16:9|long|landscape|widescreen/.test(raw))
        return 'youtube-long-16x9';
    return 'unknown';
}
function isPhotographicShot(scene, card) {
    if (['broll', 'outro'].includes(card.type ?? ''))
        return false;
    const renderRouting = load('../../skills/storyboard/references/render-routing.js');
    if (renderRouting.suppliedFootage(card))
        return false;
    const mode = scene?.render?.mode ?? card.shot?.render?.mode ?? 'generated_video';
    return mode === 'generated_video' || mode === 'still_camera';
}
function inferAuthoringStage(card, camera) {
    const hasDirection = Boolean(card.shot?.size ||
        (card.shot?.angle && card.shot.angle !== 'unset') ||
        card.shot?.cameraWork ||
        card.shot?.depth ||
        (camera.cameraTechnique && camera.cameraTechnique !== 'unset'));
    if (hasDirection && (card.shot?.directedFor || card.shot?.size))
        return 'directed';
    if (card.moments?.length || hasDirection || card.visual?.guideFrames?.length)
        return 'draft';
    return 'intent_only';
}
function extractClosingFraming(card) {
    const marks = card.visual?.guideFrames ?? [];
    const endGuide = marks.find(g => g.cameraAnchor === 'end' && g.referenceUse !== 'pose');
    const endSize = asScale(endGuide?.framing?.size);
    const landingCrop = trimText(card.shot?.landing?.crop);
    const landingSize = landingCrop
        ? asScale(landingCrop.toLowerCase().match(/\b(els|ls|ws|fs|mfs|ms|mcu|cu|choker|ecu)\b/)?.[1])
            ?? (/\bclose[- ]?up\b/i.test(landingCrop) ? 'cu' : undefined)
        : undefined;
    const size = endSize ?? landingSize;
    const subject = trimText(card.shot?.landing?.subject)
        ?? trimText(endGuide?.imageDirection?.evidence)
        ?? trimText(endGuide?.picture);
    return { ...(size ? { size } : {}), ...(subject ? { subject } : {}) };
}
function extractMoments(scene, card, beatMap, legacyPhase) {
    const marks = card.visual?.guideFrames ?? [];
    const nonPoseGuideFor = (momentId) => marks.find(g => g.referenceUse !== 'pose' && Array.isArray(g.momentIds) && g.momentIds.includes(momentId));
    if (Array.isArray(card.moments) && card.moments.length) {
        return card.moments.map((m, idx) => {
            const beat = m.beatKey ? beatMap.get(m.beatKey) : undefined;
            const guide = nonPoseGuideFor(m.id)
                ?? (idx === 0 ? marks.find(g => g.referenceUse !== 'pose' && (g.cameraAnchor === 'start' || (Array.isArray(g.triggers) && g.triggers.includes('opening')))) : undefined)
                ?? (idx === card.moments.length - 1 ? marks.find(g => g.referenceUse !== 'pose' && g.cameraAnchor === 'end') : undefined);
            const framingSize = asScale(guide?.framing?.size);
            const subjectId = trimText(guide?.framing?.subjectId);
            return {
                momentId: m.id || `m${idx}`,
                ...(m.beatKey ? { beatKey: m.beatKey } : {}),
                ...(beat?.action?.exchange ? { exchange: beat.action.exchange } : {}),
                ...(beat?.action?.phase ? { phase: beat.action.phase } : {}),
                visible: trimText(m.visible) ?? '',
                ...(trimText(m.actionCue?.response) ? { response: trimText(m.actionCue?.response) } : {}),
                ...(trimText(m.actionCue?.consequence) ? { consequence: trimText(m.actionCue?.consequence) } : {}),
                ...(guide && (framingSize || subjectId || guide.picture)
                    ? {
                        compositionFraming: {
                            ...(framingSize ? { size: framingSize } : {}),
                            ...(subjectId ? { subjectId } : {}),
                            ...(trimText(guide.picture) ? { picture: trimText(guide.picture) } : {}),
                        },
                    }
                    : {}),
                requiresRead: Boolean(m.requiresRead),
            };
        });
    }
    // Legacy single-moment fallback (boards without card.moments[])
    const visible = trimText(card.visual?.action) ?? trimText(card.summary) ?? trimText(card.title) ?? '';
    const openGuide = marks.find(g => g.referenceUse !== 'pose' && (g.cameraAnchor === 'start' || (Array.isArray(g.triggers) && g.triggers.includes('opening'))));
    const framingSize = asScale(openGuide?.framing?.size) ?? asScale(card.shot?.size);
    return [{
            momentId: 'opening',
            ...(card.pictureBeat ? { beatKey: card.pictureBeat } : {}),
            ...(legacyPhase?.exchange ? { exchange: legacyPhase.exchange } : {}),
            ...(legacyPhase?.phase ? { phase: legacyPhase.phase } : {}),
            visible,
            ...(framingSize ? { compositionFraming: { size: framingSize, ...(trimText(openGuide?.picture) ? { picture: trimText(openGuide?.picture) } : {}) } } : {}),
            requiresRead: false,
        }];
}
export function buildSequenceDirectingContext(board, scene, cards, cycleGroups = []) {
    const momentsMod = load('../../skills/storyboard/references/shot-moments.js');
    const exchangesMod = load('../../skills/storyboard/references/action-exchanges.js');
    const sceneDirMod = load('../../skills/storyboard/references/scene-direction.js');
    const isV2 = momentsMod.composed(board);
    const language = board.STORY?.language;
    const format = normalizeTargetFormat(board);
    const beatMap = new Map();
    for (const beat of scene?.pictureBeats ?? []) {
        if (beat?.key)
            beatMap.set(beat.key, beat);
    }
    const cycleByShot = new Map();
    for (const group of cycleGroups) {
        for (const id of group.shotIds)
            cycleByShot.set(id, group.cycleId);
    }
    const resolvedScene = typeof sceneDirMod.resolve === 'function' ? sceneDirMod.resolve(scene, cards) : undefined;
    const actionKind = trimText(scene?.videoDirection?.actionKind);
    const stagedAction = scene?.videoDirection?.stagedAction;
    const shots = cards.map((card, index) => {
        const shotId = card.id ?? `shot-${index + 1}`;
        const camera = effectiveShotDirection(scene, card);
        const legacyPhase = !card.moments?.length ? exchangesMod.phaseOf(card, scene) : undefined;
        const moments = extractMoments(scene, card, beatMap, legacyPhase);
        const hasExchange = moments.some(m => Boolean(m.phase || m.exchange));
        const hasInterval = Boolean(!hasExchange &&
            stagedAction &&
            actionKind &&
            ['solo', 'sustained', 'noncontact', 'ensemble'].includes(actionKind));
        const actionEvidence = hasExchange ? 'exchange' : hasInterval ? 'interval' : 'unknown';
        const marks = card.visual?.guideFrames ?? [];
        const openGuide = marks.find(g => g.referenceUse !== 'pose' && (g.cameraAnchor === 'start' || (Array.isArray(g.triggers) && g.triggers.includes('opening'))));
        const openingSize = asScale(openGuide?.framing?.size) ?? asScale(card.shot?.size) ?? asScale(camera.size);
        const closing = extractClosingFraming(card);
        const timing = momentsMod.reviewTiming(card, scene, language);
        const cw = card.shot?.cameraWork;
        const resolvedEntry = resolvedScene?.shots?.[index];
        return {
            shotId,
            index,
            sceneNo: card.scene ?? scene?.no,
            ...(cycleByShot.has(shotId) ? { cycleId: cycleByShot.get(shotId) } : {}),
            stage: inferAuthoringStage(card, camera),
            photographic: isPhotographicShot(scene, card),
            actionEvidence,
            ...(actionKind ? { actionKind } : {}),
            ...(openingSize ? { openingSize } : {}),
            ...(closing.size ? { closingSize: closing.size } : {}),
            ...(closing.subject ? { closingSubject: closing.subject } : {}),
            camera,
            ...(cw?.amplitude ? { cameraAmplitude: cw.amplitude } : {}),
            ...(resolvedEntry?.lineCrossing ? { lineCrossing: true } : {}),
            ...(resolvedEntry?.lineNeutral ? { lineNeutral: true } : {}),
            ...(trimText(card.shot?.feel) ? { feel: trimText(card.shot?.feel) } : {}),
            ...(trimText(card.shot?.info) ? { info: trimText(card.shot?.info) } : {}),
            ...(trimText(card.shot?.why) ? { why: trimText(card.shot?.why) } : {}),
            ...(trimText(card.shot?.cutRole) ? { cutRole: trimText(card.shot?.cutRole) } : {}),
            moments,
            seconds: typeof timing?.seconds === 'number' && Number.isFinite(timing.seconds) ? timing.seconds : null,
            card,
        };
    });
    return {
        format,
        isV2,
        ...(scene?.no !== undefined ? { sceneNo: scene.no } : {}),
        ...(stagedAction !== undefined ? { stagedAction } : {}),
        ...(actionKind ? { actionKind } : {}),
        cycleGroups,
        shots,
    };
}
