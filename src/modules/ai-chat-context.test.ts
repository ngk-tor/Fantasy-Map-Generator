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
  getMapContext,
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
  });

  describe("getMapContext", () => {
    it("should return correct entity counts", () => {
      const context = getMapContext();
      expect(context.statesCount).toBe(1);
      expect(context.burgsCount).toBe(1);
    });
  });
});
