import * as T from './vendor/three.module.js?v=stairphone6';
import {createDetailMaps,addWardDetails} from './ward-details.js?v=stairphone6';
import {buildStairwell} from './stairwell.js?v=stairphone6';
import {createPhoneDisplay} from './phone-inspection.js?v=stairphone6';

const MODEL_FILES={bed:'hospital-bed',cabinet:'bedside-cabinet',cart:'medical-cart',curtain:'curtain',creature:'ward-presence',wheelchair:'wheelchair',phone:'evidence-phone'};
const modelURL=name=>`assets/models/${name}.glb`;

export async function loadWardResources(renderer,onProgress=()=>{}){
 const loader=new T.GLTFLoader(),textures=new T.TextureLoader(),models={},maps={};let done=0;
 const progress=()=>onProgress(++done,Object.keys(MODEL_FILES).length+3);
 const manifestResponse=await fetch('assets/materials/manifest.json');
 if(!manifestResponse.ok)throw new Error('병동 재질을 불러오지 못했습니다.');
 const manifest=await manifestResponse.json();
 const modelTasks=Object.entries(MODEL_FILES).map(async([key,name])=>{
  let gltf;
  if(renderer.isSoftwareRenderer){try{gltf=await loader.loadAsync(modelURL(name+'-lod'));}catch{gltf=await loader.loadAsync(modelURL(name));}}
  else gltf=await loader.loadAsync(modelURL(name));
  gltf.scene.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;o.userData.sharedAsset=true;o.userData.renderLayer=1;if(o.isSkinnedMesh)o.frustumCulled=false;for(const m of Array.isArray(o.material)?o.material:[o.material]){m.envMapIntensity=.4;if(m.map)m.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());}});
  models[key]=gltf;progress();
 });
 const textureTasks=['wall','floor','metal'].map(async key=>{
  const data=manifest[key];if(!data?.baseColor)throw new Error('재질 구성 누락: '+key);
  maps[key]={tileMeters:data.tileMeters||1.5};
  await Promise.all(['baseColor','normal','roughness','ao'].filter(type=>data[type]).map(async type=>{
   const texture=await textures.loadAsync('assets/materials/'+data[type]);
   texture.colorSpace=type==='baseColor'?T.SRGBColorSpace:T.NoColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;
   texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());maps[key][type]=texture;
  }));progress();
 });
 await Promise.all([...modelTasks,...textureTasks]);
 return {models,maps};
}

export function createWardMaterials(resources){
 resources.details=createDetailMaps();const details=resources.details;
 const pbr=(name,settings={})=>{const maps=resources.maps[name];return new T.MeshStandardMaterial({map:maps.baseColor,normalMap:maps.normal,roughnessMap:maps.roughness,aoMap:maps.ao,roughness:1,metalness:name==='metal'?.45:0,normalScale:new T.Vector2(.45,.45),envMapIntensity:.2,...settings});};
 const mat=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.78,envMapIntensity:.2,...extra});
 const wall=pbr('wall',{map:details.wall,normalScale:new T.Vector2(.28,.28)}),lowerWall=wall.clone();lowerWall.color.set(0x5b7168);lowerWall.roughness=.76;
 const metal=pbr('metal',{color:0xcbd0c5,roughness:.62,metalness:.55});
 const door=pbr('metal',{map:details.door,color:0xffffff,metalness:.35,roughness:.66,normalScale:new T.Vector2(.17,.17)});
 return {wall,lowerWall,door,floor:pbr('floor',{map:details.floor,normalScale:new T.Vector2(.22,.22),roughness:.68,envMapIntensity:.38}),metal,ceiling:mat(0xffffff,{map:details.ceiling}),dark:mat(0x111b1b),trim:mat(0x46554e,{metalness:.55,roughness:.48}),sheet:mat(0xc2beaa),wood:mat(0x534c3d),rubber:mat(0x171a19,{roughness:.96}),glass:mat(0x66877f,{transparent:true,opacity:.16,roughness:.12,metalness:.15,depthWrite:false}),window:mat(0x0c1826,{roughness:.19,metalness:.4}),lamp:new T.MeshBasicMaterial({color:new T.Color(1.8,2.1,1.72)}),warmLamp:new T.MeshBasicMaterial({color:new T.Color(2.1,1.3,.6)}),red:new T.MeshStandardMaterial({color:0x711e13,emissive:0xa0200d,emissiveIntensity:.8}),paper:mat(0xbdb9a0,{side:T.DoubleSide})};
}

function metreUV(geometry,tileMeters=1){
 const p=geometry.attributes.position,n=geometry.attributes.normal,uv=geometry.attributes.uv;
 if(!uv)return;
 for(let i=0;i<p.count;i++){
  const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
  if(ny>nx&&ny>nz)uv.setXY(i,p.getX(i)/tileMeters,p.getZ(i)/tileMeters);
  else if(nx>nz)uv.setXY(i,p.getZ(i)/tileMeters,p.getY(i)/tileMeters);
  else uv.setXY(i,p.getX(i)/tileMeters,p.getY(i)/tileMeters);
 }
 uv.needsUpdate=true;
}

export class WardWorld{
 constructor({scene,zone,config,resources,materials,software,photoMap,getState}){
  Object.assign(this,{scene,zone,config,resources,materials,software,photoMap,getState});this.group=new T.Group();scene.add(this.group);this.lights=[];this.accentLights=[];this.fixtureMaterials=[];this.ownedMaterials=[];this.ownedTextures=new Set();this.mixers=[];
  this.buildArchitecture();if(zone!=='stairs'){this.buildFurniture();addWardDetails(this);}this.buildPresence();
 }
 box(w,h,d,x,y,z,material=this.materials.metal,{round=0,parent=this.group,metric=0,layer=1,shadow=true}={}){
  let geometry;
  if(round&&!this.software)geometry=new T.RoundedBoxGeometry(w,h,d,2,Math.min(round,w/3,h/3,d/3));
  else geometry=new T.BoxGeometry(w,h,d,...(metric&&this.software?[Math.max(1,Math.ceil(w)),Math.max(1,Math.ceil(h)),Math.max(1,Math.ceil(d))]:[1,1,1]));
  if(metric)metreUV(geometry,metric);
  const mesh=new T.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.userData.renderLayer=layer;parent.add(mesh);return mesh;
 }
 tube(points,radius,material=this.materials.trim,parent=this.group){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),geometry=new T.TubeGeometry(path,Math.max(4,points.length*3),radius,this.software?5:8,false),mesh=new T.Mesh(geometry,material);
  mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
 }
 panel(w,h,x,y,z,material,rotation=0,parent=this.group){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),material);mesh.position.set(x,y,z);mesh.rotation.y=rotation;mesh.receiveShadow=true;mesh.userData.renderLayer=2;parent.add(mesh);return mesh;
 }
 label(text,w,h,x,y,z,rotation=0,background='#25332e',color='#c4c9b7'){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=256;const ctx=canvas.getContext('2d');ctx.fillStyle=background;ctx.fillRect(0,0,768,256);ctx.strokeStyle='#718075';ctx.lineWidth=6;ctx.strokeRect(5,5,758,246);ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='500 64px "Malgun Gothic",sans-serif';
  const lines=text.split('\n');lines.forEach((line,i)=>ctx.fillText(line,384,128+(i-(lines.length-1)/2)*80,710));
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;this.ownedTextures.add(map);
  const material=new T.MeshStandardMaterial({map,roughness:.82,emissive:0x263028,emissiveMap:map,emissiveIntensity:.28});this.ownedMaterials.push(material);
  return this.panel(w,h,x,y,z,material,rotation);
 }
 prop(key,x,z,rotation=0){
  const root=this.resources.models[key].scene.clone(true);root.position.set(x,0,z);root.rotation.y=rotation;this.group.add(root);
  this.contactShadow(key,x,z,rotation);return root;
 }
 contactShadow(key,x,z,rotation=0){
  const size={bed:[1.7,2.85],cabinet:[1.2,1],cart:[1.25,.9],curtain:[2,.3],wheelchair:[.75,1.1]}[key];if(!size)return;
  if(!this.shadowMap){const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,12,64,64,64);g.addColorStop(0,'rgba(0,0,0,.56)');g.addColorStop(.5,'rgba(0,0,0,.3)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);this.shadowMap=new T.CanvasTexture(c);}
  const mat=new T.MeshBasicMaterial({map:this.shadowMap,transparent:true,opacity:.58,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});this.ownedMaterials.push(mat);
  const mesh=new T.Mesh(new T.PlaneGeometry(size[0]*1.3,size[1]*1.3),mat);mesh.rotation.x=-Math.PI/2;mesh.rotation.z=-rotation;mesh.position.set(x,.006,z);mesh.userData.renderLayer=0;this.group.add(mesh);
 }
 door(x,z,rotation,title,baseY=0){
  const m=this.materials,g=new T.Group();g.position.set(x,baseY,z);g.rotation.y=rotation;this.group.add(g);
  for(const side of [-1,1])this.box(.115,2.7,.22,side*.8,1.35,.03,m.trim,{round:.018,parent:g});
  this.box(1.72,.12,.22,0,2.65,.03,m.trim,{round:.012,parent:g});
  this.box(1.5,2.57,.035,0,1.28,-.02,m.rubber,{round:.018,parent:g});
  this.box(1.43,2.5,.11,0,1.27,.05,m.door,{round:.015,parent:g});
  this.box(.52,.85,.02,0,1.87,.12,m.dark,{round:.022,parent:g});this.box(.45,.77,.015,0,1.87,.14,m.window,{round:.014,parent:g});
  for(const off of [-.13,0,.13])this.tube([[off,1.5,.157],[off,2.24,.157]],.006,m.trim,g);
  this.box(.11,.29,.015,.53,1.02,.116,m.metal,{round:.02,parent:g});
  this.tube([[.53,1.06,.13],[.53,1.06,.23],[.29,1.06,.23]],.022,m.metal,g);
  this.box(1.3,.31,.018,0,.21,.125,m.metal,{round:.008,parent:g,metric:.7});
  for(const y of [.35,1.27,2.3]){
   this.tube([[-.716,y-.065,.09],[-.716,y+.065,.09]],.019,m.metal,g);
   this.box(.08,.11,.015,-.68,y,.117,m.trim,{round:.007,parent:g});
  }
  this.box(.32,.11,.09,.36,2.44,.15,m.metal,{round:.022,parent:g});
  this.tube([[.35,2.51,.21],[.08,2.56,.3],[-.1,2.6,.06]],.012,m.trim,g);
  for(const xx of [-.61,.61])for(const yy of [.12,.3]){
   const screw=new T.Mesh(new T.CylinderGeometry(.012,.012,.006,8),m.trim);screw.rotation.x=Math.PI/2;screw.position.set(xx,yy,.139);g.add(screw);
  }
  this.box(.08,.13,.035,.56,1.48,.135,m.dark,{round:.01,parent:g});this.box(.025,.025,.01,.56,1.51,.16,m.red,{parent:g});
  this.label(title,1.3,.31,x+Math.sin(rotation)*.17,baseY+2.92,z+Math.cos(rotation)*.17,rotation);
  return g;
 }
 buildArchitecture(){
  if(this.zone==='stairs'){buildStairwell(this);this.buildBaseLighting();return;}
  const {width:w,depth:d}=this.config,m=this.materials,maps=this.resources.maps;
  this.box(w,.1,d,0,-.055,0,m.floor,{metric:maps.floor.tileMeters,layer:0,shadow:false});
  this.box(w,.1,d,0,3.3,0,m.ceiling,{metric:.6,layer:0,shadow:false});
  for(const side of [-1,1]){
   this.box(.14,2.13,d,side*w/2,2.23,0,m.wall,{metric:maps.wall.tileMeters,layer:0});
   this.box(.145,1.16,d,side*w/2,.58,0,m.lowerWall,{metric:maps.wall.tileMeters,layer:0});
   this.box(.08,.08,d,side*(w/2-.11),1.14,0,m.trim,{round:.014,metric:1.5});
   this.box(.06,.13,d,side*(w/2-.12),.065,0,m.trim,{round:.008,metric:1.5});
   this.tube([[side*(w/2-.17),.9,-d/2],[side*(w/2-.17),.9,d/2]],.035,m.trim);
  }
  for(const side of [-1,1]){
   this.box(w,2.13,.14,0,2.23,side*d/2,m.wall,{metric:maps.wall.tileMeters,layer:0});
   this.box(w,1.16,.145,0,.58,side*d/2,m.lowerWall,{metric:maps.wall.tileMeters,layer:0});
   this.box(w,.08,.06,0,1.14,side*(d/2-.11),m.trim,{round:.01});
  }
  // Separate ceiling panels and pipes give the room a believable scale.
  for(let z=-d/2;z<d/2;z+=1.2)this.box(w,.012,.016,0,3.235,z,m.trim,{shadow:false});
  for(let x=-w/2;x<w/2;x+=1.2)this.box(.016,.012,d,x,3.235,0,m.trim,{shadow:false});
  this.tube([[-w/2+.35,3,-d/2],[-w/2+.35,3,d/2]],.045,m.metal);
  this.shadowLights=[];
  for(let z=-d/2+2,index=0;z<d/2;z+=4,index++){
   this.box(.42,.09,1.42,0,3.16,z,m.trim,{round:.025});
   const strength=index%3===1?.11:index%3===0?1:.55;
   const glow=m.lamp.clone();glow.userData.baseColor=glow.color.clone().multiplyScalar(strength);glow.color.copy(glow.userData.baseColor);this.ownedMaterials.push(glow);this.fixtureMaterials.push(glow);
   for(const x of [-.1,.1]){const tube=new T.Mesh(new T.CylinderGeometry(.023,.023,1.22,8),glow);tube.rotation.x=Math.PI/2;tube.position.set(x,3.095,z);this.group.add(tube);}
   for(const zz of [-.6,.6])this.box(.35,.035,.05,0,3.08,z+zz,m.sheet,{round:.008});
   const light=new T.PointLight(index%3===0?0xd4d6ae:0x96b9b3,6.5*strength,7,2);light.position.set(0,2.95,z);light.userData.baseIntensity=6.5*strength;this.scene.add(light);this.lights.push(light);
   if(!this.software&&index%2===0&&this.shadowLights.length<2){
    const beam=new T.SpotLight(index%3===0?0xe3dcb8:0xa5c6c6,18*strength,9,1.04,.7,2);beam.position.set(0,3.04,z);beam.target.position.set(0,0,z);beam.castShadow=true;beam.shadow.mapSize.set(1024,1024);beam.shadow.bias=-.0002;beam.shadow.normalBias=.02;beam.shadow.camera.near=.1;beam.shadow.camera.far=10;beam.userData.baseIntensity=18*strength;this.scene.add(beam,beam.target);this.shadowLights.push(beam);
   }
  }
  this.buildBaseLighting();
 }
 buildBaseLighting(){
  this.ambient=new T.HemisphereLight(0xa6bcc4,0x2d2b20,this.ambientLevel??.22);this.scene.add(this.ambient);
  this.flashlight=new T.SpotLight(0xf3e9ce,15,16,.34,.7,1.5);this.flashlight.castShadow=!this.software;this.flashlight.shadow.mapSize.set(2048,2048);this.flashlight.shadow.bias=-.00015;this.flashlight.shadow.normalBias=.018;this.flashlight.shadow.camera.near=.08;this.flashlight.shadow.camera.far=18;this.scene.add(this.flashlight,this.flashlight.target);
 }
 buildFurniture(){
  const m=this.materials,{width:w,depth:d}=this.config;
  if(this.zone==='room'){
   this.prop('bed',-2.45,3.15);this.prop('bed',-2.45,-2.4);this.prop('bed',2.55,2.2);this.prop('cabinet',2.65,-1.8);
   const curtain=this.prop('curtain',-2.5,-.88);curtain.position.y=.32;
   this.tube([[-3.55,2.85,-.88],[-1.45,2.85,-.88]],.022,m.trim);
   this.door(0,-5.84,0,'704 · 병실');this.label('04 : 44',.85,.26,1.5,2.77,-5.81,0,'#0c1414','#a9bd9f');
   for(const z of [-2,2.5]){this.box(.055,1.63,2.5,3.87,1.94,z,m.window);for(const height of [1.16,1.94,2.72])this.box(.09,.045,2.55,3.81,height,z,m.trim);for(const end of [-1.28,0,1.28])this.box(.09,1.64,.045,3.81,1.94,z+end,m.trim);}
   this.tube([[1.4,.18,2],[1.4,2.38,2],[1.62,2.4,2],[1.65,2.3,2]],.018,m.metal);for(const a of [0,2.1,4.2])this.tube([[1.4,.14,2],[1.4+Math.cos(a)*.34,.06,2+Math.sin(a)*.34]],.017,m.metal);
   this.box(.18,.31,.06,1.64,2.12,2,m.sheet,{round:.035});this.tube([[1.65,1.97,2],[1.63,1.55,2.06],[1.73,1.08,2.17],[1.88,.96,2.4]],.004,m.trim);
   for(const z of [3.15,-2.4]){this.label('산소  O₂',.32,.13,-3.81,1.55,z-1.1,Math.PI/2);this.box(.045,.18,.48,-3.82,1.4,z-.85,m.sheet,{round:.018});}
  }else if(this.zone==='hall'){
   this.door(0,-10.84,0,'비상계단 · 7F');this.label('비상구  EXIT',1,.26,0,3.08,-10.7,0,'#244b37','#d5dfc8');
   this.door(-2.84,8,Math.PI/2,'704');this.door(-2.84,-2,Math.PI/2,'간호사실');
   for(const z of [-6,1,8])this.door(2.84,z,-Math.PI/2,z===8?'703':'출입 금지');
   const frame=new T.Group();frame.position.set(-2.78,1.8,4.4);frame.rotation.y=Math.PI/2;this.group.add(frame);
   for(const x of [-.8,.8])this.box(.09,1.7,.1,x,0,0,m.wood,{round:.015,parent:frame});for(const y of [-.8,.8])this.box(1.6,.09,.1,0,y,0,m.wood,{round:.015,parent:frame});
   const photo=new T.MeshStandardMaterial({map:this.photoMap,roughness:.78,envMapIntensity:.08});this.ownedMaterials.push(photo);this.panel(1.5,1.5,0,0,-.015,photo,0,frame);this.panel(1.5,1.5,0,0,.045,m.glass,0,frame);
   if(this.getState().events.includes('photo'))for(const pts of [[[-.2,.15,.055],[.25,.4,.055],[.6,.76,.055]],[[-.2,.15,.055],[-.7,.45,.055]],[[-.2,.15,.055],[.3,-.23,.055],[.6,-.7,.055]]])this.tube(pts,.003,m.sheet,frame);
   this.prop('cart',-2.1,.5);
   this.bin(2.25,5);
   this.prop('wheelchair',2.2,-7.2,Math.PI/2);this.chair(2.25,-5,-Math.PI/2);
   this.label('정숙\n환자가 자고 있습니다',.85,.4,-2.81,1.75,-6,Math.PI/2);
   this.box(.23,.5,.2,2.75,.62,-2.6,m.red,{round:.08});
  }else if(this.zone==='nurse'){
   this.door(0,3.84,Math.PI,'7F · 복도');this.prop('cabinet',-2.5,-2.8);this.prop('cabinet',2.5,-2.8);
   this.box(1.5,.08,1.05,0,.95,0,m.wood,{round:.035});for(const x of [-.6,.6])for(const z of [-.4,.4])this.tube([[x,.04,z],[x,.9,z]],.025,m.trim);
   this.chair(.1,-1,Math.PI);this.box(.4,.025,.55,0,1.008,0,m.paper,{round:.008});this.label('당직 기록',.29,.12,0,1.06,.28);
   this.box(1.06,.79,.17,-2.5,1.65,-2.5,m.dark,{round:.045});this.label('CAM 07-04\nNO SIGNAL',.94,.61,-2.5,1.65,-2.4,0,'#071d17','#668777');
   this.box(.4,.03,.28,-2.5,1.13,-2.5,m.trim,{round:.015});this.box(.07,.2,.06,-2.5,1.2,-2.55,m.trim);
   this.box(1.15,1.38,.46,2.5,1.8,-2.7,m.metal,{round:.035,metric:1.2});this.label('열쇠 보관함\n••••',.84,.55,2.5,1.8,-2.455);this.label('간호사실',1.4,.35,0,2.7,-3.83);
  }else{
   const floor=this.zone==='stairs'?'06':this.zone==='floor5'?'05':'04';this.label(floor+' F',1.35,.65,-w/2+.15,2,-1,Math.PI/2);
   this.door(this.zone==='floor5'?2:0,-d/2+.16,0,this.zone==='floor4'?'제1수문':'아래층으로');
   if(this.zone==='stairs'){this.label('살아 있다면\n규칙을 기억해',1.3,.6,-3.34,1.7,-1,Math.PI/2);this.label('대답하지 마',1.2,.3,2.8,1.7,3,-Math.PI/2);}
   if(this.zone==='floor5')this.car(-2.1,-.7);
   if(this.zone==='floor4')this.label('네 번째 노크까지\n눈을 감아',1.3,.55,0,1.65,-4.64);
  }
  // Small, grounded traces of use; keep them outside the navigable central aisle.
  for(let i=0;i<5;i++){const paper=this.panel(.16+i*.017,.23,-w/2+.28+(i%2)*.22,.012,-d/2+1+i*.27,m.paper);paper.rotation.set(-Math.PI/2,0,i*.8);paper.userData.renderLayer=0;}
 }
 bin(x,z){
  const m=this.materials;
  this.box(.82,.08,.78,x,.1,z,m.metal,{round:.035,metric:1});
  for(const side of [-1,1]){this.box(.035,.88,.78,x+side*.4,.56,z,m.metal,{round:.018,metric:1});this.box(.78,.88,.035,x,.56,z+side*.37,m.metal,{round:.018,metric:1});}
  this.box(.75,.05,.7,x,.82,z,m.dark,{round:.02});
  const lid=new T.Group();lid.position.set(x,1.04,z-.41);lid.rotation.x=-.26;this.group.add(lid);
  this.box(.9,.065,.88,0,0,.41,m.trim,{round:.025,parent:lid});this.box(.24,.04,.08,0,.05,.61,m.rubber,{round:.015,parent:lid});
  this.label('의료 폐기물',.6,.2,x,.6,z+.4);
  const phone=this.resources.models.phone.scene.clone(true);phone.rotation.set(-Math.PI/2,0,.18);phone.position.set(x+.1,.86,z+.15);this.group.add(phone);
  this.binPhoneDisplay=createPhoneDisplay(phone);
  for(const dx of [-.31,.31])this.tube([[x+dx,.1,z+.3],[x+dx,.1,z-.3]],.065,m.rubber);
 }
 chair(x,z,rotation){
  const m=this.materials,g=new T.Group();g.position.set(x,0,z);g.rotation.y=rotation;this.group.add(g);
  this.box(.61,.09,.6,0,.51,0,m.trim,{round:.04,parent:g});this.box(.6,.63,.075,0,.87,-.27,m.trim,{round:.035,parent:g});
  for(const dx of [-.25,.25])this.tube([[dx,.05,.25],[dx,.47,.25],[dx,.49,-.25],[dx,.05,-.25]],.022,m.metal,g);
 }
 car(x,z){
  const m=this.materials,g=new T.Group();g.position.set(x,0,z);this.group.add(g);const body=new T.MeshStandardMaterial({color:0x1b2625,roughness:.34,metalness:.62,envMapIntensity:.4});this.ownedMaterials.push(body);
  this.box(2.45,.57,4.4,0,.62,0,body,{round:.18,parent:g});this.box(2.06,.62,2.15,0,1.17,-.35,body,{round:.2,parent:g});this.box(1.8,.43,.03,0,1.23,.74,m.window,{round:.04,parent:g});
  for(const side of [-1,1]){this.box(.03,.42,1.52,side*1.03,1.24,-.37,m.window,{round:.03,parent:g});for(const zz of [-1.45,1.35]){const tire=new T.Mesh(new T.TorusGeometry(.33,.105,this.software?5:10,16),m.rubber);tire.rotation.y=Math.PI/2;tire.position.set(side*1.15,.37,zz);tire.castShadow=true;g.add(tire);const hub=new T.Mesh(new T.CylinderGeometry(.21,.21,.08,12),m.trim);hub.rotation.z=Math.PI/2;hub.position.copy(tire.position);g.add(hub);}}
  this.box(2.23,.08,.11,0,.39,2.22,m.trim,{round:.02,parent:g});for(const xx of [-.9,.9])this.box(.32,.13,.07,xx,.77,2.19,m.red,{round:.025,parent:g});
  this.label('44 가 704',.85,.2,x,.58,z+2.24,0,'#b5b29f','#1b2926');this.contactShadow('bed',x,z);
 }
 buildPresence(){
  const gltf=this.resources.models.creature;this.enemy=T.cloneSkeleton(gltf.scene);this.enemy.visible=false;this.enemy.rotation.y=0;this.scene.add(this.enemy);
  this.mixer=new T.AnimationMixer(this.enemy);this.actions={};for(const clip of gltf.animations)this.actions[clip.name.toLowerCase().includes('walk')?'walk':'idle']=this.mixer.clipAction(clip);
  this.activeAction=this.actions.idle||Object.values(this.actions)[0];this.activeAction?.play();
  this.enemy.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}});
  this.threatMotion=0;this.threatYaw=0;this.previousThreat=null;
 }
 setThreat(position,opacity=1){
  this.enemy.visible=!!position&&opacity>.05;if(!position){this.previousThreat=null;this.threatMotion=0;return;}
  const next=new T.Vector3((position.x-64)*.15,0,(position.y-61)*.6-8.8);
  if(this.previousThreat){const dx=next.x-this.previousThreat.x,dz=next.z-this.previousThreat.z;this.threatMotion=Math.hypot(dx,dz);if(this.threatMotion>.0001)this.threatYaw=Math.atan2(dx,dz);}
  this.enemy.position.copy(next);this.previousThreat=next;
 }
 animate(dt,now,camera,lightOn,encounter,motion){
  const flash=this.flashlight;flash.position.copy(camera.position);flash.position.add(new T.Vector3(.22,-.24,0).applyQuaternion(camera.quaternion));flash.target.position.copy(camera.position).add(new T.Vector3(0,-.12,-4).applyQuaternion(camera.quaternion));flash.intensity=lightOn?15:0;
  const flicker=motion?.97+.03*Math.sin(now*.019):1;
  this.lights.forEach((light,i)=>light.intensity=light.userData.baseIntensity*(encounter?.12:i===1?flicker:1));
  this.shadowLights.forEach(light=>light.intensity=light.userData.baseIntensity*(encounter?.1:1));this.ambient.intensity=encounter?.1:(this.ambientLevel??.22);
  this.accentLights.forEach(light=>light.intensity=light.userData.baseIntensity*(encounter?.3:1));
  this.fixtureMaterials.forEach((mat,i)=>mat.color.copy(mat.userData.baseColor).multiplyScalar(encounter?.12:(i===1?flicker:1)));
  if(this.enemy.visible){
   const walking=this.threatMotion>.001,next=walking?this.actions.walk:this.actions.idle;
   if(next&&next!==this.activeAction){this.activeAction?.fadeOut(.45);next.reset().fadeIn(.45).play();this.activeAction=next;}
   const delta=Math.atan2(Math.sin(this.threatYaw-this.enemy.rotation.y),Math.cos(this.threatYaw-this.enemy.rotation.y));this.enemy.rotation.y+=delta*Math.min(1,dt*2.5);
   this.mixer.update(dt);this.enemy.updateMatrixWorld(true);
  }
 }
 dispose(){
  this.binPhoneDisplay?.dispose();
  this.mixer?.stopAllAction();if(this.enemy)this.mixer?.uncacheRoot(this.enemy);
  this.scene.traverse(o=>{if(o.geometry&&!o.userData.sharedAsset)o.geometry.dispose();if(o.isLight){o.shadow?.map?.dispose();}});
  for(const material of this.ownedMaterials)material.dispose();for(const texture of this.ownedTextures)texture.dispose();this.shadowMap?.dispose();
 }
}
