'use strict';

const { readContract } = require('../../storyboard/references/scenario-v2.js');
const { orderedPerformance } = require('../../storyboard/references/story-performance.js');

const listMarker = /^( {0,3})(?:[-+*]|\d{1,9}[.)])(?:([ \t]+)|$)/;
const voidTags = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const hiddenTags = /^(?:head|script|style|template|title|h[1-6])$/;

function hiddenAttributes(attributes) {
  const pairs = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const [, name, quoted, single, bare] of attributes.matchAll(pairs)) {
    const value = quoted ?? single ?? bare ?? '';
    if (name.toLowerCase() === 'hidden' || (name.toLowerCase() === 'style' &&
      /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\s*(?:!important\s*)?(?:;|$)/i.test(value))) return true;
  }
  return false;
}

// Keep text nodes, including children of ordinary formatting tags. Track nested
// hidden elements so an inner closing tag cannot expose its parent's contents.
function htmlText(source) {
  const markup = /<!--[^]*?(?:-->|$)|<![A-Z][^>]*>|<\?[^]*?\?>|<(?:[a-z][\w+.-]*:[^<>\s]+|[^<>\s@]+@[^<>\s@]+)>|<(\/?)([a-z][\w:-]*)\b((?:[^"'<>]|"[^"]*"|'[^']*')*)>/gi;
  const hidden = [];
  let text = '', start = 0;
  for (const token of source.matchAll(markup)) {
    if (!hidden.length) text += source.slice(start, token.index);
    start = token.index + token[0].length;
    const tag = token[2]?.toLowerCase();
    if (!tag) continue;
    if (token[1]) {
      const index = hidden.lastIndexOf(tag);
      if (index >= 0) hidden.length = index;
    } else if (!voidTags.has(tag) && (hidden.length || hiddenTags.test(tag) || hiddenAttributes(token[3]))) {
      hidden.push(tag);
    }
    if (!hidden.length && /^(?:p|div|br|li|h[1-6])$/.test(tag)) text += '\n';
  }
  return text + (hidden.length ? '' : source.slice(start));
}

function closing(text, start, open, close) {
  let depth = 1;
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === open) depth++;
    else if (text[i] === close && --depth === 0) return i;
  }
  return -1;
}

// A title may contain a closing parenthesis. Only the final delimiter ends the link.
function linkEnd(source, start) {
  let cursor = start + 1;
  while (/\s/.test(source[cursor] || 'x')) cursor++;
  if (source[cursor] === '<') {
    const end = source.indexOf('>', cursor + 1);
    if (end < 0) return -1;
    cursor = end + 1;
  } else {
    while (cursor < source.length && !/[\s)]/.test(source[cursor])) {
      if (source[cursor] === '(') {
        cursor = closing(source, cursor, '(', ')');
        if (cursor < 0) return -1;
      } else if (source[cursor] === '\\') cursor++;
      cursor++;
    }
  }
  const tail = /^\s*(?:(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^)\\])*\))\s*)?\)/.exec(source.slice(cursor));
  return tail ? cursor + tail[0].length - 1 : -1;
}

const referenceKey = label => label.trim().replace(/\s+/g, ' ').toLowerCase();

// Discard image descriptions and destinations. An ordinary link contributes
// only its label. Unresolved brackets remain manuscript text.
function inlineText(source, references) {
  const ends = new Map(), opens = [];
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '\\') i++;
    else if (source[i] === '[') opens.push(i);
    else if (source[i] === ']' && opens.length) ends.set(opens.pop(), i);
  }
  let result = '';
  for (let i = 0; i < source.length; i++) {
    if (source[i] === '\\' && /[!-/:-@\[-`{-~]/.test(source[i + 1] || ' ')) {
      result += source[++i];
      continue;
    }
    const image = source.startsWith('![', i);
    if (!image && source[i] !== '[') {
      result += source[i];
      continue;
    }
    const opening = image ? i + 1 : i;
    const end = ends.get(opening) ?? -1;
    if (end < 0) { result += source[i]; continue; }
    const label = source.slice(opening + 1, end);
    const next = end + 1;
    let last = -1;
    if (source[next] === '(') last = linkEnd(source, next);
    else if (source[next] === '[') {
      const finish = ends.get(next) ?? -1;
      if (finish >= 0 && references.has(referenceKey(source.slice(next + 1, finish) || label))) last = finish;
    } else if (references.has(referenceKey(label))) last = end;
    if (last < 0) { result += source[i]; continue; }
    if (!image) result += inlineText(label, references);
    i = last;
  }
  return result.replace(/&#(x[\da-f]+|\d+);/gi, (_, digits) => {
    const value = /^x/i.test(digits) ? parseInt(digits.slice(1), 16) : Number(digits);
    return value <= 0x10ffff ? String.fromCodePoint(value) : ' ';
  }).replace(/&[a-z][a-z\d]*;/gi, ' ').replace(/[*~`]|(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, '');
}

// This reader handles the block forms used in story documents. Keep the authored
// Markdown for review, and separately collect paragraphs for the presence check.
function readStory(markdown) {
  const source = (markdown || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
    .replace(/^(?:[ \t]*\n)*---[ \t]*\n(?:[^]*?\n)?(?:---|\.\.\.)[ \t]*(?:\n|$)/, '');
  // Mark the contract's position while removing its code. Only a fence outside
  // hidden HTML and other fences can supply structured events to the review.
  let contractMark = '\uE000';
  while (source.includes(contractMark)) contractMark += '\uE001';
  const manuscript = [], blocks = [];
  let fence, quoteDepth = 0, indent = 0;
  for (const line of source.split('\n')) {
    const prefix = /^(?: {0,3}(?:>[ \t]?|(?:[-+*]|\d{1,9}[.)])[ \t]+))+/.exec(line)?.[0] || '';
    const depth = prefix.split('>').length - 1;
    const content = line.slice(prefix.length);
    if (fence && (depth < quoteDepth || (indent && line.trim() && !line.startsWith(' '.repeat(indent))))) fence = undefined;
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(content);
    if (fence) {
      if (marker && marker[1].startsWith(fence) && !marker[2].trim()) fence = undefined;
      continue;
    }
    if (marker && !(marker[1][0] === '`' && marker[2].includes('`'))) {
      fence = marker[1];
      quoteDepth = depth;
      indent = depth ? 0 : prefix.length;
      manuscript.push(/^```scenario-json[ \t]*$/.test(line) ? contractMark : '');
    } else manuscript.push(line);
  }
  const reviewed = manuscript.join('\n').replace(/<!--[^]*?(?:-->|$)/g, '');
  const draft = reviewed.replaceAll(contractMark, '');
  // Inline code is literal reader text. Protect its punctuation while parsing
  // HTML and links, then decode it with the other numeric references.
  const literalCode = draft.replace(/(?<!`)(`+)(?!`)([^]*?)(?<!`)\1(?!`)/g, (_, ticks, literal) =>
    literal.replace(/[!-/:-@\[-`{-~]/g, mark => '&#' + mark.codePointAt(0) + ';'));
  const lines = htmlText(literalCode).split('\n');
  const references = new Set();
  let paragraph = [], listIndent = 0, previousDepth = 0;
  const flush = () => { if (paragraph.length) blocks.push(paragraph.join('\n')); paragraph = []; };
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i], depth = 0, newItem = false, marker;
    while (true) {
      const quote = /^ {0,3}>[ \t]?/.exec(line);
      if (quote) { line = line.slice(quote[0].length); depth++; continue; }
      marker = listMarker.exec(line);
      if (!marker) break;
      flush();
      newItem = true;
      listIndent = marker[0].length;
      line = line.slice(listIndent).replace(/^\[[ xX]\](?:\s+|$)/, '');
    }
    if (depth !== previousDepth && (depth || /^ {0,3}(?:=+|-+)\s*$/.test(line))) flush();
    previousDepth = depth;
    if (!newItem && listIndent && line.startsWith(' '.repeat(listIndent))) line = line.slice(listIndent);
    else if (!newItem && /^\S/.test(lines[i])) listIndent = 0;
    if (!line.trim() || /^ {0,3}#{1,6}(?:\s|$)/.test(line)) { flush(); continue; }
    if (/^ {0,3}(?:=+|-+)[ \t]*$/.test(line)) { paragraph = []; continue; }
    if (/^ {0,3}(?:(?:\*[ \t]*){3,}|(?:_[ \t]*){3,}|(?:-[ \t]*){3,})$/.test(line)) { flush(); continue; }
    if (!paragraph.length && /^(?: {4}| {0,3}\t)/.test(line)) continue;
    const definition = /^ {0,3}\[((?:\\.|[^\]\\])+)\]:[ \t]*(.*)$/.exec(line);
    if (definition && !paragraph.length) {
      references.add(referenceKey(definition[1]));
      if (!definition[2] && /^\s*\S/.test(lines[i + 1] || '')) i++;
      if (/^\s*(?:"[^"]*"|'[^']*'|\([^)]*\))\s*$/.test(lines[i + 1] || '')) i++;
      continue;
    }
    paragraph.push(line);
  }
  flush();
  const visible = blocks.map(block => inlineText(block, references)).join('\n').replace(/\s+/g, ' ').trim();
  return { prose: /[\p{L}\p{N}]/u.test(visible) ? draft.trim() : '', visible,
    hasContract: reviewed.includes(contractMark) && htmlText(reviewed).includes(contractMark) };
}

function synopsisProse(markdown) {
  return readStory(markdown).prose;
}

function scenarioProse(markdown) {
  const manuscript = readStory(markdown);
  if (!manuscript.hasContract) return manuscript.prose;
  try {
    const { beats } = readContract(markdown);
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
