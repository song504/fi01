// Points are percentages of the scene artwork. Y is corrected for its 16:9 aspect.
export const distance=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)*941/1672);
export function inside(p,polygon){
 let hit=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const [x,y]=polygon[i],[u,v]=polygon[j];
  if((y>p.y)!==(v>p.y)&&p.x<(u-x)*(p.y-y)/(v-y)+x)hit=!hit;
 }
 return hit;
}
export function constrain(p,polygon){
 if(inside(p,polygon))return {x:p.x,y:p.y};
 let best=null,least=Infinity;
 for(let i=0;i<polygon.length;i++){
  const a=polygon[i],b=polygon[(i+1)%polygon.length],dx=b[0]-a[0],dy=(b[1]-a[1])*.563;
  const t=Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.y-a[1])*.563*dy)/(dx*dx+dy*dy)));
  const q={x:a[0]+(b[0]-a[0])*t,y:a[1]+(b[1]-a[1])*t},d=distance(p,q);
  if(d<least){best=q;least=d}
 }
 return best;
}
function clear(a,b,polygon){
 for(let i=1;i<30;i++){const q={x:a.x+(b.x-a.x)*i/30,y:a.y+(b.y-a.y)*i/30};if(distance(q,constrain(q,polygon))>.12)return false}
 return true;
}
export function route(start,goal,polygon){
 const a=constrain(start,polygon),b=constrain(goal,polygon);
 if(clear(a,b,polygon))return [b];
 const nodes=[a,b,...polygon.map(([x,y])=>({x,y}))],cost=nodes.map(()=>Infinity),previous=[],todo=new Set(nodes.map((_,i)=>i));cost[0]=0;
 while(todo.size){let at=[...todo].reduce((a,b)=>cost[a]<cost[b]?a:b);todo.delete(at);if(at===1||cost[at]===Infinity)break;
  for(const next of todo){if(!clear(nodes[at],nodes[next],polygon))continue;const c=cost[at]+distance(nodes[at],nodes[next]);if(c<cost[next]){cost[next]=c;previous[next]=at}}
 }
 if(!Number.isFinite(cost[1]))return [];
 const path=[];for(let i=1;i!==0;i=previous[i])path.unshift(nodes[i]);return path;
}
export const zones={
 room:{image:'hospital-room',spawn:[60,86],floor:[[44,95],[81,95],[79,77],[69,62],[64,54],[55,54],[48,69]],spots:[
  {id:'drawer',label:'침대 옆 서랍',at:[89,73],walk:[76,85],kind:'search'},
  {id:'bed',label:'커튼 뒤 침대',at:[43,51],walk:[50,72],kind:'search'},
  {id:'exitRoom',label:'병실 문',at:[58,42],walk:[59,58],kind:'door'},
  {id:'memory',label:'내가 누웠던 침대',at:[28,66],walk:[48,87],kind:'memory'}]},
 hall:{image:'hospital-corridor',spawn:[58,91],floor:[[16,97],[91,97],[79,77],[69,57],[60,57],[46,68]],spots:[
  {id:'cart',label:'운반 카트 뒤 숨기',at:[37,60],walk:[44,77],kind:'hide'},
   {id:'photo',label:'개원 기념사진',at:[13,25],walk:[30,91],kind:'search'},
  {id:'trash',label:'폐기물 통',at:[91,75],walk:[83,92],kind:'search'},
  {id:'nurse',label:'간호사실',at:[50,42],walk:[48,72],kind:'door'},
  {id:'stairs',label:'비상계단',at:[65,45],walk:[64,61],kind:'door'},
  {id:'room',label:'704호로',at:[30,51],walk:[42,81],kind:'door'}]},
 nurse:{image:'nurse-station',spawn:[55,72],floor:[[13,97],[94,97],[87,74],[62,68],[55,59],[47,69],[24,74]],spots:[
  {id:'monitor',label:'CCTV 모니터',at:[18,33],walk:[27,82],kind:'search'},
  {id:'keypad',label:'열쇠 보관함',at:[87,35],walk:[80,80],kind:'search'},
  {id:'notebook',label:'당직 수첩',at:[49,85],walk:[51,92],kind:'search'},
  {id:'hall',label:'복도로',at:[54,46],walk:[55,65],kind:'door'}]},
 stairs:{image:'hospital-stairwell',spawn:[55,91],floor:[[35,97],[86,97],[80,67],[69,61],[55,67],[36,81]],spots:[
  {id:'rules',label:'벽에 긁힌 규칙',at:[83,38],walk:[77,78],kind:'search'},
  {id:'floor5',label:'5층으로 내려가기',at:[44,63],walk:[42,84],kind:'door'},
  {id:'voice',label:'뒤에서 부르는 소리',at:[69,47],walk:[66,69],kind:'memory'}]},
 floor5:{image:'hospital-stairwell',spawn:[55,91],floor:[[28,97],[86,97],[79,64],[66,59],[48,67],[29,77]],spots:[
  {id:'trunk',label:'내 차의 트렁크',at:[26,30],walk:[35,82],kind:'search'},
  {id:'floor4',label:'4층으로 내려가기',at:[75,50],walk:[73,69],kind:'door'}]},
 floor4:{image:'hospital-stairwell',spawn:[54,91],floor:[[35,97],[86,97],[80,67],[69,61],[55,67],[36,81]],spots:[
  {id:'knocks',label:'제1수문',at:[76,51],walk:[74,71],kind:'door'}]}
};
export function zoneFor(scene){
 if(['wake','wake2','memory','room','bed','drawer','doorLocked'].includes(scene))return 'room';
 if(['hall','hallBad','photo','trash','stairsLocked','gameover'].includes(scene))return 'hall';
 if(['nurse','key','monitor'].includes(scene))return 'nurse';
 if(['stairs','voice'].includes(scene))return 'stairs';
 if(['floor5','trunk'].includes(scene))return 'floor5';
 return 'floor4';
}
