'use strict';

// Flow voices are immutable native video references. They are never TTS credentials.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const hash = data => createHash('sha256').update(data).digest('hex');
const ownerId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const digest = /^[0-9a-f]{64}$/;

function read(file,root) {
  try {
    if (!fs.lstatSync(file).isFile() || fs.realpathSync.native(file)!==file ||
        !file.startsWith(root+path.sep)) throw new Error('flow_voice_unsafe_file');
    return JSON.parse(fs.readFileSync(file,'utf8'));
  } catch (e) { if(e.code!=='ENOENT') throw e; }
}

function binding(root) {
  return read(path.join(root,'.work/google-flow/session.json'),root)?.binding;
}

function boundSheet(file) {
  const sheet = fs.realpathSync.native(file);
  return [path.resolve(file),sheet].some(p=>{
    const folder=path.dirname(p);
    return path.basename(path.dirname(folder))==='characters' &&
      path.basename(path.resolve(folder,'../..'))==='assets' && !!binding(fs.realpathSync.native(path.resolve(folder,'../../..')));
  });
}

function boundBoard(file) {
  return boundEpisode(path.dirname(fs.realpathSync.native(file)));
}

function boundEpisode(dir) {
  if (!fs.existsSync(dir)) return false;
  const folder=fs.realpathSync.native(dir);
  return path.basename(folder)==='storyboard' && path.basename(path.resolve(folder,'../..'))==='episodes' &&
    !!binding(path.resolve(folder,'../../..'));
}

function validate(pin,root,owner,bound) {
  if (!ownerId.test(owner) || pin?.provider!=='google-flow' || pin.version!==1 || pin.owner!==owner ||
      !bound || pin.project!==bound.project || pin.account!==bound.account || !uuid.test(pin.project) ||
      !digest.test(pin.account) || !uuid.test(pin.flowAudioId) || !digest.test(pin.audioSha256) ||
      !(pin.characterId===null || uuid.test(pin.characterId)) || !/^[a-z]{2}$/.test(pin.language) ||
      typeof pin.voiceName!=='string' || !/^[\p{L}\p{N} _-]{1,64}$/u.test(pin.voiceName) ||
      typeof pin.sampleText!=='string' || !pin.sampleText.trim() || pin.sampleText.length>120 ||
      typeof pin.direction!=='string' || !pin.direction.trim() || pin.direction.length>400)
    throw new Error('flow_voice_stale:'+owner);
  const folder=path.join(root,'assets','characters',owner,'voice-auditions','flow-'+pin.audioSha256);
  const file=path.join(folder,'sample.wav');
  if (!fs.lstatSync(file).isFile() || fs.realpathSync.native(file)!==file ||
      hash(fs.readFileSync(file))!==pin.audioSha256) throw new Error('flow_voice_sample_changed:'+owner);
  const tts={engine:'google-flow',voiceId:pin.flowAudioId,language:pin.language,speed:1};
  return {tts,flowVoice:pin,voiceSelection:{audioSha256:pin.audioSha256,candidateId:'1',auditionPath:path.join(folder,'audition.json')},
    voiceReference:{path:file,sha256:pin.audioSha256,tts}};
}

function episodeVoice(directory,owner,session) {
  if(!ownerId.test(owner) || !fs.existsSync(path.join(directory,'flow-voices.json'))) return;
  const dir=fs.realpathSync.native(directory);
  const root=path.resolve(dir,'../../..');
  const data=read(path.join(dir,'flow-voices.json'),root);
  if (!data || !Object.hasOwn(data,owner)) return;
  return validate(data[owner],root,owner,session||binding(root));
}

function sheetVoice(file) {
  const folder=path.dirname(fs.realpathSync.native(file)),root=path.resolve(folder,'../../..');
  const pin=read(path.join(folder,'flow-voice.json'),root);
  if (pin?.version===1) return validate(pin,root,path.basename(folder),binding(root));
}

function review(dir) {
  if (!fs.existsSync(path.join(dir,'flow-voices.json'))) return {};
  dir=fs.realpathSync.native(dir);
  const pins=read(path.join(dir,'flow-voices.json'),path.dirname(dir)), result={};
  for(const id of Object.keys(pins)) {
    if(!ownerId.test(id))continue;
    try {
      const {flowVoice,voiceReference}=episodeVoice(dir,id);
      result[id]={name:flowVoice.voiceName,text:flowVoice.sampleText,
        url:path.relative(dir,voiceReference.path).split(path.sep).join('/')};
    } catch {result[id]={stale:true};}
  }
  return result;
}

module.exports={binding,boundBoard,boundEpisode,boundSheet,episodeVoice,sheetVoice,review};
