import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { stagedFramePrompt, inOpening } = require('../../skills/storyboard/references/staged-frame-prompt.js');

// screenPeople records (location-assets.js): head position across the frame, body turn in degrees, frame-height share, depth.
const figure = (id, across, turn, depth, more = {}) => ({ id, across, turn, depth, span: 0.6, outside: false,
  where: across < 40 ? 'left of centre' : across > 60 ? 'right of centre' : 'in the centre',
  body: turn < 30 ? 'facing the camera' : turn < 115 ? 'in profile, facing screen-left' : 'with the back to the camera', ...more });

test('a blocked head gives no evidence of a second readable face', () => {
  const figures=[figure('host',50,10,3),figure('visitor',50,10,4,{obscured:true})];
  const {prompt,missing}=stagedFramePrompt({figures,people:{host:{face:'Image 2'},visitor:{face:'Image 3'}}});
  assert.match(prompt,/For visitor, retain only the parts visible/);
  assert.doesNotMatch(prompt,/Two named people|face and hair from Image 3/);
  assert.deepEqual(missing,[]);
});

test('a pair at the same depth has no forced nearest or farthest figure', () => {
  const {prompt} = stagedFramePrompt({
    figures:[figure('guest',25,90,4),figure('host',75,90,4.1)], people:{guest:{},host:{}}
  });
  assert.doesNotMatch(prompt,/nearest|farthest/);
});

test('a start image over a staged frame names each stand-in by its place and binds that person\'s pictures', () => {
  const { prompt, unnamed, missing } = stagedFramePrompt({
    figures: [figure('king', 70, 90, 2, { color: '#914b47', gaze: 'guest' }), figure('guest', 30, 10, 4), figure('page', 50, 170, 6), figure('guard', 90, 0, 8)],
    people: { guest: { face: 'Image 3', body: 'Image 4', expression: 'Eyes lowered.' }, king: { face: 'Image 5', body: 'Image 6' },
      page: { face: 'Image 7', body: 'Image 8', back: 'Image 9' }, herald: { body: 'Image 10' } },
    opening: 'The king sits with his hands on the chair arms', objects: ['Image 11 shows the goblet prop: a footed silver cup.'],
    rules: 'Lighting: One candle.', place: 'Image 2', style: ['Photoreal.'] });
  // People are listed from screen left to screen right, whatever order the staging holds them in.
  assert.ok(prompt.indexOf('guest is the figure left of centre') < prompt.indexOf('page is the figure in the centre'));
  assert.ok(prompt.indexOf('page is the figure in the centre') < prompt.indexOf('king is the figure right of centre'));
  assert.match(prompt, /^Repaint Image 1, an untextured 3D blockout/);
  assert.match(prompt, /Three named people are in this frame with one more described after them, and nobody else\./);
  assert.match(prompt, /guest is the figure left of centre, facing the camera, about 60% of the frame height: face and hair from Image 3, body and outfit from Image 4; Eyes lowered\./);
  assert.match(prompt, /king is the figure right of centre, nearest the camera, in profile, facing screen-left, about 60% of the frame height, looking at guest: face and hair from Image 5/);
  // A body turned past profile shows no face, and its back picture gives the look when one was sent.
  assert.match(prompt, /page is the figure in the centre, with the back to the camera, .*hair and head shape from Image 7, no face shown, body and outfit seen from behind from Image 9/);
  assert.match(prompt, /The first instant: The king sits with his hands on the chair arms\. Image 11 shows the goblet prop: a footed silver cup\. Lighting: One candle\./);
  assert.match(prompt, /Take materials, colours and light from Image 2, the real place/);
  // A stand-in's colour is never named: a colour in the request came back as the person's clothing.
  assert.doesNotMatch(prompt, /#914b47|\bred\b/);
  // The stand-in the card does not name and the person the frame does not show are returned for the caller to report.
  assert.deepEqual([unnamed, missing], [['guard'], ['herald']]);
});

test('a detail frame draws only the parts of a person the staged frame shows, and quoted words are the only lettering', () => {
  const hand = figure('guest', 10, 20, 1, { outside: true, partly: true, where: 'at the left edge' });
  const away = figure('king', 80, 20, 3, { outside: true, partly: false });
  const { prompt, missing } = stagedFramePrompt({ figures: [hand, away], people: { guest: { body: 'Image 3' }, king: { body: 'Image 4' } },
    opening: 'His hand closes on the cup under the panel reading "06:18"', quoted: true });
  assert.match(prompt, /This is a close detail frame: no face is in it/);
  assert.match(prompt, /One named person is in this frame, and nobody else\. Part of guest reaches into the frame at the left edge, where Image 1 shows part of a figure: clothing and skin from Image 3\./);
  assert.match(prompt, /The only lettering in the picture is the quoted words above/);
  assert.deepEqual(missing, ['king']);
  // A person's own view: that person stands at the camera, so the frame does not show them and does not miss them.
  const own = stagedFramePrompt({ figures: [away], people: { king: { body: 'Image 4' }, guest: { body: 'Image 3' } }, viewer: 'guest', opening: 'His own hand holds the token low in the view' });
  assert.match(own.prompt, /This is guest's own view: their face is not seen, and a hand or sleeve of theirs in the frame takes its skin and clothing from Image 3\. Nobody else is in this frame\./);
  assert.deepEqual(own.missing, ['king']);
});

test('a start picture draws the people its opening frame shows, not one who enters later', () => {
  const figures = [{ id: 'king', across: 0.3 }, { id: 'elia', outside: true }, { id: 'knight', outside: true, partly: true }, { id: 'orc', behind: true }];
  // Elia walks in during the shot and the orc stands behind the camera: neither is in the first instant. A shoulder
  // at the edge counts, and so does the person whose own view the frame is.
  assert.deepEqual(inOpening(figures, ['king', 'elia', 'knight', 'orc', 'jinsu'], 'jinsu'), ['king', 'knight', 'jinsu']);
});
