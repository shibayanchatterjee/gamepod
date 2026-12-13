import { SoundFX } from './audio.js';
import { pickUpgradeChoices } from './upgrades.js';

const ARENA_SIZE = 2800;
const HALF_ARENA = ARENA_SIZE / 2;
const WAVE_DURATION = 25; // seconds per wave

const STORAGE_SCORE_KEY = 'neon_vanguard_best_score';
const STORAGE_WAVE_KEY = 'neon_vanguard_best_wave';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const distSq = (ax, ay, bx, by) => {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
};
const randRange = (min, max) => min + Math.random() * (max - min);

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.sfx = new SoundFX();

    // DOM elements
    this.hud = document.getElementById('hud');
    this.hullBar = document.getElementById('hull-bar');
    this.hullText = document.getElementById('hull-text');
    this.novaBar = document.getElementById('nova-bar');
    this.novaText = document.getElementById('nova-text');
    this.waveBadge = document.getElementById('wave-badge');
    this.timerDisplay = document.getElementById('timer-display');
    this.xpBar = document.getElementById('xp-bar');
    this.levelText = document.getElementById('level-text');
    this.scoreDisplay = document.getElementById('score-display');
    this.comboDisplay = document.getElementById('combo-display');
    this.bossHud = document.getElementById('boss-hud');
    this.bossName = document.getElementById('boss-name');
    this.bossBar = document.getElementById('boss-bar');

    this.titleScreen = document.getElementById('title-screen');
    this.upgradeScreen = document.getElementById('upgrade-screen');
    this.upgradeHeading = document.getElementById('upgrade-heading');
    this.upgradeCards = document.getElementById('upgrade-cards');
    this.pauseScreen = document.getElementById('pause-screen');
    this.gameoverScreen = document.getElementById('gameover-screen');

    this.autoAimBtn = document.getElementById('autoaim-btn');
    this.muteBtn = document.getElementById('mute-btn');
    this.muteBtn.classList.add('active');

    // State
    this.state = 'title'; // title | playing | upgrade | paused | gameover
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false };
    this.camera = { x: 0, y: 0, shake: 0 };
    this.autoAim = false;

    this.bestScore = Number(localStorage.getItem(STORAGE_SCORE_KEY) || 0);
    this.bestWave = Number(localStorage.getItem(STORAGE_WAVE_KEY) || 1);
    this.refreshBestDisplay();

    this.stars = this.createStars(260);
    this.resetWorld();
    this.bindEvents();
    this.resize();

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  createStars(count) {
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push({
        x: randRange(-HALF_ARENA - 500, HALF_ARENA + 500),
        y: randRange(-HALF_ARENA - 500, HALF_ARENA + 500),
        r: randRange(0.7, 2.2),
        depth: randRange(0.25, 0.85),
        alpha: randRange(0.25, 0.85),
      });
    }
    return list;
  }

  refreshBestDisplay() {
    document.getElementById('best-score-title').textContent = this.bestScore.toLocaleString();
    document.getElementById('best-wave-title').textContent = String(this.bestWave);
  }

  resetWorld() {
    this.player = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      radius: 15,
      hp: 100,
      maxHp: 100,
      speed: 310,
      fireCooldown: 0,
      baseFireInterval: 0.16,
      fireRateMult: 1,
      damageMult: 1,
      bulletSpeedMult: 1,
      multishot: 1,
      pierce: 0,
      orbitals: 0,
      orbitalAngle: 0,
      orbitalSpeed: 2.6,
      chainLevel: 0,
      magnetRadius: 125,
      dashCooldown: 0,
      dashCooldownMax: 1.8,
      dashTimer: 0,
      dashDirX: 0,
      dashDirY: 0,
      invulnTimer: 0,
      novaCharge: 0,
      novaGainMult: 1,
      novaRadius: 340,
      xp: 0,
      xpNeeded: 40,
      level: 1,
    };

    this.upgradeRanks = {};
    this.bullets = [];
    this.enemyBullets = [];
    this.enemies = [];
    this.gems = [];
    this.particles = [];
    this.shockwaves = [];
    this.lightningArcs = [];
    this.afterimages = [];
    this.floatingTexts = [];

    this.elapsed = 0;
    this.wave = 1;
    this.score = 0;
    this.kills = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.spawnTimer = 0.6;
    this.bossSpawnedForWave = 0;
    this.banner = { text: 'WAVE 1 — ENGAGE', timer: 2.2, color: '#38f2ff' };

    this.camera.x = 0;
    this.camera.y = 0;
    this.camera.shake = 0;
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resize());

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keys.add(code);

      if (code === 'KeyP' || code === 'Escape') {
        if (this.state === 'playing') this.setPaused(true);
        else if (this.state === 'paused') this.setPaused(false);
      } else if (code === 'KeyQ' && this.state === 'playing') {
        this.toggleAutoAim();
      } else if (code === 'KeyM') {
        this.toggleMute();
      } else if ((code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') && this.state === 'playing') {
        e.preventDefault();
        this.tryDash();
      } else if (code === 'KeyE' && this.state === 'playing') {
        this.tryNova();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
    });

    this.canvas.addEventListener('mousedown', (e) => {
      this.sfx.ensureContext();
      if (e.button === 0) this.mouse.down = true;
      if (e.button === 2 && this.state === 'playing') this.tryNova();
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouse.down = false;
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // UI Buttons
    document.getElementById('start-btn').addEventListener('click', () => this.startGame());
    document.getElementById('retry-btn').addEventListener('click', () => this.startGame());
    document.getElementById('restart-pause-btn').addEventListener('click', () => this.startGame());
    document.getElementById('resume-btn').addEventListener('click', () => this.setPaused(false));
    document.getElementById('quit-btn').addEventListener('click', () => this.returnToTitle());
    document.getElementById('menu-btn').addEventListener('click', () => this.returnToTitle());
    document.getElementById('pause-btn').addEventListener('click', () => {
      if (this.state === 'playing') this.setPaused(true);
      else if (this.state === 'paused') this.setPaused(false);
    });
    this.autoAimBtn.addEventListener('click', () => this.toggleAutoAim());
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

  toggleAutoAim() {
    this.autoAim = !this.autoAim;
    this.autoAimBtn.textContent = `AIM: ${this.autoAim ? 'AUTO' : 'MANUAL'}`;
    this.autoAimBtn.classList.toggle('active', this.autoAim);
  }

  toggleMute() {
    const muted = this.sfx.toggleMute();
    this.muteBtn.textContent = `SFX: ${muted ? 'OFF' : 'ON'}`;
    this.muteBtn.classList.toggle('active', !muted);
  }

  startGame() {
    this.sfx.ensureContext();
    this.resetWorld();
    this.state = 'playing';
    this.titleScreen.classList.add('hidden');
    this.upgradeScreen.classList.add('hidden');
    this.pauseScreen.classList.add('hidden');
    this.gameoverScreen.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.updateHud();
  }

  returnToTitle() {
    this.state = 'title';
    this.hud.classList.add('hidden');
    this.pauseScreen.classList.add('hidden');
    this.gameoverScreen.classList.add('hidden');
    this.upgradeScreen.classList.add('hidden');
    this.titleScreen.classList.remove('hidden');
    this.refreshBestDisplay();
  }

  setPaused(paused) {
    this.state = paused ? 'paused' : 'playing';
    this.pauseScreen.classList.toggle('hidden', !paused);
    this.lastFrame = performance.now();
  }

  loop(now) {
    const rawDt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.state === 'playing') {
      this.update(dt);
    }

    this.render();
    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    const p = this.player;
    this.elapsed += dt;

    // Wave progression
    const nextWave = Math.floor(this.elapsed / WAVE_DURATION) + 1;
    if (nextWave > this.wave) {
      this.wave = nextWave;
      this.banner = { text: `WAVE ${this.wave}`, timer: 2.1, color: '#38f2ff' };
      if (this.wave % 3 === 0 && this.bossSpawnedForWave !== this.wave) {
        this.bossSpawnedForWave = this.wave;
        this.spawnBoss();
      }
    }

    if (this.banner.timer > 0) this.banner.timer -= dt;

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }

    this.updatePlayer(dt);
    this.updateSpawning(dt);
    this.updateBullets(dt);
    this.updateEnemyBullets(dt);
    this.updateEnemies(dt);
    this.updateOrbitals(dt);
    this.updateGems(dt);
    this.updateEffects(dt);
    this.updateCamera(dt);
    this.updateHud();
  }

  findNearestEnemy(x, y) {
    let best = null;
    let bestDist = Infinity;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d2 = distSq(x, y, e.x, e.y);
      if (d2 < bestDist) {
        bestDist = d2;
        best = e;
      }
    }
    return best;
  }

  updatePlayer(dt) {
    const p = this.player;
    if (p.invulnTimer > 0) p.invulnTimer -= dt;
    if (p.dashCooldown > 0) p.dashCooldown -= dt;
    if (p.fireCooldown > 0) p.fireCooldown -= dt;

    let moveX = 0;
    let moveY = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;

    const mag = Math.hypot(moveX, moveY);
    if (mag > 0) {
      moveX /= mag;
      moveY /= mag;
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      const dashSpeed = p.speed * 3.1;
      p.vx = p.dashDirX * dashSpeed;
      p.vy = p.dashDirY * dashSpeed;
      this.afterimages.push({ x: p.x, y: p.y, angle: p.angle, life: 0.22, maxLife: 0.22 });
    } else {
      const targetVx = moveX * p.speed;
      const targetVy = moveY * p.speed;
      const accel = 1 - Math.exp(-14 * dt);
      p.vx += (targetVx - p.vx) * accel;
      p.vy += (targetVy - p.vy) * accel;
    }

    p.x = clamp(p.x + p.vx * dt, -HALF_ARENA + 24, HALF_ARENA - 24);
    p.y = clamp(p.y + p.vy * dt, -HALF_ARENA + 24, HALF_ARENA - 24);

    // Thruster particles
    if (Math.hypot(p.vx, p.vy) > 60 && Math.random() < 0.7) {
      const backX = p.x - Math.cos(p.angle) * 16;
      const backY = p.y - Math.sin(p.angle) * 16;
      this.particles.push({
        x: backX + randRange(-4, 4),
        y: backY + randRange(-4, 4),
        vx: -Math.cos(p.angle) * randRange(50, 120) + randRange(-25, 25),
        vy: -Math.sin(p.angle) * randRange(50, 120) + randRange(-25, 25),
        life: 0.22,
        maxLife: 0.22,
        radius: randRange(2, 4),
        color: p.dashTimer > 0 ? '#38f2ff' : '#4dff9b',
      });
    }

    // Aiming & Firing
    let shouldFire = this.mouse.down;
    if (this.autoAim && this.enemies.length > 0) {
      const target = this.findNearestEnemy(p.x, p.y);
      if (target) {
        p.angle = Math.atan2(target.y - p.y, target.x - p.x);
        shouldFire = true;
      }
    } else {
      const worldMouseX = this.mouse.x - this.viewW / 2 + this.camera.x;
      const worldMouseY = this.mouse.y - this.viewH / 2 + this.camera.y;
      p.angle = Math.atan2(worldMouseY - p.y, worldMouseX - p.x);
    }

    if (shouldFire && p.fireCooldown <= 0) {
      this.firePlayerWeapon();
      p.fireCooldown = p.baseFireInterval / p.fireRateMult;
    }

    // Passive Nova trickle
    p.novaCharge = Math.min(100, p.novaCharge + dt * 2.2 * p.novaGainMult);
  }

  tryDash() {
    const p = this.player;
    if (p.dashCooldown > 0 || p.dashTimer > 0) return;

    let dx = 0;
    let dy = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) dy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) dy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dx += 1;

    const len = Math.hypot(dx, dy);
    if (len > 0) {
      dx /= len;
      dy /= len;
    } else {
      dx = Math.cos(p.angle);
      dy = Math.sin(p.angle);
    }

    p.dashDirX = dx;
    p.dashDirY = dy;
    p.dashTimer = 0.16;
    p.invulnTimer = Math.max(p.invulnTimer, 0.24);
    p.dashCooldown = p.dashCooldownMax;
    this.sfx.dash();
    this.spawnBurst(p.x, p.y, '#38f2ff', 14, 180);
  }

  tryNova() {
    const p = this.player;
    if (p.novaCharge < 100) return;
    p.novaCharge = 0;
    p.invulnTimer = Math.max(p.invulnTimer, 0.6);

    this.sfx.nova();
    this.camera.shake = Math.max(this.camera.shake, 16);
    this.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 18,
      maxRadius: p.novaRadius,
      life: 0.45,
      maxLife: 0.45,
      color: '#38f2ff',
    });

    // Clear enemy projectiles inside blast
    const rSq = p.novaRadius * p.novaRadius;
    this.enemyBullets = this.enemyBullets.filter((b) => distSq(b.x, b.y, p.x, p.y) > rSq);

    // Damage & knockback enemies
    const novaDamage = 75 * p.damageMult;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const d2 = distSq(e.x, e.y, p.x, p.y);
      if (d2 <= rSq) {
        const d = Math.sqrt(d2) || 1;
        const push = e.kind === 'boss' ? 120 : 420;
        e.vx += ((e.x - p.x) / d) * push;
        e.vy += ((e.y - p.y) / d) * push;
        this.damageEnemy(e, novaDamage, true);
      }
    }
  }

  firePlayerWeapon() {
    const p = this.player;
    const count = p.multishot;
    const spreadStep = count === 1 ? 0 : Math.min(0.14, 0.48 / count);
    const startAngle = p.angle - ((count - 1) * spreadStep) / 2;
    const speed = 760 * p.bulletSpeedMult;
    const damage = 20 * p.damageMult;

    for (let i = 0; i < count; i++) {
      const a = startAngle + i * spreadStep;
      this.bullets.push({
        x: p.x + Math.cos(a) * 18,
        y: p.y + Math.sin(a) * 18,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: 4.5,
        damage,
        pierceLeft: p.pierce,
        hitSet: new Set(),
        life: 1.35,
      });
    }

    this.sfx.shoot(count);
  }

  updateSpawning(dt) {
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const maxEnemies = Math.min(130, 18 + this.wave * 9);
    if (this.enemies.length < maxEnemies) {
      const packSize = this.wave >= 4 ? (Math.random() < 0.35 ? 3 : 2) : 1;
      for (let i = 0; i < packSize; i++) {
        this.spawnEnemy(this.pickEnemyKind());
      }
    }

    const baseInterval = Math.max(0.24, 1.15 - this.wave * 0.08);
    this.spawnTimer = baseInterval * randRange(0.75, 1.15);
  }

  pickEnemyKind() {
    const r = Math.random();
    if (this.wave >= 4 && r < 0.14) return 'splitter';
    if (this.wave >= 3 && r < 0.34) return 'orbiter';
    if (this.wave >= 2 && r < 0.58) return 'dart';
    return 'drifter';
  }

  spawnEnemy(kind, customX = null, customY = null) {
    const p = this.player;
    const spawnDist = Math.max(this.viewW, this.viewH) * 0.58 + 80;
    const theta = randRange(0, Math.PI * 2);
    const x = customX ?? clamp(p.x + Math.cos(theta) * spawnDist, -HALF_ARENA + 30, HALF_ARENA - 30);
    const y = customY ?? clamp(p.y + Math.sin(theta) * spawnDist, -HALF_ARENA + 30, HALF_ARENA - 30);

    const hpScale = 1 + (this.wave - 1) * 0.22;
    const configs = {
      drifter: { hp: 30, speed: 145, radius: 14, color: '#ff3e9d', xp: 8, score: 50 },
      dart: { hp: 22, speed: 235, radius: 12, color: '#ffbe3b', xp: 11, score: 80 },
      orbiter: { hp: 46, speed: 125, radius: 16, color: '#a855f7', xp: 15, score: 110 },
      splitter: { hp: 88, speed: 105, radius: 22, color: '#4dff9b', xp: 24, score: 170 },
      minishard: { hp: 16, speed: 195, radius: 9, color: '#86efac', xp: 5, score: 35 },
    };

    const cfg = configs[kind];
    this.enemies.push({
      id: Math.random().toString(36).slice(2),
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      hp: Math.round(cfg.hp * hpScale),
      maxHp: Math.round(cfg.hp * hpScale),
      speed: cfg.speed + Math.min(60, this.wave * 4),
      radius: cfg.radius,
      color: cfg.color,
      xp: cfg.xp,
      score: cfg.score,
      fireTimer: randRange(1.0, 2.2),
      lungeTimer: randRange(1.2, 2.5),
      lungeTelegraph: 0,
      flashTimer: 0,
      orbitalCooldown: 0,
    });
  }

  spawnBoss() {
    const p = this.player;
    const theta = randRange(0, Math.PI * 2);
    const x = clamp(p.x + Math.cos(theta) * 520, -HALF_ARENA + 80, HALF_ARENA - 80);
    const y = clamp(p.y + Math.sin(theta) * 520, -HALF_ARENA + 80, HALF_ARENA - 80);
    const tier = Math.max(1, Math.floor(this.wave / 3));
    const maxHp = Math.round(950 * (1 + (tier - 1) * 0.75));

    this.enemies.push({
      id: `boss-${this.wave}`,
      kind: 'boss',
      name: `DREADNOUGHT MK-${tier}`,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: 0,
      hp: maxHp,
      maxHp,
      speed: 98 + tier * 8,
      radius: 40,
      color: '#ff2e7a',
      xp: 160,
      score: 1800 * tier,
      spiralAngle: 0,
      fireTimer: 1.5,
      burstTimer: 4.5,
      flashTimer: 0,
      orbitalCooldown: 0,
    });

    this.banner = { text: `WARNING: DREADNOUGHT MK-${tier} DETECTED`, timer: 3.0, color: '#ff3e9d' };
    this.sfx.bossAlert();
    this.camera.shake = Math.max(this.camera.shake, 10);
  }

  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (b.life <= 0 || Math.abs(b.x) > HALF_ARENA || Math.abs(b.y) > HALF_ARENA) {
        this.bullets.splice(i, 1);
        continue;
      }

      let removed = false;
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (b.hitSet.has(e.id)) continue;

        const r = b.radius + e.radius;
        if (distSq(b.x, b.y, e.x, e.y) <= r * r) {
          b.hitSet.add(e.id);
          this.damageEnemy(e, b.damage);

          if (this.player.chainLevel > 0) {
            const chance = Math.min(0.75, 0.22 + (this.player.chainLevel - 1) * 0.13);
            if (Math.random() < chance) {
              this.triggerChainLightning(e, b.damage * 0.65);
            }
          }

          if (b.pierceLeft > 0) {
            b.pierceLeft -= 1;
          } else {
            this.bullets.splice(i, 1);
            removed = true;
            break;
          }
        }
      }
      if (removed) continue;
    }
  }

  triggerChainLightning(sourceEnemy, damage) {
    let current = sourceEnemy;
    const visited = new Set([sourceEnemy.id]);
    const jumps = 1 + this.player.chainLevel;

    for (let j = 0; j < jumps; j++) {
      let next = null;
      let bestDist = 220 * 220;
      for (const candidate of this.enemies) {
        if (visited.has(candidate.id) || candidate.hp <= 0) continue;
        const d2 = distSq(current.x, current.y, candidate.x, candidate.y);
        if (d2 < bestDist) {
          bestDist = d2;
          next = candidate;
        }
      }
      if (!next) break;
      visited.add(next.id);
      this.lightningArcs.push({
        x1: current.x,
        y1: current.y,
        x2: next.x,
        y2: next.y,
        life: 0.14,
        maxLife: 0.14,
      });
      this.damageEnemy(next, damage);
      current = next;
    }
  }

  updateEnemyBullets(dt) {
    const p = this.player;
    for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
      const b = this.enemyBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (b.life <= 0 || Math.abs(b.x) > HALF_ARENA || Math.abs(b.y) > HALF_ARENA) {
        this.enemyBullets.splice(i, 1);
        continue;
      }

      const r = b.radius + p.radius - 3;
      if (p.invulnTimer <= 0 && distSq(b.x, b.y, p.x, p.y) <= r * r) {
        this.enemyBullets.splice(i, 1);
        this.damagePlayer(b.damage);
      }
    }
  }

  updateEnemies(dt) {
    const p = this.player;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp <= 0) {
        this.enemies.splice(i, 1);
        continue;
      }

      if (e.flashTimer > 0) e.flashTimer -= dt;
      if (e.orbitalCooldown > 0) e.orbitalCooldown -= dt;

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      e.angle = Math.atan2(dy, dx);

      if (e.kind === 'drifter' || e.kind === 'splitter' || e.kind === 'minishard') {
        e.vx += (nx * e.speed - e.vx) * Math.min(1, dt * 6);
        e.vy += (ny * e.speed - e.vy) * Math.min(1, dt * 6);
      } else if (e.kind === 'dart') {
        if (e.lungeTelegraph > 0) {
          e.lungeTelegraph -= dt;
          e.vx *= 0.88;
          e.vy *= 0.88;
          if (e.lungeTelegraph <= 0) {
            e.vx = nx * e.speed * 2.55;
            e.vy = ny * e.speed * 2.55;
            e.lungeTimer = randRange(1.8, 2.7);
          }
        } else {
          e.lungeTimer -= dt;
          if (e.lungeTimer <= 0 && dist < 420) {
            e.lungeTelegraph = 0.36;
          } else {
            e.vx += (nx * e.speed - e.vx) * Math.min(1, dt * 4);
            e.vy += (ny * e.speed - e.vy) * Math.min(1, dt * 4);
          }
        }
      } else if (e.kind === 'orbiter') {
        const desiredDist = 270;
        const radial = dist > desiredDist + 40 ? 1 : dist < desiredDist - 40 ? -0.8 : 0;
        const strafeX = -ny;
        const strafeY = nx;
        const tx = (nx * radial + strafeX * 0.85) * e.speed;
        const ty = (ny * radial + strafeY * 0.85) * e.speed;
        e.vx += (tx - e.vx) * Math.min(1, dt * 4);
        e.vy += (ty - e.vy) * Math.min(1, dt * 4);

        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && dist < 620) {
          e.fireTimer = Math.max(1.2, 2.4 - this.wave * 0.06);
          this.enemyBullets.push({
            x: e.x,
            y: e.y,
            vx: nx * 270,
            vy: ny * 270,
            radius: 5.5,
            damage: 14,
            life: 3.4,
            color: '#c084fc',
          });
        }
      } else if (e.kind === 'boss') {
        e.vx += (nx * e.speed - e.vx) * Math.min(1, dt * 3);
        e.vy += (ny * e.speed - e.vy) * Math.min(1, dt * 3);
        e.spiralAngle += dt * 1.9;

        e.fireTimer -= dt;
        if (e.fireTimer <= 0) {
          e.fireTimer = 0.24;
          const arms = 3;
          for (let a = 0; a < arms; a++) {
            const ang = e.spiralAngle + (a * Math.PI * 2) / arms;
            this.enemyBullets.push({
              x: e.x + Math.cos(ang) * 28,
              y: e.y + Math.sin(ang) * 28,
              vx: Math.cos(ang) * 230,
              vy: Math.sin(ang) * 230,
              radius: 6,
              damage: 16,
              life: 4.5,
              color: '#ff4d94',
            });
          }
        }

        e.burstTimer -= dt;
        if (e.burstTimer <= 0) {
          e.burstTimer = 4.2;
          const ringCount = 14;
          for (let r = 0; r < ringCount; r++) {
            const ang = (r * Math.PI * 2) / ringCount;
            this.enemyBullets.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(ang) * 260,
              vy: Math.sin(ang) * 260,
              radius: 6.5,
              damage: 18,
              life: 4.0,
              color: '#ffbe3b',
            });
          }
        }
      }

      e.x = clamp(e.x + e.vx * dt, -HALF_ARENA + e.radius, HALF_ARENA - e.radius);
      e.y = clamp(e.y + e.vy * dt, -HALF_ARENA + e.radius, HALF_ARENA - e.radius);

      // Soft separation between enemies
      for (let j = i - 1; j >= Math.max(0, i - 14); j--) {
        const other = this.enemies[j];
        const minD = e.radius + other.radius;
        const d2 = distSq(e.x, e.y, other.x, other.y);
        if (d2 > 0 && d2 < minD * minD) {
          const d = Math.sqrt(d2);
          const overlap = (minD - d) * 0.45;
          const sx = ((e.x - other.x) / d) * overlap;
          const sy = ((e.y - other.y) / d) * overlap;
          e.x += sx;
          e.y += sy;
          other.x -= sx;
          other.y -= sy;
        }
      }

      // Contact damage with player
      const hitDist = e.radius + p.radius - 4;
      if (p.invulnTimer <= 0 && distSq(e.x, e.y, p.x, p.y) <= hitDist * hitDist) {
        const contactDmg = e.kind === 'boss' ? 24 : 15;
        this.damagePlayer(contactDmg);
        e.vx -= nx * 220;
        e.vy -= ny * 220;
      }
    }
  }

  updateOrbitals(dt) {
    const p = this.player;
    if (p.orbitals <= 0) return;

    p.orbitalAngle += p.orbitalSpeed * dt;
    const orbitR = 68;
    const bladeDamage = 22 * p.damageMult;

    for (let k = 0; k < p.orbitals; k++) {
      const ang = p.orbitalAngle + (k * Math.PI * 2) / p.orbitals;
      const bx = p.x + Math.cos(ang) * orbitR;
      const by = p.y + Math.sin(ang) * orbitR;

      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (e.orbitalCooldown > 0) continue;
        const r = 13 + e.radius;
        if (distSq(bx, by, e.x, e.y) <= r * r) {
          e.orbitalCooldown = 0.28;
          this.damageEnemy(e, bladeDamage);
        }
      }
    }
  }

  damageEnemy(enemy, amount, silent = false) {
    if (enemy.hp <= 0) return;
    const rounded = Math.round(amount);
    enemy.hp -= rounded;
    enemy.flashTimer = 0.08;

    if (!silent) this.sfx.hit();

    this.floatingTexts.push({
      x: enemy.x + randRange(-8, 8),
      y: enemy.y - enemy.radius,
      text: String(rounded),
      life: 0.45,
      maxLife: 0.45,
      color: rounded >= 40 ? '#ffbe3b' : '#ffffff',
    });

    if (enemy.hp <= 0) {
      this.onEnemyKilled(enemy);
    }
  }

  onEnemyKilled(enemy) {
    this.kills += 1;
    this.comboTimer = 2.6;
    this.combo = Math.min(5.0, +(this.combo + 0.1).toFixed(1));
    this.score += Math.round(enemy.score * this.combo);

    this.player.novaCharge = Math.min(
      100,
      this.player.novaCharge + (enemy.kind === 'boss' ? 40 : 4.5) * this.player.novaGainMult
    );

    const isBoss = enemy.kind === 'boss';
    this.sfx.explosion(isBoss);
    this.spawnBurst(enemy.x, enemy.y, enemy.color, isBoss ? 48 : 14, isBoss ? 320 : 180);
    if (isBoss) {
      this.camera.shake = Math.max(this.camera.shake, 18);
      this.banner = { text: `${enemy.name} DESTROYED!`, timer: 2.6, color: '#4dff9b' };
    }

    // Splitter spawns mini-shards
    if (enemy.kind === 'splitter') {
      for (let s = 0; s < 3; s++) {
        const a = (s * Math.PI * 2) / 3 + randRange(-0.3, 0.3);
        this.spawnEnemy('minishard', enemy.x + Math.cos(a) * 18, enemy.y + Math.sin(a) * 18);
      }
    }

    // Drop XP gems
    const gemCount = isBoss ? 10 : 1;
    const perGem = Math.ceil(enemy.xp / gemCount);
    for (let g = 0; g < gemCount; g++) {
      this.gems.push({
        x: enemy.x + randRange(-14, 14),
        y: enemy.y + randRange(-14, 14),
        vx: randRange(-60, 60),
        vy: randRange(-60, 60),
        xp: perGem,
        radius: isBoss ? 7 : 5,
      });
    }
  }

  damagePlayer(amount) {
    const p = this.player;
    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 0.65;
    this.combo = 1;
    this.comboTimer = 0;
    this.camera.shake = Math.max(this.camera.shake, 12);
    this.sfx.hurt();
    this.spawnBurst(p.x, p.y, '#ff4757', 16, 200);

    if (p.hp <= 0) {
      this.triggerGameOver();
    }
  }

  updateGems(dt) {
    const p = this.player;
    const magR2 = p.magnetRadius * p.magnetRadius;

    for (let i = this.gems.length - 1; i >= 0; i--) {
      const g = this.gems[i];
      g.vx *= Math.exp(-5 * dt);
      g.vy *= Math.exp(-5 * dt);

      const d2 = distSq(g.x, g.y, p.x, p.y);
      if (d2 <= magR2) {
        const d = Math.sqrt(d2) || 1;
        const pull = 480 + (1 - d / p.magnetRadius) * 320;
        g.vx = ((p.x - g.x) / d) * pull;
        g.vy = ((p.y - g.y) / d) * pull;
      }

      g.x += g.vx * dt;
      g.y += g.vy * dt;

      if (d2 <= (p.radius + g.radius + 6) ** 2) {
        this.gems.splice(i, 1);
        this.gainXp(g.xp);
      }
    }
  }

  gainXp(amount) {
    const p = this.player;
    p.xp += amount;
    this.sfx.xp();

    if (p.xp >= p.xpNeeded) {
      p.xp -= p.xpNeeded;
      p.level += 1;
      p.xpNeeded = Math.round(p.xpNeeded * 1.28 + 15);
      this.openUpgradeDraft();
    }
  }

  openUpgradeDraft() {
    const choices = pickUpgradeChoices(this.upgradeRanks, 3);
    if (choices.length === 0) {
      // All upgrades maxed: grant hull heal & score bonus
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);
      this.score += 500;
      this.banner = { text: 'MAX AUGMENTS — HULL REPAIRED +500 PTS', timer: 2.0, color: '#4dff9b' };
      return;
    }

    this.state = 'upgrade';
    this.sfx.levelUp();
    this.upgradeHeading.textContent = `LEVEL ${this.player.level} REACHED`;
    this.upgradeCards.innerHTML = '';

    for (const upg of choices) {
      const currentRank = this.upgradeRanks[upg.id] || 0;
      const nextRank = currentRank + 1;

      const btn = document.createElement('button');
      btn.className = 'upgrade-card';
      btn.innerHTML = `
        <span class="upgrade-tag">${upg.tag}</span>
        <span class="upgrade-title">${upg.name}</span>
        <span class="upgrade-desc">${upg.describe(nextRank)}</span>
        <span class="upgrade-rank">RANK ${nextRank} / ${upg.maxRank}</span>
      `;
      btn.addEventListener('click', () => {
        this.upgradeRanks[upg.id] = nextRank;
        upg.apply(this.player);
        this.upgradeScreen.classList.add('hidden');
        this.state = 'playing';
        this.lastFrame = performance.now();
        this.updateHud();
      });
      this.upgradeCards.appendChild(btn);
    }

    this.upgradeScreen.classList.remove('hidden');
  }

  triggerGameOver() {
    this.state = 'gameover';
    this.hud.classList.add('hidden');

    let isNewRecord = false;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      localStorage.setItem(STORAGE_SCORE_KEY, String(this.bestScore));
      isNewRecord = true;
    }
    if (this.wave > this.bestWave) {
      this.bestWave = this.wave;
      localStorage.setItem(STORAGE_WAVE_KEY, String(this.bestWave));
    }

    document.getElementById('final-score').textContent = this.score.toLocaleString();
    document.getElementById('final-time').textContent = this.formatTime(this.elapsed);
    document.getElementById('final-wave').textContent = String(this.wave);
    document.getElementById('final-kills').textContent = String(this.kills);
    document.getElementById('new-record-badge').classList.toggle('hidden', !isNewRecord);
    this.gameoverScreen.classList.remove('hidden');
  }

  spawnBurst(x, y, color, count, maxSpeed) {
    for (let i = 0; i < count; i++) {
      const a = randRange(0, Math.PI * 2);
      const s = randRange(30, maxSpeed);
      const life = randRange(0.22, 0.55);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life,
        maxLife: life,
        radius: randRange(1.8, 4.2),
        color,
      });
    }
  }

  updateEffects(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.exp(-3.5 * dt);
      pt.vy *= Math.exp(-3.5 * dt);
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const t = 1 - sw.life / sw.maxLife;
      sw.radius = 18 + (sw.maxRadius - 18) * (1 - (1 - t) * (1 - t));
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].life -= dt;
      if (this.lightningArcs[i].life <= 0) this.lightningArcs.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 34 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  updateCamera(dt) {
    const p = this.player;
    const follow = 1 - Math.exp(-9 * dt);
    this.camera.x += (p.x - this.camera.x) * follow;
    this.camera.y += (p.y - this.camera.y) * follow;
    this.camera.shake = Math.max(0, this.camera.shake - 34 * dt);
  }

  formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  updateHud() {
    const p = this.player;
    this.hullBar.style.width = `${(p.hp / p.maxHp) * 100}%`;
    this.hullText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;

    this.novaBar.style.width = `${p.novaCharge}%`;
    this.novaText.textContent = p.novaCharge >= 100 ? 'READY!' : `${Math.floor(p.novaCharge)}%`;

    this.waveBadge.textContent = `WAVE ${this.wave}`;
    this.timerDisplay.textContent = this.formatTime(this.elapsed);

    this.xpBar.style.width = `${Math.min(100, (p.xp / p.xpNeeded) * 100)}%`;
    this.levelText.textContent = `LVL ${p.level}`;

    this.scoreDisplay.textContent = this.score.toLocaleString();
    if (this.combo > 1.05) {
      this.comboDisplay.textContent = `x${this.combo.toFixed(1)}`;
      this.comboDisplay.classList.remove('hidden');
    } else {
      this.comboDisplay.classList.add('hidden');
    }

    const boss = this.enemies.find((e) => e.kind === 'boss');
    if (boss) {
      this.bossHud.classList.remove('hidden');
      this.bossName.textContent = boss.name;
      this.bossBar.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    } else {
      this.bossHud.classList.add('hidden');
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);

    // Background gradient
    const bg = ctx.createRadialGradient(
      this.viewW / 2,
      this.viewH / 2,
      40,
      this.viewW / 2,
      this.viewH / 2,
      Math.max(this.viewW, this.viewH) * 0.75
    );
    bg.addColorStop(0, '#0d1636');
    bg.addColorStop(1, '#04060f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    const shakeX = this.camera.shake > 0 ? randRange(-this.camera.shake, this.camera.shake) : 0;
    const shakeY = this.camera.shake > 0 ? randRange(-this.camera.shake, this.camera.shake) : 0;
    const camX = this.camera.x + shakeX;
    const camY = this.camera.y + shakeY;

    // Parallax starfield
    const wrapW = this.viewW + 160;
    const wrapH = this.viewH + 160;
    for (const s of this.stars) {
      const sx = ((((s.x - camX * s.depth) % wrapW) + wrapW) % wrapW) - 80;
      const sy = ((((s.y - camY * s.depth) % wrapH) + wrapH) % wrapH) - 80;
      ctx.fillStyle = `rgba(180, 225, 255, ${s.alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(this.viewW / 2 - camX, this.viewH / 2 - camY);

    this.renderArenaGrid(ctx, camX, camY);
    this.renderGems(ctx);
    this.renderShockwaves(ctx);
    this.renderAfterimages(ctx);
    this.renderBullets(ctx);
    this.renderEnemyBullets(ctx);
    this.renderEnemies(ctx);
    this.renderOrbitals(ctx);
    this.renderPlayer(ctx);
    this.renderLightning(ctx);
    this.renderParticles(ctx);
    this.renderFloatingTexts(ctx);

    ctx.restore();

    // Wave / Boss announcement banner
    if (this.state === 'playing' && this.banner.timer > 0) {
      const alpha = Math.min(1, this.banner.timer * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 22px Segoe UI, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = this.banner.color;
      ctx.shadowColor = this.banner.color;
      ctx.shadowBlur = 14;
      ctx.fillText(this.banner.text, this.viewW / 2, 130);
      ctx.restore();
    }
  }

  renderArenaGrid(ctx, camX, camY) {
    const step = 120;
    const left = Math.max(-HALF_ARENA, Math.floor((camX - this.viewW / 2) / step) * step);
    const right = Math.min(HALF_ARENA, Math.ceil((camX + this.viewW / 2) / step) * step);
    const top = Math.max(-HALF_ARENA, Math.floor((camY - this.viewH / 2) / step) * step);
    const bottom = Math.min(HALF_ARENA, Math.ceil((camY + this.viewH / 2) / step) * step);

    ctx.strokeStyle = 'rgba(56, 242, 255, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = left; x <= right; x += step) {
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
    }
    for (let y = top; y <= bottom; y += step) {
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
    }
    ctx.stroke();

    // Arena boundary glow
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 62, 157, 0.65)';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#ff3e9d';
    ctx.shadowBlur = 16;
    ctx.strokeRect(-HALF_ARENA, -HALF_ARENA, ARENA_SIZE, ARENA_SIZE);
    ctx.restore();
  }

  renderGems(ctx) {
    for (const g of this.gems) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#38f2ff';
      ctx.shadowColor = '#38f2ff';
      ctx.shadowBlur = 8;
      ctx.fillRect(-g.radius * 0.75, -g.radius * 0.75, g.radius * 1.5, g.radius * 1.5);
      ctx.restore();
    }
  }

  renderShockwaves(ctx) {
    for (const sw of this.shockwaves) {
      const alpha = sw.life / sw.maxLife;
      ctx.save();
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 5 * alpha;
      ctx.shadowColor = sw.color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  renderAfterimages(ctx) {
    for (const ai of this.afterimages) {
      ctx.save();
      ctx.translate(ai.x, ai.y);
      ctx.rotate(ai.angle);
      ctx.globalAlpha = (ai.life / ai.maxLife) * 0.45;
      ctx.fillStyle = '#38f2ff';
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(-13, -11);
      ctx.lineTo(-8, 0);
      ctx.lineTo(-13, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  renderBullets(ctx) {
    ctx.save();
    ctx.fillStyle = '#7ef9ff';
    ctx.shadowColor = '#38f2ff';
    ctx.shadowBlur = 10;
    for (const b of this.bullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  renderEnemyBullets(ctx) {
    for (const b of this.enemyBullets) {
      ctx.save();
      ctx.fillStyle = b.color;
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  renderEnemies(ctx) {
    for (const e of this.enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);

      // Dart lunge telegraph line
      if (e.kind === 'dart' && e.lungeTelegraph > 0) {
        ctx.save();
        ctx.rotate(e.angle);
        ctx.strokeStyle = 'rgba(255, 190, 59, 0.65)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(180, 0);
        ctx.stroke();
        ctx.restore();
      }

      ctx.rotate(e.angle);
      const fill = e.flashTimer > 0 ? '#ffffff' : e.color;
      ctx.fillStyle = fill;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.shadowColor = e.color;
      ctx.shadowBlur = e.kind === 'boss' ? 20 : 10;

      if (e.kind === 'drifter' || e.kind === 'minishard') {
        this.drawPolygon(ctx, 3, e.radius);
      } else if (e.kind === 'dart') {
        ctx.beginPath();
        ctx.moveTo(e.radius * 1.25, 0);
        ctx.lineTo(-e.radius * 0.6, -e.radius * 0.85);
        ctx.lineTo(-e.radius * 0.3, 0);
        ctx.lineTo(-e.radius * 0.6, e.radius * 0.85);
        ctx.closePath();
        ctx.fill();
      } else if (e.kind === 'orbiter') {
        this.drawPolygon(ctx, 6, e.radius);
      } else if (e.kind === 'splitter') {
        this.drawPolygon(ctx, 5, e.radius);
      } else if (e.kind === 'boss') {
        this.drawPolygon(ctx, 8, e.radius);
        ctx.fillStyle = '#090e20';
        this.drawPolygon(ctx, 4, e.radius * 0.45);
      }

      ctx.restore();

      // Small health bar for damaged non-boss elites
      if (e.kind !== 'boss' && e.hp < e.maxHp) {
        const w = e.radius * 2;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(e.x - w / 2, e.y + e.radius + 6, w, 4);
        ctx.fillStyle = e.color;
        ctx.fillRect(e.x - w / 2, e.y + e.radius + 6, w * (e.hp / e.maxHp), 4);
      }
    }
  }

  drawPolygon(ctx, sides, radius) {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  renderOrbitals(ctx) {
    const p = this.player;
    if (p.orbitals <= 0) return;

    const orbitR = 68;
    for (let k = 0; k < p.orbitals; k++) {
      const ang = p.orbitalAngle + (k * Math.PI * 2) / p.orbitals;
      const bx = p.x + Math.cos(ang) * orbitR;
      const by = p.y + Math.sin(ang) * orbitR;

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(this.elapsed * 10);
      ctx.fillStyle = '#ffbe3b';
      ctx.shadowColor = '#ffbe3b';
      ctx.shadowBlur = 12;
      this.drawPolygon(ctx, 4, 10);
      ctx.restore();
    }
  }

  renderPlayer(ctx) {
    const p = this.player;
    if (this.state === 'gameover') return;

    // Blink during invulnerability
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 22) % 2 === 0 && p.dashTimer <= 0) {
      return;
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    ctx.fillStyle = '#38f2ff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#38f2ff';
    ctx.shadowBlur = 16;

    ctx.beginPath();
    ctx.moveTo(19, 0);
    ctx.lineTo(-14, -12);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-14, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cockpit core
    ctx.fillStyle = '#071126';
    ctx.beginPath();
    ctx.arc(3, 0, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Dash readiness ring around ship when recharging
    if (p.dashCooldown > 0) {
      const pct = 1 - p.dashCooldown / p.dashCooldownMax;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 242, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.stroke();
      ctx.restore();
    }
  }

  renderLightning(ctx) {
    for (const arc of this.lightningArcs) {
      const alpha = arc.life / arc.maxLife;
      ctx.save();
      ctx.strokeStyle = '#7ef9ff';
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = '#38f2ff';
      ctx.shadowBlur = 12;

      const midX = (arc.x1 + arc.x2) / 2 + randRange(-14, 14);
      const midY = (arc.y1 + arc.y2) / 2 + randRange(-14, 14);
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      ctx.lineTo(midX, midY);
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();
      ctx.restore();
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

  renderFloatingTexts(ctx) {
    ctx.save();
    ctx.font = '700 13px Segoe UI, system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = ft.life / ft.maxLife;
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new Game();
});
