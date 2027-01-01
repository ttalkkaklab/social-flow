import { createRequire } from 'node:module';
import { z } from 'zod';
import { nonEnglishOutsideQuotes } from './prompt-language.js';
const load = createRequire(import.meta.url);
const visible = z.string().trim().min(1).refine(s => !nonEnglishOutsideQuotes(s), 'Write visible cues in English.');
export const imageDirectionSchema = z.object({
    evidence: visible.optional().describe('The detail the viewer should notice now, in English. Leave later discoveries out.'),
    focus: z.union([visible, z.array(visible).min(2).max(3)]).optional().describe('One sharp subject or two to three planes in order from near to far at this instant.'),
    expression: z.record(z.string().min(1), visible.nullable()).optional().describe('Visible cues by actor ID at this instant. Use hold to continue the last cue or null to clear it.'),
}).strict();
export function openingMark(card) {
    return card.visual?.guideFrames?.find(g => g.triggers?.includes('opening') || g.cameraAnchor === 'start');
}
export const isOpening = (mark) => !mark || mark.triggers?.includes('opening') || mark.cameraAnchor === 'start';
export function markDirection(card, mark) {
    const row = mark ?? openingMark(card);
    const index = row ? card.visual?.guideFrames?.indexOf(row) ?? -1 : -1;
    const cues = row?.imageDirection?.expression;
    // Only a deliberate hold depends on a previous picture. A null ends the chain.
    const held = Object.fromEntries(Object.entries(cues ?? {}).filter(([, v]) => v === 'hold').map(([id]) => {
        for (let i = index - 1; i >= 0; i--) {
            const previous = card.visual?.guideFrames?.[i]?.imageDirection?.expression?.[id];
            if (previous !== undefined && previous !== 'hold')
                return [id, previous];
        }
        const initial = card.visual?.expression;
        return [id, initial?.[id] ?? initial?.[JSON.stringify(id)] ?? null];
    }));
    return { row, held };
}
export function imageActing(card, mark, cast, drawn, hidden, warnings) {
    const { row, held } = markDirection(card, mark);
    const warn = (code, what) => warnings.push({ level: 'warn', where: card.id ?? 'shot', code, what: code + ': ' + what });
    const values = new Map();
    const raw = card.visual?.expression;
    const first = isOpening(row);
    if (first)
        for (const id of drawn) {
            const exact = raw?.[id], quoted = raw?.[JSON.stringify(id)];
            if (quoted !== undefined) {
                if (exact !== undefined && quoted !== exact)
                    throw new Error('shot_expression_conflict: resolve duplicate cues for ' + id);
                warn('shot_expression_quoted', 'Use the exact cast ID ' + id + ' without embedded quotes.');
            }
            if (exact || quoted)
                values.set(id, exact ?? quoted);
        }
    const direction = imageDirectionSchema.parse(row?.imageDirection ?? {});
    for (const [id, words] of Object.entries(direction.expression ?? {})) {
        if (!cast.includes(id))
            throw new Error('shot_expression_unknown: ' + id + ' is outside the cast of ' + card.id);
        if (!drawn.includes(id)) {
            if (words)
                warn('image_direction_unseen', id + ' has an acting cue outside the selected cast at this mark.');
            continue;
        }
        if (words === 'hold' && !held[id])
            throw new Error('shot_expression_hold: no earlier cue for ' + id);
        values.set(id, words === 'hold' ? held[id] : words);
    }
    const view = card.visual?.camera?.view;
    const detail = first && load('../../skills/storyboard/references/shot-view.js').detailOnly(card);
    const facialDetailCue = /\b(?:eyes?|pupils?|eyelashes?|tears?|gaze|lips?|mouth|brows?)\b/i.test(`${view?.subject ?? ''} ${view?.crop ?? ''}`);
    const visibleFaces = drawn.filter(id => {
        const regions = row?.visibleRegions?.filter(r => r.actor === id) ?? [];
        const hasFacialRegion = regions.some(r => ['face', 'eyes', 'mouth'].includes(r.part));
        const eyeOrMouthDetail = detail && (hasFacialRegion || (facialDetailCue && (!view?.subjectId || view.subjectId === id)));
        if (hidden.includes(id) || (detail && !eyeOrMouthDetail) || (first && (view?.viewerId === id || view?.mode === 'rear' && id === (view.subjectId ?? drawn[0]))))
            return false;
        if (hasFacialRegion || eyeOrMouthDetail)
            return true;
        const input = card.visual?.characterInputs?.find(p => p.character === id);
        if (input?.visibility && input.visibility !== 'face_visible')
            return false;
        return !((row?.visibleHands?.some(h => h.actor === id) || regions.length) &&
            !regions.some(r => r.part === 'head') && !row?.visibleSubjects?.includes(id) && row?.framing?.subjectId !== id);
    });
    for (const id of drawn)
        if (direction.expression?.[id] && !visibleFaces.includes(id))
            warn('image_direction_unseen', id + ' has no visible face here. Direct any visible gesture in evidence.');
    const missing = visibleFaces.filter(id => !values.has(id) && (first || direction.expression || row?.visibleRegions?.some(r => r.actor === id)));
    if (missing.length)
        warn('expression_missing', missing.join(', ') + ' has no visible acting cue. Direct the face or body at this instant.');
    const expressions = Object.fromEntries(visibleFaces.flatMap(id => values.get(id) ? [[id, values.get(id)]] : []));
    return { direction, expressions };
}
export function imageProjection(card, mark) {
    const row = mark ?? openingMark(card);
    const index = row && !isOpening(row) ? (card.visual?.guideFrames?.indexOf(row) ?? -1) + 1 : 0;
    const projection = load('../../skills/storyboard/references/screen-layout.js').projections(card)[index] ?? {};
    const view = card.visual?.camera?.view;
    const partial = row && (row.visibleHands?.length || row.visibleRegions?.length) && !row.visibleSubjects?.length && !row.framing;
    const detail = isOpening(row) && load('../../skills/storyboard/references/shot-view.js').detailOnly(card);
    const conflicts = (projection.conflicts ?? []).filter(id => !partial && !detail &&
        !(isOpening(row) && view?.mode === 'pov' && id === view.viewerId));
    const anchors = projection.anchors?.filter(p => p.kind !== 'head' ||
        (!projection.hidden?.includes(p.id) && !(isOpening(row) && (detail || view?.viewerId === p.id)) &&
            !(row?.visibleHands?.some(h => h.actor === p.id) && !row.visibleSubjects?.includes(p.id) &&
                !row.visibleRegions?.some(r => r.actor === p.id && ['face', 'eyes', 'head', 'mouth'].includes(r.part)))));
    return { imageText: projection.imageText, selected: projection.selected, lensMm: projection.lensMm, pitchDeg: projection.pitchDeg,
        ...(projection.rollDeg !== undefined ? { rollDeg: projection.rollDeg } : {}),
        hidden: projection.hidden, anchors, conflicts };
}
export function placementWords(measured, drawn) {
    const points = measured.anchors?.filter(p => p.kind !== 'head' || drawn.includes(p.id));
    const pitch = measured.pitchDeg;
    const aim = pitch === undefined ? '' : Math.abs(pitch) < 0.05 ? 'The lens points horizontally.' :
        'The lens points ' + Math.abs(pitch).toFixed(1) + ' degrees ' + (pitch > 0 ? 'above' : 'below') + ' the horizon.';
    const roll = measured.rollDeg;
    const cant = roll === undefined || Math.abs(roll) < 0.5 ? '' :
        'The horizon is tilted ' + Math.abs(roll).toFixed(1) + ' degrees ' + (roll > 0 ? 'clockwise, right side lower' : 'counterclockwise, right side higher') + '.';
    const orient = [aim, cant].filter(Boolean).join(' ');
    if (!points?.length)
        return orient;
    return (orient ? orient + ' ' : '') + 'Keep the guide positions (percent from left and top, optical depth in metres): ' +
        points.map(p => p.id + ' ' + p.kind + ' ' + Math.round(p.x * 100) + '% across, ' + Math.round(p.y * 100) + '% down, ' + p.depth.toFixed(2) + ' m').join('; ') + '.';
}
// Stable source facts for a single image. Generated pictures and captions are outputs.
export function imageMarkBasis(card, mark) {
    const { row, held } = markDirection(card, mark);
    const start = isOpening(row);
    const preview = card.visual?.stagingPreview;
    const index = row ? (card.visual?.guideFrames?.indexOf(row) ?? -1) + 1 : 0;
    const frame = start ? preview?.start : row?.cameraAnchor === 'end' ? preview?.end : preview?.waypoints?.[index];
    const { imageDirection, framing, visibleHands, visibleRegions, visibleSubjects, momentIds, prompt, picture } = row ?? {};
    return { imageDirection, framing, visibleHands, visibleRegions, visibleSubjects, momentIds, prompt, picture,
        ...(Object.keys(held).length ? { held } : {}), source: frame?.sha256 };
}
