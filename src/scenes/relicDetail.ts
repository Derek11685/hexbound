import Phaser from "phaser";
import { text, goldText, View, tween } from "../ui/view";
import { alignInk } from "../ui/textAlign";
import { sfx } from "../audio/sfx";
import { save } from "../meta/save";
import { RELICS, Relic, relicOwned, RELIC_GOLD } from "../meta/relics";
import { levelById, CHAPTERS } from "../meta/progression";
import { COLORS, COLOR_ELEMENT, BossAttackKind, BossDef, LevelDef } from "../engine/types";

/**
 * trophy-hall-v16: tappable relic detail. Shows the boss animated in its arena (the rigged Shadow Dragon on its
 * Emberwood clearing, the other bosses' painted arena scenes) plus real fight data read from the level JSON.
 * All frames are drawn locally here (slim crafted antique-gold metal) so shared widgets are untouched.
 */

const ATTACK_NAME: Record<BossAttackKind, string> = {
  petrify: "Petrify", web: "Silk Webs", armor: "Armor Plates", bombs: "Rune Bombs", portals: "Twisted Gates",
  swamp: "Swamp Water", sand: "Sand Drifts", clouds: "Storm Clouds", coral: "Coral Reefs",
};
function attackDesc(kind: BossAttackKind, n: number, boss: BossDef, bombPenalty: number): string {
  const g = n + (n === 1 ? " gem" : " gems");
  switch (kind) {
    case "web": return "Webs " + g + "; a webbed gem can't move until the web is torn.";
    case "armor": return "Bolts armor plates over " + g + " (2 hits each).";
    case "swamp": return "Drowns " + g + " in swamp water, which spreads each turn.";
    case "sand": return "Buries " + g + " in sand drifts, which creep each turn.";
    case "clouds": return "Hides " + g + " under storm clouds.";
    case "coral": return "Grows coral over " + g + ".";
    case "bombs": return "Plants rune bombs on " + g + " (" + (boss.bombTimer ?? 6) + "-move fuse; each blast costs " + bombPenalty + " moves).";
    case "portals": return "Swaps the portal exits and plants rune bombs on " + Math.max(1, n - 1) + (Math.max(1, n - 1) === 1 ? " gem" : " gems") + " (" + (boss.bombTimer ?? 6) + "-move fuse).";
    default: return "Turns " + g + " to stone.";
  }
}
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

// ---------------------------------------------------------------- slim crafted frames
const GOLD_HI = "#f6dfa0", GOLD_MID = "#c9973f", GOLD_LO = "#6e4716";

function metalStroke(c: CanvasRenderingContext2D, path: () => void, w: number) {
  const g = c.createLinearGradient(0, 0, 0, 400);
  g.addColorStop(0, GOLD_HI); g.addColorStop(0.45, GOLD_MID); g.addColorStop(1, GOLD_LO);
  c.lineJoin = "round";
  c.lineWidth = w + 1.6; c.strokeStyle = "rgba(8,4,12,0.95)"; c.beginPath(); path(); c.stroke();
  c.lineWidth = w; c.strokeStyle = g; c.beginPath(); path(); c.stroke();
  c.lineWidth = Math.max(0.5, w * 0.32); c.strokeStyle = "rgba(255,246,210,0.55)"; c.beginPath(); path(); c.stroke();
}

function stud(c: CanvasRenderingContext2D, x: number, y: number, r: number, gem = "#8f4fd6") {
  c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath();
  c.fillStyle = "#1a0d22"; c.fill();
  c.lineWidth = 1; c.strokeStyle = GOLD_MID; c.stroke();
  c.beginPath(); c.moveTo(x, y - r * 0.55); c.lineTo(x + r * 0.55, y); c.lineTo(x, y + r * 0.55); c.lineTo(x - r * 0.55, y); c.closePath();
  c.fillStyle = gem; c.fill();
  c.fillStyle = "rgba(255,255,255,0.45)"; c.beginPath(); c.arc(x - r * 0.15, y - r * 0.18, r * 0.16, 0, Math.PI * 2); c.fill();
}

/** Slim antique-gold frame: 2px bevelled metal band, dark outline, small gem studs at the corners. */
export function slimFrame(scene: Phaser.Scene, x: number, y: number, w: number, h: number, o: { fill?: [string, string]; alpha?: number; radius?: number; studs?: boolean; band?: number; gem?: string } = {}) {
  const R = 3, pad = 6, rad = o.radius ?? 9, band = o.band ?? 2.2;
  const key = ["slim", Math.round(w), Math.round(h), (o.fill ?? []).join(""), o.alpha ?? 1, rad, o.studs === false ? 0 : 1, band, o.gem ?? ""].join("_");
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, Math.ceil((w + pad * 2) * R), Math.ceil((h + pad * 2) * R))!;
    const c = tex.getContext();
    c.scale(R, R); c.translate(pad, pad);
    if (o.fill) {
      const fg = c.createLinearGradient(0, 0, 0, h);
      fg.addColorStop(0, o.fill[0]); fg.addColorStop(1, o.fill[1]);
      c.globalAlpha = o.alpha ?? 1;
      c.beginPath(); c.roundRect(0, 0, w, h, rad); c.fillStyle = fg; c.fill();
      c.globalAlpha = 1;
      // inner shading so the panel reads as a recessed, crafted plate rather than a flat box
      c.save(); c.beginPath(); c.roundRect(0, 0, w, h, rad); c.clip();
      const ig = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.7);
      ig.addColorStop(0, "rgba(0,0,0,0)"); ig.addColorStop(1, "rgba(0,0,0,0.38)");
      c.fillStyle = ig; c.fillRect(0, 0, w, h);
      c.restore();
    }
    metalStroke(c, () => c.roundRect(0, 0, w, h, rad), band);
    // fine inner hairline, inset from the band
    c.lineWidth = 0.6; c.strokeStyle = "rgba(246,223,160,0.28)";
    c.beginPath(); c.roundRect(band + 1.6, band + 1.6, w - 2 * (band + 1.6), h - 2 * (band + 1.6), Math.max(2, rad - 3)); c.stroke();
    if (o.studs !== false) for (const [sx, sy] of [[0, 0], [w, 0], [0, h], [w, h]]) stud(c, sx, sy, 4.2, o.gem);
    tex.refresh();
  }
  return scene.add.image(x - pad, y - pad, key).setOrigin(0).setDisplaySize(w + pad * 2, h + pad * 2);
}

/** Slim crafted button: dark enamel plate inside a thin gold band. */
function slimButton(scene: Phaser.Scene, x: number, y: number, w: number, h: number, label: string, onTap: () => void, o: { size?: number; kind?: "gold" | "purple" } = {}) {
  const c = scene.add.container(x, y);
  const fill: [string, string] = o.kind === "purple" ? ["#3a1d55", "#1b0d2c"] : ["#5a3a14", "#2a1806"];
  const plate = slimFrame(scene, -w / 2, -h / 2, w, h, { fill, radius: h / 2, studs: false, band: 1.8 });
  const t = alignInk(goldText(text(scene, 0, 0, label, o.size ?? 13, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 })));
  if (t.width > w - 18) t.setScale((w - 18) / t.width);
  c.add([plate, t]);
  const hit = scene.add.zone(0, 0, w + 6, Math.max(h + 8, 40)).setInteractive({ useHandCursor: true });
  c.add(hit);
  hit.on("pointerdown", () => c.setScale(0.96));
  hit.on("pointerout", () => c.setScale(1));
  hit.on("pointerup", () => { c.setScale(1); onTap(); });
  (c as any).label = t;
  return c;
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
  closed = false;

  constructor(scene: Phaser.Scene, v: View, relicIndex: number, chapter: number, onClose: () => void) {
    this.scene = scene; this.v = v; this.index = relicIndex; this.chapter = chapter; this.onClose = onClose;
    this.root = scene.add.container(0, 0).setDepth(100);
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

    // ---- header
    const top = this.v.top + 6;
    const HH = 40;
    this.root.add(slimFrame(s, 50, top, W - 62, HH, { fill: ["#241333", "#120a1e"], radius: 10 }));
    const back = s.add.container(27, top + HH / 2);
    back.add(slimFrame(s, -17, -17, 34, 34, { fill: ["#2a1838", "#120a1e"], radius: 17, studs: false, band: 1.8 }));
    const arrow = s.add.graphics();
    arrow.lineStyle(3.2, 0xf0c86a, 1); arrow.beginPath(); arrow.moveTo(4, -8); arrow.lineTo(-4, 0); arrow.lineTo(4, 8); arrow.strokePath();
    arrow.lineStyle(1, 0xfff1c0, 0.8); arrow.beginPath(); arrow.moveTo(4, -8); arrow.lineTo(-4, 0); arrow.lineTo(4, 8); arrow.strokePath();
    back.add(arrow);
    const backHit = s.add.zone(0, 0, 44, 44).setInteractive({ useHandCursor: true });
    back.add(backHit);
    backHit.on("pointerup", () => this.close());
    this.root.add(back);
    const ht = alignInk(goldText(text(s, 50 + (W - 62) / 2, top + HH / 2 - 7, "Boss Relic", 16, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 })));
    const hs = alignInk(text(s, 50 + (W - 62) / 2, top + HH / 2 + 9, (this.index + 1) + " of " + RELICS.length + "  ·  " + d.chapterName, 10.5, { color: "#e7d3a3" }));
    this.root.add([ht, hs]);

    // ---- bottom navigation
    const navH = 38;
    const navY = H - this.v.bottom - 8 - navH / 2;
    const prev = slimButton(s, 44, navY, 64, navH - 4, "‹ PREV", () => this.show(this.index - 1), { size: 12 });
    const next = slimButton(s, W - 44, navY, 64, navH - 4, "NEXT ›", () => this.show(this.index + 1), { size: 12 });
    const hall = slimButton(s, W / 2, navY, 128, navH - 4, "BACK TO HALL", () => this.close(), { size: 12, kind: "purple" });
    this.root.add([prev, next, hall]);

    // ---- info panel (measured from the bottom up)
    const panelX = 12, panelW = W - 24;
    const panelBottom = navY - navH / 2 - 8;
    const info = this.buildInfo(d, panelX, panelW, panelBottom, compact);
    const panelTop = info.top;

    // ---- arena stage between header and panel
    const stTop = top + HH + 9;
    const stBottom = panelTop - 9;
    this.stageRect = { x: 12, y: stTop, w: W - 24, h: Math.max(120, stBottom - stTop) };
    this.buildStage(d);
  }

  private buildInfo(d: BossDossier, px: number, pw: number, bottom: number, compact: boolean) {
    const s = this.scene;
    const { boss, def, relic } = d;
    const padX = 12;
    const innerW = pw - padX * 2;
    const fs = compact ? 10.5 : 11.5;
    const lh = compact ? 13.5 : 15;
    type Row = { objs: Phaser.GameObjects.GameObject[]; h: number; place: (y: number) => void };
    const rows: Row[] = [];
    const mk = (str: string, size: number, o: any = {}) => {
      const t = alignInk(text(s, px + pw / 2, 0, str, size, { align: "center", wordWrap: { width: innerW }, ...o }));
      return t;
    };
    const textRow = (t: Phaser.GameObjects.Text, gapAfter = 2, extra = 0) => {
      const h = t.height * t.scaleY + extra;
      rows.push({ objs: [t], h, place: (y) => t.setY(y + h / 2) });
      if (gapAfter) rows.push({ objs: [], h: gapAfter, place: () => {} });
      return t;
    };

    // title row: relic icon + boss name + status
    const iconS = compact ? 30 : 36;
    const name = goldText(mk(boss.name.replace(/^The /, ""), compact ? 17 : 19, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 }));
    const sub = mk("Chapter " + d.chapter + " · " + d.chapterName + " · Level " + def.id, fs, { color: "#e7d3a3" });
    const statusStr = d.owned ? "DEFEATED · RELIC EARNED" : "NOT YET EARNED · LOCKED RELIC";
    const status = mk(statusStr, fs - 0.5, { fontStyle: "900", color: d.owned ? "#9dffb0" : "#cbb7e8", stroke: "#000", strokeThickness: 2.5 });
    const icon = s.add.image(0, 0, relic.icon).setDisplaySize(iconS, iconS);
    if (!d.owned) icon.setTint(0x3a2a55).setAlpha(0.9);
    const titleH = compact ? 50 : 58;
    rows.push({ objs: [icon, name, sub, status], h: titleH, place: (y) => {
      icon.setPosition(px + padX + iconS / 2, y + titleH / 2);
      const cx = px + padX + iconS + (pw - padX * 2 - iconS) / 2;
      const maxW = pw - padX * 2 - iconS - 8;
      for (const t of [name, sub, status]) { t.setX(cx); if (t.width > maxW) t.setScale(maxW / t.width); }
      name.setY(y + titleH * 0.2); sub.setY(y + titleH * 0.52); status.setY(y + titleH * 0.82);
    } });
    rows.push({ objs: [], h: 4, place: () => {} });

    // stat tiles: 4 slim crafted cells
    const weak = boss.weak ?? 0;
    const phases = boss.phases ?? [];
    const every = phases.length ? [...new Set(phases.map((p) => p.attackEvery ?? boss.attackEvery))] : [boss.attackEvery];
    const stats: [string, string, string?][] = [
      ["HEALTH", boss.hp.toLocaleString() + " HP"],
      ["WEAKNESS", COLORS[weak][0].toUpperCase() + COLORS[weak].slice(1) + " · " + COLOR_ELEMENT[weak], "gem" + weak],
      ["MOVES", def.moves + " moves"],
      ["ATTACKS", "Every " + every.join(", then ") + " moves"],
    ];
    const gap = 6, cellW = (innerW - gap) / 2, cellH = compact ? 30 : 34;
    const cells: Phaser.GameObjects.GameObject[] = [];
    const placers: ((y: number) => void)[] = [];
    stats.forEach(([k, val, gem], i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const fr = slimFrame(s, 0, 0, cellW, cellH, { fill: ["#2c1a3e", "#170d24"], radius: 6, studs: false, band: 1.3 });
      const kt = alignInk(text(s, 0, 0, k, compact ? 8.5 : 9.5, { fontStyle: "900", color: "#c9a85e" }));
      const vt = alignInk(text(s, 0, 0, val, compact ? 11.5 : 12.5, { fontStyle: "900", color: "#fff1cc", stroke: "#000", strokeThickness: 2.5 }));
      const gi = gem ? s.add.image(0, 0, gem).setDisplaySize(compact ? 14 : 16, compact ? 14 : 16) : undefined;
      cells.push(fr, kt, vt); if (gi) cells.push(gi);
      placers.push((y) => {
        const x = px + padX + col * (cellW + gap), cy = y + row * (cellH + 5);
        fr.setPosition(x - 6, cy - 6);
        kt.setPosition(x + cellW / 2, cy + cellH * 0.3);
        const gw = gi ? gi.displayWidth + 4 : 0;
        if (vt.width + gw > cellW - 12) vt.setScale((cellW - 12 - gw) / vt.width);
        vt.setPosition(x + cellW / 2 + gw / 2, cy + cellH * 0.68);
        gi?.setPosition(vt.x - (vt.width * vt.scaleX) / 2 - gw / 2 - 1, vt.y);
      });
    });
    const statsH = cellH * 2 + 5;
    rows.push({ objs: cells, h: statsH, place: (y) => placers.forEach((p) => p(y)) });
    rows.push({ objs: [], h: compact ? 5 : 7, place: () => {} });

    // special moves / phases
    const head = (label: string) => {
      const t = alignInk(goldText(text(s, px + pw / 2, 0, label, compact ? 11 : 12, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 })));
      const l = s.add.graphics();
      rows.push({ objs: [t, l], h: compact ? 14 : 16, place: (y) => {
        t.setY(y + (compact ? 7 : 8));
        const half = (t.width * t.scaleX) / 2 + 8;
        l.clear(); l.lineStyle(1, 0xc9973f, 0.7);
        l.lineBetween(px + padX + 6, t.y, px + pw / 2 - half, t.y);
        l.lineBetween(px + pw / 2 + half, t.y, px + pw - padX - 6, t.y);
      } });
    };
    head(phases.length ? "PHASES & SPECIAL MOVES" : "SPECIAL MOVES");
    const line = (str: string, o: any = {}) => textRow(mk(str, fs, { color: "#f3e6cf", ...o }), 1.5);
    const atkName = (k: BossAttackKind) => ATTACK_NAME[k] ?? k;
    if (!phases.length) {
      const k = boss.attack ?? "petrify";
      line(atkName(k) + ": " + attackDesc(k, boss.attackCount, boss, def.bombPenalty ?? 5));
      line("Attacks every " + boss.attackEvery + " moves.", { color: "#d9c8f0" });
    } else {
      phases.forEach((p, i) => {
        const kinds = p.attacks ?? [boss.attack ?? "petrify"];
        const n = p.attackCount ?? boss.attackCount;
        const when = i === 0 ? "From the start" : "Below " + Math.round(p.at * 100) + "% HP";
        const t = mk("", fs, { color: "#f3e6cf" });
        const headStr = p.name + " (" + when + "): ";
        const body = kinds.map((k) => (k === "portals" && kinds.includes("bombs")) ? "Swaps the portal exits." : attackDesc(k, n, boss, def.bombPenalty ?? 5)).join(" ") + " Every " + (p.attackEvery ?? boss.attackEvery) + " moves" + (p.openTurns ? ", plates stay open " + p.openTurns + (p.openTurns === 1 ? " turn" : " turns") : "") + ".";
        t.setText(headStr + body);
        // emphasise phase name via colour of whole line is not possible per-part cheaply; keep readable
        textRow(t, 1.5);
      });
    }
    if (boss.armored) line("Armored: takes only " + Math.round(boss.armored * 100) + "% damage until a special blast or hero spell opens its plates.", { color: "#ffd9a0" });
    if (def.portals?.length) line("Arena hazard: " + def.portals.length + " portal pairs.", { color: "#d9c8f0" });
    if (def.currents?.length) line("Arena hazard: " + def.currents.length + " tidal current" + (def.currents.length === 1 ? "" : "s") + ".", { color: "#d9c8f0" });
    if (def.gemKind) line("Arena hazard: " + (def.gemKind.kind === "golden" ? "golden gems" : "mimic gems that change colour") + " on the board.", { color: "#d9c8f0" });

    rows.push({ objs: [], h: compact ? 3 : 5, place: () => {} });
    head("RELIC");
    const stars = save.stars[def.id] ?? 0;
    const best = save.best[def.id] ?? 0;
    const claimed = (save.relicsClaimed ?? []).includes(relic.id);
    // keep each phrase whole so a wrap never strands a single word on its own line
    const nb = (str: string) => str.replace(/ /g, "\u00A0");
    line(nb(relic.name) + " · " + nb((d.owned ? "Active: " : "Grants: ") + relic.bonus), { fontStyle: "900", color: d.owned ? "#9dffb0" : "#e7d3a3" });
    let reward: string;
    if (d.owned) {
      reward = nb(stars + "★ on this boss") + (best ? " · " + nb("best score " + best.toLocaleString()) : "") + " · " + nb(RELIC_GOLD + " gold " + (claimed ? "collected" : "waiting in the hall"));
    } else reward = nb("First defeat drops it with " + RELIC_GOLD + " gold") + " · " + nb("defeat it at Level " + def.id);
    line(reward, { color: "#d9c8f0" });

    const contentH = rows.reduce((a, r) => a + r.h, 0);
    const vpad = compact ? 8 : 10;
    const panelH = contentH + vpad * 2;
    const top = bottom - panelH;
    this.root.add(slimFrame(s, px, top, pw, panelH, { fill: ["#22132f", "#110a1b"], radius: 10 }));
    let y = top + vpad;
    for (const r of rows) { for (const o of r.objs) this.root.add(o as any); r.place(y); y += r.h; }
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
    const inset = 2.5;
    const mg = s.make.graphics({}, false);
    mg.fillStyle(0xffffff);
    mg.fillRoundedRect(x + inset, y + inset, w - inset * 2, h - inset * 2, 7);
    const mask = mg.createGeometryMask();
    this.maskGfx.push(mg); this.masks.push(mask);

    if (dragon) this.buildDragonStage(stage, mask);
    else this.buildPaintedStage(stage, mask, d, art);

    // slim crafted frame on top
    this.root.add(slimFrame(s, x, y, w, h, { radius: 9, band: 2.4 }));

    // attack button + hint, sitting inside the bottom of the stage on a slim plate
    const btn = slimButton(s, W / 2 + 62, y + h - 20, 118, 28, "SEE ATTACK", () => this.playAttack(d), { size: 11.5 });
    const hintPlate = slimFrame(s, x + 10, y + h - 33, 128, 26, { fill: ["#1c1028", "#0d0714"], alpha: 0.82, radius: 13, studs: false, band: 1.2 });
    const hint = alignInk(text(s, x + 10 + 64, y + h - 20, "Tap the boss to attack", 10, { fontStyle: "900", color: "#f3e6cf", stroke: "#000", strokeThickness: 2 }));
    if (hint.width > 116) hint.setScale(116 / hint.width);
    this.root.add([hintPlate, hint, btn]);

    // tap the boss / stage
    const zone = s.add.zone(x + w / 2, y + h / 2 - 12, w - 8, h - 40).setInteractive({ useHandCursor: true });
    zone.on("pointerup", () => this.playAttack(d));
    this.root.add(zone);

    // locked marker
    if (!d.owned) {
      const tag = slimFrame(s, x + 10, y + 10, 118, 22, { fill: ["#2a1838", "#120a1e"], alpha: 0.88, radius: 11, studs: false, band: 1.2 });
      const tt = alignInk(text(s, x + 10 + 59, y + 21, "NOT YET EARNED", 9.5, { fontStyle: "900", color: "#d9c8f0", stroke: "#000", strokeThickness: 2 }));
      this.root.add([tag, tt]);
    }
  }

  private buildDragonStage(stage: Phaser.GameObjects.Container, mask: Phaser.Display.Masks.GeometryMask) {
    const s = this.scene;
    const { x, y, w, h } = this.stageRect;
    const bgTex = s.textures.get("arena_boss_ch1").getSourceImage() as HTMLImageElement;
    const perchFrac = 718 / 1024, faceX = 0.503;
    const dTex = s.textures.get("boss_shadow_dragon").getSourceImage() as HTMLImageElement;
    const footFrac = 525 / dTex.height;
    // dragon sized to the stage, feet on the painted perch
    const dScale = Math.min((h * 0.74) / dTex.height, (w * 0.86) / dTex.width);
    const feetY = y + h * 0.84;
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
    // The boss paintings are full arena scenes. Fill the framed stage with the painting (cover), so the boss
    // sits inside its own painted arena with no pasted rectangle edges.
    const box = s.add.container(x + w / 2, y + h / 2);
    const img = s.add.image(0, 0, art);
    const sc = Math.max(w / img.width, h / img.height) * 1.01;
    img.setScale(sc);
    // bias the crop upward a touch when the stage is taller than the painting so the boss's head stays in frame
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
      await tween(s, { targets: box, y: by - 10, scaleX: 1.025, scaleY: 1.025, duration: 260, yoyo: true, ease: "Quad.out" });
      if (img.active) img.clearTint();
      box.setPosition(x + w / 2, by).setScale(1);
    }
    if (this.closed) return;
    // attack callout banner, same words as the fight
    const bw = Math.min(w - 36, 300), bh = 50;
    const cy = y + (d.owned ? 12 : 38) + bh / 2;
    const banner = s.add.container(x + w / 2, cy).setAlpha(0).setScale(0.85);
    banner.add(slimFrame(s, -bw / 2, -bh / 2, bw, bh, { fill: ["#2a1538", "#120a1e"], alpha: 0.94, radius: 10, band: 1.8 }));
    const t1 = alignInk(goldText(text(s, 0, -10, L.title, 18, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 })));
    const t2 = alignInk(text(s, 0, 11, L.sub, 11.5, { color: "#f3e6cf", stroke: "#000", strokeThickness: 2.5 }));
    for (const t of [t1, t2]) if (t.width > bw - 24) t.setScale((bw - 24) / t.width);
    banner.add([t1, t2]);
    this.root.add(banner);
    s.tweens.add({ targets: banner, alpha: 1, scale: 1, duration: 180, ease: "Back.out" });
    s.tweens.add({ targets: banner, alpha: 0, delay: 1500, duration: 300, onComplete: () => banner.destroy() });
    this.attacking = false;
  }
  private attackIdx = 0;
}
