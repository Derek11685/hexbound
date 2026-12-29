import Phaser from "phaser";

export interface InkBounds { x0: number; y0: number; x1: number; y1: number; }

/** Visible glyph bounds, including the stroke, in the text object's local units. */
export function textInk(t: Phaser.GameObjects.Text): InkBounds | null {
  const cv = t.canvas;
  if (!cv || !t.text || !cv.width || !cv.height || t.style.backgroundColor) return null;
  let data: Uint8ClampedArray;
  try { data = t.context.getImageData(0, 0, cv.width, cv.height).data; } catch { return null; }
  let x0 = cv.width, y0 = cv.height, x1 = -1, y1 = -1;
  for (let y = 0; y < cv.height; y++) {
    const row = y * cv.width * 4;
    for (let x = 0; x < cv.width; x++) {
      if (data[row + x * 4 + 3] > 96) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return {
    x0: x0 / cv.width * t.width, x1: (x1 + 1) / cv.width * t.width,
    y0: y0 / cv.height * t.height, y1: (y1 + 1) / cv.height * t.height,
  };
}

/**
 * Anchor text by its visible glyphs rather than the font's line box.
 * Preserves left/right/top anchors and follows later changes to dynamic labels.
 */
export function alignInk(t: Phaser.GameObjects.Text): Phaser.GameObjects.Text {
  const anyT = t as any;
  if (anyT.__alignInk || t.style.backgroundColor) return t;
  anyT.__alignInk = true;
  let ax = t.originX, ay = t.originY;
  const baseSetOrigin = t.setOrigin.bind(t);
  const baseUpdate = t.updateText.bind(t);
  let applying = false;

  const apply = () => {
    const ink = textInk(t);
    if (!ink || !t.width || !t.height) { baseSetOrigin(ax, ay); return; }
    const x = ink.x0 + (ink.x1 - ink.x0) * ax;
    const y = ink.y0 + (ink.y1 - ink.y0) * ay;
    baseSetOrigin(x / t.width, y / t.height);
  };
  t.setOrigin = ((x = 0.5, y = x) => {
    ax = x; ay = y;
    apply();
    return t;
  }) as typeof t.setOrigin;
  t.updateText = () => {
    if (!t.canvas || !t.context) return t;
    const result = baseUpdate();
    if (!applying) {
      applying = true;
      try { apply(); } finally { applying = false; }
    }
    return result;
  };
  apply();
  return t;
}

/** Apply optical text alignment to every label inside a modal or card, including nested containers. */
export function alignContainerText(root: Phaser.GameObjects.Container) {
  const walk = (o: Phaser.GameObjects.GameObject) => {
    if (o instanceof Phaser.GameObjects.Text) alignInk(o);
    else if (o instanceof Phaser.GameObjects.Container) o.list.forEach(walk);
  };
  root.list.forEach(walk);
}

/** Horizontal and vertical extents of a text object's visible glyphs relative to its parent. */
export function inkHeight(t: Phaser.GameObjects.Text): number {
  const ink = textInk(t);
  return (ink ? ink.y1 - ink.y0 : t.height) * Math.abs(t.scaleY);
}

export function inkWidth(t: Phaser.GameObjects.Text): number {
  const ink = textInk(t);
  return (ink ? ink.x1 - ink.x0 : t.width) * Math.abs(t.scaleX);
}

/**
 * Measured inner well of ui_panel (560 x 565), whose corner slices render at 0.34.
 * Top and bottom medallions reach farther inward than the plain rails.
 */
export function modalWell(py: number, pw: number, ph: number) {
  // Mirrors widgets.panel("panel") at PANEL_SCALE 0.18 (kept literal here to avoid an import cycle).
  const s = Math.min(0.18, pw / 224, ph / 224);
  return { top: py + 121 * s, bottom: py + ph - 107 * s, side: 80 * s, scale: s };
}

/** Distribute rows with equal clear gaps, including equal margins at the top and bottom of the inner well. */
export function stackRows(py: number, pw: number, ph: number, heights: number[], margin = 9): number[] {
  const well = modalWell(py, pw, ph);
  const total = heights.reduce((a, b) => a + b, 0);
  const available = well.bottom - well.top - total;
  const equal = available / (heights.length + 1);
  // Match the outer margins to the gaps between rows, while keeping a safe inset in dense dialogs.
  const outer = Math.max(margin, equal);
  const top = well.top + outer, bottom = well.bottom - outer;
  const gap = heights.length > 1 ? (bottom - top - total) / (heights.length - 1) : 0;
  let y = top;
  return heights.map((h) => { const c = y + h / 2; y += h + gap; return c; });
}

/** Inner area between the central medallions of the painted topbar frame. */
export function topbarWell(top: number, w: number, h: number, maxScale = 0.3) {
  const s = Math.min(maxScale, w / 244, h / 204);
  const a = top + 72 * s, b = top + h - 108 * s;
  return { top: a, bottom: b, center: (a + b) / 2 };
}

/** Evenly distribute visible items between two vertical bounds. */
export function distributeRows(top: number, bottom: number, heights: number[]): number[] {
  const gap = (bottom - top - heights.reduce((a, b) => a + b, 0)) / (heights.length + 1);
  let y = top + gap;
  return heights.map((h) => { const c = y + h / 2; y += h + gap; return c; });
}
