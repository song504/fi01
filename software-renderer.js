import * as T from './vendor/three.module.js';

// A Canvas renderer keeps the same first-person world playable on devices
// where WebGL is disabled. It uses the same camera, geometry and collisions.
export class SoftwareRenderer {
 constructor(){this.domElement=document.createElement('canvas');this.ctx=this.domElement.getContext('2d',{alpha:false});this.capabilities={getMaxAnisotropy:()=>1};this.patterns=new WeakMap();this.toneMappingExposure=1.18;this.ratio=1;}
 setPixelRatio(value){this.ratio=Math.min(.8,value);}
 setSize(w,h){this.width=w;this.height=h;this.domElement.width=Math.round(w*this.ratio);this.domElement.height=Math.round(h*this.ratio);}
 render(scene,camera){
  if(!this.width||!this.height)return;const ctx=this.ctx,w=this.domElement.width,h=this.domElement.height;ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#071011';ctx.fillRect(0,0,w,h);
  scene.updateMatrixWorld();camera.updateMatrixWorld();const view=camera.matrixWorldInverse,projection=camera.projectionMatrix,faces=[],sprites=[];
  const lights=[];scene.traverse(o=>{if(o.isPointLight)lights.push(o);});
  const project=p=>{const v=new T.Vector3(p.x,p.y,p.z).applyMatrix4(projection);return {x:(v.x*.5+.5)*w,y:(-.5*v.y+.5)*h,u:p.u,v:p.v,z:p.z};};
  scene.traverse(mesh=>{
   if(!mesh.visible)return;
   if(mesh.isSprite){sprites.push(mesh);return;}
   if(!mesh.isMesh||!mesh.material.visible)return;
   const geometry=mesh.geometry,positions=geometry.attributes.position,uvs=geometry.attributes.uv,index=geometry.index,count=index?index.count:positions.count;
   const matrix=new T.Matrix4().multiplyMatrices(view,mesh.matrixWorld),material=mesh.material;
   for(let i=0;i<count;i+=3){
    let points=[];for(let j=0;j<3;j++){const k=index?index.getX(i+j):i+j,p=new T.Vector3().fromBufferAttribute(positions,k).applyMatrix4(matrix);points.push({x:p.x,y:p.y,z:p.z,u:uvs?.getX(k)||0,v:uvs?.getY(k)||0});}
    const out=[];for(let j=0;j<points.length;j++){const a=points[j],b=points[(j+1)%points.length],ai=a.z<-.08,bi=b.z<-.08;if(ai)out.push(a);if(ai!==bi){const t=(-.08-a.z)/(b.z-a.z);out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:-.08,u:a.u+(b.u-a.u)*t,v:a.v+(b.v-a.v)*t});}}points=out;if(points.length<3)continue;
    const depth=points.reduce((sum,p)=>sum-p.z,0)/points.length;if(depth>45)continue;
    const projected=points.map(project),a=projected[0],b=projected[1],c=projected[2];
    if((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)>=0)continue;
    if(projected.every(p=>p.x<0)||projected.every(p=>p.x>w)||projected.every(p=>p.y<0)||projected.every(p=>p.y>h))continue;
    const center=new T.Vector3();for(let j=0;j<3;j++){const k=index?index.getX(i+j):i+j;center.add(new T.Vector3().fromBufferAttribute(positions,k).applyMatrix4(mesh.matrixWorld));}center.multiplyScalar(1/3);
    let illumination=material.isMeshBasicMaterial?1:.25;
    if(!material.isMeshBasicMaterial){for(const light of lights)illumination+=Math.min(.32,light.intensity/(center.distanceToSquared(light.position)+2)*.15);if(scene.children.some(o=>o.isSpotLight&&o.intensity>0))illumination+=.18*Math.max(0,1-depth/20);}
    for(let j=1;j<projected.length-1;j++)faces.push({layer:mesh.userData.renderLayer??1,p:[projected[0],projected[j],projected[j+1]],depth:(mesh.userData.renderLayer??1)===0?depth:-new T.Vector3().setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(view).z,material,illumination:Math.min(1,illumination*this.toneMappingExposure)});
   }
  });
  for(const sprite of sprites){const p=sprite.position.clone().applyMatrix4(view);if(p.z<-.08)faces.push({layer:1,depth:-p.z,sprite,position:p});}
  faces.sort((a,b)=>a.layer-b.layer||b.depth-a.depth);
  for(const face of faces){
   if(face.sprite){const sprite=face.sprite,p=face.position,q=project({x:p.x,y:p.y,z:p.z}),img=sprite.material.map?.image;if(!img||img.complete===false)continue;const size=h/(2*Math.tan(camera.fov*Math.PI/360)*-p.z);ctx.save();ctx.globalAlpha=sprite.material.opacity;ctx.filter='brightness(0.52) saturate(0.4)';ctx.drawImage(img,q.x-sprite.scale.x*size/2,q.y-sprite.scale.y*size/2,sprite.scale.x*size,sprite.scale.y*size);ctx.restore();continue;}
   const [a,b,c]=face.p,m=face.material;ctx.save();ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.closePath();ctx.clip();ctx.fillStyle='#'+m.color.getHexString();ctx.fillRect(0,0,w,h);
   const map=m.map,img=map?.image;
   if(img&&(img.width||img.naturalWidth)&&img.complete!==false){
    let pattern=this.patterns.get(img);if(!pattern){pattern=ctx.createPattern(img,'repeat');if(pattern)this.patterns.set(img,pattern);}
    if(pattern){const iw=img.width,ih=img.height,uv=face.p.map(p=>({x:(p.u*map.repeat.x+map.offset.x)*iw,y:((1-p.v)*map.repeat.y+map.offset.y)*ih}));
     const [u,v,t]=uv,det=(v.x-u.x)*(t.y-u.y)-(v.y-u.y)*(t.x-u.x);
     if(Math.abs(det)>.00001){const ax=((b.x-a.x)*(t.y-u.y)-(c.x-a.x)*(v.y-u.y))/det,bx=((b.y-a.y)*(t.y-u.y)-(c.y-a.y)*(v.y-u.y))/det,cy=((c.x-a.x)*(v.x-u.x)-(b.x-a.x)*(t.x-u.x))/det,dy=((c.y-a.y)*(v.x-u.x)-(b.y-a.y)*(t.x-u.x))/det;ctx.setTransform(ax,bx,cy,dy,a.x-ax*u.x-cy*u.y,a.y-bx*u.x-dy*u.y);ctx.fillStyle=pattern;const minX=Math.min(...uv.map(p=>p.x))-1,minY=Math.min(...uv.map(p=>p.y))-1;ctx.fillRect(minX,minY,Math.max(...uv.map(p=>p.x))-minX+2,Math.max(...uv.map(p=>p.y))-minY+2);ctx.setTransform(1,0,0,1,0,0);}
    }
   }
   ctx.fillStyle=`rgba(0,8,9,${1-face.illumination})`;ctx.fillRect(0,0,w,h);ctx.fillStyle=`rgba(7,16,17,${Math.min(.7,face.depth*.018)})`;ctx.fillRect(0,0,w,h);ctx.restore();
  }

 }
}
