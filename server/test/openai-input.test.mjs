import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {exclusiveOpenAI} from '../dist/openai-input.js';

test('resource flock rejects another process and the kernel releases it on SIGKILL', {timeout:15000},async t=>{
  const dir=realpathSync(mkdtempSync(join(tmpdir(),'image-lock-')));
  const mod=new URL('../dist/openai-input.js',import.meta.url).href;
  const script=`import {exclusiveOpenAI} from `+JSON.stringify(mod)+`;
    await exclusiveOpenAI(process.argv[1],'job',async()=>{
      process.stdout.write('locked');
      await new Promise(()=>setInterval(()=>{},60000));
    });`;
  const child=spawn(process.execPath,['--input-type=module','-e',script,dir],{stdio:['ignore','pipe','pipe']});
  t.after(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');rmSync(dir,{force:true,recursive:true});});
  const [message]=await once(child.stdout,'data');
  assert.equal(message.toString(),'locked');
  await assert.rejects(exclusiveOpenAI(dir,'job',async()=>assert.fail()),/image_resource_busy/);
  const exit=once(child,'exit');child.kill('SIGKILL');await exit;
  assert.equal(await exclusiveOpenAI(dir,'job',async()=>1),1);
  assert.equal(await exclusiveOpenAI(dir,'job',async()=>2),2);
});
