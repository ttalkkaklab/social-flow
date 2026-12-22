import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bearingWords, checkBearing, attributeWords, checkStoredCamera, bindDraftCamera, cameraDrift, cameraPathUnconfirmed, cameraPromptSections, cameraMoveUnknown, cameraMoveWords, resolvedDirection, sceneCameraMoves, shotVisualWords, withMicroWording, compileVideoPrompt, sceneCameraDirection } from '../dist/video-prompt.js';
import { microCameraWording } from '../dist/scene-prompt-profile.js';

test('a directed dolly zoom couples travel with opposite lens movement', () => {
  const target = 'the witness';
  assert.match(cameraMoveWords({movement:'dolly zoom in', target}), /forward while zooming out, keeping the witness the same size/);
  assert.match(cameraMoveWords({movement:'dolly zoom out', target}), /back while zooming in, keeping the witness the same size/);
  for (const [move, travel, lens] of [['in', 'in', 'out'], ['out', 'out', 'in']]) {
    const movement = 'dolly zoom ' + move;
    assert.equal(cameraDrift(cameraMoveWords({movement, target}), movement), null);
    assert.equal(cameraDrift('The camera dollies ' + travel + ' while zooming ' + lens + '.', movement), null);
    assert.equal(cameraDrift('The camera zooms ' + lens + ' while dollying ' + travel + '.', movement), null);
    assert.equal(cameraDrift('The camera dollies ' + lens + ' while zooming ' + travel + '.', movement), 'contradicted');
    assert.equal(cameraDrift('The camera dollies ' + travel + ' while zooming ' + travel + '.', movement), 'contradicted');
    assert.equal(cameraDrift('The camera dollies ' + travel + '.', movement), 'missing');
  }
});

test('MSR and frame video prompts keep the authored detail view instead of old portrait instructions', () => {
  const view = { subject: 'Mina’s fingers', crop: 'Only the fingers and the key fill the frame', reason: 'The grip reveals her fear', mode: 'profile-right' };
  for (const mode of ['reference', 'first']) {
    const shot = { shot: { size: 'cu', angle: 'eye', techniques: [{ id: 'camera.rear' }] },
      visual: { frames: { mode }, camera: { view, framing: 'a frontal portrait', rear: true, movement: 'static' } } };
    const compiled = compileVideoPrompt(shot, { action: 'The fingers tighten.' });
    assert.match(compiled.prompt, /Only the fingers and the key/);
    assert.match(compiled.prompt, /right profile.*facing camera-right/);
    assert.doesNotMatch(compiled.prompt, /from behind|frontal portrait|face and/);
    assert.equal(compiled.directionBindings.find(b => b.attribute === 'view').via, 'prompt');
  }
});

test('an action move and its beat accents compile into the prompt, each accent on its named moment', () => {
  const shot = { shot: { render: { mode: 'generated_video' }, techniques: [{ id: 'camera.crash-zoom' },
    { id: 'camera.speed-ramp', on: 'the moment the kick lands' }, { id: 'camera.impact-shake' }] },
    visual: { frames: { mode: 'first' }, camera: { movement: 'zoom in crash', speed: 'fast', target: 'the drone lens' } } };
  const { prompt, directionBindings, warnings } = compileVideoPrompt(shot, { action: 'The courier stops.' });
  assert.match(prompt, /The camera quickly crash zooms onto the drone lens in under half a second/);
  assert.match(prompt, /slows almost to a stop at the moment the kick lands, then snaps back/);
  assert.match(prompt, /jolts once on each impact and settles/); // no moment given: the accent's own default
  assert.doesNotMatch(prompt, /\{(cue|target)\}/);
  assert.equal(directionBindings.find(b => b.value === 'camera.speed-ramp').via, 'prompt');
  assert.deepEqual(warnings, []);
});

test('current icon values compile with viewpoint and explicit delivery bindings', () => {
  const shot = { shot: { render: { mode: 'generated_video' }, size: 'ms', angle: 'eye',
    techniques: [{ id: 'camera.dolly-in' }, { id: 'camera.rear' }, { id: 'camera.rack-focus', from: 'the pouch', to: 'the leader' }] },
    visual: { frames: { mode: 'reference' }, camera: { movement: 'dolly in', speed: 'slow', target: 'the leader' } }, transition: 'dip' };
  const source = { action: 'The leader weighs the pouch.', sound: 'wind' };
  const before = compileVideoPrompt(shot, source);
  assert.match(before.prompt, /Medium shot, waist up, at eye level/);
  assert.match(before.prompt, /slowly pushes in toward the leader/);
  assert.match(before.prompt, /View the subject from behind/);
  assert.match(before.prompt, /Rack focus from the pouch to the leader/);
  assert.equal(before.directionBindings.find(b => b.attribute === 'framePlan').via, 'adapter');
  assert.equal(before.directionBindings.find(b => b.attribute === 'transition').via, 'assembly');
  shot.visual.camera = { movement: 'static' };
  shot.shot.techniques = [{ id: 'camera.static' }];
  const after = compileVideoPrompt(shot, source);
  assert.match(after.prompt, /holds a static frame/);
  assert.doesNotMatch(after.prompt, /pushes in|Rack focus|from behind/);
  assert.deepEqual(source, { action: 'The leader weighs the pouch.', sound: 'wind' });
  shot.shot.techniques.push({ id: 'unknown.technique' });
  assert.equal(compileVideoPrompt(shot, source).directionBindings.find(b => b.value === 'unknown.technique').via, 'unmapped');
  shot.shot.techniques.push({ id: 'timing.dialogue' });
  assert.equal(compileVideoPrompt(shot, source).directionBindings.find(b => b.value === 'timing.dialogue').via, 'guidance');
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

test('the shot expression is named and held in the video prompt', () => {
  const shot = { shot: { size: 'mcu', angle: 'eye' }, visual: { frames: { mode: 'first' }, camera: { movement: 'static' },
    expression: { 'na-ri': 'brows drawn together, lips pressed shut.' } } };
  const { prompt } = compileVideoPrompt(shot, { action: 'She nods once.' }, { 'na-ri': 'Na-ri' });
  assert.match(prompt, /She nods once\. Expressions, held to the last frame unless the action changes them: Na-ri: brows drawn together, lips pressed shut\./);
});

test('a bystander and extras stay in the video prompt as people the opening picture shows', () => {
  const shot = { shot: { size: 'ls', angle: 'eye' }, visual: { frames: { mode: 'reference' }, character: ['coach'], bystanders: ['bin'], extras: 'four children in orange bibs chase a ball' } };
  const { prompt } = compileVideoPrompt(shot, { action: 'The coach points at the far goal.' });
  assert.match(prompt, /The opening picture also shows bin, who stays in the frame and never speaks\./);
  assert.match(prompt, /Unnamed people in the frame: four children in orange bibs chase a ball\./);
  assert.doesNotMatch(compileVideoPrompt({ ...shot, visual: { frames: { mode: 'reference' }, character: ['coach'] } }, { action: 'x' }).prompt, /opening picture also|Unnamed people/);
});

test('a movement written without its technique takes the catalogue sentence; an unchosen move is named', () => {
  const shot = { shot: {}, visual: { frames: { mode: 'first' }, camera: { movement: 'dolly in', speed: 'slow', target: 'the gate' } } };
  const { prompt, warnings } = compileVideoPrompt(shot, { action: 'She stops.' });
  assert.match(prompt, /The camera slowly pushes in toward the gate/);
  shot.visual.camera.movement = 'dolly in along the left rail after the latch opens';
  const detailed = compileVideoPrompt(shot, { action: 'She stops.' }).prompt;
  assert.match(detailed, /along the left rail after the latch opens/);
  assert.match(detailed, /the gate/);
  const locked = compileVideoPrompt(shot, { action: 'Preserve the opening image composition. She stops.' });
  assert.ok(locked.warnings.some(w => w.startsWith('camera_move_contradicted')));
  assert.doesNotMatch(prompt, /Camera: /);
  assert.ok(!warnings.some(w => w.startsWith('camera_move_unset')));
  assert.ok(compileVideoPrompt({ shot: {}, visual: { frames: { mode: 'first' } } }, { action: 'x' }).warnings.some(w => w.startsWith('camera_move_unset')));
});

test('a crop copied into three fields appears once in the static shot framing', () => {
  const crop = 'The hand and key fill the frame.';
  const card = {shot:{size:'ecu',angle:'low'}, visual:{camera:{movement:'static',
    view:{subject:'The key',subjectType:'detail',crop,mode:'front',reason:'See the cut edge'}}}};
  const rows = {continuityChange:{value:crop,source:'shot'}};
  const framing = shotVisualWords(card,rows,{},'',crop);
  assert.equal(framing.split(crop).length - 1,1);
  assert.match(framing,/low angle/i);
  assert.match(shotVisualWords(card,rows,{},'','Tilt toward the door.'),/Tilt toward the door/);
});

test('the camera follows visible paths on cue and preserves deliberate holds', () => {
  assert.match(cameraMoveWords({movement:'handheld body-mounted facing the subject',target:'Mina'}),
    /stays body-mounted on Mina, the face fixed in frame while the background moves/);
  const legacy = {movement:'pan',purpose:'Follow his pointing hand to the empty place on the opposite court.'};
  assert.equal(cameraMoveWords(legacy),'The camera pans. ' + legacy.purpose);
  assert.equal(cameraMoveWords({...legacy,purpose:'Make the viewer feel lonely.'}),'The camera pans.');
  assert.equal(cameraMoveWords({...legacy,movement:'static'}),'The camera holds a static frame.');
  const move = cameraMoveWords({...legacy,movement:'dolly-in',target:'the gate',cue:'the latch lifting',path:'Pass the railing on the left. Pause at the hinge.'});
  assert.equal(move,'Camera cue: the latch lifting. The camera pushes in toward the gate. Pass the railing on the left. Pause at the hinge.');
  assert.doesNotMatch(cameraMoveWords({...legacy,path:'Pass the net post.'}),/Follow his/);
  assert.equal(cameraMoveWords({movement:'arc shot',target:'Mina',path:'Keep her on the left third.'}),
    'The camera arcs around Mina. Keep her on the left third.');
});

test('a prompt over the limit lets design notes, acting fields and expressions go before the camera, action or lines', () => {
  const long = word => (word + ' ').repeat(60).trim();
  const shot = { shot: { techniques: [{ id: 'camera.dolly-in' }], videoDesign: { before: long('lamp'), continuity: long('rain') } },
    visual: { frames: { mode: 'first' }, camera: { movement: 'dolly in', speed: 'slow', target: 'Bo' }, expression: { bo: long('calm') } },
    performance: [{ kind: 'action', character: 'bo', text: 'Bo turns.', withGroup: 1 }, { kind: 'dialogue', character: 'bo', group: 1 }],
    narration: [{ id: 'l1', speaker: 'bo', delivery: 'on_screen', tts: 'Wait.', acting: { context: long('cafe'), intent: 'Stop her.' } }] };
  const full = compileVideoPrompt(shot, { action: 'Bo turns.' }, {}, { mode: 'native' });
  const fitted = compileVideoPrompt(shot, { action: 'Bo turns.' }, {}, { mode: 'native', maxCharacters: 700 });
  assert.ok(full.prompt.length > 700 && fitted.prompt.length <= 700, `${full.prompt.length} → ${fitted.prompt.length}`);
  assert.match(fitted.prompt, /The camera slowly pushes in toward Bo/);
  assert.match(fitted.prompt, /Bo turns\..*"Wait\."/);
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

test('the saved shot needs evidence of its target, landmarks and direction of travel', () => {
  const camera = {target:'the wagon',path:'Track right beside the wagon through the arch to the inner street.'};
  assert.equal(cameraPathUnconfirmed('The camera trucks alongside the wagon through the arch and settles in the inner street.',camera),false);
  assert.equal(cameraPathUnconfirmed('The camera tracks left beside the wagon through the arch to the inner street.',camera),true);
  assert.equal(cameraPathUnconfirmed('The wagon crosses the arch on the inner street. The camera trucks alongside the flag across the roof.',camera),true);
  assert.equal(cameraPathUnconfirmed('The camera tracks alongside.',camera),true);
});

test('mounting and flying through openings need a moving camera of their own', () => {
  const mounted = 'tracking mounted on the projectile', openings = 'tracking through openings';
  assert.equal(cameraDrift('The camera rides on the paper dart, its tip fixed in frame as the room streams past.', mounted), null);
  assert.equal(cameraDrift('The paper dart flies past the camera and sticks in the door.', mounted), 'missing');
  assert.equal(cameraDrift('The camera follows behind the paper dart.', mounted), 'contradicted');
  assert.equal(cameraDrift('Fly through the open window and then through the arch.', openings), null);
  assert.equal(cameraDrift('The camera flies through the open window and then through the arch, following the bird.', openings), null);
  assert.equal(cameraDrift('The bird flies through the open window and then through the arch.', openings), 'missing');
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

test('the EP02 parapet shot distinguishes camera-right travel from the near tower clearing screen left', () => {
  const card = {target:'the roofs between the watchtower and the distant keep', path:'Truck parallel to the wall toward the right, level with the parapet as the near watchtower clears the left edge.',
    end:'Remain at parapet height with the near tower clear and the keep still on the right.'};
  const prompt = 'At wall-walk height the near watchtower on the left masks rows of roofs. The distant keep stands on the right against the ridge. Truck parallel to the curtain wall toward the right at constant parapet height and focal length. The near watchtower sweeps out at the left edge and reveals successive roofs and streets. The distant keep barely moves against the ridge. Remain at parapet height with the near tower clear and the keep still on the right.';
  assert.equal(cameraPathUnconfirmed(prompt,card), false);
  assert.equal(cameraPathUnconfirmed(prompt.replace('toward the right', 'toward the left'),card), true);
  assert.equal(cameraPathUnconfirmed(prompt + ' Now the camera tracks left.',card),true);
  assert.equal(cameraPathUnconfirmed(prompt.replace('keep still on the right', 'keep still on the left'),card),true);
  const partial = {path:'Truck parallel to the wall toward the right.',target:'watchtower'};
  assert.equal(cameraPathUnconfirmed('Truck parallel to the wall toward the right as the watchtower clears the frame.',partial),false);
  assert.equal(cameraPathUnconfirmed('Truck parallel to the wall toward the right. The guide sketches the watchtower.',partial),true);
  const landing = {end:'End on all three men.'};
  assert.equal(cameraPathUnconfirmed('The wider composition admits all three torsos and the shopfronts on the right. Reach the front-side view as the pointing hand lowers.',landing),false);
});

test('the EP02 crane has to reach the face named in its path even when the intended actor speaks later', () => {
  const card = {target:'Jinsu’s raised face under the arch',
    path:'Crane up continuously from wheel height beside the cart to the height of Jinsu’s face, bringing the vault and his lips into the same composition.',
    end:'Hold at Jinsu’s eye level on his upturned face beneath the arch until he finishes his line.'};
  const direction = 'As the wheel rolls clear, the camera cranes up continuously from wheel height beside the cart to the height of Jinsu’s face. It settles on his raised three-quarter profile under the arch, with the vault and his lips in one frame and the timber door on his right.';
  const speech = ' Jinsu speaks aloud, amazed: "와 이 성 어마무시하네."';
  assert.equal(cameraPathUnconfirmed(direction + speech,card),false);
  assert.equal(cameraPathUnconfirmed(direction.replace('height of Jinsu’s face', 'height of Doren’s face') + speech,card),true);
  assert.equal(cameraPathUnconfirmed(direction.replace('Jinsu’s face', 'his face') + speech,card),false);
  assert.equal(cameraPathUnconfirmed(direction.replace('on his raised three-quarter profile', 'on the raised profile of Doren') + speech,card),true);
  assert.equal(cameraPathUnconfirmed(direction.replace('on his raised three-quarter profile', 'on the raised profile of Jinsu') + ' Doren watches.',card),false);
  const reaction = {target:'Jinsu',path:'Track alongside Jinsu.',end:'End on Doren’s face.'};
  assert.equal(cameraPathUnconfirmed('Track alongside Jinsu. End on Doren’s face.',reaction),false);
  assert.equal(cameraPathUnconfirmed('Track alongside Jinsu. End on Jinsu’s face. Doren nods.',reaction),true);
});

test('scene camera preserves shared direction, a single deliberate hold and unspecified coverage', () => {
  const card = (id, camera) => ({ id, duration: 3, visual: { camera } });
  const tracking = { movement: 'tracking from behind', target: 'Follow Mochi through the doorway; settle beside the bed.' };
  const move = sceneCameraDirection([card('a', tracking), card('b', tracking)]);
  assert.deepEqual(move.bindings[0].value.shotIds, ['a', 'b']);
  assert.equal(move.instruction.match(/Follow Mochi/g).length, 1);
  assert.doesNotMatch(move.instruction, /behind Follow|From 0/);
  assert.match(sceneCameraDirection([card('a', {movement:'static'})]).instruction, /static frame/);
  assert.equal(sceneCameraDirection([card('a', {movement:'static'}), card('b', {})]).instruction, '');
  assert.equal(sceneCameraDirection([card('a', {})]).instruction, '');
  const foreign = sceneCameraDirection([card('a', { movement:'pan left', end:'창문' })]);
  assert.equal(foreign.instruction, '');
  assert.match(foreign.warnings[0], /scene_camera_unresolved.*a \(pan left\)/);
});

test('a camera move outside the catalogue is named; catalogue names and holds are not', () => {
  for (const movement of ['dolly in', 'pan left', 'tracking', 'dolly zoom in', 'static', 'arc shot']) assert.equal(cameraMoveUnknown(movement), false, movement);
  assert.equal(cameraMoveUnknown('orbit'), true);
  const shot = { shot: {}, visual: { frames: { mode: 'first' }, camera: { movement: 'orbit', speed: 'slow', target: 'the gate' } } };
  assert.ok(compileVideoPrompt(shot, { action: 'She stops.' }).warnings.some(w => w.startsWith('camera_move_unknown')));
});

test('camera evidence belongs to the numbered shot and its shared scene direction', () => {
  const [first, second] = cameraPromptSections('At the fountain.\n[Shot 1] {glove.image} Tilt up from the water.\n[Shot 2] The hand opens.', 2);
  assert.equal(cameraDrift(first, 'tilt up'), null);
  assert.equal(cameraDrift(second, 'tilt up'), 'missing');
  assert.equal(cameraDrift(second, 'static'), null);
  assert.ok(second.includes('At the fountain.'));
  assert.equal(cameraDrift(cameraPromptSections('{water.image} Tilt up to his face.', 1)[0], 'tilt up'), null);
  assert.equal(cameraDrift('The camera cranes up.', 'crane down'), 'contradicted');
  assert.equal(cameraPromptSections('Free prose', 2), undefined);
  assert.equal(cameraPromptSections('[Shot 1] One.\n[Shot 1] Again.', 2), undefined);
  assert.deepEqual(cameraPromptSections('Static camera.', 1), ['Static camera.']);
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

test('a micro move is worded for the model that reads it and a held or unset beat for its state', () => {
  const scene = directionDefaults => ({no:1, pictureBeats:[{key:'decide'}], directionDefaults});
  const card = {id:'s0001', scene:1, pictureBeat:'decide'};
  const words = (directionDefaults, wording) => {
    const rows = withMicroWording(resolvedDirection(scene(directionDefaults), [card]).shots[0], wording);
    return rows.camera ? attributeWords('camera', rows.camera) : '';
  };
  const micro = (technique, scale) => ({cameraMoves:[{pictureBeat:'decide', technique, cue:'She looks up.', target:'Mina', amplitude:'micro', ...(scale ? {scale} : {})}]});
  const push = micro('camera.dolly-in', 1.06);
  // MiniMax H3, Seedance 2.5, then LTX and Veo, which take no amplitude word and land on the end composition.
  assert.equal(microCameraWording('astra_genai_scene', 'minimax-h3'), 'h3');
  assert.equal(microCameraWording('seedance_reference', 'dreamina-seedance-2-5-260615'), 'seedance25');
  assert.equal(microCameraWording(undefined, 'seedance_2_5'), 'seedance25');
  for (const [tool, model] of [['astra_genai_scene', 'ltx-2.5-22b-distilled'], ['veo_reference', 'veo-3.1-generate-001'], ['seedance_reference', 'dreamina-seedance-2-0-260128']])
    assert.equal(microCameraWording(tool, model), undefined, tool);
  assert.equal(words(push, 'h3'), 'Camera cue: She looks up. The camera pushes in with small amplitude at slow speed toward Mina. Final composition: the same framing with Mina about 6% larger.');
  assert.equal(words(push, 'seedance25'), 'Camera cue: She looks up. The camera pushes in slightly toward Mina. Final composition: the same framing with Mina about 6% larger.');
  assert.equal(words(push), 'Camera cue: She looks up. The camera pushes in toward Mina. Final composition: the same framing with Mina about 6% larger.');
  assert.match(words(micro('camera.dolly-out', 0.94), 'h3'), /pulls back with small amplitude at slow speed from Mina\. Final composition: the same framing with Mina about 6% smaller\.$/);
  assert.match(words(micro('camera.side-tracking'), 'seedance25'), /trucks sideways slightly alongside Mina\. Final composition: the same framing on Mina\.$/);
  assert.match(words(micro('camera.handheld')), /moves handheld with Mina, with only subtle breathing\./);
  // The plan's own detectors read each sentence as the move it planned.
  for (const [technique, movement, scale] of [['camera.dolly-in', 'dolly in', 1.06], ['camera.dolly-out', 'dolly out', 0.94], ['camera.side-tracking', 'truck parallel to the subject'], ['camera.handheld', 'handheld']])
    for (const wording of ['h3', 'seedance25', undefined]) {
      const sentence = words(micro(technique, scale), wording);
      assert.equal(cameraDrift(sentence, movement), null, sentence);
      assert.deepEqual(sceneCameraMoves(sentence), [movement], sentence);
    }
  // A reasoned hold and a locked rest write the static sentence; an unset beat writes none; a full move reads as before.
  assert.equal(words({cameraMoves:[], cameraHolds:[{pictureBeat:'decide', reason:'Her line carries the beat.'}]}), 'The camera holds a static frame.');
  assert.equal(words({cameraMoves:[]}), 'The camera holds a static frame.');
  assert.equal(words({cameraMoves:[], cameraRest:'locked'}), 'The camera holds a static frame.');
  assert.equal(words({cameraMoves:[], cameraRest:'unset'}), '');
  const full = {cameraMoves:[{pictureBeat:'decide', technique:'camera.dolly-in', cue:'She looks up.', target:'Mina', path:'Straight along the aisle.', end:'Mina in close-up.'}]};
  assert.equal(words(full, 'h3'), 'Camera cue: She looks up. The camera pushes in toward Mina. Straight along the aisle. Final composition: Mina in close-up.');
  // A stored prompt binds the same words, and goes stale when the saved model changes.
  const bound = bindDraftCamera('She looks up from the letter.', [{shotId:'s0001', movement:'dolly in', technique:'camera.dolly-in', cue:'She looks up.', target:'Mina', amplitude:'micro', scale:1.06, wording:'h3'}]);
  assert.match(bound, /^\[Storyboard camera\] Camera cue: She looks up\. The camera pushes in with small amplitude at slow speed toward Mina\. Final composition: the same framing with Mina about 6% larger\. \[\/Storyboard camera\]/);
  assert.doesNotThrow(() => checkStoredCamera(bound, scene(push), [card], false, 'h3'));
  assert.throws(() => checkStoredCamera(bound, scene(push), [card], false, 'seedance25'), /scene_camera_stale/);
  const handheld = cameraMoveWords({movement:'handheld', cue:'When she turns', path:'Along the wall.', target:'red scarf', speed:'fast', amplitude:'large'});
  assert.match(handheld, /handheld/);
  assert.match(handheld, /red scarf/);
  assert.match(handheld, /Along the wall/);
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

test('the still and video compilers agree about moderate action and a two-plane rack landing',async()=>{
  const {default:stills}=await import('../../skills/storyboard/references/assemble-bg-prompt.js');
  const {default:contract}=await import('../../skills/storyboard/references/structure-contract.js');
  const start={triggers:['opening'],cameraAnchor:'start',imageDirection:{focus:'the offered hand'}};
  const end={triggers:['result'],cameraAnchor:'end',imageDirection:{focus:['the smile','the observer']}};
  const card={shot:{depth:{mode:'moderate',focus:'the hand and sleeve',reason:'Hide the reveal'}},
    visual:{guideFrames:[start,end]}};
  const at=mark=>contract.depthText(stills.imageOptions(card,mark,mark.imageDirection.focus).depth);
  assert.match(at(start),/Moderate.*the offered hand/);
  assert.match(at(end),/Moderate.*the smile and the observer/);
  const words=()=>shotVisualWords(card,{}, {},'');
  assert.match(words(),/Moderate.*hand and sleeve crisp.*Opening focus detail: the offered hand/);
  card.shot.depth={mode:'moderate',planes:['the palm','the smile']};
  assert.match(words(),/the palm and the smile crisp.*Opening focus detail: the offered hand/);
  assert.doesNotMatch(words(),/Hide the reveal/);
  card.shot.depth={mode:'shallow',focus:'the offered hand'};
  card.shot.techniques=[{id:'camera.rack-focus',from:'the offered hand',to:'the smile',on:'the latch clicks'}];
  assert.doesNotMatch(at(start),/smile|observer|latch/);
  assert.match(at(end),/Deep.*smile.*observer/);
  assert.doesNotMatch(at(end),/offered hand|latch/);
  assert.match(words(),/Rack focus from the offered hand to the smile, cued by the latch clicks\. After the pull, keep the smile and the observer sharp together/);
  assert.match(words(),/Opening focus\. Shallow.*offered hand/);
  const midway={triggers:['continuity'],momentIds:['arrival'],imageDirection:{focus:['the smile','the witness']}};
  card.moments=[{id:'cue',visible:'The latch clicks.'},{id:'arrival',visible:'The smile slips.',readWindow:{start:2,end:3}},
    {id:'close',visible:'The camera settles.'}];
  card.visual.guideFrames.splice(1,0,midway);
  assert.match(words(),/After the pull, keep the smile and the witness sharp together/);
  assert.doesNotMatch(words(),/observer/);
  delete start.imageDirection.focus;
  card.shot.depth={mode:'moderate',focus:'the sleeve'};
  assert.match(words(),/Opening focus\. Shallow.*offered hand/);
  assert.match(at(end),/Deep.*smile.*observer/);
  assert.match(contract.depthText(stills.frameOptions(card,'end').depth),/Deep.*smile.*observer/);
  end.imageDirection.focus='medium shot';
  assert.throws(words,/shot_depth_invalid/);
});
