import * as T from './vendor/three.module.js?v=stairphone6';
import {floorHeight} from './firstperson-model.mjs?v=stairphone6';

// Two real flights around an open central well, at building scale in metres.
export function buildStairwell(world){
 const m=world.materials,box=(...a)=>world.box(...a),tube=(...a)=>world.tube(...a),panel=(...a)=>world.panel(...a);
 const concrete=m.wall.clone();concrete.color.set(0x78827c);concrete.roughness=.95;concrete.normalScale.set(.65,.65);world.ownedMaterials.push(concrete);
 const worn=m.lowerWall.clone();worn.color.set(0x425650);world.ownedMaterials.push(worn);
 const grip=new T.MeshStandardMaterial({color:0x252b29,roughness:.98});world.ownedMaterials.push(grip);
 const stain=new T.MeshStandardMaterial({map:world.resources.details.stain,transparent:true,opacity:1,depthWrite:false,roughness:1,polygonOffset:true,polygonOffsetFactor:-2});world.ownedMaterials.push(stain);
 world.shadowLights=[];
 // Continuous enclosure reveals the full two-storey drop. No floor spans the well.
 for(const side of [-1,1]){
  box(.18,7.2,9,side*3.2,-.1,0,concrete,{metric:1.8,layer:0});
  box(6.4,7.2,.18,0,-.1,side*4.5,concrete,{metric:1.8,layer:0});
 }
 box(6.4,.15,9,0,3.58,0,m.ceiling,{metric:.6,layer:0});
 // Landings: upper left, half-floor turn, lower right.
 box(2.7,.22,3,-1.85,-.11,3,m.floor,{metric:2.4,layer:0});
 box(6.2,.24,3,0,-1.82,-3,m.floor,{metric:2.4,layer:0});
 box(2.7,.22,3,1.85,-3.51,3,m.floor,{metric:2.4,layer:0});
 for(const side of [-1,1]){
  const x=side*1.85;
  for(let i=0;i<10;i++){
   const z=1.35-i*.3,y=side<0?-(i+1)*.17:-3.4+i*.17;
   box(2.7,.28,.3,x,y-.14,z,concrete,{round:.012,metric:1.8,layer:0});
   // Thin anti-slip nosing, with an aged safety stripe along each tread edge.
   const edge=z+(side<0?.14:-.14);
   box(2.64,.012,.055,x,y+.006,edge,grip,{round:.003,shadow:false});
   box(2.60,.005,.012,x,y+.013,edge,m.sheet,{shadow:false});
  }
  // Skirting follows the flights, rather than running horizontally through them.
  for(const railX of [side*.57,side*3.04]){
   const pts=[];
   for(const z of [3.8,1.5,-1.5,-2.2])pts.push([railX,floorHeight(world.config,side,z)+1.02,z]);
   tube(pts,.038,m.trim);
   for(const z of [3.7,2.4,1.5,.5,-.5,-1.5,-2.1]){
    const y=floorHeight(world.config,side,z);
    tube([[railX,y+.05,z],[railX,y+.98,z]],.018,m.trim);
    box(.13,.025,.13,railX,y+.014,z,m.metal,{round:.016});
   }
   if(Math.abs(railX)<1)tube(pts.map(p=>[p[0],p[1]-.52,p[2]]),.014,m.trim);
  }
  // Painted lower wall and damp marks around the flight.
  const wallBand=box(.018,1.08,3,side*3.10,side<0?.54:-2.86,3,worn,{metric:1.8,layer:0});
  panel(2.7,3,side*3.103,-.8,-.15,stain,-side*Math.PI/2);
 }
 // Central landing guard and service riser make the turn easy to read.
 tube([[-.57,-.68,-2.2],[0,-.68,-2.3],[.57,-.68,-2.2]],.038,m.trim);
 box(1,.12,5.8,0,-3.72,1.4,m.dark,{layer:0});
 for(const x of [-2.9,-2.73]){
  tube([[x,-3.5,-4.25],[x,3.4,-4.25]],.045,m.metal);
  for(const y of [-2.8,-1.1,.6,2.4])box(.16,.07,.08,x,y,-4.29,m.trim,{round:.01});
 }
 for(const y of [-1.65,1.4])box(6.2,.18,.23,0,y,-4.3,concrete,{metric:1.8});
 panel(2.6,3.2,-1.3,.2,-4.397,stain);
 // Cool light through a tall wire-glass stair window, warm light at the exit.
 box(.055,2.4,1.7,3.08,.4,-2.95,m.window);
 for(const z of [-3.82,-2.95,-2.08])box(.08,2.5,.055,3.01,.4,z,m.trim);
 for(const y of [-.83,.4,1.63])box(.08,.055,1.8,3.01,y,-2.95,m.trim);
 const moon=new T.SpotLight(0x86accc,31,11,.85,.45,2);moon.position.set(2.94,1.25,-3.1);moon.target.position.set(-2.3,-1.65,-1.4);moon.castShadow=!world.software;moon.shadow.mapSize.set(1024,1024);moon.shadow.normalBias=.022;moon.userData.baseIntensity=31;world.scene.add(moon,moon.target);world.accentLights.push(moon);
 for(const [x,y,z,power] of [[-1.8,2.65,3.5,3.2],[1.75,-.76,3.9,5.5]]){
  box(.36,.14,.12,x,y,z,m.dark,{round:.025});box(.27,.06,.14,x,y-.025,z-.02,m.warmLamp,{round:.018});
  const light=new T.PointLight(0xe3b77b,power,5,2);light.position.set(x,y-.18,z-.13);light.userData.baseIntensity=power;world.scene.add(light);world.lights.push(light);
 }
 const upper=world.door(-1.75,4.34,Math.PI,'06 · 출입 병동');
 const lower=world.door(1.75,4.34,Math.PI,'05 · 하층 병동',-3.4);
 upper.name='sixth-floor-fire-door';lower.name='fifth-floor-fire-door';
 world.label('06',.9,1.1,-3.085,1.75,3.7,Math.PI/2,'#4b5e56','#c9c4ac');
 world.label('05',.9,1.1,3.085,-1.65,3.3,-Math.PI/2,'#4b5e56','#c9c4ac');
 world.label('비상계단\n5F · 아래층',1.4,.45,0,.25,-4.38,0,'#28473d','#d1d7bb');
 world.label('살아 있다면\n규칙을 기억해',1.1,.55,-3.085,1.7,2.6,Math.PI/2,'#a29e87','#26332b');
 for(let i=0;i<7;i++){
  const p=panel(.14+(i%2)*.06,.22,-2.7+(i%3)*.22,-1.685,-3.7+i*.14,m.paper);p.rotation.set(-Math.PI/2,0,i*.9);p.userData.renderLayer=0;
 }
 world.ambientLevel=.11;
}
