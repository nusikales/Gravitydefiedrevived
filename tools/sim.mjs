// Headless check: a simple autopilot rides every track and reports the result.
// Run with `node tools/sim.mjs [levelIndex]`.
import { Bike, Terrain, SUBSTEP } from '../js/physics.js';
import { LEVELS } from '../js/levels.js';

function ride(idx, maxTime = 120, verbose = false) {
  const lvl = LEVELS[idx]();
  const terrain = new Terrain(lvl.lines);
  const bike = new Bike(lvl.start.x, lvl.start.y);
  let t = 0;
  let maxSpeed = 0;
  let nanned = false;
  while (t < maxTime) {
    // autopilot: keep the frame parallel to the ground ahead
    const ahead = terrain.heightAt(bike.x + 1.2);
    const behind = terrain.heightAt(bike.x - 1.2);
    let target = Math.atan2(ahead - behind, 2.4);
    if (!isFinite(target)) target = 0;
    const grounded = bike.wheels.some((w) => w.grounded > 0);
    if (!grounded) target = Math.max(-0.5, Math.min(0.5, Math.atan2(bike.vy, bike.vx) * 0.6));
    const err = bike.a - target + bike.w * 0.18;
    bike.input.lean = Math.abs(err) > 0.05 ? Math.sign(err) : 0;
    const v = bike.speed();
    bike.input.gas = v < 15 && err < 0.5 ? 1 : 0;
    bike.input.brake = 0;
    bike.step(terrain, SUBSTEP);
    t += SUBSTEP;
    maxSpeed = Math.max(maxSpeed, v);
    if (!isFinite(bike.x) || !isFinite(bike.a)) {
      nanned = true;
      break;
    }
    if (verbose && Math.round(t / SUBSTEP) % 300 === 0)
      console.log(t.toFixed(1), bike.x.toFixed(1), bike.y.toFixed(2), bike.a.toFixed(2), v.toFixed(1));
    if (bike.crashed || bike.x > lvl.finishX || bike.y < -60) break;
  }
  const res = bike.crashed ? 'CRASH' : bike.x > lvl.finishX ? 'FINISH' : nanned ? 'NAN' : 'TIMEOUT';
  console.log(
    `${String(idx + 1).padStart(2)} ${lvl.name.padEnd(16)} ${res.padEnd(8)} t=${t.toFixed(1)}s x=${bike.x.toFixed(1)}/${lvl.finishX.toFixed(0)} vmax=${maxSpeed.toFixed(1)} flips=${bike.flips}`
  );
  return res;
}

const arg = process.argv[2];
if (arg !== undefined) ride(Number(arg), 120, true);
else {
  const bad = LEVELS.map((_, i) => ride(i)).filter((r) => r !== 'FINISH').length;
  if (bad) {
    console.error(`${bad} track(s) not finished by the autopilot`);
    process.exit(1);
  }
}
