import { setupWinterSound } from './winter-sound.js';
import { setupGiftPickup } from './gift-pickup.js';
const by=id=>document.getElementById(id);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const hints={brush:'Drag across the cabin roof or the ground to brush snow away.',roll:'Drag to pack a snowball. Flick to throw. Land three on the ground to build a snowman.',decorate:'Tap the tree to hang an ornament. Try different branches.'};
const roof=Array.from({length:44},(_,i)=>{
 const x=588+i*5.45;
 return {x,y:x<704?404-(x-588)*.83:308+(x-704)*.79,cover:1};
});
const ground=Array.from({length:100},(_,i)=>{
 const col=i%25,row=Math.floor(i/25);
 return {x:col*40+16+(row%2)*5,y:510+row*26+Math.sin(col*1.1)*5,cover:1};
});
const branches=[{x:524,y:403},{x:515,y:424},{x:535,y:426},{x:498,y:447},{x:516,y:448},{x:547,y:450},{x:505,y:473},{x:533,y:475},{x:551,y:481},{x:528,y:498}];
const colors=['#e4a89a','#f6ce7d','#8bc3ba','#e9a6cf','#b8b8ee'];
export function setupPlayground(){
 const canvas=by('snow'), ctx=canvas.getContext('2d'), svg=by('landscape'), scene=by('scene'), world=by('world'), dock=document.querySelector('.playDock');
 const snowCover=document.createElement('canvas');snowCover.width=1000;snowCover.height=150;
 const coverCtx=snowCover.getContext('2d'), baseCover=document.createElement('canvas');
 baseCover.width=snowCover.width;baseCover.height=snowCover.height;
 const baseCtx=baseCover.getContext('2d');
 let coverDirty=true;
 const drift=baseCtx.createLinearGradient(0,0,0,150);
 for(const [pos,color] of [[0,'#fcfeff00'],[.18,'#f7fbfeaf'],[.45,'#f9fdffc6'],[.7,'#edf7fcbd'],[1,'#e4f0f600']])drift.addColorStop(pos,color);
 baseCtx.fillStyle=drift;baseCtx.fillRect(0,0,1000,150);
 for(const [y,depth,alpha] of [[48,14,.22],[77,21,.29],[105,18,.2]]) {
  const wave=baseCtx.createLinearGradient(0,y-depth,0,y+depth);
  wave.addColorStop(0,'#fff0');wave.addColorStop(.46,'rgba(255,255,255,'+alpha+')');wave.addColorStop(1,'#fff0');
  baseCtx.fillStyle=wave;baseCtx.beginPath();baseCtx.moveTo(0,y+1);
  baseCtx.bezierCurveTo(130,y-22,265,y+20,420,y-5);baseCtx.bezierCurveTo(610,y-25,825,y+13,1000,y-8);
  baseCtx.lineTo(1000,y+depth);baseCtx.lineTo(0,y+depth);baseCtx.closePath();baseCtx.fill();
 }
 for(let i=0;i<600;i++){
  const x=(i*113.719)%1000,y=23+(i*73.61)%100;
  baseCtx.fillStyle=i%3?'#ffffff45':'#c6dce52d';baseCtx.fillRect(x,y,.8+(i%3)*.35,.85);
 }
 baseCtx.globalCompositeOperation='destination-in';
 const edges=baseCtx.createLinearGradient(0,0,1000,0);
 edges.addColorStop(0,'#fff0');edges.addColorStop(.09,'#fff');edges.addColorStop(.91,'#fff');edges.addColorStop(1,'#fff0');
 baseCtx.fillStyle=edges;baseCtx.fillRect(0,0,1000,150);
 // Keep the wrapped gifts sitting in the drift rather than behind a white haze.
 baseCtx.globalCompositeOperation='destination-out';
 for(const [x,y] of [[487,45],[529,55]]){
  baseCtx.save();baseCtx.translate(x,y);baseCtx.scale(1,.72);
  const surrounding=baseCtx.createRadialGradient(0,0,6,0,0,31);
  surrounding.addColorStop(0,'#000e');surrounding.addColorStop(.55,'#000b');surrounding.addColorStop(1,'transparent');
  baseCtx.fillStyle=surrounding;baseCtx.fillRect(-31,-31,62,62);baseCtx.restore();
 }
 baseCtx.globalCompositeOperation='source-over';
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let animated=!reduce, lit=false, chosen='brush', w=0,h=0, scale=1,ox=0,oy=0;
 let flakes=[], powder=[], snowballs=[], snowman=0, ornaments=[], total=0, swirl=0, pointer=null, cursor=null, lastTime=0;
 const announce=t=>by('score').textContent=t;
 const tone=setupWinterSound();
 const pickup=setupGiftPickup({world,announce,tone});
 function circle(x,y,r,fill){if(r<=0)return;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()}
 function pct(label){announce(label+' · '+total+' snow patches cleared')}
 function flake(scatter=false){
  const near=Math.random()<.24;
  return{x:Math.random()*w,y:scatter?Math.random()*h:-5,
   v:near?1.8+Math.random()*1.5:.9+Math.random()*1.25,
   r:near?1.55+Math.random()*1.2:.65+Math.random()*1.05,
   wind:(Math.random()-.38)*(near?2.4:1.55),
   color:near?'rgba(251,254,255,.88)':'rgba(232,244,255,.64)'};
 }
 function burst(x,y,count){if(!animated)return;for(let i=0;i<count&&powder.length<210;i++)powder.push({x,y,vx:(Math.random()-.5)*9,vy:-2-Math.random()*5,life:17+Math.random()*20,r:1+Math.random()*2})}
 function clear(list,p,r,amount,label){
  let worked=false;
  for(const cell of list) if(cell.cover>.04&&distance(p,cell)<r){
   const old=cell.cover;cell.cover=Math.max(0,old-amount);if(list===ground)coverDirty=true;
   if(old>.32&&cell.cover<=.32){total++;worked=true;burst(cell.x,cell.y,2)}
  }
  if(worked)pct(label);
 }
 function clearAll(list,label){if(list===ground)coverDirty=true;for(const cell of list){if(cell.cover>.32)total++;cell.cover=0}pct(label);tone(408);render()}
 function setCabin(on){lit=on;world.classList.toggle('lit',lit);const b=by('lantern');b.setAttribute('aria-pressed',String(lit));b.lastChild.textContent=lit?' Cabin lit':' Light cabin';announce(lit?'The cabin is warm.':'The cabin lights are off.');if(lit)tone(523)}
 function ornament(p){
  let idx=-1, best=34;branches.forEach((v,i)=>{if(ornaments.includes(i))return;const d=p?distance(p,v):(idx===-1?0:50);if(d<best){idx=i;best=d}});
  if(idx<0){announce(ornaments.length===branches.length?'The tree is fully decorated.':'Try tapping a different branch.');return}
  ornaments.push(idx);announce('Tree ornaments: '+ornaments.length+' / '+branches.length);tone(440+idx*38);render()
 }
 function choose(tool){chosen=tool;document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===tool)));by('hint').textContent=hints[tool];announce('')}
 function stack(){if(snowman<3)snowman++;announce(snowman===3?'Snowman built! He’s wearing the Swipe scarf.':'Snowman: '+snowman+' / 3 snowballs');if(snowman===3)tone(720)}
 function reset(){pickup.reset();coverDirty=true;roof.concat(ground).forEach(c=>c.cover=1);total=0;snowman=0;ornaments=[];snowballs=[];powder=[];cursor=null;setCabin(false);announce('Fresh snow. The village is reset.');render()}
 function paintGround(){
  if(coverDirty){
   coverDirty=false;coverCtx.clearRect(0,0,1000,150);
   coverCtx.drawImage(baseCover,0,0);
   coverCtx.globalCompositeOperation='destination-out';
   for(const c of ground)if(c.cover<.98){
    coverCtx.save();coverCtx.translate(c.x,c.y-486);coverCtx.scale(1,.66);
    const hole=coverCtx.createRadialGradient(0,0,5,0,0,34);
    const alpha=(1-c.cover)*.96;
    hole.addColorStop(0,'rgba(0,0,0,'+alpha+')');
    hole.addColorStop(.62,'rgba(0,0,0,'+alpha+')');
    hole.addColorStop(1,'transparent');
    coverCtx.fillStyle=hole;coverCtx.fillRect(-34,-34,68,68);coverCtx.restore();
   }
   coverCtx.globalCompositeOperation='source-over';
  }
  ctx.drawImage(snowCover,0,486);
 }
 function render(){
  if(!w||!ctx)return;
  ctx.clearRect(0,0,w,h);
  if(animated)for(const f of flakes)circle(f.x,f.y,f.r,f.color);
  ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);
  paintGround();
  roof.forEach((c,i)=>{if(c.cover>.035){circle(c.x,c.y-2,4.4+3.1*c.cover+Math.sin(i*.7), 'rgba(243,250,255,'+c.cover+')');if(c.cover>.2)circle(c.x+1,c.y+4,2.5,'rgba(212,230,239,'+c.cover+')')}});
  ornaments.forEach(i=>{const {x,y}=branches[i];circle(x,y,9,colors[i%5]+'40');circle(x,y,5.2,colors[i%5]);circle(x-1.6,y-1.6,1.45,'#fff3d6')});
  if(snowman){circle(398,548,24,'#f1fbff');if(snowman>1)circle(398,521,19,'#fbfdff');if(snowman>2){circle(398,499,14,'#fffefa');circle(394,496,1.5,'#25303b');circle(402,496,1.5,'#25303b');ctx.fillStyle='#3b4650';ctx.fillRect(382,485,32,5);ctx.fillRect(389,474,18,14);ctx.fillStyle='#b74252';ctx.fillRect(382,510,32,6);ctx.fillRect(406,513,6,12)}}
  if(animated)for(const f of powder)circle(f.x,f.y,f.r,'rgba(251,254,255,'+Math.min(.94,f.life/15)+')');
  for(const b of snowballs)circle(b.x,b.y,b.r,'#fbfdff');
  if(pointer?.charge>5&&cursor){circle(cursor.x+8,cursor.y-5,pointer.charge,'#f3fbff');circle(cursor.x+5,cursor.y-9,pointer.charge*.3,'white')}
  ctx.restore();
 }
 function shake(){
  if(animated){coverDirty=true;swirl=84;roof.concat(ground).forEach((c,i)=>{if(i%2&&c.cover>.15)burst(c.x,c.y,1);c.cover*=.53});announce('A flurry swept across the village.');tone(395);render()}
  else {clearAll(roof,'Roof cleared');clearAll(ground,'Ground cleared')}
 }
 function settle(b){burst(b.x,b.y,16);if(b.r>=10&&snowman<3)stack();else if(b.x>580&&b.x<830)tone(589)}
 function step(now){
  requestAnimationFrame(step);if(!animated||document.hidden||!w||now-lastTime<23)return;
  pickup.update(lit);
  const dt=lastTime?Math.min(1.7,(now-lastTime)/27):1; lastTime=now;swirl=Math.max(0,swirl-dt);
  for(let i=0;i<flakes.length;i++){const f=flakes[i];f.x+=dt*(f.wind+Math.sin(f.y/60)*.55+(swirl?Math.sin(f.y/61)*swirl/22:0));f.y+=f.v*dt;
   if(cursor){const x=ox+cursor.x*scale,y=oy+cursor.y*scale,d=Math.hypot(f.x-x,f.y-y);if(d<42&&d>.01){f.x+=(f.x-x)/d*2.5;f.y+=(f.y-y)/d}}
   if(f.y>h+5)flakes[i]=flake();else if(f.x<-5)f.x=w;else if(f.x>w+5)f.x=0;
  }
  for(const b of powder){b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=.26*dt;b.life-=dt}
  powder=powder.filter(b=>b.life>0);
  for(const b of snowballs){b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=.52*dt;if(b.x<-40||b.x>1000||b.y>610){b.dead=true;continue}if(b.y+b.r>570&&b.vy>0){b.y=570-b.r;settle(b);b.dead=true}else if(b.x>600&&b.x<801&&b.y>405&&b.y<477&&b.vy>0){burst(b.x,b.y,16);tone(589);b.dead=true}}
  snowballs=snowballs.filter(b=>!b.dead);
  render();
 }
 function resize(){
  const rect=scene.getBoundingClientRect(), ratio=Math.min(2,devicePixelRatio||1);
  const clearance=Math.ceil(rect.bottom-dock.getBoundingClientRect().top+8);
  world.style.setProperty('--dock-clearance',Math.min(Math.max(0,rect.height-90),clearance)+'px');
  const m=svg.getScreenCTM();if(!m||!ctx)return;
  w=rect.width;h=rect.height;scale=m.a||1;ox=m.e-rect.left;oy=m.f-rect.top;
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);
  flakes=Array.from({length:clamp(Math.round(w/3.85),72,328)},()=>flake(true));render()
 }
 function point(e){const r=scene.getBoundingClientRect();return{x:(e.clientX-r.left-ox)/scale,y:(e.clientY-r.top-oy)/scale}}
 function brush(p,amount){const r=clamp(34/scale,25,72);clear(roof,p,r,amount,'Roof brushed');clear(ground,p,r,amount,'Ground brushed')}
 canvas.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button>0)return;cursor=point(e);
  if(chosen==='decorate'){ornament(cursor);return}
  pointer={id:e.pointerId,origin:cursor,previous:cursor,charge:4,vx:0,vy:0,moved:0};canvas.setPointerCapture(e.pointerId);
  if(chosen==='brush'){brush(cursor,.6);render()}
 });
 canvas.addEventListener('pointermove',e=>{
  cursor=point(e);if(!pointer||pointer.id!==e.pointerId)return;
  const prev=pointer.previous,d=distance(prev,cursor);pointer.moved+=d;
  if(chosen==='brush'){const n=Math.ceil(d/14);for(let i=1;i<=n;i++)brush({x:prev.x+(cursor.x-prev.x)*i/n,y:prev.y+(cursor.y-prev.y)*i/n},.7)}
  if(chosen==='roll'){pointer.charge=Math.min(29,pointer.charge+d*.061);pointer.vx=clamp((cursor.x-prev.x)*.23,-18,18);pointer.vy=clamp((cursor.y-prev.y)*.23,-16,12)}
  pointer.previous=cursor;render()
 });
 canvas.addEventListener('pointerup',e=>{
  if(!pointer||pointer.id!==e.pointerId)return;cursor=point(e);
  const p=pointer;pointer=null;
  if(chosen==='roll'&&p.charge>5){const b={x:cursor.x,y:cursor.y,r:p.charge,vx:p.vx||3,vy:p.vy-7};if(animated)snowballs.push(b);else settle(b)}
  if(chosen==='brush'&&p.moved<7&&cursor.x>610&&cursor.x<790&&cursor.y>430&&cursor.y<488)setCabin(!lit);
  render();
 });
 canvas.addEventListener('pointercancel',()=>{pointer=null;cursor=null;render()});
 canvas.addEventListener('pointerleave',()=>{if(!pointer)cursor=null});
 document.querySelectorAll('[data-tool]').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.tool)));
 const click=(id,fn)=>by(id).addEventListener('click',fn);
 click('shake',shake);click('reset',reset);click('lantern',()=>setCabin(!lit));click('clearRoof',()=>clearAll(roof,'Roof cleared'));click('clearGround',()=>clearAll(ground,'Ground cleared'));click('buildMan',()=>{while(snowman<3)stack();render()});click('addOrnament',()=>ornament(null));
 const santa=by('santaFlight');
 function sleighChime(){
  if(animated&&!document.hidden&&!world.hidden){tone(1046.5);setTimeout(()=>{if(animated&&!document.hidden&&!world.hidden)tone(1318.5)},140)}
 }
 santa.addEventListener('animationstart',sleighChime);
 santa.addEventListener('animationiteration',sleighChime);
 function updateMotion(){world.classList.toggle('motionPaused',!animated);by('motion').textContent=animated?'Snow on':'Snow paused';by('motion').setAttribute('aria-pressed',String(animated));lastTime=0;if(!animated){powder=[];snowballs=[]}render()}
 click('motion',()=>{animated=!animated;updateMotion()});const layoutObserver=new ResizeObserver(resize);layoutObserver.observe(scene);layoutObserver.observe(dock);resize();updateMotion();requestAnimationFrame(step);
 return {tone,shake,reduce};
}
