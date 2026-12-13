export class MarioAudio {
  constructor() { this.ctx = null; this.muted = false; }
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
  toggleMute() { this.muted = !this.muted; return this.muted; }
  tone(freq, endFreq, dur, type = 'square', gain = 0.05, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(amp); amp.connect(ctx.destination);
    osc.start(now); osc.stop(now + dur + 0.01);
  }
  jump() { this.tone(360, 720, 0.14, 'square', 0.045); }
  coin() { this.tone(988, null, 0.06, 'square', 0.05); this.tone(1319, null, 0.18, 'square', 0.05, 0.06); }
  bump() { this.tone(160, 90, 0.09, 'triangle', 0.06); }
  powerup() { [440, 554, 659, 880, 1108].forEach((f, i) => this.tone(f, null, 0.09, 'triangle', 0.06, i * 0.05)); }
  stomp() { this.tone(240, 520, 0.09, 'sawtooth', 0.06); }
  hurt() { this.tone(380, 120, 0.25, 'sawtooth', 0.07); }
  clear() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, null, 0.18, 'square', 0.05, i * 0.08)); }
}
