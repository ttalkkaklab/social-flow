import test from 'node:test';
import assert from 'node:assert/strict';
import {partition} from '../dist/camera-groups.js';

test('group partition minimizes calls and padded frames, then limits the cost of a retake',()=>{
  const singles=[345,124,124,243,124,124].map((frames,i)=>({frames,shotIds:[i]}));
  const pairs=new Map([[2,158],[4,345],[5,226]].map(([i,frames])=>[i,{frames,shotIds:[i-1,i]}]));
  const result=partition(singles,pairs,new Set());
  assert.equal(result.frames,972);
  assert.deepEqual(result.units.map(u=>u.shotIds),[[0],[1,2],[3],[4,5]]);
  assert.deepEqual(partition(singles,pairs,new Set([4])).units.map(u=>u.shotIds),[[0],[1,2],[3,4],[5]]);
  assert.throws(()=>partition(singles,pairs,new Set([4,5])),/group_conflict/);
});

import groups from '../../skills/storyboard/references/shot-groups.js';
test('a paired call cannot override time, location, media, axis or editorial constraints',()=>{
  const scene={no:1};
  const pair=['a','b'].map((id,i)=>({id,scene:1,duration:7,boundaryBefore:{kind:'setup_cut'},
    transitionCue:'The door opens.',shot:{cameraWork:{technique:'camera.static',reason:'Hold the doorway.'},
      videoDesign:{action:'Watch the door open.',after:'The door stays open.'},
      location:{id:'hall',revision:3,continuityGroup:'door',stateId:'day',blocking:{axis:['a','b']}}},
    moments:[{id:'first',visible:'A woman stands by the door.',beatKey:'m'+i,pictureNeed:'opening'}]}));
  const check=()=>groups.boundary(scene,pair,'en');
  assert.equal(check().seconds,14);
  pair[1].duration=7.25;
  assert.throws(check,/group_duration/);
  pair[1].duration=7;
  for(const axis of [undefined,[],['a','a']]) {
    for(const shot of pair) shot.shot.location.blocking.axis=axis;
    assert.throws(check,/group_continuity/);
  }
  for(const shot of pair) shot.shot.location.blocking.axis=['a','b'];
  for(const change of [{stateId:'night'},{id:'another-hall'},{revision:4},{blocking:{axis:['b','a']}}]) {
    const location=pair[1].shot.location;
    pair[1].shot.location={...location,...change};
    assert.throws(check,/group_continuity/);
    pair[1].shot.location=location;
  }
  for(const kind of ['editorial_cut','time_cut','duration_cut']) {
    pair[1].boundaryBefore.kind=kind;
    assert.throws(check,/group_continuity/);
  }
  pair[1].boundaryBefore.kind='setup_cut';
  pair[1].edit={in:0};
  assert.throws(check,/group_solo/);
  delete pair[1].edit;
  pair[0].videoDirection={prompt:'Hold the doorway.'};
  assert.throws(check,/group_solo/);
});

import {videoTransaction} from '../dist/video-state.js';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

test('pre-authorization grouping defers the opening ledger until the first spending transaction',t=>{
  const root=mkdtempSync(join(tmpdir(),'sf-camera-ledger-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const read=state=>state.openingSpendUsd;
  assert.equal(videoTransaction(root,read,'defer'),undefined);
  assert.equal(videoTransaction(root,read,4),4);
  assert.equal(videoTransaction(root,read,'defer'),4);
  assert.equal(videoTransaction(root,read,0),4);
});
