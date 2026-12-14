// Recorded sound effects (Web Audio buffers) + streamed music loops with crossfades.
// Music files live in public/audio/music/ and are listed in tracks.json, so they can be swapped without code changes.
import { save, persist } from "../meta/save";

export const SFX_NAMES = ["arrow1", "arrow2", "arrow_hit", "bomb", "bomb_fire", "chain_break", "chest_open", "click", "coins", "corrupt", "enemy_die", "enemy_hurt1", "enemy_hurt2", "gem1", "gem2", "gem3", "gem4", "goblin", "hero_ready", "hit", "ice_crack", "line_blast", "lose", "portal", "prism", "roar_beast", "roar_dragon", "roar_wyrm", "rune_tick", "shatter1", "shatter2", "shatter3", "sparkle1", "sparkle2", "special_create", "spell_arcane", "spell_frost", "spell_lightning", "star", "stone_break", "stone_hit", "tick", "trap", "victory_big", "whoosh", "win"] as const;
export type SfxName = (typeof SFX_NAMES)[number];
export type MusicKind = "map" | "battle" | "boss";
/** Legacy keys (battle_frost / boss_frost = Chapter 2) are still accepted. */
export type MusicKey = MusicKind | "battle_frost" | "boss_frost";
type TrackTable = Record<string, string>;

class AudioMan {
  ctx: AudioContext | null = null;
  private sfxBus!: GainNode; private musicBus!: GainNode;
  private buf = new Map<string, AudioBuffer>();
  private last = new Map<string, number>();
  private chapters: Record<string, TrackTable> = {};
  private base = "";
  private cur: { key: string; el: HTMLAudioElement; gain: GainNode } | null = null;
  private wanted: string | null = null;
  private unlocked = false;

  get sfxOn() { return save.sfx; }
  get musicOn() { return save.music; }

  private ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const comp = this.ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 3; comp.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = save.sfx ? 0.9 * save.sfxVol : 0; this.sfxBus.connect(comp);
    this.musicBus = this.ctx.createGain(); this.musicBus.gain.value = save.music ? 0.55 * save.musicVol : 0; this.musicBus.connect(comp);
  }
  /** Fetch + decode every SFX (small files) and read the music manifest. */
  async preload(base: string) {
    this.base = base; this.ensure();
    const flat = { map: "map.m4a", battle: "battle.m4a", boss: "boss.m4a" };
    try {
      const j = await (await fetch(base + "music/tracks.json")).json();
      // new format: { chapters: { "1": { map, battle, boss }, "2": {...} } }; old flat format counts as Chapter 1
      this.chapters = j.chapters ?? { "1": j };
    } catch { this.chapters = {}; }
    this.chapters["1"] = { ...flat, ...(this.chapters["1"] ?? {}) };
    if (!this.ctx) return;
    await Promise.all(SFX_NAMES.map(async (n) => {
      try { const ab = await (await fetch(base + "sfx/" + n + ".m4a")).arrayBuffer(); this.buf.set(n, await new Promise<AudioBuffer>((res, rej) => this.ctx!.decodeAudioData(ab, res, rej))); } catch { /* missing sound is non-fatal */ }
    }));
  }
  /** Call from any user gesture: iOS only starts audio inside one. */
  unlock() {
    this.ensure(); if (!this.ctx) return;
    if (this.ctx.state !== "running") this.ctx.resume();
    if (!this.unlocked) { const b = this.ctx.createBufferSource(); b.buffer = this.ctx.createBuffer(1, 1, 22050); b.connect(this.ctx.destination); b.start(0); this.unlocked = true; }
    if (this.cur && this.cur.el.paused && save.music) this.cur.el.play().catch(() => {});
    else if (!this.cur && this.wanted) { const [ch, kind] = this.wanted.split(":"); this.musicFor(Number(ch), kind as MusicKind); }
  }
  play(name: SfxName, o: { rate?: number; vol?: number; delay?: number } = {}) {
    if (!this.ctx || !save.sfx) return;
    const b = this.buf.get(name); if (!b) return;
    const now = this.ctx.currentTime;
    const t = now + (o.delay ?? 0);
    if ((this.last.get(name) ?? -1) > t - 0.035) return; // voice limiting
    this.last.set(name, t);
    const s = this.ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = o.rate ?? 1;
    const g = this.ctx.createGain(); g.gain.value = o.vol ?? 1;
    s.connect(g); g.connect(this.sfxBus); s.start(t);
  }
  /** File for a chapter's map/battle/boss track; missing entries fall back to Chapter 1. */
  trackFor(chapter: number, kind: MusicKind): string | undefined {
    return this.chapters[String(chapter)]?.[kind] ?? this.chapters["1"]?.[kind];
  }
  /** Crossfade to a chapter's music loop. */
  musicFor(chapter: number, kind: MusicKind) { this.playTrack(chapter + ":" + kind, this.trackFor(chapter, kind)); }
  /** Crossfade to a music loop by key (map, battle, boss, or the legacy battle_frost / boss_frost). */
  music(key: MusicKey) {
    if (key === "battle_frost" || key === "boss_frost") return this.musicFor(2, key === "battle_frost" ? "battle" : "boss");
    this.musicFor(1, key);
  }
  private playTrack(wanted: string, file: string | undefined) {
    this.wanted = wanted;
    this.ensure(); if (!this.ctx) return;
    if (!file) return;
    if (this.cur?.key === file) { if (this.cur.el.paused && save.music && this.unlocked) this.cur.el.play().catch(() => {}); return; }
    const el = new Audio(this.base + "music/" + file);
    el.loop = true; el.preload = "auto"; (el as any).playsInline = true; el.crossOrigin = "anonymous";
    const gain = this.ctx.createGain(); gain.gain.value = 0.0001;
    try { this.ctx.createMediaElementSource(el).connect(gain); } catch { /* fallback: element plays directly */ }
    gain.connect(this.musicBus);
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now); gain.gain.exponentialRampToValueAtTime(1, now + 1.6);
    const old = this.cur;
    if (old) { old.gain.gain.cancelScheduledValues(now); old.gain.gain.setValueAtTime(old.gain.gain.value || 1, now); old.gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4); setTimeout(() => { old.el.pause(); old.el.src = ""; }, 1600); }
    this.cur = { key: file, el, gain };
    if (this.unlocked && save.music) el.play().catch(() => {});
  }
  setSfx(on: boolean) { save.sfx = on; persist(); if (this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 0.9 * save.sfxVol : 0, this.ctx.currentTime, 0.05); }
  setSfxVol(v: number) { save.sfxVol = v; persist(); if (this.ctx && save.sfx) this.sfxBus.gain.setTargetAtTime(0.9 * v, this.ctx.currentTime, 0.03); }
  setMusicVol(v: number) { save.musicVol = v; persist(); if (this.ctx && save.music) this.musicBus.gain.setTargetAtTime(0.55 * v, this.ctx.currentTime, 0.05); }
  setMusic(on: boolean) {
    save.music = on; persist();
    if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.55 * save.musicVol : 0, this.ctx.currentTime, 0.2);
    if (on && this.cur?.el.paused && this.unlocked) this.cur.el.play().catch(() => {});
    if (!on) this.cur?.el.pause();
  }

  // ---- layered game sounds ----
  click() { this.play("click", { vol: 0.8 }); }
  select() { this.play("gem2", { rate: 1.4, vol: 0.5 }); }
  swap() { this.play("whoosh", { vol: 0.45, rate: 1.25 }); this.play("gem1", { rate: 0.8, vol: 0.35, delay: 0.05 }); }
  invalid() { this.play("hit", { rate: 0.7, vol: 0.5 }); }
  match(cascade: number) {
    const r = Math.pow(2, Math.min(12, (cascade - 1) * 2) / 12);
    this.play((["gem1", "gem2", "gem3"] as const)[cascade % 3], { rate: r, vol: 0.85 });
    this.play("shatter" + (1 + (cascade % 3)) as SfxName, { rate: 1.1 * r, vol: 0.32 });
    this.play("sparkle2", { rate: r * 1.1, vol: 0.35, delay: 0.04 });
  }
  shatter() { this.play("shatter2", { vol: 0.25, rate: 1.2 + Math.random() * 0.2 }); }
  create() { this.play("special_create", { vol: 0.7 }); this.play("sparkle1", { vol: 0.4, rate: 1.2 }); }
  line() { this.play("line_blast", { vol: 0.9 }); this.play("whoosh", { vol: 0.5, rate: 0.8 }); }
  bomb() { this.play("bomb", { vol: 1 }); this.play("bomb_fire", { vol: 0.5 }); }
  prism() { this.play("prism", { vol: 0.8 }); this.play("sparkle1", { vol: 0.5 }); }
  spell(h: number) {
    if (h === 0) { this.play("spell_frost", { vol: 1 }); this.play("ice_crack", { vol: 0.6, delay: 0.35 }); }
    else if (h === 1) { this.play("spell_lightning", { vol: 1 }); this.play("spell_arcane", { vol: 0.6 }); }
    else { for (let i = 0; i < 5; i++) this.play(i % 2 ? "arrow1" : "arrow2", { vol: 0.8, rate: 0.9 + Math.random() * 0.25, delay: i * 0.09 }); }
  }
  arrowHit() { this.play("arrow_hit", { vol: 0.5, rate: 1 + Math.random() * 0.2 }); }
  ready() { this.play("hero_ready", { vol: 0.6 }); }
  enemyHit(weak: boolean) { this.play(Math.random() < 0.5 ? "enemy_hurt1" : "enemy_hurt2", { vol: 0.55, rate: 0.95 + Math.random() * 0.2 }); this.play("hit", { vol: weak ? 0.8 : 0.5, rate: weak ? 1.2 : 1 }); }
  enemyDie() { this.play("enemy_die", { vol: 0.8 }); this.play("coins", { vol: 0.6, delay: 0.3 }); }
  roar(name: string) { this.play((name as SfxName) || "roar_beast", { vol: 0.9 }); }
  iceHit() { this.play("ice_crack", { vol: 0.55, rate: 1.1 + Math.random() * 0.2 }); }
  stoneHit(broke = false) { this.play(broke ? "stone_break" : "stone_hit", { vol: 0.7 }); }
  chainHit() { this.play("chain_break", { vol: 0.7 }); }
  corrupt() { this.play("corrupt", { vol: 0.7 }); }
  portal() { this.play("portal", { vol: 0.6 }); }
  runeTick() { this.play("rune_tick", { vol: 0.5 }); }
  runeBoom() { this.play("bomb", { vol: 1 }); this.play("trap", { vol: 0.7 }); }
  petrify() { this.play("stone_hit", { vol: 0.6, rate: 0.8 }); }
  star(i: number) { this.play("star", { vol: 0.5, rate: 1 + i * 0.12 }); this.play("hit", { vol: 0.6, rate: 0.6 }); }
  win(big = false) { this.play(big ? "victory_big" : "win", { vol: 0.8 }); }
  lose() { this.play("lose", { vol: 0.8 }); }
  coins() { this.play("coins", { vol: 0.7 }); }
  chest() { this.play("chest_open", { vol: 0.9 }); this.play("sparkle1", { vol: 0.6, delay: 0.2 }); this.play("coins", { vol: 0.7, delay: 0.35 }); }
  whoosh() { this.play("whoosh", { vol: 0.6 }); }
  tick() { this.play("tick", { vol: 0.5 }); }
}
export const sfx = new AudioMan();
