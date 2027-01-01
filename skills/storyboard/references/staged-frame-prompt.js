// The start image of a shot that is its own model call (shot-video.js), painted over its staged frame.
//
// The staging has already decided the picture: the camera, the frame and where every stand-in stands. So
// this request does not compose the picture a second time. It hands the image model the staged frame as
// Image 1 and says who each stand-in is, which pictures give that person's look, what the first instant
// shows and where the look of the place comes from. Every sentence is built from the board: the measured
// place of each figure (location-assets.js screenPeople), the shot's opening state and the scene's rules.
// A stand-in is named by its place in the frame, never by its flat colour: a colour named in the request
// came back as that person's clothing.
'use strict';

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const sentence = words => String(words ?? '').trim().replace(/[.\s]+$/, '');

/** Whose face the frame shows: a body turned past profile hides it. */
const showsFace = figure => figure.turn < 115;

/** One named person the frame shows whole: the stand-in, where it stands, and the pictures that give the look. */
function personSentence(figure, person, depth, occluded = false) {
  const height = figure.span > 0.97 ? 'filling the frame height' : 'about ' + Math.round(figure.span * 100) + '% of the frame height';
  const look = [
    person.face && (occluded ? `only the parts visible around the obstruction from ${person.face}, no hidden face uncovered`
      : showsFace(figure) ? `face and hair from ${person.face}` : `hair and head shape from ${person.face}, no face shown`),
    person.outfit ? [person.body && `build from ${person.body}`, `clothing from ${person.outfit}`].filter(Boolean).join(', ')
      : person.back && !showsFace(figure) ? `body and outfit seen from behind from ${person.back}` : person.body && `body and outfit from ${person.body}`,
  ].filter(Boolean).join(', ');
  return `${figure.id} is the figure ${figure.where}${depth}, ${figure.body}, ${height}` +
    (figure.gaze ? `, looking at ${figure.gaze}` : '') + (look ? `: ${look}` : '') +
    (!occluded && person.expression ? `; ${sentence(person.expression)}` : '') + '.';
}

/**
 * The request for one start image painted over a staged frame.
 * `figures` are the stand-ins of the opening frame (screenPeople records with `gaze`); `people` maps
 * each cast member the card names to the labels of their pictures and their expression; `viewer` is the
 * person whose own view the frame is; the rest are sentences the caller already holds. Returns the prompt, the stand-ins the card does not name and the named people the
 * frame does not show, for the caller to report.
 */
// A stand-in Image 1 shows, whole or in part.
const shown = figure => !figure.behind && (!figure.outside || figure.partly);
/** The named people a staged opening frame shows, even in part, and the person whose own view it is. Someone who
 * enters during the shot is not among them: the start picture is the first instant only. */
function inOpening(figures = [], ids = [], viewer) {
  return ids.filter(id => id === viewer || figures.some(figure => figure.id === id && shown(figure)));
}

const DETAIL_PREP = /^(?:through|from|in|on|into|via|past|behind|across|inside|looking|over|under|by|with|at)\b/i;

/** Concise viewpoint anchor for OTS framing and non-objective perspectives. */
function viewpointAnchor(view, { observerInFrame = true, deepFocus = false } = {}) {
  if (!view || typeof view !== 'object') return '';
  const viewerId = String(view.viewerId ?? '').trim();
  const subjectId = String(view.subjectId ?? '').trim();
  const detail = sentence(view.perspectiveDetail);
  const parts = [];
  if (view.mode === 'ots' && viewerId && observerInFrame) {
    const nearFocus = deepFocus ? 'in the foreground' : 'soft in the foreground';
    parts.push(`Over-the-shoulder view: keep ${viewerId}'s near shoulder and back of head ${nearFocus} while ${subjectId || 'the far subject'} stays sharp and readable beyond them.`);
  }
  if (view.perspective && view.perspective !== 'objective') {
    const hasPrep = detail && DETAIL_PREP.test(detail);
    const cue = {
      direct: 'The subject looks directly into the camera lens.',
      voyeuristic: detail ? (hasPrep ? `Frame ${detail}.` : `Frame through the foreground obstruction (${detail}).`) : 'Frame through the foreground obstruction.',
      reflection: detail ? (hasPrep ? `Show the subject reflected ${detail}.` : `Show the subject via the reflective surface (${detail}).`) : 'Show the subject via the reflective surface.',
      diegetic: detail ? (hasPrep ? `Render ${detail}.` : `Render from the in-world camera/screen viewpoint (${detail}).`) : 'Render from the in-world camera/screen viewpoint.',
      'inside-object': detail ? (hasPrep ? `Frame looking out ${detail}.` : `Frame looking out from inside the object (${detail}).`) : 'Frame looking out from inside the object.',
    }[view.perspective];
    if (cue) parts.push(cue);
  }
  return parts.join(' ');
}

function stagedFramePrompt({ figures = [], people = {}, viewer, view, deepFocus = false, extras = '', opening = '', objects = [], rules = '', build = '', place, ownLight = false, placeClause = '', sheetDecoupleFace = '', sheetDecoupleBody = '', style = [], quoted = false, horizonMode = 'level', rollPhrase = '', transparentForeground = false, facialDetailOnly = false }) {
  const obscured = transparentForeground ? [] : figures.filter(figure => shown(figure) && figure.obscured);
  const obscuredIds = new Set(obscured.map(figure => figure.id));
  const inFrame = figures.filter(shown);
  const whole = inFrame.filter(figure => !figure.outside).sort((a, b) => a.across - b.across);
  const nearest = [...whole].sort((a, b) => a.depth - b.depth);
  const {depthLabel} = require('./screen-layout.js');
  const depth = figure => ({nearest:', nearest the camera', farthest:', farthest from the camera'}[depthLabel(figure, nearest)] || '');
  const named = whole.filter(figure => people[figure.id]), partly = inFrame.filter(figure => figure.outside && people[figure.id]);
  const unnamed = inFrame.filter(figure => !people[figure.id]);
  // The person whose own view this is stands at the camera: not in the frame, and not missing from it.
  const missing = Object.keys(people).filter(id => id !== viewer && !figures.some(figure => figure.id === id && shown(figure)));
  const count = named.length + partly.length;
  // A full request can leave a body panel out, and then the words do not point that person at one.
  const dressed = [...named, ...partly].filter(figure => people[figure.id].body || people[figure.id].back);
  const hasFacePanel = [...named, ...partly].some(figure => people[figure.id].face);
  const hasBodyPanel = dressed.length > 0;
  const detail = !whole.length && partly.length > 0 && !facialDetailOnly;
  const horizonClause = horizonMode === 'tilted'
    ? 'Keep Image 1\'s camera, lens, framing and tilted horizon, '
    : horizonMode === 'tilt_prompt'
      ? `Keep Image 1's camera, lens and framing, tilting the whole frame ${rollPhrase || 'to a dutch-angle canted horizon'}, `
      : 'Keep Image 1\'s camera, lens, framing and horizon, ';
  const observerInFrame = !view?.viewerId || !figures.length || figures.some(figure => figure.id === view.viewerId && shown(figure));
  const nonGeometric = view?.perspective === 'reflection' || view?.perspective === 'inside-object';
  const hasCharacterPanels = Object.values(people).some(p => p && (p.face || p.body || p.back || p.outfit));
  const lines = [
    nonGeometric
      ? 'Repaint Image 1, an untextured 3D blockout of this shot, into one finished picture using its framing, scale and proportions' +
        (horizonMode === 'tilted' ? ' and tilted horizon' : horizonMode === 'tilt_prompt' ? `, tilting the whole frame ${rollPhrase || 'to a dutch-angle canted horizon'}` : '') +
        '; compose the named reflection or enclosing foreground element while replacing each flat surface, block figure and stand-in detail with the real person, object or material it marks.'
      : 'Repaint Image 1, an untextured 3D blockout of this shot, into one finished picture. ' + horizonClause +
        'and keep every figure and object exactly where it stands in Image 1, at the same size and facing; replace each flat surface, block figure ' +
        'and stand-in detail with the real person, object or material it marks, so that none of the blockout remains.',
    detail ? 'This is a close detail frame: no face is in it, and only the parts of each person that Image 1 shows are drawn.' : '',
    viewer ? `This is ${viewer}'s own view: their face is not seen, and a hand or sleeve of theirs in the frame takes its skin and clothing from ` +
      `${people[viewer]?.outfit ?? people[viewer]?.body ?? 'the first instant below'}.` : '',
    viewpointAnchor(view, { observerInFrame, deepFocus }),
    obscured.length ? 'Keep the occlusions in Image 1. For ' + obscured.map(f => f.id).join(' and ') +
      ', retain only the parts visible around the obstruction. Do not uncover a hidden face.' : '',
    count || unnamed.length ? `${NUMBERS[count] ?? count} named ${count === 1 ? 'person is' : 'people are'} in this frame` +
      (unnamed.length ? ` with ${NUMBERS[unnamed.length]?.toLowerCase() ?? unnamed.length} more described after them` : '') + ', and nobody else.'
      : viewer ? 'Nobody else is in this frame.' : 'Nobody is in this frame.',
    named.length ? 'From screen left to screen right: ' + named.map(figure => personSentence(figure, people[figure.id], depth(figure), obscuredIds.has(figure.id))).join(' ') : '',
    ...partly.map(figure => `Part of ${figure.id} reaches into the frame ${figure.where}, where Image 1 shows part of a figure` +
      (people[figure.id].outfit ? `: clothing from ${people[figure.id].outfit}` : people[figure.id].body ? `: clothing and skin from ${people[figure.id].body}` : '') + '.'),
    unnamed.length ? `The other ${unnamed.length === 1 ? 'figure' : NUMBERS[unnamed.length]?.toLowerCase() + ' figures'} of Image 1 (${unnamed.map(figure => figure.where).join('; ')}) ` +
      (extras ? `${unnamed.length === 1 ? 'is' : 'are'}: ${sentence(extras)}.` : unnamed.length === 1 ? 'is an unnamed person of this place.' : 'are unnamed people of this place.')
      : extras ? `Also in the frame: ${sentence(extras)}.` : '',
    inFrame.length ? 'A figure\'s flat colour, its marker and any crown or prop shape on it are placeholders and are not drawn' +
      (dressed.length ? `: each person ${dressed.length < count ? 'with a body picture ' : ''}wears the outfit of their own ` +
      'body picture, unless a wardrobe picture or the wardrobe rule below gives them another.' : '.') : '',
    (hasFacePanel && sheetDecoupleFace) || (hasBodyPanel && sheetDecoupleBody)
      ? [hasFacePanel && sheetDecoupleFace ? sentence(sheetDecoupleFace) + '.' : '', hasBodyPanel && sheetDecoupleBody ? sentence(sheetDecoupleBody) + '.' : ''].filter(Boolean).join(' ')
      : ownLight && hasCharacterPanels ? 'Use character reference panels strictly for facial identity, hair and build; discard their flat even studio lighting and grey backdrop, and relight the face and skin entirely under this shot\'s directional light and shadow ratios below.' : '',
    opening ? `The first instant: ${sentence(opening)}.` : '',
    ...objects.map(words => sentence(words) && sentence(words) + '.'), rules, build,
    place ? (placeClause ? sentence(placeClause) + '.' : ownLight
      ? `Take architecture, materials and base surface colours from ${place}, the real place, overriding its baseline exposure and brightness with this shot's directional lighting and shadow falloff, not its viewpoint or framing.`
      : `Take materials, colours and light from ${place}, the real place, but not its viewpoint or framing.`) : '',
    ...style,
    quoted ? 'The only lettering in the picture is the quoted words above, on the object that shows them: no caption, subtitle or watermark.'
      : 'No lettering anywhere in the picture: no caption, subtitle, sign text or watermark.',
  ];
  return { prompt: lines.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(), unnamed: unnamed.map(figure => figure.id), missing };
}

module.exports = { stagedFramePrompt, inOpening };
