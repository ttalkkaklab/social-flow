'use strict';
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');

// An authored timeline or cue list still owns its post-production music.
function implicitBed(plan, timeline) {
  const optedCards = Object.keys(plan.h3MusicCards);
  if (!optedCards.length || timeline || plan.authoredBaseMusic ||
      (fs.existsSync('bgm.tsv') && fs.readFileSync('bgm.tsv', 'utf8').split(/\r?\n/).some(row => row.trim() && !row.startsWith('#')))) return 'legacy';
  return optedCards.length === plan.cards.length || !fs.existsSync('bgm.wav') ? 'silent' : 'gated';
}

function render(plan, fps, bed) {
  const cards = plan.h3MusicCards;
  if (!Object.keys(cards).length) return;
  const rows = fs.readFileSync('work/edit-timeline.tsv', 'utf8').trim().split(/\r?\n/).map(row => row.split('\t'));
  const overlay = Object.values(cards).some(card => card.overlay);
  const inputs = [], filters = [], outputs = [], gates = [];
  let index = 0;
  for (const [card, start, frames, , , , sourceIn] of rows) {
    const seconds = Number(frames) / fps;
    if (cards[card] && bed === 'gated') gates.push([Number(start) / fps, (Number(start) + Number(frames)) / fps]);
    if (!overlay) continue;
    inputs.push('-i', `work/n${card}.wav`);
    const voice = index++;
    filters.push(`[${voice}:a]aformat=channel_layouts=stereo[voice${card}]`);
    if (cards[card]?.overlay) {
      inputs.push('-ss', sourceIn, '-t', String(seconds), '-i', cards[card].source);
      filters.push(`[${index++}:a:0]aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS[clip${card}]`);
      filters.push(`[voice${card}][clip${card}]amix=inputs=2:duration=first:normalize=0[card${card}]`);
      outputs.push(`[card${card}]`);
    } else {
      outputs.push(`[voice${card}]`);
    }
  }
  if (gates.length) fs.appendFileSync('work/bgmgate.list', gates.map(row => row.join('\t') + '\n').join(''));
  if (!overlay) return;
  filters.push(outputs.join('') + `concat=n=${outputs.length}:v=0:a=1[primary]`);
  execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', ...inputs, '-filter_complex', filters.join(';'),
    '-map', '[primary]', '-ar', '48000', '-c:a', 'pcm_f32le', 'work/scored-primary.wav'], {stdio:'inherit'});
}

if (require.main === module) {
  const plan = JSON.parse(fs.readFileSync('build-plan-check.json', 'utf8'));
  if (process.argv[2] === 'bed') console.log(implicitBed(plan, process.argv[3] === '1'));
  else render(plan, Number(process.argv[2]), process.argv[3]);
}
