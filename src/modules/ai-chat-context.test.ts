/**
 * @module ai-chat-context.test
 * @description Tests for AI chat context extraction and prompt generation.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createMinimalGrid,
  createMinimalPack,
  resetGlobalMocks,
  setupGlobalMocks,
} from "../test-utils";
import {
  detectIntent,
  getBurgDetails,
  getBurgsSummary,
  getMapContext,
  getMapStats,
  getStateDetails,
  getStatesSummary,
  getSystemPrompt,
  getToolsForIntent,
} from "./ai-chat-context";

describe("ai-chat-context", () => {
  beforeEach(() => {
    setupGlobalMocks();
    globalThis.pack = createMinimalPack();
    globalThis.grid = createMinimalGrid();
  });

  afterEach(() => {
    resetGlobalMocks();
  });

  describe("detectIntent", () => {
    it("should detect generation intent", () => {
      expect(detectIntent("create a map")).toBe("generation");
      expect(detectIntent("generate new world")).toBe("generation");
      expect(detectIntent("make me a continent")).toBe("generation");
    });

    it("should detect query intent", () => {
      expect(detectIntent("what is the largest state?")).toBe("query");
      expect(detectIntent("list all burgs")).toBe("query");
      expect(detectIntent("describe state 1")).toBe("query");
      expect(detectIntent("where are the mountains?")).toBe("query");
    });

    it("should detect modification intent", () => {
      expect(detectIntent("rename state 1 to Empire")).toBe("modification");
      expect(detectIntent("add a burg here")).toBe("modification");
      expect(detectIntent("set state color to red")).toBe("modification");
    });

    it("should detect navigation intent", () => {
      expect(detectIntent("show rivers")).toBe("navigation");
      expect(detectIntent("zoom to capital")).toBe("navigation");
      expect(detectIntent("toggle heightmap")).toBe("navigation");
    });

    it("should default to general intent", () => {
      expect(detectIntent("hello world")).toBe("general");
      expect(detectIntent("I like maps")).toBe("general");
    });

    it("should detect 'build a world' as generation intent", () => {
      expect(detectIntent("build a world")).toBe("generation");
    });

    it("should detect 'new map' as generation intent", () => {
      expect(detectIntent("new map please")).toBe("generation");
    });

    it("should detect 'how many states' as query intent", () => {
      expect(detectIntent("how many states are there?")).toBe("query");
    });

    it("should detect 'find the capital' as query intent", () => {
      expect(detectIntent("find the capital city")).toBe("query");
    });

    it("should detect 'move the burg' as modification intent", () => {
      expect(detectIntent("move the burg to a new location")).toBe(
        "modification",
      );
    });

    it("should detect 'color the state' as modification intent", () => {
      expect(detectIntent("color the state red")).toBe("modification");
    });

    it("should detect 'hide rivers' as navigation intent", () => {
      expect(detectIntent("hide rivers on the map")).toBe("navigation");
    });

    it("should detect 'display borders' as navigation intent", () => {
      expect(detectIntent("display borders")).toBe("navigation");
    });
  });

  describe("getToolsForIntent", () => {
    it("should return generation tools for generation intent", () => {
      const tools = getToolsForIntent("generation");
      expect(tools).toContain("configureAndGenerate");
      expect(tools).toContain("newMap");
      expect(tools).not.toContain("renameState");
    });

    it("should return query tools for query intent", () => {
      const tools = getToolsForIntent("query");
      expect(tools).toContain("getEntityList");
      expect(tools).toContain("describeState");
      expect(tools).toContain("whatIsAt");
      expect(tools).toContain("findRegion");
    });

    it("should return modification tools for modification intent", () => {
      const tools = getToolsForIntent("modification");
      expect(tools).toContain("renameState");
      expect(tools).toContain("addBurg");
      expect(tools).toContain("setStateColor");
    });

    it("should return navigation tools for navigation intent", () => {
      const tools = getToolsForIntent("navigation");
      expect(tools).toContain("toggleLayer");
      expect(tools).toContain("zoomToBurg");
      expect(tools).toContain("zoomToState");
    });

    it("should include executeAction in all non-general intents", () => {
      const intents = [
        "generation",
        "query",
        "modification",
        "navigation",
      ] as const;
      for (const intent of intents) {
        const tools = getToolsForIntent(intent);
        expect(tools).toContain("executeAction");
      }
    });

    it("should return empty array for general intent", () => {
      const tools = getToolsForIntent("general");
      expect(tools).toEqual([]);
    });

    it("should return findRegion for query intent", () => {
      const tools = getToolsForIntent("query");
      expect(tools).toContain("findRegion");
    });
  });

  describe("getSystemPrompt", () => {
    it("should include tool examples based on intent", () => {
      const prompt = getSystemPrompt("modification", "medium");
      expect(prompt).toContain("TOOL: renameBurg");
      expect(prompt).toContain("EXAMPLE:");
    });

    it("should adapt to model profile (small)", () => {
      const prompt = getSystemPrompt("general", "small");
      // Small profile should have limited context
      expect(prompt).toContain("MUST use tool calls");
      // Should not contain full lists of everything if logic is correct
      // (Testing limits is hard without parsing, but we can check role instruction)
    });

    it("should adapt to model profile (large)", () => {
      const prompt = getSystemPrompt("general", "large");
      expect(prompt).toContain("STATES");
      // Large profile gets more context
    });

    it("should minimize context for generation intent", () => {
      const prompt = getSystemPrompt("generation", "medium");
      expect(prompt).toContain("Current map will be replaced");
      expect(prompt).not.toContain("## STATES (id:name)");
    });

    it("should include coordinate bounds in rules", () => {
      const prompt = getSystemPrompt("query", "medium");
      expect(prompt).toContain("0-100 for x");
      expect(prompt).toContain("0-100 for y");
    });

    it("should include entity overview for query intent", () => {
      const prompt = getSystemPrompt("query", "medium");
      expect(prompt).toContain("## STATES");
      expect(prompt).toContain("## RIVERS");
    });

    it("should include JSON fallback instruction", () => {
      const prompt = getSystemPrompt("general", "medium");
      expect(prompt).toContain('"commands"');
    });

    it("should include map dimensions", () => {
      const prompt = getSystemPrompt("general", "medium");
      expect(prompt).toContain("100 x 100");
    });

    it("should include tool examples for navigation intent", () => {
      const prompt = getSystemPrompt("navigation", "medium");
      expect(prompt).toContain("TOOL: zoomToState");
      expect(prompt).toContain("TOOL: toggleLayer");
    });
  });

  describe("getMapContext", () => {
    it("should return correct entity counts", () => {
      const context = getMapContext();
      expect(context.statesCount).toBe(1);
      expect(context.burgsCount).toBe(1);
    });

    it("should detect largest state by burg count", () => {
      // Add a second burg to state 1
      pack.burgs.push({
        i: 2,
        cell: 5,
        x: 84,
        y: 50,
        state: 1,
        culture: 1,
        name: "Second City",
        feature: 2,
        capital: 0,
        port: 0,
        population: 2,
        type: "Generic",
      } as any);

      const context = getMapContext();
      expect(context.largestState).toBeDefined();
      expect(context.largestState!.name).toBe("Test Kingdom");
      expect(context.largestState!.burgsCount).toBe(2);
    });
  });

  describe("getStatesSummary", () => {
    it("should return formatted state summary", () => {
      const summary = getStatesSummary();
      expect(summary).toContain("States (");
      expect(summary).toContain("Test Kingdom");
    });

    it("should handle empty states", () => {
      pack.states = [{ i: 0, name: "Neutrals" } as any];
      const summary = getStatesSummary();
      expect(summary).toContain("No states");
    });
  });

  describe("getBurgsSummary", () => {
    it("should return formatted burg summary", () => {
      const summary = getBurgsSummary();
      expect(summary).toContain("Test City");
      expect(summary).toContain("Burgs (");
    });

    it("should filter by stateId", () => {
      // Add a burg in a different state
      pack.states.push({
        i: 2,
        name: "Other Kingdom",
        color: "#ff0000",
        capital: 2,
        center: 5,
        culture: 1,
        form: "Republic",
      } as any);
      pack.burgs.push({
        i: 2,
        cell: 5,
        x: 84,
        y: 50,
        state: 2,
        culture: 1,
        name: "Other City",
        feature: 2,
        capital: 1,
        port: 0,
        population: 3,
        type: "Generic",
      } as any);

      const filtered = getBurgsSummary(1);
      expect(filtered).toContain("Test City");
      expect(filtered).not.toContain("Other City");

      const filtered2 = getBurgsSummary(2);
      expect(filtered2).toContain("Other City");
      expect(filtered2).not.toContain("Test City");
    });
  });

  describe("getStateDetails", () => {
    it("should return detailed state info", () => {
      const details = getStateDetails(1);
      expect(details).toContain("Test Kingdom");
      expect(details).toContain("Monarchy");
      expect(details).toContain("Test City");
      expect(details).toContain("#4287f5");
    });

    it("should return not found for invalid state", () => {
      const details = getStateDetails(99);
      expect(details).toContain("not found");
    });

    it("should return not found for placeholder state 0", () => {
      const details = getStateDetails(0);
      expect(details).toContain("not found");
    });
  });

  describe("getBurgDetails", () => {
    it("should return detailed burg info", () => {
      const details = getBurgDetails(1);
      expect(details).toContain("Test City");
      expect(details).toContain("Test Kingdom");
      expect(details).toContain("Capital: Yes");
      expect(details).toContain("Position: (50, 50)");
    });

    it("should return not found for invalid burg", () => {
      const details = getBurgDetails(99);
      expect(details).toContain("not found");
    });

    it("should return not found for placeholder burg 0", () => {
      const details = getBurgDetails(0);
      expect(details).toContain("not found");
    });
  });

  describe("getMapStats", () => {
    it("should return map statistics with cell counts", () => {
      const stats = getMapStats();
      expect(stats).toContain("Map Statistics");
      expect(stats).toContain("test-seed");
      expect(stats).toContain("100 x 100");
      expect(stats).toContain("Total cells: 9");
      expect(stats).toContain("Land cells: 5");
      expect(stats).toContain("Water cells: 4");
    });
  });
});
