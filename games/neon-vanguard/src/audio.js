// Procedural Web Audio API sound effects — zero external asset dependencies

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastShotAt = 0;
    this.lastHitAt = 0;
    this.lastXpAt = 0;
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

  playTone({ freq, endFreq = null, type = 'sine', duration = 0.1, gain = 0.08, delay = 0 }) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  shoot(multishot = 1) {
    const t = performance.now();
    if (t - this.lastShotAt < 45) return;
    this.lastShotAt = t;

    const base = 760 + Math.min(multishot, 4) * 35;
    this.playTone({ freq: base, endFreq: 210, type: 'triangle', duration: 0.075, gain: 0.055 });
  }

  hit() {
    const t = performance.now();
    if (t - this.lastHitAt < 40) return;
    this.lastHitAt = t;

    this.playTone({ freq: 240, endFreq: 95, type: 'sawtooth', duration: 0.055, gain: 0.04 });
  }

  explosion(big = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const duration = big ? 0.42 : 0.16;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.8);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(big ? 620 : 950, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + duration);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(big ? 0.18 : 0.08, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    noise.start();
  }

  xp() {
    const t = performance.now();
    if (t - this.lastXpAt < 35) return;
    this.lastXpAt = t;

    this.playTone({ freq: 880, endFreq: 1320, type: 'sine', duration: 0.06, gain: 0.04 });
  }

  dash() {
    this.playTone({ freq: 420, endFreq: 140, type: 'sine', duration: 0.14, gain: 0.08 });
    this.playTone({ freq: 640, endFreq: 1120, type: 'triangle', duration: 0.1, gain: 0.045 });
  }

  nova() {
    this.playTone({ freq: 140, endFreq: 760, type: 'sawtooth', duration: 0.28, gain: 0.11 });
    this.playTone({ freq: 520, endFreq: 110, type: 'triangle', duration: 0.36, gain: 0.1, delay: 0.06 });
  }

  hurt() {
    this.playTone({ freq: 190, endFreq: 55, type: 'sawtooth', duration: 0.2, gain: 0.12 });
  }

  levelUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone({ freq: n, type: 'triangle', duration: 0.16, gain: 0.075, delay: idx * 0.06 });
    });
  }

  bossAlert() {
    for (let i = 0; i < 3; i++) {
      this.playTone({ freq: 220, endFreq: 140, type: 'sawtooth', duration: 0.18, gain: 0.09, delay: i * 0.22 });
    }
  }
}
