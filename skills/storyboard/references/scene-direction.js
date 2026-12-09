// Resolve the board once per scene. The offline review and the request compiler use the same scopes.
(function (root) {
  'use strict';
  const catalogue = () => typeof module === 'object' && module.exports ? require('./film-techniques.js') : root.FILM_TECHNIQUES;
  const labels = {
    camera: ['카메라', 'Camera'], axis: ['촬영 축', 'Screen axis'], continuity: ['공간 연속성', 'Continuity'],
    lighting: ['기본 조명', 'Lighting'], attention: ['관객에게 보여줄 순서', 'Attention'],
    cameraPolicy: ['카메라 연출 원칙', 'Camera policy'], depthPolicy: ['심도 원칙', 'Depth policy'],
    lensPolicy: ['렌즈 원칙', 'Lens policy'], continuityChange: ['이 샷의 상태 변화', 'Continuity change'],
    shotLight: ['이 샷의 조명', 'Shot lighting'], soundPerspective: ['소리의 원근', 'Sound perspective']
  };
  const movement = id => catalogue().byId[id]?.fields?.movement;
  const text = value => typeof value === 'string' ? value.trim() : '';
  function repeatsShotDescription(card, reason) {
    const normalize = value => text(value).toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
    const key = normalize(reason);
    const descriptions = [card.title, card.summary, card.shot?.editorialFraming, card.shot?.info,
      card.timeline?.action, card.shot?.videoDesign?.action, card.visual?.action,
      ...(Array.isArray(card.performance) ? card.performance : []).filter(event => event?.kind === 'action').map(event => event.text)];
    return !!key && descriptions.some(value => normalize(value) === key);
  }
  const scales = ['els','ls','ws','fs','mfs','ms','mcu','cu','choker','ecu'];
  const arrangements = ['single','two','three','group'];
  const cutRoles = ['insert','reaction','cutaway'];
  const legacyViews = {ots:'ots', pov:'pov', back:'rear'};
  // Old boards used a single choice for several independent decisions. Keep the authored
  // crop when the card gives no scale; an over-the-shoulder view implies no specific distance.
  function framing(card) {
    const plan = card.shot || {}, view = card.visual?.camera?.view || {}, size = plan.size;
    return {size:scales.includes(size) ? size : '', crop:text(view.crop) || (size && ![...scales, ...arrangements, ...cutRoles, ...Object.keys(legacyViews)].includes(size) ? text(size) : ''),
      angle:plan.angle === 'over' ? '' : plan.angle || '',
      viewpoint:view.mode || legacyViews[size] || (plan.angle === 'over' ? 'ots' : ''),
      arrangement:plan.arrangement || (arrangements.includes(size) ? size : ''),
      cutRole:plan.cutRole || (cutRoles.includes(size) ? size : '')};
  }
  function framingTerms(card) {
    const frame = framing(card);
    const view = !card.visual?.camera?.view && {ots:'over the shoulder',pov:'subjective point of view',rear:'seen from behind'}[frame.viewpoint];
    const arrangement = {single:'single subject',two:'two-shot',three:'three-shot',group:'group shot'}[frame.arrangement];
    return [view, arrangement, frame.cutRole && frame.cutRole + ' shot'].filter(Boolean);
  }
  function opticsWords(camera = {}) {
    return [camera.lensMm && camera.lensMm + ' mm lens', camera.fStop && 'f/' + camera.fStop,
      camera.focusDistanceM && 'focus distance ' + camera.focusDistanceM + ' m'].filter(Boolean).join(', ');
  }
  function actingFields(acting, includeVocal, seen, redact, accept = Boolean) {
    const words = [];
    for (const key of ['direction', 'context', 'intent', 'emotion', 'vocal', 'visual']) {
      const value = text(acting[key]);
      if (!value || seen.has(value) || (key === 'vocal' && !includeVocal)) continue;
      const cue = redact(value);
      if (!accept(cue)) continue;
      seen.add(value);
      words.push(key + ': ' + cue);
    }
    const tags = (acting.tags || []).map(redact).filter(accept);
    if (tags.length) words.push('vocal events: ' + tags.join(', '));
    return words;
  }
  const actingPauses = (lead, tail) => lead || tail ? 'Anticipation ' + (lead || 0) + ' seconds; reaction ' + (tail || 0) + ' seconds.' : '';
  function orderedSpeech(card) {
    const lines = card.narration || [];
    if (!card.performance?.length) return lines;
    const groups = new Set();
    for (const event of card.performance) {
      if ((event.kind === 'dialogue' || event.kind === 'narration') && Number.isInteger(event.group) && lines[event.group - 1])
        groups.add(event.group - 1);
    }
    lines.forEach((_, index) => groups.add(index));
    return Array.from(groups, index => lines[index]);
  }
  function openingSoundWords(card) {
    const cue = card.openingSound;
    return text(cue?.description) && Number.isFinite(cue.atSeconds)
      ? (cue.atSeconds === 0 ? 'As this shot opens' : cue.atSeconds + ' seconds after this shot opens') + ': ' + cue.description.trim().replace(/\s+/g, ' ') : '';
  }
  function closingState(card) {
    const design = card.shot?.videoDesign;
    return text(design?.after) || text(card.visual?.frames?.endState) || text(card.visual?.video?.promptSource?.end) ||
      (design?.motion?.kind === 'subject_action' ? text(design.motion.beats?.at(-1)?.state) : '');
  }
  function notes(card, accept = Boolean, visualOnly = false, concise = false, scenePrompt = false, productionOnly = false, untimed = false) {
    const visual = card.visual || {}, video = visual.video || {}, source = video.promptSource || {};
    const design = card.shot?.videoDesign || {}, lines = card.narration || [];
    const spoken = lines.filter(line => line.delivery !== 'voiceover').map(line => text(line.tts)).filter(Boolean);
    const redact = cue => spoken.reduce((result,line) => result.split(line).join('the authored line'), cue);
    const beats = [], groups = new Set();
    function actionWords(event, i) {
      const cue = redact(text(event.videoDirection) || (productionOnly ? '' : text(event.text)));
      if (!cue || !accept(cue)) return;
      const duration = event.durationSeconds && !(scenePrompt && concise) ? ' for ' + event.durationSeconds + ' s' : '';
      const withLine = event.withGroup && !scenePrompt ? ' with speech group ' + event.withGroup : '';
      const label = scenePrompt ? [event.character, duration.trim()].filter(Boolean).join(' ') :
        concise ? [event.character, event.durationSeconds && event.durationSeconds+'s'].filter(Boolean).join(' ') :
        'Beat ' + (i+1) + (event.character ? ' (' + event.character + ')' : '') + duration;
      return (label || withLine ? label + withLine + ': ' : '') + cue;
    }
    function addLine(line, group, prefix, event = {}) {
      if (!line) return;
      const acting = productionOnly ? {} : {...line.acting};
      if (text(event.videoDirection)) acting.visual = event.videoDirection;
      // Native adapters bind vocal direction to the spoken turn. The picture carries how the actor performs it.
      if (visualOnly || line.delivery === 'voiceover') {
        delete acting.vocal; delete acting.direction; delete acting.tags;
      }
      const fields = actingFields(line.delivery === 'voiceover' ? {visual:acting.visual} : acting, line.delivery !== 'voiceover', new Set(), redact, accept);
      const pauses = untimed ? [acting.leadInSeconds && 'Pause before speaking.', acting.tailOutSeconds && 'Let the reaction play after the line.'].filter(Boolean).join(' ')
        : actingPauses(acting.leadInSeconds, acting.tailOutSeconds);
      const to = line.delivery === 'voiceover' ? '' : text(event.to) || text(line.to);
      const listener = to && accept(redact(to)) ? redact(to) : '';
      const listenerInBeat = listener && scenePrompt && concise;
      if (listener && !listenerInBeat) fields.unshift((concise ? 'to ' : 'Addressed to ') + listener + '.');
      if (pauses) fields.push(pauses);
      if (scenePrompt) for (const [index, action] of (card.performance || []).entries()) {
        if (action.kind !== 'action' || action.withGroup !== group) continue;
        const cue = actionWords(action, index);
        if (cue) fields.push(cue);
      }
      if (line.delivery === 'voiceover') {
        if (fields.length) beats.push(fields.join(' '));
      } else if (fields.length || (!productionOnly && (card.performance?.length || listenerInBeat))) {
        const who = [line.speaker, scenePrompt ? undefined : line.id].filter(Boolean).join(', ');
        const label = listenerInBeat ? 'While ' + listener + ' listens, ' + (who || 'the speaker') + ' speaks' :
          scenePrompt ? (who ? 'As ' + who + ' speaks' : 'During dialogue') :
          concise ? (who || 'Line '+group) : prefix + 'line ' + group + (who ? ' (' + who + ')' : '');
        beats.push(label + (fields.length ? ': ' + fields.join(' ') : '.'));
      }
      groups.add(group);
    }
    (card.performance || []).forEach((event, i) => {
      if (event.kind !== 'action') return addLine(lines[event.group-1], event.group, 'Beat ' + (i+1) + ' with ', event);
      if (scenePrompt && lines[event.withGroup - 1]) return;
      const cue = actionWords(event, i);
      if (cue) beats.push(cue);
    });
    lines.forEach((line,i) => { if (!groups.has(i+1)) addLine(line, i+1, 'With '); });
    const seen = new Set();
    const actions = [card.timeline?.action, design.action, productionOnly ? undefined : visual.action, design.motion?.visibleChange].map(text).filter(cue => {
      const key = cue.toLowerCase().replace(/[.!?\s]+$/, '');
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    // Historical sources fill missing attributes; a complete cached prompt never competes with current direction.
    if (!actions.length && text(source.action)) actions.push(text(source.action));
    const fallback = productionOnly ? [] : [card.summary].map(text).filter(Boolean);
    const motion = (design.motion?.beats || []).filter(beat => text(beat?.state))
      .map(beat => (!untimed && Number.isFinite(beat.at) ? 'At ' + beat.at + ' s into this shot: ' : '') + text(beat.state));
    if (untimed && design.motion?.kind === 'subject_action' && text(design.motion.subject))
      motion.unshift('Moving subject: ' + text(design.motion.subject).replace(/[.!?]+$/, '') + '.');
    return {actions:actions.length ? actions : fallback.slice(0,1), fallback, motion,
      blocking:text(design.before), sound:text(card.sound?.diegetic) || text(design.sound) || text(visual.audio) || text(source.sound),
      end:closingState(card), beats};
  }
  function plannedCamera(scene, card) {
    const moves = scene?.directionDefaults?.cameraMoves;
    const mode = card.shot?.render?.mode;
    if (!Array.isArray(moves) || (mode && mode !== 'generated_video')) return;
    const move = moves.find(row => row.pictureBeat === card.pictureBeat);
    return move ? {id:move.technique, value:movement(move.technique), source:'scene', planned:true, route:move, speed:move.speed}
      : {id:'camera.static', value:'static', source:'scene', planned:true};
  }
  function cutsWithinMove(words) {
    const prose = text(words).replace(/"[^"]*"|“[^”]*”|「[^」]*」/gu,' ');
    const edit = /\b(?:cut(?:s|ting)? (?:to|away|back)|(?:jump|hard|match) cut\b|(?:dissolve|fade|switch)(?:s)? to (?:a |the )?(?:shot|view|close[- ]?up|insert|reverse)|(?:take|show|switch to) (?:a |the )?(?:reverse angle|insert shot))\b|(?:^|[.!?;:]\s*|,\s*(?:then\s+)?|\bthen\s+)(?:reverse (?:angle|to)|insert (?:shot|close[- ]?up))\b/gi;
    for (const found of prose.matchAll(edit)) {
      const clause = prose.slice(0,found.index).split(/[.!?;,]/).at(-1).trim();
      if (/\b(?:without|avoid(?:ing)?|never|no|do not|don't|does not|doesn't|must not|instead of)(?:\s+(?:a|any|another|hard|ever))?\s*$/i.test(clause)) continue;
      return true;
    }
    return false;
  }
  function cameraPlanProblems(scene, cards, complete = true, requireDecision = false) {
    const moves = scene?.directionDefaults?.cameraMoves;
    const problems = [];
    if (!Array.isArray(moves)) {
      if (cards.some(card => card.visual?.guideFrames?.some(frame => frame.cameraAnchor)))
        problems.push('scene_camera_owner: bind the marked guides to directionDefaults.cameraMoves.');
      if (requireDecision && cards.some(card => !['broll','outro'].includes(card.type) &&
          (!card.shot?.render?.mode || card.shot.render.mode === 'generated_video')))
        problems.push('scene_camera_plan_missing: choose directionDefaults.cameraMoves on scene ' + scene?.no + '. Use [] for a deliberate hold.');
      return problems;
    }
    const beats = scene.pictureBeats || [];
    if (scene.directionDefaults.camera && scene.directionDefaults.camera !== 'camera.static')
      problems.push('scene_camera_owner: set moves by picture beat; unlisted setups hold.');
    for (const move of moves) {
      if (!movement(move.technique) || movement(move.technique) === 'static' || ![move.cue,move.target,move.path,move.end].every(text))
        problems.push('scene_camera_move: choose a moving technique, cue, target, path and landing for ' + move.pictureBeat);
      if ([move.path,move.end,move.cue,move.target].some(cutsWithinMove))
        problems.push('scene_camera_conflict: describe continuous camera travel for ' + move.pictureBeat + '. Give a cut its own shot.');
      if (!beats.some(beat => beat.key === move.pictureBeat))
        problems.push('scene_camera_beat: unknown picture beat ' + move.pictureBeat);
      const shots = cards.filter(card => card.pictureBeat === move.pictureBeat);
      if ((complete && !shots.length) || shots.length > 1)
        problems.push('scene_camera_beat: bind ' + move.pictureBeat + ' to one shot.');
    }
    for (const card of cards) {
      const row = plannedCamera(scene,card);
      const framed = (card.visual?.guideFrames || []).filter(frame => frame.cameraAnchor);
      const anchors = framed.map(frame => frame.cameraAnchor);
      const opening = card.referenceImage || card.visual?.frames?.start;
      const start = framed[0];
      if (start?.cameraAnchor === 'start' && start.path && start.path !== opening &&
          cards.some(other => other !== card && [other.referenceImage,other.visual?.frames?.start].includes(start.path)))
        problems.push('scene_camera_anchor_owner: the move on ' + card.id + ' starts with another setup’s opening. Draw its own start.');
      if (framed.some((frame,i) => i > 0 && frame.path && frame.path === framed[i-1].path))
        problems.push('scene_camera_duplicate_picture: give each successive camera anchor a distinct composition on ' + card.id + '.');
      if (row?.route && !(anchors.length >= 2 && anchors[0] === 'start' && anchors.at(-1) === 'end' &&
          anchors.slice(1,-1).every(role => role === 'via')))
        problems.push('scene_camera_anchors: ' + card.id + ' needs one start, optional via pictures, then one end within the shot.');
      if (!row?.route && (anchors.length || moves.some(move => move.pictureBeat === card.pictureBeat)))
        problems.push('scene_camera_anchors: ' + card.id + ' needs a generated scene move for its camera anchors.');
      if (row && (card.visual?.camera?.movement || catalogue().selected(card).some(choice => choice.entry?.fields.movement)))
        problems.push('scene_camera_owner: ' + card.id + ' keeps a second movement on the shot. Clear it with shot_icons move:null.');
    }
    return problems;
  }
  function base(scene = {}) {
    const defaults = scene.directionDefaults || {};
    const rows = {};
    for (const key of Object.keys(labels)) {
      const value = defaults[key] || (key === 'camera' && scene.videoDirection?.camera);
      if (!value) continue;
      const fields = key === 'camera' && catalogue().byId[value]?.fields;
      rows[key] = {value, source:'scene', ...(fields?.movement ? {id:value} : {}), ...(fields?.speed ? {speed:fields.speed} : {})};
    }
    return rows;
  }
  // Readers that inspect the shot's camera can see the effective value without editing saved cards.
  function withCameraDefaults(cards, scenes) {
    if (!scenes?.length) return cards;
    const byScene = new Map(scenes.map(scene => [scene.no, scene]));
    return cards.map(card => {
      const scene = byScene.get(card?.scene), mode = card?.shot?.render?.mode;
      const planned = plannedCamera(scene,card);
      if (planned) {
        const camera = {...card.visual?.camera, ...planned.route, movement:planned.value};
        const techniques = (card.shot?.techniques || []).filter(t => !movement(t.id));
        return {...card, shot:{...card.shot, techniques:[...techniques,{id:planned.id}]}, visual:{...card.visual,camera}};
      }
      const row = scene && base(scene).camera;
      if (!row || (mode && mode !== 'generated_video') || text(card.visual?.camera?.movement) ||
          catalogue().selected(card).some(choice => choice.entry?.fields.movement)) return card;
      const camera = {...(row.speed ? {speed:row.speed} : {}), ...card.visual?.camera, movement:row.id ? movement(row.id) : row.value};
      const shot = row.id ? {...card.shot, techniques:[...(card.shot?.techniques || []), {id:row.id}]} : card.shot;
      return {...card, shot, visual:{...card.visual, camera}};
    });
  }
  function resolve(scene, cards) {
    const defaults = base(scene);
    let crossed, layout;
    const shots = cards.map(card => {
      const plan = card.shot || {}, camera = card.visual?.camera || {}, space = plan.space || {};
      const rows = {...defaults};
      if (text(plan.lineCrossing?.to)) crossed = text(plan.lineCrossing.to);
      const selected = catalogue().selected(card);
      const technique = selected.find(t => t.entry?.fields.movement);
      const inherited = defaults.camera;
      const qualified = text(camera.path) || text(camera.target) || text(camera.cue) || text(camera.speed) || text(camera.amplitude);
      const move = camera.movement || technique?.entry.fields.movement || (qualified && inherited?.id && movement(inherited.id));
      if (move) {
        const entry = technique?.entry.fields.movement === move ? technique.entry : catalogue().entries.find(e => e.fields.movement === move);
        const speed = camera.speed || technique?.entry.fields.speed || (!camera.movement && !technique ? inherited?.speed : undefined);
        rows.camera = {value:move, id:entry?.id, source:'shot', ...(speed ? {speed} : {})};
      }
      const planned = plannedCamera(scene,card);
      if (planned) rows.camera = planned;
      if (plan.lineNeutral) rows.axis = {value:'Camera on the axis.', source:'shot'};
      else if (text(space.line) || crossed) rows.axis = {value:text(space.line) || crossed, source:space.line || plan.lineCrossing ? 'shot' : 'carry'};
      if (text(space.continuity)) layout = text(space.continuity);
      if (layout) rows.continuity = {value:layout, source:text(space.continuity) ? 'shot' : 'carry'};
      if (text(space.light)) rows.shotLight = {value:space.light, source:'shot'};
      if (text(plan.videoDesign?.continuity)) rows.continuityChange = {value:plan.videoDesign.continuity, source:'shot'};
      const perspective = card.sound?.perspective || plan.depth?.sound;
      if (perspective) rows.soundPerspective = {value:perspective, source:'shot'};
      return rows;
    });
    const common = Object.fromEntries(Object.entries(defaults).filter(([key]) => shots.every(rows => rows[key]?.source === 'scene' && (!['camera','cameraPolicy'].includes(key) || !Array.isArray(scene?.directionDefaults?.cameraMoves)))));
    return {defaults, common, shots};
  }
  // Both the offline movement controls and prompt_read consume the compiler's resolved camera row.
  function cameraSetup(card, row) {
    const details = row?.planned ? row.route : card.visual?.camera;
    const value = text(row?.value);
    const slug = value.toLowerCase().replace(/[ _]+/g, '-');
    const byName = catalogue().byId['camera.' + slug];
    const technique = row?.id || (byName?.fields.movement && byName.id) ||
      (value && catalogue().entries.find(entry => entry.fields.movement === value)?.id) ||
      (/^(?:fixed|hold|locked(?:[- ]off)?|static)(?: (?:camera|frame|shot))?[.!]?$/i.test(value) ? 'camera.static' : undefined);
    const setup = {shotId:card.id, movement:row?.value || null};
    if (technique) setup.technique = technique;
    for (const key of ['cue','target','path','end','amplitude','speed']) {
      const value = key === 'speed' ? row?.speed : details?.[key];
      if (text(value)) setup[key] = value;
    }
    return setup;
  }
  function sceneCameraPlan(scene, groups) {
    const routing = typeof module === 'object' && module.exports ? require('./render-routing.js') : root.RENDER_ROUTING;
    const moves = new Map();
    const parts = groups.map(({letter, scope = scene, items, issue}) => {
      const rows = resolve(scope || {}, items.map(item => item.s)).shots;
      const shots = [];
      let previous;
      for (const [index, {s:card, i}] of items.entries()) {
        const medium = scope?.render?.mode || card.shot?.render?.mode || 'generated_video';
        if (!['generated_video','still_camera'].includes(medium) || !routing.isDirectedCard(card) || routing.suppliedFootage(card)) {
          previous = undefined;
          continue;
        }
        const setup = medium === 'still_camera'
          ? {shotId:card.id, movement:card.shot?.render?.camera?.effect || null}
          : cameraSetup(card, rows[index].camera);
        const key = medium + ':' + (setup.technique || setup.movement || '');
        const shotNo = i + 1;
        shots.push({...setup, shotNo});
        if (!moves.has(key)) moves.set(key, {medium, movement:setup.movement,
          ...(setup.technique ? {technique:setup.technique} : {}), ranges:[]});
        const ranges = moves.get(key).ranges;
        if (previous === key && ranges.at(-1).lastShot + 1 === shotNo) ranges.at(-1).lastShot = shotNo;
        else ranges.push({...(letter ? {part:letter} : {}), firstShot:shotNo, lastShot:shotNo});
        previous = key;
      }
      return {...(letter ? {part:letter} : {}), shots, ...(issue ? {issue} : {})};
    });
    return {moves:[...moves.values()], parts};
  }
  const api = {labels, plannedCamera, cameraPlanProblems, cutsWithinMove, movement, scales, arrangements, cutRoles, framing, framingTerms, opticsWords, openingSoundWords, closingState, notes, base, resolve, cameraSetup, sceneCameraPlan, withCameraDefaults, actingFields, actingPauses, orderedSpeech, repeatsShotDescription};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SCENE_DIRECTION = api;
})(typeof window === 'object' ? window : globalThis);
