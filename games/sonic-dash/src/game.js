import { SonicAudio } from './audio.js';

const STORAGE_KEY = 'sonic_dash_best_score';
const GRAVITY = 1580;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

const ZONES = [
  {
    name: 'GREEN HILL — ACT 1',
    length: 6200,
    skyTop: '#071b40',
    skyBot: '#184b88',
    grass: '#22c55e',
    dirtA: '#9a5b25',
    dirtB: '#6d3e17',
    terrainFn: (x) => {
      if (x < 420) return 440;
      return 440 - Math.sin((x - 420) * 0.0032) * 85 - Math.sin((x - 420) * 0.0085) * 32;
    },
  },
  {
    name: 'NEON VALLEY — ACT 2',
    length: 7200,
    skyTop: '#0a0726',
    skyBot: '#2a1258',
    grass: '#38f2ff',
    dirtA: '#312e81',
    dirtB: '#1e1b4b',
    terrainFn: (x) => {
      if (x < 420) return 440;
      return 430 - Math.sin((x - 420) * 0.0042) * 110 - Math.cos((x - 420) * 0.01) * 36;
    },
  },
  {
    name: 'SUNSET CANYON — ACT 3',
    length: 7600,
    skyTop: '#3b0d2e',
    skyBot: '#f97316',
    grass: '#facc15',
    dirtA: '#9a3412',
    dirtB: '#7c2d12',
    mountain: 'rgba(60, 10, 30, 0.35)',
    enemyGap: 430,
    enemySpeed: 1.1,
    spikeGap: 1300,
    terrainFn: (x) => wave(x, 440, [[120, 0.0028], [28, 0.011]]),
  },
  {
    name: 'CRYSTAL CAVERN — ACT 4',
    length: 8200,
    skyTop: '#020617',
    skyBot: '#0e3a4a',
    grass: '#a78bfa',
    dirtA: '#1e293b',
    dirtB: '#0f172a',
    mountain: 'rgba(167, 139, 250, 0.08)',
    enemyGap: 400,
    enemySpeed: 1.2,
    spikeGap: 1050,
    platformGap: 560,
    terrainFn: (x) => wave(x, 440, [[70, 0.0055], [110, 0.0019], [18, 0.016]]),
  },
  {
    name: 'STORM HIGHWAY — ACT 5',
    length: 8800,
    skyTop: '#0b1020',
    skyBot: '#374151',
    grass: '#f43f5e',
    dirtA: '#334155',
    dirtB: '#1f2937',
    mountain: 'rgba(148, 163, 184, 0.08)',
    enemyGap: 370,
    enemySpeed: 1.3,
    spikeGap: 900,
    boostGap: 900,
    terrainFn: (x) => wave(x, 440, [[150, 0.0021], [40, 0.0077]]),
  },
  {
    name: 'STARLIGHT CITADEL — ACT 6',
    length: 9600,
    skyTop: '#000000',
    skyBot: '#3b0764',
    grass: '#fde047',
    dirtA: '#4c1d95',
    dirtB: '#2e1065',
    mountain: 'rgba(253, 224, 71, 0.06)',
    enemyGap: 330,
    enemySpeed: 1.45,
    spikeGap: 780,
    platformGap: 600,
    terrainFn: (x) => wave(x, 440, [[130, 0.0036], [30, 0.013], [20, 0.021]]),
  },
];

// Rolling terrain that eases in after the flat start strip, so there is no step at x = 420.
function wave(x, base, terms) {
  if (x < 420) return base;
  const d = x - 420;
  const ramp = Math.min(1, d / 300);
  let y = base;
  for (const [amp, freq] of terms) y -= Math.sin(d * freq) * amp * ramp;
  return y;
}

class SonicGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new SonicAudio();

    this.hud = document.getElementById('hud');
    this.ringsEl = document.getElementById('rings-val');
    this.scoreEl = document.getElementById('score-val');
    this.timeEl = document.getElementById('time-val');
    this.livesEl = document.getElementById('lives-val');
    this.zoneLabel = document.getElementById('zone-label');
    this.muteBtn = document.getElementById('mute-btn');

    this.titleScreen = document.getElementById('title-screen');
    this.pauseScreen = document.getElementById('pause-screen');
    this.endScreen = document.getElementById('end-screen');

    this.bestScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
    document.getElementById('best-score-title').textContent = this.bestScore.toLocaleString();

    this.state = 'title'; // title | playing | paused | end
    this.keys = new Set();
    this.camera = { x: 0, y: 200 };
    this.zoneIdx = 0;

    this.resize();
    this.loadZone(0, true);
    this.bindEvents();

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.canvas.width = Math.floor(this.viewW * dpr);
    this.canvas.height = Math.floor(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      if (code === 'KeyP' || code === 'Escape') {
        if (this.state === 'playing') this.setPaused(true);
        else if (this.state === 'paused') this.setPaused(false);
        return;
      }
      if (code === 'KeyM') { this.toggleMute(); return; }

      const firstPress = !this.keys.has(code);
      this.keys.add(code);

      if (firstPress && this.state === 'playing') {
        if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
          this.onJumpPressed();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      this.keys.delete(code);
      if ((code === 'KeyS' || code === 'ArrowDown') && this.state === 'playing' && this.player.spinCharge > 0) {
        this.releaseSpinDash();
      }
    });

    document.getElementById('start-btn').addEventListener('click', () => this.startNewRun());
    document.getElementById('retry-btn').addEventListener('click', () => this.startNewRun());
    document.getElementById('restart-btn').addEventListener('click', () => this.startNewRun());
    document.getElementById('resume-btn').addEventListener('click', () => this.setPaused(false));
    document.getElementById('pause-btn').addEventListener('click', () => {
      if (this.state === 'playing') this.setPaused(true);
      else if (this.state === 'paused') this.setPaused(false);
    });
    this.muteBtn.addEventListener('click', () => this.toggleMute());
  }

  toggleMute() {
    const m = this.audio.toggleMute();
    this.muteBtn.textContent = `SFX: ${m ? 'OFF' : 'ON'}`;
    this.muteBtn.classList.toggle('active', !m);
  }

  startNewRun() {
    this.audio.ensureContext();
    this.score = 0;
    this.lives = 3;
    this.totalTime = 0;
    this.loadZone(0, true);
    this.state = 'playing';
    this.titleScreen.classList.add('hidden');
    this.pauseScreen.classList.add('hidden');
    this.endScreen.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.updateHud();
  }

  setPaused(paused) {
    this.state = paused ? 'paused' : 'playing';
    this.pauseScreen.classList.toggle('hidden', !paused);
    this.lastFrame = performance.now();
  }

  loadZone(idx, resetCheckpoint = true) {
    this.zoneIdx = idx;
    const z = ZONES[idx];
    this.zoneLabel.textContent = z.name;

    if (resetCheckpoint) {
      this.checkpointX = 120;
    }

    this.player = {
      x: this.checkpointX,
      y: z.terrainFn(this.checkpointX) - 18,
      vx: 0,
      vy: 0,
      radius: 17,
      facing: 1,
      grounded: true,
      rolling: false,
      spinCharge: 0,
      invuln: 0,
      homingUsed: false,
      anim: 0,
    };

    this.rings = 0;
    this.droppedRings = [];
    this.particles = [];
    this.platforms = [];
    this.collectRings = [];
    this.springs = [];
    this.boostPads = [];
    this.enemies = [];
    this.spikes = [];
    this.bannerTimer = resetCheckpoint ? 2.4 : 0;
    this.goalX = z.length - 220;
    this.goalSpin = 0;
    this.goalCleared = false;
    this.checkpointPassed = false;
    this.postX = Math.floor(z.length * 0.5);

    this.populateZone(z);
    this.camera.x = this.player.x - this.viewW * 0.3;
    this.camera.y = this.player.y - this.viewH * 0.55;
  }

  populateZone(z) {
    // Rings along ground arcs
    for (let x = 260; x < z.length - 500; x += 260) {
      const count = 5;
      const elevated = (Math.floor(x / 260) % 3 === 1);
      for (let i = 0; i < count; i++) {
        const rx = x + i * 34;
        const base = z.terrainFn(rx);
        const ry = elevated ? base - 95 - Math.sin((i / (count - 1)) * Math.PI) * 45 : base - 26;
        this.collectRings.push({ x: rx, y: ry, taken: false });
      }
    }

    // Floating platforms
    for (let x = 700; x < z.length - 600; x += z.platformGap || 680) {
      const py = z.terrainFn(x + 90) - 135;
      this.platforms.push({ x, y: py, w: 180, h: 18 });
      for (let i = 0; i < 4; i++) {
        this.collectRings.push({ x: x + 28 + i * 40, y: py - 26, taken: false });
      }
    }

    // Springs & boost pads
    for (let x = 620; x < z.length - 700; x += 920) {
      this.springs.push({ x, y: z.terrainFn(x), bounceTimer: 0 });
    }
    for (let x = 1050; x < z.length - 700; x += z.boostGap || 1150) {
      this.boostPads.push({ x, y: z.terrainFn(x) });
    }

    // Spike traps (later acts) — they hurt even while rolling, so jump them.
    if (z.spikeGap) {
      for (let x = 900; x < z.length - 700; x += z.spikeGap) {
        const nearOther = [...this.springs, ...this.boostPads].some((o) => Math.abs(o.x - x) < 160)
          || Math.abs(this.postX - x) < 160;
        if (!nearOther) this.spikes.push({ x, y: z.terrainFn(x) });
      }
    }

    // Badnik enemies
    const enemyGap = z.enemyGap || 480;
    for (let x = 520; x < z.length - 550; x += enemyGap) {
      const kind = (Math.floor(x / enemyGap) % 2 === 0) ? 'motobug' : 'buzzer';
      const baseY = z.terrainFn(x);
      this.enemies.push({
        kind,
        x,
        y: kind === 'buzzer' ? baseY - 115 : baseY - 16,
        homeX: x,
        dir: -1,
        alive: true,
      });
    }
  }

  terrainY(x) {
    return ZONES[this.zoneIdx].terrainFn(x);
  }

  terrainSlope(x) {
    return (this.terrainY(x + 4) - this.terrainY(x - 4)) / 8;
  }

  onJumpPressed() {
    const p = this.player;
    if ((this.keys.has('KeyS') || this.keys.has('ArrowDown')) && p.grounded && Math.abs(p.vx) < 90) {
      p.spinCharge = Math.min(1, p.spinCharge + 0.35);
      p.rolling = true;
      this.audio.spinRev();
      return;
    }

    if (p.grounded) {
      p.grounded = false;
      p.vy = -650;
      p.rolling = true;
      p.homingUsed = false;
      this.audio.jump();
    } else if (!p.homingUsed) {
      // Homing attack onto nearest visible enemy ahead
      let target = null;
      let bestD = 290 * 290;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD) {
          bestD = d2;
          target = e;
        }
      }
      if (target) {
        const d = Math.hypot(target.x - p.x, target.y - p.y) || 1;
        p.vx = ((target.x - p.x) / d) * 780;
        p.vy = ((target.y - p.y) / d) * 780;
        p.homingUsed = true;
        p.rolling = true;
        this.audio.spinDash();
      }
    }
  }

  releaseSpinDash() {
    const p = this.player;
    const boost = 580 + p.spinCharge * 460;
    p.vx = p.facing * boost;
    p.spinCharge = 0;
    p.rolling = true;
    this.audio.spinDash();
    this.spawnBurst(p.x, p.y + 8, '#38f2ff', 14);
  }

  loop(now) {
    const dt = Math.min((now - this.lastFrame) / 1000, 0.05);
    this.lastFrame = now;

    if (this.state === 'playing') {
      this.update(dt);
    }

    this.render();
    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    const p = this.player;
    this.totalTime += dt;
    if (p.invuln > 0) p.invuln -= dt;
    p.anim += dt * (4 + Math.abs(p.vx) * 0.03);

    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const down = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const inputX = (right ? 1 : 0) - (left ? 1 : 0);

    if (inputX !== 0) p.facing = inputX;

    if (p.grounded) {
      if (down && Math.abs(p.vx) > 95) {
        p.rolling = true;
      } else if (!down && p.spinCharge <= 0 && Math.abs(p.vx) < 110) {
        p.rolling = false;
      }

      const slope = this.terrainSlope(p.x);
      if (p.spinCharge > 0) {
        p.vx *= 0.85;
      } else if (p.rolling) {
        p.vx += slope * 580 * dt;
        p.vx *= Math.exp(-0.45 * dt);
      } else {
        const accel = 1150;
        const maxSpeed = 620;
        if (inputX !== 0) {
          p.vx += inputX * accel * dt;
          p.vx = clamp(p.vx, -maxSpeed * 1.35, maxSpeed * 1.35);
        } else {
          p.vx *= Math.exp(-6.5 * dt);
        }
        p.vx += slope * 320 * dt;
      }
    } else {
      if (inputX !== 0) {
        p.vx += inputX * 760 * dt;
        p.vx = clamp(p.vx, -760, 760);
      }
      p.vy += GRAVITY * dt;
    }

    const prevY = p.y;
    p.x = Math.max(24, Math.min(ZONES[this.zoneIdx].length - 20, p.x + p.vx * dt));
    p.y += p.vy * dt;

    // Ground & platform collisions
    let onPlatform = false;
    if (p.vy >= 0) {
      for (const plat of this.platforms) {
        if (p.x >= plat.x - 10 && p.x <= plat.x + plat.w + 10) {
          if (prevY + p.radius <= plat.y + 6 && p.y + p.radius >= plat.y) {
            p.y = plat.y - p.radius;
            p.vy = 0;
            p.grounded = true;
            p.homingUsed = false;
            onPlatform = true;
            break;
          }
        }
      }
    }

    if (!onPlatform) {
      const groundY = this.terrainY(p.x) - p.radius;
      if (p.y >= groundY) {
        p.y = groundY;
        p.vy = 0;
        p.grounded = true;
        p.homingUsed = false;
      } else if (p.grounded && p.y < groundY - 10) {
        p.grounded = false;
      }
    }

    // Collect rings
    for (const r of this.collectRings) {
      if (!r.taken && Math.hypot(p.x - r.x, p.y - r.y) < 28) {
        r.taken = true;
        this.rings += 1;
        this.score += 10;
        this.audio.ring();
      }
    }

    // Dropped scattered rings
    for (let i = this.droppedRings.length - 1; i >= 0; i--) {
      const dr = this.droppedRings[i];
      dr.life -= dt;
      dr.vy += 900 * dt;
      dr.x += dr.vx * dt;
      dr.y += dr.vy * dt;
      const gy = this.terrainY(dr.x) - 10;
      if (dr.y > gy) { dr.y = gy; dr.vy = -Math.abs(dr.vy) * 0.68; }
      if (dr.life < 3.6 && Math.hypot(p.x - dr.x, p.y - dr.y) < 26) {
        this.rings += 1;
        this.audio.ring();
        this.droppedRings.splice(i, 1);
      } else if (dr.life <= 0) {
        this.droppedRings.splice(i, 1);
      }
    }

    // Springs & boost pads
    for (const sp of this.springs) {
      if (sp.bounceTimer > 0) sp.bounceTimer -= dt;
      if (Math.hypot(p.x - sp.x, p.y - (sp.y - 12)) < 30 && p.vy >= -50) {
        p.vy = -960;
        p.grounded = false;
        p.rolling = true;
        p.homingUsed = false;
        sp.bounceTimer = 0.25;
        this.audio.spring();
      }
    }
    for (const pad of this.boostPads) {
      if (Math.hypot(p.x - pad.x, p.y - (pad.y - 10)) < 34) {
        p.vx = Math.max(p.vx, 920);
        this.audio.spinDash();
      }
    }

    // Checkpoint
    if (!this.checkpointPassed && p.x >= this.postX) {
      this.checkpointPassed = true;
      this.checkpointX = this.postX;
      this.audio.ring();
    }

    // Spikes
    if (p.invuln <= 0) {
      for (const s of this.spikes) {
        if (Math.abs(p.x - s.x) < 24 && p.y + p.radius > s.y - 14) {
          this.hurtPlayer();
          break;
        }
      }
    }
    if (this.bannerTimer > 0) this.bannerTimer -= dt;

    // Badniks
    const speedMul = ZONES[this.zoneIdx].enemySpeed || 1;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.kind === 'motobug') {
        e.x += e.dir * 80 * speedMul * dt;
        if (Math.abs(e.x - e.homeX) > 110) e.dir *= -1;
        e.y = this.terrainY(e.x) - 15;
      } else {
        e.x += e.dir * 95 * speedMul * dt;
        if (Math.abs(e.x - e.homeX) > 140) e.dir *= -1;
      }

      if (Math.hypot(p.x - e.x, p.y - e.y) < 28) {
        if (p.rolling || !p.grounded) {
          e.alive = false;
          this.score += 100;
          if (!p.grounded) p.vy = -480;
          p.homingUsed = false;
          this.audio.pop();
          this.spawnBurst(e.x, e.y, '#ffbe3b', 14);
        } else if (p.invuln <= 0) {
          this.hurtPlayer();
        }
      }
    }

    // Goal signpost
    if (!this.goalCleared && p.x >= this.goalX) {
      this.goalCleared = true;
      this.goalSpin = 1.6;
      this.score += 1000 + this.rings * 25;
      this.audio.clear();
    }
    if (this.goalCleared) {
      this.goalSpin -= dt;
      if (this.goalSpin <= 0) {
        if (this.zoneIdx + 1 < ZONES.length) {
          this.loadZone(this.zoneIdx + 1, true);
        } else {
          this.finishGame(true);
        }
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    // Camera smooth follow
    const targetCamX = clamp(p.x - this.viewW * 0.34 + p.vx * 0.12, 0, ZONES[this.zoneIdx].length - this.viewW);
    const targetCamY = p.y - this.viewH * 0.58;
    this.camera.x += (targetCamX - this.camera.x) * (1 - Math.exp(-8 * dt));
    this.camera.y += (targetCamY - this.camera.y) * (1 - Math.exp(-6 * dt));

    this.updateHud();
  }

  hurtPlayer() {
    const p = this.player;
    p.invuln = 1.8;
    p.vy = -420;
    p.vx = -p.facing * 260;
    p.grounded = false;

    if (this.rings > 0) {
      const scatterCount = Math.min(20, this.rings);
      this.rings = 0;
      this.audio.scatter();
      for (let i = 0; i < scatterCount; i++) {
        const a = -Math.PI + (i / scatterCount) * Math.PI;
        const spd = 220 + (i % 3) * 75;
        this.droppedRings.push({
          x: p.x, y: p.y - 10,
          vx: Math.cos(a) * spd, vy: Math.sin(a) * spd - 160,
          life: 4.2,
        });
      }
    } else {
      this.lives -= 1;
      this.audio.pop();
      if (this.lives <= 0) {
        this.finishGame(false);
      } else {
        this.loadZone(this.zoneIdx, false);
      }
    }
  }

  spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 60 + Math.random() * 200;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4, maxLife: 0.4, color });
    }
  }

  finishGame(won) {
    this.state = 'end';
    this.hud.classList.add('hidden');
    let isRecord = false;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      localStorage.setItem(STORAGE_KEY, String(this.bestScore));
      isRecord = true;
    }
    document.getElementById('end-eyebrow').textContent = won ? 'ALL ACTS CLEARED' : 'OUT OF LIVES';
    document.getElementById('end-title').textContent = won ? 'VICTORY!' : 'GAME OVER';
    document.getElementById('final-score').textContent = this.score.toLocaleString();
    document.getElementById('final-time').textContent = this.formatTime(this.totalTime);
    document.getElementById('new-record-badge').classList.toggle('hidden', !isRecord);
    this.endScreen.classList.remove('hidden');
  }

  formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  updateHud() {
    this.ringsEl.textContent = String(this.rings);
    this.scoreEl.textContent = this.score.toLocaleString();
    this.timeEl.textContent = this.formatTime(this.totalTime);
    this.livesEl.textContent = String(this.lives);
  }

  render() {
    const ctx = this.ctx;
    const z = ZONES[this.zoneIdx];
    const grad = ctx.createLinearGradient(0, 0, 0, this.viewH);
    grad.addColorStop(0, z.skyTop);
    grad.addColorStop(1, z.skyBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Parallax mountains
    ctx.fillStyle = z.mountain || 'rgba(255, 255, 255, 0.06)';
    for (let i = -1; i < 6; i++) {
      const mx = i * 380 - ((this.camera.x * 0.25) % 380);
      ctx.beginPath();
      ctx.moveTo(mx, this.viewH);
      ctx.lineTo(mx + 190, this.viewH * 0.42);
      ctx.lineTo(mx + 380, this.viewH);
      ctx.closePath();
      ctx.fill();
    }

    ctx.save();
    ctx.translate(-this.camera.x, -this.camera.y);

    // Terrain polygon
    const startX = Math.max(0, Math.floor(this.camera.x / 16) * 16 - 16);
    const endX = Math.min(z.length, this.camera.x + this.viewW + 32);
    ctx.beginPath();
    ctx.moveTo(startX, this.camera.y + this.viewH + 100);
    for (let x = startX; x <= endX; x += 16) {
      ctx.lineTo(x, this.terrainY(x));
    }
    ctx.lineTo(endX, this.camera.y + this.viewH + 100);
    ctx.closePath();
    ctx.fillStyle = z.dirtA;
    ctx.fill();

    // Grass strip
    ctx.beginPath();
    for (let x = startX; x <= endX; x += 16) {
      if (x === startX) ctx.moveTo(x, this.terrainY(x));
      else ctx.lineTo(x, this.terrainY(x));
    }
    ctx.strokeStyle = z.grass;
    ctx.lineWidth = 10;
    ctx.stroke();

    // Platforms
    for (const pl of this.platforms) {
      ctx.fillStyle = z.dirtB;
      ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
      ctx.fillStyle = z.grass;
      ctx.fillRect(pl.x, pl.y, pl.w, 6);
    }

    // Springs & boost pads
    for (const sp of this.springs) {
      const lift = sp.bounceTimer > 0 ? 10 : 0;
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(sp.x - 12, sp.y - 10 - lift, 24, 10 + lift);
      ctx.fillStyle = '#ff3b5c';
      ctx.fillRect(sp.x - 16, sp.y - 16 - lift, 32, 7);
    }
    for (const pad of this.boostPads) {
      ctx.fillStyle = '#ffbe3b';
      ctx.fillRect(pad.x - 22, pad.y - 6, 44, 6);
      ctx.fillStyle = '#38f2ff';
      ctx.fillRect(pad.x - 14, pad.y - 9, 28, 3);
    }

    // Spikes
    for (const s of this.spikes) {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      for (let k = -1; k <= 1; k++) {
        const bx = s.x + k * 12;
        const by = this.terrainY(bx);
        ctx.moveTo(bx - 6, by + 2);
        ctx.lineTo(bx, by - 16);
        ctx.lineTo(bx + 6, by + 2);
      }
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.fillRect(s.x - 19, s.y - 2, 38, 4);
    }

    // Checkpoint post
    const py = this.terrainY(this.postX);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(this.postX - 3, py - 46, 6, 46);
    ctx.fillStyle = this.checkpointPassed ? '#4dff9b' : '#ff3b5c';
    ctx.beginPath();
    ctx.arc(this.postX, py - 50, 9, 0, Math.PI * 2);
    ctx.fill();

    // Goal signpost
    const gy = this.terrainY(this.goalX);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(this.goalX - 4, gy - 72, 8, 72);
    ctx.fillStyle = this.goalCleared ? '#38f2ff' : '#ffcf33';
    ctx.fillRect(this.goalX - 20, gy - 96, 40, 26);

    // Rings
    const drawRing = (x, y, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffcf33';
      ctx.lineWidth = 3.5;
      ctx.shadowColor = '#ffcf33';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };
    for (const r of this.collectRings) if (!r.taken) drawRing(r.x, r.y);
    for (const dr of this.droppedRings) drawRing(dr.x, dr.y, Math.min(1, dr.life));

    // Badniks
    for (const e of this.enemies) {
      if (!e.alive) continue;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.fillStyle = e.kind === 'motobug' ? '#ff3b5c' : '#c084fc';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(e.dir * 5, -3, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Player (Sonic-inspired blue speedster)
    const p = this.player;
    if (!(p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0)) {
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.rolling || p.spinCharge > 0) {
        ctx.rotate(p.anim * 2.5);
        ctx.fillStyle = '#2589ff';
        ctx.shadowColor = '#38f2ff';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#38f2ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius - 4, 0, Math.PI);
        ctx.stroke();
      } else {
        ctx.scale(p.facing, 1);
        // Spikes
        ctx.fillStyle = '#2589ff';
        ctx.beginPath();
        ctx.arc(0, -3, 14, 0, Math.PI * 2);
        ctx.moveTo(-6, -12); ctx.lineTo(-22, -6); ctx.lineTo(-8, 0);
        ctx.moveTo(-6, -4); ctx.lineTo(-24, 4); ctx.lineTo(-8, 8);
        ctx.fill();
        // Eye & red sneakers
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(3, -10, 6, 8);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(6, -7, 3, 4);
        ctx.fillStyle = '#ff3b5c';
        ctx.fillRect(-10, 11, 10, 6);
        ctx.fillRect(2, 11, 10, 6);
      }
      ctx.restore();
    }

    // Particles
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = pt.life / pt.maxLife;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    // Act title card
    if (this.bannerTimer > 0 && this.state === 'playing') {
      const a = Math.min(1, this.bannerTimer / 0.5);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(5, 8, 20, 0.6)';
      ctx.fillRect(0, this.viewH * 0.3 - 46, this.viewW, 84);
      ctx.fillStyle = '#38f2ff';
      ctx.font = "800 13px 'Segoe UI', sans-serif";
      ctx.fillText(`ACT ${this.zoneIdx + 1} OF ${ZONES.length}`, this.viewW / 2, this.viewH * 0.3 - 18);
      ctx.fillStyle = '#ffffff';
      ctx.font = "900 34px 'Segoe UI', sans-serif";
      ctx.fillText(z.name, this.viewW / 2, this.viewH * 0.3 + 20);
      ctx.restore();
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new SonicGame();
});
