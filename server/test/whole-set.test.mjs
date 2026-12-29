import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { manageLocation } from '../dist/location.js';
import { requiresStagedPicture } from '../dist/shot-image-basis.js';
const require=createRequire(import.meta.url);
const L=require('../../skills/storyboard/references/location-assets.js');
const S=require('../../skills/storyboard/references/whole-set.js');
const C=require('../../skills/storyboard/references/location-contract.js');
const {exportChannel}=require('../../skills/channel/references/review-library.js');
const {spec}=require('../../skills/storyboard/references/location-example.js');
const blender=process.env.BLENDER||'/Applications/Blender.app/Contents/MacOS/Blender';

test('a table cannot be registered as a new v1 site or adopted on a new board',async()=>{
  await assert.rejects(manageLocation({action:'build',spec}),/whole_set_required/);
  const win={STORY:{wholeSetVersion:1},SCENES:[{id:'s0001',scene:1,visual:{locationId:'table'}}]};
  assert.throws(()=>L.requireSites(win,'.'),/whole_set_required/);
  assert.throws(()=>L.requireStoryboardPreviz(win,'.'),/blender_previz_required.*whole_set_required/);
  assert.doesNotThrow(()=>L.requireSites({...win,STORY:{}},'.'));
});

test('a competing channel Blender sheet needs an explicit study choice tied to the current evidence',async t=>{
  const channel=fs.mkdtempSync(path.join(os.tmpdir(),'sf-study-'));
  t.after(()=>fs.rmSync(channel,{recursive:true,force:true}));
  const root=path.join(channel,'assets','locations'),dir=path.join(channel,'episodes','ep01','storyboard');
  const board=path.join(dir,'scenes.js'),shotId='s0001';
  fs.mkdirSync(dir,{recursive:true});
  function place(id,revision,details={}){
    const base=path.join(root,id,'v'+revision),manifest=path.join(base,'location.json'),assets={};
    fs.mkdirSync(base,{recursive:true});
    for(const [kind,file] of [['blend','source.blend'],['glb','preview.glb']]){
      fs.writeFileSync(path.join(base,file),id+revision+kind);
      assets[kind]={path:file,sha256:L.fileHash(path.join(base,file))};
    }
    fs.writeFileSync(manifest,JSON.stringify({...spec,id,revision,assets,...details}));
    return manifest;
  }
  const manifest=place('door-study',1),shared=place('district',3);
  const originalUrl='https://example.org/landing.jpg',research={sources:[{originalUrl}]};
  const background=path.join(root,'district','background.json');
  const register=changes=>fs.writeFileSync(background,JSON.stringify({id:'district',manifest:'v3/location.json',research,...changes}));
  register({});
  // Same display name and camera names alone cannot link another site.
  place('unrelated',2);
  fs.writeFileSync(path.join(root,'unrelated','background.json'),JSON.stringify({id:'unrelated',manifest:'v2/location.json'}));
  const win={STORY:{},SB_DOC:{locations:[{id:'door-study',manifest:path.relative(dir,manifest),research}]},
    SCENES:[{id:shotId,visual:{locationId:'door-study'}}]};
  L.bind(win,0,dir,{manifest,stateId:'day',cameraId:'wide'});
  L.saveBoard(board,win);
  const rows=await manageLocation({action:'sites',root});
  assert.deepEqual(rows.map(row=>row.id),['district','unrelated']);
  assert.equal(rows[0].legacy,true);
  assert.deepEqual(rows[0].cameras,Object.keys(spec.cameras));
  assert.equal(rows[0].manifest,shared);
  assert.equal(rows[0].sourceSha256,L.fileHash(rows[0].sourceBlend));
  assert.deepEqual(S.catalogue(root),[]);
  const options=await manageLocation({action:'sites',board,shotId});
  assert.deepEqual(options.candidates.map(row=>row.id),['district']);
  assert.deepEqual(options.candidates[0].evidence,{originalUrl});
  assert.throws(()=>L.requireSites(win,dir),/legacy_site_required/);
  assert.throws(()=>L.references(win,0,dir),/legacy_site_required/);
  const unbound={SCENES:[{id:shotId,visual:{locationId:'district'}}]};
  assert.equal(L.hasStudyCandidate(unbound,unbound.SCENES[0],dir),true);
  assert.equal(requiresStagedPicture(unbound,unbound.SCENES[0],dir,false),true);
  assert.equal(L.hasStudyCandidate(win,win.SCENES[0],dir),false);
  assert.throws(()=>L.requireSites(unbound,dir),/legacy_site_required/);
  unbound.SCENES[0].visual.locationId='another-location';
  assert.equal(L.hasStudyCandidate(unbound,unbound.SCENES[0],dir),false);
  assert.doesNotThrow(()=>L.requireSites(unbound,dir));
  delete unbound.SCENES[0].visual.locationId;
  const marks={cameras:{s0001:spec.cameras.wide},states:{s0001_start:spec.states.day}};
  const study=id=>({id,research,manifest:path.relative(dir,place(id,1,marks))});
  unbound.SB_DOC={locations:[study('ep02-door')]};
  assert.equal(L.hasStudyCandidate(unbound,unbound.SCENES[0],dir),false);
  assert.doesNotThrow(()=>L.requireSites(unbound,dir));
  unbound.SB_DOC.locations.push(study('ep01-door'));
  assert.equal(L.hasStudyCandidate(unbound,unbound.SCENES[0],dir),true);
  assert.throws(()=>L.requireSites(unbound,dir),/legacy_site_required/);
  unbound.SCENES[0].visual.slide={};
  assert.doesNotThrow(()=>L.requireSites(unbound,dir));
  const choose={action:'select_study',board,shotId,basis:options.basis,manifestSha256:options.selected.manifestSha256};
  await assert.rejects(manageLocation(choose),/author/);
  choose.reason='Only the doorway interior is visible from this angle.';
  await assert.rejects(manageLocation({...choose,manifestSha256:rows[0].manifestSha256}),/legacy_site_required/);
  const {boardSha256,sha256,written,boardRevision,storyRevision,...record}=await manageLocation(choose);
  assert.equal(written,true);
  assert.equal(boardSha256,L.fileHash(board));
  assert.equal(sha256,boardSha256);
  assert.match(boardRevision,/^[a-f0-9]{64}$/);
  assert.equal(storyRevision,null);
  const saved=require('../../skills/autoproduce/references/cost-preview.js').readScenes(board);
  assert.deepEqual(saved.SCENES[0].shot.location.studyChoice,record);
  assert.equal(record.reason,choose.reason);
  assert.equal(record.candidates[0].manifestSha256,L.fileHash(shared));
  assert.doesNotThrow(()=>L.requireSites(saved,dir));
  const bytes=fs.readFileSync(manifest);
  fs.appendFileSync(manifest,' ');
  assert.throws(()=>L.requireSites(saved,dir),/changed study/);
  fs.writeFileSync(manifest,bytes);
  register({name:'Revised district'});
  assert.throws(()=>L.requireSites(saved,dir),/legacy_site_required/);
  await assert.rejects(manageLocation(choose),/legacy_site_required/);
  register({research:{sources:[]}});
  assert.throws(()=>L.requireSites(saved,dir),/legacy_site_required/);
  register({aliases:['door-study'],research:{sources:[]}});
  assert.throws(()=>L.requireSites(win,dir),/legacy_site_required/);
  L.bind(win,0,dir,{manifest:shared,stateId:'day',cameraId:'wide'});
  assert.doesNotThrow(()=>L.requireSites(win,dir));
  fs.appendFileSync(rows[0].sourceBlend,'changed');
  assert.throws(()=>L.requireSites(saved,dir),/changed location blend/);
});

test('a moving door turns around the measured hinge and returns to its rest position',()=>{
  const m={objects:[{id:'door',position:[1,0,1],pivot:[-1,0,0]}],
    states:{open:{objects:{door:{rotation:[0,0,90]}}},closed:{}}};
  const [x,y]=C.resolvedObjects(m,'open')[0].position;
  assert.ok(Math.abs(x)<1e-6 && Math.abs(y-1)<1e-6);
  assert.deepEqual(C.resolvedObjects(m,'closed')[0].position,[1,0,1]);
});

test('one real Blender master supplies two episodes and rejects a sealed entrance, split identities and stale evidence',
  {skip:!fs.existsSync(blender),timeout:180000},async t=>{
    const work=fs.mkdtempSync(path.join(os.tmpdir(),'sf-whole-'));
    const temp=path.join(work,'channel');
    fs.mkdirSync(temp);
    t.after(()=>fs.rmSync(work,{recursive:true,force:true}));
    const root=path.join(temp,'assets','locations');
    execFileSync(blender,['-b','--factory-startup','--disable-autoexec','--python-exit-code','1','-P',
      path.join(import.meta.dirname,'fixtures','whole-restaurant.py'),'--',temp],{stdio:'pipe'});
    const spec=JSON.parse(fs.readFileSync(path.join(temp,'spec.json')));
    const build=(name,specification=spec)=>manageLocation({action:'build',spec:specification,root,sourceBlend:path.join(temp,name+'.blend')});
    const irregular=structuredClone(spec);
    irregular.site.zones[0].extensions=[[[-4,-2,0],[-2,0,2]]];
    irregular.site.zones[0].anchor=[-3,-1,0];
    S.validatePlan(irregular);
    const missing=structuredClone(spec);
    missing.site.zones.find(z=>z.kind==='parking').kind='annex';
    assert.throws(()=>S.validatePlan(missing),/missing parking/);
    missing.site.alternatives={parking:{zoneId:'approach',reason:'Street parking',evidence:'Fictional site plan'}};
    S.validatePlan(missing);
    const isolated=structuredClone(spec);
    isolated.site.links=isolated.site.links.filter(l=>l.to!=='kitchen');
    assert.throws(()=>S.validatePlan(isolated),/unreachable/);
    await assert.rejects(build('blocked'),/blocked 60 cm passage approach to entrance/);
    const unnamed=structuredClone(spec);
    delete unnamed.site.links.find(l=>l.doorId).doorId;
    await assert.rejects(build('restaurant',unnamed),/identify doorId shutter/);
    const undivided=structuredClone(spec);
    undivided.site.zones.find(z=>z.id==='restroom').openAirEvidence='Not a partition';
    await assert.rejects(build('undivided',undivided),/missing partition between restroom and entrance/);
    await assert.rejects(build('blockout'),/unfinished blockout/);
    const result=await build('restaurant');
    const {manifest,sha256}=result,folder=path.dirname(manifest),m=L.load(manifest);
    const verify=execFileSync(blender,['-b','--disable-autoexec',path.join(folder,'render.blend'),'--python-exit-code','1','-P',
      path.join(import.meta.dirname,'fixtures','whole-restaurant.py'),'--','verify',path.resolve(import.meta.dirname,'../../skills/storyboard/references')],{encoding:'utf8'});
    assert.match(verify,/WHOLE_SET_VERIFIED/);
    assert.equal(result.reviewKeys.length,25);
    assert.deepEqual(result.reviewKeys.slice(-5),['scale','circulation','occlusion','depth','futureAngles']);
    assert.ok(m.objects.every(o=>o.color==='#999999'));
    assert.equal(m.assets.master.sha256,L.fileHash(path.join(temp,'restaurant.blend')));
    assert.notEqual(m.assets.blend.sha256,m.assets.master.sha256);
    assert.equal((await manageLocation({action:'sites',root})).length,1);
    const legacyDir=path.join(temp,'episodes','older','storyboard');
    const card={id:'s0007',visual:{}},legacy={SCENES:[card]};
    assert.equal(fs.existsSync(path.join(root,m.id,'background.json')),false);
    for(const key of [m.id,m.site.key,...m.site.aliases]){
      card.visual.locationId=key;
      assert.equal(L.hasStudyCandidate(legacy,card,legacyDir),true);
      const candidate=L.studyOptions(legacy,0,legacyDir).candidates[0];
      assert.equal(candidate.legacy,false);
      assert.equal(candidate.manifestSha256,sha256);
      assert.equal(candidate.sourceSha256,m.assets.master.sha256);
      assert.throws(()=>L.requireSites(legacy,legacyDir),/legacy_site_required/);
    }
    for(const visual of [{source:'stock'},{slide:{}}]){
      card.visual={locationId:m.id,...visual};
      assert.equal(L.hasStudyCandidate(legacy,card,legacyDir),false);
      assert.doesNotThrow(()=>L.requireSites(legacy,legacyDir));
    }
    card.visual={locationId:'a-different-set'};
    assert.equal(L.hasStudyCandidate(legacy,card,legacyDir),false);
    const research={sources:[{originalUrl:'https://example.org/original.jpg'}]};
    legacy.SB_DOC={locations:[{id:card.visual.locationId,research},{id:m.id,research}]};
    assert.equal(L.hasStudyCandidate(legacy,card,legacyDir),true);
    assert.throws(()=>L.requireSites(legacy,legacyDir),/legacy_site_required/);
    await assert.rejects(build('restaurant',{...spec,id:'market-kitchen'}),/reuse market/);
    await assert.rejects(build('restaurant',{...spec,id:'alias',site:{...spec.site,key:'shop-near-market'}}),/reuse market/);
    const review={action:'review_site',reviewer:'test only',verdict:'pass',manifest,manifestSha256:sha256,
      observations:Object.fromEntries(result.reviewKeys.map(k=>[k,'Synthetic test evidence '+k]))};
    await assert.rejects(manageLocation({...review,observations:{plan:'only plan'}}),/observation/);
    fs.writeFileSync(path.join(temp,'profile.md'),'# Whole-site test');
    for(const zoneId of ['dining','kitchen']){
      const dir=path.join(temp,'episodes',zoneId,'storyboard');
      fs.mkdirSync(dir,{recursive:true});
      const entry={id:m.id,name:m.name,manifest:path.relative(dir,manifest),manifestSha256:sha256,siteKey:m.site.key};
      const win={STORY:{wholeSetVersion:1},FORMAT:'youtube-long-16x9',SB_DOC:{locations:[entry]},
        STRUCTURE:{scenes:[{no:1,locationId:m.id,place:m.name}]},SCENES:[{id:'s0001',scene:1,visual:{camera:{movement:'static'},video:{engine:'host'}}}]};
      const options={manifest,stateId:'open',zoneId,cameraId:zoneId+'-front',mustShow:[zoneId+'-table']};
      assert.throws(()=>L.bind(win,0,dir,{...options,zoneId:'room'}),/select a zone/);
      const b=L.bind(win,0,dir,options);
      if(zoneId==='dining'){
        assert.throws(()=>L.requireSites(win,dir),/review_site/);
        await manageLocation(review);
        S.binding(m,{...b,mustShow:['facade']});
        const night=structuredClone(m);
        night.states.open.objects.shutter={rotation:[0,0,90]};
        night.states.night={...night.states.open,light:.2};
        S.binding(night,{...b,stateId:'night',route:['dining','entrance','approach']});
        assert.throws(()=>S.checkCamera(m,b,m.cameras['kitchen-front']),/camera outside/);
        win.SCENES.push({...structuredClone(win.SCENES[0]),id:'s0002'});
        assert.throws(()=>S.binding(m,{...b,route:['dining','parking']}),/no passage/);
        S.binding(m,{...b,route:['dining','kitchen']});
        assert.throws(()=>S.binding(m,{...b,stateId:'closed',route:['dining','entrance','approach']}),/closed passage/);
      }
      L.requireSites(win,dir);
      assert.doesNotMatch(L.locationPrompt(m,b,'start'),/restroom|parking/);
      assert.match(L.locationPrompt(m,b,'start'),/depth and occlusion/);
      assert.match(L.locationPrompt(m,b,'start'),new RegExp(zoneId+'-table'));
      const matched=L.panelMatch(win,dir,m.id,['back'],zoneId).views.back;
      assert.equal(L.fileHash(path.resolve(dir,matched.guide)),m.survey[zoneId+'-back'].sha256);
      if(zoneId==='dining'){
        fs.copyFileSync(path.join(folder,m.survey['dining-back'].path),path.join(dir,'grey-copy.png'));
        entry.panels={'dining-back':'grey-copy.png'};
        const spoofed=L.panelMatch(win,dir,m.id,['back'],zoneId);
        assert.equal(spoofed.views.back.status,'survey');
        assert.match(spoofed.next[0],/grey survey/);
        fs.writeFileSync(path.join(dir,'dining-front.png'),'real-dining-photo');
        entry.panels={'dining-front':'dining-front.png'};
      }
      L.saveBoard(path.join(dir,'scenes.js'),win);
      entry.manifestSha256='0'.repeat(64);
      assert.throws(()=>L.requireSites(win,dir),/pin the channel/);
    }
    const view=L.sheetView(manifest);
    assert.equal(view.cameraId,'dining-front');
    assert.equal(Object.keys(view.frames)[0],'dining-front');
    assert.equal(view.blend,path.join(folder,'source.blend'));
    exportChannel(temp);
    const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
    assert.equal(html.match(/<article[^>]*data-card/g)?.length,1);
    assert.ok(html.includes('dining-front.png'));
    const detail=fs.readFileSync(path.join(root,'details',L.detailFilename('',m.id)),'utf8');
    for(const id of ['dining','kitchen'])assert.ok(detail.includes('episodes/'+id+'/storyboard'));
    assert.match(detail, /id="location-viewer-host".*id="location-images".*id="location-angles".*class="location-resources"/s);
    assert.ok(detail.includes('href="../market/v1/'+path.relative(folder,view.frames['dining-front'].path)+'"'));
    assert.ok(detail.includes('dining-front.png'));
    assert.ok(detail.includes('href="../market/v1/source.blend"'));
    assert.ok(!detail.includes(folder));
    const next=path.join(root,m.id,'v2');
    fs.cpSync(folder,next,{recursive:true});
    const newer=path.join(next,'location.json');
    fs.writeFileSync(newer,JSON.stringify({...m,revision:2}));
    const manifestSha256=L.fileHash(newer);
    await manageLocation({...review,manifest:newer,manifestSha256});
    const board=path.join(temp,'episodes','dining','storyboard','scenes.js');
    const priorHash=L.fileHash(board);
    const upgrade={action:'upgrade_site',board,manifest:newer,manifestSha256};
    await assert.rejects(manageLocation({...upgrade,patch:{s0002:{zoneId:'unknown'}}}),/select a zone/);
    assert.equal(L.fileHash(board),priorHash);
    assert.deepEqual((await manageLocation(upgrade)).shots,['s0001','s0002']);
    assert.equal(fs.readFileSync(board,'utf8').split(manifestSha256).length,4);
    assert.ok(fs.readFileSync(path.join(temp,'episodes','kitchen','storyboard','scenes.js'),'utf8').includes(sha256));
    fs.appendFileSync(path.join(folder,m.survey.plan.path),'stale');
    assert.throws(()=>L.load(manifest),/stale site survey/);
    fs.appendFileSync(path.join(folder,'source.blend'),'changed');
    assert.throws(()=>L.load(manifest),/changed location master/);
  });

test('whole-set verify rejects a master slot pointing at staging.blend',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-master-role-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const staging=path.join(dir,'staging.blend');
  fs.writeFileSync(staging,'staging');
  const asset=p=>({path:p,sha256:L.fileHash(staging)});
  const m={id:'shop',site:{openState:'open'},cameras:{'dining-front':{}},
    assets:{master:asset('staging.blend'),render:asset('render.blend'),blend:asset('staging.blend'),glb:asset('preview.glb')},survey:{}};
  assert.throws(()=>S.verify(m,path.join(dir,'location.json'),{fileHash:L.fileHash,safe:(r,f)=>path.join(r,f)}),/whole_set_required/);
});

test('an object the state hides does not block a staged sightline',{skip:!fs.existsSync(blender)},t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-sightline-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'sightline.py'),refs=path.dirname(require.resolve('../../skills/storyboard/references/whole-set.js'));
  fs.writeFileSync(file,`
import sys, json, bpy
sys.path.insert(0, ${JSON.stringify(refs)})
from mathutils import Vector
import sheet_staging
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
scene.collection.objects.link(camera); scene.camera = camera
camera.location = (0, 0, 10)
def box(name, z, hidden):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, z))
    bpy.context.object.name = name; bpy.context.object.hide_render = hidden
box('chair', 6, True); box('wall', 3, False)
bpy.context.view_layer.update()
staging = next(v for v in vars(sheet_staging).values() if hasattr(v, 'sightline'))
look = lambda z: staging.sightline(None, 'actor', Vector((0, 0, z)))['blockedBy']
print('RESULT' + json.dumps([look(4.5), look(0)]))
`);
  const out=execFileSync(blender,['--background','--factory-startup','--python-exit-code','1','--python',file],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  assert.deepEqual(JSON.parse(out.match(/RESULT(.*)/)[1]),[null,'wall']);
});
