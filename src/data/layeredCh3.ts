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
    [0.9102, 0.8436],
    [0.9206, 0.8474],
    [0.9271, 0.8518],
    [0.9141, 0.8561],
    [0.8672, 0.8594],
    [0.7982, 0.8626],
    [0.7682, 0.8659],
    [0.7552, 0.8702],
    [0.7630, 0.8740],
    [0.7682, 0.8762],
    [0.8164, 0.8794],
    [0.8659, 0.8827],
    [0.8854, 0.8860],
    [0.9284, 0.8892],
    [0.9831, 0.8930],
  ],
  // Broken watermill brook flowing along the western bank beside the abandoned weaver's silk loom
  riverLowerPoints: [
    [0.0456, 0.3893],
    [0.1224, 0.3928],
    [0.1732, 0.3961],
    [0.1758, 0.3993],
    [0.1510, 0.4026],
    [0.1784, 0.4058],
    [0.2018, 0.4091],
    [0.2357, 0.4123],
    [0.2812, 0.4156],
    [0.3099, 0.4188],
    [0.3333, 0.4221],
    [0.3659, 0.4253],
    [0.3932, 0.4286],
    [0.3867, 0.4319],
    [0.3724, 0.4351],
    [0.3555, 0.4384],
    [0.3203, 0.4416],
    [0.2474, 0.4449],
    [0.2344, 0.4481],
    [0.1732, 0.4514],
    [0.1354, 0.4546],
    [0.1172, 0.4579],
    [0.0911, 0.4612],
    [0.0391, 0.4655],
  ],
  // Upper misty chasm waterfall feed & plunge stream on the eastern cliffside
  streamPoints: [
    [0.8958, 0.1264],
    [0.8945, 0.1291],
    [0.8867, 0.1356],
    [0.8581, 0.1389],
    [0.8385, 0.1432],
    [0.7943, 0.1487],
    [0.7852, 0.1552],
    [0.7760, 0.1617],
    [0.7604, 0.1649],
    [0.7448, 0.1693],
    [0.7487, 0.1758],
    [0.7396, 0.1812],
    [0.7396, 0.1855],
    [0.7253, 0.1888],
    [0.7174, 0.1921],
    [0.7096, 0.1953],
  ],
  // New brook beneath the L93–L94 timber bridge; the two visible sections stop at the bridge edges
  extraWaterPoints: [
    [[0.0195, 0.6484], [0.0781, 0.6514], [0.1367, 0.6547], [0.1953, 0.6581], [0.2539, 0.6611], [0.3125, 0.6647], [0.3516, 0.6666], [0.3841, 0.6678]],
    [[0.5924, 0.6762], [0.6315, 0.6780], [0.6836, 0.6803], [0.7357, 0.6832], [0.7878, 0.6864], [0.8398, 0.6902], [0.8919, 0.6929], [0.9440, 0.6947], [0.9831, 0.6955]],
  ],
  props: [],
  // Ranger stilt-cabin stone chimneys for rising woodsmoke
  chimneys: [
    [0.7396, 0.8802],
    [0.8125, 0.8930],
  ],
  // Gentle splash & mist around the mossy broken waterwheel
  waterwheelSplash: { nx: 0.3620, ny: 0.4378, r: 30 },
  // Pixel-exact landmark glows (campfire, warm cabin windows, lanterns, menhir runes, waterfall mist, Hollow Tree nexus)
  glows: [
    // Entry timber watch-post hanging lantern
    { nx: 0.7318, ny: 0.9684, r: 36, tint: 0xffb848, aMin: 0.22, aMax: 0.46, speed: 2.3, phase: 0.3 },
    // Ranger stilt-cabin crackling campfire
    { nx: 0.5508, ny: 0.9261, r: 58, tint: 0xff8c28, aMin: 0.28, aMax: 0.62, speed: 3.1, phase: 0.0 },
    // Ranger stilt-cabin warm windows & porch lanterns
    { nx: 0.6562, ny: 0.9022, r: 34, tint: 0xffc458, aMin: 0.20, aMax: 0.44, speed: 1.9, phase: 0.8 },
    { nx: 0.5482, ny: 0.9041, r: 28, tint: 0xffb848, aMin: 0.18, aMax: 0.40, speed: 2.4, phase: 1.6 },
    { nx: 0.7409, ny: 0.9102, r: 30, tint: 0xffc052, aMin: 0.18, aMax: 0.42, speed: 2.0, phase: 2.2 },
    { nx: 0.8607, ny: 0.9078, r: 30, tint: 0xffc052, aMin: 0.18, aMax: 0.42, speed: 2.1, phase: 2.9 },
    { nx: 0.7135, ny: 0.9185, r: 26, tint: 0xffb444, aMin: 0.16, aMax: 0.38, speed: 2.5, phase: 0.5 },
    // Ruined mossy stone belfry & silk gazebo eerie twilight shimmer
    { nx: 0.7135, ny: 0.5197, r: 54, tint: 0x8ef5d4, aMin: 0.10, aMax: 0.26, speed: 1.2, phase: 1.1 },
    // Broken watermill brook mist shimmer
    { nx: 0.3620, ny: 0.4378, r: 48, tint: 0x70e8d8, aMin: 0.10, aMax: 0.26, speed: 1.4, phase: 1.9 },
    // Spider-menhir standing stones faint ancient rune glow
    { nx: 0.3828, ny: 0.2772, r: 50, tint: 0x92f0d0, aMin: 0.12, aMax: 0.30, speed: 1.3, phase: 0.7 },
    // Misty chasm waterfall plunge glow
    { nx: 0.7227, ny: 0.1888, r: 72, tint: 0x7ee8f0, aMin: 0.14, aMax: 0.34, speed: 1.3, phase: 1.4 },
    // Great Hollow Tree giant web nexus & silk cocoons
    { nx: 0.5026, ny: 0.0293, r: 88, tint: 0x9ef8d8, aMin: 0.18, aMax: 0.44, speed: 1.4, phase: 0.2 },
    { nx: 0.2135, ny: 0.0369, r: 34, tint: 0xc8b4ff, aMin: 0.14, aMax: 0.32, speed: 1.7, phase: 1.3 },
    { nx: 0.7266, ny: 0.0321, r: 40, tint: 0xc8b4ff, aMin: 0.14, aMax: 0.32, speed: 1.6, phase: 2.1 },
  ],
  waterfalls: [
    // Misty eastern chasm waterfall cascade (Strip 0 middle-right)
    { nx: 0.7656, ny: 0.1655, h: 440, w: 54 },
  ],
  bossAura: { nx: 0.5026, ny: 0.0326, r: 220, tint: 0x80f0c8 },
  // Trail dots pass UNDER the entry timber watch-post rope arch; the former mid-map root arch was removed
  archBands: [
    [0.9555, 0.9615],
  ],
};
