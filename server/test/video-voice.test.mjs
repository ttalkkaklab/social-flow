import { png } from './workflow-fixture.mjs';
import { canonicalReferences } from '../../skills/channel/references/character-panels.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { prepareVideoVoice, resolveCharacterVoice } from '../dist/video-voice.js';
import { videoVoiceCapabilities } from '../dist/video-registry.js';
import { plannedDialogue } from '../../skills/_shared/voice-transcript.js';
import { currentSceneVoice } from '../../skills/_shared/scene-voice.js';

const tts = { engine:'gemini', model:'gemini-2.5-flash-preview-tts', voiceId:'Kore', language:'ko', speed:1, voiceDirection:'Low dry voice, Seoul accent.' };
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
function fixture(t) {
  const episode = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'sf-video-voice-')));
  t.after(()=>fs.rmSync(episode,{recursive:true,force:true}));
  const characters = ['hero','friend'].map((id,i)=> {
    const audioPath=path.join(episode,`${id}.wav`), imagePath=path.join(episode,`${id}.png`);
    fs.writeFileSync(audioPath,`voice-${id}`); fs.writeFileSync(imagePath,`image-${id}`);
    const voice={...tts,voiceId:i?'Puck':'Kore'};
    return {id,name:id,tts:voice,voiceReference:{path:audioPath,sha256:digest(fs.readFileSync(audioPath)),tts:voice,imagePaths:[imagePath]}};
  });
  const lines=characters.map(c=>({id:'line-'+c.id,speaker:c.id,tts:'Hello '+c.id,delivery:'on_screen'}));
  return {episode,board:{SB_DOC:{characters}},shot:{id:'s1',narration:lines,visual:{clip:{},video:{speakerBindings:[
    {speaker:'hero',screenPosition:'left',description:'the person in black armor'},
    {speaker:'friend',screenPosition:'right',description:'the person in brown armor'}
  ]}}}};
}
test('Seedance maps speakers to existing audio order and explicit image ownership without rewriting dialogue',t=>{
  const ctx=fixture(t),[hero,friend]=ctx.board.SB_DOC.characters;
  const input={model:'dreamina-seedance-2-5-260628',prompt:'The friends exchange their authored lines.',generateAudio:true,
    referenceAudioPaths:[friend.voiceReference.path],referenceImagePaths:[friend.voiceReference.imagePaths[0],hero.voiceReference.imagePaths[0]]};
  const result=prepareVideoVoice('seedance_reference',input,ctx);
  assert.deepEqual(input.referenceAudioPaths,[friend.voiceReference.path]);
  assert.deepEqual(result.args.referenceAudioPaths,[friend.voiceReference.path,hero.voiceReference.path]);
  assert.match(result.args.prompt,/hero.*@Image 2.*@Audio 2/);
  assert.match(result.args.prompt,/friend.*@Image 1.*@Audio 1/);
  assert.match(result.args.prompt,/@Audio 2 \(@Image 2\): "Hello hero"[\s\S]*@Audio 1 \(@Image 1\): "Hello friend"/);
  const legacy = {...input, prompt:'They exchange a glance. "Hello hero" then "Hello friend".'};
  assert.equal(prepareVideoVoice('seedance_reference',legacy,ctx).args.prompt.split('"Hello hero"').length,2);
  assert.throws(()=>prepareVideoVoice('seedance_reference',{...input,prompt:'"Hello friend" then "Hello hero".'},ctx),/video_dialogue_embedded/);
  assert.match(result.args.prompt,/timbre and accent only/);
  assert.equal(result.voiceContinuity.strategy,'reference_voice');
  assert.equal(result.voiceContinuity.review.voiceIdentity,'not_reviewed');
  assert.equal(result.voiceContinuity.speakers[0].tts.voiceId,'Kore');
  const turns=plannedDialogue({args:result.args,sceneRequest:{shots:[{shotId:'s1'}]},voiceContinuity:result.voiceContinuity});
  assert.deepEqual(turns.map(l=>[l.shotId,l.lineId,l.speaker,l.text]),[['s1','line-hero','hero','Hello hero'],['s1','line-friend','friend','Hello friend']]);
  assert.doesNotMatch(result.args.prompt,/voice ID.*Kore|voice.*Puck/);
});
test('hosted reference models preserve the same speaker when the submitted audio order changes',t=>{
  const ctx=fixture(t), [hero,friend]=ctx.board.SB_DOC.characters;
  for(const tool of ['seedance_reference','minimax_reference','heygen_reference']) {
    const request={generateAudio:true,prompt:'The friends meet.',referenceAudioPaths:[friend.voiceReference.path],
      referenceImagePaths:[hero.voiceReference.imagePaths[0],friend.voiceReference.imagePaths[0]]};
    const {args,voiceContinuity}=prepareVideoVoice(tool,request,ctx);
    assert.deepEqual(args.referenceAudioPaths,[friend.voiceReference.path,hero.voiceReference.path]);
    assert.deepEqual(voiceContinuity.speakers.map(s=>[s.speaker,s.audioIndex,s.voiceRevision]),[
      ['hero',2,hero.voiceReference.sha256],['friend',1,friend.voiceReference.sha256]]);
    assert.match(args.prompt,/voice timbre/);
    if(tool==='seedance_reference') assert.match(args.prompt,/intonation from the reference recordings/);
  }
  assert.equal(videoVoiceCapabilities('heygen_reference').voiceReference,'supported');
});
test('changed sample bytes and episode voice overrides cannot silently reuse a different voice',t=>{
  const ctx=fixture(t),input={model:'dreamina-seedance-2-5-260628',prompt:'Act.',generateAudio:true};
  ctx.board.SB_DOC.characters[0].tts={...tts,voiceId:'Orus'};
  assert.throws(()=>prepareVideoVoice('seedance_reference',input,ctx),/different pinned TTS/);
  ctx.board.SB_DOC.characters[0].tts=tts;
  fs.writeFileSync(ctx.board.SB_DOC.characters[0].voiceReference.path,'changed');
  assert.throws(()=>prepareVideoVoice('seedance_reference',input,ctx),/sample bytes changed/);
});
test('silent backgrounds and voiceovers do not gain paid references or fabricated native speech',t=>{
  const ctx=fixture(t);ctx.shot.visual={video:{}};ctx.shot.narration.forEach(l=>l.delivery='voiceover');
  const result=prepareVideoVoice('seedance_reference',{model:'dreamina-seedance-2-5-260628',prompt:'Act.',generateAudio:false},ctx);
  assert.equal(result.args.prompt,'Act.');assert.equal(result.args.referenceAudioPaths,undefined);
  assert.equal(result.voiceContinuity.strategy,'external_tts');
  assert.equal(prepareVideoVoice('astra_genai_text2video',{prompt:'Act.'},ctx).args.prompt,'Act.');
});
test('an adapter without a voice lane refuses spoken cuts; silent narration b-roll still passes',t=>{
  const ctx=fixture(t);
  for (const tool of ['astra_text2video','astra_img2video','astra_genai_img2video','seedance_img2video','ltx_video_generate'])
    for (const setting of [{},{generateAudio:true},{generateAudio:false}])
      assert.throws(()=>prepareVideoVoice(tool,{prompt:'Act.',...setting},ctx),/voice_lane_required/,tool);
  assert.throws(() => prepareVideoVoice('astra_genai_img2video', { prompt: 'Act.', references: [{ imagePath: 'room.png', background: true }] }, ctx), /voice_lane_required/);
  ctx.shot.type='broll';ctx.shot.visual={};ctx.shot.narration.forEach(l=>l.delivery='voiceover');
  assert.throws(()=>prepareVideoVoice('astra_genai_img2video',{prompt:'Act.'},ctx),/voice_lane_required.*generateAudio:false/);
  const silent=prepareVideoVoice('astra_genai_img2video',{prompt:'Act.',generateAudio:false},ctx);
  assert.equal(silent.voiceContinuity.strategy,'external_tts');assert.equal(silent.args.prompt,'Act.');
  assert.equal(videoVoiceCapabilities('astra_genai_img2video').dialogue,'requires_subject_references');
  assert.equal(videoVoiceCapabilities('seedance_reference').lane,'reference');
  for (const tool of ['seedance_img2video','veo_img2video']) assert.equal(videoVoiceCapabilities(tool).dialogue,'requires_model_generated_scene_voice');
});
test('supplied-audio tools keep the prompt and skip native voice guidance',t=>{
  const ctx=fixture(t);
  for (const tool of ['astra_audio2video','astra_genai_audio2video','astra_genai_desktop_audio2video']) {
    const result=prepareVideoVoice(tool,{prompt:'Animate supplied speech.',audio_uri:'data:audio/wav;base64,AA=='},ctx);
    assert.equal(result.voiceContinuity.strategy,'supplied_audio',tool);
    assert.equal(videoVoiceCapabilities(tool).suppliedSpeech,'audio_conditioned_reencoded',tool);
    assert.equal(result.args.prompt,'Animate supplied speech.',tool);
    assert.ok(!result.voiceContinuity.warnings.some(w=>/use audio2video/.test(w)),tool);
  }
});
test('speech identity, acting and reference changes alter the voice revision',t=>{
  const ctx=fixture(t);const input={model:'dreamina-seedance-2-5-260628',prompt:'Act.',generateAudio:true};
  const before=prepareVideoVoice('seedance_reference',input,ctx);
  ctx.shot.narration[0].acting={direction:'quiet question'};
  const after=prepareVideoVoice('seedance_reference',input,ctx);
  assert.notEqual(before.voiceContinuity.revision,after.voiceContinuity.revision);
  assert.deepEqual(before.voiceContinuity.speakers,after.voiceContinuity.speakers,'acting must not overwrite stable identity');
  assert.match(after.args.prompt,/speaks \(quiet question\)/);
});
test('Korean cast metadata does not break the 2.0 English/Chinese direction contract',t=>{
  const ctx=fixture(t);ctx.board.SB_DOC.characters[0].name='민재';ctx.board.SB_DOC.characters[0].tts={...tts,voiceDirection:'낮고 차분한 목소리'};
  ctx.board.SB_DOC.characters[0].voiceReference.tts=ctx.board.SB_DOC.characters[0].tts;
  const result=prepareVideoVoice('seedance_reference',{model:'dreamina-seedance-2-0-260128',prompt:'The friends talk.',generateAudio:true},ctx);
  assert.doesNotMatch(result.args.prompt,/[가-힣]/);assert.match(result.args.prompt,/hero.*Audio 1/);
  assert.match(result.voiceContinuity.speakers[0].description,/낮고/);
  assert.match(result.voiceContinuity.warnings.join(),/translation/);
});
test('broll off-screen native dialogue receives the same speaker references',t=>{
  const ctx=fixture(t);ctx.shot.visual={};ctx.shot.type='broll';ctx.shot.narration.forEach(l=>l.delivery='off_screen');
  const result=prepareVideoVoice('seedance_reference',{model:'dreamina-seedance-2-5-260628',prompt:'The friends talk.',generateAudio:true},ctx);
  assert.equal(result.args.referenceAudioPaths.length,2);assert.equal(result.voiceContinuity.strategy,'reference_voice');
});
test('missing selected audition evidence warns without substituting an older sample or blocking TTS',t=>{
  const ctx=fixture(t);delete ctx.board.SB_DOC.characters[0].voiceReference;
  ctx.board.SB_DOC.characters[0].voiceReferenceWarning='Audition manifest is missing';
  const native=prepareVideoVoice('seedance_reference',{model:'dreamina-seedance-2-5-260628',prompt:'Act.',generateAudio:true},ctx);
  assert.equal(native.args.referenceAudioPaths.length,1);assert.match(native.voiceContinuity.warnings.join(),/instead of substituting/);
  const external=prepareVideoVoice('astra_audio2video',{prompt:'Use supplied speech.',audioUploadId:'a'},ctx);
  assert.equal(external.args.prompt,'Use supplied speech.');
});

test('FastH3 native voices use Picture and Audio labels without exact lip-sync claims', t => {
  const ctx=fixture(t), [hero,friend]=ctx.board.SB_DOC.characters;
  ctx.board.STORY = {language:'vi'};
  for (const character of [hero,friend]) {
    character.tts={...character.tts,language:'vi'};
    character.voiceReference.tts=character.tts;
  }
  const result=prepareVideoVoice('fasth3_omni_reference', {prompt:'Act.', referenceImagePaths:[hero.voiceReference.imagePaths[0],friend.voiceReference.imagePaths[0]]},ctx);
  assert.equal(result.voiceContinuity.strategy,'reference_voice');
  assert.match(result.args.prompt,/hero.*<Picture 1>.*<Audio 1>/);
  assert.match(result.args.prompt,/friend.*<Picture 2>.*<Audio 2>/);
  const withCuts = prepareVideoVoice('fasth3_omni_reference', {
    prompt:'The first view. The second view.', referenceImagePaths:result.args.referenceImagePaths,
  }, {...ctx, sceneDirection:{openingPositions:[]}, bindSceneTurns:(prompt, turns) =>
    prompt.replace('The first view.', 'The first view. ' + turns[0]).replace('The second view.', 'The second view. ' + turns[1])});
  assert.match(withCuts.args.prompt, /The first view\. <Subject 1>.*<Audio 1>.*\(S1\) says <d>\[Vietnamese\] Hello hero<\/d> The second view\. <Subject 2>.*<Audio 2>.*\(S2\) says <d>\[Vietnamese\] Hello friend<\/d>/);
  assert.equal(withCuts.args.prompt.split('Hello hero').length, 2);
  assert.equal(videoVoiceCapabilities('fasth3_omni_reference').exactAudioPreservation,false);
});
test('MSR attaches each pinned sample to the subject that shows its speaker', t => {
  const ctx = fixture(t), [hero, friend] = ctx.board.SB_DOC.characters;
  const input = { prompt: 'They talk.', reserveUsd: 0,
    references: [{ imagePath: friend.voiceReference.imagePaths[0] }, { imagePath: hero.voiceReference.imagePaths[0] }] };
  const result = prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true });
  const pinned = prepareVideoVoice('astra_genai_img2video', { ...input, imagePath: 'opening.png' }, { ...ctx, msrVoice: true });
  assert.deepEqual(pinned.args.references, result.args.references);
  assert.equal(pinned.args.imagePath, 'opening.png');
  assert.equal(input.references[0].audioPath, undefined);
  assert.deepEqual(result.args.references.map(ref => ref.audioPath), [friend.voiceReference.path, hero.voiceReference.path]);
  assert.match(result.args.prompt, /^Audio 1: friend's voice, belongs only to Image 1\.\nAudio 2: hero's voice, belongs only to Image 2\.\nThey talk\./);
  assert.equal(result.args.referenceAudioPaths, undefined);
  assert.equal(result.voiceContinuity.strategy, 'reference_voice');
  assert.equal(videoVoiceCapabilities('astra_genai_msr').voiceReference, 'backend_dependent');
});

test('MSR resolves an id-only story-first cast from its selected audition and authored image ownership', t => {
  const ctx = fixture(t), folder = path.join(ctx.episode, 'assets/characters/hero');
  fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(path.join(ctx.episode, 'profile.md'), '# Channel');
  const example = fs.readFileSync(new URL('../../skills/channel/references/character-identity-example.md', import.meta.url), 'utf8');
  const doc = JSON.parse(example.match(/```json\s*\n([\s\S]*?)```/)[1]);
  const audioPath = path.join(folder, 'selected.wav'), imagePath = path.join(folder, 'face.png');
  fs.copyFileSync(ctx.board.SB_DOC.characters[0].voiceReference.path, audioPath);
  fs.writeFileSync(imagePath, 'face'); fs.writeFileSync(path.join(folder, 'voice.wav'), 'old-unselected-voice');
  const auditionPath = path.join(folder, 'audition.json'), sha256 = digest(fs.readFileSync(audioPath));
  doc.tts = tts; doc.voiceSelection = { candidateId: '1', auditionPath, audioSha256: sha256 };
  fs.writeFileSync(auditionPath, JSON.stringify({ candidates: [{ id: '1', tts, audioPath, audioSha256: sha256 }] }));
  fs.writeFileSync(path.join(folder, 'identity.md'), '# Hero\n\n```json\n' + JSON.stringify(doc) + '\n```');
  ctx.board.SB_DOC.characters = [{ id: 'hero', name: 'Hero' }]; ctx.shot.narration.length = 1;
  ctx.shot.visual.video.speakerBindings.length = 1;
  ctx.shot.visual.references = [{ path: imagePath, role: 'character', use: 'both' }];
  const input = { prompt: 'He speaks.', references: [{ imagePath }] };
  const result = prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true });
  assert.equal(result.args.references[0].audioPath, audioPath);
  assert.equal(result.voiceContinuity.speakers[0].reference.sha256, sha256);
  assert.match(result.args.prompt, /Audio 1 \(Image 1\): "Hello hero"/);
  assert.doesNotMatch(result.args.prompt, /other characters listen/);
  assert.match(result.args.prompt, /other visible mouths stay closed/);
  assert.deepEqual(ctx.board.SB_DOC.characters, [{ id: 'hero', name: 'Hero' }], 'planning does not rewrite the board');

  const selected=()=>currentSceneVoice(ctx.board,path.join(ctx.episode,'storyboard'),ctx.shot,'hero');
  assert.deepEqual(selected(),result.voiceContinuity.speakers[0].reference);
  const closeUp={...ctx.shot,visual:{...ctx.shot.visual,characterInputs:[{character:'hero',face:{path:imagePath}}]}};
  assert.equal(currentSceneVoice(ctx.board,path.join(ctx.episode,'storyboard'),closeUp,'hero').sha256,sha256);
  ctx.board.SB_DOC.characters[0].tts=tts;
  assert.deepEqual(selected(),result.voiceContinuity.speakers[0].reference);
  ctx.board.SB_DOC.characters[0].tts = { ...tts, voiceId: 'Orus' };
  const override = prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true });
  assert.equal(override.voiceContinuity.speakers[0].tts.voiceId, 'Orus');
  assert.equal(override.args.references[0].audioPath, undefined, 'never replace an episode voice with the shared voice');
  delete ctx.board.SB_DOC.characters[0].tts;
  fs.writeFileSync(audioPath, 'changed');
  assert.throws(() => prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true }), /sample bytes changed/);
  fs.rmSync(auditionPath);
  const missing = prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true });
  assert.equal(missing.args.references[0].audioPath, undefined, 'missing selected evidence cannot fall back to old voice.wav');
  assert.match(missing.voiceContinuity.warnings.join('\n'), /instead of substituting/);
  assert.throws(selected,/voice_reference_stale/);
});
test('MSR compiles ordered speaker/image/voice/position bindings and refuses ambiguous embedded scripts', t => {
  const ctx = fixture(t), [hero, friend] = ctx.board.SB_DOC.characters;
  ctx.shot.narration[1].acting = { direction: 'whispering' };
  const input = { prompt: 'They talk.', reserveUsd: 0,
    references: [{ imagePath: friend.voiceReference.imagePaths[0] }, { imagePath: hero.voiceReference.imagePaths[0] }] };
  const { prompt } = prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true }).args;
  assert.equal(prompt.split('Hello hero').length, 2);
  assert.match(prompt, /Turn 1: Image 2, hero at SCREEN LEFT \(the person in black armor\) speaks using Audio 2/);
  assert.match(prompt, /Turn 2: Image 1, friend at SCREEN RIGHT .*speaks \(whispering\) using Audio 1/);
  assert.match(prompt, /other visible mouths stay closed/);
  assert.match(prompt, /Audio 1 \(Image 1\): "Hello friend"/);
  for (const words of ['Image 1 says "Hello hero".', 'Friend says "Hello friend" first.', 'A note reads “Hello hero”.'])
    assert.throws(() => prepareVideoVoice('astra_genai_msr', { ...input, prompt: words }, { ...ctx, msrVoice: true }), /video_dialogue_embedded/);
  const unquoted = prepareVideoVoice('astra_genai_msr', { ...input, prompt: 'A title must not contain Hello hero.' }, { ...ctx, msrVoice: true }).args.prompt;
  assert.match(unquoted, /Audio 2 \(Image 2\): "Hello hero"/);
  const before = prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true });
  ctx.shot.visual.video.speakerBindings[0].screenPosition = 'center';
  assert.notEqual(before.voiceContinuity.revision, prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true }).voiceContinuity.revision);
  ctx.shot.visual.video.speakerBindings[0].screenPosition = 'right';
  assert.throws(() => prepareVideoVoice('astra_genai_msr', input, ctx), /video_speaker_binding_invalid/);
  delete ctx.shot.visual.video.speakerBindings;
  assert.throws(() => prepareVideoVoice('astra_genai_msr', input, ctx), /video_speaker_binding_required/);
});
test('MSR voices a speaker it cannot sample from the prompt and refuses the retired voice mode', t => {
  const ctx = fixture(t), [hero, friend] = ctx.board.SB_DOC.characters;
  const extra = path.join(ctx.episode, 'extra.png'); fs.writeFileSync(extra, 'image-extra');
  const input = { prompt: 'They talk.', reserveUsd: 0,
    references: [{ imagePath: friend.voiceReference.imagePaths[0] }, { imagePath: extra }, { imagePath: hero.voiceReference.imagePaths[0] }] };
  const third = prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true });
  assert.deepEqual(third.args.references.map(ref => ref.audioPath), [friend.voiceReference.path, undefined, undefined]);
  assert.match(third.voiceContinuity.warnings.join('\n'), /hero: MSR subject 3 takes no sample/);
  assert.match(third.args.prompt, /Image 3, hero at SCREEN LEFT .* speaks\./);
  assert.match(third.args.prompt, /Image 3: "Hello hero"/);
  ctx.shot.narration[1].tts = '문 닫아';
  assert.match(prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true }).voiceContinuity.warnings.join('\n'), /captions were English/);
  const unsupported = prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: false });
  assert.ok(unsupported.args.references.every(ref => ref.audioPath === undefined));
  const silent = prepareVideoVoice('astra_genai_msr', input, { ...ctx, shot: { ...ctx.shot, narration: [] }, msrVoice: false });
  assert.equal(silent.args.prompt, input.prompt);
  ctx.shot.narration[0].delivery = 'voiceover';
  const voiceover = prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true });
  assert.doesNotMatch(voiceover.args.prompt, /hero speaks in voiceover|Hello hero/);
  assert.match(voiceover.args.prompt, /"문 닫아"/);
  assert.deepEqual(voiceover.voiceContinuity.speakers.map(entry => entry.speaker), ['friend']);
  assert.doesNotMatch(voiceover.args.prompt, /Image 3 speaks with visible lip movement/);
  ctx.shot.visual.video = { voice: 'prompt' };
  assert.throws(() => prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true }), /retired/);
});
test('MSR compiles dialogue without injecting text suppression terms into the positive prompt', t => {
  const ctx = fixture(t), [hero, friend] = ctx.board.SB_DOC.characters;
  const input = { prompt: 'They talk.', references: [hero, friend].map(c => ({ imagePath: c.voiceReference.imagePaths[0] })) };
  const spoken = prepareVideoVoice('astra_genai_msr', input, { ...ctx, msrVoice: true }).args.prompt;
  assert.match(spoken, /"Hello friend"/);
  assert.doesNotMatch(spoken, /subtitles|captions|text-free|watermarks/);
  const silent = prepareVideoVoice('astra_genai_msr', input, { ...ctx, shot: { ...ctx.shot, narration: [] } }).args.prompt;
  assert.equal(silent, input.prompt);
});
test('MSR keeps a phone caller off screen without borrowing the visible listener voice', t => {
  const ctx = fixture(t), [hero, friend] = ctx.board.SB_DOC.characters;
  ctx.shot.visual = { video: {} };
  ctx.shot.narration[1].delivery = 'off_screen';
  const result = prepareVideoVoice('astra_genai_msr', { prompt: 'Hero listens to the phone.',
    references: [{ imagePath: hero.voiceReference.imagePaths[0] }] }, { ...ctx, msrVoice: true });
  assert.equal(result.args.references[0].audioPath, hero.voiceReference.path);
  assert.match(result.args.prompt, /friend speaks off screen\. Keep the speaking face outside the authored crop/);
  assert.match(result.args.prompt, /Do not add a portrait or animate any visible mouth during this line\. friend: "Hello friend"/);
  assert.equal(result.voiceContinuity.speakers.find(s => s.speaker === friend.id).reference, undefined);
  assert.match(result.voiceContinuity.warnings.join(), /friend: no MSR subject image matches/);
  ctx.shot.narration = [ctx.shot.narration[1]];
  const only = prepareVideoVoice('astra_genai_msr', { prompt: 'Hero listens.', references: [] }, { ...ctx, msrVoice: true });
  assert.equal(only.voiceContinuity.strategy, 'reference_voice');
  assert.match(only.args.prompt, /friend speaks off screen/);
});

test('MSR hand inserts retain the speaker voice without demanding the speaker face', t => {
  const ctx = fixture(t), [hero] = ctx.board.SB_DOC.characters;
  ctx.shot.narration = [{...ctx.shot.narration[0], delivery: 'off_screen'}];
  ctx.shot.visual = {character: ['hero'], video: {}};
  const result = prepareVideoVoice('astra_genai_msr', {
    prompt: 'Only the hands grip the bag strap; the face is outside the frame.',
    references: [{imagePath: hero.voiceReference.imagePaths[0]}]
  }, {...ctx, msrVoice: true});
  assert.equal(result.args.references[0].audioPath, hero.voiceReference.path);
  assert.match(result.args.prompt, /Only the hands grip the bag strap/);
  assert.match(result.args.prompt, /hero speaks off screen.*using Audio 1/);
  assert.match(result.args.prompt, /retain any planned hands or body detail/);
  assert.doesNotMatch(result.args.prompt, /Do not show this speaker|Only this speaker's mouth moves/);
});

test('declared MSR cast maps pinned voices to canonical faces instead of stale transport aliases',t=>{
 const ctx=fixture(t),characters=ctx.board.SB_DOC.characters;
 fs.mkdirSync(path.join(ctx.episode,'storyboard'));
 fs.writeFileSync(path.join(ctx.episode,'storyboard/cast.json'),JSON.stringify({characters:characters.map(c=>({id:c.id,source:'../assets/characters/'+c.id+'/identity.md'}))}));
 const references=[];
 for(const c of characters){
  const folder=path.join(ctx.episode,'assets/characters',c.id);fs.mkdirSync(folder,{recursive:true});const panels={};
  for(const view of ['face','front','back']){const file=view+'.png';fs.writeFileSync(path.join(folder,file),png);panels[view]={file,view,purpose:'character_reference'};}
  fs.writeFileSync(path.join(folder,'panels.json'),JSON.stringify({schemaVersion:1,panels}));
  c.voiceReference.imagePaths=[path.join(ctx.episode,'deleted-transport-'+c.id+'.jpg')];
  references.push({imagePath:path.join(folder,'face.png')});
 }
 ctx.shot.visual.character=characters.map(c=>c.id);ctx.msrVoice=true;
 const rear=path.join(ctx.episode,'assets/characters',characters[0].id,'back.png');
 fs.unlinkSync(rear);
 const result=prepareVideoVoice('astra_genai_msr',{prompt:'Exchange.',references},ctx);
 fs.writeFileSync(rear,png);
 assert.deepEqual(result.voiceContinuity.speakers.map(s=>s.imageIndices),[[1],[2]]);
 assert.deepEqual(result.args.references.map(r=>r.audioPath),characters.map(c=>c.voiceReference.path));
 const board=path.join(ctx.episode,'storyboard');
 const sheets=canonicalReferences(board,'s1',ctx.shot.visual.character,'video',{shot:ctx.shot});
 const reversed=prepareVideoVoice('astra_genai_msr',{prompt:'Exchange.',
   references:sheets.filter(ref=>ref.id.endsWith('-sheet')).reverse().map(ref=>({imagePath:path.resolve(board,ref.path)}))},ctx);
 assert.deepEqual(reversed.voiceContinuity.speakers.map(s=>s.imageIndices),[[2],[1]]);
 assert.deepEqual(reversed.args.references.map(r=>r.audioPath),characters.map(c=>c.voiceReference.path).reverse());
 for(const c of characters){
  const folder=path.join(ctx.episode,'assets/characters',c.id),file=path.join(folder,'panels.json'),doc=JSON.parse(fs.readFileSync(file));
  fs.writeFileSync(path.join(folder,'msr.png'),'combined');
  doc.panels.msr={file:'msr.png',purpose:'character_reference',view:'msr',sha256:digest('combined'),sourceHashes:{face:digest(png),front:digest(png)}};fs.writeFileSync(file,JSON.stringify(doc));
 }
 ctx.shot.visual.video={...(ctx.shot.visual.video??{}),referenceLayout:'combined'};
 const unified=prepareVideoVoice('astra_genai_msr',{prompt:'Exchange.',references:characters.map(c=>({imagePath:path.join(ctx.episode,'assets/characters',c.id,'msr.png')}))},ctx);
 assert.deepEqual(unified.voiceContinuity.speakers.map(s=>s.imageIndices),[[1],[2]]);
 assert.deepEqual(unified.args.references.map(r=>r.audioPath),characters.map(c=>c.voiceReference.path));
});

test('legacy MSR cast keeps explicit voice ownership without requiring shared panels',t=>{
 const ctx=fixture(t),characters=ctx.board.SB_DOC.characters;
 ctx.shot.visual.character=characters.map(c=>c.id);
 const result=prepareVideoVoice('astra_genai_msr',{prompt:'Exchange.',references:characters.map(c=>({imagePath:c.voiceReference.imagePaths[0]}))},{...ctx,msrVoice:true});
 assert.deepEqual(result.args.references.map(r=>r.audioPath),characters.map(c=>c.voiceReference.path));
});

test('id-only voice-only speakers resolve pinned speech with pending body details',t=>{
 const ctx=fixture(t),folder=path.join(ctx.episode,'assets/characters/caller');
 fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(path.join(ctx.episode,'profile.md'),'# Channel');
 const example=fs.readFileSync(new URL('../../skills/channel/references/character-identity-example.md',import.meta.url),'utf8');
 const doc=JSON.parse(example.match(/```json\s*\n([\s\S]*?)```/)[1]);doc.tts=tts;
 doc.character.identity.age={status:'pending',reason:'Voice-only role',value:null};
 doc.character.physical.heightCm={status:'pending',reason:'Voice-only role',value:null};
 fs.writeFileSync(path.join(folder,'identity.md'),'# Caller\n\n```json\n'+JSON.stringify(doc)+'\n```');
 const warnings=[],resolved=resolveCharacterVoice({id:'caller',voiceOnly:true},ctx,warnings);
 assert.deepEqual(resolved.tts,tts);
 assert.deepEqual(warnings,[]);
 ctx.board.SB_DOC.characters={caller:{voiceOnly:true}};
 const sample=path.join(folder,'voice.wav');fs.writeFileSync(sample,'original caller sample');
 const selected=()=>currentSceneVoice(ctx.board,path.join(ctx.episode,'storyboard'),ctx.shot,'caller');
 assert.deepEqual(selected(),{path:sample,sha256:digest('original caller sample'),provenance:'legacy_sample_unverified'});
 const caller=ctx.board.SB_DOC.characters.caller;
 caller.voiceReference={path:'../assets/characters/caller/voice.wav',tts,sha256:digest('original caller sample')};
 assert.equal(selected().provenance,'pinned_settings_and_bytes');
 fs.writeFileSync(sample,'second caller sample');
 assert.throws(selected,/voice_reference_stale/);
});

test('native video checks the language of the sample with matching audition bytes', t => {
  const ctx=fixture(t), actor=ctx.board.SB_DOC.characters[0], shot=ctx.shot;
  shot.narration[0].language='vi-VN';
  assert.throws(()=>currentSceneVoice(ctx.board,ctx.episode,shot,'hero',[]),/voice_reference_language_mismatch.*vi.*ko/);
  actor.tts={...actor.tts,language:'vi'};
  actor.voiceReference.tts=actor.tts;
  const candidate={tts:{language:'ko'},audioSha256:actor.voiceReference.sha256};
  fs.writeFileSync(path.join(ctx.episode,'audition.json'),JSON.stringify({candidates:[candidate]}));
  assert.throws(()=>currentSceneVoice(ctx.board,ctx.episode,shot,'hero',[]),/voice_reference_language_mismatch/);
  candidate.audioSha256='unrelated';
  fs.writeFileSync(path.join(ctx.episode,'audition.json'),JSON.stringify({candidates:[candidate]}));
  assert.equal(currentSceneVoice(ctx.board,ctx.episode,shot,'hero',[]).sha256,actor.voiceReference.sha256);
});
