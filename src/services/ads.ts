// v0.9.0: Optional Rewarded Ads service ONLY (NO forced interstitial ads anywhere).
// Ready for Capacitor AdMob / AppLovin native adapter, with polished PWA simulated reward flow.
import Phaser from "phaser";
import { text, goldText, DW, ZOOM } from "../ui/view";
import { alignInk, inkHeight, stackRows } from "../ui/textAlign";
import { button, modal, GOLD } from "../ui/widgets";
import { sfx } from "../audio/sfx";

export type RewardedPlacement = "lives" | "continue" | "bonus";

export interface NativeAdAdapter {
  isRewardedReady(placement: RewardedPlacement): boolean;
  showRewarded(placement: RewardedPlacement): Promise<boolean>;
}

function detectNativeAds(): NativeAdAdapter | null {
  const cap = (window as any)?.Capacitor?.Plugins;
  const plugin = cap?.AdMob ?? cap?.AppLovin;
  if (!plugin) return null;
  return {
    isRewardedReady: () => true,
    showRewarded: async (placement) => {
      try {
        const res = await plugin.showRewardVideoAd({ placement });
        return !!res?.rewarded;
      } catch {
        return false;
      }
    },
  };
}

class AdServiceImpl {
  private native: NativeAdAdapter | null = null;

  init() {
    this.native = detectNativeAds();
  }

  rewardedReady(placement: RewardedPlacement = "continue"): boolean {
    if (this.native) return this.native.isRewardedReady(placement);
    return true; // PWA sandbox simulated rewarded ad is always available
  }

  /** Shows an OPTIONAL rewarded ad (never forced). Resolves true only if the player completes it. */
  showRewarded(
    scene: Phaser.Scene,
    placement: RewardedPlacement,
    rewardLabel: string,
    opts: { yOff?: number; depth?: number } = {}
  ): Promise<boolean> {
    if (this.native) return this.native.showRewarded(placement);

    // Polished 3-second PWA simulated rewarded ad modal
    return new Promise((resolve) => {
      const view = (scene as Phaser.Scene & { v?: { W: number; H: number } }).v;
      const W = view?.W ?? DW, H = view?.H ?? scene.scale.height / ZOOM;
      const pw = Math.min(330, W - 28), ph = 320;
      const m = modal(scene, W, H, pw, ph);
      const { c, py } = m;
      c.y = opts.yOff ?? 0;
      c.setDepth((opts.depth ?? 160) + 20);

      const kicker = alignInk(text(scene, W / 2, 0, "OPTIONAL REWARDED AD", 11, { fontStyle: "900", color: "#9fe3ff", stroke: "#000", strokeThickness: 2 }));
      const title = alignInk(goldText(text(scene, W / 2, 0, rewardLabel, 21, { deco: true, fontStyle: "900", stroke: "#1a0b04", strokeThickness: 4 })));
      if (title.width > pw - 96) title.setScale((pw - 96) / title.width);
      const status = alignInk(text(scene, W / 2, 0, "Reward ready in 3s...", 13, { color: "#e9d6a8", stroke: "#000", strokeThickness: 2 }));
      const rows = stackRows(py, pw, ph, [inkHeight(kicker), inkHeight(title), inkHeight(status), 16, 40], 10);
      kicker.setY(rows[0]); title.setY(rows[1]); status.setY(rows[2]);
      c.add([kicker, title]);
      c.add(status);

      // Animated progress bar
      const bw = pw - 76, bx = W / 2 - bw / 2, by = rows[3] - 8;
      const bg = scene.add.graphics();
      bg.fillStyle(0x0b0616, 0.9).fillRoundedRect(bx, by, bw, 16, 8);
      bg.lineStyle(1.5, GOLD, 0.9).strokeRoundedRect(bx, by, bw, 16, 8);
      const fill = scene.add.graphics();
      c.add([bg, fill]);

      let finished = false;
      let ready = false;
      const claimBtn = button(scene, W / 2 + 63, rows[4], 116, 40, "WAIT...", () => {
        if (!ready || finished) return;
        finished = true;
        sfx.coins();
        m.close(() => resolve(true));
      }, "gold", 14);
      claimBtn.setAlpha(0.5);
      c.add(claimBtn);

      const skipBtn = button(scene, W / 2 - 63, rows[4], 116, 40, "CANCEL", () => {
        if (finished) return;
        finished = true;
        timer.remove(false);
        m.close(() => resolve(false));
      }, "purple", 14);
      c.add(skipBtn);

      const duration = 2400; // brisk 2.4s sandbox ad preview
      const start = performance.now();
      const timer = scene.time.addEvent({
        delay: 40,
        loop: true,
        callback: () => {
          if (finished || !c.scene) { timer.remove(false); return; }
          const elapsed = performance.now() - start;
          const pct = Math.min(1, elapsed / duration);
          fill.clear();
          fill.fillStyle(0x64e69a, 1).fillRoundedRect(bx + 2, by + 2, Math.max(4, (bw - 4) * pct), 12, 6);
          const left = Math.max(0, Math.ceil((duration - elapsed) / 1000));
          if (pct < 1) {
            status.setText(`Reward ready in ${left}s...`);
          } else {
            timer.remove(false);
            ready = true;
            status.setText("Reward unlocked! Tap Claim.");
            if (status.width > pw - 76) status.setScale((pw - 76) / status.width);
            claimBtn.setAlpha(1);
            const claimLabel = claimBtn.list[3] as Phaser.GameObjects.Text;
            claimLabel.setText("CLAIM!"); claimLabel.setScale(1);
          }
        },
      });
    });
  }
}

export const AdService = new AdServiceImpl();
