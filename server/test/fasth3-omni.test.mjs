import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  FASTH3_OMNI_MODEL,
  buildFasth3Body,
  buildFasth3ExtendBody,
  buildFasth3Img2VideoBody,
  buildFasth3Text2VideoBody,
  checkFasth3VoiceReplay,
  fasth3ExtendSchema,
  fasth3Img2VideoSchema,
  fasth3OmniSchema,
  fasth3RenderFrames,
  fasth3Text2VideoSchema,
  localH3NativeFrames,
} from '../dist/fasth3-omni.js';
import { resolveVideoDuration } from '../dist/video-duration.js';
const request = { prompt: 'The person in <Picture 1> waves.', referenceImagePaths: ['/tmp/person.png'] };
test('a re-encoded copy of the voice sample is flagged at its playback offset', t => {
  const folder = mkdtempSync(join(tmpdir(), 'h3-voice-replay-'));
  t.after(() => rmSync(folder, {recursive:true, force:true}));
  const wav = join(folder, 'ref.wav'), other = join(folder, 'other.wav'), take = join(folder, 'take.m4a');
  for (const [file, seed] of [[wav, 17], [other, 31]]) {
    execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i',`anoisesrc=d=2:c=pink:r=16000:s=${seed}`,file]);
  }
  execFileSync('ffmpeg', ['-v','error','-i',wav,'-af','adelay=1500:all=1,volume=0.4,apad=pad_dur=1','-c:a','aac',take]);
  const references = [other,wav].map((path, i) => ({path, speaker: 'speaker-' + i, audioIndex: i + 2,
    sha256: createHash('sha256').update(readFileSync(path)).digest('hex')}));
  const report = checkFasth3VoiceReplay(take,references);
  assert.equal(report.status,'possible_reference_replay');
  assert.deepEqual(report.matches.map(m => m.audioIndex),[3]);
  assert.ok(Math.abs(report.matches[0].startSeconds - 1.5) < 0.01);
  assert.equal(checkFasth3VoiceReplay(take,[references[0]]).status,'no_full_sample_match');
  assert.equal(checkFasth3VoiceReplay(take,[{...references[0],sha256:'changed'}]).status,'unmeasured');
  const partial=join(folder,'partial.wav');
  execFileSync('ffmpeg',['-v','error','-ss','0.4','-i',wav,'-t','1.0',partial]);
  const excerpt=checkFasth3VoiceReplay(partial,references);
  assert.equal(excerpt.matches[0].kind,'partial');
  assert.equal(excerpt.matches[0].speaker,'speaker-1');
});
test('FastH3 validates its schedule, visual references and backend output budget', () => {
  assert.equal(fasth3RenderFrames(240), 243);
  assert.equal(fasth3RenderFrames(243), 243);
  assert.throws(() => fasth3RenderFrames(363), /split/);
  assert.equal(fasth3OmniSchema.parse(request).model, FASTH3_OMNI_MODEL);
  for (const patch of [{ steps: 4 }, { numFrames: 121 }, { model: 'ltx' }, { referenceImagePaths: [] }, { firstFrameImagePath: 'a.png' },
    { referenceImagePaths: Array(9).fill('x'), referenceVideoPaths: Array(3).fill('x'), referenceAudioPaths: ['x'] },
    { width: 1536, height: 1536 }]) assert.equal(fasth3OmniSchema.safeParse({ ...request, ...patch }).success, false);
  assert.equal(resolveVideoDuration('fasth3_omni_reference', { requiredSeconds: 5 }).args.numFrames, 124);
  assert.equal(resolveVideoDuration('fasth3_omni_reference', { requiredSeconds: 6 }).args.numFrames, 158);
  assert.throws(() => resolveVideoDuration('fasth3_omni_reference', { requiredSeconds: 16 }));
});
test('FastH3 serializes images, audio and video; video tail trimming is explicit', t => {
  const dir = mkdtempSync(join(tmpdir(), 'fasth3-test-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const img = join(dir, 'ref.png'), wav = join(dir, 'ref.wav'), video = join(dir, 'ref.mp4');
  execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','color=red:s=64x64','-frames:v','1', img]);
  execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','sine=frequency=440:duration=2','-ar','32000', wav]);
  execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','color=blue:s=64x64:r=24','-t','2','-c:v','libx264', video]);
  const input = fasth3OmniSchema.parse({ ...request, referenceImagePaths: [img], referenceAudioPaths: [wav], referenceVideoPaths: [video] });
  assert.throws(() => buildFasth3Body(input), /trim/);
  const body = buildFasth3Body({ ...input, trimReferenceVideos: true });
  assert.equal(body.num_frames, 124); assert.equal(body.steps, 8);
  assert.equal(body.ref_images.length, 1); assert.equal(body.ref_videos[0].frames.length, 39);
  assert.equal(Buffer.from(body.ref_audios[0], 'base64').subarray(0,4).toString(), 'RIFF');
  assert.equal(body.first_frame_image, undefined);
  const model = 'ddalcu/MiniMax-H3-REF2VA-MLX-Serve-8bit';
  const refs = { ...request, model, referenceImagePaths:[img], referenceAudioPaths:[wav] };
  const base = buildFasth3Body(fasth3OmniSchema.parse(refs));
  assert.deepEqual([base.model,base.steps,base.stream,base.ref_images,base.ref_audios], [model,30,true,body.ref_images,body.ref_audios]);
  assert.equal(fasth3OmniSchema.parse({...refs, steps:50}).steps,50);
  for (const patch of [{steps:8},{steps:51},{model:model.replace('REF2VA','FL2VA')},{firstFrameImagePath:img},{referenceImagePaths:[]}])
    assert.equal(fasth3OmniSchema.safeParse({...refs,...patch}).success,false);
  assert.equal(fasth3OmniSchema.safeParse({...request,steps:30}).success,false);
  const longVoice = join(dir, 'eight.wav');
  execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','sine=duration=8',longVoice]);
  assert.throws(() => buildFasth3Body({...input, referenceVideoPaths:[], referenceAudioPaths:[longVoice,longVoice]}), /audio clips exceed/);
  writeFileSync(img, 'invalid'); assert.throws(() => buildFasth3Body(input));
});

test('Local H3 T2V, I2V, R2V turbo/Flash schedules, and Extend frame-indexed seam extraction', t => {
  const dir = mkdtempSync(join(tmpdir(), 'fasth3-all-modes-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const frameA = join(dir, 'first.png'), frameB = join(dir, 'last.png'), wav = join(dir, 'voice.wav');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=64x64', '-frames:v', '1', frameA]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=64x64', '-frames:v', '1', frameB]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-ar', '32000', wav]);

  // localH3NativeFrames accounts for the 1-frame leading overlap on fasth3_extend.
  assert.equal(localH3NativeFrames('fasth3_text2video', 124), 124);
  assert.equal(localH3NativeFrames('fasth3_extend', 123), 124);
  assert.equal(localH3NativeFrames('fasth3_extend', 124), 141);
  assert.equal(localH3NativeFrames('fasth3_extend', 361), 362);
  assert.throws(() => localH3NativeFrames('fasth3_extend', 362), /362 frames/);

  // T2V: base FL2VA, Turbo LoRA (4..8), and HyperFlow Flash (4..16); rejects REF2VA packs.
  const fl2va = 'ddalcu/MiniMax-H3-FL2VA-MLX-Serve-8bit';
  const flashFl2va = 'hancheng-ai/HyperFlow-H3-Flash-FL2VA-MLX-Serve-4bit';
  const t2vDefault = fasth3Text2VideoSchema.parse({ prompt: 'Rain falls over neon streets.', model: fl2va });
  assert.equal(t2vDefault.steps, 30);
  assert.equal('turbo' in t2vDefault, false);
  const t2vTurbo = buildFasth3Text2VideoBody(fasth3Text2VideoSchema.parse({ prompt: 'Rain falls.', model: fl2va, turbo: true }));
  assert.equal(t2vTurbo.steps, 4);
  assert.equal(t2vTurbo.turbo, true);
  assert.equal(fasth3Text2VideoSchema.parse({ prompt: 'Rain falls.', model: flashFl2va }).steps, 8);
  assert.equal(fasth3Text2VideoSchema.safeParse({ prompt: 'Rain falls.', model: flashFl2va, turbo: true }).success, false);
  assert.equal(fasth3Text2VideoSchema.safeParse({ prompt: 'Rain falls.', model: FASTH3_OMNI_MODEL }).success, false);

  // I2V: first frame only, last frame only, or both; rejects neither.
  const i2vFirst = buildFasth3Img2VideoBody(fasth3Img2VideoSchema.parse({ prompt: 'Camera pushes in.', firstFrameImagePath: frameA }));
  assert.equal(typeof i2vFirst.first_frame_image, 'string');
  assert.equal(i2vFirst.last_frame_image, undefined);
  const i2vLast = buildFasth3Img2VideoBody(fasth3Img2VideoSchema.parse({ prompt: 'Settles on blue.', lastFrameImagePath: frameB }));
  assert.equal(i2vLast.first_frame_image, undefined);
  assert.equal(typeof i2vLast.last_frame_image, 'string');
  const i2vBoth = buildFasth3Img2VideoBody(fasth3Img2VideoSchema.parse({ prompt: 'Red morphs to blue.', firstFrameImagePath: frameA, lastFrameImagePath: frameB, steps: 20 }));
  assert.equal(i2vBoth.steps, 20);
  assert.ok(i2vBoth.first_frame_image && i2vBoth.last_frame_image);
  assert.equal(fasth3Img2VideoSchema.safeParse({ prompt: 'Missing endpoints.' }).success, false);

  // R2V: 4-bit REF2VA, Turbo LoRA, and HyperFlow Flash REF2VA.
  const ref4 = 'ddalcu/MiniMax-H3-REF2VA-MLX-Serve-4bit';
  const flashRef = 'hancheng-ai/HyperFlow-H3-Flash-REF2VA-MLX-Serve-8bit';
  const r2vTurbo = fasth3OmniSchema.parse({ prompt: '<Picture 1> speaks.', model: ref4, turbo: true, referenceImagePaths: [frameA] });
  assert.equal(r2vTurbo.steps, 4);
  assert.equal(r2vTurbo.turbo, true);
  assert.equal(fasth3OmniSchema.parse({ prompt: '<Picture 1> speaks.', model: flashRef, referenceImagePaths: [frameA] }).steps, 8);
  assert.equal(fasth3OmniSchema.safeParse({ prompt: '<Picture 1> speaks.', model: FASTH3_OMNI_MODEL, turbo: true, referenceImagePaths: [frameA] }).success, false);

  // Extend: build a 3-frame 256x256 parent MP4 (frame 0 red, frame 1 green, frame 2 blue) and verify exact frame extraction.
  const red256 = join(dir, 'frame0.png'), green256 = join(dir, 'frame1.png'), blue256 = join(dir, 'frame2.png'), parentClip = join(dir, 'parent.mp4');
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=256x256', '-frames:v', '1', red256]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=lime:s=256x256', '-frames:v', '1', green256]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=blue:s=256x256', '-frames:v', '1', blue256]);
  execFileSync('ffmpeg', [
    '-v', 'error',
    '-framerate', '24', '-i', join(dir, 'frame%d.png'),
    '-frames:v', '3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', parentClip,
  ]);
  const extMid = buildFasth3ExtendBody(fasth3ExtendSchema.parse({
    prompt: 'Continue from the green middle frame to the blue closing frame.',
    model: fl2va,
    sourceVideoPath: parentClip,
    sourceVideoFrameIndex: 1,
    lastFrameImagePath: blue256,
  }));
  assert.equal(extMid.width, 256);
  assert.equal(extMid.height, 256);
  assert.equal(typeof extMid.last_frame_image, 'string');
  const extractedPng = join(dir, 'extracted.png');
  writeFileSync(extractedPng, Buffer.from(extMid.first_frame_image, 'base64'));
  const rgb = execFileSync('ffmpeg', ['-v', 'error', '-i', extractedPng, '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  assert.ok(rgb[1] > rgb[0] + 100 && rgb[1] > rgb[2] + 100, `expected green middle frame, got rgb(${rgb[0]},${rgb[1]},${rgb[2]})`);

  // Dimension mismatch against sourceVideoPath is refused.
  assert.throws(() => buildFasth3ExtendBody(fasth3ExtendSchema.parse({
    prompt: 'Mismatch.',
    model: fl2va,
    sourceVideoPath: parentClip,
    width: 384,
    height: 256,
  })), /extend_parent_dimensions/);

  // FL2VA extend refuses references; REF2VA extend refuses lastFrameImagePath, uses [parentFrame] when 0 refs are passed, and keeps explicit refs clean.
  assert.equal(fasth3ExtendSchema.safeParse({ prompt: 'x', model: fl2va, sourceVideoPath: parentClip, referenceImagePaths: [red256] }).success, false);
  assert.equal(fasth3ExtendSchema.safeParse({ prompt: 'x', model: FASTH3_OMNI_MODEL, sourceVideoPath: parentClip, lastFrameImagePath: blue256 }).success, false);
  const refZero = buildFasth3ExtendBody(fasth3ExtendSchema.parse({ prompt: 'Continue.', model: FASTH3_OMNI_MODEL, sourceVideoPath: parentClip }));
  assert.equal(refZero.ref_images.length, 1);
  assert.equal(refZero.ref_images[0], refZero.first_frame_image);
  const refExplicit = buildFasth3ExtendBody(fasth3ExtendSchema.parse({
    prompt: 'Continue with <Picture 1> and <Audio 1>.',
    model: FASTH3_OMNI_MODEL,
    sourceVideoPath: parentClip,
    referenceImagePaths: [red256],
    referenceAudioPaths: [wav],
  }));
  assert.equal(refExplicit.ref_images.length, 1);
  assert.notEqual(refExplicit.ref_images[0], refExplicit.first_frame_image);
  assert.equal(refExplicit.ref_audios.length, 1);
});
