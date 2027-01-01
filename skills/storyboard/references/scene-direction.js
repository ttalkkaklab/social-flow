// Resolve the board once per scene. The offline review and the request compiler use the same scopes.
(function (root) {
  'use strict';
  const catalogue = () => typeof module === 'object' && module.exports ? require('./film-techniques.js') : root.FILM_TECHNIQUES;
  const lightingContract = () => typeof module === 'object' && module.exports ? require('./lighting-contract.js') : root.LIGHTING_CONTRACT;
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
    const plan = card.shot || {}, camera = card.visual?.camera || {}, view = camera.view || {}, size = plan.size;
    const rollDeg = typeof camera.rollDeg === 'number' && Number.isFinite(camera.rollDeg) ? camera.rollDeg : undefined;
    return {size:scales.includes(size) ? size : '', crop:text(view.crop) || (size && ![...scales, ...arrangements, ...cutRoles, ...Object.keys(legacyViews)].includes(size) ? text(size) : ''),
      angle:plan.angle === 'over' ? '' : plan.angle || '',
      ...(rollDeg !== undefined ? {rollDeg} : {}),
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
  // --no-person: the same ladder for a still with nobody in it (a vent box, a tunnel cutaway).
  const SIZE_WORDS_OBJECT = {
    els: "extreme long shot, the subject tiny in a wide view",
    ls: "wide shot, the whole subject with room around it",
    ws: "wide shot, the whole subject with room around it",
    fs: "full shot, the whole subject edge to edge",
    mfs: "medium full shot, most of the subject",
    ms: "medium shot, the subject's upper part",
    mcu: "medium close-up, the subject's main part filling most of the frame",
    cu: "close-up of the subject",
    choker: "tight close-up of one part of the subject",
    ecu: "extreme close-up",
    insert: "insert, the object fills the frame",
    cutaway: "cutaway"
  };

  // Prepositional phrases, so "<size words>, <angle words>." reads as one sentence.
  // Existing entries stay frozen for historical Flow/GenAI prompt recovery; new presets use
  // positive, validator-safe phrasing that avoids competing setup tokens and negative directives.
  const ANGLE_WORDS = {
    eye: "at eye level",
    shoulder: "at shoulder height",
    hip: "at hip height",
    knee: "at knee height",
    high: "seen from above",
    bird: "looking steeply down at an oblique angle",
    low: "from a low angle, looking up",
    worm: "near the floor looking steeply upward",
    overhead: "from straight overhead",
    dutch: "at a dutch angle, horizon tilted",
    ground: "from ground level, the lens just above the floor",
    over: "over the shoulder of the near person"
  };
  function formatRollDeg(rollDeg) {
    const mag = Number(Math.abs(rollDeg).toFixed(1));
    const dir = rollDeg > 0 ? 'clockwise' : 'counterclockwise';
    return `${mag} degree${mag === 1 ? '' : 's'} ${dir}`;
  }
  function rollWords(rollDeg, asDutch = false) {
    if (typeof rollDeg !== 'number' || !Number.isFinite(rollDeg) || Math.abs(rollDeg) < 0.5) return '';
    const slope = rollDeg > 0 ? 'right side lower' : 'right side higher';
    return asDutch
      ? `at a dutch angle, horizon tilted ${formatRollDeg(rollDeg)}, ${slope}`
      : `with the horizon tilted ${formatRollDeg(rollDeg)}, ${slope}`;
  }
  function anglePhrase(angle, rollDeg) {
    const hasRoll = typeof rollDeg === 'number' && Number.isFinite(rollDeg) && Math.abs(rollDeg) >= 0.5;
    if (!hasRoll) return ANGLE_WORDS[angle] || '';
    if (angle === 'dutch') return rollWords(rollDeg, true);
    return [ANGLE_WORDS[angle], rollWords(rollDeg, false)].filter(Boolean).join(', ');
  }
  function measureCameraOrientation(cameraSample) {
    if (!cameraSample || typeof cameraSample !== 'object') return {};
    let basis = null;
    if (typeof module === 'object' && module.exports) {
      const proj = require('./world-projection.js');
      if (cameraSample.rotationQuaternion !== undefined) basis = proj.basisFromQuaternion(cameraSample.rotationQuaternion);
      else if (cameraSample.position && cameraSample.target) basis = proj.basisFromTarget(cameraSample.position, cameraSample.target, cameraSample.rollDeg);
    } else if (Array.isArray(cameraSample.rotationQuaternion) && cameraSample.rotationQuaternion.length === 4) {
      const q = cameraSample.rotationQuaternion;
      const len = Math.hypot(q[0], q[1], q[2], q[3]);
      if (len > 1e-12) {
        const w = q[0] / len, x = q[1] / len, y = q[2] / len, z = q[3] / len;
        basis = {
          right: [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
          up: [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
          forward: [-2 * (x * z + w * y), -2 * (y * z - w * x), 2 * (x * x + y * y) - 1],
        };
      }
    }
    if (!basis) return {};
    const forwardZ = basis.forward[2], rightZ = basis.right[2], upZ = basis.up[2];
    const horiz = Math.hypot(rightZ, upZ);
    const pitchDeg = Math.atan2(forwardZ, horiz) * 180 / Math.PI;
    const downDeg = -pitchDeg;
    const rollDeg = horiz > 1e-4 ? Math.atan2(rightZ, upZ) * 180 / Math.PI : undefined;
    return { pitchDeg, downDeg, ...(rollDeg !== undefined ? { rollDeg } : {}) };
  }
  function resolveCameraOrientation(card, scene) {
    const frame = framing(card);
    const angle = frame.angle || '';
    const explicitRollDeg = frame.rollDeg;
    const stagedKeys = Array.isArray(card.shot?.location?.staging?.camera) ? card.shot.location.staging.camera : [];
    const planned = plannedCamera(scene, card);
    const moveName = String(planned?.value || card.visual?.camera?.movement || '').trim().toLowerCase().replace(/-/g, ' ');
    let height = 'held', pitch = 'held', roll = 'held';
    if (stagedKeys.length >= 2 && stagedKeys.every(k => Array.isArray(k?.position) && Array.isArray(k?.target))) {
      const a = stagedKeys[0], b = stagedKeys[stagedKeys.length - 1];
      const oa = measureCameraOrientation(a), ob = measureCameraOrientation(b);
      if (Math.abs((b.position[2] || 0) - (a.position[2] || 0)) > 0.15) height = 'changes';
      if (oa.pitchDeg !== undefined && ob.pitchDeg !== undefined && Math.abs(ob.pitchDeg - oa.pitchDeg) > 4) pitch = 'changes';
      const ra = a.rollDeg || 0, rb = b.rollDeg || 0;
      if (Math.abs(rb - ra) > 1) roll = 'changes';
    } else if (moveName && !/^(?:static|fixed|locked)\b/.test(moveName)) {
      if (/\b(?:tilt|aerial dive)\b/.test(moveName)) pitch = 'changes';
      if (/\b(?:crane|pedestal|aerial backward and upward|aerial dive)\b/.test(moveName)) { height = 'changes'; pitch = 'unknown'; }
      if (/\b(?:dolly|arc|handheld|tracking|follow|pass through|relay|blast)\b/.test(moveName) && !/\bdolly zoom\b/.test(moveName)) {
        if (pitch === 'held') pitch = 'unknown';
      }
      if (/\b(?:handheld|snorricam|aerial dive|mounted on the projectile)\b/.test(moveName)) roll = 'unknown';
    }
    return { angle, explicitRollDeg, motion: { height, pitch, roll } };
  }
  function orientationParts(orientation) {
    if (!orientation) return { angleText: '', rollText: '' };
    const angle = orientation.angle;
    const roll = orientation.explicitRollDeg;
    const motion = orientation.motion || { height: 'held', pitch: 'held', roll: 'held' };
    const isHeightAngle = ['shoulder', 'hip', 'knee', 'ground'].includes(angle);
    const isPitchAngle = ['low', 'worm', 'high', 'bird', 'overhead'].includes(angle);
    let angleText = '';
    if (isHeightAngle && motion.height === 'held') {
      const label = { shoulder: 'shoulder-height', hip: 'hip-height', knee: 'knee-height', ground: 'ground-level' }[angle];
      angleText = `Keep the ${label} camera position throughout the shot.`;
    } else if (isPitchAngle && motion.pitch === 'held') {
      const label = { low: 'low-angle upward', worm: 'steep upward floor-level', high: 'high-angle downward', bird: 'steep oblique downward', overhead: 'straight-overhead' }[angle];
      angleText = `Keep the ${label} perspective throughout the shot.`;
    }
    let rollText = '';
    if (roll !== undefined && Math.abs(roll) >= 0.5 && motion.roll === 'held') {
      const slope = roll > 0 ? 'right side lower' : 'right side higher';
      rollText = `Keep the horizon tilted ${formatRollDeg(roll)}, ${slope}, throughout the shot.`;
    } else if (angle === 'dutch' && roll === undefined && motion.roll === 'held') {
      rollText = 'Keep the dutch-angle canted horizon throughout the shot.';
    }
    return { angleText, rollText };
  }
  function orientationWords(orientation, context = {}) {
    if (!orientation) return '';
    const mode = context.mode || 'framing';
    if (mode === 'framing') return anglePhrase(orientation.angle, orientation.explicitRollDeg);
    if (mode === 'maintain') {
      const { angleText, rollText } = orientationParts(orientation);
      return [angleText, rollText].filter(Boolean).join(' ');
    }
    return '';
  }
  // Validate the compiler's exact object framing line without interpreting
  // "of the subject" as a new setup. Leave the scale and real cuts in place.
  function continuityText(prompt, line) {
    if (!line || !prompt) return prompt;
    const lines = prompt.split('\n');
    const i = lines.indexOf(line);
    if (i < 0 || i !== lines.lastIndexOf(line)) return prompt;
    lines[i] = line.replace(/^(Close-up|Tight close-up) of (?:one part of )?the subject(?=[,.])/i,'$1');
    return lines.join('\n');
  }
  function savedFraming(card) {
    const prompt = card.videoDirection?.prompt;
    if (typeof prompt !== 'string' || !prompt.includes('the subject')) return prompt;
    const frame = framing(card), view = card.visual?.camera?.view;
    if (!['cu','choker'].includes(frame.size) || view?.subjectType === 'person' ||
        !(frame.cutRole === 'insert' || ['object','detail'].includes(view?.subjectType))) return prompt;
    const words = [SIZE_WORDS_OBJECT[frame.size],anglePhrase(frame.angle, card.visual?.camera?.rollDeg),...framingTerms(card)].filter(Boolean).join(', ');
    const line = words[0].toUpperCase() + words.slice(1) + '.';
    return line === card.timeline?.framing ? prompt : continuityText(prompt,line);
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
      // In a continuous H3 shot the native turn carries its own gesture and pauses.
      if (scenePrompt && untimed && card.moments?.length && text(line.tts)) {
        delete acting.visual;
        delete acting.leadInSeconds;
        delete acting.tailOutSeconds;
      }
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
      const turns = scenePrompt && card.moments?.length ? orderedSpeech(card).filter(row => text(row.tts)) : [];
      const index = turns.indexOf(line);
      const turn = index >= 0 && turns.length > 1 ? 'Spoken turn ' + (index + 1) + '. ' : '';
      if (line.delivery === 'voiceover') {
        if (fields.length) beats.push(turn + fields.join(' '));
      } else if (fields.length || (!productionOnly && (card.performance?.length || listenerInBeat))) {
        const who = [line.speaker, scenePrompt ? undefined : line.id].filter(Boolean).join(', ');
        const label = listenerInBeat ? 'While ' + listener + ' listens, ' + (who || 'the speaker') + ' speaks' :
          scenePrompt ? (who ? 'As ' + who + ' speaks' : 'During dialogue') :
          concise ? (who || 'Line '+group) : prefix + 'line ' + group + (who ? ' (' + who + ')' : '');
        // A colon after "speaks" introduces new dialogue in a continuous prompt.
        const separator = scenePrompt && card.moments?.length ? ', ' : ': ';
        beats.push(turn + label + (fields.length ? separator + fields.join(' ') : '.'));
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
  const changedView = /\b(?:next|new|another|second|different|following|alternate|additional|fresh|extra)\s+(?:camera\s+)?(?:view|viewpoint|angle|perspective|framing)\b/gi;
  const travelVerb = /\b(?:follow|travell?|track|pan|tilt|crane|dolly|orbit|glide|swing|circle|arc|slide|sweep|rotate|push|pull|drift|move|ease|reframe|approach|zoom)(?:s|d|ed|ing)?\b|\b(?:moving|sliding|gliding|panning|tracking|circling|swinging|rotating|reframing|easing|craning|dollies)\b/i;
  // Classify an edit by the verb, who does it and the destination in
  // this clause. The words between them can describe timing or framing.
  // A shot size and an angle describe different aspects of one setup.
  // Track both across clauses so punctuation cannot conceal a second setup.
  const framingTerm = /\b(?:(?:(?:extreme|medium|tight|wide)[ -]+)?close[ -]?ups?|(?:wide[ -]+establishing|wide|long|full|medium|two|establishing|reaction|detail|insert|tracking|tight|locked|static|fixed|wide[ -]angle)[ -](?:shots?|framings?|views?)|(?:wide|medium|tight)(?=\s*:)|(?:reverse|high|low|overhead|side|front|rear|opposite|different|interior|exterior|aerial|over-the-shoulder|(?:bird|worm)['’]?s?[ -]eye|profile|frontal|top[ -]down|ground[ -]level|point[ -]of[ -]view)[ -](?:angles?|views?|shots?)|(?:interior|exterior|aerial|overhead)(?=[ -](?:wide|long|full|tight|medium|two)[ -]shot)|cu|ecu|mcu|ws|ls|ots|pov)\b/gi;
  const alternatingViews = /\b(?:alternat(?:e[sd]?|ing|ion)|toggl(?:e[sd]?|ing)|intercut(?:s|ting)?|flip(?:s|ped|ping)?|juxtapos(?:e[sd]?|ing)|interlac(?:e[sd]?|ing)|cross[ -]?cut(?:s|ting)?|ping[ -]?pong(?:s|ing)?|back and forth)\b/gi;
  const viewTerm = /^(?:reverse|high|low|overhead|side|front|rear|opposite|different|interior|exterior|aerial|over-the-shoulder|bird|worm|profile|frontal|top|ground|point|ots|pov)\b/i;
  const movesInFrame = /\b(?:walks?|runs?|approach(?:es|ing)|steps?|advances?|leans?|backs?|retreats?|tightens?|widens?|narrows?|fills? the (?:frame|lens)|continuous (?:move|arc|pan|track|orbit)|unbroken (?:move|arc|pan|track|orbit))\b/i;
  const pairSize = /\b(extreme long|medium full|wide|long|full|medium)(?:[- ](?:body|length|figure))?(?:\s+(?:vertical|horizontal|portrait|landscape|eye-level|\d+:\d+))*\s*$/i;
  const framingKey = term => term.toLowerCase().replace(/[- ]+/g,' ').replace(/^wide establishing\b/,'wide').replace(/ (?:angles?|views?|framings?|shots?)$/,'');
  // An explicit ellipsis belongs on a boundary. A clock face or a sign
  // can change independently of elapsed story time.
  const longInterval = /\b(?:minutes?|hours?|days?|weeks?|months?|years?|decades?|centur(?:y|ies)|(?:1[5-9]|[2-9]\d|\d{3,}|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty)\s+seconds?)\b/i;
  const timeVerb = /\b(?:jump|skip|leap|advance|move|go|travel|shift|rewind|resume|progress|fast[ -]?forward)(?:s|d|ed|ping|ing)?\b/i;
  const timeMarker = /\b(?:next|following|previous)\s+(?:day|evening|afternoon|morning|night|dawn|nightfall|week|month|year)\b/i;
  const timeDisplay = /\b(?:timer|clock|watch face|calendar|display|countdown|second hand|minute hand|hour hand|dial|timetable|schedule|ticket|placard|sign|note|label|poster|headline|page)\b/i;
  function timeBreak(prose) {
    for (const sentence of prose.split(/[.!?;\n]/)) {
      for (const clause of sentence.split(/,|\b(?:but|then)\b/i)) {
        if (!clause.trim() || timeDisplay.test(clause) && !/\b(?:film|scene|story|footage|shot|action)\b/i.test(clause)) continue;
        if (/\b(?:no|never|without|avoid|do not|don't|does not|doesn't|must not)\b/i.test(clause)) continue;
        const verb = timeVerb.test(clause);
        if (verb && /\b(?:into the (?:past|future)|yesterday|tomorrow|to (?:nightfall|dawn|dusk|midnight|noon))\b/i.test(clause)) return true;
        if (timeMarker.test(clause) && (verb || /^\s*(?:(?:the|by|on|at|early|late)\s+)?(?:next|following|previous)\b/i.test(clause) ||
            /\b(?:it is|it’s|it's|it becomes|it was|now|later|cut to|dawn of|start of)\b/i.test(clause))) return true;
        if (/\b(?:day|night|morning|evening|dusk|dawn|daylight)\s+(?:turns? (?:to|into)|becomes?|gives? way to)\s+(?:day|night|morning|evening|dusk|dawn|daylight)\b/i.test(clause)) return true;
        const interval = longInterval.exec(clause);
        if (!interval) continue;
        const before = clause.slice(0,interval.index), after = clause.slice(interval.index + interval[0].length);
        if (verb && (/\b(?:forward|back(?:wards?)?|ahead|jump|skip|advance|rewind|shift|skip(?:s|ped)|advances|shifts|jumps|leaps)\b/i.test(before) ||
            /^\s+(?:ahead|forward|back|into the future)\b/i.test(after))) return true;
        if (/^\s+(?:(?:have|has|had|rapidly|quickly|slowly)\s+)*(?:later|earlier|ago|after(?:wards?)?|before|elaps(?:e[sd]?|ing)|pass(?:es|ed)?|(?:go(?:es)?|gone|went) by)\b/i.test(after) ||
            /^\s*after\b/i.test(before)) return true;
      }
    }
    return false;
  }

  // A second named subject can describe another shot without giving
  // either one a size. Count the views even if the second comes first in
  // the sentence. "A shot follows a shot" describes editing, not motion.
  const subjectView = /\b(shot|take|view|angle|setup|perspective|close[ -]?up|pov|one|another)\s+(?:of|on|from|looking|facing|showing|shows|captures|frames|features|covering|reveals|focused on|centered on)\b/gi;
  const viewOrder = /\b(?:followed by|follows|precedes|preceded by|leads? (?:into|to)|replaces|succeeds|alternat(?:e|es|ing) with|interleaved with|paired with|juxtaposed with|overlaid (?:with|on))\b/i;
  function repeatedSubjects(prose) {
    let earlier;
    for (const term of prose.matchAll(subjectView)) {
      if (/^shot on$/i.test(term[0]) && /^\s+(?:an? |the )?(?:[\w.-]+ ){0,3}(?:lens|camera|film|video|mm)\b/i.test(prose.slice(term.index+term[0].length))) continue;
      const front = prose.slice(Math.max(0,term.index - 400),term.index);
      const lead = front.split(/[.!?;\n]/).at(-1);
      // The opening viewpoint describes the same subject as the crop just above it.
      if (/^\s*Opening viewpoint:\s*frontal\s*$/i.test(lead) && /^view of$/i.test(term[0]) &&
          /^\s+the subject\b/i.test(prose.slice(term.index+term[0].length))) continue;
      // The compiler's generic scale line ("Close-up of the subject") and its
      // own "Opening crop:" line describe the same single setup, not a cut.
      if (/^\s*$/.test(lead) && /^close[ -]?up of$/i.test(term[0]) &&
          /^\s+the subject\b/i.test(prose.slice(term.index+term[0].length))) continue;
      if (/^\s*Opening crop:/i.test(lead) && !/\b(?:then|next|another|now|cut|followed by|switch|to an?)\b|→|->/i.test(lead)) continue;
      if (/\b(?:no|not|never|avoid|without|instead of|rather than)\b[^,;]*$/i.test(lead) ||
          /\b(?:same|this|that|keep the|hold the|stay on the|match the|until the|before the next|for the next)\s*$/i.test(lead)) continue;
      const implicit = /^(?:one|another)$/i.test(term[1]);
      if (!implicit && /\b(?:image|picture|frame|clip|footage) of\b.+\b(?:followed by|precedes|leads into)\b/i.test(lead)) return true;
      if (implicit && /^\s+(?:his|her|their|my|the|your)\s+[\w-]+s\b/i.test(prose.slice(term.index+term[0].length))) continue;
      if (earlier) {
        const bridge = prose.slice(earlier.index + earlier[0].length,term.index);
        const linked = viewOrder.test(bridge);
        const source = prose.slice(Math.max(0,earlier.index-400),earlier.index).split(/[.!?;\n]/).at(-1);
        const moved = travelVerb.test(bridge) || movesInFrame.test(bridge) || travelVerb.test(source);
        const sequence = /\b(?:then|and|next|after|before|over|followed by|follows|now|alongside)\b/i.test(bridge);
        if (implicit && (!sequence || /\b(?:of|is|only|just|each|the|to|with|in)\s*$/i.test(bridge))) continue;
        if (!/\b(?:same|single|continuous|unbroken|uninterrupted)\b/i.test(lead) &&
            (linked || !moved)) return true;
      }
      if (!implicit) earlier = term;
    }
    return false;
  }
  function separateFramings(prose) {
    const seen = new Map();
    let travel = false;
    // The ordered performance repeats the framing at each moment. These
    // markers belong to the same path and must not consume its travel cue.
    prose = prose.replace(/\bKeep the continuous view in (?:(?:extreme long|long|wide|full|medium full|medium) shot|(?:(?:medium|tight|extreme) )?close-up) framing at this instant\./g,'');
    // An adapter may list the opening size below an action or a media label.
    for (const [number,sentence] of prose.split(/[.!?;](?=\s|$)|\n/).entries()) {
      const moving = travelVerb.test(sentence.replace(/\b(?:the|a|his|her|their)\s+(?:tracks?|pan|crane|dolly|orbit|slide|swing|circle|arc|lens|approach)\b/gi,'')) || movesInFrame.test(sentence);
      const terms = [...sentence.matchAll(framingTerm)];
      if (!terms.length) {
        if (moving) travel = true;
        continue;
      }
      for (const term of terms) {
        const lead = sentence.slice(0,term.index);
        if (/\b(?:no|not|without|avoid|never|instead of|rather than)\b/i.test(lead)) continue;
        const axis = viewTerm.test(term[0]) ? 'view' : 'size';
        // A two-shot counts people. "Full-body two-shot" repeats a full framing and adds the second person.
        const own = framingKey(term[0]), pair = own==='two' && pairSize.exec(lead)?.[1];
        const keys = pair ? [own,pair.toLowerCase()] : [own], earlier = seen.get(axis);
        const sequence = /\b(?:then|another|followed by|next|afterwards?|back to|instead|now)\b|(?:->|→)/i.test(lead);
        const fixed = /\b(?:locked|static|fixed)\b/i.test(lead);
        const introducesSubject = /^\s+(?:of|on|showing|shows|reveals|captures)\b/i.test(sentence.slice(term.index + term[0].length));
        if (!seen.size && (number && introducesSubject || sequence) && !moving && !travel &&
            /^\s*(?:(?:then|now|next)\s+)?(?:(?:a|an|the)\s+)?$/i.test(lead) &&
            /^(?:close[- ]?up|(?:wide|long|medium|two)[- ]shot)\b/i.test(term[0])) return true;
        if (earlier && !/\b(?:no|not|never|without|avoid)\b/i.test(lead) && viewOrder.test(lead)) return true;
        if (earlier && (!keys.some(key=>earlier.keys.includes(key)) || sequence && !/\bsame\b/i.test(lead)) &&
            ((!moving && !travel) || fixed && earlier.fixed)) return true;
        if (!earlier && seen.size && sequence && !moving && !travel) return true;
        if (travel) seen.clear();
        seen.set(axis,{keys,fixed});
        travel = false;
      }
    }
    return false;
  }
  const editVerb = /\b(?:cut(?:s|ting)?|edit(?:s|ed|ing)?|insert(?:s|ed|ing)?|splic(?:e[sd]?|ing)|switch(?:es|ed|ing)?|chang(?:e[sd]?|ing)|swap(?:s|ped|ping)?|jump(?:s|ed|ing)?|replac(?:e[sd]?|ing)|transition(?:s|ed|ing)?|dissolv(?:e[sd]?|ing)|interpos(?:e[sd]?|ing)|interleav(?:e[sd]?|ing))\b/gi;
  const cameraNoun = /\b(?:cameras?|angles?|views?|viewpoints?|shots?|setups?|perspectives?|framing|pov|inserts?|close[ -]?ups?|cutaways?|footage|montage|reverse|reaction|b[ -]?roll|cu|ecu|ws|ms|mcu|ots)\b/i;
  const cameraSubject = /\b(?:we|then|now|camera|frame|film|shot|edit|scene|view|please|and|so|finally|immediately|next|quickly|directly|briefly|director|editor)\s*$/i;
  function editCommand(verb, before, after) {
    const ahead = after.slice(0,160).split(/[.!?;\n]/)[0].trim();
    const phrase = ahead.replace(/^[:–—-]+\s*/,'').split(/\s+/).slice(0,14).join(' ');
    const imperative = !before || cameraSubject.test(before) || /[:–—]\s*$/.test(before);
    const destination = cameraNoun.test(phrase);
    const shift = /\b(?:to|into|away|back|from|between|onto|towards?|through)\b/i.test(phrase);
    if (/^(?:cut|edit)/i.test(verb)) {
      if (/^cut$/i.test(verb) && /^-off\b/i.test(ahead)) return false;
      if (!ahead || /^[,–—:]/.test(ahead)) return true;
      if (/^(?:through|across|along|by|off by|from view by|out of the frame by)\b/i.test(ahead) && !/\bto\b/i.test(ahead)) return false;
      if (destination && (imperative || shift)) return true;
      if (/\bto\b/i.test(phrase) && (imperative || !/^(?:the|a|an|his|her|their|it|through|into)\b/i.test(phrase))) return true;
      if (!imperative) return false;
      // An explicit physical object can be cut on screen.
      return !/^(?:the|a|an|his|her|their|its|it|through|down|across|along)\b/i.test(phrase);
    }
    if (/^(?:insert|splic|interpos|interleav)/i.test(verb))
      return destination || /\b(?:detail|glimpse|flashback|clip|closeup|cutaway)\b/i.test(phrase) ||
        imperative && !/^(?:an? |the |his |her |their |your )?\w+\s+(?:in|into|through|inside|under|between)\b/i.test(phrase);
    if (/^(?:switch|swapp?|chang|replac)/i.test(verb)) {
      if (/\b(?:the|a|light|power|toggle|wall|small|red)\s*$/i.test(before) && /^switch$/i.test(verb) && /^on\b/i.test(phrase)) return false;
      if (/^(?:the )?(?:hands?|grip|places?|positions?|pace|focus|direction|clothes|expression|sides?)\b/i.test(phrase) && !/\b(?:angle|shot|setup|viewpoint)\b/i.test(phrase)) return false;
      return destination || shift && (imperative || /\b(?:view|angle|camera|perspective)\b/i.test(before));
    }
    return shift && destination;
  }
  const viewSwitch = /\b(?:camera|view|viewpoint|shot|angle)\s+(?:\w+ly\s+)?(?:switches|jumps|changes)\s+(?:\w+ly\s+)?(?:from|to|into|between)\b/gi;
  // A different source can be named without an edit verb, for example
  // "from camera two". A camera in the story can also be a visible prop.
  const alternateCamera = /\b(?:(?:other|second|third|fourth|fifth|another|alternate|alternative|additional|next|different|new|separate|opposite|extra|secondary|2nd|3rd|4th)\s+(?:(?:static|stationary|locked|mounted|handheld|mobile|remote|high|low|overhead|side|rear|front|wide|hidden|fixed|security|film|backup|close-up|roving|tracking)\s+){0,2}(?:camera|cam)(?!\s+(?:operator|assistant|move|position|mark|path|height|angle|distance|speed|axis|placement)\b)|(?:camera|cam)[ \t_-]*(?:(?:number|no\.?|#)\s*)?(?:[b-z]|\d{2,}|[2-9]|two|three|four|five|six|seven|eight|nine|ten)|(?:two|three|four|multiple|both|several)\s+cameras|multi[ -]?cam(?:era)?)\b/gi;
  function cameraProp(before, after) {
    if (/^\s+(?:feet|meters?|metres?|inches|steps?|paces?|degrees?|yards?|cm|mm|m|ft|out of view|off screen)\b/i.test(after)) return true;
    const held = /\b(?:holds?|held|picks? up|sets? down|puts? down|wears?|carries|carrying|brings?|lifts?|packs?|reaches for|grabs?|points? at|touches?|sees?|finds?|passes|hands?|repairs?|removes?|checks?|cleans?|hides?)\s+(?:(?:him|her|them|us|a|an|the|their|his|her|its|small|old|own|red|black)\b\s*){0,4}$/i;
    const source = /\b(?:from|through|using|use|on|to|via|with|of|behind)\s+(?:the |a |an )?$/i.test(before);
    if (source || /^\s*(?:[:–—]|takes over|shows|covers|captures|cuts|films|frames|reveals|records|focuses|tracks|picks up|follows|sees|looks|gives|faces|replaces|watches)\b/i.test(after)) return false;
    return held.test(before) || /^\s+(?:in (?:her|his|their|a) (?:hand|hands|bag)|on (?:her|his|their) (?:neck|shelf)|lies|rests|sits|hangs|falls|drops|breaks|is (?:visible|broken|on))\b/i.test(after);
  }
  const returnCamera = /\b(?:back|return(?:s|ing)?|resume(?:s|d)?|revert(?:s|ed|ing)?)\s+(?:to |on |with )?(?:the )?(?:(?:first|original|prior|initial|previous|earlier|other)\s+(?:cam(?:era)?|view|angle|setup|shot)|(?:cam|camera)[ _-]?(?:a|one|1))\b/gi;
  const fadeBack = /\bfad(?:es?|ing)\s+(?:\w+ly\s+)?out\b(?:[\s.,;:–—-]|then\b|and\b|we\b|\w+ly\b){0,16}fad(?:es?|ing)\s+(?:back\s+)?in\b/gi;
  // An edit can be the subject of a sentence or an imperative followed
  // by punctuation. Do not treat a performer's physical action as an edit.
  const editSubject = /\b(?:cut|edit|insert|dissolve|wipe|transition|fade)\s+(?:\w+ly\s+)?(?:takes?|brings?|sends?|leads?|returns?|moves?|puts?|carries|transports?|follows?|reveals?|changes?|switches|shifts?|shows?|jumps?|lands?|opens?|introduces?|exposes?|occurs?|happens?|comes?|places?|goes|finds?|matches?)\b/gi;
  // Screenplay cues can name only a transition. Check the subject of a
  // finite verb and the object of a command before treating it as an edit.
  const transitionCue = /\b(?:(?:cross[ -]?)?(?:fad(?:es?|ing)|dissolv(?:es?|ing))|transitions?|iris(?:[ -]wipe)?|wipes?|smash|dip|flash|match|jump|flashback)(?:[ -](?:back|in|out|up|down|through|left|right|ahead|forward|across))?\b/gi;
  const audioCue = /\b(?:audio|sounds?|music|score|ambience|soundtrack|voices?|hoofbeats?|(?:foot)?steps?|shouts?|cries|chant(?:ing)?|laughter|breath(?:ing)?|echo(?:es)?|song|track|soundscape|instruments?|room tone)\b/i;
  const screenSubject = /\b(?:screen|camera|image|picture|scene|video|footage|shot|frame|view|film|movie|sequence|visuals?)$/i;
  function visualTransition(token, clause, tail) {
    const lead = clause.replace(/\b(?:(?:then|and|we|now|finally|immediately|directly|briefly|\w+ly)\b\s*)+$/i,'').trim();
    const after = tail.split(/[.,!?:;\n–—]/)[0].trim().replace(/^(?:(?:\w+ly|now|back|up|down|out)\s+)+/i,'');
    const cue = !lead || screenSubject.test(lead) || /\b(?:soft|quick|abrupt|fast|hard|slow|smooth|gentle|visual|black|white|brief|long|short|sudden|rapid|use|add|show|via|with|through|insert|to a|use a|use an|add a|add an)$/i.test(lead);
    const destination = /^(?:to|onto|on|into|from|through|between|across|over|towards?)\b/i.test(after);
    if ((audioCue.test(lead) && !screenSubject.test(lead)) || /^(?:the |a |an )?(?:sound|audio|music|voice|score|track|song|ambience)\b/i.test(after)) return false;
    if (/^(?:smash|jump|match|dip|flash\b)/i.test(token)) {
      if (/^(?:jump|dip)[ -](?:ahead|forward|through)\b/i.test(token)) return cue && (!after || /^(?:in time|to|through|the|black|white)\b/i.test(after));
      if (/^jump/i.test(token) && /^to (?:the beat|his|her|their|your|the side)\b/i.test(after)) return false;
      return cue && /^to\b/i.test(after);
    }
    if (/^flashback/i.test(token)) return destination || cue;
    if (/^cross/i.test(token)) return true;
    if (/^iris$/i.test(token)) return !lead && /^(?:closes|opens)\b/i.test(after);
    if (/^(?:fades|wipes|dissolves|transitions)\b/i.test(token) && !lead) return false;
    return cue && (!after || destination || /^(?:then|and|reveals?|uncovers?|brings?|opens?|leads?)\b/i.test(after));
  }
  const singleRunEdits = [
    editVerb, editSubject, viewSwitch, alternateCamera, alternatingViews, fadeBack,
    // A change of time, place or scene is a boundary even with a fixed camera.
    /\b(?:time[ -]?(?:jump|skip|lapse|cut|shift|leap|warp)|temporal (?:jump|ellipsis|cut)|(?:jump|leap|skip|shift|back|forward|ahead)(?:s|ed|ing)? (?:forward |ahead |back )?in time|flash[ -]?(?:back|forward)|fast[ -]?forward)\b/gi,
    /\b(?:earlier|later)\s+(?:that|the same)\s+(?:morning|afternoon|evening|night|day|year)\b/gi,
    /\b(?:scene|location|setting)\s+(?:change|switch|shift)\b|\b(?:change|shift|switch)\s+of\s+(?:scene|location|setting)\b/gi,
    /\bscene\s*(?:#|number|no\.?)?\s*(?:[2-9]|[1-9]\d+|two|three|four|five|six|seven|eight|nine|ten)\b/gi,
    /\b(?:next|new|another|previous|different|separate|following)\s+(?:scene|setting|location|locale)\b|\bmeanwhile\s*,?\s+(?:in|at|on)\s+(?:another|a different)\b/gi,
    /\b(?:a|the|hard|hidden|invisible|quick|visual|match|abrupt|seamless)\s+splice\b(?!\s+(?:kit|tool|tape|joint))|\b(?:clips?|shots?|scenes?|film|footage|views?)\s+spliced\b/gi,
    /\bthen\s+(?:an? |the )?(?:[\w-]+ ){0,3}shot (?:of|on|from)\b/gi,
    /\b(?:shots?|angles?|framings?|views?|setups?|perspectives?|takes?) (?:per|every|for (?:each|every))\b|\b(?:each|every)\b(?: [\w-]+){1,4} (?:its|their|his|her) own (?:shot|view|angle|setup)\b/gi,
    /\b(?:new|additional|fresh|different|extra|separate) (?:perspectives|shots?|angles|framings|views|setups?|takes?)\b/gi,
    changedView, transitionCue,
    /\b(?:shot|scene|sequence|film|view|footage)\s+(?:ends?(?=[.!?;:]\s*(?:a|an|another|the next)\s+(?:shot|close[ -]?up|scene|view)\b)|(?:shifts?|skips?|jumps?)\s+(?:ahead|forward|back|to a new|to another))\b/gi,
    /\b(?:interior|exterior)[ -]+(?:shots?|views?)\b[^.!?;\n]{1,160}\b(?:interior|exterior)[ -]+(?:shots?|views?)\b|\b(?:int|ext)\.\s+[^\n]{1,200}?\b(?:int|ext)\.\s+/gi,
    /\b(?:interior|exterior|close[ -]?up|wide shot|shot|angle|view)\s+replaces\b/gi,
    /\b(?:brief|quick|short|single|detail)\s+insert(?=\s*(?:[.!?;:\n–—]|$))/gi,
    /\b(?:an?|brief|quick|short|detail|new|another|second|separate|tight|cut to)\s+insert\b(?=\s*(?:[:–—]|\b(?:of|on|between|to|depicts?|captures?|features?|cuts?|focuses on|centers on|depicting|showing|featuring|revealing)\b))/gi,
    /\b(?:wipe|dissolve|transition|edit|fade)(?:s|d)?\s+(?:\w+ly\s+)?(?:back\s+)?(?:to|into|away|between)\b(?!\s+(?:silence|quiet|music|a whisper)\b)/gi,
    /\b(?:cut|match)[ -]on[ -]action\b|\b(?:cross|parallel|rapid)[ -]?cut(?:s|ting)?\b/gi,
    /\b(?:shot|setup|angle)\s*(?:no\.?\s*|#\s*)?(?:0*[2-9]|0*[1-9]\d+|two|three|four|five|six|seven|eight|nine|ten)\b/gi,
    /\b(?:shot|setup|angle|view|camera)\s*[b-z](?=\s*[\]:.)–—-])/gi,
    /\b(?:two|three|four|five|six|seven|eight|nine|ten|multiple|several|both|paired|consecutive|successive|alternating|series of|sequence of|set of|pair of|[2-9]|\d{2,})(?:[ -]+[\w-]+){0,4}[ -]+(?:shots|takes|setups|views|angles|framings|perspectives|inserts|close[- ]?ups)\b/gi,
    /\b(?:next|new|another|(?<!\d[-– ])second|different|separate|following|alternate|additional)\s+(?:[\w-]+[ \t]+){0,4}(?:shot|setup)\b|\bseparate (?:camera )?(?:view|angle)\b/gi,
    returnCamera,
    /\b(?:cut[ -]?aways?|inter[ -]?cut(?:s|ting)?|montage|shots?[ \t/–—-]+reverse[ \t/–—-]+shots?|split[ -]screen|match[ -]dissolve)\b/gi,
    /\b(?:a|the|another|new|next|second|separate)\s+(?:reverse[ -](?:angle|shot|view)|cutaway|insert (?:shot|view)|different camera angle)\b/gi,
    /\b(?:smash|direct|jump|hard|match|abrupt|whip|straight|invisible|sharp|sudden|clean|instant|fast|quick|jarring|hidden|seamless|motivated)[ -]cuts?\b/gi,
    /\b(?:cross[ -]?(?:fad|dissolv)|dissolv|fad)(?:es?|ing)\s+(?:to|into|from|between|across|through)\b(?!\s+(?:silence|quiet|music|a whisper)\b)/gi,
    /\b(?:switch|transition|jump)(?:es|s|ing)?\s+(?:to|into)\s+(?:black|white)\b/gi,
    /\bnew camera (?:setup|angle)\b/gi,
  ];
  function cutsWithinMove(words, singleShot = false) {
    let prose = text(words).replace(/"[^"\n]*"|“[^”\n]*”|「[^」\n]*」|『[^』\n]*』|«[^»\n]*»|‘[^\n]*?’(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])'[^\n]*?'(?![\p{L}\p{N}])/gu,' ');
    const edit = /\b(?:cut(?:s|ting)? (?:to|away|back)|(?:jump|hard|match) cut\b|(?:dissolve|fade|switch)(?:s)? to (?:a |the )?(?:shot|view|close[- ]?up|insert|reverse)|(?:take|show|switch to) (?:a |the )?(?:reverse angle|insert shot))\b|(?:^|[.!?;:]\s*|,\s*(?:then\s+)?|\bthen\s+)(?:reverse (?:angle|to)|insert (?:shot|close[- ]?up))\b/gi;
    if (singleShot) {
      // A negative list can end in "cuts" or name it between two other exclusions.
      prose = prose.replace(/\bno\s+(?:(?:other people|voices?|dialogue|music|captions?|subtitles?|text)(?:\s*,\s*|\s+)(?:(?:or|and)\s+)?)+cuts\b(?=\s*(?:[,.!?;]|or\b|and\b|$))/gi,'no cuts');
      // The compiler appends an arrangement or cut role to one scale and angle.
      // Keep the scale in the check so a subsequent unmotivated setup is still visible.
      prose = prose.replace(/(^|[.!?;\n])(\s*(?:(?:extreme|big|medium|tight)[ -])?(?:close[- ]?up|(?:extreme long|long|wide|full|medium|medium full) shot)\b[^.!?;\n]{0,220}?)(?:,\s*two-shot(?:,\s*(?:insert|reaction) shot)?|,\s*(?:insert|reaction) shot)(?=\s*(?:[.!?;\n]|$))/gi,
        (all, boundary, framing) => /\b(?:then|next|another|now|cut|followed by|switch|to an?)\b|→|->/i.test(framing) ? all : boundary + framing);
      // Remove drink servings before counting shots and their abbreviated repeats.
      prose = prose.replace(/\b(?:shots?|one)\s+of\s+(?:an? |the )?(?:hot |cold |iced |strong |double |single )?(?:espresso|coffee|whiske?y|tequila|vodka|rum|liquor|milk|syrup|ginger|juice)\b/gi,'a drink');
      if (timeBreak(prose) || repeatedSubjects(prose) || separateFramings(prose)) return true;
    }
    for (const rule of singleShot ? [edit,...singleRunEdits] : [edit]) {
      for (const found of prose.matchAll(rule)) {
        const clause = prose.slice(0,found.index).split(/[.!?;,\n]/).at(-1).trim();
        if (singleShot && /(?:^|[ -])cut[s]?$/i.test(found[0]) &&
            /^\s+(?:through|across|along|into|in)\s+(?:(?:an?|the|his|her|their|its)\s+)?[\w-]+\b/i.test(prose.slice(found.index + found[0].length)) &&
            /\b(?:makes?|made|leaves?|gets?|draws?|has|gives?|performs?|traces?|with|using)\s+(?:(?:an?|the|one|quick|fast|short|fresh|clean|sharp|thin|straight|single)\s*){0,4}$/i.test(clause)) continue;
        if (singleShot && /^cuts? to\b/i.test(found[0]) && /\b(?:was|is|been|were|are)\s*$/i.test(clause) &&
            /^cuts? to (?:size|length|fit|shape|measure)\b/i.test(prose.slice(found.index))) continue;
        if (/\b(?:without|avoid(?:ing)?|never|no|do not|don['’]t|does not|doesn['’]t|must not|instead of)(?:\s+(?:a|any|another|straight|clean|quick|hidden|fast|instant|smooth|seamless|sharp|hard|ever|visible|camera|abrupt|single|smash|jump|edit|using|showing|adding|making|start|use|make|show|add|switch|create|introduce|different|additional))*\s*$/i.test(clause)) continue;
        if (singleShot && /\b(?:without|no|avoid|never|do not|don['’]t)\s+(?:\w+\s+){0,3}(?:a|another|the|to|any|into|from|between)\s*$/i.test(clause)) continue;
        if (singleShot && /\b(?:no|avoid|without|never|do not)\s+(?:(?:(?:multiple|several|extra|new|additional|different)\s+)?(?:shots?|setups?|angles?|cuts?|edits?|cut[ -]?aways?|transitions?|dissolves?|wipes?|inserts?)\s+(?:or|and)\s*)+(?:different|additional|new|extra)?$/i.test(clause)) continue;
        if (singleShot && rule === edit && /^cuts? away$/i.test(found[0]) && !cameraSubject.test(clause) &&
            /^\s+(?:a|an|the|her|his|their|its|some)\b/i.test(prose.slice(found.index + found[0].length))) continue;
        // A serving of a drink can be a shot too.
        if (/\bshots?$/i.test(found[0]) && /^\s+(?:of\s+)?(?:an? |the )?(?:hot |cold |iced |strong |double |single )?(?:espresso|coffee|whiske?y|tequila|vodka|rum|liquor|milk|syrup|ginger|juice)\b/i.test(prose.slice(found.index + found[0].length))) continue;
        if (singleShot && /\b(?:no|avoid|without|never)\s+(?:switch|change|shift) of (?:angle|shot|view|scene) (?:or|and)\s*$/i.test(clause)) continue;
        if (rule === alternatingViews) {
          const after = prose.slice(found.index + found[0].length).split(/[.!?;\n]/)[0];
          const before = prose.slice(0,found.index).split(/[.!?;\n]/).at(-1);
          if (/^(?:inter|cross)/i.test(found[0])) return true;
          if (/^\s+(?:(?:the|her|his|their|its|your)\s+)?(?:hands?|grip|feet|focus|gaze|attention|eyes?|lighting|lights?|colors?)\b/i.test(after) &&
              !/\b(?:between|from)\b.*\b(?:shots|angles|views|cameras)\b/i.test(after)) continue;
          const focus = /\b(?:focus(?:es|ed|ing)?|hands?|grip|gaze|eyes?|looks?|attention|foot|feet|color|lighting|lights?)\b/i.test(clause + ' ' + after);
          if ((focus || travelVerb.test(before)) && !/\b(?:shots?|setups?|angles?|views?|cameras|close[- ]?ups?)\b/i.test(after)) continue;
          if (!cameraNoun.test(after) && !/\bcoverage\b/i.test(after) && !/\b(?:views?|angles?|shots?|setups?|cameras|pov|framing|footage|coverage)\b/i.test(before)) continue;
        }
        if (rule === alternateCamera && cameraProp(clause,prose.slice(found.index + found[0].length))) continue;
        if (rule === returnCamera && !/\bcam(?:era)?\b/i.test(found[0])) {
          const sentence = clause + ' ' + prose.slice(found.index).split(/[.!?;\n]/)[0];
          if (travelVerb.test(sentence) && !/\b(?:cut|edit|switch|jump|transition)\b/i.test(clause)) continue;
        }
        if (rule === editVerb && /^cuts?$/i.test(found[0]) &&
            /\b(?:until|before|through|up to|for|to)\s+(?:the\s+)?(?:next\s+|final\s+)?$/i.test(clause + ' ') &&
            !/^\s+(?:to|between|on|into|from|away|back)\b/i.test(prose.slice(found.index + found[0].length))) continue;
        if (rule === editVerb && /^change$/i.test(found[0]) && /\bcontinuity\s*$/i.test(clause) &&
            /^\s*:/.test(prose.slice(found.index + found[0].length))) continue;
        if (rule === editVerb && !editCommand(found[0],clause,prose.slice(found.index + found[0].length))) continue;
        // Allow a physical cut described as a result and references to the
        // boundary which follows this performance.
        if (singleShot && /^(?:cut|edit)s?$/i.test(found[0]) &&
            /\b(?:was|been|is|are|were|freshly|recently|for the next|until the next|before the next|has a|tends the|covers the|bandages the|checks the|examines the)\s*$/i.test(clause)) continue;
        if (rule === transitionCue && !visualTransition(found[0],clause,prose.slice(found.index + found[0].length))) continue;
        if (rule === fadeBack && /\b(?:panel|overlay|counter|countdown|icon|display|glow|reflection|shadow|light)\s*$/i.test(clause)) continue;
        // A continuous arc can land on the reverse without switching cameras.
        if (singleShot && /\breverse[ -](?:shot|view|angle)\b/i.test(found[0])) {
          const sentence = clause + ' ' + prose.slice(found.index).split(/[.!?;\n]/)[0];
          if (travelVerb.test(sentence) && /\b(?:unbroken|continuous|uninterrupted|smooth|single)\s+(?:arc|move|track|pan|orbit|camera move)\b/i.test(sentence) &&
              !/\b(?:cut|edit|switch|jump|transition)\b/i.test(clause)) continue;
        }
        if (rule === changedView) {
          const sentence = prose.slice(0,found.index).split(/[.!?;\n]/).at(-1);
          if (travelVerb.test(sentence) && !/\b(?:abrupt|sudden|jump|switch|cut|edit)\b/i.test(clause)) continue;
        }
        // Continuity notes can prepare the next edit or cite an established scene without requesting a cut here.
        if (singleShot && /\b(?:next|following)(?:\s+[\w-]+){0,4}\s+(?:shot|view|angle|setup|scene|location|setting)\b/i.test(found[0]) &&
            /\b(?:for|before|until|bridge to|match(?:es|ing)?)(?:\s+the)?\s*$/i.test(clause)) continue;
        if (singleShot && /^scene\s*(?:#|number|no\.?)?\s*(?:[2-9]|[1-9]\d+|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(found[0]) &&
            /\b(?:consistent with|matching|from|as in)\s*$/i.test(clause)) continue;
        if (singleShot && /fad|dissolv/i.test(found[0]) && audioCue.test(clause.replace(/\bcross[ -]?$/i,'')) &&
            !screenSubject.test(clause)) continue;
        // An element can appear or vanish within the same view.
        if (singleShot && /\b(?:panel|overlay|counter|countdown|icon|display|glow|reflection|shadow|light)\s*$/i.test(clause) &&
            /^fade[sd]?\s+(?:\w+ly\s+)?(?:back\s+)?(?:into view|away)\b(?!\s+(?:to|into|from)\b)/i.test(prose.slice(found.index))) continue;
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
      const value = defaults[key] || (key === 'lighting' && defaults.lightingSpec?.ambientBase) || (key === 'camera' && scene.videoDirection?.camera);
      if (!value) continue;
      const fields = key === 'camera' && catalogue().byId[value]?.fields;
      rows[key] = {value, source:'scene', ...(fields?.movement ? {id:value} : {}), ...(fields?.speed ? {speed:fields.speed} : {})};
    }
    if (!rows.lighting && defaults.lightingSpec && lightingContract()) {
      const summary = lightingContract().summarizeLighting({ structured: true, source: 'scene', sceneSpec: defaults.lightingSpec });
      if (summary) rows.lighting = { value: summary, source: 'scene' };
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
    const lc = lightingContract();
    const resolvedLighting = lc ? lc.resolveSceneLighting(scene, cards) : null;
    const contract = typeof module === 'object' && module.exports ? require('./structure-contract.js') : root.STRUCTURE_CONTRACT;
    let crossed, layout, carriedLight;
    const shots = cards.map((card, index) => {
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
      const shotLightResolved = resolvedLighting?.ordered[index];
      const structuredLight = plan.lighting && plan.lighting.mode !== 'inherit_scene' && contract?.lightingText ? contract.lightingText(plan.lighting) : '';
      if (text(plan.light) || structuredLight) {
        const resolved = [text(plan.light), structuredLight].filter(Boolean).join(' ');
        rows.lighting = {value:resolved, source:'shot'};
        carriedLight = plan.lighting?.carryToNext ? resolved : undefined;
      } else if (plan.lighting?.mode === 'inherit_scene') {
        carriedLight = undefined;
        if (shotLightResolved?.structured && shotLightResolved.summary) rows.lighting = {value:shotLightResolved.summary, source:'scene'};
      } else if (carriedLight) {
        rows.lighting = {value:carriedLight, source:'carry'};
      } else if (shotLightResolved?.structured && shotLightResolved.summary) {
        rows.lighting = {
          value: shotLightResolved.summary,
          source: shotLightResolved.source === 'carry' ? 'carry' : shotLightResolved.source === 'shot' ? 'shot' : 'scene',
        };
      } else if (text(space.light)) rows.shotLight = {value:space.light, source:'shot'};
      if (text(plan.videoDesign?.continuity)) rows.continuityChange = {value:plan.videoDesign.continuity, source:'shot'};
      const perspective = card.sound?.perspective || plan.depth?.sound;
      if (perspective) rows.soundPerspective = {value:perspective, source:'shot'};
      return rows;
    });
    const common = Object.fromEntries(Object.entries(defaults).filter(([key]) => shots.every(rows => rows[key]?.source === 'scene' && (!['camera','cameraPolicy'].includes(key) || !Array.isArray(scene?.directionDefaults?.cameraMoves)))));
    return {defaults, common, shots, ...(resolvedLighting ? {lightingByShot: resolvedLighting.byId} : {})};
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
    if (card.shot?.techniques?.some(t=>t.id==='camera.speed-ramp')) setup.speedRamp = true;
    const landing = card.shot?.landing;
    if (landing?.subject && landing.crop)
      setup.landing = landing.subject+' — '+landing.crop;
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
  // ponytail: fixed thresholds, set from fourteen live boards on 2027-01-01. Raise them if the reports turn into noise.
  const HOLD_RUN = {shots:5, seconds:30}, MICRO_TRAVEL = 1;
  // A level-out and a sideways swing measure alike as one angle, so the report names each part.
  function turnParts(keys) {
    const aims = [keys?.[0], keys?.at(-1)].map(key => {
      if (!Array.isArray(key?.position) || !Array.isArray(key?.target)) return;
      const [x,y,z] = key.target.map((v,i) => v - key.position[i]);
      return [Math.atan2(x,y), Math.atan2(z,Math.hypot(x,y))].map(v => v * 180 / Math.PI);
    });
    if (!aims[0] || !aims[1]) return '';
    const yaw = Math.abs((aims[1][0] - aims[0][0] + 540) % 360 - 180);
    return ': ' + Math.round(yaw) + '° sideways, tilt ' + Math.round(aims[0][1]) + '° to ' + Math.round(aims[1][1]) + '°';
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
        const gone = named.length > 0 && named.every(id => end[id]?.visible !== false && end[id]?.inFrame === false);
        const shape = [limit !== undefined && measured?.rotationDeg > limit && 'the staged camera turns ' + measured.rotationDeg + '° on a ' + move.technique + ' (over ' + limit + '°)' + turnParts(card.shot?.location?.staging?.camera),
          isMicro(move) && measured?.travelM > MICRO_TRAVEL && 'the staged camera travels ' + measured.travelM + ' m on a micro ' + move.technique,
          microDolly(move) && !gone && Math.abs(measured?.sizePercent / 100 - move.scale) > 0.1 && 'the staged landing shows the subject at ' + measured.sizePercent + '% of its opening size where the move asks for ' + Math.round(move.scale * 100) + '%',
          gone && 'its target (' + named.join(', ') + ') is outside the frame at the landing'].filter(Boolean);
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
    const SCALE_RANK = {els:0, ls:1, ws:1, fs:2, mfs:3, ms:4, mcu:5, cu:6, choker:7, ecu:8};
    const scaleBand = size => {
      const r = size && Object.hasOwn(SCALE_RANK, size) ? SCALE_RANK[size] : undefined;
      return r === undefined ? undefined : r <= 1 ? 'wide' : r <= 4 ? 'medium' : 'close';
    };
    const HOLD_MOTIF = /\b(callback|recurring|parallel|match(?:ed)?[- ]?(?:frame|cut)|repeat(?:s|ed|ing)?\s+(?:[\w-]+\s+){1,6}(?:framing|composition|frame|alignment)|deadpan|time[- ]?lapse|returning\s+composition|same\s+(?:[\w-]+\s+){0,4}(?:framing|composition|frame)\s+(?:as|from)|fixed\s+tableau|bookend|mirror(?:ed)?\s+frame)\b|반복\s*구도|동일\s*(?:프레임|구도)|수미상관|대칭\s*구도|고정\s*대비/iu;
    const normIntent = s => text(s).normalize('NFC').toLowerCase().replace(/[\s\p{P}]+/gu, '');
    const sceneMap = new Map(scenes.map(s => [s.no, s]));
    const orderedNos = [];
    const seenNos = new Set();
    for (const seq of win?.STRUCTURE?.sequences || []) for (const no of seq.scenes || []) if (!seenNos.has(no)) { seenNos.add(no); orderedNos.push(no); }
    for (const s of scenes) if (!seenNos.has(s.no)) { seenNos.add(s.no); orderedNos.push(s.no); }
    const photographic = card => ['generated_video', 'still_camera'].includes(sceneMap.get(card.scene)?.render?.mode ?? card.shot?.render?.mode ?? 'generated_video');
    const playback = orderedNos.flatMap(no => cards.filter(c => c.scene === no));
    const orderedShots = playback.filter(card => photographic(card) && card.shot?.cutRole !== 'insert');
    // Held shots in a row, across scenes: one scene's own cards cannot show how long the picture has been still.
    const shotVideo = typeof module === 'object' && module.exports ? require('./shot-video.js') : root.SHOT_VIDEO;
    let holdRun = [];
    const heldCardSeconds = card => {
      try { return shotVideo?.heldSeconds(card, win?.STORY?.language, sceneMap.get(card.scene)) || Number(card.duration) || 0; }
      catch { return Number(card.duration) || 0; }
    };
    const flushHoldRun = () => {
      const planned = Math.round(holdRun.reduce((sum, card) => sum + heldCardSeconds(card), 0));
      if (holdRun.length >= HOLD_RUN.shots || holdRun.length > 1 && planned >= HOLD_RUN.seconds) {
        const nos = [...new Set(holdRun.map(card => card.scene))];
        const turns = nos.map(no => [no, text(sceneMap.get(no)?.turn).replace(/[.。]$/, '')]).filter(([,turn]) => turn).map(([no,turn]) => 'scene ' + no + ' "' + turn + '"');
        add('camera_hold_run', nos.at(-1), holdRun, holdRun[0].id + ' to ' + holdRun.at(-1).id + ' hold the camera for ' + holdRun.length + ' shots in a row (' + planned + ' planned seconds)' +
          (turns.length ? '. Turns inside: ' + turns.join('; ') : '') + '. Compare a move at the change this stillness has been waiting for. Keep the run where staying still is what the viewer should feel.');
      }
      holdRun = [];
    };
    for (const card of playback) {
      const row = photographic(card) && plannedCamera(sceneMap.get(card.scene), card);
      // A move, an undecided shot, a graphic card or a frame repeated on purpose ends the run.
      if (row && !row.route && !row.unset && !HOLD_MOTIF.test(text(row.reason))) holdRun.push(card); else flushHoldRun();
    }
    flushHoldRun();
    let flatRun = [];
    const flushCrossSceneRun = () => {
      if (flatRun.length >= 3) {
        const runScenes = [...new Set(flatRun.map(r => r.card.scene).filter(n => typeof n === 'number'))];
        const intents = new Set(flatRun.map(r => r.intent).filter(Boolean));
        if (runScenes.length >= 2 && intents.size >= 2) {
          const sizes = [...new Set(flatRun.map(r => r.size))].join('/');
          add('cycle_camera_flatline', runScenes.at(-1), flatRun.map(r => r.card),
            'Consecutive shots across scenes ' + runScenes.join(', ') + ' (' + ids(flatRun.map(r => r.card)) + ') keep the same ' +
            flatRun[0].angle + ' angle, ' + sizes + ' scale band and ' + flatRun[0].tech +
            ' posture while feel/info shifts. Vary distance (e.g. mcu/cu for emotional turns or ws for spatial context), angle, optical depth, or motivate a camera move; keep camera.static with a specific reason where stillness is earned.');
        }
      }
      flatRun = [];
    };
    for (const card of orderedShots) {
      const sc = sceneMap.get(card.scene);
      const f = framing(card);
      const size = f.size || text(card.shot?.size);
      const rank = size && Object.hasOwn(SCALE_RANK, size) ? SCALE_RANK[size] : undefined;
      const feel = normIntent(card.shot?.feel), info = normIntent(card.shot?.info);
      const planned = plannedCamera(sc, card);
      const tech = (planned?.id || text(card.shot?.cameraWork?.technique) || text(card.visual?.camera?.movement) || 'camera.static').toLowerCase();
      const angle = f.angle || text(card.shot?.angle) || 'unset';
      const holdReason = text(card.shot?.cameraWork?.reason) || text(planned?.reason) || text(card.shot?.why);
      const endGuide = (card.visual?.guideFrames || []).find(g => g.cameraAnchor === 'end' && g.referenceUse !== 'pose');
      const endSize = text(endGuide?.framing?.size);
      const hasRack = Array.isArray(card.shot?.techniques) && card.shot.techniques.some(t => t?.id === 'camera.rack-focus');
      const view = card.visual?.camera?.view || {};
      if (rank === undefined || !feel || !info || HOLD_MOTIF.test(holdReason) || hasRack || (endSize && scaleBand(endSize) && scaleBand(endSize) !== scaleBand(size))) {
        flushCrossSceneRun();
        continue;
      }
      const rawPerspective = text(view.perspective).toLowerCase();
      const viewPerspective = rawPerspective && rawPerspective !== 'objective' ? rawPerspective : '';
      const entry = {card, size, rank, band:scaleBand(size), angle, rollDeg:f.rollDeg ?? 0, tech, depth:text(card.shot?.depth?.mode), intent:feel + '|' + info, viewMode:text(view.mode).toLowerCase(), viewPerspective, subjectId:text(view.subjectId), viewerId:text(view.viewerId)};
      if (!flatRun.length) {
        flatRun.push(entry);
      } else {
        const prev = flatRun.at(-1);
        const expressiveViews = new Set(['ots', 'pov', 'rear']);
        const reciprocalOts = prev.viewMode === 'ots' && entry.viewMode === 'ots' && prev.subjectId && entry.subjectId && prev.subjectId !== entry.subjectId;
        const distinctView = prev.viewPerspective !== entry.viewPerspective ||
          ((expressiveViews.has(prev.viewMode) || expressiveViews.has(entry.viewMode)) && prev.viewMode !== entry.viewMode);
        const canExtend = run => {
          if (reciprocalOts || distinctView || entry.angle !== run[0].angle || Math.abs(entry.rollDeg - run[0].rollDeg) >= 5 || entry.tech !== run[0].tech) return false;
          const candidate = [...run, entry];
          const ranks = candidate.map(r => r.rank);
          const spread = Math.max(...ranks) - Math.min(...ranks);
          const bands = new Set(candidate.map(r => r.band));
          const depths = new Set(candidate.map(r => r.depth).filter(Boolean));
          return depths.size <= 1 && (spread <= 1 || bands.size === 1);
        };
        if (!canExtend(flatRun)) {
          const suffix = flatRun.slice(1);
          flushCrossSceneRun();
          flatRun = suffix;
          while (flatRun.length && !canExtend(flatRun)) flatRun.shift();
        }
        flatRun.push(entry);
      }
    }
    flushCrossSceneRun();
    return advice;
  }
  const api = {SIZE_WORDS_OBJECT, ANGLE_WORDS, formatRollDeg, rollWords, anglePhrase, measureCameraOrientation, resolveCameraOrientation, orientationParts, orientationWords, continuityText, savedFraming, labels, statedCameraWork, plannedCamera, cameraState, microDolly, cameraAdvice, cameraMeasure, cameraStateNote, measureCameraKeys, cameraPlanProblems, cutsWithinMove, movement, scales, arrangements, cutRoles, framing, framingTerms, opticsWords, openingSoundWords, closingState, notes, base, resolve, cameraSetup, sceneCameraPlan, withCameraDefaults, actingFields, actingPauses, orderedSpeech, repeatsShotDescription};
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SCENE_DIRECTION = api;
})(typeof window === 'object' ? window : globalThis);
