import { MotoAudio } from './audio.js';

// ---------------------------------------------------------------------------
// World constants (world units: ~286 units per metre)
// ---------------------------------------------------------------------------
const STORAGE_KEY = 'traffic_rider_best_score';
const SEG_LEN = 200;            // length of one road segment
const ROAD_W = 2000;            // half-width of the road; x = ±1 is the road edge
const DRAW = 340;               // segments drawn ahead
const CAM_H = 430;              // rider eye height
const CAM_DEPTH = 1 / Math.tan((100 / 2) * Math.PI / 180);
const U = 79.4;                 // world units per second for 1 km/h
const UNITS_PER_KM = 286000;
const MAX_KMH = 250;
const BOOST_KMH = 320;
const OFFROAD_KMH = 85;
const LANES = [-0.75, -0.25, 0.25, 0.75];
const BIKE_HW = 0.055;          // bike half-width (normalised)
const BIKE_Z0 = -150;           // bike extent relative to camera z
const BIKE_Z1 = 330;
const NEAR_GAP = 0.13;          // edge-to-edge gap that counts as a near miss
const RAIL_X = 1.22;

const CAR_TYPES = {
  sedan: { w: 0.27, h: 400, len: 1300, kmh: [80, 140] },
  van: { w: 0.29, h: 620, len: 1500, kmh: [70, 120] },
  truck: { w: 0.36, h: 1050, len: 3600, kmh: [60, 100] },
};
const CAR_COLORS = ['#e63946', '#f1faee', '#457b9d', '#2a9d8f', '#e9c46a', '#8d99ae', '#ff7b00', '#6a4c93', '#1d3557', '#c0c0c8', '#2b2f3a'];
const TRUCK_COLORS = ['#d9dde6', '#b8c0cc', '#e9c46a', '#2a9d8f', '#9b2226'];
const SIGNS = ['EXIT 42', 'NEON CITY', 'MOTEL 24H', 'FUEL', 'NIGHT DRIVE', 'DRIVE SAFE'];
const SIGN_COLORS = ['#ff6b3d', '#38f2ff', '#ff4fd8', '#ffcf33'];

const FOG = [34, 16, 52];
const PAL = {
  grass: [[10, 13, 26], [13, 17, 32]],
  rumble: [[255, 107, 61], [228, 232, 245]],
  road: [[27, 30, 44], [31, 34, 49]],
  lane: [205, 212, 230],
  edge: [56, 242, 255],
  rail: [58, 65, 85],
  railTop: [255, 107, 61],
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const fogMix = (c, f) =>
  `rgb(${(c[0] + (FOG[0] - c[0]) * f) | 0},${(c[1] + (FOG[1] - c[1]) * f) | 0},${(c[2] + (FOG[2] - c[2]) * f) | 0})`;

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => clamp(Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt), 0, 255);
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

// Endless, deterministic road shape.
function curveAt(i) {
  const ramp = clamp((i - 40) / 200, 0, 1);
  const a = Math.sin(i * 0.0061) + 0.6 * Math.sin(i * 0.0173 + 1.3);
  const t = Math.max(0, Math.abs(a) - 0.45);
  return Math.sign(a) * t * 3.2 * ramp;
}

function hillAt(i) {
  const ramp = clamp(i / 300, 0, 1);
  return ramp * (2200 * Math.sin(i * 0.0043) * Math.sin(i * 0.0011 + 0.8) + 500 * Math.sin(i * 0.017));
}

// ---------------------------------------------------------------------------
class TrafficRider {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new MotoAudio();

    const $ = (id) => document.getElementById(id);
    this.el = {
      hud: $('hud'), score: $('score-val'), dist: $('dist-val'),
      comboPill: $('combo-pill'), combo: $('combo-val'),
      mute: $('mute-btn'), pause: $('pause-btn'),
      speed: $('speed-val'), boost: $('boost-fill'), callout: $('callout'),
      title: $('title-screen'), bestTitle: $('best-score-title'), start: $('start-btn'),
      pauseScreen: $('pause-screen'), resume: $('resume-btn'), restart: $('restart-btn'),
      end: $('end-screen'), finalScore: $('final-score'), finalDist: $('final-dist'),
      record: $('new-record-badge'), retry: $('retry-btn'),
    };

    this.best = Number(localStorage.getItem(STORAGE_KEY) || 0);
    this.el.bestTitle.textContent = this.best.toLocaleString();

    this.keys = new Set();
    this.segs = Array.from({ length: DRAW }, () => ({
      vis: false, drawn: false, clip: 0, sx1: 0, sy1: 0, w1: 0, k1: 0, sx2: 0, sy2: 0, w2: 0, k2: 0,
    }));
    this.stars = Array.from({ length: 150 }, () => ({
      x: Math.random(), y: Math.random() * 0.95, r: Math.random() * 1.3 + 0.3, a: Math.random() * 0.6 + 0.25,
    }));

    this.state = 'title';
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.bindInput();
    this.reset();
    this.kmh = 120;

    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  // -------------------------------------------------------------------------
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.canvas.width = Math.floor(this.W * dpr);
    this.canvas.height = Math.floor(this.H * dpr);
    this.dpr = dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.buildSkyline();
  }

  buildSkyline() {
    const make = (w, h, color, windows, minH, maxH, density) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      let x = 0;
      while (x < w) {
        const bw = rand(28, 90);
        const bh = rand(minH, maxH) * h;
        g.fillStyle = color;
        g.fillRect(x, h - bh, bw, bh);
        if (Math.random() < 0.25) g.fillRect(x + bw * 0.45, h - bh - 14, 2, 14);
        if (windows) {
          for (let wy = h - bh + 6; wy < h - 4; wy += 9) {
            for (let wx = x + 4; wx < x + bw - 5; wx += 8) {
              if (Math.random() < density) {
                g.fillStyle = pick(windows);
                g.fillRect(wx, wy, 3, 4);
              }
            }
          }
        }
        x += bw + rand(0, 5);
      }
      return c;
    };
    const w = Math.max(1200, Math.ceil(this.W * 1.5));
    const h = Math.max(80, Math.ceil(this.H * 0.24));
    this.skyFar = make(w, h, '#1b1030', null, 0.25, 0.75, 0);
    this.skyNear = make(w, h, '#0c0a1a', ['#ffcf33', '#ff9a5a', '#38f2ff', '#f6e7c1'], 0.12, 0.55, 0.16);
  }

  bindInput() {
    const GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];
    window.addEventListener('keydown', (e) => {
      if (GAME_KEYS.includes(e.code)) e.preventDefault();
      this.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.state === 'play') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
      } else if (e.code === 'KeyM') {
        this.toggleMute();
      } else if (e.code === 'Enter' || e.code === 'Space') {
        if (this.state === 'title' || this.state === 'over') this.startGame();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      if (this.state === 'play') this.pauseGame();
    });

    this.el.start.addEventListener('click', () => this.startGame());
    this.el.retry.addEventListener('click', () => this.startGame());
    this.el.restart.addEventListener('click', () => this.startGame());
    this.el.resume.addEventListener('click', () => this.resumeGame());
    this.el.pause.addEventListener('click', () => {
      if (this.state === 'play') this.pauseGame();
      else if (this.state === 'paused') this.resumeGame();
    });
    this.el.mute.addEventListener('click', () => this.toggleMute());
  }

  key(...codes) { return codes.some((c) => this.keys.has(c)); }

  // -------------------------------------------------------------------------
  reset() {
    this.pos = 0;
    this.kmh = 0;
    this.px = 0.25;
    this.lean = 0;
    this.roll = 0;
    this.boost = 1;
    this.boosting = false;
    this.wheelie = 0;
    this.score = 0;
    this.dist = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.calloutTimer = 0;
    this.overtakes = 0;
    this.shake = 0;
    this.flash = 0;
    this.crashTimer = 0;
    this.crashSpin = 1;
    this.crashDrop = 0;
    this.skyOffset = 0;
    this.time = 0;
    this.apLane = 2;
    this.cars = [];
    this.fillTraffic(true);
    this.el.comboPill.classList.add('hidden');
    this.el.callout.classList.add('hidden');
  }

  startGame() {
    this.state = 'play';
    this.reset();
    this.kmh = 40;
    this.keys.clear();
    this.el.title.classList.add('hidden');
    this.el.end.classList.add('hidden');
    this.el.pauseScreen.classList.add('hidden');
    this.el.hud.classList.remove('hidden');
    this.audio.startEngine();
    this.updateHud();
  }

  pauseGame() {
    this.state = 'paused';
    this.el.pauseScreen.classList.remove('hidden');
    this.el.pause.textContent = 'RESUME';
    this.audio.stopEngine();
  }

  resumeGame() {
    this.state = 'play';
    this.keys.clear();
    this.el.pauseScreen.classList.add('hidden');
    this.el.pause.textContent = 'PAUSE';
    this.audio.startEngine();
    this.last = performance.now();
  }

  toggleMute() {
    const muted = this.audio.toggleMute();
    this.el.mute.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
    this.el.mute.classList.toggle('active', !muted);
    if (!muted && this.state === 'play') this.audio.startEngine();
  }

  crash(car) {
    this.state = 'crash';
    this.crashTimer = 0;
    this.crashSpin = Math.sign(this.px - car.x) || 1;
    this.shake = 1.2;
    this.flash = 1;
    this.audio.stopEngine();
    this.audio.crash();
    this.el.comboPill.classList.add('hidden');
  }

  endGame() {
    this.state = 'over';
    const score = Math.floor(this.score);
    const record = score > this.best;
    if (record) {
      this.best = score;
      localStorage.setItem(STORAGE_KEY, String(score));
    }
    this.el.finalScore.textContent = score.toLocaleString();
    this.el.finalDist.textContent = `${(this.dist / UNITS_PER_KM).toFixed(1)} km`;
    this.el.record.classList.toggle('hidden', !record);
    this.el.bestTitle.textContent = this.best.toLocaleString();
    this.el.hud.classList.add('hidden');
    this.el.end.classList.remove('hidden');
  }

  // -------------------------------------------------------------------------
  // Traffic
  // -------------------------------------------------------------------------
  difficulty() { return clamp(this.dist / UNITS_PER_KM / 8, 0, 1); }

  desiredCars() { return Math.round(10 + this.difficulty() * 16); }

  spawnCar(initial) {
    const roll = Math.random();
    const type = roll < 0.62 ? 'sedan' : roll < 0.84 ? 'van' : 'truck';
    const T = CAR_TYPES[type];
    for (let attempt = 0; attempt < 8; attempt++) {
      const lane = Math.floor(Math.random() * LANES.length);
      const x = LANES[lane];
      const z = initial
        ? this.pos + rand(2500, DRAW * SEG_LEN)
        : this.pos + rand(0.82, 1) * DRAW * SEG_LEN;
      const blocked = this.cars.some(
        (c) => Math.abs(c.x - x) < 0.3 && z < c.z + c.len + 2200 && z + T.len + 2200 > c.z,
      );
      if (blocked) continue;
      const color = type === 'truck' ? pick(TRUCK_COLORS) : pick(CAR_COLORS);
      const kmh = rand(T.kmh[0], T.kmh[1]);
      this.cars.push({
        type, lane, x, tx: x, z, len: T.len, w: T.w, h: T.h,
        kmh, baseKmh: kmh, color,
        dark: shade(color, -0.35), darker: shade(color, -0.6), light: shade(color, 0.25),
        passed: false, minGap: Infinity, signal: 0, signalDir: 0, braking: false,
      });
      return true;
    }
    return false;
  }

  fillTraffic(initial) {
    const want = this.desiredCars();
    let guard = initial ? 40 : 1;
    while (this.cars.length < want && guard-- > 0) this.spawnCar(initial);
  }

  updateTraffic(dt) {
    const pz0 = this.pos + BIKE_Z0;
    const d = this.difficulty();
    const riderActive = this.state === 'play' || this.state === 'title';

    for (const c of this.cars) {
      // Follow the vehicle ahead in the same lane.
      let target = c.baseKmh;
      let leadGap = Infinity;
      let lead = null;
      for (const o of this.cars) {
        if (o === c || Math.abs(o.x - c.x) > 0.3 || o.z <= c.z) continue;
        const gap = o.z - (c.z + c.len);
        if (gap < leadGap) { leadGap = gap; lead = o; }
      }
      if (lead && leadGap < 2500) target = Math.min(target, lead.kmh - (leadGap < 900 ? 15 : 0));

      // Don't rear-end the rider.
      if (riderActive && Math.abs(c.x - this.px) < 0.3 && c.z + c.len < pz0) {
        const gap = pz0 - (c.z + c.len);
        if (gap < 2500) target = Math.min(target, this.kmh - (gap < 900 ? 15 : 3));
      }

      target = Math.max(0, target);
      c.braking = target < c.kmh - 3;
      c.kmh += clamp(target - c.kmh, -70 * dt, 25 * dt);

      // Occasional signalled lane changes (never right next to the rider).
      const nearRider = c.z - this.pos < 3500 && c.z + c.len > this.pos - 1000;
      if (c.tx === c.x && c.signal <= 0 && !nearRider && Math.random() < dt * (0.03 + d * 0.1)) {
        const nl = c.lane + (Math.random() < 0.5 ? -1 : 1);
        if (nl >= 0 && nl < LANES.length) {
          const free = !this.cars.some(
            (o) => o !== c && Math.abs(o.x - LANES[nl]) < 0.3 && o.z < c.z + c.len + 2000 && o.z + o.len > c.z - 2000,
          );
          if (free) {
            c.lane = nl;
            c.tx = LANES[nl];
            c.signalDir = Math.sign(c.tx - c.x);
            c.signal = 1;
          }
        }
      }
      if (c.signal > 0) {
        c.signal -= dt;
      } else if (c.x !== c.tx) {
        const step = 0.35 * dt;
        c.x = Math.abs(c.tx - c.x) <= step ? c.tx : c.x + Math.sign(c.tx - c.x) * step;
      }

      c.z += c.kmh * U * dt;
    }

    const far = this.pos + DRAW * SEG_LEN + 3000;
    this.cars = this.cars.filter((c) => c.z + c.len > this.pos - 2000 && c.z < far);
    if (this.state === 'play' || this.state === 'title') this.fillTraffic(false);
  }

  // -------------------------------------------------------------------------
  // Rider
  // -------------------------------------------------------------------------
  updatePlay(dt) {
    const left = this.key('ArrowLeft', 'KeyA');
    const right = this.key('ArrowRight', 'KeyD');
    const throttle = this.key('ArrowUp', 'KeyW');
    const brake = this.key('ArrowDown', 'KeyS');
    const boostKey = this.key('Space', 'ShiftLeft', 'ShiftRight');

    const steer = (right ? 1 : 0) - (left ? 1 : 0);
    this.lean += (steer - this.lean) * Math.min(1, dt * 5);

    this.boosting = boostKey && this.boost > 0.02 && this.kmh > 40 && !brake;
    this.boost = this.boosting ? Math.max(0, this.boost - dt * 0.32) : Math.min(1, this.boost + dt * 0.035);
    this.wheelie += ((this.boosting ? 1 : 0) - this.wheelie) * Math.min(1, dt * 4);

    const offroad = Math.abs(this.px) > 1.02;
    let cap = this.boosting ? BOOST_KMH : MAX_KMH;
    if (offroad) cap = OFFROAD_KMH;

    let acc;
    if (throttle || this.boosting) acc = (this.boosting ? 80 : 52) * (1 - 0.55 * Math.min(1, this.kmh / cap));
    else acc = -(14 + this.kmh * 0.06);
    if (brake) acc = -150;
    if (this.kmh > cap) acc = Math.min(acc, offroad ? -140 : -45);
    const before = this.kmh;
    this.kmh = clamp(this.kmh + acc * dt, 0, BOOST_KMH + 10);
    if (acc > 0 && before <= cap && this.kmh > cap) this.kmh = cap;

    const sp = this.kmh / MAX_KMH;
    const base = Math.floor(this.pos / SEG_LEN);
    this.px += this.lean * dt * 1.5 * clamp(0.35 + sp, 0.35, 1.3);
    this.px -= dt * 2 * sp * sp * curveAt(base) * 0.15;

    const railLimit = RAIL_X - 0.09;
    if (Math.abs(this.px) > railLimit) {
      this.px = Math.sign(this.px) * railLimit;
      this.kmh = Math.max(0, this.kmh - 90 * dt);
      this.shake = Math.max(this.shake, 0.35);
    }
    if (offroad && this.kmh > 20) this.shake = Math.max(this.shake, 0.08 + 0.2 * sp);

    const move = this.kmh * U * dt;
    this.pos += move;
    this.dist += move;
    this.skyOffset += curveAt(base) * sp * dt * 40;
    this.score += this.kmh * dt * 0.08 * (this.kmh > 180 ? 2 : 1);

    const rollTarget = -this.lean * 0.14 * clamp(sp * 1.5, 0.2, 1);
    this.roll += (rollTarget - this.roll) * Math.min(1, dt * 6);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
        this.el.comboPill.classList.add('hidden');
      }
    }

    this.checkTraffic();
    this.audio.updateEngine(Math.min(1.3, sp), this.boosting);
  }

  checkTraffic() {
    const pz0 = this.pos + BIKE_Z0;
    const pz1 = this.pos + BIKE_Z1;
    for (const c of this.cars) {
      if (c.z < pz1 && c.z + c.len > pz0) {
        const gap = Math.abs(c.x - this.px) - (c.w / 2 + BIKE_HW);
        if (gap < 0) { this.crash(c); return; }
        c.minGap = Math.min(c.minGap, gap);
      } else if (!c.passed && c.z + c.len <= pz0) {
        c.passed = true;
        this.overtakes++;
        this.score += 20;
        if (c.minGap < NEAR_GAP && this.kmh > 100) this.nearMiss();
      }
    }
  }

  nearMiss() {
    this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
    this.comboTimer = 3.5;
    const pts = 150 * this.combo;
    this.score += pts;
    this.boost = Math.min(1, this.boost + 0.18);
    this.audio.nearMiss();
    this.el.callout.textContent = this.combo > 1 ? `NEAR MISS x${this.combo}! +${pts}` : `NEAR MISS! +${pts}`;
    this.el.callout.classList.remove('hidden');
    this.calloutTimer = 0.9;
    if (this.combo >= 2) {
      this.el.combo.textContent = `x${this.combo}`;
      this.el.comboPill.classList.remove('hidden');
    }
  }

  updateTitle(dt) {
    this.kmh = 120;
    const laneBlocked = (l, ahead) => this.cars.some(
      (c) => Math.abs(c.x - LANES[l]) < 0.25 && c.z + c.len > this.pos - 1500 && c.z - this.pos < ahead,
    );
    if (laneBlocked(this.apLane, 6000)) {
      const options = [this.apLane - 1, this.apLane + 1].filter((l) => l >= 0 && l < LANES.length && !laneBlocked(l, 7000));
      if (options.length) this.apLane = pick(options);
    }
    const steer = clamp((LANES[this.apLane] - this.px) * 4, -1, 1);
    this.lean += (steer - this.lean) * Math.min(1, dt * 4);
    this.px += this.lean * dt * 0.9;
    const sp = this.kmh / MAX_KMH;
    const base = Math.floor(this.pos / SEG_LEN);
    this.pos += this.kmh * U * dt;
    this.skyOffset += curveAt(base) * sp * dt * 40;
    this.roll += (-this.lean * 0.1 - this.roll) * Math.min(1, dt * 6);
    this.wheelie *= 0.9;
  }

  updateCrash(dt) {
    this.crashTimer += dt;
    this.kmh = Math.max(0, this.kmh - this.kmh * 3 * dt - 30 * dt);
    this.pos += this.kmh * U * dt;
    this.roll = clamp(this.roll + this.crashSpin * dt * 1.6, -1.1, 1.1);
    this.crashDrop = Math.min(300, this.crashDrop + dt * 260);
    this.wheelie *= 0.9;
    if (this.crashTimer > 1.6) this.endGame();
  }

  updateHud() {
    this.el.score.textContent = Math.floor(this.score).toLocaleString();
    this.el.dist.textContent = `${(this.dist / UNITS_PER_KM).toFixed(1)} km`;
    this.el.speed.textContent = Math.round(this.kmh);
    this.el.boost.style.width = `${(this.boost * 100).toFixed(1)}%`;
  }

  // -------------------------------------------------------------------------
  loop(t) {
    const dt = Math.min(0.033, Math.max(0, (t - this.last) / 1000));
    this.last = t;

    if (this.state === 'play') this.updatePlay(dt);
    else if (this.state === 'title') this.updateTitle(dt);
    else if (this.state === 'crash') this.updateCrash(dt);

    if (this.state !== 'paused' && this.state !== 'over') {
      this.time += dt;
      this.updateTraffic(dt);
      this.shake = Math.max(0, this.shake - dt * 1.5);
      this.flash = Math.max(0, this.flash - dt * 1.8);
      if (this.calloutTimer > 0) {
        this.calloutTimer -= dt;
        if (this.calloutTimer <= 0) this.el.callout.classList.add('hidden');
      }
    }
    if (this.state === 'play' || this.state === 'crash') this.updateHud();

    this.render();
    requestAnimationFrame((nt) => this.loop(nt));
  }

  // -------------------------------------------------------------------------
  // Rendering
  // -------------------------------------------------------------------------
  render() {
    const { ctx, W, H } = this;
    const horizon = H * 0.47 + this.wheelie * H * 0.06;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#05060d';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    if (this.shake > 0) ctx.translate(rand(-1, 1) * this.shake * 9, rand(-1, 1) * this.shake * 9);
    const pivotY = H * 0.85;
    ctx.translate(W / 2, pivotY);
    ctx.rotate(this.roll);
    const zoom = 1 + Math.abs(this.roll) * 0.9;
    ctx.scale(zoom, zoom);
    ctx.translate(-W / 2, -pivotY);

    this.drawSky(horizon);
    this.drawWorld(horizon);
    ctx.restore();

    this.drawScreenFx(horizon);
    this.drawCockpit();

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 70, 70, ${this.flash * 0.55})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  drawSky(horizon) {
    const { ctx, W, H } = this;
    const g = ctx.createLinearGradient(0, -H * 0.5, 0, horizon);
    g.addColorStop(0, '#02030a');
    g.addColorStop(0.6, '#120a26');
    g.addColorStop(1, '#3d1848');
    ctx.fillStyle = g;
    ctx.fillRect(-W, -H, W * 3, horizon + H);

    // Stars
    const span = W * 1.6;
    for (const s of this.stars) {
      let x = (s.x * span - this.skyOffset * 0.08) % span;
      if (x < 0) x += span;
      x -= W * 0.3;
      const y = s.y * horizon * 0.9 - H * 0.15;
      ctx.globalAlpha = s.a * (0.7 + 0.3 * Math.sin(this.time * 2 + s.x * 40));
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, s.r, s.r);
    }
    ctx.globalAlpha = 1;

    // Moon
    let mx = (W * 0.78 - this.skyOffset * 0.15) % (W * 1.6);
    if (mx < -W * 0.3) mx += W * 1.6;
    const my = horizon * 0.32;
    const mg = ctx.createRadialGradient(mx, my, 4, mx, my, 90);
    mg.addColorStop(0, 'rgba(255, 220, 240, 0.35)');
    mg.addColorStop(1, 'rgba(255, 220, 240, 0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - 90, my - 90, 180, 180);
    ctx.fillStyle = '#f7e9f2';
    ctx.beginPath();
    ctx.arc(mx, my, 26, 0, Math.PI * 2);
    ctx.fill();

    // Skyline layers
    const layer = (img, factor) => {
      const w = img.width;
      let off = (-this.skyOffset * factor) % w;
      if (off > 0) off -= w;
      const y = horizon - img.height + 2;
      for (let x = off - w; x < W * 2; x += w) ctx.drawImage(img, x, y);
    };
    layer(this.skyFar, 0.35);
    layer(this.skyNear, 0.7);

    // Horizon haze
    const hz = ctx.createLinearGradient(0, horizon - 40, 0, horizon + 4);
    hz.addColorStop(0, 'rgba(255, 90, 140, 0)');
    hz.addColorStop(1, 'rgba(255, 90, 140, 0.18)');
    ctx.fillStyle = hz;
    ctx.fillRect(-W, horizon - 40, W * 3, 44);

    // Ground fill under everything
    ctx.fillStyle = fogMix(PAL.grass[0], 0.6);
    ctx.fillRect(-W, horizon, W * 3, H * 2);
  }

  drawWorld(horizon) {
    const { ctx, W, H } = this;
    const k = Math.max(W, H * 1.25) / 2;
    const base = Math.floor(this.pos / SEG_LEN);
    const pct = (this.pos % SEG_LEN) / SEG_LEN;
    const camY = CAM_H - this.crashDrop + lerp(hillAt(base), hillAt(base + 1), pct);
    const pxw = this.px * ROAD_W;

    let x = 0;
    let dx = -curveAt(base) * pct;
    let maxy = H * 2;

    // ---- Road pass: near to far, clipped against hill crests ----
    for (let n = 0; n < DRAW; n++) {
      const i = base + n;
      const seg = this.segs[n];
      const z1 = i * SEG_LEN - this.pos;
      const z2 = z1 + SEG_LEN;
      const X1 = x - pxw;
      const X2 = x + dx - pxw;
      x += dx;
      dx += curveAt(i);

      seg.vis = false;
      seg.drawn = false;
      seg.clip = maxy;
      if (z1 <= 10) continue;

      const s1 = (CAM_DEPTH / z1) * k;
      const s2 = (CAM_DEPTH / z2) * k;
      seg.k1 = s1; seg.k2 = s2;
      seg.sx1 = W / 2 + s1 * X1; seg.sy1 = horizon - s1 * (hillAt(i) - camY); seg.w1 = s1 * ROAD_W;
      seg.sx2 = W / 2 + s2 * X2; seg.sy2 = horizon - s2 * (hillAt(i + 1) - camY); seg.w2 = s2 * ROAD_W;
      seg.vis = true;

      if (seg.sy2 >= seg.sy1 || seg.sy2 >= maxy) continue;
      seg.drawn = true;
      this.drawSegment(seg, i, Math.pow(n / DRAW, 1.5));
      maxy = seg.sy2;
    }

    // ---- Bucket cars by segment ----
    const buckets = new Map();
    for (const c of this.cars) {
      const n = Math.floor(c.z / SEG_LEN) - base;
      if (n < 1 || n >= DRAW) continue;
      if (!buckets.has(n)) buckets.set(n, []);
      buckets.get(n).push(c);
    }

    // ---- Sprite pass: far to near ----
    for (let n = DRAW - 1; n >= 1; n--) {
      const seg = this.segs[n];
      if (!seg.vis) continue;
      const i = base + n;
      const f = Math.pow(n / DRAW, 1.5);
      const alpha = clamp(1 - Math.pow(n / DRAW, 2.2), 0, 1);

      this.drawRails(seg, f);

      if (i % 24 === 0) {
        this.drawLamp(seg, 1.32, alpha);
        this.drawLamp(seg, -1.32, alpha);
      }
      if (i % 6 === 0) {
        this.drawPost(seg, 1.1, alpha);
        this.drawPost(seg, -1.1, alpha);
      }
      if (i % 220 === 110) this.drawSign(seg, i, alpha);

      const list = buckets.get(n);
      if (list) {
        list.sort((a, b) => b.z - a.z);
        for (const c of list) {
          const t = (c.z % SEG_LEN) / SEG_LEN;
          const sc = lerp(seg.k1, seg.k2, t);
          const cx = lerp(seg.sx1, seg.sx2, t) + sc * c.x * ROAD_W;
          const by = lerp(seg.sy1, seg.sy2, t);
          this.withClip(seg, by - c.h * sc, () => this.drawCar(c, cx, by, sc, alpha));
        }
      }
    }
  }

  // Draws fn() clipped to the region above the nearest hill crest.
  withClip(seg, topY, fn) {
    if (topY >= seg.clip) return;
    if (seg.sy1 <= seg.clip) { fn(); return; }
    const { ctx, W, H } = this;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-W, -H * 2, W * 3, seg.clip + H * 2);
    ctx.clip();
    fn();
    ctx.restore();
  }

  poly(x1, y1, w1, x2, y2, w2, color) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1 - w1, y1);
    ctx.lineTo(x1 + w1, y1);
    ctx.lineTo(x2 + w2, y2);
    ctx.lineTo(x2 - w2, y2);
    ctx.closePath();
    ctx.fill();
  }

  drawSegment(seg, i, f) {
    const { ctx, W } = this;
    const alt = (i >> 2) & 1;
    const { sx1, sx2, w1, w2 } = seg;
    const y1 = seg.sy1 + 0.6;
    const y2 = seg.sy2;

    ctx.fillStyle = fogMix(PAL.grass[alt], f);
    ctx.fillRect(-W, y2, W * 3, y1 - y2);

    this.poly(sx1, y1, w1 * 1.1, sx2, y2, w2 * 1.1, fogMix(PAL.rumble[alt], f));
    this.poly(sx1, y1, w1, sx2, y2, w2, fogMix(PAL.road[alt], f));

    const line = (u, half, color) =>
      this.poly(sx1 + u * w1, y1, half * w1, sx2 + u * w2, y2, half * w2, color);

    const edge = fogMix(PAL.edge, f);
    line(-0.95, 0.016, edge);
    line(0.95, 0.016, edge);
    if (alt === 0) {
      const lane = fogMix(PAL.lane, f);
      line(-0.5, 0.011, lane);
      line(0, 0.011, lane);
      line(0.5, 0.011, lane);
    }
  }

  drawRails(seg, f) {
    if (!seg.drawn && seg.sy1 > seg.clip + 200) return;
    const ctx = this.ctx;
    const railH = 110;
    for (const side of [-1, 1]) {
      const x1 = seg.sx1 + side * RAIL_X * seg.w1;
      const x2 = seg.sx2 + side * RAIL_X * seg.w2;
      const t1 = seg.sy1 - railH * seg.k1;
      const t2 = seg.sy2 - railH * seg.k2;
      this.withClip(seg, Math.min(t1, t2), () => {
        ctx.fillStyle = fogMix(PAL.rail, f);
        ctx.beginPath();
        ctx.moveTo(x1, seg.sy1 - railH * 0.35 * seg.k1);
        ctx.lineTo(x1, t1);
        ctx.lineTo(x2, t2);
        ctx.lineTo(x2, seg.sy2 - railH * 0.35 * seg.k2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = fogMix(PAL.railTop, f);
        ctx.beginPath();
        ctx.moveTo(x1, t1);
        ctx.lineTo(x1, t1 + railH * 0.18 * seg.k1);
        ctx.lineTo(x2, t2 + railH * 0.18 * seg.k2);
        ctx.lineTo(x2, t2);
        ctx.closePath();
        ctx.fill();
      });
    }
  }

  drawPost(seg, ox, alpha) {
    const sc = seg.k1;
    const h = 260 * sc;
    if (h < 1.5) return;
    const cx = seg.sx1 + sc * ox * ROAD_W;
    const by = seg.sy1;
    const w = Math.max(1, 34 * sc);
    this.withClip(seg, by - h, () => {
      const ctx = this.ctx;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#c9ced9';
      ctx.fillRect(cx - w / 2, by - h, w, h);
      ctx.fillStyle = '#ff8a3d';
      ctx.fillRect(cx - w / 2, by - h, w, h * 0.22);
      ctx.globalAlpha = 1;
    });
  }

  drawLamp(seg, ox, alpha) {
    const sc = seg.k1;
    const ph = 2700 * sc;
    if (ph < 3) return;
    const side = Math.sign(ox);
    const cx = seg.sx1 + sc * ox * ROAD_W;
    const by = seg.sy1;
    const armX = cx - side * 620 * sc;
    const armY = by - ph - 90 * sc;
    this.withClip(seg, armY - 400 * sc, () => {
      const ctx = this.ctx;
      ctx.globalAlpha = alpha;
      const pw = Math.max(1, 46 * sc);
      ctx.fillStyle = '#262b3d';
      ctx.fillRect(cx - pw / 2, by - ph, pw, ph);
      ctx.strokeStyle = '#262b3d';
      ctx.lineWidth = Math.max(1, pw * 0.8);
      ctx.beginPath();
      ctx.moveTo(cx, by - ph);
      ctx.lineTo(armX, armY);
      ctx.stroke();
      ctx.fillStyle = '#ffe2b0';
      ctx.fillRect(armX - 90 * sc, armY - 10 * sc, 180 * sc, Math.max(1, 34 * sc));

      ctx.globalCompositeOperation = 'lighter';
      const r = 480 * sc;
      const g = ctx.createRadialGradient(armX, armY, 0, armX, armY, r);
      g.addColorStop(0, 'rgba(255, 196, 130, 0.55)');
      g.addColorStop(1, 'rgba(255, 196, 130, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(armX - r, armY - r, r * 2, r * 2);

      // Pool of light on the asphalt
      const rx = 900 * sc;
      ctx.save();
      ctx.translate(armX, by);
      ctx.scale(1, 0.22);
      const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      pg.addColorStop(0, 'rgba(255, 170, 100, 0.2)');
      pg.addColorStop(1, 'rgba(255, 170, 100, 0)');
      ctx.fillStyle = pg;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    });
  }

  drawSign(seg, i, alpha) {
    const sc = seg.k1;
    const bw = 1700 * sc;
    if (bw < 4) return;
    const idx = Math.floor(i / 220);
    const side = idx % 2 === 0 ? 1 : -1;
    const cx = seg.sx1 + sc * side * 2.0 * ROAD_W;
    const by = seg.sy1;
    const bh = 620 * sc;
    const top = by - 1500 * sc;
    const color = SIGN_COLORS[idx % SIGN_COLORS.length];
    const text = SIGNS[idx % SIGNS.length];
    this.withClip(seg, top, () => {
      const ctx = this.ctx;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#1e2232';
      const pw = Math.max(1, 50 * sc);
      ctx.fillRect(cx - bw * 0.3 - pw / 2, top + bh, pw, by - top - bh);
      ctx.fillRect(cx + bw * 0.3 - pw / 2, top + bh, pw, by - top - bh);
      ctx.fillStyle = '#0b0d18';
      ctx.fillRect(cx - bw / 2, top, bw, bh);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, 26 * sc);
      ctx.strokeRect(cx - bw / 2, top, bw, bh);
      if (bw > 40) {
        ctx.fillStyle = color;
        ctx.font = `900 ${Math.floor(bh * 0.42)}px 'Segoe UI', system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, cx, top + bh / 2, bw * 0.9);
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.18;
      ctx.fillStyle = color;
      ctx.fillRect(cx - bw * 0.55, top - bh * 0.1, bw * 1.1, bh * 1.2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    });
  }

  drawCar(c, cx, by, sc, alpha) {
    const ctx = this.ctx;
    const w = c.w * ROAD_W * sc;
    const h = c.h * sc;
    if (w < 1) return;
    const x0 = cx - w / 2;
    ctx.globalAlpha = alpha;

    // Tiny far-away cars: just a silhouette and taillights.
    if (w < 7) {
      ctx.fillStyle = c.darker;
      ctx.fillRect(x0, by - h * 0.7, w, h * 0.7);
      ctx.fillStyle = '#ff2a3d';
      ctx.fillRect(x0, by - h * 0.45, Math.max(1, w * 0.25), Math.max(1, h * 0.12));
      ctx.fillRect(x0 + w * 0.75, by - h * 0.45, Math.max(1, w * 0.25), Math.max(1, h * 0.12));
      ctx.globalAlpha = 1;
      return;
    }

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, by, w * 0.6, Math.max(1, w * 0.07), 0, 0, Math.PI * 2);
    ctx.fill();

    // Visible side panel (perspective hint)
    const off = clamp((cx - this.W / 2) / (this.W / 2), -1.2, 1.2);
    const sideW = -off * w * 0.25;
    if (Math.abs(sideW) > 1) {
      const ex = off > 0 ? x0 : x0 + w;
      const topFrac = c.type === 'sedan' ? 0.56 : 0.95;
      const top = by - h * topFrac;
      ctx.fillStyle = c.darker;
      ctx.beginPath();
      ctx.moveTo(ex, by - h * 0.08);
      ctx.lineTo(ex, top);
      ctx.lineTo(ex + sideW, top + Math.abs(sideW) * 0.06);
      ctx.lineTo(ex + sideW, by - h * 0.08 - Math.abs(sideW) * 0.35);
      ctx.closePath();
      ctx.fill();
    }

    if (c.type === 'truck') this.drawTruckRear(c, x0, by, w, h);
    else if (c.type === 'van') this.drawVanRear(c, x0, by, w, h);
    else this.drawSedanRear(c, x0, by, w, h);

    // Indicator
    if ((c.signal > 0 || c.x !== c.tx) && Math.floor(this.time * 3.5) % 2 === 0) {
      const ix = c.signalDir < 0 ? x0 - w * 0.01 : x0 + w * 0.81;
      ctx.fillStyle = '#ffb020';
      ctx.fillRect(ix, by - h * (c.type === 'truck' ? 0.3 : 0.5), w * 0.2, Math.max(1, h * (c.type === 'truck' ? 0.05 : 0.08)));
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255, 176, 32, 0.3)';
      ctx.fillRect(ix - w * 0.05, by - h * 0.6, w * 0.3, h * 0.25);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }

  taillights(x0, y, w, lw, lh, braking) {
    const ctx = this.ctx;
    ctx.fillStyle = braking ? '#ff4357' : '#d1192c';
    ctx.fillRect(x0 + w * 0.03, y, lw, lh);
    ctx.fillRect(x0 + w * 0.97 - lw, y, lw, lh);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255, 40, 60, ${braking ? 0.4 : 0.2})`;
    ctx.fillRect(x0 + w * 0.03 - lw * 0.3, y - lh * 0.6, lw * 1.6, lh * 2.2);
    ctx.fillRect(x0 + w * 0.97 - lw * 1.3, y - lh * 0.6, lw * 1.6, lh * 2.2);
    ctx.globalCompositeOperation = 'source-over';
  }

  wheels(x0, by, w, h, ww) {
    const ctx = this.ctx;
    ctx.fillStyle = '#050507';
    ctx.fillRect(x0 + w * 0.06, by - h * 0.12, w * ww, h * 0.12);
    ctx.fillRect(x0 + w * (0.94 - ww), by - h * 0.12, w * ww, h * 0.12);
  }

  drawSedanRear(c, x0, by, w, h) {
    const ctx = this.ctx;
    this.wheels(x0, by, w, h, 0.16);
    ctx.fillStyle = c.color;
    ctx.fillRect(x0, by - h * 0.58, w, h * 0.48);
    ctx.fillStyle = c.dark;
    ctx.beginPath();
    ctx.moveTo(x0 + w * 0.08, by - h * 0.56);
    ctx.lineTo(x0 + w * 0.2, by - h * 0.97);
    ctx.lineTo(x0 + w * 0.8, by - h * 0.97);
    ctx.lineTo(x0 + w * 0.92, by - h * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0a0d18';
    ctx.beginPath();
    ctx.moveTo(x0 + w * 0.16, by - h * 0.6);
    ctx.lineTo(x0 + w * 0.25, by - h * 0.91);
    ctx.lineTo(x0 + w * 0.75, by - h * 0.91);
    ctx.lineTo(x0 + w * 0.84, by - h * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = c.light;
    ctx.fillRect(x0, by - h * 0.58, w, Math.max(1, h * 0.03));
    ctx.fillStyle = '#0d0f15';
    ctx.fillRect(x0 + w * 0.02, by - h * 0.22, w * 0.96, h * 0.11);
    this.taillights(x0, by - h * 0.5, w, w * 0.2, h * 0.09, c.braking);
    ctx.fillStyle = '#e8e2c8';
    ctx.fillRect(x0 + w * 0.4, by - h * 0.38, w * 0.2, h * 0.08);
  }

  drawVanRear(c, x0, by, w, h) {
    const ctx = this.ctx;
    this.wheels(x0, by, w, h, 0.15);
    ctx.fillStyle = c.color;
    ctx.fillRect(x0, by - h * 0.96, w, h * 0.86);
    ctx.fillStyle = c.light;
    ctx.fillRect(x0, by - h * 0.96, w, Math.max(1, h * 0.03));
    ctx.fillStyle = '#0a0d18';
    ctx.fillRect(x0 + w * 0.08, by - h * 0.88, w * 0.39, h * 0.26);
    ctx.fillRect(x0 + w * 0.53, by - h * 0.88, w * 0.39, h * 0.26);
    ctx.fillStyle = c.dark;
    ctx.fillRect(x0 + w * 0.495, by - h * 0.9, Math.max(1, w * 0.01), h * 0.72);
    ctx.fillStyle = '#0d0f15';
    ctx.fillRect(x0 + w * 0.01, by - h * 0.2, w * 0.98, h * 0.09);
    this.taillights(x0, by - h * 0.55, w, w * 0.08, h * 0.24, c.braking);
    ctx.fillStyle = '#e8e2c8';
    ctx.fillRect(x0 + w * 0.4, by - h * 0.3, w * 0.2, h * 0.06);
  }

  drawTruckRear(c, x0, by, w, h) {
    const ctx = this.ctx;
    ctx.fillStyle = '#050507';
    ctx.fillRect(x0 + w * 0.05, by - h * 0.1, w * 0.3, h * 0.1);
    ctx.fillRect(x0 + w * 0.65, by - h * 0.1, w * 0.3, h * 0.1);
    ctx.fillStyle = '#111318';
    ctx.fillRect(x0 + w * 0.08, by - h * 0.17, w * 0.84, h * 0.04);
    ctx.fillStyle = c.color;
    ctx.fillRect(x0, by - h, w, h * 0.8);
    ctx.fillStyle = c.dark;
    for (let r = 1; r < 6; r++) ctx.fillRect(x0, by - h + (h * 0.8 * r) / 6, w, Math.max(1, h * 0.006));
    ctx.fillRect(x0 + w * 0.495, by - h, Math.max(1, w * 0.012), h * 0.8);
    ctx.fillStyle = c.darker;
    ctx.fillRect(x0 + w * 0.2, by - h * 0.62, w * 0.03, h * 0.3);
    ctx.fillRect(x0 + w * 0.77, by - h * 0.62, w * 0.03, h * 0.3);
    // Reflective tape
    for (let s = 0; s < 8; s++) {
      ctx.fillStyle = s % 2 === 0 ? '#ff3344' : '#f2f2f2';
      ctx.fillRect(x0 + (w * s) / 8, by - h * 0.235, w / 8, Math.max(1, h * 0.03));
    }
    this.taillights(x0, by - h * 0.3, w, w * 0.1, h * 0.05, c.braking);
  }

  drawScreenFx(horizon) {
    const { ctx, W, H } = this;

    // Headlight beam
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.translate(W / 2, H * 0.78);
    ctx.scale(1.6, 0.55);
    const r = Math.max(W, H) * 0.32;
    const hg = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    hg.addColorStop(0, 'rgba(255, 240, 210, 0.13)');
    hg.addColorStop(1, 'rgba(255, 240, 210, 0)');
    ctx.fillStyle = hg;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();

    // Speed streaks
    if (this.kmh > 160 && (this.state === 'play' || this.state === 'title')) {
      const count = Math.floor((this.kmh - 160) / 5);
      ctx.strokeStyle = this.boosting ? 'rgba(255, 190, 90, 0.22)' : 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const reach = Math.max(W, H) * 0.75;
      for (let n = 0; n < count; n++) {
        const a = Math.random() * Math.PI * 2;
        const r0 = rand(0.45, 0.85) * reach;
        const len = rand(40, 130) * (this.kmh / MAX_KMH);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        ctx.moveTo(W / 2 + ca * r0, horizon + sa * r0);
        ctx.lineTo(W / 2 + ca * (r0 + len), horizon + sa * (r0 + len));
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    // Vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vg.addColorStop(1, this.boosting ? 'rgba(60, 20, 0, 0.6)' : 'rgba(0, 0, 0, 0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  drawCockpit() {
    const { ctx, W, H } = this;
    const s = Math.min(W / 1000, H / 620);
    const drop = this.state === 'crash' ? this.crashTimer * H * 0.5 : 0;

    ctx.save();
    ctx.translate(W / 2, H + this.wheelie * H * 0.05 + drop);
    ctx.rotate(this.lean * 0.05);
    ctx.scale(s, s);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Mirrors
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#1a1d28';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(side * 300, -205);
      ctx.lineTo(side * 365, -330);
      ctx.stroke();
      ctx.save();
      ctx.translate(side * 380, -352);
      ctx.rotate(side * 0.18);
      ctx.fillStyle = '#10121b';
      ctx.beginPath();
      ctx.ellipse(0, 0, 64, 37, 0, 0, Math.PI * 2);
      ctx.fill();
      const mg = ctx.createLinearGradient(0, -30, 0, 30);
      mg.addColorStop(0, '#30385a');
      mg.addColorStop(1, '#090b14');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 55, 29, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-34, -12);
      ctx.lineTo(-6, -22);
      ctx.stroke();
      ctx.restore();
    }

    // Handlebar
    ctx.strokeStyle = '#1f2330';
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.moveTo(-470, -150);
    ctx.quadraticCurveTo(0, -250, 470, -150);
    ctx.stroke();
    ctx.strokeStyle = '#3d4459';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-460, -160);
    ctx.quadraticCurveTo(0, -260, 460, -160);
    ctx.stroke();

    // Levers and grips
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#8c93a8';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(side * 330, -205);
      ctx.lineTo(side * 470, -190);
      ctx.stroke();
      ctx.save();
      ctx.translate(side * 470, -150);
      ctx.rotate(side * 0.22);
      ctx.fillStyle = '#0c0e15';
      ctx.fillRect(-60, -24, 120, 48);
      ctx.fillStyle = '#1c2030';
      for (let r = -48; r < 60; r += 16) ctx.fillRect(r, -24, 6, 48);
      ctx.restore();
    }

    // Dash / triple clamp
    ctx.fillStyle = '#131621';
    ctx.beginPath();
    ctx.moveTo(-220, 20);
    ctx.lineTo(-175, -205);
    ctx.quadraticCurveTo(0, -265, 175, -205);
    ctx.lineTo(220, 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ff6b3d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-175, -205);
    ctx.quadraticCurveTo(0, -265, 175, -205);
    ctx.stroke();

    // Tach / speed gauge
    const gx = 0;
    const gy = -138;
    ctx.fillStyle = '#05060c';
    ctx.beginPath();
    ctx.arc(gx, gy, 80, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2c3247';
    ctx.lineWidth = 8;
    ctx.stroke();
    const a0 = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    ctx.lineWidth = 3;
    for (let t = 0; t <= 10; t++) {
      const a = a0 + (sweep * t) / 10;
      ctx.strokeStyle = t >= 8 ? '#ff4757' : '#9aa6c4';
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(a) * 62, gy + Math.sin(a) * 62);
      ctx.lineTo(gx + Math.cos(a) * 72, gy + Math.sin(a) * 72);
      ctx.stroke();
    }
    const v = clamp(this.kmh / BOOST_KMH, 0, 1);
    const na = a0 + sweep * v;
    ctx.strokeStyle = this.boosting ? '#ffcf33' : '#ff6b3d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(na) * 60, gy + Math.sin(na) * 60);
    ctx.stroke();
    ctx.fillStyle = '#2c3247';
    ctx.beginPath();
    ctx.arc(gx, gy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eef6ff';
    ctx.font = "900 28px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.round(this.kmh)), gx, gy + 36);

    // Indicator lamps
    const lamp = (x, on, color) => {
      ctx.fillStyle = on ? color : '#1c2030';
      ctx.beginPath();
      ctx.arc(x, -95, 9, 0, Math.PI * 2);
      ctx.fill();
    };
    lamp(-112, this.boosting, '#ffcf33');
    lamp(112, this.combo >= 2, '#4dff9b');
    lamp(-140, Math.abs(this.px) > 1.02, '#ff4757');

    ctx.restore();
  }
}

new TrafficRider();
