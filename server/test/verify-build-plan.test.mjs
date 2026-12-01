import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
const require=createRequire(import.meta.url);
const root=path.resolve(import.meta.dirname,'../..');
const cli=path.join(root,'skills/produce/references/verify-build-plan.js');
const {verifyManifest}=require(cli);
const video=require('../../skills/produce/references/assembly-video-gate.js');
const groups=require('../../skills/produce/references/video-groups.js');

test('grouped manifest import and direct build-plan CLI both run, continuing quality warnings while retaining input errors',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'build-plan-cli-'));
 const board=path.join(dir,'storyboard'),work=path.join(dir,'.work');
 mkdirSync(board);mkdirSync(work);
 try {
  const clip=path.join(work,'source.mp4'),voice=path.join(work,'voice.wav');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=160x90:rate=24:duration=3','-c:v','libx264','-pix_fmt','yuv420p',clip]);
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','anullsrc=r=24000:cl=mono','-t','1.88',voice]);
  const s={type:'cover',duration:2,transition:'cut',narration:[{tts:'',sub:''},{tts:'',sub:''}],
   shot:{render:{mode:'generated_video'}},visual:{video:{groupPlan:{fps:30,bodyFrames:60,groups:[
    {segment:0,startFrame:0,clip,sha256:groups.hash(clip),in:.25},
    {segment:1,startFrame:30,clip,sha256:groups.hash(clip),in:1.25}
   ]}}}};
  writeFileSync(path.join(board,'scenes.js'),`window.FORMAT='youtube-long-16x9';window.PRODUCTION={mode:'full_video'};window.SCENES=${JSON.stringify([s])};`);
  writeFileSync(path.join(work,'cards.tsv'),'0\tvoice.wav\t2\tnone\n');
  const rows=`0\t0\t${clip}\t\t\n0\t1\t${clip}\t\t\n`;
  writeFileSync(path.join(work,'segs.tsv'),rows);
  const source=readFileSync(path.join(board,'scenes.js'));
  const run=()=>spawnSync(process.execPath,['--trace-warnings',cli,work,board],{encoding:'utf8',env:{...process.env,W:'160',H:'90',BURN:'1',OUTRO:'0'}});
  // The old implementation passes this API check but fails in the fresh CLI process.
  assert.equal(Object.keys(verifyManifest(work,board,[s],'youtube-long-16x9')).length,1);
  let result=run();
  assert.equal(result.status,0,result.stderr);
  assert.doesNotMatch(result.stderr,/is not a function|circular dependency|Video checks need HITL/);
  const report=JSON.parse(readFileSync(path.join(work,'build-plan-check.json')));
  assert.equal(report.videoGate.approved,false);
  assert.equal(report.videoGate.continueWithWarnings,true);
  assert.equal(report.groupPlans[0].groups.length,2);

  assert.deepEqual(readFileSync(path.join(board,'scenes.js')),source);
  const staleCast = `window.SB_DOC={characters:[{id:'existing-speaker',tts:{}}]};`;
  writeFileSync(path.join(board,'scenes.js'),source + staleCast);
  result=run();
  assert.equal(result.status,0,result.stderr);
  const warnings=JSON.parse(readFileSync(path.join(work,'source-voice-warnings.json')));
  assert.equal(warnings.sourceAudioOnly,true);
  assert.ok(warnings.warnings.some(w=>w.includes('existing-speaker')));
  const spoken={...s,narration:[{tts:'New speech',speaker:'existing-speaker'}]};
  writeFileSync(path.join(board,'scenes.js'),`window.SCENES=${JSON.stringify([spoken])};`+staleCast);
  result=run();
  assert.equal(result.status,1);
  assert.match(result.stderr,/tts/);
  writeFileSync(path.join(board,'scenes.js'),source);
  writeFileSync(path.join(work,'segs.tsv'),rows.replace('0\t1\t','0\t0\t'));
  result=run();
  assert.equal(result.status,1);
  assert.match(result.stderr,/manifest source\/order differs/);
  assert.doesNotMatch(result.stderr,/is not a function|circular dependency|Video checks need HITL/);
 } finally {rmSync(dir,{recursive:true,force:true});}
});

test('existing synchronized soundtrack tolerates incomplete cast metadata but still rejects changed media',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'build-source-audio-'));
 const board=path.join(dir,'storyboard'),work=path.join(dir,'.work');
 mkdirSync(board);mkdirSync(work);
 try {
  const clip=path.join(work,'source.mp4');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=160x90:rate=30:duration=1','-f','lavfi','-i','sine=frequency=440:duration=1','-c:v','libx264','-c:a','aac',clip]);
  const s={id:'s0001',type:'cover',duration:1,transition:'cut',sound:{audioSource:'video'},
   narration:[{tts:'Existing line',speaker:'speaker'}],shot:{render:{mode:'generated_video'}},visual:{video:{clip}}};
  writeFileSync(path.join(board,'scenes.js'),`window.FORMAT='youtube-long-16x9';window.PRODUCTION={mode:'full_video'};window.SB_DOC={characters:[{id:'speaker',tts:{}}]};window.SCENES=${JSON.stringify([s])};`);
  writeFileSync(path.join(work,'cards.tsv'),'0\tunused.wav\t0\tnone\tsync=1\n');
  writeFileSync(path.join(work,'segs.tsv'),`0\t0\t${clip}\tExisting line\tExisting line\n`);
  require('../../skills/produce/references/prepare-source-audio.js').prepare(work,board);
  const run=()=>spawnSync(process.execPath,[cli,work,board],{encoding:'utf8'});
  let result=run();
  assert.equal(result.status,0,result.stderr);
  assert.equal(JSON.parse(readFileSync(path.join(work,'source-voice-warnings.json'))).sourceAudioOnly,true);
  const extraction=JSON.parse(readFileSync(path.join(work,'source-audio.json')));
  extraction[0].sourceSha256='0'.repeat(64);
  writeFileSync(path.join(work,'source-audio.json'),JSON.stringify(extraction));
  result=run();
  assert.equal(result.status,1);
  assert.match(result.stderr,/stale source soundtrack extraction/);
 } finally {rmSync(dir,{recursive:true,force:true});}
});

test('card assembly honors the selected scene once across observed source intervals',t=>{
 const episode=mkdtempSync(path.join(tmpdir(),'selected-assembly-'));
 t.after(()=>rmSync(episode,{recursive:true,force:true}));
 const board=path.join(episode,'storyboard'),work=path.join(episode,'.work'),store=path.join(work,'video-routing');
 mkdirSync(board);mkdirSync(store,{recursive:true});
 const source=path.join(board,'chosen.mp4');
 writeFileSync(source,'chosen bytes');writeFileSync(path.join(board,'later.mp4'),'new bytes');
 const hash=groups.hash(source);
 const shots=['a','b'].map((id,i)=>({id,scene:1,edit:{in:i,out:i+1},sound:{audioSource:'video'},visual:{video:{clip:'chosen.mp4'}}}));
 const item={sceneNo:1,shotIds:['a','b'],requestId:'earlier',clip:'chosen.mp4',sha256:hash,nativeSpeechShotIds:['a']};
 writeFileSync(path.join(store,'state.json'),JSON.stringify({selectedTakes:{1:item}}));
 writeFileSync(path.join(work,'segs.tsv'),shots.map((_,i)=>[i,0,source,'',''].join('\t')).join('\n'));
 assert.equal(verifyManifest(work,board,shots)[source],hash);
 delete shots[0].sound;
 assert.throws(()=>verifyManifest(work,board,shots),/scene_take_soundtrack/);
 shots[0].sound={audioSource:'video'};
 shots[0].visual={clip:'chosen.mp4',renderedFile:'later.mp4'};
 const manifest=path.join(work,'segs.tsv'),rows=readFileSync(manifest,'utf8');
 writeFileSync(manifest,rows.replace(source,path.join(board,'later.mp4')));
 assert.throws(()=>verifyManifest(work,board,shots),/scene_take_mismatch/);
 delete shots[0].visual.renderedFile;
 writeFileSync(manifest,rows);
 assert.equal(verifyManifest(work,board,shots)[source],hash);
 shots[1].visual.video.clip='later.mp4';
 assert.throws(()=>verifyManifest(work,board,shots),/scene_take_mismatch/);
 const receipt=(file,level,jobId,parent)=>writeFileSync(file+'.astra-genai.json',JSON.stringify({
   operation:level?'h3-upscale':'scene',model:'minimax-h3',baseUrl:'https://genai.astravision.co.kr',
   videoPath:file,h3Stage:level,jobId,sourceJobId:parent,sha256:groups.hash(file),status:'completed'}));
 const finish=path.join(board,'chosen.level1.mp4');
 writeFileSync(finish,'finished bytes');receipt(source,0,'draft');
 shots[1].visual.video.clip='chosen.level1.mp4';
 writeFileSync(manifest,rows.split('\n').map((line,i)=>i===1?line.replace(source,finish):line).join('\n'));
 receipt(finish,1,'upscale','another-draft');
 assert.throws(()=>verifyManifest(work,board,shots),/scene_take_mismatch/);
 receipt(finish,1,'upscale','draft');
 assert.equal(verifyManifest(work,board,shots)[finish],groups.hash(finish));
 writeFileSync(manifest,rows);
 shots[1].visual.video.clip='chosen.mp4'; shots[1].edit.in=0;
 assert.throws(()=>verifyManifest(work,board,shots),/scene_take_intervals/);
});
