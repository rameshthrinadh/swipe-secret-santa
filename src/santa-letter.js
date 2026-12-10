export const letterHeading=(subtitle,title='Dear Santa,')=>'<header class="letterHeading"><div><p class="letterAddress">NORTH POLE POST · '+subtitle+'</p><h3>'+title+'</h3></div><span class="letterStamp" aria-hidden="true">✦<small>NORTH<br>POLE</small></span></header>';

export function confirmSealedLetter(){
 const dialog=document.createElement('dialog');
 dialog.className='sealDialog';
 dialog.setAttribute('aria-labelledby','sealTitle');
 dialog.setAttribute('aria-describedby','sealCopy');
 dialog.innerHTML='<form method="dialog"><p class="letterAddress">NORTH POLE POST</p><h2 id="sealTitle">Seal this letter?</h2><p id="sealCopy">You won’t be able to edit your clues after sending. Check your name, team and gift ideas one last time.</p><div class="sealActions"><button value="cancel" autofocus>Keep editing</button><button value="send">Seal and send</button></div></form>';
 return new Promise(resolve=>{
  dialog.addEventListener('close',()=>{const accepted=dialog.returnValue==='send';dialog.remove();resolve(accepted)},{once:true});
  document.body.append(dialog);dialog.showModal();
 });
}

export function flyLetter(mail,reduced){
 if(!mail.open||reduced||matchMedia('(prefers-reduced-motion: reduce)').matches)return Promise.resolve();
 const scene=document.createElement('div');scene.className='letterFlight';scene.setAttribute('aria-hidden','true');
 scene.innerHTML='<div class="flyingEnvelope"><i class="flightEnvelopeBack"></i><i class="flightSheet"><b>Dear Santa,</b><span></span><span></span><span></span></i><i class="flightEnvelopeFront"></i><i class="flightFlap"></i><i class="flightWax">✦</i><i class="flightSpark">✧ · ✦ · ✧</i></div>';
 mail.append(scene);
 return new Promise(resolve=>{
  const finish=()=>{clearTimeout(timer);scene.remove();resolve()};
  const timer=setTimeout(finish,1700);
  const envelope=scene.querySelector('.flyingEnvelope');
  envelope.addEventListener('animationend',event=>{if(event.target===envelope)finish()});
 });
}
