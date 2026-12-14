import assert from 'node:assert/strict';
import {animateMysteryLetter,driftFrames} from '../src/mystery-letter.js';
const node=()=>({classes:new Set(),style:{values:{},removeProperty(){},setProperty(key,value){this.values[key]=value;}},handlers:{},focus(){doc.activeElement=this;},addEventListener(k,v){this.handlers[k]=v;},removeEventListener(k){delete this.handlers[k];},remove(){this.removed=true;},setAttribute(){}});
const root=node(),classes=new Set(),dialogChildren=[{inert:false},{inert:true}];
const nodes=Object.fromEntries(['.mysterySeal','.mysterySkip','.mysteryHint','.mysteryTilter','.mysteryLanding'].map(k=>[k,node()]));
root.querySelector=k=>nodes[k];
const doc={createElement:()=>root,activeElement:null};
let appends=0;
const dialog={...node(),open:true,ownerDocument:doc,classList:{add:k=>classes.add(k),remove:(...keys)=>keys.forEach(k=>classes.delete(k))},children:dialogChildren,contains:()=>false,querySelector:selector=>selector==='#app > .letterPaper'?{getBoundingClientRect:()=>({width:612})}:null,append(){appends++;}};
root.classList={add:k=>root.classes.add(k)};
animateMysteryLetter(dialog,true);assert.equal(appends,0);
dialog.open=false;animateMysteryLetter(dialog);assert.equal(appends,0);
dialog.open=true;animateMysteryLetter(dialog);assert.equal(appends,1);assert(dialogChildren.every(n=>n.inert));assert(classes.has('mysteryOpening'));
assert(!classes.has('mysteryReading'));
nodes['.mysterySeal'].handlers.click();assert(!classes.has('mysteryReading'));
const landing=nodes['.mysteryLanding'];
landing.handlers.animationend({target:landing,animationName:'mystery-windflight'});
assert.equal(nodes['.mysterySeal'].disabled,false);
assert.match(nodes['.mysteryHint'].textContent,/Break the wax seal/);
nodes['.mysterySeal'].handlers.click();assert(classes.has('mysteryReading'));
root.handlers.animationend({target:root,animationName:'mystery-fade-away'});
assert.equal(root.removed,true);assert(!classes.has('mysteryOpening'));assert.deepEqual(dialogChildren.map(n=>n.inert),[false,true]);
animateMysteryLetter(dialog);nodes['.mysterySkip'].handlers.click();assert(!classes.has('mysteryOpening'));assert(!classes.has('mysteryReading'));
console.log('PASS: wind-driven mystery letter waits for the seal, opens on demand, and can be skipped.');

const frameSet=driftFrames(1280,800);
assert.equal(frameSet.length,81);
assert.equal(frameSet[0].opacity,0);
assert.match(frameSet[0].transform,/scale\(0\.520\)/);
assert(!/mysterySlip|mysteryParchment|Special delivery<\/small>/.test(root.innerHTML));
assert.equal(frameSet.at(-1).opacity,1);
assert.match(frameSet.at(-1).transform,/translate3d\(0\.00px,0\.00px,0\) .* scale\(1\.000\)/);
const coords=frameSet.map(f=>f.transform.match(/translate3d\(([-\d.]+)px,([-\d.]+)px/).slice(1,3).map(Number));
assert(coords[0][0]>0&&coords[0][1]<0);
let previousStep=null;
for(let i=1;i<coords.length;i++){
 const step=coords[i].map((v,j)=>v-coords[i-1][j]);
 if(previousStep)assert(Math.hypot(step[0]-previousStep[0],step[1]-previousStep[1])<1.5,'jerk in the flight path');
 previousStep=step;
}
console.log('PASS: continuous drift begins off the upper right and settles smoothly.');

console.log('PASS: the compact envelope has no decorative inner card.');

const styles=await (await import('node:fs/promises')).readFile(new URL('../dist/style.css',import.meta.url),'utf8');
assert(styles.includes('#mailDialog.mysteryOpening:not(.mysteryReading)::backdrop{background:transparent;backdrop-filter:none}'));
assert(styles.includes('width:clamp(165px,31vw,224px);aspect-ratio:1.55'));
assert(styles.includes('background:#0b1620b9;backdrop-filter:blur(5px)'));
console.log('PASS: the snowy scene stays visible in flight and the opened card gets the regular backdrop.');
