import * as T from './vendor/three.module.js?v=stairphone6';
import {WardWorld,loadWardResources,createWardMaterials} from './ward-world.js?v=stairphone6';
import { SoftwareRenderer } from './software-renderer.js?v=stairphone6';
import { zoneFor } from './navigation.mjs';
import { rooms, moveCamera, walkRoute, safeView, floorHeight, canReachSpot } from './firstperson-model.mjs?v=stairphone6';
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const angleDelta=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));

export class FirstPerson {
 constructor({getState,enabled,interact,footstep,onUnlock}) {
  Object.assign(this,{getState,enabled,interact,footstep,onUnlock});this.sensitivity=2.2;
  this.keys=new Set();this.axis={x:0,y:0};this.path=[];this.yaw=0;this.pitch=0;this.light=true;this.cover=false;this.lastStep=0;this.previousTime=0;this.markers=[];this.targets=[];
  this.camera=new T.PerspectiveCamera(68,1,.06,55);this.camera.rotation.order='YXZ';this.camera.position.set(0,1.58,4);
  try{this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});}catch{this.renderer=new SoftwareRenderer();this.software=true;}
  this.quality='high';this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.6));if(!this.software){this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;}this.renderer.outputColorSpace=T.SRGBColorSpace;
  this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.18;
  this.canvas=this.renderer.domElement;this.canvas.id='firstPersonCanvas';this.canvas.setAttribute('aria-label','1인칭 병원 탐색. WASD로 걷고 마우스를 움직여 둘러보세요. E 조사, ESC 일시정지.');
  $('viewport').prepend(this.canvas);document.body.classList.add('first-person');
  $('viewport').insertAdjacentHTML('beforeend','<div id="fpTargets" class="fp-targets"></div><div id="crosshair" class="crosshair" aria-hidden="true"></div><div id="lookHint" class="look-hint">마우스로 둘러보기 · WASD 이동</div>');
  $('sceneFrame').insertAdjacentHTML('beforeend','<div class="movement-controls"><div id="joystick" class="joystick" role="group" aria-label="이동 조이스틱"><i></i><span>이동</span></div><button id="interactBtn" class="interact-button" disabled><small>E · 조사</small><span>가까이 다가가기</span></button></div><div id="areaNav" class="area-nav" hidden aria-label="주변 장소"></div>');
  document.querySelector('.movement-controls').insertAdjacentHTML('afterbegin','<div class="pc-keyboard-hint"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 이동</span><span><kbd>J</kbd> 단서 수첩 <kbd>ESC</kbd> 일시정지</span></div>');
  this.loader=new T.TextureLoader();
  this.loading=document.createElement('div');this.loading.className='asset-loading';this.loading.hidden=true;this.loading.setAttribute('role','status');this.loading.innerHTML='<div><p class="overline">사멸리 · 영안병동</p><h2>병동으로 들어가는 중</h2><p class="asset-progress">3D 모델과 재질을 불러오고 있습니다.</p><progress max="9" value="0"></progress></div>';document.body.append(this.loading);
  this.ready=Promise.all([loadWardResources(this.renderer,(done,total)=>{this.loading.querySelector('progress').max=total;this.loading.querySelector('progress').value=done;this.loading.querySelector('.asset-progress').textContent=`병동 준비 중 · ${done} / ${total}`;}),this.loader.loadAsync('assets/photo-evidence-sheet.webp')]).then(([resources,photo])=>{this.resources=resources;this.materials=createWardMaterials(resources);this.photoMap=photo;photo.colorSpace=T.SRGBColorSpace;photo.repeat.set(.5,1);if(!this.software){const pmrem=new T.PMREMGenerator(this.renderer);const room=new T.RoomEnvironment();this.environmentTarget=pmrem.fromScene(room,.04);room.dispose();pmrem.dispose();}return resources;}).catch(error=>{this.loadError=error;return null;});
  if(this.software){const status=document.createElement('div');status.className='graphics-notice';status.textContent='간소화 그래픽 · 이 브라우저에서 3D 가속을 사용할 수 없습니다';$('sceneFrame').append(status);document.body.classList.add('software-graphics');}

  this.bindInput();new ResizeObserver(()=>this.layout()).observe($('viewport'));
  let last=performance.now();const tick=now=>{const dt=Math.min(.1,(now-last)/1000);last=now;this.update(dt,now);requestAnimationFrame(tick)};requestAnimationFrame(tick);
  this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.stop();$('lookHint').textContent='화면 연결이 끊겼습니다. 새로고침 후 이어하기를 눌러 주세요.'});
 }
 async ensureReady(){
  if(this.resources)return true;this.loading.hidden=false;const resources=await this.ready;
  if(resources){this.loading.hidden=true;return true;}
  this.loading.querySelector('h2').textContent='병동을 불러오지 못했습니다';this.loading.querySelector('.asset-progress').textContent='연결을 확인한 뒤 다시 불러와 주세요.';this.loading.querySelector('progress').hidden=true;
  if(!this.loading.querySelector('button')){const button=document.createElement('button');button.textContent='다시 불러오기';button.className='full-button';button.onclick=()=>location.reload();this.loading.firstElementChild.append(button);}return false;
 }
 buildRoom(){this.world=new WardWorld({scene:this.scene,zone:this.zone,config:this.config,resources:this.resources,materials:this.materials,software:this.software,photoMap:this.photoMap,getState:this.getState});this.group=this.world.group;this.enemy=this.world.enemy;this.lamp=this.world.flashlight;this.lamps=this.world.lights;this.setupPost();this.applyQuality();}
 setupPost(){
  if(this.software)return;
  this.composer=new T.EffectComposer(this.renderer);this.composer.addPass(new T.RenderPass(this.scene,this.camera));
  this.bloom=new T.UnrealBloomPass(new T.Vector2(512,512),.16,.35,1.05);this.composer.addPass(this.bloom);
  this.composer.addPass(new T.OutputPass());this.composer.addPass(new T.FXAAPass());
 }
 applyQuality(){if(this.software)return;this.renderer.shadowMap.enabled=this.quality==='high';this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,this.quality==='high'?2:1));this.composer?.setPixelRatio(this.renderer.getPixelRatio());this.layout();}
 disposeScene(){if(this.composer){for(const pass of this.composer.passes)pass.dispose?.();this.composer.dispose();this.composer=null;}this.world?.dispose();this.world=null;}
 mount(sceneId){
  const next=zoneFor(sceneId),previous=this.zone,state=this.getState();this.stop({releaseMouse:false});
  this.ending=['prologueEnd','gameover','gameover2'].includes(sceneId);
  if(this.ending)this.stop();
  if(next!==previous){
   this.disposeScene();this.zone=next;this.config=rooms[next];this.scene=new T.Scene();this.scene.background=new T.Color(0x080e10);this.scene.fog=new T.FogExp2(0x0c1517,.032);if(this.environmentTarget){this.scene.environment=this.environmentTarget.texture;this.scene.environmentIntensity=.24;}
   this.scene.add(this.camera);this.buildRoom();
   const saved=state.view?.zone===next?safeView(state.view):null;
   this.camera.position.set(saved?.x??this.config.spawn[0],1.58,saved?.z??this.config.spawn[1]);this.camera.position.y+=floorHeight(this.config,this.camera.position.x,this.camera.position.z);this.yaw=saved?.yaw??this.config.yaw;this.pitch=saved?.pitch??this.config.pitch??0;
   if(!saved&&next==='hall'&&previous==='nurse'){this.camera.position.set(-1.2,-0+1.58,-1.6);this.yaw=-Math.PI/2;}
   this.targets=[];this.markers=[];$('fpTargets').replaceChildren();$('areaNav').replaceChildren();
   for(const spot of this.config.spots){
    const mesh=new T.Mesh(new T.BoxGeometry(spot.kind==='door'?1.2:1,1.3,spot.kind==='door'?.35:.7),new T.MeshBasicMaterial({visible:false}));mesh.position.set(...spot.at);if(Math.abs(spot.at[0])>this.config.width/2-.3)mesh.rotation.y=Math.PI/2;mesh.userData.spot=spot;this.scene.add(mesh);this.targets.push(mesh);
    const button=document.createElement('button');button.className='fp-marker';button.setAttribute('aria-label',spot.label+'까지 이동');button.innerHTML='<i></i><span>'+spot.label+'</span>';button.onclick=()=>this.approach(spot);$('fpTargets').append(button);this.markers.push({spot,button});
    const nav=document.createElement('button');nav.textContent=spot.label;nav.onclick=()=>{this.approach(spot);$('areaNav').hidden=true};$('areaNav').append(nav);
   }
  }
  $('viewport').setAttribute('aria-label','1인칭 병원 탐색. WASD 이동, 마우스 시점 회전, E 조사, ESC 일시정지.');
  $('fpTargets').hidden=this.ending;$('crosshair').hidden=this.ending;$('lookHint').hidden=this.ending;document.querySelector('.movement-controls').hidden=this.ending;
  this.layout();this.paint();this.nearby();this.persist();
 }
 get pos(){return {x:64+this.camera.position.x/.15,y:61+(this.camera.position.z+8.8)/.6}}
 set pos(p){this.camera.position.x=(p.x-64)*.15;this.camera.position.z=(p.y-61)*.6-8.8;this.yaw=0;this.pitch=0;}
 setLight(on){this.light=on;}
 setThreat(p,opacity=1){this.world?.setThreat(p,opacity);}
 setCover(hidden){this.cover=hidden;if(hidden){this.yaw=-.22;this.pitch=.03;}}
 reset(){this.zone=null;this.stop();}
 persist(){this.getState().view={zone:this.zone,x:this.camera.position.x,z:this.camera.position.z,yaw:this.yaw,pitch:this.pitch};}
 layout(){const r=$('viewport').getBoundingClientRect();if(!r.width||!r.height)return;this.renderer.setSize(r.width,r.height,false);this.composer?.setSize(r.width,r.height);this.camera.aspect=r.width/r.height;this.camera.updateProjectionMatrix();}
 renderFrame(dt=0){if(this.composer&&this.quality==='high')this.composer.render(dt);else this.renderer.render(this.scene,this.camera);}
 paint(){this.camera.rotation.set(this.pitch,this.yaw,0,'YXZ');this.camera.updateMatrixWorld();if(this.scene)this.renderFrame();}
 clearInput(){this.keys.clear();this.axis={x:0,y:0};this.stickId=null;if($('joystick'))$('joystick').querySelector('i').style.transform='';}
 stop({releaseMouse=true}={}){this.clearInput();this.path=[];this.pending=null;this.lookPointer=null;this.lastMouse=null;if(releaseMouse){this.lookActive=false;document.body.classList.remove('free-look');if(document.pointerLockElement===this.canvas){this.suppressUnlock=true;document.exitPointerLock();}}}
 resumeLook(){if(!this.enabled()||this.ending)return;this.lookActive=true;this.lastMouse=null;document.body.classList.add('free-look');this.lockMouse();}
 mouseFallback(){this.lockPending=false;this.lockUnavailable=true;$('lookHint').textContent='마우스로 둘러보기 · WASD 이동';$('lookHint').classList.remove('learned');}
 lockMouse(){
  if(!this.lookActive||!this.enabled()||this.ending||this.lockPending||document.pointerLockElement===this.canvas)return;
  if(!this.canvas.requestPointerLock){this.mouseFallback();return;}
  this.lockPending=true;
  try{this.canvas.requestPointerLock()?.catch(()=>this.mouseFallback());}catch{this.mouseFallback();}
 }
 look(dx,dy){this.path=[];this.pending=null;this.yaw-=dx*this.sensitivity*.001;this.pitch=clamp(this.pitch-dy*this.sensitivity*.001,-.9,.9);$('lookHint').classList.add('learned');this.persist();}
 approach(spot){if(!this.enabled()||this.ending)return;this.path=walkRoute(this.config,this.camera.position,{x:spot.walk[0],z:spot.walk[1]});this.pending=spot;this.lookPointer=null;}
 useNearest(){if(!this.enabled()||!this.nearest)return;this.stop({releaseMouse:false});this.interact(this.nearest.id);}
 nearby(){
  if(!this.config)return;this.nearest=null;let best=2.6;
  const forward=new T.Vector3(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
  for(const spot of this.config.spots){const v=new T.Vector3(spot.at[0]-this.camera.position.x,0,spot.at[2]-this.camera.position.z),d=v.length();if(d<best&&canReachSpot(this.config,this.camera.position,spot)&&v.normalize().dot(forward)>.48){best=d;this.nearest=spot;}}
  const btn=$('interactBtn');btn.disabled=!this.nearest;btn.querySelector('span').textContent=this.nearest?.label||'가까이 다가가기';btn.querySelector('small').textContent=this.nearest?(this.nearest.kind==='hide'?'E · 은신':this.nearest.kind==='door'?'E · 문 확인':'E · 조사'):'WASD 이동 · 마우스 시점';
  $('crosshair').classList.toggle('ready',!!this.nearest);
 }
 bindInput(){
  document.addEventListener('keydown',e=>{if(!this.enabled()||e.ctrlKey||e.metaKey||e.altKey||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;const key=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){e.preventDefault();if(!e.repeat)this.lockMouse();this.keys.add(key);this.path=[];this.pending=null;}if(key==='e'&&!e.repeat){e.preventDefault();this.useNearest();}});
  document.addEventListener('keyup',e=>this.keys.delete(e.key.toLowerCase()));
  const loseFocus=()=>{const active=this.lookActive;this.stop();if(active)this.onUnlock?.();};
  window.addEventListener('blur',loseFocus);document.addEventListener('visibilitychange',()=>{if(document.hidden)loseFocus();});
  document.addEventListener('pointerlockchange',()=>{const locked=document.pointerLockElement===this.canvas,was=this.mouseLocked;this.mouseLocked=locked;this.lockPending=false;document.body.classList.toggle('mouse-captured',locked);this.clearInput();this.lookPointer=null;this.lastMouse=null;if(locked){if(!this.lookActive){this.suppressUnlock=true;document.exitPointerLock();return;}this.suppressUnlock=false;this.lockUnavailable=false;$('lookHint').classList.add('learned');}else{$('lookHint').textContent='마우스로 둘러보기 · WASD 이동';$('lookHint').classList.remove('learned');if(was&&!this.suppressUnlock){this.lookActive=false;document.body.classList.remove('free-look');this.onUnlock?.();}this.suppressUnlock=false;}});
  document.addEventListener('pointerlockerror',()=>this.mouseFallback());
  document.addEventListener('mousemove',e=>{
   if(!this.lookActive||!this.enabled()||this.ending){this.lastMouse=null;return;}
   if(document.pointerLockElement===this.canvas){this.look(e.movementX,e.movementY);return;}
   if(e.target!==this.canvas){this.lastMouse=null;return;}
   const previous=this.lastMouse;this.lastMouse={x:e.clientX,y:e.clientY};
   if(previous)this.look(e.clientX-previous.x,e.clientY-previous.y);
  });
  this.canvas.onpointerdown=e=>{if(!this.enabled())return;if(e.pointerType==='mouse'){if(e.button===0)this.useNearest();return;}this.lookPointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,dragged:false};this.canvas.setPointerCapture(e.pointerId);};
  this.canvas.onpointermove=e=>{if(e.pointerType==='mouse'||document.pointerLockElement===this.canvas)return;const p=this.lookPointer;if(!p||p.id!==e.pointerId||!this.enabled())return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(Math.hypot(e.clientX-p.startX,e.clientY-p.startY)>5)p.dragged=true;if(p.dragged)this.look(dx,dy);};
  this.canvas.onpointerup=e=>{if(e.pointerType==='mouse')return;const p=this.lookPointer;this.lookPointer=null;if(!p||p.dragged||!this.enabled())return;const r=this.canvas.getBoundingClientRect(),ray=new T.Raycaster();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),this.camera);const hit=ray.intersectObjects(this.targets,false)[0];if(hit){this.approach(hit.object.userData.spot);}};
  this.canvas.onpointerleave=()=>{this.lastMouse=null;};
  this.canvas.onpointercancel=()=>{this.lookPointer=null};this.canvas.oncontextmenu=e=>e.preventDefault();
  $('interactBtn').onclick=()=>this.useNearest();
  const stick=$('joystick'),move=e=>{const r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,len=Math.hypot(x,y),scale=len>35?35/len:1;this.axis={x:x*scale/35,y:y*scale/35};stick.querySelector('i').style.transform=`translate(${x*scale}px,${y*scale}px)`;this.path=[];this.pending=null;};
  stick.onpointerdown=e=>{if(!this.enabled())return;e.preventDefault();this.stickId=e.pointerId;stick.setPointerCapture(e.pointerId);move(e)};stick.onpointermove=e=>{if(e.pointerId===this.stickId)move(e)};stick.onpointerup=stick.onpointercancel=()=>this.clearInput();
 }
 update(dt,now){
  if(!this.scene||$('playScreen').hidden||document.hidden||$('modal').open||!$('cinematic').hidden)return;
  let moving=false;
  if(this.enabled()&&!this.ending){
   this.yaw+=((this.keys.has('arrowleft')?1:0)-(this.keys.has('arrowright')?1:0))*dt*1.65;
   let right=this.axis.x+(this.keys.has('d')?1:0)-(this.keys.has('a')?1:0),forward=-this.axis.y+(this.keys.has('w')||this.keys.has('arrowup')?1:0)-(this.keys.has('s')||this.keys.has('arrowdown')?1:0);
   let dx=(Math.cos(this.yaw)*right-Math.sin(this.yaw)*forward),dz=(-Math.sin(this.yaw)*right-Math.cos(this.yaw)*forward),length=Math.hypot(dx,dz),speed=2.1;
   if(this.path.length&&length<.05){const target=this.path[0],x=target.x-this.camera.position.x,z=target.z-this.camera.position.z,d=Math.hypot(x,z);if(d<.12){this.path.shift();if(!this.path.length){const spot=this.pending;this.pending=null;if(spot){this.yaw=Math.atan2(-(spot.at[0]-this.camera.position.x),-(spot.at[2]-this.camera.position.z));this.pitch=clamp(Math.atan2(spot.at[1]-this.camera.position.y,Math.hypot(spot.at[0]-this.camera.position.x,spot.at[2]-this.camera.position.z)),-.65,.65);this.paint();this.persist();this.interact(spot.id);}return;}}else{dx=x/d;dz=z/d;length=1;const wanted=Math.atan2(-dx,-dz);this.yaw+=angleDelta(wanted,this.yaw)*Math.min(1,dt*5);this.pitch*=.94;}}
   if(length>.05){const before=this.camera.position,after=moveCamera(this.config,before,dx/Math.max(1,length)*speed*dt,dz/Math.max(1,length)*speed*dt);moving=Math.hypot(after.x-before.x,after.z-before.z)>.001;this.camera.position.x=after.x;this.camera.position.z=after.z;if(moving&&now-this.lastStep>470){this.footstep();this.lastStep=now;}this.persist();}
  }else this.clearInput();
  const motion=!document.body.classList.contains('reduced-motion');this.camera.position.y=floorHeight(this.config,this.camera.position.x,this.camera.position.z)+(this.cover?.91:1.58)+(moving&&motion?Math.sin(now*.012)*.018:0);
  this.camera.rotation.set(this.pitch,this.yaw,0,'YXZ');this.camera.updateMatrixWorld();
  const encounter=$('sceneFrame').classList.contains('encounter');this.world.animate(dt,now,this.camera,this.light,encounter,motion);
  const brightness=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--brightness'))||1.18;this.renderer.toneMappingExposure=brightness;
  this.nearby();
  const r=this.canvas.getBoundingClientRect();for(const {spot,button}of this.markers){const v=new T.Vector3(...spot.at).project(this.camera),d=Math.hypot(spot.at[0]-this.camera.position.x,spot.at[2]-this.camera.position.z);button.hidden=v.z<0||v.z>1||Math.abs(v.x)>1.1||Math.abs(v.y)>1.1||this.ending||!canReachSpot(this.config,this.camera.position,spot,30);button.style.left=(v.x*.5+.5)*r.width+'px';button.style.top=(-v.y*.5+.5)*r.height+'px';button.classList.toggle('near',this.nearest===spot);button.classList.toggle('distant',d>5);button.classList.toggle('cover-target',encounter&&spot.id==='cart');}
  if(!this.software||!this.lastRender||now-this.lastRender>33){this.renderFrame(dt);this.lastRender=now;}
 }
}
