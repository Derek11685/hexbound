// Recorded sound effects and music, all through ONE Web Audio context (no HTMLAudio: iOS pauses media elements on its own).
// Music: encoded files are cached (small), only the current and incoming tracks are decoded, loops use buffer loop points,
// switches crossfade only once the new track is decoded (never silence), and a watchdog + gesture/visibility hooks keep it alive.
// Music files live in public/audio/music/ and are listed in tracks.json, so they can be swapped without code changes.
import { save, persist } from "../meta/save";

export const SFX_NAMES = ["arrow1", "arrow2", "arrow_hit", "bomb", "bomb_fire", "chain_break", "chest_open", "click", "coins", "corrupt", "enemy_die", "enemy_hurt1", "enemy_hurt2", "gem1", "gem2", "gem3", "gem4", "goblin", "hero_ready", "hit", "ice_crack", "line_blast", "lose", "portal", "prism", "roar_beast", "roar_dragon", "roar_wyrm", "rune_tick", "shatter1", "shatter2", "shatter3", "sparkle1", "sparkle2", "special_create", "spell_arcane", "spell_frost", "spell_lightning", "star", "stone_break", "stone_hit", "tick", "trap", "victory_big", "whoosh", "win",
  // v0.7 chapter flavours: Webwood (web/cocoon/spider), Foundry (gears/armor/steam), Mirefen (bubbles/swamp/bog bombs)
  "web_snap", "cocoon_pop", "web_spin", "roar_widow", "gear_clank", "rotor_turn", "armor_hit", "armor_break", "steam_hiss", "roar_golem", "bubble", "swamp_spread", "bog_boom", "roar_witch"] as const;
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
  private cur: { file: string; src: AudioBufferSourceNode; gain: GainNode; at: number } | null = null;
  private wanted: string | null = null;
  private wantedFile: string | null = null;
  private enc = new Map<string, Promise<ArrayBuffer>>();
  private dec = new Map<string, AudioBuffer>();
  private loops = new Map<string, [number, number]>();
  private loading: string | null = null;
  private seq = 0;
  private hooked = false;
  /** Test/diagnostic counters. */
  stats = { starts: 0, restarts: 0, resumes: 0, decodeFails: 0 };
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
  /** Call from any user gesture: iOS only starts or resumes audio inside one. */
  unlock() {
    this.ensure(); if (!this.ctx) return;
    this.hook();
    this.resume();
    if (!this.unlocked) { const b = this.ctx.createBufferSource(); b.buffer = this.ctx.createBuffer(1, 1, 22050); b.connect(this.ctx.destination); b.start(0); this.unlocked = true; }
    this.ensureMusic();
  }
  private resume() {
    const c = this.ctx; if (!c || document.hidden) return;
    if (c.state !== "running") { this.stats.resumes++; c.resume().catch(() => { /* not allowed yet: the next gesture retries */ }); }
  }
  /** Gesture, visibility and focus hooks plus a watchdog: music comes back after interruptions, locks and app switches. */
  private hook() {
    if (this.hooked || !this.ctx) return; this.hooked = true;
    const g = () => this.unlock();
    for (const ev of ["pointerdown", "touchstart", "touchend", "mousedown", "keydown"]) window.addEventListener(ev, g, { capture: true, passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) { this.ctx.suspend().catch(() => {}); }
      else { this.resume(); this.ensureMusic(); }
    });
    window.addEventListener("pageshow", () => { this.resume(); this.ensureMusic(); });
    window.addEventListener("focus", () => { this.resume(); this.ensureMusic(); });
    // iOS uses the non-standard "interrupted" state (calls, Siri, other audio): try to come back when it ends
    this.ctx.addEventListener("statechange", () => { const st = this.ctx!.state as string; if ((st === "interrupted" || st === "suspended") && !document.hidden) window.setTimeout(() => this.resume(), 400); });
    window.setInterval(() => { if (!document.hidden) { this.resume(); this.ensureMusic(); } }, 1500);
  }
  /** Watchdog body: if music should be playing but no live source plays the wanted track, (re)start it. */
  private ensureMusic() {
    if (!this.ctx || !this.wantedFile) return;
    if (this.cur && this.cur.file === this.wantedFile) return;
    if (this.loading === this.wantedFile) return;
    if (!this.cur && this.stats.starts > 0) this.stats.restarts++;
    this.load(this.wantedFile);
  }
  /** Diagnostics for tests and the settings readout. */
  musicState() {
    return { wanted: this.wanted, wantedFile: this.wantedFile, playing: this.cur?.file ?? null, ctx: this.ctx?.state ?? "none", musicOn: save.music, bus: this.musicBus?.gain.value ?? 0, decoded: [...this.dec.keys()], loading: this.loading, ...this.stats };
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
    this.ensure(); if (!this.ctx || !file) return;
    this.hook();
    this.wantedFile = file;
    if (this.cur?.file === file) return; // already playing: keep going, no restart
    this.load(file);
  }
  private fetchEnc(file: string) {
    let p = this.enc.get(file);
    if (!p) {
      p = fetch(this.base + "music/" + file).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.arrayBuffer(); });
      this.enc.set(file, p);
      p.catch(() => this.enc.delete(file));
    }
    return p;
  }
  private async load(file: string) {
    const my = ++this.seq; this.loading = file;
    try {
      let buf = this.dec.get(file);
      if (!buf) {
        const ab = (await this.fetchEnc(file)).slice(0); // decode detaches its input: keep the cached copy intact
        buf = await new Promise<AudioBuffer>((res, rej) => this.ctx!.decodeAudioData(ab, res, rej));
        this.loops.set(file, findLoop(buf));
      }
      if (my !== this.seq || file !== this.wantedFile) { if (this.cur?.file !== file) this.prune(); return; } // superseded
      this.dec.set(file, buf);
      this.startBuffer(file, buf);
    } catch { this.stats.decodeFails++; } finally { if (my === this.seq) this.loading = null; }
  }
  private startBuffer(file: string, buf: AudioBuffer) {
    const c = this.ctx!; const now = c.currentTime;
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const [ls, le] = this.loops.get(file) ?? [0, buf.duration];
    src.loopStart = ls; src.loopEnd = le;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, now); gain.gain.linearRampToValueAtTime(1, now + 1.2);
    src.connect(gain); gain.connect(this.musicBus);
    src.start(now, ls);
    this.stats.starts++;
    const old = this.cur;
    const me = { file, src, gain, at: now };
    src.onended = () => { if (this.cur === me) this.cur = null; try { gain.disconnect(); } catch { /* gone */ } };
    this.cur = me;
    if (old) {
      old.src.onended = null;
      old.gain.gain.cancelScheduledValues(now); old.gain.gain.setValueAtTime(Math.max(0.0001, old.gain.gain.value), now); old.gain.gain.linearRampToValueAtTime(0.0001, now + 1.2);
      try { old.src.stop(now + 1.3); } catch { /* already stopped */ }
      window.setTimeout(() => { try { old.gain.disconnect(); } catch { /* gone */ } this.prune(); }, 1500);
    }
    this.prune();
  }
  /** Keep decoded PCM only for the playing and the wanted track (a decoded song is ~40 MB). */
  private prune() {
    for (const k of [...this.dec.keys()]) if (k !== this.cur?.file && k !== this.wantedFile) this.dec.delete(k);
  }
  setSfx(on: boolean) { save.sfx = on; persist(); if (this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 0.9 * save.sfxVol : 0, this.ctx.currentTime, 0.05); }
  setSfxVol(v: number) { save.sfxVol = v; persist(); if (this.ctx && save.sfx) this.sfxBus.gain.setTargetAtTime(0.9 * v, this.ctx.currentTime, 0.03); }
  setMusicVol(v: number) { save.musicVol = v; persist(); if (this.ctx && save.music) this.musicBus.gain.setTargetAtTime(0.55 * v, this.ctx.currentTime, 0.05); }
  setMusic(on: boolean) {
    save.music = on; persist();
    if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.55 * save.musicVol : 0, this.ctx.currentTime, 0.2);
    if (on) { this.resume(); this.ensureMusic(); }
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
    else if (h === 3) { this.play("whoosh", { vol: 0.9, rate: 0.7 }); this.play("bomb_fire", { vol: 1, delay: 0.3 }); this.play("bomb", { vol: 0.8, delay: 0.38 }); }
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
  webSnap() { this.play("web_snap", { vol: 0.6, rate: 0.95 + Math.random() * 0.2 }); }
  cocoonPop() { this.play("cocoon_pop", { vol: 0.75 }); this.play("sparkle1", { vol: 0.35, rate: 1.3, delay: 0.05 }); }
  webSpin() { this.play("web_spin", { vol: 0.8 }); }
  gear() { this.play("gear_clank", { vol: 0.55, rate: 0.95 + Math.random() * 0.1 }); }
  rotor() { this.play("rotor_turn", { vol: 0.5 }); this.play("steam_hiss", { vol: 0.18, rate: 1.2 }); }
  armorHit(broke = false) { this.play(broke ? "armor_break" : "armor_hit", { vol: broke ? 0.8 : 0.65, rate: 0.95 + Math.random() * 0.1 }); }
  steam() { this.play("steam_hiss", { vol: 0.5 }); }
  bubble() { this.play("bubble", { vol: 0.6, rate: 0.9 + Math.random() * 0.25 }); }
  swampSpread() { this.play("swamp_spread", { vol: 0.65 }); this.play("bubble", { vol: 0.3, rate: 0.8 }); }
  bogBoom() { this.play("bog_boom", { vol: 1 }); this.play("bubble", { vol: 0.5, delay: 0.15 }); }
  star(i: number) { this.play("star", { vol: 0.5, rate: 1 + i * 0.12 }); this.play("hit", { vol: 0.6, rate: 0.6 }); }
  win(big = false) { this.play(big ? "victory_big" : "win", { vol: 0.8 }); }
  lose() { this.play("lose", { vol: 0.8 }); }
  coins() { this.play("coins", { vol: 0.7 }); }
  /** v0.8 */
  coin() { this.play("coins", { vol: 0.45, rate: 1.25 }); this.play("sparkle1", { vol: 0.3, rate: 1.4 }); }
  chime() { this.play("sparkle2", { vol: 0.45, rate: 0.85 }); this.play("sparkle1", { vol: 0.25, rate: 1.1, delay: 0.05 }); }
  chest() { this.play("chest_open", { vol: 0.9 }); this.play("sparkle1", { vol: 0.6, delay: 0.2 }); this.play("coins", { vol: 0.7, delay: 0.35 }); }
  whoosh() { this.play("whoosh", { vol: 0.6 }); }
  tick() { this.play("tick", { vol: 0.5 }); }
}
/** Loop points that skip AAC encoder priming silence at the start and padding at the end. */
function findLoop(b: AudioBuffer): [number, number] {
  const d = b.getChannelData(0), sr = b.sampleRate, lim = Math.min(d.length, Math.floor(sr * 0.25));
  let a = 0; while (a < lim && Math.abs(d[a]) < 1e-4) a++;
  let e = d.length - 1; const lo = d.length - lim; while (e > lo && Math.abs(d[e]) < 1e-4) e--;
  if (a >= lim) a = 0; if (e <= lo) e = d.length - 1;
  return [a / sr, (e + 1) / sr];
}

export const sfx = new AudioMan();
