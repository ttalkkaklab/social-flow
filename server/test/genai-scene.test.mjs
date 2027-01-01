import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { checkSceneValidation, checkSceneVoices, genaiExtendFrames, genaiSceneBody, genaiSceneFrames, genaiSceneSchema, H3_EXTEND_FRAMES, H3_EXTEND_OVERLAP_FRAMES, resolveScenePrompt, sceneArgsFromComposed, sceneLabels } from '../dist/genai-scene.js';

const sceneArgs = (overrides = {}) => genaiSceneSchema.parse({ model:'ltx-2.5-22b-distilled', resolution:'576x1024', reserveUsd:0,
  prompt:'{hero.face} waves.', cast:[{id:'hero', images:[{role:'face', imagePath:'/tmp/hero.png'}]}],
  shots:[{id:'s1', frames:57, imagePath:'/tmp/open.png'}, {id:'s2', frames:56}], ...overrides });

test('a composed request becomes named placeholders that the gateway numbers voiced cast first', () => {
  // The planner numbered a silent guest first and the speaking hero second; the gateway puts the voice in slot 1.
  const composed = {
    prompt:'Image 1: guest. Image 2: hero. Audio 2: hero\'s voice. hero (Image 2, Audio 2): "Look at Image 1 {here}."',
    references:[{imagePath:'/tmp/guest.png'}, {imagePath:'/tmp/hero.png', audioPath:'/tmp/hero.wav'}, {imagePath:'/tmp/room.png', background:true}],
    slots:[{key:'guest.face', label:'Image 1'}, {key:'guest.image', label:'Image 1'}, {key:'hero.face', label:'Image 2'}, {key:'hero.voice', label:'Audio 2'}, {key:'s1.image', label:'Image 3'}],
    script:['Look at Image 1 {here}.'], shots:[{id:'s1', frames:24, imagePath:'/tmp/open.png'}],
  };
  const {keys, ...projected} = sceneArgsFromComposed(composed);
  // Each planner number maps to the name the scene request uses for it.
  assert.deepEqual(keys.map(item => [item.label, item.key]), [['Image 1','guest.face'], ['Audio 2','hero.voice'], ['Image 2','hero.face'], ['Image 3','s1-ref1.image']]);
  // The background guide is named after its shot, which scene mode reserves for the shot itself.
  assert.deepEqual(projected.references, [{id:'s1-ref1', role:'background', imagePath:'/tmp/room.png'}]);
  assert.deepEqual(projected.cast, [{id:'guest', images:[{role:'face', imagePath:'/tmp/guest.png'}]},
    {id:'hero', images:[{role:'face', imagePath:'/tmp/hero.png'}], voicePath:'/tmp/hero.wav'}]);
  assert.equal(projected.prompt, '{guest.face}: guest. {hero.face}: hero. {hero.voice}: hero\'s voice. hero ({hero.face}, {hero.voice}): "Look at Image 1 {{here}}."');
  const args = sceneArgs({...projected, prompt:projected.prompt});
  assert.deepEqual(sceneLabels(args), {'hero.face':'Image 1', 'hero.voice':'Audio 1', 'guest.face':'Image 2', 's1-ref1.image':'Image 3',
    'guest.image':'Image 2', 'hero.image':'Image 1'});
  // The spoken line keeps its words and its literal braces.
  assert.equal(resolveScenePrompt(args.prompt, sceneLabels(args)),
    'Image 2: guest. Image 1: hero. Audio 1: hero\'s voice. hero (Image 1, Audio 1): "Look at Image 1 {here}."');
  assert.throws(() => resolveScenePrompt('{nobody.face} waits.', sceneLabels(args)), /placeholder_unresolved/);
});

test('a scene without a cast picture gives its opening as an object reference', () => {
  const projected = sceneArgsFromComposed({prompt:'A quiet harbor.', references:[], slots:[], script:[],
    shots:[{id:'opening', frames:48, imagePath:'/tmp/harbor.png'}]});
  assert.deepEqual(projected.references, [{id:'opening-ref1', role:'object', imagePath:'/tmp/harbor.png'}]);
  assert.match(projected.prompt, /^\{opening-ref1\.image\}: /);
  assert.throws(() => sceneArgsFromComposed({prompt:'Dark.', references:[], slots:[], script:[], shots:[{id:'s1', frames:24}]}), /genai_scene_subject/);
});

test('scene arguments keep LTX scene limits and the 8k+1 render grid', () => {
  assert.deepEqual([24, 25, 26, 169, 170].map(genaiSceneFrames), [25, 25, 33, 169, 177]);
  const refused = [
    {shots:[{id:'hero', frames:24}]},
    {cast:[{id:'a', images:[1,2,3].map(n => ({role:'p'+n, imagePath:'/x.png'}))}, {id:'b', images:[{role:'face', imagePath:'/x.png'}, {role:'back', imagePath:'/x.png'}]}]},
    {cast:['a','b','c'].map(id => ({id, images:[{role:'face', imagePath:'/x.png'}], voicePath:'/x.wav'}))},
    {cast:[{id:'hero', images:[{role:'image', imagePath:'/x.png'}]}]},
    {shots:[{id:'s1', frames:300}, {id:'s2', frames:62}]},
  ];
  for (const overrides of refused) assert.equal(genaiSceneSchema.safeParse({...sceneArgs(), ...overrides}).success, false, JSON.stringify(overrides));
  const body = genaiSceneBody(sceneArgs({seed:7, shots:[{id:'s1', frames:57, imagePath:'/tmp/open.png'}, {id:'s2', frames:56, imagePath:'/tmp/two.png', strength:0.5}]}),
    (file, kind) => kind + ':' + file);
  assert.deepEqual(body.input.shots, [{id:'s1', seconds:57/24, image:{uri:'image:/tmp/open.png'}}, {id:'s2', seconds:56/24, image:{uri:'image:/tmp/two.png', strength:0.5}}]);
  assert.deepEqual(body.parameters, {width:576, height:1024, fps:24, seed:7});
});

test('a compilation that moves labels, length or cuts is refused before approval and before submission', () => {
  const args = sceneArgs();
  const resolved = {num_frames:113, prompt:'Image 1 waves.', labels:{'hero.face':'Image 1'}, shots:[{id:'s1', start_frame:0}, {id:'s2', start_frame:57}]};
  assert.equal(checkSceneValidation(args, {resolved, warnings:[]}).numFrames, 113);
  assert.throws(() => checkSceneValidation(args, {resolved:{...resolved, prompt:'Image 2 waves.'}}), /genai_scene_labels/);
  assert.throws(() => checkSceneValidation(args, {resolved:{...resolved, num_frames:121}}), /genai_scene_frames/);
  assert.throws(() => checkSceneValidation(args, {resolved:{...resolved, shots:[{id:'s1', start_frame:0}, {id:'s2', start_frame:56}]}}), /genai_scene_cuts/);
});

test('a voice sample longer than scene mode takes is refused before anything is reserved', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'genai-voice-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const sample = seconds => { const file = path.join(dir, seconds + '.wav'); execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=duration=' + seconds, file]); return file; };
  const cast = voicePath => [{ id: 'hero', images: [{ role: 'face', imagePath: '/x.png' }], voicePath }];
  checkSceneVoices({ cast: cast(sample(9)) });
  assert.throws(() => checkSceneVoices({ cast: cast(sample(12)) }), /scene_voice_too_long: hero's voice sample runs 12\.0 s/);
  assert.throws(() => checkSceneVoices({ cast: cast(path.join(dir, 'missing.wav')) }), /scene_voice_unreadable/);
});

test('H3 validates its own frame grid and numbers all shot pictures separately from voices', () => {
  const cast=['a','b'].map(id=>({id,images:[{role:'face',imagePath:id+'.png'}],voicePath:id+'.wav'}));
  const shots=[{id:'s1',frames:78,imagePath:'wide.png'},{id:'s2',frames:90,imagePath:'reverse.png'}];
  const input=sceneArgs({model:'minimax-h3',cast,shots,prompt:'{s1.image} then {s2.image}. {b.face} with {b.voice}.'});
  const labels=sceneLabels(input),prompt='<Picture 3> then <Picture 4>. <Picture 2> with <Audio 2>.';
  assert.equal(resolveScenePrompt(input.prompt,labels),prompt);
  const draft={workflow:'draft_544',num_inference_steps:6,width:Number(input.resolution.split('x')[0]),height:Number(input.resolution.split('x')[1])};
  assert.equal(checkSceneValidation(input,{resolved:{...draft,labels,prompt,num_frames:175,shots:[{id:'s1',start_frame:0},{id:'s2',start_frame:78}]}}).numFrames,175);
  const sized = {...input,referenceImageShortEdge:1536};
  const wire = args => genaiSceneBody(args, file=>file);
  assert.deepEqual(wire(sized).input, wire(input).input);
  assert.deepEqual(wire(sized).parameters.model_options, {h3:{workflow:"draft_544"}});
  assert.deepEqual(wire(input).parameters.model_options,{h3:{workflow:"draft_544"}});
  assert.deepEqual(wire({...input,numInferenceSteps:24}).parameters.model_options,{h3:{workflow:"draft_544"}});
  const resolved={labels,prompt,num_frames:175,shots:[{id:'s1',start_frame:0},{id:'s2',start_frame:78}]};
  assert.throws(()=>checkSceneValidation(input,{resolved}),/genai_scene_draft/);
  assert.throws(()=>checkSceneValidation(input,{resolved:{...resolved,...draft,width:432}}),/genai_scene_draft/);
  assert.equal(genaiSceneSchema.safeParse({...sized,referenceImageShortEdge:2049}).success,false);
  assert.equal(genaiSceneSchema.safeParse({...input,shots:[{id:'s1',frames:346}]}).success,false);
  assert.equal(genaiSceneSchema.safeParse({...input,shots:[{id:'s1',frames:60}]}).success,false);
  const short=genaiSceneSchema.parse({...input,holdToMinDuration:true,shots:[{id:'s1',frames:78,imagePath:'wide.png'}]});
  assert.equal(short.shots[0].frames,78);
  assert.equal(wire(short).input.shots[0].seconds,124/24);
  const shortLabels=sceneLabels(short), shortPrompt='{s1.image}';
  assert.equal(checkSceneValidation({...short,prompt:shortPrompt},{resolved:{...draft,labels:shortLabels,prompt:resolveScenePrompt(shortPrompt,shortLabels),num_frames:124,shots:[{id:'s1',start_frame:0}]}}).numFrames,124);
  assert.equal(genaiSceneSchema.safeParse({...input,cast:[...cast,{...cast[0],id:'d'}]}).success,false);
});

test('an explicit H3 edit numbers its source, pictures, motion guides and voices on the actual request', () => {
  const args = sceneArgs({model:'minimax-h3',resolution:'544x960',shots:[{id:'duration',frames:141}],
    sourceVideoPath:'source.mp4',motionReferencePaths:['camera.mp4'],seed:42,
    cast:[{id:'blue',images:[{role:'face',imagePath:'blue.png'}],voicePath:'blue.wav'}],
    references:[{id:'arch',role:'background',imagePath:'arch.png'}],
    prompt:'Edit <Video 1>. Follow <Video 2> for timing. {blue.face} crosses {arch.image}. {blue.voice} guides the voice.'});
  const body = genaiSceneBody(args, file => 'file-' + file);
  assert.equal(body.mode,'video2video');
  assert.deepEqual(body.input.source_video,{url:'file-source.mp4'});
  assert.deepEqual(body.input.references.map(ref => [ref.type,ref.url]),
    [['image','file-blue.png'],['audio','file-blue.wav'],['image','file-arch.png'],['video','file-camera.mp4']]);
  assert.match(body.input.text,/<Picture 1> crosses <Picture 2>\. <Audio 1>/);
  assert.deepEqual(body.parameters,{width:544,height:960,fps:24,num_frames:141,num_inference_steps:16,seed:42});
  const resolved = {model:args.model,mode:body.mode,...body.parameters,source_video:'<Video 1>'};
  assert.deepEqual(checkSceneValidation(args,{resolved}),{mode:'video2video',sourceVideo:'<Video 1>',numFrames:141,warnings:[]});
  assert.throws(() => checkSceneValidation(args,{resolved:{...resolved,width:288}}),/genai_edit_validation/);
  assert.equal(genaiSceneSchema.safeParse({...args,motionReferencePaths:['source.mp4']}).success,false);
  assert.equal(genaiSceneSchema.safeParse({...args,model:'ltx-2.5-22b-distilled'}).success,false);
});

test('H3 extend mode enforces 102..323 17k delivered frames, 1 shot without image, and validates overlap=22', () => {
  assert.equal(H3_EXTEND_OVERLAP_FRAMES, 22);
  assert.deepEqual([101, 102, 103, 323, 324].map(n => genaiExtendFrames(n)), [102, 102, 119, 323, 340]);
  assert.equal(genaiExtendFrames(48, true), H3_EXTEND_FRAMES.min);
  const parentId = '0123456789abcdef0123456789abcdef';
  const base = {
    model: 'minimax-h3', resolution: '544x960', reserveUsd: 0,
    extendGenerationId: parentId,
    prompt: 'Continue seamlessly into {s2.image}. {hero.face} walks on with {hero.voice}.',
    cast: [{ id: 'hero', images: [{ role: 'face', imagePath: 'hero.png' }], voicePath: 'hero.wav' }],
    references: [{ id: 's2', role: 'object', imagePath: 's2.png' }],
    shots: [{ id: 'duration', frames: 102 }],
  };
  const parsed = genaiSceneSchema.parse(base);
  assert.equal(parsed.resolution, '544x960');
  assert.equal(parsed.numInferenceSteps, undefined);
  // Boundary & constraint rejections: >323 frames, <102 without hold, 2 shots, shot image, steps, mutual exclusion.
  assert.equal(genaiSceneSchema.safeParse({ ...base, shots: [{ id: 'duration', frames: 324 }] }).success, false);
  assert.equal(genaiSceneSchema.safeParse({ ...base, shots: [{ id: 'duration', frames: 80 }] }).success, false);
  assert.equal(genaiSceneSchema.safeParse({ ...base, holdToMinDuration: true, shots: [{ id: 'duration', frames: 80 }] }).success, true);
  assert.equal(genaiSceneSchema.safeParse({ ...base, shots: [{ id: 's1', frames: 102 }, { id: 's2', frames: 102 }] }).success, false);
  assert.equal(genaiSceneSchema.safeParse({ ...base, shots: [{ id: 'duration', frames: 102, imagePath: 'shot.png' }] }).success, false);
  assert.equal(genaiSceneSchema.safeParse({ ...base, numInferenceSteps: 6 }).success, false);
  assert.equal(genaiSceneSchema.safeParse({ ...base, extendReceiptPath: '/tmp/p.json' }).success, false);
  assert.equal(genaiSceneSchema.safeParse({ ...base, sourceVideoPath: 'src.mp4' }).success, false);

  const wire = genaiSceneBody(parsed, (file, kind) => `${kind}:${file}`, parentId);
  assert.equal(wire.mode, 'extend');
  assert.equal(wire.input.generation_id, parentId);
  assert.deepEqual(wire.input.shots, [{ id: 'duration', seconds: 102 / 24 }]);
  assert.deepEqual(wire.parameters, { fps: 24 });

  const labels = sceneLabels(parsed);
  const resolvedPrompt = resolveScenePrompt(parsed.prompt, labels);
  const validResolved = {
    workflow: 'extend_544', source_generation_id: parentId,
    num_frames: 124, overlap_frames: 22, delivered_frames: 102,
    width: 544, height: 960, prompt: resolvedPrompt, labels,
    shots: [{ id: 'duration', start_frame: 0 }],
  };
  const checked = checkSceneValidation(parsed, { resolved: validResolved, warnings: [] }, { generationId: parentId, width: 544, height: 960 });
  assert.equal(checked.mode, 'extend');
  assert.equal(checked.deliveredFrames, 102);
  assert.equal(checked.numFrames, 124);
  assert.equal(checked.overlapFrames, 22);
  assert.throws(() => checkSceneValidation(parsed, { resolved: { ...validResolved, overlap_frames: 16 } }), /genai_extend_overlap/);
  assert.throws(() => checkSceneValidation(parsed, { resolved: { ...validResolved, width: 960, height: 544 } }), /genai_extend_resolution/);
  assert.throws(() => checkSceneValidation(parsed, { resolved: { ...validResolved, num_frames: 136 } }), /genai_extend_frames/);
});
