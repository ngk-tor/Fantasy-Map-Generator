/**
 * @module spatial-pack
 * @description A richer PackedGraph fixture for spatial / resolution tests.
 *
 * The minimal pack has exactly one of each entity, so ambiguity, superlatives,
 * octants, and river-path placement are untestable against it. This fixture lays
 * out a 5×5 grid (25 cells) on a 100×100 coordinate space with:
 *
 * - 4 states: Avaria (NW), Avaland (NE — a deliberate near-collision with Avaria
 *   for fuzzy/substring tests), Belmora (SE, the largest by area), and Cresca
 *   (center, LOCKED).
 * - 2 named rivers: Ebro (a multi-cell path, incl. a -1 border sentinel) and
 *   Ebron (a near-collision name).
 * - Capitals + a town, one removed burg, one locked burg.
 *
 * Cell centers sit at (col*20+10, row*20+10), i.e. x/y ∈ {10,30,50,70,90}.
 * Tests should set graphWidth = graphHeight = 100 to match the octant thirds.
 *
 * @example
 * import { createSpatialPack } from "../test-utils";
 * globalThis.pack = createSpatialPack();
 * globalThis.graphWidth = globalThis.graphHeight = 100;
 */

import type { PackedGraph } from "../../types/PackedGraph";

const SIZE = 5;
const N = SIZE * SIZE; // 25

/** 4-neighbour adjacency for a cell in the SIZE×SIZE grid. */
function neighbors(i: number): number[] {
  const col = i % SIZE;
  const row = Math.floor(i / SIZE);
  const out: number[] = [];
  if (row > 0) out.push(i - SIZE);
  if (row < SIZE - 1) out.push(i + SIZE);
  if (col > 0) out.push(i - 1);
  if (col < SIZE - 1) out.push(i + 1);
  return out;
}

export function createSpatialPack(): PackedGraph {
  const i = Array.from({ length: N }, (_, k) => k);
  const p = i.map((k) => [
    (k % SIZE) * 20 + 10,
    Math.floor(k / SIZE) * 20 + 10,
  ]);
  const c = i.map(neighbors);

  // All land (h=30) except two water cells used for snap tests: cell 2 and 22.
  const h = new Uint8Array(N).fill(30);
  h[2] = 5;
  h[22] = 5;

  // State assignment (index 0 = neutral). See module doc for the layout.
  const state = new Array<number>(N).fill(0);
  for (const k of [0, 1, 5, 6]) state[k] = 1; // Avaria  (NW)
  for (const k of [3, 4, 8, 9]) state[k] = 2; // Avaland (NE)
  for (const k of [18, 19, 23, 24]) state[k] = 3; // Belmora (SE)
  for (const k of [11, 12, 13]) state[k] = 4; // Cresca  (center)

  // Suitability — varied so bestLandCell() argmax is deterministic.
  const s = new Uint8Array(N).fill(5);
  s[7] = 9; // best neighbour of the Ebro path
  s[6] = 8;
  s[1] = 7; // best neighbour of Avaria's capital cell (0)

  // River raster.
  const r = new Uint16Array(N).fill(0);
  for (const k of [10, 11, 12, 13, 14]) r[k] = 1; // Ebro
  for (const k of [16, 17]) r[k] = 2; // Ebron

  // Burg raster.
  const burgCells = new Uint16Array(N).fill(0);
  burgCells[0] = 1; // Korin (Avaria capital)
  burgCells[3] = 2; // Avani (Avaland capital)
  burgCells[24] = 3; // Belheim (Belmora capital)
  burgCells[6] = 4; // Riverton (town)
  burgCells[19] = 6; // Lockton (locked)

  const cells = {
    i,
    c,
    v: i.map(() => [0, 0, 0, 0]),
    p,
    b: i.map((k) => k % SIZE === 0 || k % SIZE === SIZE - 1),
    h,
    t: new Int8Array(N).fill(1),
    r,
    f: new Uint16Array(N).fill(1),
    fl: new Uint16Array(N).fill(0),
    s,
    pop: new Float32Array(N).fill(10),
    conf: new Uint8Array(N).fill(0),
    haven: new Uint16Array(N).fill(0),
    harbor: new Uint8Array(N).fill(0),
    g: i.slice(),
    culture: new Array<number>(N).fill(1),
    biome: new Uint8Array(N).fill(4),
    burg: burgCells,
    religion: new Uint16Array(N).fill(1),
    state,
    area: new Uint16Array(N).fill(100),
    province: new Uint16Array(N).fill(0),
    routes: {},
  } as any;

  const vertices = {
    i: [],
    c: [],
    v: [],
    x: [],
    y: [],
    p: [],
  } as any;

  return {
    cells,
    vertices,
    features: [
      { i: 0 } as any,
      { i: 1, type: "ocean", land: false, cells: 2, area: 200 },
      { i: 2, type: "island", land: true, cells: 23, area: 2300 },
    ],
    rivers: [
      { i: 0 } as any, // placeholder
      {
        i: 1,
        source: 10,
        mouth: 14,
        parent: 0,
        basin: 1,
        length: 80,
        discharge: 20,
        width: 0.6,
        name: "Ebro",
        type: "River",
        // includes a -1 border sentinel that placement must skip
        cells: [10, 11, 12, 13, 14, -1],
      },
      {
        i: 2,
        source: 16,
        mouth: 17,
        parent: 0,
        basin: 2,
        length: 30,
        discharge: 8,
        width: 0.3,
        name: "Ebron",
        type: "Stream",
        cells: [16, 17],
      },
    ],
    burgs: [
      { i: 0 } as any, // placeholder
      {
        i: 1,
        cell: 0,
        x: 10,
        y: 10,
        state: 1,
        culture: 1,
        name: "Korin",
        feature: 1,
        capital: 1,
        port: 0,
        population: 5,
        type: "Generic",
      },
      {
        i: 2,
        cell: 3,
        x: 70,
        y: 10,
        state: 2,
        culture: 1,
        name: "Avani",
        feature: 1,
        capital: 1,
        port: 0,
        population: 4,
        type: "Generic",
      },
      {
        i: 3,
        cell: 24,
        x: 90,
        y: 90,
        state: 3,
        culture: 1,
        name: "Belheim",
        feature: 1,
        capital: 1,
        port: 0,
        population: 8,
        type: "Generic",
      },
      {
        i: 4,
        cell: 6,
        x: 30,
        y: 30,
        state: 1,
        culture: 1,
        name: "Riverton",
        feature: 1,
        capital: 0,
        port: 0,
        population: 2,
        type: "Generic",
      },
      {
        i: 5,
        cell: 0,
        x: 0,
        y: 0,
        state: 0,
        culture: 1,
        name: "Ghosttown",
        capital: 0,
        port: 0,
        population: 1,
        removed: true,
      },
      {
        i: 6,
        cell: 19,
        x: 90,
        y: 70,
        state: 3,
        culture: 1,
        name: "Lockton",
        feature: 1,
        capital: 0,
        port: 0,
        population: 3,
        type: "Generic",
        lock: true,
      },
    ],
    states: [
      { i: 0, name: "Neutrals" } as any,
      {
        i: 1,
        name: "Avaria",
        color: "#4287f5",
        capital: 1,
        center: 0,
        culture: 1,
        pole: [20, 20], // NW
        form: "Monarchy",
        formName: "Kingdom",
        fullName: "Kingdom of Avaria",
        area: 400,
        cells: 4,
        burgs: 2,
        lock: false,
      },
      {
        i: 2,
        name: "Avaland",
        color: "#42f560",
        capital: 2,
        center: 3,
        culture: 1,
        pole: [70, 20], // NE
        form: "Republic",
        formName: "Republic",
        fullName: "Republic of Avaland",
        area: 300,
        cells: 4,
        burgs: 1,
        lock: false,
      },
      {
        i: 3,
        name: "Belmora",
        color: "#f54242",
        capital: 3,
        center: 24,
        culture: 1,
        pole: [80, 80], // SE
        form: "Monarchy",
        formName: "Kingdom",
        fullName: "Kingdom of Belmora",
        area: 800, // largest
        cells: 4,
        burgs: 2,
        lock: false,
      },
      {
        i: 4,
        name: "Cresca",
        color: "#f5d142",
        capital: 0,
        center: 12,
        culture: 1,
        pole: [50, 50], // center
        form: "Theocracy",
        formName: "Theocracy",
        fullName: "Holy State of Cresca",
        area: 200,
        cells: 3,
        burgs: 0,
        lock: true,
      },
    ],
    cultures: [
      { i: 0, name: "Wildlands", base: 0, shield: "round" },
      {
        i: 1,
        name: "Avarian",
        base: 1,
        center: 0,
        color: "#e6194b",
        type: "Generic",
        shield: "heater",
        code: "AV",
        origins: [0],
      },
      {
        i: 2,
        name: "Belmoran",
        base: 1,
        center: 24,
        color: "#3cb44b",
        type: "Generic",
        shield: "heater",
        code: "BM",
        origins: [0],
      },
    ],
    routes: [],
    religions: [
      { i: 0 } as any,
      {
        i: 1,
        name: "Avarian Faith",
        type: "Organized" as const,
        expansion: "state" as const,
        center: 0,
        color: "#ffcc00",
        culture: 1,
      },
      {
        i: 2,
        name: "Old Belief",
        type: "Folk" as const,
        expansion: "culture" as const,
        center: 24,
        color: "#00ccff",
        culture: 2,
      },
    ],
    zones: [],
    markers: [],
    ice: [],
    provinces: [{ i: 0 } as any],
  } as unknown as PackedGraph;
}
