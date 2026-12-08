import assert from 'node:assert/strict';
import { cameraDrift, cameraPathUnconfirmed } from '../../../server/dist/video-prompt.js';

// Paired examples supplied by an independent reviewer before the route matcher was repaired.
const cases = [];
function pair(label, movement, camera, matches, contradicts) {
  cases.push({label, movement, camera, prompt:matches, expected:true},
    {label, movement, camera, prompt:contradicts, expected:false});
}

pair('gate path','tracking from behind',{target:'guard',path:'Track behind the guard from the tower to the stable.'},
  'The camera tracks behind the guard, from the tower to the stable.',
  'The camera tracks behind the guard, from the stable to the tower.');
pair('axle selection','truck parallel to the subject',{target:'front axle',path:'Track alongside the front axle.',end:'End on the west gate.'},
  'The camera trucks alongside the front axle and ends on the west gate.',
  'The camera trucks alongside the rear axle and ends on the east gate.');
pair('ending only','pan left',{end:'End on the brass bell.'},
  'The camera pans left. End on the brass bell.',
  'The camera pans left. End on the wooden shutter.');
pair('actor subject','pan right',{},
  'The camera pans right past the guard.',
  'The guard pans right across the map. The camera watches his hands.');
pair('negation','dolly out',{},
  'The camera pulls back to the bell.',
  'The camera never pulls back; the guard retreats.');
pair('camera reversal','pan left',{},
  'The camera pans left.',
  'The camera pans left. The camera pans right instead.');
pair('spoken direction','tilt up',{},
  'Tilt up to catch the royal standard.',
  'The soldier calls “tilt up” but the camera tilts down to his boots.');
pair('castle screen direction','truck parallel to the subject',{path:'Truck parallel to the wall toward the right.',target:'watchtower'},
  'Truck parallel to the wall toward the right as the watchtower clears the frame.',
  'Truck parallel to the wall toward the left as the watchtower clears the frame.');
pair('inside endpoint','tracking backward in front of the subject',{path:'Track backward through the gate.',end:'End inside the gate.'},
  'Track backward through the gate. End inside the gate.',
  'Track backward through the gate. End outside the gate.');
pair('actor specificity','crane up',{target:'Jinsu',end:'End on Jinsu.'},
  'Crane up to Jinsu.',
  'Crane up to Doren. Jinsu watches the horses.');

let correct = 0;
for (const test of cases) {
  const match = cameraDrift(test.prompt,test.movement) === null && !cameraPathUnconfirmed(test.prompt,test.camera);
  if (match === test.expected) correct++;
  else console.log(test.label,test.prompt);
}
const accuracy = 100 * correct / cases.length;
console.log(JSON.stringify({correct,total:cases.length,accuracy}));
assert.ok(accuracy >= 95);
