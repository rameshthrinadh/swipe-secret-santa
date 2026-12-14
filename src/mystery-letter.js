const flakes=Array.from({length:12},(_,i)=>{
 const side=i%2===0?1:-1, x=side*(48+i%6*17), y=35+(i*19)%63, spin=side*(100+i*21);
 return '<i class="mysteryConfetti" style="--dx:'+x+'px;--dy:-'+y+'px;--spin:'+spin+'deg;--delay:'+i%4*35+'ms"></i>';
}).join('');

const flightDuration=2160;
const cubic=(t,a,b,c,d)=>((1-t)**3)*a+3*(1-t)**2*t*b+3*(1-t)*t*t*c+t**3*d;

// A single wind curve with lift and decreasing flutter, rather than stops at waypoints.
export function driftFrames(width,height,count=80){
 const reachX=Math.min(810,width*.55+30),reachY=Math.min(500,height*.48+18);
 return Array.from({length:count+1},(_,i)=>{
  if(i===count)return {transform:'translate3d(0.00px,0.00px,0) rotate(0deg) rotateX(0deg) rotateY(0deg) scale(1.000)',opacity:1};
  const t=i/count, glide=1-(1-t)**2.05;
  const drift=Math.sin(Math.PI*t)**2;
  const x=cubic(glide,reachX,reachX*.54,-reachX*.10,0)+Math.sin(2*Math.PI*t)*14*drift;
  const y=cubic(glide,-reachY,-reachY*.53,-reachY*.06,0)-Math.sin(3*Math.PI*t)*17*drift;
  const roll=20*(1-glide)+Math.sin(2*Math.PI*(t*1.38+.12))*16*drift;
  const pitch=Math.sin(2*Math.PI*(t*2.26+.12))*13*drift;
  const yaw=23*(1-glide)-Math.sin(2*Math.PI*t*1.17)*19*drift;
  return {transform:`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${roll.toFixed(2)}deg) rotateX(${pitch.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg) scale(${(.21+.79*glide).toFixed(3)})`,opacity:Math.min(1,t*11)};
 });
}

const activeIntros=new WeakMap();
export function animateMysteryLetter(dialog,reduced=false){
 if(!dialog?.open||reduced||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)return;
 activeIntros.get(dialog)?.();
 const doc=dialog.ownerDocument,previous=doc.activeElement;
 const restingContent=Array.from(dialog.children).map(node=>[node,node.inert]);
 restingContent.forEach(([node])=>{node.inert=true;});
 const stage=doc.createElement('div');
 stage.className='mysteryIntro';
 stage.setAttribute('role','group');
 stage.setAttribute('aria-label','A letter from the North Pole');
 stage.innerHTML='<div class="mysteryGust" aria-hidden="true"><i></i><i></i><i></i></div>'
  +'<div class="mysteryLanding"><div class="mysteryTilter"><div class="mysteryEnvelopeBack"></div>'
  +'<div class="mysteryFlap"></div><div class="mysterySlip" aria-hidden="true"><div class="mysteryParchment"><span>North Pole Post</span><i></i><i></i><small>Special delivery</small></div></div>'
  +'<div class="mysteryEnvelopeFront"></div><span class="mysteryPostmark" aria-hidden="true">NORTH<br>POLE</span>'
  +'<button type="button" class="mysterySeal" aria-label="Break the wax seal and open your letter" disabled><span aria-hidden="true">❄</span></button>'
  +'<span class="mysteryPoppers" aria-hidden="true">'+flakes+'</span></div></div>'
  +'<p class="mysteryHint" aria-live="polite">Special delivery from the North Pole…</p>'
  +'<button type="button" class="quiet mysterySkip">Skip animation</button>';
 const fitToCard=()=>{
  const card=dialog.querySelector('#app > .letterPaper')||dialog.querySelector('#app');
  const width=card?.getBoundingClientRect?.().width;
  if(Number.isFinite(width)&&width>0)stage.style.setProperty('--mystery-card-width',width+'px');
 };
 fitToCard();
 const seal=stage.querySelector('.mysterySeal'),skip=stage.querySelector('.mysterySkip');
 const tip=stage.querySelector('.mysteryHint'),tilt=stage.querySelector('.mysteryTilter'),landing=stage.querySelector('.mysteryLanding');
 let landTimer,endTimer,flight,landed=false,opened=false;
 const resetTilt=()=>{tilt.style.removeProperty('--tilt-x');tilt.style.removeProperty('--tilt-y')};
 const cleanup=(focus=true)=>{
  clearTimeout(landTimer);clearTimeout(endTimer);
  flight?.cancel();
  dialog.removeEventListener('close',onClose);
  dialog.removeEventListener('cancel',onCancel);
  stage.remove();
  restingContent.forEach(([node,original])=>{node.inert=original;});
  dialog.classList.remove('mysteryOpening','mysteryReading');
  activeIntros.delete(dialog);
  if(focus&&dialog.open){
   const target=previous&&dialog.contains(previous)&&previous.isConnected?previous:dialog.querySelector('.mailTop button[aria-label="Close Secret Santa"]');
   target?.focus({preventScroll:true});
  }
 };
 const onClose=()=>cleanup(false);
 const onCancel=event=>{event.preventDefault();cleanup();};
 const land=()=>{
  if(landed||opened)return;
  clearTimeout(landTimer);
  fitToCard();landed=true;stage.classList.add('landed');seal.disabled=false;
  tip.textContent='Break the wax seal to open your letter.';
  if(doc.activeElement===skip)seal.focus({preventScroll:true});
 };
 const open=()=>{
  if(!landed||opened)return;
  opened=true;seal.disabled=true;resetTilt();stage.classList.add('unsealing');
  tip.textContent='For your eyes only…';
  dialog.classList.add('mysteryReading');
  endTimer=setTimeout(()=>cleanup(),1450);
 };
 seal.addEventListener('click',open);
 skip.addEventListener('click',()=>cleanup());
 tilt.addEventListener('pointermove',event=>{
  if(!landed||opened||event.pointerType==='touch')return;
  const box=tilt.getBoundingClientRect();
  if(!box.width||!box.height)return;
  tilt.style.setProperty('--tilt-x',((event.clientY-box.top)/box.height-.5)*-11+'deg');
  tilt.style.setProperty('--tilt-y',((event.clientX-box.left)/box.width-.5)*13+'deg');
 });
 tilt.addEventListener('pointerleave',resetTilt);
 landing.addEventListener('animationend',event=>{if(event.target===landing&&event.animationName==='mystery-windflight')land()});
 stage.addEventListener('animationend',event=>{if(event.target===stage&&event.animationName==='mystery-fade-away')cleanup()});
 activeIntros.set(dialog,cleanup);
 dialog.classList.add('mysteryOpening');
 dialog.addEventListener('close',onClose,{once:true});
 dialog.addEventListener('cancel',onCancel);
 dialog.append(stage);skip.focus({preventScroll:true});
 if(typeof landing.animate==='function'){
  const view=doc.defaultView;
  landing.classList.add('mysteryCustomFlight');
  flight=landing.animate(driftFrames(view?.innerWidth??1200,view?.innerHeight??720),{duration:flightDuration,easing:'linear',fill:'both'});
  flight.addEventListener('finish',land,{once:true});
 }
 landTimer=setTimeout(land,flightDuration+110);
}
