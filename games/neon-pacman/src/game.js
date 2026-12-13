import { PacAudio } from './audio.js';

const TILE = 20;
const COLS = 28;
const ROWS = 31;
const STORAGE_KEY = 'neon_pacman_best_score';

const MAZE_TEMPLATE = [
  '############################',
  '#............##............#',
  '#.####.#####.##.#####.####.#',
  '#o####.#####.##.#####.####o#',
  '#.####.#####.##.#####.####.#',
  '#..........................#',
  '#.####.##.########.##.####.#',
  '#.####.##.########.##.####.#',
  '#......##....##....##......#',
  '######.##### ## #####.######',
  '     #.##### ## #####.#     ',
  '     #.##          ##.#     ',
  '     #.## ###--### ##.#     ',
  '######.## #      # ##.######',
  '      .   #      #   .      ',
  '######.## #      # ##.######',
  '     #.## ######## ##.#     ',
  '     #.##          ##.#     ',
  '     #.## ######## ##.#     ',
  '######.## ######## ##.######',
  '#............##............#',
  '#.####.#####.##.#####.####.#',
  '#.####.#####.##.#####.####.#',
  '#o..##.......  .......##..o#',
  '###.##.##.########.##.##.###',
  '###.##.##.########.##.##.###',
  '#......##....##....##......#',
  '#.##########.##.##########.#',
  '#.##########.##.##########.#',
  '#..........................#',
  '############################',
];

const DIRS = {
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  none: { dx: 0, dy: 0 },
};

const DIR_LIST = [DIRS.up, DIRS.left, DIRS.down, DIRS.right];

class PacManGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.audio = new PacAudio();

    this.scoreEl = document.getElementById('score-val');
    this.bestEl = document.getElementById('best-val');
    this.levelEl = document.getElementById('level-val');
    this.livesEl = document.getElementById('lives-val');
    this.bannerEl = document.getElementById('status-banner');
    this.muteBtn = document.getElementById('mute-btn');

    this.startOverlay = document.getElementById('start-overlay');
    this.pauseOverlay = document.getElementById('pause-overlay');
    this.gameoverOverlay = document.getElementById('gameover-overlay');

    this.bestScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
    this.refreshBestLabels();

    this.state = 'start'; // start | ready | playing | dying | levelclear | paused | gameover
    this.score = 0;
    this.level = 1;
    this.lives = 3;
    this.dotsRemaining = 0;
    this.dotsEatenThisLevel = 0;

    this.frightTimer = 0;
    this.ghostCombo = 0;
    this.modeTimer = 0;
    this.globalMode = 'scatter';
    this.stateTimer = 0;
    this.fruit = null;
    this.floatingScores = [];

    this.loadLevelMaze();
    this.resetActors();
    this.bindEvents();

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  refreshBestLabels() {
    document.getElementById('best-start').textContent = this.bestScore.toLocaleString();
    this.bestEl.textContent = this.bestScore.toLocaleString();
  }

  loadLevelMaze() {
    this.grid = MAZE_TEMPLATE.map((row) => row.split(''));
    this.dotsRemaining = 0;
    this.dotsEatenThisLevel = 0;
    this.fruit = null;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.grid[r][c] === '.' || this.grid[r][c] === 'o') {
          this.dotsRemaining += 1;
        }
      }
    }
  }

  resetActors() {
    this.pac = {
      x: 14,
      y: 23.5,
      dir: DIRS.left,
      nextDir: DIRS.left,
      speed: 7.4,
      mouthPhase: 0,
    };

    this.ghosts = [
      this.makeGhost('blinky', '#ff3b5c', 14, 11.5, DIRS.left, false, 0, { col: 25, row: 0 }),
      this.makeGhost('pinky', '#ff77d9', 14, 14.5, DIRS.up, true, 1.5, { col: 2, row: 0 }),
      this.makeGhost('inky', '#38f2ff', 12, 14.5, DIRS.up, true, 4.0, { col: 27, row: 30 }),
      this.makeGhost('clyde', '#ffbe3b', 16, 14.5, DIRS.up, true, 7.0, { col: 0, row: 30 }),
    ];

    this.frightTimer = 0;
    this.ghostCombo = 0;
    this.modeTimer = 0;
    this.globalMode = 'scatter';
  }

  makeGhost(id, color, x, y, dir, inHouse, releaseDelay, scatterTarget) {
    return {
      id,
      color,
      x,
      y,
      dir,
      inHouse,
      releaseDelay,
      scatterTarget,
      frightened: false,
      eaten: false,
      lastTileKey: '',
    };
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(code)) {
        e.preventDefault();
      }

      if (code === 'KeyP' || code === 'Escape') {
        if (this.state === 'playing') this.setPaused(true);
        else if (this.state === 'paused') this.setPaused(false);
        return;
      }

      if (code === 'KeyM') {
        this.toggleMute();
        return;
      }

      if (this.state !== 'playing' && this.state !== 'ready') return;

      if (code === 'ArrowLeft' || code === 'KeyA') this.pac.nextDir = DIRS.left;
      else if (code === 'ArrowRight' || code === 'KeyD') this.pac.nextDir = DIRS.right;
      else if (code === 'ArrowUp' || code === 'KeyW') this.pac.nextDir = DIRS.up;
      else if (code === 'ArrowDown' || code === 'KeyS') this.pac.nextDir = DIRS.down;
    });

    document.getElementById('start-btn').addEventListener('click', () => this.startNewGame());
    document.getElementById('retry-btn').addEventListener('click', () => this.startNewGame());
    document.getElementById('restart-pause-btn').addEventListener('click', () => this.startNewGame());
    document.getElementById('resume-btn').addEventListener('click', () => this.setPaused(false));
    document.getElementById('pause-btn').addEventListener('click', () => {
      if (this.state === 'playing') this.setPaused(true);
      else if (this.state === 'paused') this.setPaused(false);
    });
    this.muteBtn.addEventListener('click', () => this.toggleMute());
  }

  toggleMute() {
    const muted = this.audio.toggleMute();
    this.muteBtn.textContent = `SFX: ${muted ? 'OFF' : 'ON'}`;
    this.muteBtn.classList.toggle('active', !muted);
  }

  startNewGame() {
    this.audio.ensureContext();
    this.score = 0;
    this.level = 1;
    this.lives = 3;
    this.floatingScores = [];
    this.loadLevelMaze();
    this.resetActors();
    this.startOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.gameoverOverlay.classList.add('hidden');
    this.enterReadyState('READY!');
    this.updateHud();
  }

  enterReadyState(text) {
    this.state = 'ready';
    this.stateTimer = 1.4;
    this.bannerEl.textContent = text;
    this.bannerEl.classList.remove('hidden');
  }

  setPaused(paused) {
    this.state = paused ? 'paused' : 'playing';
    this.pauseOverlay.classList.toggle('hidden', !paused);
    this.lastFrame = performance.now();
  }

  isWall(col, row, allowDoor = false) {
    if (row === 14 && (col < 0 || col >= COLS)) return false; // tunnel wrap
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return true;
    const cell = this.grid[row][col];
    if (cell === '#') return true;
    if (cell === '-' && !allowDoor) return true;
    return false;
  }

  updateHud() {
    this.scoreEl.textContent = this.score.toLocaleString();
    if (this.score > this.bestScore) {
      this.bestEl.textContent = this.score.toLocaleString();
    }
    this.levelEl.textContent = String(this.level);
    this.livesEl.textContent = String(this.lives);
  }

  loop(now) {
    const dt = Math.min((now - this.lastFrame) / 1000, 0.05);
    this.lastFrame = now;

    if (this.state === 'ready') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.bannerEl.classList.add('hidden');
        this.state = 'playing';
      }
    } else if (this.state === 'playing') {
      this.update(dt);
    } else if (this.state === 'dying') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.lives -= 1;
        this.updateHud();
        if (this.lives <= 0) {
          this.triggerGameOver();
        } else {
          this.resetActors();
          this.enterReadyState('READY!');
        }
      }
    } else if (this.state === 'levelclear') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.level += 1;
        this.loadLevelMaze();
        this.resetActors();
        this.enterReadyState(`LEVEL ${this.level}`);
        this.updateHud();
      }
    }

    this.render();
    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    // Global scatter/chase wave alternation
    if (this.frightTimer > 0) {
      this.frightTimer -= dt;
      if (this.frightTimer <= 0) {
        for (const g of this.ghosts) g.frightened = false;
      }
    } else {
      this.modeTimer += dt;
      const cycle = this.modeTimer % 27;
      this.globalMode = cycle < 7 ? 'scatter' : 'chase';
    }

    this.updatePacMan(dt);
    this.updateGhosts(dt);
    this.checkCollisions();
    this.updateFloating(dt);

    if (this.fruit) {
      this.fruit.timer -= dt;
      if (this.fruit.timer <= 0) this.fruit = null;
    }
  }

  updatePacMan(dt) {
    const p = this.pac;
    const speedBoost = Math.min(2.2, (this.level - 1) * 0.25);
    const speed = p.speed + speedBoost;

    // Immediate reverse
    if (p.nextDir.dx === -p.dir.dx && p.nextDir.dy === -p.dir.dy && (p.nextDir.dx !== 0 || p.nextDir.dy !== 0)) {
      p.dir = p.nextDir;
    }

    const col = Math.floor(p.x);
    const row = Math.floor(p.y);
    const cx = col + 0.5;
    const cy = row + 0.5;

    // Corner turn near tile center
    if (p.nextDir !== p.dir) {
      const nearCenter = Math.abs(p.x - cx) < 0.22 && Math.abs(p.y - cy) < 0.22;
      if (nearCenter && !this.isWall(col + p.nextDir.dx, row + p.nextDir.dy, false)) {
        p.x = cx;
        p.y = cy;
        p.dir = p.nextDir;
      }
    }

    // Move along current direction
    const nextX = p.x + p.dir.dx * speed * dt;
    const nextY = p.y + p.dir.dy * speed * dt;

    if (p.dir.dx !== 0) {
      const aheadCol = Math.floor(nextX + p.dir.dx * 0.48);
      if (this.isWall(aheadCol, row, false)) {
        p.x = cx;
      } else {
        p.x = nextX;
        p.y = cy;
      }
    } else if (p.dir.dy !== 0) {
      const aheadRow = Math.floor(nextY + p.dir.dy * 0.48);
      if (this.isWall(col, aheadRow, false)) {
        p.y = cy;
      } else {
        p.y = nextY;
        p.x = cx;
      }
    }

    // Side tunnel wrap
    if (p.x < -0.4) p.x = COLS + 0.3;
    else if (p.x > COLS + 0.4) p.x = -0.3;

    p.mouthPhase += dt * 14;

    // Eat pellet / power orb / fruit
    const ec = clampIdx(Math.floor(p.x), COLS);
    const er = clampIdx(Math.floor(p.y), ROWS);
    const cell = this.grid[er][ec];

    if (cell === '.' || cell === 'o') {
      this.grid[er][ec] = ' ';
      this.dotsRemaining -= 1;
      this.dotsEatenThisLevel += 1;

      if (cell === 'o') {
        this.score += 50;
        this.activatePowerPellet();
        this.audio.power();
      } else {
        this.score += 10;
        this.audio.chomp();
      }

      if (this.dotsEatenThisLevel === 70 || this.dotsEatenThisLevel === 170) {
        this.fruit = { x: 14, y: 17.5, timer: 9.5, points: 100 * this.level };
      }

      this.updateHud();

      if (this.dotsRemaining <= 0) {
        this.state = 'levelclear';
        this.stateTimer = 1.6;
        this.bannerEl.textContent = 'STAGE CLEAR!';
        this.bannerEl.classList.remove('hidden');
        this.audio.levelClear();
      }
    }

    if (this.fruit && Math.hypot(p.x - this.fruit.x, p.y - this.fruit.y) < 0.7) {
      this.score += this.fruit.points;
      this.addFloatingScore(this.fruit.x, this.fruit.y, `+${this.fruit.points}`, '#ff77d9');
      this.fruit = null;
      this.audio.fruit();
      this.updateHud();
    }
  }

  activatePowerPellet() {
    this.frightTimer = Math.max(3.5, 7.5 - (this.level - 1) * 0.5);
    this.ghostCombo = 0;
    for (const g of this.ghosts) {
      if (!g.eaten && !g.inHouse) {
        g.frightened = true;
        g.dir = { dx: -g.dir.dx, dy: -g.dir.dy };
        g.lastTileKey = '';
      }
    }
  }

  updateGhosts(dt) {
    const levelSpeed = 6.5 + Math.min(2.4, (this.level - 1) * 0.35);

    for (const g of this.ghosts) {
      if (g.releaseDelay > 0) {
        g.releaseDelay -= dt;
        continue;
      }

      const speed = g.eaten ? 13.5 : g.frightened ? 4.3 : levelSpeed;
      const col = Math.floor(g.x);
      const row = Math.floor(g.y);
      const cx = col + 0.5;
      const cy = row + 0.5;
      const tileKey = `${col},${row}`;

      // Check exit from house
      if (g.inHouse && row <= 11) {
        g.inHouse = false;
      }

      // Check respawn inside house when eaten
      if (g.eaten && Math.hypot(g.x - 14, g.y - 14.5) < 0.45) {
        g.eaten = false;
        g.frightened = false;
        g.inHouse = true;
        g.dir = DIRS.up;
        g.lastTileKey = '';
      }

      const nearCenter = Math.abs(g.x - cx) <= speed * dt + 0.08 && Math.abs(g.y - cy) <= speed * dt + 0.08;
      if (nearCenter && g.lastTileKey !== tileKey) {
        g.x = cx;
        g.y = cy;
        g.lastTileKey = tileKey;
        g.dir = this.chooseGhostDir(g, col, row);
      }

      g.x += g.dir.dx * speed * dt;
      g.y += g.dir.dy * speed * dt;

      if (g.x < -0.4) g.x = COLS + 0.3;
      else if (g.x > COLS + 0.4) g.x = -0.3;
    }
  }

  chooseGhostDir(g, col, row) {
    const allowDoor = g.inHouse || g.eaten;
    const revDx = -g.dir.dx;
    const revDy = -g.dir.dy;

    const options = DIR_LIST.filter((d) => {
      if (d.dx === revDx && d.dy === revDy) return false;
      return !this.isWall(col + d.dx, row + d.dy, allowDoor);
    });

    if (options.length === 0) {
      // Dead-end fallback
      for (const d of DIR_LIST) {
        if (!this.isWall(col + d.dx, row + d.dy, allowDoor)) return d;
      }
      return DIRS.left;
    }

    if (g.frightened && !g.eaten) {
      return options[Math.floor(Math.random() * options.length)];
    }

    const target = this.getGhostTarget(g);
    let best = options[0];
    let bestDist = Infinity;
    for (const d of options) {
      const nc = col + d.dx;
      const nr = row + d.dy;
      const dist = (nc - target.col) ** 2 + (nr - target.row) ** 2;
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    return best;
  }

  getGhostTarget(g) {
    if (g.eaten) return { col: 13.5, row: 14 };
    if (g.inHouse) return { col: 13.5, row: 11 };
    if (this.globalMode === 'scatter') return g.scatterTarget;

    const pc = Math.floor(this.pac.x);
    const pr = Math.floor(this.pac.y);

    if (g.id === 'blinky') return { col: pc, row: pr };
    if (g.id === 'pinky') {
      return { col: pc + this.pac.dir.dx * 4, row: pr + this.pac.dir.dy * 4 };
    }
    if (g.id === 'inky') {
      const blinky = this.ghosts[0];
      const aheadC = pc + this.pac.dir.dx * 2;
      const aheadR = pr + this.pac.dir.dy * 2;
      return {
        col: aheadC + (aheadC - Math.floor(blinky.x)),
        row: aheadR + (aheadR - Math.floor(blinky.y)),
      };
    }
    // Clyde
    const d2 = (Math.floor(g.x) - pc) ** 2 + (Math.floor(g.y) - pr) ** 2;
    return d2 > 64 ? { col: pc, row: pr } : g.scatterTarget;
  }

  checkCollisions() {
    const p = this.pac;
    for (const g of this.ghosts) {
      if (g.eaten) continue;
      if (Math.hypot(p.x - g.x, p.y - g.y) < 0.62) {
        if (g.frightened) {
          g.eaten = true;
          g.frightened = false;
          this.ghostCombo += 1;
          const pts = 200 * Math.pow(2, this.ghostCombo - 1);
          this.score += pts;
          this.addFloatingScore(g.x, g.y, String(pts), '#38f2ff');
          this.audio.eatGhost();
          this.updateHud();
        } else {
          this.state = 'dying';
          this.stateTimer = 1.1;
          this.audio.death();
          return;
        }
      }
    }
  }

  addFloatingScore(x, y, text, color) {
    this.floatingScores.push({ x, y, text, color, life: 0.9 });
  }

  updateFloating(dt) {
    for (let i = this.floatingScores.length - 1; i >= 0; i--) {
      this.floatingScores[i].y -= dt * 1.2;
      this.floatingScores[i].life -= dt;
      if (this.floatingScores[i].life <= 0) this.floatingScores.splice(i, 1);
    }
  }

  triggerGameOver() {
    this.state = 'gameover';
    let isRecord = false;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      localStorage.setItem(STORAGE_KEY, String(this.bestScore));
      isRecord = true;
    }
    this.refreshBestLabels();
    document.getElementById('final-score').textContent = this.score.toLocaleString();
    document.getElementById('final-level').textContent = String(this.level);
    document.getElementById('new-record-badge').classList.toggle('hidden', !isRecord);
    this.gameoverOverlay.classList.remove('hidden');
  }

  render() {
    const ctx = this.ctx;
    ctx.fillStyle = '#040712';
    ctx.fillRect(0, 0, COLS * TILE, ROWS * TILE);

    const flashWalls = this.state === 'levelclear' && Math.floor(this.stateTimer * 10) % 2 === 0;

    // Maze walls & pellets
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = this.grid[r][c];
        const x = c * TILE;
        const y = r * TILE;

        if (cell === '#') {
          ctx.fillStyle = flashWalls ? '#eef6ff' : '#152c7a';
          ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
          ctx.strokeStyle = flashWalls ? '#ffffff' : '#38bdf8';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(x + 2.5, y + 2.5, TILE - 5, TILE - 5);
        } else if (cell === '-') {
          ctx.fillStyle = '#ff77d9';
          ctx.fillRect(x, y + TILE / 2 - 2, TILE, 4);
        } else if (cell === '.') {
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.arc(x + TILE / 2, y + TILE / 2, 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (cell === 'o') {
          const pulse = 5 + Math.sin(performance.now() * 0.008) * 1.4;
          ctx.save();
          ctx.fillStyle = '#ffe03b';
          ctx.shadowColor = '#ffe03b';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(x + TILE / 2, y + TILE / 2, pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // Bonus fruit
    if (this.fruit) {
      ctx.save();
      ctx.fillStyle = '#ff3b5c';
      ctx.shadowColor = '#ff3b5c';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(this.fruit.x * TILE, this.fruit.y * TILE, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4dff9b';
      ctx.fillRect(this.fruit.x * TILE - 1, this.fruit.y * TILE - 9, 3, 4);
      ctx.restore();
    }

    // Pac-Man
    this.renderPacMan(ctx);

    // Ghosts
    if (this.state !== 'dying') {
      for (const g of this.ghosts) this.renderGhost(ctx, g);
    }

    // Floating score popups
    ctx.save();
    ctx.font = '800 12px Segoe UI, system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const fs of this.floatingScores) {
      ctx.fillStyle = fs.color;
      ctx.fillText(fs.text, fs.x * TILE, fs.y * TILE);
    }
    ctx.restore();
  }

  renderPacMan(ctx) {
    const p = this.pac;
    const px = p.x * TILE;
    const py = p.y * TILE;
    const radius = TILE * 0.44;

    if (this.state === 'dying') {
      const t = 1 - Math.max(0, this.stateTimer / 1.1);
      const gap = Math.min(Math.PI, t * Math.PI);
      ctx.fillStyle = '#ffe03b';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.arc(px, py, radius, -Math.PI / 2 + gap, Math.PI * 1.5 - gap);
      ctx.closePath();
      ctx.fill();
      return;
    }

    const mouth = 0.08 + Math.abs(Math.sin(p.mouthPhase)) * 0.34;
    let facing = 0;
    if (p.dir.dx === -1) facing = Math.PI;
    else if (p.dir.dy === -1) facing = -Math.PI / 2;
    else if (p.dir.dy === 1) facing = Math.PI / 2;

    ctx.save();
    ctx.fillStyle = '#ffe03b';
    ctx.shadowColor = '#ffe03b';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, radius, facing + mouth, facing + Math.PI * 2 - mouth);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  renderGhost(ctx, g) {
    const gx = g.x * TILE;
    const gy = g.y * TILE;
    const r = TILE * 0.43;

    if (!g.eaten) {
      let bodyColor = g.color;
      if (g.frightened) {
        const flashing = this.frightTimer < 2.0 && Math.floor(this.frightTimer * 10) % 2 === 0;
        bodyColor = flashing ? '#eef6ff' : '#2563eb';
      }

      ctx.save();
      ctx.fillStyle = bodyColor;
      ctx.shadowColor = bodyColor;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(gx, gy - 1, r, Math.PI, 0);
      ctx.lineTo(gx + r, gy + r);
      ctx.lineTo(gx + r * 0.33, gy + r * 0.65);
      ctx.lineTo(gx, gy + r);
      ctx.lineTo(gx - r * 0.33, gy + r * 0.65);
      ctx.lineTo(gx - r, gy + r);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Eyes
    const ex = g.dir.dx * 2;
    const ey = g.dir.dy * 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gx - 3.5, gy - 2, 2.8, 0, Math.PI * 2);
    ctx.arc(gx + 3.5, gy - 2, 2.8, 0, Math.PI * 2);
    ctx.fill();

    if (!g.frightened || g.eaten) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(gx - 3.5 + ex, gy - 2 + ey, 1.4, 0, Math.PI * 2);
      ctx.arc(gx + 3.5 + ex, gy - 2 + ey, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function clampIdx(v, max) {
  return Math.max(0, Math.min(max - 1, v));
}

window.addEventListener('DOMContentLoaded', () => {
  new PacManGame();
});
