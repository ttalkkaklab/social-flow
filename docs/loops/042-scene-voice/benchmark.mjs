// Pass character voice WAVs from multiple projects. Fixtures stay in a temporary directory.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {checkVoiceReplay} from '../../../server/dist/voice-replay.js';
const work=fs.mkdtempSync(path.join(os.tmpdir(),'scene-voice-benchmark-'));
const run=(args)=>execFileSync('ffmpeg',['-nostdin','-v','error','-y',...args]);
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const digestSet=new Set(), samples=[];
for(const file of process.argv.slice(2)) {
  const digest=sha(file);
  if(digestSet.has(digest)) continue;
  const seconds=Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',file]));
  if(seconds<3.5) continue;
  digestSet.add(digest);
  samples.push(file);
}
if(samples.length<2) throw new Error('Supply at least two distinct speech samples of at least 3.5 seconds.');
let tp=0,tn=0,fp=0,fn=0;
try {
  for(const [i,file] of samples.entries()) {
    const ref=path.join(work,'reference.wav'),clip=path.join(work,'take.m4a');
    run(['-i',file,'-t','2','-ar','16000','-ac','1',ref]);
    const reference={speaker:'target',audioIndex:1,path:ref,sha256:sha(ref)};
    const cases=[
      ['full',ref,'volume=0.55,adelay=375:all=1,apad=pad_dur=0.4',true],
      ['excerpt',ref,'atrim=start=0.37:duration=1.09,asetpts=PTS-STARTPTS,highpass=f=180,volume=0.65,adelay=612:all=1,apad=pad_dur=0.5',true],
      ['different recording',samples[(i+1)%samples.length],'atrim=duration=2',false],
      ['same recording disjoint time',file,'atrim=start=2.1:duration=1.3,asetpts=PTS-STARTPTS',false],
    ];
    for(const [label,source,filter,positive] of cases) {
      run(['-i',source,'-af',filter,'-c:a','aac','-b:a','48k',clip]);
      const result=checkVoiceReplay(clip,[reference]);
      const seen=result.status==='possible_reference_replay';
      if(result.status==='unmeasured') {if(positive)fn++;else fp++;}
      else if(positive) {if(seen)tp++;else fn++;}
      else {if(seen)fp++;else tn++;}
      if(seen!==positive || result.status==='unmeasured') console.log(path.basename(path.dirname(file)),label,result.status);
    }
  }
  const accuracy=(tp+tn)/(tp+tn+fp+fn);
  console.log(JSON.stringify({recordings:samples.length,tp,tn,fp,fn,accuracy}));
  process.exitCode=accuracy>=0.95?0:1;
} finally {fs.rmSync(work,{force:true,recursive:true});}
