// Track builder and the original Springride tracks.
// Each track is built from a cursor that walks to the right, emitting
// polyline points. A gap ends the current line and starts a new one.

class Track {
  constructor(name, theme = 0) {
    this.name = name;
    this.theme = theme;
    this.lines = [];
    this.cur = [];
    this.x = 0;
    this.y = 0;
    this.lines.push(this.cur);
    this.pt(-30, 0);
    this.pt(0, 0);
    this.start = { x: 2, y: 0 };
    this.decor = [];
  }

  pt(x, y) {
    this.cur.push(x, y);
    this.x = x;
    this.y = y;
    return this;
  }

  flat(len) {
    return this.pt(this.x + len, this.y);
  }

  slope(len, dy) {
    return this.pt(this.x + len, this.y + dy);
  }

  // smooth cosine hill (h may be negative for a dip)
  hill(len, h, n = 16) {
    const x0 = this.x;
    const y0 = this.y;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      this.pt(x0 + len * t, y0 + h * (1 - Math.cos(t * Math.PI * 2)) * 0.5);
    }
    return this;
  }

  // eased transition to a new height
  ease(len, dy, n = 12) {
    const x0 = this.x;
    const y0 = this.y;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      this.pt(x0 + len * t, y0 + dy * (1 - Math.cos(t * Math.PI)) * 0.5);
    }
    return this;
  }

  bumps(count, len, h) {
    for (let i = 0; i < count; i++) this.hill(len, h, 10);
    return this;
  }

  // curved kicker ramp: rises by h over len, getting steeper
  kicker(len, h, n = 10) {
    const x0 = this.x;
    const y0 = this.y;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      this.pt(x0 + len * t, y0 + h * t * t);
    }
    return this;
  }

  // landing: falls by h over len, steep first then flattening
  landing(len, h, n = 10) {
    const x0 = this.x;
    const y0 = this.y;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      this.pt(x0 + len * t, y0 - h * (1 - (1 - t) * (1 - t)));
    }
    return this;
  }

  steps(count, w, h) {
    for (let i = 0; i < count; i++) {
      this.pt(this.x + h * 0.7, this.y + h);
      this.pt(this.x + w, this.y);
    }
    return this;
  }

  drop(h) {
    return this.pt(this.x + 0.08, this.y - h);
  }

  // jump a gap: end this line, start a new one dx further at dy height
  gap(dx, dy = 0) {
    const nx = this.x + dx;
    const ny = this.y + dy;
    // a deep pit: miss the landing and you are stuck at the bottom
    const floor = Math.min(this.y, ny) - 7;
    this.pt(this.x + 0.05, floor);
    this.pt(nx - 0.05, floor);
    return this.pt(nx, ny);
  }

  bowl(len, depth) {
    return this.hill(len, -depth, 20);
  }

  // floating rock slab, independent from the main line
  slab(x, y, w, h = 0.6) {
    this.lines.push([x, y - h, x, y, x + w, y, x + w, y - h, x, y - h]);
    return this;
  }

  finish(extra = 30) {
    this.finishX = this.x + 6;
    this.flat(extra);
    this.pt(this.x, this.y + 12);
    return this;
  }

  build() {
    // a wall behind the start so you cannot ride off backwards
    this.lines[0].unshift(-30, 12);
    return {
      name: this.name,
      theme: this.theme,
      lines: this.lines.filter((l) => l.length >= 4),
      start: this.start,
      finishX: this.finishX,
      par: this.par,
    };
  }
}

function T(name, theme, par) {
  const t = new Track(name, theme);
  t.par = par;
  return t;
}

export const LEVELS = [
  () =>
    T('Pirmas ratas', 0, 15)
      .flat(14)
      .hill(12, 1.5)
      .flat(6)
      .hill(16, 2.5)
      .flat(5)
      .slope(10, 2)
      .flat(4)
      .slope(10, -2)
      .flat(6)
      .bumps(3, 5, 0.6)
      .flat(6)
      .hill(20, 3.5)
      .flat(8)
      .finish()
      .build(),

  () =>
    T('Kalvų banga', 0, 24)
      .flat(10)
      .bumps(4, 7, 1.2)
      .flat(5)
      .ease(14, 4)
      .flat(4)
      .ease(10, -4)
      .flat(6)
      .kicker(6, 1.5)
      .landing(12, 1.5)
      .flat(6)
      .hill(24, 5)
      .flat(4)
      .bumps(6, 3.5, 0.5)
      .flat(6)
      .ease(18, 6)
      .flat(3)
      .ease(18, -6)
      .flat(8)
      .finish()
      .build(),

  () =>
    T('Laiptai', 1, 23)
      .flat(12)
      .steps(5, 2.4, 0.35)
      .flat(6)
      .slope(8, -1.75)
      .flat(6)
      .steps(4, 3, 0.42)
      .flat(3)
      .drop(1)
      .flat(5)
      .drop(1)
      .flat(8)
      .hill(14, 2.5)
      .flat(5)
      .steps(6, 2, 0.3)
      .flat(5)
      .landing(10, 1.8)
      .flat(10)
      .finish()
      .build(),

  () =>
    T('Pirmas šuolis', 0, 18)
      .flat(16)
      .kicker(7, 1.6)
      .gap(5, -0.4)
      .landing(10, 1.2)
      .flat(10)
      .hill(16, 3)
      .flat(6)
      .kicker(8, 2.2)
      .gap(7, -0.8)
      .landing(12, 1.8)
      .flat(8)
      .bumps(3, 6, 1)
      .flat(6)
      .kicker(8, 2)
      .gap(4.5, -0.5)
      .landing(10, 1.5)
      .flat(10)
      .finish()
      .build(),

  () =>
    T('Duobės', 2, 24)
      .flat(12)
      .bowl(16, 3)
      .flat(3)
      .bowl(20, 4.5)
      .flat(4)
      .ease(10, 2)
      .bowl(14, 3)
      .flat(5)
      .hill(12, 2.5)
      .bowl(24, 6)
      .flat(4)
      .bumps(5, 4, 0.7)
      .flat(5)
      .bowl(18, 4)
      .ease(12, -2)
      .flat(10)
      .finish()
      .build(),

  () =>
    T('Uolų pakopos', 1, 19)
      .flat(12)
      .ease(8, 2.5)
      .flat(5)
      .drop(1.4)
      .flat(5)
      .ease(6, 1.8)
      .flat(3)
      .ease(6, 1.8)
      .flat(6)
      .drop(2)
      .landing(8, 1)
      .flat(6)
      .steps(3, 3.5, 0.5)
      .flat(4)
      .kicker(7, 1.6)
      .gap(4.5, -1)
      .landing(8, 1.5)
      .flat(5)
      .hill(18, 4)
      .flat(3)
      .drop(1.2)
      .flat(4)
      .drop(1.2)
      .flat(10)
      .finish()
      .build(),

  () =>
    T('Kupranugaris', 2, 26)
      .flat(12)
      .hill(14, 4)
      .hill(14, 5)
      .hill(16, 6)
      .flat(4)
      .bumps(8, 3, 0.55)
      .flat(4)
      .ease(20, 7)
      .flat(2)
      .kicker(6, 1.4)
      .gap(6, -3)
      .landing(14, 4)
      .flat(6)
      .hill(12, 3.5)
      .hill(12, 3.5)
      .flat(10)
      .finish()
      .build(),

  () =>
    T('Ilgasis tarpas', 3, 21)
      .flat(20)
      .kicker(9, 2.6)
      .gap(6.2, -1.5)
      .landing(14, 2)
      .flat(8)
      .ease(12, 3)
      .flat(3)
      .kicker(7, 1.5)
      .gap(6.5, -2.5)
      .landing(12, 2.5)
      .flat(6)
      .steps(4, 2.6, 0.45)
      .flat(14)
      .kicker(9, 2.6)
      .gap(8, -2)
      .landing(14, 2.5)
      .flat(12)
      .finish()
      .build(),

  () =>
    T('Kalno viršūnė', 3, 28)
      .flat(12)
      .ease(16, 5)
      .flat(3)
      .steps(4, 2.5, 0.45)
      .ease(14, 4)
      .flat(3)
      .bumps(4, 4, 0.7)
      .ease(12, 4)
      .flat(5)
      .drop(1.5)
      .flat(4)
      .ease(14, 3)
      .flat(8)
      .ease(30, -12)
      .flat(4)
      .kicker(7, 1.8)
      .gap(6, -2)
      .landing(14, 3)
      .flat(5)
      .bowl(16, 3.5)
      .flat(10)
      .finish()
      .build(),

  () =>
    T('Velnio keteros', 4, 32)
      .flat(14)
      .bumps(5, 4, 0.6)
      .flat(12)
      .kicker(8, 2.4)
      .gap(5, 0.3)
      .flat(3)
      .steps(3, 2.2, 0.45)
      .flat(3)
      .drop(2.2)
      .landing(8, 1)
      .hill(12, 4)
      .flat(2)
      .kicker(7, 1.8)
      .gap(6, -1)
      .flat(2)
      .ease(10, 3.5)
      .flat(2)
      .drop(1.5)
      .bowl(18, 5)
      .flat(12)
      .kicker(9, 2.8)
      .gap(7, -2.5)
      .landing(16, 3)
      .bumps(6, 3, 0.6)
      .flat(4)
      .ease(16, 6)
      .flat(3)
      .drop(1.4)
      .flat(3)
      .drop(1.4)
      .flat(3)
      .landing(12, 3)
      .flat(12)
      .finish()
      .build(),
];
