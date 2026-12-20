import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { episodePackaging, packagingSchema } from '../dist/packaging.js';
import { chromePath, coverDecisionSchema, renderCover, setCover, sha256File } from '../dist/cover.js';

const run = input => episodePackaging(packagingSchema.parse(input));
test('source-matched reach stays descriptive, handles small percentages, and respects Studio', () => {
  const base = { videoId:'current', channel:'alpha', format:'long', surface:'browse', window:'24h',
    cohort:{ language:'ko', audience:'new', genre:'drama', durationBucket:'under5' },
    complete:true, paid:false, activeTest:false, edited:false, unit:'percent', impressions:1500, ctrPct:.5, introPct:70 };
  const history = [3,4,4,5,6].map((ctrPct,i) => ({ ...base, ctrPct, videoId:String(i) }));
  const probe = (extra={}, peers=history) => run({ action:'diagnose',current:{...base,...extra},history:peers });
  const r = probe({}, [...history, base, {...base,videoId:'6',surface:'home'}, {...base,videoId:'7',paid:true}]);
  assert.deepEqual([r.signal,r.ctrPct.delta,r.excluded], ['test_pair',-3.5,3]);
  assert.equal(probe({ctrPct:50,introPct:40}).signal,'review_opening');
  assert.equal(probe({nativeWinner:'C'}).signal,'keep_native_winner');
  assert.equal(probe({introPct:undefined}).signal,'retention_needed');
  assert.equal(probe({impressions:16000}).signal,'expansion');
  assert.equal(probe({ctrPct:3.95}).signal,'keep_control');
  assert.equal(probe({activeTest:true}).signal,'excluded');
  assert.equal(probe({},history.slice(1)).signal,'limited');
  assert.throws(()=>probe({surface:'shorts'}));
  assert.throws(()=>probe({unit:'ratio'}));
  assert.throws(()=>probe({},[...history,history[0]]),/duplicate_peer/);
});

for (const vertical of [false,true]) test('local title selection and drift, vertical=' + vertical,{skip:!chromePath()},async t=>{
  const ep = mkdtempSync(join(tmpdir(),'sf-pair-')), path = join(ep,'storyboard');
  t.after(()=>rmSync(ep,{recursive:true,force:true}));
  const art = join(path,'cover-art');
  mkdirSync(art,{recursive:true});
  const board = join(path,'scenes.js');
  const writeBoard = summary => writeFileSync(board,'window.FORMAT = "'+(vertical?'shorts-9x16':'youtube-long-16x9')+'";window.STORY = {language:"ko", opening:{title:"첫눈"}};window.SCENES = [{id:"s0001",summary:"'+summary+'"}];');
  writeBoard('start');
  const file = 'test.png';
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=navy:s='+(vertical?'1080x1920':'1920x1080'),'-frames:v','1',join(art,file)]);
  const source = {kind:'art',file,sha256:sha256File(join(art,file))};
  assert.throws(()=>setCover(path,coverDecisionSchema.parse({reason:'test',source:{...source,sha256:'0'.repeat(64)}})),/art_changed/);
  assert.throws(()=>coverDecisionSchema.parse({reason:'test',source:{...source,file:'../test.png'}}));
  const call = (action, fields={})=>run({action,path,...fields});
  assert.equal(call('read').status,'legacy');
  assert.equal(call('brief').control,'첫눈');
  setCover(path,coverDecisionSchema.parse({reason:'test',source,focus:{x:.8,y:.5},variants:vertical?[]:[{copy:{text:'첫눈\n주의',font:'pretendard',placement:'foot-left',shade:true,tileMaxPx:17,accent:'lime',emphasis:'주의'}}]}));
  await renderCover(path);
  const a = {id:'first',slot:'a',title:'첫눈',angle:'control',hypothesis:'<script>x</script>',stimulus:'first',viewerReward:'access',skipRisk:'ordinary',openingShot:'s0001',payoffShot:'s0001',proof:'snow'};
  const b = {...a,id:'second',title:'눈사람 ☃',slot:vertical?'a':'b'};
  const compare = (mode,candidates)=>call('compare',{plan:{viewer:'casual',surface:'home',mode,candidates}});
  assert.throws(()=>compare('pair',[a,{...b,slot:'a'}]),/vertical|mode_mismatch/);
  assert.throws(()=>compare('title',[a,{...b,slot:'a',payoffShot:'s0099'}]),/unknown_shot/);
  if(!vertical) {
    assert.equal(compare('thumbnail',[a,{...b,title:a.title}]).arms.length,2);
    assert.throws(()=>compare('title',[a,b]),/mode_mismatch/);
    assert.throws(()=>compare('pair',[a,{...b,slot:'c'}]),/slot_missing/);
  }
  const policy = join(path,'packaging-policy.json');
  writeFileSync(policy,JSON.stringify({lockedTitle:a.title}));
  assert.throws(()=>compare('title',[a,{...b,slot:'a'}]),/policy_violation/);
  rmSync(policy);
  const check = compare(vertical?'title':'pair',[a,b]);
  assert.equal(call('read').status,'incomplete');
  assert.equal(readFileSync(check.tileStripPath).readUInt32BE(16), vertical ? 286 : 336);
  assert.deepEqual(check.blindTitles,check.blindOrder.map(id=>id===a.id?a.title:b.title));
  assert.ok(!readFileSync(check.blindPath,'utf8').includes('ordinary'));
  assert.ok(!readFileSync(check.previewPath,'utf8').includes('<script>'));
  if(!vertical) {
    const m = check.measurements['16x9-b'];
    assert.equal(m.font,'pretendard');
    assert.equal(m.placement,'foot-left');
    assert.ok(m.tileFontPx <= 17);
    assert.deepEqual(m.accent,[165,255,46]);
    writeFileSync(policy,JSON.stringify({avoid:['주의']}));
    assert.throws(()=>compare('pair',[a,b]),/policy_violation/);
    rmSync(policy);
  }
  const select = {revision:check.revision,candidateId:b.id,reason:'audience choice'};
  assert.equal(call('select',select).metaStatus,'missing');
  const video = join(ep,'output/video/video.mp4'), meta = join(ep,'output/youtube/meta.md');
  mkdirSync(dirname(video),{recursive:true});
  mkdirSync(dirname(meta),{recursive:true});
  writeFileSync(video,'version 1');
  writeFileSync(meta,'## title\n'+b.title+'\n## description\nhello');
  assert.equal(call('read').handoff,undefined);
  const ready = call('select',{...select,finalCutReviewed:true});
  assert.equal(ready.handoff.thumbnailFilePath,check.arms[1].thumbnailFilePath);
  assert.equal(ready.studioPlan?.arms[0].id, vertical?undefined:b.id);
  writeFileSync(meta,'## title\n'+a.title);
  assert.equal(call('read').metaStatus,'mismatched');
  writeFileSync(video,'version 2');
  assert.equal(call('read').cut,'changed');
  writeBoard('changed');
  assert.equal(call('read').status,'stale');
  writeBoard('start');
  writeFileSync(ready.handoff.thumbnailFilePath,'corrupt');
  assert.equal(call('read').status,'stale');
  rmSync(join(path,'packaging-selection.json'));
  assert.equal(call('read').status,'incomplete');
  symlinkSync(meta, join(path,'packaging-selection.json'));
  assert.throws(()=>call('read'),/symlink/);
});
