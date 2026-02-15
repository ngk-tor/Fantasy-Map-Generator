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

    it("should have all four quadrant keys", () => {
      const summary = getSpatialSummary();

      expect(summary.quadrants).toHaveProperty("nw");
      expect(summary.quadrants).toHaveProperty("ne");
      expect(summary.quadrants).toHaveProperty("sw");
      expect(summary.quadrants).toHaveProperty("se");
    });

    it("should include major features", () => {
      const summary = getSpatialSummary();

      expect(Array.isArray(summary.majorFeatures)).toBe(true);
    });

    it("should report land/water ratio as percentage", () => {
      const summary = getSpatialSummary();

      expect(typeof summary.landWaterRatio).toBe("number");
      expect(summary.landWaterRatio).toBeGreaterThanOrEqual(0);
      expect(summary.landWaterRatio).toBeLessThanOrEqual(100);
    });

    it("should include biome distribution", () => {
      const summary = getSpatialSummary();

      expect(typeof summary.biomes).toBe("object");
      expect(summary.biomes).not.toBeNull();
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

    it("should find mountains (h>70)", () => {
      const count = 4;
      pack.cells.i = Array.from({length: count}, (_, i) => i);
      pack.cells.p = [
        [200, 200],
        [400, 400],
        [600, 600],
        [800, 800],
      ] as any;
      pack.cells.h = new Uint8Array([25, 75, 30, 25]);
      pack.cells.biome = new Uint16Array(count).fill(1);
      pack.cells.t = new Int8Array(count).fill(2);
      pack.cells.f = new Uint16Array(count).fill(0);

      const result = findRegionByDescription("mountains");

      expect(result).not.toBeNull();
      expect(result?.x).toBe(400);
      expect(result?.y).toBe(400);
    });

    it("should find forests by biome name", () => {
      const count = 4;
      pack.cells.i = Array.from({length: count}, (_, i) => i);
      pack.cells.p = [
        [200, 200],
        [400, 400],
        [600, 600],
        [800, 800],
      ] as any;
      pack.cells.h = new Uint8Array([25, 25, 25, 25]);
      pack.cells.biome = new Uint16Array([1, 2, 1, 1]); // index 2 = "Forest"
      pack.cells.t = new Int8Array(count).fill(2);
      pack.cells.f = new Uint16Array(count).fill(0);

      const result = findRegionByDescription("forest");

      expect(result).not.toBeNull();
      expect(result?.x).toBe(400);
      expect(result?.y).toBe(400);
    });

    it("should find coastal cells (t=1)", () => {
      const count = 4;
      pack.cells.i = Array.from({length: count}, (_, i) => i);
      pack.cells.p = [
        [200, 200],
        [400, 400],
        [600, 600],
        [800, 800],
      ] as any;
      pack.cells.h = new Uint8Array([25, 25, 25, 25]);
      pack.cells.biome = new Uint16Array(count).fill(1);
      pack.cells.t = new Int8Array([2, 1, 2, 2]); // cell 1 is coastal
      pack.cells.f = new Uint16Array(count).fill(0);

      const result = findRegionByDescription("coast");

      expect(result).not.toBeNull();
      expect(result?.x).toBe(400);
      expect(result?.y).toBe(400);
    });

    it("should find by compound query (northern mountains)", () => {
      const count = 4;
      pack.cells.i = Array.from({length: count}, (_, i) => i);
      pack.cells.p = [
        [500, 100], // North, mountain
        [500, 700], // South, mountain
        [200, 100], // North, flat
        [200, 700], // South, flat
      ] as any;
      pack.cells.h = new Uint8Array([75, 75, 25, 25]);
      pack.cells.biome = new Uint16Array(count).fill(1);
      pack.cells.t = new Int8Array(count).fill(2);
      pack.cells.f = new Uint16Array(count).fill(0);

      const result = findRegionByDescription("northern mountains");

      expect(result).not.toBeNull();
      expect(result?.y).toBe(100);
      expect(result?.x).toBe(500);
    });

    it("should find center region", () => {
      const count = 4;
      pack.cells.i = Array.from({length: count}, (_, i) => i);
      pack.cells.p = [
        [500, 400], // Center of 1000x800 map
        [50, 50],   // Top-left corner
        [950, 50],  // Top-right corner
        [50, 750],  // Bottom-left corner
      ] as any;
      pack.cells.h = new Uint8Array([25, 25, 25, 25]);
      pack.cells.biome = new Uint16Array(count).fill(1);
      pack.cells.t = new Int8Array(count).fill(2);
      pack.cells.f = new Uint16Array(count).fill(0);

      const result = findRegionByDescription("center");

      expect(result).not.toBeNull();
      expect(result?.x).toBe(500);
      expect(result?.y).toBe(400);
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

    it("should describe shelf sea (h 10-19)", () => {
      (globalThis.findCell as any).mockReturnValue(0);
      pack.cells.h[0] = 15;
      pack.cells.biome[0] = 0;

      const desc = describeCoordinate(10, 10);
      expect(desc).toContain("Shelf Sea");
    });

    it("should describe high mountains (h>70)", () => {
      (globalThis.findCell as any).mockReturnValue(1);
      pack.cells.h[1] = 75;
      pack.cells.biome[1] = 1;

      const desc = describeCoordinate(10, 10);
      expect(desc).toContain("High Mountains");
    });

    it("should describe mountains (h 50-70)", () => {
      (globalThis.findCell as any).mockReturnValue(1);
      pack.cells.h[1] = 55;
      pack.cells.biome[1] = 1;

      const desc = describeCoordinate(10, 10);
      expect(desc).toContain("Mountains");
      expect(desc).not.toContain("High Mountains");
    });

    it("should describe hills (h 40-50)", () => {
      (globalThis.findCell as any).mockReturnValue(1);
      pack.cells.h[1] = 45;
      pack.cells.biome[1] = 1;

      const desc = describeCoordinate(10, 10);
      expect(desc).toContain("Hills");
    });

    it("should include state and culture info for land cell", () => {
      (globalThis.findCell as any).mockReturnValue(4);
      pack.cells.h[4] = 30;
      pack.cells.biome[4] = 1;
      pack.cells.state[4] = 1;
      pack.cells.culture[4] = 1;

      const desc = describeCoordinate(50, 50);
      expect(desc).toContain("Test Kingdom");
      expect(desc).toContain("Testian");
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
