/**
 * @module Options
 * @description Type definitions for map generation and display options.
 *
 * The options object stores user settings that control map generation,
 * display preferences, and entity configurations.
 */

/**
 * Burg (city/settlement) group configuration.
 * Groups define how burgs are categorized and displayed.
 */
export interface BurgGroup {
  /** Group identifier name (e.g., "capital", "city", "village") */
  name: string;

  /** Whether this group is currently active */
  active: boolean;

  /** Rendering order (higher = rendered on top) */
  order: number;

  /** Mark as default group for unmatched burgs */
  isDefault?: boolean;

  /** Minimum population threshold for this group */
  min?: number;

  /** Maximum population threshold for this group */
  max?: number;

  /** Population percentile threshold (e.g., 90 = top 10%) */
  percentile?: number;

  /** Required features for burgs in this group */
  features?: {
    capital?: boolean;
    citadel?: boolean;
    walls?: boolean;
    plaza?: boolean;
    port?: boolean;
    temple?: boolean;
  };

  /** Biome IDs where this group applies */
  biomes?: number[];

  /** Preview generator type for external map tools */
  preview?: "watabou-city" | "watabou-village" | "watabou-dwelling";
}

/**
 * Burg-related options.
 */
export interface BurgOptions {
  /** Burg group definitions for categorization */
  groups: BurgGroup[];
}

/**
 * Map options controlling generation and display.
 *
 * @example
 * // Access map year
 * const currentYear = options.year;
 *
 * // Find default burg group
 * const defaultGroup = options.burgs.groups.find(g => g.isDefault);
 */
export interface MapOptions {
  /**
   * Current year in the map's world timeline.
   * Used for generating historical events, campaigns, etc.
   */
  year: number;

  /**
   * Era name (e.g., "AD", "CE", "Age of Dragons").
   */
  era: string;

  /**
   * Short era name for compact display.
   */
  eraShort: string;

  /**
   * Burg (city) configuration options.
   */
  burgs: BurgOptions;

  /**
   * Military unit configuration.
   */
  military?: {
    types: MilitaryUnitType[];
  };

  /**
   * Style configuration for various map elements.
   */
  style?: Record<string, unknown>;

  /**
   * State labels display mode.
   */
  stateLabelsMode?: string;
}

/**
 * Military unit type configuration.
 */
export interface MilitaryUnitType {
  /** Unit type identifier */
  name: string;

  /** Display icon */
  icon: string;

  /** Base unit size */
  size: number;

  /** Unit strength multiplier */
  strength: number;
}

/**
 * Religion-related options.
 */
export interface ReligionOptions {
  /** Number of religions to generate */
  count: number;
}

/**
 * Biome data configuration.
 * Defines properties for each biome type.
 */
export interface BiomesData {
  /** Biome indices (0-12) */
  i: number[];

  /** Biome display names */
  name: string[];

  /** Biome colors (hex) */
  color: string[];

  /**
   * Biome determination matrix.
   * Maps temperature/precipitation combinations to biomes.
   */
  biomesMatrix: Uint8Array[];

  /** Habitability scores for each biome */
  habitability: number[];

  /** Icon density for relief rendering */
  iconsDensity: number[];

  /** Icon types for each biome */
  icons: string[][];

  /** Movement cost through each biome */
  cost: number[];
}
