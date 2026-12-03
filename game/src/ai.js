// Rival drivers, plus the autopilot that drives the player in the
// screenshot scenes. A driver aims at a point ahead on the racing line and
// brakes for corners it can see coming; each one has a skill (top speed)
// and a nerve (how late they brake).

import { sampleAhead } from './track.js';

/**
 * Drive one car for one step. `rival` is null for the player autopilot
 * (full pace, no rubber-band). Gives back { throttle, brake, steer, drift }.
 */
export function driveAI(car, track, rival, playerProgress) {
  const speed = Math.max(0, car.speed);
  const lookAhead = Math.floor(10 + speed * 0.09);
  const target = sampleAhead(track, car.sample, lookAhead);

  // Brake for the sharpest corner in the stretch ahead: read the curvature
  // coming up and cap the speed this driver will allow itself.
  let worstTurn = 0;
  for (let k = 8; k < 70; k += 4) {
    const bend = Math.abs(sampleAhead(track, car.sample, k).curvature);
    if (bend > worstTurn) worstTurn = bend;
  }
  const cornerCap = worstTurn > 0.0004 ? Math.min(340, 14 / Math.sqrt(worstTurn)) : 340;
  const skill = rival ? rival.skill : 1;
  const nerve = rival ? rival.nerve : 1;
  let want = Math.min(car.spec.topSpeed * skill, cornerCap * (0.92 + 0.08 * nerve));

  // Rubber-band: a rival far ahead of the player eases off a touch, one far
  // behind digs a little deeper, so the field stays close for a whole race.
  if (rival && playerProgress !== undefined) {
    const gap = car.progress - playerProgress;
    if (gap > 60) want *= 0.965;
    else if (gap < -60) want *= 1.035;
  }

  // Steer at the target point.
  const dx = target.x - car.x;
  const dy = target.y - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  const throttle = speed < want ? 1 : 0;
  const brake = speed > want + 14 ? 1 : 0;
  // Kick the tail out on sharp, fast corners instead of braking to a crawl.
  const drift = Math.abs(diff) > 0.55 && speed > 170 && brake === 0;
  return { throttle, brake, steer, drift };
}
