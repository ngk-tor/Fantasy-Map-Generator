/**
 * @module enums
 * @description Type-safe enumerations for common magic strings in the codebase.
 *
 * These enums replace magic strings with typed constants, providing better
 * autocomplete, compile-time checking, and documentation.
 */

/**
 * Geographic feature types.
 * Identifies whether a feature is land or water and its specific type.
 */
export type FeatureType = "ocean" | "lake" | "island";

/**
 * Feature group classifications.
 * More specific categorization of features based on size and characteristics.
 */
export type FeatureGroup =
  | "ocean" // Large water body touching map border
  | "sea" // Medium water body touching border
  | "gulf" // Small water body touching border
  | "continent" // Large land mass
  | "island" // Medium land mass
  | "isle" // Small land mass
  | "lake_island" // Island within a lake
  | "freshwater" // Lake with outlet
  | "salt" // Endorheic lake (no outlet, high evaporation)
  | "frozen" // Permanently frozen lake
  | "dry" // Seasonal/dry lake
  | "sinkhole" // Very small landlocked depression
  | "lava"; // Volcanic lake

/**
 * Biome identifiers.
 * Maps to indices in biomesData arrays.
 */
export enum Biome {
  HOT_DESERT = 0,
  COLD_DESERT = 1,
  SAVANNA = 2,
  GRASSLAND = 3,
  TROPICAL_SEASONAL_FOREST = 4,
  TEMPERATE_DECIDUOUS_FOREST = 5,
  TROPICAL_RAINFOREST = 6,
  TEMPERATE_RAINFOREST = 7,
  TAIGA = 8,
  TUNDRA = 9,
  GLACIER = 10,
  WETLAND = 11,
  TROPICAL_DRY_FOREST = 12,
}

/**
 * Culture types based on geographic/lifestyle characteristics.
 * Affects expansion costs and preferred terrain.
 */
export type CultureType =
  | "Generic" // No special terrain preferences
  | "Naval" // Prefers coastlines, low sea crossing penalty
  | "River" // Prefers river valleys
  | "Lake" // Prefers lake shores
  | "Nomadic" // Prefers grasslands/deserts, avoids forests
  | "Hunting" // Prefers forests, penalized in non-forest biomes
  | "Highland"; // Prefers mountains/hills, penalized on lowlands

/**
 * Burg (city) types based on geographic location.
 * Affects city characteristics and coat of arms generation.
 */
export type BurgType =
  | "Generic" // Standard inland city
  | "Naval" // Port city on sea coast
  | "River" // City on major river
  | "Lake" // City on lake shore
  | "Highland" // Mountain/hill city
  | "Nomadic" // Desert/grassland settlement
  | "Hunting"; // Forest settlement

/**
 * State government forms.
 * Determines naming conventions and diplomatic behavior.
 */
export type StateForm =
  | "Monarchy"
  | "Republic"
  | "Union"
  | "Theocracy"
  | "Anarchy";

/**
 * Specific government form names.
 * Used for full state names (e.g., "Kingdom of X", "Republic of X").
 */
export type StateFormName =
  // Monarchies
  | "Duchy"
  | "Grand Duchy"
  | "Principality"
  | "Kingdom"
  | "Empire"
  | "Khanate"
  | "Khaganate"
  | "Tsardom"
  | "Shogunate"
  | "Caliphate"
  | "Emirate"
  | "Despotate"
  | "Sultanate"
  | "Ulus"
  | "Horde"
  | "Satrapy"
  | "Beylik"
  | "Marches"
  | "Dominion"
  | "Protectorate"
  // Republics
  | "Republic"
  | "Federation"
  | "Trade Company"
  | "Most Serene Republic"
  | "Oligarchy"
  | "Tetrarchy"
  | "Triumvirate"
  | "Diarchy"
  | "Junta"
  | "Free City"
  | "City-state"
  // Unions
  | "Union"
  | "League"
  | "Confederation"
  | "United Kingdom"
  | "United Republic"
  | "United Provinces"
  | "Commonwealth"
  | "Heptarchy"
  // Theocracies
  | "Theocracy"
  | "Brotherhood"
  | "Thearchy"
  | "See"
  | "Holy State"
  | "Diocese"
  | "Bishopric"
  | "Eparchy"
  | "Exarchate"
  | "Patriarchate"
  | "Imamah"
  // Anarchies
  | "Free Territory"
  | "Council"
  | "Commune"
  | "Community";

/**
 * Diplomatic relationship types between states.
 */
export type DiplomaticStatus =
  | "x" // Self or undefined
  | "Ally" // Military alliance
  | "Friendly" // Positive relations
  | "Neutral" // No special relations
  | "Suspicion" // Negative but not hostile
  | "Rival" // Strong negative, potential for war
  | "Enemy" // At war
  | "Unknown" // No diplomatic contact
  | "Vassal" // Subordinate state
  | "Suzerain"; // Overlord state

/**
 * Religion types.
 * Determines expansion patterns and cultural integration.
 */
export type ReligionType =
  | "Folk" // Local/tribal beliefs
  | "Organized" // Structured religious institution
  | "Cult" // Mystery/secretive religion
  | "Heresy"; // Offshoot of another religion

/**
 * Religion expansion patterns.
 */
export type ReligionExpansion =
  | "culture" // Expands with culture
  | "state" // Expands with state (theocracy)
  | "global"; // Expands independently

/**
 * Route types for road/path networks.
 */
export type RouteType =
  | "roads" // Main roads
  | "trails" // Minor paths
  | "searoutes"; // Maritime routes

/**
 * Height thresholds for terrain classification.
 */
export const HeightThresholds = {
  /** Values below this are water */
  WATER_LEVEL: 20,
  /** Minimum height for hills */
  HILLS: 44,
  /** Minimum height for mountains */
  MOUNTAINS: 62,
  /** High mountains */
  HIGH_MOUNTAINS: 67,
} as const;

/**
 * Distance field values for terrain classification.
 */
export const DistanceField = {
  /** Deep inland (3+ cells from coast) */
  DEEPER_LAND: 3,
  /** Landlocked (2 cells from coast) */
  LANDLOCKED: 2,
  /** Land coast (1 cell from water) */
  LAND_COAST: 1,
  /** Unmarked cell */
  UNMARKED: 0,
  /** Water coast (1 cell from land) */
  WATER_COAST: -1,
  /** Deep water (2+ cells from land) */
  DEEP_WATER: -2,
} as const;
