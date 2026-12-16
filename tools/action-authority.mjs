#!/usr/bin/env node
/**
 * Operator-side receipt issuer. Run only in the trusted review host, under
 * a separate account. The plugin never calls this program or sees its key.
 * Input over stdin comes from the authenticated host, never an episode card.
 */
import fs from 'node:fs';
import path from 'node:path';
import {createPublicKey,generateKeyPairSync,sign} from 'node:crypto';
import policy from '../skills/storyboard/references/action-policy.js';

const [operation,episode]=process.argv.slice(2);
const ctx=policy.context(episode);
const root=fs.realpathSync(ctx.root);
const {canonical,digest}=policy;
function check(ok,message) { if(!ok)throw new Error(message); }
check((operation==='init' || ctx.boardHash) && root!==ctx.episode && !root.startsWith(ctx.episode+path.sep),'authority_location');
const host=fs.realpathSync(process.env.SOCIAL_FLOW_REVIEW_HOST);
check(host!==root && !host.startsWith(root+path.sep) && !host.startsWith(ctx.episode+path.sep),'private_host_required');
if(operation==='init') {
  const pair=generateKeyPairSync('ed25519');
  const pub=path.join(root,'public.pem');
  check(!fs.existsSync(pub),'authority_exists');
  fs.writeFileSync(path.join(host,'private.pem'),pair.privateKey.export({type:'pkcs8',format:'pem'}),{flag:'wx',mode:0o600});
  fs.writeFileSync(pub,pair.publicKey.export({type:'spki',format:'pem'}),{flag:'wx',mode:0o644});
  process.exit(0);
}
const key=fs.readFileSync(path.join(host,'private.pem'));
check(createPublicKey(key).asymmetricKeyType==='ed25519' &&
  createPublicKey(key).export({type:'spki',format:'der'}).equals(
    createPublicKey(fs.readFileSync(path.join(root,'public.pem'))).export({type:'spki',format:'der'})),'signer_mismatch');
const input=JSON.parse(fs.readFileSync(0,'utf8'));
const exclusive=(file,value)=>{
  fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});
  fs.writeFileSync(file,canonical(value),{flag:'wx',mode:0o600});
};
const record=(kind,values)=>{
  const body={...values,kind,version:1,key:ctx.key,boardHash:ctx.boardHash};
  check(Number.isSafeInteger(body.expiresAt) && body.expiresAt>Date.now(),'expired');
  const signature=sign(null,Buffer.from(canonical(body)),key).toString('base64');
  const id=digest(body);
  const document={body,signature};
  exclusive(path.join(host,'archive',id),document);
  const tmp=path.join(ctx.folder,id+'.tmp');
  exclusive(tmp,document);
  fs.renameSync(tmp,path.join(ctx.folder,kind+'.json'));
  console.log(id);
};
const hex=id=>typeof id==='string' && /^[a-f0-9]{64}$/.test(id);
const now=Date.now();
if(operation==='revoke'){
  check(hex(input.id),'invalid_receipt');
  exclusive(path.join(root,'revoked',input.id),{at:now});
} else if(operation==='intent'){
  policy.validateIntent(input,ctx.board);
  check(input.boardHash===ctx.boardHash && input.family && input.authenticatedInstruction,'source_mismatch');
  record('intent',input);
} else {
  const intent=policy.source(ctx);
  check(intent && input.source===digest(intent),'source_changed');
  const reservation=path.join(host,'assignment',digest([intent.family,input.assignment]));
  check(typeof input.assignment==='string' && input.assignment.length>0,'assignment_required');
  if(operation==='assign') {
    const {reader,lineage,stage,scope}=input;
    check(['prompt','playback','release'].includes(stage) && hex(scope) && reader && Array.isArray(lineage) &&
      lineage.length && lineage.every(id=>typeof id==='string' && id),'invalid_assignment');
    for(const identity of new Set([reader,...lineage])) {
      check(![...intent.authors,intent.intake].includes(identity),'reviewer_exposed');
      exclusive(path.join(host,'exposure',digest([intent.family,identity])),{assignment:input.assignment,at:now});
    }
    exclusive(reservation,{reader,lineage,stage,scope,source:input.source,at:now});
  } else {
    const assigned=JSON.parse(fs.readFileSync(reservation,'utf8'));
    check(assigned.source===input.source,'assignment_changed');
    const seal=path.join(reservation+'.sealed', 'answers');
    if(operation==='seal') {
      check(input.reader===assigned.reader && input.scope===assigned.scope && Array.isArray(input.answers) && input.answers.length,'reader_mismatch');
      exclusive(seal,{sealedAt:now,answers:input.answers});
    } else {
      check(operation==='issue','unknown_operation');
      const answer=JSON.parse(fs.readFileSync(seal,'utf8'));
      check(input.comparison && ![assigned.reader,...assigned.lineage,...intent.authors,intent.intake].includes(input.comparison) &&
        input.verdict==='pass' && input.answerDigest===digest(answer.answers) && now>answer.sealedAt,'review_mismatch');
      const {stage,scope}=assigned;
      const proof={...input,...assigned,blind:true,comparedAt:now,sealedAt:answer.sealedAt};
      check(scope===(stage==='prompt'?input.request:input.media),'scope_changed');
      if(stage!=='release'){
        check(Array.isArray(input.observations) && input.observations.length,'observations_missing');
        check(answer.answers.length===input.observations.length && input.observations.every((row,i)=>{
          const sealed=answer.answers[i];
          return sealed && ['action','result',...policy.dimensions].every(k=>sealed[k]===row[k]);
        }),'reading_changed');
        const events=intent.units.flatMap(u=>u.events).filter(e=>input.observations.some(o=>o.id===e.id));
        policy.validateReading(proof,intent,events,stage);
      }
      if(stage==='prompt' && input.attempt){
        const a=input.attempt;
        check(a.grant && Number.isSafeInteger(a.ordinal) && Number.isSafeInteger(a.count) && a.ordinal>0 &&
          a.ordinal<=a.count && a.expiresAt>now && Number.isFinite(a.ceiling) && a.ceiling>=0 &&
          (a.currency==='USD' || (a.currency==='FlowCredits' && hex(a.readback) && a.project &&
            Number.isSafeInteger(a.credits) && a.credits>=0 && a.credits<=a.ceiling)),'grant_invalid');
        const grant=path.join(host,'grants',digest(a.grant));
        const cap={project:a.project,count:a.count,currency:a.currency,ceiling:a.ceiling,expiresAt:a.expiresAt};
        if(!fs.existsSync(grant))exclusive(grant,cap);
        check(fs.readFileSync(grant,'utf8')===canonical(cap),'grant_conflict');
        exclusive(path.join(host,'slots',digest([a.grant,a.ordinal])),{scope,source:input.source});
      }
      exclusive(reservation+'.issued',{at:now});
      record(stage+'-'+scope,proof);
    }
  }
}
