#!/usr/bin/env node
'use strict';

// This command never runs during a read. The preview token covers both inputs
// and the exact candidate. Old review hashes no longer match the new direction.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {isDeepStrictEqual:equal} = require('node:util');
const {evaluateWindowScript} = require('../../_shared/scenes-vm.js');
const {fields,playback,resolveSequences,sequenceFindings} = require('./story-sequences.js');
const {validateCycles,cycleTiming} = require('./story-cycles.js');
const digest = source=>createHash('sha256').update(source).digest('hex');
const unique = list=>[...new Set(list)];

function migrate(board,plan) {
  if (board.STRUCTURE?.version!=='structure-v1' || board.STORY?.cycles)
    throw Error('sequence_source: expected a v1 storyboard with one sidecar');
  if (!board.STRUCTURE.sequences?.length) throw Error('sequence_source: assign production scenes to sequences before converting');
  validateCycles(plan,board);
  const ids = new Set();
  const warnings = [];
  const sequences = playback(board).map(({q,shotIds})=>{
    if (ids.has(q.id) || ['steps','actor','phase','legacySources'].some(k=>Object.hasOwn(q,k)))
      throw Error('sequence_collision: '+q.id);
    ids.add(q.id);
    const parts=plan.cycles.filter(c=>c.shotIds.some(id=>shotIds.includes(id)));
    if (!equal(parts.flatMap(c=>c.shotIds),shotIds)) throw Error('sequence_crossing: align boundaries for '+q.id);
    const actors=unique(parts.map(c=>c.actor)), phases=unique(parts.map(c=>c.phase));
    if (parts.length>1) warnings.push({id:q.id,actors,phases,review:'Recheck the combined question, actor, timing and causal links.'});
    const steps=Object.fromEntries(fields.map(role=>{
      if (parts.length===1) return [role,parts[0][role]];
      const notes=parts.map(c=>({origin:c.id,...c[role]}));
      return [role,{notes}];
    }));
    const legacySources=parts.map(({id,title,actor,phase,shotIds})=>({
      id,title,actor,...(phase && {phase}),first:shotIds[0],last:shotIds.at(-1),
    }));
    return {...q,title:q.title?.trim() ? q.title : parts[0].title,legacySources,actor:actors.join(' / '),
      ...(phases.length===1 && phases[0] && {phase:phases[0]}),steps};
  });
  const candidate={...board,STRUCTURE:{...board.STRUCTURE,version:'structure-v2',sequences}};
  const ranges=playback(candidate);
  if (!equal(ranges.flatMap(r=>r.shotIds),plan.cycles.flatMap(c=>c.shotIds))) throw Error('sequence_membership');
  for (const {q} of ranges) for (const [i,{id}] of q.legacySources.entries()) {
    const original=plan.cycles.find(c=>c.id===id);
    for (const role of fields) {
      const {origin,...note}=q.steps[role].notes?.[i] ?? {origin:id,...q.steps[role]};
      if (origin!==id || !equal(note,original[role])) throw Error('sequence_loss: '+id+'.'+role);
    }
  }
  return {candidate,warnings};
}

function readPair(dir) {
  const read=name=>{
    const file=path.join(dir,name);
    if (!fs.lstatSync(file).isFile()) throw Error('Expected a regular file '+name);
    return fs.readFileSync(file);
  };
  return [read('scenes.js'),read('story-cycles.json')];
}

function runLocked(dir,expected) {
  const [source,sidecar]=readPair(dir);
  const file=path.join(dir,'scenes.js');
  const parse=src=>JSON.parse(JSON.stringify(evaluateWindowScript(src,{filename:file})));
  const {candidate,warnings}=migrate(parse(source.toString()),JSON.parse(sidecar));
  // Preserve unrelated formatting and globals. Refuse computed structures.
  const raw=source.toString();
  const pattern=/^window\.STRUCTURE\s*=\s*(\{[\s\S]*?^\}|\{[^\n]*\});[ \t]*$/gm;
  const matches=[...raw.matchAll(pattern)];
  if (matches.length!==1 || !equal(JSON.parse(matches[0][1]),parse(raw).STRUCTURE))
    throw Error('sequence_format: expected a single serialized window.STRUCTURE');
  const output=raw.replace(pattern,()=> 'window.STRUCTURE = '+JSON.stringify(candidate.STRUCTURE,null,2)+';')
    .replace(/^\/\/\s*approved:.*\n/gm,'');
  if (!equal(parse(output),candidate)) throw Error('sequence_roundtrip: unrelated board data would change');
  const token=digest([source,sidecar,output].map(digest).join('/'));
  const groups=resolveSequences(candidate);
  const missing=validateCycles({version:1,cycles:groups},candidate);
  const findings=[...sequenceFindings(groups,missing),...cycleTiming(dir,candidate,groups).findings];
  const result={token,count:groups.length,shots:groups.flatMap(g=>g.shotIds).length,warnings,findings,applied:false};
  if (expected===undefined) return result;
  if (token!==expected) throw Error('head_moved: preview both sources again');
  const archive=fs.mkdtempSync(path.join(dir,'.sequence-backup-'));
  const cycleFile=path.join(dir,'story-cycles.json');
  const archived=path.join(archive,'story-cycles.json');
  const temp=path.join(archive,'candidate.js');
  fs.writeFileSync(path.join(archive,'scenes.js'),source,{flag:'wx'});
  fs.writeFileSync(temp,output,{flag:'wx',mode:fs.statSync(file).mode & 0o777});
  if (!equal(readPair(dir),[source,sidecar])) throw Error('head_moved: inputs changed before migration');
  fs.renameSync(cycleFile,archived);
  try { fs.renameSync(temp,file); }
  catch (error) { fs.renameSync(archived,cycleFile); throw error; }
  return {...result,applied:true,archive};
}

if (require.main===module) {
  try {
    const [target,option,token,...rest]=process.argv.slice(2);
    if (!target || rest.length || (option!==undefined && (option!=='--apply' || !/^[a-f0-9]{64}$/.test(token))))
      throw Error('Usage: migrate-sequences.js STORYBOARD [--apply PREVIEW_TOKEN]');
    const dir=fs.realpathSync(target);
    if (path.basename(dir)!=='storyboard' || !fs.statSync(dir).isDirectory()) throw Error('Expected the storyboard directory');
    const lock=['import fcntl, os, sys','fd = os.open(sys.argv[1], os.O_RDONLY)','fcntl.flock(fd, fcntl.LOCK_EX)',
      'os.set_inheritable(fd, True)','os.execv(sys.argv[2], sys.argv[2:])'].join('\n');
    const entry='console.log(JSON.stringify(require(process.argv[1]).runLocked(process.argv[2],process.argv[3])))';
    const child=spawnSync('python3',['-c',lock,dir,process.execPath,'-e',entry,__filename,dir,...(token?[token]:[])],{stdio:'inherit'});
    if (child.error) throw child.error;
    process.exitCode=child.status ?? 1;
  } catch (error) {
    process.stderr.write(error.message+'\n');
    process.exitCode=1;
  }
}
module.exports={migrate,runLocked};
