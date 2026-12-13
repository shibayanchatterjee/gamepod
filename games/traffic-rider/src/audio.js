export class MotoAudio {
  constructor() { this.ctx = null; this.muted = false; this.osc = null; this.gain = null; }
  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  startEngine() {
    const ctx = this.ensureContext();
    if (!ctx || this.osc) return;
    this.osc = ctx.createOscillator();
    this.gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    this.osc.type = 'sawtooth';
    this.osc.frequency.value = 65;
    this.gain.gain.value = 0.025;
    this.osc.connect(filter); filter.connect(this.gain); this.gain.connect(ctx.destination);
    this.osc.start();
  }
  updateEngine(speedNorm, boost) {
    if (!this.osc || !this.gain || this.muted) return;
    const f = 60 + speedNorm * 145 + (boost ? 45 : 0);
    this.osc.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.04);
  }
  stopEngine() {
    if (this.osc) {
      try { this.osc.stop(); this.osc.disconnect(); } catch {}
      this.osc = null; this.gain = null;
    }
  }
  toggleMute() { this.muted = !this.muted; if (this.muted) this.stopEngine(); return this.muted; }
  nearMiss() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(660, now);
    o.frequency.exponentialRampToValueAtTime(1180, now + 0.12);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    o.connect(g); g.connect(ctx.destination);
    o.start(now); o.stop(now + 0.13);
  }
  crash() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(180, now);
    o.frequency.exponentialRampToValueAtTime(42, now + 0.35);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
    o.connect(g); g.connect(ctx.destination);
    o.start(now); o.stop(now + 0.36);
  }
}
