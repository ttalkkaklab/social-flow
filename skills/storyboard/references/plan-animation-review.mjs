#!/usr/bin/env node
/** Plan independent visual studies; never declares an episode approved or publishable. */
import fs from 'node:fs';import path from 'node:path';
import contract from './animation-review-contract.cjs';
const args=process.argv.slice(2),outIndex=args.indexOf('--out'),imgIndex=args.indexOf('--images');
if(outIndex<0||imgIndex<0){console.error('Usage: plan-animation-review.mjs --out plan.json --images portrait1.png portrait2.png portrait3.png');process.exit(2)}
const images=args.slice(imgIndex+1,imgIndex+4).map(x=>path.resolve(x));
if(images.length!==3||images.some(p=>!fs.existsSync(p)))throw new Error('Three available portrait images are required; request generation through the host-approved image tool first.');
const clip=(id,lane,template,title,caption,intent,labels)=>({id,lane,template,title,caption,intent,duration:8,...(labels?{labels}:{})});
const clips=[
 clip('a1-conversation','still_camera','focus-in','Focused in conversation','Listening closely and choosing the next words.','The left speaker\'s face shifts from soft blur into sharp focus.'),
 clip('a2-consideration','still_camera','rack-focus','Before a decision','Attention moves from the hand on the document to the face weighing the choice.','Racks focus from the hand pressing the document up to the deliberating expression.'),
 clip('a3-departure','still_camera','pull','Morning before departure','Pulls back from the portrait to reveal the staged yard around them.','Starts close on the subject and slowly pulls back to show the cart and supply depot.'),
 clip('b1-alliance','character_explanation','alliance','Planning together','Two figures move pieces across a map to align their plan.','Both characters move markers on the map by hand, then nod to each other.',['First seal','Second seal']),
 clip('b2-document','character_explanation','document','Checking the terms','They inspect a document together and stamp it to confirm.','One points to the document while the other raises a seal and stamps it.',['Document under review','Confirmation seal']),
 clip('b3-supply','character_explanation','supply','Pre-departure load check','After checking the cargo, the figure grips the handles and pulls the cart.','The character grips the handles and steps forward alternating feet to pull the cart.',['Loaded sacks','Cart wheel']),
 clip('c1-gears','object_explanation','gears','How rotation transfers','Meshed gears spin in opposite directions, and the larger one turns more slowly.','Shows a 16-tooth drive gear turning a 32-tooth gear at a 2:1 ratio.',['Drive gear · 16 teeth','Driven gear · 32 teeth']),
 clip('c2-pulley','object_explanation','pulley','Redirecting a pull','Pulling one side of the rope down lifts the load on the other side.','A fixed pulley redirects the force while keeping total rope length constant.',['Rising load','Fixed pulley']),
 clip('c3-hinge','object_explanation','hinge','A lid turning on its pin','The hinge pin stays fixed while the lid rotates around it.','Shows a portable toolbox lid opening around its stationary hinge pin.',['Opening lid','Fixed pivot axis'])
];
Object.assign(clips[0],{purpose:'introduce',focusTo:[.31,.31,.18,.16]});
Object.assign(clips[1],{purpose:'inspect',focusFrom:[.33,.61,.18,.105],focusTo:[.35,.44,.16,.15]});
Object.assign(clips[2],{purpose:'context',focusTo:[.28,.38,.20,.20]});
clips[6].annotations=[{target:0,text:'16 teeth · 2 turns',reason:'Highlights the relation between tooth count and rotations.',start:.5,end:2.8},{target:1,text:'32 teeth · 1 turn',reason:'Compares how the larger gear turns at half speed.',start:3.5,end:6.5}];
clips[7].annotations=[{target:0,text:'Rising load',reason:'Confirms the opposing load rises as the rope is pulled.',start:2.4,end:5.8}];
clips[8].annotations=[{target:1,text:'Pin stays fixed',reason:'Points out the stationary pivot while the lid rotates.',start:3.4,end:6.5}];
clips.forEach(c=>delete c.labels);
clips.slice(0,3).forEach((c,i)=>c.image=images[i]);
const plan={version:1,mode:'animation-review',title:'Camera & 3D Animation · 9-Study Review',status:'awaiting-user-review',clips};
const errors=contract.validate(plan);if(errors.length)throw new Error(errors.join('\n'));
const dest=path.resolve(args[outIndex+1]);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,JSON.stringify(plan,null,2)+'\n');console.log(dest);
