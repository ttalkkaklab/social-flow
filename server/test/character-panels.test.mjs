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

test('a video call gets one sheet per person with every registered view, and it expires on source or cache changes', t => {
  const f=fixture();
  t.after(f.clean);
  const {canonicalReferences,dimensions}=require('../../skills/channel/references/character-panels.js');
  const {execFileSync}=require('node:child_process');
  const refs=(shot={})=>canonicalReferences(f.board,'s1',['hero'],'video',{shot});
  writeFileSync(join(f.folder,'face.ppm'),ppm(100,100,40));
  const sheet=join(f.board,refs()[0].path);
  assert.deepEqual(dimensions(sheet),{width:2048,height:1024});
  const pixels=execFileSync('ffmpeg',['-v','error','-i',sheet,'-vf','crop=2048:1:0:512','-pix_fmt','rgb24','-f','rawvideo','-']);
  assert.deepEqual([384,1088,1728].map(x=>pixels[x*3]),[40,80,90]);
  const original=readFileSync(sheet);
  writeFileSync(sheet,'corrupt');
  assert.deepEqual(readFileSync(join(f.board,refs()[0].path)),original);
  writeFileSync(join(f.folder,'back.ppm'),ppm(80,120,91));
  assert.notEqual(join(f.board,refs()[0].path),sheet);
  const rear={camera:{view:{mode:'rear'}}};
  for (const shot of [{},{shot:{size:'ecu'}},{shot:{cameraWork:{technique:'camera.arc'}}},{visual:rear},{shot:{size:'insert'}}])
    assert.deepEqual(refs(shot).map(ref=>ref.id),['s1-hero-sheet']);
  const mixed={...rear,character:['hero','guest']};
  const hidden = shot => /outside the crop/.test(refs(shot)[0].purpose);
  const turn = (visible, visual=mixed) => ({visual,shot:{videoDesign:{action:'Play the described actions in order.',after:'The hero faces the wall again.'}},
    moments:['The hero faces the wall.',visible,'The hero faces the wall again.'].map(visible => ({visible}))});
  const middle = 'The hero turns around and faces the camera.';
  for (const shot of [turn(middle),{shot:{size:'back',techniques:[{id:'camera.arc'}]}},{visual:{...rear,action:'She pivots at the door.'}},
      {visual:rear,shot:{videoDesign:{after:'Her face is visible.'}}}]) assert.equal(hidden(shot),false);
  for (const visibility of ['body_only','hands_only'])
    assert.equal(hidden(turn(middle,{...mixed,characterInputs:[{character:'hero',visibility}]})),true);
  for (const shot of [{visual:rear},{shot:{size:'ms',techniques:[{id:'camera.rear'}]}},turn('The guest turns around and faces the camera.'),
      turn('The hero turns on the lamp.'),{shot:{size:'insert'}},{visual:{camera:{view:{subjectType:'object'}}}}]) assert.equal(hidden(shot),true);
  for (const action of ['The guest turns around. The hero remains facing away.',
    'The hero keeps his back to the camera while the guest pivots on her heel.',
    'The guest greets the hero, then turns to face the camera.'])
    assert.equal(hidden({visual:{...mixed,action}}),true,action);
  for (const action of ['The guest stays still while the hero turns around.',
    'The hero and the guest turn around together.', 'The hero stops, then pivots on his heel.'])
    assert.equal(hidden({visual:{...mixed,action}}),false,action);
  // A side panel joins the sheet inside the 2.5:1 limit of the hosted models. Stills keep their own panels.
  writeFileSync(join(f.folder,'side.ppm'),ppm(80,120,60));
  f.manifest.panels.side={file:'side.ppm',purpose:'character_reference',view:'side'};
  f.save();
  const four=refs()[0];
  const size=dimensions(join(f.board,four.path));
  assert.deepEqual(size,{width:2848,height:1152});
  assert.ok(size.width/size.height<2.5);
  const row=execFileSync('ffmpeg',['-v','error','-i',join(f.board,four.path),'-vf','crop=2848:1:0:576','-pix_fmt','rgb24','-f','rawvideo','-']);
  assert.deepEqual([512,1328,1936,2544].map(x=>row[x*3]),[40,80,60,91]);
  assert.match(four.purpose,/full front, full side, full back/);
  assert.deepEqual(canonicalReferences(f.board,'s1',['hero'],'image').map(ref=>ref.id),['s1-hero-face','s1-hero-front','s1-hero-back']);
  assert.equal(inspectPanels(f.folder).slots.side,'side.ppm');
  // Without a body panel the registered face goes alone.
  delete f.manifest.panels.side;
  const front=f.manifest.panels.front;
  delete f.manifest.panels.front;
  f.save();
  assert.deepEqual(refs().map(ref=>ref.id),['s1-hero-face']);
  f.manifest.panels.front=front;
  f.manifest.panels.front.purpose='episode_scene';
  f.save();
  assert.throws(()=>refs(),/character_panel_missing/);
});

test('inspectPanels warns on missing side, clears once registered, and checks front/side framing; sheetPanelStatus stays lightweight', () => {
  const f = fixture();
  const { sheetPanelStatus } = require('../../skills/channel/references/character-panels.js');
  try {
    const withoutSide = inspectPanels(f.folder);
    assert.ok(withoutSide.findings.some(x => x.domain === 'image-slot' && /^side: missing shared side reference/.test(x.message)));
    assert.deepEqual(sheetPanelStatus(f.folder).missing, ['side']);

    const sideBytes = ppm(80, 120, 60);
    writeFileSync(join(f.folder, 'side.ppm'), sideBytes);
    f.manifest.panels.side = {
      file: 'side.ppm',
      purpose: 'character_reference',
      view: 'side',
      framing: { status: 'measured', sha256: createHash('sha256').update(sideBytes).digest('hex'), subjectBox: [.1, .08, .8, .85] },
    };
    f.save();
    const withSide = inspectPanels(f.folder);
    assert.equal(withSide.findings.some(x => x.domain === 'image-slot'), false);
    assert.equal(withSide.findings.some(x => /Front\/side/.test(x.message)), false);
    assert.deepEqual(sheetPanelStatus(f.folder).missing, []);

    const tallSide = ppm(100, 120, 60);
    writeFileSync(join(f.folder, 'side.ppm'), tallSide);
    f.manifest.panels.side.framing = { status: 'measured', sha256: createHash('sha256').update(tallSide).digest('hex'), subjectBox: [.1, .05, .8, .90] };
    f.save();
    const mismatch = inspectPanels(f.folder);
    assert.ok(mismatch.findings.some(x => x.domain === 'image-ratio' && /Front\/side aspect ratios differ/.test(x.message)));
    assert.ok(mismatch.findings.some(x => x.domain === 'image-framing' && /Front\/side subject heights differ/.test(x.message)));

    f.manifest.panels.side.purpose = 'episode_scene';
    f.save();
    assert.deepEqual(sheetPanelStatus(f.folder).missing, ['side']);
  } finally { f.clean(); }
});
