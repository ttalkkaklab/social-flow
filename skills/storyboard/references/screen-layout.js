'use strict';

// Read the projection of the same Blender frame the artist sees. A top view
// establishes marks on the ground. It cannot tell us who is screen-left here.
const {digest} = require('../../_shared/episode-authoring/revision.js');
const {castOf} = require('./structure-contract.js');
const {timedPictureDirection} = require('./shot-moments.js');
const {detailOnly} = require('./shot-view.js');

function layoutKey(card, preview) {
  return digest({
    render: preview.renderKey, frames: preview.frames, samples: preview.contact?.samples,
    start: preview.start, end: preview.end, waypoints: preview.waypoints,
    location: card.shot?.location, size: card.shot?.size, angle: card.shot?.angle,
    camera: card.visual?.camera, cut: card.shot?.cutRole,
    duration: card.duration, interval: [card.timeline?.startFrame, card.timeline?.endFrame],
    eventClock: card.performance?.map(e => [e.kind, e.withGroup, e.durationSeconds]),
    lines: card.narration?.map(line => [line.tts,line.spokenSeconds,line.acting?.leadInSeconds,line.acting?.tailOutSeconds]),
    moments: card.moments?.map(m => [m.id, m.atFrame, m.pictureNeed, m.referenceUse]),
    guides: card.visual?.guideFrames?.map(g => [g.momentIds, g.cameraAnchor, g.triggers,
      // shotCallView can narrow the opening selection after rendering.
      g.visibleRegions, g.visibleHands, g.framing]),
  });
}

function landmarks(ctx) {
  const selected = new Set([...Object.keys(ctx.room?.landmarks ?? {}), ...(ctx.b.mustShow ?? []), ...(ctx.s.visual?.guideFrames ?? []).flatMap(g => g.visibleSubjects ?? [])]);
  return ctx.m.objects.filter(o => selected.has(o.id)).map(o => o.id);
}

// A ray to one point is positive evidence only. A hidden head does not prove
// that the whole person is absent, and an obscured centre may leave a prop edge.
function visible(point) {
  return point?.visible !== false && point?.inFrame === true && point.blockedBy === null && Number.isFinite(point.depth) && point.depth > 0 &&
    Array.isArray(point.xy) && point.xy.length === 2 && point.xy.every(n => Number.isFinite(n) && n >= 0 && n <= 1);
}
function side(x) {
  return x < .16 ? 'far left' : x < .42 ? 'left' : x <= .58 ? 'centre' : x <= .84 ? 'right' : 'far right';
}
function body({turn, right}) {
  if (!Number.isFinite(turn) || turn < 0 || turn > 180) return '';
  if (turn < 30) return 'facing the camera';
  if (turn >= 150) return 'back to camera';
  if (typeof right !== 'boolean') return '';
  return (turn < 65 ? 'turned toward camera' : turn < 115 ? 'in profile' : 'turned away') +
    (right ? ' facing right' : ' facing left');
}
// A label such as window-frame-1 would turn the whole camera cue into
// an invalid timing instruction. Keep authored clock validation unchanged.
const safeId = id => typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(id) &&
  !timedPictureDirection(id) &&
  !/\b(?:music|score|bgm|soundtrack|song|tune|underscore|leitmotif|ostinato|stinger|cut|cutaway|transition|shot)\b/i.test(id);
const across = (a,b) => a.xy[0] - b.xy[0];

// Avoid declaring a depth order for actors on approximately the same plane.
function depthLabel(person, order) {
  if (order.length < 2) return '';
  if (person === order[0] && order[1].depth > person.depth + .2) return 'nearest';
  if (person === order.at(-1) && person.depth > order.at(-2).depth + .2) return 'farthest';
  return '';
}

function selection(row, sample) {
  if (!Array.isArray(row?.visibleSubjects) && !row?.visibleHands?.length && !row?.visibleRegions?.length) return;
  // A wrist or face requirement alone is not an exhaustive cast list.
  // Preserve other people who are also clearly in the measured picture.
  const present = Object.keys(sample?.subjects ?? {}).filter(id => visible(sample.subjects[id]));
  return [...new Set([...(row.visibleSubjects ?? present), ...(row.visibleHands ?? []).map(h => h.actor),
    ...(row.visibleRegions ?? []).map(r => r.actor), ...(row.framing ? [row.framing.subjectId] : [])])];
}

// Blender looks along camera-local -Z. Transform that axis with the sampled
// world quaternion [w,x,y,z]. Positive elevation looks above the horizon.
function elevation(q) {
  if (!Array.isArray(q) || q.length !== 4 || !q.every(Number.isFinite)) return;
  const [w,x,y,z] = q;
  const length = w*w + x*x + y*y + z*z;
  if (!length) return;
  const up = 2*(x*x + y*y)/length - 1;
  return Math.asin(Math.min(1, Math.max(-1, up))) * 180/Math.PI;
}

function projected(card, row, sample) {
  const selected = sample && selection(row, sample);
  const conflicts = selected && (card.shot.location.blocking?.actors ?? [])
    .filter(({id}) => !selected.includes(id) && visible(sample?.subjects?.[id])).map(a => a.id);
  const layout = describe(card, row, sample, selected);
  // Screen coordinates and optical-axis depth come from this Blender sample.
  // A prop grip proves one point only, never the extent of the prop or hand contact.
  const anchors = [];
  function add(id, point, kind) {
    if (!safeId(id) || !visible(point)) return;
    const [x,y] = point.xy;
    anchors.push({id,kind,x,y:1-y,depth:point.depth});
  }
  for (const p of layout.people ?? []) add(p.id, sample.subjects[p.id], 'head');
  for (const p of card.shot.location.staging.props ?? [])
    if (!selected || selected.includes(p.id))
      add(p.id, sample?.subjects?.[p.id], 'grip');
  for (const id of new Set(row?.visibleSubjects ?? card.shot.location.mustShow ?? []))
    add(id, sample?.landmarks?.[id], 'centre');
  const positions = anchors.sort((a,b)=>a.depth-b.depth);
  // Video continuity can mention the entire set. A still names only its selected landmarks.
  const imageText = row?.visibleSubjects ? describe(card, row, sample, selected, row.visibleSubjects).text : layout.text;
  const orient = require('./scene-direction.js').measureCameraOrientation(sample?.camera);
  return {...layout, imageText, selected, conflicts, anchors:positions, lensMm:sample?.camera?.lensMm,
    pitchDeg:orient.pitchDeg ?? elevation(sample?.camera?.rotationQuaternion),
    ...(orient.rollDeg !== undefined ? {rollDeg:orient.rollDeg} : {}),
    hidden:Object.entries(sample?.subjects ?? {}).filter(([,p])=>!visible(p) || p.turn>=115).map(([id])=>id)};
}

function describe(card, row, sample, selected, landmarks) {
  if (!sample) return {};
  const detailMark = row?.visibleHands?.length || row?.visibleRegions?.some(r => !['head','face'].includes(r.part));
  const partial = detailMark && !row.visibleSubjects?.length && !row.framing;
  const view = card.visual.camera?.view;
  const observer = card.shot.size === 'pov' || card.visual.camera?.pov || view?.mode === 'pov';
  // Character visibility is per actor below. An opening roster is not a
  // crop definition for the whole take.
  const detail = detailOnly({...card,visual:{...card.visual,characterInputs:undefined,locationFrame:undefined}});
  const landing = row && row.cameraAnchor !== 'start' && !row.triggers?.includes('opening');
  const widened = landing && ['ms','mfs','fs','ws','ls','els'].includes(row.framing?.size);
  // Even a close insert or a POV can see the centre of a staged object.
  const hidePeople = partial || ((observer || detail) && !widened);
  const ids = new Set([...(castOf(card) ?? []), ...(card.visual.bystanders ?? [])]);
  if (!landing || !selected?.includes(view?.viewerId)) ids.delete(view?.viewerId);
  for (const p of card.visual.characterInputs ?? [])
    if (['hands_only','body_only'].includes(p.visibility)) ids.delete(p.character);
  const actors = card.shot.location.blocking?.actors ?? [];
  const people = actors.flatMap(({id}) => {
    // A marked face can follow an object insert even in a tight close-up.
    // Apply that exception only to the named subject of the later picture.
    if (hidePeople && !(landing && row.visibleRegions?.some(r =>
      r.actor === id && ['face','eyes','mouth'].includes(r.part)))) return [];
    const pt = sample.subjects?.[id];
    return safeId(id) && ids.has(id) && (!selected || selected.includes(id)) && visible(pt)
      ? [{...pt,id}] : [];
  }).sort(across);
  const order = [...people].sort((a,b) => a.depth - b.depth);
  const places = people.map(p => {
    const depth = depthLabel(p, order);
    return p.id + ' (' + [side(p.xy[0]), depth, body(p)].filter(Boolean).join(', ') + ')';
  });
  const anchors = [...new Set(landmarks ?? [...(card.shot.location.mustShow ?? []), ...(row?.visibleSubjects ?? [])])].flatMap(id => {
    const pt = sample.landmarks?.[id];
    return safeId(id) && visible(pt) ? [{...pt,id}] : [];
  }).sort(across);
  const objects = anchors.map(p => p.id + ' ' + side(p.xy[0]));
  const nearToFar = [...anchors].sort((a,b) => a.depth - b.depth);
  const depths = nearToFar.flatMap(item => {
    const label = depthLabel(item, nearToFar);
    return label ? [item.id + ' ' + label] : [];
  });
  const set = objects.length ? 'Set landmarks: ' + objects.join(', ') +
    (depths.length ? ' (' + depths.join(', ') + ')' : '') + '.' : '';
  const orderText = places.length ? 'Screen positions from left to right: ' + places.join(', ') + '.' : '';
  return {set, text: [orderText,set].filter(Boolean).join(' '),
    people: people.map(p => ({id:p.id, rear:p.turn >= 115}))};
}

// Index zero denotes the opening. The other keys are one-based guide numbers,
// including intermediate pictures with no matching camera key.
function projections(card) {
  const preview = card.visual?.stagingPreview;
  if (!card.shot?.location?.staging || !preview?.layoutKey || preview.layoutKey !== layoutKey(card, preview)) return [];
  const samples = preview.contact?.samples;
  if (!Array.isArray(samples) || !Number.isInteger(preview.frames) || preview.frames < 1 ||
      !samples.every(p => Number.isInteger(p?.frame) && p.frame > 0 && p.frame <= preview.frames)) return [];
  const first = samples.find(p => p.frame === 1);
  const rows = card.visual.guideFrames ?? [];
  const opening = rows.find(row => row.triggers?.includes('opening') || row.cameraAnchor === 'start');
  return [{...projected(card, opening, first), heads:first?.subjects}, ...rows.map((row,i) => {
    const moment = card.moments?.find(m => row.momentIds?.includes(m.id));
    const point = row.cameraAnchor === 'start' || row.triggers?.includes('opening') ? first :
      row.cameraAnchor === 'end' ? samples.find(p => p.frame === preview.frames) :
      samples.find(p => Array.isArray(p.guides) && p.guides.includes(i + 1));
    // Pose references still need the right portraits for the source
    // picture. Their composition is not a constraint on the video.
    if (moment?.referenceUse === 'pose') return {selected: point && selection(row, point)};
    return projected(card, row, point);
  })];
}

// A geometric projection also estimates body extent and keyed hands. Keep
// those hints, but use the rendered head for its actual position and crop.
function openingFigure(figure, heads) {
  const pt = heads?.[figure.id];
  if (!pt || figure.behind) return figure;
  if (!visible(pt)) {
    if (pt.visible === false || pt.inFrame === false) return {...figure, outside:true, partly:figure.partly || !figure.outside};
    return {...figure, obscured:true};
  }
  const [x,y] = pt.xy;
  const where = x < .2 ? 'at the left edge' : x < .4 ? 'left of centre' : x <= .6 ? 'in the centre' :
    x <= .8 ? 'right of centre' : 'at the right edge';
  return {...figure,where,depth:pt.depth,across:Math.round(x*100),down:Math.round((1-y)*100),
    outside:false,partly:false};
}

function laterAppearance(card, id, includeRear = false) {
  if (!card.visual?.stagingPreview?.layoutKey) return false;
  const rows = card.visual.guideFrames ?? [];
  return projections(card).slice(1).some((sample,i) => {
    const row = rows[i];
    if (row.cameraAnchor === 'start' || row.triggers?.includes('opening')) return false;
    const moment = card.moments?.find(m => row.momentIds?.includes(m.id));
    if (moment?.pictureNeed === 'optional' && !row.path && !row.cameraAnchor) return false;
    return !!sample.people?.some(p => p.id === id && (includeRear || !p.rear));
  });
}

function screenLayouts(card) {
  return projections(card).map(p => p.text || '');
}

module.exports = {depthLabel, landmarks, layoutKey, selection, openingFigure, projections, laterAppearance, screenLayouts};
