const flakes=Array.from({length:14},(_,i)=>{
 const direction=i%2===0?1:-1, spread=38+i%7*14, rise=22+(i*19)%87, turn=direction*(140+i*31);
 return '<i class="mysteryConfetti" style="--dx:'+direction*spread+'px;--dy:-'+rise+'px;--spin:'+turn+'deg;--piece:'+i%4+';--delay:'+i%4*33+'ms"></i>';
}).join('');
const activeIntros=new WeakMap();
export function animateMysteryLetter(dialog,reduced=false){
 if(!dialog?.open||reduced||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)return;
 activeIntros.get(dialog)?.();
 const stage=dialog.ownerDocument.createElement('div');
 stage.className='mysteryIntro';
 stage.setAttribute('aria-hidden','true');
 stage.innerHTML='<div class="mysteryEnvelope"><div class="mysteryEnvelopeBack"></div><div class="mysteryFlap"></div><div class="mysterySlip"><b>✦</b><i></i><i></i></div><div class="mysteryEnvelopeFront"></div><span class="mysterySeal">✦</span><span class="mysteryPoppers">'+flakes+'</span></div>';
 let timer;
 const clear=()=>{
  clearTimeout(timer);
  stage.remove();
  dialog.removeEventListener('close',clear);
  dialog.classList.remove('mysteryOpening');
  activeIntros.delete(dialog);
 };
 activeIntros.set(dialog,clear);
 dialog.classList.add('mysteryOpening');
 dialog.addEventListener('close',clear,{once:true});
 stage.addEventListener('animationend',event=>{if(event.target===stage&&event.animationName==='mystery-stage')clear()});
 dialog.append(stage);
 timer=setTimeout(clear,1650);
}
