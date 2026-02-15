/**
 * @module Grid
 * @description Type definitions for the initial coarse Voronoi graph.
 *
 * The Grid is created first during map generation and contains the initial
 * lower-resolution graph before it is packed into the more detailed PackedGraph.
 *
 * @see PackedGraph - The compressed version created from Grid
 * @see GENERATION_PIPELINE.md - Pipeline documentation
 */

import type { GridFeature } from "../modules/features";

/**
 * Typed array types used for grid cell data.
 * These provide memory-efficient storage for numeric cell properties.
 */
type GridTypedArray =
  | Uint8Array
  | Uint16Array
  | Uint32Array
  | Int8Array
  | Int16Array
  | Float32Array
  | Float64Array;

/**
 * Cell data for the initial grid graph.
 * Contains adjacency information and climate/terrain data.
 */
export interface GridCells {
  /**
   * Cell indices (0 to n-1).
   * Used as the canonical identifier for each cell.
   */
  i: number[];

  /**
   * Neighboring cell indices for each cell.
   * `c[cellId]` returns an array of adjacent cell indices.
   */
  c: number[][];

  /**
   * Neighboring vertex indices for each cell.
   * `v[cellId]` returns an array of vertex indices forming the cell polygon.
   */
  v: number[][];

  /**
   * Border cell flags.
   * `b[cellId]` is true if the cell touches the map edge.
   */
  b: boolean[];

  /**
   * Cell heights (elevation values 0-255).
   * Values 0-19 represent water, 20+ represent land.
   * Set during heightmap generation.
   */
  h: GridTypedArray;

  /**
   * Distance field / terrain type.
   * - Positive values: distance from coast (inland cells)
   * - Negative values: distance from coast (water cells)
   * - 0: unmarked
   */
  t: Int8Array;

  /**
   * Feature ID for each cell.
   * References `grid.features[featureId]` to get feature details.
   */
  f: Uint16Array;

  /**
   * Temperature values for each cell.
   * Typically ranges from -30 to +30 degrees (relative scale).
   */
  temp: Int8Array;

  /**
   * Precipitation values for each cell.
   * Higher values indicate more rainfall/moisture.
   */
  prec: Uint8Array;
}

/**
 * Vertex data for the grid graph.
 * Vertices are the corners of Voronoi cells.
 */
export interface GridVertices {
  /**
   * Vertex indices.
   */
  i: number[];

  /**
   * Neighboring cells for each vertex.
   * Each vertex is shared by exactly 3 cells in a Voronoi diagram.
   */
  c: [number, number, number][];

  /**
   * Neighboring vertex indices.
   */
  v: number[][];

  /**
   * Vertex points (x, y coordinates).
   */
  p: [number, number][];
}

/**
 * The initial coarse Voronoi graph structure.
 *
 * Created during the first stage of map generation from random or configured points.
 * Contains lower-resolution data that is later packed into PackedGraph.
 *
 * @example
 * // Accessing grid data
 * const cellHeight = grid.cells.h[cellId];
 * const neighbors = grid.cells.c[cellId];
 * const temperature = grid.cells.temp[cellId];
 */
export interface Grid {
  /**
   * Cell data including adjacency, heights, climate data.
   */
  cells: GridCells;

  /**
   * Vertex data for cell polygon corners.
   */
  vertices: GridVertices;

  /**
   * Original point array used to generate the Voronoi diagram.
   * Each point becomes the center of a cell.
   */
  points: [number, number][];

  /**
   * Geographic features identified at grid level.
   * Index 0 is a placeholder (features are 1-indexed).
   */
  features: (0 | GridFeature)[];
}
