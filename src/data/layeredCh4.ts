import type { LayeredChapterDef } from "./layeredCh1";
import CH4_SPLINE from "./ch4_spline.json";

/**
 * Chapter 4 — Clockwork Foundry (boss: Clockwork Golem)
 * Unified 768x9216 hand-painted world split into three WebP strips (ch4c).
 * Four distinct zones: Soot-Blue Ore Yard -> Molten Crucible Gorge -> Verdigris Clockworks -> Gilded Summit.
 */
export const LAYERED_CH4: LayeredChapterDef = {
  chapter: 4,
  worldW: 768,
  worldH: 9216,
  scale: 1,
  propPrefix: "",
  baseStrips: ["ch4_base_0", "ch4_base_1", "ch4_base_2"],
  roadPoints: CH4_SPLINE.roadPoints as [number, number][],
  nodePoints: CH4_SPLINE.nodePoints as [number, number][],
  props: [],
  riverPoints: [
    [0.24, 0.695], [0.35, 0.668], [0.46, 0.642],
  ],
  riverLowerPoints: [
    [0.54, 0.658], [0.64, 0.630], [0.74, 0.598],
  ],
  streamPoints: [
    [0.28, 0.592], [0.34, 0.576], [0.40, 0.562],
  ],
  waterfalls: [],
  chimneys: [
    [0.26, 0.858],
    [0.88, 0.865],
    [0.89, 0.742],
    [0.74, 0.605],
    [0.20, 0.495],
    [0.88, 0.515],
    [0.28, 0.405],
    [0.74, 0.382],
  ],
  glows: [
    // Zone 1: Soot-Blue Ore Yard warm forge windows & gatehouse lanterns
    { nx: 0.23, ny: 0.916, r: 42, tint: 0xffa038, aMin: 0.20, aMax: 0.42, speed: 2.0, phase: 0.20 },
    { nx: 0.87, ny: 0.892, r: 46, tint: 0xff942e, aMin: 0.20, aMax: 0.44, speed: 1.8, phase: 0.85 },
    { nx: 0.26, ny: 0.782, r: 48, tint: 0xff8e28, aMin: 0.22, aMax: 0.45, speed: 2.2, phase: 1.50 },
    // Zone 2: Molten Crucible Gorge & Colossal Sunken Gear-Pit
    { nx: 0.34, ny: 0.688, r: 74, tint: 0xff7a1e, aMin: 0.24, aMax: 0.48, speed: 1.7, phase: 2.10 },
    { nx: 0.68, ny: 0.618, r: 80, tint: 0xff8624, aMin: 0.24, aMax: 0.50, speed: 1.5, phase: 2.75 },
    { nx: 0.32, ny: 0.578, r: 70, tint: 0xff7618, aMin: 0.22, aMax: 0.46, speed: 1.9, phase: 3.40 },
    // Zone 3: Verdigris Clockworks pale-cyan arc-lamps & pressure vents
    { nx: 0.19, ny: 0.376, r: 48, tint: 0x62f0ff, aMin: 0.16, aMax: 0.36, speed: 2.4, phase: 4.05 },
    { nx: 0.77, ny: 0.378, r: 48, tint: 0x62f0ff, aMin: 0.16, aMax: 0.36, speed: 2.1, phase: 4.70 },
    // Zone 4: Bright Gilded Summit forge-braziers & sunburst rose-mechanism
    { nx: 0.10, ny: 0.044, r: 50, tint: 0xffb838, aMin: 0.22, aMax: 0.46, speed: 2.0, phase: 5.30 },
    { nx: 0.90, ny: 0.044, r: 50, tint: 0xffb838, aMin: 0.22, aMax: 0.46, speed: 2.2, phase: 5.95 },
    { nx: 0.50, ny: 0.016, r: 78, tint: 0xffe07a, aMin: 0.22, aMax: 0.44, speed: 1.3, phase: 0.60 },
  ],
  bossAura: { nx: 0.5000, ny: 0.0500, r: 165, tint: 0xffc852 },
  archBands: [],
};
