import type { LayeredChapterDef } from "./layeredCh1";
import CH4_SPLINE from "./ch4_spline.json";

/**
 * Chapter 4 — Clockwork Foundry (boss: Clockwork Golem)
 * Unified 768x9216 weathered brass/iron/bronze hand-painted world split into three WebP strips (ch4f).
 * Continuous riveted clockwork walkway from entrance to the octagonal boss assembly arena.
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
    [0.14, 0.940], [0.26, 0.895], [0.34, 0.840],
  ],
  riverLowerPoints: [
    [0.18, 0.705], [0.62, 0.678], [0.82, 0.692],
  ],
  streamPoints: [],
  waterfalls: [],
  chimneys: [
    [0.135, 0.840],
    [0.935, 0.892],
    [0.935, 0.838],
    [0.125, 0.722],
    [0.895, 0.724],
    [0.700, 0.718],
    [0.880, 0.500],
  ],
  glows: [
    // Lower foundry magma veins & furnace grates
    { nx: 0.28, ny: 0.918, r: 54, tint: 0xff8a24, aMin: 0.20, aMax: 0.44, speed: 1.9, phase: 0.20 },
    { nx: 0.15, ny: 0.945, r: 46, tint: 0xff7e1e, aMin: 0.18, aMax: 0.40, speed: 2.1, phase: 0.85 },
    { nx: 0.33, ny: 0.815, r: 50, tint: 0xff8822, aMin: 0.18, aMax: 0.42, speed: 1.8, phase: 1.45 },
    // Molten bronze cascades & crucible cauldrons
    { nx: 0.18, ny: 0.695, r: 68, tint: 0xff7e1c, aMin: 0.22, aMax: 0.48, speed: 1.6, phase: 2.10 },
    { nx: 0.62, ny: 0.675, r: 64, tint: 0xff8a26, aMin: 0.22, aMax: 0.46, speed: 1.8, phase: 2.75 },
    { nx: 0.82, ny: 0.689, r: 72, tint: 0xff8220, aMin: 0.24, aMax: 0.50, speed: 1.5, phase: 3.35 },
    // Boiler foundry arched doorways & upper workshop lanterns
    { nx: 0.74, ny: 0.575, r: 46, tint: 0xffa43a, aMin: 0.18, aMax: 0.40, speed: 2.0, phase: 4.00 },
    { nx: 0.85, ny: 0.585, r: 42, tint: 0xff9c34, aMin: 0.16, aMax: 0.38, speed: 2.2, phase: 4.65 },
    { nx: 0.28, ny: 0.305, r: 44, tint: 0xffa83e, aMin: 0.18, aMax: 0.38, speed: 1.9, phase: 5.20 },
    { nx: 0.20, ny: 0.228, r: 42, tint: 0xffaa42, aMin: 0.18, aMax: 0.38, speed: 2.1, phase: 5.75 },
    // Octagonal boss assembly arena corner braziers
    { nx: 0.26, ny: 0.048, r: 48, tint: 0xffb83c, aMin: 0.22, aMax: 0.46, speed: 2.0, phase: 0.40 },
    { nx: 0.75, ny: 0.048, r: 48, tint: 0xffb83c, aMin: 0.22, aMax: 0.46, speed: 2.1, phase: 1.10 },
    { nx: 0.21, ny: 0.088, r: 48, tint: 0xffb438, aMin: 0.22, aMax: 0.46, speed: 1.9, phase: 1.85 },
    { nx: 0.80, ny: 0.088, r: 48, tint: 0xffb438, aMin: 0.22, aMax: 0.46, speed: 2.2, phase: 2.55 },
  ],
  bossAura: { nx: 0.5000, ny: 0.0640, r: 165, tint: 0xffb848 },
  archBands: [],
};
