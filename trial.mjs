export const KNOCK_TIMES = [1050, 2350, 3950, 5750];
export function createTrial(tap = false) {
  return { holding: false, elapsed: 0, index: 0, running: false, tap, finished: false };
}
export function advanceTrial(trial, delta) {
  if (!trial.running || trial.finished) return { knocks: [], complete: false };
  trial.elapsed += Math.max(0, Math.min(100, delta));
  const knocks = [];
  while (trial.index < 4 && trial.elapsed >= KNOCK_TIMES[trial.index]) knocks.push(++trial.index);
  const complete = trial.elapsed >= 6100;
  if (complete) trial.finished = true;
  return { knocks, complete };
}
export function releaseTrial(trial, cancelled = false) {
  if (!trial || !trial.running) return 'idle';
  if (cancelled || trial.elapsed < 280) return 'reset';
  if (trial.index >= 4 || trial.finished) return 'success';
  return 'failure';
}
