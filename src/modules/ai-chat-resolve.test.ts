/**
 * @module ai-chat-resolve.test
 * @description Tests for deterministic entity resolution.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSpatialPack,
  resetGlobalMocks,
  setupGlobalMocks,
} from "../test-utils";
import {
  damerauLevenshtein,
  failureToResult,
  fold,
  MatchTier,
  resolveEntity,
  resolveOne,
  resolveSuperlative,
} from "./ai-chat-resolve";

describe("ai-chat-resolve", () => {
  beforeEach(() => {
    setupGlobalMocks();
    globalThis.pack = createSpatialPack();
  });

  afterEach(() => {
    resetGlobalMocks();
    vi.restoreAllMocks();
  });

  describe("fold", () => {
    it("lowercases, trims, and strips diacritics", () => {
      expect(fold("  Ávàriä ")).toBe("avaria");
    });
  });

  describe("damerauLevenshtein", () => {
    it("returns 0 for equal strings", () => {
      expect(damerauLevenshtein("ebro", "ebro")).toBe(0);
    });
    it("counts a single substitution", () => {
      expect(damerauLevenshtein("ebro", "ebra")).toBe(1);
    });
    it("counts an adjacent transposition as distance 1", () => {
      expect(damerauLevenshtein("ebro", "ebor")).toBe(1);
    });
    it("respects the early-exit ceiling", () => {
      expect(damerauLevenshtein("abcdef", "uvwxyz", 2)).toBeGreaterThan(2);
    });
  });

  describe("resolveEntity — match ladder", () => {
    it("resolves an exact, case/diacritic-folded name", () => {
      const res = resolveEntity("state", "ÁVARIA");
      expect(res.kind).toBe("match");
      if (res.kind === "match") {
        expect(res.id).toBe(1);
        expect(res.tier).toBe(MatchTier.Exact);
      }
    });

    it("resolves a unique exact match even when it prefixes another name", () => {
      // "Ebro" is a prefix of "Ebron" but exactly matches Ebro.
      const res = resolveEntity("river", "Ebro");
      expect(res.kind).toBe("match");
      if (res.kind === "match") expect(res.id).toBe(1);
    });

    it("searches state fullName (fixes 'Kingdom of ...')", () => {
      const res = resolveEntity("state", "Kingdom of Belmora");
      expect(res.kind).toBe("match");
      if (res.kind === "match") expect(res.id).toBe(3);
    });
  });

  describe("resolveEntity — ambiguity policy", () => {
    it("returns ambiguous when a substring matches multiple entities", () => {
      const res = resolveEntity("river", "Ebr");
      expect(res.kind).toBe("ambiguous");
      if (res.kind === "ambiguous") {
        const ids = res.candidates.map((c) => c.id).sort();
        expect(ids).toEqual([1, 2]);
      }
    });

    it("returns ambiguous when a token matches multiple fullNames", () => {
      // "kingdom" appears in both Avaria's and Belmora's fullName.
      const res = resolveEntity("state", "kingdom");
      expect(res.kind).toBe("ambiguous");
      if (res.kind === "ambiguous") {
        const ids = res.candidates.map((c) => c.id).sort();
        expect(ids).toContain(1);
        expect(ids).toContain(3);
      }
    });

    it("never best-guesses on a fuzzy-only match (asks to clarify)", () => {
      const res = resolveEntity("state", "Avalnd"); // typo of Avaland
      expect(res.kind).toBe("ambiguous");
      if (res.kind === "ambiguous") {
        expect(res.candidates[0].id).toBe(2);
      }
    });

    it("returns did-you-mean suggestions when nothing is close", () => {
      const res = resolveEntity("state", "Zzyzx");
      expect(res.kind).toBe("none");
      if (res.kind === "none") {
        expect(res.suggestions.length).toBeGreaterThan(0);
        expect(res.suggestions.length).toBeLessThanOrEqual(3);
      }
    });
  });

  describe("resolveEntity — entity hygiene", () => {
    it("excludes the index-0 placeholder (Neutrals)", () => {
      const res = resolveEntity("state", "Neutrals");
      expect(res.kind).toBe("none");
    });

    it("excludes removed burgs", () => {
      const res = resolveEntity("burg", "Ghosttown");
      expect(res.kind).toBe("none");
    });

    it("still resolves locked states (lock blocks mutation, not lookup)", () => {
      const res = resolveEntity("state", "Cresca");
      expect(res.kind).toBe("match");
      if (res.kind === "match") expect(res.id).toBe(4);
    });
  });

  describe("resolveSuperlative", () => {
    it("finds the largest state by area", () => {
      const res = resolveSuperlative("state", "largest", "area");
      expect(res.kind).toBe("match");
      if (res.kind === "match") expect(res.id).toBe(3); // Belmora, area 800
    });

    it("finds the smallest state by area", () => {
      const res = resolveSuperlative("state", "smallest", "area");
      expect(res.kind).toBe("match");
      if (res.kind === "match") expect(res.id).toBe(4); // Cresca, area 200
    });

    it("calls States.collectStatistics when stats are zeroed", () => {
      for (const s of pack.states) {
        if (s.i) s.area = 0;
      }
      const collect = vi.fn(() => {
        pack.states[3].area = 999; // make Avaland (id 2) loser, Belmora winner
        pack.states[1].area = 10;
      });
      globalThis.States = { collectStatistics: collect } as any;

      const res = resolveSuperlative("state", "largest", "area");
      expect(collect).toHaveBeenCalledTimes(1);
      expect(res.kind).toBe("match");
      if (res.kind === "match") expect(res.id).toBe(3);
    });
  });

  describe("resolveOne / failureToResult", () => {
    it("returns ok on a unique match", () => {
      const r = resolveOne("state", "Belmora");
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.id).toBe(3);
    });

    it("flags needsClarification on ambiguity", () => {
      const r = resolveOne("river", "Ebr", "river");
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.needsClarification).toBe(true);
        expect(r.message).toContain("Ebro");
        expect(r.message).toContain("Ebron");
      }
    });

    it("suggests closest names on no match", () => {
      const r = resolveOne("state", "Zzyzx", "state");
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.needsClarification).toBe(false);
        expect(r.message).toContain("Closest");
      }
    });

    it("maps a failure into a CommandResult", () => {
      const r = resolveOne("river", "Ebr");
      if (!r.ok) {
        const result = failureToResult(r);
        expect(result.success).toBe(false);
        expect(result.needsClarification).toBe(true);
        expect(result.data).toHaveProperty("candidates");
      }
    });
  });
});
