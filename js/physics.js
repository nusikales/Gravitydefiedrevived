// Springride physics: a rigid bike frame with two wheels on spring-damper
// suspension, colliding against polyline terrain. World units are meters,
// y points up, angles are counter-clockwise radians.

export const GRAVITY = 14;
export const SUBSTEP = 1 / 600;

// ---------------------------------------------------------------- terrain

export class Terrain {
  constructor(lines, cell = 2) {
    this.lines = lines; // array of flat arrays [x0,y0,x1,y1,...]
    this.cell = cell;
    this.grid = new Map();
    this.segs = [];
    for (const pts of lines) {
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const s = { ax: pts[i], ay: pts[i + 1], bx: pts[i + 2], by: pts[i + 3] };
        s.dx = s.bx - s.ax;
        s.dy = s.by - s.ay;
        s.len2 = s.dx * s.dx + s.dy * s.dy || 1e-9;
        this.segs.push(s);
        this._insert(s);
      }
    }
  }

  _key(cx, cy) {
    return cx * 73856093 + cy * 19349663;
  }

  _insert(s) {
    const m = 0.6;
    const c = this.cell;
    const x0 = Math.floor((Math.min(s.ax, s.bx) - m) / c);
    const x1 = Math.floor((Math.max(s.ax, s.bx) + m) / c);
    const y0 = Math.floor((Math.min(s.ay, s.by) - m) / c);
    const y1 = Math.floor((Math.max(s.ay, s.by) + m) / c);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const k = this._key(cx, cy);
        let arr = this.grid.get(k);
        if (!arr) this.grid.set(k, (arr = []));
        arr.push(s);
      }
    }
  }

  // Deepest contact of a circle (px,py,r) with the terrain, or null.
  contact(px, py, r) {
    const arr = this.grid.get(this._key(Math.floor(px / this.cell), Math.floor(py / this.cell)));
    if (!arr) return null;
    let best = null;
    let bestD = r;
    for (const s of arr) {
      let t = ((px - s.ax) * s.dx + (py - s.ay) * s.dy) / s.len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = s.ax + s.dx * t;
      const qy = s.ay + s.dy * t;
      const ex = px - qx;
      const ey = py - qy;
      const d = Math.hypot(ex, ey);
      if (d < bestD) {
        bestD = d;
        if (d > 1e-6) best = { nx: ex / d, ny: ey / d, pen: r - d, qx, qy };
        else {
          const l = Math.sqrt(s.len2);
          best = { nx: -s.dy / l, ny: s.dx / l, pen: r, qx, qy };
        }
      }
    }
    return best;
  }

  // Highest ground point at x (used for camera hints and the bot).
  heightAt(x) {
    let h = -Infinity;
    for (const s of this.segs) {
      const lo = Math.min(s.ax, s.bx);
      const hi = Math.max(s.ax, s.bx);
      if (x < lo || x > hi || hi - lo < 1e-6) continue;
      const y = s.ay + ((x - s.ax) / (s.bx - s.ax)) * s.dy;
      if (y > h) h = y;
    }
    return h;
  }
}

// ---------------------------------------------------------------- bike

const CFG = {
  bodyMass: 110,
  bodyInertia: 22,
  wheelMass: 9,
  wheelRadius: 0.34,
  wheelInertia: 0.55,
  // suspension anchors in body space and the axis each wheel slides along
  anchors: [
    { x: -0.66, y: -0.02, ax: -0.12, ay: -1, rest: 0.4 },
    { x: 0.68, y: 0.08, ax: 0.32, ay: -1, rest: 0.42 },
  ],
  springK: 7600,
  springC: 520,
  sideK: 70000,
  sideC: 1600,
  travelMin: -0.24,
  travelMax: 0.07,
  stopK: 90000,
  motorTorque: 330,
  maxWheelSpeed: 68,
  wheelie: 1.0, // share of engine torque that pitches the frame back
  brakeTorque: 520,
  leanGround: 1150,
  leanGroundFwd: 520,
  leanGroundMaxSpin: 2.5,
  leanAir: 250,
  leanAirMaxSpin: 4.8,
  friction: 1.15,
  // body collision points: frame bits bounce, head crashes
  frame: [
    { x: -0.42, y: 0.18, r: 0.13 },
    { x: 0.42, y: 0.2, r: 0.13 },
    { x: 0.0, y: 0.02, r: 0.14 },
    { x: -0.25, y: 0.62, r: 0.16 },
  ],
  head: { x: -0.02, y: 1.25, r: 0.19 },
};

for (const a of CFG.anchors) {
  const l = Math.hypot(a.ax, a.ay);
  a.ax /= l;
  a.ay /= l;
}

// Three engines: light and calm, all-round, and a wild heavy one.
export const BIKES = [
  { id: 'lape', name: 'Lapė 125', desc: 'Ramiausias ir lėčiausias. Ilgiems šuoliams gali pritrūkti greičio', color: '#35c46a', motorTorque: 300, maxWheelSpeed: 64, wheelie: 1.3 },
  { id: 'vilkas', name: 'Vilkas 250', desc: 'Subalansuotas, įveikia visas trasas', color: '#ff5b2e', motorTorque: 330, maxWheelSpeed: 66, wheelie: 1.15 },
  { id: 'lokys', name: 'Lokys 450', desc: 'Greičiausias ir galingiausias, bet sunkiausiai suvaldomas', color: '#d8264f', motorTorque: 430, maxWheelSpeed: 76, wheelie: 1.1 },
];

export class Bike {
  constructor(x, y, spec = BIKES[1]) {
    this.cfg = CFG;
    this.spec = { ...CFG, ...spec };
    this.reset(x, y);
  }

  reset(x, y) {
    const c = CFG;
    this.x = x;
    this.y = y + 0.85;
    this.vx = 0;
    this.vy = 0;
    this.a = 0;
    this.w = 0;
    this.wheels = c.anchors.map((an) => ({
      x: x + an.x + an.ax * an.rest,
      y: this.y + an.y + an.ay * an.rest,
      vx: 0,
      vy: 0,
      rot: 0,
      spin: 0,
      r: c.wheelRadius,
      grounded: 0,
      comp: 0,
    }));
    this.input = { gas: 0, brake: 0, lean: 0 };
    this.liftA = 0;
    this.lean = 0; // smoothed visual lean, -1..1
    this.crashed = false;
    this.ragdoll = null;
    this.crashTime = 0;
    this.airTime = 0;
    this.spinAccum = 0;
    this.flips = 0;
    this.events = [];
  }

  toWorld(lx, ly) {
    const c = Math.cos(this.a);
    const s = Math.sin(this.a);
    return { x: this.x + lx * c - ly * s, y: this.y + lx * s + ly * c };
  }

  headPos() {
    const h = CFG.head;
    return this.toWorld(h.x + this.lean * 0.22, h.y - Math.abs(this.lean) * 0.08);
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  crash() {
    if (this.crashed) return;
    this.crashed = true;
    this.events.push({ type: 'crash' });
    const pose = this.riderPose();
    const vel = (p) => ({ x: this.vx - this.w * (p.y - this.y), y: this.vy + this.w * (p.x - this.x) });
    this.ragdoll = new Ragdoll(pose, vel);
  }

  // Rider joints in world space while seated (lean shifts the body).
  riderPose() {
    const L = this.lean;
    const hip = this.toWorld(-0.3 + L * 0.18, 0.66);
    const shoulder = this.toWorld(-0.08 + L * 0.32, 1.02 - Math.abs(L) * 0.06);
    const foot = this.toWorld(-0.08, 0.2);
    const hand = this.toWorld(0.42, 0.86);
    return {
      head: this.headPos(),
      shoulder,
      hip,
      knee: ik(hip, foot, 0.42, 0.42, -1),
      foot,
      elbow: ik(shoulder, hand, 0.3, 0.32, 1),
      hand,
    };
  }

  _applyBodyImpulse(px, py, jx, jy) {
    this.vx += jx / CFG.bodyMass;
    this.vy += jy / CFG.bodyMass;
    this.w += ((px - this.x) * jy - (py - this.y) * jx) / CFG.bodyInertia;
  }

  _bodyContact(terrain, lx, ly, r) {
    const p = this.toWorld(lx, ly);
    const ct = terrain.contact(p.x, p.y, r);
    if (!ct) return null;
    const rx = p.x - this.x;
    const ry = p.y - this.y;
    // push the frame out of the ground
    this.x += ct.nx * ct.pen * 0.8;
    this.y += ct.ny * ct.pen * 0.8;
    const vpx = this.vx - this.w * ry;
    const vpy = this.vy + this.w * rx;
    const vn = vpx * ct.nx + vpy * ct.ny;
    if (vn < 0) {
      const rn = rx * ct.ny - ry * ct.nx;
      const k = 1 / CFG.bodyMass + (rn * rn) / CFG.bodyInertia;
      const jn = (-(1 + 0.2) * vn) / k;
      const tx = -ct.ny;
      const ty = ct.nx;
      const vt = vpx * tx + vpy * ty;
      const rt = rx * ty - ry * tx;
      const kt = 1 / CFG.bodyMass + (rt * rt) / CFG.bodyInertia;
      let jt = -vt / kt;
      const lim = 0.6 * jn;
      jt = Math.max(-lim, Math.min(lim, jt));
      this._applyBodyImpulse(p.x, p.y, ct.nx * jn + tx * jt, ct.ny * jn + ty * jt);
      return { ...ct, impact: -vn };
    }
    return { ...ct, impact: 0 };
  }

  step(terrain, dt = SUBSTEP) {
    const c = CFG;
    const inp = this.input;
    const control = !this.crashed;
    this.lean += ((control ? inp.lean : 0) - this.lean) * Math.min(1, dt * 9);

    const cos = Math.cos(this.a);
    const sin = Math.sin(this.a);

    // gravity
    this.vy -= GRAVITY * dt;

    // suspension forces
    for (let i = 0; i < 2; i++) {
      const an = c.anchors[i];
      const wh = this.wheels[i];
      const lx = an.x;
      const ly = an.y;
      const Ax = this.x + lx * cos - ly * sin;
      const Ay = this.y + lx * sin + ly * cos;
      const dx = an.ax * cos - an.ay * sin; // slide axis (world)
      const dy = an.ax * sin + an.ay * cos;
      const nx = -dy;
      const ny = dx;
      const rx = wh.x - Ax;
      const ry = wh.y - Ay;
      const s = rx * dx + ry * dy;
      const p = rx * nx + ry * ny;
      const avx = this.vx - this.w * (Ay - this.y);
      const avy = this.vy + this.w * (Ax - this.x);
      const rvx = wh.vx - avx;
      const rvy = wh.vy - avy;
      const vs = rvx * dx + rvy * dy;
      const vp = rvx * nx + rvy * ny;
      const ext = s - an.rest;
      wh.comp = -ext;
      let fs = -c.springK * ext - c.springC * vs;
      if (ext < c.travelMin) fs -= c.stopK * (ext - c.travelMin) + 2500 * Math.min(0, vs);
      if (ext > c.travelMax) fs -= c.stopK * (ext - c.travelMax) + 2500 * Math.max(0, vs);
      const fp = -c.sideK * p - c.sideC * vp;
      const fx = dx * fs + nx * fp;
      const fy = dy * fs + ny * fp;
      wh.vx += (fx / c.wheelMass) * dt;
      wh.vy += (fy / c.wheelMass) * dt;
      const jx = -fx * dt;
      const jy = -fy * dt;
      this.vx += jx / c.bodyMass;
      this.vy += jy / c.bodyMass;
      this.w += ((Ax - this.x) * jy - (Ay - this.y) * jx) / c.bodyInertia;
    }

    // engine, brakes, lean
    const rear = this.wheels[0];
    const front = this.wheels[1];
    if (control && inp.gas > 0) {
      // wheels spin clockwise (negative) when driving forward (+x)
      const sp = this.spec;
      const f = Math.max(0, 1 - Math.max(0, -rear.spin) / sp.maxWheelSpeed);
      const tq = sp.motorTorque * inp.gas * f;
      rear.spin -= (tq / c.wheelInertia) * dt;
      if (rear.grounded > 0) this.w += ((tq * sp.wheelie) / c.bodyInertia) * dt;
    }
    if (control && inp.brake > 0) {
      for (const wh of [rear, front]) {
        const max = ((c.brakeTorque * inp.brake) / c.wheelInertia) * dt;
        const d = Math.abs(wh.spin) < max ? -wh.spin : -Math.sign(wh.spin) * max;
        wh.spin += d;
        this.w -= ((d * c.wheelInertia) / c.bodyInertia) * 0.5;
      }
      // slow reverse when stopped
      if (Math.abs(rear.spin) < 2 && this.speed() < 0.6) {
        rear.spin += (40 / c.wheelInertia) * dt;
      }
    }
    if (control && inp.lean !== 0) {
      const dir = inp.lean > 0 ? -1 : 1; // lean forward = clockwise
      const onGround = rear.grounded > 0 || front.grounded > 0;
      // popping the front up takes force; once up, keep it controllable
      const wheelie = rear.grounded > 0 && front.grounded === 0;
      const up = wheelie ? Math.max(0.35, 1 - (this.a - this.liftA) / 0.45) : 1;
      // leaning back on the ground has to lift the front wheel, so it pulls harder
      const tq = !onGround ? c.leanAir : dir > 0 ? c.leanGround * up : c.leanGroundFwd;
      const max = onGround ? c.leanGroundMaxSpin : c.leanAirMaxSpin;
      if (this.w * dir < max) this.w += ((dir * tq * Math.abs(inp.lean)) / c.bodyInertia) * dt;
    }

    if (front.grounded > 0) this.liftA = this.a;

    // integrate
    const grounded = rear.grounded > 0 || front.grounded > 0;
    if (!grounded) this.w *= 1 - 0.15 * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.a += this.w * dt;
    for (const wh of this.wheels) {
      wh.vy -= GRAVITY * dt;
      wh.x += wh.vx * dt;
      wh.y += wh.vy * dt;
      wh.rot += wh.spin * dt;
      wh.spin *= 1 - 0.05 * dt;
    }

    // wheel contacts
    for (const wh of this.wheels) {
      if (wh.grounded > 0) wh.grounded--;
      for (let it = 0; it < 2; it++) {
        const ct = terrain.contact(wh.x, wh.y, wh.r);
        if (!ct) break;
        wh.grounded = 6;
        wh.x += ct.nx * ct.pen;
        wh.y += ct.ny * ct.pen;
        const vn = wh.vx * ct.nx + wh.vy * ct.ny;
        let jn = 0;
        if (vn < 0) {
          jn = -(1 + 0.05) * vn * c.wheelMass;
          wh.vx += (ct.nx * jn) / c.wheelMass;
          wh.vy += (ct.ny * jn) / c.wheelMass;
          if (-vn > 7) this.events.push({ type: 'thud', v: -vn });
        }
        // friction couples wheel spin and travel along the surface
        const tx = -ct.ny;
        const ty = ct.nx;
        // contact point is at -n*r from center; its velocity = v + spin x rc
        const vt = wh.vx * tx + wh.vy * ty - wh.spin * wh.r;
        const keff = 1 / (1 / c.wheelMass + (wh.r * wh.r) / c.wheelInertia);
        let jt = -vt * keff;
        const lim = c.friction * Math.max(jn, c.wheelMass * GRAVITY * dt * 0.3);
        if (jt > lim) jt = lim;
        if (jt < -lim) jt = -lim;
        wh.vx += (tx * jt) / c.wheelMass;
        wh.vy += (ty * jt) / c.wheelMass;
        wh.spin -= (jt * wh.r) / c.wheelInertia;
      }
    }

    // frame contacts
    for (const f of c.frame) this._bodyContact(terrain, f.x, f.y, f.r);

    // head contact = crash: the rider lets go and tumbles on their own
    const h = this.headPos();
    if (!this.crashed && terrain.contact(h.x, h.y, c.head.r)) this.crash();
    if (this.crashed) this.crashTime += dt;
    if (this.ragdoll) this.ragdoll.step(terrain, dt);

    // airtime and flip tracking
    if (!grounded && !this.crashed) {
      this.airTime += dt;
      this.spinAccum += this.w * dt;
      while (this.spinAccum > Math.PI * 1.75) {
        this.spinAccum -= Math.PI * 2;
        this.flips++;
        this.events.push({ type: 'flip', dir: 'back' });
      }
      while (this.spinAccum < -Math.PI * 1.75) {
        this.spinAccum += Math.PI * 2;
        this.flips++;
        this.events.push({ type: 'flip', dir: 'front' });
      }
    } else if (grounded) {
      if (this.airTime > 0.9 && !this.crashed) this.events.push({ type: 'air', t: this.airTime });
      this.airTime = 0;
      this.spinAccum = 0;
    }
  }
}

// two-bone inverse kinematics: joint between a and b with the given bend side
function ik(a, b, l1, l2, bend) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.001) || 0.001;
  const ang = Math.atan2(dy, dx);
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const off = Math.acos(Math.max(-1, Math.min(1, cosA))) * bend;
  return { x: a.x + Math.cos(ang + off) * l1, y: a.y + Math.sin(ang + off) * l1 };
}

// ---------------------------------------------------------------- ragdoll

const JOINT_R = { head: 0.19, shoulder: 0.12, hip: 0.13, knee: 0.08, foot: 0.07, elbow: 0.07, hand: 0.06 };
const BONES = [
  ['head', 'shoulder'],
  ['shoulder', 'hip'],
  ['head', 'hip'], // keeps the spine from folding flat
  ['hip', 'knee'],
  ['knee', 'foot'],
  ['shoulder', 'elbow'],
  ['elbow', 'hand'],
];

// Verlet ragdoll: joints are point masses, bones are distance constraints.
export class Ragdoll {
  constructor(pose, velAt) {
    this.p = {};
    for (const [k, v] of Object.entries(pose)) {
      const vel = velAt(v);
      this.p[k] = { x: v.x, y: v.y, px: v.x - vel.x * SUBSTEP, py: v.y - vel.y * SUBSTEP, r: JOINT_R[k] };
    }
    this.bones = BONES.map(([a, b]) => {
      const pa = this.p[a];
      const pb = this.p[b];
      return { a: pa, b: pb, len: Math.hypot(pa.x - pb.x, pa.y - pb.y) };
    });
    this.pts = Object.values(this.p);
    this.impacts = 0;
  }

  step(terrain, dt) {
    const g = GRAVITY * dt * dt;
    for (const q of this.pts) {
      const vx = (q.x - q.px) * 0.9995;
      const vy = (q.y - q.py) * 0.9995;
      q.px = q.x;
      q.py = q.y;
      q.x += vx;
      q.y += vy - g;
    }
    for (let it = 0; it < 3; it++) {
      for (const bn of this.bones) {
        const dx = bn.b.x - bn.a.x;
        const dy = bn.b.y - bn.a.y;
        const d = Math.hypot(dx, dy) || 1e-6;
        const k = ((d - bn.len) / d) * 0.5;
        bn.a.x += dx * k;
        bn.a.y += dy * k;
        bn.b.x -= dx * k;
        bn.b.y -= dy * k;
      }
      for (const q of this.pts) {
        const ct = terrain.contact(q.x, q.y, q.r);
        if (!ct) continue;
        q.x += ct.nx * ct.pen;
        q.y += ct.ny * ct.pen;
        // velocity after the hit: small bounce, scraping friction
        const vx = q.x - q.px;
        const vy = q.y - q.py;
        const vn = vx * ct.nx + vy * ct.ny;
        if (vn < 0) {
          if (-vn / dt > 6) this.impacts++;
          const tx = -ct.ny;
          const ty = ct.nx;
          const vt = (vx * tx + vy * ty) * 0.92;
          const nb = -vn * 0.25;
          q.px = q.x - (tx * vt + ct.nx * nb);
          q.py = q.y - (ty * vt + ct.ny * nb);
        }
      }
    }
  }
}
