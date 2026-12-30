import { scenes } from './story.js';
import { zones, constrain } from './navigation.mjs';
import { safeView } from './firstperson-model.mjs?v=stairphone6';

export const SAVE_KEY = 'samyeolli-save';
export const MANUAL_KEY = 'samyeolli-manual-v3';
export const freshState = () => ({ version: 3, scene: 'wake', mind: 72, items: [], flags: {}, visited: [], events: [], journal: [], checkpoint: 'room', started: true, elapsed: 0, savedAt: null, walk: null, view: null });
export const journalEntries = {
  bed: { title: '매트리스 아래의 안내도', category: '병원 안내도', text: '엘리베이터는 위로만 간다. 살아 있다면 계단으로 내려가.\n7층 → 6층 → 5층 → 4층', item: '병원 안내도' },
  drawer: { title: '이름 대신 차량 번호', category: '환자 팔찌', text: '사망 시각 04:44. 이름 칸에는 내 차량 번호가 적혀 있다. 사고 사진 뒤에서 7층 출입카드를 발견했다.', item: '7층 출입카드' },
  photo: { title: '액자 뒤의 네 자리', category: '개원 기념사진', text: '사진은 1994년 개원식의 기록이다. 얼굴 하나가 긁혀 있다. 액자 뒤에 눌러 쓴 숫자: 0417', clue: '0417' },
  trash: { title: '내 목소리로 온 전화', category: '통화 기록', text: '“시체는 살아 있었어.”\n꺼진 전화 아래에서 보안실 출입증을 발견했다. 간호사실 출입에 쓸 수 있다.', item: '보안실 출입증' },
  key: { title: '생존 · 판정 보류', category: '환자 기록', text: '환자명: 미상\n상태: 생존\n판정: 보류\n\n“네 개의 문을 지나면 돌려보낸다.”', item: '비상계단 열쇠' },
  stairs: { title: '계단에서 지킬 세 가지', category: '생존 규칙', text: '1. 이름을 불러도 대답하지 말 것.\n2. 내려가는 동안 뒤돌아보지 말 것.\n3. 4층에서 네 번의 노크가 끝날 때까지 눈을 감을 것.' },
  trunk: { title: '비어 있는 시체 자루', category: '사고의 기억', text: '“살인자는 아니지만, 버리려고는 했지.”\n나는 죽이지 않았다. 하지만 그 사람을 버리러 가고 있었다.' }
};

export function restoreState(raw) {
  try {
    const saved = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!saved || typeof saved !== 'object' || !Object.hasOwn(scenes, saved.scene)) return null;
    const allowedItems = new Set(Object.values(scenes).map(s => s.item).filter(Boolean));
    const flags = {};
    for (const key of ['code', 'watched', 'answered', 'trunk', 'unlocked']) flags[key] = saved.flags?.[key] === true;
    const state = { ...freshState(), scene: saved.scene, mind: Number.isFinite(saved.mind) ? Math.max(0, Math.min(100, saved.mind)) : 72,
      items: Array.isArray(saved.items) ? [...new Set(saved.items.filter(i => allowedItems.has(i)))] : [], flags,
      visited: Array.isArray(saved.visited) ? saved.visited.filter(i => Object.hasOwn(scenes, i)) : [],
      events: Array.isArray(saved.events) ? saved.events.filter(i => typeof i === 'string' && i.length < 45) : [],
      journal: Array.isArray(saved.journal) ? [...new Set(saved.journal.filter(i => Object.hasOwn(journalEntries, i)))] : [],
      elapsed: Number.isFinite(saved.elapsed) ? Math.max(0, saved.elapsed) : 0,
      checkpoint: ['room', 'hall', 'floor4'].includes(saved.checkpoint) ? saved.checkpoint : 'room',
      savedAt: typeof saved.savedAt === 'string' && !Number.isNaN(Date.parse(saved.savedAt)) ? saved.savedAt : null };
    // Migrate the original local save without replaying fear penalties or losing clues.
    if (saved.version !== 3) {
      state.visited.push(saved.scene);
      for (const [id, entry] of Object.entries(journalEntries)) if ((entry.item && state.items.includes(entry.item)) || (id === 'photo' && flags.code)) state.journal.push(id);
      if (state.items.includes('비상계단 열쇠')) { state.flags.unlocked = true; if (!state.items.includes('보안실 출입증')) state.items.push('보안실 출입증'); }
    }
    if(saved.walk && Object.hasOwn(zones,saved.walk.zone) && Number.isFinite(saved.walk.x) && Number.isFinite(saved.walk.y)){
      state.walk={zone:saved.walk.zone,...constrain(saved.walk,zones[saved.walk.zone].floor)};
    }
    state.view=safeView(saved.view);
    return state;
  } catch { return null; }
}

export function guardScene(state, target) {
  if (!Object.hasOwn(scenes, target)) return { ok: false, message: '갈 수 없는 장소입니다.' };
  if (target === 'nurse' && !state.items.includes('보안실 출입증')) return { ok: false, message: '간호사실 인식기에 접근이 거부됐다. 복도에서 출입증을 찾아야 한다.' };
  if (target === 'key' && !state.flags.unlocked) return { ok: false, message: '보관함의 네 자리 번호를 입력해야 한다.' };
  if (target === 'stairs' && !state.items.includes('비상계단 열쇠')) return { ok: false, message: '비상계단 열쇠가 필요하다.' };
  return { ok: true };
}

export function enterScene(state, target) {
  const guard = guardScene(state, target);
  if (!guard.ok) return guard;
  const s = scenes[target], first = !state.visited.includes(target);
  state.scene = target;
  if (first) {
    state.visited.push(target);
    if (s.mind) state.mind = Math.max(0, Math.min(100, state.mind + s.mind));
    if (s.item && !state.items.includes(s.item)) state.items.push(s.item);
    if (s.flag) state.flags[s.flag] = true;
    if (journalEntries[target] && !state.journal.includes(target)) state.journal.push(target);
  }
  if (['room', 'hall', 'floor4'].includes(target)) state.checkpoint = target;
  return { ok: true, first, item: first ? s.item : null, evidence: first ? journalEntries[target] : null };
}

export function unlock(state, code) {
  if (state.scene !== 'nurse') return false;
  if (String(code) !== '0417') return false;
  state.flags.unlocked = true;
  return true;
}

export function retryCheckpoint(state) {
  const target = state.scene === 'gameover2' ? 'floor4' : state.checkpoint;
  state.mind = Math.max(42, state.mind);
  state.scene = target;
  state.visited = state.visited.filter(i => !['gameover', 'gameover2'].includes(i));
  return target;
}

export function serialize(state, now = new Date()) {
  state.savedAt = now.toISOString();
  return JSON.stringify(state);
}
