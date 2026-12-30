// Metres, with the camera looking toward negative Z at yaw zero.
export const rooms = {
 room:{width:8,depth:12,spawn:[0,4],yaw:0,obstacles:[[-3.45,-1.45,1.65,4.65],[-3.45,-1.45,-3.9,-.9],[1.65,3.45,.7,3.7],[2,3.4,-2.5,-1.1],[3.64,3.96,-3.05,-.95],[3.64,3.96,1.45,3.55]],spots:[
  {id:'drawer',label:'침대 옆 서랍',at:[2.65,.9,-1.8],walk:[1.15,-1.4]},
  {id:'bed',label:'커튼 뒤 침대',at:[-2.55,1.3,-2.2],walk:[-.9,-2.3]},
  {id:'exitRoom',label:'병실 문',at:[0,1.4,-5.8],walk:[0,-4.45],kind:'door'},
  {id:'memory',label:'내가 누웠던 침대',at:[-2.4,.9,3.2],walk:[-.9,3.4]}
 ]},
 hall:{width:6,depth:22,spawn:[.3,8.3],yaw:0,obstacles:[[-2.85,-1.45,-.1,1.15],[1.7,2.8,4.4,5.6],[1.5,2.85,-7.65,-6.75]],spots:[
  {id:'photo',label:'개원 기념사진',at:[-2.87,1.8,4.4],walk:[-1.45,4.4]},
  {id:'trash',label:'폐기물 통',at:[2.25,.8,5],walk:[.7,5]},
  {id:'cart',label:'운반 카트 뒤 숨기',at:[-2.1,.8,.5],walk:[-2.15,1.75],kind:'hide'},
  {id:'nurse',label:'간호사실',at:[-2.86,1.4,-2],walk:[-1.4,-2],kind:'door'},
  {id:'stairs',label:'비상계단',at:[0,1.45,-10.8],walk:[0,-9.3],kind:'door'},
  {id:'room',label:'704호로',at:[-2.86,1.4,8],walk:[-1.4,8],kind:'door'}
 ]},
 nurse:{width:8,depth:8,spawn:[0,2.6],yaw:0,obstacles:[[-3.4,-1.6,-3.5,-2],[1.7,3.3,-3.5,-2],[-.95,.95,-.7,.5]],spots:[
  {id:'monitor',label:'CCTV 모니터',at:[-2.5,1.5,-2.5],walk:[-1.7,-.7]},
  {id:'keypad',label:'열쇠 보관함',at:[2.5,1.45,-2.5],walk:[1.6,-.7]},
  {id:'notebook',label:'당직 수첩',at:[0,1.05,0],walk:[0,1.4]},
  {id:'hall',label:'복도로',at:[0,1.4,3.85],walk:[0,2.6],kind:'door'}
 ]},
 stairs:{width:6.4,depth:9,spawn:[-1.8,3.2],yaw:0,pitch:-.16,elevation:'switchback',obstacles:[[-.5,.5,-2.3,4.5]],spots:[
  {id:'rules',label:'계단의 규칙',at:[-3.05,1.7,2.7],walk:[-1.8,2.2]},
  {id:'floor5',label:'5층 방화문',at:[1.75,-2,4.3],walk:[1.75,2.9],kind:'door'},
  {id:'voice',label:'뒤의 목소리',at:[-1.7,1.7,4.3],walk:[-1.7,3.15]}
 ]},
 floor5:{width:9,depth:12,spawn:[1,4.8],yaw:0,obstacles:[[-3.5,-.7,-3.5,1.6]],spots:[
  {id:'trunk',label:'차량 트렁크',at:[-2.1,1.1,1.7],walk:[-2.1,3.1]},
  {id:'floor4',label:'4층으로 내려가기',at:[2,1.4,-5.8],walk:[2,-4.3],kind:'door'}
 ]},
 floor4:{width:7,depth:10,spawn:[0,3.4],yaw:0,obstacles:[],spots:[
  {id:'knocks',label:'4층 수문',at:[0,1.6,-4.8],walk:[0,-3.3],kind:'door'}
 ]}
};
// A smooth walking surface follows both flights; the visible treads are separate geometry.
export function floorHeight(config,x,z){
 if(config.elevation!=='switchback')return 0;
 const t=Math.max(0,Math.min(1,(1.5-z)/3));
 return x<0?-1.7*t:-3.4+1.7*t;
}
export function canReachSpot(config,position,spot,range=2.35){
 const distance=Math.hypot(spot.at[0]-position.x,spot.at[2]-position.z);
 if(distance>=range||Math.abs(spot.at[1]-(floorHeight(config,position.x,position.z)+1.4))>1.3)return false;
 const steps=Math.ceil(distance/.15);
 for(let i=1;i<=steps;i++){
  const t=i/steps;
  // Check the solid separation between stair flights; end targets may sit on walls.
  if(config.elevation&&config.obstacles.some(([x1,x2,z1,z2])=>{const x=position.x+(spot.at[0]-position.x)*t,z=position.z+(spot.at[2]-position.z)*t;return x>x1&&x<x2&&z>z1&&z<z2;}))return false;
 }
 return true;
}
export function canStand(config,x,z,radius=.24){
 if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>config.width/2-radius||Math.abs(z)>config.depth/2-radius)return false;
 return !config.obstacles.some(([x1,x2,z1,z2])=>x>x1-radius&&x<x2+radius&&z>z1-radius&&z<z2+radius);
}
export function moveCamera(config,position,dx,dz){
 let {x,z}=position;
 // Axis sliding prevents snagging at bed and trolley corners.
 if(canStand(config,x+dx,z))x+=dx;
 if(canStand(config,x,z+dz))z+=dz;
 return {x,z};
}
export function walkRoute(config,start,target){
 const spacing=.45, nx=Math.floor(config.width/spacing), nz=Math.floor(config.depth/spacing);
 const point=(i,j)=>({x:-config.width/2+spacing*(i+.5),z:-config.depth/2+spacing*(j+.5)});
 const nearest=p=>{let best=null,d=Infinity;for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const q=point(i,j);if(canStand(config,q.x,q.z)){const dd=Math.hypot(q.x-p.x,q.z-p.z);if(dd<d){d=dd;best=[i,j]}}}return best};
 const from=nearest(start),to=nearest(target);if(!from||!to)return [];
 const key=(i,j)=>j*nx+i, origin=key(...from),goal=key(...to),queue=[from],parents=new Map([[origin,null]]);
 for(let n=0;n<queue.length;n++){
  const [i,j]=queue[n],id=key(i,j);if(id===goal)break;
  for(const [di,dj]of[[1,0],[-1,0],[0,1],[0,-1]]){const a=i+di,b=j+dj,k=key(a,b);if(a<0||b<0||a>=nx||b>=nz||parents.has(k))continue;const p=point(a,b);if(!canStand(config,p.x,p.z))continue;parents.set(k,id);queue.push([a,b]);}
 }
 if(!parents.has(goal))return [];
 const result=[];for(let k=goal;k!==origin;k=parents.get(k))result.unshift(point(k%nx,Math.floor(k/nx)));
 if(canStand(config,target.x,target.z))result.push({...target});
 return result;
}
export function safeView(value){
 if(!value||!Object.hasOwn(rooms,value.zone))return null;const config=rooms[value.zone];
 if(!canStand(config,value.x,value.z)||!Number.isFinite(value.yaw)||!Number.isFinite(value.pitch))return null;
 return {zone:value.zone,x:value.x,z:value.z,yaw:value.yaw%(Math.PI*2),pitch:Math.max(-.9,Math.min(.9,value.pitch))};
}
