/**
 * @module mocks/globals
 * @description Mocks for global variables used throughout the codebase.
 *
 * Provides setup and teardown functions for mocking global state
 * in unit tests. Includes mocks for DOM elements, D3 selections,
 * and utility functions.
 *
 * @example
 * import { setupGlobalMocks, resetGlobalMocks } from "../test-utils";
 *
 * beforeEach(() => {
 *   setupGlobalMocks();
 * });
 *
 * afterEach(() => {
 *   resetGlobalMocks();
 * });
 */

/**
 * Stored original global values for restoration.
 */
const originalValues: Record<string, unknown> = {};

/**
 * Mock D3 selection that does nothing.
 */
function createMockSelection() {
  const selection: Record<string, unknown> = {};

  const methods = [
    "select",
    "selectAll",
    "append",
    "remove",
    "attr",
    "style",
    "html",
    "text",
    "each",
    "data",
    "enter",
    "exit",
    "join",
    "on",
    "call",
    "node",
    "empty",
  ];

  for (const method of methods) {
    selection[method] = (..._args: unknown[]) => selection;
  }

  selection.empty = () => false;
  selection.node = () => null;

  return selection;
}

/**
 * Sets up mock global variables for testing.
 *
 * Call this in `beforeEach` to prepare the test environment.
 * Mocks DOM elements, D3 selections, and utility functions.
 */
export function setupGlobalMocks(): void {
  // Store originals
  originalValues.TIME = globalThis.TIME;
  originalValues.WARN = globalThis.WARN;
  originalValues.ERROR = globalThis.ERROR;
  originalValues.DEBUG = globalThis.DEBUG;

  // Debug flags (disable logging in tests)
  globalThis.TIME = false;
  globalThis.WARN = false;
  globalThis.ERROR = false;
  globalThis.DEBUG = {};

  // Dimensions
  globalThis.graphWidth = 100;
  globalThis.graphHeight = 100;
  globalThis.svgWidth = 100;
  globalThis.svgHeight = 100;
  globalThis.scale = 1;

  // Mock D3 selections
  const mockSelection = createMockSelection();
  globalThis.svg = mockSelection as any;
  globalThis.viewbox = mockSelection as any;
  globalThis.defs = mockSelection as any;
  globalThis.rivers = mockSelection as any;
  globalThis.lakes = mockSelection as any;
  globalThis.coastline = mockSelection as any;
  globalThis.oceanLayers = mockSelection as any;
  globalThis.labels = mockSelection as any;
  globalThis.burgLabels = mockSelection as any;
  globalThis.burgIcons = mockSelection as any;
  globalThis.anchors = mockSelection as any;
  globalThis.markers = mockSelection as any;
  globalThis.emblems = mockSelection as any;
  globalThis.ice = mockSelection as any;
  globalThis.temperature = mockSelection as any;
  globalThis.terrs = mockSelection as any;
  globalThis.routes = mockSelection as any;

  // Mock DOM elements
  globalThis.pointsInput = { value: "10000", dataset: { cells: 10000 } } as any;
  globalThis.culturesInput = { value: "10" } as any;
  globalThis.culturesSet = {
    value: "european",
    selectedOptions: [{ dataset: { max: "15" } }],
  } as any;
  globalThis.heightExponentInput = { value: "2" } as any;
  globalThis.alertMessage = { innerHTML: "" } as any;
  globalThis.mapName = { value: "Test Map" } as any;
  globalThis.religionsNumber = { value: "5" } as any;
  globalThis.distanceUnitInput = { value: "km" } as any;

  // Mock utility functions
  globalThis.layerIsOn = () => true;
  globalThis.tip = () => {};
  globalThis.locked = () => false;
  globalThis.unlock = () => {};
  globalThis.$ = (_selector: string) => ({
    dialog: () => {},
    val: () => "",
  });
  globalThis.invokeActiveZooming = () => {};
  globalThis.drawRoute = () => {};

  // Mock color functions
  globalThis.getColorScheme = () => (t: number) =>
    `rgb(${Math.floor(t * 255)}, 0, 0)`;
  globalThis.getColor = (height: number) =>
    `rgb(${height}, ${height}, ${height})`;

  // Mock biomes data
  globalThis.biomesData = {
    i: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    name: [
      "Marine",
      "Hot desert",
      "Cold desert",
      "Savanna",
      "Grassland",
      "Tropical seasonal forest",
      "Temperate deciduous forest",
      "Tropical rainforest",
      "Temperate rainforest",
      "Taiga",
      "Tundra",
      "Glacier",
      "Wetland",
    ],
    color: [
      "#466eab",
      "#fbe79f",
      "#b5b887",
      "#d2d082",
      "#c8d68f",
      "#b6d95d",
      "#29bc56",
      "#7dcb35",
      "#409c43",
      "#4b6b32",
      "#96784b",
      "#d5e7eb",
      "#0b9131",
    ],
    biomesMatrix: Array.from({ length: 26 }, () => new Uint8Array(5)),
    habitability: [0, 4, 10, 22, 30, 50, 100, 80, 90, 12, 4, 0, 12],
    iconsDensity: [0, 3, 2, 120, 120, 120, 120, 150, 150, 100, 5, 0, 250],
    icons: Array.from({ length: 13 }, () => []),
    cost: [10, 200, 150, 60, 50, 70, 70, 80, 90, 200, 1000, 5000, 150],
  };

  // Mock COA
  globalThis.COA = {
    shields: {
      types: { heater: 1 },
      heater: ["heater"],
    },
  };
  globalThis.COArenderer = { trigger: () => {} };

  // Mock FlatQueue
  globalThis.FlatQueue = class FlatQueue {
    private items: { data: unknown; priority: number }[] = [];

    push(data: unknown, priority: number) {
      this.items.push({ data, priority });
      this.items.sort((a, b) => a.priority - b.priority);
    }

    pop() {
      return this.items.shift()?.data;
    }

    get length() {
      return this.items.length;
    }
  };

  // Mock options
  globalThis.options = {
    year: 1000,
    era: "AD",
    eraShort: "AD",
    burgs: {
      groups: [
        { name: "cities", active: true, order: 1, isDefault: true },
        { name: "towns", active: true, order: 2 },
        { name: "villages", active: true, order: 3 },
      ],
    },
  };

  // Other globals
  globalThis.seed = "test-seed";
  globalThis.populationRate = 1000;
  globalThis.urbanDensity = 10;
  globalThis.urbanization = 1;
  globalThis.distanceScale = 3;
  globalThis.nameBases = [];
  globalThis.notes = [];
  globalThis.style = {
    burgLabels: {},
    burgIcons: {},
    anchors: {},
  };
}

/**
 * Resets global mocks to their original values.
 *
 * Call this in `afterEach` to clean up the test environment.
 */
export function resetGlobalMocks(): void {
  // Restore original values
  for (const [key, value] of Object.entries(originalValues)) {
    (globalThis as any)[key] = value;
  }
}
