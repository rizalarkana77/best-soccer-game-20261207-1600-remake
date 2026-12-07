// audio.js — synthesized WebAudio sound effects for Neon Street Cup.
// No audio files: every sound is built from oscillators and filtered noise,
// so the game ships zero network requests and zero audio assets.
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type = 'sine', vol = 0.3, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.3, filterFreq = 1200, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  kick(power = 0.5) {
    this.tone(150 + power * 60, 0.12, 'sine', 0.35 + power * 0.3, 55);
    this.noise(0.06, 0.15 + power * 0.15, 900);
  }

  pass() { this.tone(220, 0.07, 'triangle', 0.18, 140); }

  whistle(long = false) {
    const blasts = long ? [0, 0.35, 0.7] : [0];
    for (const d of blasts) this.tone(2350, 0.28, 'square', 0.12, 2200, d);
  }

  cheer() {
    this.noise(1.4, 0.4, 1000);
    this.noise(1.1, 0.25, 2400, 0.05);
  }

  goalJingle() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.25, null, i * 0.11));
    this.cheer();
  }

  post() { this.tone(320, 0.25, 'square', 0.2, 90); }

  save() {
    this.noise(0.5, 0.3, 1800);
    this.tone(880, 0.15, 'sine', 0.2, 440);
  }

  click() { this.tone(660, 0.05, 'square', 0.1); }

  tackle() { this.noise(0.12, 0.25, 500); }

  countdown() { this.tone(440, 0.12, 'square', 0.15); }
}
