import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
const G=require('../../skills/storyboard/references/location-guide.js');

test('the back sheet camera turns round the target and stays inside the wall it would stand behind',()=>{
  const m={objects:[{id:'north',kind:'box',role:'wall',position:[0,4,1.5],size:[10,.2,3]}],
    cameras:{front:{position:[0,-3,1.6],target:[0,2,1.2],lensMm:24,width:1280,height:720}}};
  const {front,back}=G.panelCameras(m,{width:640,height:360});
  assert.deepEqual([front.width,front.height,back.lensMm],[640,360,24]);
  assert.ok(back.position[1]>2&&back.position[1]<3.9,'the mirrored camera (y 7) comes in front of the wall at y 3.9');
  assert.equal(back.position[2],1.6);
});

test('compare scores the guide layout a picture keeps and writes the overlay with each person outlined',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sf-guide-'));
  try{
    // A grey room guide, a person mask, a picture that keeps both and one that moves them.
    const draw=(file,boxes,bg='gray')=>execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i',`color=c=${bg}:s=320x180`,'-vf',
      boxes.map(([x,y,w,h,c])=>`drawbox=x=${x}:y=${y}:w=${w}:h=${h}:color=${c}:t=fill`).join(','),'-frames:v','1',path.join(dir,file)]);
    const room=[[0,120,320,60,'0x404040'],[40,40,90,80,'0xb0b0b0'],[200,60,60,90,'0x707070']],person=[150,50,30,110,'0xd0342c'];
    draw('guide.png',[...room,person]);draw('mask.png',[person],'black');
    draw('kept.png',[...room.map(([x,y,w,h])=>[x,y,w,h,'0x806040']),[150,50,30,110,'0x2050a0']],'0x9a8a70');
    draw('moved.png',[[0,90,320,90,'0x404040'],[150,20,120,50,'0xb0b0b0'],[20,80,60,60,'0x707070'],[260,30,30,110,'0x2050a0']],'0x9a8a70');
    const people=[{id:'mina',color:'#d0342c'}];
    const kept=G.compare(path.join(dir,'kept.png'),path.join(dir,'guide.png'),{mask:path.join(dir,'mask.png'),people,overlay:path.join(dir,'overlay.png')});
    const moved=G.compare(path.join(dir,'moved.png'),path.join(dir,'guide.png'),{mask:path.join(dir,'mask.png'),people});
    assert.ok(kept.score>.6&&moved.score<G.WARN_BELOW,`kept ${kept.score}, moved ${moved.score}`);
    assert.equal(kept.aspect.mismatch,false);
    assert.deepEqual(G.size(kept.overlay),{width:320,height:180});
    // The person's guide outline is drawn in their colour on the overlay.
    const px=execFileSync('ffmpeg',['-v','error','-i',kept.overlay,'-vf','crop=1:1:150:100','-f','rawvideo','-pix_fmt','rgb24','-']);
    assert.deepEqual([...px],[0xd0,0x34,0x2c]);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
