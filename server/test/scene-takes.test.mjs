import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { selectedSceneTakes } = require('../../skills/produce/references/scene-takes.js');

test('a scene generated in parts plays one pinned take per part, in board order', t => {
  const episode = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sf-takes-')));
  t.after(() => fs.rmSync(episode, {recursive:true, force:true}));
  const board = path.join(episode, 'storyboard');
  fs.mkdirSync(board);
  fs.mkdirSync(path.join(episode, '.work/video-routing'), {recursive:true});
  const shots = ['s1', 's2', 's3'].map(id => ({id, scene:1}));
  const write = structure => fs.writeFileSync(path.join(board, 'scenes.js'),
    'window.STRUCTURE=' + JSON.stringify(structure) + ';window.SCENES=' + JSON.stringify(shots) + ';');
  const pin = (part, shotIds, clip) => {
    fs.writeFileSync(path.join(board, clip), clip);
    return {sceneNo:1, part, shotIds, requestId:clip, planId:'p', clip, sha256:createHash('sha256').update(clip).digest('hex')};
  };
  const state = takes => fs.writeFileSync(path.join(episode, '.work/video-routing/state.json'), JSON.stringify({version:1, jobs:{}, selectedTakes:takes}));
  write({scenes:[{no:1, parts:[{from:'s3'}]}]});
  state({'1-B':pin('B', ['s3'], 'b.mp4'), '1-A':pin('A', ['s1', 's2'], 'a.mp4')});
  assert.deepEqual(selectedSceneTakes(board, shots).map(take => take.clip), ['a.mp4', 'b.mp4']);
  // A take of the whole scene no longer matches once the scene is generated in parts.
  state({'1':pin(undefined, ['s1', 's2', 's3'], 'whole.mp4')});
  assert.throws(() => selectedSceneTakes(board, shots), /scene_take_stale/);
  write({scenes:[{no:1}]});
  assert.equal(selectedSceneTakes(board, shots).length, 1);
});
