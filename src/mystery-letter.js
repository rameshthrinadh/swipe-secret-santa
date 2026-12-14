const flakes=Array.from({length:12},(_,i)=>{
 const side=i%2===0?1:-1, x=side*(48+i%6*17), y=35+(i*19)%63, spin=side*(100+i*21);
 return '<i class="mysteryConfetti" style="--dx:'+x+'px;--dy:-'+y+'px;--spin:'+spin+'deg;--delay:'+i%4*35+'ms"></i>';
}).join('');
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
  +'<div class="mysteryFlap"></div><div class="mysterySlip" aria-hidden="true"><span>North Pole Post</span><i></i><i></i></div>'
  +'<div class="mysteryEnvelopeFront"></div><span class="mysteryPostmark" aria-hidden="true">NORTH<br>POLE</span>'
  +'<button type="button" class="mysterySeal" aria-label="Break the wax seal and open your letter" disabled>❄</button>'
  +'<span class="mysteryPoppers" aria-hidden="true">'+flakes+'</span></div></div>'
  +'<p class="mysteryHint" aria-live="polite">Special delivery from the North Pole…</p>'
  +'<button type="button" class="quiet mysterySkip">Skip animation</button>';
 const seal=stage.querySelector('.mysterySeal'),skip=stage.querySelector('.mysterySkip');
 const tip=stage.querySelector('.mysteryHint'),tilt=stage.querySelector('.mysteryTilter'),landing=stage.querySelector('.mysteryLanding');
 let landTimer,endTimer,landed=false,opened=false;
 const resetTilt=()=>{tilt.style.removeProperty('--tilt-x');tilt.style.removeProperty('--tilt-y')};
 const cleanup=(focus=true)=>{
  clearTimeout(landTimer);clearTimeout(endTimer);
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
  landed=true;stage.classList.add('landed');seal.disabled=false;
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
 landTimer=setTimeout(land,1850);
}
