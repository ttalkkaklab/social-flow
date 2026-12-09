'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { renderedClock } = require('./music-timeline.js');
const { evaluateWindowScript } = require('../../_shared/scenes-vm.js');
function main([mode, rate, seconds, boardFile, from, to]) {
  const fps = Number(rate), length = Number(seconds);
  const rows = fs.readFileSync('work/edit-timeline.tsv','utf8').trim().split('\n').map(line => line.split('\t'));
  if (mode === 'resolve') {
    const plan = JSON.parse(fs.readFileSync('sfx-spans.json', 'utf8'));
    // The sound editor can return a sub-millisecond trim. anchorTime snaps it to a PCM sample.
    const { anchorTime } = renderedClock(plan, rows, fps, length, t => Number.isFinite(t) && t >= 0);
    const resolved = plan.spans.map(span => {
      const start = anchorTime(span.start);
      if (start >= anchorTime({ ...span.start, atSeconds: 'end' })) throw new Error('audience_span_invalid: start at or beyond the rendered cut end: ' + span.id);
      const stop = span.end ? anchorTime(span.end) : span.limit ? anchorTime(span.limit) : length;
      let fade = span.fadeOutSeconds ?? 0;
      if (!(stop > start && fade >= 0 && fade <= stop - start + 1e-8)) throw new Error('audience_span_invalid: ' + span.id);
      const duration = Number(execFileSync('ffprobe', ['-v','error','-show_entries','format=duration','-of','csv=p=0',span.assetPath], {encoding:'utf8'}).trim());
      if (!(duration > 0)) throw new Error('Unreadable audience asset: ' + span.assetPath);
      const inPoint = span.sourceStartSeconds ?? 0;
      const sourceSample = Math.round(inPoint * 48000), sourceStartSeconds = sourceSample / 48000;
      if (!Number.isFinite(inPoint) || inPoint < 0 || sourceStartSeconds >= duration)
        throw new Error('audience_span_invalid: source audio in-point outside asset: ' + span.id);
      const remaining = duration - sourceStartSeconds, played = Math.min(remaining, stop - start);
      const fadeIn = span.fadeInSeconds ?? 0;
      if (!Number.isFinite(fadeIn) || fadeIn < 0 || fadeIn > played + 1e-8)
        throw new Error('audience_span_invalid: entrance fade exceeds playable excerpt: ' + span.id);
      // Ramp a nonzero source cut for at least one millisecond to avoid a waveform discontinuity.
      const entranceSamples = Math.min(Math.round(played * 48000), Math.max(sourceSample > 0 ? 48 : 0, Math.round(fadeIn * 48000)));
      if (!span.end && span.limit && remaining > played) fade = Math.min(0.02, played);
      // Fade starts relative to the authored endpoint. A shorter asset may already be silent.
      const fadeStart = Math.max(0, stop - start - fade);
      console.log([start, span.assetPath, span.separationLu, stop - start, fade, sourceSample, entranceSamples].join('\t'));
      return { ...span, bodyStartSeconds:start, bodyEndSeconds:start + played, sourceSeconds:duration,
        sourceStartSeconds, sourceEndSeconds: sourceStartSeconds + played, effectiveFadeInSeconds: entranceSamples / 48000,
        fadeStartSeconds:fade ? start + fadeStart : null, listening:'not_reviewed' };
    });
    fs.writeFileSync('work/audience-resolved.json', JSON.stringify(resolved, null, 2) + '\n');
    return;
  }
  const music = mode === 'compare-music';
  if (!music && mode !== 'compare') throw new Error('expected resolve or compare');
  const board = evaluateWindowScript(fs.readFileSync(boardFile, 'utf8'));
  const ordered = board.SCENES, a = ordered.findIndex(s => s.id === from), b = ordered.findIndex(s => s.id === to);
  if (a < 0 || b < a || ordered.slice(a,b+1).some(s => ['broll','outro'].includes(s.type))) throw new Error('Choose continuous body shots in playback order');
  if (music) {
    const plan = JSON.parse(fs.readFileSync('build-plan-check.json','utf8'));
    const takes = plan.h3MusicCards;
    if (ordered.slice(a,b+1).some(s => plan.unknownScoreCards?.includes(s.id)))
      throw new Error('The selected edit has unknown native music. Supply a verified dry take for music comparison.');
    const nativeScenes = new Set((board.STRUCTURE?.scenes ?? []).filter(s => s.music?.decision === 'native').map(s => s.no));
    if (ordered.slice(a,b+1).some((s,i) => nativeScenes.has(s.scene) || takes?.[a+i]?.nativeScore))
      throw new Error('Music comparison needs an unscored source take; its native score cannot be isolated from its dialogue.');
  }
  const shots = board.SCENES.map((s,card) => ({id:s.id,card}));
  const clock = renderedClock({version:1,spans:[],shots},rows,fps,length);
  const start = clock.anchorTime({shotId:from,atSeconds:0}), end = clock.anchorTime({shotId:to,atSeconds:'end'});
  // Float PCM retains identical base samples, including headroom above 0 dBFS. Use one
  // shared playback gain for both previews, measured over the actual selected region.
  const label = music ? 'music' : 'audience';
  const sources = [music ? 'work/music-off.wav' : 'work/audience-base.wav','work/audience-on.wav'];
  const clip = ['-ss', String(start), '-t', String(end-start)];
  const peaks = sources.map(file => {
    const child = require('node:child_process').spawnSync('ffmpeg',['-hide_banner','-nostats',...clip,'-i',file,'-af','astats=metadata=0','-f','null','-'], { encoding:'utf8' });
    const peaks = [...(child.stderr || '').matchAll(/Peak level dB: (-inf|[-\d.]+)/g)].map(m => m[1] === '-inf' ? -Infinity : Number(m[1]));
    if (child.status !== 0 || !peaks.length || peaks.some(Number.isNaN)) throw new Error('Cannot measure comparison headroom: '+file);
    return Math.max(...peaks);
  });
  const gain = Math.min(0,-1-Math.max(...peaks));
  const tmp = fs.mkdtempSync('work/audience-compare-');
  try {
    for (const [i, name] of ['off','on'].entries()) {
      const out = path.join(tmp,name+'.mov');
      execFileSync('ffmpeg',['-y','-v','error',...clip,'-i','work/video.mp4',...clip,'-i',sources[i],
        '-map','0:v:0','-map','1:a:0','-af','volume='+gain+'dB','-c:v','libx264','-crf','15','-c:a','pcm_s24le',out]);
    }
    for (const name of ['off','on']) fs.renameSync(path.join(tmp,name+'.mov'),label+'-'+name+'.mov');
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
  if (music) require('./score-review.js').writeComparison(path.resolve(boardFile),from,to,process.cwd());
  console.log(JSON.stringify({ from,to,bodyStartSeconds:start,bodyEndSeconds:end,gainDb:gain,files:[label+'-off.mov',label+'-on.mov'],listening:'not_reviewed' }));
}
if (require.main === module) { try { main(process.argv.slice(2)); } catch(e) {console.error(e.message);process.exitCode=1;} }
