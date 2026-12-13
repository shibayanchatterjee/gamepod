import { GolfAudio } from './audio.js';

const W = 900;
const H = 540;
const PAD = 32;
const BALL_R = 9;
const CUP_R = 14;
const STORAGE_KEY = 'neon_golf_best_score';
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

const HOLES = [
  {
    par: 2,
    tee: { x: 140, y: 270 },
    cup: { x: 760, y: 270 },
    walls: [{ x: 430, y: 210, w: 28, h: 120 }],
    bumpers: [], sand: [], water: [], boosts: [],
  },
  {
    par: 2,
    tee: { x: 130, y: 420 },
    cup: { x: 760, y: 120 },
    walls: [
      { x: 320, y: 220, w: 30, h: 288 },
      { x: 560, y: 32, w: 30, h: 280 },
    ],
    bumpers: [], sand: [], water: [], boosts: [],
  },
  {
    par: 3,
    tee: { x: 130, y: 270 },
    cup: { x: 770, y: 270 },
    walls: [
      { x: 360, y: 32, w: 26, h: 185 },
      { x: 360, y: 325, w: 26, h: 183 },
    ],
    bumpers: [{ x: 540, y: 200, r: 24 }, { x: 540, y: 340, r: 24 }],
    sand: [{ x: 610, y: 220, w: 80, h: 100 }],
    water: [], boosts: [],
  },
  {
    par: 3,
    tee: { x: 130, y: 120 },
    cup: { x: 130, y: 420 },
    walls: [{ x: 32, y: 256, w: 590, h: 28 }],
    bumpers: [{ x: 740, y: 270, r: 26 }],
    sand: [], water: [{ x: 360, y: 315, w: 120, h: 85 }],
    boosts: [{ x: 460, y: 95, w: 110, h: 50, dx: 1, dy: 0 }],
  },
  {
    par: 3,
    tee: { x: 120, y: 430 },
    cup: { x: 780, y: 110 },
    walls: [
      { x: 280, y: 160, w: 26, h: 348 },
      { x: 520, y: 32, w: 26, h: 320 },
    ],
    bumpers: [{ x: 400, y: 110, r: 22 }, { x: 660, y: 390, r: 24 }],
    sand: [{ x: 350, y: 330, w: 110, h: 120 }],
    water: [{ x: 610, y: 190, w: 90, h: 110 }],
    boosts: [{ x: 170, y: 100, w: 50, h: 110, dx: 0, dy: -1 }],
  },
  {
    par: 3,
    tee: { x: 130, y: 270 },
    cup: { x: 770, y: 270 },
    walls: [
      { x: 420, y: 140, w: 28, h: 260 },
    ],
    bumpers: [
      { x: 290, y: 170, r: 22 },
      { x: 290, y: 370, r: 22 },
      { x: 590, y: 170, r: 22 },
      { x: 590, y: 370, r: 22 },
    ],
    sand: [],
    water: [{ x: 290, y: 235, w: 100, h: 70 }, { x: 490, y: 235, w: 100, h: 70 }],
    boosts: [],
  },
  {
    par: 3,
    tee: { x: 120, y: 110 },
    cup: { x: 780, y: 430 },
    walls: [
      { x: 250, y: 32, w: 24, h: 240 },
      { x: 450, y: 268, w: 24, h: 240 },
      { x: 640, y: 32, w: 24, h: 240 },
    ],
    bumpers: [{ x: 350, y: 360, r: 22 }, { x: 550, y: 170, r: 22 }],
    sand: [{ x: 130, y: 340, w: 90, h: 120 }],
    water: [],
    boosts: [{ x: 300, y: 400, w: 110, h: 48, dx: 1, dy: 0 }],
  },
  {
    par: 4,
    tee: { x: 120, y: 270 },
    cup: { x: 780, y: 270 },
    walls: [
      { x: 270, y: 130, w: 24, h: 280 },
      { x: 490, y: 32, w: 24, h: 190 },
      { x: 490, y: 318, w: 24, h: 190 },
      { x: 660, y: 140, w: 24, h: 260 },
    ],
    bumpers: [{ x: 380, y: 270, r: 28 }],
    sand: [{ x: 545, y: 210, w: 80, h: 120 }],
    water: [{ x: 170, y: 65, w: 80, h: 75 }, { x: 170, y: 400, w: 80, h: 75 }],
    boosts: [],
  },
  {
    par: 4,
    tee: { x: 110, y: 440 },
    cup: { x: 790, y: 100 },
    walls: [
      { x: 230, y: 180, w: 24, h: 328 },
      { x: 430, y: 32, w: 24, h: 330 },
      { x: 630, y: 170, w: 24, h: 338 },
    ],
    bumpers: [
      { x: 330, y: 120, r: 22 },
      { x: 530, y: 420, r: 22 },
      { x: 720, y: 240, r: 20 },
    ],
    sand: [{ x: 480, y: 120, w: 110, h: 90 }],
    water: [{ x: 280, y: 260, w: 110, h: 120 }],
    boosts: [{ x: 680, y: 320, w: 50, h: 120, dx: 0, dy: -1 }],
  },
];

class GolfGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new GolfAudio();

    this.holeEl = document.getElementById('hole-val');
    this.parEl = document.getElementById('par-val');
    this.strokesEl = document.getElementById('strokes-val');
    this.totalEl = document.getElementById('total-val');
    this.calloutEl = document.getElementById('callout');
    this.muteBtn = document.getElementById('mute-btn');

    this.startOverlay = document.getElementById('start-overlay');
    this.endOverlay = document.getElementById('end-overlay');

    this.bestScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
    document.getElementById('best-start').textContent = this.bestScore > 0 ? String(this.bestScore) : '--';

    this.state = 'start'; // start | playing | sunk | end
    this.holeIdx = 0;
    this.strokes = 0;
    this.totalStrokes = 0;
    this.totalParPlayed = 0;

    this.ball = { x: 0, y: 0, vx: 0, vy: 0 };
    this.safePos = { x: 0, y: 0 };
    this.drag = { active: false, x: 0, y: 0 };
    this.sunkTimer = 0;

    this.loadHole(0);
    this.bindEvents();

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  getCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  }

  bindEvents() {
    this.canvas.addEventListener('mousedown', (e) => {
      this.audio.ensureContext();
      if (this.state !== 'playing') return;
      if (Math.hypot(this.ball.vx, this.ball.vy) > 6) return;
      const pt = this.getCanvasCoords(e);
      this.drag.active = true;
      this.drag.x = pt.x;
      this.drag.y = pt.y;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.drag.active) return;
      const pt = this.getCanvasCoords(e);
      this.drag.x = pt.x;
      this.drag.y = pt.y;
    });

    window.addEventListener('mouseup', () => {
      if (!this.drag.active) return;
      this.drag.active = false;
      const dx = this.ball.x - this.drag.x;
      const dy = this.ball.y - this.drag.y;
      const pull = Math.hypot(dx, dy);
      if (pull < 10) return;

      const maxPull = 175;
      const power = Math.min(1, pull / maxPull);
      const speed = power * 960;
      this.safePos = { x: this.ball.x, y: this.ball.y };
      this.ball.vx = (dx / pull) * speed;
      this.ball.vy = (dy / pull) * speed;
      this.strokes += 1;
      this.audio.putt(power);
      this.updateHud();
    });

    document.getElementById('start-btn').addEventListener('click', () => this.startRound());
    document.getElementById('retry-btn').addEventListener('click', () => this.startRound());
    document.getElementById('reset-hole-btn').addEventListener('click', () => {
      if (this.state === 'playing') this.loadHole(this.holeIdx);
    });
    this.muteBtn.addEventListener('click', () => {
      const m = this.audio.toggleMute();
      this.muteBtn.textContent = `SFX: ${m ? 'OFF' : 'ON'}`;
      this.muteBtn.classList.toggle('active', !m);
    });
  }

  startRound() {
    this.audio.ensureContext();
    this.holeIdx = 0;
    this.totalStrokes = 0;
    this.totalParPlayed = 0;
    this.loadHole(0);
    this.state = 'playing';
    this.startOverlay.classList.add('hidden');
    this.endOverlay.classList.add('hidden');
    this.calloutEl.classList.add('hidden');
    this.updateHud();
  }

  loadHole(idx) {
    this.holeIdx = idx;
    const h = HOLES[idx];
    this.ball = { x: h.tee.x, y: h.tee.y, vx: 0, vy: 0 };
    this.safePos = { x: h.tee.x, y: h.tee.y };
    this.strokes = 0;
    this.drag.active = false;
    this.updateHud();
  }

  formatVsPar(diff) {
    if (diff === 0) return 'E';
    return diff > 0 ? `+${diff}` : String(diff);
  }

  updateHud() {
    const h = HOLES[this.holeIdx];
    this.holeEl.textContent = `${this.holeIdx + 1} / ${HOLES.length}`;
    this.parEl.textContent = String(h.par);
    this.strokesEl.textContent = String(this.strokes);
    const diff = this.totalStrokes - this.totalParPlayed;
    this.totalEl.textContent = `${this.totalStrokes} (${this.formatVsPar(diff)})`;
  }

  loop(now) {
    const dt = Math.min((now - this.lastFrame) / 1000, 0.04);
    this.lastFrame = now;

    if (this.state === 'playing') {
      this.updatePhysics(dt);
    } else if (this.state === 'sunk') {
      this.sunkTimer -= dt;
      if (this.sunkTimer <= 0) {
        this.calloutEl.classList.add('hidden');
        if (this.holeIdx + 1 < HOLES.length) {
          this.loadHole(this.holeIdx + 1);
          this.state = 'playing';
        } else {
          this.finishRound();
        }
      }
    }

    this.render();
    requestAnimationFrame((t) => this.loop(t));
  }

  updatePhysics(dt) {
    const h = HOLES[this.holeIdx];
    const b = this.ball;
    const subSteps = 4;
    const subDt = dt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      b.x += b.vx * subDt;
      b.y += b.vy * subDt;

      // Outer borders
      if (b.x - BALL_R < PAD) { b.x = PAD + BALL_R; b.vx = Math.abs(b.vx) * 0.82; this.audio.wall(); }
      if (b.x + BALL_R > W - PAD) { b.x = W - PAD - BALL_R; b.vx = -Math.abs(b.vx) * 0.82; this.audio.wall(); }
      if (b.y - BALL_R < PAD) { b.y = PAD + BALL_R; b.vy = Math.abs(b.vy) * 0.82; this.audio.wall(); }
      if (b.y + BALL_R > H - PAD) { b.y = H - PAD - BALL_R; b.vy = -Math.abs(b.vy) * 0.82; this.audio.wall(); }

      // Interior walls
      for (const w of h.walls) {
        const cx = clamp(b.x, w.x, w.x + w.w);
        const cy = clamp(b.y, w.y, w.y + w.h);
        const dx = b.x - cx;
        const dy = b.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < BALL_R * BALL_R) {
          const d = Math.sqrt(d2) || 0.001;
          const nx = dx / d;
          const ny = dy / d;
          b.x = cx + nx * BALL_R;
          b.y = cy + ny * BALL_R;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            b.vx -= 1.82 * vn * nx;
            b.vy -= 1.82 * vn * ny;
            this.audio.wall();
          }
        }
      }

      // Bumpers
      for (const bmp of h.bumpers) {
        const dx = b.x - bmp.x;
        const dy = b.y - bmp.y;
        const minD = BALL_R + bmp.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD) {
          const d = Math.sqrt(d2) || 1;
          const nx = dx / d;
          const ny = dy / d;
          b.x = bmp.x + nx * minD;
          b.y = bmp.y + ny * minD;
          const spd = Math.max(240, Math.hypot(b.vx, b.vy) * 1.12);
          b.vx = nx * spd;
          b.vy = ny * spd;
          this.audio.bumper();
        }
      }

      // Boost pads
      for (const pad of h.boosts) {
        if (b.x > pad.x && b.x < pad.x + pad.w && b.y > pad.y && b.y < pad.y + pad.h) {
          b.vx += pad.dx * 1100 * subDt;
          b.vy += pad.dy * 1100 * subDt;
        }
      }

      // Water hazard
      for (const wt of h.water) {
        if (b.x > wt.x && b.x < wt.x + wt.w && b.y > wt.y && b.y < wt.y + wt.h) {
          b.x = this.safePos.x;
          b.y = this.safePos.y;
          b.vx = 0;
          b.vy = 0;
          this.strokes += 1;
          this.audio.splash();
          this.updateHud();
          return;
        }
      }

      // Cup capture
      const dCup = Math.hypot(b.x - h.cup.x, b.y - h.cup.y);
      const spd = Math.hypot(b.vx, b.vy);
      if (dCup < CUP_R && spd < 380) {
        this.onCupSunk();
        return;
      }
    }

    // Surface friction (sand vs grass)
    let inSand = false;
    for (const snd of h.sand) {
      if (b.x > snd.x && b.x < snd.x + snd.w && b.y > snd.y && b.y < snd.y + snd.h) {
        inSand = true;
        break;
      }
    }
    const friction = inSand ? 5.2 : 1.55;
    b.vx *= Math.exp(-friction * dt);
    b.vy *= Math.exp(-friction * dt);
    if (Math.hypot(b.vx, b.vy) < 6) {
      b.vx = 0;
      b.vy = 0;
    }
  }

  onCupSunk() {
    const h = HOLES[this.holeIdx];
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.x = h.cup.x;
    this.ball.y = h.cup.y;

    this.totalStrokes += this.strokes;
    this.totalParPlayed += h.par;
    this.updateHud();

    const diff = this.strokes - h.par;
    let label = 'PAR';
    if (this.strokes === 1) label = 'HOLE IN ONE!';
    else if (diff <= -2) label = 'EAGLE!';
    else if (diff === -1) label = 'BIRDIE!';
    else if (diff === 1) label = 'BOGEY';
    else if (diff >= 2) label = `+${diff}`;

    this.calloutEl.textContent = label;
    this.calloutEl.classList.remove('hidden');
    this.audio.cup();
    this.state = 'sunk';
    this.sunkTimer = 1.45;
  }

  finishRound() {
    this.state = 'end';
    let isRecord = false;
    if (this.bestScore === 0 || this.totalStrokes < this.bestScore) {
      this.bestScore = this.totalStrokes;
      localStorage.setItem(STORAGE_KEY, String(this.bestScore));
      isRecord = true;
    }
    document.getElementById('final-strokes').textContent = String(this.totalStrokes);
    document.getElementById('final-par').textContent = this.formatVsPar(this.totalStrokes - this.totalParPlayed);
    document.getElementById('new-record-badge').classList.toggle('hidden', !isRecord);
    this.endOverlay.classList.remove('hidden');
  }

  render() {
    const ctx = this.ctx;
    const h = HOLES[this.holeIdx];

    // Outer frame & turf
    ctx.fillStyle = '#092418';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#15803d';
    ctx.fillRect(PAD, PAD, W - PAD * 2, H - PAD * 2);

    // Subtle turf stripes
    ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
    for (let x = PAD; x < W - PAD; x += 48) {
      ctx.fillRect(x, PAD, 24, H - PAD * 2);
    }

    // Sand bunkers
    for (const snd of h.sand) {
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.roundRect(snd.x, snd.y, snd.w, snd.h, 14);
      ctx.fill();
    }

    // Water hazards
    for (const wt of h.water) {
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.roundRect(wt.x, wt.y, wt.w, wt.h, 12);
      ctx.fill();
    }

    // Boost pads
    for (const pad of h.boosts) {
      ctx.fillStyle = 'rgba(56, 242, 255, 0.25)';
      ctx.fillRect(pad.x, pad.y, pad.w, pad.h);
      ctx.fillStyle = '#38f2ff';
      ctx.font = '900 22px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pad.dx > 0 ? '>>>' : '^^^', pad.x + pad.w / 2, pad.y + pad.h / 2);
    }

    // Borders & walls
    ctx.strokeStyle = '#38f2ff';
    ctx.lineWidth = 4;
    ctx.strokeRect(PAD, PAD, W - PAD * 2, H - PAD * 2);

    for (const w of h.walls) {
      ctx.fillStyle = '#0f2920';
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.strokeStyle = '#4dff9b';
      ctx.lineWidth = 2;
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }

    // Bumpers
    for (const bmp of h.bumpers) {
      ctx.save();
      ctx.fillStyle = '#ff3b5c';
      ctx.shadowColor = '#ff3b5c';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(bmp.x, bmp.y, bmp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(bmp.x, bmp.y, bmp.r * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Cup & Flag
    ctx.fillStyle = '#050a08';
    ctx.beginPath();
    ctx.arc(h.cup.x, h.cup.y, CUP_R, 0, Math.PI * 2);
    ctx.fill();

    // Aim trajectory when dragging
    if (this.drag.active) {
      const dx = this.ball.x - this.drag.x;
      const dy = this.ball.y - this.drag.y;
      const pull = Math.hypot(dx, dy);
      if (pull > 10) {
        const power = Math.min(1, pull / 175);
        const len = 45 + power * 180;
        const tx = this.ball.x + (dx / pull) * len;
        const ty = this.ball.y + (dy / pull) * len;

        ctx.save();
        ctx.strokeStyle = power > 0.75 ? '#ff3b5c' : power > 0.4 ? '#ffcf33' : '#4dff9b';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(this.ball.x, this.ball.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Ball
    if (this.state !== 'sunk') {
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(this.ball.x, this.ball.y, BALL_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new GolfGame();
});
