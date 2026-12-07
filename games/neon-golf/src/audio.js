export class GolfAudio {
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
  putt(power) { this.tone(240 + power * 180, 90, 0.08, 'triangle', 0.08); }
  wall() { this.tone(320, 160, 0.05, 'sine', 0.05); }
  bumper() { this.tone(540, 820, 0.09, 'sine', 0.07); }
  splash() { this.tone(360, 95, 0.22, 'sawtooth', 0.06); }
  cup() { this.tone(660, 880, 0.1, 'sine', 0.07); this.tone(1046, 1320, 0.18, 'triangle', 0.07, 0.08); }
}
