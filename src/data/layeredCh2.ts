import spline from "./ch2_spline.json";
import type { LayeredChapterDef } from "./layeredCh1";

const ROAD_PTS = spline.roadPoints as [number, number][];
const NODE_PTS = spline.nodePoints as [number, number][];

export const LAYERED_CH2: LayeredChapterDef = {
  chapter: 2,
  worldW: 768,
  worldH: 9216,
  scale: 1,
  baseStrips: ["ch2_base_0", "ch2_base_1", "ch2_base_2"],
  propPrefix: "ch2_prop_",
  roadPoints: ROAD_PTS,
  nodePoints: NODE_PTS,
  riverPoints: [],
  streamPoints: [],
  chimneys: [
    [0.0850, 0.9160], // lower Frostgate chalet chimney
    [0.1450, 0.8760], // mid Frostgate chalet chimney
    [0.2450, 0.8480], // upper Frostgate chalet chimney
    [0.2350, 0.7420], // grand alpine blacksmith forge chimney
  ],
  // Unified seamless hand-painted alpine world — ZERO pasted static sprites
  props: [],
  glows: [
    // Frostgate Archway warm amber lanterns
    { nx: 0.3450, ny: 0.9660, r: 36, tint: 0xffc055, aMin: 0.20, aMax: 0.44, speed: 2.6, phase: 0.2 },
    { nx: 0.6050, ny: 0.9660, r: 36, tint: 0xffc055, aMin: 0.20, aMax: 0.44, speed: 2.8, phase: 1.1 },

    // Frostgate Harbor Village cozy chalet hearth windows
    { nx: 0.1650, ny: 0.9350, r: 44, tint: 0xffb644, aMin: 0.20, aMax: 0.42, speed: 2.2, phase: 0.5 },
    { nx: 0.1350, ny: 0.8960, r: 42, tint: 0xffb848, aMin: 0.20, aMax: 0.42, speed: 2.4, phase: 1.4 },
    { nx: 0.2450, ny: 0.8680, r: 46, tint: 0xffb644, aMin: 0.20, aMax: 0.42, speed: 2.3, phase: 2.1 },
    { nx: 0.3650, ny: 0.8520, r: 44, tint: 0xffb848, aMin: 0.20, aMax: 0.42, speed: 2.5, phase: 0.8 },

    // Steaming Stone Blacksmith Forge molten furnace & glowing blue Rune Wayshrine
    { nx: 0.2950, ny: 0.7740, r: 64, tint: 0xff9a2e, aMin: 0.28, aMax: 0.58, speed: 3.1, phase: 0.3 },
    { nx: 0.8050, ny: 0.8020, r: 58, tint: 0x60d8ff, aMin: 0.22, aMax: 0.52, speed: 1.6, phase: 1.2 },

    // Arched Stone-and-Ice Viaduct Bridge warm stone-pillar lanterns
    { nx: 0.3900, ny: 0.7060, r: 34, tint: 0xffc055, aMin: 0.20, aMax: 0.44, speed: 2.5, phase: 0.4 },
    { nx: 0.6000, ny: 0.7060, r: 34, tint: 0xffc055, aMin: 0.20, aMax: 0.44, speed: 2.7, phase: 1.5 },
    { nx: 0.3950, ny: 0.6780, r: 34, tint: 0xffc055, aMin: 0.20, aMax: 0.44, speed: 2.4, phase: 2.2 },
    { nx: 0.5950, ny: 0.6780, r: 34, tint: 0xffc055, aMin: 0.20, aMax: 0.44, speed: 2.6, phase: 0.9 },

    // Radiant Sapphire & Amethyst Crystal Caverns
    { nx: 0.1400, ny: 0.5900, r: 66, tint: 0xb078ff, aMin: 0.20, aMax: 0.48, speed: 1.5, phase: 0.3 },
    { nx: 0.1550, ny: 0.5480, r: 68, tint: 0xb880ff, aMin: 0.20, aMax: 0.48, speed: 1.7, phase: 1.6 },
    { nx: 0.7450, ny: 0.5780, r: 66, tint: 0x58d4ff, aMin: 0.18, aMax: 0.46, speed: 1.4, phase: 2.3 },
    { nx: 0.8550, ny: 0.5560, r: 58, tint: 0xb078ff, aMin: 0.18, aMax: 0.44, speed: 1.8, phase: 0.9 },
    { nx: 0.4850, ny: 0.5060, r: 56, tint: 0x9878ff, aMin: 0.18, aMax: 0.46, speed: 1.6, phase: 1.4 },
    { nx: 0.8900, ny: 0.5180, r: 62, tint: 0xb078ff, aMin: 0.18, aMax: 0.46, speed: 1.5, phase: 2.1 },

    // Astronomical Observatory Tower golden runes & glowing doorway
    { nx: 0.1950, ny: 0.4150, r: 56, tint: 0xffcc58, aMin: 0.22, aMax: 0.50, speed: 1.9, phase: 0.4 },
    { nx: 0.2850, ny: 0.4320, r: 48, tint: 0xffc048, aMin: 0.20, aMax: 0.46, speed: 2.1, phase: 1.5 },
    { nx: 0.3100, ny: 0.4560, r: 46, tint: 0xffb844, aMin: 0.22, aMax: 0.48, speed: 2.3, phase: 2.4 },

    // Geothermal Glacial Hot Springs turquoise shimmer
    { nx: 0.7850, ny: 0.4420, r: 68, tint: 0x48e8ff, aMin: 0.14, aMax: 0.34, speed: 1.2, phase: 0.7 },
    { nx: 0.7650, ny: 0.3880, r: 62, tint: 0x48e8ff, aMin: 0.14, aMax: 0.34, speed: 1.3, phase: 1.8 },

    // Towering Frozen Waterfall & Carved Ice Archway
    { nx: 0.7500, ny: 0.3080, r: 70, tint: 0x58e2ff, aMin: 0.16, aMax: 0.42, speed: 1.4, phase: 0.6 },
    { nx: 0.6100, ny: 0.2620, r: 52, tint: 0x70e8ff, aMin: 0.16, aMax: 0.40, speed: 1.5, phase: 1.9 },

    // Fallen Frost Giant Statues & Glowing Runic Monoliths
    { nx: 0.1450, ny: 0.1380, r: 54, tint: 0x58f0ff, aMin: 0.18, aMax: 0.44, speed: 1.5, phase: 0.5 },
    { nx: 0.8550, ny: 0.1400, r: 56, tint: 0x58f0ff, aMin: 0.18, aMax: 0.44, speed: 1.6, phase: 1.7 },
    { nx: 0.8800, ny: 0.2150, r: 48, tint: 0x58f0ff, aMin: 0.16, aMax: 0.40, speed: 1.4, phase: 2.5 },

    // Frost Dragon Citadel Summit Arena rune ring & twin braziers
    { nx: 0.5000, ny: 0.0486, r: 86, tint: 0x58f0ff, aMin: 0.24, aMax: 0.56, speed: 1.4, phase: 0.2 },
    { nx: 0.2350, ny: 0.0490, r: 42, tint: 0xffb848, aMin: 0.22, aMax: 0.48, speed: 2.4, phase: 1.1 },
    { nx: 0.7650, ny: 0.0490, r: 42, tint: 0xffb848, aMin: 0.22, aMax: 0.48, speed: 2.5, phase: 2.0 },
    { nx: 0.5000, ny: 0.0250, r: 64, tint: 0x60e8ff, aMin: 0.20, aMax: 0.48, speed: 1.6, phase: 0.8 },
  ],
  waterfalls: [
    // Towering Frozen Waterfall cascade on right cliff (Strip 0 lower right)
    { nx: 0.7550, ny: 0.2820, h: 360, w: 64 },
    // Geothermal hot spring terraced cascades (Strip 1 upper right)
    { nx: 0.8400, ny: 0.4050, h: 95, w: 28 },
  ],
  bossAura: { nx: 0.5000, ny: 0.0486, r: 230, tint: 0x38d8ff },
  // Arch/tunnel roofs the road passes under: trail dots are occluded in these ny bands
  archBands: [
    [0.2510, 0.2680], // Ice & rock waterfall archway between L71 and L72
    [0.9505, 0.9630], // Frostgate timber-and-stone archway between L41 and L42
  ],
};
