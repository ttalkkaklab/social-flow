// Run from any directory with: node docs/loops/046-scene-camera/probe.mjs
import {cameraDrift} from '../../../server/dist/video-prompt.js';
import assert from 'node:assert/strict';

const positive = [
  ['dolly in', 'The camera pushes in toward the red seal as its wax cracks.'],
  ['dolly out', 'At the bell, the camera pulls back to reveal two silent guards.'],
  ['zoom in', 'From the same position the camera zooms in on the painted mark.'],
  ['arc shot', 'The camera arcs around the guide, keeping her in view as the wagon emerges.'],
  ['tracking from behind', 'The camera follows behind the guide through the arch.'],
  ['tracking backward in front of the subject', 'The camera tracks backward in front of the travelers as they walk into the market.'],
  ['handheld', 'The handheld camera sways with the steps of the runner.'],
  ['whip pan', 'Whip pan across the room to the second bell.'],
  ['crane up', 'The camera cranes up from axle height to the arch above the wagon.'],
  ['crane down', 'The camera cranes down to the child waiting on the steps.'],
  ['handheld body-mounted facing the subject', 'The body-mounted camera faces the cyclist; her face stays centered as the houses jolt past.'],
  ['dolly in past foreground', 'The camera pushes in past the near curtain to reveal the visitor.'],
  ['dolly zoom in', 'The camera moves forward while the lens zooms out, keeping the guard the same size.'],
  ['truck parallel to the subject', 'Track sideways beside the cart at its walking pace, ending on the near gatepost.'],
  ['aerial backward and upward', 'The drone camera pulls back and rises above the south gate until the moat appears.'],
  ['pan left', 'The camera pans left from the messenger to the door.'],
  ['pan right', 'Pan right as the pointing finger lands on the blue banner.'],
  ['tilt up', 'Tilt up from the boots to the stone crest.'],
  ['tilt down', 'The camera tilts down from the raised cloth to the empty floor.'],
  ['zoom in crash', 'Crash zoom onto the empty clasp the moment it breaks.'],
  ['dolly out blast', 'The camera recoils backward from the shockwave, settling on the spilled fruit.'],
  ['tracking mounted on the projectile', 'The camera rides on the paper dart, its tip fixed in frame as the room streams past.'],
  ['tracking through openings', 'The camera flies through the open window and then through the arch, following the bird.'],
  ['aerial dive', 'The drone camera pitches down at the edge and dives beside the waterfall.'],
  ['handheld relay', 'In one unbroken take the camera swings from one dancer to the next on each handoff.'],
];
const cases = positive.flatMap(([move,prompt],i)=>[
  {move,prompt,expected:true},
  {move,prompt:positive[(i+8)%positive.length][1],expected:false},
]);
cases.push(
  {move:'static',prompt:'The wagon rolls toward the gate. Both guards cross the foreground.',expected:true},
  {move:'static',prompt:'The camera pulls back to reveal the cart.',expected:false},
  {move:'tilt down',prompt:'The porter tilts his head down. The wagon stops.',expected:false},
  {move:'arc shot',prompt:'The camera moves.',expected:false},
  {move:'dolly in',prompt:'The camera does not push in. The seal approaches on the cart.',expected:false},
  {move:'pan left',prompt:'The guard whispers “pan left.” The camera holds a static frame.',expected:false},
);
let correct=0;
for (const row of cases) {
  const answer = cameraDrift(row.prompt,row.move) === null;
  if (answer === row.expected) correct++;
  else console.log(JSON.stringify(row));
}
const accuracy=100*correct/cases.length;
console.log(JSON.stringify({correct,total:cases.length,accuracy}));
assert.ok(accuracy>=95);
