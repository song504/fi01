import * as T from './vendor/three.module.js?v=stairphone6';

// Original, deterministic surface art. These are material textures, not scene images.
function random(seed=704){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function canvasTexture(size,paint,repeat=false){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;paint(canvas.getContext('2d'),size);
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=8;
 if(repeat)texture.wrapS=texture.wrapT=T.RepeatWrapping;
 return texture;
}
export function createDetailMaps(){
 const door=canvasTexture(1024,(ctx,s)=>{
  const rng=random(605);ctx.fillStyle='#4e6058';ctx.fillRect(0,0,s,s);
  // Wear follows the latch, kick plate and edges of the steel leaf.
  for(let i=0;i<230;i++){
   const y=rng()*s,x=i%3===0?rng()*40:i%3===1?s-40+rng()*40:s*.83+rng()*45;
   ctx.fillStyle=i%4===0?'rgba(155,146,119,.35)':'rgba(30,39,33,.19)';ctx.fillRect(x,y,1+rng()*4,2+rng()*23);
  }
  const smudge=ctx.createRadialGradient(s*.84,s*.59,5,s*.84,s*.59,100);smudge.addColorStop(0,'rgba(23,29,24,.30)');smudge.addColorStop(1,'rgba(23,29,24,0)');ctx.fillStyle=smudge;ctx.fillRect(0,0,s,s);
  for(let i=0;i<22000;i++){ctx.fillStyle=i%2?'rgba(213,205,176,.035)':'rgba(0,0,0,.04)';ctx.fillRect(rng()*s,rng()*s,.5+rng()*1.2,.5+rng()*2);}
  for(let i=0;i<42;i++){ctx.strokeStyle='rgba(168,168,143,.15)';ctx.lineWidth=.8;const x=rng()*s,y=s*(.65+rng()*.3);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+6+rng()*45,y+3+rng()*10);ctx.stroke();}
 });
 const wall=canvasTexture(1024,(ctx,s)=>{
  const rng=random(704),data=ctx.createImageData(s,s);
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){
   const broad=Math.sin(x/s*12.566+Math.sin(y/s*6.283))*2.8+Math.cos(y/s*18.85)*1.4;
   const noise=(rng()-.5)*5,v=broad+noise,k=(y*s+x)*4;
   data.data[k]=179+v;data.data[k+1]=174+v;data.data[k+2]=156+v;data.data[k+3]=255;
  }ctx.putImageData(data,0,0);
  for(let i=0;i<1800;i++){ctx.fillStyle=`rgba(79,72,57,${.03+rng()*.07})`;ctx.fillRect(rng()*s,rng()*s,.5+rng()*1.7,.5+rng()*2.5);}
 },true);
 const floor=canvasTexture(2048,(ctx,s)=>{
  const rng=random(444),tile=s/4;ctx.fillStyle='#545c59';ctx.fillRect(0,0,s,s);
  for(let y=0;y<4;y++)for(let x=0;x<4;x++){
   const v=Math.floor(rng()*7);ctx.fillStyle=`rgb(${104+v},${110+v},${104+v})`;ctx.fillRect(x*tile+2,y*tile+2,tile-4,tile-4);
   ctx.strokeStyle='rgba(197,197,177,.18)';ctx.lineWidth=1;ctx.strokeRect(x*tile+3,y*tile+3,tile-6,tile-6);
  }
  for(let i=0;i<95000;i++){
   const x=rng()*s,y=rng()*s,r=.4+rng()*1.7;ctx.fillStyle=rng()>.58?'rgba(181,181,162,.23)':'rgba(42,53,49,.18)';
   ctx.beginPath();ctx.ellipse(x,y,r,r*(.5+rng()),rng()*3.14,0,6.283);ctx.fill();
  }
  for(let i=0;i<110;i++){const x=rng()*s,y=rng()*s;ctx.strokeStyle='rgba(50,54,46,.07)';ctx.lineWidth=.5+rng();ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+12+rng()*80,y-5+rng()*10);ctx.stroke();}
 },true);
 const ceiling=canvasTexture(512,(ctx,s)=>{
  const rng=random(17);ctx.fillStyle='#a7a698';ctx.fillRect(0,0,s,s);
  for(let i=0;i<21000;i++){ctx.fillStyle=rng()>.5?'rgba(40,43,37,.08)':'rgba(225,218,196,.13)';ctx.fillRect(rng()*s,rng()*s,.6+rng(),.6+rng()*2);}
 },true);
 const stain=canvasTexture(512,(ctx,s)=>{
  const rng=random(917);
  for(let i=0;i<65;i++){
   const x=rng()*s,y=rng()*s,r=10+rng()*100,g=ctx.createRadialGradient(x,y,0,x,y,r);
   g.addColorStop(0,`rgba(43,41,29,${.025+rng()*.055})`);g.addColorStop(1,'rgba(43,41,29,0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  for(let i=0;i<18;i++){
   const x=90+rng()*330,y=rng()*100,h=90+rng()*280;const g=ctx.createLinearGradient(0,y,0,y+h);g.addColorStop(0,'rgba(53,43,26,.10)');g.addColorStop(1,'rgba(53,43,26,0)');ctx.fillStyle=g;ctx.fillRect(x,y,1+rng()*4,h);
  }
  ctx.strokeStyle='rgba(49,46,37,.25)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(155,8);ctx.lineTo(166,105);ctx.lineTo(148,139);ctx.lineTo(157,202);ctx.lineTo(139,237);ctx.stroke();
 });
 const edge=canvasTexture(256,(ctx,s)=>{const g=ctx.createLinearGradient(0,0,s,0);g.addColorStop(0,'rgba(0,0,0,.74)');g.addColorStop(.14,'rgba(0,0,0,.26)');g.addColorStop(.5,'rgba(0,0,0,.07)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,s,s);});
 const scuff=canvasTexture(512,(ctx,s)=>{
  const rng=random(15);for(let i=0;i<28;i++){const x=80+rng()*300,y=90+rng()*300;ctx.strokeStyle=`rgba(23,28,24,${.015+rng()*.06})`;ctx.lineWidth=1+rng()*4;ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(x+20,y-8,x+65,y+25,x+100,y+20);ctx.stroke();}
 });
 const chart=canvasTexture(512,(ctx,s)=>{
  ctx.fillStyle='#b7b19c';ctx.fillRect(0,0,s,s);ctx.fillStyle='#414d47';ctx.font='bold 37px sans-serif';ctx.fillText('입 원 기 록',48,66);ctx.font='19px monospace';ctx.fillText('704 / PATIENT RECORD',48,104);
  ctx.strokeStyle='#788477';ctx.lineWidth=1;for(let y=150;y<480;y+=35){ctx.beginPath();ctx.moveTo(40,y);ctx.lineTo(470,y);ctx.stroke();}
  for(const x of [40,170,320,470]){ctx.beginPath();ctx.moveTo(x,130);ctx.lineTo(x,480);ctx.stroke();}
  ctx.fillStyle='#646657';ctx.font='21px sans-serif';ctx.fillText('성명',54,177);ctx.fillText('판정 보류',191,177);ctx.fillText('04:44',348,213);
  ctx.strokeStyle='#6c312a';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(191,166);ctx.lineTo(292,177);ctx.moveTo(195,181);ctx.lineTo(286,163);ctx.stroke();
 });
 return {wall,floor,ceiling,stain,edge,scuff,chart,door};
}

export function addWardDetails(world){
 const {width:w,depth:d}=world.config,m=world.materials,maps=world.resources.details;
 const decal=(texture,opacity=1)=>{const mat=new T.MeshBasicMaterial({map:texture,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});world.ownedMaterials.push(mat);return mat;};
 const stains=decal(maps.stain,.72),edge=decal(maps.edge,.48),scuff=decal(maps.scuff,.56);
 // Soft structural occlusion at the wall/floor junction, independent of quality mode.
 for(const side of [-1,1]){
  const strip=world.panel(.72,d,side*(w/2-.43),.008,0,edge);strip.rotation.set(-Math.PI/2,0,side===1?Math.PI:0);strip.userData.renderLayer=0;
  for(let z=-d/2+1.5;z<d/2;z+=3.7)world.panel(2.6,2.1,side*(w/2-.083),2.05,z,stains,-side*Math.PI/2);
 }
 for(const side of [-1,1]){
  const strip=world.panel(.72,w,0,.009,side*(d/2-.43),edge);strip.rotation.set(-Math.PI/2,0,side*Math.PI/2);strip.userData.renderLayer=0;
 }
 for(let i=0;i<5;i++){
  const dirt=world.panel(1.5,1.8,(i%2?1:-1)*(w/2-.9),.014,-d/2+1.8+i*(d-3.6)/5,scuff);dirt.rotation.set(-Math.PI/2,0,i*.8);dirt.userData.renderLayer=0;
 }
 if(world.zone==='room'){
  for(const z of [3.15,-2.4]){
   world.box(.065,.23,2.1,-3.82,1.34,z,m.metal,{round:.025,metric:1});
   for(const dz of [-.62,-.25,.3]){world.box(.025,.12,.12,-3.776,1.35,z+dz,m.sheet,{round:.013});world.box(.025,.05,.035,-3.755,1.35,z+dz,m.dark);}
   const chart=new T.MeshStandardMaterial({map:maps.chart,roughness:.9});world.ownedMaterials.push(chart);
   world.panel(.32,.42,-1.65,.65,z+.95,chart,Math.PI/2);
  }
  for(const z of [-2,2.5]){
   world.box(.32,.08,2.7,3.73,1.06,z,m.sheet,{round:.02});
   for(let i=0;i<12;i++)world.box(.13,.52,.09,3.76,.61,z-.75+i*.13,m.metal,{round:.035});
   world.tube([[3.75,.4,z-.83],[3.75,.37,z+.82]],.025,m.metal);
   world.tube([[3.75,.82,z-.83],[3.75,.83,z+.82]],.025,m.metal);
  }
  world.label('704',.3,.17,-2.44,.52,4.49,0,'#576b62','#d0c9af');
  world.label('면회 시간\n20:00 이후 출입 금지',.65,.42,-1.8,1.85,-5.83,0,'#c3bc9f','#42544b');
  // Small warm light over the clue cabinet gives it a visual destination.
  world.box(.23,.035,.18,2.65,1.12,-1.8,m.dark,{round:.025});
  world.tube([[2.65,1.14,-1.8],[2.65,1.52,-1.8],[2.51,1.55,-1.8]],.013,m.trim);
  const shade=new T.Mesh(new T.ConeGeometry(.12,.13,16,1,true),m.trim);shade.position.set(2.51,1.5,-1.8);world.group.add(shade);
  const warm=new T.PointLight(0xffc78f,2.3,3.7,2);warm.position.set(2.51,1.41,-1.8);warm.userData.baseIntensity=2.3;world.scene.add(warm);world.accentLights.push(warm);
  const bulb=new T.Mesh(new T.SphereGeometry(.032,8,6),m.warmLamp);bulb.position.copy(warm.position);world.group.add(bulb);
  world.box(.2,.025,.28,2.85,1.125,-1.72,m.paper,{round:.006});
  for(const z of [-3.1,1.6]){
   const moon=new T.SpotLight(0x8cafd2,13,11,.72,.55,2);moon.position.set(3.65,2.5,z);moon.target.position.set(-1.4,.05,z+2.5);moon.userData.baseIntensity=13;
   moon.castShadow=!world.software&&z<0;moon.shadow.mapSize.set(1024,1024);moon.shadow.normalBias=.022;moon.shadow.bias=-.0002;world.scene.add(moon,moon.target);world.accentLights.push(moon);
  }
 }else if(world.zone==='hall'){
  world.label('7F   입원 병동',1.8,.4,-2.81,2.68,.2,Math.PI/2,'#263e38','#c2c1a6');
  world.label('병실 701—704\n간호사실 · 비상계단',1.65,.6,2.81,2.2,-.2,-Math.PI/2,'#b2ad96','#34443d');
  for(const z of [-8.6,3.2]){world.box(.055,.35,.2,-2.79,1.48,z,m.dark,{round:.02});world.box(.035,.17,.14,-2.75,1.5,z,m.red,{round:.015});}
 }
}
