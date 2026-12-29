import spline from "./ch1_spline.json";

export interface LayeredPropDef {
  key: string;
  nx: number;
  ny: number;
  w: number;
  angle?: number;
  flipX?: boolean;
  layer?: "underRoad" | "landmark" | "overRoad";
  shadow?: boolean;
  sway?: boolean;
  spinDegPerSec?: number;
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
  riverLowerPoints?: [number, number][];
  streamPoints: [number, number][];
  extraWaterPoints?: [number, number][][];
  chimneys?: [number, number][];
  waterwheelSplash?: { nx: number; ny: number; r: number };
  props: LayeredPropDef[];
  glows: LayeredGlowDef[];
  waterfalls: LayeredWaterfallDef[];
  bossAura?: { nx: number; ny: number; r: number; tint: number };
  /** Normalized [nyMin, nyMax] arch/tunnel roof bands where trail dots pass underneath and are occluded. */
  archBands?: [number, number][];
}

const ROAD_PTS = spline.roadPoints as [number, number][];
const NODE_PTS = spline.nodePoints as [number, number][];
const RIVER_UPPER_PTS = spline.riverPoints as [number, number][];
const RIVER_LOWER_PTS = ((spline as any).riverLowerPoints ?? []) as [number, number][];
const STREAM_PTS = spline.streamPoints as [number, number][];

export const LAYERED_CH1: LayeredChapterDef = {
  chapter: 1,
  worldW: 768,
  worldH: 9216,
  scale: 1,
  baseStrips: ["ch1_base_0", "ch1_base_1", "ch1_base_2"],
  propPrefix: "ch1_prop_",
  roadPoints: ROAD_PTS,
  nodePoints: NODE_PTS,
  riverPoints: RIVER_UPPER_PTS,
  riverLowerPoints: RIVER_LOWER_PTS,
  streamPoints: STREAM_PTS,
  chimneys: [
    [0.1442, 0.8690], // upper village cottage chimney
    [0.0494, 0.8920], // lower village cottage chimney
    [0.1521, 0.8020], // watermill chimney
    [0.1423, 0.5080], // lantern market tavern chimney
  ],
  waterwheelSplash: { nx: 0.3146, ny: 0.8380, r: 44 },
  // v0.9.7b: Unified seamless painting — ZERO pasted static building/tree/bridge/prop sprites!
  props: [],
  glows: [
    // Harvest Village cottage windows (warm hearth flicker)
    { nx: 0.2089, ny: 0.8836, r: 46, tint: 0xffb84a, aMin: 0.20, aMax: 0.42, speed: 2.3 },
    { nx: 0.1152, ny: 0.9055, r: 42, tint: 0xffb444, aMin: 0.18, aMax: 0.38, speed: 2.7, phase: 1.1 },

    // Watermill warm glowing window
    { nx: 0.1707, ny: 0.8163, r: 38, tint: 0xffc055, aMin: 0.20, aMax: 0.42, speed: 2.1, phase: 0.6 },

    // Standing Stones mystical cyan & gold runes
    { nx: 0.2949, ny: 0.6361, r: 58, tint: 0x56f0ff, aMin: 0.22, aMax: 0.52, speed: 1.6, phase: 0.2 },
    { nx: 0.1838, ny: 0.6415, r: 44, tint: 0x56f0ff, aMin: 0.18, aMax: 0.44, speed: 1.9, phase: 1.4 },
    { nx: 0.5219, ny: 0.6578, r: 42, tint: 0xffd066, aMin: 0.16, aMax: 0.38, speed: 1.7, phase: 2.3 },

    // Lantern Market warm hanging street lanterns & tavern windows
    { nx: 0.1598, ny: 0.5769, r: 44, tint: 0xffc24a, aMin: 0.22, aMax: 0.46, speed: 2.8, phase: 0.4 },
    { nx: 0.3334, ny: 0.5610, r: 48, tint: 0xffc44e, aMin: 0.22, aMax: 0.48, speed: 2.5, phase: 1.5 },
    { nx: 0.4564, ny: 0.5810, r: 44, tint: 0xffbe48, aMin: 0.20, aMax: 0.44, speed: 2.9, phase: 2.2 },
    { nx: 0.3845, ny: 0.5118, r: 42, tint: 0xffbc46, aMin: 0.18, aMax: 0.40, speed: 2.4, phase: 0.9 },

    // Overgrown Gothic Abbey Ruins stained-glass rose window (warm violet-amber pulse)
    { nx: 0.7426, ny: 0.1657, r: 86, tint: 0xd888ff, aMin: 0.24, aMax: 0.54, speed: 1.4, phase: 0.5 },
    { nx: 0.8436, ny: 0.1322, r: 48, tint: 0xc878ff, aMin: 0.16, aMax: 0.38, speed: 1.7, phase: 1.8 },

    // Thornwood Keep entrance braziers & gothic windows
    { nx: 0.3160, ny: 0.0592, r: 54, tint: 0xff9830, aMin: 0.28, aMax: 0.60, speed: 4.2, phase: 0.3 },
    { nx: 0.6460, ny: 0.0597, r: 54, tint: 0xff9830, aMin: 0.28, aMax: 0.60, speed: 4.5, phase: 1.9 },
    { nx: 0.4900, ny: 0.0326, r: 64, tint: 0xb866ff, aMin: 0.24, aMax: 0.56, speed: 1.5, phase: 0.8 },
    { nx: 0.3010, ny: 0.0532, r: 34, tint: 0xffaa44, aMin: 0.16, aMax: 0.34, speed: 3.1, phase: 1.2 },
    { nx: 0.7180, ny: 0.0546, r: 34, tint: 0xffaa44, aMin: 0.16, aMax: 0.34, speed: 3.4, phase: 2.6 },
  ],
  waterfalls: [
    // Tall sparkling cliffside waterfall cascading into turquoise plunge pool
    { nx: 0.7814, ny: 0.2980, w: 88, h: 520 },
  ],
  bossAura: { nx: 0.4950, ny: 0.0340, r: 220, tint: 0x7a42c8 },
};

export const LAYERED_CHAPTERS: Record<number, LayeredChapterDef> = {
  1: LAYERED_CH1,
};
