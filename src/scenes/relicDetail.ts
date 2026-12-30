import Phaser from "phaser";
import { text, goldText, View, tween } from "../ui/view";
import { alignInk, inkHeight, distributeRows } from "../ui/textAlign";
import { button, iconButton, drawBack, panel, innerCard } from "../ui/widgets";
import { sfx } from "../audio/sfx";
import { save } from "../meta/save";
import { RELICS, Relic, relicOwned, RELIC_GOLD } from "../meta/relics";
import { LEVELS_PER_CHAPTER } from "../meta/levels";
import { levelById, CHAPTERS } from "../meta/progression";
import { COLORS, COLOR_ELEMENT, BossAttackKind, BossDef, LevelDef } from "../engine/types";
import { MonsterRig } from "../ui/monsterRig";
import { CHAPTER_STYLE } from "../meta/progression";

/**
 * trophy-hall-v16: tappable relic detail. Shows the boss animated in its arena (the rigged Shadow Dragon on its
 * Emberwood clearing, the other bosses' painted arena scenes) plus real fight data read from the level JSON.
 * Frames use the shared slim painted frame (panel) and ornate inner card (innerCard) helpers from widgets.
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
  const chapter = Math.ceil(relic.boss / LEVELS_PER_CHAPTER);
  return { relic, def, boss: def.boss, chapter, chapterName: CHAPTERS[chapter - 1]?.name ?? "", owned: relicOwned(relic) };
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
  private rig?: MonsterRig;
  private attacking = false;
  private stageRect = { x: 0, y: 0, w: 0, h: 0 };
  private masks: Phaser.Display.Masks.GeometryMask[] = [];
  private maskGfx: Phaser.GameObjects.Graphics[] = [];
  private scrollOff: (() => void)[] = [];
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
    this.rig?.update(delta);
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
    this.rig?.destroy();
    this.rig = undefined;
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
    this.root.add(panel(s, hx, top, hw, HH, "panel"));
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
    const padX = compact ? 22 : 24;
    const innerW = pw - padX * 2;
    const bodySize = compact ? 15 : 16;
    type Row = { objs: Phaser.GameObjects.GameObject[]; h: number; head?: boolean; place: (y: number) => void };
    const rows: Row[] = [];
    const cx0 = px + pw / 2;
    const spacer = (h: number) => rows.push({ objs: [], h, place: () => {} });

    const name = alignInk(goldText(text(s, cx0, 0, boss.name.replace(/^The /, ""), compact ? 24 : 26, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 })));
    if (name.width > innerW) name.setScale(innerW / name.width);
    const sub = alignInk(text(s, cx0, 0, "Chapter " + d.chapter + " · " + d.chapterName + " · Level " + def.id, compact ? 14 : 15, { fontStyle: "700", color: "#ffe7b0", stroke: "#000", strokeThickness: 3 }));
    const status = alignInk(text(s, cx0, 0, d.owned ? "Defeated · Relic earned" : "Not yet earned · Locked relic", compact ? 14 : 15, { fontStyle: "900", color: d.owned ? "#9dffb0" : "#f0e4ff", stroke: "#000", strokeThickness: 3 }));
    spacer(4);
    rows.push({ objs: [name], h: 30, place: (y) => name.setY(y + 15) });
    spacer(4);
    rows.push({ objs: [sub], h: 20, place: (y) => sub.setY(y + 10) });
    spacer(2);
    rows.push({ objs: [status], h: 20, place: (y) => status.setY(y + 10) });
    spacer(10);

    const weak = boss.weak ?? 0;
    const phases = boss.phases ?? [];
    const every = phases.length ? [...new Set(phases.map((p) => p.attackEvery ?? boss.attackEvery))] : [boss.attackEvery];
    const stats: [string, string, string?][] = [
      ["Health", boss.hp.toLocaleString() + " HP"],
      ["Weakness", COLORS[weak][0].toUpperCase() + COLORS[weak].slice(1) + " · " + COLOR_ELEMENT[weak], "gem" + weak],
      ["Moves", def.moves + " moves"],
      ["Attacks", "Every " + every.join(", then ") + " moves"],
    ];
    const gap = 8, cellW = (innerW - gap) / 2, cellH = compact ? 48 : 52;
    const rowGap = 8;
    const cells: Phaser.GameObjects.GameObject[] = [];
    const placers: ((y: number) => void)[] = [];
    stats.forEach(([k, val, gem], i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const fr = innerCard(s, 0, 0, cellW, cellH);
      const kt = alignInk(text(s, 0, 0, k, compact ? 12 : 13, { fontStyle: "900", color: "#ffd98a", stroke: "#000", strokeThickness: 2 }));
      const vt = alignInk(text(s, 0, 0, val, compact ? 14 : 15, { fontStyle: "900", color: "#fff8e8", stroke: "#000", strokeThickness: 3 }));
      const gi = gem ? s.add.image(0, 0, gem).setDisplaySize(18, 18) : undefined;
      cells.push(fr, kt, vt); if (gi) cells.push(gi);
      placers.push((y) => {
        const x = px + padX + col * (cellW + gap), cy = y + row * (cellH + rowGap);
        fr.setPosition(x + cellW / 2, cy + cellH / 2);
        kt.setPosition(x + cellW / 2, cy + 15);
        const gw = gi ? gi.displayWidth + 4 : 0;
        vt.setScale(1);
        if (vt.width + gw > cellW - 16) vt.setScale((cellW - 16 - gw) / vt.width);
        vt.setPosition(x + cellW / 2 + gw / 2, cy + cellH - 16);
        gi?.setPosition(vt.x - (vt.width * vt.scaleX) / 2 - gw / 2 - 1, cy + cellH - 16);
      });
    });
    rows.push({ objs: cells, h: cellH * 2 + rowGap, place: (y) => placers.forEach((p) => p(y)) });
    spacer(12);

    const head = (label: string) => {
      const t = alignInk(goldText(text(s, cx0, 0, label, compact ? 15 : 16, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 })));
      rows.push({ objs: [t], h: 22, head: true, place: (y) => t.setY(y + 11) });
      spacer(8);
    };
    head(phases.length ? "Phases & special moves" : "Special moves");

    const card = (title: string | undefined, when: string | undefined, body: string, fill: number) => {
      const titleT = title ? alignInk(goldText(text(s, 0, 0, title, compact ? 15 : 16, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 }))) : undefined;
      const whenT = when ? alignInk(text(s, 0, 0, when, compact ? 13 : 14, { fontStyle: "700", color: "#e4d4ff", stroke: "#000", strokeThickness: 2 })) : undefined;
      const bodyT = alignInk(text(s, 0, 0, body, bodySize, { fontStyle: "700", color: "#fff6e4", stroke: "#000", strokeThickness: 2.5, align: "left", wordWrap: { width: innerW - 28 } }));
      const titleH = titleT ? 22 : 0;
      const bodyH = Math.max(20, bodyT.height);
      const h = 12 + titleH + bodyH + 12;
      const bg = s.add.graphics();
      const objs: Phaser.GameObjects.GameObject[] = [bg];
      if (titleT) objs.push(titleT);
      if (whenT) objs.push(whenT);
      objs.push(bodyT);
      rows.push({ objs, h, place: (y) => {
        bg.clear();
        bg.fillStyle(fill, 0.92);
        bg.fillRoundedRect(px + padX, y, innerW, h, 10);
        bg.lineStyle(1.5, 0xc9973f, 0.9);
        bg.strokeRoundedRect(px + padX, y, innerW, h, 10);
        let ty = y + 12;
        if (titleT) {
          titleT.setOrigin(0, 0.5).setPosition(px + padX + 14, ty + 10);
          if (whenT) whenT.setOrigin(1, 0.5).setPosition(px + padX + innerW - 14, ty + 10);
          ty += titleH;
        }
        bodyT.setOrigin(0, 0).setPosition(px + padX + 14, ty);
      } });
      spacer(8);
    };

    for (const ln of specialMoveLines(d)) {
      card(ln.name, ln.when, ln.body, ln.tone === "shared" ? 0x1a1230 : 0x160e28);
    }

    spacer(4);
    head("Relic");
    const stars = save.stars[def.id] ?? 0;
    const best = save.best[def.id] ?? 0;
    const claimed = (save.relicsClaimed ?? []).includes(relic.id);
    const iconS = 36;
    const icon = s.add.image(0, 0, relic.icon).setDisplaySize(iconS, iconS);
    if (!d.owned) icon.setTint(0x4a3a66).setAlpha(0.95);
    const rn = alignInk(goldText(text(s, 0, 0, relic.name, compact ? 17 : 18, { fontStyle: "900", stroke: "#1a0b04", strokeThickness: 3 })));
    const bonus = alignInk(text(s, 0, 0, (d.owned ? "Active: " : "Grants: ") + relic.bonus, bodySize, { fontStyle: "900", color: d.owned ? "#9dffb0" : "#ffe7b0", stroke: "#000", strokeThickness: 2.5, wordWrap: { width: innerW - 28 } }));
    let reward: string;
    if (d.owned) reward = stars + " stars on this boss" + (best ? " · best score " + best.toLocaleString() : "") + " · " + RELIC_GOLD + " gold " + (claimed ? "collected" : "waiting in the hall");
    else reward = "First defeat drops it with " + RELIC_GOLD + " gold · defeat it at Level " + def.id;
    const rewardT = alignInk(text(s, 0, 0, reward, compact ? 14 : 15, { fontStyle: "700", color: "#f3e8ff", stroke: "#000", strokeThickness: 2.5, wordWrap: { width: innerW - 28 } }));
    const relicH = 14 + Math.max(iconS, 24) + 8 + bonus.height + 6 + rewardT.height + 14;
    const relicBg = s.add.graphics();
    rows.push({ objs: [relicBg, icon, rn, bonus, rewardT], h: relicH, place: (y) => {
      relicBg.clear();
      relicBg.fillStyle(0x24160a, 0.94);
      relicBg.fillRoundedRect(px + padX, y, innerW, relicH, 10);
      relicBg.lineStyle(2, 0xe0b45a, 0.95);
      relicBg.strokeRoundedRect(px + padX, y, innerW, relicH, 10);
      icon.setPosition(px + padX + 14 + iconS / 2, y + 14 + iconS / 2);
      rn.setOrigin(0, 0.5).setPosition(px + padX + 14 + iconS + 10, y + 14 + iconS / 2);
      if (rn.width > innerW - iconS - 40) rn.setScale((innerW - iconS - 40) / rn.width);
      bonus.setOrigin(0, 0).setPosition(px + padX + 14, y + 14 + iconS + 8);
      rewardT.setOrigin(0, 0).setPosition(px + padX + 14, bonus.y + bonus.height + 6);
    } });
    spacer(4);

    const contentH = rows.reduce((a, r) => a + r.h, 0);
    const vpadTop = compact ? 16 : 18;
    const vpadBot = compact ? 18 : 18;
    let panelH = contentH + vpadTop + vpadBot;
    const scroll = panelH > maxPanelH;
    if (scroll) panelH = Math.max(180, maxPanelH);
    const top = bottom - panelH;
    this.root.add(solidBack(s, px, top, pw, panelH, 8));
    this.root.add(panel(s, px, top, pw, panelH, "panel"));

    const content = s.add.container(0, 0);
    this.root.add(content);
    const blocks: { top: number; bot: number }[] = [];
    let y = top + vpadTop;
    let headTop: number | undefined;
    for (const r of rows) {
      for (const o of r.objs) content.add(o as any);
      r.place(y);
      if (r.head) headTop = y;
      else if (r.objs.length) {
        // A section heading belongs to the card under it, so a page never leaves the heading alone.
        blocks.push({ top: headTop ?? y, bot: y + r.h });
        headTop = undefined;
      }
      y += r.h;
    }
    const contentEnd = y;

    if (scroll) {
      const mg = s.make.graphics({}, false);
      mg.fillStyle(0xffffff);
      const maskTop = top + 22;
      const maskBot = top + 22 + (panelH - 58);
      mg.fillRect(px + 16, maskTop, pw - 32, Math.max(40, maskBot - maskTop));
      const mask = mg.createGeometryMask();
      content.setMask(mask);
      this.masks.push(mask);
      this.maskGfx.push(mg);
      const baseBot = maskBot;
      const minY = Math.min(0, baseBot - 8 - contentEnd);
      // Each page starts on a card top. The mask bottom is then raised to the gap above
      // the first card that does not fully fit, so no page slices a card.
      const pages = [0];
      for (let guard = 0; guard < 16; guard++) {
        const off = pages[pages.length - 1];
        if (contentEnd + off <= baseBot + 2) break;
        const next = blocks.find((b) => b.bot + off > baseBot + 1 && b.bot + off > maskTop + 8);
        if (!next) break;
        let nextOff = maskTop + 4 - next.top;
        if (nextOff >= off - 2) break;
        if (nextOff < minY) nextOff = minY;
        pages.push(nextOff);
        if (nextOff <= minY + 1) break;
      }
      // Last page: prefer a card-top start that still shows the end.
      const aligned = blocks.map((b) => maskTop + 4 - b.top).filter((off) => off < -1 && contentEnd + off <= baseBot + 2 && contentEnd + off > maskTop + 20);
      let scrollMin = minY;
      if (aligned.length) {
        const best = Math.max(...aligned); // least scroll that starts on a card and still shows the end
        const last = pages[pages.length - 1];
        if (Math.abs(last - best) > 2) {
          if (last <= minY + 2) pages[pages.length - 1] = best;
          else pages.push(best);
        }
        scrollMin = Math.min(minY, best);
      } else if (pages[pages.length - 1] > minY + 2 && contentEnd + pages[pages.length - 1] > baseBot + 2) {
        pages.push(minY);
      }
      scrollMin = Math.min(scrollMin, ...pages);
      const botFor = (off: number) => {
        let bot = baseBot;
        const cut = blocks.find((b) => b.top + off < bot - 2 && b.bot + off > bot + 2);
        if (cut && cut.top + off - 4 > maskTop + 60) bot = cut.top + off - 4;
        return bot;
      };
      const applyMask = (off: number) => {
        const bot = botFor(off);
        mg.clear();
        mg.fillStyle(0xffffff);
        mg.fillRect(px + 16, maskTop, pw - 32, Math.max(40, bot - maskTop));
        if (hint) hint.setVisible(off > pages[pages.length - 1] + 2 && (top + panelH - 28) - bot > 12);
      };
      let startY = 0, base = 0;
      let hint: Phaser.GameObjects.Text | undefined;
      const zone = s.add.zone(px + pw / 2, top + panelH / 2, pw - 16, panelH - 16).setInteractive();
      this.root.add(zone);
      const down = (p: Phaser.Input.Pointer) => { startY = p.y; base = content.y; };
      const move = (p: Phaser.Input.Pointer) => {
        if (!p.isDown) return;
        content.y = Phaser.Math.Clamp(base + (p.y - startY), scrollMin, 0);
      };
      const up = () => {
        let best = pages[0];
        for (const pg of pages) if (Math.abs(pg - content.y) < Math.abs(best - content.y)) best = pg;
        if (Math.abs(best - content.y) > 0.5) s.tweens.add({ targets: content, y: best, duration: 160, ease: "Cubic.out", onComplete: () => applyMask(best) });
        else applyMask(best);
      };
      zone.on("pointerdown", down);
      s.input.on("pointermove", move);
      s.input.on("pointerup", up);
      this.scrollOff.push(() => { s.input.off("pointermove", move); s.input.off("pointerup", up); zone.destroy(); });
      applyMask(0);
      if (pages.length > 1) {
        hint = alignInk(text(s, px + pw / 2, top + panelH - 36, "Swipe up for more", 13, { fontStyle: "700", color: "#ffe7b0", stroke: "#000", strokeThickness: 2 }));
        this.root.add(hint);
        applyMask(0);
      }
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
    this.root.add(panel(s, x, y, w, h, "panel"));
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
    const bgKey = d.def.boss?.bg ?? (art === "boss_wyrm" ? "frost_bg" : "level_bg");
    const bg = s.add.image(x + w / 2, y + h / 2, s.textures.exists(bgKey) ? bgKey : art);
    const cover = Math.max(w / bg.width, h / bg.height) * 1.02;
    bg.setScale(cover);
    bg.setMask(mask);
    stage.add(bg);

    const box = s.add.container(0, 0);
    const groundY = y + h - 68; // feet and low legs stay above the SEE ATTACK button
    const topY = y + 14;
    const accent = (CHAPTER_STYLE[d.chapter] ?? CHAPTER_STYLE[1]).accent;
    this.rig = new MonsterRig({
      scene: s,
      parent: box,
      id: art,
      texKey: art,
      x: x + w / 2,
      groundY,
      topY,
      maxW: w * (art === "boss_widow" ? 0.86 : 0.92),
      accent,
      isBoss: true,
    });
    box.setMask(mask);
    stage.add(box);
    this.bossBox = box;
    this.bossImg = this.rig.coreImg;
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
    } else if (this.rig) {
      await this.rig.playAttack();
    }
    if (this.closed) return;
    // attack callout banner, same words as the fight, on a solid ornate card so it reads over any arena
    const bw = Math.min(w - 48, 300), bh = 56;
    const cy = y + 14 + bh / 2;
    const banner = s.add.container(x + w / 2, cy).setAlpha(0).setScale(0.85);
    banner.add(solidBack(s, -bw / 2, -bh / 2, bw, bh, 4));
    banner.add(innerCard(s, -bw / 2, -bh / 2, bw, bh));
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
