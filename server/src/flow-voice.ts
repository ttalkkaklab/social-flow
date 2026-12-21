import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import * as fs from 'node:fs';
import {join,basename} from 'node:path';
import {z} from 'zod';
import {routingHash} from './routing-files.js';
import {entries,type localSources} from './flow-inputs.js';
import type {Board} from './storyboard.js';
import {inspectMedia} from './video-probe.js';

const load=createRequire(import.meta.url);
const sha=(v:Buffer)=>createHash('sha256').update(v).digest('hex');
const digest=z.string().regex(/^[a-f0-9]{64}$/);
const uuid=z.string().uuid();
const label=z.string().trim().min(1).max(64).regex(/^[\p{L}\p{N} _-]+$/u);
const language=z.string().regex(/^[a-z]{2}$/);
const design={voiceName:label,direction:z.string().trim().min(1).max(400),sampleText:z.string().trim().min(1).max(120)};
const write={language,confirmReplace:z.literal(true).optional(),rights:z.literal(true)};
export const voiceRequest=z.discriminatedUnion('operation',[
  z.object({operation:z.literal('inspect'),voiceName:label.optional()}).strict(),
  z.object({operation:z.literal('sync'),...write,voiceName:label,flowAudioId:uuid,audioSha256:digest}).strict(),
  z.object({operation:z.literal('attach'),...write,voiceName:label,flowAudioId:uuid,audioSha256:digest,confirmAttach:z.literal(true)}).strict(),
  z.object({operation:z.literal('create'),...write,...design,preset:z.string().regex(/^[A-Za-z]{2,40}$/),
    confirmCreate:z.literal(true),requestId:z.string().regex(/^voice-[a-z0-9_-]{1,60}$/)}).strict()
]);
type Request=z.infer<typeof voiceRequest>;
type Binding={project:string;account:string;profileId:string;name:string};
type Files=ReturnType<typeof localSources>;
type Registration={owner:string;characterId?:string;characterName?:string;registered:boolean};
const preview=z.object({...design,flowAudioId:uuid,audioSha256:digest,characterId:uuid.nullable()}).strict();
type Pin=z.infer<typeof preview>&{version:1;provider:'google-flow';language:string;owner:string;project:string;account:string};
export function episodePin(files:Files,owner:string,binding:Binding):Pin|undefined {
  return load('../../skills/_shared/flow-voice.js').episodeVoice(files.directory,owner,binding)?.flowVoice;
}
function assert(ok:unknown,reason:string):asserts ok {
  if(!ok)throw new Error('flow_voice_'+reason);
}
function read(file:string) {
  try {
    const stat=fs.lstatSync(file);
    assert(stat.isFile() && stat.size<=16*1024*1024 && fs.realpathSync.native(file)===file,'unsafe_file');
    return fs.readFileSync(file);
  } catch(e) {if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
}
function directory(root:string,child:string) {
  const dir=join(root,child);
  try{fs.mkdirSync(dir,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code!=='EEXIST')throw e;}
  assert(fs.lstatSync(dir).isDirectory() && fs.realpathSync.native(dir)===dir,'unsafe_directory');
  return dir;
}
const json=(value:unknown)=>Buffer.from(JSON.stringify(value,null,2)+'\n');
function replace(file:string,data:Buffer) {
  const temp=file+'.'+randomUUID()+'.tmp';
  try{fs.writeFileSync(temp,data,{mode:0o600,flag:'wx'});fs.renameSync(temp,file);}
  finally{fs.rmSync(temp,{force:true});}
}

// Publish the episode pin last. Preserve a private snapshot even after successful replacement.
function publish(changes:Map<string,Buffer>,prior:Map<string,Buffer|undefined>,backup:string) {
  const done:string[]=[];
  try {
    for(const [file,data] of changes) {
      const before=prior.get(file);
      const current=read(file);
      assert(current ? !!before && current.equals(before) : !before,'revision_changed');
      if(before?.equals(data))continue;
      if(before){
        if(!fs.existsSync(backup))fs.mkdirSync(backup,{mode:0o700});
        fs.writeFileSync(join(backup,basename(file)),before,{flag:'wx',mode:0o600});
      }
      replace(file,data);
      done.push(file);
    }
  } catch(error) {
    for(const file of done.reverse()){
      if(!read(file)?.equals(changes.get(file)!))continue;
      const original=prior.get(file);
      if(original)replace(file,original);
      else fs.unlinkSync(file);
    }
    throw error;
  }
}

export function voiceRoster(files:Files,board:Board,registrations:Registration[],binding?:Binding) {
  const cast=entries(files.optional('cast.json')?.characters);
  const people=entries((board.SB_DOC as {characters?:unknown})?.characters);
  const ids=new Set([...cast,...people].map(p=>String(p.id)));
  for(const shot of board.SCENES??[])for(const line of shot.narration??[])if(line.speaker)ids.add(line.speaker);
  return [...ids].map(owner=>{
    assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(owner),'invalid_owner');
    const registered=registrations.find(c=>c.owner===owner);
    const rows=cast.filter(p=>p.id===owner), matches=people.filter(p=>p.id===owner);
    const voiceOnly=(matches[0]?.voiceOnly??rows[0]?.voiceOnly)===true;
    const characterId=voiceOnly?null:registered?.characterId;
    const folder=join(files.channel,'assets','characters',owner);
    const identity=join(folder,'identity.md');
    const snapshot=voiceSnapshot(folder,files.directory);
    const revision=voiceRevision(snapshot,binding,owner,characterId,voiceOnly);
    let problem:string|undefined;
    let pin:Pin|undefined;
    if(rows.length!==1 || matches.length>1 || (voiceOnly && registered)) problem='cast_binding_unverified';
    else if(!snapshot.get(identity))problem='identity_required';
    else if(!binding)problem='binding_required';
    else if(!voiceOnly && !registered?.registered)problem='character_required';
    else {
      try{
        pin=episodePin(files,owner,binding);
        if(!pin)problem='pending';
        else if(pin.characterId!==characterId)problem='variant_changed';
      }catch{problem='stale';}
    }
    return {owner,voiceOnly,characterId,characterName:registered?.characterName,revision,
      status:problem??'pinned',...(pin?{voiceName:pin.voiceName,flowAudioId:pin.flowAudioId,sha256:pin.audioSha256}:{})};
  });
}
function voiceRevision(snapshot:Map<string,Buffer|undefined>,binding:unknown,owner:string,characterId:string|null|undefined,voiceOnly:boolean) {
  return routingHash({binding,owner,characterId,voiceOnly,files:[...snapshot].map(([file,v])=>[file,v&&sha(v)])});
}
function voiceSnapshot(folder:string,board:string) {
  const files=['identity.md','voice.wav','sample.txt','flow-voice.json','voice-selection.json'].map(f=>join(folder,f));
  files.push(join(board,'flow-voices.json'),join(board,'scenes.js'),join(board,'cast.json'));
  return new Map(files.map(file=>[file,read(file)]));
}
type Target=ReturnType<typeof voiceRoster>[number];
type Remote=(job:Record<string,unknown>)=>Promise<unknown>;

export async function syncFlowVoice(files:Files,binding:Binding,target:Target,voice:Request,root:string,call:Remote) {
  assert(['pending','pinned','variant_changed','stale'].includes(target.status),target.status);
  const {owner,characterId,characterName}=target;
  const folder=join(files.channel,'assets','characters',owner);
  const before=voiceSnapshot(folder,files.directory);
  const path=(name:string)=>join(folder,name);
  const episodeFile=join(files.directory,'flow-voices.json');
  const pins=JSON.parse(before.get(episodeFile)?.toString()??'{}');
  assert(pins && typeof pins==='object' && !Array.isArray(pins),'invalid_episode');
  assert(fs.realpathSync.native(folder)===folder && fs.realpathSync.native(files.directory)===files.directory,'unsafe_directory');
  const local=before.get(path('voice.wav'));
  if(voice.operation!=='inspect'){
    const replacing=voice.operation==='create' || (local && sha(local)!==voice.audioSha256) ||
      (pins[owner] && (pins[owner].audioSha256!==voice.audioSha256 || pins[owner].flowAudioId!==voice.flowAudioId));
    assert(!(local || pins[owner]) || !replacing || voice.confirmReplace,'replace_confirmation_required');
    assert(voice.operation!=='attach' || characterId,'character_required');
  }
  const staging=directory(root,'staging');
  const file=join(staging,randomUUID()+'.wav');
  if(voice.operation==='create') {
    // Reserve before crossing the browser boundary. Reconcile a lost reply by name and ID.
    const ledger=directory(root,'voice-requests');
    const receipt=join(ledger,voice.requestId+'.json');
    assert(!fs.existsSync(receipt),'request_used_inspect_first');
    fs.writeFileSync(receipt,json({owner,characterId,project:binding.project,voiceName:voice.voiceName,
      requestHash:routingHash(voice)}),{mode:0o600,flag:'wx'});
  }
  try{
    const raw=await call({owner,characterId,characterName,voice,file});
    if(voice.operation==='inspect' && (raw as {missing?:boolean})?.missing===true)return {owner,characterId,status:'unassigned'};
    const sample=preview.parse(raw);
    const bytes=read(file);
    assert(bytes && bytes.length>=44 && bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WAVE' &&
      bytes.readUInt32LE(4)+8===bytes.length && sha(bytes)===sample.audioSha256,'sample_changed');
    const media=await inspectMedia(file,'Flow voice',true);
    const duration=Number(media.format.duration);
    assert(media.format.format_name==='wav' && media.streams.length===1 && media.streams[0].codec_name==='pcm_s16le' &&
      Number(media.streams[0].nb_read_frames)>0 && duration>0 && duration<=60,'invalid_audio');
    assert(!voice.voiceName || sample.voiceName===voice.voiceName,'name_changed');
    if(voice.operation==='inspect')return {owner,...sample,duration,status:'preview',revision:target.revision};
    assert(sample.characterId===characterId,'character_changed');
    if(voice.operation==='create')assert(sample.sampleText===voice.sampleText && sample.direction===voice.direction,'preview_changed');
    else assert(sample.flowAudioId===voice.flowAudioId && sample.audioSha256===voice.audioSha256,'preview_changed');
    const fresh=voiceRevision(voiceSnapshot(folder,files.directory),files.optional(join(root,'session.json'))?.binding,
      owner,characterId,target.voiceOnly);
    assert(!fs.existsSync(join(root,'STOP')) && fresh===target.revision,'revision_changed');
    const pin:Pin={version:1,provider:'google-flow',owner,project:binding.project,account:binding.account,
      ...sample,language:voice.language};
    const store=directory(directory(folder,'voice-auditions'),'flow-'+sample.audioSha256);
    const audioPath=join(store,'sample.wav'),auditionPath=join(store,'audition.json');
    const tts={engine:'google-flow',voiceId:sample.flowAudioId,language:voice.language,speed:1};
    const selection={candidateId:'1',auditionPath,audioSha256:sample.audioSha256};
    const audition={version:1,status:'selected',sampleText:sample.sampleText,provider:pin.provider,
      candidates:[{id:'1',label:sample.voiceName,tts,audioPath,audioSha256:sample.audioSha256}]};
    for(const [target,data] of [[audioPath,bytes],[auditionPath,json(audition)]] as const){
      const current=read(target);
      if(!current)fs.writeFileSync(target,data,{mode:0o600,flag:'wx'});
      else assert(current.equals(data),'immutable_conflict');
    }
    const backup=join(store,'previous-'+randomUUID());
    publish(new Map([[path('voice.wav'),bytes],[path('sample.txt'),Buffer.from(pin.sampleText+'\n')],
      [path('voice-selection.json'),json(selection)],[path('flow-voice.json'),json(pin)],
      [episodeFile,json({...pins,[owner]:pin})]]),before,backup);
    const warnings:string[]=[];
    try{
      load('../../skills/storyboard/references/storyboard-html.js').storyboardHtml(files.directory);
      load('../../skills/channel/references/review-library.js').exportChannel(files.channel,{onlyBoard:basename(files.base)});
    }catch{warnings.push('storyboard_refresh_required');}
    try{load('../../skills/channel/references/review-library.js').exportChannel(files.channel,{onlyCharacter:owner});}
    catch{warnings.push('sheet_refresh_required');}
    return {status:'pinned',owner,flowAudioId:pin.flowAudioId,sha256:pin.audioSha256,characterId,
      voiceName:pin.voiceName,duration,audioPath,episodeFile,warnings};
  }finally{fs.rmSync(file,{force:true});}
}
