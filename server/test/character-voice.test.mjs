import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { identityVoice, boardVoiceErrors } = require('../../skills/_shared/character-voice.js');
const tts = { engine: 'gemini', voiceId: 'Kore', language: 'ko', speed: 1 };
const identity = value => '```json\n' + JSON.stringify({ tts: value }) + '\n```';
test('character identity requires structured, usable voice settings', () => {
  assert.deepEqual(identityVoice(identity(tts)), tts);
  for (const text of ['# Hero\n**목소리**: M1', identity(null), identity({ ...tts, voiceId: '' }), identity({ ...tts, language: '' }), identity({ ...tts, speed: 0 }), identity({ ...tts, voiceId: 'unknown' }), identity(tts) + identity(tts)]) assert.throws(() => identityVoice(text));
});
test('local cast and dialogue speakers cannot silently inherit narrator voice', () => {
  const board = { PRODUCTION: { cast: { hero: {} } }, SCENES: [{ visual: { character: ['hero'] }, narration: [{ speaker: 'guest' }] }] };
  assert.equal(boardVoiceErrors(board).length, 2);
  board.SB_DOC = { characters: [{ id: 'hero', tts }, { id: 'guest', tts: { ...tts, voiceId: 'Puck' } }] };
  assert.deepEqual(boardVoiceErrors(board), []);
  board.SB_DOC.characters[1].tts = null;
  assert.match(boardVoiceErrors(board).join(), /guest.*tts/);
  assert.deepEqual(boardVoiceErrors({ SCENES: [] }), []);
});

test('assembly refuses missing character voice before quality-warning approval', () => {
  const fs = require('node:fs'), path = require('node:path');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'voice-gate-'));
  try {
    fs.writeFileSync(path.join(dir, 'scenes.js'), 'window.PRODUCTION={cast:{hero:{}}};window.SCENES=[];');
    assert.throws(() => require('../../skills/produce/references/verify-build-plan.js').verify(dir, dir), /hero.*tts/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('only supported hosted speech engines and v4 character settings are accepted', async () => {
  const { voiceErrors, generationVoiceErrors } = require('../../skills/_shared/character-voice.js');
  const { ttsSchema } = await import('../dist/character-tts.js');
  const v4 = { engine: 'elevenlabs', model: 'eleven_v4', voiceId: 'actor-one', speed: 1, language: 'ko', stability: 0.4, similarity: 0.8 };
  for (const value of [v4, { ...tts, model: 'gemini-3.8-flash-tts', voiceId: 'voice_custom-123' }, { ...tts, model: 'gemini-3.8-flash-tts', voiceId: 'achernar' }]) {
    assert.deepEqual(voiceErrors(value), []);
    assert.equal(ttsSchema.safeParse(value).success, true);
  }
  for (const value of [{ ...tts, engine: 'supertonic' }, { ...tts, engine: 'mlx' }, { ...v4, model: 'eleven_v3' }, { ...v4, speed: 1.2 }, { ...v4, stability: NaN }, { ...v4, similarity: 1.1 }, { ...tts, stability: 0.5 }, { ...tts, voiceId: 'voice_custom' }]) {
    assert.ok(voiceErrors(value).length);
    assert.equal(ttsSchema.safeParse(value).success, false);
  }
  const proof = { generator: 'tts_elevenlabs_generate', language: 'ko', voiceSettings: { voiceId: v4.voiceId, model: v4.model, stability: v4.stability, similarity: v4.similarity } };
  assert.deepEqual(generationVoiceErrors(v4, proof), []);
  assert.match(generationVoiceErrors(v4, { ...proof, voiceSettings: { ...proof.voiceSettings, stability: 0.9 } }).join(), /stability differs/);
  assert.match(generationVoiceErrors(v4, { ...proof, generator: 'tts_local_generate' }).join(), /single-speaker/);
});

test('provenance checks the voice and language fields consumed by each generator',()=>{
  const {generationVoiceErrors}=require('../../skills/_shared/character-voice.js');
  const gemini={engine:'gemini',model:'gemini-2.5-flash-preview-tts',voiceId:'Kore',language:'ko',speed:1};
  const line={tts:'Hello'},proof={generator:'tts_generate',text:line.tts,language:'ko',voiceSettings:{model:gemini.model,text:line.tts,voiceId:'Kore',voiceName:'Puck'}};
  assert.match(generationVoiceErrors(gemini,proof,line).join(),/voiceId differs/);
  proof.voiceSettings.voiceName='Kore';proof.voiceSettings.voiceId='Puck';assert.match(generationVoiceErrors(gemini,proof,line).join(),/Conflicting voice alias/);
  delete proof.voiceSettings.voiceId;delete proof.voiceSettings.voiceName;assert.deepEqual(generationVoiceErrors(gemini,proof,line),[]);
  assert.match(generationVoiceErrors({...gemini,voiceId:'Puck'},proof,line).join(),/voiceId differs/);
  const v38={...gemini,model:'gemini-3.8-flash-tts'};
  assert.match(generationVoiceErrors(v38,{...proof,generator:'tts_gemini_38',voiceSettings:{model:v38.model,voiceId:'Kore',voice:'Puck',turns:[{text:line.tts}]}},line).join(),/voiceId differs/);
  const eleven={engine:'elevenlabs',model:'eleven_v4',voiceId:'actor123',language:'ko',speed:1};
  const eproof={generator:'tts_elevenlabs_generate',text:line.tts,language:'ko',voiceSettings:{model:eleven.model,voiceId:eleven.voiceId,lang:'ko',languageCode:'en',text:line.tts}};
  assert.match(generationVoiceErrors(eleven,eproof,line).join(),/language differs/);
  delete eproof.voiceSettings.lang;eproof.voiceSettings.languageCode='ko';assert.deepEqual(generationVoiceErrors(eleven,eproof,line),[]);
  delete eproof.voiceSettings.languageCode;assert.deepEqual(generationVoiceErrors(eleven,eproof,line),[]);
  delete eproof.voiceSettings.voiceId;eproof.voiceSettings.voiceName=eleven.voiceId;assert.match(generationVoiceErrors(eleven,eproof,line).join(),/voiceId differs/);
});

test('baseline generation receipts cannot substitute another spoken line or tagged turn',()=>{
 const voice={...tts,model:'gemini-2.5-flash-preview-tts',stylePrompt:'Bright confident sales smile.'};
 const {generationVoiceErrors}=require('../../skills/_shared/character-voice.js'),line={tts:'Original line'};
 const single={generator:'tts_generate',language:'ko',text:line.tts,voiceSettings:{model:voice.model,voiceName:voice.voiceId,stylePrompt:voice.stylePrompt,text:'Different line'}};
 assert.match(generationVoiceErrors(voice,single,line).join(),/Generation text differs/);
 const v38={...voice,model:'gemini-3.8-flash-tts',stylePrompt:undefined};
 const turns={generator:'tts_gemini_38',language:'ko',text:line.tts,voiceSettings:{model:v38.model,voice:v38.voiceId,turns:[{text:'Different line'}]}};
 assert.match(generationVoiceErrors(v38,turns,line).join(),/Generation turns differ/);
 turns.voiceSettings.turns=[{text:'<sigh> '+line.tts}];assert.match(generationVoiceErrors(v38,turns,line).join(),/Generation turns differ/);
 delete single.voiceSettings.text;assert.deepEqual(generationVoiceErrors(voice,single,line),[]);
});
