/**
 * @module ai-chat-commands-spatial.test
 * @description Tests for the spatial / entity-aware commands added in the
 * AI chat spatial-commands pass, using the richer createSpatialPack fixture.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSpatialPack,
  resetGlobalMocks,
  setupGlobalMocks,
  setupSpatialMocks,
} from "../test-utils";
import { executeCommand } from "./ai-chat-commands";

describe("ai-chat spatial commands", () => {
  beforeEach(() => {
    setupGlobalMocks();
    globalThis.pack = createSpatialPack();
    globalThis.customization = 0;
    globalThis.graphWidth = 100;
    globalThis.graphHeight = 100;
    globalThis.populationRate = 1000;
    globalThis.urbanization = 1;

    // A grid 1:1 with the pack (g maps cell i → grid i) so the height copy-back
    // in addMountainRange is valid.
    globalThis.grid = {
      cellsDesired: pack.cells.i.length,
      points: pack.cells.p,
      cells: {
        i: pack.cells.i.slice(),
        c: pack.cells.c,
        h: Uint8Array.from(pack.cells.h),
      },
    } as any;
    setupSpatialMocks();

    // Heightmap generator mock: addRange raises every land cell by `height`.
    let hmHeights: Uint8Array = new Uint8Array(0);
    globalThis.HeightmapGenerator = {
      setGraph: (g: any) => {
        hmHeights = Uint8Array.from(g.cells.h);
      },
      addRange: (
        _count: string,
        height: string,
        _rx: unknown,
        _ry: unknown,
        _from: number,
        _to: number,
      ) => {
        const h = Number(height);
        for (let i = 0; i < hmHeights.length; i++) {
          if (hmHeights[i] >= 20)
            hmHeights[i] = Math.min(100, hmHeights[i] + h);
        }
      },
      getHeights: () => hmHeights,
    } as any;

    globalThis.document = {
      querySelector: vi.fn().mockReturnValue(null),
      getElementById: vi.fn().mockReturnValue(null),
    } as any;

    // Entity-module + renderer mocks.
    globalThis.Burgs = {
      add: vi.fn().mockImplementation(([x, y]: [number, number]) => {
        const id = pack.burgs.length;
        const cell = globalThis.findCell(x, y) as number;
        pack.burgs.push({
          i: id,
          cell,
          x,
          y,
          name: `Burg${id}`,
          state: pack.cells.state[cell] || 0,
          population: 1,
        } as any);
        pack.cells.burg[cell] = id;
        return id;
      }),
      changeGroup: vi.fn().mockImplementation((burg: any) => {
        burg.group = (burg.population ?? 0) > 4 ? "cities" : "towns";
      }),
    } as any;
    globalThis.drawBurgIcon = vi.fn();
    globalThis.drawBurgLabel = vi.fn();
    globalThis.drawBurgIcons = vi.fn();
    globalThis.drawBurgLabels = vi.fn();
    globalThis.drawStateLabels = vi.fn();
    globalThis.drawReliefIcons = vi.fn();
    globalThis.drawHeightmap = vi.fn();
    globalThis.drawBiomes = vi.fn();
    globalThis.calculateTemperatures = vi.fn();
    globalThis.rankCells = vi.fn();
    globalThis.Biomes = { define: vi.fn() } as any;
    globalThis.layerIsOn = () => false;
    globalThis.States = {
      getFullName: (s: any) => `${s.formName} of ${s.name}`,
    } as any;
  });

  afterEach(() => {
    resetGlobalMocks();
    vi.restoreAllMocks();
  });

  describe("findRiver / describeRiver", () => {
    it("finds a river by name", async () => {
      const result = await executeCommand("findRiver", { name: "Ebro" });
      expect(result.success).toBe(true);
      expect((result.data as any).riverIds).toContain(1);
    });

    it("describes a river's geometry by name", async () => {
      const result = await executeCommand("describeRiver", { river: "Ebro" });
      expect(result.success).toBe(true);
      expect(result.message).toContain("source");
      expect((result.data as any).riverId).toBe(1);
    });

    it("asks to clarify an ambiguous river", async () => {
      const result = await executeCommand("describeRiver", { river: "Ebr" });
      expect(result.success).toBe(false);
      expect(result.needsClarification).toBe(true);
    });
  });

  describe("findStatesInRegion", () => {
    it("lists states in the north-west", async () => {
      const result = await executeCommand("findStatesInRegion", {
        direction: "north-west",
      });
      expect(result.success).toBe(true);
      expect(result.message).toContain("Avaria");
    });
  });

  describe("addBurg by symbolic reference", () => {
    it("places a burg next to a named river", async () => {
      const result = await executeCommand("addBurg", { nearRiver: "Ebro" });
      expect(result.success).toBe(true);
      expect(Burgs.add).toHaveBeenCalled();
      // Placed on a real land cell adjacent to the river.
      const [x, y] = (Burgs.add as any).mock.calls[0][0];
      const cell = globalThis.findCell(x, y) as number;
      expect(globalThis.pack.cells.h[cell]).toBeGreaterThanOrEqual(20);
    });

    it("clarifies when the river name is ambiguous", async () => {
      const result = await executeCommand("addBurg", { nearRiver: "Ebr" });
      expect(result.success).toBe(false);
      expect(result.needsClarification).toBe(true);
    });

    it("places a burg inside a named state", async () => {
      const result = await executeCommand("addBurg", { inState: "Belmora" });
      expect(result.success).toBe(true);
    });
  });

  describe("renameState with fullName + direction", () => {
    it("renames by name and recomposes fullName, redraws labels", async () => {
      const result = await executeCommand("renameState", {
        state: "Avaria",
        newName: "Aldoria",
      });
      expect(result.success).toBe(true);
      expect(pack.states[1].name).toBe("Aldoria");
      expect(pack.states[1].fullName).toBe("Kingdom of Aldoria");
      expect(drawStateLabels).toHaveBeenCalledWith([1]);
    });

    it("renames the kingdom in the north-west by direction", async () => {
      const result = await executeCommand("renameState", {
        direction: "north-west",
        newName: "Aldoria",
      });
      expect(result.success).toBe(true);
      expect(pack.states[1].name).toBe("Aldoria");
    });

    it("rejects renaming a locked state", async () => {
      const result = await executeCommand("renameState", {
        state: "Cresca",
        newName: "X",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("locked");
    });
  });

  describe("resizeBurg", () => {
    it("makes a burg bigger and recomputes its group", async () => {
      const before = pack.burgs[3].population;
      const result = await executeCommand("resizeBurg", {
        burg: "Belheim",
        change: "bigger",
      });
      expect(result.success).toBe(true);
      expect(pack.burgs[3].population).toBeGreaterThan(before!);
      expect(Burgs.changeGroup).toHaveBeenCalled();
    });

    it("rejects a locked burg", async () => {
      const result = await executeCommand("resizeBurg", { burg: "Lockton" });
      expect(result.success).toBe(false);
      expect(result.message).toContain("locked");
    });
  });

  describe("setBurgPopulation conversion + lock", () => {
    it("converts a displayed people count to stored population", async () => {
      const result = await executeCommand("setBurgPopulation", {
        burg: "Korin",
        population: 5000, // people
      });
      expect(result.success).toBe(true);
      // stored = 5000 / 1000 / 1 = 5
      expect(pack.burgs[1].population).toBeCloseTo(5);
      expect(Burgs.changeGroup).toHaveBeenCalled();
    });

    it("rejects a locked burg", async () => {
      const result = await executeCommand("setBurgPopulation", {
        burg: "Lockton",
        population: 9000,
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("locked");
    });
  });

  describe("moveBurg clears the old cell and rejects occupied targets", () => {
    it("clears the stale burg raster on the old cell", async () => {
      const oldCell = pack.burgs[4].cell; // Riverton at cell 6
      // Move to an empty land cell (cell 2 is water; use cell 1 area, x=30,y=10).
      const result = await executeCommand("moveBurg", {
        burg: "Riverton",
        x: 30,
        y: 10,
      });
      expect(result.success).toBe(true);
      expect(pack.cells.burg[oldCell]).toBe(0);
    });

    it("rejects moving onto an occupied cell", async () => {
      // Korin sits on cell 0 (x=10,y=10); move Riverton there.
      const result = await executeCommand("moveBurg", {
        burg: "Riverton",
        x: 10,
        y: 10,
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("already has a burg");
    });
  });

  describe("addMountainRange (land-only)", () => {
    it("raises a ridge between two states without changing the coastline", async () => {
      const waterBefore = (pack.cells.i as number[]).filter(
        (i) => pack.cells.h[i] < 20,
      );
      const result = await executeCommand("addMountainRange", {
        betweenA: "Avaria",
        betweenB: "Belmora",
        height: 60,
      });
      expect(result.success).toBe(true);
      expect(result.message).toContain("mountain range");
      expect(calculateTemperatures).toHaveBeenCalled();
      // Coastline preserved: every cell that was water is still water.
      for (const i of waterBefore) {
        expect(pack.cells.h[i]).toBeLessThan(20);
      }
      // Some land was raised to a mountainous height.
      expect((result.data as any).raised).toBeGreaterThan(0);
    });

    it("raises a ridge between two coordinates", async () => {
      const result = await executeCommand("addMountainRange", {
        x1: 10,
        y1: 10,
        x2: 90,
        y2: 90,
        height: 55,
      });
      expect(result.success).toBe(true);
    });
  });
});
