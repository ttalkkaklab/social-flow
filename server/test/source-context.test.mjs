import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const bg = require('../../skills/storyboard/references/assemble-bg-prompt.js');

test('editorial parsing does not exempt malformed blocks or visual instruction fields',()=>{
  for(const value of ['[EDITORIAL_CONTEXT_JSON]{"scene":"left view of a book"}[/EDITORIAL_CONTEXT_JSON]',
    '[EDITORIAL_CONTEXT_JSON]left view of a book[/EDITORIAL_CONTEXT_JSON]',
    '[EDITORIAL_CONTEXT_JSON]{"spokenMeaning":"quote"}[/EDITORIAL_CONTEXT_JSON] from the boy\'s left']) {
    assert.ok(bg.bannedHits(value).length,value);
  }
});
