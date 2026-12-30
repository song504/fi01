import {PhoneInspection} from './phone-inspection.js?v=stairphone6';
import { FirstPerson as Exploration } from './first-person.js?v=stairphone6';
import { Presence } from './presence.js?v=mouse4';
import { scenes } from './story.js';
import { SAVE_KEY, MANUAL_KEY, freshState, restoreState, enterScene, guardScene, journalEntries, unlock, retryCheckpoint, serialize } from './core.mjs?v=stairphone6';
import { Soundscape } from './audio.js';
import { createTrial, advanceTrial, releaseTrial } from './trial.mjs';
const $ = id => document.getElementById(id);
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const svg = id => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
const room='assets/hospital-room.webp',hall='assets/hospital-corridor.webp',stairs='assets/hospital-stairwell.webp',nurse='assets/nurse-station.webp',ghost='assets/corridor-apparition.webp',crash='assets/crash-memory.webp';
const imageReady=new Map();
for(const src of [room,hall,stairs,nurse,crash,'assets/apparition-closeup.webp','assets/photo-evidence-sheet.webp','assets/patient-walk-sheet.webp','assets/ward-presence.png']){const img=new Image();img.src=src;imageReady.set(src,img.decode().catch(()=>{}))}
let storageFailed=false;
function read(key){try{return localStorage.getItem(key)}catch{return null}}
function write(key,value){try{localStorage.setItem(key,value);return true}catch{if(!storageFailed){storageFailed=true;toast('저장 공간에 접근할 수 없어 이 기기에 진행을 저장하지 못했습니다.')}return false}}
const defaults={sound:read('samyeolli-audio')!=='off',master:.72,music:.70,effects:.78,brightness:1.18,motion:!window.matchMedia('(prefers-reduced-motion: reduce)').matches,textSpeed:'normal',tapHold:false,sensitivity:2.2,quality:'high'};
const settings={...defaults};
try{const s=JSON.parse(read('samyeolli-settings-v3'));if(s){for(const k of ['sound','motion','tapHold'])if(typeof s[k]==='boolean')settings[k]=s[k];for(const k of ['master','music','effects'])if(Number.isFinite(s[k]))settings[k]=Math.max(0,Math.min(1,s[k]));if(['high','performance'].includes(s.quality))settings.quality=s.quality;if(Number.isFinite(s.sensitivity))settings.sensitivity=Math.max(.6,Math.min(5,s.sensitivity));if(Number.isFinite(s.brightness))settings.brightness=Math.max(.9,Math.min(1.7,s.brightness));if(['slow','normal','instant'].includes(s.textSpeed))settings.textSpeed=s.textSpeed}}catch{}
let inputMethod='pointer';
document.addEventListener('pointerdown',()=>{inputMethod='pointer'},{capture:true,passive:true});
document.addEventListener('keydown',()=>{inputMethod='keyboard'},{capture:true});
let state=freshState(),playing=false,busy=false,activeChoices=[],pages=[],pageIndex=0,typing=false,typeTimer=null,toastTimer,captionTimer,sceneRevision=0,camera=.5,cameraY=.5,worldWidth=0,worldHeight=0,drag=null,lastDrag=0,cinemaRun=null,knock=null,knockTimer=null,soundStatus='blocked';
const sound=new Soundscape(settings,status=>{soundStatus=status;$('audioStatusDot').className=`audio-dot ${status}`;$('audioBtn').setAttribute('aria-label',status==='playing'?'소리 끄기':status==='muted'?'소리 켜기':'소리 다시 켜기');$('audioBtn').title={playing:'BGM 재생 중 · 누르면 음소거',muted:'음소거 · 누르면 재생',loading:'배경음 불러오는 중',blocked:'눌러서 소리 재생'}[status];$('menuSoundBtn').textContent={playing:'소리 재생 중 · 끄기',muted:'소리 켜고 확인하기',loading:'소리 불러오는 중',blocked:'소리 켜고 확인하기'}[status]});
function saveSettings(){write('samyeolli-settings-v3',JSON.stringify(settings));write('samyeolli-audio',settings.sound?'on':'off');applySettings()}
function applySettings(){document.documentElement.style.setProperty('--brightness',settings.brightness);document.body.classList.toggle('reduced-motion',!settings.motion);sound.apply();explorer.sensitivity=settings.sensitivity;explorer.quality=settings.quality;explorer.applyQuality()}
function toast(message){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').classList.add('visible');toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3200)}
function caption(message,duration=2400){clearTimeout(captionTimer);$('soundCaption').textContent=message;$('soundCaption').classList.add('visible');captionTimer=setTimeout(()=>$('soundCaption').classList.remove('visible'),duration)}
function save(manual=false){if(!playing||cinemaRun&&manual)return false;const raw=serialize(state);const autoOK=write(SAVE_KEY,raw);if(manual){const ok=write(MANUAL_KEY,raw);if(ok)toast('현재 진행을 수동 저장했습니다.');return ok}return autoOK}
function refreshMenu(){const saved=restoreState(read(SAVE_KEY));$('continueBtn').hidden=!saved;$('newBtn').classList.toggle('primary',!saved);$('continueBtn').classList.toggle('primary',!!saved);if(saved){$('saveSummary').textContent=`${scenes[saved.scene].loc} · 단서 ${saved.journal.length}개`;}}
function toggleSound(){if(settings.sound&&soundStatus==='playing'){settings.sound=false;sound.apply();sound.pause()}else{settings.sound=true;if(settings.master===0)settings.master=.72;sound.start()}saveSettings()}
function recoverSound(){if(settings.sound&&!document.hidden&&(!sound.active||soundStatus==='blocked'))sound.start()}

let presence=null;
const explorer=new Exploration({getState:()=>state,enabled:()=>playing&&!busy&&!presence?.hiding&&!$('modal').open&&$('cinematic').hidden&&$('knockGame').hidden&&!document.hidden,interact:investigate,footstep:()=>sound.play('step'),onUnlock:()=>{if(playing&&!busy&&!$('modal').open&&$('cinematic').hidden)pauseMenu()}});
presence=new Presence({explorer,getState:()=>state,paused:()=>!playing||busy||$('modal').open||!$('cinematic').hidden||document.hidden,sound,caption,toast,
 onCaught:()=>{caption('[ 바로 뒤에서 숨소리가 멎었다 ]');go('gameover')},
 onComplete:()=>{if(!state.events.includes('patrolComplete'))state.events.push('patrolComplete');state.mind=Math.min(100,state.mind+4);save();$('objective').textContent='이제 비상계단으로 내려가라';$('story').textContent='철문이 닫혔다. 다시는 저 발소리를 듣고 싶지 않다.';caption('[ 발소리가 사라졌다 · 이제 이동해도 된다 ]',5000);toast('위기를 넘겼다. 비상계단 열쇠를 사용하자.');explorer.resumeLook();}
});
function syncPresence(){
 if(explorer.zone==='hall'&&!explorer.ending&&state.items.includes('비상계단 열쇠')&&!state.events.includes('patrolComplete'))presence.start();
 else if(presence.run)presence.stop();
 $('flashlightBtn').hidden=explorer.ending;
}
function currentObjective(){
 if(explorer.zone==='room')return state.items.includes('7층 출입카드')?'출입카드로 병실 문을 열어라':'침대 옆 서랍에서 나갈 방법을 찾아라';
 if(explorer.zone==='hall')return presence.run?'운반 카트 뒤로 숨고 손전등을 꺼라':state.items.includes('비상계단 열쇠')?'비상계단으로 내려가라':!state.items.includes('보안실 출입증')?'의료폐기물 통에서 전화가 울린다':!state.flags.code?'개원 기념사진의 뒷면을 조사하라':'간호사실에서 열쇠를 찾아라';
 return scenes[state.scene].obj;
}
function sceneChoices(id){
 if(id==='prologueEnd')return [['여정의 기록','@ending'],['메인 메뉴','@menu']];
 if(id==='gameover'||id==='gameover2')return [['안전 지점에서 재도전','@retry'],['메인 메뉴','@menu']];
 return [];
}
const reactions={wake:'발이 차가운 바닥에 닿는다. 오른쪽 서랍이 조금 열려 있다.',room:'카드 인식기에 붉은 불이 들어와 있다.',drawer:'내 이름 대신 차량 번호. 사진 뒤에 출입카드가 붙어 있었다.',bed:'“살아 있다면 계단으로 내려가.”',hall:'쓰레기통 안에서 휴대전화가 울린다.',photo:'0417. 유리 너머에 누군가 있었다.',trash:'“시체는 살아 있었어.” 방금, 내 목소리였다.',nurse:'열쇠는 오른쪽 보관함 안에 있다.',key:'생존 · 판정 보류. 아직 나는 죽지 않았다.',monitor:'704호 화면 속에서, 내가 고개를 돌렸다.',stairs:'이름을 불러도 대답하지 마. 뒤돌아보지 마.',voice:'바로 귓가에서 대답이 돌아왔다. “그랬어.”',floor5:'5층 계단참. 여기에 내 차가 있다.',trunk:'나는 죽이지 않았다. 하지만 버리려고 했다.',floor4:'눈을 감고, 네 번째 노크를 기다려.',prologueEnd:'당신은 아직 살아 있다.',gameover:'시계는 다시 04:44를 가리킨다.',gameover2:'네 번째 노크를 기다렸어야 했다.'};
function drawScene(){
 const s=scenes[state.scene];sceneRevision++;
 $('floorBadge').innerHTML=`${esc(s.floor)}<span>F</span>`;$('location').textContent=s.loc.replace(/^\d층 /,'');
 $('objective').textContent=state.scene==='hall'?(state.items.includes('비상계단 열쇠')?'비상계단으로 내려가라':!state.items.includes('보안실 출입증')?'복도에서 간호사실 출입증을 찾아라':'액자 뒤 번호로 열쇠 보관함을 열어라'):s.obj;
 $('sceneTag').textContent=s.tag;$('areaName').textContent=s.eye;
 $('mindText').textContent=state.mind>65?'유지됨':state.mind>35?'흔들림':'붕괴 직전';$('mindBar').style.width=state.mind+'%';document.querySelector('.mind').classList.toggle('low',state.mind<=35);$('journalCount').textContent=state.journal.length;
 $('story').textContent=reactions[state.scene]||s.title;$('sceneTitle').textContent='';$('eyebrow').textContent='';$('pageCount').textContent='';$('nextTextBtn').hidden=true;
 pages=[];typing=false;clearInterval(typeTimer);activeChoices=sceneChoices(state.scene);showChoices();
 explorer.mount(state.scene);sound.setScene(state.scene);syncPresence();$('objective').textContent=currentObjective();
 document.querySelectorAll('[data-floor]').forEach(el=>el.classList.toggle('active',el.dataset.floor===s.floor));
}
function finishTyping(){}function nextText(){}
function showChoices(){
 $('choices').replaceChildren();activeChoices.forEach(([label,target])=>{const b=document.createElement('button');b.className='choice';b.innerHTML=`<span>${esc(label)}</span>${svg('arrow')}`;b.onclick=()=>act(target);$('choices').append(b)});
}
function updateCamera(){explorer.layout()}
function wait(ms,run=null){return new Promise(resolve=>{let elapsed=0,last=performance.now();const timer=setInterval(()=>{const now=performance.now(),delta=Math.min(100,now-last);last=now;if(run?.skip){clearInterval(timer);resolve(false);return}if(!document.hidden&&!$('modal').open)elapsed+=delta;if(elapsed>=ms){clearInterval(timer);resolve(true)}},25)})}
function flash(){if(!settings.motion)return;$('lightSweep').classList.remove('event-flash');void $('lightSweep').offsetWidth;$('lightSweep').classList.add('event-flash')}
async function go(target,{instant=false}={}){
 if(busy)return false;if(presence.run&&!['gameover'].includes(target)){caption('지금 움직이면 들킨다. 카트 뒤에 숨어 발소리를 기다려.');return false}const checked=guardScene(state,target);if(!checked.ok){sound.play('tap');toast(checked.message);return false}
 busy=true;const previous=state.scene;
 try{
  if(!instant){$('transition').classList.add('active');await wait(settings.motion?170:0)}
  const result=enterScene(state,target);if(!result.ok)return false;
  drawScene();save();$('transition').classList.remove('active');
  if(target!==previous){sound.play(['drawer','bed','photo','trash'].includes(target)?'paper':target==='key'?'key':'door')}
  if(target==='room'&&!state.events.includes('controls')){state.events.push('controls');toast('WASD 이동 · 마우스로 둘러보기 · E 조사 · F 손전등 · ESC 일시정지')}
  if(!state.events.includes(target)&&cinemas[target]){await playCinema(target);state.events.push(target);save()}
  if(result.evidence){toast(`단서 기록 · ${result.evidence.category}`);sound.play('key')}
  if(target==='hall'&&result.first){flash();caption('[ 복도 끝에서 카트 바퀴 소리 ]')}
  if(target==='stairs'){caption('[ 뒤에서 누군가 이름을 부른다 ]',3800)}
  return true;
 }finally{busy=false;$('transition').classList.remove('active');explorer.resumeLook()}
}
async function act(target){
 if(busy||!playing||$('modal').open||!$('knockGame').hidden)return;recoverSound();sound.play('tap');
 if(target==='@stairs')return go(state.items.includes('비상계단 열쇠')?'stairs':'stairsLocked');
 if(target==='@keypad'){if(state.scene==='monitor'){state.scene='nurse';drawScene();save()}openKeypad();return}
 if(target==='@notebook'){openModal('당직 수첩',`<h2>오늘의 당직</h2><div class="evidence"><span class="category">마지막 기록 · 04:44</span><p>오늘 입원한 환자는 모두 이름이 없다.\n단 한 명, 차량 번호로 들어온 사람이 있다.\n\n“열쇠 보관함 번호는 개원 사진 뒤에.”</p></div>`);sound.play('paper');return}
 if(target==='@knocks'){startKnocks();return}
 if(target==='@retry'){state.walk=null;explorer.reset();retryCheckpoint(state);drawScene();save();flash();explorer.resumeLook();return}
 if(target==='@menu'){mainMenu();return}
 if(target==='@ending'){openEnding();return}
 return go(target);
}

let phoneInspector=null;
function disposePhone(){phoneInspector?.dispose();phoneInspector=null;}
$('modal').addEventListener('close',disposePhone);
function inspection(label,html){openModal(label,html);$('modal').classList.add('inspect-modal')}
async function investigate(id){
 if(busy||!playing||$('modal').open)return;recoverSound();sound.play('tap');
 if(id==='cart'){presence.hide();return}
 if(presence.run){caption('지금은 조사할 수 없다. 카트 뒤로 숨어야 한다.');return}
 if(id==='exitRoom'){if(!state.items.includes('7층 출입카드')){caption('삑— 출입카드가 필요하다.');sound.play('door');return}return go('hall')}
 if(id==='room'||id==='hall'||id==='nurse'||id==='floor5'||id==='floor4')return go(id);
 if(id==='stairs')return go('stairs');
 if(id==='keypad'){state.scene='nurse';openKeypad();return}
 if(id==='photo'){inspectPhoto();return}
 if(id==='drawer'){inspectDrawer();return}
 if(id==='bed'){inspectBed();return}
 if(id==='trash'){inspectTrash();return}
 if(id==='notebook'){openModal('당직 수첩','<h2>열쇠를 찾는 사람에게</h2><div class="evidence"><p>“보관함 번호는 개원 사진 뒤에.”</p><p>오늘 들어온 환자 한 명.<br>이름 칸에 차량 번호가 적혀 있었다.</p></div>');return}
 if(id==='rules'){showRules();return}
 if(id==='memory'){await go('memory');await go('room',{instant:true});return}
 if(id==='knocks'){
  inspection('4층 · 제1수문','<div class="door-inspection"><span>04</span><h2>눈을 감아.</h2><p>네 번째 노크가 끝날 때까지.</p></div><div class="inspect-actions"><button id="closeEyesBtn" class="full-button">눈 감고 기다리기</button><button id="forceDoorBtn" class="text-button">손잡이를 먼저 돌린다</button></div>');
  $('closeEyesBtn').onclick=()=>{closeModal();startKnocks()};$('forceDoorBtn').onclick=()=>{closeModal();go('gameover2')};return;
 }
 if(id==='trunk'){
  inspection('5층 · 트렁크','<div class="object-crop trunk-crop"><div class="trunk-handle"></div></div><p class="inspect-instruction">안에서 세 번 두드리는 소리가 난다.</p><button id="openTrunkBtn" class="full-button">트렁크 손잡이를 당긴다</button>');sound.play('knock');$('openTrunkBtn').onclick=()=>{closeModal();go('trunk')};return;
 }
 if(id==='voice'){
  openModal('뒤에서 들린 목소리','<h2>내 이름을 부른다.</h2><p>계단의 규칙을 떠올려야 한다.</p><button id="ignoreVoice" class="full-button">대답하지 않는다</button><button id="answerVoice" class="text-button">“살아 있었습니까?”</button>');$('ignoreVoice').onclick=closeModal;$('answerVoice').onclick=()=>{closeModal();go('voice')};return;
 }
 if(id==='monitor')return go('monitor');
}
function inspectPhoto(){
 const found=state.flags.code;let back=false,revealed=found,handled=false;
 inspection('증거 조사 · 개원 기념사진',`<div class="inspection-meta"><span>1994 · 개원식</span><span id="photoSide">앞면</span></div><div id="evidencePhoto" class="evidence-photo" role="img" aria-label="의사와 간호사 단체사진. 한 사람의 얼굴이 긁혀 있다."><div id="photoTape" class="photo-tape" hidden><span>오래된 종이</span></div></div><p class="inspect-instruction" id="photoInstruction">한 사람의 얼굴만 지워져 있다. 뒤쪽도 살펴보자.</p><div class="inspect-actions"><button id="flipPhotoBtn" class="full-button">액자 뒤집기 ↻</button><button id="peelPhotoBtn" class="full-button" hidden>붙은 종이 떼어내기</button></div>`);
 $('modal').addEventListener('close',()=>{if(revealed&&!state.events.includes('photo'))go('photo')},{once:true});
 const flip=()=>{back=!back;sound.play('paper');$('evidencePhoto').classList.toggle('back',back);$('photoSide').textContent=back?'뒷면':'앞면';$('evidencePhoto').setAttribute('aria-label',back?(revealed?'액자 뒤에 적힌 0417':'종이가 붙어 있는 액자 뒷면'):'얼굴 하나가 긁힌 개원 기념사진');$('photoTape').hidden=!back||revealed;$('peelPhotoBtn').hidden=!back||revealed;$('photoInstruction').textContent=back?(revealed?'0417 · 열쇠 보관함 번호가 수첩에 기록됐다.':'숫자 위에 종이가 붙어 있다. 위로 밀어서 떼어내자.'):'한 사람의 얼굴만 지워져 있다. 뒤쪽도 살펴보자.';};
 $('flipPhotoBtn').onclick=flip;
 const peel=()=>{if(!back||revealed)return;revealed=true;sound.play('paper');$('photoTape').classList.add('peeled');$('peelPhotoBtn').hidden=true;$('photoInstruction').textContent='0417. 사진 뒤에 누군가 숫자를 남겼다.';$('evidencePhoto').setAttribute('aria-label','액자 뒷면. 손으로 쓴 숫자 0417.');
  $('flipPhotoBtn').textContent='사진을 돌려놓는다';$('flipPhotoBtn').onclick=()=>{if(handled)return;handled=true;closeModal()};

  // Discovery is persisted before a scare, including if the player closes the inspection.
  const previous=state.scene;const result=enterScene(state,'photo');state.scene=previous;save();$('journalCount').textContent=state.journal.length;if(result.evidence)toast('단서 기록 · 개원 기념사진');
 };
 $('peelPhotoBtn').onclick=peel;
 const tape=$('photoTape');let origin=null;
 tape.onpointerdown=e=>{origin=e.clientY;tape.setPointerCapture(e.pointerId);e.preventDefault()};
 tape.onpointermove=e=>{if(origin===null)return;const travel=Math.max(0,origin-e.clientY);tape.style.transform=`translateY(${-Math.min(95,travel)}px) rotate(${-travel/15}deg)`;if(travel>65){origin=null;peel()}};
 tape.onpointerup=tape.onpointercancel=()=>{origin=null;if(!revealed)tape.style.transform=''};
}
function inspectDrawer(){
 if(state.items.includes('7층 출입카드')){openJournal('drawer');return}
 inspection('병실 · 침대 옆 서랍','<div class="object-crop drawer-crop" id="drawerCloseup"><div class="drawer-interior"><button id="takeCardBtn" class="evidence-card" hidden><small>HOSPITAL · 7F</small><strong>출입카드</strong><span>환자명: 미상<br>04:44</span></button></div><button id="pullDrawerBtn" class="drawer-face" aria-label="서랍 손잡이 당기기"><span></span><small>손잡이를 당기세요 ↓</small></button></div><p class="inspect-instruction" id="drawerInstruction">손잡이를 아래로 밀거나 눌러 서랍을 열자.</p>');
 const open=()=>{sound.play('door');$('drawerCloseup').classList.add('opened');$('pullDrawerBtn').disabled=true;$('takeCardBtn').hidden=false;$('drawerInstruction').textContent='사진 뒤에 카드가 붙어 있다. 카드를 집자.'};
 const handle=$('pullDrawerBtn');let y=null;handle.onclick=open;handle.onpointerdown=e=>{y=e.clientY;handle.setPointerCapture(e.pointerId)};handle.onpointermove=e=>{if(y!==null&&e.clientY-y>45){y=null;open()}};handle.onpointerup=handle.onpointercancel=()=>y=null;
 $('takeCardBtn').onclick=()=>{closeModal();go('drawer')};
}
function inspectBed(){
 if(state.journal.includes('bed')){openJournal('bed');return}
 inspection('병실 · 커튼 뒤','<div id="bedEvidence" class="bed-evidence"><div class="map-sheet"><small>EMERGENCY EXIT</small><strong>7F ↓ 6F ↓ 5F ↓ 4F</strong><p>살아 있다면<br>계단으로 내려가.</p><button id="takeMapBtn" class="full-button" hidden>안내도 챙기기</button></div><button id="curtainBtn" class="curtain" aria-label="커튼 젖히기"><span>커튼 젖히기 →</span></button></div><p class="inspect-instruction">옆 침대에는 누군가 누워 있었던 자국이 있다.</p>');
 $('curtainBtn').onclick=()=>{sound.play('paper');$('bedEvidence').classList.add('opened');$('takeMapBtn').hidden=false};$('takeMapBtn').onclick=()=>{closeModal();go('bed')};
}
function inspectTrash(){
 if(state.items.includes('보안실 출입증')){inspectPhone(true);return}
 inspection('복도 · 의료폐기물 통','<div id="trashEvidence" class="trash-evidence"><button id="binLid" class="bin-lid">뚜껑 열기 ↑</button><div class="bin-interior"><button id="phoneBtn" class="phone-pickup" hidden>진동하는 휴대전화 집기</button></div></div><p id="phoneCaption" class="inspect-instruction">뚜껑 안쪽에서 진동음이 들린다.</p>');
 $('binLid').onclick=()=>{$('binLid').style.pointerEvents='none';$('trashEvidence').classList.add('opened');$('phoneBtn').hidden=false;sound.play('phone');$('phoneCaption').textContent='깨진 액정에 불이 들어온다.'};
 $('phoneBtn').onclick=()=>inspectPhone(false);
}
function inspectPhone(collected=false){
 inspection('증거 조사 · 휴대전화',`<div class="inspection-meta"><span>발신자 · 나</span><span>04:44</span></div><div id="phoneStage" class="phone-stage"></div><div class="phone-view-tools"><button id="phoneFrontBtn">앞면</button><button id="phoneBackBtn">뒷면</button><button id="phoneZoomInBtn" aria-label="휴대전화 확대">확대</button><button id="phoneZoomOutBtn" aria-label="휴대전화 축소">축소</button></div><p class="phone-controls">마우스로 끌어 회전 · 휠로 확대</p><p id="phoneCaption" class="inspect-instruction">옆면의 버튼이 망가져 있다. 발신자가… 나다.</p><button id="answerPhoneBtn" class="full-button">전화 받기</button><button id="takePassBtn" class="full-button" hidden>${collected?'통화 기록 보기':'휴대전화 아래의 출입증 챙기기'}</button>`);
 phoneInspector=new PhoneInspection($('phoneStage'),explorer.resources.models.phone,{software:explorer.software,environment:explorer.environmentTarget?.texture});
 $('phoneFrontBtn').onclick=()=>phoneInspector.face();$('phoneBackBtn').onclick=()=>phoneInspector.face(true);$('phoneZoomInBtn').onclick=()=>phoneInspector.zoom(-.035);$('phoneZoomOutBtn').onclick=()=>phoneInspector.zoom(.035);
 $('answerPhoneBtn').onclick=()=>{sound.play('static');phoneInspector.answer();$('answerPhoneBtn').hidden=true;$('takePassBtn').hidden=false;$('phoneCaption').textContent='“시체는 살아 있었어.” 꺼진 화면 아래에 출입증이 있다.'};
 $('takePassBtn').onclick=()=>{if(collected){openJournal('trash');return}closeModal();go('trash')};
}
function openKeyDrawer(){
 inspection('간호사실 · 잠금 해제','<div class="key-evidence"><span class="key-tag">7F — 4F</span><button id="takeKeyBtn" class="physical-key" aria-label="비상계단 열쇠 집기"><i></i><b></b></button><p>생존 · 판정 보류</p></div><p class="inspect-instruction">보관함이 열렸다. 열쇠를 집자.</p>');$('takeKeyBtn').onclick=()=>{closeModal();go('key')};
}
function showRules(){openModal('철문 안쪽 · 생존 규칙','<h2>살아 있다면, 기억해.</h2><ol class="rules-list"><li>이름을 불러도 <strong>대답하지 마.</strong></li><li>내려가는 동안 <strong>뒤돌아보지 마.</strong></li><li>4층에서 <strong>네 번의 노크</strong>가 끝날 때까지 눈을 감아.</li></ol>')}

const cinemas={
 wake:[{img:room,label:'환자 번호 미상',meta:'04:44:00',text:'삐—',fx:'heart',duration:1400,black:true},{img:room,label:'7층 · 704호',meta:'눈을 떠.',text:'이곳에는\n살아 있는 사람이 없어야 한다.',fx:'door',duration:3600}],
 memory:[{img:crash,label:'사고 직전',meta:'03:57 AM',text:'그 사람을 죽인 건\n내가 아니었다.',duration:3400},{img:crash,label:'기억의 파편',meta:'TRUNK',text:'하지만 나는\n그를 버리러 가고 있었다.',fx:'knock',duration:3800},{img:crash,label:'충돌',meta:'',text:'맞은편의 불빛.',fx:'glass',duration:800,impact:true},{img:room,label:'의식 회복',meta:'04:44 AM',text:'다시, 병실.',black:true,duration:1700}],
 photo:[{img:hall,label:'',meta:'',text:'',fx:'glass',duration:360,impact:true},{img:'assets/apparition-closeup.webp',label:'',meta:'',text:'',fx:'scream',duration:850,scare:true},{img:hall,label:'7층 · 중앙 복도',meta:'',text:'…아무도 없다.',duration:1000}],
 monitor:[{img:nurse,label:'CCTV · CAMERA 07-04',meta:'REC 04:44:00',text:'704호. 아직 내가 누워 있다.',duration:1300},{img:room,label:'신호 지연',meta:'REC 04:44:00',text:'고개를 돌린다.',fx:'glass',duration:500},{img:'assets/apparition-closeup.webp',label:'신호 없음',meta:'NO SIGNAL',text:'',fx:'scream',duration:800,scare:true},{img:nurse,label:'',meta:'',text:'모든 화면이 꺼졌다.',black:true,duration:1800}],
 voice:[{img:stairs,label:'규칙 위반',meta:'06F',text:'“그랬어.”',fx:'scare',duration:2700,black:true},{img:stairs,label:'도망쳐.',meta:'06F · 06F · 06F',text:'목소리가\n바로 귓가에서 대답한다.',fx:'heart',duration:2700}],
 trunk:[{img:stairs,label:'5층 계단참',meta:'트렁크',text:'텅 비어 있다.',fx:'door',duration:2200},{img:crash,label:'기억의 잔향',meta:'살인자는 아니지만',text:'“버리려고는 했지.”',fx:'scare',duration:2800},{img:stairs,label:'',meta:'[ 젖은 발자국이 다가온다 ]',text:'한 걸음.\n또 한 걸음.',fx:'knock',duration:1800,black:true}],
 prologueEnd:[{img:stairs,label:'생존 판정자 확인',meta:'제1수문',text:'네 개의 수문을 지나면\n현세로 돌려보냅니다.',fx:'door',duration:4000,black:true},{img:stairs,label:'프롤로그 완료',meta:'04F',text:'문이 열렸다.\n당신은 아직 살아 있다.',duration:4000}],
 gameover:[{img:'assets/apparition-closeup.webp',label:'발각',meta:'04:44 AM',text:'',fx:'scream',duration:900,scare:true},{img:room,label:'환자 이송',meta:'들켰다.',text:'불빛이 내 위치를\n알리고 있었다.',fx:'heart',duration:2000,black:true},{img:room,label:'환자 이송',meta:'시간 정지',text:'다시 처음의 천장이다.',black:true,duration:2000}],
 gameover2:[{img:stairs,label:'배드 엔딩 02',meta:'규칙 위반',text:'손잡이 너머의 무언가도\n당신의 손을 잡았다.',fx:'scream',duration:1700,black:true},{img:stairs,label:'',meta:'네 번째 노크를 기다렸어야 했다.',text:'문은 열리지 않았다.',black:true,duration:2200}]
};
async function playCinema(id){
 const sequence=cinemas[id];if(!sequence)return;
 explorer.stop();const run={skip:false};cinemaRun=run;$('cinematic').hidden=false;$('playScreen').inert=true;$('skipCinemaBtn').focus();sound.setDuck(.16);
 try{await Promise.race([sound.decoded,wait(1500,run)]);for(let i=0;i<sequence.length;i++){
  if(run.skip)break;const frame=sequence[i];await imageReady.get(frame.img);if(run.skip)break;$('cinematic').classList.toggle('blackout',!!frame.black);$('cinematic').classList.toggle('scare',!!frame.scare);$('cinematic').classList.remove('impact-light');
  $('cinemaImage').src=frame.img;$('cinemaImage').alt=frame.label||'병원에 남은 기억';$('cinemaLabel').textContent=frame.fx==='glass'?'[ 유리 파손 ]':frame.fx==='scream'?'[ 비명 ]':frame.label;$('cinemaMeta').textContent=frame.meta;$('cinemaText').textContent=frame.text;$('cinemaProgress').style.width=((i+1)/sequence.length*100)+'%';
  if(frame.fx){sound.play(frame.fx);if(frame.fx==='glass')caption('[ 유리가 깨진다 ]');if(frame.fx==='scream')caption('[ 바로 앞에서 찢어지는 비명 ]');}if(frame.impact&&settings.motion){void $('cinematic').offsetWidth;$('cinematic').classList.add('impact-light')}
  await wait(frame.duration,run);
 }}finally{if(run.skip)sound.stopEffects();$('cinematic').hidden=true;$('cinematic').classList.remove('blackout','scare','impact-light');$('playScreen').inert=false;sound.setDuck(1);cinemaRun=null;$('viewport').focus({preventScroll:true})}
}

function openModal(label,html){disposePhone();explorer.stop();$('modal').classList.remove('inspect-modal');$('modalLabel').textContent=label;$('modalBody').innerHTML=html;if(!$('modal').open)$('modal').showModal();sound.setDuck(.35)}
function closeModal(){if($('modal').open){$('modal').close();explorer.resumeLook()}}
$('closeModalBtn').onclick=closeModal;$('modal').addEventListener('close',()=>{sound.setDuck(1);if(!explorer.lookActive)explorer.resumeLook()});
$('modal').addEventListener('click',e=>{if(e.target===$('modal')){const r=$('modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal()}});
function openJournal(selected=state.journal.at(-1)){
 const ids=state.journal;const entry=journalEntries[selected];
 let content=`<h2>단서 수첩</h2><p class="subtext">발견한 흔적 ${ids.length} / ${Object.keys(journalEntries).length}</p>`;
 if(ids.length){content+=`<div class="journal-tabs">${ids.map((id,i)=>`<button data-journal="${id}" class="${id===selected?'selected':''}">${String(i+1).padStart(2,'0')} ${esc(journalEntries[id].category)}</button>`).join('')}</div><article class="evidence"><span class="category">${esc(entry.category)}</span><h3>${esc(entry.title)}</h3><p>${esc(entry.text)}</p>${selected==='photo'?'<div class="journal-photo" role="img" aria-label="발견한 개원 기념사진"></div>':''}${entry.clue?`<strong class="clue">${entry.clue}</strong>`:''}</article>`}else content+='<div class="evidence"><p>아직 기록된 단서가 없다.\n병실 서랍과 옆 침대부터 살펴보자.</p></div>';
 content+=`<p class="subtext">소지품</p><div class="inventory-chips">${state.items.length?state.items.map(i=>`<span>${esc(i)}</span>`).join(''):'<span>비어 있음</span>'}</div>`;
 openModal('발견한 증거',content);$('modalBody').querySelectorAll('[data-journal]').forEach(b=>b.onclick=()=>{sound.play('paper');openJournal(b.dataset.journal)});
}
function openKeypad(){
 if(state.scene!=='nurse')return;
 if(state.flags.unlocked){if(state.items.includes('비상계단 열쇠'))openJournal('key');else openKeyDrawer();return}
 openModal('간호사실 · 열쇠 보관함',`<h2>네 자리 번호</h2><p>사진 뒤에 남겨진 숫자를 떠올려 보자.</p><label class="sr-only" for="keypadInput">보관함 비밀번호 네 자리</label><input id="keypadInput" class="keypad-readout" type="text" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" placeholder="— — — —" aria-describedby="keypadError"><div class="keypad">${['1','2','3','4','5','6','7','8','9','지우기','0','확인'].map(k=>`<button data-key="${k}" class="${k.length>1?'small-key':''}">${k}</button>`).join('')}</div><p id="keypadError" class="error-message" role="status"></p><button class="text-button" id="keypadClueBtn">수첩에서 단서 확인</button>`);
 const input=$('keypadInput');input.addEventListener('input',()=>input.value=input.value.replace(/\D/g,'').slice(0,4));
 const submit=()=>{if(input.value.length!==4){$('keypadError').textContent='네 자리 숫자를 입력하세요.';return}if(unlock(state,input.value)){sound.play('key');openKeyDrawer()}else{sound.play('tap');$('keypadError').textContent='삑— 번호가 맞지 않는다.';input.value='';input.focus()}};
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit()}};
 $('modalBody').querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>{sound.play('tap');if(b.dataset.key==='확인')submit();else if(b.dataset.key==='지우기')input.value=input.value.slice(0,-1);else input.value=(input.value+b.dataset.key).slice(0,4)});
 $('keypadClueBtn').onclick=()=>{$('keypadError').textContent=state.flags.code?'수첩 · 액자 뒤의 숫자는 0417이다.':'아직 숫자를 찾지 못했다. 복도의 개원 사진을 조사하자.'};
}
function openSettings(){
 openModal('환경 설정',`<h2>당신에게 맞는 어둠</h2><div class="setting-row"><label for="settingSound">소리 사용</label><input id="settingSound" type="checkbox" ${settings.sound?'checked':''}></div>${[['master','전체 음량'],['music','배경음'],['effects','효과음']].map(([id,label])=>`<div class="setting-row"><label for="setting-${id}">${label}</label><output id="output-${id}">${Math.round(settings[id]*100)}%</output><input id="setting-${id}" data-volume="${id}" type="range" min="0" max="100" value="${Math.round(settings[id]*100)}"></div>`).join('')}<button id="testSoundBtn" class="full-button">배경음 확인 ${svg('sound')}</button><div class="audio-test-buttons"><button id="testGlassBtn" class="full-button">유리 깨짐 듣기</button><button id="testScreamBtn" class="full-button">비명 듣기</button></div><p id="soundTestStatus" class="subtext" role="status">재생 버튼을 누른 뒤 기기의 미디어 음량도 확인하세요.</p><div class="setting-row"><label for="settingQuality">그래픽 품질</label><select id="settingQuality" ${explorer.software?'disabled':''}><option value="high" ${settings.quality==='high'?'selected':''}>높음 · 그림자·조명 번짐</option><option value="performance" ${settings.quality==='performance'?'selected':''}>성능 · 후처리·그림자 줄이기</option></select></div><p class="subtext">${explorer.software?'간소화 모드: 이 브라우저에서는 3D 가속을 사용할 수 없어 일부 재질·그림자가 생략됩니다.':'3D 가속 사용 중 · 높음: 2K 손전등 그림자·조명 번짐·가장자리 보정. 느리면 성능 모드를 선택하세요.'}</p><div class="setting-row"><label for="settingBrightness">화면 밝기</label><output id="brightnessValue">${Math.round(settings.brightness*100)}%</output><input id="settingBrightness" type="range" min="90" max="170" value="${Math.round(settings.brightness*100)}"></div><div class="setting-row"><label for="settingSensitivity">마우스 감도</label><output id="sensitivityValue">${settings.sensitivity.toFixed(1)}</output><input id="settingSensitivity" type="range" min="6" max="50" value="${Math.round(settings.sensitivity*10)}"></div><div class="setting-row"><label for="settingMotion">화면 흔들림·깜빡임</label><input id="settingMotion" type="checkbox" ${settings.motion?'checked':''}></div><div class="setting-row"><label for="settingTap">길게 누르기를 한 번 누르기로</label><input id="settingTap" type="checkbox" ${settings.tapHold?'checked':''}></div><p class="subtext">중요한 소리는 자막으로도 표시됩니다.<br>저장은 현재 기기의 이 브라우저에 보관됩니다.</p><p class="credits">효과음: <a href="https://opengameart.org/content/glass-break" target="_blank" rel="noopener">Glass Break · Till Behrend</a> / <a href="https://commons.wikimedia.org/wiki/File:Wilhelm_Scream.ogg" target="_blank" rel="noopener">Wilhelm Scream · CC0</a></p>`);
 for(const [id,fx] of [['testGlassBtn','glass'],['testScreamBtn','scream']])$(id).onclick=async()=>{
  const btn=$(id),status=$('soundTestStatus');settings.sound=true;if(settings.master===0)settings.master=.72;if(settings.effects===0)settings.effects=.78;saveSettings();$('settingSound').checked=true;
  for(const key of ['master','effects']){$('setting-'+key).value=Math.round(settings[key]*100);$('output-'+key).textContent=Math.round(settings[key]*100)+'%'}
  btn.disabled=true;status.textContent='효과음을 준비하고 있습니다.';const ok=await sound.audition(fx);if(btn.isConnected){btn.disabled=false;status.textContent=ok?(fx==='glass'?'유리 파손 음원이 재생됐습니다.':'비명 음원이 재생됐습니다.'):'효과음을 불러오지 못했습니다. 다시 눌러 주세요.'}
 };

 $('settingSound').onchange=e=>{settings.sound=e.target.checked;if(settings.sound)sound.start();else sound.pause();saveSettings()};
 $('modalBody').querySelectorAll('[data-volume]').forEach(el=>el.oninput=()=>{settings[el.dataset.volume]=Number(el.value)/100;$('output-'+el.dataset.volume).textContent=el.value+'%';saveSettings()});
 $('settingQuality').onchange=e=>{settings.quality=e.target.value;saveSettings()};
 $('settingBrightness').oninput=e=>{settings.brightness=Number(e.target.value)/100;$('brightnessValue').textContent=e.target.value+'%';saveSettings()};

 $('settingSensitivity').oninput=e=>{settings.sensitivity=Number(e.target.value)/10;$('sensitivityValue').textContent=settings.sensitivity.toFixed(1);saveSettings()};
 $('settingMotion').onchange=e=>{settings.motion=e.target.checked;saveSettings()};$('settingTap').onchange=e=>{settings.tapHold=e.target.checked;saveSettings()};
 $('testSoundBtn').onclick=()=>{settings.sound=true;if(settings.master===0)settings.master=.72;sound.start();saveSettings();$('settingSound').checked=true;$('setting-master').value=Math.round(settings.master*100);$('output-master').textContent=Math.round(settings.master*100)+'%';const done=()=>{sound.play('test');const el=$('soundTestStatus');if(el)el.textContent=soundStatus==='playing'?'배경음이 재생 중입니다. 효과음 확인음도 두 번 울립니다.':'재생을 요청했습니다. 소리가 없으면 기기의 미디어 음량을 확인하세요.'};if(sound.ctx)sound.ctx.resume().then(done).catch(done);else done()};
}
function pauseMenu(){if(!playing||busy)return;if(!$('knockGame').hidden)stopKnocks();openModal('일시정지',`<h2>잠시, 숨을 고른다.</h2><p>${esc(scenes[state.scene].loc)} · 단서 ${state.journal.length}개</p><button id="resumeBtn" class="full-button">게임 계속하기 ${svg('arrow')}</button><button id="pauseSaveBtn" class="full-button">현재 진행 저장 ${svg('save')}</button><button id="loadManualBtn" class="full-button" ${restoreState(read(MANUAL_KEY))?'':'disabled'}>수동 저장 불러오기</button><button id="pauseSettingsBtn" class="full-button">환경 설정</button><button id="pauseGuideBtn" class="full-button">플레이 방법</button><button id="returnMenuBtn" class="full-button">메인 메뉴로</button><p class="subtext">장소를 이동할 때 자동으로 저장됩니다.</p>`);$('resumeBtn').onclick=closeModal;$('pauseSaveBtn').onclick=()=>{$('pauseSaveBtn').textContent=save(true)?'저장 완료':'저장 실패 · 브라우저 저장 공간을 확인하세요.'};$('loadManualBtn').onclick=()=>{const saved=restoreState(read(MANUAL_KEY));if(saved){closeModal();presence.stop();state=saved;explorer.reset();drawScene();save();explorer.resumeLook();toast('수동 저장한 지점으로 돌아왔습니다.')}};$('pauseSettingsBtn').onclick=openSettings;$('pauseGuideBtn').onclick=()=>showGuide(false);$('returnMenuBtn').onclick=()=>{closeModal();mainMenu()}}
function openEnding(){const minutes=Math.max(1,Math.ceil(state.elapsed/60));openModal('프롤로그 완료',`<h2>당신은 아직 살아 있다.</h2><p>살인자는 아니었다.\n하지만 아무 잘못도 없었던 건 아니다.</p><div class="ending-stats"><div><strong>04F</strong><span>도달한 층</span></div><div><strong>${state.journal.length} / 7</strong><span>발견한 단서</span></div><div><strong>${minutes}분</strong><span>이번 플레이</span></div></div><p>프롤로그가 끝났습니다.\n4층부터 1층까지의 수문은 다음 장의 이야기입니다.</p><button id="endJournalBtn" class="full-button">발견한 단서 다시 읽기 ${svg('book')}</button><button id="endMenuBtn" class="full-button">메인 메뉴로 ${svg('arrow')}</button>`);$('endJournalBtn').onclick=()=>openJournal();$('endMenuBtn').onclick=()=>{closeModal();mainMenu()}}
function confirmNew(){const old=restoreState(read(SAVE_KEY));if(!old){showGuide(true);return}openModal('새 게임',`<h2>다시 눈을 뜨겠습니까?</h2><p>자동 저장된 진행이 새 게임으로 바뀝니다.\n수동 저장은 그대로 보관됩니다.</p><button id="confirmNewBtn" class="full-button warn">새 게임 시작</button><button id="cancelNewBtn" class="full-button">돌아가기</button>`);$('confirmNewBtn').onclick=()=>showGuide(true);$('cancelNewBtn').onclick=closeModal}
function showGuide(start=false){
 openModal('살아 돌아오기 위한 안내',`<div class="onboarding"><p class="overline">사멸리 · 영안병동</p><h2>당신의 눈으로,<br>병동을 살펴보세요.</h2><div class="control-guide"><div><strong>내 눈으로 병원 탐색</strong><span><kbd>WASD</kbd> 이동 · 마우스를 움직여 시점 회전<br><kbd>E</kbd> 조사 · <kbd>ESC</kbd> 일시정지·커서 해제</span></div><div><strong>물건 안에 남은 흔적</strong><span>서랍을 당기고, 액자를 뒤집으세요.<br>발견한 단서는 수첩에 기록됩니다.</span></div><div><strong>발소리가 다가오면</strong><span><kbd>F</kbd> 또는 손전등 버튼으로 불을 끄세요.<br>운반 카트 뒤에 몸을 숨길 수 있습니다.</span></div><div><strong>진행은 자동 저장</strong><span>일시정지 메뉴에서 저장·이어하기.<br>위험 구간 중 불러오면 그 구간부터 재도전합니다.</span></div></div><div class="sound-check-row"><button id="guideSoundBtn">소리 확인</button><p id="guideSoundStatus">이어폰을 권장합니다.<br>발소리와 효과음은 자막으로도 표시됩니다.</p></div><button id="guideStartBtn" class="full-button">${start?'병실에서 눈뜨기':'확인'}</button><p class="chapter-note">현재 플레이 구간: 7층 병실부터 4층 수문 앞까지</p></div>`);
 $('guideSoundBtn').onclick=()=>{settings.sound=true;if(settings.master===0)settings.master=.72;sound.start();saveSettings();Promise.resolve(sound.ctx?.resume()).then(()=>{sound.play('test');if($('guideSoundStatus'))$('guideSoundStatus').textContent=soundStatus==='playing'?'BGM 재생 중 · 확인음이 두 번 울립니다.':'화면의 소리 버튼과 기기 음량을 확인해 주세요.'})};
 $('guideStartBtn').onclick=()=>{closeModal();if(start)beginNew()};
}
let startingGame=false;
async function prepareWorld(){if(startingGame)return false;startingGame=true;const ready=await explorer.ensureReady();startingGame=false;return ready;}
function enterPlay(){playing=true;$('mainMenu').hidden=true;$('playScreen').hidden=false;sound.start();window.scrollTo({top:0,behavior:'instant'})}
async function beginNew(){if(!await prepareWorld())return;presence.stop();presence.light=true;presence.paintLight();sound.start();state=freshState();explorer.reset();enterPlay();explorer.resumeLook();await go('wake',{instant:true});await go('room',{instant:true})}
async function continueGame(){const saved=restoreState(read(SAVE_KEY));if(!saved){toast('불러올 수 있는 저장이 없습니다.');refreshMenu();return}if(!await prepareWorld())return;presence.stop();state=saved;explorer.reset();enterPlay();drawScene();$('viewport').focus({preventScroll:true});explorer.resumeLook()}
function mainMenu(){explorer.stop();save();presence.stop();playing=false;clearInterval(typeTimer);stopKnocks();$('playScreen').hidden=true;$('mainMenu').hidden=false;refreshMenu();sound.setScene('menu');$('continueBtn').hidden?$('newBtn').focus():$('continueBtn').focus();window.scrollTo({top:0,behavior:'instant'})}

function startKnocks(){
 if(state.scene!=='floor4'||busy)return;explorer.stop();stopKnocks();
 knock=createTrial(settings.tapHold);
 $('knockGame').hidden=false;$('playScreen').inert=true;$('knockGame').classList.remove('eyes-closed');$('holdProgress').style.width='0%';$('knockMarks').querySelectorAll('i').forEach(el=>el.classList.remove('heard'));$('knockMarks').setAttribute('aria-label','노크 0회');$('knockTitle').textContent='눈을 감아.';$('knockCaption').textContent='아직 문을 열지 마.';$('knockCopy').innerHTML=knock.tap?'네 번의 노크가 끝날 때까지 기다리세요.<br>버튼을 다시 누르면 눈이 떠집니다.':'네 번의 노크가 끝날 때까지.<br>손을 떼면, 눈이 떠진다.';$('holdBtn').querySelector('span').textContent=knock.tap?'눈 감고 기다리기':'누르고 눈 감기';$('holdBtn').focus();sound.setDuck(.35);
}
function beginHold(){
 if(!knock||knock.running)return;recoverSound();knock.holding=true;knock.running=true;let last=performance.now();$('knockGame').classList.add('eyes-closed');$('holdBtn').classList.add('active');$('knockTitle').textContent='보지 마.';$('knockCaption').textContent='[ 문 너머에서 숨을 들이쉰다 ]';sound.play('heart');
 knockTimer=setInterval(()=>{if(!knock)return;const now=performance.now(),dt=now-last;last=now;if(document.hidden||$('modal').open)return;
  const step=advanceTrial(knock,dt);$('holdProgress').style.width=Math.min(100,knock.elapsed/6100*100)+'%';
  for(const index of step.knocks){sound.play('knock',index%2 ? -.45 : .45);$('knockMarks').children[index-1].classList.add('heard');$('knockMarks').setAttribute('aria-label',`노크 ${index}회`);$('knockCaption').textContent=['','[ 첫 번째 노크 ]','[ 두 번째 노크 ]','[ 세 번째 노크 · 아직 손을 떼지 마 ]','[ 네 번째 노크 · 이제 눈을 떠도 된다 ]'][index]}
  if(step.complete){stopKnocks();go('prologueEnd')}
 },25);
}
function releaseHold(cancelled=false){const result=releaseTrial(knock,cancelled);if(result==='idle')return;if(result==='reset'){stopKnocks();startKnocks();return}stopKnocks();go(result==='success'?'prologueEnd':'gameover2')}
function stopKnocks(){clearInterval(knockTimer);knockTimer=null;knock=null;$('knockGame').hidden=true;$('knockGame').classList.remove('eyes-closed');$('holdBtn').classList.remove('active');$('playScreen').inert=false;sound.setDuck(1)}
$('holdBtn').onpointerdown=e=>{if(!knock||knock.tap)return;e.preventDefault();$('holdBtn').setPointerCapture?.(e.pointerId);beginHold()};$('holdBtn').onpointerup=e=>{if(knock&&!knock.tap){e.preventDefault();releaseHold()}};$('holdBtn').onpointercancel=()=>releaseHold(true);$('holdBtn').oncontextmenu=e=>e.preventDefault();
$('holdBtn').onclick=()=>{if(knock?.tap){if(knock.running)releaseHold();else beginHold()}};
$('holdBtn').onkeydown=e=>{if(knock&&!knock.tap&&[' ','Enter'].includes(e.key)){e.preventDefault();if(!e.repeat)beginHold()}};$('holdBtn').onkeyup=e=>{if(knock&&!knock.tap&&[' ','Enter'].includes(e.key)){e.preventDefault();releaseHold()}};
$('tapModeBtn').onclick=()=>{settings.tapHold=true;saveSettings();stopKnocks();startKnocks()};$('knockPauseBtn').onclick=pauseMenu;

$('sceneImage').onerror=()=>toast('장면을 불러오지 못했습니다. 새로고침해 주세요.');
$('hintBtn').onclick=()=>{if(busy)return;sound.play('tap');$('areaNav').hidden=!$('areaNav').hidden;$('sceneFrame').classList.toggle('show-hints',!$('areaNav').hidden);caption('사물을 누르면 그곳까지 걸어갑니다.',2500)};
$('newBtn').onclick=()=>{sound.start();confirmNew()};$('continueBtn').onclick=()=>{sound.start();continueGame()};$('menuSoundBtn').onclick=toggleSound;$('audioBtn').onclick=toggleSound;$('menuSettingsBtn').onclick=openSettings;$('menuGuideBtn').onclick=()=>showGuide(false);$('pauseBtn').onclick=pauseMenu;$('brandBtn').onclick=pauseMenu;$('journalBtn').onclick=()=>{if(!busy){sound.play('paper');openJournal()}};$('saveBtn').onclick=()=>save(true);$('nextTextBtn').onclick=nextText;$('story').onclick=nextText;
$('skipCinemaBtn').onclick=()=>{if(cinemaRun){cinemaRun.skip=true;sound.stopEffects()}};
$('fullscreenBtn').hidden=!document.fullscreenEnabled;$('fullscreenBtn').onclick=()=>{const task=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();task?.catch(()=>toast('이 브라우저에서는 전체 화면을 사용할 수 없습니다.'))};
document.addEventListener('keydown',e=>{
 if($('modal').open)return;
 if(!$('cinematic').hidden){if(e.key==='Escape'){e.preventDefault();cinemaRun.skip=true}if(e.key==='Tab'){e.preventDefault();$('skipCinemaBtn').focus()}return}
 if(!$('knockGame').hidden){if(e.key==='Escape'){e.preventDefault();pauseMenu()}if(e.key==='Tab'){const btns=[$('knockPauseBtn'),$('holdBtn'),$('tapModeBtn')];const i=btns.indexOf(document.activeElement);e.preventDefault();btns[(i+(e.shiftKey?2:1))%3].focus()}return}
 if(!playing){if(e.key==='Enter'&&document.activeElement===document.body){e.preventDefault();restoreState(read(SAVE_KEY))?continueGame():confirmNew()}return}
 if(e.key==='Escape'){e.preventDefault();pauseMenu();return}
 if(busy)return;
 if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
 if(e.key.toLowerCase()==='f'&&!e.repeat){e.preventDefault();presence.toggleLight();return}
 if(e.key.toLowerCase()==='e'&&presence.hiding&&!e.repeat&&!e.defaultPrevented){e.preventDefault();presence.leaveCover();return}
 if(e.key.toLowerCase()==='j'){e.preventDefault();openJournal();return}
 if(e.key.toLowerCase()==='m'){toggleSound();return}
 if(e.key===' '&&document.activeElement?.tagName!=='BUTTON'){e.preventDefault();nextText();return}
 if(/^[1-9]$/.test(e.key)&&!typing&&pageIndex===pages.length-1){const choice=activeChoices[Number(e.key)-1];if(choice){e.preventDefault();act(choice[1])}}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden){save();sound.pause();if(knock)pauseMenu()}else if(settings.sound&&playing)toast('돌아왔습니다. 화면을 누르면 소리가 다시 이어집니다.')});
document.addEventListener('pointerdown',e=>{if(playing&&!e.target.closest?.('#audioBtn,#menuSoundBtn,#testSoundBtn,#settingSound'))recoverSound()},{passive:true});
window.addEventListener('pagehide',()=>{save();sound.pause()});
setInterval(()=>{if(playing&&!document.hidden&&!$('modal').open){state.elapsed++;if(state.elapsed%30===0)save()}},1000);
applySettings();refreshMenu();
// Existing agent-facing game controls remain available, with modal and menu guards.
if(document.modelContext?.registerTool){
 const register=t=>{try{Promise.resolve(document.modelContext.registerTool(t)).catch(()=>{})}catch{}};
 register({name:'read_game_state',title:'게임 상태 확인',description:'현재 위치, 목표, 소지품과 선택지를 확인합니다.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,untrustedContentHint:false},execute:()=>({scene:state.scene,playing,busy,mind:state.mind,items:[...state.items],journal:[...state.journal],objective:scenes[state.scene].obj,choices:activeChoices.map(([label],index)=>({index:index+1,label}))})});
 register({name:'choose_story_option',title:'선택지 고르기',description:'열린 게임의 현재 장면에서 선택지 번호를 고릅니다.',inputSchema:{type:'object',properties:{index:{type:'integer',minimum:1,maximum:9}},required:['index'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:false},execute:async({index})=>{if(!playing||busy||$('modal').open||!$('knockGame').hidden)throw new Error('게임이 선택을 기다리는 상태가 아닙니다.');if(!Number.isInteger(index)||!activeChoices[index-1])throw new Error('존재하지 않는 선택지입니다.');await act(activeChoices[index-1][1]);return{scene:state.scene,title:scenes[state.scene].title,mind:state.mind}}});
}
