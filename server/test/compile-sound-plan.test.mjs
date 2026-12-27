import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { afterEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const compiler = fileURLToPath(new URL('../../skills/produce/references/compile-sound-plan.js', import.meta.url));
const roots = [];
afterEach(() => { while (roots.length) rmSync(roots.pop(), { recursive: true, force: true }); });

function room() {
  const root = mkdtempSync(join(tmpdir(), 'sound-plan-'));
  roots.push(root);
  const board = join(root, 'storyboard'), work = join(root, '.work'), channel = join(root, 'channel');
  mkdirSync(board); mkdirSync(work); mkdirSync(join(channel, 'assets/audio/sfx'), { recursive: true });
  mkdirSync(join(channel, 'assets/audio/bgm'), { recursive: true });
  return { root, board, work, channel };
}
function run(paths) {
  return spawnSync(process.execPath, [compiler, join(paths.board, 'scenes.js'), paths.work, paths.channel], { encoding: 'utf8' });
}

describe('compile-sound-plan', () => {

  it('reports a scene with no music decision and a cue file this episode never generated, and still compiles', () => {
    const p = room();
    writeFileSync(join(p.work, 'bgm-tense.wav'), 'copied from another episode');
    writeFileSync(join(p.board, 'scenes.js'), `window.STORY={authoring:"story-first"};
window.STRUCTURE={sequences:[{id:"q1",scenes:[1,2]}],scenes:[{no:1,music:{decision:"score",reason:"r",span:"a"}},{no:2}]};
window.MUSIC={tense:{prompt:"low strings"},$timeline:[{id:"a",cue:"tense",start:{shotId:"s0001",atSeconds:0},end:{shotId:"s0001",atSeconds:"end"}}]};
window.SCENES=[{id:"s0001",type:"points",scene:1},{id:"s0002",type:"points",scene:2}];\n`);
    let result = run(p);
    assert.equal(result.status, 0, result.stderr);
    let { warnings } = JSON.parse(result.stdout);
    assert.equal(warnings.length, 2, JSON.stringify(warnings));
    assert.match(warnings[0], /1 scene\(s\) have no music decision \(scenes 2\)/);
    assert.match(warnings[1], /music cue "tense".*no generation receipt in this episode/);
    // The same bytes with a music_execute receipt in this episode are this episode's cue.
    mkdirSync(join(p.work, 'music-routing'));
    writeFileSync(join(p.work, 'music-routing/state.json'), JSON.stringify({ jobs: { a: { output: {
      sha256: createHash('sha256').update('copied from another episode').digest('hex') } } } }));
    result = run(p); ({ warnings } = JSON.parse(result.stdout));
    assert.equal(warnings.length, 1, JSON.stringify(warnings));
    assert.match(warnings[0], /no music decision/);
  });

  it('reports a film decided dry as a note, not a warning', () => {
    const p = room();
    writeFileSync(join(p.board, 'scenes.js'), `window.STORY={authoring:"story-first"};
window.STRUCTURE={sequences:[{id:"q1",scenes:[1]}],scenes:[{no:1,music:{decision:"none",reason:"The room is enough"}}]};
window.SCENES=[{id:"s0001",type:"points",scene:1}];\n`);
    const result = run(p);
    assert.equal(result.status, 0, result.stderr);
    const { warnings, notes } = JSON.parse(result.stdout);
    assert.deepEqual([warnings, notes.length], [[], 1]);
  });

  it('rejects another cue from this episode and binds the chosen ACE take to its downloaded bytes', () => {
    const p=room(), file=join(p.work,'bgm-threat.wav'), sha256=createHash('sha256').update('farewell').digest('hex');
    const anchor={shotId:'s0001',atSeconds:0}, music={threat:{direction:{mood:'dread'}},$timeline:[
      {id:'approach',cue:'threat',start:anchor,end:{...anchor,atSeconds:'end'}}]};
    const save=()=>writeFileSync(join(p.board,'scenes.js'),'window.SCENES=[{id:"s0001",scene:1}];window.MUSIC='+JSON.stringify(music)+';');
    writeFileSync(file,'farewell'); mkdirSync(join(p.work,'music-routing'));
    writeFileSync(join(p.work,'music-routing/state.json'),JSON.stringify({jobs:{a:{assetId:'farewell',status:'completed',output:{sha256}}}}));
    save(); assert.match(run(p).stderr,/registered to farewell/);
    writeFileSync(join(p.board,'chosen.flac'),'threat');
    music.threat.recording={songId:'so_threat',file:'chosen.flac',sha256:createHash('sha256').update('threat').digest('hex')};
    save(); const ok=run(p);assert.equal(ok.status,0,ok.stderr);
    const [used]=JSON.parse(readFileSync(join(p.work,'music-timeline.json'))).spans;
    assert.equal(used.songId,'so_threat');assert.equal(realpathSync(used.file),realpathSync(join(p.board,'chosen.flac')));
    writeFileSync(join(p.board,'chosen.flac'),'farewell');assert.match(run(p).stderr,/Selected ACE file changed/);
  });

  it('never fills an undecided story with a default bed and refuses spans that contradict an explicit dry scene', () => {
    const p=room(), save=music=>writeFileSync(join(p.board,'scenes.js'),
      'window.STORY={authoring:"story-first"};window.SCENES=[{scene:1,id:"s0001"}];'+
      'window.STRUCTURE={sequences:[{scenes:[1]}],scenes:[{no:1'+(music?',music:{decision:"none"}':'')+'}]};'+(music?'window.MUSIC='+JSON.stringify(music)+';':''));
    save(); const ok=run(p);assert.equal(ok.status,0,ok.stderr);
    assert.deepEqual(JSON.parse(readFileSync(join(p.work,'music-timeline.json'))).spans,[]);
    writeFileSync(join(p.board,'scenes.js'),'window.STORY={authoring:"story-first"};window.SCENES=[{id:"s0001",scene:1}];');
    assert.equal(run(p).status,0);
    assert.deepEqual(JSON.parse(readFileSync(join(p.work,'music-timeline.json'))).spans,[]);
    save({noise:{},$timeline:[{id:'game',cue:'noise',start:{shotId:'s0001',atSeconds:0},end:{shotId:'s0001',atSeconds:'end'}}]});
    const conflict=run(p);assert.notEqual(conflict.status,0);assert.match(conflict.stderr,/disagrees/);
  });

  it('keeps markerless legacy manifests byte-identical', () => {
    const p = room();
    writeFileSync(join(p.board, 'scenes.js'), 'window.SCENES=[{type:"cover"}];\n');
    for (const file of ['bgm.tsv', 'sfx.tsv', 'amb.tsv', 'silence.tsv', 'sound.env'])
      writeFileSync(join(p.work, file), 'stale\n');
    const result = run(p);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { changed: false, reason: 'no extended sound fields', removed: [], warnings: [] });
    for (const file of ['bgm.tsv', 'sfx.tsv', 'amb.tsv', 'silence.tsv', 'sound.env'])
      assert.equal(readFileSync(join(p.work, file), 'utf8'), 'stale\n', file);
    assert.equal(existsSync(join(p.work, 'sound-plan.json')), false);
  });

  it('omits old scene effects while compiling music silence and mix settings', () => {
    const p = room();
    writeFileSync(join(p.channel, 'assets/audio/sfx/whoosh.wav'), 'sfx');
    writeFileSync(join(p.work, 'bgm-tense.wav'), 'music');
    writeFileSync(join(p.board, 'scenes.js'), `
window.MUSIC={
  $mix:{targetLufs:-14,truePeakDbtp:-1,bedSeparationLu:10,minimumSeparationLu:4,
    cueCrossfadeSeconds:2,hook:{attenuationLu:6,releaseSeconds:2},
    ducking:{ratio:8,attackMs:20,releaseMs:250},endingFadeSeconds:2.2,silenceRampSeconds:0.3},
  tense:{prompt:"low strings"}
};
window.SFX={whoosh:{asset:"whoosh"}};
window.SCENES=[{type:"cover",duration:5,narration:[{tts:"a"}],sound:{
  cue:"tense",effects:[{sfx:"whoosh",atSeconds:1.25,intensity:"subtle"}],
  silence:[{startSeconds:2,endSeconds:2.8,scope:"music"}]
}}];
`);
    const result = run(p);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).changed, true);
    assert.equal(readFileSync(join(p.work, 'bgm.tsv'), 'utf8'), `0\t${join(p.work, 'bgm-tense.wav')}\n`);
    assert.equal(existsSync(join(p.work, 'sfx.tsv')), false);
    assert.match(result.stderr, /omitted 1 untagged scene effect/);
    assert.equal(readFileSync(join(p.work, 'silence.tsv'), 'utf8'), '0\t2\t2.8\tmusic\n');
    const env = readFileSync(join(p.work, 'sound.env'), 'utf8');
    assert.match(env, /\$\{FINAL_LUFS:=-14\}/);
    assert.match(env, /\$\{DUCK_RELEASE:=250\}/);
  });

  it('ends an existing room bed before a generated shot and skips that shot’s ambient asset', () => {
    const p = room();
    const roomTone = join(p.channel, 'assets/audio/sfx/room.wav');
    writeFileSync(roomTone, 'room tone');
    writeFileSync(join(p.board, 'scenes.js'), `window.SCENES=[
      { id:'s1', sound:{ ambience:'room' } },
      { id:'insert', type:'broll', shot:{ render:{ mode:'generated_video' } } },
      { id:'s2', shot:{ render:{ mode:'generated_video' } }, sound:{ ambience:'missing-rain' } },
      { id:'s3', sound:{ audioSource:'video' } }
    ];`);
    const result = run(p);
    assert.equal(result.status, 0, result.stderr);
    const rows = readFileSync(join(p.work, 'amb.tsv'), 'utf8').trim().split('\n');
    assert.match(rows[0], /^0\t.*room\.wav$/);
    assert.deepEqual(rows.slice(1), ['2\t-']);
  });

});

it('compiles audience events exactly once, rejects stale media and cleans the owned plan', async () => {
  const {boardClock} = (await import('../../skills/storyboard/references/audience-effects.js')).default;
  const p = room(), asset = join(p.channel,'assets/audio/sfx/bend.wav');
  writeFileSync(asset,'tone');
  const cue = {id:'smile',sfx:'bend',audience:{intent:'relief'},trigger:'shoulder drops',description:'pulse slows',
    atSeconds:1.4,end:{shotId:'s0002',atSeconds:0.4},fadeOutSeconds:0.1,delivery:'auto'};
  const shots = [{id:'s0001',type:'cover',duration:3,edit:{in:0.8},sound:{effects:[cue]}},{id:'s0002',type:'points',duration:2}];
  const save = () => writeFileSync(join(p.board,'scenes.js'),'window.SCENES='+JSON.stringify(shots));
  cue.audience.timingBasis=boardClock({SCENES:shots},p.board,p.channel).basis('s0001',cue,'s0002');save();
  const compiled = run(p); assert.equal(compiled.status,0,compiled.stderr);
  const filename = join(p.work,'sfx-spans.json'), plan=JSON.parse(readFileSync(filename));
  assert.equal(plan.spans.length,1); assert.equal(plan.spans[0].start.atSeconds,1.4);
  assert.equal(existsSync(join(p.work,'sfx.tsv')),false);
  writeFileSync(asset,'new tone');assert.match(run(p).stderr,/audience_timing_stale/);writeFileSync(asset,'tone');
  shots[0].sound.effects.push(null);save();assert.match(run(p).stderr,/s0001 sound.effects\[1\] must be an effect object/);shots[0].sound.effects.pop();
  cue.delivery='input'; save(); assert.match(run(p).stderr,/audience_delivery_conflict/);
  cue.delivery='post'; shots[1].duration=3;save();assert.match(run(p).stderr,/audience_timing_stale/);
  shots[0].sound.effects=[];save();assert.equal(run(p).status,0);assert.equal(existsSync(filename),false);
});

it('imports a musical audience accent from ACE and invalidates placement on a changed recording', async () => {
  const {boardClock,patch} = (await import('../../skills/storyboard/references/audience-effects.js')).default;
  const p = room(), audio = join(p.board,'accent.wav');
  writeFileSync(audio,'accepted bytes');
  const recording={songId:'so_accent',file:'accent.wav',sha256:createHash('sha256').update('accepted bytes').digest('hex')};
  const b={STORY:{audienceSoundVersion:1},SCENES:[{id:'s0001',duration:2}]};
  patch(b,p.board,{sfxEntries:{hit:{prompt:'One dry pluck'}},audienceEffects:[{op:'plan',shotId:'s0001',id:'shock',sfx:'hit',source:'ace',intent:'Recognize the face',trigger:'Eyes meet',description:'One dry pluck'}]});
  const e=b.SCENES[0].sound.effects[0];
  const inspect=()=>boardClock(b,p.board,p.channel).row('s0001',e);
  assert.equal(inspect().source.available,false);
  patch(b,p.board,{sfxEntries:{hit:{prompt:'One dry pluck',recording}}});
  const row=inspect();
  assert.equal(row.source.songId,'so_accent');
  assert.equal(row.source.sha256,recording.sha256);
  writeFileSync(audio,'other bytes');
  assert.throws(inspect,/Selected ACE file changed/);
  writeFileSync(audio,'accepted bytes');
  const lyria={...recording,provider:'lyria',model:'lyria-4',songId:'interaction-1'};
  patch(b,p.board,{sfxEntries:{hit:{prompt:'One dry pluck',recording:lyria}}});
  assert.equal(inspect().source.provider,'lyria');
  writeFileSync(audio,'changed Lyria take');
  assert.throws(inspect,/Selected Lyria file changed/);
});
