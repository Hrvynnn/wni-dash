/* audio.js — efek suara & musik latar prosedural dengan Web Audio API (tanpa file audio luar). */
'use strict';

class SoundManager {
  constructor(muted = false, volume = 1) {
    this.ctx = null;
    this.master = null;
    this.muted = !!muted;
    this.volume = Number.isFinite(volume) ? clamp(volume, 0, 1) : 1;
    this.musicOn = false;
    this.musicClock = 0;
    this.musicStep = 0;
  }

  getEffectiveGain() {
    return this.muted ? 0 : 0.5 * this.volume;
  }

  /* AudioContext hanya boleh dibuat/dilanjutkan setelah gestur pengguna. */
  unlock() {
    if (TEST_MODE) return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.getEffectiveGain();
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
    } catch (e) { this.ctx = null; }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.value = this.getEffectiveGain();
  }

  setVolume(v) {
    if (!Number.isFinite(v)) return;
    this.volume = clamp(v, 0, 1);
    if (this.master) this.master.gain.value = this.getEffectiveGain();
  }

  tone(freq, dur, type = 'sine', vol = 0.15, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.12, delay = 0) {
    if (!this.ctx || this.muted) return;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.buffer = buf; src.connect(gain); gain.connect(this.master);
    src.start(this.ctx.currentTime + delay);
  }

  play(name) {
    switch (name) {
      case 'jump':    this.tone(260, 0.16, 'square', 0.07, 620); break;
      case 'crouch':  this.tone(300, 0.08, 'triangle', 0.06, 160); break;
      case 'coin':    this.tone(988, 0.07, 'square', 0.05); this.tone(1319, 0.12, 'square', 0.05, null, 0.06); break;
      case 'power':   [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.1, null, i * 0.07)); break;
      case 'hit':     this.tone(140, 0.3, 'sawtooth', 0.14, 55); this.noise(0.18, 0.1); break;
      case 'click':   this.tone(660, 0.05, 'triangle', 0.08); break;
      case 'hover':   this.tone(880, 0.03, 'sine', 0.03); break;
      case 'deny':    this.tone(200, 0.12, 'square', 0.07); this.tone(150, 0.16, 'square', 0.07, null, 0.1); break;
      case 'buy':     [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.1, 'square', 0.06, null, i * 0.06)); break;
      case 'siren':   this.tone(700, 0.25, 'sawtooth', 0.06, 1000); this.tone(1000, 0.25, 'sawtooth', 0.06, 700, 0.25); break;
      case 'spray':   this.noise(0.12, 0.07); break;
      case 'good':    this.tone(784, 0.08, 'triangle', 0.1); this.tone(1175, 0.12, 'triangle', 0.1, null, 0.07); break;
      case 'bad':     this.tone(220, 0.18, 'sawtooth', 0.08, 140); break;
      case 'win':     [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.11, null, i * 0.08)); break;
      case 'lose':    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.1, null, i * 0.12)); break;
      case 'drum':    this.noise(0.05, 0.08); this.tone(120, 0.06, 'sine', 0.12, 60); break;
      case 'wheel':   this.tone(185, 0.11, 'triangle', 0.055, 240); break;
      case 'meteor':  this.noise(0.28, 0.07); this.tone(880, 0.32, 'sine', 0.075, 220); break;
      case 'starPing':this.tone(1046.5, 0.14, 'sine', 0.065, 1318.5); break;
      case 'reveal':  [659, 784, 988, 1319, 1568].forEach((f, i) => this.tone(f, 0.2, 'sine', 0.1, null, i * 0.06)); break;
      case 'jackpot': [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.11, null, i * 0.07)); break;
      case 'gameover':[440, 392, 349, 262].forEach((f, i) => this.tone(f, 0.25, 'square', 0.07, null, i * 0.16)); break;
      default: break;
    }
  }

  /* Musik latar: sequencer sederhana bertangga nada pentatonik (nuansa gamelan),
     dimajukan oleh delta time dari game loop (bukan setInterval). */
  updateMusic(dt) {
    if (!this.musicOn || !this.ctx || this.muted) return;
    const BEAT = 0.19;
    const melody = [0, 2, 4, 7, 4, 2, 9, 7, 0, 4, 7, 9, 12, 9, 7, 4];
    const bass = [0, 0, 7, 7, 5, 5, 7, 4];
    this.musicClock += dt;
    while (this.musicClock >= BEAT) {
      this.musicClock -= BEAT;
      const s = this.musicStep++;
      const root = 293.66; // D4
      const semis = melody[s % melody.length];
      if (s % 2 === 0 || semis >= 7) this.tone(root * Math.pow(2, semis / 12), 0.16, 'triangle', 0.035);
      if (s % 4 === 0) this.tone((root / 2) * Math.pow(2, bass[(s / 4) % bass.length] / 12), 0.3, 'sine', 0.06);
      if (s % 4 === 2) this.noise(0.03, 0.025);
    }
  }
}
