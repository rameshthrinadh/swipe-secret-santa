const villagers=[
 ['#ad4a59','#f4cb84','#e0ae8b','#553739','hat'],
 ['#468b92','#f0bc62','#9a6249','#322b34','bun'],
 ['#456a99','#e8a76b','#bd8663','#392935','hat'],
 ['#9c6195','#abd4bb','#d59978','#483038','bun'],
 ['#648756','#f5d294','#754835','#2d2531','hat'],
 ['#b56255','#aed8d7','#f2c39c','#754437','bun'],
];
const trail=[[696,509],[679,512],[653,525],[620,542],[581,548]];
const walkMs=1660,bendMs=540,duration=walkMs*2+bendMs;
const landingPhase=.194; // After the parcel's final bounce in gift-drop.
const stopPhase=.98; // Leave enough room to get inside before the next flight.

function walkAt(progress){
 const pos=Math.max(0,Math.min(1,progress))*(trail.length-1);
 const i=Math.min(trail.length-2,Math.floor(pos));
 const f=pos-i;
 return trail[i].map((v,j)=>v+(trail[i+1][j]-v)*f);
}

export function pickupPose(ms){
 if(ms<0||ms>=duration)return {stage:'idle',door:false,carry:false};
 if(ms<walkMs){
  return {stage:'out',xy:walkAt(ms/walkMs),facing:1,opacity:Math.min(1,ms/220),door:ms<510,carry:false};
 }
 if(ms<walkMs+bendMs){
  return {stage:'reach',xy:trail.at(-1),facing:1,opacity:1,door:false,carry:ms>=walkMs+270};
 }
 const back=(ms-walkMs-bendMs)/walkMs;
 return {stage:'back',xy:walkAt(1-back),facing:-1,opacity:Math.min(1,(1-back)*7.6),door:back>.7,carry:true};
}

export function setupGiftPickup({world,announce,tone}){
 const parcel=document.getElementById('santaParcel');
 const actor=document.getElementById('pickupVillager');
 const overlay=document.getElementById('giftDelivery');
 if(!parcel||!actor||!overlay)return {update(){},reset(){}};
 let flight, flightId=-1, started=null, collected=false, lastLook=-1;
 let stage='idle', door=false, hidden=false;
 function applyPose(next){
  if(next.stage!==stage){stage=next.stage;actor.dataset.stage=stage}
  if(door!==next.door){door=next.door;world.classList.toggle('pickup-door-open',door)}
  if(stage!=='idle'){
   actor.setAttribute('transform','translate('+next.xy.map(v=>v.toFixed(2)).join(' ')+') scale('+next.facing+' 1)');
   actor.style.opacity=String(next.opacity);
  }else actor.style.removeProperty('opacity');
  actor.classList.toggle('carrying',next.carry);
 }
 function chooseVillager(){
  const choice=lastLook<0?Math.floor(Math.random()*villagers.length):(lastLook+1+Math.floor(Math.random()*(villagers.length-1)))%villagers.length;
  lastLook=choice;
  const [coat,scarf,skin,hair,style]=villagers[choice];
  for(const [key,value] of Object.entries({coat,scarf,skin,hair}))actor.style.setProperty('--villager-'+key,value);
  actor.dataset.look=style;
 }
 function beginFlight(id){
  flightId=id;started=null;collected=false;overlay.classList.remove('gift-picked');
  applyPose(pickupPose(-1));
 }
 return {
  update(lit){
   if(world.hidden){hidden=true;return}
   if(!flight||flight.playState==='idle'){
    flight=parcel.getAnimations().find(a=>a.animationName==='gift-drop');
    if(!flight)return;
    hidden=true;
   }
   const time=Number(flight.currentTime);
   const config=flight.effect.getTiming();
   const elapsed=time-Number(config.delay), period=Number(config.duration);
   if(!Number.isFinite(elapsed)||!Number.isFinite(period)||period<=0)return;
   if(elapsed<0){if(flightId!==-1)beginFlight(-1);return}
   const id=Math.floor(elapsed/period), ms=elapsed%period;
   if(hidden||id!==flightId)beginFlight(id);
   hidden=false;
   if(started===null&&lit&&!collected&&ms>=period*landingPhase&&ms+duration<period*stopPhase){
    chooseVillager();started=elapsed;
   }
   if(started===null)return;
   const travel=elapsed-started, next=pickupPose(travel);
   if(next.carry&&!collected){
    collected=true;overlay.classList.add('gift-picked');
    announce('Special delivery! A villager found Santa’s gift.');tone(659);
   }
   // If the tab was briefly hidden during the pickup, settle rather than duplicating the parcel.
   if(next.stage==='idle'&&!collected){
    collected=true;overlay.classList.add('gift-picked');
   }
   applyPose(next);
   if(next.stage==='idle')started=null;
  },
  reset(){
   started=null;
   applyPose(pickupPose(-1));
  },
 };
}
