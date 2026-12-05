// Run with distinct spoken recordings. Each test compares the same two-second interval.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {compareSuppliedTrack} from '../../../server/dist/voice-replay.js';

const sources=process.argv.slice(2);
if (sources.length<2) throw new Error('Supply at least two different speech recordings.');
const tmp=mkdtempSync(path.join(os.tmpdir(),'supplied-voice-'));
const encode=(source,filter,file)=>execFileSync('ffmpeg',['-y','-nostdin','-v','error','-i',source,
  '-vn','-af',filter,'-ar','24000','-ac','1',file]);
const rows=[];
try {
  const recordings=sources.map((source,i)=>{
    const wav=path.join(tmp,i+'.wav');
    encode(source,'atrim=start=0.4:duration=2,asetpts=PTS-STARTPTS,apad,atrim=duration=2',wav);
    return wav;
  });
  for (const [i,reference] of recordings.entries()) {
    for (const [name,input,filter,expected] of [
      ['re-encoded',reference,'anull',true],['gain',reference,'volume=0.45',true],
      ['wrong recording',recordings[(i+1)%recordings.length],'anull',false],
      ['missing interval',reference,"volume=0:enable='between(t,0.5,1.3)'",false],
      ['delayed performance',reference,'adelay=250,atrim=duration=2',false],
    ]) {
      const out=path.join(tmp,'take.m4a');
      encode(input,filter,out);
      const result=compareSuppliedTrack(out,reference);
      rows.push({recording:i+1,name,expected,status:result.status});
    }
  }
  const correct=rows.filter(r=>r.status===(r.expected?'supplied_waveform_consistent':'supplied_track_differs')).length;
  console.log(JSON.stringify({recordings:sources.length,cases:rows.length,correct,rows},null,2));
} finally {rmSync(tmp,{recursive:true,force:true});}
