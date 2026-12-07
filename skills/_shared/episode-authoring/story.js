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
  const contracts = [], draft = [], text = [];
  let hiddenDepth = 0;
  const html = new HtmlParser({
    onopentag(name, attrs) {
      if (hiddenDepth || hiddenTags.test(name) || Object.hasOwn(attrs, 'hidden') || hiddenStyle.test(attrs.style || '')) hiddenDepth++;
      else if (blockBoundary.test(name)) text.push(' ');
    },
    onclosetag(name) {
      if (hiddenDepth) hiddenDepth--;
      if (!hiddenDepth && blockBoundary.test(name)) text.push(' ');
    },
    ontext(value) { if (!hiddenDepth) text.push(value); },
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
    if (!hiddenDepth && token.level === 0 && /^```scenario-json[ \t]*$/.test(lines[start]))
      contracts.push(lines.slice(start, end).join('\n'));
    draft.push(lines.slice(firstLine, start).join('\n'));
    firstLine = end;
    firstToken = i + 1;
  }
  html.end(md.renderer.render(tokens.slice(firstToken), md.options, env));
  const visible = text.join('').replace(/\s+/g, ' ').trim();
  const prose = /[\p{L}\p{N}]/u.test(visible) ? [...draft, lines.slice(firstLine).join('\n')].join('\n\n').trim() : '';
  return { prose, visible, contracts };
}

function synopsisProse(markdown) {
  return readStory(markdown).prose;
}

function scenarioProse(markdown) {
  const manuscript = readStory(markdown);
  if (!manuscript.contracts.length) return manuscript.prose;
  try {
    const { beats } = readContract(manuscript.contracts.join('\n'));
    const paragraphs = [];
    let hasEvent = false;
    for (const beat of beats || []) {
      const lines = [];
      for (const { e } of orderedPerformance(beat.events || [])) {
        if (!['action', 'dialogue', 'narration'].includes(e?.kind) || typeof e.text !== 'string') continue;
        const event = readStory(e.text);
        if (!event.prose) continue;
        hasEvent = true;
        if (!manuscript.visible.includes(event.visible))
          lines.push(e.kind === 'action' ? e.text : [e.character, e.text].filter(Boolean).join(' — '));
      }
      if (lines.length) {
        if (beat.item) paragraphs.push('## ' + beat.item);
        paragraphs.push(...lines);
      }
    }
    return hasEvent ? [manuscript.prose, ...paragraphs].filter(Boolean).join('\n\n') : '';
  } catch { return ''; }
}

module.exports = { synopsisProse, scenarioProse };
