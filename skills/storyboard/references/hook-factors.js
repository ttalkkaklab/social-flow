'use strict';

// Each pair gives the writer a move in the synopsis and observable evidence to stage on the board.
const catalog = [
  {
    id: 'visual_hook', en: 'Visual hook', ko: '시각적 후킹',
    short: {
      synopsis: 'Open on one recognizable subject already doing something unexpected. Name what the viewer wants to see next.',
      storyboard: 'Frame the subject and the change together at feed size. Show its consequence in the next beat, including on mute.',
    },
    long: {
      synopsis: 'Open on the specific image promised by the title and thumbnail. Let one detail in it start the larger investigation.',
      storyboard: 'Recreate the promised situation in action, isolate the discrepant detail, then revisit that same detail when the explanation changes.',
    },
  },
  {
    id: 'curiosity_gap', en: 'Curiosity gap', ko: '궁금증',
    short: {
      synopsis: 'Show an anomaly with enough context to guess one answer. Pay for the guess before the ending.',
      storyboard: 'Place the clue in frame before asking. Give a small answer on the next beat and reveal the decisive evidence on screen.',
    },
    long: {
      synopsis: 'Frame an answerable question and two plausible explanations. Let a first test rule one out and uncover the next question.',
      storyboard: 'Give each chapter an observation, test and consequence. Stage the discriminating test where the viewer can inspect it. Once answered, cut repeated tests unless they change the outcome.',
    },
  },
  {
    id: 'product_exposure', en: 'Product exposure', ko: '상품 노출',
    short: {
      synopsis: 'For a product brief, show the item doing its relevant job or make that job clear within the opening three seconds. State the use condition.',
      storyboard: 'Keep the product, the working part and the problem legible in the first action. Show the outcome before inviting a product click.',
    },
    long: {
      synopsis: 'Identify the item and the purchase decision early. Promise a comparison or real use case and specify what the demonstration can establish.',
      storyboard: 'Confirm the promised item in the opening, show it in use under the stated conditions, then test the limitation most likely to change the decision.',
    },
  },
  {
    id: 'target_empathy', en: 'Audience empathy', ko: '시청자 공감',
    short: {
      synopsis: 'Open with a recognizable constraint and what it costs someone in the moment. Let that person try a solution.',
      storyboard: 'Show the hand that is already occupied, the missed opportunity or another visible cost. Return to the same task to show what changed.',
    },
    long: {
      synopsis: 'Give one person a goal, a constraint and a consequential choice. The choice should change what the next chapter follows.',
      storyboard: 'Stage the failed attempt from their viewpoint. Show the trade-off, the decision and how someone experiences its consequence.',
    },
  },
  {
    id: 'transformation', en: 'Transformation', ko: '변화',
    short: {
      synopsis: 'Establish comparable starting and ending states. Name the single action connecting them and limit the claim to this demonstration.',
      storyboard: 'Match framing, light, scale, handling and exposure time so only the tested action changes. Keep the change-making action visible and hold long enough to compare.',
    },
    long: {
      synopsis: 'Show what changes, under which conditions and at what cost. Include a baseline, intermediate evidence and a boundary or failed attempt.',
      storyboard: 'Repeat a comparable test at each milestone. Show the intervention and any changed conditions. End on the same observable measure as the baseline.',
    },
  },
  {
    id: 'motion', en: 'Motion', ko: '움직임',
    short: {
      synopsis: 'Begin on movement that reveals the cause, threat or result. Give the eye a destination.',
      storyboard: 'Keep one moving point of interest. Follow an object or hand to the evidence and allow the frame to settle there.',
    },
    long: {
      synopsis: 'Use movement to trace a cause or change viewpoint when the story demands it. Let a still observation change the investigation.',
      storyboard: 'Preserve direction and landmarks across cuts. Follow a process to its result, then hold the decisive detail without an intervening cut.',
    },
  },
  {
    id: 'native_style', en: 'Platform-native style', ko: '플랫폼에 맞는 연출',
    short: {
      synopsis: 'Choose a credible speaker or an observable first-person action suited to the feed. Use their actual task and ordinary words.',
      storyboard: 'Film the real interaction at the intended size, clear of interface controls. Use sound deliberately and preserve the essential visual cue on mute.',
    },
    long: {
      synopsis: 'Choose a format the audience recognizes, such as a repair diary, field report or bench review. Give the presenter firsthand access and a limit.',
      storyboard: 'Keep the viewpoint consistent across chapters. Let the actual person, object or record provide evidence. Identify reconstructions and simulated demonstrations.',
    },
  },
  {
    id: 'cta', en: 'Call to action', ko: '행동 유도',
    short: {
      synopsis: 'Give the promised answer in the video. When a next action serves the brief, name the specific option, price or detail it opens.',
      storyboard: 'Stage one readable next step that the demonstrated result actually motivates. Match its wording and destination to the actual link or interaction available on that surface.',
    },
    long: {
      synopsis: 'Resolve the main question on screen. If the viewer has a genuine next decision, name the resource or follow-up that helps them make it.',
      storyboard: 'Give the result time to register. Put one relevant next action at the decision point or end and verify that its destination delivers the promised item.',
    },
  },
];
const ids = catalog.map(row => row.id);

function finding(value, where) {
  if (value === undefined) return null;
  if (Array.isArray(value) && value.every(id => ids.includes(id)) && new Set(value).size === value.length) return null;
  return { level: 'bad', code: 'hook_factor_invalid', where, what: 'hook_factor_invalid: use a list of distinct hook factor IDs' };
}

function practices(selected, format) {
  const form = format === 'youtube-long-16x9' ? 'long' : 'short';
  return selected.map(id => {
    const row = catalog.find(entry => entry.id === id);
    return { id, en: row.en, ko: row.ko, ...row[form] };
  });
}

module.exports = { catalog, ids, finding, practices };
