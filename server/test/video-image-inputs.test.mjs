import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { prepareVideoImages } from '../dist/video-image-inputs.js';
import { parseVideoArgs } from '../dist/video-registry.js';
import { png } from './workflow-fixture.mjs';
function fixture(t) {
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'image-inputs-')));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.mkdirSync(path.join(root,'storyboard'));
 for(const name of ['start','end','hero','room','mid'])fs.writeFileSync(path.join(root,'storyboard',name+'.png'),png);
 return root;
}
const ref=(id='hero',use='video',role='character')=>({id,path:id+'.png',role,use,purpose:'Preserve '+id+' appearance'});
const shot=(mode='first_last',references=[])=>({visual:{frames:{mode,...(mode==='reference'?{}:{start:'start.png'}),...(mode==='first_last'?{end:'end.png'}:{})},references}});
test('frame mappings use board-relative files, decoded metadata and explicit use:image references',t=>{
 const root=fixture(t),s=shot('first_last',[ref('hero','image')]);
 for(const [tool,start,end] of [['seedance_img2video','sourceImagePath','lastImagePath'],['astra_img2video','firstFramePath','lastFramePath'],['astra_genai_audio2video','imagePath','lastFramePath'],['astra_genai_desktop_img2video','imagePath','lastFramePath'],['mlx_video_generate','firstFrameImagePath','lastFrameImagePath']]) {
  const p=prepareVideoImages(tool,{prompt:'Move'},s,root);
  assert.equal(p.args[start],path.join(root,'storyboard/start.png'));assert.equal(p.args[end],path.join(root,'storyboard/end.png'));
  assert.equal(p.imageBindings.length,3);assert.equal(p.imageBindings[2].submitted,false);
  assert.equal(p.imageBindings[0].width,1);assert.match(p.imageBindings[0].sha256,/^[a-f0-9]{64}$/);
 }
 const genai=prepareVideoImages('astra_genai_img2video',{prompt:'Move',model:'ltx-2.5-22b-dev',resolution:'1280x720',duration:5,reserveUsd:0},s,root);
 assert.match(genai.args.imageUri,/^data:image\/png;base64,/);assert.match(genai.args.lastFrameUri,/^data:image\/png;base64,/);
 assert.doesNotThrow(()=>parseVideoArgs('astra_genai_img2video',genai.args));
 const desktop=prepareVideoImages('astra_genai_desktop_img2video',{prompt:'Move',model:'ltx-2.5-fast',resolution:'720p',duration:3,reserveUsd:0},s,root);
 assert.doesNotThrow(()=>parseVideoArgs('astra_genai_desktop_img2video',desktop.args));
 const audio=prepareVideoImages('astra_genai_desktop_audio2video',{},shot('first'),root);
 assert.equal(audio.args.imagePath,path.join(root,'storyboard/start.png'));
 assert.throws(()=>prepareVideoImages('astra_genai_desktop_audio2video',{},s,root),/cannot carry/);
});
test('reference-only inputs keep order and roles; installed adapters enforce their actual limits',t=>{
 const root=fixture(t),s=shot('reference',[ref(),ref('room','both','background')]);
 const p=prepareVideoImages('seedance_reference',{prompt:'Walk',model:'dreamina-seedance-2-0-260128'},s,root);
 assert.deepEqual(p.args.referenceImagePaths,['hero','room'].map(n=>path.join(root,'storyboard',n+'.png')));
 assert.match(p.args.prompt,/Image 2 \(room, background\)/);assert.equal(p.args.lastImagePath,undefined);
 assert.doesNotThrow(()=>parseVideoArgs('seedance_reference',p.args));
 // MSR's background slot carries the start image; the plain background only conditioned that image.
 s.visual.frames.start='start.png';
 s.visual.video={openingPositions:[{character:'hero',images:[1],position:'standing left at the rail'}]};
 const msr=prepareVideoImages('astra_genai_msr',{prompt:'Walk',width:768,height:1280,duration:5,reserveUsd:0},s,root);
 msr.args.references[0].audioUri='https://example.com/voice.wav';
 assert.deepEqual(msr.args.references.map(r=>[path.basename(r.imagePath),!!r.background]),[['hero.png',false],['start.png',true]]);
 assert.doesNotThrow(()=>parseVideoArgs('astra_genai_msr',msr.args));
 s.visual.references=Array.from({length:10},(_,i)=>({...ref(),id:'hero'+i}));
 const tooMany=prepareVideoImages('seedance_reference',{prompt:'Walk',model:'dreamina-seedance-2-0-260128'},s,root);
 assert.throws(()=>parseVideoArgs('seedance_reference',tooMany.args),/at most 9/);
});
test('GenAI I2V preserves first/end frames alongside independent subject and background references',t=>{
 const root=fixture(t),s=shot('first_last',[ref('room','both','background'),ref('hero','video')]);
 s.visual.video={openingPositions:[{character:'hero',images:[1],position:'at the desk on the left'}]};
 const p=prepareVideoImages('astra_genai_img2video',{prompt:'Walk',model:'ltx-2.5-22b-distilled',resolution:'1280x704',duration:5,reserveUsd:0,generateAudio:false},s,root);
 assert.match(p.args.imageUri,/^data:image\/png;base64,/);assert.match(p.args.lastFrameUri,/^data:image\/png;base64,/);
 assert.deepEqual(p.args.references.map(r=>[path.basename(r.imagePath),!!r.background]),[['hero.png',false],['room.png',true]]);
 assert.equal(p.imageBindings.filter(b=>b.submitted).length,4);
 assert.match(p.args.prompt,/Image 1: character, Preserve hero appearance/);
 assert.match(p.args.prompt,/Image 2: background, Preserve room appearance/);
 assert.doesNotThrow(()=>parseVideoArgs('astra_genai_img2video',p.args));
 assert.throws(()=>parseVideoArgs('astra_genai_img2video',{...p.args,model:'ltx-2.5-22b-dev'}),/distilled/);
 // A declared cast cannot promote a source-image-only character into video references.
 fs.writeFileSync(path.join(root,'storyboard/cast.json'),JSON.stringify({characters:[{id:'hero',source:'../assets/characters/hero/identity.md'}]}));
 s.visual.character=['hero'];s.visual.video.openingPositions[0].images=[];s.visual.references=[ref('hero','image'),ref('room','video','prop')];
 const prop=prepareVideoImages('astra_genai_img2video',{prompt:'Walk',model:'ltx-2.5-22b-distilled',resolution:'1280x704',duration:5,reserveUsd:0},s,root);
 assert.deepEqual(prop.args.references.map(r=>path.basename(r.imagePath)),['room.png']);
 assert.equal(prop.imageBindings.find(b=>b.id==='hero').submitted,false);
});
test('MSR preserves explicit image references on a legacy board without a declared cast',t=>{
 const root=fixture(t),s=shot('reference',[ref()]);
 s.visual.character=['hero'];s.visual.frames.start='start.png';
 s.visual.video={openingPositions:[{character:'hero',images:[1],position:'seated in the foreground'}]};
 const p=prepareVideoImages('astra_genai_msr',{prompt:'Walk'},s,root);
 assert.deepEqual(p.args.references.map(r=>path.basename(r.imagePath)),['hero.png','start.png']);
 assert.match(p.args.prompt,/Image 1: character, Preserve hero appearance/);
});
test('MSR names the character-sheet panels of one character as one subject',t=>{
 const root=fixture(t),sheet=path.join(root,'assets/characters/kardum');fs.mkdirSync(sheet,{recursive:true});
 for(const name of ['face','body','back'])fs.writeFileSync(path.join(sheet,name+'.png'),png);
 fs.writeFileSync(path.join(sheet,'panels.json'),JSON.stringify({panels:{front:{file:'body.png'},back:{file:'back.png'},face:{file:'face.png'}}}));
 const panel=(id,file)=>({id,path:'../assets/characters/kardum/'+file,role:'character',use:'video',purpose:'Kardum '+id});
 const s=shot('reference',[panel('face','face.png'),ref(),panel('front','body.png'),panel('back','back.png'),ref('room','video','background')]);
 s.visual.frames.start='start.png';
 s.visual.video={openingPositions:[{character:'kardum',images:[1,3,4],position:'behind the counter'},{character:'hero',images:[2],position:'in the doorway'}]};
 const msr=prepareVideoImages('astra_genai_msr',{prompt:'Walk',width:768,height:1280,duration:5,reserveUsd:0},s,root);
 assert.match(msr.args.prompt,/^Image 1: character, Kardum face\nImage 2: character, Preserve hero appearance\n/);
 assert.match(msr.args.prompt,/\nImage 5: the opening picture, the characters, place and props as the shot begins\nImage 1 \(face\), Image 3 \(headless front body\), Image 4 \(headless back body\) show one character, kardum.*\n\nWalk$/);
 assert.doesNotMatch(prepareVideoImages('seedance_reference',{prompt:'Walk',model:'dreamina-seedance-2-0-260128'},s,root).args.prompt,/show one character/);
 s.visual.references.splice(2,0,{...ref('mid','video','character'),id:'ally'},{...ref('end','video','character'),id:'rival'});
 assert.throws(()=>prepareVideoImages('astra_genai_msr',{prompt:'Walk',width:768,height:1280,duration:5,reserveUsd:0},s,root),/msr_subject_limit/);
});
test('missing, corrupt, conflicting, extra and unsupported image constraints fail without dispatch',t=>{
 const root=fixture(t);
 assert.throws(()=>prepareVideoImages('seedance_reference',{prompt:'x'},shot('first_last',[ref()]),root),/cannot combine/);
 assert.throws(()=>prepareVideoImages('astra_audio2video',{},shot(),root),/cannot carry/);
 assert.throws(()=>prepareVideoImages('seedance_img2video',{},shot('reference',[ref()]),root),/needs a reference adapter/);
 assert.throws(()=>prepareVideoImages('seedance_text2video',{},shot('first'),root),/cannot carry/);
 assert.throws(()=>prepareVideoImages('seedance_img2video',{sourceImagePath:'storyboard/hero.png'},shot(),root),/mismatch/);
 assert.throws(()=>prepareVideoImages('seedance_img2video',{lastImagePath:'storyboard/end.png'},shot('first'),root),/unplanned/);
 const missing=shot('reference',[{...ref(),path:'absent.png'}]);assert.throws(()=>prepareVideoImages('seedance_reference',{},missing,root),/ENOENT/);
 fs.writeFileSync(path.join(root,'storyboard/hero.png'),'corrupt');assert.throws(()=>prepareVideoImages('seedance_reference',{},shot('reference',[ref()]),root),/image_invalid/);
});
test('timed intermediate frames bind exact indices; duplicates and unsupported adapters are refused',t=>{
 const root=fixture(t),s=shot();s.visual.frames.keyframes=[{image:'mid.png',atSeconds:1,state:'Contact established',strength:.8}];
 const p=prepareVideoImages('astra_keyframe_video',{prompt:'Move',numFrames:121,frameRate:24},s,root);
 assert.deepEqual(p.args.images.map(i=>i.frameIdx),[0,24,120]);assert.doesNotThrow(()=>parseVideoArgs('astra_keyframe_video',p.args));
 assert.throws(()=>prepareVideoImages('astra_img2video',{},s,root),/intermediate/);
 s.visual.frames.keyframes[0].atSeconds=5;assert.throws(()=>prepareVideoImages('astra_keyframe_video',{numFrames:121},s,root),/inside/);
});

test('ASTRA ending frame uses the adapter duration conversion rather than a second rounding rule',t=>{
 const root=fixture(t),s=shot();s.visual.frames.keyframes=[{image:'mid.png',atSeconds:1,state:'Contact'}];
 const p=prepareVideoImages('astra_keyframe_video',{prompt:'Move',duration:4.2,frameRate:24},s,root);
 assert.deepEqual(p.args.images.map(i=>i.frameIdx),[0,24,96]);
 assert.equal(parseVideoArgs('astra_keyframe_video',p.args).numFrames,97);
});

test('declared MSR principals rebuild canonical faces and bodies despite stale transport references',t=>{
 const root=fixture(t),board=path.join(root,'storyboard'),chars=['hero','ally'];
 for(const id of chars){
  const folder=path.join(root,'assets/characters',id);fs.mkdirSync(folder,{recursive:true});
  const panels={};for(const view of ['face','front','back']){fs.writeFileSync(path.join(folder,view+'.png'),png);panels[view]={file:view+'.png',purpose:'character_reference',view};}
  if (id === 'hero') panels.front.wardrobe = 'fitting';
  fs.writeFileSync(path.join(folder,'panels.json'),JSON.stringify({schemaVersion:1,panels}));
 }
 fs.writeFileSync(path.join(board,'cast.json'),JSON.stringify({characters:chars.map(id=>({id,source:'../assets/characters/'+id+'/identity.md'}))}));
 const s={...shot('reference',[ref('hero','image'),ref('mid','both')]),id:'s0001'};
 s.visual.character=chars;s.visual.frames.start='start.png';
 const positions=[{character:'hero',images:[1,3],position:'standing left at the witness rail'},{character:'ally',images:[2,4],position:'sitting on the far right'}];
 assert.throws(()=>prepareVideoImages('astra_genai_msr',{prompt:'Exchange'},s,root),/openingPositions required/);
 s.visual.video={openingPositions:positions.map((p,i)=>({...p,images:positions[1-i].images}))};
 assert.throws(()=>prepareVideoImages('astra_genai_msr',{prompt:'Exchange'},s,root),/owns this panel/);
 s.visual.video={referenceLayout:'panels',openingPositions:positions};
 s.visual.bystanders=['clerk'];
 assert.throws(()=>prepareVideoImages('astra_genai_msr',{prompt:'Exchange'},s,root),/missing opening position for clerk/);
 positions.push({character:'clerk',images:[],position:'behind the judge'});
 s.visual.video.openingImageSha256='outdated';
 assert.throws(()=>prepareVideoImages('astra_genai_msr',{prompt:'Exchange'},s,root),/openingPositions stale/);
 delete s.visual.video.openingImageSha256;
 const p=prepareVideoImages('astra_genai_msr',{prompt:'Exchange'},s,root);
 assert.deepEqual(p.args.references.map(r=>path.relative(root,r.imagePath)),[
  'assets/characters/hero/face.png','assets/characters/ally/face.png',
  'assets/characters/hero/front.png','assets/characters/ally/front.png','storyboard/start.png']);
 assert.match(p.args.prompt,/Images 1\(face\), 3\(headless front body\): ONE hero/);
 assert.match(p.args.prompt,/ONE hero; head\/hair only from face; physique from body, wardrobe from the scene/);
 assert.match(p.args.prompt,/ONE ally; head\/hair only from face; physique\/clothes only from body/);
 assert.equal(p.imageBindings.filter(r=>r.submitted).length,5);
 assert.throws(()=>prepareVideoImages('astra_genai_msr',{prompt:'Exchange',references:[{imagePath:path.join(board,'mid.png')}]},s,root),/image_plan_mismatch/);
 s.visual.video={openingPositions:positions};
 const sheets=prepareVideoImages('astra_genai_msr',{prompt:'Exchange'},s,root);
 assert.deepEqual(sheets.args.references.map(r=>path.relative(root,r.imagePath).replace(/sheet-[0-9a-f]{64}/,'sheet')),
   ['assets/characters/hero/face.png','assets/characters/ally/face.png','assets/characters/hero/sheet.png','assets/characters/ally/sheet.png','storyboard/start.png']);
 assert.match(sheets.args.prompt,/hero is ONE person.*full front.*full back.*scene wardrobe/);
 const hash=createHash('sha256').update(png).digest('hex');
 for(const id of chars){
  const folder=path.join(root,'assets/characters',id),file=path.join(folder,'panels.json'),doc=JSON.parse(fs.readFileSync(file));
  fs.writeFileSync(path.join(folder,'msr.png'),png);
  doc.panels.msr={file:'msr.png',purpose:'character_reference',view:'msr',sha256:hash,sourceHashes:{face:hash,front:hash}};fs.writeFileSync(file,JSON.stringify(doc));
 }
 s.visual.video={referenceLayout:'combined',openingPositions:positions.map(p=>({...p,images:p.images.slice(0,1)}))};
 const unified=prepareVideoImages('astra_genai_msr',{prompt:'Exchange'},s,root);
 assert.deepEqual(unified.args.references.map(r=>path.basename(r.imagePath)),['msr.png','msr.png','start.png']);
 assert.equal(unified.imageBindings.filter(r=>r.submitted).length,3);
 assert.match(unified.args.prompt,/hero: ONE person, exact face, hair and physique. Match the scene wardrobe/);
 assert.match(unified.args.prompt,/Image 3: opening composition/);
 fs.unlinkSync(path.join(root,'assets/characters/ally/face.png'));
 assert.throws(()=>prepareVideoImages('astra_genai_msr',{prompt:'Exchange'},s,root),/character_panel_missing: ally.*face/);
});

test('reference preserve and avoid rules reach the mapped image slot and remain visible in bindings',t=>{
 const root=fixture(t),s=shot('reference',[{...ref(),preserve:['the blue coat'],avoid:['the seated pose']}]);
 const p=prepareVideoImages('seedance_reference',{prompt:'Walk',model:'dreamina-seedance-2-0-260128'},s,root);
 assert.match(p.args.prompt,/Image 1.*Preserve: the blue coat.*Do not take from this reference: the seated pose/);
 assert.deepEqual(p.imageBindings[0].preserve,['the blue coat']);
 assert.deepEqual(p.imageBindings[0].avoid,['the seated pose']);
 s.visual.references[0].avoid='bad';
 assert.throws(()=>prepareVideoImages('seedance_reference',{prompt:'Walk'},s,root),/image_plan_invalid/);
});

test('distilled I2V can reference every member of a trio or quartet with both temporal endpoints', t => {
  const episode = fixture(t);
  const people = ['seorin', 'mai-an', 'tu-vi', 'guest'];
  const board = path.join(episode, 'storyboard');
  for (const id of people) fs.writeFileSync(path.join(board, id + '.png'), png);
  for (const cast of [people.slice(0, 3), people]) {
    const s = shot('first_last', [ref('room', 'video', 'background'), ...cast.map(id => ref(id))]);
    s.visual.character = cast;
    s.visual.video = { openingPositions: cast.map((character, i) => ({ character, images: [i + 1], position: 'by the entrance' })) };
    const result = prepareVideoImages('astra_genai_img2video', {
      model: 'ltx-2.5-22b-distilled', prompt: 'The dancers enter.', numFrames: 121, resolution: '1280x720', reserveUsd: 0,
    }, s, episode);
    const parsed = parseVideoArgs('astra_genai_img2video', result.args);
    assert.deepEqual(parsed.references.map(r => path.basename(r.imagePath)), [...cast, 'room'].map(id => id + '.png'));
    assert.equal(parsed.references.at(-1).background, true);
    assert.ok(parsed.imageUri && parsed.lastFrameUri);
  }
});

test('A2V binds the authored timeline and the held ending alongside the original music', t => {
  const episode = fixture(t);
  const s = shot();
  s.duration = 5;
  s.visual.frames.storyboardKeyframes = [
    { file: 'start.png', startSeconds: 0 }, { file: 'mid.png', startSeconds: 1.75 },
    { file: 'end.png', startSeconds: 4 },
  ];
  const result = prepareVideoImages('astra_genai_audio2video', { model: 'ltx-2.5-22b-dev', audioUri: 'https://example.com/music.wav',
    prompt: 'Three dancers enter.', resolution: '1280x720', reserveUsd: 0, fps: 24 }, s, episode);
  assert.deepEqual(parseVideoArgs('astra_genai_audio2video', result.args).keyframes.map(p => p.frameIdx), [42, 96]);
  assert.deepEqual(result.imageBindings.map(b => [b.role, b.submitted]), [['start', true], ['end', true], ['keyframe', true], ['keyframe', true]]);
});

test('scene plans offset each shot timeline and preserve the cut between shots', t => {
  const root = fixture(t), first = shot(), second = shot(), scene = shot();
  first.duration = 2;
  second.duration = 3;
  scene.duration = 5;
  first.visual.frames.keyframes = [{ image: 'mid.png', atSeconds: 0.5, state: 'First entrance' }];
  second.visual.frames.keyframes = [{ image: 'mid.png', atSeconds: 1, state: 'Second entrance' }];
  const result = prepareVideoImages('astra_genai_audio2video', { fps: 24 }, scene, root, [first, second]);
  assert.deepEqual(result.args.keyframes.map(pin => pin.frameIdx), [12, 47, 48, 72]);
});

test('Veo asset references can show multiple views of one subject and never send a storyboard opening', t => {
  const root = fixture(t);
  const panel = (name, view) => {
    const folder = path.join(root, 'assets/characters', name);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, view + '.png'), png);
    return { ...ref(name + '-' + view), path: '../assets/characters/' + name + '/' + view + '.png' };
  };
  const s = shot('reference', [panel('hero', 'face'), panel('hero', 'front')]);
  s.visual.frames.start = 'start.png';
  const result = prepareVideoImages('veo_reference', { prompt: 'A person turns.' }, s, root);
  assert.equal(result.args.referenceImagePaths.length, 2);
  assert.ok(result.args.referenceImagePaths.every(file => file.includes('/characters/hero/')));
  s.visual.references.push(panel('ally', 'face'));
  assert.throws(() => prepareVideoImages('veo_reference', { prompt: 'A person turns.' }, s, root), /same subject/);
});
