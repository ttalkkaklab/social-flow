import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url);
const root=path.resolve(import.meta.dirname,'../..');
const {compile}=require(path.join(root,'skills/produce/references/edit-plan.js'));
const cards='0\tvoice.wav\t0\tnone\n1\tvoice.wav\t0\tnone\n';
const scenes=()=>[{type:'cover'},{type:'points',transition:'dissolve'}];
test('contradictory, missing and malformed edits fail instead of falling back',()=>{
 assert.throws(()=>compile(scenes(),cards.replace('1\tvoice.wav\t0\tnone','1\tvoice.wav\t0\tnone\tenter=cut')),/contradicts/);
 assert.equal(compile([{},{}],cards).plan[1].transition,'cut'); // a missing transition defaults to cut (2026-10-18)
 assert.throws(()=>compile([{},{transition:'spin'}],cards),/unknown transition/);
 for(const edit of [{transitionSeconds:NaN},{in:-1},{post:'0.2'},{unknown:1},{transitionSeconds:0}]){
  const s=scenes();s[1].edit=edit;assert.throws(()=>compile(s,cards));
 }
 assert.throws(()=>compile(scenes(),cards.replace('0\tvoice.wav\t0\tnone','0\tvoice.wav\t0\tnone\tsync=1')),/Sync|sync/);
});
test('a card that plays its clip soundtrack trims with in and out; filmed sync footage and other cards do not',()=>{
 const sync=cards.replace('0\tvoice.wav\t0\tnone','0\tvoice.wav\t0\tnone\tsync=1');
 const own=()=>[{sound:{audioSource:'video'},edit:{in:1.5,out:4}},{}];
 const r=compile(own(),sync);assert.equal(r.plan[0].in,1.5);assert.match(r.cards,/sync=1,.*in=1\.5/);
 assert.throws(()=>compile([{edit:{in:1.5}},{}],sync),/Sync footage/);
 assert.throws(()=>compile([{edit:{out:4}},{}],cards),/edit\.out/);
 const short=own();short[0].edit.out=1;assert.throws(()=>compile(short,sync),/edit\.out/);
});

test('scene exits cross sequences once, override stale shot joins, and fade out the final shot', () => {
  const board = {
    STRUCTURE: {sequences:[{scenes:[7]}, {scenes:[2,5]}], scenes:[
      {no:7, exitTransition:{transition:'dissolve', transitionSeconds:.375, reason:'The two doorways overlap'}},
      {no:2, exitTransition:{transition:'dip', reason:'Night falls'}},
      {no:5, exitTransition:{transition:'dip:white', reason:'The light fills the screen'}},
    ]},
    SCENES: [7,7,2,2,5].map(scene => ({scene, type:'points', transition:'cut'})),
  };
  const manifest = board.SCENES.map((_,i) => i+'\tvoice.wav\t0\tnone').join('\n');
  const {plan} = compile(board, manifest, {final:true});
  assert.deepEqual(plan.map(p => [p.enter,p.exit,p.handle]), [
    ['cut','cut',0], ['cut','cut',.375], ['dissolve','cut',0], ['cut','black',0], ['black','white',0],
  ]);
  assert.equal(board.SCENES[2].transition,'cut');
  board.STRUCTURE.scenes[2].exitTransition = {transition:'zoom',reason:'An unfinished plan'};
  assert.throws(() => compile(board,manifest,{final:true}), /Final scene/);
});

test('a generated take keeps its internal cuts and uses the scene exit only after its final part', () => {
  const board = {
    STRUCTURE:{sequences:[{scenes:[1,2]}], scenes:[
      {no:1, parts:[{from:'s0003'}], exitTransition:{transition:'dissolve',transitionSeconds:.375}},
      {no:2, exitTransition:{transition:'end'}},
    ]},
    SCENES:['cut','dissolve','dip','cut'].map((transition, i) => ({
      id:'s000'+(i+1), scene:i === 3 ? 2 : 1, type:'points', transition,
      edit:i === 1 ? {in:.1, transitionSeconds:.4} : {},
    })),
  };
  const manifest = board.SCENES.map((_,i) => i+'\tvoice.wav\t0\tnone').join('\n');
  const {plan} = compile(board,manifest,{final:true});
  assert.deepEqual(plan.map(row => [row.enter,row.handle]), [['cut',0],['cut',0],['cut',.375],['dissolve',0]]);
  assert.equal(plan[1].in,.1);
  const entry = {transition:'jcut', transitionSeconds:.25, reason:'Hear the guard over the listener.'};
  board.STRUCTURE.scenes[0].parts[0].entryTransition = entry;
  const changed = compile(board, manifest, {final:true}).plan;
  assert.deepEqual(changed.map(row => [row.enter,row.handle]), [['cut',0],['cut',.25],['jcut',.375],['dissolve',0]]);
  const {partView} = require(path.join(root,'skills/storyboard/references/scene-parts.js'));
  assert.deepEqual(partView(board,1,'A').STRUCTURE.scenes[0].exitTransition, entry);
  assert.equal(partView(board,1,'B').STRUCTURE.scenes[0].exitTransition.transition, 'dissolve');
  // Each of these is a separate source even on older generated_video cards.
  board.SCENES[1].transition = 'dip';
  for (const visual of [{reuse:{clip:'prior.mp4'}}, {source:'screencast'}, {picture:'recording'}]) {
    for (const card of board.SCENES.slice(0,2)) {
      card.visual = visual;
      card.shot = {render:{mode:'generated_video'}};
      card.edit = {};
    }
    const edited = compile(board,manifest,{final:true}).plan;
    assert.deepEqual([edited[0].exit,edited[1].enter],['black','black']);
  }
});

test('final assembly requires each declared scene to play once in sequence order', () => {
  const structure = {sequences:[{scenes:[1,2,3]}], scenes:[
    {no:1,exitTransition:{transition:'dip'}}, {no:2,exitTransition:{transition:'cut'}}, {no:3,exitTransition:{transition:'dip:white'}},
  ]};
  for (const order of [[1,3], [1,2], [2,1,3], [1,2,1,3]]) {
    const board = {STRUCTURE:structure, SCENES:order.map(scene => ({scene}))};
    const manifest = order.map((_,i) => i+'\tvoice.wav\t0\tnone').join('\n');
    assert.throws(() => compile(board,manifest,{final:true}), /shots in declared scene order/);
    assert.doesNotThrow(() => compile(board,manifest));
  }
});

test('a moving join uses the recorded insert placement in playback order', () => {
  const board = {STRUCTURE:{sequences:[{scenes:[1,2]}],scenes:[
    {no:1,exitTransition:{transition:'dissolve'}}, {no:2,exitTransition:{transition:'end'}},
  ]},SCENES:[{scene:1},{scene:2},{type:'broll',after:0}]};
  assert.throws(() => compile(board,cards,{final:true}), /inserted recording/);
  board.SCENES = [{scene:1}, {type:'broll',after:2}, {scene:2}];
  assert.equal(compile(board,cards.replace('1\t','2\t'),{final:true}).plan[0].handle,.4);
});

test('a native scene dissolve keeps the audio boundary and uses only picture after the observed out point', () => {
  const structure = {sequences:[{scenes:[1,2]}],scenes:[
    {no:1,exitTransition:{transition:'dissolve',transitionSeconds:.375}}, {no:2,exitTransition:{transition:'end'}},
  ]};
  const board = {STRUCTURE:structure,SCENES:[
    {scene:1,edit:{in:2,out:5},sound:{audioSource:'video'}}, {scene:2,sound:{audioSource:'video'}},
  ]};
  const sync = cards.replaceAll('none\n','none\tsync=1\n');
  const {plan} = compile(board,sync,{final:true});
  assert.deepEqual(plan.map(p => [p.enter,p.handle,p.pre,p.post]),[['cut',.375,0,0],['dissolve',0,0,0]]);
  delete board.SCENES[0].edit.out;
  assert.throws(() => require(path.join(root,'skills/produce/references/edit-plan.js')).preview(board),/edit.out/);
});

test('an inserted recording owns the outgoing half of a dip at its playback position', () => {
  const board = {STRUCTURE:{sequences:[{scenes:[1,2]}],scenes:[
    {no:1,exitTransition:{transition:'dip'}}, {no:2,exitTransition:{transition:'dip:white'}},
  ]},SCENES:[{scene:1},{scene:2},{type:'broll',after:0},{type:'broll',after:1}]};
  const result = compile(board,cards,{final:true});
  assert.deepEqual(result.insertExits,{0:'black',1:'white'});
  assert.deepEqual(result.plan.map(p => [p.enter,p.exit]),[['cut','cut'],['black','cut']]);
});

test('explicit HappyWan generated cuts forbid post-production zoom while leaving still-camera and non-Wan cuts unchanged', () => {
  const wanBoard = {
    PRODUCTION: { videoModel: { engine: 'wan', model: 'happywan', resolution: '720p' } },
    STRUCTURE: { sequences: [{ scenes: [1, 2] }], scenes: [
      { no: 1, render: { mode: 'generated_video' }, exitTransition: { transition: 'cut' } },
      { no: 2, render: { mode: 'still_camera' }, exitTransition: { transition: 'end' } },
    ] },
    SCENES: [
      { id: 's0001', scene: 1, type: 'points', visual: { video: { clip: 'video/s1.mp4' } } },
      { id: 's0002', scene: 2, type: 'points', visual: { bg: 'images/s2.png' } },
    ],
  };
  // zoom=none on Wan generated video + zoom=in on still_camera passes
  assert.doesNotThrow(() => compile(wanBoard, '0\tvoice.wav\t0\tnone\n1\tvoice.wav\t0\tin\tspan=0.12\n', { final: true }));
  // Post-production card zoom or Ken Burns option on Wan generated cut is rejected
  assert.throws(() => compile(wanBoard, '0\tvoice.wav\t0\tin\n1\tvoice.wav\t0\tin\n', { final: true }), /post_zoom_forbidden/);
  assert.throws(() => compile(wanBoard, '0\tvoice.wav\t0\tnone\tspan=0.15\n1\tvoice.wav\t0\tin\n', { final: true }), /post_zoom_forbidden/);
  assert.throws(() => compile(wanBoard, '0\tvoice.wav\t0\tnone\tpan=l2r\n1\tvoice.wav\t0\tin\n', { final: true }), /post_zoom_forbidden/);
  // Post-production zoom transition out of Wan generated cut is rejected
  wanBoard.STRUCTURE.scenes[0].exitTransition = { transition: 'zoom', reason: 'Post zoom' };
  assert.throws(() => compile(wanBoard, '0\tvoice.wav\t0\tnone\n1\tvoice.wav\t0\tin\n', { final: true }), /post_zoom_forbidden/);
});

test('a joined film replaces every length and join of the board in memory, except the way out of the scene that plays last', t => {
  const {joined} = require(path.join(root,'skills/produce/references/edit-plan.js'));
  const board = () => ({
    STRUCTURE: {sequences:[{scenes:[2,1]}], scenes:[
      {no:1, exitTransition:{transition:'dip'}}, {no:2, exitTransition:{transition:'dissolve', transitionSeconds:.4}, parts:[{from:'s2', entryTransition:{transition:'jcut'}}]},
    ]},
    SCENES: [2,2,1].map((scene,i) => ({id:'s'+(i+1), scene, duration:5, transition:'dissolve', sound:{audioSource:'video'}, edit:{in:1,out:4}})),
  });
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(),'joined-rows-')),'rows.json');
  t.after(() => {delete process.env.JOINED_ROWS; fs.rmSync(path.dirname(file),{recursive:true});});
  fs.writeFileSync(file,JSON.stringify({fps:24, rows:[0,1,2].map(card => ({card, in:12, out:36, frames:48}))}));
  assert.deepEqual(joined(board()), board());
  process.env.JOINED_ROWS = file;
  const film = joined(board()), manifest = [0,1,2].map(i => i+'\tvoice.wav\t0\tnone\tsync=1').join('\n');
  assert.deepEqual(film.SCENES.map(s => [s.duration,s.edit.in,s.edit.out]), [[2,.5,1.5],[2,.5,1.5],[2,.5,1.5]]);
  const result = compile(film,manifest,{final:true});
  assert.deepEqual(result.plan.map(p => [p.enter,p.handle]), [['cut',0],['cut',0],['cut',0]]);
  assert.equal(result.ending,'dip');
  // What the card says about its clip is not true of another take in the list.
  const dir = path.dirname(file), clips = board();
  for (const name of ['card.mp4','other.mp4']) fs.writeFileSync(path.join(dir,name), name);
  for (const s of clips.SCENES) s.visual = {video:{clip:'card.mp4', speechBinding:{mode:'native'}}};
  fs.writeFileSync(file,JSON.stringify({fps:24, storyboard:dir, rows:['card.mp4','other.mp4'].map((name,card) => ({card, file:path.join(dir,name), in:0, out:24, frames:24}))}));
  assert.deepEqual(joined(clips).SCENES.slice(0,2).map(s => s.visual.video), [{clip:'card.mp4', speechBinding:{mode:'native'}}, {clip:'other.mp4'}]);
});
