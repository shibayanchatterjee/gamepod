export class TetrisAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, endFreq, duration, type = 'triangle', gain = 0.06, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  move() {
    this.tone(360, 280, 0.035, 'sine', 0.03);
  }

  rotate() {
    this.tone(520, 740, 0.05, 'triangle', 0.045);
  }

  drop() {
    this.tone(180, 65, 0.09, 'sawtooth', 0.075);
  }

  hold() {
    this.tone(440, 660, 0.07, 'sine', 0.05);
  }

  clear(lines) {
    if (lines === 4) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.tone(f, null, 0.16, 'triangle', 0.08, i * 0.045);
      });
    } else {
      this.tone(587.33, 880, 0.14, 'triangle', 0.065);
    }
  }

  gameOver() {
    [340, 270, 210, 140].forEach((f, i) => {
      this.tone(f, null, 0.16, 'sawtooth', 0.07, i * 0.09);
    });
  }
}
