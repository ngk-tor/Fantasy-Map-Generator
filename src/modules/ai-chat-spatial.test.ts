/**
 * @module ai-chat-spatial.test
 * @description Tests for AI chat spatial reasoning functions.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMinimalGrid,
  createMinimalPack,
  resetGlobalMocks,
  setupGlobalMocks,
} from "../test-utils";
import {
  describeCoordinate,
  findRegionByDescription,
  getSpatialSummary,
} from "./ai-chat-spatial";

describe("ai-chat-spatial", () => {
  beforeEach(() => {
    setupGlobalMocks();
    globalThis.pack = createMinimalPack();
    globalThis.grid = createMinimalGrid();
    globalThis.graphWidth = 1000;
    globalThis.graphHeight = 800;
    
    // Mock biomes data
    globalThis.biomesData = {
      i: [0, 1, 2],
      name: ["Marine", "Grassland", "Forest"],
      color: ["#000", "#0f0", "#050"]
    } as any;

    globalThis.distanceScale = 1;
    globalThis.distanceUnitInput = { value: "mi" } as HTMLInputElement;

    // Mock findCell
    globalThis.findCell = vi.fn().mockImplementation((x, y) => {
      // Return 1 for land, 0 for water tests usually
      return 1;
    });
  });

  afterEach(() => {
    resetGlobalMocks();
    vi.clearAllMocks();
  });

  describe("getSpatialSummary", () => {
    it("should return summary with quadrants and stats", () => {
      const summary = getSpatialSummary();

      expect(summary).toHaveProperty("quadrants");
      expect(summary).toHaveProperty("biomes");
      expect(summary).toHaveProperty("landWaterRatio");
    });
  });

  describe("findRegionByDescription", () => {
    it("should find region based on direction (north)", () => {
      // Mock cell positions and data
      const count = 4;
      pack.cells.i = Array.from({length: count}, (_, i) => i);
      pack.cells.p = [
        [500, 100], // North
        [500, 700], // South
        [100, 400], // West
        [900, 400], // East
      ] as any;
      
      pack.cells.h = new Int8Array(count).fill(20);
      pack.cells.biome = new Uint16Array(count).fill(1); // Grassland
      pack.cells.t = new Int8Array(count).fill(0);
      pack.cells.f = new Uint16Array(count).fill(0);
      
      const result = findRegionByDescription("north");
      
      expect(result).not.toBeNull();
      expect(result?.y).toBe(100);
    });

    it("should return null if no good match found", () => {
      const count = 2;
      pack.cells.i = [0, 1];
      pack.cells.p = [[500, 500], [600, 600]] as any;
      pack.cells.h = new Int8Array(count).fill(20);
      pack.cells.biome = new Uint16Array(count).fill(1);
      
      // "magma" is not a keyword
      const result = findRegionByDescription("magma");
      expect(result).toBeNull();
    });
  });

  describe("describeCoordinate", () => {
    it("should describe water cell", () => {
      (globalThis.findCell as any).mockReturnValue(0);
      pack.cells.h[0] = 5; // Deep ocean (<10)
      pack.cells.biome[0] = 0; // Marine
      
      const desc = describeCoordinate(10, 10);
      expect(desc).toContain("Deep Ocean");
    });

    it("should describe land cell with biome", () => {
      (globalThis.findCell as any).mockReturnValue(1);
      pack.cells.h[1] = 20; // Lowlands (<25)
      pack.cells.biome[1] = 1; // Grassland
      
      const desc = describeCoordinate(10, 10);
      expect(desc).toContain("Lowlands");
      expect(desc).toContain("Grassland");
    });

    it("should mention nearest burg if remote", () => {
      (globalThis.findCell as any).mockReturnValue(1);
      pack.cells.h[1] = 20; // Land
      pack.cells.burg[1] = 0; // No burg here
      
      // Add a burg elsewhere
      pack.burgs[1].x = 100;
      pack.burgs[1].y = 100;
      pack.burgs[1].removed = false;
      
      // Query at 200, 200
      const desc = describeCoordinate(200, 200);
      expect(desc).toContain("Nearest city is Test City");
    });
  });
});
