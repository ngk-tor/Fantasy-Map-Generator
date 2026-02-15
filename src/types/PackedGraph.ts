/**
 * @module PackedGraph
 * @description Core data structure representing the map as a compressed Voronoi graph.
 *
 * The PackedGraph is the central data structure for the Fantasy Map Generator.
 * It contains all map entities (states, cultures, burgs, etc.) and cell-level
 * data (terrain, biomes, ownership, etc.).
 *
 * **Key Concepts:**
 * - **Cells**: Voronoi polygons forming the map grid. Each cell has properties like height, biome, owner.
 * - **Vertices**: Corner points shared by cells. Used for rendering borders and features.
 * - **Entities**: States, cultures, burgs, etc. stored in arrays where index = ID.
 *
 * **Index 0 Convention:**
 * Index 0 in entity arrays is reserved for "neutral" or placeholder entities:
 * - `pack.states[0]` = Neutrals (unassigned territory)
 * - `pack.cultures[0]` = Wildlands (no culture)
 * - `pack.burgs[0]` = Placeholder (no burg in cell)
 *
 * @example
 * // Get cell height
 * const height = pack.cells.h[cellId];
 *
 * // Check if cell is land (height >= 20)
 * const isLand = pack.cells.h[cellId] >= 20;
 *
 * // Get state owning a cell
 * const stateId = pack.cells.state[cellId];
 * const state = pack.states[stateId];
 *
 * // Iterate over cell neighbors
 * for (const neighborId of pack.cells.c[cellId]) {
 *   // process neighbor
 * }
 *
 * @see Grid - The initial coarse graph before packing
 * @see docs/architecture/GENERATION_PIPELINE.md - Generation order
 */

import type { Burg } from "../modules/burgs-generator";
import type { Culture } from "../modules/cultures-generator";
import type { PackedGraphFeature } from "../modules/features";
import type { Province } from "../modules/provinces-generator";
import type { Religion } from "../modules/religions-generator";
import type { River } from "../modules/river-generator";
import type { Route } from "../modules/routes-generator";
import type { State } from "../modules/states-generator";
import type { Zone } from "../modules/zones-generator";

/**
 * Typed array types used for memory-efficient cell data storage.
 * Different array types are chosen based on value ranges:
 * - Uint8Array: 0-255 (heights, biomes)
 * - Uint16Array: 0-65535 (cell IDs, feature IDs)
 * - Int8Array: -128 to 127 (distance field)
 */
type TypedArray =
  | Uint8Array
  | Uint16Array
  | Uint32Array
  | Int8Array
  | Int16Array
  | Float32Array
  | Float64Array;

/**
 * Cell data for the packed graph.
 * Each property is an array indexed by cell ID.
 */
export interface PackedCells {
  /**
   * Cell indices (0 to n-1).
   * The canonical identifier for each cell.
   * @example pack.cells.i.length // total number of cells
   */
  i: number[];

  /**
   * Neighboring cell indices for each cell.
   * Used for graph traversal and expansion algorithms.
   * @example pack.cells.c[cellId] // array of neighbor cell IDs
   * @example pack.cells.c[0].length // number of neighbors for cell 0
   */
  c: number[][];

  /**
   * Neighboring vertex indices for each cell.
   * Vertices form the polygon boundary of each cell.
   * @example pack.cells.v[cellId] // array of vertex IDs forming cell polygon
   */
  v: number[][];

  /**
   * Cell center points [x, y].
   * Used for distance calculations and positioning.
   * @example const [x, y] = pack.cells.p[cellId];
   */
  p: [number, number][];

  /**
   * Border cell flags.
   * True if cell touches the map edge.
   * @example if (pack.cells.b[cellId]) { /* cell is on map border *\/ }
   */
  b: boolean[];

  /**
   * Cell heights (elevation values 0-255).
   * **Critical threshold**: Values < 20 are water, >= 20 are land.
   * @example
   * const isWater = pack.cells.h[cellId] < 20;
   * const isLand = pack.cells.h[cellId] >= 20;
   * const isMountain = pack.cells.h[cellId] >= 67;
   */
  h: TypedArray;

  /**
   * Terrain type / distance field.
   * Indicates distance from coastline and terrain classification.
   *
   * **Positive values** (land):
   * - 1: Land coast (adjacent to water)
   * - 2: Near coast (1 cell inland)
   * - 3+: Inland (further from coast)
   *
   * **Negative values** (water):
   * - -1: Water coast (adjacent to land)
   * - -2: Shallow water
   * - -3 to -10: Deeper water
   *
   * @example
   * const isCoastal = pack.cells.t[cellId] === 1;
   * const isDeepWater = pack.cells.t[cellId] < -2;
   */
  t: TypedArray;

  /**
   * River ID passing through the cell.
   * 0 means no river. References `pack.rivers[riverId]`.
   * @example
   * if (pack.cells.r[cellId]) {
   *   const river = pack.rivers.find(r => r.i === pack.cells.r[cellId]);
   * }
   */
  r: TypedArray;

  /**
   * Feature ID for the cell.
   * References `pack.features[featureId]` to get island/lake/ocean info.
   * @example
   * const feature = pack.features[pack.cells.f[cellId]];
   * if (feature.type === "lake") { /* cell is in a lake *\/ }
   */
  f: TypedArray;

  /**
   * Water flux (river volume) at the cell.
   * Higher values indicate larger rivers.
   * Used for determining river width and burg type.
   * @example
   * const hasLargeRiver = pack.cells.fl[cellId] >= 100;
   */
  fl: TypedArray;

  /**
   * Cell suitability score for settlement.
   * Higher values = better location for cities.
   * Considers factors like terrain, resources, accessibility.
   */
  s: TypedArray;

  /**
   * Cell population (rural population units).
   * Urban population is stored in burg entities.
   */
  pop: TypedArray;

  /**
   * River confluence marker.
   * Non-zero if rivers merge at this cell.
   */
  conf: TypedArray;

  /**
   * Haven cell ID (adjacent water cell for harbors).
   * Points to the closest water cell for port cities.
   * @example
   * const havenCell = pack.cells.haven[cellId];
   * if (havenCell) { /* cell can have a port *\/ }
   */
  haven: TypedArray;

  /**
   * Reference to corresponding grid cell.
   * Maps packed cells back to original grid cells.
   */
  g: number[];

  /**
   * Culture ID assigned to the cell.
   * 0 = Wildlands (no culture). References `pack.cultures[cultureId]`.
   * @example
   * const culture = pack.cultures[pack.cells.culture[cellId]];
   */
  culture: number[];

  /**
   * Biome ID (0-12).
   * See Biome enum in enums.ts for values.
   * @example
   * const biomeName = biomesData.name[pack.cells.biome[cellId]];
   */
  biome: TypedArray;

  /**
   * Number of adjacent water cells (harbor potential).
   * 1 = single water neighbor (safe harbor).
   * Higher values = more exposed to water.
   */
  harbor: TypedArray;

  /**
   * Burg ID located in the cell.
   * 0 = no burg. References `pack.burgs[burgId]`.
   * @example
   * if (pack.cells.burg[cellId]) {
   *   const burg = pack.burgs[pack.cells.burg[cellId]];
   * }
   */
  burg: TypedArray;

  /**
   * Religion ID assigned to the cell.
   * References `pack.religions[religionId]`.
   */
  religion: TypedArray;

  /**
   * State ID owning the cell.
   * 0 = Neutrals (unclaimed). References `pack.states[stateId]`.
   * @example
   * const state = pack.states[pack.cells.state[cellId]];
   */
  state: number[];

  /**
   * Cell area in pixels squared.
   * Used for statistics and expansion costs.
   */
  area: TypedArray;

  /**
   * Province ID for the cell.
   * References `pack.provinces[provinceId]`.
   */
  province: TypedArray;

  /**
   * Route connections from this cell.
   * Structure: `routes[fromCell][toCell] = routeId`
   * @example
   * const routeToNeighbor = pack.cells.routes[cellId]?.[neighborId];
   */
  routes: Record<number, Record<number, number>>;
}

/**
 * Vertex data for the packed graph.
 * Vertices are the corner points shared between cells.
 */
export interface PackedVertices {
  /**
   * Vertex indices.
   */
  i: number[];

  /**
   * Three neighboring cells for each vertex.
   * In a Voronoi diagram, each vertex is shared by exactly 3 cells.
   * @example
   * const [cell1, cell2, cell3] = pack.vertices.c[vertexId];
   */
  c: [number, number, number][];

  /**
   * Neighboring vertex indices.
   * Used for tracing borders and coastlines.
   */
  v: number[][];

  /**
   * X coordinates for each vertex.
   */
  x: number[];

  /**
   * Y coordinates for each vertex.
   */
  y: number[];

  /**
   * Vertex points as [x, y] tuples.
   * @example const [x, y] = pack.vertices.p[vertexId];
   */
  p: [number, number][];
}

/**
 * Ice/glacier entity.
 */
export interface Ice {
  /** Ice ID */
  i: number;
  /** Cell ID */
  cell: number;
  /** Ice type: glacier or iceberg */
  type: "glacier" | "iceberg";
  /** Polygon points as SVG string or coordinate array */
  points: string | [number, number][];
  /** Optional offset for positioning */
  offset?: [number, number];
  /** Size multiplier */
  size?: number;
}

/**
 * Map marker entity.
 */
export interface Marker {
  /** Marker ID */
  i: number;
  /** X coordinate */
  x: number;
  /** Y coordinate */
  y: number;
  /** Cell ID */
  cell: number;
  /** Marker type */
  type: string;
  /** Icon identifier */
  icon: string;
  /** Display size */
  size?: number;
}

/**
 * The main packed graph data structure.
 *
 * Contains all map data in a compressed format optimized for rendering
 * and map operations.
 */
export interface PackedGraph {
  /**
   * Cell data indexed by cell ID.
   * Contains terrain, ownership, and geographic properties.
   */
  cells: PackedCells;

  /**
   * Vertex data for cell polygon corners.
   * Used for rendering borders, coastlines, and features.
   */
  vertices: PackedVertices;

  /**
   * River entities.
   * Index 0 may be placeholder.
   */
  rivers: River[];

  /**
   * Geographic features (islands, lakes, oceans).
   * Index 0 is placeholder (features are 1-indexed).
   */
  features: PackedGraphFeature[];

  /**
   * City/settlement entities.
   * Index 0 is placeholder (burgs are 1-indexed).
   */
  burgs: Burg[];

  /**
   * State/nation entities.
   * Index 0 is "Neutrals" (unclaimed territory).
   */
  states: State[];

  /**
   * Culture entities.
   * Index 0 is "Wildlands" (no culture).
   */
  cultures: Culture[];

  /**
   * Route/road entities.
   */
  routes: Route[];

  /**
   * Religion entities.
   * Index 0 is placeholder (no religion).
   */
  religions: Religion[];

  /**
   * Special zone entities.
   */
  zones: Zone[];

  /**
   * Map marker entities.
   */
  markers: Marker[];

  /**
   * Ice/glacier entities.
   */
  ice: Ice[];

  /**
   * Province entities (state subdivisions).
   */
  provinces: Province[];
}
