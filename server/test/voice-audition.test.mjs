import { setupProject } from './workflow-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);

process.env.ELEVENLABS_API_KEY = 'test-key-never-sent';
const { voiceAuditionSchema, manageVoiceAudition } = await import('../dist/voice-audition.js');
const { pcmToWav } = await import('../dist/media-utils.js');
const candidates = ['voice-one', 'voice-two', 'voice-three'].map((voiceId, i) => ({
  label: `Candidate ${i + 1}`, reason: 'Matches the character',
  tts: { engine: 'elevenlabs', model: 'eleven_v4', voiceId, language: 'ko', speed: 1, stability: 0.5, similarity: 0.8 },
}));
const call = args => manageVoiceAudition(voiceAuditionSchema.parse(args));

async function fixture(fn) {
  const dir = mkdtempSync(path.join(tmpdir(), 'voice-audition-'));
  const identityPath = path.join(dir, 'identity.md');
  const original = '# Mina\n\n```json\n' + JSON.stringify({ character: { id: 'mina', name: 'Mina' } }) + '\n```\n';
  writeFileSync(identityPath, original);
  const oldFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    const wav = pcmToWav(Buffer.alloc(24000 * 2, calls.length), 24000, 1);
    return new Response(wav, { headers: { 'content-type': 'audio/wav', 'character-cost': '10' } });
  };
  try { await fn({ dir, identityPath, original, calls, create: () => call({ action: 'create', identityPath, sampleText: '괜찮아. 내가 옆에 있어.', candidates, acting: { direction: 'reassuring', tags: ['sigh'] } }) }); }
  finally { globalThis.fetch = oldFetch; rmSync(dir, { recursive: true, force: true }); }
}

test('one candidate is the character sample: generated and set at once', async () => fixture(async ({ identityPath, calls }) => {
  const draft = await call({ action: 'plan', identityPath });
  assert.deepEqual(draft.sheetSampleModel, { engine: 'elevenlabs', model: 'eleven_v4' });
  const local = { ...candidates[0], tts: { engine: 'mlx-audio', model: 'voxcpm2', voiceId: 'default', language: 'ko', speed: 1 } };
  await assert.rejects(call({ action: 'create', identityPath, sampleText: 'Hello there', candidates: [local] }), /character_sheet_sample_provider/);
  assert.equal(calls.length, 0);
  const sample = await call({ action: 'create', identityPath, sampleText: '괜찮아. 내가 옆에 있어.', candidates: [candidates[0]] });
  assert.equal(calls.length, 1);
  const body = JSON.parse(readFileSync(identityPath, 'utf8').match(/```json\s*\n([\s\S]*?)```/)[1]);
  assert.equal(body.tts.voiceId, 'voice-one');
  assert.equal(body.voiceSelection.candidateId, '1');
  assert.deepEqual(readFileSync(sample.voicePath), readFileSync(sample.sample.audioPath));
  assert.equal(readFileSync(path.join(path.dirname(identityPath), 'sample.txt'), 'utf8').trim(), '괜찮아. 내가 옆에 있어.');
  await assert.rejects(call({ action: 'select', auditionPath: sample.auditionPath, candidateId: '1', userSelection: '1' }), /three-voice/);
}));

test('an operator-registered default audition retains its sample lineage through an episode retake and attachment', async t=>{
 const {config}=await import('../dist/config.js');const {manageSpeech}=await import('../dist/speech.js');
 const {routeSpeech}=await import('../dist/tts-routing.js');
 const root=mkdtempSync(path.join(tmpdir(),'voice-registration-')),folder=path.join(root,'assets/characters/hero');mkdirSync(folder,{recursive:true});
 setupProject(root);
 t.after(()=>rmSync(root,{recursive:true,force:true}));writeFileSync(path.join(root,'profile.md'),'# Channel');
 const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),identityPath=path.join(folder,'identity.md');
 const example=readFileSync(new URL('../../skills/channel/references/character-identity-example.md',import.meta.url),'utf8');
 const doc=JSON.parse(example.match(/```json\s*\n([\s\S]*?)```/)[1]);
 const oldFetch=globalThis.fetch,key=config.astraGenaiApiKey;config.astraGenaiApiKey='fixture';let calls=0;
 t.after(()=>{globalThis.fetch=oldFetch;config.astraGenaiApiKey=key;});
 globalThis.fetch=async()=>{calls++;return new Response(pcmToWav(Buffer.alloc(1600),8000,1));};
 const originalVoice={engine:'astra-genai',model:'voxcpm2',voiceId:'default',speed:1,language:'ko',voiceDirection:'Warm clear Korean voice.'};
 // A pre-existing gateway sheet can still retake and register its voice.
 writeFileSync(identityPath,'# Hero\n```json\n'+JSON.stringify({...doc,tts:originalVoice})+'\n```');
 writeFileSync(path.join(folder,'voice.wav'),pcmToWav(Buffer.alloc(1600),8000,1));
 const sample=await call({action:'create',identityPath,sampleText:'Hello there',candidates:[{label:'Hero',reason:'Chosen sample',tts:originalVoice}]});
 const binding={action:'bind_registered',identityPath,expectedIdentitySha256:hash(readFileSync(identityPath)),registeredVoiceId:'operator-hero',userSelection:'Operator registered this selected WAV as operator-hero'};
 await assert.rejects(call({...binding,expectedIdentitySha256:'0'.repeat(64)}),/voice_registration_stale/);
 assert.equal(voiceAuditionSchema.safeParse({...binding,registeredVoiceId:'default'}).success,false);
 const registered=await call(binding);assert.equal(calls,1);assert.equal(registered.tts.voiceId,'operator-hero');
 const audition=JSON.parse(readFileSync(sample.auditionPath,'utf8'));assert.equal(audition.candidates[0].tts.voiceId,'default');
 const handoff=require('../../skills/channel/references/character-sheet.js').handoff(identityPath);
 assert.equal(handoff.voiceReference.sha256,sample.sample.audioSha256);assert.equal(handoff.voiceReference.tts.voiceId,'operator-hero');
 const target=path.join(root,'episodes/one/storyboard');mkdirSync(target,{recursive:true});
 const board={SB_DOC:{speechPlanVersion:1,characters:[handoff]},SCENES:[{id:'s1',narration:[{id:'l1',speaker:'hero',delivery:'voiceover',tts:'Hello'}]}]};
 writeFileSync(path.join(target,'scenes.js'),Object.entries(board).map(([k,v])=>`window.${k}=${JSON.stringify(v)};`).join('\n'));
 const plan=manageSpeech({path:target,action:'plan_audio',lineId:'l1'}).audioPlans[0];
 assert.equal(plan.generation.voice,'operator-hero');
 const generation={...plan.generation,outputPath:path.join(root,'episodes/one/speech'),filename:'take.wav'};
 const result=await routeSpeech({action:'execute',generator:plan.generator,generation,requestId:'registered-take'});assert.equal(result.success,true);
 const attached=manageSpeech({path:target,action:'attach_audio',lineId:'l1',expectedRevision:manageSpeech({path:target,action:'list'}).revision,audioPath:result.audioPath,
  generation:{generator:plan.generator,voiceSettings:generation,text:'Hello',language:'ko',receiptPath:result.receiptPath}});
 assert.equal(attached.lines[0].audioCurrent,true);assert.equal(calls,2);
 const identity=JSON.parse(readFileSync(identityPath,'utf8').match(/```json\s*\n([\s\S]*?)```/)[1]);
 identity.voiceSelection.registration.audioSha256='0'.repeat(64);
 writeFileSync(identityPath,'# Hero\n```json\n'+JSON.stringify(identity)+'\n```');
 assert.match(require('../../skills/channel/references/character-sheet.js').handoff(identityPath).voiceReferenceWarning,/no longer matches/);
 assert.throws(()=>manageSpeech({path:target,action:'plan_audio',lineId:'l1'}),/character_voice_sample_invalid/);
});

test('a failed audition continues from its finished candidates with the same voices', async () => fixture(async ({ identityPath, calls }) => {
  const failing = globalThis.fetch;
  globalThis.fetch = async (url, init) => calls.length === 2 ? (calls.push({ url: String(url) }), new Response('busy', { status: 500 })) : failing(url, init);
  const args = { action: 'create', identityPath, sampleText: '괜찮아. 내가 옆에 있어.', candidates };
  const error = await call(args).catch(e => e);
  const auditionPath = /preserved at (\S+audition\.json)/.exec(error.message)[1];
  globalThis.fetch = failing;
  const resumed = await call({ ...args, auditionPath });
  assert.equal(resumed.status, 'ready');
  assert.deepEqual(resumed.candidates.map(c => c.tts.voiceId), ['voice-one', 'voice-two', 'voice-three']);
  assert.equal(calls.length, 4, 'only the third candidate is generated again');
  await assert.rejects(call({ ...args, auditionPath }), /audition_resume_mismatch/);
}));

test('three real WAV candidates preserve draft identity until explicit selection', async () => fixture(async ({ identityPath, original, calls, create }) => {
  const audition = await create();
  assert.equal(audition.status, 'ready');
  assert.equal(audition.candidates.length, 3);
  assert.equal(calls.length, 3);
  const events=readFileSync(path.join(path.dirname(audition.auditionPath),'events.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  assert.equal(events.length,3);
  assert.ok(events.every(e=>e.ok && e.tool==='tts_elevenlabs_generate' && e.quantity===.01));
  assert.equal(readFileSync(identityPath, 'utf8'), original);
  assert.equal(audition.selected, undefined);
  for (const [i, candidate] of audition.candidates.entries()) {
    assert.equal(candidate.id, String(i + 1));
    assert.equal(readFileSync(candidate.audioPath).subarray(0, 4).toString(), 'RIFF');
    assert.equal(calls[i].body.model_id, 'eleven_v4');
    assert.equal(calls[i].body.inputs[0].voice_id, candidates[i].tts.voiceId);
    assert.match(calls[i].body.inputs[0].text, /\[reassuring\]/);
  }
  const html = readFileSync(audition.previewPath, 'utf8');
  assert.equal((html.match(/<audio /g) || []).length, 3);
  assert.doesNotMatch(html, /autoplay/i);
  assert.equal((await call({ action: 'read', auditionPath: audition.auditionPath })).status, 'ready');
  const selection = await call({ action: 'select', auditionPath: audition.auditionPath, candidateId: '2', userSelection: '2번 목소리로 해줘' });
  assert.deepEqual(selection.tts, candidates[1].tts);
  const body = JSON.parse(readFileSync(identityPath, 'utf8').match(/```json\s*\n([\s\S]*?)```/)[1]);
  assert.equal(body.tts.voiceId, 'voice-two');
  assert.equal(body.voiceSelection.userSelection, '2번 목소리로 해줘');
  assert.equal(body.voiceSelection.audioSha256, audition.candidates[1].audioSha256);
  assert.deepEqual(readFileSync(selection.voicePath), readFileSync(audition.candidates[1].audioPath), 'the chosen take becomes voice.wav');
  assert.equal((await call({ action: 'read', auditionPath: audition.auditionPath })).status, 'selected');
  await assert.rejects(call({ action: 'select', auditionPath: audition.auditionPath, candidateId: '1', userSelection: '1' }), /unselected|already/i);
  assert.equal(calls.length, 3, 'selection must not generate more audio');
}));

test('selection rejects changed identity and changed audio without writing voice', async () => fixture(async ({ identityPath, original, create }) => {
  const audition = await create();
  const args = { action: 'select', auditionPath: audition.auditionPath, candidateId: '1', userSelection: '1번' };
  writeFileSync(identityPath, original + '\nchanged');
  await assert.rejects(call(args), /identity changed/i);
  assert.equal(readFileSync(identityPath, 'utf8'), original + '\nchanged');
  writeFileSync(identityPath, original);
  writeFileSync(audition.candidates[2].audioPath, 'corrupted audio');
  await assert.rejects(call(args), /audio changed/i);
  assert.equal(readFileSync(identityPath, 'utf8'), original);
}));

test('audition schema requires explicit choice and one sample or three comparable distinct voices', () => {
  assert.equal(voiceAuditionSchema.safeParse({ action: 'select', auditionPath: '/tmp/audition.json', candidateId: '1' }).success, false);
  assert.equal(voiceAuditionSchema.safeParse({ action: 'select', auditionPath: '/tmp/audition.json', userSelection: 'choose one' }).success, false);
  const base = { action: 'create', identityPath: '/tmp/identity.md', sampleText: '괜찮아. 내가 옆에 있어.', candidates };
  assert.equal(voiceAuditionSchema.safeParse({ ...base, candidates: candidates.slice(0, 2) }).success, false);
  assert.equal(voiceAuditionSchema.safeParse({ ...base, candidates: [candidates[0], candidates[0], candidates[2]] }).success, false);
  const mixed = structuredClone(candidates); mixed[2].tts.language = 'en';
  assert.equal(voiceAuditionSchema.safeParse({ ...base, candidates: mixed }).success, false);
});

test('selection rejects manifest voice settings that no longer match generated speech', async () => fixture(async ({ identityPath, original, create }) => {
  const audition = await create();
  const manifest = JSON.parse(readFileSync(audition.auditionPath, 'utf8'));
  manifest.candidates[0].tts.voiceId = 'different-voice';
  writeFileSync(audition.auditionPath, JSON.stringify(manifest));
  await assert.rejects(call({ action: 'select', auditionPath: audition.auditionPath, candidateId: '1', userSelection: '1번' }), /manifest|settings|generation|voice|candidate/i);
  assert.equal(readFileSync(identityPath, 'utf8'), original);
}));

test('auditions honor underlying provider disable switches before spending', async () => fixture(async ({calls,create}) => {
 const before=process.env.SOCIAL_FLOW_DISABLE_TOOLS;
 process.env.SOCIAL_FLOW_DISABLE_TOOLS='tts_elevenlabs_generate';
 try { await assert.rejects(create(),/generator is disabled/); assert.equal(calls.length,0); }
 finally { if(before===undefined)delete process.env.SOCIAL_FLOW_DISABLE_TOOLS;else process.env.SOCIAL_FLOW_DISABLE_TOOLS=before; }
}));

test('three local voice designs can audition on the same VoxCPM2 weights', async () => fixture(async ({ identityPath }) => {
  const voices = candidates.map((candidate, i) => ({...candidate, tts: {engine:'mlx-audio', model:'voxcpm2',
    voiceId:'default', language:'ko', speed:1, voiceDirection:['Soft tenor','Deep bass','Bright alto'][i]}}));
  const plan = await call({action:'plan', identityPath, sampleText:'Hello', candidates:voices});
  assert.deepEqual(plan.candidates.map(c => c.compiled.generation.instructions), voices.map(c => c.tts.voiceDirection));
  assert.throws(() => voiceAuditionSchema.parse({action:'plan', identityPath, candidates:[voices[0], voices[1], voices[0]]}), /distinct/);
}));

test('bound channels route auditions to Flow before spending, including aliased sheet paths',async()=>fixture(async ({dir,original,calls})=>{
  const folder=path.join(dir,'assets/characters/mina');
  mkdirSync(folder,{recursive:true});
  const identityPath=path.join(folder,'identity.md');
  writeFileSync(identityPath,original);
  mkdirSync(path.join(dir,'.work/google-flow'),{recursive:true});
  writeFileSync(path.join(dir,'.work/google-flow/session.json'),JSON.stringify({binding:{project:'bound'}}));
  const alias=path.join(dir,'alias.md');
  require('node:fs').symlinkSync(identityPath,alias);
  assert.equal((await call({action:'plan',identityPath})).sheetSampleModel.engine,'google-flow');
  for(const file of [identityPath,alias])
    await assert.rejects(call({action:'create',identityPath:file,sampleText:'Hello.',candidates:[candidates[0]]}),/flow_voice_required/);
  assert.equal(calls.length,0);
}));
