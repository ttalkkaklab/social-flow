#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { evaluateWindowScript } = require('../../_shared/scenes-vm.js');
const { checkStory, storyHash, storySpeech } = require('./story-contract.js');
try {
  const args = process.argv.slice(2), target = args.find(a => !a.startsWith('--'));
  if (!target) throw new Error('usage: check-story.js <storyboard dir|scenes.js> [--review|--hash|--text|--map|--sent|--compare|--frames|--elapsed-before=SHOT] [--speech] [--through=N]');
  const file = fs.statSync(target).isDirectory() ? path.join(target, 'scenes.js') : target;
  const win = evaluateWindowScript(fs.readFileSync(file, 'utf8'), { filename: file });
  if (!Array.isArray(win.SCENES)) throw new Error('window.SCENES must be an array');
  const before=args.find(a=>a.startsWith('--before-event='));
  if (before && (!args.includes('--text') || !args.includes('--cuts') ||
      args.some(a=>a.startsWith('--') && !['--text','--cuts',before].includes(a))))
    throw Error('Use --before-event=KEY only with --text --cuts');
  if (args.includes('--hash')) process.stdout.write(storyHash(win) + '\n');
  else if (args.some(a=>a.startsWith('--elapsed-before='))) {
    const id = args.find(a=>a.startsWith('--elapsed-before=')).slice('--elapsed-before='.length);
    const report = require('./guide-frames.js').guideCoverage(win, path.dirname(file));
    const part = report.parts.find(p=>p.shots?.some(s=>s.shotId===id));
    if (!part) throw new Error('No story shot in a scene or part matches ' + id);
    const shot = part.shots.find(s=>s.shotId===id);
    process.stdout.write(JSON.stringify({shotId:id, part:part.key, openingWindow:shot.openingWindow,
      note:'Authored body clock from scene and part lengths. A performance or spoken line can start later within the shot.'},null,2) + '\n');
  }
  else if (args.includes('--frames')) process.stdout.write(JSON.stringify(
    require('./guide-frames.js').guideCoverage(win, path.dirname(file)), null, 2) + '\n');
  else if (args.includes('--compare')) {
    const continuity = require('./scenario-continuity.js').readScenarioContinuity(path.dirname(file), win);
    const groups = require('./structure-contract.js').sequenceRanges(win);
    const report = {dialogue:continuity.dialogue, scenarioStatus:continuity.status, groups, replayFindings:require('./structure-contract.js').replayReferences(win)};
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    if (continuity.status === 'unreadable' || (report.dialogue && report.dialogue.status !== 'matched') || groups.findings.length) process.exitCode = 1;
  }
  else if (args.includes('--sent')) {
    // Read storyboard directions before a model-specific prompt has been compiled.
    const text = value => typeof value === 'string' && value.trim() ? value.trim() : '';
    const order = require('./shot-direction.js').playbackEntries(win.SCENES).filter(row => !row.unscheduled && !['broll', 'outro'].includes(row.s.type));
    const cards = new Map((win.STRUCTURE?.scenes || []).filter(Boolean).map(scene => [scene.no, scene]));
    const shotOwned = require('./shot-video.js').isShotVideo(win);
    const out = [];
    let scene;
    for (const { s, i } of order) {
      if (s.scene !== scene) {
        scene = s.scene;
        out.push('', '— new scene —');
        const authored = !shotOwned && text(cards.get(scene)?.videoDirection?.prompt);
        if (authored) out.push('authored scene prompt (use the compiled plan to verify which directions the selected model receives): ' + authored);
      } else if (!shotOwned) {
        const part = cards.get(scene)?.parts?.find(p => p.from === s.id);
        if (text(part?.videoDirection?.prompt)) out.push('authored part prompt: ' + part.videoDirection.prompt.trim());
      }
      const action = require('./render-routing.js').performedShotAction(s,cards.get(s.scene));
      const faces = Object.entries(s.visual?.expression || {}).filter(([, cue]) => text(cue)).map(([id, cue]) => id + ' — ' + cue.trim());
      out.push(`shot ${i + 1}${text(s.id) ? ' (' + s.id + ')' : ''}${Number.isFinite(s.duration) ? ' · ' + s.duration + ' s' : ''}`,
        '  picture: ' + (action || '(no shot action written)'));
      if (text(s.shot?.videoDesign?.before)) out.splice(out.length - 1, 0, '  opens on: ' + s.shot.videoDesign.before.trim());
      if (text(s.shot?.videoDesign?.after)) out.push('  ends on: ' + s.shot.videoDesign.after.trim());
      if (text(s.sound?.diegetic)) out.push('  sound: ' + s.sound.diegetic.trim());
      if (shotOwned && text(s.videoDirection?.prompt)) out.push('  authored shot prompt: ' + s.videoDirection.prompt.trim());
      if (faces.length) out.push('  faces: ' + faces.join('; '));
      for (const line of s.narration || []) if (text(line?.tts)) out.push(`  line · ${line.delivery || 'on_screen'} · ${line.speaker || '?'}: “${line.tts.trim()}”`);
    }
    process.stdout.write(out.join('\n').trim() + '\n');
  }
  else if (args.includes('--text') || args.includes('--map')) {
    // Reading evidence must not depend on editorial metadata or a previous review.
    const mapping = args.includes('--map');
    const through = args.find(a => a.startsWith('--through='));
    if (through && (mapping || !/^--through=[1-9]\d*$/.test(through))) throw new Error('--through=N takes a positive audience event number with --text');
    let rows = !mapping && args.includes('--cuts')
      ? require('./cut-review.js').cutPerformance(win).map((x,i)=>({number:i+1,...x}))
      : win.STORY?.version === 'story-v2' || win.STORY?.authoring === 'story-first'
      ? require('./story-performance.js').storyPerformance(win, { audienceOnly: !mapping }).map((x, i) => ({ number: i + 1, ...x }))
      : storySpeech(win).map((x, i) => ({number: i + 1, shot: x.shot,
      group: x.group, quote: mapping ? x.n.sub || x.n.tts : x.n.tts || ''}));
    const unresolved = rows.filter(row => row.unresolvedTiming);
    if (before) {
      const {audienceEvents,checkPrefix}=require('./story-sequences.js');
      const byPosition=new Map();
      const events=audienceEvents(win,byPosition);
      const event=events.get(before.slice('--before-event='.length));
      const {sameMoment}=require('./story-performance.js');
      let at=rows.findIndex(r=>r.shot===event?.shot && r.event===event?.event);
      if (at<0 || !event?.quote || event.unresolvedTiming) throw Error('Cannot isolate this decision in the retained performance');
      while (at>0 && sameMoment(rows[at-1],rows[at])) at--;
      rows=rows.slice(0,at);
      checkPrefix(byPosition,rows,event);
    }
    if (through) {
      let end = Math.min(rows.length, Number(through.slice('--through='.length)));
      const { sameMoment } = require('./story-performance.js');
      while (rows[end]?.together && sameMoment(rows[end - 1], rows[end])) end++;
      rows = rows.slice(0, end);
    }
    if (!mapping && rows.some(row => row.conflictingAction))
      throw new Error('Reconcile the authored action with the graphic or recording before the blind read.');
    if (!mapping && rows.some(row => row.ambiguousSpeech))
      throw new Error('Bind each spoken group once in the order the audience hears it before reading this prefix.');
    if (!mapping && unresolved.some(uncertain => rows.some(row => row.shot === uncertain.shot)))
      throw new Error('Cannot place every cue in the requested shot. Repair its withGroup link before reading this prefix.');
    if (!mapping && rows.some(row => row.unresolvedVisual))
      throw new Error('The requested prefix has a spoken line with an unrepresented visual cue. Add its audience-safe action before the blind read.');
    if (args.includes('--speech')) rows = rows.filter(x => x.kind !== 'action' && x.kind !== 'sound');
    process.stdout.write(mapping ? JSON.stringify(rows, null, 2) + '\n'
      : rows.map(x => `${x.number}. ${x.kind ? '[shot-' + x.shot + '/e' + x.event + ' · ' + x.kind + (x.character ? ' · ' + x.character : '') + (x.to ? ' → ' + x.to : '') + (x.delivery ? ' · ' + x.delivery : '') + (x.together ? ' · simultaneous e' + x.together : '') + '] ' : ''}${x.quote}${!args.includes('--speech') && x.sounds?.length ? ' [sound: ' + x.sounds.join(' / ') + ']' : ''}`).join('\n') + '\n');
  } else {
    const findings = checkStory(win, { requireReview: args.includes('--review') });
    process.stdout.write(JSON.stringify({ violations: 0, errors: [], warnings: findings.length,
      findings, reviewRequested: args.includes('--review'),
      note: 'Editorial guidance only; this result does not certify story quality or production readiness.' }, null, 2) + '\n');
  }
} catch (e) { process.stderr.write(`check-story: ${e.message}\n`); process.exitCode = 3; }
