export class SonicAudio {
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
  tone(freq, endFreq, dur, type = 'triangle', gain = 0.06, delay = 0) {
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
  jump() { this.tone(320, 740, 0.14, 'square', 0.05); }
  ring() { this.tone(1180, 1760, 0.08, 'sine', 0.05); }
  spinRev() { this.tone(240, 560, 0.08, 'sawtooth', 0.045); }
  spinDash() { this.tone(300, 1100, 0.22, 'sawtooth', 0.075); }
  spring() { this.tone(280, 980, 0.2, 'triangle', 0.08); }
  pop() { this.tone(420, 140, 0.11, 'sawtooth', 0.07); }
  scatter() { this.tone(880, 240, 0.24, 'triangle', 0.08); }
  clear() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, null, 0.18, 'triangle', 0.07, i * 0.07)); }
}
