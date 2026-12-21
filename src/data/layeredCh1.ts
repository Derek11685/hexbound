import spline from "./ch1_spline.json";

export interface LayeredPropDef {
  /** Texture key under assets/v2/ch1_props/<key>.webp */
  key: string;
  /** Normalized world coordinates (0..1 across 768x9216) */
  nx: number;
  ny: number;
  /** Display width in 768px world space (height preserves aspect ratio) */
  w: number;
  /** Optional rotation in degrees */
  angle?: number;
  /** Flip horizontally for variety */
  flipX?: boolean;
  /** Depth layer: "underRoad" (2), "landmark" (4..8), "overRoad" (9) */
  layer?: "underRoad" | "landmark" | "overRoad";
  /** Draw soft elliptical ground contact shadow under this prop */
  shadow?: boolean;
  /** Subtle breeze sway (for trees) */
  sway?: boolean;
  /** Continuous rotation in deg/sec (for waterwheel!) */
  spinDegPerSec?: number;
  /** Origin Y (default 0.78 so props sit naturally on the ground) */
  oy?: number;
}

export interface LayeredGlowDef {
  nx: number;
  ny: number;
  /** Radius in 768px world space */
  r: number;
  tint: number;
  aMin: number;
  aMax: number;
  speed: number;
  phase?: number;
}

export interface LayeredWaterfallDef {
  nx: number;
  ny: number;
  /** Height of cascading water in 768px world space */
  h: number;
  /** Width of cascade */
  w: number;
}

export interface LayeredChapterDef {
  chapter: number;
  worldW: number;
  worldH: number;
  scale: number;
  baseStrips: string[];
  propPrefix: string;
  roadPoints: [number, number][];
  nodePoints: [number, number][];
  riverPoints: [number, number][];
  streamPoints: [number, number][];
  props: LayeredPropDef[];
  glows: LayeredGlowDef[];
  waterfalls: LayeredWaterfallDef[];
  bossAura?: { nx: number; ny: number; r: number; tint: number };
}

const ROAD_PTS = spline.roadPoints as [number, number][];
const NODE_PTS = spline.nodePoints as [number, number][];
const RIVER_PTS = spline.riverPoints as [number, number][];
const STREAM_PTS = spline.streamPoints as [number, number][];
/** v0.9.6 upper-stream course, kept only for forest-scatter avoidance so the tree layout stays deterministic */
const STREAM_AVOID: [number, number][] = [[0.79, 0.314], [0.79752, 0.3156], [0.80776, 0.31784], [0.82024, 0.32048], [0.83448, 0.32328], [0.85, 0.326], [0.86696, 0.32867], [0.88568, 0.33146], [0.90592, 0.3343], [0.92744, 0.33717], [0.95, 0.34], [0.97616, 0.34302], [1.00608, 0.34627], [1.03592, 0.34941], [1.06184, 0.3521], [1.08, 0.354]];

/** Hero landmarks placed carefully in the dramatic open pockets of Chapter 1's sweeping road */
const HERO_PROPS: LayeredPropDef[] = [
  // Zone 1: Village Entrance & Harvest Meadows
  { key: "archway",   nx: 0.115, ny: 0.960, w: 180, layer: "landmark", shadow: true, oy: 0.82 },
  { key: "cottage1",  nx: 0.25, ny: 0.892, w: 260, layer: "landmark", shadow: true, oy: 0.80 },
  { key: "pumpkins",  nx: 0.49, ny: 0.884, w: 145, layer: "landmark", shadow: true, oy: 0.78 },
  { key: "cottage2",  nx: 0.23, ny: 0.836, w: 230, layer: "landmark", shadow: true, oy: 0.80 },
  { key: "signpost",  nx: 0.62, ny: 0.916, w: 86,  layer: "landmark", shadow: true, oy: 0.88 },

  // Zone 2: River Crossing & Spinning Watermill
  // Stone Arched Bridge sits cleanly over the river crossing!
  { key: "bridge",    nx: spline.bridgePose.nx, ny: spline.bridgePose.ny, w: 205, angle: spline.bridgePose.angleDeg + 180, layer: "underRoad", shadow: false, oy: 0.50 },
  { key: "watermill", nx: 0.1780, ny: 0.7677, w: 255, layer: "landmark", shadow: true, oy: 0.78 },
  // Live spinning waterwheel mounted right on the mill's river-facing side!
  { key: "waterwheel", nx: 0.240, ny: 0.7627, w: 82, layer: "landmark", shadow: false, spinDegPerSec: 28, oy: 0.50 },
  { key: "boulders",  nx: 0.77, ny: 0.744, w: 125, layer: "landmark", shadow: true, oy: 0.75 },
  { key: "boulders",  nx: 0.11, ny: 0.822, w: 110, flipX: true, layer: "landmark", shadow: true, oy: 0.75 },

  // Zone 3: Mystic Glowing Standing Stones (nestled inside the grand left curve)
  { key: "stones",    nx: 0.59, ny: 0.642, w: 315, layer: "landmark", shadow: true, oy: 0.76 },
  { key: "tree_fairy", nx: 0.85, ny: 0.618, w: 210, layer: "landmark", shadow: true, sway: true, oy: 0.82 },
  { key: "boulders",  nx: 0.45, ny: 0.692, w: 118, layer: "landmark", shadow: true, oy: 0.75 },

  // Zone 4: Warm Lantern Market (bustling inside the wide right sweep)
  { key: "market",    nx: 0.44, ny: 0.502, w: 235, layer: "landmark", shadow: true, oy: 0.80 },
  { key: "market",    nx: 0.36, ny: 0.456, w: 215, flipX: true, layer: "landmark", shadow: true, oy: 0.80 },
  { key: "cottage1",  nx: 0.14, ny: 0.484, w: 220, flipX: true, layer: "landmark", shadow: true, oy: 0.80 },
  { key: "signpost",  nx: 0.61, ny: 0.478, w: 84,  flipX: true, layer: "landmark", shadow: true, oy: 0.88 },
  { key: "lantern",   nx: 0.69, ny: 0.516, w: 54,  layer: "landmark", shadow: true, oy: 0.90 },
  { key: "lantern",   nx: 0.70, ny: 0.464, w: 54,  flipX: true, layer: "landmark", shadow: true, oy: 0.90 },

  // Zone 5: Cascading Autumn Waterfall & Dramatic Cliffside Switchback
  { key: "waterfall", nx: 0.6120, ny: 0.3581, w: 215, layer: "landmark", shadow: true, oy: 0.78 },
  { key: "cliff",     nx: 0.14, ny: 0.314, w: 235, layer: "landmark", shadow: true, oy: 0.76 },
  { key: "cliff",     nx: 0.875, ny: 0.306, w: 170, flipX: true, layer: "landmark", shadow: true, oy: 0.76 },
  { key: "boulders",  nx: 0.44, ny: 0.368, w: 120, layer: "landmark", shadow: true, oy: 0.75 },

  // Zone 6: Vine-Draped Gothic Abbey Ruins
  { key: "abbey",     nx: 0.565, ny: 0.198, w: 320, layer: "landmark", shadow: true, oy: 0.78 },
  { key: "tree_fairy", nx: 0.85, ny: 0.146, w: 205, flipX: true, layer: "landmark", shadow: true, sway: true, oy: 0.82 },
  { key: "tree_fairy", nx: 0.11, ny: 0.236, w: 195, layer: "landmark", shadow: true, sway: true, oy: 0.82 },
  { key: "boulders",  nx: 0.46, ny: 0.190, w: 112, flipX: true, layer: "landmark", shadow: true, oy: 0.75 },

  // Zone 7: Grand Causeway & Thornwood Keep Boss Citadel!
  { key: "cliff",     nx: 0.10, ny: 0.068, w: 245, layer: "landmark", shadow: true, oy: 0.76 },
  { key: "cliff",     nx: 0.90, ny: 0.068, w: 245, flipX: true, layer: "landmark", shadow: true, oy: 0.76 },
  { key: "citadel",   nx: 0.50, ny: 0.062, w: 490, layer: "landmark", shadow: true, oy: 0.82 },
  { key: "lantern",   nx: 0.36, ny: 0.122, w: 56,  layer: "landmark", shadow: true, oy: 0.90 },
  { key: "lantern",   nx: 0.64, ny: 0.122, w: 56,  flipX: true, layer: "landmark", shadow: true, oy: 0.90 },
  { key: "lantern",   nx: 0.36, ny: 0.100, w: 56,  layer: "landmark", shadow: true, oy: 0.90 },
  { key: "lantern",   nx: 0.64, ny: 0.100, w: 56,  flipX: true, layer: "landmark", shadow: true, oy: 0.90 },
];

/** v0.9.6 hero anchor positions used only for forest-scatter avoidance (keeps tree layout deterministic) */
const HERO_AVOID: { nx: number; ny: number; w: number }[] = [
  { nx: 0.31, ny: 0.968, w: 235 }, { nx: 0.25, ny: 0.892, w: 260 }, { nx: 0.49, ny: 0.884, w: 145 }, { nx: 0.23, ny: 0.836, w: 230 }, { nx: 0.62, ny: 0.916, w: 86 },
  { nx: 0.20, ny: 0.766, w: 255 }, { nx: 0.77, ny: 0.744, w: 125 }, { nx: 0.11, ny: 0.822, w: 110 },
  { nx: 0.59, ny: 0.642, w: 315 }, { nx: 0.85, ny: 0.618, w: 210 }, { nx: 0.45, ny: 0.692, w: 118 },
  { nx: 0.44, ny: 0.502, w: 235 }, { nx: 0.36, ny: 0.456, w: 215 }, { nx: 0.14, ny: 0.484, w: 220 }, { nx: 0.61, ny: 0.478, w: 84 }, { nx: 0.69, ny: 0.516, w: 54 }, { nx: 0.70, ny: 0.464, w: 54 },
  { nx: 0.87, ny: 0.290, w: 235 }, { nx: 0.14, ny: 0.314, w: 235 }, { nx: 0.87, ny: 0.376, w: 225 }, { nx: 0.44, ny: 0.368, w: 120 },
  { nx: 0.69, ny: 0.198, w: 320 }, { nx: 0.85, ny: 0.146, w: 205 }, { nx: 0.11, ny: 0.236, w: 195 }, { nx: 0.46, ny: 0.190, w: 112 },
  { nx: 0.10, ny: 0.068, w: 245 }, { nx: 0.90, ny: 0.068, w: 245 }, { nx: 0.50, ny: 0.062, w: 490 },
];

/**
 * Deterministic lush autumn forest scattering around the sweeping road.
 * Guarantees safe clearance from the road centerline, river, and all hero landmarks!
 */
function buildForestProps(): LayeredPropDef[] {
  const out: LayeredPropDef[] = [];
  let seed = 9601;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  const W = spline.width, H = spline.height;
  const minDistTo = (pts: [number, number][], nx: number, ny: number) => {
    const px = nx * W, py = ny * H;
    let best = 1e9;
    for (let i = 0; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] * W - px, pts[i][1] * H - py);
      if (d < best) best = d;
    }
    return best;
  };

  // Candidate grid with organic jitter from bottom (0.985) to top (0.015)
  for (let ny = 0.025; ny <= 0.982; ny += 0.0155) {
    for (let slot = 0; slot < 4; slot++) {
      const nx = 0.04 + (slot + 0.15 + rnd() * 0.7) * 0.23;
      const jny = ny + (rnd() - 0.5) * 0.011;
      // Keep clear of road (half-width 41px + node radius 48px + tree half-width ~70px -> >= 122px)
      if (minDistTo(ROAD_PTS, nx, jny) < 126) continue;
      // Keep clear of river & upper stream
      if (minDistTo(RIVER_PTS, nx, jny) < 92) continue;
      if (minDistTo(STREAM_AVOID, nx, jny) < 62) continue;
      // Keep clear of hero landmarks (v0.9.6 anchor list keeps the forest layout stable)
      let hitHero = false;
      for (const hp of HERO_AVOID) {
        const dx = (hp.nx - nx) * W;
        const dy = (hp.ny - jny) * H;
        const clear = hp.w * 0.56 + 44;
        if (Math.hypot(dx, dy) < clear) { hitHero = true; break; }
      }
      if (hitHero) continue;
      // Keep clear of already-placed trees so they cluster richly without stacking identically
      let hitTree = false;
      for (const tp of out) {
        const dx = (tp.nx - nx) * W;
        const dy = (tp.ny - jny) * H;
        if (Math.hypot(dx, dy) < 88) { hitTree = true; break; }
      }
      if (hitTree) continue;

      // Zone-aware autumn tree palette: warmer maple/gold below, deeper pine/fairy higher up
      const r = rnd();
      let key: string;
      if (jny < 0.26) {
        key = r < 0.55 ? "tree_pine_solo" : r < 0.80 ? "tree_red_solo" : "tree_gold_solo";
      } else if (jny < 0.56) {
        key = r < 0.36 ? "tree_red_solo" : r < 0.70 ? "tree_gold_solo" : "tree_pine_solo";
      } else {
        key = r < 0.42 ? "tree_gold_solo" : r < 0.78 ? "tree_red_solo" : "tree_pine_solo";
      }
      const w = Math.round(135 + rnd() * 58);
      out.push({
        key,
        nx: Math.round(nx * 10000) / 10000,
        ny: Math.round(jny * 10000) / 10000,
        w,
        flipX: rnd() < 0.5,
        layer: "landmark",
        shadow: true,
        sway: true,
        oy: 0.84,
      });
    }
  }
  // v0.9.7: explicit nudges so every scattered tree keeps clear breathing room from the road curb
  const OVERRIDES: Record<string, [number, number]> = {
    "0.5914,0.3397": [0.6064, 0.3421],
    "0.6201,0.4548": [0.6003, 0.4568],
    "0.8432,0.5403": [0.8661, 0.5422],
    "0.4136,0.6106": [0.4385, 0.6122],
  };
  for (const p of out) {
    const o = OVERRIDES[`${p.nx},${p.ny}`];
    if (o) { p.nx = o[0]; p.ny = o[1]; }
  }
  return out;
}

const GLOWS: LayeredGlowDef[] = [
  // Village archway lanterns & cottage windows
  { nx: 0.23, ny: 0.962, r: 90,  tint: 0xffb84a, aMin: 0.22, aMax: 0.52, speed: 2.3, phase: 0.2 },
  { nx: 0.39, ny: 0.962, r: 90,  tint: 0xffb84a, aMin: 0.22, aMax: 0.52, speed: 2.1, phase: 1.7 },
  { nx: 0.26, ny: 0.888, r: 120, tint: 0xffa838, aMin: 0.20, aMax: 0.46, speed: 1.8, phase: 0.9 },
  { nx: 0.23, ny: 0.834, r: 110, tint: 0xffa838, aMin: 0.18, aMax: 0.42, speed: 1.9, phase: 2.4 },
  // Watermill warm window
  { nx: 0.20, ny: 0.760, r: 105, tint: 0xffb040, aMin: 0.20, aMax: 0.46, speed: 1.7, phase: 1.1 },
  // Standing Stones pulsing arcane cyan-gold runes
  { nx: 0.59, ny: 0.635, r: 210, tint: 0x5ce8ff, aMin: 0.18, aMax: 0.52, speed: 1.4, phase: 0.0 },
  { nx: 0.59, ny: 0.642, r: 140, tint: 0xffd26a, aMin: 0.14, aMax: 0.38, speed: 2.1, phase: 1.6 },
  // Lantern Market warm golden glow
  { nx: 0.44, ny: 0.498, r: 150, tint: 0xffb648, aMin: 0.26, aMax: 0.56, speed: 2.2, phase: 0.4 },
  { nx: 0.36, ny: 0.452, r: 140, tint: 0xffb648, aMin: 0.24, aMax: 0.54, speed: 2.5, phase: 1.8 },
  { nx: 0.69, ny: 0.511, r: 110, tint: 0xffc85a, aMin: 0.30, aMax: 0.66, speed: 2.8, phase: 0.7 },
  { nx: 0.70, ny: 0.459, r: 110, tint: 0xffc85a, aMin: 0.30, aMax: 0.66, speed: 2.6, phase: 2.2 },
  // Abbey stained glass glow
  { nx: 0.70, ny: 0.186, r: 155, tint: 0xffaa44, aMin: 0.18, aMax: 0.46, speed: 1.5, phase: 1.2 },
  // Grand Causeway braziers
  { nx: 0.36, ny: 0.118, r: 105, tint: 0xffaa38, aMin: 0.30, aMax: 0.68, speed: 3.1, phase: 0.3 },
  { nx: 0.64, ny: 0.118, r: 105, tint: 0xffaa38, aMin: 0.30, aMax: 0.68, speed: 2.9, phase: 1.9 },
  { nx: 0.36, ny: 0.096, r: 105, tint: 0xffaa38, aMin: 0.30, aMax: 0.68, speed: 3.2, phase: 1.1 },
  { nx: 0.64, ny: 0.096, r: 105, tint: 0xffaa38, aMin: 0.30, aMax: 0.68, speed: 2.7, phase: 2.5 },
];

export const LAYERED_CH1: LayeredChapterDef = {
  chapter: 1,
  worldW: spline.width,
  worldH: spline.height,
  scale: 0.51,
  baseStrips: ["ch1_base_0", "ch1_base_1", "ch1_base_2"],
  propPrefix: "ch1_prop_",
  roadPoints: ROAD_PTS,
  nodePoints: NODE_PTS,
  riverPoints: RIVER_PTS,
  streamPoints: STREAM_PTS,
  props: [...HERO_PROPS, ...buildForestProps()],
  glows: GLOWS,
  waterfalls: [{ nx: 0.6120, ny: 0.3520, h: 100, w: 26 }],
  bossAura: { nx: 0.50, ny: 0.060, r: 380, tint: 0xff6e2e },
};

export const LAYERED_CHAPTERS: Record<number, LayeredChapterDef> = {
  1: LAYERED_CH1,
};
