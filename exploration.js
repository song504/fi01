import { zones, zoneFor, distance, constrain, route } from './navigation.mjs';
const $=id=>document.getElementById(id);

export class Exploration {
 constructor({getState,enabled,interact,footstep}){
  Object.assign(this,{getState,enabled,interact,footstep});
  this.keys=new Set();this.axis={x:0,y:0};this.path=[];this.pos={x:60,y:86};this.frame=0;this.lastStep=0;this.facing=1;
  $('world').insertAdjacentHTML('beforeend','<div id="walkTarget" class="walk-target" hidden></div><div id="patient" class="patient" role="img" aria-label="이동하는 플레이어"><div class="patient-shadow"></div><div class="patient-sprite"></div></div>');
  $('sceneFrame').insertAdjacentHTML('beforeend','<div class="movement-controls"><div id="joystick" class="joystick" role="group" aria-label="이동 조이스틱"><i></i><span>이동</span></div><button id="interactBtn" class="interact-button" disabled><small>E · 조사</small><span>가까이 다가가기</span></button></div><div id="areaNav" class="area-nav" hidden aria-label="발견할 수 있는 사물"></div>');
  $('viewport').addEventListener('pointerup',e=>{
   if(!this.enabled()||e.target.closest('button'))return;
   const r=$('world').getBoundingClientRect();this.moveTo({x:(e.clientX-r.left)/r.width*100,y:(e.clientY-r.top)/r.height*100});
  });
  document.addEventListener('keydown',e=>{
   if(!this.enabled()||e.altKey||e.metaKey||e.ctrlKey)return;
   const key=e.key.toLowerCase();if(['w','a','s','d','arrowleft','arrowright','arrowup','arrowdown'].includes(key)){e.preventDefault();this.keys.add(key);this.path=[];this.pending=null}
   if(key==='e'&&!e.repeat){e.preventDefault();this.useNearest()}
  });
  document.addEventListener('keyup',e=>this.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur',()=>this.clearInput());
  document.addEventListener('visibilitychange',()=>this.clearInput());
  $('interactBtn').onclick=()=>this.useNearest();
  const stick=$('joystick');
  const move=e=>{const r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,len=Math.hypot(x,y),scale=len>35?35/len:1;this.axis={x:x*scale/35,y:y*scale/35};stick.querySelector('i').style.transform=`translate(${x*scale}px,${y*scale}px)`;this.path=[];this.pending=null};
  stick.onpointerdown=e=>{if(!this.enabled())return;e.preventDefault();this.stickId=e.pointerId;stick.setPointerCapture(e.pointerId);move(e)};
  stick.onpointermove=e=>{if(e.pointerId===this.stickId)move(e)};
  stick.onpointerup=stick.onpointercancel=()=>this.clearInput();
  new ResizeObserver(()=>this.layout()).observe($('viewport'));
  let last=performance.now();const loop=now=>{const dt=Math.min(.045,(now-last)/1000);last=now;this.update(dt,now);requestAnimationFrame(loop)};requestAnimationFrame(loop);
 }
 clearInput(){this.keys.clear();this.axis={x:0,y:0};this.stickId=null;$('joystick').querySelector('i').style.transform='';}
 stop(){this.clearInput();this.path=[];this.pending=null;$('walkTarget').hidden=true}
 mount(scene){
  const next=zoneFor(scene),state=this.getState(),previous=this.zone;this.stop();this.zone=next;this.config=zones[next];
  if(previous!==next){
   const saved=state.walk?.zone===next?state.walk:null;
   this.pos=saved?constrain(saved,this.config.floor):{x:this.config.spawn[0],y:this.config.spawn[1]};
   if(!saved&&next==='hall'&&previous==='nurse')this.pos={x:49,y:74};
   if(!saved&&next==='room'&&previous==='hall')this.pos={x:59,y:60};
  }
  const img=$('sceneImage');img.src=`assets/${this.config.image}.webp`;img.alt={room:'7층 병실. 오른쪽 서랍과 앞쪽 출입문.',hall:'7층 복도. 왼쪽 액자, 오른쪽 폐기물 통.',nurse:'간호사실. CCTV와 잠긴 열쇠 보관함.',stairs:'6층 계단참',floor5:'자동차가 서 있는 5층 계단참',floor4:'4층 수문 앞'}[next];
  this.ending=['prologueEnd','gameover','gameover2'].includes(scene);$('patient').hidden=this.ending;
  $('hotspots').replaceChildren();$('areaNav').replaceChildren();
  for(const spot of this.config.spots){
   const b=document.createElement('button');b.className='hotspot walk-spot';b.style.left=spot.at[0]+'%';b.style.top=spot.at[1]+'%';b.setAttribute('aria-label',spot.label+'까지 이동');b.dataset.object=spot.id;
   const label=document.createElement('span');label.textContent=spot.label;b.append(label);b.onclick=()=>this.approach(spot);$('hotspots').append(b);
   const link=document.createElement('button');link.textContent=spot.label;link.onclick=()=>{this.approach(spot);$('areaNav').hidden=true};$('areaNav').append(link);
  }
  $('hotspots').hidden=this.ending;document.querySelector('.movement-controls').hidden=this.ending;
  this.layout();this.paint();this.nearby();this.persist();
 }
 reset(){this.zone=null;this.stop()}
 persist(){this.getState().walk={zone:this.zone,x:this.pos.x,y:this.pos.y}}
 layout(){
  if(!this.config)return;const r=$('viewport').getBoundingClientRect();
  this.width=Math.max(r.width,r.height*1672/941);this.height=this.width*941/1672;
  $('world').style.width=this.width+'px';$('world').style.height=this.height+'px';this.paint();
 }
 paint(){
  if(!this.config)return;const r=$('viewport').getBoundingClientRect();
  const ox=Math.max(0,Math.min(this.width-r.width,this.width*this.pos.x/100-r.width*.5)),oy=Math.max(0,Math.min(this.height-r.height,this.height*this.pos.y/100-r.height*.73));
  $('world').style.transform=`translate3d(${-ox}px,${-oy}px,0)`;
  const p=$('patient'),size=(.22+Math.max(0,this.pos.y-56)*.008)*this.height;
  p.style.left=this.pos.x+'%';p.style.top=this.pos.y+'%';p.style.width=size*.5+'px';p.style.height=size+'px';
  p.dataset.x=this.pos.x.toFixed(2);p.dataset.y=this.pos.y.toFixed(2);p.dataset.zone=this.zone;
  const sprite=p.querySelector('.patient-sprite');sprite.style.backgroundPosition=`${this.frame*100/7}% ${this.back?100:0}%`;sprite.style.transform=`scaleX(${this.back?1:this.facing})`;
  const beamX=this.pos.x,beamY=this.pos.y-18;$('world').style.setProperty('--beam-x',beamX+'%');$('world').style.setProperty('--beam-y',beamY+'%');
 }
 moveTo(point,spot=null){
  if(!this.enabled()||this.ending)return;this.path=route(this.pos,point,this.config.floor);this.pending=spot;
  if(this.path.length){const end=this.path.at(-1);$('walkTarget').style.left=end.x+'%';$('walkTarget').style.top=end.y+'%';$('walkTarget').hidden=false;}
 }
 approach(spot){this.moveTo({x:spot.walk[0],y:spot.walk[1]},spot)}
 useNearest(){if(!this.enabled()||!this.nearest)return;this.stop();this.interact(this.nearest.id)}
 nearby(){
  if(!this.config)return;this.nearest=null;let best=4.5;
  for(const spot of this.config.spots){const d=distance(this.pos,{x:spot.walk[0],y:spot.walk[1]});if(d<best){best=d;this.nearest=spot}}
  const btn=$('interactBtn');btn.disabled=!this.nearest;btn.querySelector('span').textContent=this.nearest?.label||'가까이 다가가기';btn.querySelector('small').textContent=this.nearest?(this.nearest.kind==='door'?'E · 문 확인':'E · 조사'):'WASD · 바닥 터치';
  for(const b of $('hotspots').children){const done=this.getState().journal.includes(b.dataset.object);b.classList.toggle('near',b.dataset.object===this.nearest?.id);b.classList.toggle('visited',done)}
 }
 update(dt,now){
  if(!this.config)return;
  if(!this.enabled()||this.ending){this.clearInput();return}
  let dx=this.axis.x+(this.keys.has('d')||this.keys.has('arrowright')?1:0)-(this.keys.has('a')||this.keys.has('arrowleft')?1:0);
  let dy=this.axis.y+(this.keys.has('s')||this.keys.has('arrowdown')?1:0)-(this.keys.has('w')||this.keys.has('arrowup')?1:0);
  const speed=10.5*dt;
  if(this.path.length&&Math.hypot(dx,dy)<.05){const goal=this.path[0],d=distance(this.pos,goal);if(d<=speed){this.pos={...goal};this.path.shift();if(!this.path.length){$('walkTarget').hidden=true;const spot=this.pending;this.pending=null;this.persist();this.paint();this.nearby();if(spot&&distance(this.pos,{x:spot.walk[0],y:spot.walk[1]})<4.5)this.interact(spot.id);return}}else{dx=(goal.x-this.pos.x)/d;dy=(goal.y-this.pos.y)*.563/d}}
  const length=Math.hypot(dx,dy);
  if(length>.05){const old=this.pos;this.pos=constrain({x:old.x+dx/Math.max(1,length)*speed,y:old.y+dy/Math.max(1,length)*speed/.563},this.config.floor);
   if(distance(old,this.pos)>.015){this.back=dy<-.28&&Math.abs(dy)>Math.abs(dx);if(Math.abs(dx)>.12)this.facing=dx<0?-1:1;this.frame=Math.floor(now/105)%8;
    if(now-this.lastStep>430){this.footstep();this.lastStep=now}this.persist();this.paint();this.nearby();}
  }else if(this.frame!==0){this.frame=0;this.paint()}
 }
}
