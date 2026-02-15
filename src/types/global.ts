import type { Selection } from "d3";
import type { NameBase } from "../modules/names-generator";
import type { Grid } from "./Grid";
import type { BiomesData, MapOptions } from "./Options";
import type { PackedGraph } from "./PackedGraph";

declare global {
  /**
   * Random seed for reproducible map generation.
   * Used with Alea PRNG for deterministic results.
   */
  var seed: string;

  /**
   * Main compressed map data structure.
   * Contains all entity arrays and cell data.
   * @see PackedGraph
   */
  var pack: PackedGraph;

  /**
   * Initial coarse Voronoi graph.
   * Created first, then packed into `pack`.
   * @see Grid
   */
  var grid: Grid;

  /** Map height in pixels */
  var graphHeight: number;

  /** Map width in pixels */
  var graphWidth: number;

  /** Enable console.time performance logging */
  var TIME: boolean;

  /** Enable warning messages */
  var WARN: boolean;

  /** Enable error messages */
  var ERROR: boolean;

  /** Debug options for various features */
  var DEBUG: { stateLabels?: boolean; [key: string]: boolean | undefined };

  /**
   * Map generation and display options.
   * Contains user settings for generation, display, and entities.
   * @see MapOptions
   */
  var options: MapOptions;

  /** Heightmap generation templates */
  var heightmapTemplates: HeightmapTemplate[];

  /** Routes module instance */
  var Routes: any;
  var populationRate: number;
  var urbanDensity: number;
  var urbanization: number;
  var distanceScale: number;
  var nameBases: NameBase[];

  var pointsInput: HTMLInputElement;
  var culturesInput: HTMLInputElement;
  var culturesSet: HTMLSelectElement;
  var heightExponentInput: HTMLInputElement;
  var alertMessage: HTMLElement;
  var mapName: HTMLInputElement;
  var religionsNumber: HTMLInputElement;
  var distanceUnitInput: HTMLInputElement;

  var rivers: Selection<SVGElement, unknown, null, undefined>;
  var oceanLayers: Selection<SVGGElement, unknown, null, undefined>;
  var emblems: Selection<SVGElement, unknown, null, undefined>;
  var svg: Selection<SVGSVGElement, unknown, null, undefined>;
  var ice: Selection<SVGGElement, unknown, null, undefined>;
  var labels: Selection<SVGGElement, unknown, null, undefined>;
  var burgLabels: Selection<SVGGElement, unknown, null, undefined>;
  var burgIcons: Selection<SVGGElement, unknown, null, undefined>;
  var anchors: Selection<SVGGElement, unknown, null, undefined>;
  var terrs: Selection<SVGGElement, unknown, null, undefined>;
  var temperature: Selection<SVGGElement, unknown, null, undefined>;
  var markers: Selection<SVGGElement, unknown, null, undefined>;
  var defs: Selection<SVGDefsElement, unknown, null, undefined>;
  var coastline: Selection<SVGGElement, unknown, null, undefined>;
  var lakes: Selection<SVGGElement, unknown, null, undefined>;
  var getColorScheme: (scheme: string | null) => (t: number) => string;
  var getColor: (height: number, scheme: (t: number) => string) => string;
  var svgWidth: number;
  var svgHeight: number;
  var viewbox: Selection<SVGElement, unknown, null, undefined>;
  var routes: Selection<SVGElement, unknown, null, undefined>;
  /**
   * Biome configuration data.
   * Defines properties for each biome type including colors, habitability, and costs.
   */
  var biomesData: BiomesData;
  var COA: any;
  var notes: any[];
  var style: {
    burgLabels: { [key: string]: { [key: string]: string } };
    burgIcons: { [key: string]: { [key: string]: string } };
    anchors: { [key: string]: { [key: string]: string } };
    [key: string]: any;
  };

  var layerIsOn: (layerId: string) => boolean;
  var drawRoute: (route: any) => void;
  var invokeActiveZooming: () => void;
  var COArenderer: { trigger: (id: string, coa: any) => void };
  var FlatQueue: any;

  var tip: (
    message: string,
    autoHide?: boolean,
    type?: "info" | "warning" | "error",
  ) => void;
  var locked: (settingId: string) => boolean;
  var unlock: (settingId: string) => void;
  var $: (selector: any) => any;
  var scale: number;

  /** Find cell at given coordinates */
  var findCell: (
    x: number,
    y: number,
    radius?: number,
    graph?: PackedGraph,
  ) => number | undefined;

  /** Draw burg icon on map */
  var drawBurgIcon: (burg: import("../modules/burgs-generator").Burg) => void;

  /** Draw burg label on map */
  var drawBurgLabel: (burg: import("../modules/burgs-generator").Burg) => void;

  /** Remove burg icon from map */
  var removeBurgIcon: (burgId: number) => void;

  /** Remove burg label from map */
  var removeBurgLabel: (burgId: number) => void;
}

/**
 * Heightmap generation template.
 */
interface HeightmapTemplate {
  name: string;
  steps: HeightmapStep[];
}

/**
 * Single step in heightmap generation.
 */
interface HeightmapStep {
  type: string;
  [key: string]: unknown;
}
