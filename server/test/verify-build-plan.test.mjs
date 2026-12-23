import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {realpathSync,mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
const require=createRequire(import.meta.url);
const root=path.resolve(import.meta.dirname,'../..');
const cli=path.join(root,'skills/produce/references/verify-build-plan.js');
const {verifyManifest}=require(cli);
const groups=require('../../skills/produce/references/video-groups.js');

test('grouped manifest import and direct build-plan CLI both run, continuing quality warnings while retaining input errors',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'build-plan-cli-'));
 const board=path.join(dir,'storyboard'),work=path.join(dir,'.work');
 mkdirSync(board);mkdirSync(work);
 try {
  const clip=path.join(work,'source.mp4'),voice=path.join(work,'voice.wav');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=160x90:rate=24:duration=3','-c:v','libx264','-pix_fmt','yuv420p',clip]);
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','anullsrc=r=24000:cl=mono','-t','1.88',voice]);
  const s={type:'cover',scene:1,pictureBeat:'half',duration:2,transition:'cut',narration:[{tts:'',sub:''},{tts:'',sub:''}],
   shot:{render:{mode:'generated_video'}},visual:{video:{groupPlan:{fps:30,bodyFrames:60,groups:[
    {segment:0,startFrame:0,clip,sha256:groups.hash(clip),in:.25},
    {segment:1,startFrame:30,clip,sha256:groups.hash(clip),in:1.25}
   ]}}}};
  writeFileSync(path.join(board,'scenes.js'),`window.FORMAT='youtube-long-16x9';window.PRODUCTION={mode:'full_video'};window.STORY={shotBoundaryVersion:1};`+
   `window.STRUCTURE={sequences:[{id:'q1',no:1,scenes:[1]}],scenes:[{no:1,pictureBeats:[{key:'half',sourceSpeech:{source:'He left early.',text:'He left',start:0,sentenceId:'x'}}]}]};window.SCENES=${JSON.stringify([s])};`);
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
  assert.ok(report.videoGate.warnings.some(w=>w.includes('shot_sentence_split')),'a finding that stops nothing is still shown');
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
 const paired={...item,source:realpathSync(source),pairFrames:48,cutFrame:24};
 const notes=require('../../skills/storyboard/references/observed-reads.js');
 const card=shots[0];
 card.moments=[{id:'end',beatKey:'time',visible:'The last digit.'}];
 mkdirSync(path.join(work,'scene-camera-reviews'));
 writeFileSync(notes.receipt(board,1).file,JSON.stringify({a:{basis:notes.basis(card),mediaSha256:hash,
   windows:[{momentId:'end',start:1,end:1.2}]}}));
 const single={pins:[{...item,source:realpathSync(source),shotIds:['a']}],videoWarningsApproved:true};
 assert.throws(()=>verifyManifest(work,board,shots,undefined,single),/observed_read_trim/);
 delete card.edit.out;
 card.duration=1;
 assert.throws(()=>verifyManifest(work,board,shots,undefined,single),/observed_read_trim/);
 const again={...single,pins:[{...single.pins[0],played:[{edit:{in:0,out:1}},{edit:{in:.9,out:1.3}}]}]};
 assert.equal(verifyManifest(work,board,shots,undefined,again)[source],hash);      // a joined shot plays that moment in its second stretch
 card.edit.out=1.2;
 assert.equal(verifyManifest(work,board,shots,undefined,single)[source],hash);
 card.edit.out=1;
 card.moments[0].visible='A different cue.';
 assert.equal(verifyManifest(work,board,shots,undefined,single)[source],hash);
 assert.equal(verifyManifest(work,board,shots,undefined,{pins:[paired]})[source],hash);
 assert.throws(()=>verifyManifest(work,board,shots,undefined,{pins:[{...paired,cutFrame:21}]}),/group_spans/);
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

test('a selected H3 thought uses the verified original soundtrack and rejects changed lines and receipts',t=>{
 const episode=mkdtempSync(path.join(tmpdir(),'native-thought-assembly-'));
 t.after(()=>{delete process.env.JOINED_ROWS;rmSync(episode,{recursive:true,force:true});});
 const board=path.join(episode,'storyboard'),work=path.join(episode,'.work'),store=path.join(work,'video-routing');
 mkdirSync(board);mkdirSync(path.join(store,'plans'),{recursive:true});
 const source=path.join(board,'scene.mp4');
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=160x90:rate=24:duration=1',
  '-f','lavfi','-i','sine=frequency=440:duration=1','-c:v','libx264','-c:a','aac',source]);
 const json=(file,value)=>writeFileSync(file,JSON.stringify(value));
 const id='a'.repeat(64),sha256=groups.hash(source),providerId='gateway-render';
 const line={id:'l1',speaker:'hero',delivery:'voiceover',voiceoverKind:'inner_thought',tts:'Where is it?'};
 const shot={id:'s0001',type:'cover',scene:1,duration:1,transition:'cut',visual:{video:{clip:'scene.mp4'}},
  narration:[line],shot:{render:{mode:'generated_video'}},sound:{audioSource:'video'}};
 const save=()=>writeFileSync(path.join(board,'scenes.js'),
  'window.SB_DOC={speechPlanVersion:1};window.STRUCTURE={scenes:[{no:1}]};window.SCENES='+JSON.stringify([shot])+';');
 save();
 const prompt='Private inner voice, lips still in the voice of {hero.voice}: "Where is it?"';
 const plan={id,episode,sceneNo:1,shotId:shot.id,shotIds:[shot.id],requestId:'first',tool:'astra_genai_scene',
  selection:{engine:'astra-genai',model:'minimax-h3',operation:'reference'},
  args:{model:'minimax-h3',cast:[{id:'hero',voicePath:'sample.wav'}],prompt,outputPath:board,filename:'scene.mp4'},
  sceneRequest:{shots:[{shotId:shot.id,dialogue:[{lineId:line.id,speaker:line.speaker,delivery:line.delivery,voiceoverKind:line.voiceoverKind,
   text:line.tts,speechRevision:require('../../skills/_shared/speech-contract.js').speechRevision(line)}]}]}};
 json(path.join(store,'plans',id+'.json'),plan);
 const pin={selectionKind:'user',planId:id,requestId:'first',generationId:providerId,sceneNo:1,shotIds:[shot.id],clip:'scene.mp4',sha256};
 json(path.join(store,'state.json'),{jobs:{first:{planId:id,providerId,status:'completed'}},selectedTakes:{1:pin}});
 const requestPath=source+'.original.generation.json';
 const wire={model:'minimax-h3',mode:'scene',input:{prompt}};
 json(requestPath,wire);
 const receipt={status:'completed',model:'minimax-h3',h3Stage:0,operation:'scene',videoPath:source,jobId:providerId,requestPath,
  baseUrl:'https://genai.astravision.co.kr',sha256,expected:{frames:24},native:{fps:24}};
 json(source+'.astra-genai.json',receipt);
 writeFileSync(path.join(work,'cards.tsv'),'0\tunused.wav\t0\tnone\n');
 writeFileSync(path.join(work,'segs.tsv'),[0,0,source,line.tts,line.tts].join('\t')+'\n');
 const prepare=()=>require('../../skills/produce/references/prepare-source-audio.js').prepare(work,board);
 assert.equal(prepare()[0].sourceSha256,sha256);
 const speech=()=>require('../../skills/produce/references/check-tts-quality.js').check(work,board)[source];
 assert.equal(speech(),sha256);
 // In a joined film the take in the list speaks for its shot, whatever clip the card has. Its words count, not how the line is directed now.
 mkdirSync(path.join(work,'joined'));process.env.JOINED_ROWS=path.join(work,'joined/rows.json');
 json(process.env.JOINED_ROWS,{fps:24,storyboard:board,rows:[{card:0,shot:shot.id,file:source,in:0,out:24,frames:24,used:[{file:source,in:0,out:24}]}]});
 line.acting={vocal:'Whisper.'};shot.visual.video.clip='another.mp4';save();
 assert.equal(prepare()[0].sourceSha256,sha256);
 assert.equal(speech(),sha256);
 // The speed pass checks the film again after the builder has gone. It gets past the speech, up to the proof this fixture does not have.
 delete process.env.JOINED_ROWS;json(path.join(work,'build-plan-check.json'),{storyboard:board});
 assert.throws(()=>require('../../skills/produce/references/verify-assembled.js').check(work),/checked output was replaced/);
 line.tts='A different line.';save();
 assert.throws(prepare,/scene_take_soundtrack: the take of s0001 in the join list says "hero: Where is it\?"/);
 line.tts='Where is it?';line.speaker='friend';save();
 assert.throws(prepare,/says "hero: Where is it\?", the board "friend: Where is it\?"/);
 line.speaker='hero';
 delete process.env.JOINED_ROWS;delete line.acting;line.tts='Where is it?';shot.visual.video.clip='scene.mp4';
 shot.narration=[];save();
 assert.throws(prepare,/selected dialogue differs/);
 shot.narration=[line];
 line.tts='A different line.';save();
 assert.throws(prepare,/selected dialogue differs/);
 line.tts='Where is it?';delete line.voiceoverKind;save();
 assert.throws(prepare,/selected dialogue differs/);
 line.voiceoverKind='inner_thought';line.acting={vocal:'Whisper.'};save();
 assert.throws(prepare,/selected dialogue differs/);
 delete line.acting;save();
 json(requestPath,{...wire,input:{prompt:'Old take'}});
 assert.throws(prepare,/speech_video_source_mismatch/);
 json(requestPath,wire);json(source+'.astra-genai.json',{...receipt,baseUrl:'http://localhost'});
 assert.throws(prepare,/speech_video_source_mismatch/);
});
