import * as T from './vendor/three.module.js?v=stairphone6';
import {SoftwareRenderer} from './software-renderer.js?v=stairphone6';

export function createPhoneDisplay(root){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=1024;const ctx=canvas.getContext('2d');
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
 const material=new T.MeshBasicMaterial({map:texture,toneMapped:false});
 const mesh=new T.Mesh(new T.PlaneGeometry(.063,.123),material);mesh.position.set(0,0,.00558);root.add(mesh);
 const redraw=(answered=false)=>{
  const g=ctx.createLinearGradient(0,0,512,1024);g.addColorStop(0,answered?'#050b0c':'#102d2e');g.addColorStop(1,'#020809');ctx.fillStyle=g;ctx.fillRect(0,0,512,1024);
  ctx.textAlign='center';ctx.fillStyle=answered?'#38524c':'#b7d7c5';ctx.font='24px sans-serif';ctx.fillText('04:44',256,58);
  ctx.font='28px sans-serif';ctx.fillText(answered?'통화 종료':'수신 전화',256,215);ctx.font='80px sans-serif';ctx.fillText('나',256,335);
  ctx.font='22px sans-serif';ctx.fillStyle='#61877b';ctx.fillText(answered?'기록되지 않은 번호':'발신 번호 없음',256,392);
  if(!answered){ctx.strokeStyle='#82b99b';ctx.lineWidth=4;ctx.beginPath();ctx.arc(256,770,54,0,Math.PI*2);ctx.stroke();ctx.font='31px sans-serif';ctx.fillStyle='#a7d0b5';ctx.fillText('통화',256,781);}
  texture.needsUpdate=true;
 };redraw();
 return {mesh,redraw,dispose(){mesh.removeFromParent();mesh.geometry.dispose();material.dispose();texture.dispose();}};
}

// The actual GLB is inspected in a separate, disposable scene. No image impostor.
export class PhoneInspection{
 constructor(container,model,{software=false,environment=null}={}){
  this.container=container;this.controller=new AbortController();this.dead=false;
  if(software)this.renderer=new SoftwareRenderer();
  else{try{this.renderer=new T.WebGLRenderer({antialias:true,alpha:false});}catch{this.renderer=new SoftwareRenderer();}}
  this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1;
  this.scene=new T.Scene();this.scene.background=new T.Color(0x091213);if(environment){this.scene.environment=environment;this.scene.environmentIntensity=.7;}
  this.camera=new T.PerspectiveCamera(32,1,.01,4);this.camera.position.set(0,0,.33);
  this.scene.add(new T.HemisphereLight(0xd0e4eb,0x26312b,1.3));
  for(const [x,y,z,c,p]of [[-.12,.17,.19,0xa9ccdd,1.15],[.13,-.02,-.13,0xd7b389,.7]]){const l=new T.PointLight(c,p,1,2);l.position.set(x,y,z);this.scene.add(l);}
  this.pivot=model.scene.clone(true);this.pivot.rotation.set(.08,-.28,.02);this.scene.add(this.pivot);this.display=createPhoneDisplay(this.pivot);
  // Painter-order correction is scoped to this isolated object viewer, never the world.
  this.display.mesh.userData.softwareOverlay=2;
  this.fractures=[];this.pivot.traverse(o=>{if(o.isMesh&&o.material?.name==='PHONE_glass_fracture'){o.userData.softwareOverlay=3;this.fractures.push(o);}});
  const c=this.renderer.domElement;c.setAttribute('aria-label','낡은 휴대전화 3D 모형. 마우스로 끌어 회전하고 휠로 확대할 수 있습니다.');container.replaceChildren(c);
  const signal=this.controller.signal;let drag=null;
  c.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};c.setPointerCapture(e.pointerId);e.preventDefault();},{signal});
  c.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;this.pivot.rotation.y+=(e.clientX-drag.x)*.012;this.pivot.rotation.x=Math.max(-1.1,Math.min(1.1,this.pivot.rotation.x+(e.clientY-drag.y)*.008));drag.x=e.clientX;drag.y=e.clientY;},{signal});
  const end=()=>{drag=null;};c.addEventListener('pointerup',end,{signal});c.addEventListener('pointercancel',end,{signal});
  c.addEventListener('wheel',e=>{e.preventDefault();this.zoom(e.deltaY*.00025);},{passive:false,signal});
  this.resize=new ResizeObserver(()=>{const r=container.getBoundingClientRect();if(!r.width||!r.height)return;this.renderer.setSize(r.width,r.height,false);this.camera.aspect=r.width/r.height;this.camera.updateProjectionMatrix();});this.resize.observe(container);
  const normal=new T.Vector3();
  const tick=()=>{if(this.dead)return;if(container.isConnected&&!document.hidden){normal.set(0,0,1).applyQuaternion(this.pivot.quaternion);for(const o of this.fractures)o.visible=normal.z>0;this.renderer.render(this.scene,this.camera);}this.frame=requestAnimationFrame(tick);};tick();
 }
 face(back=false){this.pivot.rotation.set(.06,back?Math.PI-.2:-.2,.02);}
 zoom(amount){this.camera.position.z=Math.max(.245,Math.min(.48,this.camera.position.z+amount));}
 answer(){this.display.redraw(true);}
 dispose(){if(this.dead)return;this.dead=true;cancelAnimationFrame(this.frame);this.controller.abort();this.resize.disconnect();this.display.dispose();this.renderer.dispose?.();this.renderer.domElement.remove();}
}
