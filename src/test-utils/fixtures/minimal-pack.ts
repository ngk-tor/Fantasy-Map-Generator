/**
 * @module minimal-pack
 * @description Creates a minimal valid PackedGraph for testing.
 *
 * This fixture provides a small but complete PackedGraph structure
 * suitable for unit testing generation and rendering modules.
 *
 * The fixture contains:
 * - 9 cells in a 3x3 grid arrangement
 * - 1 ocean feature, 1 island feature, 1 lake feature
 * - 1 culture (plus wildlands at index 0)
 * - 1 state (plus neutrals at index 0)
 * - 1 burg (plus placeholder at index 0)
 *
 * @example
 * import { createMinimalPack } from "../test-utils";
 *
 * const pack = createMinimalPack();
 * expect(pack.cells.i.length).toBe(9);
 */

import type {
  PackedCells,
  PackedGraph,
  PackedVertices,
} from "../../types/PackedGraph";

/**
 * Creates a minimal PackedGraph for testing.
 *
 * @returns A minimal but valid PackedGraph structure
 */
export function createMinimalPack(): PackedGraph {
  // 9 cells in a 3x3 grid

  const cells: PackedCells = {
    i: [0, 1, 2, 3, 4, 5, 6, 7, 8],

    // Simple adjacency: each cell connects to its neighbors
    c: [
      [1, 3], // 0: top-left
      [0, 2, 4], // 1: top-center
      [1, 5], // 2: top-right
      [0, 4, 6], // 3: middle-left
      [1, 3, 5, 7], // 4: center
      [2, 4, 8], // 5: middle-right
      [3, 7], // 6: bottom-left
      [4, 6, 8], // 7: bottom-center
      [5, 7], // 8: bottom-right
    ],

    // Vertex indices (simplified)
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

    // Cell center points (100x100 grid)
    p: [
      [16, 16], // 0
      [50, 16], // 1
      [84, 16], // 2
      [16, 50], // 3
      [50, 50], // 4
      [84, 50], // 5
      [16, 84], // 6
      [50, 84], // 7
      [84, 84], // 8
    ],

    // Border cells
    b: [true, true, true, true, false, true, true, true, true],

    // Heights: 0=water, 30=land
    h: new Uint8Array([0, 0, 0, 30, 30, 30, 30, 30, 0]),

    // Terrain type: negative=water, positive=land distance
    t: new Int8Array([-2, -1, -2, 1, 2, 1, 1, 1, -1]),

    // River IDs (cell 4 has river 1)
    r: new Uint16Array([0, 0, 0, 0, 1, 0, 0, 0, 0]),

    // Feature IDs: 1=ocean, 2=island, 3=lake
    f: new Uint16Array([1, 1, 1, 2, 2, 2, 2, 2, 3]),

    // Water flux
    fl: new Uint16Array([0, 0, 0, 10, 50, 20, 5, 30, 0]),

    // Suitability scores
    s: new Uint8Array([0, 0, 0, 5, 10, 6, 4, 8, 0]),

    // Population
    pop: new Float32Array([0, 0, 0, 100, 500, 150, 80, 200, 0]),

    // Confluence
    conf: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0]),

    // Haven (water cell for harbor)
    haven: new Uint16Array([0, 0, 0, 1, 0, 2, 0, 8, 0]),

    // Harbor (adjacent water cells count)
    harbor: new Uint8Array([0, 0, 0, 1, 0, 1, 0, 1, 0]),

    // Grid cell reference
    g: [0, 1, 2, 3, 4, 5, 6, 7, 8],

    // Culture IDs
    culture: [0, 0, 0, 1, 1, 1, 1, 1, 0],

    // Biome IDs
    biome: new Uint8Array([0, 0, 0, 5, 5, 5, 5, 5, 0]),

    // Burg IDs
    burg: new Uint16Array([0, 0, 0, 0, 1, 0, 0, 0, 0]),

    // Religion IDs
    religion: new Uint16Array([0, 0, 0, 1, 1, 1, 1, 1, 0]),

    // State IDs
    state: [0, 0, 0, 1, 1, 1, 1, 1, 0],

    // Area
    area: new Uint16Array([100, 100, 100, 100, 100, 100, 100, 100, 100]),

    // Province IDs
    province: new Uint16Array([0, 0, 0, 1, 1, 1, 1, 1, 0]),

    // Routes
    routes: {},
  };

  const vertices: PackedVertices = {
    i: Array.from({ length: 16 }, (_, i) => i),
    c: Array.from({ length: 16 }, () => [0, 0, 0] as [number, number, number]),
    v: Array.from({ length: 16 }, () => []),
    x: Array.from({ length: 16 }, (_, i) => (i % 4) * 33),
    y: Array.from({ length: 16 }, (_, i) => Math.floor(i / 4) * 33),
    p: Array.from(
      { length: 16 },
      (_, i) => [(i % 4) * 33, Math.floor(i / 4) * 33] as [number, number],
    ),
  };

  return {
    cells,
    vertices,

    // Features
    features: [
      { i: 0, type: "ocean", cells: 0, vertices: [], shoreline: [] } as any,
      {
        i: 1,
        type: "ocean",
        cells: 3,
        group: "ocean",
        vertices: [0, 1, 4, 6],
        shoreline: [3, 5, 7],
      },
      {
        i: 2,
        type: "island",
        cells: 5,
        group: "island",
        vertices: [2, 3, 8, 9],
        shoreline: [1, 2, 8],
      },
      {
        i: 3,
        type: "lake",
        cells: 1,
        group: "freshwater",
        vertices: [11, 15],
        shoreline: [7],
      },
    ],

    // Rivers
    rivers: [
      { i: 0 } as any, // placeholder
      {
        i: 1,
        source: 3,
        mouth: 7,
        parent: 0,
        basin: 1,
        length: 50,
        discharge: 10,
        width: 0.5,
        widthFactor: 1,
        sourceWidth: 0.1,
        name: "Test River",
        type: "River",
        cells: [3, 4, 7],
      },
    ],

    // Burgs
    burgs: [
      { i: 0 } as any, // placeholder
      {
        i: 1,
        cell: 4,
        x: 50,
        y: 50,
        state: 1,
        culture: 1,
        name: "Test City",
        feature: 2,
        capital: 1,
        port: 0,
        population: 5,
        type: "Generic",
        citadel: true,
        walls: true,
        plaza: true,
        temple: true,
        shantyTown: false,
      },
    ],

    // States
    states: [
      { i: 0, name: "Neutrals" } as any, // neutrals
      {
        i: 1,
        name: "Test Kingdom",
        color: "#4287f5",
        capital: 1,
        center: 4,
        culture: 1,
        pole: [50, 50],
        form: "Monarchy",
        formName: "Kingdom",
        fullName: "Kingdom of Test",
        diplomacy: [],
        provinces: [1],
        neighbors: [],
        campaigns: [],
        military: [],
        alert: 0,
        expansionism: 1,
      },
    ],

    // Cultures
    cultures: [
      { i: 0, name: "Wildlands", base: 0, shield: "round" }, // wildlands
      {
        i: 1,
        name: "Testian",
        base: 1,
        center: 4,
        color: "#e6194b",
        type: "Generic",
        expansionism: 1,
        shield: "heater",
        code: "TS",
        origins: [0],
      },
    ],

    // Routes
    routes: [],

    // Religions
    religions: [
      { i: 0 } as any, // placeholder
      {
        i: 1,
        name: "Test Faith",
        type: "Organized" as const,
        expansion: "state" as const,
        center: 4,
        color: "#ffcc00",
        culture: 1,
      },
    ],

    // Zones
    zones: [],

    // Markers
    markers: [],

    // Ice
    ice: [],

    // Provinces
    provinces: [
      { i: 0 } as any, // placeholder
      {
        i: 1,
        state: 1,
        center: 4,
        burg: 1,
        name: "Test Province",
        formName: "Province",
        fullName: "Test Province",
        color: "#5299d3",
      },
    ],
  };
}
