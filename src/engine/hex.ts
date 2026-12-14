// Flat-top hex grid in "odd-q" offset layout (odd columns shifted down).
// Columns are straight vertical lines, so gravity runs along one of the 3 hex axes.
export type Dir = readonly [number, number]; // cube delta (dx, dz)

/** The three match axes: vertical, down-right diagonal, up-right diagonal. */
export const AXES: readonly Dir[] = [[0, 1], [1, 0], [1, -1]];
/** All 6 neighbour directions in angular order (down, down-right, up-right, up, up-left, down-left). */
export const RING: readonly Dir[] = [[0, 1], [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1]];

export function toCube(c: number, r: number): [number, number] {
  return [c, r - (c - (c & 1)) / 2];
}
export function fromCube(x: number, z: number): [number, number] {
  return [x, z + (x - (x & 1)) / 2];
}
export function step(c: number, r: number, d: Dir, n = 1): [number, number] {
  const [x, z] = toCube(c, r);
  return fromCube(x + d[0] * n, z + d[1] * n);
}
export function hexDist(c1: number, r1: number, c2: number, r2: number): number {
  const [x1, z1] = toCube(c1, r1);
  const [x2, z2] = toCube(c2, r2);
  const y1 = -x1 - z1, y2 = -x2 - z2;
  return Math.max(Math.abs(x1 - x2), Math.abs(z1 - z2), Math.abs(y1 - y2));
}
export function areAdjacent(c1: number, r1: number, c2: number, r2: number): boolean {
  return hexDist(c1, r1, c2, r2) === 1;
}
/** Centre of a hex of circumradius s, relative to cell (0,0). */
export function hexPixel(c: number, r: number, s: number): { x: number; y: number } {
  return { x: s * 1.5 * c, y: s * Math.sqrt(3) * (r + 0.5 * (c & 1)) };
}
/** Angle (radians, screen space) of an axis, used to orient line-blaster visuals. */
export function axisAngle(a: number): number {
  const p = hexPixel(0, 0, 1);
  const [c, r] = step(0, 0, AXES[a]);
  const q = hexPixel(c, r, 1);
  return Math.atan2(q.y - p.y, q.x - p.x);
}
