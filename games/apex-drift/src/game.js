import { RaceAudio } from './audio.js';
import { TRACK_DEFS, Track } from './track.js';

const TOTAL_LAPS = 3;
const STORAGE_KEY_PREFIX = 'apex_drift_best_';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

class RacingGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new RaceAudio();

    this.hud = document.getElementById('hud');
    this.posDisplay = document.getElementById('pos-display');
    this.lapDisplay = document.getElementById('lap-display');
    this.raceTimeEl = document.getElementById('race-time');
    this.lapTimeEl = document.getElementById('lap-time');
    this.speedEl = document.getElementById('speed-value');
    this.nitroFill = document.getElementById('nitro-fill');
    this.countdownEl = document.getElementById('countdown-banner');
    this.muteBtn = document.getElementById('mute-btn');

    this.titleScreen = document.getElementById('title-screen');
    this.pauseScreen = document.getElementById('pause-screen');
    this.finishScreen = document.getElementById('finish-screen');

    this.selectedTrackIdx = 0;
    this.track = new Track(TRACK_DEFS[0]);
    this.state = 'title'; // title | countdown | racing | paused | finished
    this.keys = new Set();
    this.camera = { x: 0, y: 0, angle: -Math.PI / 2, zoom: 1.16, shake: 0 };

    this.cars = [];
    this.skidMarks = [];
    this.particles = [];

    this.countdownTimer = 0;
    this.lastBeepNum = 4;
    this.raceTime = 0;
    this.lapStartTime = 0;
    this.bestLapTime = Infinity;

    this.bindEvents();
    this.resize();
    this.refreshBestDisplay();
    this.setupGrid();

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.state === 'racing') this.setPaused(true);
        else if (this.state === 'paused') this.setPaused(false);
      } else if (e.code === 'KeyM') {
        this.toggleMute();
      } else if (e.code === 'KeyR' && this.state === 'racing') {
        this.recoverPlayer();
      }
      if (e.code === 'Space' && (this.state === 'racing' || this.state === 'countdown')) {
        e.preventDefault();
      }
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    document.querySelectorAll('.track-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.track-btn').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.selectedTrackIdx = Number(btn.dataset.track);
        this.track = new Track(TRACK_DEFS[this.selectedTrackIdx]);
        this.refreshBestDisplay();
      });
    });

    document.getElementById('start-btn').addEventListener('click', () => this.startRace());
    document.getElementById('retry-btn').addEventListener('click', () => this.startRace());
    document.getElementById('restart-pause-btn').addEventListener('click', () => this.startRace());
    document.getElementById('resume-btn').addEventListener('click', () => this.setPaused(false));
    document.getElementById('quit-btn').addEventListener('click', () => this.returnToMenu());
    document.getElementById('menu-btn').addEventListener('click', () => this.returnToMenu());
    document.getElementById('pause-btn').addEventListener('click', () => {
      if (this.state === 'racing') this.setPaused(true);
      else if (this.state === 'paused') this.setPaused(false);
    });
    this.muteBtn.addEventListener('click', () => this.toggleMute());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.canvas.width = Math.floor(this.viewW * dpr);
    this.canvas.height = Math.floor(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  toggleMute() {
    const muted = this.audio.toggleMute();
    this.muteBtn.textContent = `SFX: ${muted ? 'OFF' : 'ON'}`;
    this.muteBtn.classList.toggle('active', !muted);
    if (!muted && (this.state === 'racing' || this.state === 'countdown')) {
      this.audio.startEngine();
    }
  }

  refreshBestDisplay() {
    const best = Number(localStorage.getItem(STORAGE_KEY_PREFIX + this.track.id) || 0);
    document.getElementById('best-race-time').textContent = best > 0 ? this.formatTime(best) : '--:--.--';
  }

  setupGrid() {
    const colors = [
      { body: '#38f2ff', trim: '#ffffff', name: 'YOU' },
      { body: '#ff3b5c', trim: '#ffd166', name: 'VIPER' },
      { body: '#ffbe3b', trim: '#ffffff', name: 'BLITZ' },
      { body: '#a855f7', trim: '#e9d5ff', name: 'NOVA' },
    ];

    const startIdx = this.track.samples.length - 8;
    this.cars = colors.map((cfg, idx) => {
      const sample = this.track.sampleAtIndex(startIdx - idx * 3);
      const laneOffset = (idx % 2 === 0 ? -1 : 1) * 34;
      const angle = Math.atan2(sample.ty, sample.tx);

      return {
        isPlayer: idx === 0,
        name: cfg.name,
        color: cfg.body,
        trim: cfg.trim,
        x: sample.x + sample.nx * laneOffset,
        y: sample.y + sample.ny * laneOffset,
        vx: 0,
        vy: 0,
        angle,
        radius: 17,
        nitro: 100,
        drifting: false,
        boosting: false,
        lap: 1,
        maxCheckpoint: 0,
        trackProgress: 0,
        totalScore: 0,
        finished: false,
        finishTime: 0,
        aiSkill: idx === 1 ? 1.0 : idx === 2 ? 0.94 : 0.89,
        aiLaneOffset: (idx - 2) * 28,
      };
    });

    this.skidMarks = [];
    this.particles = [];
    this.raceTime = 0;
    this.lapStartTime = 0;
    this.bestLapTime = Infinity;

    const p = this.cars[0];
    this.camera.x = p.x;
    this.camera.y = p.y;
    this.camera.angle = p.angle;
    this.camera.zoom = 1.16;
  }

  startRace() {
    this.track = new Track(TRACK_DEFS[this.selectedTrackIdx]);
    this.setupGrid();
    this.state = 'countdown';
    this.countdownTimer = 3.2;
    this.lastBeepNum = 4;

    this.titleScreen.classList.add('hidden');
    this.pauseScreen.classList.add('hidden');
    this.finishScreen.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.countdownEl.classList.remove('hidden');
    this.audio.startEngine();
  }

  setPaused(paused) {
    if (paused) {
      this.prevState = this.state;
      this.state = 'paused';
      this.pauseScreen.classList.remove('hidden');
      this.audio.stopEngine();
    } else {
      this.state = this.prevState || 'racing';
      this.pauseScreen.classList.add('hidden');
      this.audio.startEngine();
      this.lastFrame = performance.now();
    }
  }

  returnToMenu() {
    this.state = 'title';
    this.audio.stopEngine();
    this.hud.classList.add('hidden');
    this.pauseScreen.classList.add('hidden');
    this.finishScreen.classList.add('hidden');
    this.titleScreen.classList.remove('hidden');
    this.refreshBestDisplay();
  }

  recoverPlayer() {
    const p = this.cars[0];
    const proj = this.track.project(p.x, p.y);
    p.x = proj.point.x;
    p.y = proj.point.y;
    p.vx = 0;
    p.vy = 0;
    p.angle = Math.atan2(proj.point.ty, proj.point.tx);
    this.camera.x = p.x;
    this.camera.y = p.y;
    this.camera.angle = p.angle;
  }

  loop(now) {
    const dt = Math.min((now - this.lastFrame) / 1000, 0.05);
    this.lastFrame = now;

    if (this.state === 'countdown') {
      this.countdownTimer -= dt;
      const ceil = Math.ceil(this.countdownTimer);
      if (ceil > 0) {
        this.countdownEl.textContent = String(ceil);
        if (ceil < this.lastBeepNum) {
          this.lastBeepNum = ceil;
          this.audio.beep(480, 0.12, 0.08);
        }
      } else {
        this.countdownEl.textContent = 'GO!';
        this.audio.beep(880, 0.22, 0.1);
        this.state = 'racing';
        setTimeout(() => this.countdownEl.classList.add('hidden'), 650);
      }
      this.updateCamera(dt);
      this.updateHud();
    } else if (this.state === 'racing') {
      this.update(dt);
    }

    this.render();
    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    this.raceTime += dt;

    for (const car of this.cars) {
      if (car.isPlayer) this.updatePlayerCar(car, dt);
      else this.updateAiCar(car, dt);
    }

    this.resolveCarCollisions();
    this.updateTrackProgress(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);
    this.updateHud();
  }

  updatePlayerCar(car, dt) {
    const throttle = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 0.65 : 0);
    const steer = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const wantDrift = this.keys.has('Space');
    const wantBoost = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyN')) && car.nitro > 4;

    car.drifting = wantDrift && Math.hypot(car.vx, car.vy) > 140;
    car.boosting = wantBoost && throttle >= 0;

    if (car.boosting) {
      car.nitro = Math.max(0, car.nitro - 36 * dt);
    } else if (car.drifting) {
      car.nitro = Math.min(100, car.nitro + 24 * dt);
    } else {
      car.nitro = Math.min(100, car.nitro + 4 * dt);
    }

    this.applyCarPhysics(car, throttle, steer, dt, 1.0);

    const speedNorm = clamp(Math.hypot(car.vx, car.vy) / 680, 0, 1);
    this.audio.updateEngine(speedNorm, car.boosting);
  }

  updateAiCar(car, dt) {
    const proj = this.track.project(car.x, car.y);
    const lookIdx = (proj.idx + 12) % this.track.samples.length;
    const targetPt = this.track.sampleAtIndex(lookIdx);
    const tx = targetPt.x + targetPt.nx * car.aiLaneOffset;
    const ty = targetPt.y + targetPt.ny * car.aiLaneOffset;

    const desiredAngle = Math.atan2(ty - car.y, tx - car.x);
    const diff = wrapAngle(desiredAngle - car.angle);
    const steer = clamp(diff * 2.2, -1, 1);

    const upcomingCurve = this.track.sampleAtIndex(proj.idx + 8).curvature;
    const throttle = upcomingCurve > 0.25 && Math.hypot(car.vx, car.vy) > 360 ? 0.35 : 0.96;

    car.drifting = Math.abs(diff) > 0.55 && Math.hypot(car.vx, car.vy) > 220;
    car.boosting = false;

    this.applyCarPhysics(car, throttle, steer, dt, car.aiSkill);
  }

  applyCarPhysics(car, throttle, steer, dt, skillMult) {
    const fwdX = Math.cos(car.angle);
    const fwdY = Math.sin(car.angle);
    const rightX = -fwdY;
    const rightY = fwdX;

    let fwdSpeed = car.vx * fwdX + car.vy * fwdY;
    let latSpeed = car.vx * rightX + car.vy * rightY;

    const proj = this.track.project(car.x, car.y);
    const offRoad = proj.distToCenter > this.track.roadHalfWidth;

    const accelPower = (car.boosting ? 840 : 540) * skillMult * (offRoad ? 0.68 : 1);
    fwdSpeed += throttle * accelPower * dt;

    // Aerodynamic drag & rolling resistance
    const drag = offRoad ? 2.6 : 0.95;
    fwdSpeed *= Math.exp(-drag * dt);

    // Steering proportional to speed
    const speedFactor = clamp(Math.abs(fwdSpeed) / 140, 0, 1);
    const turnDir = fwdSpeed >= -10 ? 1 : -1;
    const turnRate = (car.drifting ? 3.45 : 2.55) * speedFactor * turnDir;
    car.angle += steer * turnRate * dt;

    // Lateral grip (lower grip during drift = slide!)
    const latGrip = car.drifting ? 2.4 : 8.5;
    latSpeed *= Math.exp(-latGrip * dt);

    const newFwdX = Math.cos(car.angle);
    const newFwdY = Math.sin(car.angle);
    const newRightX = -newFwdY;
    const newRightY = newFwdX;

    car.vx = newFwdX * fwdSpeed + newRightX * latSpeed;
    car.vy = newFwdY * fwdSpeed + newRightY * latSpeed;

    car.x += car.vx * dt;
    car.y += car.vy * dt;

    // Skid marks & drift smoke
    if (car.drifting || Math.abs(latSpeed) > 95) {
      const rearX = car.x - newFwdX * 14;
      const rearY = car.y - newFwdY * 14;
      this.skidMarks.push({
        x1: rearX + newRightX * 7,
        y1: rearY + newRightY * 7,
        x2: rearX - newRightX * 7,
        y2: rearY - newRightY * 7,
        alpha: 0.45,
      });
      if (this.skidMarks.length > 750) this.skidMarks.shift();

      if (Math.random() < 0.55) {
        this.particles.push({
          x: rearX,
          y: rearY,
          vx: (Math.random() - 0.5) * 40,
          vy: (Math.random() - 0.5) * 40,
          life: 0.35,
          maxLife: 0.35,
          radius: 5,
          color: 'rgba(220, 230, 245, 0.55)',
        });
      }
    }

    if (car.boosting && Math.random() < 0.85) {
      this.particles.push({
        x: car.x - newFwdX * 18,
        y: car.y - newFwdY * 18,
        vx: -newFwdX * 160 + (Math.random() - 0.5) * 35,
        vy: -newFwdY * 160 + (Math.random() - 0.5) * 35,
        life: 0.22,
        maxLife: 0.22,
        radius: 4.5,
        color: '#38f2ff',
      });
    }

    // Outer barrier collision
    const postProj = this.track.project(car.x, car.y);
    const maxOffset = this.track.wallHalfWidth - car.radius;
    if (postProj.distToCenter > maxOffset) {
      const pt = postProj.point;
      const dx = car.x - pt.x;
      const dy = car.y - pt.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d;
      const ny = dy / d;
      car.x = pt.x + nx * maxOffset;
      car.y = pt.y + ny * maxOffset;

      const vn = car.vx * nx + car.vy * ny;
      if (vn > 0) {
        car.vx -= nx * vn * 1.35;
        car.vy -= ny * vn * 1.35;
        car.vx *= 0.85;
        car.vy *= 0.85;
        if (car.isPlayer && vn > 90) {
          this.camera.shake = Math.max(this.camera.shake, 7);
          this.audio.bump();
        }
      }
    }
  }

  resolveCarCollisions() {
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0 && d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          const nx = dx / d;
          const ny = dy / d;
          const overlap = (minDist - d) * 0.5;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const sepVel = rvx * nx + rvy * ny;
          if (sepVel < 0) {
            const impulse = sepVel * 0.65;
            a.vx += nx * impulse;
            a.vy += ny * impulse;
            b.vx -= nx * impulse;
            b.vy -= ny * impulse;
            if ((a.isPlayer || b.isPlayer) && Math.abs(sepVel) > 85) {
              this.audio.bump();
            }
          }
        }
      }
    }
  }

  updateTrackProgress() {
    for (const car of this.cars) {
      if (car.finished) continue;
      const proj = this.track.project(car.x, car.y);
      const p = proj.progress;

      // Checkpoint progression across 4 quarters prevents reverse-lap exploits
      if (car.maxCheckpoint === 0 && p > 0.2 && p < 0.45) car.maxCheckpoint = 1;
      else if (car.maxCheckpoint === 1 && p > 0.45 && p < 0.72) car.maxCheckpoint = 2;
      else if (car.maxCheckpoint === 2 && p > 0.72) car.maxCheckpoint = 3;
      else if (car.maxCheckpoint === 3 && p < 0.15) {
        car.maxCheckpoint = 0;
        if (car.isPlayer) {
          const lapDuration = this.raceTime - this.lapStartTime;
          if (lapDuration < this.bestLapTime) this.bestLapTime = lapDuration;
          this.lapStartTime = this.raceTime;
          this.audio.lap();
        }
        car.lap += 1;
        if (car.lap > TOTAL_LAPS) {
          car.finished = true;
          car.finishTime = this.raceTime;
          if (car.isPlayer) {
            this.finishRace();
          }
        }
      }

      car.trackProgress = p;
      // Handle starting behind finish line on lap 1 before passing checkpoint 1
      const adjustedProgress = car.lap === 1 && car.maxCheckpoint === 0 && p > 0.8 ? p - 1 : p;
      car.totalScore = car.finished ? 1000 - car.finishTime : car.lap + adjustedProgress;
    }
  }

  finishRace() {
    this.state = 'finished';
    this.audio.stopEngine();
    this.audio.finish();
    this.hud.classList.add('hidden');

    const sorted = [...this.cars].sort((a, b) => b.totalScore - a.totalScore);
    const place = sorted.findIndex((c) => c.isPlayer) + 1;
    const suffixes = ['1ST', '2ND', '3RD', '4TH'];

    const storageKey = STORAGE_KEY_PREFIX + this.track.id;
    const prevBest = Number(localStorage.getItem(storageKey) || 0);
    const isRecord = prevBest === 0 || this.raceTime < prevBest;
    if (isRecord) {
      localStorage.setItem(storageKey, String(this.raceTime));
    }

    document.getElementById('finish-place').textContent = `${suffixes[place - 1]} PLACE!`;
    document.getElementById('final-total').textContent = this.formatTime(this.raceTime);
    document.getElementById('final-best-lap').textContent =
      this.bestLapTime < Infinity ? this.formatTime(this.bestLapTime) : this.formatTime(this.raceTime);
    document.getElementById('new-record-badge').classList.toggle('hidden', !isRecord);
    this.finishScreen.classList.remove('hidden');
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  updateCamera(dt) {
    const p = this.cars[0];
    // Lock camera position to player so the car remains anchored in the viewer spot
    this.camera.x = p.x;
    this.camera.y = p.y;

    // Rotate the world to keep the player's car facing straight ahead with slight drift lean
    const angleDiff = wrapAngle(p.angle - this.camera.angle);
    this.camera.angle = wrapAngle(this.camera.angle + angleDiff * (1 - Math.exp(-16 * dt)));

    const speedNorm = clamp(Math.hypot(p.vx, p.vy) / 680, 0, 1);
    const targetZoom = 1.18 - speedNorm * 0.14 - (p.boosting ? 0.05 : 0);
    this.camera.zoom += (targetZoom - this.camera.zoom) * (1 - Math.exp(-6 * dt));

    this.camera.shake = Math.max(0, this.camera.shake - 25 * dt);
  }

  formatTime(sec) {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    const whole = Math.floor(rem);
    const ms = Math.floor((rem - whole) * 100);
    return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
  }

  updateHud() {
    const p = this.cars[0];
    const sorted = [...this.cars].sort((a, b) => b.totalScore - a.totalScore);
    const pos = sorted.findIndex((c) => c.isPlayer) + 1;
    const suffixes = ['1st', '2nd', '3rd', '4th'];

    this.posDisplay.textContent = `${suffixes[pos - 1]} / ${this.cars.length}`;
    this.lapDisplay.textContent = `${Math.min(p.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`;
    this.raceTimeEl.textContent = this.formatTime(this.raceTime);
    this.lapTimeEl.textContent = `LAP ${this.formatTime(Math.max(0, this.raceTime - this.lapStartTime))}`;

    const kmh = Math.round(Math.hypot(p.vx, p.vy) * 0.42);
    this.speedEl.textContent = String(kmh);
    this.nitroFill.style.width = `${p.nitro}%`;
  }

  render() {
    const ctx = this.ctx;
    ctx.fillStyle = '#0f1b24';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const sx = this.camera.shake > 0 ? (Math.random() - 0.5) * this.camera.shake : 0;
    const sy = this.camera.shake > 0 ? (Math.random() - 0.5) * this.camera.shake : 0;

    // Anchor the player's car in the lower-center viewer spot, looking straight ahead
    const viewerX = this.viewW / 2;
    const viewerY = this.viewH * 0.7;

    ctx.save();
    ctx.translate(viewerX + sx, viewerY + sy);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.rotate(-(this.camera.angle + Math.PI / 2));
    ctx.translate(-this.camera.x, -this.camera.y);

    this.renderTrack(ctx);
    this.renderSkidMarks(ctx);
    this.renderHeadlights(ctx);
    this.renderParticles(ctx);
    this.renderCars(ctx);

    ctx.restore();

    this.renderSpeedOverlay(ctx);

    if (this.state === 'racing' || this.state === 'countdown' || this.state === 'paused') {
      this.renderMinimap(ctx);
    }
  }

  renderHeadlights(ctx) {
    for (const car of this.cars) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);
      const beamLen = car.isPlayer ? 260 : 160;
      const beamSpread = car.isPlayer ? 92 : 55;
      const grad = ctx.createLinearGradient(18, 0, 18 + beamLen, 0);
      grad.addColorStop(0, car.isPlayer ? 'rgba(254, 240, 138, 0.24)' : 'rgba(254, 240, 138, 0.12)');
      grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(18, -8);
      ctx.lineTo(18 + beamLen, -beamSpread);
      ctx.lineTo(18 + beamLen, beamSpread);
      ctx.lineTo(18, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  renderSpeedOverlay(ctx) {
    const p = this.cars[0];
    if (!p || (this.state !== 'racing' && this.state !== 'countdown')) return;
    const speedNorm = clamp(Math.hypot(p.vx, p.vy) / 680, 0, 1);
    if (speedNorm < 0.55 && !p.boosting) return;

    const intensity = p.boosting ? 0.28 : (speedNorm - 0.55) * 0.35;
    ctx.save();
    ctx.strokeStyle = p.boosting ? `rgba(56, 242, 255, ${intensity})` : `rgba(255, 255, 255, ${intensity})`;
    ctx.lineWidth = 2;
    const count = p.boosting ? 18 : 10;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const x = this.viewW / 2 + side * (this.viewW * (0.28 + ((i * 37) % 20) * 0.01));
      const y = ((this.raceTime * 1400 + i * 197) % (this.viewH + 120)) - 60;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + (p.boosting ? 68 : 42));
      ctx.stroke();
    }
    ctx.restore();
  }

  renderTrack(ctx) {
    const samples = this.track.samples;
    const drawSplinePath = () => {
      ctx.beginPath();
      samples.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
      ctx.closePath();
    };

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Outer barrier
    drawSplinePath();
    ctx.strokeStyle = '#ff3b5c';
    ctx.lineWidth = this.track.wallHalfWidth * 2 + 12;
    ctx.stroke();

    // Runoff gravel / shoulder
    drawSplinePath();
    ctx.strokeStyle = '#1b2638';
    ctx.lineWidth = this.track.wallHalfWidth * 2;
    ctx.stroke();

    // Racing curb
    drawSplinePath();
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = this.track.roadHalfWidth * 2 + 16;
    ctx.stroke();

    ctx.save();
    drawSplinePath();
    ctx.strokeStyle = '#ef4444';
    ctx.setLineDash([28, 28]);
    ctx.lineWidth = this.track.roadHalfWidth * 2 + 16;
    ctx.stroke();
    ctx.restore();

    // Asphalt surface
    drawSplinePath();
    ctx.strokeStyle = '#273142';
    ctx.lineWidth = this.track.roadHalfWidth * 2;
    ctx.stroke();

    // Dashed centerline
    ctx.save();
    drawSplinePath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.setLineDash([24, 28]);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();

    // Start / Finish checkered line
    const s0 = samples[0];
    const angle = Math.atan2(s0.ty, s0.tx);
    ctx.save();
    ctx.translate(s0.x, s0.y);
    ctx.rotate(angle);
    const cols = 2;
    const rows = 12;
    const cellW = 10;
    const cellH = (this.track.roadHalfWidth * 2) / rows;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = (c + r) % 2 === 0 ? '#ffffff' : '#111827';
        ctx.fillRect(-cellW + c * cellW, -this.track.roadHalfWidth + r * cellH, cellW, cellH);
      }
    }
    ctx.restore();
  }

  renderSkidMarks(ctx) {
    ctx.strokeStyle = 'rgba(10, 12, 18, 0.42)';
    ctx.lineWidth = 4;
    for (const sk of this.skidMarks) {
      ctx.beginPath();
      ctx.arc(sk.x1, sk.y1, 2.2, 0, Math.PI * 2);
      ctx.arc(sk.x2, sk.y2, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10, 12, 18, 0.4)';
      ctx.fill();
    }
  }

  renderParticles(ctx) {
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = pt.life / pt.maxLife;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderCars(ctx) {
    for (const car of this.cars) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.rotate(car.angle);

      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(-20, -11, 42, 24);

      // Tires
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(8, -13, 10, 4);
      ctx.fillRect(8, 9, 10, 4);
      ctx.fillRect(-16, -13, 10, 4);
      ctx.fillRect(-16, 9, 10, 4);

      // Chassis
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.roundRect(-20, -10, 40, 20, 5);
      ctx.fill();

      // Racing stripe & windshield
      ctx.fillStyle = car.trim;
      ctx.fillRect(-16, -2.5, 32, 5);
      ctx.fillStyle = '#091224';
      ctx.fillRect(-2, -7.5, 13, 15);

      // Headlights
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(17, -8, 3, 4);
      ctx.fillRect(17, 4, 3, 4);

      ctx.restore();
    }
  }

  renderMinimap(ctx) {
    const size = 148;
    const pad = 20;
    const x0 = pad;
    const y0 = this.viewH - size - pad;
    const b = this.track.bounds;
    const span = Math.max(b.maxX - b.minX, b.maxY - b.minY) || 1;
    const scale = (size - 24) / span;
    const cx = x0 + size / 2;
    const cy = y0 + size / 2;
    const midX = (b.minX + b.maxX) / 2;
    const midY = (b.minY + b.maxY) / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 15, 28, 0.8)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x0, y0, size, size, 10);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    this.track.samples.forEach((s, i) => {
      const mx = cx + (s.x - midX) * scale;
      const my = cy + (s.y - midY) * scale;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 4;
    ctx.stroke();

    for (const car of this.cars) {
      const mx = cx + (car.x - midX) * scale;
      const my = cy + (car.y - midY) * scale;
      ctx.fillStyle = car.color;
      if (car.isPlayer) {
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(car.angle);
        ctx.beginPath();
        ctx.moveTo(6.5, 0);
        ctx.lineTo(-4.5, -4);
        ctx.lineTo(-4.5, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new RacingGame();
});
