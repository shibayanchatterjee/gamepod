import { MarioAudio } from './audio.js';

const TILE = 32;
const GRAVITY = 1520;
const STORAGE_KEY = 'super_mario_best_score';
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

// Legend: # ground, B brick, ? coin block, M mushroom block, P pipe, S stair, C coin, G goomba, K koopa, F flagpole
const LEVELS = [
  {
    name: '1-1',
    skyTop: '#2563eb',
    skyBot: '#60a5fa',
    rows: [
      '                                                                                                                ',
      '                                                                                                                ',
      '                                                                                                                ',
      '                                                                                     F                          ',
      '                   ?                                                                 F                          ',
      '                                         BBBB                                        F                          ',
      '            ?  B  M  B  ?                                        C  C                F                          ',
      '                                                ?   ?   ?       BBBBBB        S      F                          ',
      '                                    PP                                       SS      F                          ',
      '                PP                  PP      G       G                       SSS      F                          ',
      '        G       PP        G         PP   K     K        G     G       K    SSSS      F                          ',
      '##################  ####################  #####################################  ###############################',
      '##################  ####################  #####################################  ###############################',
    ],
  },
  {
    name: '1-2',
    skyTop: '#0f172a',
    skyBot: '#1e293b',
    rows: [
      '                                                                                                                    ',
      '                                                                                                                    ',
      '                                                                                                                    ',
      '                                                                                         F                          ',
      '                 B  M  B                                     B  ?  B                     F                          ',
      '                                       C  C  C                                           F                          ',
      '          ?     C  C  C     ?          BBBBBBB        ?   B   ?        PP                F                          ',
      '                                                                       PP        S       F                          ',
      '                       PP                             G       K        PP       SS       F                          ',
      '         G     K       PP       G     K        G                       PP      SSS       F                          ',
      '         BBBBBBB       PP       BBBBBBB        BBBB                    PP     SSSS       F                          ',
      '##################  #####  ##############  ############  #########################  ################################',
      '##################  #####  ##############  ############  #########################  ################################',
    ],
  },
  buildLevel({
    name: '1-3',
    skyTop: '#7c2d12',
    skyBot: '#fdba74',
    width: 134,
    gaps: [[22, 3], [38, 4], [55, 3], [72, 4], [90, 3], [104, 4]],
    pipes: [[16, 2], [44, 3], [63, 2], [80, 3]],
    stairs: [[112, 4, 'up']],
    place: [
      [7, 10, 'B?BMB'], [8, 21, 'CCCCC'], [6, 30, 'CCCC'],
      [7, 37, 'CCCCCC'], [8, 49, 'BBB'], [5, 52, 'BBBBBB'], [4, 53, 'CCCC'],
      [7, 59, '???'], [7, 71, 'CCCCCC'], [7, 84, 'BMB'],
      [7, 89, 'CCCCC'], [6, 96, 'CCCCC'], [7, 103, 'CCCCCC'],
    ],
    enemies: [[27, 'G'], [33, 'G'], [47, 'K'], [58, 'G'], [60, 'G'], [67, 'K'], [78, 'G'], [85, 'G'], [95, 'K'], [98, 'G'], [110, 'G']],
    flag: 122,
  }),
  buildLevel({
    name: '1-4',
    skyTop: '#1c0606',
    skyBot: '#5b0d0d',
    theme: 'castle',
    lava: true,
    enemySpeed: 85,
    width: 130,
    gaps: [[18, 3], [30, 4], [44, 3], [58, 5], [74, 3], [88, 4], [100, 3]],
    stairs: [[38, 2, 'up'], [66, 3, 'pyramid'], [108, 5, 'up']],
    place: [
      [7, 9, '?M?'], [7, 30, 'CCCC'], [7, 45, 'CCC'],
      [7, 50, '???'], [9, 60, 'S'], [6, 58, 'C C C'], [7, 82, '?B?'],
      [7, 88, 'CCCC'], [7, 95, 'BMB'],
    ],
    enemies: [[14, 'G'], [24, 'K'], [35, 'G'], [42, 'G'], [52, 'K'], [54, 'G'], [64, 'G'], [72, 'G'], [80, 'K'], [84, 'G'], [94, 'G'], [97, 'K'], [104, 'G']],
    flag: 120,
  }),
  buildLevel({
    name: '2-1',
    skyTop: '#0e7490',
    skyBot: '#a5f3fc',
    theme: 'coast',
    enemySpeed: 80,
    width: 148,
    gaps: [[25, 2], [47, 3], [69, 2], [93, 4], [118, 3]],
    pipes: [[14, 2], [32, 3], [52, 2], [60, 3], [84, 3], [108, 2]],
    stairs: [[124, 4, 'up']],
    place: [
      [7, 8, '?M?'], [7, 17, 'BBB?BBB'], [4, 19, 'CCC'], [7, 36, '??'],
      [7, 46, 'CCCCC'], [7, 62, 'B?B?B'], [6, 74, 'CCCCC'], [7, 88, 'BMB'],
      [7, 93, 'CCCC'], [7, 100, '???'], [6, 112, 'CCCC'], [7, 118, 'CCC'],
    ],
    enemies: [[18, 'G'], [22, 'G'], [28, 'K'], [36, 'G'], [44, 'G'], [56, 'K'], [58, 'G'], [66, 'G'], [72, 'K'], [76, 'G'], [78, 'G'], [88, 'K'], [100, 'G'], [102, 'G'], [104, 'K'], [114, 'G'], [122, 'G']],
    flag: 136,
  }),
  buildLevel({
    name: '2-2',
    skyTop: '#0c0a24',
    skyBot: '#5b21b6',
    theme: 'night',
    enemySpeed: 92,
    width: 158,
    gaps: [[20, 3], [34, 4], [50, 3], [63, 5], [78, 3], [96, 4], [112, 3], [128, 4]],
    pipes: [[26, 2], [42, 3], [70, 2], [88, 3], [104, 2], [118, 3]],
    stairs: [[136, 7, 'up']],
    place: [
      [7, 10, '?BMB?'], [7, 34, 'CCCC'], [6, 40, 'CCCC'], [7, 46, '???'],
      [8, 54, 'BB'], [6, 56, 'BBBBBB'], [5, 57, 'CCCC'], [9, 65, 'S'],
      [7, 72, 'B?B'], [7, 78, 'CCC'], [7, 84, 'CCC'], [7, 92, '?M?'],
      [7, 96, 'CCCC'], [6, 104, 'CCCCCC'], [7, 112, 'CCC'], [7, 120, '???'],
      [7, 128, 'CCCC'],
    ],
    enemies: [[16, 'G'], [18, 'K'], [24, 'G'], [30, 'G'], [39, 'K'], [45, 'G'], [47, 'G'], [55, 'K'], [58, 'K', 5], [60, 'G'], [69, 'G'], [74, 'K'], [76, 'G'], [84, 'G'], [86, 'K'], [92, 'G'], [94, 'G'], [101, 'K'], [108, 'G'], [110, 'G'], [116, 'K'], [124, 'G'], [126, 'G'], [133, 'K']],
    flag: 150,
  }),
];

const THEMES = {
  grass: { ground: '#9a4f23', top: '#22c55e', brick: '#c2410c', brickEdge: '#7c2d12', stair: '#b45309' },
  castle: { ground: '#57534e', top: '#78716c', brick: '#78716c', brickEdge: '#44403c', stair: '#a8a29e' },
  coast: { ground: '#d6a85c', top: '#fde68a', brick: '#0f766e', brickEdge: '#134e4a', stair: '#b45309' },
  night: { ground: '#3b2a6b', top: '#a78bfa', brick: '#7c3aed', brickEdge: '#4c1d95', stair: '#6d28d9' },
};

// Builds a 13-row level from a feature list, so rows always line up.
// Rows 11-12 are ground; row 10 is the walking row; pipes/stairs grow up from row 10.
function buildLevel(spec) {
  const ROWS = 13;
  const grid = Array.from({ length: ROWS }, () => Array(spec.width).fill(' '));
  const set = (r, c, ch) => { if (r >= 0 && r < ROWS && c >= 0 && c < spec.width) grid[r][c] = ch; };

  for (let c = 0; c < spec.width; c++) { set(11, c, '#'); set(12, c, '#'); }
  for (const [start, len] of spec.gaps || []) {
    for (let c = start; c < start + len; c++) {
      set(11, c, spec.lava ? '~' : ' ');
      set(12, c, spec.lava ? '~' : ' ');
    }
  }
  for (const [col, h] of spec.pipes || []) {
    for (let k = 0; k < h; k++) { set(10 - k, col, 'P'); set(10 - k, col + 1, 'P'); }
  }
  for (const [col, h, kind] of spec.stairs || []) {
    const heights = [];
    for (let k = 1; k <= h; k++) heights.push(k);
    if (kind === 'pyramid') for (let k = h; k >= 1; k--) heights.push(k);
    heights.forEach((ht, i) => { for (let k = 0; k < ht; k++) set(10 - k, col + i, 'S'); });
  }
  for (const [row, col, str] of spec.place || []) {
    [...str].forEach((ch, i) => { if (ch !== ' ') set(row, col + i, ch); });
  }
  for (const [col, kind, row = 10] of spec.enemies || []) set(row, col, kind);
  for (let r = 3; r <= 10; r++) set(r, spec.flag, 'F');

  return {
    name: spec.name,
    skyTop: spec.skyTop,
    skyBot: spec.skyBot,
    theme: spec.theme,
    enemySpeed: spec.enemySpeed,
    rows: grid.map((row) => row.join('')),
  };
}

const SOLID_TILES = new Set(['#', 'B', '?', 'M', 'U', 'P', 'S']);

class MarioGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new MarioAudio();

    this.hud = document.getElementById('hud');
    this.scoreEl = document.getElementById('score-val');
    this.coinsEl = document.getElementById('coins-val');
    this.worldEl = document.getElementById('world-val');
    this.livesEl = document.getElementById('lives-val');
    this.muteBtn = document.getElementById('mute-btn');

    this.titleScreen = document.getElementById('title-screen');
    this.pauseScreen = document.getElementById('pause-screen');
    this.endScreen = document.getElementById('end-screen');

    this.bestScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
    document.getElementById('best-score-title').textContent = this.bestScore.toLocaleString();

    this.state = 'title';
    this.keys = new Set();
    this.camera = { x: 0, y: 0 };

    this.resize();
    this.loadLevel(0);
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
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
      if (code === 'KeyP' || code === 'Escape') {
        if (this.state === 'playing') this.setPaused(true);
        else if (this.state === 'paused') this.setPaused(false);
        return;
      }
      if (code === 'KeyM') { this.toggleMute(); return; }

      const first = !this.keys.has(code);
      this.keys.add(code);
      if (first && this.state === 'playing' && (code === 'Space' || code === 'KeyW' || code === 'ArrowUp')) {
        if (this.player.grounded) {
          this.player.vy = -590;
          this.player.grounded = false;
          this.audio.jump();
        }
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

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
    this.coins = 0;
    this.lives = 3;
    this.isSuper = false;
    this.loadLevel(0);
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

  loadLevel(idx) {
    this.levelIdx = idx;
    const def = LEVELS[idx];
    this.worldEl.textContent = def.name;
    this.rows = def.rows.map((r) => r.split(''));
    this.numRows = this.rows.length;
    this.numCols = this.rows[0].length;

    this.enemies = [];
    this.mushrooms = [];
    this.popups = [];
    this.particles = [];
    this.flagX = 0;
    this.flagSlideTimer = 0;
    this.bannerTimer = 2.2;
    this.theme = THEMES[def.theme] || THEMES.grass;

    for (let r = 0; r < this.numRows; r++) {
      for (let c = 0; c < this.numCols; c++) {
        const ch = this.rows[r][c];
        if (ch === 'G' || ch === 'K') {
          this.rows[r][c] = ' ';
          this.enemies.push({
            kind: ch,
            x: c * TILE + 4,
            y: r * TILE + 4,
            w: 24,
            h: 28,
            vx: -(def.enemySpeed || 68) * (ch === 'K' ? 1.1 : 1),
            vy: 0,
            alive: true,
          });
        } else if (ch === 'F' && this.flagX === 0) {
          this.flagX = c * TILE + TILE / 2;
        }
      }
    }

    this.resetPlayer();
  }

  resetPlayer() {
    const h = this.isSuper ? 44 : 28;
    this.player = {
      x: 80,
      y: (this.numRows - 3) * TILE - h,
      w: 22,
      h,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: false,
      invuln: 0,
      walkAnim: 0,
    };
    this.camera.x = 0;
  }

  isSolidAt(col, row) {
    if (col < 0 || col >= this.numCols) return true;
    if (row < 0) return false;
    if (row >= this.numRows) return false;
    return SOLID_TILES.has(this.rows[row][col]);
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
    if (this.flagSlideTimer > 0) {
      this.flagSlideTimer -= dt;
      this.player.y += 140 * dt;
      if (this.flagSlideTimer <= 0) {
        if (this.levelIdx + 1 < LEVELS.length) {
          this.loadLevel(this.levelIdx + 1);
          this.updateHud();
        } else {
          this.finishGame(true);
        }
      }
      return;
    }

    const p = this.player;
    if (p.invuln > 0) p.invuln -= dt;

    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const jumpHeld = this.keys.has('Space') || this.keys.has('KeyW') || this.keys.has('ArrowUp');

    const moveDir = (right ? 1 : 0) - (left ? 1 : 0);
    if (moveDir !== 0) p.facing = moveDir;

    const maxSpeed = sprint ? 310 : 225;
    if (moveDir !== 0) {
      p.vx += moveDir * 1250 * dt;
      p.vx = clamp(p.vx, -maxSpeed, maxSpeed);
    } else {
      p.vx *= Math.exp(-11 * dt);
      if (Math.abs(p.vx) < 6) p.vx = 0;
    }

    if (Math.abs(p.vx) > 20 && p.grounded) p.walkAnim += dt * 12;

    // Variable jump height: extra gravity when jump released early
    const gMult = !jumpHeld && p.vy < 0 ? 2.15 : 1.0;
    p.vy += GRAVITY * gMult * dt;
    p.vy = Math.min(p.vy, 760);

    // Horizontal move + tile collision
    p.x += p.vx * dt;
    this.resolveHorizontal(p);

    // Vertical move + tile collision
    p.y += p.vy * dt;
    p.grounded = false;
    this.resolveVertical(p, true);

    if (this.bannerTimer > 0) this.bannerTimer -= dt;

    // Pitfall check
    if (p.y > this.numRows * TILE + 60) {
      this.loseLife();
      return;
    }

    // Lava
    {
      const lc0 = Math.floor((p.x + 4) / TILE);
      const lc1 = Math.floor((p.x + p.w - 4) / TILE);
      const lr = Math.floor((p.y + p.h - 6) / TILE);
      for (let c = lc0; c <= lc1; c++) {
        if (lr >= 0 && lr < this.numRows && this.rows[lr][c] === '~') {
          this.spawnBurst(p.x + p.w / 2, p.y + p.h, '#f97316', 14);
          this.loseLife();
          return;
        }
      }
    }

    // Coins in grid
    const c0 = Math.floor(p.x / TILE);
    const c1 = Math.floor((p.x + p.w) / TILE);
    const r0 = Math.floor(p.y / TILE);
    const r1 = Math.floor((p.y + p.h) / TILE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (r >= 0 && r < this.numRows && c >= 0 && c < this.numCols && this.rows[r][c] === 'C') {
          this.rows[r][c] = ' ';
          this.addCoin(c * TILE + 16, r * TILE);
        }
      }
    }

    // Flagpole clear
    if (this.flagX > 0 && p.x + p.w >= this.flagX - 8) {
      this.flagSlideTimer = 1.25;
      this.score += 1000;
      this.audio.clear();
      this.updateHud();
      return;
    }

    this.updateMushrooms(dt);
    this.updateEnemies(dt);
    this.updateEffects(dt);

    const worldWidth = this.numCols * TILE;
    const targetCam = clamp(p.x - this.viewW * 0.36, 0, Math.max(0, worldWidth - this.viewW));
    this.camera.x += (targetCam - this.camera.x) * (1 - Math.exp(-9 * dt));
  }

  resolveHorizontal(ent) {
    const top = Math.floor((ent.y + 3) / TILE);
    const bot = Math.floor((ent.y + ent.h - 3) / TILE);
    if (ent.vx > 0) {
      const col = Math.floor((ent.x + ent.w) / TILE);
      for (let r = top; r <= bot; r++) {
        if (this.isSolidAt(col, r)) {
          ent.x = col * TILE - ent.w - 0.01;
          ent.vx = 0;
          return true;
        }
      }
    } else if (ent.vx < 0) {
      const col = Math.floor(ent.x / TILE);
      for (let r = top; r <= bot; r++) {
        if (this.isSolidAt(col, r)) {
          ent.x = (col + 1) * TILE + 0.01;
          ent.vx = 0;
          return true;
        }
      }
    }
    return false;
  }

  resolveVertical(ent, isPlayer = false) {
    const left = Math.floor((ent.x + 3) / TILE);
    const right = Math.floor((ent.x + ent.w - 3) / TILE);
    if (ent.vy > 0) {
      const row = Math.floor((ent.y + ent.h) / TILE);
      for (let c = left; c <= right; c++) {
        if (this.isSolidAt(c, row)) {
          ent.y = row * TILE - ent.h;
          ent.vy = 0;
          ent.grounded = true;
          return;
        }
      }
    } else if (ent.vy < 0) {
      const row = Math.floor(ent.y / TILE);
      for (let c = left; c <= right; c++) {
        if (this.isSolidAt(c, row)) {
          ent.y = (row + 1) * TILE + 0.01;
          ent.vy = 0;
          if (isPlayer) this.onHeadBump(c, row);
          return;
        }
      }
    }
  }

  onHeadBump(col, row) {
    if (row < 0 || row >= this.numRows || col < 0 || col >= this.numCols) return;
    const ch = this.rows[row][col];
    if (ch === '?') {
      this.rows[row][col] = 'U';
      this.addCoin(col * TILE + 16, row * TILE - 10);
    } else if (ch === 'M') {
      this.rows[row][col] = 'U';
      this.mushrooms.push({ x: col * TILE + 4, y: (row - 1) * TILE + 4, w: 24, h: 24, vx: 95, vy: 0 });
      this.audio.powerup();
    } else if (ch === 'B') {
      if (this.isSuper) {
        this.rows[row][col] = ' ';
        this.score += 50;
        this.spawnBurst(col * TILE + 16, row * TILE + 16, '#b45309', 10);
      }
      this.audio.bump();
      this.updateHud();
    }
  }

  addCoin(x, y) {
    this.coins += 1;
    this.score += 100;
    this.popups.push({ x, y, text: '+100', life: 0.6 });
    this.audio.coin();
    this.updateHud();
  }

  updateMushrooms(dt) {
    const p = this.player;
    for (let i = this.mushrooms.length - 1; i >= 0; i--) {
      const m = this.mushrooms[i];
      m.vy += GRAVITY * dt;
      m.x += m.vx * dt;
      const oldVx = m.vx;
      if (this.resolveHorizontal(m)) m.vx = -oldVx;
      m.y += m.vy * dt;
      this.resolveVertical(m, false);

      if (this.overlaps(p, m)) {
        this.mushrooms.splice(i, 1);
        this.score += 500;
        if (!this.isSuper) {
          this.isSuper = true;
          p.y -= 16;
          p.h = 44;
        }
        this.popups.push({ x: p.x + 12, y: p.y - 10, text: 'SUPER!', life: 0.8 });
        this.audio.powerup();
        this.updateHud();
      }
    }
  }

  updateEnemies(dt) {
    const p = this.player;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.vy += GRAVITY * dt;
      e.x += e.vx * dt;
      const prevVx = e.vx;
      if (this.resolveHorizontal(e)) e.vx = -prevVx;
      e.y += e.vy * dt;
      this.resolveVertical(e, false);

      if (e.y > this.numRows * TILE + 40) { e.alive = false; continue; }

      if (this.overlaps(p, e)) {
        // Stomp from above
        if (p.vy > 40 && p.y + p.h - e.y < 18) {
          e.alive = false;
          p.vy = -420;
          this.score += 200;
          this.popups.push({ x: e.x + 12, y: e.y, text: '+200', life: 0.65 });
          this.audio.stomp();
          this.spawnBurst(e.x + 12, e.y + 12, '#f59e0b', 10);
          this.updateHud();
        } else if (p.invuln <= 0) {
          if (this.isSuper) {
            this.isSuper = false;
            p.h = 28;
            p.y += 16;
            p.invuln = 1.6;
            this.audio.hurt();
          } else {
            this.loseLife();
            return;
          }
        }
      }
    }
  }

  loseLife() {
    this.lives -= 1;
    this.isSuper = false;
    this.audio.hurt();
    this.updateHud();
    if (this.lives <= 0) {
      this.finishGame(false);
    } else {
      this.resetPlayer();
    }
  }

  overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 60 + Math.random() * 160;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 90, life: 0.45, color });
    }
  }

  updateEffects(dt) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].y -= 36 * dt;
      this.popups[i].life -= dt;
      if (this.popups[i].life <= 0) this.popups.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 600 * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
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
    document.getElementById('end-eyebrow').textContent = won ? 'ALL WORLDS CLEARED' : 'OUT OF LIVES';
    document.getElementById('end-title').textContent = won ? 'YOU WIN!' : 'GAME OVER';
    document.getElementById('final-score').textContent = this.score.toLocaleString();
    document.getElementById('final-coins').textContent = String(this.coins);
    document.getElementById('new-record-badge').classList.toggle('hidden', !isRecord);
    this.endScreen.classList.remove('hidden');
  }

  updateHud() {
    this.scoreEl.textContent = this.score.toLocaleString();
    this.coinsEl.textContent = String(this.coins);
    this.livesEl.textContent = String(this.lives);
  }

  render() {
    const ctx = this.ctx;
    const def = LEVELS[this.levelIdx];
    const grad = ctx.createLinearGradient(0, 0, 0, this.viewH);
    grad.addColorStop(0, def.skyTop);
    grad.addColorStop(1, def.skyBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (let i = 0; i < 6; i++) {
      const cx = i * 320 - ((this.camera.x * 0.35) % 320);
      const cy = 90 + (i % 2) * 45;
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.arc(cx + 24, cy - 6, 32, 0, Math.PI * 2);
      ctx.arc(cx + 50, cy, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    const offsetY = Math.max(0, this.viewH - this.numRows * TILE);
    ctx.save();
    ctx.translate(-this.camera.x, offsetY);

    const startCol = Math.max(0, Math.floor(this.camera.x / TILE) - 1);
    const endCol = Math.min(this.numCols - 1, Math.ceil((this.camera.x + this.viewW) / TILE) + 1);

    for (let r = 0; r < this.numRows; r++) {
      for (let c = startCol; c <= endCol; c++) {
        const ch = this.rows[r][c];
        if (ch === ' ') continue;
        const x = c * TILE;
        const y = r * TILE;

        const th = this.theme;
        if (ch === '#') {
          ctx.fillStyle = th.ground;
          ctx.fillRect(x, y, TILE, TILE);
          ctx.fillStyle = th.top;
          if (r > 0 && this.rows[r - 1][c] !== '#') ctx.fillRect(x, y, TILE, 6);
        } else if (ch === '~') {
          const surface = r > 0 && this.rows[r - 1][c] !== '~';
          ctx.fillStyle = '#c2410c';
          ctx.fillRect(x, y, TILE, TILE);
          if (surface) {
            const bob = Math.sin(performance.now() / 260 + c) * 3;
            ctx.fillStyle = '#f97316';
            ctx.fillRect(x, y + 6 + bob, TILE, TILE - 6 - bob);
            ctx.fillStyle = '#fde047';
            ctx.fillRect(x, y + 6 + bob, TILE, 4);
          }
        } else if (ch === 'B') {
          ctx.fillStyle = th.brick;
          ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
          ctx.strokeStyle = th.brickEdge;
          ctx.strokeRect(x + 2, y + 2, TILE - 4, TILE - 4);
        } else if (ch === '?' || ch === 'M') {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
          ctx.fillStyle = '#fff';
          ctx.font = '900 18px Segoe UI, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('?', x + TILE / 2, y + 23);
        } else if (ch === 'U') {
          ctx.fillStyle = '#64748b';
          ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
        } else if (ch === 'P') {
          ctx.fillStyle = '#16a34a';
          ctx.fillRect(x + 2, y, TILE - 4, TILE);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(x + 6, y, 6, TILE);
        } else if (ch === 'S') {
          ctx.fillStyle = th.stair;
          ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
        } else if (ch === 'C') {
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.ellipse(x + 16, y + 16, 7, 10, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (ch === 'F') {
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(x + 14, y, 4, TILE);
          if (r === 3) {
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.moveTo(x + 18, y + 2);
            ctx.lineTo(x + 42, y + 12);
            ctx.lineTo(x + 18, y + 22);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }

    // Mushrooms
    for (const m of this.mushrooms) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(m.x + 12, m.y + 10, 11, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(m.x + 6, m.y + 10, 12, 12);
    }

    // Enemies
    for (const e of this.enemies) {
      if (!e.alive) continue;
      ctx.fillStyle = e.kind === 'G' ? '#92400e' : '#15803d';
      ctx.beginPath();
      ctx.roundRect(e.x, e.y + 4, e.w, e.h - 4, 6);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(e.x + 5, e.y + 9, 5, 6);
      ctx.fillRect(e.x + 14, e.y + 9, 5, 6);
    }

    // Player
    const p = this.player;
    if (!(p.invuln > 0 && Math.floor(p.invuln * 18) % 2 === 0)) {
      ctx.save();
      ctx.translate(p.x + p.w / 2, p.y);
      ctx.scale(p.facing, 1);
      // Cap
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-10, 0, 20, 7);
      ctx.fillRect(-6, 0, 16, 4);
      // Face
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-8, 7, 16, 9);
      // Eye
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(2, 9, 3, 4);
      // Overalls
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(-9, 16, 18, p.h - 21);
      // Boots
      const legShift = p.grounded ? Math.sin(p.walkAnim) * 3 : 2;
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-9 + legShift, p.h - 5, 8, 5);
      ctx.fillRect(1 - legShift, p.h - 5, 8, 5);
      ctx.restore();
    }

    // Popups & Particles
    ctx.fillStyle = '#fde047';
    ctx.font = '800 13px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    for (const pop of this.popups) ctx.fillText(pop.text, pop.x, pop.y);
    for (const pt of this.particles) {
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, 5, 5);
    }

    ctx.restore();

    // World title card
    if (this.bannerTimer > 0 && this.state === 'playing') {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.bannerTimer / 0.5);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(0, this.viewH * 0.28 - 42, this.viewW, 76);
      ctx.fillStyle = '#fde047';
      ctx.font = "800 13px 'Segoe UI', sans-serif";
      ctx.fillText(`LEVEL ${this.levelIdx + 1} OF ${LEVELS.length}`, this.viewW / 2, this.viewH * 0.28 - 16);
      ctx.fillStyle = '#ffffff';
      ctx.font = "900 32px 'Segoe UI', sans-serif";
      ctx.fillText(`WORLD ${def.name}`, this.viewW / 2, this.viewH * 0.28 + 20);
      ctx.restore();
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new MarioGame();
});
