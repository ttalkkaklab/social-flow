import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { prepareVideoSound } from '../dist/video-sound.js';
const require = createRequire(import.meta.url);
const { prepare } = require('../../skills/produce/references/prepare-source-audio.js');
const compiler = new URL('../../skills/produce/references/compile-sound-plan.js', import.meta.url).pathname;
const intent = { effects: [{ id: 'hangup', delivery: 'auto', description: 'Short Bakelite clack', trigger: 'When receiver contacts cradle, once' }] };

test('model/mode routing validates adapter payloads and preserves explicit flags and legacy cues', () => {
  for (const tool of ['seedance_text2video', 'astra_text2video']) {
    const p = prepareVideoSound(tool, { prompt: 'Man hangs up.' }, intent);
    assert.equal(p.sound.effects[0].delivery, 'native', tool);
    assert.equal(p.sound.audioSource, 'video');
    assert.match(p.arguments.prompt, /Bakelite clack/);
    assert.equal(p.generated, false);
    if (/seedance|astra/.test(tool)) assert.equal(p.arguments.generateAudio, true);
  }
  const a2v = prepareVideoSound('astra_audio2video', { prompt: 'Man hangs up.', audioPath: '/tmp/voice.wav' }, intent);
  assert.deepEqual(a2v.sound.effects, []);
  assert.match(a2v.warnings.join(' '), /omitted from post/);
  assert.doesNotMatch(a2v.arguments.prompt, /Bakelite/);
  assert.deepEqual(prepareVideoSound('seedance_text2video', { prompt: 'Man', generateAudio: false }, intent).sound.effects, []);
  assert.equal(prepareVideoSound('seedance_text2video', { prompt: 'Man' }, { effects: [{ sfx: 'old' }] }).arguments.generateAudio, false);
  assert.deepEqual(prepareVideoSound('astra_text2video', { prompt: 'Man' }, { ...intent, audioSource: 'speech' }).sound.effects, []);
  const oldDetailed = prepareVideoSound('astra_text2video', { prompt: 'Man hangs up.' }, { effects: [{ ...intent.effects[0], delivery: 'post', sfx: 'old' }] });
  assert.equal(oldDetailed.sound.effects[0].delivery, 'native');
  assert.match(oldDetailed.arguments.prompt, /Bakelite clack/);
  assert.throws(() => prepareVideoSound('astra_audio2video', { prompt: 'Man', audioPath: '/tmp/a.wav' }, { effects: [{ ...intent.effects[0], delivery: 'native' }] }), /Native SFX/);
  assert.throws(() => prepareVideoSound('astra_text2video', { prompt: 'Man' }, { effects: [{ ...intent.effects[0], delivery: 'input' }] }), /Input SFX/);
  assert.throws(() => prepareVideoSound('astra_text2video', { prompt: 'Man', fakeOption: 1 }, intent), /Unsupported/);
  assert.throws(() => prepareVideoSound('seedance_text2video', { prompt: 'Man', model: 'future-model' }, intent), /Unknown/);
  assert.throws(() => prepareVideoSound('astra_text2video', {}, intent));
  assert.throws(() => prepareVideoSound('seedance_text2video', {prompt:'Man',generateAudio:false}, {audioSource:'video',effects:[]}), /silent output/);
  for (const effects of [[], [{delivery:'post',sfx:'click',atSeconds:1}]]) {
    const retained = prepareVideoSound('seedance_text2video', {prompt:'Man'}, {audioSource:'video',effects});
    assert.equal(retained.arguments.generateAudio,true,'explicit source soundtrack overrides only the silent default, including post-only and empty plans');
    assert.throws(() => prepareVideoSound('seedance_text2video', {prompt:'Man',generateAudio:false}, {audioSource:'video',effects}), /silent output/);
  }
  assert.throws(() => prepareVideoSound('astra_text2video', {prompt:'Man. Audio: silent'}, intent), /conflict/);
  assert.throws(() => prepareVideoSound('astra_text2video', {prompt:'Man'}, {effects:[intent.effects[0],intent.effects[0]]}), /unique/);
  const once = prepareVideoSound('astra_text2video', {prompt:'Man'}, intent);
  assert.equal(prepareVideoSound('astra_text2video', once.arguments, once.sound).arguments.prompt, once.arguments.prompt);
});

test('real audio extraction preserves source samples once, compiler leaves scene effects out of post', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sf-source-sound-'));
  try {
    const board = join(dir, 'storyboard'); mkdirSync(board);
    const video = join(dir, 'source.mp4');
    execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','color=black:size=64x64:rate=24:duration=2', '-f','lavfi','-i',"aevalsrc=if(between(t\\,1\\,1.1)\\,0.15*sin(2*PI*800*t)\\,0):s=48000:d=2", '-c:v','libx264','-c:a','aac','-shortest',video]);
    const sound = { audioSource: 'video', effects: [{ ...intent.effects[0], delivery: 'native' }] };
    const save = () => writeFileSync(join(board, 'scenes.js'), `window.SCENES=${JSON.stringify([{id:'s1',duration:2,sound}])};`);
    save(); writeFileSync(join(dir,'cards.tsv'),'0\told.wav\t1\tnone\n');
    writeFileSync(join(dir,'segs.tsv'),`0\t0\t${video}\t\t\n`);
    const evidence = prepare(dir, board);
    assert.equal(evidence.length,1);
    assert.match(readFileSync(join(dir,'cards.tsv'),'utf8'), /\.source-audio\/.*\.wav.*sync=1/);
    const expected = execFileSync('ffmpeg',['-v','error','-i',video,'-map','0:a:0','-ar','48000','-ac','2','-t','2','-f','s16le','-']);
    const actual = execFileSync('ffmpeg',['-v','error','-i',evidence[0].audio,'-f','s16le','-']);
    assert.deepEqual(actual, expected);
    prepare(dir, board); // Repeated assembly cannot layer another copy.
    assert.equal(readFileSync(join(dir,'cards.tsv'),'utf8').match(/sync=1/g).length, 1);
    // edit.in / edit.out cut the same source range from the sound that the build cuts from the picture.
    writeFileSync(join(board, 'scenes.js'), `window.SCENES=${JSON.stringify([{id:'s1',duration:1,sound,edit:{in:.5,out:1.5}}])};`);
    const trimmed = prepare(dir, board)[0];
    assert.equal(trimmed.seconds, 1); assert.equal(trimmed.sourceIn, .5);
    assert.notEqual(trimmed.audio, evidence[0].audio);
    assert.deepEqual(execFileSync('ffmpeg',['-v','error','-i',trimmed.audio,'-f','s16le','-']), expected.subarray(.5*48000*4, 1.5*48000*4));
    writeFileSync(join(board, 'scenes.js'), `window.SCENES=${JSON.stringify([{id:'s1',duration:2,sound,edit:{out:9}}])};`);
    assert.throws(() => prepare(dir, board), /fall outside/);
    save(); prepare(dir, board);
    const run = () => spawnSync(process.execPath,[compiler,join(board,'scenes.js'),dir,dir],{encoding:'utf8'});
    assert.equal(run().status,0);
    assert.equal(existsSync(join(dir,'sfx.tsv')),false);
    sound.effects[0].delivery='input';save();assert.equal(run().status,0);
    sound.effects[0].delivery='post';save();assert.match(run().stderr,/omitted 1 untagged scene effect/);
    sound.effects[0].delivery='native';sound.audioSource='speech';save();assert.notEqual(run().status,0);
    prepare(dir, board); assert.match(readFileSync(join(dir,'cards.tsv'),'utf8'), /old.wav/);
    assert.doesNotMatch(readFileSync(join(dir,'cards.tsv'),'utf8'), /sync=1/);
    sound.audioSource='video';save();prepare(dir,board);
    const composed=readFileSync(join(dir,'cards.tsv'),'utf8').replace(/\.source-audio\/[^\t]+/, 'new-speech.wav');
    writeFileSync(join(dir,'cards.tsv'),composed);sound.audioSource='speech';save();prepare(dir,board);
    assert.match(readFileSync(join(dir,'cards.tsv'),'utf8'), /new-speech.wav/);
    assert.doesNotMatch(readFileSync(join(dir,'cards.tsv'),'utf8'), /sync=1/);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('compiling a native cue preserves manual legacy manifests and removes compiler-owned stale effect rows', async () => {
  const dir=mkdtempSync(join(tmpdir(),'sf-sound-owner-'));
  try {
    const source=join(dir,'scenes.js'), manifest=join(dir,'sfx.tsv');
    const write=effects=>writeFileSync(source,`window.SCENES=${JSON.stringify([{id:'s1',duration:3,sound:{audioSource:'video',effects}}])};`);
    const run=()=>spawnSync(process.execPath,[compiler,source,dir,dir],{encoding:'utf8'});
    const row='0\t0\tmanual.wav\ton\t1\t6\n';
    for(const delivery of ['native','input']) {
      write([{delivery,description:'clack',trigger:'contact'}]);
      writeFileSync(manifest,row);
      assert.equal(run().status,0);assert.equal(readFileSync(manifest,'utf8'),row);
    }
    const marker = join(dir, 'sound-plan.json');
    const oldHash = (await import('node:crypto')).createHash('sha256').update(row).digest('hex');
    writeFileSync(marker, JSON.stringify({ files: { 'sfx.tsv': oldHash } }));
    writeFileSync(manifest, row + 'human edit\n');
    assert.equal(run().status,0);
    assert.equal(readFileSync(manifest,'utf8'), row + 'human edit\n');
    writeFileSync(marker, JSON.stringify({ files: { 'sfx.tsv': oldHash } }));
    writeFileSync(manifest,row);
    assert.equal(run().status,0);assert.equal(existsSync(manifest),false);
    writeFileSync(source,'window.SCENES=[{id:"legacy"}];');writeFileSync(manifest,row);
    assert.equal(run().status,0);assert.equal(readFileSync(manifest,'utf8'),row);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('complete builder keeps post SFX audible when the retained source is silent', () => {
  const dir=mkdtempSync(join(tmpdir(),'sf-silent-post-'));
  const root=new URL('../../',import.meta.url).pathname;
  try {
    execFileSync(process.execPath,[join(root,'server/test/installed-video-sound-smoke.mjs'),root,dir],{stdio:'pipe',timeout:120000});
    execFileSync(process.execPath,[join(root,'server/test/installed-post-sound-smoke.mjs'),root,dir,join(dir,'silent.json'),'--silent'],{stdio:'pipe',timeout:120000});
    const receipt=JSON.parse(readFileSync(join(dir,'silent.json'),'utf8'));
    assert.equal(receipt.silent,true);assert.ok(receipt.postRms>.001);assert.ok(receipt.beforePostRms<.0001);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('MSR renders effects natively and its own soundtrack carries the dialogue', async () => {
  const msrArgs = { prompt: 'Man hangs up.', openingPositions: [{character:'hero',images:[1],position:'on the right by the phone'}], references: [{ imageUri: 'https://example.com/p.png', audioUri: 'https://example.com/v.wav' }], reserveUsd: 0 };
  const msr = prepareVideoSound('astra_genai_msr', msrArgs, intent);
  assert.equal(msr.sound.effects[0].delivery, 'native');
  assert.equal(msr.arguments.generateAudio, undefined);
  assert.equal(msr.capabilities.inputAudio, 'reference');
  assert.throws(() => prepareVideoSound('astra_genai_msr', msrArgs, { ...intent, audioSource: 'speech' }), /not allowed/);
  const { prepare: prepareSound } = require('../../skills/produce/references/prepare-video-sound.js');
  const dir = mkdtempSync(join(tmpdir(), 'msr-sound-'));
  try {
    const scene = { id: 's1', narration: [{ id: 'l1', speaker: 'hero', tts: 'Hello.', delivery: 'on_screen' }], visual: { video: { engine: 'astra-genai' } }, sound: { effects: intent.effects } };
    writeFileSync(join(dir, 'scenes.js'), `window.SCENES=${JSON.stringify([scene])};`);
    const sound = (await prepareSound(dir, 's1', 'astra_genai_msr', msrArgs)).sound;
    assert.equal(sound.audioSource, 'video');
    assert.equal(sound.effects[0].delivery, 'native');
    const owner = {no:1,videoDirection:{dialogueVoice:'model_generated'}};
    scene.scene = 1;
    scene.visual.video.engine = 'seedance';
    const writeScene = () => writeFileSync(join(dir,'scenes.js'), `window.STRUCTURE={scenes:${JSON.stringify([owner])}};window.SCENES=${JSON.stringify([scene])};`);
    writeScene();
    const args = {model:'dreamina-seedance-2-0-mini-260615',sourceImagePath:'start.png',prompt:'Speak to the guest.'};
    assert.equal((await prepareSound(dir,'s1','seedance_img2video',args)).sound.audioSource,'video');
    delete owner.videoDirection.dialogueVoice;
    writeScene();
    assert.equal((await prepareSound(dir,'s1','seedance_img2video',args)).sound.audioSource,'speech');
    // The registry's engine decides, not the tool-name prefix: 'astra' must not admit astra_genai_*.
    scene.visual.video.engine = 'astra';
    writeFileSync(join(dir, 'scenes.js'), `window.SCENES=${JSON.stringify([scene])};`);
    await assert.rejects(prepareSound(dir, 's1', 'astra_genai_msr', msrArgs), /differs from the authored video engine/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('audience cues stay out of native and conditioned audio alongside scene sounds', () => {
  const cue = {id:'turn',sfx:'bend',delivery:'auto',trigger:'her smile fades',description:'dry synth bend',audience:{intent:'embarrassment',source:'music'}};
  const args = {prompt:'She looks up.'};
  const p = prepareVideoSound('astra_text2video',args,{effects:[...intent.effects,cue]});
  assert.deepEqual(p.sound.effects.map(e=>e.delivery),['native','post']);
  const ace = prepareVideoSound('astra_text2video',args,{effects:[...intent.effects,{...cue,audience:{...cue.audience,source:'ace'}}]});
  assert.deepEqual(ace.arguments,p.arguments);
  assert.match(p.arguments.prompt,/Bakelite/);
  assert.doesNotMatch(p.arguments.prompt,/synth|smile/);
  for (const delivery of ['input','native']) assert.throws(() => prepareVideoSound('astra_text2video',args,{effects:[{...cue,delivery}]}),/audience_delivery_conflict/);
  assert.throws(() => prepareVideoSound('astra_text2video',{prompt:'Audio: dry synth bend'},{effects:[cue]}),/audience_delivery_conflict/);
  const input = prepareVideoSound('astra_audio2video',{...args,audioPath:'/x.wav'},{effects:[cue]});
  assert.equal(input.arguments.audioPath,'/x.wav');
  assert.equal(input.arguments.prompt,args.prompt);
});
