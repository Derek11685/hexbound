import type { LayeredChapterDef } from "./layeredCh1";
import CH4_SPLINE from "./ch4_spline.json";

/**
 * Chapter 4 — Clockwork Foundry (boss: Clockwork Golem)
 * Unified 768x9216 hand-painted world split into three lossless-sourced WebP strips.
 * Every glow, steam chimney, molten slag channel, and boss aura coordinate is measured
 * directly against /workspace/maps-v17-art/ch4/ch4_master.png.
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
  // Molten slag river & channels (rendered as warm amber molten shimmer in Ch4)
  riverPoints: [
    [0.06, 0.640], [0.16, 0.662], [0.24, 0.688], [0.33, 0.672],
  ],
  riverLowerPoints: [
    [0.67, 0.685], [0.78, 0.695], [0.89, 0.706], [0.97, 0.710],
  ],
  streamPoints: [
    [0.29, 0.218], [0.23, 0.236], [0.18, 0.248],
  ],
  waterfalls: [],
  glows: [
    // Foundry Gate braziers & lower slag trench
    { nx: 0.2022, ny: 0.9606, r: 42, tint: 0xff8c28, aMin: 0.22, aMax: 0.44, speed: 2.3, phase: 0.00 },
    { nx: 0.7327, ny: 0.9610, r: 42, tint: 0xff8c28, aMin: 0.22, aMax: 0.44, speed: 2.1, phase: 0.37 },
    { nx: 0.9716, ny: 0.9326, r: 58, tint: 0xff6b18, aMin: 0.20, aMax: 0.40, speed: 1.7, phase: 0.74 },
    { nx: 0.7583, ny: 0.8958, r: 48, tint: 0xff8c28, aMin: 0.20, aMax: 0.38, speed: 1.9, phase: 1.11 },
    // Lower quarry vent & suspended crane molten crucible
    { nx: 0.1526, ny: 0.7940, r: 44, tint: 0xff7a20, aMin: 0.18, aMax: 0.36, speed: 2.0, phase: 1.48 },
    { nx: 0.3001, ny: 0.7544, r: 46, tint: 0xff9e32, aMin: 0.24, aMax: 0.48, speed: 2.5, phase: 1.85 },
    // Slag channel smelter bridge & troughs
    { nx: 0.2096, ny: 0.6969, r: 64, tint: 0xff741c, aMin: 0.22, aMax: 0.44, speed: 1.6, phase: 2.22 },
    { nx: 0.2148, ny: 0.6526, r: 50, tint: 0xff8224, aMin: 0.18, aMax: 0.38, speed: 1.8, phase: 2.59 },
    { nx: 0.3422, ny: 0.6647, r: 44, tint: 0xff8e2c, aMin: 0.18, aMax: 0.36, speed: 2.1, phase: 2.96 },
    { nx: 0.7806, ny: 0.6942, r: 52, tint: 0xff741c, aMin: 0.20, aMax: 0.40, speed: 1.7, phase: 3.33 },
    { nx: 0.9699, ny: 0.7097, r: 52, tint: 0xff6b18, aMin: 0.18, aMax: 0.36, speed: 1.9, phase: 3.70 },
    // Middle foundry boiler & drop-hammer blast hearths
    { nx: 0.7644, ny: 0.4285, r: 68, tint: 0xff7e20, aMin: 0.22, aMax: 0.44, speed: 1.8, phase: 4.07 },
    // Upper crucible pouring deck & molten channel
    { nx: 0.0971, ny: 0.2794, r: 48, tint: 0xff9a30, aMin: 0.24, aMax: 0.46, speed: 2.4, phase: 4.44 },
    { nx: 0.2290, ny: 0.2726, r: 52, tint: 0xff9a30, aMin: 0.24, aMax: 0.48, speed: 2.2, phase: 4.81 },
    { nx: 0.2186, ny: 0.2405, r: 58, tint: 0xff781e, aMin: 0.22, aMax: 0.44, speed: 1.7, phase: 5.18 },
    // Upper-right molten lava-fall chasm & plunge pool
    { nx: 0.7921, ny: 0.1516, r: 66, tint: 0xff7818, aMin: 0.24, aMax: 0.48, speed: 1.9, phase: 5.55 },
    { nx: 0.7732, ny: 0.1787, r: 78, tint: 0xff6a14, aMin: 0.26, aMax: 0.50, speed: 1.6, phase: 5.92 },
    // Clockwork Golem Crucible Summit moat & braziers
    { nx: 0.2853, ny: 0.0530, r: 54, tint: 0xff8020, aMin: 0.22, aMax: 0.44, speed: 1.8, phase: 0.01 },
    { nx: 0.7254, ny: 0.0503, r: 54, tint: 0xff8020, aMin: 0.22, aMax: 0.44, speed: 1.7, phase: 0.38 },
    { nx: 0.1527, ny: 0.0416, r: 36, tint: 0xffa438, aMin: 0.22, aMax: 0.42, speed: 2.4, phase: 0.75 },
    { nx: 0.8649, ny: 0.0415, r: 36, tint: 0xffa438, aMin: 0.22, aMax: 0.42, speed: 2.2, phase: 1.12 },
  ],
  bossAura: { nx: 0.5118, ny: 0.0561, r: 165, tint: 0xff922b },
  archBands: [],
};
