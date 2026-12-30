import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { referenceLabel, promptGuidance } from '../dist/scene-prompt-profile.js';
import { prepareVideoSound } from '../dist/video-sound.js';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import { SceneEditGrammar } from '../dist/scene-edit-grammar.js';
import { sceneTimelineWords, scenePromptSlots, resolveScenePrompt, assertSceneDialogue } from '../dist/scene-prompt.js';

test('two panels of the same role bind by asset identity across reorderings', () => {
  const bind = ids => scenePromptSlots('indexed',ids.map((id,i) => ({owner:'mina',id,role:'face',number:i+1})));
  const first = bind(['profile','frontal']), reversed = bind(['frontal','profile']);
  const draft = 'Use {mina.face-profile}.';
  assert.equal(resolveScenePrompt(draft,first).prompt,'Use Image 1.');
  assert.equal(resolveScenePrompt(draft,reversed).prompt,'Use Image 2.');
  assert.ok(resolveScenePrompt('Use {mina.face}.',reversed).issues.some(issue => issue.level === 'error'));
  assert.ok(resolveScenePrompt(draft,bind(['profile','profile'])).issues.some(issue => issue.code === 'placeholder_ambiguous'));
  // A cast id equal to a shot id never takes the name of that shot's own picture, which travels as a timed frame.
  const clash = scenePromptSlots('indexed', [{number:1, owner:'s2', role:'face'}, {shotId:'s2', guide:true}]);
  assert.deepEqual([clash.slots.map(slot => slot.key), clash.unlabeled], [['s2.face'], ['s2.image']]);
});

test('named clip ownership is independent of cast IDs and normalized cue whitespace', () => {
  const grammar = new SceneEditGrammar([{speaker:'hero',name:'Hero'}]);
  for (const cue of ['Track {hero.motion} AND  ITS {hero.soundtrack}', 'Track {hero.soundtrack} and its {hero.motion}', 'Follow the camera movement in {hero.motion}', 'Match the rhythm in {hero.soundtrack}', 'Hold on the latch'])
    assert.doesNotThrow(() => grammar.checkStageDirection(cue,true));
  for (const cue of ['Track {hero.motion} AND  ITS {wide.soundtrack}', 'Track {wide.soundtrack} and its {hero.motion}'])
    assert.throws(() => grammar.checkStageDirection(cue,true),/scene_media_owner/);
  for (const cue of ['Use {hero.soundtrack} for camera movement and motion timing','Track the camera move in {wide.soundtrack}',
    'Match the motion in {hero.soundtrack}','Follow the soundtrack in {hero.motion}','Hold on {hero.soundtrack}'])
    assert.throws(() => grammar.checkStageDirection(cue,true),/scene_media_type/);
});

test('Seedance shots are numbered and an authored prompt keeps, drops or renumbers the label', () => {
  const shots = [
    {shotId:'s1', startFrame:0, endFrame:36, transition:'open', framing:'Medium shot.'},
    {shotId:'s2', startFrame:36, endFrame:96, transition:'hard_cut', framing:'Close on the latch.'}];
  const words = list => sceneTimelineWords({fps:24, images:[], shots:list}, {}, {modelFacing:true, modelPacedCuts:true, writer:'seedance', cutTiming:'action_beats'});
  assert.deepEqual(words(shots).split('\n'), ['Shot 1: Medium shot.', 'Shot 2: Cut directly. Close on the latch.']);
  const transition = {...shots[1],transition:'fade',transitionCue:'Fade through the shadow on the doorway.'};
  assert.equal(words([shots[0],transition]).split('\n')[1],
    'Shot 2: Fade to the next view. Fade through the shadow on the doorway. Close on the latch.');
  const timed = list => sceneTimelineWords({fps:24, images:[], shots:list}, {},
    {modelFacing:true, modelPacedCuts:true, writer:'seedance', cutTiming:'action_beats', wholeSecondShotRanges:true});
  assert.equal(timed([shots[0],transition]),words([shots[0],transition]));
  assert.match(timed([{...shots[0],endFrame:48},{...transition,startFrame:48}]),/^Shot 2: Fade to the next view/m);
  assert.equal(words(shots.slice(0,1)), 'Medium shot.');
  const lines = [{speaker:'hero', tts:'Look.', delivery:'on_screen'}], cast = [{speaker:'hero', name:'Hero'}];
  const composed = 'Shot 1: Medium shot. hero: "Look."\nShot 2: Close on the latch.';
  const ranged = 'Shot 1: [0–2s] Medium shot. hero: "Look."\nShot 2: [2–4s] Close on the latch.';
  assert.doesNotThrow(() => assertSceneDialogue(composed,lines,cast,ranged));
  assert.throws(() => assertSceneDialogue(ranged.replace('[2–4s]','[2–99s]'),lines,cast,ranged), /scene_direction_unverified/);
  const swapped = ranged.replace('[0–2s]','[2–4s]').replace(/Shot 2: \[2–4s\]/,'Shot 2: [0–2s]');
  assert.throws(() => assertSceneDialogue(swapped,lines,cast,ranged), /scene_direction_unverified/);
  assert.throws(() => assertSceneDialogue(ranged.split('\n').reverse().join('\n'),lines,cast,ranged), /scene_direction_unverified/);
  assert.match(words([shots[0],{...shots[1],transition:'whip:r2l'}]),/Whip-pan right to left into the next view/);
  for (const draft of [composed, 'Medium shot. hero: "Look."\nThen cut directly. Close on the latch.', 'Shot 1: Close on the latch.\nShot 2: hero: "Look."'])
    assert.doesNotThrow(() => assertSceneDialogue(draft, lines, cast, composed), draft);
  assert.throws(() => assertSceneDialogue('Shot 1: Medium shot. hero: "Look."\nShot 2: The latch explodes.', lines, cast, composed), /scene_direction_unverified/);
  // A prompt whose planner version has no numbered shots takes no typed label.
  const plain = 'Medium shot. hero: "Look."\nThen cut directly. Close on the latch.';
  assert.throws(() => assertSceneDialogue('Shot 1: Medium shot. hero: "Look."', lines, cast, plain), /scene_direction_unverified/);
});

test('Meta Muse compact tags (@Image1..20) mask emails and round-trip without matching @Image10 on @Image1', () => {
  assert.equal(referenceLabel('muse_reference', 'image', 1, 'muse-video-2.0'), '@Image1');
  assert.equal(referenceLabel('muse_reference', 'audio', 2, 'muse-video-2.0'), '@Audio2');
  assert.equal(referenceLabel('muse_reference', 'video', 3, 'muse-video-2.0'), '@Video3');
  const slots = scenePromptSlots('at_compact', [
    { owner: 'mina', role: 'face', number: 1 },
    { owner: 'jun', role: 'face', number: 10 },
  ], [{ speaker: 'mina', audioIndex: 1 }]);
  const resolved = resolveScenePrompt('Email a_@Image1.com; {mina.face} talks to {jun.face} using {mina.voice}.', slots);
  assert.equal(resolved.issues.filter(i => i.level === 'error').length, 0);
  assert.equal(resolved.prompt, 'Email a_@Image1.com; @Image1 talks to @Image10 using @Audio1.');
  const guidance = promptGuidance('muse_reference', 'muse-video-2.0');
  assert.ok(fs.existsSync(new URL('../../' + guidance.reference, import.meta.url)));
});

test('Kling compact tags, voiceoverKind speechRevision invalidation, and video-sound multiPrompt preservation', () => {
  assert.equal(referenceLabel('kling_reference', 'element', 1, 'kling-4.0'), '@Element1');
  assert.equal(referenceLabel('kling_reference', 'voice', 2, 'kling-4.0'), '@Voice2');
  assert.equal(referenceLabel('wan_reference', 'image', 3, 'happywan'), 'Image 3');
  const slots = scenePromptSlots('kling_compact', [{ owner: 'bg', role: 'image', number: 1 }], [
    { speaker: 'hero', elementIndex: 1 },
    { speaker: 'narrator', voiceIndex: 1 },
  ]);
  const resolved = resolveScenePrompt('{hero.element} stands before {bg.image} as {narrator.voice} speaks.', slots);
  assert.equal(resolved.issues.filter(i => i.level === 'error').length, 0);
  assert.equal(resolved.prompt, '@Element1 stands before @Image1 as @Voice1 speaks.');
  assert.ok(fs.existsSync(new URL('../../' + promptGuidance('wan_reference', 'happywan').reference, import.meta.url)));
  assert.ok(fs.existsSync(new URL('../../' + promptGuidance('kling_reference', 'kling-4.0').reference, import.meta.url)));

  // voiceoverKind invalidates speechRevision when set, while leaving lines without voiceoverKind untouched
  const { speechRevisionPayload } = require('../../skills/_shared/scene-acting.js');
  const plain = speechRevisionPayload({ tts: 'Hi', sub: 'Hi', speaker: 'hero', delivery: 'voiceover' }, undefined);
  assert.equal('voiceoverKind' in plain, false);
  const thought = speechRevisionPayload({ tts: 'Hi', sub: 'Hi', speaker: 'hero', delivery: 'voiceover', voiceoverKind: 'inner_thought' }, undefined);
  const narr = speechRevisionPayload({ tts: 'Hi', sub: 'Hi', speaker: 'hero', delivery: 'voiceover', voiceoverKind: 'narration' }, undefined);
  assert.notEqual(JSON.stringify(thought), JSON.stringify(narr));

  // video-sound appends native SFX onto final multiPrompt shot without injecting top-level prompt!
  const soundPlan = prepareVideoSound('kling_text2video', {
    model: 'kling-4.0',
    multiPrompt: [{ prompt: 'Shot 1 opens on a rain-slick alley.', duration: 3 }, { prompt: 'Shot 2 closes on the umbrella.', duration: 3 }],
    durationSeconds: 6,
  }, { effects: [{ id: 'rain', delivery: 'native', trigger: 'umbrella opens', description: 'crisp rain pattering on fabric' }] });
  assert.equal('prompt' in soundPlan.arguments, false);
  assert.match(soundPlan.arguments.multiPrompt[1].prompt, /crisp rain pattering/);
  assert.throws(() => prepareVideoSound('kling_reference', { prompt: 'Hello' }, { audioSource: 'speech' }), /sound\.audioSource speech is not allowed/);
  assert.throws(() => prepareVideoSound('wan_reference', { prompt: 'Hello' }, { audioSource: 'speech' }), /sound\.audioSource speech is not allowed/);
});
