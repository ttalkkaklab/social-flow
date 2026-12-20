import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {saveSearchDecision} from '../../dist/asset-research.js';

export const consent = {action:'skip',hostSearchUnavailable:true,confirmWithoutSearch:true,
  reason:'Offline fixture',userReply:'Proceed without searching for this episode.'};
export const offline = dir => saveSearchDecision(dir,consent);
const pictures = new Map();
export function research(dir, observed = 'A blue wall with evenly spaced brackets.') {
  const sources = ['red','blue','green'].map(color => {
    const image = color + '-study.png';
    if (!pictures.has(color)) pictures.set(color,execFileSync('ffmpeg',['-v','error','-f','lavfi','-i',
      'color='+color+':s=64x64','-frames:v','1','-f','image2pipe','-c:v','png','pipe:1']));
    writeFileSync(join(dir,image), pictures.get(color));
    return {url:'https://example.test/'+color,image,observed:'The surface is '+color+'.'};
  });
  return {query:'workshop wall',observed,sources};
}
