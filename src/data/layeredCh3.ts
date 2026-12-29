import spline from "./ch3_spline.json";
import type { LayeredChapterDef } from "./layeredCh1";

/**
 * Chapter 3 (Webwood Hollow) — Seamless 8-panel hand-painted forest ascent
 * with pixel-traced root-bound road, living-root arch occlusion, chasm waterfall,
 * ranger hearth & campfire glows, and Widow's Hollow summit aura.
 */
export const LAYERED_CH3: LayeredChapterDef = {
  chapter: 3,
  worldW: 768,
  worldH: 9216,
  scale: 1,
  baseStrips: ["ch3_base_0", "ch3_base_1", "ch3_base_2"],
  propPrefix: "ch3_",
  roadPoints: spline.roadPoints as [number, number][],
  nodePoints: spline.nodePoints as [number, number][],
  riverPoints: spline.riverPoints as [number, number][],
  streamPoints: spline.streamPoints as [number, number][],
  props: [],
  // Dots pass cleanly underneath the hanging warning-totem rope (P1) and giant living-root canopy arch (P5)
  archBands: [
    [0.9660, 0.9720],
    [0.3765, 0.3905],
  ],
  glows: [
    // Ranger stilt-cabin campfire & warm lantern-lit cabin windows (P1 lower-left)
    { nx: 0.1914, ny: 0.8912, r: 44, tint: 0xff8a28, aMin: 0.30, aMax: 0.64, speed: 4.8, phase: 0.2 },
    { nx: 0.1850, ny: 0.9220, r: 28, tint: 0xffaa44, aMin: 0.18, aMax: 0.40, speed: 3.2, phase: 1.4 },
    { nx: 0.1350, ny: 0.8780, r: 26, tint: 0xffa038, aMin: 0.16, aMax: 0.36, speed: 2.9, phase: 2.5 },
    // Hanging warning-post lantern glow (P1 entry)
    { nx: 0.3950, ny: 0.9720, r: 22, tint: 0xff9a3a, aMin: 0.16, aMax: 0.38, speed: 3.6, phase: 0.9 },
    // Weaver's Grove ruined belfry & silk gazebo subtle dappled shimmer (P4)
    { nx: 0.7200, ny: 0.5150, r: 40, tint: 0xc8f0c0, aMin: 0.10, aMax: 0.24, speed: 1.6, phase: 0.7 },
    // Widow's Hollow summit moonlit cathedral web-shimmer (P8)
    { nx: 0.5000, ny: 0.0566, r: 95, tint: 0x90d8c8, aMin: 0.16, aMax: 0.36, speed: 1.8, phase: 0.4 },
    { nx: 0.3200, ny: 0.0540, r: 42, tint: 0x70b8a8, aMin: 0.12, aMax: 0.28, speed: 2.1, phase: 1.8 },
    { nx: 0.6800, ny: 0.0540, r: 42, tint: 0x70b8a8, aMin: 0.12, aMax: 0.28, speed: 2.0, phase: 3.0 },
  ],
  waterfalls: [
    // Misty chasm cascade plunging down the right cliff (P7)
    { nx: 0.7161, ny: 0.1910, w: 62, h: 360 },
  ],
  bossAura: { nx: 0.5055, ny: 0.0566, r: 215, tint: 0x62b89c },
};
