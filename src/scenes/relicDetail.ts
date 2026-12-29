import Phaser from "phaser";
import { text, goldText, View, tween } from "../ui/view";
import { alignInk, inkHeight, distributeRows } from "../ui/textAlign";
import { button, iconButton, drawBack } from "../ui/widgets";
import { sfx } from "../audio/sfx";
import { save } from "../meta/save";
import { RELICS, Relic, relicOwned, RELIC_GOLD } from "../meta/relics";
import { levelById, CHAPTERS } from "../meta/progression";
import { COLORS, COLOR_ELEMENT, BossAttackKind, BossDef, LevelDef } from "../engine/types";

/**
 * trophy-hall-v16: tappable relic detail. Shows the boss animated in its arena (the rigged Shadow Dragon on its
 * Emberwood clearing, the other bosses' painted arena scenes) plus real fight data read from the level JSON.
 * Frames use the shared slim painted frame (ui_frame_slim) and ornate inner card (ui_inner_ornate) art through
 * small local wrappers below, so shared widgets stay untouched and the wrappers can be swapped for the shared
 * helpers at merge.
 */

const ATTACK_NAME: Record<BossAttackKind, string> = {
  petrify: "Petrify", web: "Silk Webs", armor: "Armor Plates", bombs: "Rune Bombs", portals: "Twisted Gates",
  swamp: "Swamp Water", sand: "Sand Drifts", clouds: "Storm Clouds", coral: "Coral Reefs",
};
/** Same callouts the fight itself shows when the boss attacks (LevelScene bossAttack). */
function attackCallout(kind: BossAttackKind, art: string): { title: string; sub: string; tint: number } {
  const wyrm = art === "boss_wyrm";
  const look: Record<string, { title: string; sub: string; tint: number }> = {
    petrify: art === "boss_golem" ? { tint: 0xffb347, title: "Stone Hurl!", sub: "The Golem turns gems to stone" } : wyrm ? { tint: 0x9fdcff, title: "Frost Breath!", sub: "The Wyrm turns gems to stone" } : { tint: 0xd6a0ff, title: "Shadowfire!", sub: "The dragon turns gems to stone" },
    web: { tint: 0xe6dcff, title: "Silk Snare!", sub: "The Widow webs your gems" },
    armor: { tint: 0xffb347, title: "Rivet Barrage!", sub: "Iron plates bolt over your gems" },
    bombs: { tint: 0x9dff6a, title: "Hex Bombs!", sub: "Morwenna plants bog bombs" },
    portals: { tint: 0xc77dff, title: "Twisted Gates!", sub: "The portal exits swap places" },
    swamp: { tint: 0x9dff6a, title: "Bog Surge!", sub: "Swamp water rises over your gems" },
    sand: { tint: 0xffd08a, title: "Sandstorm!", sub: "The Sphinx buries gems in sand" },
    coral: { tint: 0x7fffe0, title: "Coral Grasp!", sub: "The Kraken Queen grows coral over your gems" },
    clouds: { tint: 0xbfd8ff, title: "Storm Front!", sub: "The Lich rolls thunderclouds over the board" },
  };
  return look[kind] ?? look.petrify;
}

export interface BossDossier {
  relic: Relic; def: LevelDef; boss: BossDef; chapter: number; chapterName: string; owned: boolean;
}

export function dossierFor(relic: Relic): BossDossier | null {
  const def = levelById(relic.boss);
  if (!def?.boss) return null;
  const chapter = Math.ceil(relic.boss / 40);
  return { relic, def, boss: def.boss, chapter, chapterName: CHAPTERS[chapter - 1]?.name ?? "", owned: relicOwned(relic) };
}

// ---------------------------------------------------------------- painted frames (local wrappers)
// Mirrors src/ui/widgets.ts on the ui-frames branch: corners kept at painted proportions, rails tiled mirrored.
const FRAME_KEYS = ["ui_frame_slim", "ui_inner_ornate"];
const SLIM_FRAME_SCALE = 0.36, SLIM_FRAME_CORNER = 140;
const INNER_ORNATE_SCALE = 0.2, INNER_ORNATE_CORNER = 210;

/** Loads the shared frame art on demand (BootScene is left untouched); calls `then` once it is ready. */
export function ensureTrophyFrames(scene: Phaser.Scene, then: () => void) {
  const missing = FRAME_KEYS.filter((k) => !scene.textures.exists(k));
  if (!missing.length) return;
  const base = import.meta.env.BASE_URL + "assets/v2/";
  for (const k of missing) scene.load.image(k, base + k + ".webp");
  scene.load.once(Phaser.Loader.Events.COMPLETE, () => { if (FRAME_KEYS.every((k) => scene.textures.exists(k))) then(); });
  if (!scene.load.isLoading()) scene.load.start();
}

interface TiledSpec { key: string; corner: number; tile: number }
function tiledFrameTexture(scene: Phaser.Scene, spec: TiledSpec, w: number, h: number, s: number): string {
  const res = 3;
  const key = "trophy_" + spec.key + "_" + Math.round(w * 4) + "x" + Math.round(h * 4) + "_" + Math.round(s * 1000);
  if (scene.textures.exists(key)) return key;
  const src = scene.textures.get(spec.key).getSourceImage() as HTMLImageElement;
  const SW = src.width, SH = src.height;
  const ow = Math.max(2, Math.round(w * res)), oh = Math.max(2, Math.round(h * res));
  const tex = scene.textures.createCanvas(key, ow, oh)!;
  const c = tex.getContext();
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
  const C = spec.corner;
  let cd = C * s * res;
  cd = Math.min(cd, ow / 2 - 1, oh / 2 - 1);
  const k = cd / (C * s * res);
  const draw = (sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number, flipX = false, flipY = false) => {
    if (dw <= 0.01 || dh <= 0.01 || sw <= 0.01 || sh <= 0.01) return;
    c.save();
    c.translate(dx + (flipX ? dw : 0), dy + (flipY ? dh : 0));
    c.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    c.drawImage(src, sx, sy, sw, sh, 0, 0, dw, dh);
    c.restore();
  };
  draw(C, C, SW - 2 * C, SH - 2 * C, cd - 0.5, cd - 0.5, ow - 2 * cd + 1, oh - 2 * cd + 1);
  draw(0, 0, C, C, 0, 0, cd, cd);
  draw(SW - C, 0, C, C, ow - cd, 0, cd, cd);
  draw(0, SH - C, C, C, 0, oh - cd, cd, cd);
  draw(SW - C, SH - C, C, C, ow - cd, oh - cd, cd, cd);
  const T = spec.tile, tl = T * s * res * k, mx = SW / 2, my = SH / 2;
  const tileH = (sy: number, y: number) => {
    let x = cd, flip = false;
    const end = ow - cd;
    while (x < end - 0.01) {
      const dw = Math.min(tl, end - x), sw = T * (dw / tl);
      const sx = flip ? mx + T / 2 - sw : mx - T / 2;
      draw(sx, sy, sw, C, x - 0.3, y, dw + 0.6, cd, flip, false);
      x += dw; flip = !flip;
    }
  };
  const tileV = (sx: number, x: number) => {
    let y = cd, flip = false;
    const end = oh - cd;
    while (y < end - 0.01) {
      const dh = Math.min(tl, end - y), sh = T * (dh / tl);
      const sy = flip ? my + T / 2 - sh : my - T / 2;
      draw(sx, sy, C, sh, x, y - 0.3, cd, dh + 0.6, false, flip);
      y += dh; flip = !flip;
    }
  };
  tileH(0, 0); tileH(SH - C, oh - cd);
  tileV(0, 0); tileV(SW - C, ow - cd);
  tex.refresh();
  return key;
}

/** Outer slim painted frame, x/y = top-left. Falls back to a plain plate until the art has loaded. */
export function trophyFrame(scene: Phaser.Scene, x: number, y: number, w: number, h: number, maxScale = SLIM_FRAME_SCALE) {
  if (!scene.textures.exists("ui_frame_slim")) return fallbackPlate(scene, x, y, w, h);
  const s = Math.min(maxScale, (w * 0.42) / SLIM_FRAME_CORNER, (h * 0.42) / SLIM_FRAME_CORNER);
  const key = tiledFrameTexture(scene, { key: "ui_frame_slim", corner: SLIM_FRAME_CORNER, tile: 220 }, w, h, s);
  return scene.add.image(x + w / 2, y + h / 2, key).setDisplaySize(w, h);
}

/** Ornate inner card for boxes inside the panels, x/y = top-left. */
export function trophyInner(scene: Phaser.Scene, x: number, y: number, w: number, h: number, o: { alpha?: number } = {}) {
  let img: Phaser.GameObjects.Image;
  if (!scene.textures.exists("ui_inner_ornate")) img = fallbackPlate(scene, x, y, w, h);
  else {
    const s = Math.min(INNER_ORNATE_SCALE, (w * 0.40) / INNER_ORNATE_CORNER, (h * 0.40) / INNER_ORNATE_CORNER);
    const key = tiledFrameTexture(scene, { key: "ui_inner_ornate", corner: INNER_ORNATE_CORNER, tile: 200 }, w, h, s);
    img = scene.add.image(x + w / 2, y + h / 2, key).setDisplaySize(w, h);
  }
  if (o.alpha !== undefined) img.setAlpha(o.alpha);
  return img;
}

function fallbackPlate(scene: Phaser.Scene, x: number, y: number, w: number, h: number) {
  const key = "trophy_fallback_" + Math.round(w) + "x" + Math.round(h);
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, Math.ceil(w * 2), Math.ceil(h * 2))!;
    const c = tex.getContext(); c.scale(2, 2);
    c.beginPath(); c.roundRect(1, 1, w - 2, h - 2, 8); c.fillStyle = "#1a0f28"; c.fill();
    c.lineWidth = 2; c.strokeStyle = "#c9973f"; c.stroke();
    tex.refresh();
  }
  return scene.add.image(x + w / 2, y + h / 2, key).setDisplaySize(w, h);
}

/** Solid dark backing laid behind a painted frame so busy art never shows through its leather. */
function solidBack(scene: Phaser.Scene, x: number, y: number, w: number, h: number, inset: number, alpha = 1) {
  const g = scene.add.graphics();
  g.fillStyle(0x0c0616, alpha);
  g.fillRoundedRect(x + inset, y + inset, w - inset * 2, h - inset * 2, 6);
  return g;
}

/** Standard painted game button; exposes its label so the hall's capture tooling can find it. */
function stdButton(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, onTap: () => void, kind: "gold" | "purple" = "gold", size = 14) {
  const c = button(scene, x, y, w, h, label, onTap, kind, size);
  (c as any).label = c.list.find((o) => o instanceof Phaser.GameObjects.Text);
  return c;
}

// ---------------------------------------------------------------- concise special-move text
const gems = (n: number) => n + (n === 1 ? " gem" : " gems");
/** What one attack does, without the rules that are shared across phases (those are stated once). */
function actionPhrase(kind: BossAttackKind, n: number): string {
  switch (kind) {
    case "web": return "webs " + gems(n);
    case "armor": return "bolts armor plates over " + gems(n);
    case "swamp": return "drowns " + gems(n) + " in swamp water";
    case "sand": return "buries " + gems(n) + " in sand";
    case "clouds": return "hides " + gems(n) + " under storm clouds";
    case "coral": return "grows coral over " + gems(n);
    case "bombs": return "plants rune bombs on " + gems(n);
    case "portals": return "swaps the portal exits and plants rune bombs on " + gems(Math.max(1, n - 1));
    default: return "turns " + gems(n) + " to stone";
  }
}
const SHARED_RULE: Partial<Record<BossAttackKind, string>> = {
  web: "A webbed gem can't move until its web is torn.",
  armor: "Armor plates take 2 hits each.",
  swamp: "Swamp water spreads each turn.",
  sand: "Sand drifts creep each turn.",
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function joinPhrases(parts: string[]) {
  if (parts.length <= 1) return parts.join("");
  return parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];
}

interface PhaseLine { name?: string; when?: string; body: string; tone?: "shared" | "note" }

/** Builds the special-move lines: shared rules once, one line per phase, no repeated attack cadence. */
function specialMoveLines(d: BossDossier): PhaseLine[] {
  const { boss, def } = d;
  const phases = boss.phases ?? [];
  const out: PhaseLine[] = [];
  const kindsOf = (p?: { attacks?: BossAttackKind[] }) => (p?.attacks ?? [boss.attack ?? "petrify"]) as BossAttackKind[];
  const allKinds = phases.length ? [...new Set(phases.flatMap((p) => kindsOf(p)))] : kindsOf();
  const usesBombs = allKinds.includes("bombs") || allKinds.includes("portals");
  const shared: string[] = [];
  for (const k of allKinds) { const r = SHARED_RULE[k]; if (r && !shared.includes(r)) shared.push(r); }
  if (usesBombs) shared.push("Rune bombs have a " + (boss.bombTimer ?? 6) + "‑move fuse; each blast costs " + (def.bombPenalty ?? 5) + " moves.");
  if (boss.armored) shared.push("Armored: takes only " + Math.round(boss.armored * 100) + "% damage until a special blast or hero spell opens its plates.");
  const opens = phases.map((p) => p.openTurns).filter((v): v is number => !!v);
  const sameOpen = phases.length > 0 && opens.length === phases.length && opens.every((v) => v === opens[0]);
  if (sameOpen) shared.push("Opened plates stay open " + opens[0] + (opens[0] === 1 ? " turn." : " turns."));
  if (shared.length) out.push({ body: shared.join(" "), tone: "shared" });

  const phrase = (kinds: BossAttackKind[], n: number) => {
    const parts = kinds.map((k) => (k === "portals" && kinds.includes("bombs")) ? "swaps the portal exits" : actionPhrase(k, n));
    return cap(joinPhrases(parts)) + ".";
  };
  if (!phases.length) {
    const k = (boss.attack ?? "petrify") as BossAttackKind;
    out.push({ name: ATTACK_NAME[k], body: phrase([k], boss.attackCount) });
  } else {
    phases.forEach((p, i) => {
      const kinds = kindsOf(p);
      let body = phrase(kinds, p.attackCount ?? boss.attackCount);
      if (p.openTurns && !sameOpen) body += " Opened plates stay open " + p.openTurns + (p.openTurns === 1 ? " turn." : " turns.");
      out.push({ name: p.name, when: i === 0 ? "from the start" : "below " + Math.round(p.at * 100) + "% HP", body });
    });
  }
  const hz: string[] = [];
  if (def.portals?.length) hz.push(def.portals.length + " portal pairs");
  if (def.currents?.length) hz.push(def.currents.length + " tidal current" + (def.currents.length === 1 ? "" : "s"));
  if (def.gemKind) hz.push(def.gemKind.kind === "golden" ? "golden gems" : "mimic gems that change colour");
  if (hz.length) out.push({ body: "Arena hazard: " + joinPhrases(hz) + ".", tone: "note" });
  return out;
}

// ---------------------------------------------------------------- detail view
interface DragonRig {
  rig: Phaser.GameObjects.Container; parts: Phaser.GameObjects.Image[]; wings: Phaser.GameObjects.Image[]; eyes: Phaser.GameObjects.Image[];
  aura: Phaser.GameObjects.Image; base: number; x: number; y: number; time: number; attack: number; h: number;
}

export class RelicDetail {
  readonly root: Phaser.GameObjects.Container;
  private scene: Phaser.Scene;
  private v: View;
  private index = 0;
  private chapter: number;
  private onClose: () => void;
  private stage?: Phaser.GameObjects.Container;
  private dragon?: DragonRig;
  private bossImg?: Phaser.GameObjects.Image;
  private bossBox?: Phaser.GameObjects.Container;
  private attacking = false;
  private stageRect = { x: 0, y: 0, w: 0, h: 0 };
  private masks: Phaser.Display.Masks.GeometryMask[] = [];
  private maskGfx: Phaser.GameObjects.Graphics[] = [];
  private scrollOff: (() => void)[] = [];
  closed = false;

  constructor(scene: Phaser.Scene, v: View, relicIndex: number, chapter: number, onClose: () => void) {
    this.scene = scene; this.v = v; this.index = relicIndex; this.chapter = chapter; this.onClose = onClose;
    this.root = scene.add.container(0, 0).setDepth(100);
    ensureTrophyFrames(scene, () => { if (!this.closed) this.build(); });
    this.build();
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  get current() { return RELICS[this.index]; }

  private tick(_t: number, delta: number) {
    const d = this.dragon;
    if (!d || !d.rig.active) return;
    d.time += Math.min(delta, 100);
    const t = d.time / 1000;
    const breath = (1 - Math.cos(t * Math.PI * 2 / 2.4)) / 2;
    const flap = Math.sin(t * Math.PI * 2 / 1.7);
    const sx = 1 - 0.012 * breath + 0.035 * d.attack;
    const sy = 1 + 0.035 * breath + 0.045 * d.attack;
    const angle = Math.sin(t * 1.35) * 1.1 - d.attack * 1.5;
    d.wings[0].setAngle(flap * 4.5 + d.attack * 5);
    d.wings[1].setAngle(-flap * 4.5 - d.attack * 5);
    d.rig.setScale(d.base * sx, d.base * sy).setAngle(angle);
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    for (const eye of d.eyes) eye.setAlpha(0.28 + pulse * 0.42 + d.attack * 0.25);
    d.aura.setAlpha(0.08 + pulse * 0.08 + d.attack * 0.22);
    for (const p of d.parts) { if (d.attack > 0.3) p.setTint(0xe2c4ff); else p.clearTint(); }
  }

  private clearStage() {
    this.dragon = undefined; this.bossImg = undefined; this.bossBox = undefined; this.attacking = false;
    for (const m of this.masks) m.destroy();
    for (const g of this.maskGfx) g.destroy();
    this.masks = []; this.maskGfx = [];
    for (const f of this.scrollOff) f();
    this.scrollOff = [];
  }

  destroy() {
    if (this.closed) return;
    this.closed = true;
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick, this);
    this.clearStage();
    this.root.destroy(true);
  }

  close() { if (this.closed) return; sfx.click(); this.destroy(); this.onClose(); }

  show(i: number) {
    this.index = (i + RELICS.length) % RELICS.length;
    sfx.select();
    this.build();
  }

  private build() {
    const s = this.scene, { W, H } = this.v;
    this.clearStage();
    this.root.removeAll(true);
    const d = dossierFor(RELICS[this.index]);
    if (!d) return;
    const compact = H < 740;
    const bx = this.v.bleedX ?? 0;

    // dimmed hall behind, swallows taps
    const shade = s.add.rectangle(W / 2, H / 2, W + 2 * bx + 4, H + 4, 0x06030d, 0.9).setInteractive();
    this.root.add(shade);

    // ---- header: slim painted frame, standard gold back button
    const top = this.v.top + 6;
    const HH = 50;
    const hx = 54, hw = W - 54 - 12;
    this.root.add(solidBack(s, hx, top, hw, HH, 6));
    this.root.add(trophyFrame(s, hx, top, hw, HH));
    const back = iconButton(s, 28, top + HH / 2, 17, drawBack, () => this.close());
    this.root.add(back);
    const hcx = hx + hw / 2;
    const ht = alignInk(goldText(text(s, hcx, top + HH / 2 - 8, "Boss Relic", 16, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 })));
    const hs = alignInk(text(s, hcx, top + HH / 2 + 9, (this.index + 1) + " of " + RELICS.length + "  ·  " + d.chapterName, 11, { fontStyle: "700", color: "#f3e2b8", stroke: "#000", strokeThickness: 2 }));
    // centre both lines in the frame's inner well, clear of the corner ornaments
    const wellTop = top + HH * 0.2, wellBot = top + HH * 0.8;
    const hr = distributeRows(wellTop, wellBot, [inkHeight(ht), inkHeight(hs)]);
    ht.setY(hr[0]); hs.setY(hr[1]);
    this.root.add([ht, hs]);

    // ---- bottom navigation: standard painted buttons
    const navH = 40;
    const navY = H - this.v.bottom - 10 - navH / 2;
    const prev = stdButton(s, 52, navY, 76, navH, "‹ PREV", () => this.show(this.index - 1), "gold", 13);
    const next = stdButton(s, W - 52, navY, 76, navH, "NEXT ›", () => this.show(this.index + 1), "gold", 13);
    const hall = stdButton(s, W / 2, navY, 136, navH, "BACK TO HALL", () => this.close(), "purple", 13);
    this.root.add([prev, next, hall]);

    // ---- info panel (measured from the bottom up)
    const panelX = 12, panelW = W - 24;
    const panelBottom = navY - navH / 2 - 10;
    const stageTop = top + HH + 10;
    const minStage = compact ? 188 : 236;
    const maxPanelH = panelBottom - stageTop - 10 - minStage;
    const info = this.buildInfo(d, panelX, panelW, panelBottom, compact, maxPanelH);
    const panelTop = info.top;

    // ---- arena stage between header and panel
    const stBottom = panelTop - 10;
    this.stageRect = { x: 12, y: stageTop, w: W - 24, h: Math.max(120, stBottom - stageTop) };
    this.buildStage(d);
  }

  private buildInfo(d: BossDossier, px: number, pw: number, bottom: number, compact: boolean, maxPanelH: number) {
    const s = this.scene;
    const { boss, def, relic } = d;
    const padX = compact ? 20 : 22;
    const innerW = pw - padX * 2;
    const fs = compact ? 10.5 : 11.5;
    type Row = { objs: Phaser.GameObjects.GameObject[]; h: number; place: (y: number) => void };
    const rows: Row[] = [];
    const cx0 = px + pw / 2;
    const mk = (str: string, size: number, o: any = {}) =>
      alignInk(text(s, cx0, 0, str, size, { align: "center", wordWrap: { width: innerW }, ...o }));
    const textRow = (t: Phaser.GameObjects.Text, gapAfter = 2, extra = 0) => {
      const h = inkHeight(t) + extra;
      rows.push({ objs: [t], h, place: (y) => t.setY(y + h / 2) });
      if (gapAfter) rows.push({ objs: [], h: gapAfter, place: () => {} });
      return t;
    };
    const spacer = (h: number) => rows.push({ objs: [], h, place: () => {} });

    // title: boss name centred across the full panel (the relic icon lives in the Relic section)
    const name = goldText(mk(boss.name.replace(/^The /, ""), compact ? 18 : 20, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
    if (name.width > innerW) name.setScale(innerW / name.width);
    const sub = mk("Chapter " + d.chapter + " · " + d.chapterName + " · Level " + def.id, fs, { color: "#ecd9ad" });
    const status = mk(d.owned ? "DEFEATED · RELIC EARNED" : "NOT YET EARNED · LOCKED RELIC", fs - 0.5, { fontStyle: "900", color: d.owned ? "#9dffb0" : "#d3c0ee", stroke: "#000", strokeThickness: 2.5 });
    spacer(compact ? 2 : 3);
    textRow(name, compact ? 4 : 5);
    textRow(sub, compact ? 3 : 4);
    textRow(status, 0);
    spacer(compact ? 7 : 9);

    // stat tiles: 4 ornate inner cards, label and value centred with clear padding
    const weak = boss.weak ?? 0;
    const phases = boss.phases ?? [];
    const every = phases.length ? [...new Set(phases.map((p) => p.attackEvery ?? boss.attackEvery))] : [boss.attackEvery];
    const stats: [string, string, string?][] = [
      ["HEALTH", boss.hp.toLocaleString() + " HP"],
      ["WEAKNESS", COLORS[weak][0].toUpperCase() + COLORS[weak].slice(1) + " · " + COLOR_ELEMENT[weak], "gem" + weak],
      ["MOVES", def.moves + " moves"],
      ["ATTACKS", "Every " + every.join(", then ") + " moves"],
    ];
    const gap = 8, cellW = (innerW - gap) / 2, cellH = compact ? 38 : 42;
    const rowGap = 7;
    const cells: Phaser.GameObjects.GameObject[] = [];
    const placers: ((y: number) => void)[] = [];
    stats.forEach(([k, val, gem], i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const fr = trophyInner(s, 0, 0, cellW, cellH);
      const kt = alignInk(text(s, 0, 0, k, compact ? 8.5 : 9.5, { fontStyle: "900", color: "#dcb866" }));
      const vt = alignInk(text(s, 0, 0, val, compact ? 11.5 : 12.5, { fontStyle: "900", color: "#fff1cc", stroke: "#000", strokeThickness: 2.5 }));
      const gi = gem ? s.add.image(0, 0, gem).setDisplaySize(compact ? 15 : 17, compact ? 15 : 17) : undefined;
      cells.push(fr, kt, vt); if (gi) cells.push(gi);
      placers.push((y) => {
        const x = px + padX + col * (cellW + gap), cy = y + row * (cellH + rowGap);
        fr.setPosition(x + cellW / 2, cy + cellH / 2);
        const inset = 9;
        const [ky, vy] = distributeRows(cy + inset, cy + cellH - inset, [inkHeight(kt), inkHeight(vt)]);
        kt.setPosition(x + cellW / 2, ky);
        const gw = gi ? gi.displayWidth + 4 : 0;
        vt.setScale(1);
        if (vt.width + gw > cellW - 2 * inset) vt.setScale((cellW - 2 * inset - gw) / vt.width);
        vt.setPosition(x + cellW / 2 + gw / 2, vy);
        gi?.setPosition(vt.x - (vt.width * vt.scaleX) / 2 - gw / 2 - 1, vy);
      });
    });
    rows.push({ objs: cells, h: cellH * 2 + rowGap, place: (y) => placers.forEach((p) => p(y)) });
    spacer(compact ? 7 : 9);

    const head = (label: string) => {
      const t = alignInk(goldText(text(s, cx0, 0, label, compact ? 11 : 12, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 })));
      const l = s.add.graphics();
      const h = compact ? 14 : 16;
      rows.push({ objs: [t, l], h, place: (y) => {
        t.setY(y + h / 2);
        const half = (t.width * t.scaleX) / 2 + 8;
        l.clear(); l.lineStyle(1, 0xc9973f, 0.75);
        l.lineBetween(px + padX + 4, t.y, cx0 - half, t.y);
        l.lineBetween(cx0 + half, t.y, px + pw - padX - 4, t.y);
      } });
      spacer(compact ? 3 : 4);
    };

    head(phases.length ? "PHASES & SPECIAL MOVES" : "SPECIAL MOVES");
    for (const ln of specialMoveLines(d)) {
      if (ln.name) {
        // gold phase name + muted "when", centred together on one line
        const nt = alignInk(goldText(text(s, 0, 0, ln.name.toUpperCase(), fs, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 2.5 })));
        const wt = ln.when ? alignInk(text(s, 0, 0, "  ·  " + ln.when, fs - 0.5, { color: "#d9c8f0" })) : undefined;
        const total = nt.width + (wt ? wt.width : 0);
        const sc = total > innerW ? innerW / total : 1;
        const h = Math.max(inkHeight(nt), wt ? inkHeight(wt) : 0);
        rows.push({ objs: wt ? [nt, wt] : [nt], h, place: (y) => {
          nt.setScale(sc); wt?.setScale(sc);
          const left = cx0 - (total * sc) / 2;
          nt.setPosition(left + (nt.width * sc) / 2, y + h / 2);
          if (wt) wt.setPosition(left + nt.width * sc + (wt.width * sc) / 2, y + h / 2);
        } });
        spacer(1.5);
      }
      const body = mk(ln.body, fs, { color: ln.tone === "shared" ? "#e2d3f5" : ln.tone === "note" ? "#d9c8f0" : "#f6ead2", fontStyle: ln.tone ? "700" : "700" });
      textRow(body, 0);
      spacer(ln.name ? (compact ? 4 : 5) : (compact ? 4 : 5));
    }

    spacer(compact ? 1 : 3);
    head("RELIC");
    const stars = save.stars[def.id] ?? 0;
    const best = save.best[def.id] ?? 0;
    const claimed = (save.relicsClaimed ?? []).includes(relic.id);
    const nb = (str: string) => str.replace(/ /g, "\u00A0");
    // relic icon sits beside the relic name, the pair centred as a group
    const iconS = compact ? 28 : 32;
    const icon = s.add.image(0, 0, relic.icon).setDisplaySize(iconS, iconS);
    if (!d.owned) icon.setTint(0x4a3a66).setAlpha(0.95);
    const rn = alignInk(goldText(text(s, 0, 0, relic.name, compact ? 12.5 : 13.5, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 })));
    if (rn.width > innerW - iconS - 8) rn.setScale((innerW - iconS - 8) / rn.width);
    {
      const h = Math.max(iconS, inkHeight(rn));
      rows.push({ objs: [icon, rn], h, place: (y) => {
        const total = iconS + 8 + rn.width * rn.scaleX;
        const left = cx0 - total / 2;
        icon.setPosition(left + iconS / 2, y + h / 2);
        rn.setPosition(left + iconS + 8 + (rn.width * rn.scaleX) / 2, y + h / 2);
      } });
      spacer(compact ? 3 : 4);
    }
    textRow(mk((d.owned ? "Active: " : "Grants: ") + relic.bonus, fs, { fontStyle: "900", color: d.owned ? "#9dffb0" : "#ecd9ad" }), compact ? 3 : 4);
    let reward: string;
    if (d.owned) {
      reward = nb(stars + "★ on this boss") + " · " + (best ? nb("best score " + best.toLocaleString()) + " · " : "") + nb(RELIC_GOLD + " gold " + (claimed ? "collected" : "waiting in the hall"));
    } else reward = nb("First defeat drops it with " + RELIC_GOLD + " gold") + " · " + nb("defeat it at Level " + def.id);
    textRow(mk(reward, fs - 0.5, { color: "#d9c8f0" }), 0);
    spacer(compact ? 2 : 3);

    const contentH = rows.reduce((a, r) => a + r.h, 0);
    const vpadTop = compact ? 18 : 20;
    const vpadBot = compact ? 22 : 22;
    let panelH = contentH + vpadTop + vpadBot;
    const scroll = panelH > maxPanelH;
    if (scroll) panelH = Math.max(160, maxPanelH);
    const top = bottom - panelH;
    this.root.add(solidBack(s, px, top, pw, panelH, 8));
    this.root.add(trophyFrame(s, px, top, pw, panelH));

    const content = s.add.container(0, 0);
    this.root.add(content);
    let y = top + vpadTop;
    for (const r of rows) { for (const o of r.objs) content.add(o as any); r.place(y); y += r.h; }

    if (scroll) {
      // Fit the whole dossier by scaling it down slightly instead of scrolling: keeps every line inside the frame.
      const avail = panelH - vpadTop - vpadBot;
      const sc = Math.max(0.7, avail / contentH);
      const cx = px + pw / 2, y0 = top + vpadTop;
      content.setScale(sc);
      content.setPosition(cx * (1 - sc), y0 * (1 - sc));
    }
    return { top, panelH };
  }

  private buildStage(d: BossDossier) {
    const s = this.scene, { W } = this.v;
    const { x, y, w, h } = this.stageRect;
    const art = d.boss.art ?? "boss_dragon";
    const dragon = art === "boss_dragon" && s.textures.exists("arena_boss_ch1") && s.textures.exists("boss_shadow_dragon_body");
    const stage = s.add.container(0, 0);
    this.stage = stage;
    this.root.add(stage);

    // clip everything inside the frame's inner edge
    const inset = 5;
    const mg = s.make.graphics({}, false);
    mg.fillStyle(0xffffff);
    mg.fillRoundedRect(x + inset, y + inset, w - inset * 2, h - inset * 2, 6);
    const mask = mg.createGeometryMask();
    this.maskGfx.push(mg); this.masks.push(mask);

    // SEE ATTACK sits centred at the bottom of the stage; the boss stays above it
    const btnH = 32, btnW = 132;
    const btnY = y + h - 10 - btnH / 2;
    const floor = btnY - btnH / 2 - 6;

    // slim painted frame behind the arena art (its leather centre is opaque), then the boss on top
    this.root.add(trophyFrame(s, x, y, w, h));
    this.root.bringToTop(stage);

    if (dragon) this.buildDragonStage(stage, mask, floor);
    else this.buildPaintedStage(stage, mask, d, art);

    const btn = stdButton(s, W / 2, btnY, btnW, btnH, "SEE ATTACK", () => this.playAttack(d), "gold", 13);
    this.root.add(btn);

    // tap the boss / stage (still attacks; the hint pill was removed)
    const zone = s.add.zone(x + w / 2, y + (floor - y) / 2, w - 12, Math.max(40, floor - y - 6)).setInteractive({ useHandCursor: true });
    zone.on("pointerup", () => this.playAttack(d));
    this.root.add(zone);
  }

  private buildDragonStage(stage: Phaser.GameObjects.Container, mask: Phaser.Display.Masks.GeometryMask, floor: number) {
    const s = this.scene;
    const { x, y, w, h } = this.stageRect;
    const bgTex = s.textures.get("arena_boss_ch1").getSourceImage() as HTMLImageElement;
    const perchFrac = 718 / 1024, faceX = 0.503;
    const dTex = s.textures.get("boss_shadow_dragon").getSourceImage() as HTMLImageElement;
    const footFrac = 525 / dTex.height;
    // Frame the dragon large: as wide as the stage allows (wings stay inside during flaps) and as tall as the
    // room above its feet allows (crest stays inside while breathing / attacking). Feet stay on the painted perch.
    const feetY = floor - 8;
    const topRoom = feetY - (y + 12);
    const byWidth = ((w - 22) / dTex.width) / 1.04;
    const byHeight = (topRoom / (footFrac * dTex.height)) / 1.09;
    const dScale = Math.min(byWidth, byHeight);
    const bgScale = Math.max(w / bgTex.width, h / bgTex.height,
      (feetY - y) / (perchFrac * bgTex.height),
      (y + h - feetY) / ((1 - perchFrac) * bgTex.height)) * 1.02;
    const bg = s.add.image(0, 0, "arena_boss_ch1");
    bg.setScale(bgScale);
    bg.setPosition(x + w / 2 + (0.5 - faceX) * bgTex.width * bgScale, feetY + (0.5 - perchFrac) * bgTex.height * bgScale);
    bg.setMask(mask);
    stage.add(bg);

    const cx = x + w / 2;
    const rig = s.add.container(cx, feetY).setScale(dScale);
    const ox = 0.5;
    const body = s.add.image(0, 0, "boss_shadow_dragon_body").setOrigin(ox, footFrac);
    const makeWing = (key: string, px: number, py: number) =>
      s.add.image(px - ox * dTex.width, py - footFrac * dTex.height, key).setOrigin(px / dTex.width, py / dTex.height);
    const leftWing = makeWing("boss_shadow_dragon_wing_left", 420, 260);
    const rightWing = makeWing("boss_shadow_dragon_wing_right", 630, 260);
    const eyes = [[440, 156], [490, 156]].map(([ex, ey]) =>
      s.add.image(ex - ox * dTex.width, ey - footFrac * dTex.height, "glow").setDisplaySize(48, 36).setTint(0xc77dff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.45));
    rig.add([leftWing, rightWing, body, ...eyes]);
    const dh = dTex.height * dScale;
    const shadow = s.add.image(cx + 4, feetY + 1, "glow").setDisplaySize(dTex.width * dScale * 0.62, Math.max(14, dh * 0.15)).setTint(0x05030c).setAlpha(0.88);
    const aura = s.add.image(cx, feetY - dh * 0.5, "glow").setDisplaySize(dTex.width * dScale * 1.05, dh * 1.25).setTint(0x8b3dff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.1);
    for (const o of [shadow, aura, rig]) o.setMask(mask);
    stage.add([shadow, aura, rig]);
    this.dragon = { rig, parts: [leftWing, rightWing, body], wings: [leftWing, rightWing], eyes, aura, base: dScale, x: cx, y: feetY, time: 0, attack: 0, h: dh };
  }

  private buildPaintedStage(stage: Phaser.GameObjects.Container, mask: Phaser.Display.Masks.GeometryMask, d: BossDossier, art: string) {
    const s = this.scene;
    const { x, y, w, h } = this.stageRect;
    // The boss paintings are full arena scenes. Fill the framed stage with the painting (cover). When the stage is
    // wider than the painting, anchor the crop to the top so the boss's head is never cut off.
    const box = s.add.container(x + w / 2, y + h / 2);
    const img = s.add.image(0, 0, art);
    const sc = Math.max(w / img.width, h / img.height) * 1.01;
    img.setScale(sc);
    // Keep the top of the painting (the boss's head) just inside the frame, including idle bob and attack lift.
    const dispH = img.height * sc;
    const wantTop = y + 15;
    let imgTop = y + h / 2 - dispH / 2;
    if (imgTop < wantTop) imgTop = wantTop;
    img.setY(imgTop + dispH / 2 - (y + h / 2));
    box.add(img);
    box.setMask(mask);
    stage.add(box);
    this.bossImg = img; this.bossBox = box;
    // idle: gentle breathing from the lower part of the scene, same spirit as the fight idle
    s.tweens.add({ targets: img, scaleY: sc * 1.02, scaleX: sc * 1.006, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    s.tweens.add({ targets: box, y: box.y - 2.5, duration: 2100, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    // drifting motes in the arena's accent colour for life
    const motes = s.add.particles(0, 0, "spark", { x: { min: x, max: x + w }, y: { min: y + h * 0.3, max: y + h }, lifespan: 3200, speedY: { min: -14, max: -5 }, speedX: { min: -5, max: 5 }, scale: { start: 0.22, end: 0 }, alpha: { start: 0.7, end: 0 }, frequency: 220, blendMode: "ADD", tint: 0xffe2a0 });
    motes.setMask(mask);
    stage.add(motes);
    void d;
  }
  private async playAttack(d: BossDossier) {
    if (this.attacking || this.closed) return;
    this.attacking = true;
    const s = this.scene;
    const art = d.boss.art ?? "boss_dragon";
    const phases = d.boss.phases ?? [];
    const kinds = phases.length ? [...new Set(phases.flatMap((p) => p.attacks ?? [d.boss.attack ?? "petrify"]))] : [d.boss.attack ?? "petrify"];
    const k = kinds[this.attackIdx % kinds.length] as BossAttackKind;
    this.attackIdx++;
    const L = attackCallout(k, art);
    sfx.roar(d.boss.roar ?? "roar_dragon");
    const { x, y, w, h } = this.stageRect;
    if (this.dragon) {
      const dr = this.dragon;
      s.tweens.killTweensOf(dr);
      dr.attack = 0;
      await tween(s, { targets: dr, attack: -0.65, duration: 180, ease: "Sine.out" });
      if (this.closed || this.dragon !== dr) return;
      const ring = s.add.graphics();
      ring.lineStyle(2.5, 0xd2a0ff, 0.85); ring.strokeEllipse(0, 0, 80, 55);
      ring.setPosition(dr.x, dr.y - dr.h * 0.45);
      ring.setMask(this.masks[0]);
      this.root.add(ring);
      s.tweens.add({ targets: ring, scaleX: 3.2, scaleY: 2, alpha: 0, duration: 520, ease: "Cubic.out", onComplete: () => ring.destroy() });
      for (let i = 0; i < 12; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const p = s.add.image(dr.x + side * 40 * Math.random(), dr.y - dr.h * (0.3 + Math.random() * 0.5), "spark").setDisplaySize(6 + Math.random() * 6, 9 + Math.random() * 8).setTint(0xc77dff).setBlendMode(Phaser.BlendModes.ADD);
        p.setMask(this.masks[0]);
        this.root.add(p);
        s.tweens.add({ targets: p, y: p.y - 30 - Math.random() * 30, x: p.x + side * 20, alpha: 0, duration: 700, onComplete: () => p.destroy() });
      }
      await tween(s, { targets: dr, attack: 1, duration: 150, ease: "Cubic.out" });
      if (this.closed || this.dragon !== dr) return;
      await tween(s, { targets: dr, attack: 0, duration: 300, ease: "Sine.inOut" });
    } else if (this.bossBox && this.bossImg) {
      const box = this.bossBox, img = this.bossImg;
      img.setTint(L.tint);
      s.tweens.killTweensOf(box);
      const by = box.y;
      await tween(s, { targets: box, y: by - 3, scaleX: 1.025, scaleY: 1.025, duration: 260, yoyo: true, ease: "Quad.out" });
      if (img.active) img.clearTint();
      box.setPosition(x + w / 2, by).setScale(1);
    }
    if (this.closed) return;
    // attack callout banner, same words as the fight, on a solid ornate card so it reads over any arena
    const bw = Math.min(w - 48, 300), bh = 56;
    const cy = y + 14 + bh / 2;
    const banner = s.add.container(x + w / 2, cy).setAlpha(0).setScale(0.85);
    banner.add(solidBack(s, -bw / 2, -bh / 2, bw, bh, 4));
    banner.add(trophyInner(s, -bw / 2, -bh / 2, bw, bh));
    const t1 = alignInk(goldText(text(s, 0, 0, L.title, 18, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 })));
    const t2 = alignInk(text(s, 0, 0, L.sub, 11.5, { fontStyle: "700", color: "#f6ead2", stroke: "#000", strokeThickness: 2.5 }));
    for (const t of [t1, t2]) if (t.width > bw - 40) t.setScale((bw - 40) / t.width);
    const [y1, y2] = distributeRows(-bh / 2 + 11, bh / 2 - 11, [inkHeight(t1), inkHeight(t2)]);
    t1.setY(y1); t2.setY(y2);
    banner.add([t1, t2]);
    this.root.add(banner);
    s.tweens.add({ targets: banner, alpha: 1, scale: 1, duration: 180, ease: "Back.out" });
    s.tweens.add({ targets: banner, alpha: 0, delay: 1500, duration: 300, onComplete: () => banner.destroy() });
    this.attacking = false;
  }
  private attackIdx = 0;
}
