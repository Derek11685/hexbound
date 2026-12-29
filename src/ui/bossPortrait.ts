import type Phaser from "phaser";

type Source = CanvasImageSource & { width: number; height: number };

// Focus and zoom keep each boss's face readable inside the circular crop.
const FRAMING: Record<string, { zoom: number; x: number; y: number }> = {
  boss_icon: { zoom: 1.08, x: 0.5, y: 0.48 },
  wyrm_icon: { zoom: 1.08, x: 0.53, y: 0.46 },
  // The full Widow artwork has room around her face to center it without gaps.
  widow_icon: { zoom: 540 / 280, x: 429 / 960, y: 276 / 540 },
  golem_icon: { zoom: 1.10, x: 0.5, y: 0.46 },
  witch_icon: { zoom: 1.08, x: 0.52, y: 0.48 },
  sphinx_icon: { zoom: 1.04, x: 0.5, y: 0.48 },
  kraken_icon: { zoom: 1.04, x: 0.5, y: 0.5 },
  lich_icon: { zoom: 1.15, x: 0.5, y: 0.44 },
};

export function bossPortraitTexture(scene: Phaser.Scene, key: string): string {
  const out = key + "__boss_circle";
  if (scene.textures.exists(out)) return out;
  const useFullWidow = key === "widow_icon" && scene.textures.exists("boss_widow");
  const src = scene.textures.get(useFullWidow ? "boss_widow" : key).getSourceImage() as Source;
  const size = 384;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const f = key === "widow_icon" && !useFullWidow ? { zoom: 1.08, x: 0.5, y: 0.54 } : FRAMING[key] ?? { zoom: 1.06, x: 0.5, y: 0.5 };
  const side = Math.min(src.width, src.height) / f.zoom;
  const sx = Math.max(0, Math.min(src.width - side, src.width * f.x - side / 2));
  const sy = Math.max(0, Math.min(src.height - side, src.height * f.y - side / 2));

  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
  ctx.clip();
  const bg = ctx.createRadialGradient(size / 2, size * 0.4, 0, size / 2, size / 2, size / 2);
  bg.addColorStop(0, "#49365d");
  bg.addColorStop(1, "#21162e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(src, sx, sy, side, side, 0, 0, size, size);
  scene.textures.addCanvas(out, canvas);
  return out;
}

/** Original gold map ring with its dark centre removed so the portrait can sit underneath it. */
export function bossRingTexture(scene: Phaser.Scene): string {
  const out = "iconbtn__boss_ring";
  if (scene.textures.exists(out)) return out;
  const src = scene.textures.get("iconbtn").getSourceImage() as Source;
  const size = 476;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(src, 0, 0, size, size);
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.37, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Preserve the original gold points that extend inward at the top and bottom.
  const unit = size / 36.8;
  const points: [number, number][][] = [
    [[0, -10.95], [1.65, -13], [-1.65, -13]],
    [[0, 11.45], [2.1, 13], [-2.1, 13]],
  ];
  for (const pts of points) {
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.beginPath();
    pts.forEach(([x, y], i) => i ? ctx.lineTo(x * unit, y * unit) : ctx.moveTo(x * unit, y * unit));
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(src, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  scene.textures.addCanvas(out, canvas);
  return out;
}
