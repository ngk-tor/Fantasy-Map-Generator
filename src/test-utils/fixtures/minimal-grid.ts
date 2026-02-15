/**
 * @module minimal-grid
 * @description Creates a minimal valid Grid for testing.
 *
 * This fixture provides a small but complete Grid structure
 * suitable for unit testing modules that depend on grid data.
 *
 * The fixture contains:
 * - 9 cells in a 3x3 grid arrangement
 * - Matching heightmap with ocean and land
 * - Temperature and precipitation data
 *
 * @example
 * import { createMinimalGrid } from "../test-utils";
 *
 * const grid = createMinimalGrid();
 * expect(grid.cells.i.length).toBe(9);
 */

import type { Grid, GridCells, GridVertices } from "../../types/Grid";

/**
 * Creates a minimal Grid for testing.
 *
 * @returns A minimal but valid Grid structure
 */
export function createMinimalGrid(): Grid {
  const cells: GridCells = {
    i: [0, 1, 2, 3, 4, 5, 6, 7, 8],

    // Simple adjacency
    c: [
      [1, 3],
      [0, 2, 4],
      [1, 5],
      [0, 4, 6],
      [1, 3, 5, 7],
      [2, 4, 8],
      [3, 7],
      [4, 6, 8],
      [5, 7],
    ],

    // Vertex indices
    v: [
      [0, 1, 2, 3],
      [1, 4, 5, 2],
      [4, 6, 7, 5],
      [3, 2, 8, 9],
      [2, 5, 10, 8],
      [5, 7, 11, 10],
      [9, 8, 12, 13],
      [8, 10, 14, 12],
      [10, 11, 15, 14],
    ],

    // Border cells
    b: [true, true, true, true, false, true, true, true, true],

    // Heights: 0=water, 30=land
    h: new Uint8Array([0, 0, 0, 30, 30, 30, 30, 30, 0]),

    // Terrain type
    t: new Int8Array([-2, -1, -2, 1, 2, 1, 1, 1, -1]),

    // Feature IDs
    f: new Uint16Array([1, 1, 1, 2, 2, 2, 2, 2, 3]),

    // Temperature (roughly temperate)
    temp: new Int8Array([15, 15, 15, 12, 12, 12, 10, 10, 15]),

    // Precipitation
    prec: new Uint8Array([50, 50, 50, 60, 70, 60, 55, 65, 50]),
  };

  const vertices: GridVertices = {
    i: Array.from({ length: 16 }, (_, i) => i),
    c: Array.from({ length: 16 }, () => [0, 0, 0] as [number, number, number]),
    v: Array.from({ length: 16 }, () => []),
    p: Array.from(
      { length: 16 },
      (_, i) => [(i % 4) * 33, Math.floor(i / 4) * 33] as [number, number],
    ),
  };

  const points: [number, number][] = [
    [16, 16],
    [50, 16],
    [84, 16],
    [16, 50],
    [50, 50],
    [84, 50],
    [16, 84],
    [50, 84],
    [84, 84],
  ];

  return {
    cells,
    vertices,
    points,
    features: [
      0, // placeholder
      { i: 1, type: "ocean" as const, land: false, border: true },
      { i: 2, type: "island" as const, land: true, border: false },
      { i: 3, type: "lake" as const, land: false, border: false },
    ],
  };
}
