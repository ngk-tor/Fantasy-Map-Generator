/**
 * @module mocks/spatial
 * @description Real (brute-force) spatial lookups for tests.
 *
 * The shared `setupGlobalMocks` leaves `findCell` unset (command tests stub it
 * to a fixed return). Spatial and resolution tests instead need genuine
 * coordinate→cell math so that placement, snapping, and corridor endpoints are
 * exercised for real. These implementations iterate the active `pack`/`grid`,
 * which is fine at fixture scale (tens of cells).
 */

function nearestCell(points: number[][], x: number, y: number): number {
  let best = -1;
  let bestD = Number.POSITIVE_INFINITY;
  for (let i = 0; i < points.length; i++) {
    const [px, py] = points[i];
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/**
 * Install brute-force `findCell`, `findGridCell`, and `findAll` over the current
 * global `pack`/`grid`. Call after assigning `globalThis.pack`.
 */
export function setupSpatialMocks(): void {
  const packPoints = () => (globalThis.pack?.cells?.p ?? []) as number[][];
  const gridPoints = () =>
    (globalThis.grid?.points ?? globalThis.pack?.cells?.p ?? []) as number[][];

  globalThis.findCell = ((x: number, y: number) =>
    nearestCell(packPoints(), x, y)) as typeof globalThis.findCell;

  globalThis.findGridCell = ((x: number, y: number) =>
    nearestCell(gridPoints(), x, y)) as typeof globalThis.findGridCell;

  globalThis.findAll = ((x: number, y: number, radius: number) => {
    const points = packPoints();
    const r2 = radius * radius;
    const out: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [px, py] = points[i];
      if ((px - x) ** 2 + (py - y) ** 2 <= r2) out.push(i);
    }
    return out;
  }) as typeof globalThis.findAll;

  // Several command paths reach for window.findCell.
  if (typeof (globalThis as any).window === "undefined") {
    (globalThis as any).window = {};
  }
  (globalThis as any).window.findCell = globalThis.findCell;
  (globalThis as any).window.findGridCell = globalThis.findGridCell;
  (globalThis as any).window.findAll = globalThis.findAll;
}
