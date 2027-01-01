'use strict';

const {castOf, checkEyelines} = require('./structure-contract.js');

const deliberate = eye => ['intentional','withhold','none'].includes(eye?.mode) && eye.reason?.trim();
const people = card => [...new Set([...(castOf(card) ?? (Array.isArray(card.characters) ? card.characters.filter(id=>typeof id==='string') : [])), ...(card.visual?.bystanders || [])])];
const horizontal = (a,b) => Math.abs(b-a) < .035 ? 'center' : b>a ? 'right' : 'left';

// A line has an addressee even when the speaker is looking elsewhere. Keep the
// dramatic turn separate from the camera-relative look and the body's yaw.
function turns(cards,spatial) {
  const last = new Map();
  let previousLook;
  const checks = checkEyelines(cards,false);
  return cards.map((card,i) => {
    const eye = card.shot?.eyeline;
    if (i && (cards[i-1].scene!==card.scene || card.shot?.location?.continuityBreak)) {
      previousLook = undefined;
      last.clear();
    }
    const conflicts = checks.filter(c => c.where === 'shot '+(i+1) && c.level === 'bad')
      .map(c => ({code:'eyeline_match',message:c.what}));
    const lines = [];
    for (const turn of card.performance || []) {
      if (turn.kind !== 'dialogue' || !turn.character) continue;
      const from = last.get(turn.character);
      const to = turn.to;
      const spoken = card.narration?.[turn.group-1];
      const offscreen = spoken?.speaker===turn.character && spoken.delivery==='off_screen';
      const changed = !!(to && from?.to && from.to !== to);
      const line = {key:turn.key, speaker:turn.character, to, shotId:card.id,
        ...(changed ? {previous:{shotId:from.shotId,to:from.to,key:from.key}} : {})};
      lines.push(line);
      const view = card.visual?.camera?.view;
      const addressable = (castOf(card) ?? people(card)).filter(id=>!card.visual?.bystanders?.includes(id));
      const otsPersonPair = view?.mode === 'ots' && Boolean(view.subjectId) &&
        view.subjectType !== 'object' && view.subjectType !== 'detail' && !view.target &&
        (castOf(card) ?? people(card)).includes(view.subjectId);
      const paired = otsPersonPair && [view.viewerId,view.subjectId].includes(to) &&
        [view.viewerId,view.subjectId].includes(turn.character);
      const matched = eye && ((eye.subject === to && eye.target === turn.character) ||
        (eye.subject === turn.character && eye.target === to));
      // A listener reaction can carry off-screen dialogue. Still verify the
      // addressed pair. Excluding a speaker from frame never changes the line.
      const explicitPair = !!to && (eye?.mode==='look' || otsPersonPair);
      const conflicting = explicitPair && !matched && !paired &&
        (addressable.length===2 || offscreen || changed || addressable.includes(turn.character));
      const unanchored = !offscreen && (changed || addressable.length>=3) && (!to || (!matched && !paired));
      if (offscreen && changed && eye?.mode==='none' && !paired)
        conflicts.push({code:'listener_ambiguous',message:
          turn.character+' switches from '+from.to+' to '+to+' over an insert. Establish the new listener before the detail or show the reaction on the turn.'});
      if (!['self','audience','unidentified'].includes(to) && !deliberate(eye) &&
          eye?.mode!=='lens' && (conflicting || unanchored)) {
        conflicts.push({code:'listener_ambiguous',message:
          (turn.key || card.id)+' '+turn.character+' addresses '+(to || 'an unspecified listener')+
          (changed ? ' after '+from.to+' in '+from.shotId : '')+
          '. Identify the turn with an eye target, shoulder or shared frame, or explain the intentional look away.'});
      }
      if (to) last.set(turn.character,line);
    }
    // Only a measured transition may excuse parallel looks. A declaration
    // alone cannot cancel an established line, even over an insert.
    const plan=spatial?.get(card.id);
    const crossing=card.shot?.lineCrossing;
    const verified=plan?.crossings?.length && !plan.issues.some(x=>x.startsWith('spatial_axis'));
    const neutral=card.shot?.lineNeutral && plan?.frames?.length &&
      plan.frames.every(f=>f.metrics?.axes?.length && f.metrics.axes.every(a=>a.side===0));
    if (previousLook && eye?.mode === 'look' && !(crossing && verified)) {
      const prior = previousLook.shot.eyeline;
      if (prior?.mode === 'look' && cards[i-1].scene === card.scene && prior.subject === eye.target &&
          prior.target === eye.subject && eye.horizontal !== 'center' && prior.horizontal === eye.horizontal)
        conflicts.push({code:'eyeline_parallel',message:previousLook.id+' and '+card.id+' look '+eye.horizontal+
          ' at one another. Show the axis change or reverse one look.'});
    }
    if (neutral) previousLook=undefined;
    else if (eye?.mode==='look' && !card.shot?.lineNeutral) previousLook=card;
    return {eyeline:eye,lines,conflicts};
  });
}

module.exports = {turns,horizontal,people};
