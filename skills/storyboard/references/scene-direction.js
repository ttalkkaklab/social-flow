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
  // Four states since sceneCameraVersion 2: a full move, a micro move, a reasoned hold, and the rest.
  // A scene that names none of the newer fields reads exactly as before: unlisted beats lock.
  // A shot of a shot-video board (shot-video.js) states its own camera work in shot.cameraWork: a move with
  // its cue, target, path and landing, or camera.static with its reason. Nothing is inherited from the scene.
  /** A shot's camera work once it is stated: a camera technique the catalogue knows, and on a held frame the reason the audience stays in it. */
  function statedCameraWork(card) {
    const work = card?.shot?.cameraWork;
    if (!text(work?.technique) || !movement(work.technique)) return;
    return work.technique !== 'camera.static' || text(work.reason) ? work : undefined;
  }
  function plannedCamera(scene, card) {
    const mode = card.shot?.render?.mode;
    if (mode && mode !== 'generated_video') return;
    const work = statedCameraWork(card);
    if (work) return work.technique !== 'camera.static'
      ? {id:work.technique, value:movement(work.technique), source:'shot', planned:true, route:work, speed:work.speed}
      : {id:'camera.static', value:'static', source:'shot', planned:true, reason:work.reason};
    const defaults = scene?.directionDefaults, moves = defaults?.cameraMoves;
    if (!Array.isArray(moves)) return;
    const move = moves.find(row => row.pictureBeat === card.pictureBeat);
    if (move) return {id:move.technique, value:movement(move.technique), source:'scene', planned:true, route:move, speed:move.speed};
    const hold = defaults.cameraHolds?.find(row => row.pictureBeat === card.pictureBeat);
    if (hold) return {id:'camera.static', value:'static', source:'scene', planned:true, reason:hold.reason};
    if (defaults.cameraRest === 'unset') return {source:'scene', planned:true, unset:true};
    return {id:'camera.static', value:'static', source:'scene', planned:true};
  }
  const isMicro = move => move?.amplitude === 'micro';
  /** move | micro | hold | locked | unset, or undefined when the scene does not own this shot's camera. */
  function cameraState(scene, card) {
    const row = plannedCamera(scene, card);
    if (!row) return;
    return row.unset ? 'unset' : row.route ? (isMicro(row.route) ? 'micro' : 'move') : row.reason ? 'hold' : 'locked';
  }
  const MICRO_TECHNIQUES = ['camera.dolly-in','camera.dolly-out','camera.side-tracking','camera.handheld'];
  const microDolly = move => isMicro(move) && ['camera.dolly-in','camera.dolly-out'].includes(move.technique);
  // A crossfade can conceal a second setup just as easily as a hard cut.
  // Exclude ordinary actions such as cutting a cake, and fades in the soundtrack.
  // A pan or track can reveal a new view without an edit. A second shot
  // or an explicit transition still breaks the run, even after camera travel.
  const changedView = /\b(?:next|new|another|second|different|following|alternate|additional)\s+(?:camera\s+)?(?:view|viewpoint|angle)\b/gi;
  const travelVerb = /\b(?:follow|travell?|track|pan|tilt|crane|dolly|orbit|glide|swing|circle|arc|slide|sweep|rotate|push|pull|drift|move|ease|reframe|approach|zoom)(?:s|d|ed|ing)?\b|\b(?:moving|sliding|gliding|panning|tracking|circling|swinging|rotating|reframing|easing|craning|dollies)\b/i;
  const singleRunEdits = [
    changedView,
    /\b(?:wipe|dissolve|transition|edit|fade)(?:s|d)?\s+(?:\w+ly\s+)?(?:back\s+)?(?:to|into|away|between)\b(?!\s+(?:silence|quiet|music|a whisper)\b)/gi,
    /\b(?:cut(?:s|ting)?|edit(?:s|ing)?)\s+(?:\w+ly\s+)?(?:here|now|there|away|back|between|into|over|off\s+to)\b/gi,
    /\b(?:cut(?:s|ting)?|edit(?:s|ing)?)\s+(?:on[ -](?:the[ -])?(?:action|movement|motion|impact|beat|gesture|sound|match|glance|reveal)|as\b|when\b|reveals?\b|shows?\b|brings?\b)/gi,
    /\b(?:cut|match)[ -]on[ -]action\b|\b(?:cross|parallel|rapid)[ -]?cut(?:s|ting)?\b/gi,
    /\bshot\s*(?:no\.?\s*|#\s*)?(?:0*[2-9]|0*[1-9]\d+|two|three|four|five|six)\b/gi,
    /\b(?:next|new|another|second|different|separate|following|alternate|additional)\s+(?:camera\s+)?(?:shot|setup)\b|\bseparate (?:camera )?(?:view|angle)\b/gi,
    /\b(?:chang(?:e[sd]?|ing)|switch(?:es|ed|ing)?|replac(?:e[sd]?|ing)|swap(?:s|ped|ping)?)\s+(?:the\s+)?camera(?:s|\s+angle)\b/gi,
    /\b(?:switch(?:es|ed|ing)?|chang(?:e[sd]?|ing))\s+(?:(?:over|back)\s+)?to\s+(?:(?:the|an?|other|alternate|another|second|next|new)\s+)*(?:camera|viewpoint)\b/gi,
    /\b(?:go(?:es|ing)?|mov(?:e[sd]?|ing))\s+(?:(?:over|back)\s+)?to\s+(?:the\s+)?camera\s+(?:[a-z]|\d+|one|two|three|four)\b/gi,
    /\bcamera\s+(?:[a-z]|\d+|one|two|three|four)\s+(?:takes over|shows|reveals)\b/gi,
    /\b(?:cut[ -]?aways?|inter[ -]?cut(?:s|ting)?|montage of|shot[ -]reverse[ -]shot|split[ -]screen|match[ -]dissolve)\b/gi,
    /\b(?:a|the|another|new|next|second|separate)\s+(?:reverse[ -](?:angle|shot|view)|cutaway|insert (?:shot|view)|different camera angle)\b/gi,
    /\b(?:switch|switches|switching|jump|jumps|jumping|transition|transitions|transitioning) (?:back )?(?:to|into) (?:an? |the )?(?:shot|angle|view|close[- ]?up|reverse)\b/gi,
    /\b(?:cut(?:s|ting)?|transition(?:s|ing)?)\s+(?:\w+ly\s+)?(?:back\s+)?to\b/gi,
    /\b(?:smash|direct|jump|hard|match|abrupt|whip)[ -]cuts?\b/gi,
    /\bcut(?:s|ting)?\s+(?:from|directly|immediately|abruptly|straight|quickly|over|back|away|into|between)\b|\bcut[ -]?aways?\s+to\b/gi,
    /\b(?:cross[ -]?(?:fad|dissolv)|dissolv|fad)(?:es?|ing)\s+(?:to|into|from)\b(?!\s+(?:silence|quiet|music|a whisper)\b)/gi,
    /\b(?:switch|transition|jump)(?:es|s|ing)?\s+(?:to|into)\s+(?:an? |the )?(?:new|next|different|other|another|second|reverse|wide|close|insert|overhead|side|front|rear|black|white)\b/gi,
    /\b(?:new camera (?:setup|angle)|(?:camera|view)\s+(?:abruptly\s+)?(?:switches|jumps|changes)\s+(?:from|to))\b/gi,
    /(?:^|[.!?:;,]\s*|\b(?:then|now|we|camera|and)\s+)cuts?(?=\s*(?:[.!?:;,]|$))/gim,
  ];
  function cutsWithinMove(words, singleShot = false) {
    const prose = text(words).replace(/"[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|«[^»\n]*»|‘[^\n]*?’(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])'[^\n]*?'(?![\p{L}\p{N}])/gu,' ');
    const edit = /\b(?:cut(?:s|ting)? (?:to|away|back)|(?:jump|hard|match) cut\b|(?:dissolve|fade|switch)(?:s)? to (?:a |the )?(?:shot|view|close[- ]?up|insert|reverse)|(?:take|show|switch to) (?:a |the )?(?:reverse angle|insert shot))\b|(?:^|[.!?;:]\s*|,\s*(?:then\s+)?|\bthen\s+)(?:reverse (?:angle|to)|insert (?:shot|close[- ]?up))\b/gi;
    for (const rule of singleShot ? [edit,...singleRunEdits] : [edit]) {
      for (const found of prose.matchAll(rule)) {
        const clause = prose.slice(0,found.index).split(/[.!?;,\n]/).at(-1).trim();
        if (/\b(?:without|avoid(?:ing)?|never|no|do not|don['’]t|does not|doesn['’]t|must not|instead of)(?:\s+(?:a|any|another|hard|ever|visible|camera|abrupt|single|smash|jump|edit|using|showing|adding|making))*\s*$/i.test(clause)) continue;
        if (singleShot && /\b(?:without|no|avoid|never|do not|don['’]t)\s+(?:\w+\s+){0,3}(?:a|another|the|to|any|into|from|between)\s*$/i.test(clause)) continue;
        if (singleShot && /\b(?:no|avoid|without|never|do not)\s+(?:(?:cuts?|edits?|cut[ -]?aways?|transitions?|dissolves?|wipes?|inserts?)\s+(?:or|and)\s*)+$/i.test(clause)) continue;
        if (rule === changedView) {
          const sentence = prose.slice(0,found.index).split(/[.!?;\n]/).at(-1);
          if (travelVerb.test(sentence) && !/\b(?:abrupt|sudden|jump|switch|cut|edit)\b/i.test(clause)) continue;
        }
        // Continuity notes can prepare the next edit without requesting it here.
        if (singleShot && /\b(?:next|following) (?:shot|view|angle|setup)\b/i.test(found[0]) &&
            /\b(?:for|before|until|match(?:es|ing)?)(?:\s+the)?\s*$/i.test(clause)) continue;
        if (singleShot && /\b(?:audio|sound|music|score|ambience|soundtrack|voice)\s*$/i.test(clause) && /fad|dissolv/i.test(found[0])) continue;
        return true;
      }
    }
    return false;
  }
  function cameraPlanProblems(scene, cards, complete = true, requireDecision = false) {
    const listed = scene?.directionDefaults?.cameraMoves;
    const problems = [];
    const owned = cards.filter(statedCameraWork);
    if (!Array.isArray(listed) && !owned.length) {
      if (cards.some(card => card.visual?.guideFrames?.some(frame => frame.cameraAnchor)))
        problems.push('scene_camera_owner: bind the marked guides to directionDefaults.cameraMoves.');
      if (requireDecision && cards.some(card => !['broll','outro'].includes(card.type) &&
          (!card.shot?.render?.mode || card.shot.render.mode === 'generated_video')))
        problems.push('scene_camera_plan_missing: choose directionDefaults.cameraMoves on scene ' + scene?.no + '. Use [] for a deliberate hold.');
      return problems;
    }
    const moves = listed || [];
    const beats = scene.pictureBeats || [];
    if (scene.directionDefaults?.camera && scene.directionDefaults.camera !== 'camera.static')
      problems.push('scene_camera_owner: set moves by picture beat; other beats take cameraHolds or cameraRest.');
    const moveProblems = (move, where) => {
      if (isMicro(move)) {
        if (!MICRO_TECHNIQUES.includes(move.technique) || ![move.cue,move.target].every(text))
          problems.push('scene_camera_move: a micro move on ' + where + ' takes camera.dolly-in, camera.dolly-out, camera.side-tracking or camera.handheld with a cue and target.');
      } else if (!movement(move.technique) || movement(move.technique) === 'static' || ![move.cue,move.target,move.path,move.end].every(text))
        problems.push('scene_camera_move: choose a moving technique, cue, target, path and landing for ' + where);
      if ([move.path,move.end,move.cue,move.target].some(words => cutsWithinMove(words)))
        problems.push('scene_camera_conflict: describe continuous camera travel for ' + where + '. Give a cut its own shot.');
    };
    for (const move of moves) {
      moveProblems(move, move.pictureBeat);
      if (!beats.some(beat => beat.key === move.pictureBeat))
        problems.push('scene_camera_beat: unknown picture beat ' + move.pictureBeat);
      const shots = cards.filter(card => card.pictureBeat === move.pictureBeat);
      if ((complete && !shots.length) || shots.length > 1)
        problems.push('scene_camera_beat: bind ' + move.pictureBeat + ' to one shot.');
    }
    for (const card of owned) if (card.shot.cameraWork.technique !== 'camera.static') moveProblems(card.shot.cameraWork, card.id);
    for (const hold of scene.directionDefaults?.cameraHolds || []) {
      if (!beats.some(beat => beat.key === hold.pictureBeat))
        problems.push('scene_camera_beat: unknown picture beat ' + hold.pictureBeat);
      if (moves.some(move => move.pictureBeat === hold.pictureBeat))
        problems.push('scene_camera_conflict: ' + hold.pictureBeat + ' is listed as a move and as a hold. Keep one.');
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
      // A micro move draws nothing more: a dolly's second composition is cropped from the shot's own picture.
      if (isMicro(row?.route)) {
        if (framed.some(frame => !frame.derived))
          problems.push('scene_camera_anchors: ' + card.id + ' is a micro move. Its guide is derived from the shot picture; clear the drawn camera anchors.');
      } else if (row?.route && !(anchors.length >= 2 && anchors[0] === 'start' && anchors.at(-1) === 'end' &&
          anchors.slice(1,-1).every(role => role === 'via')))
        problems.push('scene_camera_anchors: ' + card.id + ' needs one start, optional via pictures, then one end within the shot.');
      if (!row?.route && (anchors.length || moves.some(move => move.pictureBeat === card.pictureBeat)))
        problems.push('scene_camera_anchors: ' + card.id + ' needs a ' + (statedCameraWork(card) ? 'camera move' : 'generated scene move') + ' for its camera anchors.');
      if (row && (card.visual?.camera?.movement || catalogue().selected(card).some(choice => choice.entry?.fields.movement)))
        problems.push('scene_camera_owner: ' + card.id + ' keeps a second movement on the shot. ' +
          (statedCameraWork(card) ? 'State its camera work again with shot_icons move.' : 'Clear it with shot_icons move:null.'));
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
      if (planned?.unset) return card;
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
      if (planned?.unset) delete rows.camera;
      else if (planned) rows.camera = planned;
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
    if (Number.isFinite(details?.scale)) setup.scale = details.scale;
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
  /** Measured from staged camera keys: the subject's on-screen size at the landing against the opening, the camera's travel and its turn. */
  function measureCameraKeys(keys) {
    if (!Array.isArray(keys) || !keys.length || keys.some(key => !Array.isArray(key?.position) || !Array.isArray(key?.target))) return;
    const sub = (a,b) => a.map((v,i) => v-b[i]), length = v => Math.hypot(...v), round = (v,d) => Number(v.toFixed(d));
    const first = keys[0], last = keys.at(-1);
    const size = key => (Number.isFinite(first.lensMm) && Number.isFinite(last.lensMm) ? key.lensMm : 1) / Math.max(length(sub(key.target,key.position)), 1e-6);
    let travel = 0;
    for (let i = 1; i < keys.length; i++) travel += length(sub(keys[i].position,keys[i-1].position));
    const a = sub(first.target,first.position), b = sub(last.target,last.position);
    const cos = a.reduce((sum,v,i) => sum + v*b[i], 0) / (length(a)*length(b) || 1);
    return {sizePercent:round(100*size(last)/size(first),1), travelM:round(travel,2), rotationDeg:round(Math.acos(Math.max(-1,Math.min(1,cos)))*180/Math.PI,1)};
  }
  // Previews staged before measurements were recorded still carry the rendered camera samples.
  function measureCameraSamples(samples) {
    const poses = (samples || []).map(sample => sample?.camera).filter(camera => Array.isArray(camera?.position) && Array.isArray(camera?.rotationQuaternion));
    if (poses.length < 2) return;
    const first = poses[0], last = poses.at(-1), round = (v,d) => Number(v.toFixed(d));
    const dot = Math.abs(first.rotationQuaternion.reduce((sum,v,i) => sum + v*last.rotationQuaternion[i], 0));
    let travel = 0;
    for (let i = 1; i < poses.length; i++) travel += Math.hypot(...poses[i].position.map((v,j) => v-poses[i-1].position[j]));
    return {travelM:round(travel,2), rotationDeg:round(2*Math.acos(Math.min(1,dot))*180/Math.PI,1)};
  }
  function cameraMeasure(card) {
    const preview = card?.visual?.stagingPreview;
    return preview?.camera || measureCameraKeys(card?.shot?.location?.staging?.camera) || measureCameraSamples(preview?.contact?.samples);
  }
  const STATE_LABELS = {
    en:{move:'Full move', micro:'Micro move', hold:'Reasoned hold', locked:'Locked, no reason given', unset:'Left to the model'},
    ko:{move:'큰 무브', micro:'미세 무브', hold:'이유 있는 고정', locked:'고정 (이유 없음)', unset:'모델에 맡김'},
  };
  /** What the review page shows for one shot: its camera state, the reason or scale behind it, and the staged measurements. */
  function cameraStateNote(scene, card, lang = 'en') {
    const state = cameraState(scene, card);
    if (!state) return;
    const row = plannedCamera(scene, card), measured = cameraMeasure(card);
    const staged = measured && [measured.sizePercent !== undefined && measured.sizePercent + '%', measured.travelM + ' m', measured.rotationDeg + '°'].filter(Boolean).join(' · ');
    const detail = [state === 'micro' && Number.isFinite(row.route.scale) && 'scale ' + row.route.scale, state === 'hold' && row.reason, staged].filter(Boolean);
    return {state, label:(STATE_LABELS[lang] || STATE_LABELS.en)[state], detail, ...(measured ? {measured} : {})};
  }
  const MOTION_WORDS = /\b(?:mov(?:e|es|ing)|descend(?:s|ing)?|ris(?:e|es|ing)|open(?:s|ing)? wide|widen(?:s|ing)?|push(?:es|ing)?|pull(?:s|ing)?|track(?:s|ing)?|follow(?:s|ing)?|pan(?:s|ning)?|tilt(?:s|ing)?|crane(?:s|ing)?|doll(?:y|ies|ying)|zoom(?:s|ing)?|drift(?:s|ing)?|glid(?:e|es|ing)|travel(?:s|ing)?|sweep(?:s|ing)?|arc(?:s|ing)?|orbit(?:s|ing)?|circl(?:e|es|ing))\b/gi;
  const MOVE_FAMILY = [[/dolly-in|push|crash|slow-zoom-in/, /^(?:mov|push|doll|zoom)/], [/dolly-out|pullback|pushback/, /^(?:mov|pull|doll|open|widen|zoom)/],
    [/follow|tracking|relay|handheld|snorricam|pass-through|push-past/, /^(?:mov|follow|track|travel|glid|drift)/], [/pan/, /^(?:pan|sweep)/], [/tilt/, /^tilt/],
    [/crane|drone/, /^(?:crane|ris|descend|travel|pull)/], [/arc/, /^(?:arc|orbit|circl)/]];
  function policyMotionWords(policy, moves) {
    const allowed = MOVE_FAMILY.filter(([technique]) => moves.some(move => technique.test(move.technique))).map(([,words]) => words);
    const found = new Set();
    for (const clause of text(policy).replace(/"[^"]*"|“[^”]*”/g,' ').split(/[.!?;]+/)) {
      if (/\b(?:never|no|not|without|don't|doesn't|cuts? to)\b/i.test(clause)) continue;
      for (const [word] of clause.matchAll(MOTION_WORDS)) if (!allowed.some(family => family.test(word.toLowerCase()))) found.add(word.toLowerCase());
    }
    return [...found];
  }
  const ROUTE_TURN_LIMITS = [[/^camera\.dolly-/, 15], [/^camera\.(?:follow|reverse-tracking)$/, 45]];
  const stems = words => new Set(text(words).split(/[^\p{L}\p{N}]+/u).filter(word => word.length >= 2).map(word => word.slice(0,2).toLowerCase()));
  /**
   * Places a director may want to look at again. Every row reports; none refuses a write or a plan,
   * and none belongs in a signed plan body.
   */
  function cameraAdvice(win) {
    const scenes = win?.STRUCTURE?.scenes || [];
    const cards = (win?.SCENES || []).filter(card => card && !['broll','outro'].includes(card.type));
    const advice = [], listed = [];
    const ids = shots => shots.slice(0,12).map(card => card.id).join(', ') + (shots.length > 12 ? ' and ' + (shots.length-12) + ' more' : '');
    const add = (code, sceneNo, shots, what) => advice.push({code, ...(sceneNo ? {sceneNo} : {}), shots:shots.map(card => card.id), what});
    // An older board refuses the fields this advice names until the scene tool raises it.
    const raise = (win?.STORY?.sceneCameraVersion ?? 0) < 2 ? ' This board takes those fields after storyboard_scene raises it with sceneCameraVersion 2.' : '';
    for (const scene of scenes) {
      const defaults = scene.directionDefaults || {};
      const members = cards.filter(card => card.scene === scene.no);
      // The shots state their own camera work, or the scene lists it by picture beat.
      const own = members.some(statedCameraWork);
      if (!own && !Array.isArray(defaults.cameraMoves)) continue;
      const moveOf = card => plannedCamera(scene,card)?.route;
      const sceneMoves = own ? members.map(moveOf).filter(Boolean) : defaults.cameraMoves;
      const state = new Map(members.map(card => [card, cameraState(scene,card)]));
      const of = name => members.filter(card => state.get(card) === name);
      const locked = of('locked'), unset = of('unset'), held = [...locked, ...of('hold')];
      if (locked.length) add('camera_hold_unreasoned', scene.no, locked,
        'Scene ' + scene.no + ' locks ' + locked.length + ' shot' + (locked.length > 1 ? 's' : '') + ' with no stated reason (' + ids(locked) +
        '). Give the reason in directionDefaults.cameraHolds, list a move, or leave the beat to the model with cameraRest "unset".' + raise);
      if (unset.length) add('camera_move_unset', scene.no, unset,
        'Scene ' + scene.no + ' leaves the camera of ' + unset.length + ' shot' + (unset.length > 1 ? 's' : '') + ' to the video model (' + ids(unset) + '). No camera sentence is sent for them.');
      const words = held.length ? policyMotionWords(defaults.cameraPolicy, sceneMoves) : [];
      if (words.length) add('camera_policy_motion_words', scene.no, held,
        'Scene ' + scene.no + ' cameraPolicy uses travel words (' + words.join(', ') + ') while ' + held.length + ' of its shots hold. Write an edit as "cut to" and keep travel verbs for the listed moves.');
      const last = members.filter(card => state.get(card)).at(-1);
      for (const card of [...of('move'), ...of('micro')]) {
        const move = moveOf(card);
        listed.push({technique:move.technique, card, sceneNo:scene.no, closes:card === last});
        const measured = cameraMeasure(card), limit = ROUTE_TURN_LIMITS.find(([technique]) => technique.test(move.technique))?.[1];
        const end = card.visual?.stagingPreview?.contact?.samples?.at(-1)?.subjects || {};
        const named = Object.keys(end).filter(id => (' ' + text(move.target).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ') + ' ').includes(' ' + id.toLowerCase().replace(/[-_]/g,' ') + ' '));
        const shape = [limit !== undefined && measured?.rotationDeg > limit && 'the staged camera turns ' + measured.rotationDeg + '° on a ' + move.technique + ' (over ' + limit + '°)',
          named.length && named.every(id => end[id]?.inFrame === false) && 'its target (' + named.join(', ') + ') is outside the frame at the landing'].filter(Boolean);
        if (shape.length) add('camera_route_shape', scene.no, [card], card.id + ': ' + shape.join(' and ') + '. Compare the staged route with the technique, or choose the technique the route draws.');
      }
      if (scene.turn && !of('micro').length) {
        const turn = stems(scene.turn);
        const candidates = locked.filter(card => {
          const lines = card.narration || [];
          if (lines.some(line => line.delivery === 'on_screen' || line.delivery === 'off_screen')) return false;
          return lines.some(line => line.delivery === 'voiceover') || [...stems(card.summary)].filter(stem => turn.has(stem)).length >= 3;
        });
        if (candidates.length) add('camera_turn_held', scene.no, candidates,
          'Scene ' + scene.no + ' holds a silent turn with no stated reason (' + ids(candidates) + '). A place to review: a micro push-in suits a wordless realization or decision; ' + (own ? 'state the reason on the hold when the hold is the point.' : 'name the reason in cameraHolds when the hold is the point.' + raise));
      }
    }
    for (const technique of new Set(listed.map(row => row.technique))) {
      const rows = listed.filter(row => row.technique === technique), closing = rows.filter(row => row.closes);
      if (rows.length < 3 && closing.length < 2) continue;
      add('camera_move_repeat', undefined, rows.map(row => row.card), technique + ' is used ' + rows.length + ' time' + (rows.length > 1 ? 's' : '') + ' in the episode' +
        (closing.length >= 2 ? ', ' + closing.length + ' of them on the last shot of a scene (scenes ' + closing.map(row => row.sceneNo).join(', ') + ')' : '') +
        '. A repeated move reads as a habit; check that each one answers its own cue.');
    }
    return advice;
  }
  const api = {labels, statedCameraWork, plannedCamera, cameraState, microDolly, cameraAdvice, cameraMeasure, cameraStateNote, measureCameraKeys, cameraPlanProblems, cutsWithinMove, movement, scales, arrangements, cutRoles, framing, framingTerms, opticsWords, openingSoundWords, closingState, notes, base, resolve, cameraSetup, sceneCameraPlan, withCameraDefaults, actingFields, actingPauses, orderedSpeech, repeatsShotDescription};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SCENE_DIRECTION = api;
})(typeof window === 'object' ? window : globalThis);
