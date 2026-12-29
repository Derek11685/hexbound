import type { LayeredChapterDef } from "./layeredCh1";
import CH3_SPLINE from "./ch3_spline.json";

/**
 * Chapter 3 — Webwood Hollow (v3 unified hand-painted world, 768x9216 -> 3x 768x3072 WebP strips).
 * Single seamless mossy-forest painting with pixel-exact animated water shimmers, waterfall,
 * chimney smoke, waterwheel splash, lantern/campfire glows, arch depth bands, and Webwood atmosphere.
 */
export const LAYERED_CH3: LayeredChapterDef = {
  chapter: 3,
  worldW: 768,
  worldH: 9216,
  scale: 1,
  baseStrips: ["ch3_base_0", "ch3_base_1", "ch3_base_2"],
  propPrefix: "",
  roadPoints: CH3_SPLINE.roadPoints as [number, number][],
  nodePoints: CH3_SPLINE.nodePoints as [number, number][],
  // Lower woodland creek curving along the eastern forest edge past the ranger stilt-cabin
  riverPoints: [
    [0.935, 0.838],
    [0.865, 0.850],
    [0.775, 0.863],
    [0.745, 0.873],
    [0.825, 0.885],
    [0.920, 0.896],
    [0.975, 0.906],
  ],
  // Broken watermill brook flowing along the western bank under the gnarled living-root arch approach
  riverLowerPoints: [
    [0.035, 0.388],
    [0.135, 0.396],
    [0.215, 0.408],
    [0.265, 0.420],
    [0.345, 0.431],
    [0.405, 0.438],
  ],
  // Upper misty chasm waterfall feed & plunge stream on the eastern cliffside
  streamPoints: [
    [0.925, 0.125],
    [0.860, 0.135],
    [0.795, 0.146],
    [0.770, 0.184],
    [0.740, 0.195],
  ],
  props: [],
  // Ranger stilt-cabin stone chimneys for rising woodsmoke
  chimneys: [
    [0.735, 0.883],
    [0.818, 0.892],
  ],
  // Gentle splash & mist around the mossy broken waterwheel
  waterwheelSplash: { nx: 0.275, ny: 0.426, r: 44 },
  // Pixel-exact landmark glows (campfire, warm cabin windows, lanterns, menhir runes, waterfall mist, Hollow Tree nexus)
  glows: [
    // Entry timber watch-post hanging lantern
    { nx: 0.732, ny: 0.967, r: 36, tint: 0xffb848, aMin: 0.22, aMax: 0.46, speed: 2.3, phase: 0.3 },
    // Ranger stilt-cabin crackling campfire
    { nx: 0.545, ny: 0.927, r: 58, tint: 0xff8c28, aMin: 0.28, aMax: 0.62, speed: 3.1, phase: 0.0 },
    // Ranger stilt-cabin warm windows & porch lanterns
    { nx: 0.655, ny: 0.902, r: 34, tint: 0xffc458, aMin: 0.20, aMax: 0.44, speed: 1.9, phase: 0.8 },
    { nx: 0.545, ny: 0.904, r: 28, tint: 0xffb848, aMin: 0.18, aMax: 0.40, speed: 2.4, phase: 1.6 },
    { nx: 0.740, ny: 0.910, r: 30, tint: 0xffc052, aMin: 0.18, aMax: 0.42, speed: 2.0, phase: 2.2 },
    { nx: 0.862, ny: 0.908, r: 30, tint: 0xffc052, aMin: 0.18, aMax: 0.42, speed: 2.1, phase: 2.9 },
    { nx: 0.715, ny: 0.922, r: 26, tint: 0xffb444, aMin: 0.16, aMax: 0.38, speed: 2.5, phase: 0.5 },
    // Ruined mossy stone belfry & silk gazebo eerie twilight shimmer
    { nx: 0.680, ny: 0.525, r: 54, tint: 0x8ef5d4, aMin: 0.10, aMax: 0.26, speed: 1.2, phase: 1.1 },
    // Broken watermill brook mist shimmer
    { nx: 0.275, ny: 0.424, r: 48, tint: 0x70e8d8, aMin: 0.10, aMax: 0.26, speed: 1.4, phase: 1.9 },
    // Spider-menhir standing stones faint ancient rune glow
    { nx: 0.380, ny: 0.285, r: 50, tint: 0x92f0d0, aMin: 0.12, aMax: 0.30, speed: 1.3, phase: 0.7 },
    // Misty chasm waterfall plunge glow
    { nx: 0.765, ny: 0.180, r: 72, tint: 0x7ee8f0, aMin: 0.14, aMax: 0.34, speed: 1.3, phase: 1.4 },
    // Great Hollow Tree giant web nexus & silk cocoons
    { nx: 0.500, ny: 0.030, r: 88, tint: 0x9ef8d8, aMin: 0.18, aMax: 0.44, speed: 1.4, phase: 0.2 },
    { nx: 0.230, ny: 0.031, r: 34, tint: 0xc8b4ff, aMin: 0.14, aMax: 0.32, speed: 1.7, phase: 1.3 },
    { nx: 0.750, ny: 0.031, r: 40, tint: 0xc8b4ff, aMin: 0.14, aMax: 0.32, speed: 1.6, phase: 2.1 },
  ],
  waterfalls: [
    // Misty eastern chasm waterfall cascade (Strip 0 middle-right)
    { nx: 0.775, ny: 0.145, h: 420, w: 72 },
  ],
  bossAura: { nx: 0.500, ny: 0.048, r: 220, tint: 0x80f0c8 },
  // Trail dots pass UNDER both the living-root canopy arch and the entry timber watch-post rope arch
  archBands: [
    [0.386, 0.398],
    [0.955, 0.967],
  ],
};
