'use strict';

// Whether each person kept the size, relative height and build the Blender guide and their sheet gave them.
// A host reads the same body span in the guide and in the finished picture, so a seated or bent pose needs no
// estimate of its own. The result is advice beside the composition check: no verdict, basis or gate reads it.
// ponytail: trial limits from 12 boards, set wide enough for a reading error of about one percent of the frame.
const SCALE = [0.8, 1.25], PAIR = 1.1, SMALLEST = 0.15;
const BODY_VIEWS = ['front', 'back', 'outfit', 'proportion'];

const span = row => row ? row.feet - row.crown : 0;

/** Findings for one picture, and what to draw again: the whole picture, or only the people who differ. */
function compareBodies(people) {
  const findings = [], redo = new Set(), tooSmall = [], sizes = [];
  for (const person of people) {
    if (person.build === 'changed') { findings.push('body_build ' + person.id); redo.add(person.id); }
    if (!person.guide || !person.picture) continue;
    const guide = span(person.guide), scale = span(person.picture) / guide;
    if (guide < SMALLEST) { tooSmall.push(person.id); continue; }
    sizes.push({ id: person.id, scale: Number(scale.toFixed(3)) });
  }
  const off = sizes.filter(({ scale }) => scale < SCALE[0] || scale > SCALE[1]);
  for (const { id, scale } of off) findings.push(`body_scale ${id} ${scale}`);
  // One camera moves everyone the same way. Then the framing is wrong, and an edit would inherit it.
  const whole = off.length > 0 && off.length === sizes.length && new Set(off.map(({ scale }) => scale > 1)).size === 1;
  if (!whole) for (const { id } of off) redo.add(id);
  for (const [i, a] of sizes.entries()) for (const b of sizes.slice(i + 1)) {
    if (Math.max(a.scale, b.scale) <= PAIR * Math.min(a.scale, b.scale)) continue;
    const [wrong, other] = Math.abs(Math.log(a.scale)) >= Math.abs(Math.log(b.scale)) ? [a, b] : [b, a];
    findings.push(`body_height_ratio ${wrong.id} ${other.id} ${(wrong.scale / other.scale).toFixed(3)}`);
    redo.add(wrong.id);
  }
  return { findings, sizes, ...(tooSmall.length ? { tooSmall } : {}),
    ...(findings.length ? { redo: whole ? 'picture' : [...redo] } : {}) };
}

/**
 * One row per finished picture that has a Blender guide: which files to look at and, once read, how the bodies compare.
 * `slots` are the picture checks, `card` the saved shot, `asset` reads a board path, `sent` returns the saved request's references.
 */
function inspectBodies({ card, slots, people, panels, reads = [], asset, sent }) {
  const preview = card.visual?.stagingPreview;
  if (!preview || !people.length) return [];
  return slots.flatMap(({ slot, sha256, image }) => {
    const index = Number(slot.split('-')[1]), mark = card.visual.guideFrames?.[index - 1];
    const key = !mark ? slot : mark.cameraAnchor === 'start' || mark.triggers?.includes('opening') ? 'start' : mark.cameraAnchor === 'end' ? 'end' : slot;
    const guide = asset((key === 'start' || key === 'end' ? preview[key] : preview.waypoints?.[index])?.path);
    if (!sha256 || !guide?.sha256) return [];
    const references = sent(image);
    const row = { slot, sha256, guide, drawnFromThisGuide: card.visual.stagedPictures?.[key]?.guide === guide.sha256,
      people: (mark?.visibleSubjects ? people.filter(id => mark.visibleSubjects.includes(id)) : people).map(id => ({ id, panel: panels(id),
        ...(references ? { bodySent: BODY_VIEWS.some(view => references.some(ref => ref.id === `${card.id}-${id}-${view}`)) } : {}) })) };
    const read = reads.find(r => r.slot === slot);
    if (!read) return [{ ...row, status: 'unread' }];
    if (read.sha256 !== sha256 || read.guideSha256 !== guide.sha256) return [{ ...row, status: 'stale' }];
    return [{ ...row, status: 'read', ...compareBodies(read.people) }];
  });
}

module.exports = { compareBodies, inspectBodies };
