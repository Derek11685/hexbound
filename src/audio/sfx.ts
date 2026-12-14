// All sound is synthesized live with the Web Audio API: no audio files to download.
import { save, persist } from "../meta/save";

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

class Sfx {
  ctx: AudioContext | null = null;
  master!: GainNode; sfxBus!: GainNode; musicBus!: GainNode; reverb!: ConvolverNode; wet!: GainNode;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private nextNoteTime = 0;

  get sfxOn() { return save.sfx; }
  get musicOn() { return save.music; }

  /** Must be called from a user gesture (iOS needs this to start audio). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = 0.8; this.master.connect(c.destination);
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(this.master);
      this.sfxBus = c.createGain(); this.sfxBus.gain.value = this.sfxOn ? 0.9 : 0; this.sfxBus.connect(comp);
      this.musicBus = c.createGain(); this.musicBus.gain.value = this.musicOn ? 0.32 : 0; this.musicBus.connect(comp);
      this.reverb = c.createConvolver(); this.reverb.buffer = this.impulse(2.8);
      this.wet = c.createGain(); this.wet.gain.value = 0.35; this.reverb.connect(this.wet); this.wet.connect(comp);
      // play a silent buffer: unlocks iOS
      const b = c.createBufferSource(); b.buffer = c.createBuffer(1, 1, 22050); b.connect(c.destination); b.start(0);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    this.startMusic();
  }
  private impulse(sec: number) {
    const c = this.ctx!; const len = Math.floor(c.sampleRate * sec); const buf = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    return buf;
  }
  setSfx(on: boolean) { save.sfx = on; persist(); if (this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05); }
  setMusic(on: boolean) { save.music = on; persist(); if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.32 : 0, this.ctx.currentTime, 0.2); }

  private ok() { return !!this.ctx && this.sfxOn; }
  private tone(freq: number, dur: number, opt: { type?: OscillatorType; vol?: number; attack?: number; slide?: number; delay?: number; rev?: number; bus?: AudioNode; detune?: number } = {}) {
    const c = this.ctx!; const t = c.currentTime + (opt.delay ?? 0);
    const o = c.createOscillator(); o.type = opt.type ?? "sine"; o.frequency.setValueAtTime(freq, t);
    if (opt.detune) o.detune.value = opt.detune;
    if (opt.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, opt.slide), t + dur);
    const g = c.createGain(); const v = opt.vol ?? 0.2; const a = opt.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(opt.bus ?? this.sfxBus);
    if (opt.rev) { const s = c.createGain(); s.gain.value = opt.rev; g.connect(s); s.connect(this.reverb); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  private noise(dur: number, opt: { freq?: number; q?: number; type?: BiquadFilterType; vol?: number; delay?: number; sweep?: number; rev?: number } = {}) {
    const c = this.ctx!; const t = c.currentTime + (opt.delay ?? 0);
    const len = Math.floor(c.sampleRate * dur); const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = opt.type ?? "bandpass"; f.frequency.setValueAtTime(opt.freq ?? 1200, t); f.Q.value = opt.q ?? 1;
    if (opt.sweep) f.frequency.exponentialRampToValueAtTime(opt.sweep, t + dur);
    const g = c.createGain(); const v = opt.vol ?? 0.2;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxBus);
    if (opt.rev) { const r = c.createGain(); r.gain.value = opt.rev; g.connect(r); r.connect(this.reverb); }
    s.start(t); s.stop(t + dur + 0.02);
  }

  click() { if (!this.ok()) return; this.tone(880, 0.06, { type: "triangle", vol: 0.12 }); this.tone(1320, 0.05, { type: "sine", vol: 0.06, delay: 0.02 }); }
  select() { if (!this.ok()) return; this.tone(660, 0.08, { type: "triangle", vol: 0.1 }); }
  swap() { if (!this.ok()) return; this.noise(0.16, { freq: 600, sweep: 2400, q: 2, vol: 0.12 }); this.tone(520, 0.1, { type: "sine", vol: 0.08, slide: 780 }); }
  invalid() { if (!this.ok()) return; this.tone(180, 0.09, { type: "square", vol: 0.06 }); this.tone(150, 0.12, { type: "square", vol: 0.06, delay: 0.1 }); }
  match(cascade: number) {
    if (!this.ok()) return;
    const n = PENTA[Math.min(PENTA.length - 1, cascade - 1)];
    const f = midi(72 + n);
    this.tone(f, 0.5, { type: "triangle", vol: 0.16, rev: 0.6 });
    this.tone(f * 2, 0.35, { type: "sine", vol: 0.07, rev: 0.6, delay: 0.01 });
    this.tone(f * 3.01, 0.2, { type: "sine", vol: 0.03, delay: 0.015 });
    this.noise(0.08, { freq: 5000, q: 0.7, vol: 0.05 });
  }
  create() { if (!this.ok()) return; [0, 4, 7, 12].forEach((s, i) => this.tone(midi(79 + s), 0.3, { type: "triangle", vol: 0.08, delay: i * 0.04, rev: 0.5 })); }
  line() { if (!this.ok()) return; this.tone(300, 0.35, { type: "sawtooth", vol: 0.08, slide: 1800 }); this.noise(0.35, { freq: 800, sweep: 6000, q: 1.5, vol: 0.14, rev: 0.4 }); }
  bomb() { if (!this.ok()) return; this.tone(140, 0.6, { type: "sine", vol: 0.45, slide: 35 }); this.noise(0.5, { type: "lowpass", freq: 1800, sweep: 120, vol: 0.4, rev: 0.5 }); }
  prism() { if (!this.ok()) return; for (let i = 0; i < 10; i++) this.tone(midi(76 + PENTA[i]), 0.4, { type: "sine", vol: 0.07, delay: i * 0.035, rev: 0.8 }); this.noise(0.8, { freq: 7000, q: 0.5, vol: 0.06, rev: 0.6 }); }
  stoneHit() { if (!this.ok()) return; this.noise(0.18, { type: "lowpass", freq: 900, vol: 0.3 }); this.tone(90, 0.15, { type: "square", vol: 0.05 }); }
  iceHit() { if (!this.ok()) return; this.noise(0.2, { type: "highpass", freq: 4000, vol: 0.16 }); this.tone(2400, 0.12, { type: "sine", vol: 0.05, slide: 1800 }); }
  chainHit() { if (!this.ok()) return; this.tone(1800, 0.12, { type: "square", vol: 0.04 }); this.tone(2600, 0.1, { type: "square", vol: 0.03, delay: 0.04 }); this.noise(0.1, { freq: 3000, q: 4, vol: 0.08 }); }
  spell(h: number) {
    if (!this.ok()) return;
    if (h === 0) { this.noise(1.0, { type: "highpass", freq: 3000, vol: 0.18, rev: 0.8 }); [0, 7, 12, 19, 24].forEach((s, i) => this.tone(midi(74 + s), 0.7, { type: "sine", vol: 0.08, delay: i * 0.06, rev: 0.9 })); this.tone(220, 0.8, { type: "triangle", vol: 0.15, slide: 110 }); }
    else if (h === 1) { for (let i = 0; i < 12; i++) { this.noise(0.06, { freq: 2000 + Math.random() * 5000, q: 3, vol: 0.2, delay: i * 0.05 }); this.tone(100 + Math.random() * 900, 0.05, { type: "square", vol: 0.05, delay: i * 0.05 }); } this.tone(midi(84), 0.8, { type: "sawtooth", vol: 0.05, rev: 0.8 }); }
    else { for (let i = 0; i < 6; i++) { this.tone(260, 0.12, { type: "sawtooth", vol: 0.07, slide: 120, delay: i * 0.09 }); this.noise(0.12, { freq: 1600, sweep: 400, q: 2, vol: 0.12, delay: i * 0.09 }); } this.tone(midi(67), 0.9, { type: "triangle", vol: 0.1, rev: 0.8, delay: 0.5 }); }
  }
  ready() { if (!this.ok()) return; [0, 4, 7].forEach((s, i) => this.tone(midi(84 + s), 0.25, { type: "sine", vol: 0.07, delay: i * 0.05, rev: 0.6 })); }
  bossHit() { if (!this.ok()) return; this.tone(110, 0.25, { type: "sawtooth", vol: 0.08, slide: 70 }); }
  roar() { if (!this.ok()) return; this.tone(70, 1.2, { type: "sawtooth", vol: 0.25, slide: 40 }); this.tone(73, 1.2, { type: "sawtooth", vol: 0.2, slide: 38 }); this.noise(1.2, { type: "lowpass", freq: 700, sweep: 200, vol: 0.35, rev: 0.6 }); }
  petrify() { if (!this.ok()) return; this.noise(0.3, { type: "lowpass", freq: 500, vol: 0.3 }); }
  star(i: number) { if (!this.ok()) return; this.tone(midi(76 + i * 4), 0.5, { type: "triangle", vol: 0.15, rev: 0.7 }); this.tone(midi(88 + i * 4), 0.4, { type: "sine", vol: 0.06, rev: 0.7 }); }
  win() { if (!this.ok()) return; [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => this.tone(midi(n), 0.6, { type: "triangle", vol: 0.12, delay: i * 0.08, rev: 0.7 })); this.tone(midi(48), 1.4, { type: "sawtooth", vol: 0.06, delay: 0.5, rev: 0.6 }); }
  lose() { if (!this.ok()) return; [67, 63, 60, 55].forEach((n, i) => this.tone(midi(n), 0.6, { type: "triangle", vol: 0.12, delay: i * 0.18, rev: 0.7 })); }
  whoosh() { if (!this.ok()) return; this.noise(0.4, { freq: 400, sweep: 3000, q: 1, vol: 0.12 }); }

  // ---- ambient music: slow dark-fantasy pad + harp arpeggios, scheduled ahead ----
  private startMusic() {
    if (!this.ctx || this.musicTimer !== null) return;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.schedule(), 200);
  }
  private schedule() {
    const c = this.ctx!; if (c.state !== "running") return;
    // D minor - Bb - F - C (i - VI - III - VII)
    const chords = [[50, 53, 57, 62], [46, 50, 53, 58], [53, 57, 60, 65], [48, 52, 55, 60]];
    const beat = 0.5;
    while (this.nextNoteTime < c.currentTime + 1.2) {
      const t = this.nextNoteTime; const step = this.musicStep;
      const chord = chords[Math.floor(step / 16) % 4];
      if (step % 16 === 0) for (const n of chord) this.pad(midi(n), t, beat * 16);
      if (step % 16 === 0) this.pad(midi(chord[0] - 12), t, beat * 16, 0.05);
      const arp = [0, 1, 2, 3, 2, 1, 3, 2];
      if (step % 2 === 0 || Math.random() < 0.25) this.harp(midi(chord[arp[step % 8]] + 12 + (step % 32 > 15 && step % 4 === 0 ? 12 : 0)), t);
      this.nextNoteTime += beat; this.musicStep++;
    }
  }
  private pad(freq: number, t: number, dur: number, vol = 0.035) {
    const c = this.ctx!;
    const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 900; f.Q.value = 0.5;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 2.5); g.gain.setValueAtTime(vol, t + dur - 2.5); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.5);
    for (const det of [-7, 6]) { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = freq; o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 0.6); }
    f.connect(g); g.connect(this.musicBus); const s = c.createGain(); s.gain.value = 0.6; g.connect(s); s.connect(this.reverb);
  }
  private harp(freq: number, t: number) {
    const c = this.ctx!;
    const o = c.createOscillator(); o.type = "triangle"; o.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g); g.connect(this.musicBus); const s = c.createGain(); s.gain.value = 0.9; g.connect(s); s.connect(this.reverb);
    o.start(t); o.stop(t + 1.7);
  }
}
export const sfx = new Sfx();
