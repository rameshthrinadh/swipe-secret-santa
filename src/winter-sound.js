// A soft music-box arrangement of the Jingle Bells chorus. Durations are in beats.
const first = [
 [64,1],[64,1],[64,2],[64,1],[64,1],[64,2],[64,1],[67,1],[60,1.5],[62,.5],[64,4],
 [65,1],[65,1],[65,1.5],[65,.5],[65,1],[64,1],[64,1],[64,.5],[64,.5],
 [62,1],[62,1],[64,1],[62,2],[67,2],[0,1],
];
const last = [
 ...first.slice(0,19),[67,1],[67,1],[65,1],[62,1],[60,4],[0,1],
];
const beat = 60 / 152;
const sampleRate = 24000;

export function renderJingle() {
 const notes = [...first,...last];
 const length = notes.reduce((sum,[,beats]) => sum+beats,0);
 const pcm = new Float32Array(Math.round(length*beat*sampleRate));
 function bell(midi, beatAt, volume, decay, duration) {
  const hz = 440*2**((midi-69)/12);
  const start = Math.round(beatAt*beat*sampleRate);
  const count = Math.min(Math.ceil(duration*sampleRate), pcm.length-start);
  for(let i=0;i<count;i++){
   const t=i/sampleRate, w=2*Math.PI*hz*t;
   const envelope = Math.min(1,t/.018,(count-i)/(.044*sampleRate))*Math.exp(-t/decay);
   pcm[start+i] += volume*envelope*(Math.sin(w)+.18*Math.sin(2*w)*Math.exp(-t/.2)+.06*Math.sin(3*w)*Math.exp(-t/.1));
  }
 }
 let at=0;
 for(const [note,beats] of notes){
  if(note) bell(note,at,.38,.23,Math.min(1.65,beat*beats+.36));
  at += beats;
 }
 // Sparse, quieter harmony below the melody.
 for(const offset of [0, first.reduce((sum,[,beats]) => sum+beats,0)]){
  for(const [when,low,high] of [[0,48,55],[4,48,52],[8,48,55],[12,48,55],[16,53,57],[20,48,55],[24,43,53],[28,offset?48:43,55]]){
   bell(low,offset+when,.14,.54,1.5);
   bell(high,offset+when+.35,.09,.46,1.3);
  }
 }
 return {pcm,sampleRate};
}

export function setupWinterSound() {
 const buttons = [...document.querySelectorAll('[data-site-sound]')];
 const pref = 'swipe-santa-sound';
 let enabled = true, ctx, master, loop, started = false;
 try { enabled = localStorage.getItem(pref) !== 'off'; } catch {}
 const sync = () => {
  const playing = enabled && started && ctx?.state === 'running';
  for (const button of buttons) {
   button.textContent = playing ? 'Sound on' : enabled ? 'Play sound' : 'Sound off';
   button.setAttribute('aria-pressed', String(playing));
  }
 };
 function wake() {
  if (!enabled) return;
  try {
   if (!ctx) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    ctx = new Audio();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    ctx.addEventListener('statechange', sync);
   }
   if (ctx.state !== 'running') void ctx.resume().catch(sync);
   if (!loop) {
    const {pcm,sampleRate} = renderJingle();
    const buffer = ctx.createBuffer(1,pcm.length,sampleRate);
    buffer.getChannelData(0).set(pcm);
    loop = ctx.createBufferSource();
    loop.buffer = buffer;
    loop.loop = true;
    loop.connect(master);
   }
   if (!started) {
    loop.start();
    started = true;
   }
   master.gain.setTargetAtTime(.12,ctx.currentTime,.035);
   sync();
  } catch { sync(); }
 }
 function onGesture(event) {
  if (!event.isTrusted || event.target?.closest?.('[data-site-sound]')) return;
  if (enabled && (!started || ctx?.state !== 'running')) wake();
 }
 document.addEventListener('click', onGesture, true);
 document.addEventListener('keydown', onGesture, true);
 for (const button of buttons) button.addEventListener('click',() => {
  enabled = !(enabled && started && ctx?.state === 'running');
  try { localStorage.setItem(pref, enabled ? 'on' : 'off'); } catch {}
  if (enabled) wake();
  else {
   if (master) master.gain.setTargetAtTime(0,ctx.currentTime,.015);
   sync();
  }
 });
 // Try on page load; a browser that blocks autoplay can unlock it on the first gesture.
 sync();
 if (enabled) wake();
 return function tone(hz) {
  if (!enabled || ctx?.state !== 'running') return;
  const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime;
  osc.frequency.value=hz;
  gain.gain.setValueAtTime(.001,t);
  gain.gain.exponentialRampToValueAtTime(.21,t+.015);
  gain.gain.exponentialRampToValueAtTime(.001,t+.28);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t+.29);
 };
}
