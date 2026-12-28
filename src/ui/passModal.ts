// v0.9.0: Arcane Pass (Season Pass) modal — 24 tiers, Free + Premium ($4.99) tracks, paginated 4 tiers at a time for crisp iPhone readability.
import Phaser from "phaser";
import { text, goldText } from "./view";
import { alignInk, inkHeight, modalWell } from "./textAlign";
import { button, modal, GOLD } from "./widgets";
import { PASS_TIERS, PASS_XP_PER_TIER, currentPassTier, isClaimed, canClaimPass, claimPassReward } from "../meta/pass";
import { economy } from "../meta/economy";
import { StoreService } from "../services/store";
import { sfx } from "../audio/sfx";

interface Opts { yOff?: number; depth?: number; page?: number; onClose?: () => void; onChanged?: () => void; }

export function openPassModal(scene: Phaser.Scene, W: number, H: number, o: Opts = {}) {
  const pw = Math.min(352, W - 20), ph = Math.min(548, H - 44);
  const m = modal(scene, W, H, pw, ph);
  const { c, py } = m;
  c.y = o.yOff ?? 0;
  c.setDepth(o.depth ?? 130);

  const curTier = currentPassTier();
  const xp = economy.pass.xp();
  const prem = economy.pass.premium();
  const perPage = 4;
  const maxPage = Math.ceil(PASS_TIERS.length / perPage) - 1;
  const page = Phaser.Math.Clamp(o.page ?? Math.min(maxPage, Math.floor(Math.max(0, curTier - 1) / perPage)), 0, maxPage);

  const well = modalWell(py, pw, ph);
  const title = alignInk(goldText(text(scene, W / 2, 0, "Arcane Pass", 24, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 5 })));
  const titleH = inkHeight(title);
  title.setY(well.top + 9 + titleH / 2);
  c.add(title);

  // Tier & XP progress bar
  const barW = pw - 112;
  const bx = W / 2 - barW / 2, by = well.top + 9 + titleH + 12;
  const bg = scene.add.graphics();
  bg.fillStyle(0x140a24, 0.92).fillRoundedRect(bx, by, barW, 24, 12);
  const inTierXp = xp % PASS_XP_PER_TIER;
  const pct = curTier >= PASS_TIERS.length ? 1 : inTierXp / PASS_XP_PER_TIER;
  if (pct > 0) bg.fillStyle(0x9b5cff, 0.95).fillRoundedRect(bx + 2, by + 2, Math.max(10, (barW - 4) * pct), 20, 10);
  bg.lineStyle(1.5, GOLD, 0.95).strokeRoundedRect(bx, by, barW, 24, 12);
  c.add(bg);
  const xpLabel = curTier >= PASS_TIERS.length
    ? `MAX TIER ${PASS_TIERS.length} / ${PASS_TIERS.length}`
    : `TIER ${curTier} / ${PASS_TIERS.length}  ·  ${inTierXp}/${PASS_XP_PER_TIER} XP`;
  c.add(text(scene, W / 2, by + 12, xpLabel, 12, { fontStyle: "900", color: "#fff5dc", stroke: "#000", strokeThickness: 2.5 }));

  // Column headers: FREE vs PREMIUM
  const colW = Math.floor((pw - 76 - 44) / 2);
  const freeCx = W / 2 - colW / 2 - 22;
  const premCx = W / 2 + colW / 2 + 22;
  const hdrY = by + 24 + 18;
  c.add(text(scene, freeCx, hdrY, "FREE TRACK", 12, { fontStyle: "900", color: "#c9e2ff", stroke: "#000", strokeThickness: 2 }));
  c.add(text(scene, premCx, hdrY, prem ? "PREMIUM (ACTIVE)" : "PREMIUM (" + StoreService.getProduct("com.hexbound.arcanematch.arcane_pass")!.price + ")", 12, { fontStyle: "900", color: "#ffe08a", stroke: "#000", strokeThickness: 2 }));

  // 4 tier rows for current page
  const bottomY = well.bottom - 9 - 20;
  const navY = bottomY - 20 - 12 - 17;
  const listTop = hdrY + 16;
  const listEnd = navY - 17 - 12;
  const rowGap = 8;
  const rowH = Math.min(68, Math.floor((listEnd - listTop - 3 * rowGap) / perPage));
  const actualGap = (listEnd - listTop - perPage * rowH) / (perPage - 1);

  for (let i = 0; i < perPage; i++) {
    const idx = page * perPage + i;
    if (idx >= PASS_TIERS.length) break;
    const t = PASS_TIERS[idx];
    const ry = listTop + i * (rowH + actualGap);
    const unlocked = t.tier <= curTier;

    // Tier badge in center
    const badgeG = scene.add.graphics();
    badgeG.fillStyle(unlocked ? 0xd9a94a : 0x2a1b45, 1).fillCircle(W / 2, ry + rowH / 2, 16);
    badgeG.lineStyle(2, unlocked ? 0xfff0b8 : 0x6b5690, 1).strokeCircle(W / 2, ry + rowH / 2, 16);
    c.add(badgeG);
    c.add(text(scene, W / 2, ry + rowH / 2, "" + t.tier, 13, { fontStyle: "900", color: unlocked ? "#261202" : "#b8a8d4", stroke: unlocked ? "#ffe9b0" : "#000", strokeThickness: 1.5 }));

    // Draw Free & Premium track cards
    const drawCell = (cx: number, track: "free" | "premium", label: string) => {
      const claimed = isClaimed(t.tier, track);
      const claimable = canClaimPass(t.tier, track);
      const locked = track === "premium" && !prem;
      const g = scene.add.graphics();
      const fillCol = claimable ? 0x2b1d52 : claimed ? 0x161224 : 0x180e2b;
      const borderCol = claimable ? 0x7effa8 : track === "premium" ? GOLD : 0x7986b8;
      g.fillStyle(fillCol, 0.95).fillRoundedRect(cx - colW / 2, ry, colW, rowH, 10);
      g.lineStyle(claimable ? 2.2 : 1.4, borderCol, locked ? 0.55 : 0.95).strokeRoundedRect(cx - colW / 2, ry, colW, rowH, 10);
      c.add(g);

      const lt = text(scene, cx, ry + rowH / 2 - 10, label, 12, { fontStyle: "900", color: claimed ? "#8d82a8" : "#fff2d6", stroke: "#000", strokeThickness: 2 });
      if (lt.width > colW - 14) lt.setScale((colW - 14) / lt.width);
      c.add(lt);

      const stateLabel = claimed ? "CLAIMED" : claimable ? "CLAIM" : locked ? "LOCKED" : "TIER " + t.tier;
      const stateCol = claimed ? "#8d82a8" : claimable ? "#7effa8" : locked ? "#ffd08a" : "#9c8ec0";
      c.add(text(scene, cx, ry + rowH / 2 + 10, stateLabel, 11, { fontStyle: "900", color: stateCol, stroke: "#000", strokeThickness: 2 }));

      if (claimable) {
        const hit = scene.add.zone(cx, ry + rowH / 2, colW, rowH).setInteractive({ useHandCursor: true });
        hit.on("pointerup", () => {
          if (claimPassReward(t.tier, track)) {
            sfx.coins();
            o.onChanged?.();
            m.close(() => openPassModal(scene, W, H, { ...o, page }));
          }
        });
        c.add(hit);
      }
    };

    drawCell(freeCx, "free", t.free.label);
    drawCell(premCx, "premium", t.premium.label);
  }

  // Pagination controls
  const prevBtn = button(scene, W / 2 - 88, navY, 76, 34, "◀ PREV", () => {
    if (page > 0) m.close(() => openPassModal(scene, W, H, { ...o, page: page - 1 }));
  }, "purple", 12);
  if (page <= 0) prevBtn.setAlpha(0.45);
  const nextBtn = button(scene, W / 2 + 88, navY, 76, 34, "NEXT ▶", () => {
    if (page < maxPage) m.close(() => openPassModal(scene, W, H, { ...o, page: page + 1 }));
  }, "purple", 12);
  if (page >= maxPage) nextBtn.setAlpha(0.45);
  c.add([prevBtn, nextBtn, text(scene, W / 2, navY, `TIERS ${page * perPage + 1}–${Math.min(PASS_TIERS.length, (page + 1) * perPage)}`, 11.5, { fontStyle: "900", color: "#e9d6a8", stroke: "#000", strokeThickness: 2 })]);

  // Bottom action buttons: Unlock Premium Pass ($4.99) + Close
  if (!prem) {
    c.add(button(scene, W / 2 - 45, bottomY, 150, 40, "UNLOCK PASS · " + StoreService.getProduct("com.hexbound.arcanematch.arcane_pass")!.price, () => {
      StoreService.purchase(scene, "com.hexbound.arcanematch.arcane_pass", { yOff: o.yOff, depth: (o.depth ?? 130) + 10 }).then((res) => {
        if (res.ok) {
          o.onChanged?.();
          m.close(() => openPassModal(scene, W, H, { ...o, page }));
        }
      });
    }, "gold", 13));
    c.add(button(scene, W / 2 + 79, bottomY, 82, 40, "CLOSE", () => m.close(o.onClose), "purple", 13));
  } else {
    c.add(button(scene, W / 2, bottomY, 170, 40, "CLOSE", () => m.close(o.onClose), "gold", 15));
  }

  return m;
}
