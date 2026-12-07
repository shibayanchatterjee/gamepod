import { TetrisAudio } from './audio.js';

const COLS = 10;
const VISIBLE_ROWS = 20;
const BUFFER_ROWS = 2;
const TOTAL_ROWS = VISIBLE_ROWS + BUFFER_ROWS;
const CELL = 32;
const STORAGE_KEY = 'neon_tetris_best_score';

const SHAPES = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
};

const BLOCK_COLOR = '#38f2ff';

const COLORS = {
  I: BLOCK_COLOR,
  O: BLOCK_COLOR,
  T: BLOCK_COLOR,
  S: BLOCK_COLOR,
  Z: BLOCK_COLOR,
  J: BLOCK_COLOR,
  L: BLOCK_COLOR,
};

// SRS wall kick tables (dx, dy where +y is downward)
const JLSTZ_KICKS = {
  '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
};

const I_KICKS = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
};

function rotateMatrix(mat, dir) {
  const n = mat.length;
  const out = Array.from({ length: n }, () => Array(n).fill(0));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (dir === 1) out[c][n - 1 - r] = mat[r][c];
      else out[n - 1 - c][r] = mat[r][c];
    }
  }
  return out;
}

class TetrisGame {
  constructor() {
    this.boardCanvas = document.getElementById('board-canvas');
    this.ctx = this.boardCanvas.getContext('2d');
    this.holdCanvas = document.getElementById('hold-canvas');
    this.holdCtx = this.holdCanvas.getContext('2d');
    this.nextCanvas = document.getElementById('next-canvas');
    this.nextCtx = this.nextCanvas.getContext('2d');

    this.audio = new TetrisAudio();

    this.startOverlay = document.getElementById('start-overlay');
    this.pauseOverlay = document.getElementById('pause-overlay');
    this.gameoverOverlay = document.getElementById('gameover-overlay');
    this.calloutEl = document.getElementById('callout');
    this.muteBtn = document.getElementById('mute-btn');

    this.scoreEl = document.getElementById('score-val');
    this.bestEl = document.getElementById('best-val');
    this.levelEl = document.getElementById('level-val');
    this.linesEl = document.getElementById('lines-val');

    this.bestScore = Number(localStorage.getItem(STORAGE_KEY) || 0);
    this.refreshBestLabels();

    this.state = 'start'; // start | playing | paused | gameover
    this.keys = new Set();
    this.dasDir = 0;
    this.dasTimer = 0;
    this.arrTimer = 0;

    this.resetGameState();
    this.bindEvents();

    this.lastFrame = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  refreshBestLabels() {
    document.getElementById('best-score-start').textContent = this.bestScore.toLocaleString();
    this.bestEl.textContent = this.bestScore.toLocaleString();
  }

  resetGameState() {
    this.grid = Array.from({ length: TOTAL_ROWS }, () => Array(COLS).fill(null));
    this.bag = [];
    this.queue = [];
    this.fillQueue();

    this.active = null;
    this.holdType = null;
    this.holdUsed = false;

    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.combo = -1;
    this.backToBack = false;

    this.gravityTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.calloutTimer = 0;
    this.clearFlashRows = [];
    this.clearFlashTimer = 0;
    this.particles = [];

    this.spawnNextPiece();
    this.updateStats();
    this.renderPreviews();
  }

  fillQueue() {
    while (this.queue.length < 5) {
      if (this.bag.length === 0) {
        this.bag = Object.keys(SHAPES);
        for (let i = this.bag.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
        }
      }
      this.queue.push(this.bag.pop());
    }
  }

  spawnNextPiece(fromType = null) {
    const type = fromType || this.queue.shift();
    this.fillQueue();

    const matrix = SHAPES[type].map((row) => [...row]);
    const x = type === 'O' ? 4 : 3;
    const y = type === 'I' ? 0 : 1;

    this.active = { type, matrix, x, y, rot: 0 };
    this.lockTimer = 0;
    this.lockResets = 0;
    this.gravityTimer = 0;

    if (!this.isValid(matrix, x, y)) {
      this.triggerGameOver();
    }
    this.renderPreviews();
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(code)) {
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

      if (this.state !== 'playing' || !this.active || this.clearFlashTimer > 0) return;

      if (!this.keys.has(code)) {
        this.keys.add(code);
        if (code === 'ArrowLeft' || code === 'KeyA') {
          this.tryMove(-1, 0);
          this.dasDir = -1;
          this.dasTimer = 0.14;
          this.arrTimer = 0;
        } else if (code === 'ArrowRight' || code === 'KeyD') {
          this.tryMove(1, 0);
          this.dasDir = 1;
          this.dasTimer = 0.14;
          this.arrTimer = 0;
        } else if (code === 'ArrowUp' || code === 'KeyX') {
          this.tryRotate(1);
        } else if (code === 'KeyZ') {
          this.tryRotate(-1);
        } else if (code === 'Space') {
          this.hardDrop();
        } else if (code === 'KeyC' || code === 'ShiftLeft' || code === 'ShiftRight') {
          this.holdPiece();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      this.keys.delete(code);
      if ((code === 'ArrowLeft' || code === 'KeyA') && this.dasDir === -1) this.dasDir = 0;
      if ((code === 'ArrowRight' || code === 'KeyD') && this.dasDir === 1) this.dasDir = 0;
    });

    document.getElementById('start-btn').addEventListener('click', () => this.startGame());
    document.getElementById('retry-btn').addEventListener('click', () => this.startGame());
    document.getElementById('restart-pause-btn').addEventListener('click', () => this.startGame());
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

  startGame() {
    this.audio.ensureContext();
    this.resetGameState();
    this.state = 'playing';
    this.startOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.gameoverOverlay.classList.add('hidden');
    this.lastFrame = performance.now();
  }

  setPaused(paused) {
    this.state = paused ? 'paused' : 'playing';
    this.pauseOverlay.classList.toggle('hidden', !paused);
    this.lastFrame = performance.now();
  }

  isValid(matrix, offX, offY) {
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (!matrix[r][c]) continue;
        const gx = offX + c;
        const gy = offY + r;
        if (gx < 0 || gx >= COLS || gy >= TOTAL_ROWS) return false;
        if (gy >= 0 && this.grid[gy][gx]) return false;
      }
    }
    return true;
  }

  tryMove(dx, dy) {
    const p = this.active;
    if (!p) return false;
    if (this.isValid(p.matrix, p.x + dx, p.y + dy)) {
      p.x += dx;
      p.y += dy;
      if (dx !== 0) {
        this.audio.move();
        if (this.isGrounded() && this.lockResets < 15) {
          this.lockTimer = 0;
          this.lockResets += 1;
        }
      }
      return true;
    }
    return false;
  }

  tryRotate(dir) {
    const p = this.active;
    if (!p || p.type === 'O') return false;

    const nextRot = (p.rot + dir + 4) % 4;
    const rotated = rotateMatrix(p.matrix, dir);
    const key = `${p.rot}>${nextRot}`;
    const kicks = p.type === 'I' ? I_KICKS[key] : JLSTZ_KICKS[key];

    for (const [kx, ky] of kicks) {
      if (this.isValid(rotated, p.x + kx, p.y + ky)) {
        p.matrix = rotated;
        p.x += kx;
        p.y += ky;
        p.rot = nextRot;
        this.audio.rotate();
        if (this.isGrounded() && this.lockResets < 15) {
          this.lockTimer = 0;
          this.lockResets += 1;
        }
        return true;
      }
    }
    return false;
  }

  holdPiece() {
    if (this.holdUsed || !this.active) return;
    this.holdUsed = true;
    this.audio.hold();

    const currentType = this.active.type;
    if (this.holdType) {
      const swap = this.holdType;
      this.holdType = currentType;
      this.spawnNextPiece(swap);
    } else {
      this.holdType = currentType;
      this.spawnNextPiece();
    }
    this.renderPreviews();
  }

  getGhostY() {
    const p = this.active;
    let gy = p.y;
    while (this.isValid(p.matrix, p.x, gy + 1)) {
      gy += 1;
    }
    return gy;
  }

  hardDrop() {
    const p = this.active;
    if (!p) return;
    const dropY = this.getGhostY();
    const dist = dropY - p.y;
    p.y = dropY;
    this.score += dist * 2;
    this.audio.drop();
    this.spawnDropSparks(p);
    this.lockPiece();
  }

  isGrounded() {
    const p = this.active;
    return p && !this.isValid(p.matrix, p.x, p.y + 1);
  }

  lockPiece() {
    const p = this.active;
    for (let r = 0; r < p.matrix.length; r++) {
      for (let c = 0; c < p.matrix[r].length; c++) {
        if (!p.matrix[r][c]) continue;
        const gy = p.y + r;
        const gx = p.x + c;
        if (gy >= 0 && gy < TOTAL_ROWS) {
          this.grid[gy][gx] = p.type;
        }
      }
    }

    this.holdUsed = false;
    this.active = null;

    // Check completed rows
    const fullRows = [];
    for (let r = 0; r < TOTAL_ROWS; r++) {
      if (this.grid[r].every((cell) => cell !== null)) {
        fullRows.push(r);
      }
    }

    if (fullRows.length > 0) {
      this.clearFlashRows = fullRows;
      this.clearFlashTimer = 0.16;
      this.audio.clear(fullRows.length);
    } else {
      this.combo = -1;
      this.spawnNextPiece();
    }

    this.updateStats();
  }

  finishRowClear() {
    const count = this.clearFlashRows.length;
    const rowSet = new Set(this.clearFlashRows);
    const remaining = this.grid.filter((_, idx) => !rowSet.has(idx));
    while (remaining.length < TOTAL_ROWS) {
      remaining.unshift(Array(COLS).fill(null));
    }
    this.grid = remaining;
    this.clearFlashRows = [];

    // Scoring
    const basePoints = [0, 100, 300, 500, 800][count] || 800;
    const isDifficult = count === 4;
    let pts = basePoints * this.level;
    if (isDifficult && this.backToBack) {
      pts = Math.round(pts * 1.5);
    }
    this.backToBack = isDifficult;

    this.combo += 1;
    if (this.combo > 0) pts += 50 * this.combo * this.level;

    this.score += pts;
    this.lines += count;
    this.level = Math.floor(this.lines / 10) + 1;

    if (count === 4) this.showCallout(this.backToBack && this.combo > 0 ? 'B2B TETRIS!' : 'TETRIS!');
    else if (this.combo >= 2) this.showCallout(`COMBO x${this.combo + 1}!`);
    else if (count >= 2) this.showCallout(count === 3 ? 'TRIPLE!' : 'DOUBLE!');

    this.updateStats();
    this.spawnNextPiece();
  }

  showCallout(text) {
    this.calloutEl.textContent = text;
    this.calloutEl.classList.remove('hidden');
    this.calloutTimer = 0.85;
  }

  spawnDropSparks(piece) {
    const color = COLORS[piece.type];
    for (let r = 0; r < piece.matrix.length; r++) {
      for (let c = 0; c < piece.matrix[r].length; c++) {
        if (!piece.matrix[r][c]) continue;
        const px = (piece.x + c + 0.5) * CELL;
        const py = (piece.y + r - BUFFER_ROWS + 0.8) * CELL;
        for (let k = 0; k < 2; k++) {
          this.particles.push({
            x: px,
            y: py,
            vx: (Math.random() - 0.5) * 90,
            vy: -Math.random() * 80,
            life: 0.25,
            maxLife: 0.25,
            color,
          });
        }
      }
    }
  }

  triggerGameOver() {
    this.state = 'gameover';
    this.audio.gameOver();
    let isRecord = false;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      localStorage.setItem(STORAGE_KEY, String(this.bestScore));
      isRecord = true;
    }
    this.refreshBestLabels();
    document.getElementById('final-score').textContent = this.score.toLocaleString();
    document.getElementById('final-lines').textContent = String(this.lines);
    document.getElementById('new-record-badge').classList.toggle('hidden', !isRecord);
    this.gameoverOverlay.classList.remove('hidden');
  }

  updateStats() {
    this.scoreEl.textContent = this.score.toLocaleString();
    this.levelEl.textContent = String(this.level);
    this.linesEl.textContent = String(this.lines);
    if (this.score > this.bestScore) {
      this.bestEl.textContent = this.score.toLocaleString();
    }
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
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.calloutEl.classList.add('hidden');
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    if (this.clearFlashTimer > 0) {
      this.clearFlashTimer -= dt;
      if (this.clearFlashTimer <= 0) {
        this.finishRowClear();
      }
      return;
    }

    if (!this.active) return;

    // DAS / ARR horizontal repeat
    if (this.dasDir !== 0) {
      if (this.dasTimer > 0) {
        this.dasTimer -= dt;
      } else {
        this.arrTimer -= dt;
        if (this.arrTimer <= 0) {
          this.tryMove(this.dasDir, 0);
          this.arrTimer = 0.032;
        }
      }
    }

    const softDropping = this.keys.has('ArrowDown') || this.keys.has('KeyS');
    const baseInterval = Math.max(0.065, Math.pow(0.84, this.level - 1) * 0.8);
    const interval = softDropping ? Math.min(0.04, baseInterval * 0.12) : baseInterval;

    this.gravityTimer += dt;
    while (this.gravityTimer >= interval) {
      this.gravityTimer -= interval;
      if (this.tryMove(0, 1)) {
        if (softDropping) {
          this.score += 1;
          this.updateStats();
        }
        this.lockTimer = 0;
      } else {
        break;
      }
    }

    if (this.isGrounded()) {
      this.lockTimer += dt;
      if (this.lockTimer >= 0.5) {
        this.lockPiece();
      }
    }
  }

  drawCell(ctx, x, y, color, size = CELL, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, size - 2, size - 2);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(x + 2, y + 2, size - 4, 4);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(x + 2, y + size - 6, size - 4, 4);
    ctx.restore();
  }

  render() {
    const ctx = this.ctx;
    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, COLS * CELL, VISIBLE_ROWS * CELL);

    // Subtle gridlines
    ctx.strokeStyle = 'rgba(56, 242, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < COLS; c++) {
      ctx.moveTo(c * CELL, 0);
      ctx.lineTo(c * CELL, VISIBLE_ROWS * CELL);
    }
    for (let r = 1; r < VISIBLE_ROWS; r++) {
      ctx.moveTo(0, r * CELL);
      ctx.lineTo(COLS * CELL, r * CELL);
    }
    ctx.stroke();

    // Locked blocks
    const flashSet = new Set(this.clearFlashRows);
    for (let r = BUFFER_ROWS; r < TOTAL_ROWS; r++) {
      const vr = r - BUFFER_ROWS;
      if (flashSet.has(r)) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, vr * CELL, COLS * CELL, CELL);
        continue;
      }
      for (let c = 0; c < COLS; c++) {
        const type = this.grid[r][c];
        if (type) this.drawCell(ctx, c * CELL, vr * CELL, COLORS[type]);
      }
    }

    // Ghost & Active Piece
    if (this.active && this.clearFlashTimer <= 0) {
      const p = this.active;
      const ghostY = this.getGhostY();
      const color = COLORS[p.type];

      for (let r = 0; r < p.matrix.length; r++) {
        for (let c = 0; c < p.matrix[r].length; c++) {
          if (!p.matrix[r][c]) continue;
          const vr = ghostY + r - BUFFER_ROWS;
          if (vr >= 0) {
            ctx.save();
            ctx.strokeStyle = color;
            ctx.globalAlpha = 0.45;
            ctx.lineWidth = 2;
            ctx.strokeRect((p.x + c) * CELL + 2, vr * CELL + 2, CELL - 4, CELL - 4);
            ctx.restore();
          }
        }
      }

      for (let r = 0; r < p.matrix.length; r++) {
        for (let c = 0; c < p.matrix[r].length; c++) {
          if (!p.matrix[r][c]) continue;
          const vr = p.y + r - BUFFER_ROWS;
          if (vr >= 0) {
            this.drawCell(ctx, (p.x + c) * CELL, vr * CELL, color);
          }
        }
      }
    }

    // Particles
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = pt.life / pt.maxLife;
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
      ctx.restore();
    }
  }

  renderPreviews() {
    this.holdCtx.clearRect(0, 0, this.holdCanvas.width, this.holdCanvas.height);
    if (this.holdType) {
      this.drawMiniPiece(this.holdCtx, this.holdType, this.holdCanvas.width / 2, this.holdCanvas.height / 2, 22);
    }

    this.nextCtx.clearRect(0, 0, this.nextCanvas.width, this.nextCanvas.height);
    for (let i = 0; i < 3; i++) {
      const type = this.queue[i];
      if (type) {
        this.drawMiniPiece(this.nextCtx, type, this.nextCanvas.width / 2, 46 + i * 86, 20);
      }
    }
  }

  drawMiniPiece(ctx, type, cx, cy, size) {
    const mat = SHAPES[type];
    const color = COLORS[type];
    let minC = mat[0].length, maxC = -1, minR = mat.length, maxR = -1;
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat[r].length; c++) {
        if (mat[r][c]) {
          minC = Math.min(minC, c);
          maxC = Math.max(maxC, c);
          minR = Math.min(minR, r);
          maxR = Math.max(maxR, r);
        }
      }
    }
    const w = (maxC - minC + 1) * size;
    const h = (maxR - minR + 1) * size;
    const ox = cx - w / 2 - minC * size;
    const oy = cy - h / 2 - minR * size;

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (mat[r][c]) this.drawCell(ctx, ox + c * size, oy + r * size, color, size);
      }
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new TetrisGame();
});
