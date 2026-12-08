'use strict';

const { MarkdownIt, HtmlParser } = require('./markdown-runtime.cjs');
const { readContract } = require('../../storyboard/references/scenario-v2.js');
const { orderedPerformance } = require('../../storyboard/references/story-performance.js');

const md = new MarkdownIt('commonmark');
// This renderer only collects text. Every syntactically valid destination is eligible.
md.validateLink = () => true;
md.renderer.rules.link_open = (tokens, i, options, env, renderer) =>
  tokens[i].markup === 'autolink' ? '<a hidden>' : renderer.renderToken(tokens, i, options);
md.renderer.rules.image = md.renderer.rules.code_block = () => '';

const hiddenTags = /^(?:head|script|style|template|title|h[1-6])$/;
const hiddenStyle = /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\s*(?:!important\s*)?(?:;|$)/i;
const blockBoundary = /^(?:p|div|br|li|h[1-6])$/;

function readStory(markdown) {
  const source = (markdown || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
    .replace(/^(?:[ \t]*\n)*---[ \t]*\n(?:[^]*?\n)?(?:---|\.\.\.)[ \t]*(?:\n|$)/, '');
  const lines = source.split('\n');
  const env = {};
  const tokens = md.parse(source, env);
  const contracts = [], synopsisPlans = [], draft = [], text = [];
  let hiddenDepth = 0, depth = 0;
  const disclosures = [];
  const visibleNow = () => !hiddenDepth && disclosures.every(row => row.inSummary);
  const hasRawHtml = tokens.some(t => t.type === 'html_block' || t.children?.some(child => child.type === 'html_inline'));
  const html = new HtmlParser({
    onopentag(name, attrs) {
      depth++;
      const parent = disclosures.at(-1);
      if (name === 'summary' && parent?.depth === depth - 1 && !parent.seenSummary) {
        parent.seenSummary = true;
        parent.inSummary = true;
      }
      if (name === 'details' && !Object.hasOwn(attrs,'open')) disclosures.push({depth, inSummary:false, seenSummary:false});
      if (hiddenDepth || hiddenTags.test(name) || Object.hasOwn(attrs, 'hidden') || hiddenStyle.test(attrs.style || '')) hiddenDepth++;
      else if (visibleNow() && blockBoundary.test(name)) text.push('\n');
    },
    onclosetag(name) {
      if (hiddenDepth) hiddenDepth--;
      const parent = disclosures.at(-1);
      if (name === 'summary' && parent?.depth === depth - 1) parent.inSummary = false;
      if (name === 'details' && parent?.depth === depth) disclosures.pop();
      depth--;
      if (visibleNow() && blockBoundary.test(name)) text.push('\n');
    },
    ontext(value) { if (visibleNow()) text.push(value); },
  });
  let firstToken = 0, firstLine = 0;
  for (const [i, token] of tokens.entries()) {
    if (token.type === 'inline' && tokens[i - 2]?.type === 'list_item_open' &&
        /^\[[ xX]\](?:\s|$)/.test(token.content) && token.children[0]?.type === 'text') {
      token.children[0].content = token.children[0].content.replace(/^\[[ xX]\]/, '');
    }
    if (token.type !== 'fence') continue;
    html.write(md.renderer.render(tokens.slice(firstToken, i), md.options, env));
    const [start, end] = token.map;
    if (visibleNow() && token.level === 0 && /^```scenario-json[ \t]*$/.test(lines[start]))
      contracts.push(lines.slice(start, end).join('\n'));
    if (visibleNow() && token.level === 0 && lines[start].trimEnd() === '```synopsis-json' && lines[end - 1]?.trimEnd() === '```')
      synopsisPlans.push(token.content);
    draft.push(lines.slice(firstLine, start).join('\n'));
    firstLine = end;
    firstToken = i + 1;
  }
  html.end(md.renderer.render(tokens.slice(firstToken), md.options, env));
  const visible = text.join('').replace(/\s+/g, ' ').trim();
  const prose = /[\p{L}\p{N}]/u.test(visible) ? [...draft, lines.slice(firstLine).join('\n')].join('\n\n').trim() : '';
  const paragraphs = text.join('').split(/\n+/).map(s => s.replace(/\s+/g,' ').trim()).filter(Boolean);
  return { prose, visible, contracts, synopsisPlans, hasRawHtml, paragraphs };
}

function synopsisProse(markdown) {
  return readStory(markdown).prose;
}

// Match legacy quoted lines within their scene. A conflicting quotation belongs in
// the review findings, not at the end of the episode as another performed line.
function quotations(text) {
  return [...text.matchAll(/“([^”]+)”|"([^"\n]+)"|「([^」]+)」|«([^»]+)»/gu)]
    .map(match => ({text:match[1] ?? match[2] ?? match[3] ?? match[4], start:match.index+1}));
}

function legacyDialogue(section, beat, seen, findings) {
  const visible = readStory(section).visible;
  const quotes = quotations(visible).map(quote => quote.text.trim());
  if (!quotes.length) return;
  const spoken = orderedPerformance(beat.events || []).map(({e}) => e)
    .filter(e => ['dialogue','narration'].includes(e.kind) && typeof e.text === 'string');
  const words = spoken.map(e => readStory(e.text).visible);
  // Several consecutive lines from one speaker may share a pair of quotation marks.
  const matched = new Set();
  const unmatched = quotes.filter(quote => {
    let found = false;
    for (let start = 0; start < words.length; start++) {
      let run = '';
      for (let end = start; end < words.length; end++) {
        run += (end === start ? '' : ' ') + words[end];
        if (!quote.startsWith(run)) break;
        if (quote === run) {
          for (let i = start; i <= end; i++) matched.add(spoken[i]);
          found = true;
          break;
        }
      }
    }
    return !found;
  });
  for (const e of spoken.filter(e => seen.has(e))) {
    if (matched.has(e) || (unmatched.length && spoken.length === 1)) {
      findings.push({code:'dialogue_mismatch', scene:beat.item, key:e.key,
        manuscript:matched.has(e) ? [e.text] : unmatched, character:e.character, eventText:e.text});
    }
  }
  if (!unmatched.length) return;
  const missing = spoken.filter(e => !matched.has(e) && !seen.has(e));
  for (const e of missing) {
    findings.push({code:'dialogue_mismatch', scene:beat.item, key:e.key, manuscript:unmatched,
      character:e.character, eventText:e.text});
    seen.add(e);
  }
}

function scenarioDocument(markdown) {
  const manuscript = readStory(markdown), findings = [];
  if (!manuscript.contracts.length) return {prose:manuscript.prose, findings};
  try {
    const { beats = [] } = readContract(manuscript.contracts.join('\n'));
    const byKey = new Map(), seen = new Set();
    for (const beat of beats) {
      for (const e of beat.events || []) {
        if (e.key && ['dialogue','narration'].includes(e.kind))
          byKey.set(e.key, byKey.has(e.key) ? null : e);
      }
    }
    const sections = manuscript.prose.split(/(?=^##[ \t]+\S)/gm);
    const headingCount = sections.filter(section => /^##[ \t]+/.test(section)).length;
    let headingIndex = 0;
    const prose = sections.map(section => {
      const heading = /^##[ \t]+([^\n]+)/.exec(section);
      let beat = beats.length === 1 ? beats[0] : null;
      if (heading) {
        const title = heading[1].trim();
        const number = /^(\d+)[.)]\s/.exec(title);
        beat = number ? beats[Number(number[1])-1] : beats.find(b => b.item === title)
          || (headingCount === beats.length && beats[headingIndex]);
        headingIndex++;
      }
      const rendered = section.replace(/\{\{dialogue:([^{}\n]+)\}\}/g, (marker,key) => {
        const e = byKey.get(key);
        if (!e?.text || !beat?.events?.includes(e)) {
          findings.push({code:'invalid_dialogue_reference',key});
          return marker;
        }
        seen.add(e);
        return (e.audience?.speaker || e.character) + ' — “' + e.text + '”';
      });
      if (beat) legacyDialogue(section.slice(heading?.[0].length || 0),beat,seen,findings);
      return rendered;
    }).join('');
    const paragraphs = [];
    let hasEvent = false;
    for (const beat of beats) {
      const lines = [];
      for (const { e } of orderedPerformance(beat.events || [])) {
        if (!['action', 'dialogue', 'narration'].includes(e?.kind) || typeof e.text !== 'string') continue;
        const event = readStory(e.text);
        if (!event.prose) continue;
        hasEvent = true;
        if (!seen.has(e) && !manuscript.visible.includes(event.visible))
          lines.push(e.kind === 'action' ? e.text : [e.character, e.text].filter(Boolean).join(' — '));
      }
      if (lines.length) {
        if (beat.item) paragraphs.push('## ' + beat.item);
        paragraphs.push(...lines);
      }
    }
    return {prose:hasEvent ? [prose, ...paragraphs].filter(Boolean).join('\n\n') : '', findings};
  } catch { return {prose:'',findings}; }
}

// A legacy scene may combine several actions and quotes in a prose paragraph.
function editScenarioLine(source, edit) {
  const block = /^(```scenario-json[^\S\n]*\n)([\s\S]*?)^(```[^\S\n]*$)/m.exec(source);
  const data = readContract(source);
  const beat = data.beats?.[edit.beat - 1], e = beat?.events?.[edit.event - 1];
  if (!e || !['dialogue','narration'].includes(e.kind)) throw Error('Select a spoken scenario event by its 1-based beat and event.');
  const manuscript = source.slice(0,block.index), suffix = source.slice(block.index + block[0].length);
  if (readStory(suffix).prose) throw Error('Use a full detail write for manuscripts with prose after the scenario contract.');
  const headings = [...manuscript.matchAll(/^##\s+([^\n]+)$/gm)];
  const heading = headings.find(h => Number(/^(\d+)[.)]\s/.exec(h[1])?.[1]) === edit.beat || h[1].trim() === beat.item)
    || (headings.length === data.beats.length && headings[edit.beat - 1]);
  const start = heading ? heading.index + heading[0].length : 0;
  const end = heading ? headings[headings.indexOf(heading) + 1]?.index ?? manuscript.length : manuscript.length;
  let section = manuscript.slice(start,end);
  if (!heading && data.beats.length > 1 && readStory(section).prose)
    throw Error('Cannot identify the scene in this manuscript. Use a full detail write with numbered scene headings.');
  const marker = e.key && '{{dialogue:' + e.key + '}}';
  const literal = quotations(section).filter(q => q.text === e.text);
  if (marker && section.includes(marker)) {
    const conflict = scenarioDocument(source).findings.some(finding => finding.key === e.key);
    if (conflict) throw Error('Resolve the duplicate or conflicting dialogue reference in ' + beat.item + ' before editing.');
  } else {
    const peers = beat.events.filter(row => ['dialogue','narration'].includes(row.kind) && row.text === e.text);
    if (literal.length === 1 && peers.length === 1 && !edit.speaker) {
      const at = literal[0].start;
      section = section.slice(0,at) + edit.text + section.slice(at + e.text.length);
    } else if (readStory(section).prose) {
      throw Error('Cannot match this legacy dialogue unambiguously in ' + beat.item +
        '. Bind its prose to a unique {{dialogue:key}} in a full detail write. Event: ' + e.text);
    }
  }
  e.text = edit.text;
  if (edit.speaker) {
    e.character = edit.speaker.character;
    e.audience = {...e.audience, speaker:edit.speaker.label};
  }
  return manuscript.slice(0,start) + section + manuscript.slice(end) + block[1] +
    JSON.stringify(data,null,2) + '\n' + block[3] + suffix;
}

function scenarioProse(markdown) {
  return scenarioDocument(markdown).prose;
}

module.exports = { readStory, synopsisProse, scenarioProse, scenarioDocument, editScenarioLine };
