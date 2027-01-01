import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actingFindings, sceneTurnDirection, bearingWords, checkBearing, checkStoredCamera, bindDraftCamera, cameraDrift, cameraPathUnconfirmed, cameraPromptSections, cameraMoveWords, compileVideoPrompt, shotVisualDirection, shotVisualParts, viewpointLockWords } from '../dist/video-prompt.js';
import { createRequire } from 'node:module';
import { quotedSegments } from '../dist/prompt-language.js';

const require = createRequire(import.meta.url);
const { NEG_RE } = require('../../skills/storyboard/references/assemble-bg-prompt.js');

test('delivery keeps the first letters and words of short native lines', () => {
  for (const [tts,direction] of [['I','Inhale sharply.'],['No','No hesitation, clip the final vowel.']])
    assert.equal(sceneTurnDirection({direction},tts),direction);
});

test('native acting cues cannot supply a second script, including through optional notes', () => {
  const word = '\uc77c\uc5b4\ub098';
  const shot = acting => ({id:'s1', narration:[{id:'l1', speaker:'mina', delivery:'on_screen', tts:word + '!', acting}]});
  for (const acting of [
    {direction:`Shift on '${word}, please.'`}, {direction:`Shift on ${word}`},
    {direction:"Whisper 'don't go'."}, {direction:'Stress ‘wait!’'}, {direction:'Stress ’wait’.'},
    {direction:"Soften on'Wake up'."}, {direction:'Stress "wait".'},
    ...['vocal','visual','context','intent','emotion'].map(key => ({direction:'Whisper.',[key]:`On ‘${word}’`})),
    {direction:'Whisper.',tags:["breathy 'wait'"]},
  ]) {
    assert.deepEqual(actingFindings([shot(acting)]).map(f => f.code), ['shot_acting_required'], JSON.stringify(acting));
    assert.throws(() => compileVideoPrompt(shot(acting),{action:'She turns.'}), /^Error: shot_acting_required:/);
  }
  const direction = "Don't rush the speaker's first word. It’s quiet and doesn’t have the singers' rock 'n' roll rhythm.";
  assert.deepEqual(actingFindings([shot({direction:"’Tis time for the singers' harmony."})]), []);
  const acting = {direction, vocal:'\ub0ae\uac8c'};
  assert.deepEqual(actingFindings([shot(acting)]), []);
  assert.equal(sceneTurnDirection(acting,word + '!',true), direction + ' ' + acting.vocal);
  const {prompt} = compileVideoPrompt(shot({direction}),{action:'She turns.'});
  assert.deepEqual([...quotedSegments(prompt)].map(q => q[0]), ['"' + word + '!"']);
});

test('temporal action, measured speech and reactions use one timeline; MSR dialogue stays slot-bound', () => {
  const shot = { performance: [{kind:'action',character:'hero',text:'Opens the door.',durationSeconds:1},
    {kind:'dialogue',character:'hero',group:1},{kind:'action',character:'hero',text:'Turns away.',durationSeconds:2}],
    narration:[{id:'l1',speaker:'hero',delivery:'on_screen',tts:'Wait.',acting:{leadInSeconds:.2,tailOutSeconds:.3}}],
    visual:{frames:{mode:'reference'}},shot:{videoDesign:{motion:{beats:[{state:'The handle is fully released.'}]}}} };
  const compiled=compileVideoPrompt(shot,{action:'The hero enters.'},{},{mode:'native'});
  assert.equal(compiled.performance.timing,'model_timed');
  assert.equal(compiled.performance.performance[2].startSeconds,null);
  assert.doesNotMatch(compiled.prompt,/"Wait\."/);
  assert.match(compiled.prompt,/Opens the door/);
  assert.match(compiled.prompt,/Visible state: The handle is fully released/);
  const measured=compileVideoPrompt(shot,{action:'The hero enters.'},{},{mode:'audio_conditioned',measureAudio:()=>2});
  assert.equal(measured.performance.durationSeconds,5.5);
  assert.equal(measured.performance.performance[1].speechStartSeconds,1.2);
  assert.equal(measured.performance.performance[2].startSeconds,3.5);
  assert.match(measured.prompt,/Speech interval 1.2–3.2/);
  assert.doesNotMatch(measured.prompt,/"Wait\."/);
});

test('a one-word thought can coincide with the standard subtitle and audio policies', () => {
  for (const tts of ['No.', 'No music.', 'Closed.']) {
    const shot = { narration: [{speaker:'hero', delivery:'voiceover', voiceoverKind:'inner_thought', tts}] };
    const {prompt} = compileVideoPrompt(shot, {action:'She hides the key.',sound:'Gentle wind'});
    assert.match(prompt, /She hides the key/);
    assert.doesNotMatch(prompt, /["“]No\./i);
  }
});

test('a short prompt keeps camera, action, words and delivery while dropping optional notes', () => {
  const long = word => (word + ' ').repeat(60).trim();
  const shot = { shot: { techniques: [{ id: 'camera.dolly-in' }], videoDesign: { before: long('lamp'), continuity: long('rain') } },
    visual: { frames: { mode: 'first' }, camera: { movement: 'dolly in', speed: 'slow', target: 'Bo' }, expression: { bo: long('calm') } },
    performance: [{ kind: 'action', character: 'bo', text: 'Bo turns.', withGroup: 1 }, { kind: 'dialogue', character: 'bo', group: 1 }],
    narration: [{ id: 'l1', speaker: 'bo', delivery: 'on_screen', tts: 'Wait.', acting: { direction: 'Call out sharply.', context: long('cafe'), intent: 'Stop her.' } }] };
  const full = compileVideoPrompt(shot, { action: 'Bo turns.' }, {}, { mode: 'native' });
  const fitted = compileVideoPrompt(shot, { action: 'Bo turns.' }, {}, { mode: 'native', maxCharacters: 700 });
  assert.ok(full.prompt.length > 700 && fitted.prompt.length <= 700, `${full.prompt.length} → ${fitted.prompt.length}`);
  assert.match(fitted.prompt, /The camera slowly pushes in toward Bo/);
  assert.match(fitted.prompt, /Bo turns\..*"Wait\."/);
  assert.match(fitted.prompt, /Call out sharply\./);
  assert.doesNotMatch(fitted.prompt, /lamp|rain|cafe/);
  assert.ok(fitted.warnings.some(w => w.startsWith('prompt_fitted')));
  // The action an action beat already carries is said once.
  assert.equal((full.prompt.match(/Bo turns/g) || []).length, 1);
});

test('compare a repeated move with its planned pace and visible landing',()=>{
  const bind = body => bindDraftCamera(body,[{shotId:'s0001',movement:'dolly in',speed:'slow',target:'a gold coin',end:'The gold coin fills the frame.'}]);
  assert.throws(()=>bind('The camera quickly pushes in toward the coin.'),/scene_camera_conflict.*speed/);
  assert.throws(()=>bind('End on the empty palm with the coin out of frame.'),/scene_camera_conflict.*landing/);
  assert.doesNotThrow(()=>bind('She quickly pushes in the drawer. Start with the coin out of frame. End on the coin.'));
  assert.doesNotThrow(()=>bind('She says "The camera quickly pushes in."'));
  assert.doesNotThrow(()=>bindDraftCamera('The camera quickly pushes in.',[{movement:'dolly in',speed:'slow',speedRamp:true}]));
  assert.doesNotThrow(()=>bindDraftCamera('End on the hand with the coin out of frame.\n[Shot 1]\nShe looks down.\n[Shot 2]\nShe nods.',
    [{movement:'static',end:'The coin in the palm.'},{movement:'static',end:'The empty hand.'}]));
});

test('cameraDrift names a hand-written prompt that drops or locks the board move', async () => {
  assert.equal(cameraDrift('Move the camera straight back along its track 1.35 m.', 'dolly out'), null);
  assert.equal(cameraDrift('Move the camera forward along the track.', 'dolly out'), 'contradicted');
  assert.equal(cameraDrift('Camera: dolly in. Bo points.', 'dolly in'), null);
  assert.equal(cameraDrift('The camera slowly zooms in on the subject from a fixed position.', 'zoom in'), null);
  assert.equal(cameraDrift('Camera stays locked so their movements are unmistakable.', 'dolly in'), 'contradicted');
  assert.equal(cameraDrift('Keep close camera and clean image.', 'zoom in'), 'missing');
  assert.equal(cameraDrift('The camera does not move. Then the camera approaches the card.', 'dolly in'), null);
  assert.equal(cameraDrift('Static camera.', 'static'), null);
  for (const phrase of ['Her eyes soften as she reads, then rise to meet his.', 'Her eyes soften, then slowly rise to meet his.',
    'His shoulders drop, then rise with the breath.', 'Her eyes drop, then follow him out.'])
    assert.equal(cameraDrift(phrase, 'static'), null);
  assert.equal(cameraDrift('Her eyes soften, then the camera rises above the table.', 'static'), 'contradicted');
  assert.equal(cameraDrift('Follow directly from the preceding clause in the same voice and posture.', 'static'), null);
  assert.equal(cameraDrift('Follow the departing guest through the hall.', 'static'), 'contradicted');
  assert.equal(cameraDrift('The camera pans left.', 'pan right'), 'contradicted');
  assert.equal(cameraDrift('Pan right to the cafe counter.', 'pan right'), null);
  assert.equal(cameraDrift('She says "the camera pans right." She walks toward the camera.', 'pan right'), 'missing');
  assert.equal(cameraDrift('Preserve the opening image composition and screen sides.', 'tracking from behind'), 'contradicted');
  assert.equal(cameraDrift('The subject approaches the camera.', 'dolly in'), 'missing');
  assert.equal(cameraDrift('The camera pushes in on the locked door.', 'dolly in'), null);
  assert.equal(cameraDrift('The camera zooms in.', 'pan right'), 'contradicted');
  assert.equal(cameraDrift('The camera never pans right.', 'pan right'), 'contradicted');
  assert.equal(cameraDrift('Push in on her face as she turns toward the camera.', 'dolly in'), null);
  assert.equal(cameraDrift('The camera stays with the hand as she pushes the button.', 'dolly in'), 'missing');
  assert.equal(cameraDrift('The camera pushes in.', 'static'), 'contradicted');
  assert.equal(cameraDrift('Continuous forward walking, camera tracks backward.', 'truck parallel to the subject'), 'contradicted');
  assert.equal(cameraDrift('A steady shot tracking the pupils at a walk.', 'truck parallel to the subject'), 'missing');
});

test('a hold tells a denied list and an actor from a camera move, and names the clause that breaks it', () => {
  const bind = body => bindDraftCamera(body,[{shotId:'s0008',movement:'static'}]);
  for (const held of [
    'Keep the camera completely locked with zero pan, tilt, or zoom.',
    'The camera stays locked, no pan, tilt, or zoom.',
    'Static frame without any pan, tilt or zoom.',
    'Do not pan, tilt, or zoom.',
    'The cockroach halts dead center facing the camera while Mimi and Toby sit still, tracking it with their eyes.',
    'Eye tracking while facing the camera.',
    'The camera stays on the sofa while Mimi tracks the bug.',
    'The camera stays static, then Mimi tracks the bug.',
    'She walks in alongside the tracking camera and stops.',
  ]) assert.doesNotThrow(()=>bind(held),held);
  for (const [moved,clause] of [
    ['Zero tilt, then pan left.','pan left'],
    ['No tilt, pan left.','pan left'],
    ['No tilt. The camera pans left.','camera pans left'],
    ['Never tilt, then pan left.','pan left'],
    ['Camera stays static, then pans left.','pans left'],
    ['The camera holds still before panning left.','panning left'],
    ['Facing the camera, Mimi waits as the camera pans left.','camera pans left'],
    ['The camera slides left past the facing sofa.','camera slides left'],
    ['A tracking camera behind Mimi.','tracking camera behind Mimi'],
  ]) assert.throws(()=>bind(moved),e=>e.message.startsWith('scene_camera_conflict: ')&&e.message.includes(clause),moved);
  assert.equal(cameraDrift('Keep the camera completely locked.','dolly in'),'contradicted');
});

test('saved camera wording distinguishes the physical moves in the catalogue', async () => {
  const catalogue = (await import('../../skills/storyboard/references/film-techniques.js')).default;
  const entries = catalogue.entries.filter(entry => entry.fields.movement && entry.fields.movement !== 'static');
  for (const planned of entries) {
    const movement = planned.fields.movement;
    for (const stated of entries) {
      const prompt = cameraMoveWords({movement:stated.fields.movement, target:'the witness'});
      assert.equal(cameraDrift(prompt, movement) === null, planned === stated, planned.id + ' / ' + stated.id);
    }
    assert.equal(cameraDrift('The camera moves.', movement), 'missing', planned.id);
  }
  assert.equal(cameraDrift('Move closer to the glass.', 'static'), 'contradicted');
  assert.equal(cameraDrift('When the gate opens, track beside the wagon.', 'truck parallel to the subject'), null);
  assert.equal(cameraDrift('The actor tracks the witness. She looks toward the camera and pans right.', 'pan right'), 'missing');
  assert.equal(cameraDrift('The camera watches her circle the wagon.', 'arc shot'), 'missing');
  // Two people who circle each other move themselves; the dolly the shot plans is not contradicted.
  assert.equal(cameraDrift('Up there the king and the club orc, an ordinary orc warrior, circle each other with weapons raised.', 'dolly out'), 'missing');
});

test('a route binds origin, destination and named landing to their roles', () => {
  const street = {path:'Track from the tower to the stable.', end:'End on the east gatepost.'};
  assert.equal(cameraPathUnconfirmed('The camera tracks from the tower to the stable. Settle on the east gatepost.',street),false);
  assert.equal(cameraPathUnconfirmed('The camera tracks from the stable to the tower. Settle on the east gatepost.',street),true);
  assert.equal(cameraPathUnconfirmed('The camera tracks from the tower to the stable. Settle on the west gatepost.',street),true);
  const axle = {target:'the rear axle', path:'Track beside the rear axle.'};
  assert.equal(cameraPathUnconfirmed('The camera trucks alongside the rear axle.',axle),false);
  assert.equal(cameraPathUnconfirmed('The camera trucks alongside the front axle.',axle),true);
  assert.equal(cameraPathUnconfirmed('The camera trucks alongside the rear axle. The front axle breaks.',axle),false);
  assert.equal(cameraPathUnconfirmed('The camera trucks alongside the front axle. The rear axle breaks.',axle),true);
  const east = {end:'Stop at the east end of the wall.'};
  assert.equal(cameraPathUnconfirmed('The camera glides from the west end of the wall to the east end of the wall.',east),false);
  assert.equal(cameraPathUnconfirmed('The camera glides from the east end of the wall to the west end of the wall.',east),true);
  const inside = {path:'Track backward through the gate.', end:'End inside the gate.'};
  assert.equal(cameraPathUnconfirmed('Track backward through the gate. End inside the gate.',inside),false);
  assert.equal(cameraPathUnconfirmed('Track backward through the gate. End outside the gate.',inside),true);
  const bell = {end:'End on the brass bell.'};
  assert.equal(cameraPathUnconfirmed('Pan left. Stop on the bell.',bell),false);
  assert.equal(cameraPathUnconfirmed('Pan left. End on the wooden shutter.',bell),true);
  assert.equal(cameraDrift('The camera pans left. The camera pans right instead.', 'pan left'),'contradicted');
  assert.equal(cameraDrift('The camera pans left. The guard looks right instead.', 'pan left'),null);
});

test('a saved part carries each camera cue and landing only in its own shot', () => {
  const setups = [{shotId:'hand',movement:'dolly in',cue:'The thumb moves.',target:'the ring',
    path:'Move from the doorway to the ring.',end:'The ring fills the frame.'},{shotId:'face',movement:'static'}];
  const draft = '[Shot 1] Ava says "Wait."\n[Shot 2] Bo watches.';
  const bound = bindDraftCamera(draft,setups);
  const [first,second] = cameraPromptSections(bound,2,false);
  for (const words of ['The thumb moves.','the ring','Move from the doorway','The ring fills the frame.','Ava says "Wait."'])
    assert.ok(first.includes(words),words);
  assert.match(second,/static frame/);
  assert.doesNotMatch(second,/ring|thumb/);
  assert.equal(bindDraftCamera(bound,setups),bound);
  const cards = setups.map(shot => ({id:shot.shotId,visual:{camera:shot}}));
  checkStoredCamera(bound,{},cards);
  assert.throws(()=>checkStoredCamera(draft,{},cards),/scene_camera_missing/);
  assert.throws(()=>checkStoredCamera('The camera pans left. Bo watches.',{},cards),/scene_camera_scope/);
  assert.throws(()=>checkStoredCamera('[Shot 1] The camera dollies out.\n[Shot 2] Bo watches.',{},cards),/scene_camera_conflict/);
  const partial = [setups[0],{shotId:'face',movement:null}];
  const manual = 'Shot camera: Ava says "Wait."';
  const mixed = bindDraftCamera('[Shot 1] '+manual+'\n[Shot 2] Bo watches.',partial);
  assert.ok(mixed.includes(manual));
  assert.equal(bindDraftCamera(mixed,partial),mixed);
  checkStoredCamera(mixed,{},[cards[0],{id:'face'}]);
  assert.throws(()=>bindDraftCamera('[Shot 1] Shot camera: The camera dollies out.\n[Shot 2] Bo watches.',partial),/scene_camera_conflict/);
  assert.throws(()=>checkStoredCamera('[Shot 1] Old draft.',{},cards),/scene_camera_scope/);
  cards[1].visual.camera = {movement:'pan right'};
  assert.throws(()=>checkStoredCamera(bound,{},cards),/scene_camera_stale/);
  assert.doesNotMatch(bindDraftCamera(bound,[{shotId:'hand',movement:null},setups[1]]),/The thumb moves/);
  assert.throws(()=>bindDraftCamera(draft.replace('Bo watches.','The camera pans right.'),setups),/scene_camera_conflict: shot 2/);
  assert.throws(()=>bindDraftCamera('[Shot 1] Ava waits.',setups),/expected 2 numbered/);
});

test('horizontal bearing and reference roles distinguish a reverse from a repeated setup', () => {
  const view={azimuth:145,referenceAzimuth:35,referenceUse:'continuity',angleReason:'Reveal her hesitation',viewDescription:'Read her eyes over his shoulder.'};
  assert.match(bearingWords(view),/145 degrees.*screen-left.*her eyes/);
  assert.match(bearingWords({azimuth:0}),/0 degrees.*screen-right/);
  assert.equal(checkBearing(view,'Only wardrobe carries over.'),undefined);
  assert.equal(checkBearing(view,'Continue directly from Image 1.'),'shot_reference_angle_conflict');
  assert.equal(checkBearing({...view,referenceUse:'composition'},''),'shot_reference_angle_conflict');
  assert.equal(checkBearing(view,'From thirty four degrees nearer his front. From 34 degrees closer to profile.'),'shot_azimuth_conflict');
  assert.equal(checkBearing(view,'Horizontal camera bearing 35 degrees'),'shot_azimuth_conflict');
});

test('viewpoint locks cover OTS, POV, rear and non-objective perspectives with positive phrasing only', () => {
  const card = (view, movement = 'static') => ({
    id: 's1',
    visual: { camera: { movement, view: { subject: 'Jae at the door', reason: 'Read his hesitation', crop: 'Jae chest-up in doorway', ...view } } },
  });

  // Plain front / three-quarter objective shots add no extra lock sentence.
  for (const plain of [{ mode: 'front' }, { mode: 'three-quarter-left', perspective: 'objective' }]) {
    const dir = shotVisualDirection(card(plain));
    assert.equal(dir.lockWords, '');
    assert.equal(dir.openingView.length, 1);
  }

  const cases = [
    [{ mode: 'ots', viewerId: 'mina', subjectId: 'jae' }, /mina's soft foreground shoulder anchored at the frame edge throughout the take/],
    [{ mode: 'pov', viewerId: 'mina' }, /Stay locked to mina's first-person eye line throughout the take/],
    [{ mode: 'rear' }, /Keep the camera behind the subject throughout the take/],
    [{ mode: 'front', perspective: 'direct' }, /direct eye contact with the camera lens throughout the take/],
    [{ mode: 'front', perspective: 'voyeuristic', perspectiveDetail: 'half-open doorway' }, /foreground framing obstruction intact throughout the take \(half-open doorway\)/],
    [{ mode: 'front', perspective: 'reflection', perspectiveDetail: 'bathroom mirror' }, /reflective surface throughout the take \(bathroom mirror\)/],
    [{ mode: 'front', perspective: 'diegetic', perspectiveDetail: 'CCTV monitor' }, /diegetic screen or device view throughout the take \(CCTV monitor\)/],
    [{ mode: 'front', perspective: 'inside-object', perspectiveDetail: 'car trunk' }, /enclosing object throughout the take \(car trunk\)/],
  ];

  for (const [view, pattern] of cases) {
    const shot = card(view);
    const dir = shotVisualDirection(shot);
    assert.match(dir.lockWords, pattern);
    assert.ok(dir.openingView.includes(dir.lockWords));
    assert.equal(NEG_RE.test(dir.lockWords), false, dir.lockWords);
    NEG_RE.lastIndex = 0;
    assert.doesNotMatch(dir.lockWords, /\bwithout\b/i);
    assert.equal(cameraDrift(dir.lockWords, 'static'), null, dir.lockWords);
    assert.equal(cameraDrift('The camera pushes in toward Jae. ' + dir.lockWords, 'dolly in'), null, dir.lockWords);

    // Both v2 shotVisualParts and legacy compileVideoPrompt include the lock.
    assert.ok(shotVisualParts(shot, {}, {}, '').some(part => part.kind === 'view' && part.text === dir.lockWords));
    const { prompt } = compileVideoPrompt(shot, { action: 'Jae steps forward.' });
    assert.ok(prompt.includes(dir.lockWords));
  }

  // Full moving camera suppresses conflicting rear/ots/pov locks; micro moves keep them.
  const movingRear = shotVisualDirection({
    id: 's0099',
    shot: { size: 'ms', angle: 'eye', cameraWork: { technique: 'camera.arc', reason: 'Reveal face.' } },
    visual: { camera: { movement: 'arc shot', speed: 'steady', view: { subject: 'Mina', crop: 'Waist up.', reason: 'Start behind.', mode: 'rear' } } },
  });
  assert.equal(movingRear.lockWords, '');
  const microRear = shotVisualDirection({
    id: 's0099',
    shot: { size: 'ms', angle: 'eye', cameraWork: { technique: 'camera.dolly-in', amplitude: 'micro', reason: 'Subtle tension.' } },
    visual: { camera: { movement: 'dolly in', amplitude: 'micro', view: { subject: 'Mina', crop: 'Waist up.', reason: 'Stay behind.', mode: 'rear' } } },
  });
  assert.match(microRear.lockWords, /Keep the camera behind the subject throughout the take/);

  // Delegates to shot-view.js viewpointLock when passed explicitly.
  const delegated = viewpointLockWords({ mode: 'ots', viewerId: 'mina' }, { viewpointLock: () => 'Custom lock from shot-view' });
  assert.equal(delegated, 'Custom lock from shot-view.');
});

test('shotVisualDirection drops default MCU upper-third wording when shot.composition owns eye line', () => {
  const tightComp = {
    mode: 'intentional', subject: 'mina', subjectKind: 'face',
    position: 'far-left', eyeHeight: 0.48, headroom: 'tight',
    lookRoom: 'none', movement: 'stationary', leadRoom: 'none',
    reason: 'Hold tension on the left edge'
  };
  const composed = shotVisualDirection({ id: 's1', shot: { size: 'mcu', composition: tightComp } });
  assert.doesNotMatch(composed.sizeWords, /eyes near the upper third/);
  assert.match(composed.sizeWords, /medium close-up/i);

  const standard = shotVisualDirection({ id: 's1', shot: { size: 'mcu' } });
  assert.match(standard.sizeWords, /eyes near the upper third/);
});

test('short-sided framing and low-key lighting emit positive anti-recentering and lighting_lock parts', () => {
  const shot = {
    id: 's0042',
    shot: {
      size: 'cu', angle: 'eye',
      framing: {
        balance: 'short_sided',
        subjectPlacement: { subjectId: 'seoyeon', horizontal: 'far-left' },
        leadRoom: { state: 'short-sided' },
        headroom: 'tight',
      },
      lighting: {
        mode: 'angle_and_exposure', keyDirection: 'rear-right-rim', contrastLevel: 'high_contrast_low_key',
        faceExposure: 'front_in_shadow_rim_only', eyeLight: { mode: 'pinpoint_catchlight' },
        backgroundFalloff: 'dark_suppressed',
      },
    },
    visual: { camera: { movement: 'static' } },
  };
  const parts = shotVisualParts(shot, {}, {}, '');
  const lockPart = parts.find(p => p.kind === 'lighting_lock');
  assert.ok(lockPart);
  assert.match(lockPart.text, /Lighting continuity: preserve the opening's deep front-face shadow and rear rim light, tiny eye catchlight, and dark background falloff/i);
  assert.equal(NEG_RE.test(lockPart.text), false, lockPart.text);
  NEG_RE.lastIndex = 0;
  const framingLock = parts.find(p => p.kind === 'view' && /Maintain the asymmetric off-center framing/i.test(p.text));
  assert.ok(framingLock);
  assert.equal(NEG_RE.test(framingLock.text), false, framingLock.text);
  NEG_RE.lastIndex = 0;
});
