import { LayeredChapterDef } from "./layeredCh1";
import CH4_SPLINE from "./ch4_spline.json";

/**
 * Chapter 4 (Clockwork Foundry) — ch4g unified aged-brass & riveted-iron foundry
 * with bold nx 0.261–0.696 sweeps/switchbacks, 192px built clockwork causeway,
 * 4 roomy dedicated bronze chest platforms, and centered octagonal summit arena.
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
    [0.64, 0.948], [0.76, 0.975],
  ],
  riverLowerPoints: [
    [0.49, 0.290], [0.50, 0.312],
  ],
  streamPoints: [],
  waterfalls: [],
  chimneys: [
    [0.93, 0.945],
    [0.16, 0.932],
    [0.92, 0.855],
    [0.11, 0.725],
    [0.39, 0.675],
    [0.12, 0.600],
    [0.82, 0.455],
    [0.88, 0.365],
    [0.90, 0.245],
    [0.22, 0.088],
  ],
  glows: [
    // Lower foundry magma chasm & forge doorways
    { nx: 0.74, ny: 0.960, r: 64, tint: 0xff821e, aMin: 0.22, aMax: 0.48, speed: 1.8, phase: 0.20 },
    { nx: 0.38, ny: 0.918, r: 48, tint: 0xff8a24, aMin: 0.18, aMax: 0.40, speed: 2.0, phase: 0.85 },
    { nx: 0.72, ny: 0.822, r: 42, tint: 0xffa036, aMin: 0.18, aMax: 0.40, speed: 2.1, phase: 1.40 },
    // Turbine hall subterranean forge grates
    { nx: 0.35, ny: 0.700, r: 62, tint: 0xff8822, aMin: 0.18, aMax: 0.42, speed: 1.7, phase: 2.00 },
    { nx: 0.62, ny: 0.742, r: 58, tint: 0xff8822, aMin: 0.18, aMax: 0.40, speed: 1.9, phase: 2.60 },
    // Boiler foundry arched doorways & magma vein behind c4b platform
    { nx: 0.10, ny: 0.540, r: 44, tint: 0xff9e34, aMin: 0.18, aMax: 0.38, speed: 2.0, phase: 3.15 },
    { nx: 0.10, ny: 0.578, r: 44, tint: 0xff9e34, aMin: 0.18, aMax: 0.38, speed: 2.2, phase: 3.70 },
    { nx: 0.72, ny: 0.525, r: 52, tint: 0xff821e, aMin: 0.20, aMax: 0.44, speed: 1.7, phase: 4.25 },
    { nx: 0.72, ny: 0.602, r: 52, tint: 0xff821e, aMin: 0.20, aMax: 0.44, speed: 1.8, phase: 4.80 },
    // Molten bronze pouring crucible & lava chasm near c4c
    { nx: 0.49, ny: 0.296, r: 76, tint: 0xff8420, aMin: 0.24, aMax: 0.52, speed: 1.5, phase: 5.30 },
    { nx: 0.34, ny: 0.242, r: 62, tint: 0xff821e, aMin: 0.22, aMax: 0.46, speed: 1.7, phase: 5.85 },
    // Octagonal summit boss arena 4 corner braziers
    { nx: 0.30, ny: 0.030, r: 48, tint: 0xffb83c, aMin: 0.22, aMax: 0.48, speed: 2.0, phase: 0.40 },
    { nx: 0.70, ny: 0.030, r: 48, tint: 0xffb83c, aMin: 0.22, aMax: 0.48, speed: 2.1, phase: 1.10 },
    { nx: 0.30, ny: 0.063, r: 48, tint: 0xffb438, aMin: 0.22, aMax: 0.48, speed: 1.9, phase: 1.85 },
    { nx: 0.70, ny: 0.063, r: 48, tint: 0xffb438, aMin: 0.22, aMax: 0.48, speed: 2.2, phase: 2.55 },
  ],
  bossAura: { nx: 0.5000, ny: 0.0469, r: 175, tint: 0xffb848 },
  archBands: [],
};
