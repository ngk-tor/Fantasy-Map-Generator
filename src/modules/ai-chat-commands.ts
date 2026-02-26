/**
 * @module ai-chat-commands
 * @description Command definitions and executors for AI chatbot.
 *
 * Provides a registry of commands that the AI can invoke to modify
 * the map. Each command has parameters, validation, and an executor.
 */

import {
  getBurgDetails,
  getBurgsSummary,
  getMapStats,
  getStateDetails,
  getStatesSummary,
} from "./ai-chat-context";
import {
  describeCoordinate,
  findRegionByDescription,
  getSpatialSummary,
} from "./ai-chat-spatial";
import type {
  CommandDefinition,
  CommandResult,
  ToolDefinition,
} from "./ai-chat-types";

declare global {
  var customization: number;
  var regenerateMap: () => Promise<void>;
  var drawStates: () => void;
  var drawBorders: () => void;
  var drawBurgIcons: () => void;
  var drawBurgLabels: () => void;
  var drawRoutes: () => void;
  var zoomTo: (x: number, y: number, scale?: number, duration?: number) => void;
  var BurgsAndStates: {
    drawStateLabels: () => void;
  };

  // Generation globals
  var templateInput: HTMLInputElement;
  var statesNumber: HTMLInputElement;
  var culturesInput: HTMLInputElement;
  var culturesSet: HTMLInputElement;
  var religionsNumber: HTMLInputElement;
  var manorsInput: HTMLInputElement;
  var provincesRatio: HTMLInputElement;
  var sizeVariety: HTMLInputElement;
  var growthRate: HTMLInputElement;
  var precInput: HTMLInputElement;
  var options: any; // MapOptions
  var changeCultureSet: () => void;
  var applyOption: (element: HTMLElement, value: any, name?: string) => void;
}

/**
 * Command registry - all available commands the AI can invoke.
 */
const commands: Map<string, CommandDefinition> = new Map();

/**
 * Register a command.
 */
function registerCommand(def: CommandDefinition) {
  commands.set(def.name, def);
}

/**
 * Get a command by name.
 */
export function getCommand(name: string): CommandDefinition | undefined {
  return commands.get(name);
}

/**
 * Get all command definitions.
 */
export function getAllCommands(): CommandDefinition[] {
  return Array.from(commands.values());
}

/**
 * Execute a command by name with parameters.
 */
export async function executeCommand(
  name: string,
  params: Record<string, unknown>,
): Promise<CommandResult> {
  const command = commands.get(name);

  if (!command) {
    return { success: false, message: `Unknown command: ${name}` };
  }

  // Check if we're in customization mode
  if (customization) {
    return {
      success: false,
      message:
        "Cannot execute commands while in customization mode. Please exit customization first.",
    };
  }

  try {
    return await command.execute(params);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return { success: false, message: `Command failed: ${message}` };
  }
}

/**
 * Convert commands to Ollama tool definitions.
 */
export function getToolDefinitions(): ToolDefinition[] {
  return getAllCommands().map((cmd) => ({
    type: "function",
    function: {
      name: cmd.name,
      description: cmd.description,
      parameters: {
        type: "object",
        properties: cmd.parameters,
        required: Object.entries(cmd.parameters)
          .filter(([, param]) => !param.description.includes("optional"))
          .map(([name]) => name),
      },
    },
  }));
}

// ============================================================================
// NEW GENERATION & SPATIAL TOOLS
// ============================================================================

registerCommand({
  name: "configureAndGenerate",
  description: "Configure map generation parameters and generate a new map",
  parameters: {
    template: {
      type: "string",
      description: "Heightmap template (terrain shape)",
      enum: [
        "volcano",
        "highIsland",
        "lowIsland",
        "continents",
        "archipelago",
        "atoll",
        "mediterranean",
        "peninsula",
        "pangea",
        "isthmus",
        "shattered",
        "taklamakan",
        "oldWorld",
        "fractious",
      ],
    },
    statesNumber: {
      type: "number",
      description: "Number of states/kingdoms (2-30)",
    },
    culturesSet: {
      type: "string",
      description: "Culture style set",
      enum: [
        "world",
        "european",
        "oriental",
        "english",
        "antique",
        "highFantasy",
        "darkFantasy",
        "random",
      ],
    },
    culturesInput: {
      type: "number",
      description: "Number of cultures (5-30)",
    },
    religionsNumber: {
      type: "number",
      description: "Number of religions (2-10)",
    },
    temperatureEquator: {
      type: "number",
      description: "Equator temperature in C (20-35)",
    },
    temperatureNorthPole: {
      type: "number",
      description: "North pole temperature (-40 to 10)",
    },
    temperatureSouthPole: {
      type: "number",
      description: "South pole temperature (-40 to 10)",
    },
    precipitation: {
      type: "number",
      description: "Precipitation modifier (5-500, default 100)",
    },
    seed: {
      type: "string",
      description: "Optional seed for reproducibility",
    },
  },
  requiresConfirmation: true,
  execute: async (params) => {
    // Apply parameters safely
    if (params.template) {
      // Find template key by name or use directly
      const template = params.template as string;
      const input = document.getElementById(
        "templateInput",
      ) as HTMLInputElement;
      if (input) applyOption(input, template);
    }

    if (params.statesNumber) {
      const num = Math.min(30, Math.max(2, params.statesNumber as number));
      const input = document.getElementById("statesNumber") as HTMLInputElement;
      if (input) {
        input.value = String(num);
        // Trigger input event if needed, but applyOption might handle it
      }
    }

    if (params.culturesSet) {
      const set = params.culturesSet as string;
      const input = document.getElementById("culturesSet") as HTMLInputElement;
      if (input) {
        input.value = set;
        changeCultureSet();
      }
    }

    if (params.culturesInput) {
      const num = Math.min(30, Math.max(5, params.culturesInput as number));
      const input = document.getElementById(
        "culturesInput",
      ) as HTMLInputElement;
      if (input) input.value = String(num);
    }

    if (params.religionsNumber) {
      const num = Math.min(10, Math.max(2, params.religionsNumber as number));
      const input = document.getElementById(
        "religionsNumber",
      ) as HTMLInputElement;
      if (input) input.value = String(num);
    }

    // Climate options
    if (params.temperatureEquator !== undefined) {
      const temp = Math.min(
        35,
        Math.max(20, params.temperatureEquator as number),
      );
      options.temperatureEquator = temp;
    }

    if (params.temperatureNorthPole !== undefined) {
      const temp = Math.min(
        10,
        Math.max(-40, params.temperatureNorthPole as number),
      );
      options.temperatureNorthPole = temp;
    }

    if (params.temperatureSouthPole !== undefined) {
      const temp = Math.min(
        10,
        Math.max(-40, params.temperatureSouthPole as number),
      );
      options.temperatureSouthPole = temp;
    }

    if (params.precipitation) {
      const prec = Math.min(500, Math.max(5, params.precipitation as number));
      const input = document.getElementById("precInput") as HTMLInputElement;
      if (input) input.value = String(prec);
    }

    // Trigger generation (pass seed if provided so setSeed() uses it)
    const generateOptions = params.seed
      ? { seed: params.seed as string }
      : undefined;
    await regenerateMap(generateOptions);

    // Get summary of what was generated
    const spatial = getSpatialSummary();
    const stats = getMapStats();

    return {
      success: true,
      message: "Map generated successfully.",
      data: {
        stats,
        spatial,
        config: params,
      },
    };
  },
});

registerCommand({
  name: "describeMapGeography",
  description:
    "Get a geographic description of the map by region (quadrants, biomes, features)",
  parameters: {},
  requiresConfirmation: false,
  execute: () => {
    const summary = getSpatialSummary();
    const msg = [
      `Map Geography Summary:`,
      `Land/Water: ${summary.landWaterRatio}% land`,
      `Major Features: ${summary.majorFeatures.join(", ")}`,
      `\nBiomes:`,
      ...Object.entries(summary.biomes).map(
        ([name, pct]) => `- ${name}: ${pct}%`,
      ),
      `\nQuadrants:`,
      `- NW: ${summary.quadrants.nw}`,
      `- NE: ${summary.quadrants.ne}`,
      `- SW: ${summary.quadrants.sw}`,
      `- SE: ${summary.quadrants.se}`,
    ].join("\n");

    return {
      success: true,
      message: msg,
      data: summary,
    };
  },
});

registerCommand({
  name: "whatIsAt",
  description: "Describe what is at specific coordinates",
  parameters: {
    x: { type: "number", description: "X coordinate" },
    y: { type: "number", description: "Y coordinate" },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const x = params.x as number;
    const y = params.y as number;

    if (x === undefined || y === undefined) {
      return { success: false, message: "x and y coordinates are required" };
    }

    const description = describeCoordinate(x, y);
    return {
      success: true,
      message: description,
    };
  },
});

registerCommand({
  name: "describeCell",
  description: "Describe what is at specific coordinates (alias for whatIsAt)",
  parameters: {
    x: { type: "number", description: "X coordinate" },
    y: { type: "number", description: "Y coordinate" },
  },
  requiresConfirmation: false,
  execute: (params) => {
    // Just reuse whatIsAt
    return executeCommand("whatIsAt", params);
  },
});

registerCommand({
  name: "findRegion",
  description:
    "Find a map region matching a description (e.g., 'the northern coast', 'mountains in the east')",
  parameters: {
    description: {
      type: "string",
      description: "Description of the region to find",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const desc = params.description as string;
    if (!desc) {
      return { success: false, message: "description is required" };
    }

    const result = findRegionByDescription(desc);
    if (!result) {
      return {
        success: false,
        message: `Could not find a region matching "${desc}"`,
      };
    }

    return {
      success: true,
      message: result.text,
      data: { x: result.x, y: result.y },
    };
  },
});

registerCommand({
  name: "setStateColor",
  description: "Set the color of a specific state",
  parameters: {
    stateId: { type: "number", description: "ID of the state" },
    color: { type: "string", description: "Color code (hex, name, or rgb)" },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const stateId = params.stateId as number;
    const color = params.color as string;

    if (stateId === undefined || !color) {
      return { success: false, message: "stateId and color are required" };
    }

    const state = pack.states[stateId];
    if (!state || !state.i || state.removed) {
      return { success: false, message: `State with ID ${stateId} not found` };
    }

    if (state.lock) {
      return { success: false, message: "State is locked" };
    }

    state.color = color;

    // Redraw states layer
    // @ts-expect-error
    if (typeof drawStates === "function") drawStates();
    // @ts-expect-error
    if (typeof drawBorders === "function") drawBorders();
    // @ts-expect-error
    if (typeof BurgsAndStates !== "undefined" && typeof BurgsAndStates.drawStateLabels === "function")
      BurgsAndStates.drawStateLabels();

    // Update legend/UI if needed (simplified)
    const halo = document.getElementById("statesHalo");
    if (halo) halo.style.display = "block"; // Force refresh hints

    return {
      success: true,
      message: `Set color of state "${state.name}" to ${color}`,
    };
  },
});

registerCommand({
  name: "setStateForm",
  description: "Set the government form of a state",
  parameters: {
    stateId: { type: "number", description: "ID of the state" },
    formName: {
      type: "string",
      description:
        "Government form (e.g. 'Monarchy', 'Republic', 'Theocracy', 'Anarchy')",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const stateId = params.stateId as number;
    const formName = params.formName as string;

    if (stateId === undefined || !formName) {
      return { success: false, message: "stateId and formName are required" };
    }

    const state = pack.states[stateId];
    if (!state || !state.i || state.removed) {
      return { success: false, message: `State with ID ${stateId} not found` };
    }

    if (state.lock) {
      return { success: false, message: "State is locked" };
    }

    const oldForm = state.form;
    state.form = formName;
    state.formName = formName; // Update generic name too if needed

    // Update labels if visible
    // @ts-expect-error
    if (typeof BurgsAndStates !== "undefined" && typeof BurgsAndStates.drawStateLabels === "function")
      BurgsAndStates.drawStateLabels();

    return {
      success: true,
      message: `Changed form of state "${state.name}" from "${oldForm}" to "${formName}"`,
    };
  },
});

registerCommand({
  name: "renameCulture",
  description: "Rename a culture",
  parameters: {
    cultureId: { type: "number", description: "ID of the culture to rename" },
    newName: { type: "string", description: "New name for the culture" },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const cultureId = params.cultureId as number;
    const newName = params.newName as string;

    if (cultureId === undefined || !newName) {
      return { success: false, message: "cultureId and newName are required" };
    }

    const culture = pack.cultures[cultureId];
    if (!culture || !culture.i || culture.removed) {
      return {
        success: false,
        message: `Culture with ID ${cultureId} not found`,
      };
    }

    if (culture.lock) {
      return { success: false, message: "Culture is locked" };
    }

    const oldName = culture.name;
    culture.name = newName;

    return {
      success: true,
      message: `Renamed culture "${oldName}" to "${newName}"`,
    };
  },
});

registerCommand({
  name: "renameReligion",
  description: "Rename a religion",
  parameters: {
    religionId: { type: "number", description: "ID of the religion to rename" },
    newName: { type: "string", description: "New name for the religion" },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const religionId = params.religionId as number;
    const newName = params.newName as string;

    if (religionId === undefined || !newName) {
      return { success: false, message: "religionId and newName are required" };
    }

    const religion = pack.religions[religionId];
    if (!religion || !religion.i || religion.removed) {
      return {
        success: false,
        message: `Religion with ID ${religionId} not found`,
      };
    }

    if (religion.lock) {
      return { success: false, message: "Religion is locked" };
    }

    const oldName = religion.name;
    religion.name = newName;

    return {
      success: true,
      message: `Renamed religion "${oldName}" to "${newName}"`,
    };
  },
});

// ============================================================================
// QUERY COMMANDS (read-only)
// ============================================================================

/**
 * Supported entity types for getEntityList
 */
const ENTITY_TYPES = [
  "states",
  "burgs",
  "cultures",
  "religions",
  "provinces",
  "rivers",
  "markers",
  "routes",
  "zones",
  "biomes",
  "military",
] as const;

type EntityType = (typeof ENTITY_TYPES)[number];

/**
 * Get a formatted list of entities by type.
 */
function getEntityListByType(
  entityType: EntityType,
  limit = 50,
): { success: boolean; message: string } {
  switch (entityType) {
    case "states": {
      const items = pack.states.filter((s) => s.i && !s.removed);
      if (items.length === 0)
        return { success: true, message: "No states found." };
      const lines = items.slice(0, limit).map((s) => {
        const capital = pack.burgs.find((b) => b.i === s.capital);
        const culture = pack.cultures[s.culture || 0];
        return `- ${s.name} (ID: ${s.i}): form=${s.form || "?"}, capital=${capital?.name || "none"}, culture=${culture?.name || "?"}, color=${s.color}${s.lock ? " [LOCKED]" : ""}`;
      });
      return {
        success: true,
        message: `States (${items.length}):\n${lines.join("\n")}${items.length > limit ? `\n... and ${items.length - limit} more` : ""}`,
      };
    }

    case "burgs": {
      const items = pack.burgs.filter((b) => b.i && !b.removed);
      if (items.length === 0)
        return { success: true, message: "No burgs found." };
      const lines = items.slice(0, limit).map((b) => {
        const state = pack.states[b.state || 0];
        const flags = [b.capital ? "CAPITAL" : "", b.port ? "PORT" : ""]
          .filter(Boolean)
          .join(",");
        return `- ${b.name} (ID: ${b.i}): state=${state?.name || "Neutral"}, pop=${b.population ? Math.round(b.population * 1000) : "?"}, pos=(${Math.round(b.x)},${Math.round(b.y)})${flags ? ` [${flags}]` : ""}${b.lock ? " [LOCKED]" : ""}`;
      });
      return {
        success: true,
        message: `Burgs (${items.length}):\n${lines.join("\n")}${items.length > limit ? `\n... and ${items.length - limit} more` : ""}`,
      };
    }

    case "cultures": {
      const items = pack.cultures.filter((c) => c.i && !c.removed);
      if (items.length === 0)
        return { success: true, message: "No cultures found." };
      const lines = items.slice(0, limit).map((c) => {
        return `- ${c.name} (ID: ${c.i}): type=${c.type || "Generic"}, color=${c.color}${c.lock ? " [LOCKED]" : ""}`;
      });
      return {
        success: true,
        message: `Cultures (${items.length}):\n${lines.join("\n")}`,
      };
    }

    case "religions": {
      const items = pack.religions.filter((r) => r.i && !r.removed);
      if (items.length === 0)
        return { success: true, message: "No religions found." };
      const lines = items.slice(0, limit).map((r) => {
        return `- ${r.name} (ID: ${r.i}): type=${r.type || "Folk"}, form=${r.form || "?"}, deity=${r.deity || "none"}, color=${r.color}${r.lock ? " [LOCKED]" : ""}`;
      });
      return {
        success: true,
        message: `Religions (${items.length}):\n${lines.join("\n")}`,
      };
    }

    case "provinces": {
      const items = pack.provinces?.filter((p) => p.i && !p.removed) || [];
      if (items.length === 0)
        return { success: true, message: "No provinces found." };
      const lines = items.slice(0, limit).map((p) => {
        const state = pack.states[p.state || 0];
        const capital = pack.burgs[p.center || 0];
        return `- ${p.name} (ID: ${p.i}): state=${state?.name || "?"}, capital=${capital?.name || "none"}, color=${p.color}${p.lock ? " [LOCKED]" : ""}`;
      });
      return {
        success: true,
        message: `Provinces (${items.length}):\n${lines.join("\n")}${items.length > limit ? `\n... and ${items.length - limit} more` : ""}`,
      };
    }

    case "rivers": {
      const items = pack.rivers?.filter((r) => r.i) || [];
      if (items.length === 0)
        return { success: true, message: "No rivers found." };
      const lines = items.slice(0, limit).map((r) => {
        return `- ${r.name || "Unnamed"} (ID: ${r.i}): type=${r.type || "?"}, length=${r.length ? Math.round(r.length) : "?"}`;
      });
      return {
        success: true,
        message: `Rivers (${items.length}):\n${lines.join("\n")}${items.length > limit ? `\n... and ${items.length - limit} more` : ""}`,
      };
    }

    case "markers": {
      const items = pack.markers || [];
      if (items.length === 0)
        return { success: true, message: "No markers found." };
      const lines = items.slice(0, limit).map((m, idx) => {
        const markerAny = m as unknown as Record<string, unknown>;
        return `- Marker ${idx}: type=${m.type || "?"}, icon=${m.icon || "?"}, pos=(${Math.round(m.x)},${Math.round(m.y)})${markerAny.lock ? " [LOCKED]" : ""}`;
      });
      return {
        success: true,
        message: `Markers (${items.length}):\n${lines.join("\n")}${items.length > limit ? `\n... and ${items.length - limit} more` : ""}`,
      };
    }

    case "routes": {
      const items = pack.routes?.filter((r) => r.i) || [];
      if (items.length === 0)
        return { success: true, message: "No routes found." };
      const lines = items.slice(0, limit).map((r) => {
        const routeAny = r as unknown as Record<string, unknown>;
        const routeLength = r.points?.length || 0;
        return `- Route ${r.i}: group=${r.group || "?"}, points=${routeLength}${routeAny.lock ? " [LOCKED]" : ""}`;
      });
      return {
        success: true,
        message: `Routes (${items.length}):\n${lines.join("\n")}${items.length > limit ? `\n... and ${items.length - limit} more` : ""}`,
      };
    }

    case "zones": {
      const items = pack.zones?.filter((z) => z.i) || [];
      if (items.length === 0)
        return { success: true, message: "No zones found." };
      const lines = items.slice(0, limit).map((z) => {
        return `- ${z.name || "Unnamed"} (ID: ${z.i}): type=${z.type || "?"}, color=${z.color}`;
      });
      return {
        success: true,
        message: `Zones (${items.length}):\n${lines.join("\n")}`,
      };
    }

    case "biomes": {
      // biomes is a global, not on pack
      const biomesData = (
        window as unknown as {
          biomesData: { i: number[]; name: string[]; color: string[] };
        }
      ).biomesData;
      if (!biomesData?.i?.length)
        return { success: true, message: "No biomes found." };
      const lines = biomesData.i.map((id: number) => {
        const name = biomesData.name[id];
        const color = biomesData.color[id];
        return `- ${name} (ID: ${id}): color=${color}`;
      });
      return {
        success: true,
        message: `Biomes (${biomesData.i.length}):\n${lines.join("\n")}`,
      };
    }

    case "military": {
      const items = pack.states
        .filter((s) => s.i && !s.removed && s.military?.length)
        .flatMap(
          (s) => s.military?.map((m) => ({ ...m, stateName: s.name })) || [],
        );
      if (items.length === 0)
        return { success: true, message: "No military units found." };
      const lines = items.slice(0, limit).map((m) => {
        return `- ${m.name || "Unit"} (ID: ${m.i}): state=${m.stateName}, type=${m.type || "?"}, n=${m.n || 0}`;
      });
      return {
        success: true,
        message: `Military units (${items.length}):\n${lines.join("\n")}${items.length > limit ? `\n... and ${items.length - limit} more` : ""}`,
      };
    }

    default:
      return { success: false, message: `Unknown entity type: ${entityType}` };
  }
}

registerCommand({
  name: "getEntityList",
  description:
    "Get a detailed list of entities by type. Supports: states, burgs, cultures, religions, provinces, rivers, markers, routes, zones, biomes, military",
  parameters: {
    entityType: {
      type: "string",
      description:
        "Type of entity to list: states, burgs, cultures, religions, provinces, rivers, markers, routes, zones, biomes, military",
      enum: ENTITY_TYPES as unknown as string[],
    },
    limit: {
      type: "number",
      description: "Optional max number of entities to return (default 50)",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const entityType = params.entityType as EntityType;
    const limit = (params.limit as number) || 50;

    if (!entityType || !ENTITY_TYPES.includes(entityType)) {
      return {
        success: false,
        message: `Invalid entity type. Must be one of: ${ENTITY_TYPES.join(", ")}`,
      };
    }

    return getEntityListByType(entityType, Math.min(limit, 100));
  },
});

registerCommand({
  name: "listStates",
  description: "List all states/nations on the map with their basic info",
  parameters: {},
  requiresConfirmation: false,
  execute: () => {
    const summary = getStatesSummary();
    return { success: true, message: summary };
  },
});

registerCommand({
  name: "listBurgs",
  description: "List burgs (cities/settlements) on the map",
  parameters: {
    stateId: {
      type: "number",
      description: "Optional state ID to filter burgs by",
    },
    limit: {
      type: "number",
      description: "Optional max number of burgs to return (default 20)",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const stateId = params.stateId as number | undefined;
    const limit = (params.limit as number) || 20;
    const summary = getBurgsSummary(stateId, Math.min(limit, 50));
    return { success: true, message: summary };
  },
});

registerCommand({
  name: "describeState",
  description: "Get detailed information about a specific state",
  parameters: {
    stateId: {
      type: "number",
      description: "ID of the state to describe",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const stateId = params.stateId as number;
    if (stateId === undefined) {
      return { success: false, message: "stateId is required" };
    }
    const details = getStateDetails(stateId);
    return { success: true, message: details };
  },
});

registerCommand({
  name: "describeBurg",
  description:
    "Get detailed information about a specific burg (city/settlement)",
  parameters: {
    burgId: {
      type: "number",
      description: "ID of the burg to describe",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const burgId = params.burgId as number;
    if (burgId === undefined) {
      return { success: false, message: "burgId is required" };
    }
    const details = getBurgDetails(burgId);
    return { success: true, message: details };
  },
});

registerCommand({
  name: "getMapStats",
  description:
    "Get overall map statistics including cell counts, entity counts, etc.",
  parameters: {},
  requiresConfirmation: false,
  execute: () => {
    const stats = getMapStats();
    return { success: true, message: stats };
  },
});

// ============================================================================
// BURG COMMANDS
// ============================================================================

registerCommand({
  name: "addBurg",
  description: "Add a new burg (city/settlement) at the specified coordinates",
  parameters: {
    x: {
      type: "number",
      description: "X coordinate on the map",
    },
    y: {
      type: "number",
      description: "Y coordinate on the map",
    },
    name: {
      type: "string",
      description: "Optional name for the burg",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const x = params.x as number;
    const y = params.y as number;
    const name = params.name as string | undefined;

    if (x === undefined || y === undefined) {
      return { success: false, message: "x and y coordinates are required" };
    }

    // Validate coordinates are within map bounds
    if (x < 0 || x > graphWidth || y < 0 || y > graphHeight) {
      return {
        success: false,
        message: `Coordinates (${x}, ${y}) are outside map bounds (0-${graphWidth}, 0-${graphHeight})`,
      };
    }

    // Find cell at coordinates and check if it's land
    const cellId = window.findCell(x, y);
    if (cellId === undefined) {
      return { success: false, message: "Could not find cell at coordinates" };
    }

    if (pack.cells.h[cellId] < 20) {
      return {
        success: false,
        message: "Cannot place burg in water. Choose a land location.",
      };
    }

    // Check if cell already has a burg
    if (pack.cells.burg[cellId]) {
      const existingBurg = pack.burgs[pack.cells.burg[cellId]];
      return {
        success: false,
        message: `Cell already has a burg: ${existingBurg.name}`,
      };
    }

    // Add the burg
    const burgId = Burgs.add([x, y]);

    // Set custom name if provided
    if (name && burgId) {
      pack.burgs[burgId].name = name;
      // Update the label
      const labelElement = document.querySelector(
        `#burgLabels text[data-id="${burgId}"]`,
      );
      if (labelElement) {
        labelElement.textContent = name;
      }
    }

    const burg = pack.burgs[burgId];
    return {
      success: true,
      message: `Added burg "${burg.name}" (ID: ${burgId}) at (${Math.round(x)}, ${Math.round(y)})`,
      data: { burgId, name: burg.name },
    };
  },
});

registerCommand({
  name: "removeBurg",
  description: "Remove a burg from the map",
  parameters: {
    burgId: {
      type: "number",
      description: "ID of the burg to remove",
    },
  },
  requiresConfirmation: true,
  execute: (params) => {
    const burgId = params.burgId as number;

    if (burgId === undefined) {
      return { success: false, message: "burgId is required" };
    }

    const burg = pack.burgs[burgId];
    if (!burg || !burg.i || burg.removed) {
      return { success: false, message: `Burg with ID ${burgId} not found` };
    }

    if (burg.lock) {
      return {
        success: false,
        message: `Burg "${burg.name}" is locked and cannot be removed`,
      };
    }

    if (burg.capital) {
      return {
        success: false,
        message: `Cannot remove "${burg.name}" - it is a capital city. Remove the state first or change the capital.`,
      };
    }

    const burgName = burg.name;
    Burgs.remove(burgId);

    return {
      success: true,
      message: `Removed burg "${burgName}" (ID: ${burgId})`,
    };
  },
});

registerCommand({
  name: "renameBurg",
  description: "Rename a burg",
  parameters: {
    burgId: {
      type: "number",
      description: "ID of the burg to rename",
    },
    newName: {
      type: "string",
      description: "New name for the burg",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const burgId = params.burgId as number;
    const newName = params.newName as string;

    if (burgId === undefined || !newName) {
      return { success: false, message: "burgId and newName are required" };
    }

    const burg = pack.burgs[burgId];
    if (!burg || !burg.i || burg.removed) {
      return { success: false, message: `Burg with ID ${burgId} not found` };
    }

    if (burg.lock) {
      return {
        success: false,
        message: `Burg "${burg.name}" is locked and cannot be renamed`,
      };
    }

    const oldName = burg.name;
    burg.name = newName;

    // Update the label
    const labelElement = document.querySelector(
      `#burgLabels text[data-id="${burgId}"]`,
    );
    if (labelElement) {
      labelElement.textContent = newName;
    }

    return {
      success: true,
      message: `Renamed burg "${oldName}" to "${newName}"`,
    };
  },
});

// ============================================================================
// STATE COMMANDS
// ============================================================================

registerCommand({
  name: "renameState",
  description: "Rename a state/nation",
  parameters: {
    stateId: {
      type: "number",
      description: "ID of the state to rename",
    },
    newName: {
      type: "string",
      description: "New name for the state",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const stateId = params.stateId as number;
    const newName = params.newName as string;

    if (stateId === undefined || !newName) {
      return { success: false, message: "stateId and newName are required" };
    }

    const state = pack.states[stateId];
    if (!state || !state.i || state.removed) {
      return { success: false, message: `State with ID ${stateId} not found` };
    }

    if (state.lock) {
      return {
        success: false,
        message: `State "${state.name}" is locked and cannot be renamed`,
      };
    }

    const oldName = state.name;
    state.name = newName;

    // Update state labels if visible
    const labelElement = document.querySelector(
      `#states text[data-id="${stateId}"]`,
    );
    if (labelElement) {
      labelElement.textContent = newName;
    }

    return {
      success: true,
      message: `Renamed state "${oldName}" to "${newName}"`,
    };
  },
});

// ============================================================================
// MAP GENERATION COMMANDS (require confirmation)
// ============================================================================

registerCommand({
  name: "newMap",
  description: "Generate a completely new random map",
  parameters: {},
  requiresConfirmation: true,
  execute: async () => {
    // This will be handled by the controller with confirmation
    await regenerateMap();
    return {
      success: true,
      message: "Generated a new random map",
    };
  },
});

registerCommand({
  name: "regenerateStates",
  description: "Regenerate all states while keeping geography",
  parameters: {},
  requiresConfirmation: true,
  execute: async () => {
    States.generate();
    // @ts-expect-error
    if (typeof drawStates === "function") drawStates();
    // @ts-expect-error
    if (typeof drawBorders === "function") drawBorders();
    // @ts-expect-error
    if (typeof BurgsAndStates !== "undefined" && typeof BurgsAndStates.drawStateLabels === "function")
      BurgsAndStates.drawStateLabels();

    return {
      success: true,
      message: `Regenerated states. Now have ${pack.states.filter((s) => s.i && !s.removed).length} states.`,
    };
  },
});

registerCommand({
  name: "regenerateBurgs",
  description: "Regenerate all burgs (cities/settlements) while keeping states",
  parameters: {},
  requiresConfirmation: true,
  execute: () => {
    Burgs.generate();
    Burgs.specify();
    Routes.generate();
    drawBurgIcons();
    drawBurgLabels();
    drawRoutes();

    return {
      success: true,
      message: `Regenerated burgs. Now have ${pack.burgs.filter((b) => b.i && !b.removed).length} burgs.`,
    };
  },
});

// ============================================================================
// UI COMMANDS
// ============================================================================

registerCommand({
  name: "toggleLayer",
  description: "Toggle visibility of a map layer",
  parameters: {
    layerName: {
      type: "string",
      description:
        "Name of the layer to toggle (e.g., 'rivers', 'borders', 'labels', 'routes', 'terrain', 'biomes', 'heightmap')",
      enum: [
        "rivers",
        "borders",
        "labels",
        "routes",
        "terrain",
        "biomes",
        "heightmap",
        "temperature",
        "population",
        "ice",
        "texture",
        "emblems",
        "markers",
      ],
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const layerName = params.layerName as string;
    if (!layerName) {
      return { success: false, message: "layerName is required" };
    }

    // Map layer names to toggle functions/elements
    const layerMap: Record<string, string> = {
      rivers: "toggleRivers",
      borders: "toggleBorders",
      labels: "toggleLabels",
      routes: "toggleRoutes",
      terrain: "toggleRelief",
      biomes: "toggleBiomes",
      heightmap: "toggleHeight",
      temperature: "toggleTemp",
      population: "togglePopulation",
      ice: "toggleIce",
      texture: "toggleTexture",
      emblems: "toggleEmblems",
      markers: "toggleMarkers",
    };

    const toggleId = layerMap[layerName.toLowerCase()];
    if (!toggleId) {
      return {
        success: false,
        message: `Unknown layer: ${layerName}. Available: ${Object.keys(layerMap).join(", ")}`,
      };
    }

    // Call the toggle function
    const toggleFn = (window as any)[toggleId];
    if (typeof toggleFn === "function") {
      toggleFn({ ctrlKey: false });
      return { success: true, message: `Toggled ${layerName} layer` };
    }

    // Try clicking the toggle element
    const element = document.getElementById(toggleId);
    if (element) {
      element.click();
      return { success: true, message: `Toggled ${layerName} layer` };
    }

    return { success: false, message: `Could not toggle ${layerName} layer` };
  },
});

registerCommand({
  name: "zoomToBurg",
  description: "Zoom the map to center on a specific burg",
  parameters: {
    burgId: {
      type: "number",
      description: "ID of the burg to zoom to",
    },
    scale: {
      type: "number",
      description: "Optional zoom scale (1-20, default 8)",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const burgId = params.burgId as number;
    const scale = Math.min(20, Math.max(1, (params.scale as number) || 8));

    if (burgId === undefined) {
      return { success: false, message: "burgId is required" };
    }

    const burg = pack.burgs[burgId];
    if (!burg || !burg.i || burg.removed) {
      return { success: false, message: `Burg with ID ${burgId} not found` };
    }

    zoomTo(burg.x, burg.y, scale, 1000);

    return {
      success: true,
      message: `Zoomed to burg "${burg.name}"`,
    };
  },
});

registerCommand({
  name: "zoomToState",
  description: "Zoom the map to show a specific state",
  parameters: {
    stateId: {
      type: "number",
      description: "ID of the state to zoom to",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const stateId = params.stateId as number;

    if (stateId === undefined) {
      return { success: false, message: "stateId is required" };
    }

    const state = pack.states[stateId];
    if (!state || !state.i || state.removed) {
      return { success: false, message: `State with ID ${stateId} not found` };
    }

    // Find the capital to zoom to
    const capital = pack.burgs.find((b) => b.i === state.capital);
    if (capital) {
      zoomTo(capital.x, capital.y, 4, 1000);
    } else {
      // Find center of state cells
      const stateCells = pack.cells.i.filter(
        (i) => pack.cells.state[i] === stateId,
      );
      if (stateCells.length > 0) {
        let sumX = 0,
          sumY = 0;
        for (const cellId of stateCells) {
          const [x, y] = pack.cells.p[cellId];
          sumX += x;
          sumY += y;
        }
        const centerX = sumX / stateCells.length;
        const centerY = sumY / stateCells.length;
        zoomTo(centerX, centerY, 4, 1000);
      }
    }

    return {
      success: true,
      message: `Zoomed to state "${state.name}"`,
    };
  },
});

// ============================================================================
// FIND COMMANDS
// ============================================================================

registerCommand({
  name: "findBurg",
  description: "Find a burg by name",
  parameters: {
    name: {
      type: "string",
      description: "Name or partial name of the burg to find",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const name = (params.name as string)?.toLowerCase();
    if (!name) {
      return { success: false, message: "name is required" };
    }

    const matches = pack.burgs.filter(
      (b) => b.i && !b.removed && b.name?.toLowerCase().includes(name),
    );

    if (matches.length === 0) {
      return { success: false, message: `No burgs found matching "${name}"` };
    }

    const lines = matches.slice(0, 10).map((b) => {
      const state = pack.states[b.state || 0];
      return `- ${b.name} (ID: ${b.i}) in ${state?.name || "Neutral"}`;
    });

    let message = `Found ${matches.length} burg(s) matching "${name}":\n${lines.join("\n")}`;
    if (matches.length > 10) {
      message += `\n... and ${matches.length - 10} more`;
    }

    return {
      success: true,
      message,
      data: { burgIds: matches.map((b) => b.i) },
    };
  },
});

registerCommand({
  name: "findState",
  description: "Find a state by name",
  parameters: {
    name: {
      type: "string",
      description: "Name or partial name of the state to find",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const name = (params.name as string)?.toLowerCase();
    if (!name) {
      return { success: false, message: "name is required" };
    }

    const matches = pack.states.filter(
      (s) => s.i && !s.removed && s.name?.toLowerCase().includes(name),
    );

    if (matches.length === 0) {
      return { success: false, message: `No states found matching "${name}"` };
    }

    const lines = matches.map((s) => {
      const burgCount = pack.burgs.filter(
        (b) => b.i && !b.removed && b.state === s.i,
      ).length;
      return `- ${s.name} (ID: ${s.i}): ${burgCount} burgs`;
    });

    return {
      success: true,
      message: `Found ${matches.length} state(s) matching "${name}":\n${lines.join("\n")}`,
      data: { stateIds: matches.map((s) => s.i) },
    };
  },
});

// ============================================================================
// ADVANCED COMMANDS
// ============================================================================

/**
 * Registry of safe editor actions that can be called via executeAction.
 * Maps action names to their implementations.
 */
const SAFE_ACTIONS: Record<
  string,
  {
    description: string;
    requiresConfirmation: boolean;
    execute: (
      args: Record<string, unknown>,
    ) => CommandResult | Promise<CommandResult>;
  }
> = {
  // Culture actions
  "cultures.regenerateNames": {
    description: "Regenerate all burg names based on their cultures",
    requiresConfirmation: true,
    execute: () => {
      if (typeof (window as any).Cultures?.regenerateNames === "function") {
        (window as any).Cultures.regenerateNames();
        return {
          success: true,
          message: "Regenerated burg names based on cultures",
        };
      }
      return {
        success: false,
        message: "Cultures.regenerateNames not available",
      };
    },
  },

  // Province actions
  "provinces.generate": {
    description: "Regenerate all provinces",
    requiresConfirmation: true,
    execute: () => {
      if (typeof (window as any).Provinces?.generate === "function") {
        (window as any).Provinces.generate();
        if (typeof (window as any).drawProvinces === "function") {
          (window as any).drawProvinces();
        }
        return {
          success: true,
          message: `Regenerated provinces. Now have ${pack.provinces?.filter((p) => p.i && !p.removed).length || 0} provinces.`,
        };
      }
      return { success: false, message: "Provinces.generate not available" };
    },
  },

  // Religion actions
  "religions.generate": {
    description: "Regenerate all religions",
    requiresConfirmation: true,
    execute: () => {
      if (typeof (window as any).Religions?.generate === "function") {
        (window as any).Religions.generate();
        if (typeof (window as any).drawReligions === "function") {
          (window as any).drawReligions();
        }
        return {
          success: true,
          message: `Regenerated religions. Now have ${pack.religions?.filter((r) => r.i && !r.removed).length || 0} religions.`,
        };
      }
      return { success: false, message: "Religions.generate not available" };
    },
  },

  // Route actions
  "routes.regenerate": {
    description: "Regenerate all routes/roads",
    requiresConfirmation: true,
    execute: () => {
      if (typeof (window as any).Routes?.generate === "function") {
        (window as any).Routes.generate();
        if (typeof drawRoutes === "function") {
          drawRoutes();
        }
        return {
          success: true,
          message: `Regenerated routes. Now have ${pack.routes?.filter((r) => r.i).length || 0} routes.`,
        };
      }
      return { success: false, message: "Routes.generate not available" };
    },
  },

  // River actions
  "rivers.generate": {
    description: "Regenerate all rivers",
    requiresConfirmation: true,
    execute: () => {
      if (typeof (window as any).Rivers?.generate === "function") {
        (window as any).Rivers.generate();
        if (typeof (window as any).drawRivers === "function") {
          (window as any).drawRivers();
        }
        return {
          success: true,
          message: `Regenerated rivers. Now have ${pack.rivers?.filter((r) => r.i).length || 0} rivers.`,
        };
      }
      return { success: false, message: "Rivers.generate not available" };
    },
  },

  // Marker actions
  "markers.add": {
    description: "Add a marker at specified coordinates",
    requiresConfirmation: false,
    execute: (args) => {
      const x = args.x as number;
      const y = args.y as number;
      const type = (args.type as string) || "marker";
      const icon = (args.icon as string) || "📍";

      if (x === undefined || y === undefined) {
        return { success: false, message: "x and y coordinates are required" };
      }

      if (typeof (window as any).Markers?.add === "function") {
        const cell = (window as any).findCell(x, y);
        const markerId = (window as any).Markers.add({
          x,
          y,
          cell,
          type,
          icon,
        });
        if (typeof (window as any).drawMarkers === "function") {
          (window as any).drawMarkers();
        }
        return {
          success: true,
          message: `Added marker at (${Math.round(x)}, ${Math.round(y)})`,
          data: { markerId },
        };
      }
      return { success: false, message: "Markers.add not available" };
    },
  },

  "markers.remove": {
    description: "Remove a marker by index",
    requiresConfirmation: true,
    execute: (args) => {
      const index = args.index as number;
      if (index === undefined) {
        return { success: false, message: "index is required" };
      }

      const markers = pack.markers || [];
      if (index < 0 || index >= markers.length) {
        return { success: false, message: `Invalid marker index: ${index}` };
      }

      const markerAny = markers[index] as unknown as
        | Record<string, unknown>
        | undefined;
      if (markerAny?.lock) {
        return {
          success: false,
          message: "Marker is locked and cannot be removed",
        };
      }

      if (typeof (window as any).Markers?.deleteMarker === "function") {
        (window as any).Markers.deleteMarker(index);
        if (typeof (window as any).drawMarkers === "function") {
          (window as any).drawMarkers();
        }
        return { success: true, message: `Removed marker ${index}` };
      }
      return { success: false, message: "Markers.deleteMarker not available" };
    },
  },

  // Military actions
  "military.generate": {
    description: "Generate military units for all states",
    requiresConfirmation: true,
    execute: () => {
      if (typeof (window as any).Military?.generate === "function") {
        (window as any).Military.generate();
        if (typeof (window as any).drawMilitary === "function") {
          (window as any).drawMilitary();
        }
        return { success: true, message: "Generated military units" };
      }
      return { success: false, message: "Military.generate not available" };
    },
  },

  // Zone actions
  "zones.generate": {
    description: "Generate zones on the map",
    requiresConfirmation: true,
    execute: (args) => {
      const count = (args.count as number) || 5;
      if (typeof (window as any).Zones?.generate === "function") {
        (window as any).Zones.generate(count);
        if (typeof (window as any).drawZones === "function") {
          (window as any).drawZones();
        }
        return {
          success: true,
          message: `Generated zones. Now have ${pack.zones?.filter((z) => z.i).length || 0} zones.`,
        };
      }
      return { success: false, message: "Zones.generate not available" };
    },
  },

  // Ice actions
  "ice.generate": {
    description: "Generate ice/icebergs on the map",
    requiresConfirmation: false,
    execute: () => {
      if (typeof (window as any).Ice?.generate === "function") {
        (window as any).Ice.generate();
        if (typeof (window as any).drawIce === "function") {
          (window as any).drawIce();
        }
        return { success: true, message: "Generated ice" };
      }
      return { success: false, message: "Ice.generate not available" };
    },
  },

  // Relief icons
  "relief.regenerate": {
    description: "Regenerate relief icons (mountains, hills, etc.)",
    requiresConfirmation: false,
    execute: () => {
      if (typeof (window as any).ReliefIcons?.draw === "function") {
        (window as any).ReliefIcons.draw();
        return { success: true, message: "Regenerated relief icons" };
      }
      return { success: false, message: "ReliefIcons.draw not available" };
    },
  },

  // Labels
  "labels.regenerate": {
    description: "Regenerate all map labels",
    requiresConfirmation: false,
    execute: () => {
      if (typeof (window as any).drawLabels === "function") {
        (window as any).drawLabels();
        return { success: true, message: "Regenerated labels" };
      }
      return { success: false, message: "drawLabels not available" };
    },
  },
};

registerCommand({
  name: "executeAction",
  description: `Execute an advanced editor action. Available actions: ${Object.keys(SAFE_ACTIONS).join(", ")}`,
  parameters: {
    action: {
      type: "string",
      description: `Action to execute. One of: ${Object.keys(SAFE_ACTIONS).join(", ")}`,
      enum: Object.keys(SAFE_ACTIONS),
    },
    args: {
      type: "string",
      description:
        'Optional JSON string of arguments for the action (e.g., \'{"x": 100, "y": 200}\' for markers.add)',
    },
  },
  requiresConfirmation: false, // Individual actions handle their own confirmation
  execute: async (params) => {
    const actionName = params.action as string;
    let args: Record<string, unknown> = {};

    // Parse args if provided as string
    if (params.args) {
      if (typeof params.args === "string") {
        try {
          args = JSON.parse(params.args);
        } catch {
          return { success: false, message: "Invalid JSON in args parameter" };
        }
      } else if (typeof params.args === "object") {
        args = params.args as Record<string, unknown>;
      }
    }

    if (!actionName) {
      return {
        success: false,
        message: `Action name is required. Available actions: ${Object.keys(SAFE_ACTIONS).join(", ")}`,
      };
    }

    const action = SAFE_ACTIONS[actionName];
    if (!action) {
      return {
        success: false,
        message: `Unknown action: ${actionName}. Available actions: ${Object.keys(SAFE_ACTIONS).join(", ")}`,
      };
    }

    // Note: confirmation is handled at the command level if needed
    // For now, we trust that destructive actions are marked appropriately
    try {
      return await action.execute(args);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      return { success: false, message: `Action failed: ${message}` };
    }
  },
});

registerCommand({
  name: "listAvailableActions",
  description:
    "List all available actions that can be executed with executeAction",
  parameters: {},
  requiresConfirmation: false,
  execute: () => {
    const lines = Object.entries(SAFE_ACTIONS).map(([name, action]) => {
      return `- ${name}: ${action.description}${action.requiresConfirmation ? " [DESTRUCTIVE]" : ""}`;
    });
    return {
      success: true,
      message: `Available actions (${Object.keys(SAFE_ACTIONS).length}):\n${lines.join("\n")}`,
    };
  },
});

// ============================================================================
// ADDITIONAL MODIFICATION COMMANDS
// ============================================================================

registerCommand({
  name: "moveBurg",
  description: "Move a burg to new coordinates",
  parameters: {
    burgId: {
      type: "number",
      description: "ID of the burg to move",
    },
    x: {
      type: "number",
      description: "New x coordinate",
    },
    y: {
      type: "number",
      description: "New y coordinate",
    },
  },
  requiresConfirmation: true,
  execute: (params) => {
    const burgId = params.burgId as number;
    const x = params.x as number;
    const y = params.y as number;

    if (burgId === undefined || x === undefined || y === undefined) {
      return { success: false, message: "burgId, x, and y are required" };
    }

    if (
      !pack.burgs[burgId] ||
      !pack.burgs[burgId].i ||
      pack.burgs[burgId].removed
    ) {
      return { success: false, message: `Burg ${burgId} not found or removed` };
    }

    if (pack.burgs[burgId].lock) {
      return {
        success: false,
        message: `Burg "${pack.burgs[burgId].name}" is locked`,
      };
    }

    if (x < 0 || x > graphWidth || y < 0 || y > graphHeight) {
      return {
        success: false,
        message: `Coordinates (${x}, ${y}) are outside map bounds`,
      };
    }

    const cellId = window.findCell(x, y);
    if (cellId === undefined || pack.cells.h[cellId] < 20) {
      return {
        success: false,
        message: "Target location is in water. Choose a land location.",
      };
    }

    const burg = pack.burgs[burgId];
    const oldX = burg.x;
    const oldY = burg.y;

    burg.x = x;
    burg.y = y;
    burg.cell = cellId;
    pack.cells.burg[cellId] = burgId;

    // Re-render
    if (typeof drawBurgIcons === "function") drawBurgIcons();
    if (typeof drawBurgLabels === "function") drawBurgLabels();

    return {
      success: true,
      message: `Moved burg "${burg.name}" from (${Math.round(oldX!)}, ${Math.round(oldY!)}) to (${Math.round(x)}, ${Math.round(y)})`,
    };
  },
});

registerCommand({
  name: "setBurgPopulation",
  description: "Set the population of a burg",
  parameters: {
    burgId: {
      type: "number",
      description: "ID of the burg",
    },
    population: {
      type: "number",
      description:
        "New population value (in thousands, e.g. 5.2 means 5200 people)",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const burgId = params.burgId as number;
    const population = params.population as number;

    if (burgId === undefined || population === undefined) {
      return { success: false, message: "burgId and population are required" };
    }

    if (
      !pack.burgs[burgId] ||
      !pack.burgs[burgId].i ||
      pack.burgs[burgId].removed
    ) {
      return { success: false, message: `Burg ${burgId} not found or removed` };
    }

    if (population < 0) {
      return { success: false, message: "Population cannot be negative" };
    }

    const burg = pack.burgs[burgId];
    const oldPop = burg.population;
    burg.population = population;

    return {
      success: true,
      message: `Set population of "${burg.name}" to ${population}k (was ${oldPop}k)`,
      data: { burgId, name: burg.name, population },
    };
  },
});

registerCommand({
  name: "reassignBurgState",
  description: "Move a burg to a different state",
  parameters: {
    burgId: {
      type: "number",
      description: "ID of the burg to reassign",
    },
    stateId: {
      type: "number",
      description: "ID of the target state (0 for neutral)",
    },
  },
  requiresConfirmation: true,
  execute: (params) => {
    const burgId = params.burgId as number;
    const stateId = params.stateId as number;

    if (burgId === undefined || stateId === undefined) {
      return { success: false, message: "burgId and stateId are required" };
    }

    if (
      !pack.burgs[burgId] ||
      !pack.burgs[burgId].i ||
      pack.burgs[burgId].removed
    ) {
      return { success: false, message: `Burg ${burgId} not found or removed` };
    }

    if (pack.burgs[burgId].lock) {
      return {
        success: false,
        message: `Burg "${pack.burgs[burgId].name}" is locked`,
      };
    }

    if (
      stateId < 0 ||
      stateId >= pack.states.length ||
      (stateId > 0 && pack.states[stateId].removed)
    ) {
      return {
        success: false,
        message: `State ${stateId} not found or removed`,
      };
    }

    const burg = pack.burgs[burgId];
    const oldStateId = burg.state;
    const oldStateName =
      oldStateId !== undefined && oldStateId > 0
        ? pack.states[oldStateId].name
        : "Neutrals";

    burg.state = stateId;
    const cellId = burg.cell;
    pack.cells.state[cellId] = stateId;

    const newStateName = stateId > 0 ? pack.states[stateId].name : "Neutrals";

    // Re-render states
    if (typeof drawStates === "function") drawStates();
    if (typeof drawBorders === "function") drawBorders();
    if (typeof BurgsAndStates?.drawStateLabels === "function")
      BurgsAndStates.drawStateLabels();

    return {
      success: true,
      message: `Reassigned burg "${burg.name}" from ${oldStateName} to ${newStateName}`,
      data: {
        burgId,
        name: burg.name,
        oldState: oldStateName,
        newState: newStateName,
      },
    };
  },
});

registerCommand({
  name: "setStateCapital",
  description: "Change a state's capital to a different burg",
  parameters: {
    stateId: {
      type: "number",
      description: "ID of the state",
    },
    burgId: {
      type: "number",
      description: "ID of the burg to make the new capital",
    },
  },
  requiresConfirmation: true,
  execute: (params) => {
    const stateId = params.stateId as number;
    const burgId = params.burgId as number;

    if (stateId === undefined || burgId === undefined) {
      return { success: false, message: "stateId and burgId are required" };
    }

    if (
      stateId < 1 ||
      stateId >= pack.states.length ||
      pack.states[stateId].removed
    ) {
      return {
        success: false,
        message: `State ${stateId} not found or removed`,
      };
    }

    if (
      !pack.burgs[burgId] ||
      !pack.burgs[burgId].i ||
      pack.burgs[burgId].removed
    ) {
      return { success: false, message: `Burg ${burgId} not found or removed` };
    }

    if (pack.states[stateId].lock) {
      return {
        success: false,
        message: `State "${pack.states[stateId].name}" is locked`,
      };
    }

    const state = pack.states[stateId];
    const oldCapitalId = state.capital;
    const oldCapitalName = oldCapitalId
      ? pack.burgs[oldCapitalId]?.name
      : "none";

    // Demote old capital
    if (oldCapitalId && pack.burgs[oldCapitalId]) {
      pack.burgs[oldCapitalId].capital = 0;
    }

    // Promote new capital
    state.capital = burgId;
    pack.burgs[burgId].capital = 1;
    pack.burgs[burgId].state = stateId;

    // Re-render
    if (typeof drawBurgIcons === "function") drawBurgIcons();
    if (typeof drawBurgLabels === "function") drawBurgLabels();
    if (typeof BurgsAndStates?.drawStateLabels === "function")
      BurgsAndStates.drawStateLabels();

    return {
      success: true,
      message: `Changed capital of "${state.name}" from "${oldCapitalName}" to "${pack.burgs[burgId].name}"`,
      data: {
        stateId,
        stateName: state.name,
        newCapitalId: burgId,
        newCapitalName: pack.burgs[burgId].name,
      },
    };
  },
});

registerCommand({
  name: "addMarker",
  description: "Add a map marker with optional icon at specified coordinates",
  parameters: {
    x: {
      type: "number",
      description: "X coordinate for the marker",
    },
    y: {
      type: "number",
      description: "Y coordinate for the marker",
    },
    type: {
      type: "string",
      description: "Marker type (optional, defaults to 'marker')",
    },
    icon: {
      type: "string",
      description:
        "Emoji icon for the marker (optional, defaults to pin emoji)",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const x = params.x as number;
    const y = params.y as number;
    const type = (params.type as string) || "marker";
    const icon = (params.icon as string) || "\u{1F4CD}";

    if (x === undefined || y === undefined) {
      return { success: false, message: "x and y coordinates are required" };
    }

    if (x < 0 || x > graphWidth || y < 0 || y > graphHeight) {
      return {
        success: false,
        message: `Coordinates (${x}, ${y}) are outside map bounds`,
      };
    }

    if (typeof (window as any).Markers?.add === "function") {
      const cell = window.findCell(x, y);
      const markerId = (window as any).Markers.add({ x, y, cell, type, icon });
      if (typeof (window as any).drawMarkers === "function") {
        (window as any).drawMarkers();
      }
      return {
        success: true,
        message: `Added marker at (${Math.round(x)}, ${Math.round(y)})`,
        data: { markerId },
      };
    }
    return { success: false, message: "Markers module not available" };
  },
});

registerCommand({
  name: "removeMarker",
  description: "Remove a map marker by its index",
  parameters: {
    index: {
      type: "number",
      description: "Index of the marker to remove",
    },
  },
  requiresConfirmation: true,
  execute: (params) => {
    const index = params.index as number;

    if (index === undefined) {
      return { success: false, message: "index is required" };
    }

    const markers = pack.markers || [];
    if (index < 0 || index >= markers.length) {
      return {
        success: false,
        message: `Invalid marker index: ${index}. Total markers: ${markers.length}`,
      };
    }

    const markerAny = markers[index] as unknown as
      | Record<string, unknown>
      | undefined;
    if (markerAny?.lock) {
      return {
        success: false,
        message: "Marker is locked and cannot be removed",
      };
    }

    if (typeof (window as any).Markers?.deleteMarker === "function") {
      (window as any).Markers.deleteMarker(index);
      if (typeof (window as any).drawMarkers === "function") {
        (window as any).drawMarkers();
      }
      return { success: true, message: `Removed marker at index ${index}` };
    }
    return { success: false, message: "Markers module not available" };
  },
});

registerCommand({
  name: "setRiverName",
  description: "Rename a river",
  parameters: {
    riverId: {
      type: "number",
      description: "ID of the river to rename",
    },
    name: {
      type: "string",
      description: "New name for the river",
    },
  },
  requiresConfirmation: false,
  execute: (params) => {
    const riverId = params.riverId as number;
    const name = params.name as string;

    if (riverId === undefined || !name) {
      return { success: false, message: "riverId and name are required" };
    }

    const river = pack.rivers?.find((r) => r.i === riverId);
    if (!river) {
      return { success: false, message: `River ${riverId} not found` };
    }

    const oldName = river.name;
    river.name = name;

    // Update the SVG label if it exists
    const labelEl = document.querySelector(
      `#rivers text[data-river="${riverId}"], #riverLabels text[data-river="${riverId}"]`,
    );
    if (labelEl) {
      labelEl.textContent = name;
    }

    return {
      success: true,
      message: `Renamed river from "${oldName}" to "${name}"`,
      data: { riverId, oldName, newName: name },
    };
  },
});
