import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { manageLocation } from '../dist/location.js';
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
      L.saveBoard(path.join(dir,'scenes.js'),win);
      entry.manifestSha256='0'.repeat(64);
      assert.throws(()=>L.requireSites(win,dir),/pin the channel/);
    }
    exportChannel(temp);
    const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
    assert.equal(html.match(/<article[^>]*data-card/g)?.length,1);
    const detail=fs.readFileSync(path.join(root,'details',L.detailFilename('',m.id)),'utf8');
    for(const id of ['dining','kitchen'])assert.ok(detail.includes('episodes/'+id+'/storyboard'));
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
