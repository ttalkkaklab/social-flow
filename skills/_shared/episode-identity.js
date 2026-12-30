'use strict';

// Setup has only the folder name. Keep the series, season and descriptive slug.
function episodeIdentity(topic, plan) {
  const slug = topic.normalize().toLowerCase().replace(/_/g, '-');
  const match = /^(|.*?-)(ep-l|ep|s\d+e)(\d+)(?=-|$)/.exec(slug);
  const planned = Number.isSafeInteger(plan?.episodeNumber) && plan.episodeNumber > 0
    ? (plan.episodePrefix === 'EP-L' ? 'ep-l' : 'ep') + plan.episodeNumber : '';
  const digits = match?.[3].replace(/^0+(?=\d)/, '');
  const number = match ? match[1] + match[2].replace(/^s0+(?=\d)/, 's') + digits : planned;
  const tail = match ? slug.slice(match[0].length) : '';
  const normalized = match ? number + tail : slug;
  const base = normalized.replace(/(?:-(?:(?:copy|backup|retake|retry|take|draft)(?:-?\d+)?|v\d+))+$/, '');
  const range = /^-(?:ep(?:-l)?)?\d+(?:-|$)/.test(tail);
  const separate = range || /(?:^|-)(?:omnibus|compilation|trailer|teaser|special|bonus|part-?\d+|pt-?\d+)(?:-|$)/.test(base)
    || /-(?:en|ko|vi|ja|zh|es|fr|de|pt|th|id)(?:-[a-z]{2})?$/.test(base);
  const padded = match && match[3] === digits.padStart(2, '0');
  return { number, planned, base, separate, padded, copy: base !== normalized };
}

function sameFolder(a, b) {
  return a.base === b.base;
}

function compatible(a, b) {
  if ((a.id.separate || b.id.separate) && !sameFolder(a.id, b.id)) return false;
  if (a.id.number && b.id.number && a.id.number !== b.id.number) return false;
  if (a.id.planned && b.id.planned && a.id.planned !== b.id.planned) return false;
  if (a.language && b.language && a.language !== b.language) return false;
  return ['format', 'series', 'seriesPart'].every(key =>
    !a.row[key] || !b.row[key] || a.row[key] === b.row[key]);
}

function distinctStoryboards(entries) {
  const topics = new Map(entries.map(entry => [entry.row.topic, entry]));
  // Explicit review parents decide which boards appear. Keep orphans and cycles visible.
  function root(entry) {
    const seen = new Set();
    let current = entry;
    while (topics.has(current.parent)) {
      if (seen.has(current)) return entry;
      seen.add(current);
      current = topics.get(current.parent);
    }
    return current;
  }
  const roots = entries.filter(entry => root(entry) === entry);
  // A board can cite both its immediate source and an earlier original. Follow
  // all paths before deciding, without changing the graph in directory order.
  const sources = new Map(roots.map(entry => [entry, entry.sources.map(name => topics.get(name))
    .filter(Boolean).map(root).filter(owner => owner !== entry && compatible(entry, owner))]));
  function origin(entry) {
    const visited = new Set([entry]), ends = new Set();
    for (const board of visited) {
      const parents = sources.get(board);
      if (!parents.length) ends.add(board);
      for (const parent of parents) visited.add(parent);
    }
    const [owner, ...others] = ends;
    return owner && compatible(entry, owner) && others.every(other =>
      compatible(entry, other) && sameBoard(owner, other)) ? owner : entry;
  }
  const origins = new Map(roots.map(entry => [entry, origin(entry)]));
  function sameBoard(a, b) {
    if (a.real === b.real) return true;
    if (!compatible(a, b)) return false;
    if (sameFolder(a.id, b.id)) return true;
    const x = a.row, y = b.row;
    if (!a.id.number || a.id.number !== b.id.number ||
        x.format !== y.format || x.series !== y.series || x.seriesPart !== y.seriesPart) return false;
    if (a.outline && a.outline === b.outline) return true;
    return x.title.normalize() === y.title.normalize() && !/^EP(?:-L)?\d+$/i.test(x.title);
  }
  // A source can itself be a hidden copy. Compare the boards it represents
  // even when the intermediate folder never gets a card.
  function duplicate(a, b) {
    return sameBoard(a, b) || (compatible(a, b) && sameBoard(origins.get(a), origins.get(b)));
  }
  // A real release can end in -v3. A renamed board pointing to it is still
  // the copy. Within one folder family, prefer the base and the EP01 spelling.
  const renamed = entry => !sameFolder(entry.id, origins.get(entry).id);
  function preferred(a, b) {
    return Number(b.row.has.html) - Number(a.row.has.html) ||
      Number(b.row.has.scenes) - Number(a.row.has.scenes) ||
      Number(renamed(a)) - Number(renamed(b)) ||
      Number(a.id.copy) - Number(b.id.copy) ||
      Number(b.id.padded) - Number(a.id.padded) ||
      a.row.topic.length - b.row.topic.length || a.row.topic.localeCompare(b.row.topic, 'en');
  }
  const kept = [];
  for (const entry of roots.sort(preferred)) {
    if (!kept.some(other => duplicate(entry, other))) kept.push(entry);
  }
  return kept.map(e => e.row).sort((a, b) => b.topic.localeCompare(a.topic, 'en', { numeric: true }));
}

module.exports = { episodeIdentity, sameFolder, distinctStoryboards };
