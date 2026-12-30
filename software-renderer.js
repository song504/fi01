import * as T from './vendor/three.module.js?v=stairphone6';

// Geometry-based fallback for browsers without WebGL. Its limitation is shown in the UI.
// It draws the authored GLB LODs and evaluates their skeletons; GPU shadows/normal maps
// remain exclusive to the accelerated renderer.
export class SoftwareRenderer{
 constructor(){this.domElement=document.createElement('canvas');this.ctx=this.domElement.getContext('2d',{alpha:false});this.isSoftwareRenderer=true;this.capabilities={getMaxAnisotropy:()=>1};this.patterns=new WeakMap();this.toneMappingExposure=1.18;this.ratio=.8;}
 setPixelRatio(value){this.ratio=Math.min(.8,value);}
 setSize(w,h){this.width=w;this.height=h;this.domElement.width=Math.max(1,Math.round(w*this.ratio));this.domElement.height=Math.max(1,Math.round(h*this.ratio));}
 shadedPattern(map,material,light){
  let variants=this.patterns.get(map);if(!variants){variants=new Map();this.patterns.set(map,variants);}
  if(variants.version!==map.version){variants.clear();variants.version=map.version;}
  const level=material.transparent?16:Math.max(3,Math.min(16,Math.round(light*16))),key=material.color.getHexString()+':'+level;
  if(variants.has(key))return variants.get(key);
  const img=map.image,scale=Math.min(1,512/Math.max(img.width,img.height)),surface=document.createElement('canvas');surface.width=Math.max(1,Math.round(img.width*scale));surface.height=Math.max(1,Math.round(img.height*scale));
  const c=surface.getContext('2d');c.drawImage(img,0,0,surface.width,surface.height);
  if(!material.transparent){c.globalCompositeOperation='multiply';c.fillStyle='#'+material.color.getHexString();c.fillRect(0,0,surface.width,surface.height);c.globalCompositeOperation='source-atop';c.fillStyle=`rgba(0,6,8,${1-level/16})`;c.fillRect(0,0,surface.width,surface.height);}
  const entry={pattern:this.ctx.createPattern(surface,'repeat'),width:surface.width,height:surface.height};variants.set(key,entry);return entry;
 }
 render(scene,camera){
  if(!this.width||!this.height)return;
  const ctx=this.ctx,w=this.domElement.width,h=this.domElement.height;ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.fillStyle='#0b1315';ctx.fillRect(0,0,w,h);
  scene.updateMatrixWorld(true);camera.updateMatrixWorld();
  const view=camera.matrixWorldInverse,projection=camera.projectionMatrix,faces=[],lights=[],up=new T.Vector3(0,1,0).transformDirection(view);
  let ambient=.2;
  scene.traverseVisible(o=>{if(o.isHemisphereLight)ambient+=o.intensity*.2;if(o.isPointLight||o.isSpotLight){const p=new T.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(view),target=o.isSpotLight?new T.Vector3().setFromMatrixPosition(o.target.matrixWorld).applyMatrix4(view).sub(p).normalize():null;lights.push({p,target,power:o.intensity,angle:o.angle,range:o.distance||30});}});
  const project=p=>{const v=new T.Vector3(p.x,p.y,p.z).applyMatrix4(projection);return {x:(v.x*.5+.5)*w,y:(-.5*v.y+.5)*h,u:p.u,v:p.v};};
  const pos=new T.Vector3(),normal=new T.Vector3(),edgeA=new T.Vector3(),edgeB=new T.Vector3(),center=new T.Vector3(),lightDirection=new T.Vector3();
  scene.traverseVisible(mesh=>{
   if(!mesh.isMesh||!mesh.material||mesh.material.visible===false||Array.isArray(mesh.material))return;
   const geometry=mesh.geometry,positions=geometry.attributes.position,uvs=geometry.attributes.uv,index=geometry.index,material=mesh.material;
   if(!positions)return;
   const matrix=new T.Matrix4().multiplyMatrices(view,mesh.matrixWorld);
   if(!geometry.boundingSphere)geometry.computeBoundingSphere();
   if(!mesh.isSkinnedMesh){const sphere=geometry.boundingSphere.clone().applyMatrix4(matrix);if(-sphere.center.z-sphere.radius>40||sphere.center.z-sphere.radius>-.06)return;}
   if(mesh.isSkinnedMesh)mesh.skeleton.update();
   const vertices=new Float32Array(positions.count*3);
   for(let k=0;k<positions.count;k++){if(mesh.isSkinnedMesh)mesh.getVertexPosition(k,pos);else pos.fromBufferAttribute(positions,k);pos.applyMatrix4(matrix);vertices[k*3]=pos.x;vertices[k*3+1]=pos.y;vertices[k*3+2]=pos.z;}
   const count=index?index.count:positions.count;
   for(let i=0;i<count;i+=3){
    let points=[];
    for(let j=0;j<3;j++){const k=index?index.getX(i+j):i+j;points.push({x:vertices[k*3],y:vertices[k*3+1],z:vertices[k*3+2],u:uvs?.getX(k)||0,v:uvs?.getY(k)||0});}
    if(points.every(p=>p.z>=-.08))continue;
    const a=points[0],b=points[1],c=points[2];edgeA.set(b.x-a.x,b.y-a.y,b.z-a.z);edgeB.set(c.x-a.x,c.y-a.y,c.z-a.z);normal.crossVectors(edgeA,edgeB).normalize();center.set((a.x+b.x+c.x)/3,(a.y+b.y+c.y)/3,(a.z+b.z+c.z)/3);
    const facing=normal.dot(center);if(facing>=0&&material.side!==T.DoubleSide)continue;if(facing>=0)normal.negate();
    const depth=-center.z;
    let illumination=material.isMeshBasicMaterial?1:ambient+.07*Math.max(0,normal.dot(up));
    if(!material.isMeshBasicMaterial){
     for(const light of lights){
      lightDirection.copy(light.p).sub(center);const d2=lightDirection.lengthSq(),dist=Math.sqrt(d2);if(dist>light.range||light.power<=0)continue;lightDirection.multiplyScalar(1/Math.max(.001,dist));
      let cone=1;if(light.target){const cos=-lightDirection.dot(light.target),outer=Math.cos(light.angle);cone=Math.max(0,Math.min(1,(cos-outer)/Math.max(.01,1-outer)));}
      illumination+=Math.max(0,normal.dot(lightDirection))*light.power/(d2+1.8)*.36*cone;
     }
     if(material.emissive)illumination+=material.emissive.getHex()?Math.min(.25,material.emissiveIntensity*.18):0;
     // Large coplanar surfaces need uniform fallback light, without triangle-shaped patches.
     if(mesh.userData.renderLayer===0)illumination=ambient+.14+.09*Math.max(0,normal.dot(up));
    }
    // Clip at the near plane before projection, including the UV interpolation.
    const clipped=[];
    for(let j=0;j<points.length;j++){const p=points[j],q=points[(j+1)%points.length],pi=p.z<-.08,qi=q.z<-.08;if(pi)clipped.push(p);if(pi!==qi){const t=(-.08-p.z)/(q.z-p.z);clipped.push({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:-.08,u:p.u+(q.u-p.u)*t,v:p.v+(q.v-p.v)*t});}}
    if(clipped.length<3)continue;const projected=clipped.map(project);
    if(projected.every(p=>p.x<0)||projected.every(p=>p.x>w)||projected.every(p=>p.y<0)||projected.every(p=>p.y>h))continue;
    for(let j=1;j<projected.length-1;j++){
     const p=[projected[0],projected[j],projected[j+1]],area=Math.abs((p[1].x-p[0].x)*(p[2].y-p[0].y)-(p[1].y-p[0].y)*(p[2].x-p[0].x));
     if(area<.35)continue;
     const pass=mesh.userData.softwareOverlay??(mesh.userData.renderLayer===0?(material.transparent?.5:0):1);
     faces.push({p,pass,depth:material.polygonOffset?depth-.006:depth,material,illumination:Math.min(1,illumination*this.toneMappingExposure)});
    }
   }
  });
  faces.sort((a,b)=>a.pass-b.pass||b.depth-a.depth);
  for(const face of faces){
   const [a,b,c]=face.p,m=face.material,map=m.map,img=map?.image,mapped=img&&(img.width||img.naturalWidth)&&img.complete!==false;
   ctx.save();ctx.globalAlpha=m.opacity??1;ctx.beginPath();const cx=(a.x+b.x+c.x)/3,cy=(a.y+b.y+c.y)/3;
   for(let i=0;i<3;i++){const p=face.p[i],dx=p.x-cx,dy=p.y-cy,dist=Math.hypot(dx,dy),scale=1+1.1/Math.max(1,dist),x=cx+dx*scale,y=cy+dy*scale;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.closePath();ctx.clip();
   if(!mapped){const color=m.color.clone().multiplyScalar(face.illumination).lerp(new T.Color(0x0a1212),Math.min(.5,face.depth*.012));ctx.fillStyle='#'+color.getHexString();ctx.fillRect(0,0,w,h);}
   if(mapped){
    const {pattern,width:iw,height:ih}=this.shadedPattern(map,m,face.illumination*(1-Math.min(.5,face.depth*.012)));
    if(pattern){
     const uv=face.p.map(p=>({x:(p.u*map.repeat.x+map.offset.x)*iw,y:((map.flipY?1-p.v:p.v)*map.repeat.y+map.offset.y)*ih})),[u,v,t]=uv,det=(v.x-u.x)*(t.y-u.y)-(v.y-u.y)*(t.x-u.x);
     if(Math.abs(det)>.000001){const ax=((b.x-a.x)*(t.y-u.y)-(c.x-a.x)*(v.y-u.y))/det,bx=((b.y-a.y)*(t.y-u.y)-(c.y-a.y)*(v.y-u.y))/det,cc=((c.x-a.x)*(v.x-u.x)-(b.x-a.x)*(t.x-u.x))/det,dd=((c.y-a.y)*(v.x-u.x)-(b.y-a.y)*(t.x-u.x))/det;ctx.setTransform(ax,bx,cc,dd,a.x-ax*u.x-cc*u.y,a.y-bx*u.x-dd*u.y);ctx.fillStyle=pattern;const minX=Math.min(...uv.map(p=>p.x))-2,minY=Math.min(...uv.map(p=>p.y))-2;ctx.fillRect(minX,minY,Math.max(...uv.map(p=>p.x))-minX+4,Math.max(...uv.map(p=>p.y))-minY+4);ctx.setTransform(1,0,0,1,0,0);}
    }
   }
   ctx.restore();
  }
 }
}
