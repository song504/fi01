import { createPatrol, advancePatrol, patrolPosition } from './patrol.mjs';
const $ = id => document.getElementById(id);

export class Presence {
 constructor({ explorer, getState, paused, sound, caption, toast, onComplete, onCaught }) {
  Object.assign(this, { explorer, getState, paused, sound, caption, toast, onComplete, onCaught });
  this.run = null; this.hiding = false; this.light = true; this.lastStep = 0; this.lastHeart = 0;
  $('flashlightBtn').onclick = () => this.toggleLight();
  $('leaveCoverBtn').onclick = () => this.leaveCover();
  this.paintLight();
  let last = performance.now();
  const tick = now => { const dt = Math.min(100, now-last); last=now; this.update(dt,now); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
 }
 paintLight() {
  $('world').classList.toggle('light-off', !this.light);
  this.explorer.setLight?.(this.light);
  $('flashlightBtn').setAttribute('aria-pressed', String(this.light));
  $('flashlightBtn').setAttribute('aria-label', this.light ? '손전등 끄기' : '손전등 켜기');
  $('flashlightLabel').textContent = this.light ? '손전등 켜짐' : '손전등 꺼짐';
 }
 toggleLight() {
  this.light = !this.light; this.paintLight(); this.sound.play('tap');
  if (this.run) this.paintStatus();
 }
 start() {
  if (this.run) return;
  this.run = createPatrol(); this.lastPhase = null; this.hiding = false;
  this.explorer.stop({releaseMouse:false}); this.explorer.pos={x:49,y:74}; this.explorer.paint();this.explorer.nearby();this.explorer.persist();
  $('presenceHUD').hidden=false; $('wardPresence').hidden=false;
  $('sceneFrame').classList.add('encounter');
  this.sound.setScene('pursuit'); this.sound.play('door');
  this.caption('[ 철문이 열리고, 젖은 발소리가 다가온다 ]',4200);
  this.toast('불을 끄고 왼쪽 운반 카트 뒤로 숨으세요.');
  this.paintStatus();
 }
 stop() {
  this.run=null; this.hiding=false;
  $('presenceHUD').hidden=true; $('wardPresence').hidden=true; $('leaveCoverBtn').hidden=true;
  $('sceneFrame').classList.remove('encounter','in-cover');
  $('patient')?.classList.remove('concealed');this.explorer.setCover?.(false);this.explorer.setThreat?.(null);
  $('presenceVignette').style.opacity='0';
  this.sound.setScene(this.getState().scene);
 }
 hide() {
  if (!this.run) { this.caption('몸 하나쯤은 카트 뒤에 숨길 수 있겠다.'); return; }
  this.explorer.stop(); this.hiding=true;
  $('sceneFrame').classList.add('in-cover'); $('patient')?.classList.add('concealed');this.explorer.setCover?.(true); $('leaveCoverBtn').hidden=false;
  this.sound.play('paper');this.paintStatus();
 }
 leaveCover() {
  if (!this.hiding) return;
  this.hiding=false;$('sceneFrame').classList.remove('in-cover');$('patient')?.classList.remove('concealed');this.explorer.setCover?.(false);$('leaveCoverBtn').hidden=true;
  this.paintStatus();$('viewport').focus({preventScroll:true});this.explorer.resumeLook?.();
 }
 paintStatus() {
  if (!this.run) return;
  const safe=this.hiding&&!this.light;
  const messages={warning:'복도 끝에서 누군가 나온다',approach:'발소리가 가까워진다',search:'바로 앞에 서 있다',retreat:'발소리가 멀어진다'};
  $('presenceTitle').textContent=messages[this.run.phase];
  $('presenceInstruction').textContent=safe?'숨어 있다 · 발소리가 사라질 때까지 기다려':this.hiding?'불빛이 새어 나간다 · 손전등을 꺼라':'손전등을 끄고 운반 카트 뒤로 숨어라';
  $('presenceHUD').classList.toggle('safe',safe);
  $('detectionFill').style.width=Math.round(this.run.exposure*100)+'%';
  $('detectionMeter').setAttribute('aria-valuenow',String(Math.round(this.run.exposure*100)));
 }
 update(dt,now) {
  if (!this.run || this.paused()) return;
  const moving=this.explorer.path.length>0||this.explorer.keys.size>0||Math.hypot(this.explorer.axis.x,this.explorer.axis.y)>.1;
  advancePatrol(this.run,dt,{hidden:this.hiding,light:this.light,moving,player:this.explorer.pos});
  const p=patrolPosition(this.run.elapsed), el=$('wardPresence');
  el.style.left=p.x+'%';el.style.top=p.y+'%';el.style.height=(13+(p.y-60)*1.02)+'%';
  el.style.opacity=this.run.elapsed<2800?'0':String(Math.min(1,(this.run.elapsed-2800)/1500));
  el.classList.toggle('retreating',this.run.phase==='retreat');
  this.explorer.setThreat?.(p,Number(el.style.opacity));
  $('presenceVignette').style.opacity=String(this.run.exposure*.65);
  if (this.lastPhase!==this.run.phase) { this.lastPhase=this.run.phase;this.paintStatus(); }
  $('detectionFill').style.width=Math.round(this.run.exposure*100)+'%';
  $('detectionMeter').setAttribute('aria-valuenow',String(Math.round(this.run.exposure*100)));
  if (now-this.lastStep>1050 && this.run.elapsed>2800) {this.sound.play('pursuitStep',Math.max(-.8,Math.min(.8,(p.x-this.explorer.pos.x)/18)));this.lastStep=now;}
  if (this.run.exposure>.4 && now-this.lastHeart>1100-this.run.exposure*400) {this.sound.play('heart');this.lastHeart=now;}
  if (this.run.caught) {this.stop();this.onCaught();}
  else if (this.run.complete) {this.stop();this.onComplete();}
 }
}
