/**
 * @module ai-chat-spatial
 * @description Spatial reasoning helpers for the AI chat system.
 *
 * Provides functions to analyze map geography, find regions by description,
 * and summarize spatial data for the LLM.
 */

import type { SpatialSummary } from "./ai-chat-types";

// Declare global variables used in this module
declare global {
  var graphWidth: number;
  var graphHeight: number;
  var pack: any; // PackedGraph
  var biomesData: { name: string[]; color: string[] };
  var distanceScale: number;
  var distanceUnitInput: HTMLInputElement;
  // findCell is declared canonically in src/types/global.ts; findGridCell and
  // findAll are assigned on window in src/utils but not ambiently typed.
  function findGridCell(x: number, y: number): number;
  function findAll(x: number, y: number, radius: number): number[];
}

/** One of the nine compass regions of the map (3×3 grid). */
export type Octant =
  | "north-west"
  | "north"
  | "north-east"
  | "west"
  | "center"
  | "east"
  | "south-west"
  | "south"
  | "south-east";

/**
 * Get a comprehensive spatial summary of the map for the LLM.
 * Divides the map into 4 quadrants and summarizes features in each.
 */
export function getSpatialSummary(): SpatialSummary {
  const quadrants = {
    nw: getQuadrantSummary(0, 0, graphWidth / 2, graphHeight / 2),
    ne: getQuadrantSummary(graphWidth / 2, 0, graphWidth, graphHeight / 2),
    sw: getQuadrantSummary(0, graphHeight / 2, graphWidth / 2, graphHeight),
    se: getQuadrantSummary(
      graphWidth / 2,
      graphHeight / 2,
      graphWidth,
      graphHeight,
    ),
  };

  return {
    quadrants,
    biomes: getBiomeDistribution(),
    landWaterRatio: getLandWaterRatio(),
    majorFeatures: getMajorFeatures(),
  };
}

/**
 * Get a text summary of a specific map quadrant.
 */
function getQuadrantSummary(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): string {
  // Find cells in this quadrant
  const cells = pack.cells.i.filter((i: number) => {
    const [x, y] = pack.cells.p[i];
    return x >= x1 && x < x2 && y >= y1 && y < y2;
  });

  if (cells.length === 0) return "Empty region";

  // Calculate dominant biome
  const biomes = new Map<number, number>();
  let landCells = 0;

  for (const i of cells) {
    if (pack.cells.h[i] >= 20) {
      landCells++;
      const biome = pack.cells.biome[i];
      biomes.set(biome, (biomes.get(biome) || 0) + 1);
    }
  }

  const waterCells = cells.length - landCells;
  const isMostlyWater = waterCells > landCells;

  // Find states in this quadrant
  const states = new Set<string>();
  for (const i of cells) {
    const stateId = pack.cells.state[i];
    if (stateId && pack.states[stateId] && !pack.states[stateId].removed) {
      states.add(pack.states[stateId].name);
    }
  }

  // Get dominant biome name
  let dominantBiome = "Ocean";
  if (landCells > 0) {
    let maxCount = 0;
    let maxBiome = 0;
    for (const [biome, count] of biomes) {
      if (count > maxCount) {
        maxCount = count;
        maxBiome = biome;
      }
    }
    dominantBiome = biomesData.name[maxBiome];
  }

  const terrainDesc = isMostlyWater
    ? "Mostly ocean"
    : `Land dominated by ${dominantBiome}`;

  const stateDesc =
    states.size > 0
      ? `States: ${Array.from(states).slice(0, 3).join(", ")}`
      : "Unclaimed land";

  return `${terrainDesc}. ${stateDesc}.`;
}

/**
 * Get biome distribution as percentages.
 */
function getBiomeDistribution(): Record<string, number> {
  const counts = new Map<number, number>();
  let totalLand = 0;

  for (const i of pack.cells.i) {
    if (pack.cells.h[i] >= 20) {
      const biome = pack.cells.biome[i];
      counts.set(biome, (counts.get(biome) || 0) + 1);
      totalLand++;
    }
  }

  const distribution: Record<string, number> = {};
  if (totalLand === 0) return distribution;

  for (const [id, count] of counts) {
    const name = biomesData.name[id];
    distribution[name] = Math.round((count / totalLand) * 100);
  }

  return distribution;
}

/**
 * Get percentage of map that is land.
 */
function getLandWaterRatio(): number {
  let land = 0;
  for (const h of pack.cells.h) {
    if (h >= 20) land++;
  }
  return Math.round((land / pack.cells.h.length) * 100);
}

/**
 * Get list of major geographical features.
 */
function getMajorFeatures(): string[] {
  const features: string[] = [];

  // Find major landmasses
  const islands = (pack.features as any[])
    .filter((f) => f.land && f.area > 0)
    .sort((a, b) => b.area - a.area)
    .slice(0, 3);

  if (islands.length > 0) {
    features.push(`Major landmasses: ${islands.length}`);
  }

  // Count states
  const states = pack.states.filter((s: any) => s.i && !s.removed).length;
  features.push(`${states} political states`);

  return features;
}

/**
 * Find a region matching a natural language description.
 * e.g., "northern coast", "mountains in the east", "desert"
 */
export function findRegionByDescription(
  description: string,
): { x: number; y: number; text: string } | null {
  const desc = description.toLowerCase();

  // Parse directions
  const isNorth = desc.includes("north");
  const isSouth = desc.includes("south");
  const isEast = desc.includes("east");
  const isWest = desc.includes("west");
  const isCenter = desc.includes("center") || desc.includes("middle");

  // Parse terrain types
  const isMountain = desc.includes("mountain") || desc.includes("high");
  const isForest = desc.includes("forest") || desc.includes("wood");
  const isDesert = desc.includes("desert") || desc.includes("sand");
  const isCoast =
    desc.includes("coast") || desc.includes("shore") || desc.includes("beach");
  const isIsland = desc.includes("island");
  const isWater =
    desc.includes("water") || desc.includes("ocean") || desc.includes("sea");

  // Score cells based on match
  let bestCellId = -1;
  let maxScore = -1;

  // Optimization: check a subset of cells randomly if total is huge
  const step = Math.ceil(pack.cells.i.length / 1000);

  for (let i = 0; i < pack.cells.i.length; i += step) {
    let score = 0;
    const [x, y] = pack.cells.p[i];
    const h = pack.cells.h[i];
    const biome = pack.cells.biome[i];
    const biomeName = biomesData.name[biome]
      ? biomesData.name[biome].toLowerCase()
      : "unknown";

    // Directional scoring
    if (isNorth && y < graphHeight * 0.3) score += 2;
    if (isSouth && y > graphHeight * 0.7) score += 2;
    if (isWest && x < graphWidth * 0.3) score += 2;
    if (isEast && x > graphWidth * 0.7) score += 2;
    if (
      isCenter &&
      x > graphWidth * 0.3 &&
      x < graphWidth * 0.7 &&
      y > graphHeight * 0.3 &&
      y < graphHeight * 0.7
    )
      score += 2;

    // Terrain scoring
    if (isMountain && h > 70) score += 3;
    if (isWater && h < 20) score += 3;

    // Biome scoring
    if (
      isForest &&
      (biomeName.includes("forest") || biomeName.includes("taiga"))
    )
      score += 3;
    if (isDesert && biomeName.includes("desert")) score += 3;

    // Feature scoring
    const isCoastalCell = pack.cells.t[i] === 1 || pack.cells.t[i] === -1; // Adjacent to water/land
    if (isCoast && isCoastalCell) score += 4;

    // Determine island (feature is land but small area)
    const fId = pack.cells.f[i];
    const feature = pack.features[fId];
    if (isIsland && feature && feature.land && feature.cells < 1000) score += 3;

    if (score > maxScore) {
      maxScore = score;
      bestCellId = i;
    }
  }

  if (bestCellId !== -1 && maxScore > 0) {
    const [x, y] = pack.cells.p[bestCellId];
    return {
      x: Math.round(x),
      y: Math.round(y),
      text: `Found region matching "${description}" at (${Math.round(x)}, ${Math.round(y)})`,
    };
  }

  return null;
}

/**
 * Describe what is at a specific coordinate.
 */
export function describeCoordinate(x: number, y: number): string {
  const cellId = findCell(x, y);

  if (cellId === undefined) return "Coordinates out of bounds.";

  const h = pack.cells.h[cellId];
  const biome = pack.cells.biome[cellId];
  const biomeName = biomesData.name[biome] || "Unknown Biome";
  const stateId = pack.cells.state[cellId];
  const state = pack.states[stateId];
  const cultureId = pack.cells.culture[cellId];
  const culture = pack.cultures[cultureId];
  const burgId = pack.cells.burg[cellId];
  const burg = pack.burgs[burgId];
  const riverId = pack.cells.r[cellId];
  const river = pack.rivers.find((r: any) => r.i === riverId);

  const parts = [];

  // Terrain
  if (h < 20) {
    parts.push(`Water (${h < 10 ? "Deep Ocean" : "Shelf Sea"})`);
  } else {
    let terrainType = "Land";
    if (h > 70) terrainType = "High Mountains";
    else if (h > 50) terrainType = "Mountains";
    else if (h > 40) terrainType = "Hills";
    else if (h < 25) terrainType = "Lowlands";
    parts.push(`${terrainType} (${biomeName})`);
  }

  // Political
  if (state && state.i && !state.removed) {
    parts.push(`Part of ${state.name} (state ${state.i})`);
    if (culture && culture.i) {
      parts.push(`(${culture.name} culture)`);
    }
  } else {
    parts.push("Unclaimed territory");
  }

  // Features
  if (burg && burg.i && !burg.removed) {
    parts.push(`Contains city: ${burg.name}`);
  }

  if (river) {
    parts.push(`River ${river.name || "unnamed"} flows here`);
  }

  // Nearest burg if none here
  if (!burgId && h >= 20) {
    // Find nearest burg
    const activeBurgs = pack.burgs.filter((b: any) => b.i && !b.removed);

    if (activeBurgs.length > 0) {
      // Find closest by simple distance
      let minDist = Infinity;
      let closest = activeBurgs[0];

      for (const b of activeBurgs) {
        const dist = (b.x - x) ** 2 + (b.y - y) ** 2;
        if (dist < minDist) {
          minDist = dist;
          closest = b;
        }
      }

      const dist = Math.sqrt(minDist);
      const distance = Math.round(dist * distanceScale);
      const unit = distanceUnitInput ? distanceUnitInput.value : "mi";

      parts.push(`Nearest city is ${closest.name} (${distance} ${unit} away)`);
    }
  }

  return `${parts.join(". ")}.`;
}

// ============================================================================
// SPATIAL RESOLUTION (text/entity → cells & coordinates)
//
// The model parses intent ("north-west", "next to river X", "between A and B");
// these deterministic helpers resolve that intent to concrete cells so the model
// never needs to emit raw coordinates.
// ============================================================================

const OCTANT_GRID: Octant[][] = [
  ["north-west", "north", "north-east"],
  ["west", "center", "east"],
  ["south-west", "south", "south-east"],
];

/** Classify a coordinate into one of the nine compass regions. */
export function classifyOctant(x: number, y: number): Octant {
  const col = x < graphWidth / 3 ? 0 : x < (2 * graphWidth) / 3 ? 1 : 2;
  const row = y < graphHeight / 3 ? 0 : y < (2 * graphHeight) / 3 ? 1 : 2;
  return OCTANT_GRID[row][col];
}

/**
 * Parse free-form direction phrasing ("NW", "top left", "northwest", "central")
 * into a canonical octant, or null when no direction is expressed.
 */
export function parseDirection(text: string): Octant | null {
  const t = (text || "").toLowerCase();

  // Abbreviations first — they would not match the cardinal word regexes.
  if (/\bnw\b|north[\s-]*west|upper[\s-]*left|top[\s-]*left/.test(t))
    return "north-west";
  if (/\bne\b|north[\s-]*east|upper[\s-]*right|top[\s-]*right/.test(t))
    return "north-east";
  if (/\bsw\b|south[\s-]*west|lower[\s-]*left|bottom[\s-]*left/.test(t))
    return "south-west";
  if (/\bse\b|south[\s-]*east|lower[\s-]*right|bottom[\s-]*right/.test(t))
    return "south-east";

  let v = "";
  let h = "";
  if (/north|top|upper/.test(t)) v = "north";
  else if (/south|bottom|lower/.test(t)) v = "south";
  if (/east|right/.test(t)) h = "east";
  else if (/west|left/.test(t)) h = "west";

  if (v && h) return `${v}-${h}` as Octant;
  if (v) return v as Octant;
  if (h) return h as Octant;
  if (/cent(er|re|ral)|middle/.test(t)) return "center";
  return null;
}

/** True when a state's octant satisfies a (possibly broader) target octant. */
function octantMatches(octant: Octant, target: Octant): boolean {
  if (octant === target) return true;
  const targetParts = target.split("-");
  const octantParts = octant.split("-");
  return targetParts.every((p) => octantParts.includes(p));
}

/**
 * States whose label pole falls in the given region. Data-returning inverse of
 * the prose-only quadrant summary. Accepts canonical octants or free phrasing.
 */
export function statesInRegion(
  direction: string,
): { id: number; name: string; pole: [number, number] }[] {
  const target = parseDirection(direction);
  if (!target) return [];

  return pack.states
    .filter((s: any) => s.i && !s.removed && Array.isArray(s.pole))
    .filter((s: any) =>
      octantMatches(classifyOctant(s.pole[0], s.pole[1]), target),
    )
    .map((s: any) => ({ id: s.i, name: s.name, pole: s.pole }));
}

export interface CellPick {
  cellId: number;
  x: number;
  y: number;
}

/** Deterministic argmax of suitability over a set of candidate cells. */
function bestLandCell(candidates: Iterable<number>): CellPick | null {
  let best = -1;
  let bestScore = -1;
  for (const c of candidates) {
    if (c < 0) continue; // skip the -1 border sentinel
    if (pack.cells.h[c] < 20) continue;
    if (pack.cells.burg[c]) continue;
    const s = pack.cells.s?.[c] ?? 0;
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }
  if (best < 0) return null;
  const [x, y] = pack.cells.p[best];
  return { cellId: best, x, y };
}

/**
 * Pick the most suitable land cell adjacent to a river's path — the river's own
 * path cells plus their neighbors, filtered to unoccupied land.
 */
export function pickCellNearRiver(riverId: number): CellPick | null {
  const river = (pack.rivers || []).find((r: any) => r.i === riverId);
  if (!river || !Array.isArray(river.cells)) return null;

  const candidates = new Set<number>();
  for (const c of river.cells) {
    if (c < 0) continue;
    candidates.add(c);
    for (const n of pack.cells.c[c] || []) candidates.add(n);
  }
  return bestLandCell(candidates);
}

/** Pick the most suitable unoccupied land cell adjacent to a burg. */
export function pickCellNearBurg(burgId: number): CellPick | null {
  const burg = pack.burgs[burgId];
  if (!burg || burg.cell === undefined) return null;
  return bestLandCell(pack.cells.c[burg.cell] || []);
}

/** Pick the most suitable unoccupied land cell inside a state's territory. */
export function pickCellInState(stateId: number): CellPick | null {
  const candidates: number[] = [];
  for (const i of pack.cells.i) {
    if (pack.cells.state[i] === stateId) candidates.push(i);
  }
  return bestLandCell(candidates);
}

export interface SnapResult extends CellPick {
  /** Pixel distance from the requested point to the snapped cell center. */
  distance: number;
}

/**
 * Snap a coordinate to the nearest unoccupied land cell within `maxRadius`
 * pixels. Returns distance 0 when the point already sits on a valid cell.
 */
export function snapToValidLand(
  x: number,
  y: number,
  maxRadius = 100,
): SnapResult | null {
  const direct = findCell(x, y);
  if (
    direct !== undefined &&
    pack.cells.h[direct] >= 20 &&
    !pack.cells.burg[direct]
  ) {
    const [dx, dy] = pack.cells.p[direct];
    return {
      cellId: direct,
      x: dx,
      y: dy,
      distance: Math.hypot(dx - x, dy - y),
    };
  }

  const candidates = findAll(x, y, maxRadius) || [];
  let best = -1;
  let bestD = Number.POSITIVE_INFINITY;
  for (const c of candidates) {
    if (pack.cells.h[c] < 20 || pack.cells.burg[c]) continue;
    const [cx, cy] = pack.cells.p[c];
    const d = (cx - x) ** 2 + (cy - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = c;
    }
  }
  if (best < 0) return null;
  const [bx, by] = pack.cells.p[best];
  return { cellId: best, x: bx, y: by, distance: Math.sqrt(bestD) };
}

export interface Corridor {
  from: { x: number; y: number };
  to: { x: number; y: number };
  fromCell: number;
  toCell: number;
}

/**
 * Endpoints for a ridge between two states: each state's pole pulled 25% inward
 * toward the midpoint (so the ridge avoids burying capitals/labels), mapped to
 * grid cells for `HeightmapGenerator.addRange`.
 */
export function corridorBetween(
  stateAId: number,
  stateBId: number,
): Corridor | null {
  const a = pack.states[stateAId];
  const b = pack.states[stateBId];
  if (!a?.pole || !b?.pole) return null;

  const [ax, ay] = a.pole;
  const [bx, by] = b.pole;
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const pull = 0.25;
  const from = { x: ax + (mx - ax) * pull, y: ay + (my - ay) * pull };
  const to = { x: bx + (mx - bx) * pull, y: by + (my - by) * pull };

  return {
    from,
    to,
    fromCell: findGridCell(from.x, from.y),
    toCell: findGridCell(to.x, to.y),
  };
}
