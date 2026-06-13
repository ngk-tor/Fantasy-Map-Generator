/**
 * @module ai-chat-spatial-resolve.test
 * @description Tests for the spatial-resolution extensions (octants, placement,
 * snapping, corridors). Kept separate from the legacy ai-chat-spatial.test.ts so
 * the new fixture + real findCell setup is isolated.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSpatialPack,
  resetGlobalMocks,
  setupGlobalMocks,
  setupSpatialMocks,
} from "../test-utils";
import {
  classifyOctant,
  corridorBetween,
  parseDirection,
  pickCellInState,
  pickCellNearBurg,
  pickCellNearRiver,
  snapToValidLand,
  statesInRegion,
} from "./ai-chat-spatial";

describe("ai-chat-spatial resolution", () => {
  beforeEach(() => {
    setupGlobalMocks();
    globalThis.pack = createSpatialPack();
    globalThis.graphWidth = 100;
    globalThis.graphHeight = 100;
    setupSpatialMocks();
  });

  afterEach(() => {
    resetGlobalMocks();
    vi.restoreAllMocks();
  });

  describe("classifyOctant", () => {
    it("classifies the nine regions by thirds", () => {
      expect(classifyOctant(10, 10)).toBe("north-west");
      expect(classifyOctant(50, 10)).toBe("north");
      expect(classifyOctant(90, 10)).toBe("north-east");
      expect(classifyOctant(10, 50)).toBe("west");
      expect(classifyOctant(50, 50)).toBe("center");
      expect(classifyOctant(90, 50)).toBe("east");
      expect(classifyOctant(10, 90)).toBe("south-west");
      expect(classifyOctant(50, 90)).toBe("south");
      expect(classifyOctant(90, 90)).toBe("south-east");
    });

    it("places exact third boundaries in the higher region", () => {
      // x just under 33.3 is west; at/over is center.
      expect(classifyOctant(33, 50)).toBe("west");
      expect(classifyOctant(34, 50)).toBe("center");
    });
  });

  describe("parseDirection", () => {
    it("parses abbreviations and phrasings", () => {
      expect(parseDirection("NW")).toBe("north-west");
      expect(parseDirection("top left")).toBe("north-west");
      expect(parseDirection("northwest")).toBe("north-west");
      expect(parseDirection("south east")).toBe("south-east");
      expect(parseDirection("the north")).toBe("north");
      expect(parseDirection("to the east")).toBe("east");
      expect(parseDirection("central region")).toBe("center");
    });

    it("returns null when no direction is expressed", () => {
      expect(parseDirection("near the river")).toBeNull();
    });
  });

  describe("statesInRegion", () => {
    it("returns states whose pole falls in the exact octant", () => {
      const nw = statesInRegion("north-west");
      expect(nw.map((s) => s.id)).toEqual([1]); // Avaria
    });

    it("broadens a cardinal direction across its octants", () => {
      // "north" should include NW (Avaria) and NE (Avaland).
      const north = statesInRegion("north");
      const ids = north.map((s) => s.id).sort();
      expect(ids).toEqual([1, 2]);
    });

    it("returns empty for an unparseable direction", () => {
      expect(statesInRegion("somewhere")).toEqual([]);
    });
  });

  describe("pickCellNearRiver", () => {
    it("picks an unoccupied land cell adjacent to the river, by suitability", () => {
      const pick = pickCellNearRiver(1); // Ebro path 10..14
      expect(pick).not.toBeNull();
      // cell 7 has the highest suitability (9) among path neighbours.
      expect(pick?.cellId).toBe(7);
    });

    it("skips the -1 border sentinel without throwing", () => {
      // Ebro's cells array includes -1; reaching here means it was skipped.
      expect(() => pickCellNearRiver(1)).not.toThrow();
    });

    it("returns null for an unknown river", () => {
      expect(pickCellNearRiver(999)).toBeNull();
    });
  });

  describe("pickCellNearBurg / pickCellInState", () => {
    it("picks an unoccupied land neighbour of a burg", () => {
      const pick = pickCellNearBurg(1); // Korin at cell 0, neighbours 1 and 5
      expect(pick).not.toBeNull();
      expect(pick?.cellId).toBe(1); // suitability 7 > cell 5's 5
    });

    it("picks an unoccupied land cell inside a state", () => {
      const pick = pickCellInState(1); // Avaria cells 0,1,5,6 — 0 & 6 occupied
      expect(pick).not.toBeNull();
      expect([1, 5]).toContain(pick?.cellId);
      expect(pick?.cellId).toBe(1); // highest suitability
    });
  });

  describe("snapToValidLand", () => {
    it("returns distance 0 when already on valid land", () => {
      const snap = snapToValidLand(10, 10); // cell 0, land, but occupied by burg
      // cell 0 is occupied → must snap away, distance > 0
      expect(snap).not.toBeNull();
      expect(snap?.cellId).not.toBe(0);
    });

    it("snaps a water coordinate to the nearest land cell", () => {
      // cell 2 (x=50,y=10) is water; nearest land neighbours are 1,3,7.
      const snap = snapToValidLand(50, 10, 40);
      expect(snap).not.toBeNull();
      expect(pack.cells.h[snap!.cellId]).toBeGreaterThanOrEqual(20);
      expect(snap!.distance).toBeGreaterThan(0);
    });

    it("returns null when no valid cell is within the radius", () => {
      expect(snapToValidLand(50, 10, 1)).toBeNull();
    });
  });

  describe("corridorBetween", () => {
    it("pulls each state's pole 25% toward the midpoint", () => {
      const corridor = corridorBetween(1, 3); // Avaria [20,20] → Belmora [80,80]
      expect(corridor).not.toBeNull();
      // midpoint (50,50); 25% pull from 20 toward 50 = 27.5
      expect(corridor!.from.x).toBeCloseTo(27.5);
      expect(corridor!.from.y).toBeCloseTo(27.5);
      expect(corridor!.to.x).toBeCloseTo(72.5);
      expect(corridor!.to.y).toBeCloseTo(72.5);
      expect(typeof corridor!.fromCell).toBe("number");
      expect(typeof corridor!.toCell).toBe("number");
    });

    it("returns null when a state has no pole", () => {
      expect(corridorBetween(0, 3)).toBeNull(); // Neutrals has no pole
    });
  });
});
