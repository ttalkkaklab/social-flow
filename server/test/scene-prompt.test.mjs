import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import { scenePromptProfile, sceneWritingGuide, referenceLabel, promptGuidance, referenceAdvice } from '../dist/scene-prompt-profile.js';
import { prepareVideoSound } from '../dist/video-sound.js';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import { SceneEditGrammar } from '../dist/scene-edit-grammar.js';
import { sceneTimelineWords, sceneTransitionWarnings, scenePromptSlots, resolveScenePrompt, assertSceneDialogue } from '../dist/scene-prompt.js';

test('provider syntax preserves the shot, speaker and closing action with each quote', () => {
  const timeline = {fps:24, images:[], shots:[
    {shotId:'s1', startFrame:0, endFrame:36, transition:'open', action:'The guest holds the rail.',
      dialogue:[{speaker:'guest',delivery:'on_screen',text:'Look.'}], closingState:'Both hands clear the rail.'},
    {shotId:'s2', startFrame:36, endFrame:96, transition:'hard_cut', action:'The cart rolls.'},
  ]};
  for (const tool of ['veo_img2video','astra_genai_msr','seedance_reference','higgsfield_scene','ltx_api_text2video']) {
    const words = sceneTimelineWords(timeline, {}, {modelFacing:true, describeDelivery:true, ...scenePromptProfile(tool)});
    const [opening, reaction] = words.split('\n');
    assert.doesNotMatch(words, /\d+(?:\.\d+)? seconds?|\[\d+–/);
    assert.match(opening, /The guest holds the rail\..*"Look\." End on Both hands clear the rail\.$/);
    assert.match(reaction, /cut directly\..*The cart rolls\..*No foreground dialogue/i);
    assert.equal(words.split('"Look."').length, 2);
  }
  assert.equal(referenceLabel('seedance_reference','image',2,'dreamina-seedance-2-5-flash-261115'),'@Image 2');
  assert.equal(referenceLabel('seedance_reference','audio',1,'dreamina-seedance-2-0-mini-260615'),'Audio 1');
});

test('model writers use the scene clock, reference dialect and supplied performance', async () => {
  const {scenePromptText} = await import('../dist/video-prompt.js');
  const scene = {emotion:'Relief.', action:'Mina releases the key.', sound:'The fan hums.'};
  const text = tool => scenePromptText(scene,'Medium on Mina.','Jun takes it.',[],false,scenePromptProfile(tool));
  assert.match(text('minimax_reference'), /Medium on Mina\.[\s\S]+Jun takes it\.[\s\S]+Environmental sound: The fan hums/);
  assert.match(text('fasth3_omni_reference'), /^Mina releases the key/);
  assert.match(text('veo_img2video'), /^Medium on Mina\.[\s\S]+Sound: The fan hums/);
  assert.match(sceneWritingGuide(scenePromptProfile('astra_genai_msr')), /face and voice/);
  assert.match(sceneWritingGuide(scenePromptProfile('heygen_reference')), /contained location/);
  const timeline = {fps:24,images:[],shots:[],audio:{cues:[{frame:24,action:'Jun looks up.'}]}};
  const profile = scenePromptProfile('ltx_api_audio2video');
  assert.match(sceneTimelineWords(timeline,scene,{modelFacing:true,writer:profile.writer}), /supplied recording[\s\S]+At 1 seconds: Jun looks up/);
});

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

test('guidance follows the model and reports each count outside the range its vendor recommends', () => {
  const [two, twoFive] = ['dreamina-seedance-2-0-fast-260128','dreamina-seedance-2-5-260628'].map(model => promptGuidance('seedance_reference', model));
  assert.notEqual(two.guide, twoFive.guide);
  assert.deepEqual([two.recommended.people, two.recommended.assets, twoFive.recommended.people, twoFive.recommended.voices, twoFive.recommended.voiceSeconds], [4, 5, 8, 5, [5, 10]]);
  for (const tool of ['seedance_reference','minimax_reference','fasth3_omni_reference','astra_genai_msr','astra_genai_img2video'])
    assert.ok(fs.existsSync(new URL('../../' + promptGuidance(tool).reference, import.meta.url)), tool);
  assert.deepEqual([promptGuidance('veo_img2video').reference, promptGuidance('seedance_reference').recommended], [undefined, undefined]);
  const codes = (ranges, counts) => referenceAdvice(ranges, counts).map(item => item.code);
  assert.deepEqual(codes(two.recommended, {people:4, assets:5}), []);
  assert.deepEqual(codes(two.recommended, {people:5, assets:6}), ['reference_people_over_recommended','reference_assets_over_recommended']);
  assert.deepEqual(codes(twoFive.recommended, {people:9, voices:6, voiceSeconds:[{speaker:'a',seconds:4.9},{speaker:'b',seconds:5},{speaker:'c',seconds:10.1}]}),
    ['reference_people_over_recommended','voice_subjects_over_recommended','voice_sample_length','voice_sample_length']);
  const local = promptGuidance('fasth3_omni_reference').recommended;
  assert.deepEqual([codes(local, {frames:345}), codes(local, {frames:362}), codes(undefined, {people:99})], [[], ['frames_over_reference_pipeline'], []]);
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

test('an overridden scene confirms transitions only with ordered directions outside dialogue', () => {
  const dissolve = {from:'s1',to:'s2',frame:24,transition:'dissolve'};
  const wipe = {from:'s2',to:'s3',frame:48,transition:'foreground_wipe',transitionCue:'A cedar covers the frame.'};
  const wipeWords = 'Cut to the next view while the foreground fills the frame. A cedar covers the frame.';
  const script = 'Dissolve to the next view. ' + wipeWords;
  assert.deepEqual(sceneTransitionWarnings([dissolve,wipe],script),[]);
  for (const prompt of ['Hero says: "' + script + '"','Do not dissolve to the next view. Do not ' + wipeWords])
    assert.deepEqual(sceneTransitionWarnings([dissolve,wipe],prompt,[script]).map(warning => warning.match(/s\d/)[0]),['s2','s3']);
  assert.equal(sceneTransitionWarnings([dissolve,{...dissolve,to:'s3'}],'Dissolve to the next view.').length,1);
  assert.equal(sceneTransitionWarnings([dissolve],'Shot 1: Dissolve to the next view. The host waits.\nShot 2: The guest looks back.').length,1);
  assert.deepEqual(sceneTransitionWarnings([dissolve],'Shot 1: The host waits.\nShot 2: Dissolve to the next view. The guest looks back.'),[]);
  const h3 = 'Follow {s1.image} for about 1 second.\nFollow {s2.image} for about 1 second.';
  assert.equal(sceneTransitionWarnings([dissolve],'Dissolve to the next view. '+h3).length,1);
  assert.deepEqual(sceneTransitionWarnings([dissolve],h3.replace('Follow {s2','Dissolve to the next view. Follow {s2')),[]);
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
