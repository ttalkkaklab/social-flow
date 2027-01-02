'use strict';

function units(value, language) {
  const text = value.normalize('NFC').toLowerCase();
  const words = text.match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  return /^(ja|zh)(-|$)/i.test(language) || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)
    ? words.flatMap(word => Array.from(word)) : words;
}

function sampleOverlap(sample, script, language) {
  const source = units(sample,language), target = units(script,language);
  const length = /^(ja|zh)(-|$)/i.test(language) ? 6 : 4;
  const phrases = new Set(source.slice(length-1).map((_,i) => source.slice(i,i+length).join(' ')));
  for (let i=0; i+length<=target.length; i++) {
    const phrase = target.slice(i,i+length).join(' ');
    if (phrases.has(phrase)) return phrase;
  }
  return '';
}

// Keep accent marks. Count insertions even when every expected word is present.
function compareTranscript(expected, observed, language='') {
  const a = units(expected,language), b = units(observed,language);
  if (a.length>4096 || b.length>4096) throw new Error('Compare one scene at a time.');
  let prev = b.map((_,i)=>[i+1,0,0]);
  prev.unshift([0,0,0]);
  const cost = edits => edits[0]+edits[1]+edits[2];
  for (let i=1;i<=a.length;i++) {
    const row = [[0,i,0]];
    for (let j=1;j<=b.length;j++) {
      if (a[i-1]===b[j-1]) {row.push(prev[j-1]);continue;}
      const choices = [prev[j-1].slice(),prev[j].slice(),row[j-1].slice()];
      choices[0][2]++; choices[1][1]++; choices[2][0]++;
      row.push(choices.reduce((best,v)=>cost(v)<cost(best)?v:best));
    }
    prev = row;
  }
  const [insertions,deletions,substitutions] = prev[b.length];
  return {expectedUnits:a.length,observedUnits:b.length,insertions,deletions,substitutions};
}
// Pre-continuity H3 manifests omitted the dialogue array on one untimed shot.
// The signed adapter template contains the exact words and the named voice.
function plannedDialogue(plan, matchingCard) {
  if ((['gemini-omni','google-flow','muse','wan','kling','mlx'].includes(plan.selection?.engine) ||
      plan.selection?.engine === 'higgsfield' && plan.selection.model === 'muse_video_2_0' ||
      plan.tool === 'astra_genai_reference') && Array.isArray(plan.authoredTurns)) return plan.authoredTurns;
  const shots=plan.sceneRequest?.shots || [];
  if(!shots.length && !plan.voiceContinuity?.nativeTurns && plan.tool==='astra_genai_msr') {
    // The older shot compiler repeated the audio and picture binding before the exact words.
    const owners=plan.voiceContinuity?.speakers || [];
    const script=String(plan.args?.prompt || '').split(/\r?\n/);
    const lines=script.filter(line=>/^Turn \d+:/.test(line));
    if(script.some(line=>line.includes('"') && !lines.includes(line))) return [];
    const turns=[];
    for(const [i,line] of lines.entries()) {
      const match=/^Turn (\d+): Image (\d+)\b[^"\r\n]*? speaks\b[^"\r\n]*? using Audio (\d+)\. Only this speaker's mouth moves; other visible mouths stay closed\. Audio (\d+) \(Image (\d+)\): "([^"\r\n]+)"$/.exec(line);
      if(!match || Number(match[1])!==i+1 || match[3]!==match[4] || match[2]!==match[5]) return [];
      const speaker=owners.filter(s=>s.audioIndex===Number(match[3]) && s.imageIndices?.includes(Number(match[2])));
      if(speaker.length!==1) return [];
      turns.push({shotId:plan.shotId,speaker:speaker[0].speaker,delivery:'on_screen',text:match[6]});
    }
    return turns;
  }
  const h3=plan.args?.model==='minimax-h3' && plan.tool!=='astra_genai_reference';
  const cast=new Set((h3 ? plan.args.cast || [] : []).filter(c=>c.voicePath).map(c=>c.id));
  if(!h3 && shots.length<=1 && !shots[0]?.dialogue && plan.voiceContinuity?.nativeTurns) {
    return plan.voiceContinuity.nativeTurns.map(l=>({...l,shotId:shots[0]?.shotId || plan.shotId}));
  }
  if(!h3 || shots.length!==1 || Array.isArray(shots[0].dialogue)) {
    return shots.flatMap(shot=>(shot.dialogue || []).filter(l=>!h3 || cast.has(l.speaker)).map(l=>({...l,shotId:shot.shotId})));
  }
  const shotId=shots[0].shotId;
  const pattern=/^[^\r\n]*?speaks in the voice of \{([\w-]+)\.voice\}: "([^\r\n]*)"\s*$/gm;
  const template=String(plan.args.prompt || '');
  const turns=Array.from(template.matchAll(pattern),m=>({shotId,speaker:m[1],text:m[2]}));
  if(turns.length!==(template.match(/speaks in the voice of \{/g)||[]).length || turns.some(t=>!cast.has(t.speaker))) return [];
  if(matchingCard?.id===shotId) {
    const authored=require('../storyboard/references/scene-direction.js').orderedSpeech(matchingCard)
      .filter(l=>l.delivery!=='voiceover' && cast.has(l.speaker) && l.tts?.trim());
    if(authored.length===turns.length && turns.every((turn,i)=>turn.speaker===authored[i].speaker && turn.text===authored[i].tts))
      return turns.map((turn,i)=>({...turn,lineId:authored[i].id,delivery:authored[i].delivery}));
  }
  return turns;
}
if (typeof module==='object') module.exports={sampleOverlap,compareTranscript,plannedDialogue};
