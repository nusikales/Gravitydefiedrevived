import { Bike, Terrain, SUBSTEP, BIKES } from './physics.js';
import { LEVELS } from './levels.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Sound } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const renderer = new Renderer(canvas);
const input = new Input($('touch'));
const sound = new Sound();

const SAVE_KEY = 'springride.v1';
const save = loadSave();

function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && typeof s.unlocked === 'number') return s;
  } catch {}
  return { unlocked: 1, best: {} };
}
let bikeIdx = Math.max(0, BIKES.findIndex((b) => b.id === localStorage.getItem('springride.bike')));
if (!localStorage.getItem('springride.bike')) bikeIdx = 1;
function persist() {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
}

const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

let state = 'menu'; // menu | play | pause | result
let levelIdx = 0;
let level = null;
let terrain = null;
let bike = null;
let time = 0;
let running = false; // timer runs after first input
let crashShownAt = 0;
let finished = false;
let acc = 0;
let last = performance.now();
let clock = 0;
let toastTimer = 0;

function stars(idx, t) {
  const par = LEVELS[idx]().par;
  if (t == null) return 0;
  if (t <= par * 0.85) return 3;
  if (t <= par) return 2;
  return 1;
}

function fmt(t) {
  return t.toFixed(2);
}

// ------------------------------------------------------------ screens

function show(id) {
  for (const s of ['menu', 'help', 'pause', 'result']) $(s).classList.toggle('hidden', s !== id);
  const playing = id === null;
  $('hud').classList.toggle('hidden', state === 'menu');
  $('touch').classList.toggle('hidden', !(playing && isTouch));
  document.body.classList.toggle('playing', playing);
}

function buildMenu() {
  const pick = $('bike-pick');
  pick.innerHTML = '';
  BIKES.forEach((b, i) => {
    const el = document.createElement('button');
    el.className = 'bike' + (i === bikeIdx ? ' on' : '');
    const power = '▮'.repeat(i + 1) + '▯'.repeat(2 - i);
    el.innerHTML = `<span class="dot" style="background:${b.color}"></span>${b.name}<span class="meter">galia ${power}</span>`;
    el.addEventListener('click', () => {
      bikeIdx = i;
      localStorage.setItem('springride.bike', b.id);
      buildMenu();
    });
    pick.appendChild(el);
  });
  $('bike-desc').textContent = BIKES[bikeIdx].desc;
  const grid = $('level-grid');
  grid.innerHTML = '';
  LEVELS.forEach((mk, i) => {
    const l = mk();
    const b = document.createElement('button');
    b.className = 'lvl';
    b.disabled = i >= save.unlocked;
    const best = save.best[i];
    const st = stars(i, best);
    b.innerHTML = `<div class="n">${i + 1}</div><div class="name">${l.name}</div>
      <div class="stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</div>
      <div class="best">${best != null ? fmt(best) + ' s' : b.disabled ? '🔒' : '–'}</div>`;
    b.addEventListener('click', () => startLevel(i));
    grid.appendChild(b);
  });
  $('btn-sound').textContent = sound.muted ? '🔇 Garsas išjungtas' : '🔊 Garsas';
}

function toMenu() {
  state = 'menu';
  buildMenu();
  show('menu');
  sound.engine(0, 0, false);
}

function startLevel(i) {
  sound.unlock();
  levelIdx = i;
  level = LEVELS[i]();
  terrain = new Terrain(level.lines);
  bike = new Bike(level.start.x, level.start.y, BIKES[bikeIdx]);
  renderer.setLevel(level);
  renderer.snap(bike);
  time = 0;
  running = false;
  finished = false;
  crashShownAt = 0;
  acc = 0;
  input.any = false;
  $('hud-level').textContent = `${i + 1}. ${level.name} · ${BIKES[bikeIdx].name}`;
  state = 'play';
  show(null);
}

function restart() {
  if (level) startLevel(levelIdx);
}

function pause() {
  if (state !== 'play') return;
  state = 'pause';
  show('pause');
  sound.engine(0, 0, false);
}

function resume() {
  if (state !== 'pause') return;
  state = 'play';
  last = performance.now();
  show(null);
}

function toast(text, dur = 1.2) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  toastTimer = dur;
}

function finish() {
  finished = true;
  sound.finish();
  const prev = save.best[levelIdx];
  const record = prev == null || time < prev;
  if (record) save.best[levelIdx] = time;
  save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, levelIdx + 2));
  persist();
  const st = stars(levelIdx, time);
  setTimeout(() => {
    state = 'result';
    $('result-title').textContent = 'Finišas!';
    $('result-stars').innerHTML = '★'.repeat(st) + `<span class="off">${'★'.repeat(3 - st)}</span>`;
    const par = level.par;
    $('result-text').innerHTML =
      `Laikas: <b>${fmt(time)} s</b>${record ? ' · naujas rekordas!' : ` · rekordas ${fmt(prev)} s`}<br>` +
      `★★ iki ${fmt(par)} s · ★★★ iki ${fmt(par * 0.85)} s` +
      (bike.flips ? `<br>Salto: ${bike.flips}` : '');
    const hasNext = levelIdx + 1 < LEVELS.length;
    $('btn-next').classList.toggle('hidden', !hasNext);
    if (!hasNext) $('result-text').innerHTML += '<br><b>Įveikei visas trasas! 🏆</b>';
    show('result');
    sound.engine(0, 0, false);
  }, 900);
}

// ------------------------------------------------------------ wiring

input.onAction = (a) => {
  if (a === 'restart' && (state === 'play' || state === 'result' || state === 'pause')) restart();
  if (a === 'pause') state === 'play' ? pause() : state === 'pause' ? resume() : null;
  if (a === 'mute') sound.setMuted(!sound.muted);
};

$('btn-pause').addEventListener('click', pause);
$('btn-restart').addEventListener('click', restart);
$('btn-resume').addEventListener('click', resume);
$('btn-pause-restart').addEventListener('click', restart);
$('btn-pause-menu').addEventListener('click', toMenu);
$('btn-retry').addEventListener('click', restart);
$('btn-result-menu').addEventListener('click', toMenu);
$('btn-next').addEventListener('click', () => startLevel(levelIdx + 1));
$('btn-help').addEventListener('click', () => show('help'));
$('btn-sound').addEventListener('click', () => {
  sound.unlock();
  sound.setMuted(!sound.muted);
  buildMenu();
});
document.querySelectorAll('[data-close]').forEach((b) =>
  b.addEventListener('click', () => (state === 'menu' ? show('menu') : show(null)))
);
// tap anywhere to retry after a crash
canvas.addEventListener('pointerdown', () => {
  if (state === 'play' && bike?.crashed && clock - crashShownAt > 0.6) restart();
});
window.addEventListener('resize', () => renderer.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

// ------------------------------------------------------------ loop

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) $('toast').classList.remove('show');
  }

  if (state === 'menu' && !level) {
    // attract mode: show the first track behind the menu
    level = LEVELS[0]();
    terrain = new Terrain(level.lines);
    bike = new Bike(level.start.x, level.start.y);
    renderer.setLevel(level);
    renderer.snap(bike);
  }

  if (state === 'play') {
    const ctl = input.read();
    if (!running && input.any) running = true;
    bike.input.gas = finished ? 0 : ctl.gas;
    bike.input.brake = finished ? 1 : ctl.brake;
    bike.input.lean = finished ? 0 : ctl.lean;
    acc += dt;
    while (acc >= SUBSTEP) {
      bike.step(terrain, SUBSTEP);
      acc -= SUBSTEP;
    }
    if (running && !bike.crashed && !finished) time += dt;

    for (const e of bike.events) {
      if (e.type === 'crash') {
        sound.crash();
        renderer.shake = 1;
        crashShownAt = clock;
        const h = bike.headPos();
        renderer.emit(h.x, h.y, bike.vx * 0.3, 2, '#ffd23f', 0.6, 0.06, 18);
        toast(isTouch ? 'Avarija! Bakstelk ekraną' : 'Avarija! Spausk R', 30);
      } else if (e.type === 'flip') {
        sound.flip();
        toast(e.dir === 'back' ? 'Salto atgal!' : 'Salto pirmyn!');
      } else if (e.type === 'thud') {
        sound.thud(e.v);
        renderer.shake = Math.max(renderer.shake, Math.min(0.6, e.v * 0.04));
      } else if (e.type === 'air' && e.t > 1.4) {
        toast(`Skrydis ${e.t.toFixed(1)} s`);
      }
    }
    bike.events.length = 0;
    // body hitting the ground after a crash
    if (bike.ragdoll && bike.ragdoll.impacts > 0) {
      sound.thud(Math.min(12, 4 + bike.ragdoll.impacts));
      bike.ragdoll.impacts = 0;
    }

    if (!finished && !bike.crashed && bike.x >= level.finishX) finish();
    if (!bike.crashed && bike.y < renderer.floorY + 40) bike.crash();

    // dust
    const rear = bike.wheels[0];
    if (rear.grounded && bike.input.gas && Math.random() < 0.6) {
      renderer.emit(rear.x - 0.2, rear.y - rear.r * 0.7, -2 - Math.random() * 2, 0.5, 'rgba(230,200,170,0.6)', 0.7, 0.07);
    }

    renderer.follow(bike, dt);
    renderer.updateParticles(dt);
    const rpm = Math.abs(rear.spin);
    sound.engine(rpm, bike.input.gas, !bike.crashed);

    $('hud-time').textContent = fmt(time);
    const p = Math.max(0, Math.min(1, (bike.x - level.start.x) / (level.finishX - level.start.x)));
    $('hud-progress-bar').style.width = `${p * 100}%`;
  } else if (state === 'menu') {
    // slow camera pan over the track
    renderer.cam.x = level.start.x + 12 + Math.sin(clock * 0.15) * 30 + 30;
    renderer.cam.y = terrain.heightAt(renderer.cam.x) + 3;
    renderer.cam.zoom = renderer.baseZoom * 0.8;
  }

  renderer.draw(bike, clock);
}

toMenu();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ?debug exposes internals for automated browser checks
if (new URLSearchParams(location.search).has('debug')) {
  window.springride = {
    get bike() {
      return bike;
    },
    get level() {
      return level;
    },
    get terrain() {
      return terrain;
    },
    startLevel,
  };
}
