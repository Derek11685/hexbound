import type { LayeredChapterDef } from "./layeredCh1";
import CH4_SPLINE from "./ch4_spline.json";

/**
 * Chapter 4 — Clockwork Foundry (boss: Clockwork Golem)
 * Unified 768x9216 hand-painted world split into three WebP strips.
 * Every glow, steam chimney, molten slag channel, and boss aura coordinate is measured
 * directly against /workspace/maps-v17-art/ch4b/ch4b_master.png.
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
  // Diagonal molten slag canal & lower trench (warm amber molten shimmer in Ch4)
  riverPoints: [
    [0.04, 0.654], [0.16, 0.664], [0.28, 0.674], [0.40, 0.684],
  ],
  riverLowerPoints: [
    [0.64, 0.692], [0.76, 0.700], [0.88, 0.708], [0.97, 0.714],
  ],
  streamPoints: [
    [0.78, 0.960], [0.84, 0.935], [0.90, 0.912],
  ],
  waterfalls: [],
  glows: [
    // Foundry Gate lanterns & lower eastern molten trench
    { nx: 0.2389, ny: 0.9763, r: 38, tint: 0xff9832, aMin: 0.22, aMax: 0.44, speed: 2.3, phase: 0.00 },
    { nx: 0.6212, ny: 0.9765, r: 38, tint: 0xff9832, aMin: 0.22, aMax: 0.44, speed: 2.1, phase: 0.37 },
    { nx: 0.7852, ny: 0.9451, r: 58, tint: 0xff6e18, aMin: 0.20, aMax: 0.42, speed: 1.7, phase: 0.74 },
    { nx: 0.8949, ny: 0.9147, r: 52, tint: 0xff7820, aMin: 0.20, aMax: 0.40, speed: 1.9, phase: 1.11 },
    // Lower smelter furnaces & eastern flue
    { nx: 0.9253, ny: 0.8528, r: 44, tint: 0xff8424, aMin: 0.18, aMax: 0.38, speed: 2.0, phase: 1.48 },
    { nx: 0.9150, ny: 0.8028, r: 44, tint: 0xff8424, aMin: 0.18, aMax: 0.36, speed: 2.2, phase: 1.85 },
    { nx: 0.9076, ny: 0.7337, r: 46, tint: 0xff7c20, aMin: 0.20, aMax: 0.40, speed: 1.8, phase: 2.22 },
    // Diagonal molten slag canal & twin slag chutes
    { nx: 0.2202, ny: 0.6690, r: 74, tint: 0xff7218, aMin: 0.24, aMax: 0.46, speed: 1.6, phase: 2.59 },
    { nx: 0.2018, ny: 0.6423, r: 54, tint: 0xff8624, aMin: 0.20, aMax: 0.40, speed: 2.1, phase: 2.96 },
    { nx: 0.8862, ny: 0.6869, r: 68, tint: 0xff7218, aMin: 0.22, aMax: 0.44, speed: 1.7, phase: 3.33 },
    // Sunken giant gear-pit forge core
    { nx: 0.3549, ny: 0.5504, r: 64, tint: 0xff7e20, aMin: 0.20, aMax: 0.42, speed: 1.9, phase: 3.70 },
    // Boiler Works open furnace grates & left quenching vat
    { nx: 0.1297, ny: 0.4555, r: 48, tint: 0xff8c28, aMin: 0.20, aMax: 0.40, speed: 2.2, phase: 4.07 },
    { nx: 0.8345, ny: 0.4610, r: 58, tint: 0xff7c1e, aMin: 0.22, aMax: 0.44, speed: 1.8, phase: 4.44 },
    { nx: 0.8381, ny: 0.4153, r: 56, tint: 0xff7c1e, aMin: 0.22, aMax: 0.44, speed: 1.9, phase: 4.81 },
    { nx: 0.6567, ny: 0.4042, r: 46, tint: 0xff8828, aMin: 0.18, aMax: 0.38, speed: 2.1, phase: 5.18 },
    // Crucible Casting Yard molten pit & clockmaker forge doorway
    { nx: 0.2386, ny: 0.3359, r: 54, tint: 0xff8624, aMin: 0.22, aMax: 0.44, speed: 2.0, phase: 5.55 },
    { nx: 0.3571, ny: 0.3066, r: 72, tint: 0xff7818, aMin: 0.24, aMax: 0.48, speed: 1.7, phase: 5.92 },
    { nx: 0.2094, ny: 0.2865, r: 48, tint: 0xff942e, aMin: 0.20, aMax: 0.42, speed: 2.3, phase: 0.25 },
    // Signal Belfry forge grates
    { nx: 0.1450, ny: 0.2050, r: 42, tint: 0xff8a28, aMin: 0.18, aMax: 0.38, speed: 2.1, phase: 0.62 },
    // Octagonal Golem Assembly Hall molten sluices & rear crucible
    { nx: 0.2094, ny: 0.0859, r: 52, tint: 0xff7c1e, aMin: 0.22, aMax: 0.44, speed: 1.8, phase: 1.00 },
    { nx: 0.7979, ny: 0.0864, r: 52, tint: 0xff7c1e, aMin: 0.22, aMax: 0.44, speed: 1.7, phase: 1.37 },
    { nx: 0.5018, ny: 0.0281, r: 62, tint: 0xff942c, aMin: 0.24, aMax: 0.48, speed: 2.0, phase: 1.74 },
  ],
  bossAura: { nx: 0.5000, ny: 0.0565, r: 175, tint: 0xff922b },
  archBands: [],
};
