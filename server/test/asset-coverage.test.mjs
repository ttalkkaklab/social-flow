import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {assetCoverage,requireAssets} from '../dist/asset-coverage.js';
import {managedDispatch,requireEpisodeDispatch} from '../dist/episode-dispatch.js';
import {fixture} from './fixtures/prop-board.mjs';
import {offline} from './fixtures/asset-research.mjs';
import {png} from './workflow-fixture.mjs';

function directory(t) {
  const dir=mkdtempSync(join(tmpdir(),'asset-coverage-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  offline(dir);
  writeFileSync(join(dir,'sheet.png'),png);
  return dir;
}

test('empty inventories catch a fitting and a payment, even on imported boards with only cast in their guides',t=>{
  const dir=directory(t);
  const cards=[
    {summary:'예복을 갈아입는다.'},
    {moments:[{visible:'Two coins reach the counter.'}]},
    {visual:{guideFrames:[{picture:'She tries on a jacket.',visibleSubjects:['a']}]}},
    {summary:'He adjusts his collar. No coins remain.',performance:[{kind:'speech',text:'Two silver coins.'}]},
    {summary:'거울 속 자기 옷을 가리킨다.'},
  ].map((c,i)=>({...c,id:'s000'+i}));
  const board={SCENES:cards,SB_DOC:{props:[]}};
  const rows=assetCoverage(board,dir).reports;
  assert.deepEqual(rows.map(r=>r.detected),[['costume'],['money'],['costume'],[],['costume']]);
  assert.throws(()=>requireAssets(board,dir,['s0001']),/register and link money/);
  cards[1].visual={assetReview:{basis:rows[1].basis,excluded:{money:'Spoken price only, no money visible.'}}};
  assert.doesNotThrow(()=>requireAssets(board,dir,['s0001']));
  cards[1].moments[0].visible='She holds a coin.';
  assert.throws(()=>requireAssets(board,dir,['s0001']),/assetReview/);
  board.STORY={assetInventoryVersion:1};
  assert.throws(()=>requireAssets(board,dir,['s0003']),/assetReview/);
});

test('a money shot needs a visible registered sheet, quantity and ledger even with a search waiver',t=>{
  const dir=directory(t);
  const board=fixture(), p=board.SB_DOC.props[0], card=board.SCENES[0];
  Object.assign(p,{kind:'money',quantity:2,references:[{version:'v1',path:'sheet.png'}]});
  card.visual.guideFrames=[{picture:'Two coins change hands.',visibleSubjects:['a']}];
  const check=()=>requireAssets(board,dir,[card.id]);
  assert.throws(check,/include money/);
  card.visual.guideFrames[0].visibleSubjects.push(p.id);
  assert.ok(check()[join(dir,'sheet.png')]);
  delete p.quantity;
  assert.throws(check,/quantity/);
  p.quantity=2;
  delete board.SB_DOC.propContinuity;
  assert.throws(check,/custody/);
});

test('an outfit follows its wearer across cuts until an explicit change, even in a single-shot request',t=>{
  const dir=directory(t), first={id:'dress',kind:'costume',wearerId:'a',imageUrl:'sheet.png'};
  const board={SB_DOC:{props:[first],characters:[{id:'a'}]},SCENES:[
    {id:'s0001',summary:'A formal dress.',visual:{character:['a'],props:['dress'],worn:{a:'dress'}}},
    {id:'s0002',visual:{character:['b']}},
    {id:'s0003',visual:{character:['a']}}
  ]};
  assert.doesNotThrow(()=>requireAssets(board,dir,['s0001','s0002']));
  assert.throws(()=>requireAssets(board,dir,['s0003']),/add dress/);
  board.SCENES[2].visual.worn={a:'default'};
  assert.doesNotThrow(()=>requireAssets(board,dir,['s0003']));
  rmSync(join(dir,'sheet.png'));
  assert.throws(()=>requireAssets(board,dir,['s0001']),/decodable/);
});

test('inline video attachments on a v2 board need visible sheets and the exact registered picture',t=>{
  const dir=directory(t);
  const refs=[{role:'prop',path:'sheet.png',use:'video'},{role:'background',path:'sheet.png',use:'both'}];
  const visual={references:refs};
  const board={STORY:{shotVideoVersion:2},SCENES:[{id:'s0001',visual}]};
  const check=()=>requireAssets(board,dir,['s0001']);
  assert.throws(check,/video prop reference.*referenced background/);
  visual.locationId='room';
  for (const story of [{authoring:'story-first'},{shotVideoVersion:1},{shotVideoVersion:2}]) {
    board.STORY=story;
    assert.throws(check,/register background room/);
  }
  board.SB_DOC={props:[{id:'vase',imageUrl:'sheet.png'}],locations:[{id:'room',panels:{front:'sheet.png'}}]};
  Object.assign(visual,{props:['vase'],locationId:'room'});
  assert.doesNotThrow(check);
  refs[1].path='unregistered.png';
  assert.throws(check,/registered panel/);
});

test('an episode scratch directory or reference cannot bypass the managed provider route',t=>{
  const dir=directory(t);
  mkdirSync(join(dir,'storyboard'));
  writeFileSync(join(dir,'storyboard/scenes.js'),'window.SCENES=[];');
  const output=join(dir,'.work','generated.png');
  const attempt=()=>requireEpisodeDispatch('image',output,{managed:true});
  assert.throws(attempt,/asset_route_required/);
  assert.throws(()=>requireEpisodeDispatch('video',tmpdir(),{refImagePaths:[output]}),/asset_route_required/);
  managedDispatch('image',attempt);
  assert.throws(attempt,/asset_route_required/);
  const channel=join(directory(t),'data/c'), copy=join(channel,'production-units/take/clip.mp4');
  mkdirSync(join(channel,'episodes'),{recursive:true});
  const rawVideo=()=>requireEpisodeDispatch('video',copy,{});
  assert.throws(rawVideo,/reviewed source episode/);
  managedDispatch('video',rawVideo);
  requireEpisodeDispatch('image',join(channel,'production-units/cover.png'),{});
});
