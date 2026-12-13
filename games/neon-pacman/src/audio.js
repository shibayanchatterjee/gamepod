export class PacAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.chompToggle = false;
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

  chomp() {
    this.chompToggle = !this.chompToggle;
    this.tone(this.chompToggle ? 460 : 370, this.chompToggle ? 620 : 280, 0.06, 'triangle', 0.045);
  }

  power() {
    this.tone(240, 760, 0.22, 'sawtooth', 0.075);
  }

  eatGhost() {
    this.tone(520, 1180, 0.16, 'triangle', 0.085);
  }

  fruit() {
    this.tone(660, 990, 0.14, 'sine', 0.075);
  }

  death() {
    [520, 440, 360, 280, 190].forEach((f, i) => {
      this.tone(f, f * 0.8, 0.11, 'sawtooth', 0.07, i * 0.085);
    });
  }

  levelClear() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, null, 0.16, 'triangle', 0.08, i * 0.07);
    });
  }
}
