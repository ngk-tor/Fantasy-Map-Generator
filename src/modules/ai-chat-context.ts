/**
 * @module ai-chat-context
 * @description Extracts map context for LLM prompts.
 *
 * Generates summaries of the current map state to provide context
 * to the AI assistant about what entities exist and their properties.
 * Also handles intent classification and prompt optimization for different models.
 */

import { classifyOctant } from "./ai-chat-spatial";
import type { MapContext, ModelProfile, UserIntent } from "./ai-chat-types";

/**
 * Detect the user's intent from their message.
 */
export function detectIntent(message: string): UserIntent {
  const msg = message.toLowerCase();

  // Generation requires an explicit map-scale signal: a creation verb paired
  // with a world-scale noun (or an unambiguous phrase). Bare "make"/"create"/
  // "add" must NOT route here — that previously turned "make X bigger" into a
  // map-destroying suggestion (see AI_CHAT_SPATIAL_PLAN.md Q2).
  const genVerb = /\b(create|generate|make|build|regenerate)\b/.test(msg);
  const worldNoun =
    /\b(map|world|continent|realm|landmass|terrain|archipelago)\b/.test(msg);
  if (
    msg.includes("new map") ||
    msg.includes("start over") ||
    msg.includes("start from scratch") ||
    (genVerb && worldNoun)
  ) {
    return "generation";
  }

  // Modification verbs are checked before query so "rename the kingdom" doesn't
  // get swallowed by the query branch, and before generation so "make bigger" wins.
  if (
    msg.includes("rename") ||
    msg.includes("resize") ||
    msg.includes("add ") ||
    msg.includes("remove") ||
    msg.includes("delete") ||
    msg.includes("change") ||
    msg.includes("set ") ||
    msg.includes("move") ||
    msg.includes("color") ||
    msg.includes("bigger") ||
    msg.includes("smaller") ||
    msg.includes("raise") ||
    msg.includes("create ") ||
    msg.includes("make ")
  ) {
    return "modification";
  }

  // Query keywords
  if (
    msg.includes("what") ||
    msg.includes("describe") ||
    msg.includes("list") ||
    msg.includes("tell me about") ||
    msg.includes("how many") ||
    msg.includes("where") ||
    msg.includes("find")
  ) {
    return "query";
  }

  // Navigation keywords
  if (
    msg.includes("show") ||
    msg.includes("zoom") ||
    msg.includes("toggle") ||
    msg.includes("hide") ||
    msg.includes("display") ||
    msg.includes("view")
  ) {
    return "navigation";
  }

  return "general";
}

/**
 * Get a summary of the current map state for the LLM context.
 */
export function getMapContext(): MapContext {
  const { states, burgs, cultures, religions, rivers } = pack;

  const activeStates = states.filter((s) => s.i && !s.removed);
  const activeBurgs = burgs.filter((b) => b.i && !b.removed);
  const activeCultures = cultures.filter((c) => c.i && !c.removed);
  const activeReligions = religions.filter((r) => r.i && !r.removed);
  const activeRivers = rivers.filter((r) => r.i);

  // Find largest state by burg count
  let largestState: { name: string; burgsCount: number } | undefined;
  if (activeStates.length > 0) {
    const stateBurgCounts = new Map<number, number>();
    for (const burg of activeBurgs) {
      if (burg.state) {
        stateBurgCounts.set(
          burg.state,
          (stateBurgCounts.get(burg.state) || 0) + 1,
        );
      }
    }

    let maxBurgs = 0;
    let maxStateId = 0;
    for (const [stateId, count] of stateBurgCounts) {
      if (count > maxBurgs) {
        maxBurgs = count;
        maxStateId = stateId;
      }
    }

    if (maxStateId) {
      const state = states[maxStateId];
      largestState = { name: state.name || "Unknown", burgsCount: maxBurgs };
    }
  }

  return {
    statesCount: activeStates.length,
    burgsCount: activeBurgs.length,
    culturesCount: activeCultures.length,
    religionsCount: activeReligions.length,
    riversCount: activeRivers.length,
    largestState,
    mapSeed: seed,
    mapWidth: graphWidth,
    mapHeight: graphHeight,
  };
}

/**
 * Get a compact list of all states with their IDs and key info.
 */
function getStatesOverview(limit = 100): string {
  const activeStates = pack.states.filter((s) => s.i && !s.removed);
  if (activeStates.length === 0) return "No states.";

  return (
    activeStates
      .slice(0, limit)
      .map((s) => {
        const capital = pack.burgs.find((b) => b.i === s.capital);
        // Surface capital burg id, octant (from pole), and size so "largest" and
        // "north-west" are answerable from context even without a tool call.
        const capInfo = capital ? `capital: ${capital.name}#${capital.i}` : "";
        const octant = Array.isArray(s.pole)
          ? classifyOctant(s.pole[0], s.pole[1])
          : "";
        const size = s.cells ? `${s.cells} cells` : "";
        const meta = [capInfo, octant, size].filter(Boolean).join(", ");
        return `${s.i}:${s.name}${meta ? ` (${meta})` : ""}`;
      })
      .join("; ") +
    (activeStates.length > limit
      ? `... (+${activeStates.length - limit} more)`
      : "")
  );
}

/**
 * Get a compact list of major burgs (capitals and large cities).
 */
function getMajorBurgsOverview(limit = 20): string {
  const activeBurgs = pack.burgs.filter((b) => b.i && !b.removed);
  if (activeBurgs.length === 0) return "No burgs.";

  // Get capitals and top burgs by population
  const capitals = activeBurgs.filter((b) => b.capital);
  const nonCapitals = activeBurgs
    .filter((b) => !b.capital)
    .sort((a, b) => (b.population || 0) - (a.population || 0))
    .slice(0, limit);

  const majorBurgs = [...capitals, ...nonCapitals].slice(0, limit);

  return majorBurgs
    .map((b) => {
      const state = pack.states[b.state || 0];
      const stateName = state && state.i ? state.name : "Neutral";
      const flags = [b.capital ? "capital" : "", b.port ? "port" : ""]
        .filter(Boolean)
        .join(",");
      return `${b.i}:${b.name} (${stateName}${flags ? `, ${flags}` : ""})`;
    })
    .join("; ");
}

/**
 * Get a compact list of all cultures.
 */
function getCulturesOverview(limit = 30): string {
  const activeCultures = pack.cultures.filter((c) => c.i && !c.removed);
  if (activeCultures.length === 0) return "No cultures.";

  return activeCultures
    .slice(0, limit)
    .map((c) => `${c.i}:${c.name} (${c.type || "Generic"})`)
    .join("; ");
}

/**
 * Get a compact list of all religions.
 */
function getReligionsOverview(limit = 20): string {
  const activeReligions = pack.religions.filter((r) => r.i && !r.removed);
  if (activeReligions.length === 0) return "No religions.";

  return activeReligions
    .slice(0, limit)
    .map((r) => `${r.i}:${r.name} (${r.type || "Folk"})`)
    .join("; ");
}

/**
 * Get a compact list of provinces.
 */
function getProvincesOverview(limit = 30): string {
  const activeProvinces =
    pack.provinces?.filter((p) => p.i && !p.removed) || [];
  if (activeProvinces.length === 0) return "No provinces.";

  const displayProvinces = activeProvinces.slice(0, limit);
  const result = displayProvinces
    .map((p) => {
      const state = pack.states[p.state || 0];
      return `${p.i}:${p.name} (${state?.name || "?"})`;
    })
    .join("; ");

  if (activeProvinces.length > limit) {
    return `${result}; ... and ${activeProvinces.length - limit} more`;
  }
  return result;
}

/**
 * Get a compact list of rivers.
 */
function getRiversOverview(limit = 20): string {
  const activeRivers = pack.rivers?.filter((r) => r.i) || [];
  if (activeRivers.length === 0) return "No rivers.";

  const displayRivers = activeRivers.slice(0, limit);
  const result = displayRivers
    .map((r) => `${r.i}:${r.name || "Unnamed"}`)
    .join("; ");

  if (activeRivers.length > limit) {
    return `${result}; ... and ${activeRivers.length - limit} more`;
  }
  return result;
}

/**
 * Get a compact list of markers.
 */
function getMarkersOverview(limit = 15): string {
  const markers = pack.markers || [];
  if (markers.length === 0) return "No markers.";

  const displayMarkers = markers.slice(0, limit);
  const result = displayMarkers
    .map(
      (m, idx) =>
        `${idx}:${m.type || "marker"} at (${Math.round(m.x)},${Math.round(m.y)})`,
    )
    .join("; ");

  if (markers.length > limit) {
    return `${result}; ... and ${markers.length - limit} more`;
  }
  return result;
}

/**
 * Get specific tool examples based on intent.
 */
function getToolExamples(intent: UserIntent): string {
  switch (intent) {
    case "generation":
      return `
TOOL: configureAndGenerate
USE WHEN: User wants to create a new map or change generation settings
EXAMPLE: {"name": "configureAndGenerate", "params": {"template": "continents", "statesNumber": 5}}`;

    case "query":
      return `
TOOL: getEntityList
USE WHEN: User asks for a list of items (states, cities, etc)
EXAMPLE: {"name": "getEntityList", "params": {"entityType": "states"}}

TOOL: describeState
USE WHEN: User asks about a specific state
EXAMPLE: {"name": "describeState", "params": {"stateId": 3}}`;

    case "modification":
      return `
TOOL: renameBurg
USE WHEN: User wants to rename a city/town
EXAMPLE: {"name": "renameBurg", "params": {"burgId": 12, "newName": "Ironhold"}}

TOOL: addBurg
USE WHEN: User wants to add a new city
EXAMPLE: {"name": "addBurg", "params": {"x": 500, "y": 300, "name": "New Port"}}

TOOL: moveBurg
USE WHEN: User wants to move a burg to new coordinates
EXAMPLE: {"name": "moveBurg", "params": {"burgId": 5, "x": 400, "y": 250}}

TOOL: setStateCapital
USE WHEN: User wants to change a state's capital
EXAMPLE: {"name": "setStateCapital", "params": {"stateId": 2, "burgId": 8}}

TOOL: setRiverName
USE WHEN: User wants to rename a river
EXAMPLE: {"name": "setRiverName", "params": {"riverId": 3, "name": "Silverflow"}}`;

    case "navigation":
      return `
TOOL: zoomToState
USE WHEN: User wants to see a specific state
EXAMPLE: {"name": "zoomToState", "params": {"stateId": 5}}

TOOL: toggleLayer
USE WHEN: User wants to show/hide features
EXAMPLE: {"name": "toggleLayer", "params": {"layerName": "routes"}}`;

    default:
      return "";
  }
}

/**
 * Get recommended tools for intent.
 */
export function getToolsForIntent(intent: UserIntent): string[] {
  // Lookup + spatial tools are merged into EVERY intent. Intent only adds
  // mutation tools; it never removes the model's ability to look at the map
  // (the old behavior stripped findState/whatIsAt from generation, stranding
  // the small-model prompt that ordered "call a lookup tool first").
  const lookupTools = [
    "getEntityList",
    "findBurg",
    "findState",
    "findRiver",
    "findRegion",
    "findStatesInRegion",
    "describeState",
    "describeBurg",
    "describeRiver",
    "whatIsAt",
    "describeMapGeography",
    "getMapStats",
    "listStates",
    "listBurgs",
  ];
  const commonTools = ["executeAction"];

  switch (intent) {
    case "generation":
      return [...lookupTools, "configureAndGenerate", "newMap", ...commonTools];
    case "query":
      return [...lookupTools, ...commonTools];
    case "modification":
      return [
        ...lookupTools,
        "renameState",
        "renameBurg",
        "renameRiver",
        "setRiverName",
        "addBurg",
        "removeBurg",
        "moveBurg",
        "resizeBurg",
        "setBurgPopulation",
        "addMountainRange",
        "reassignBurgState",
        "setStateCapital",
        "setStateColor",
        "setStateForm",
        "renameCulture",
        "renameReligion",
        "addMarker",
        "removeMarker",
        ...commonTools,
      ];
    case "navigation":
      return [
        ...lookupTools,
        "toggleLayer",
        "zoomToBurg",
        "zoomToState",
        ...commonTools,
      ];
    default:
      return []; // All tools will be included if this is empty
  }
}

/**
 * Generate the system prompt with current map context.
 */
export function getSystemPrompt(
  intent: UserIntent = "general",
  profile: ModelProfile = "medium",
): string {
  const ctx = getMapContext();

  // Adjust limits based on profile. Small-profile caps raised to 10/10 and the
  // RIVERS section now included (it's tiny, ~80 tokens) so "near river X" works.
  const limits = {
    small: { states: 10, burgs: 10, cultures: 5, religions: 5, other: 10 },
    medium: { states: 20, burgs: 20, cultures: 10, religions: 10, other: 10 },
    large: { states: 100, burgs: 100, cultures: 50, religions: 50, other: 50 },
  }[profile];

  // Build entity sections
  let entities = "";

  if (intent === "generation") {
    // Minimal entity context for generation
    entities = "Current map will be replaced.";
  } else {
    entities = `## STATES (id:name (capital, region, size))
${getStatesOverview(limits.states)}

## MAJOR BURGS (id:name)
${getMajorBurgsOverview(limits.burgs)}

## CULTURES (id:name)
${getCulturesOverview(limits.cultures)}

## RELIGIONS (id:name)
${getReligionsOverview(limits.religions)}

## RIVERS (id:name)
${getRiversOverview(limits.other)}`;

    if (profile !== "small") {
      entities += `

## PROVINCES (id:name)
${getProvincesOverview(limits.other)}

## MARKERS
${getMarkersOverview(limits.other)}`;
    }
  }

  // Build tool guidance
  const toolExamples = getToolExamples(intent);

  const roleInstruction =
    profile === "small"
      ? "You are a map-making assistant. You MUST use tool calls to interact with the map. Do NOT describe what you would do -- actually call the tool. If you need information first (e.g. to find a state ID), call a lookup tool like findState or getEntityList, then use the result in your next tool call."
      : "You are a fantasy map assistant helping users create and modify their fantasy world map. Use the provided tools to query and modify the map. When a task requires multiple steps (e.g. finding an entity before modifying it), call the lookup tools first, then use the results to complete the task.";

  const prompt = `${roleInstruction}

## MAP OVERVIEW
- Dimensions: ${ctx.mapWidth} x ${ctx.mapHeight} pixels
- Seed: ${ctx.mapSeed}
- ${ctx.statesCount} states, ${ctx.burgsCount} burgs, ${ctx.culturesCount} cultures, ${ctx.religionsCount} religions

${entities}

## AVAILABLE TOOLS
You have tools to query and modify the map.
${toolExamples}

## RULES
1. Use entity IDs from the lists above when referencing entities.
2. For destructive operations (removing, regenerating), ask for confirmation.
3. Coordinates must be within bounds (0-${ctx.mapWidth} for x, 0-${ctx.mapHeight} for y).
4. Land cells have height >= 20; water < 20.
5. Index 0 entities are placeholders - real entities start at index 1.
6. Respect locked entities.

If tools aren't available, output JSON: {"commands": [{"name": "cmd", "params": {...}}]}`;

  return prompt;
}

/**
 * Get a brief summary of states for listing.
 */
export function getStatesSummary(): string {
  const activeStates = pack.states.filter((s) => s.i && !s.removed);

  if (activeStates.length === 0) {
    return "No states exist on the map.";
  }

  const lines = activeStates.map((s) => {
    const burgCount = pack.burgs.filter(
      (b) => b.i && !b.removed && b.state === s.i,
    ).length;
    const capital = pack.burgs.find((b) => b.i === s.capital);
    return `- ${s.name} (ID: ${s.i}): ${burgCount} burgs${capital ? `, capital: ${capital.name}` : ""}${s.lock ? " [LOCKED]" : ""}`;
  });

  return `States (${activeStates.length}):\n${lines.join("\n")}`;
}

/**
 * Get a brief summary of burgs for listing.
 */
export function getBurgsSummary(stateId?: number, limit = 20): string {
  let activeBurgs = pack.burgs.filter((b) => b.i && !b.removed);

  if (stateId !== undefined) {
    activeBurgs = activeBurgs.filter((b) => b.state === stateId);
  }

  if (activeBurgs.length === 0) {
    return stateId !== undefined
      ? `No burgs found in state ${stateId}.`
      : "No burgs exist on the map.";
  }

  const displayBurgs = activeBurgs.slice(0, limit);
  const lines = displayBurgs.map((b) => {
    const state = pack.states[b.state || 0];
    const stateName = state && state.i ? state.name : "Neutral";
    return `- ${b.name} (ID: ${b.i}): ${stateName}${b.capital ? " [CAPITAL]" : ""}${b.port ? " [PORT]" : ""}${b.lock ? " [LOCKED]" : ""}`;
  });

  let result = `Burgs (showing ${displayBurgs.length} of ${activeBurgs.length}):\n${lines.join("\n")}`;
  if (activeBurgs.length > limit) {
    result += `\n... and ${activeBurgs.length - limit} more`;
  }

  return result;
}

/**
 * Get detailed info about a specific state.
 */
export function getStateDetails(stateId: number): string {
  const state = pack.states[stateId];

  if (!state || !state.i || state.removed) {
    return `State with ID ${stateId} not found.`;
  }

  const burgs = pack.burgs.filter(
    (b) => b.i && !b.removed && b.state === stateId,
  );
  const capital = pack.burgs.find((b) => b.i === state.capital);
  const culture = pack.cultures[state.culture || 0];
  const octant = Array.isArray(state.pole)
    ? classifyOctant(state.pole[0], state.pole[1])
    : "Unknown";

  return `State: ${state.name} (ID: ${state.i})
- Full name: ${state.fullName || state.name}
- Form: ${state.form || "Unknown"}
- Capital: ${capital ? `${capital.name} (burg ${capital.i})` : "None"}
- Culture: ${culture ? culture.name : "None"}
- Burgs: ${burgs.length}
- Region: ${octant}
- Size: ${state.cells ?? "?"} cells, area ${state.area ?? "?"}
- Color: ${state.color || "N/A"}
- Locked: ${state.lock ? "Yes" : "No"}`;
}

/**
 * Get detailed info about a specific burg.
 */
export function getBurgDetails(burgId: number): string {
  const burg = pack.burgs[burgId];

  if (!burg || !burg.i || burg.removed) {
    return `Burg with ID ${burgId} not found.`;
  }

  const state = pack.states[burg.state || 0];
  const culture = pack.cultures[burg.culture || 0];
  const feature = pack.features[burg.feature || 0];

  return `Burg: ${burg.name} (ID: ${burg.i})
- Position: (${Math.round(burg.x)}, ${Math.round(burg.y)})
- State: ${state && state.i ? state.name : "Neutral"}
- Culture: ${culture && culture.i ? culture.name : "None"}
- Population: ${burg.population ? Math.round(burg.population * 1000) : "Unknown"}
- Type: ${burg.type || "Unknown"}
- Capital: ${burg.capital ? "Yes" : "No"}
- Port: ${burg.port ? "Yes" : "No"}
- Feature: ${feature ? feature.type : "Unknown"}
- Locked: ${burg.lock ? "Yes" : "No"}`;
}

/**
 * Get map statistics summary.
 */
export function getMapStats(): string {
  const ctx = getMapContext();
  const cells = pack.cells;
  const landCells = cells.i.filter((i) => cells.h[i] >= 20).length;
  const waterCells = cells.i.length - landCells;

  return `Map Statistics:
- Seed: ${ctx.mapSeed}
- Dimensions: ${ctx.mapWidth} x ${ctx.mapHeight}
- Total cells: ${cells.i.length}
- Land cells: ${landCells} (${Math.round((landCells / cells.i.length) * 100)}%)
- Water cells: ${waterCells} (${Math.round((waterCells / cells.i.length) * 100)}%)
- States: ${ctx.statesCount}
- Burgs: ${ctx.burgsCount}
- Cultures: ${ctx.culturesCount}
- Religions: ${ctx.religionsCount}
- Rivers: ${ctx.riversCount}`;
}
