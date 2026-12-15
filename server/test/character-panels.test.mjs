import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
const require = createRequire(import.meta.url);
const { inspectPanels } = require('../../skills/channel/references/character-panels.js');
// PPM is a real decodable image. The probe reads bytes, not extension or metadata.
function ppm(w, h, color = 80) { return Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), Buffer.alloc(w*h*3, color)]); }
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'sf-panels-'));
  const folder = join(root, 'assets/characters/hero');
  const board = join(root, 'episodes/one/storyboard');
  mkdirSync(folder, {recursive:true}); mkdirSync(join(board, 'images'), {recursive:true});
  writeFileSync(join(folder, 'identity.md'), '# Hero');
  const manifest = { schemaVersion:1, panels:{} };
  for (const slot of ['front','back','face']) {
    const bytes = ppm(slot === 'face' ? 100 : 80, slot === 'face' ? 100 : 120, slot === 'back' ? 90 : 80);
    writeFileSync(join(folder, slot+'.ppm'), bytes);
    manifest.panels[slot] = {file:slot+'.ppm',purpose:'character_reference',view:slot,framing:{status:'measured',sha256:createHash('sha256').update(bytes).digest('hex'),subjectBox:[.1,.08,.8,slot === 'face' ? .7 : .84]}};
  }
  const save=()=>writeFileSync(join(folder, 'panels.json'), JSON.stringify(manifest)); save();
  return {root,folder,board,manifest,save,clean:()=>rmSync(root,{recursive:true,force:true})};
}
test('wrong-purpose, missing, malformed, traversal and symlink references cannot become shared slots',()=>{
  const f=fixture();try {
    f.manifest.panels.front.purpose='episode_scene';f.save();
    assert.equal(inspectPanels(f.folder).slots.front,undefined);
    f.manifest.panels.front.purpose='character_reference';
    writeFileSync(join(f.root,'outside.ppm'),ppm(80,120));
    for(const file of ['../../../outside.ppm','/absolute.ppm']) {
      f.manifest.panels.front.file=file;f.save();assert.equal(inspectPanels(f.folder).slots.front,undefined);
    }
    symlinkSync(join(f.root,'outside.ppm'),join(f.folder,'link.ppm'));
    f.manifest.panels.front.file='link.ppm';f.save();assert.equal(inspectPanels(f.folder).slots.front,undefined);
    writeFileSync(join(f.folder,'panels.json'),'{bad');
    assert.equal(inspectPanels(f.folder,{front:'front.ppm'}).slots.front,undefined);
    rmSync(join(f.folder,'panels.json'));
    const legacy=inspectPanels(f.folder,{front:'front.ppm'});
    assert.equal(legacy.slots.front,'front.ppm');
    assert.ok(legacy.findings.some(x=>x.domain==='image-purpose'));
    assert.ok(legacy.findings.some(x=>x.domain==='image-slot'));
  }finally{f.clean();}
});

test('canonical panel selection keeps ownership and rejects wrong-purpose or missing faces',()=>{
 const f=fixture();try {
  const {canonicalReferences,sheetPanels}=require('../../skills/channel/references/character-panels.js');
  assert.deepEqual(canonicalReferences(f.board,'s0001',['hero'],'both').map(r=>r.id),['s0001-hero-face','s0001-hero-front','s0001-hero-back']);
  writeFileSync(join(f.board,'cast.json'),JSON.stringify({characters:[{id:'hero',source:'../../../missing/assets/characters/hero/identity.md'}]}));
  assert.throws(()=>sheetPanels(f.board,['hero']),/character_sheet_missing/);
  rmSync(join(f.board,'cast.json'));
  writeFileSync(join(f.board,'cast.json'),JSON.stringify({characters:[{id:'other',source:'../../../assets/characters/hero/identity.md'}]}));
  assert.throws(()=>sheetPanels(f.board,['other']),/cast_source_missing/);
  rmSync(join(f.board,'cast.json'));
  f.manifest.panels.face.purpose='episode_scene';f.save();
  assert.throws(()=>canonicalReferences(f.board,'s0001',['hero'],'both'),/character_panel_missing: hero.*face/);
 }finally{f.clean();}
});

test('unified MSR references require explicit selection and current canonical source hashes',()=>{
 const f=fixture();try {
  const {canonicalReferences,sheetPanels,boardPanelFindings}=require('../../skills/channel/references/character-panels.js');
  const refs=()=>canonicalReferences(f.board,'s0001',['hero'],'both',{combined:true});
  assert.throws(refs,/character_msr_reference_missing/);
  const digest=file=>createHash('sha256').update(readFileSync(join(f.folder,file))).digest('hex');
  writeFileSync(join(f.folder,'msr.ppm'),ppm(100,120));
  f.manifest.panels.msr={file:'msr.ppm',purpose:'character_reference',view:'msr',sha256:digest('msr.ppm'),sourceHashes:{face:digest('face.ppm'),front:digest('front.ppm')}};f.save();
  assert.equal(refs().length,1);
  assert.equal(canonicalReferences(f.board,'s0001',['hero'],'image').length,3);
  assert.equal(boardPanelFindings({SB_DOC:{characters:[{id:'hero',panels:sheetPanels(f.board,['hero']).get('hero')}]}},f.board,f.root).some(x=>x.slot==='msr'),false);
  mkdirSync(join(f.folder,'heads'));
  writeFileSync(join(f.folder,'heads/face.ppm'),readFileSync(join(f.folder,'face.ppm')));
  f.manifest.panels.face.file='heads/face.ppm';f.save();
  assert.equal(refs().length,1);
  writeFileSync(join(f.folder,'heads/face.ppm'),ppm(100,100,99));
  assert.throws(refs,/character_msr_reference_stale/);
  f.manifest.panels.msr.file='../identity.md';f.save();
  assert.throws(refs,/character_msr_reference_missing/);
 }finally{f.clean();}
});

test('an object opening does not hide a later wide or close portrait', t => {
  const f=fixture();
  t.after(f.clean);
  const {projectShotSheets}=require('../../skills/_shared/scene-cast.js');
  const {layoutKey}=require('../../skills/storyboard/references/screen-layout.js');
  const head={inFrame:true,xy:[.73,.5],depth:4,turn:0,blockedBy:null};
  const preview={frames:48,renderKey:'run',contact:{samples:[
    {frame:1,subjects:{}},{frame:48,subjects:{hero:head}}]}};
  const card={id:'s1',scene:1,shot:{size:'insert',location:{staging:{},blocking:{actors:[{id:'hero'}]}}},
    visual:{character:['hero'],camera:{view:{subjectId:'desk',subjectType:'object',mode:'front'}},
      guideFrames:[{cameraAnchor:'start',visibleSubjects:['desk']},
        {cameraAnchor:'end',visibleSubjects:['hero','desk'],framing:{size:'ws',subjectId:'hero'}}],
      stagingPreview:preview}};
  const purpose=()=>{
    preview.layoutKey=layoutKey(card,preview);
    const copy=structuredClone(card);
    projectShotSheets([copy],{no:1},{SCENES:[card]},f.board,
      {engine:'astra-genai',model:'minimax-h3',operation:'reference'},true,false);
    return copy.visual.references.find(ref=>ref.id.endsWith('-face')).purpose;
  };
  assert.doesNotMatch(purpose(),/outside the crop/);
  const landing=card.visual.guideFrames[1];
  for(const size of ['mcu','cu','choker','ecu']) {
    landing.framing.size=size;
    for(const part of ['face','eyes','mouth']){
      landing.visibleRegions=[{actor:'hero',part}];
      assert.doesNotMatch(purpose(),/outside the crop/);
    }
  }
  head.blockedBy='wall';
  assert.match(purpose(),/outside the crop/);
  head.blockedBy=null;
  card.visual.characterInputs=[{character:'hero',visibility:'body_only'}];
  assert.match(purpose(),/outside the crop/);
});

test('the sheet contains the registered face, front and back pixels and expires on source or cache changes', t => {
  const f=fixture();
  t.after(f.clean);
  const {canonicalReferences,dimensions}=require('../../skills/channel/references/character-panels.js');
  const {execFileSync}=require('node:child_process');
  const refs=(shot={})=>canonicalReferences(f.board,'s1',['hero'],'video',{shot});
  writeFileSync(join(f.folder,'face.ppm'),ppm(100,100,40));
  const sheet=join(f.board,refs()[1].path);
  assert.deepEqual(dimensions(sheet),{width:2048,height:1024});
  const pixels=execFileSync('ffmpeg',['-v','error','-i',sheet,'-vf','crop=2048:1:0:512','-pix_fmt','rgb24','-f','rawvideo','-']);
  assert.deepEqual([384,1088,1728].map(x=>pixels[x*3]),[40,80,90]);
  const original=readFileSync(sheet);
  writeFileSync(sheet,'corrupt');
  assert.deepEqual(readFileSync(join(f.board,refs()[1].path)),original);
  writeFileSync(join(f.folder,'back.ppm'),ppm(80,120,91));
  assert.notEqual(join(f.board,refs()[1].path),sheet);
  assert.deepEqual(refs({shot:{size:'ecu'}}).map(ref=>ref.id),['s1-hero-face']);
  assert.deepEqual(refs({shot:{cameraWork:{technique:'camera.arc'}}}).map(ref=>ref.id),['s1-hero-face','s1-hero-sheet']);
  assert.equal(refs({shot:{size:'back',techniques:[{id:'camera.arc'}]}})[1].id,'s1-hero-sheet');
  assert.equal(refs({shot:{size:'ms',techniques:[{id:'camera.rear'}]}})[1].id,'s1-hero-back');
  assert.deepEqual(refs({visual:{camera:{view:{mode:'rear'}}}}).map(ref=>ref.id),['s1-hero-face','s1-hero-back']);
  const rear={camera:{view:{mode:'rear'}}};
  assert.equal(refs({visual:{...rear,action:'She pivots at the door.'}})[1].id,'s1-hero-sheet');
  assert.equal(refs({visual:rear,shot:{videoDesign:{after:'Her face is visible.'}}})[1].id,'s1-hero-sheet');
  const mixed={...rear,character:['hero','guest']};
  const turn = (visible, visual=mixed) => refs({visual,shot:{videoDesign:{action:'Play the described actions in order.',after:'The hero faces the wall again.'}},
    moments:['The hero faces the wall.',visible,'The hero faces the wall again.'].map(visible => ({visible}))});
  const middle = 'The hero turns around and faces the camera.';
  assert.equal(turn(middle)[1].id,'s1-hero-sheet');
  assert.doesNotMatch(turn(middle)[0].purpose,/outside the crop/);
  assert.equal(turn('The guest turns around and faces the camera.')[1].id,'s1-hero-back');
  assert.equal(turn('The hero turns on the lamp.')[1].id,'s1-hero-back');
  for (const visibility of ['body_only','hands_only'])
    assert.match(turn(middle,{...mixed,characterInputs:[{character:'hero',visibility}]})[0].purpose,/outside the crop/);
  for (const action of ['The guest turns around. The hero remains facing away.',
    'The hero keeps his back to the camera while the guest pivots on her heel.',
    'The guest greets the hero, then turns to face the camera.'])
    assert.equal(refs({visual:{...mixed,action}})[1].id,'s1-hero-back',action);
  for (const action of ['The guest stays still while the hero turns around.',
    'The hero and the guest turn around together.', 'The hero stops, then pivots on his heel.'])
    assert.equal(refs({visual:{...mixed,action}})[1].id,'s1-hero-sheet',action);
  for (const shot of [{shot:{size:'insert'}},{visual:{camera:{view:{subjectType:'object'}}}},
      {visual:{characterInputs:[{character:'hero',visibility:'hands_only'}]}}]) assert.deepEqual(refs(shot).map(ref=>ref.id),['s1-hero-face']);
  f.manifest.panels.front.purpose='episode_scene';
  f.save();
  assert.throws(()=>refs(),/character_panel_missing/);
});
