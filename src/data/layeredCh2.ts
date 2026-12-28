import spline from "./ch2_spline.json";
import type { LayeredChapterDef } from "./layeredCh1";

const ROAD_PTS = spline.roadPoints as [number, number][];
const NODE_PTS = spline.nodePoints as [number, number][];

export const LAYERED_CH2: LayeredChapterDef = {
  chapter: 2,
  worldW: 768,
  worldH: 9216,
  scale: 1,
  baseStrips: ["mapw2_0", "mapw2_1", "mapw2_2"],
  propPrefix: "ch2_prop_",
  roadPoints: ROAD_PTS,
  nodePoints: NODE_PTS,
  riverPoints: [],
  streamPoints: [],
  chimneys: [
    [0.1650, 0.8580], // left alpine village chalet chimney
    [0.8400, 0.8420], // right alpine village chalet chimney
    [0.1750, 0.6620], // mid-lower alpine cabin chimney
  ],
  // Unified seamless hand-painted alpine world — ZERO pasted static sprites
  props: [],
  glows: [
    // Wooden Entrance Archway central & side lanterns (warm amber flicker)
    { nx: 0.5150, ny: 0.9450, r: 44, tint: 0xffc055, aMin: 0.20, aMax: 0.44, speed: 2.6, phase: 0.2 },
    { nx: 0.2150, ny: 0.9550, r: 32, tint: 0xffb848, aMin: 0.16, aMax: 0.36, speed: 2.9, phase: 1.1 },
    { nx: 0.8150, ny: 0.9550, r: 32, tint: 0xffb848, aMin: 0.16, aMax: 0.36, speed: 2.7, phase: 2.0 },

    // Alpine Village cozy chalet windows (warm hearth glow)
    { nx: 0.2150, ny: 0.8750, r: 46, tint: 0xffb644, aMin: 0.20, aMax: 0.42, speed: 2.2, phase: 0.5 },
    { nx: 0.8250, ny: 0.8620, r: 48, tint: 0xffb848, aMin: 0.20, aMax: 0.42, speed: 2.4, phase: 1.4 },

    // Crystal Chasm & Rope Bridge glowing violet-cyan frost crystals
    { nx: 0.1250, ny: 0.5620, r: 62, tint: 0x70d8ff, aMin: 0.18, aMax: 0.46, speed: 1.5, phase: 0.3 },
    { nx: 0.8950, ny: 0.5800, r: 62, tint: 0xb080ff, aMin: 0.18, aMax: 0.44, speed: 1.7, phase: 1.6 },
    { nx: 0.1450, ny: 0.4850, r: 54, tint: 0x68d4ff, aMin: 0.16, aMax: 0.40, speed: 1.4, phase: 2.3 },
    { nx: 0.7850, ny: 0.4750, r: 50, tint: 0xb688ff, aMin: 0.16, aMax: 0.38, speed: 1.8, phase: 0.9 },

    // Ancient Stone Rune Tower golden runes & domed lantern windows
    { nx: 0.7250, ny: 0.4050, r: 52, tint: 0xffcc58, aMin: 0.22, aMax: 0.52, speed: 1.9, phase: 0.4 },
    { nx: 0.8350, ny: 0.4080, r: 46, tint: 0xffc64e, aMin: 0.20, aMax: 0.46, speed: 2.1, phase: 1.5 },
    { nx: 0.7900, ny: 0.3760, r: 40, tint: 0xffb844, aMin: 0.18, aMax: 0.40, speed: 2.5, phase: 2.4 },

    // Upper Glacier Pass shimmering ice-blue arch & crystal ridges
    { nx: 0.1800, ny: 0.3550, r: 64, tint: 0x58e2ff, aMin: 0.16, aMax: 0.42, speed: 1.3, phase: 0.7 },
    { nx: 0.4550, ny: 0.2320, r: 52, tint: 0x6ee8ff, aMin: 0.16, aMax: 0.40, speed: 1.6, phase: 1.8 },
    { nx: 0.7600, ny: 0.2280, r: 52, tint: 0x80dcff, aMin: 0.16, aMax: 0.38, speed: 1.5, phase: 2.7 },

    // Frost Arena Boss Summit cyan portal & glowing ice braziers
    { nx: 0.5000, ny: 0.0220, r: 78, tint: 0x58f0ff, aMin: 0.24, aMax: 0.56, speed: 1.4, phase: 0.2 },
    { nx: 0.2500, ny: 0.0320, r: 44, tint: 0x88e8ff, aMin: 0.20, aMax: 0.46, speed: 2.2, phase: 1.1 },
    { nx: 0.7500, ny: 0.0320, r: 44, tint: 0x88e8ff, aMin: 0.20, aMax: 0.46, speed: 2.4, phase: 2.0 },
  ],
  waterfalls: [],
  bossAura: { nx: 0.5000, ny: 0.0240, r: 220, tint: 0x38d8ff },
};
