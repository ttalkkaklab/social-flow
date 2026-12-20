import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,writeFileSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {setupProject} from './workflow-fixture.mjs';
import {config} from '../dist/config.js';
import {checkedAssetResearch,checkSheetChanges} from '../dist/asset-research.js';
import {applyStoryboard,readStoryboard,storyboardApplySchema} from '../dist/storyboard.js';
import {consent,research} from './fixtures/asset-research.mjs';

function board(t) {
  const dir=mkdtempSync(join(tmpdir(),'asset-research-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  setupProject(dir);
  writeFileSync(join(dir,'scenes.js'),'window.SCENES=[];');
  return dir;
}

test('three different inspected pictures are required before registration, including generic and fantasy sheets',t=>{
  const dir=board(t), entry={id:'palace',researchRequired:false,research:'none'};
  const check=()=>checkSheetChanges({}, {locations:[entry]},dir);
  assert.throws(check,/asset_research_required/);
  entry.research=research(dir);
  const third=entry.research.sources[2];
  assert.equal(checkedAssetResearch(entry,dir).pictures.length,3);
  delete third.observed;
  assert.throws(check,/observation from each/);
  third.observed='A copy.';
  execFileSync('ffmpeg',['-v','error','-i',join(dir,'red-study.png'),'-vf','scale=128:128',join(dir,'scaled.png')]);
  third.image='scaled.png';
  assert.throws(check,/2\/3/);
  third.image='../missing.png';
  assert.throws(check,/decodable/);
});

test('unavailable search needs an explicit reply once per board, persists across assets and is revocable',t=>{
  const path=board(t), other=board(t);
  const read=()=>readStoryboard({path,level:'assets'});
  const expectedSha256=read().sha256;
  const save=assetSearch=>applyStoryboard(storyboardApplySchema.parse({path,expectedSha256,assetSearch}));
  const register=()=>checkSheetChanges({}, {props:[{id:'coin'},{id:'coat'}], locations:[{id:'store'}]},path);
  assert.equal(read().assetSearch.next,'use_host_search_or_ask_user_once');
  assert.throws(register,/asset_research_required/);
  assert.throws(()=>save({...consent,confirmWithoutSearch:false}));
  assert.throws(()=>save({...consent,userReply:'  '}));
  config.serpApiKey='fixture';
  try { assert.throws(()=>save(consent),/asset_search_consent_required/); }
  finally { config.serpApiKey=''; }
  assert.equal(save(consent).written,true);
  assert.equal(read().assetSearch.next,'continue_without_search');
  assert.doesNotThrow(register);
  copyFileSync(join(path,'.asset-search.json'),join(other,'.asset-search.json'));
  assert.throws(()=>checkedAssetResearch({id:'coat'},other),/asset_research_required/);
  save({action:'restore'});
  assert.throws(register,/asset_research_required/);
});
