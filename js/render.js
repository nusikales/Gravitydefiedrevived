// Canvas renderer: parallax sky, filled terrain, the bike and its rider.

export const THEMES = [
  { name: 'saulėlydis', sky: ['#2a1550', '#b8456b', '#ffb36b'], far: '#5b2a63', near: '#3a1b4a', ground: ['#3b2240', '#1d0f24'], edge: '#ffb36b', sun: '#ffd9a0' },
  { name: 'ryto rūkas', sky: ['#1f3b5c', '#4f88a8', '#d8e8d0'], far: '#5d8a8e', near: '#2f5a5e', ground: ['#2b4a3c', '#132620'], edge: '#b9e88a', sun: '#fff5d6' },
  { name: 'kanjonas', sky: ['#3a1d14', '#c0532c', '#f4c27a'], far: '#8c3d24', near: '#5e2416', ground: ['#6b2e1a', '#2a120a'], edge: '#ffcf7a', sun: '#ffe6b0' },
  { name: 'naktis', sky: ['#050816', '#14204a', '#2c3e78'], far: '#1c2550', near: '#111834', ground: ['#1a2040', '#080b1a'], edge: '#7fe3ff', sun: '#e8f3ff', stars: true },
  { name: 'ugnikalnis', sky: ['#120608', '#4a0f12', '#c8361b'], far: '#3a0c10', near: '#22070a', ground: ['#2a0d0d', '#0d0303'], edge: '#ff6a2a', sun: '#ffb347', stars: true },
];

function hash(n) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

function ridge(x, seed, amp) {
  return (
    Math.sin(x * 0.011 + seed) * amp +
    Math.sin(x * 0.027 + seed * 2.1) * amp * 0.45 +
    Math.sin(x * 0.063 + seed * 3.7) * amp * 0.18
  );
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cam = { x: 0, y: 0, zoom: 50 };
    this.particles = [];
    this.shake = 0;
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    // show ~12m of height on landscape, more width on narrow screens
    this.baseZoom = Math.max(30, Math.min(this.h / 9.5, this.w / 16));
  }

  setLevel(level) {
    this.level = level;
    this.theme = THEMES[level.theme % THEMES.length];
    this.particles = [];
    let minY = Infinity;
    for (const l of level.lines) for (let i = 1; i < l.length; i += 2) minY = Math.min(minY, l[i]);
    this.floorY = minY - 60;
  }

  snap(bike) {
    this.cam.x = bike.x + 3;
    this.cam.y = bike.y + 1;
    this.cam.zoom = this.baseZoom;
  }

  follow(bike, dt) {
    const look = Math.max(-2, Math.min(6, bike.vx * 0.35));
    const tx = bike.x + look;
    const ty = bike.y + 1 + Math.max(-2, Math.min(2, bike.vy * 0.12));
    const k = 1 - Math.exp(-dt * 4);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    const sp = Math.hypot(bike.vx, bike.vy);
    const tz = this.baseZoom * (1 - Math.min(0.22, sp * 0.012));
    this.cam.zoom += (tz - this.cam.zoom) * (1 - Math.exp(-dt * 1.5));
    this.shake *= Math.exp(-dt * 8);
  }

  emit(x, y, vx, vy, color, life, size, n = 1) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x,
        y,
        vx: vx + (Math.random() - 0.5) * 2,
        vy: vy + Math.random() * 1.5,
        life,
        max: life,
        color,
        size: size * (0.6 + Math.random() * 0.8),
      });
    }
    if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.vy -= 3 * dt;
      p.vx *= 1 - dt * 1.5;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // world -> screen
  sx(x) {
    return (x - this.cam.x) * this.cam.zoom + this.w / 2;
  }
  sy(y) {
    return this.h * 0.56 - (y - this.cam.y) * this.cam.zoom;
  }

  draw(bike, time) {
    const ctx = this.ctx;
    const th = this.theme;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // sky
    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, th.sky[0]);
    g.addColorStop(0.6, th.sky[1]);
    g.addColorStop(1, th.sky[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.w, this.h);

    if (th.stars) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 90; i++) {
        const x = (hash(i) * this.w * 1.5 - this.cam.x * 2) % (this.w * 1.5);
        const y = hash(i + 50) * this.h * 0.55;
        const s = hash(i + 99) * 1.6 + 0.3;
        ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.7 + i));
        ctx.fillRect((x + this.w * 1.5) % (this.w * 1.5), y, s, s);
      }
      ctx.globalAlpha = 1;
    }

    // sun / moon
    ctx.fillStyle = th.sun;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(this.w * 0.78 - this.cam.x * 0.3 * 0.05, this.h * 0.3, Math.min(this.w, this.h) * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    this._mountains(0.15, th.far, this.h * 0.55, 70, 1.3);
    this._mountains(0.35, th.near, this.h * 0.68, 55, 4.1);

    // terrain
    const shake = this.shake;
    ctx.save();
    if (shake > 0.01) ctx.translate((Math.random() - 0.5) * shake * 10, (Math.random() - 0.5) * shake * 10);
    this._terrain();
    this._flags(time);
    this._particles();
    this._bike(bike);
    ctx.restore();
  }

  _mountains(par, color, base, amp, seed) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, this.h);
    const off = this.cam.x * this.cam.zoom * par;
    const yoff = (this.cam.y * this.cam.zoom * par) / 4;
    for (let x = 0; x <= this.w + 20; x += 20) {
      ctx.lineTo(x, base - ridge(x + off, seed, amp) - amp + yoff);
    }
    ctx.lineTo(this.w, this.h);
    ctx.closePath();
    ctx.fill();
  }

  _terrain() {
    const ctx = this.ctx;
    const th = this.theme;
    const lvl = this.level;
    const left = this.cam.x - this.w / 2 / this.cam.zoom - 2;
    const right = this.cam.x + this.w / 2 / this.cam.zoom + 2;
    const bottom = this.sy(this.cam.y - this.h / this.cam.zoom);
    const g = ctx.createLinearGradient(0, this.sy(this.cam.y + 3), 0, this.h);
    g.addColorStop(0, th.ground[0]);
    g.addColorStop(1, th.ground[1]);

    for (const pts of lvl.lines) {
      // only draw lines that are on screen
      let minX = Infinity;
      let maxX = -Infinity;
      for (let i = 0; i < pts.length; i += 2) {
        minX = Math.min(minX, pts[i]);
        maxX = Math.max(maxX, pts[i]);
      }
      if (maxX < left || minX > right) continue;
      const closed = pts[0] === pts[pts.length - 2] && pts[1] === pts[pts.length - 1];

      ctx.beginPath();
      ctx.moveTo(this.sx(pts[0]), closed ? this.sy(pts[1]) : bottom);
      for (let i = 0; i < pts.length; i += 2) ctx.lineTo(this.sx(pts[i]), this.sy(pts[i + 1]));
      if (!closed) ctx.lineTo(this.sx(pts[pts.length - 2]), bottom);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();

      // textured stripes
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.035)';
      ctx.lineWidth = this.cam.zoom * 0.4;
      const step = 3;
      for (let x = Math.floor(left / step) * step; x < right + 6; x += step) {
        ctx.beginPath();
        ctx.moveTo(this.sx(x), this.sy(this.cam.y + 20));
        ctx.lineTo(this.sx(x - 8), this.sy(this.cam.y - 20));
        ctx.stroke();
      }
      ctx.restore();

      // glowing top edge
      ctx.beginPath();
      ctx.moveTo(this.sx(pts[0]), this.sy(pts[1]));
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(this.sx(pts[i]), this.sy(pts[i + 1]));
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = th.edge;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = Math.max(6, this.cam.zoom * 0.22);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.lineWidth = Math.max(2, this.cam.zoom * 0.07);
      ctx.stroke();
    }
  }

  _flags(time) {
    const ctx = this.ctx;
    const lvl = this.level;
    const z = this.cam.zoom;
    const drawGate = (x, label, checker) => {
      const y = this._groundY(x);
      const px = this.sx(x);
      const py = this.sy(y);
      if (px < -100 || px > this.w + 100) return;
      ctx.strokeStyle = '#f4ecff';
      ctx.lineWidth = Math.max(2, z * 0.06);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py - z * 3.2);
      ctx.stroke();
      const fw = z * 1.3;
      const fh = z * 0.8;
      const top = py - z * 3.2;
      const cells = 6;
      for (let i = 0; i < cells; i++) {
        for (let j = 0; j < 4; j++) {
          const wave = Math.sin(time * 5 + i * 0.8) * z * 0.06;
          ctx.fillStyle = checker ? ((i + j) % 2 ? '#111' : '#fff') : (i + j) % 2 ? '#ff7a3d' : '#ffd23f';
          ctx.fillRect(px + (i * fw) / cells, top + (j * fh) / 4 + wave, fw / cells + 0.5, fh / 4 + 0.5);
        }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = `700 ${Math.max(11, z * 0.32)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(label, px, py - z * 3.45);
    };
    drawGate(lvl.start.x - 1.5, 'STARTAS', false);
    drawGate(lvl.finishX, 'FINIŠAS', true);
  }

  _groundY(x) {
    let h = -Infinity;
    for (const pts of this.level.lines) {
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const ax = pts[i];
        const bx = pts[i + 2];
        if (x < Math.min(ax, bx) || x > Math.max(ax, bx) || Math.abs(bx - ax) < 1e-6) continue;
        const y = pts[i + 1] + ((x - ax) / (bx - ax)) * (pts[i + 3] - pts[i + 1]);
        if (y > h) h = y;
      }
    }
    return h === -Infinity ? 0 : h;
  }

  _particles() {
    const ctx = this.ctx;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max) * 0.8;
      ctx.fillStyle = p.color;
      const s = p.size * this.cam.zoom * (1.4 - (p.life / p.max) * 0.4);
      ctx.beginPath();
      ctx.arc(this.sx(p.x), this.sy(p.y), s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _bike(bike) {
    const ctx = this.ctx;
    const z = this.cam.zoom;
    const cfg = bike.cfg;
    const W = (lx, ly) => {
      const p = bike.toWorld(lx, ly);
      return [this.sx(p.x), this.sy(p.y)];
    };
    const line = (a, b, w, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = w * z;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const [rear, front] = bike.wheels;
    const rw = [this.sx(rear.x), this.sy(rear.y)];
    const fw = [this.sx(front.x), this.sy(front.y)];
    const lean = bike.lean;

    // swingarm and fork (behind wheels' hubs)
    line(W(-0.05, 0.12), rw, 0.09, '#2a2a33');
    const forkTop = W(0.5, 0.58);
    line(forkTop, fw, 0.08, '#c9cbd6');

    // wheels
    for (const wh of bike.wheels) {
      const cx = this.sx(wh.x);
      const cy = this.sy(wh.y);
      const r = wh.r * z;
      ctx.fillStyle = '#16161c';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      // knobby tread
      ctx.strokeStyle = '#2c2c36';
      ctx.lineWidth = r * 0.16;
      for (let i = 0; i < 14; i++) {
        const a = -wh.rot + (i / 14) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86);
        ctx.lineTo(cx + Math.cos(a) * r * 1.02, cy + Math.sin(a) * r * 1.02);
        ctx.stroke();
      }
      ctx.strokeStyle = '#d8dae3';
      ctx.lineWidth = r * 0.1;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = r * 0.05;
      for (let i = 0; i < 6; i++) {
        const a = -wh.rot + (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68);
        ctx.stroke();
      }
      ctx.fillStyle = '#ff7a3d';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }

    // frame
    ctx.fillStyle = bike.spec.color || '#ff5b2e';
    ctx.beginPath();
    const fp = [W(-0.62, 0.5), W(-0.15, 0.48), W(0.35, 0.62), W(0.52, 0.55), W(0.3, 0.15), W(-0.15, 0.08)];
    ctx.moveTo(fp[0][0], fp[0][1]);
    for (const p of fp) ctx.lineTo(p[0], p[1]);
    ctx.closePath();
    ctx.fill();
    // engine block
    ctx.fillStyle = '#3a3a46';
    const eg = [W(-0.12, 0.38), W(0.25, 0.38), W(0.2, 0.05), W(-0.08, 0.05)];
    ctx.beginPath();
    ctx.moveTo(eg[0][0], eg[0][1]);
    for (const p of eg) ctx.lineTo(p[0], p[1]);
    ctx.closePath();
    ctx.fill();
    // seat
    line(W(-0.6, 0.56), W(-0.05, 0.56), 0.1, '#1b1b22');
    // number plate
    line(W(0.42, 0.66), W(0.6, 0.6), 0.14, '#ffd23f');
    // exhaust
    line(W(-0.1, 0.25), W(-0.72, 0.42), 0.07, '#9a9aa8');
    // handlebar
    const bar = W(0.42, 0.86);
    line(forkTop, bar, 0.06, '#c9cbd6');

    this._rider(bike, bike.ragdoll ? bike.ragdoll.p : bike.riderPose());
  }

  _rider(bike, pose) {
    const ctx = this.ctx;
    const z = this.cam.zoom;
    const S = (p) => [this.sx(p.x), this.sy(p.y)];
    const line = (a, b, w, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = w * z;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    };
    const hip = S(pose.hip);
    const knee = S(pose.knee);
    const foot = S(pose.foot);
    const shoulder = S(pose.shoulder);
    const elbow = S(pose.elbow);
    const hand = S(pose.hand);
    const hp = S(pose.head);
    // boot points forward from the shin
    const shin = Math.atan2(pose.foot.y - pose.knee.y, pose.foot.x - pose.knee.x);
    const toe = S({ x: pose.foot.x + Math.cos(shin + Math.PI / 2) * 0.13, y: pose.foot.y + Math.sin(shin + Math.PI / 2) * 0.13 });

    line(hip, knee, 0.13, '#1f3f8f');
    line(knee, foot, 0.12, '#1f3f8f');
    line(foot, toe, 0.09, '#111');
    line(hip, shoulder, 0.2, '#2c5bd6');
    line(shoulder, elbow, 0.1, '#2c5bd6');
    line(elbow, hand, 0.09, '#2c5bd6');
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(hand[0], hand[1], 0.055 * z, 0, Math.PI * 2);
    ctx.fill();

    // helmet, turned with the neck
    const neck = Math.atan2(pose.head.y - pose.shoulder.y, pose.head.x - pose.shoulder.x) - Math.PI / 2;
    const hr = bike.cfg.head.r * z;
    ctx.fillStyle = '#f4f4f8';
    ctx.beginPath();
    ctx.arc(hp[0], hp[1], hr, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(hp[0], hp[1]);
    ctx.rotate(-neck);
    ctx.fillStyle = bike.spec.color || '#ff5b2e';
    ctx.fillRect(-hr, -hr * 0.25, hr * 2, hr * 0.3);
    ctx.fillStyle = '#1a1a24';
    ctx.beginPath();
    ctx.ellipse(hr * 0.45, -hr * 0.05, hr * 0.45, hr * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4f4f8';
    ctx.fillRect(hr * 0.5, -hr * 0.75, hr * 0.7, hr * 0.18);
    ctx.restore();
  }
}
