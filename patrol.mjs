// Deterministic encounter logic. Time only advances while the game is active.
export const PATROL_DURATION = 24000;
export function createPatrol() {
  return { elapsed: 0, exposure: 0, phase: 'warning', caught: false, complete: false };
}
export function patrolPosition(elapsed) {
  const points = [[0,66,61],[6000,66,61],[13000,61,88],[17000,58,91],[24000,66,61]];
  const time = Math.max(0, Math.min(PATROL_DURATION, elapsed));
  const i = points.findIndex((p,index) => index > 0 && time <= p[0]);
  const a = points[i-1], b = points[i], t = (time-a[0])/(b[0]-a[0]);
  return { x: a[1]+(b[1]-a[1])*t, y: a[2]+(b[2]-a[2])*t };
}
export function advancePatrol(run, dt, { hidden = false, light = true, moving = false, player = {x:49,y:74}, paused = false } = {}) {
  if (paused || run.caught || run.complete) return run;
  const step = Math.max(0, Math.min(100, Number.isFinite(dt) ? dt : 0));
  run.elapsed = Math.min(PATROL_DURATION, run.elapsed + step);
  run.phase = run.elapsed < 6000 ? 'warning' : run.elapsed < 13000 ? 'approach' : run.elapsed < 17000 ? 'search' : 'retreat';
  const enemy = patrolPosition(run.elapsed);
  const distance = Math.hypot(player.x-enemy.x, (player.y-enemy.y)*.563);
  const safe = hidden && !light;
  const rate = safe ? -.28 : hidden ? .22 : (distance < 7 ? .26 : distance < 18 ? .12 : .065) + (light ? .07 : 0) + (moving ? .025 : 0);
  if (run.elapsed > 6000 || safe) run.exposure = Math.max(0, Math.min(1, run.exposure + rate*step/1000));
  run.caught = run.exposure >= 1;
  run.complete = !run.caught && run.elapsed >= PATROL_DURATION;
  return run;
}
