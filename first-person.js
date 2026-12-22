import * as T from './vendor/three.module.js';
import { SoftwareRenderer } from './software-renderer.js';
import { zoneFor } from './navigation.mjs';
import { rooms, moveCamera, walkRoute, safeView } from './firstperson-model.mjs';
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const angleDelta=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));

export class FirstPerson {
 constructor({getState,enabled,interact,footstep,onUnlock}) {
  Object.assign(this,{getState,enabled,interact,footstep,onUnlock});this.sensitivity=2.2;
  this.keys=new Set();this.axis={x:0,y:0};this.path=[];this.yaw=0;this.pitch=0;this.light=true;this.cover=false;this.lastStep=0;this.previousTime=0;this.markers=[];this.targets=[];
  this.camera=new T.PerspectiveCamera(68,1,.06,55);this.camera.rotation.order='YXZ';this.camera.position.set(0,1.58,4);
  try{this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});}catch{this.renderer=new SoftwareRenderer();this.software=true;}
  this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));this.renderer.outputColorSpace=T.SRGBColorSpace;
  this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.18;
  this.canvas=this.renderer.domElement;this.canvas.id='firstPersonCanvas';this.canvas.setAttribute('aria-label','1인칭 병원 탐색. 화면을 클릭한 뒤 WASD로 걷고 마우스로 둘러보세요. ESC 일시정지.');
  $('viewport').prepend(this.canvas);document.body.classList.add('first-person');
  $('viewport').insertAdjacentHTML('beforeend','<div id="fpTargets" class="fp-targets"></div><div id="crosshair" class="crosshair" aria-hidden="true"></div><div id="lookHint" class="look-hint">화면 클릭 · 마우스로 둘러보기</div>');
  $('sceneFrame').insertAdjacentHTML('beforeend','<div class="movement-controls"><div id="joystick" class="joystick" role="group" aria-label="이동 조이스틱"><i></i><span>이동</span></div><button id="interactBtn" class="interact-button" disabled><small>E · 조사</small><span>가까이 다가가기</span></button></div><div id="areaNav" class="area-nav" hidden aria-label="주변 장소"></div>');
  document.querySelector('.movement-controls').insertAdjacentHTML('afterbegin','<div class="pc-keyboard-hint"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 이동</span><span><kbd>J</kbd> 단서 수첩 <kbd>ESC</kbd> 일시정지</span></div>');
  this.loader=new T.TextureLoader();this.materials=this.createMaterials();this.loadTextures();
  this.bindInput();new ResizeObserver(()=>this.layout()).observe($('viewport'));
  let last=performance.now();const tick=now=>{const dt=Math.min(.1,(now-last)/1000);last=now;this.update(dt,now);requestAnimationFrame(tick)};requestAnimationFrame(tick);
  this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.stop();$('lookHint').textContent='화면 연결이 끊겼습니다. 새로고침 후 이어하기를 눌러 주세요.'});
 }
 createMaterials(){
  const mat=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.85,...extra});
  return {wall:mat(0x81948a),floor:mat(0x4d5c58,{roughness:.42,metalness:.16}),ceiling:mat(0x83938a),metal:mat(0x53655f,{metalness:.45}),dark:mat(0x101b1b),bed:mat(0x76877a),sheet:mat(0xa9b3a0),trim:mat(0x334c46),wood:mat(0x4d4b38),glass:mat(0x13292c,{metalness:.5,roughness:.25}),lamp:new T.MeshBasicMaterial({color:0xc6e1c7}),red:new T.MeshBasicMaterial({color:0xa94335})};
 }
 loadTextures(){
  this.loader.load('assets/ward-materials.png',atlas=>{
   const img=atlas.image,size=Math.floor(img.width/2);
   for(const [name,x,y,repeat]of[['wall',0,0,[3,1]],['floor',1,0,[3,5]],['ceiling',0,1,[3,5]],['metal',1,1,[1,1]]]){
    const c=document.createElement('canvas');c.width=c.height=size;c.getContext('2d').drawImage(img,x*size,y*size,size,size,0,0,size,size);
    const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(...repeat);texture.anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy());
    this.materials[name].map=texture;this.materials[name].needsUpdate=true;
   }atlas.dispose();
  });
  this.photoMap=this.loader.load('assets/photo-evidence-sheet.webp');this.photoMap.colorSpace=T.SRGBColorSpace;this.photoMap.repeat.set(.5,1);
  this.presenceMap=this.loader.load('assets/ward-presence.png');this.presenceMap.colorSpace=T.SRGBColorSpace;
 }
 box(w,h,d,x,y,z,material=this.materials.metal,parent=this.group){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d,this.software?Math.max(1,Math.ceil(w/1.2)):1,this.software?Math.max(1,Math.ceil(h/1.2)):1,this.software?Math.max(1,Math.ceil(d/1.2)):1),material);mesh.position.set(x,y,z);mesh.userData.renderLayer=this.environmentPass?0:1;parent.add(mesh);return mesh;
 }
 panel(w,h,x,y,z,material,rotation=0,parent=this.group){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),material);mesh.position.set(x,y,z);mesh.rotation.y=rotation;mesh.userData.renderLayer=2;parent.add(mesh);return mesh;
 }
 label(text,w,h,x,y,z,rotation=0,background='#172a25',color='#d4dbc2'){
  const c=document.createElement('canvas');c.width=512;c.height=192;const ctx=c.getContext('2d');ctx.fillStyle=background;ctx.fillRect(0,0,512,192);ctx.strokeStyle='#71877c';ctx.lineWidth=8;ctx.strokeRect(5,5,502,182);ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='500 58px "Malgun Gothic",sans-serif';
  text.split('\n').forEach((line,i,lines)=>ctx.fillText(line,256,96+(i-(lines.length-1)/2)*70,480));
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;const material=new T.MeshBasicMaterial({map});material.userData.disposable=true;
  return this.panel(w,h,x,y,z,material,rotation);
 }
 door(x,z,rotation,label,id){
  const g=new T.Group();g.position.set(x,0,z);g.rotation.y=rotation;this.group.add(g);
  this.box(1.65,2.72,.12,0,1.36,0,this.materials.dark,g);
  const leaf=this.box(1.43,2.5,.14,0,1.29,.07,this.materials.metal,g);leaf.userData.spot=id;
  this.box(.35,.7,.04,0,1.9,.16,this.materials.glass,g);this.box(.34,.045,.06,.45,1.03,.18,this.materials.bed,g);
  this.box(.08,.08,.04,.51,1.48,.17,this.materials.red,g);
  const sign=this.label(label,1.25,.33,x,2.95,z,rotation);sign.position.x+=Math.sin(rotation)*.16;sign.position.z+=Math.cos(rotation)*.16;
 }
 bed(x,z){
  const m=this.materials;this.box(1.6,.17,2.8,x,.56,z,m.metal);this.box(1.49,.22,2.64,x,.75,z,m.bed);this.box(1.42,.08,1.65,x,.9,z+.35,m.sheet);this.box(1.03,.14,.48,x,.94,z-1,m.sheet);
  for(const side of [-1,1]){for(const end of [-1,1])this.box(.07,.7,.07,x+side*.72,.33,z+end*1.22,m.metal);this.box(.055,.06,2.5,x+side*.8,1.1,z,m.metal);for(const at of [-.9,0,.9])this.box(.045,.4,.045,x+side*.8,.92,z+at,m.metal);}
  this.box(1.6,.65,.06,x,.9,z-1.42,m.metal);
 }
 cabinet(x,z){
  this.box(1.15,1.12,.9,x,.56,z,this.materials.metal);for(const y of [.25,.57,.89]){this.box(1.05,.29,.04,x,y,z+.47,this.materials.trim);this.box(.26,.035,.06,x,y,z+.5,this.materials.bed);}
 }
 cart(x,z){
  const m=this.materials;for(const y of [.2,.75,1.12])this.box(1.2,.065,.82,x,y,z,m.metal);
  for(const dx of [-.55,.55])for(const dz of [-.35,.35]){this.box(.05,1.13,.05,x+dx,.6,z+dz,m.bed);const wheel=new T.Mesh(new T.CylinderGeometry(.1,.1,.06,10),m.dark);wheel.rotation.z=Math.PI/2;wheel.position.set(x+dx,.09,z+dz);this.group.add(wheel);}
  this.box(1.1,.6,.72,x,.55,z,m.dark);this.box(.85,.2,.7,x,1.24,z,m.sheet);
 }
 buildRoom(){
  const {width:w,depth:d}=this.config,m=this.materials;this.environmentPass=true;
  this.box(w,.1,d,0,-.05,0,m.floor);this.box(w,.1,d,0,3.3,0,m.ceiling);
  this.box(.16,3.3,d,-w/2,1.65,0,m.wall);this.box(.16,3.3,d,w/2,1.65,0,m.wall);this.box(w,3.3,.16,0,1.65,-d/2,m.wall);this.box(w,3.3,.16,0,1.65,d/2,m.wall);
  this.environmentPass=false;
  for(const side of [-1,1]){this.box(.07,.08,d,side*(w/2-.11),1.02,0,m.trim);this.box(.07,.14,d,side*(w/2-.11),.1,0,m.trim);this.box(.045,.035,d,side*(w/2-.17),1.12,0,m.bed);}
  this.lamps=[];
  for(let z=-d/2+2;z<d/2;z+=4){this.box(.43,.09,1.45,0,3.19,z,m.dark);this.box(.34,.035,1.26,0,3.12,z,m.lamp);const lamp=new T.PointLight(0xb7d7c9,14,8,2);lamp.position.set(0,2.94,z);this.scene.add(lamp);this.lamps.push(lamp);}
  if(this.zone==='room'){
   this.bed(-2.45,3.15);this.bed(-2.45,-2.4);this.bed(2.55,2.2);this.cabinet(2.65,-1.8);
   this.door(0,-5.84,0,'704 · 출입문','exitRoom');this.label('04 : 44',.9,.3,1.3,2.7,-5.8);
   for(let i=0;i<16;i++)this.box(.1,2.35,.16,-3.35+i*.115,1.62,-.88,i%2?m.bed:m.trim);
   for(const z of [-2,2.5]){this.box(.05,1.65,2.5,3.87,1.95,z,m.dark);this.box(.06,.04,2.48,3.8,1.95,z,m.bed);this.box(.06,1.65,.04,3.8,1.95,z,m.bed);}
   const iv=this.box(.035,2.4,.035,1.4,1.2,2,m.metal);this.box(.5,.035,.035,iv.position.x,2.38,2,m.metal);this.box(.17,.33,.08,1.6,2.14,2,m.sheet);
  }else if(this.zone==='hall'){
   this.door(0,-10.84,0,'비상계단 · 7F','stairs');this.label('EXIT',.95,.3,0,3.02,-10.7,0,'#133827');
   this.door(-2.84,8,Math.PI/2,'704','room');this.door(-2.84,-2,Math.PI/2,'간호사실','nurse');
   for(const z of [-6,1,8])this.door(2.84,z,-Math.PI/2,z===8?'703':'관계자 외 출입금지',null);
   this.box(.13,1.7,1.65,-2.82,1.8,4.4,m.wood);const photo=this.panel(1.5,1.5,-2.74,1.8,4.4,new T.MeshBasicMaterial({map:this.photoMap,color:0x9aa693}),Math.PI/2);photo.userData.spot='photo';
   this.cart(-2.1,.5);this.box(.85,1.05,.85,2.25,.53,5,m.metal);this.box(.96,.1,.96,2.25,1.1,5,m.bed);this.label('의료 폐기물',.7,.24,2.25,.65,5.45);
   for(const z of [-7,-5]){this.box(.65,.13,.65,2.23,.53,z,m.trim);this.box(.65,.7,.08,2.23,.91,z-.3,m.metal);for(const x of [1.96,2.5])this.box(.06,.5,.06,x,.26,z,m.metal);}
  }else if(this.zone==='nurse'){
   this.door(0,3.84,Math.PI,'7F · 복도','hall');this.cabinet(-2.5,-2.8);this.cabinet(2.5,-2.8);
   this.box(1.5,.1,1.05,0,.95,0,m.wood);for(const x of [-.6,.6])this.box(.07,.9,.07,x,.45,.35,m.metal);
   this.box(.4,.035,.55,0,1.02,0,m.sheet);this.label('당직 기록',.33,.13,0,1.06,.28);
   this.box(1.1,.85,.15,-2.5,1.65,-2.5,m.dark);this.label('CAM 07-04\nNO SIGNAL',.99,.66,-2.5,1.65,-2.4,0,'#07201c','#648978');
   this.box(1.2,1.4,.5,2.5,1.75,-2.65,m.metal);this.label('KEY STORAGE\n••••',.9,.6,2.5,1.8,-2.37);this.label('간호사실',1.6,.4,0,2.7,-3.8);
  }else{
   const floor=this.zone==='stairs'?'06':this.zone==='floor5'?'05':'04';this.label(floor+' F',1.5,.7,-w/2+.15,2,-1,Math.PI/2);
   const target=this.zone==='stairs'?'floor5':this.zone==='floor5'?'floor4':'knocks';this.door(this.zone==='floor5'?2:0,-d/2+.16,0,this.zone==='floor4'?'제1수문':'아래층으로',target);
   if(this.zone==='stairs'){this.label('살아 있다면\n규칙을 기억해',1.3,.6,-3.34,1.7,-1,Math.PI/2);this.label('대답하지 마',1.2,.3,2.8,1.7,3,-Math.PI/2);}
   if(this.zone==='floor5'){
    this.box(2.5,.7,4.5,-2.1,.55,-.7,m.dark);this.box(2.15,.7,2.1,-2.1,1.22,-1.05,m.dark);this.box(2,.5,.07,-2.1,1.3,.04,m.glass);this.box(2.3,.1,1.5,-2.1,.98,1.25,m.metal);
    for(const x of [-3.37,-.83])for(const z of [-2.1,.85]){const wheel=new T.Mesh(new T.CylinderGeometry(.42,.42,.28,18),m.dark);wheel.rotation.z=Math.PI/2;wheel.position.set(x,.44,z);this.group.add(wheel);}
    this.label('44 가 704',.85,.21,-2.1,.55,1.59,0,'#b6b79f','#1e2a27');this.box(.35,.13,.1,-2.95,.8,1.58,m.red);this.box(.35,.13,.1,-1.25,.8,1.58,m.red);
   }
   if(this.zone==='floor4')this.label('네 번째 노크까지\n눈을 감아',1.35,.6,0,1.65,-4.64);
  }
  this.enemy=new T.Sprite(new T.SpriteMaterial({map:this.presenceMap,color:0x708a7e,transparent:true,depthWrite:false}));this.enemy.scale.set(1.1,2.2,1);this.enemy.visible=false;this.scene.add(this.enemy);
 }
 disposeScene(){if(!this.scene)return;this.scene.traverse(object=>{object.geometry?.dispose();if(object.material?.userData?.disposable){object.material.map?.dispose();object.material.dispose();}});}
 mount(sceneId){
  const next=zoneFor(sceneId),previous=this.zone,state=this.getState();this.stop();
  this.ending=['prologueEnd','gameover','gameover2'].includes(sceneId);
  if(next!==previous){
   this.disposeScene();this.zone=next;this.config=rooms[next];this.scene=new T.Scene();this.scene.background=new T.Color(0x071010);this.scene.fog=new T.FogExp2(0x071011,.035);this.group=new T.Group();this.scene.add(this.group);
   this.scene.add(new T.HemisphereLight(0x93b3a4,0x182725,.95));this.scene.add(this.camera);this.buildRoom();
   this.lamp=new T.SpotLight(0xe1efd0,23,18,.47,.65,1.5);this.scene.add(this.lamp,this.lamp.target);
   const saved=state.view?.zone===next?safeView(state.view):null;
   this.camera.position.set(saved?.x??this.config.spawn[0],1.58,saved?.z??this.config.spawn[1]);this.yaw=saved?.yaw??this.config.yaw;this.pitch=saved?.pitch??0;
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
 setThreat(p,opacity=1){if(!this.enemy)return;this.enemy.visible=!!p;if(p){this.enemy.position.set((p.x-64)*.15,1.13,(p.y-61)*.6-8.8);this.enemy.material.opacity=opacity;}}
 setCover(hidden){this.cover=hidden;if(hidden){this.yaw=-.22;this.pitch=.03;}}
 reset(){this.zone=null;this.stop();}
 persist(){this.getState().view={zone:this.zone,x:this.camera.position.x,z:this.camera.position.z,yaw:this.yaw,pitch:this.pitch};}
 layout(){const r=$('viewport').getBoundingClientRect();if(!r.width||!r.height)return;this.renderer.setSize(r.width,r.height,false);this.camera.aspect=r.width/r.height;this.camera.updateProjectionMatrix();}
 paint(){this.camera.rotation.set(this.pitch,this.yaw,0,'YXZ');this.camera.updateMatrixWorld();if(this.scene)this.renderer.render(this.scene,this.camera);}
 clearInput(){this.keys.clear();this.axis={x:0,y:0};this.stickId=null;if($('joystick'))$('joystick').querySelector('i').style.transform='';}
 stop(){this.clearInput();this.path=[];this.pending=null;this.lookPointer=null;if(document.pointerLockElement===this.canvas){this.suppressUnlock=true;document.exitPointerLock();}}
 lockMouse(){
  if(!this.enabled()||this.ending||document.pointerLockElement===this.canvas)return;
  if(!this.canvas.requestPointerLock){this.lockUnavailable=true;return;}
  const fail=()=>{this.lockUnavailable=true;$('lookHint').textContent='마우스를 누른 채 드래그 · WASD 이동';$('lookHint').classList.remove('learned');};
  try{this.canvas.requestPointerLock()?.catch(fail);}catch{fail();}
 }
 look(dx,dy){this.path=[];this.pending=null;this.yaw-=dx*this.sensitivity*.001;this.pitch=clamp(this.pitch-dy*this.sensitivity*.001,-.9,.9);$('lookHint').classList.add('learned');this.persist();}
 approach(spot){if(!this.enabled()||this.ending)return;this.path=walkRoute(this.config,this.camera.position,{x:spot.walk[0],z:spot.walk[1]});this.pending=spot;this.lookPointer=null;}
 useNearest(){if(!this.enabled()||!this.nearest)return;this.stop();this.interact(this.nearest.id);}
 nearby(){
  if(!this.config)return;this.nearest=null;let best=2.6;
  const forward=new T.Vector3(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
  for(const spot of this.config.spots){const v=new T.Vector3(spot.at[0]-this.camera.position.x,0,spot.at[2]-this.camera.position.z),d=v.length();if(d<best&&v.normalize().dot(forward)>.48){best=d;this.nearest=spot;}}
  const btn=$('interactBtn');btn.disabled=!this.nearest;btn.querySelector('span').textContent=this.nearest?.label||'가까이 다가가기';btn.querySelector('small').textContent=this.nearest?(this.nearest.kind==='hide'?'E · 은신':this.nearest.kind==='door'?'E · 문 확인':'E · 조사'):'WASD 이동 · 마우스 시점';
  $('crosshair').classList.toggle('ready',!!this.nearest);
 }
 bindInput(){
  document.addEventListener('keydown',e=>{if(!this.enabled()||e.ctrlKey||e.metaKey||e.altKey||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;const key=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){e.preventDefault();this.keys.add(key);this.path=[];this.pending=null;}if(key==='e'&&!e.repeat){e.preventDefault();this.useNearest();}});
  document.addEventListener('keyup',e=>this.keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>this.clearInput());document.addEventListener('visibilitychange',()=>this.clearInput());
  document.addEventListener('pointerlockchange',()=>{const locked=document.pointerLockElement===this.canvas,was=this.mouseLocked;this.mouseLocked=locked;document.body.classList.toggle('mouse-captured',locked);this.clearInput();this.lookPointer=null;if(locked){this.lockUnavailable=false;$('lookHint').classList.add('learned');}else{$('lookHint').textContent='화면 클릭 · 마우스로 둘러보기';$('lookHint').classList.remove('learned');if(was&&!this.suppressUnlock)this.onUnlock?.();this.suppressUnlock=false;}});
  document.addEventListener('pointerlockerror',()=>{this.lockUnavailable=true;$('lookHint').textContent='마우스를 누른 채 드래그 · WASD 이동';});
  document.addEventListener('mousemove',e=>{if(document.pointerLockElement===this.canvas&&this.enabled())this.look(e.movementX,e.movementY);});
  this.canvas.onpointerdown=e=>{if(!this.enabled())return;if(document.pointerLockElement===this.canvas){if(e.button===0)this.useNearest();return;}if(e.pointerType==='mouse'&&!this.lockUnavailable){this.lockMouse();return;}this.lookPointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,dragged:false};this.canvas.setPointerCapture(e.pointerId);};
  this.canvas.onpointermove=e=>{if(document.pointerLockElement===this.canvas)return;const p=this.lookPointer;if(!p||p.id!==e.pointerId||!this.enabled())return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(Math.hypot(e.clientX-p.startX,e.clientY-p.startY)>5)p.dragged=true;if(p.dragged)this.look(dx,dy);};
  this.canvas.onpointerup=e=>{const p=this.lookPointer;this.lookPointer=null;if(!p||p.dragged||!this.enabled())return;const r=this.canvas.getBoundingClientRect(),ray=new T.Raycaster();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),this.camera);const hit=ray.intersectObjects(this.targets,false)[0];if(hit){this.approach(hit.object.userData.spot);}};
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
   if(this.path.length&&length<.05){const target=this.path[0],x=target.x-this.camera.position.x,z=target.z-this.camera.position.z,d=Math.hypot(x,z);if(d<.12){this.path.shift();if(!this.path.length){const spot=this.pending;this.pending=null;if(spot){this.yaw=Math.atan2(-(spot.at[0]-this.camera.position.x),-(spot.at[2]-this.camera.position.z));this.pitch=clamp(Math.atan2(spot.at[1]-1.58,Math.hypot(spot.at[0]-this.camera.position.x,spot.at[2]-this.camera.position.z)),-.65,.65);this.paint();this.persist();this.interact(spot.id);}return;}}else{dx=x/d;dz=z/d;length=1;const wanted=Math.atan2(-dx,-dz);this.yaw+=angleDelta(wanted,this.yaw)*Math.min(1,dt*5);this.pitch*=.94;}}
   if(length>.05){const before=this.camera.position,after=moveCamera(this.config,before,dx/Math.max(1,length)*speed*dt,dz/Math.max(1,length)*speed*dt);moving=Math.hypot(after.x-before.x,after.z-before.z)>.001;this.camera.position.x=after.x;this.camera.position.z=after.z;if(moving&&now-this.lastStep>470){this.footstep();this.lastStep=now;}this.persist();}
  }else this.clearInput();
  const motion=!document.body.classList.contains('reduced-motion');this.camera.position.y=this.cover?.91:1.58+(moving&&motion?Math.sin(now*.012)*.018:0);
  this.camera.rotation.set(this.pitch,this.yaw,0,'YXZ');this.camera.updateMatrixWorld();
  this.lamp.position.copy(this.camera.position);this.lamp.position.y-=.15;const target=new T.Vector3(0,-.06,-1).applyQuaternion(this.camera.quaternion);this.lamp.target.position.copy(this.camera.position).add(target);this.lamp.intensity=this.light?23:0;
  const encounter=$('sceneFrame').classList.contains('encounter');for(let i=0;i<this.lamps.length;i++)this.lamps[i].intensity=encounter?1.1:14*(motion&&i===1?.94+.06*Math.sin(now*.018):1);
  const brightness=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--brightness'))||1.18;this.renderer.toneMappingExposure=brightness;
  if(this.enemy.visible)this.enemy.position.y=1.13+(motion?Math.sin(now*.003)*.015:0);
  this.nearby();
  const r=this.canvas.getBoundingClientRect();for(const {spot,button}of this.markers){const v=new T.Vector3(...spot.at).project(this.camera),d=Math.hypot(spot.at[0]-this.camera.position.x,spot.at[2]-this.camera.position.z);button.hidden=v.z<0||v.z>1||Math.abs(v.x)>1.1||Math.abs(v.y)>1.1||this.ending;button.style.left=(v.x*.5+.5)*r.width+'px';button.style.top=(-v.y*.5+.5)*r.height+'px';button.classList.toggle('near',this.nearest===spot);button.classList.toggle('distant',d>5);button.classList.toggle('cover-target',encounter&&spot.id==='cart');}
  if(!this.software||!this.lastRender||now-this.lastRender>33){this.renderer.render(this.scene,this.camera);this.lastRender=now;}
 }
}
