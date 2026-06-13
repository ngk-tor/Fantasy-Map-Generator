/**
 * @module ai-chat-resolve
 * @description Deterministic entity resolution for the AI chat system.
 *
 * Small local models are bad at coordinates and IDs but good at copying names
 * and relations out of a user's sentence. This module turns symbolic references
 * ("river named Ebro", "the largest state", "kingdom") into concrete entities so
 * the model never needs to emit a raw ID. Everything here is pure, deterministic
 * TypeScript — the resolution logic is unit-testable instead of prompt-engineered.
 */

import type { CommandResult } from "./ai-chat-types";

declare global {
  var pack: any; // PackedGraph
  // States is globally typed by states-generator (StatesModule); we only call
  // its collectStatistics() here.
}

/** Entity types that can be resolved by name. */
export type ResolvableType =
  | "state"
  | "burg"
  | "river"
  | "culture"
  | "religion";

/**
 * Match tiers, best (lowest) first. The tier drives the ambiguity policy:
 * an unambiguous non-fuzzy tier proceeds; fuzzy or tied matches ask for
 * clarification.
 */
export enum MatchTier {
  Exact = 0,
  Prefix = 1,
  Substring = 2,
  Token = 3,
  Fuzzy = 4,
}

const FUZZY_MAX_DISTANCE = 2;

export interface ResolveCandidate {
  id: number;
  name: string;
  score: number;
}

export type ResolveResult =
  | {
      kind: "match";
      id: number;
      name: string;
      entity: any;
      score: number;
      tier: MatchTier;
    }
  | { kind: "ambiguous"; candidates: ResolveCandidate[] }
  | { kind: "none"; suggestions: ResolveCandidate[] };

/** Fold a string for comparison: strip diacritics, lowercase, trim. */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

function tokenize(s: string): string[] {
  return s.split(/[^a-z0-9]+/i).filter(Boolean);
}

/**
 * Damerau-Levenshtein edit distance with an early-exit ceiling. Counts
 * insertions, deletions, substitutions, and adjacent transpositions.
 */
export function damerauLevenshtein(
  a: string,
  b: string,
  max = Infinity,
): number {
  if (a === b) return 0;
  const al = a.length;
  const bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;
  if (Math.abs(al - bl) > max) return max + 1;

  const prev2 = new Array<number>(bl + 1);
  let prev = new Array<number>(bl + 1);
  let curr = new Array<number>(bl + 1);
  for (let j = 0; j <= bl; j++) prev[j] = j;

  for (let i = 1; i <= al; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= bl; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(
        prev[j] + 1, // deletion
        curr[j - 1] + 1, // insertion
        prev[j - 1] + cost, // substitution
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1); // transposition
      }
      curr[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= bl; j++) prev2[j] = prev[j];
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[bl];
}

interface Candidate {
  id: number;
  name: string;
  entity: any;
  /** Folded searchable strings (name plus fullName for states). */
  search: string[];
}

function listCandidates(type: ResolvableType): Candidate[] {
  switch (type) {
    case "state":
      return pack.states
        .filter((s: any) => s.i && !s.removed)
        .map((s: any) => ({
          id: s.i,
          name: s.name,
          entity: s,
          search: [s.name, s.fullName].filter(Boolean).map(fold),
        }));
    case "burg":
      return pack.burgs
        .filter((b: any) => b.i && !b.removed)
        .map((b: any) => ({
          id: b.i,
          name: b.name,
          entity: b,
          search: [b.name].filter(Boolean).map(fold),
        }));
    case "river":
      // Rivers are hard-deleted (no .removed flag).
      return (pack.rivers || [])
        .filter((r: any) => r.i && r.name)
        .map((r: any) => ({
          id: r.i,
          name: r.name,
          entity: r,
          search: [r.name].filter(Boolean).map(fold),
        }));
    case "culture":
      return pack.cultures
        .filter((c: any) => c.i && !c.removed)
        .map((c: any) => ({
          id: c.i,
          name: c.name,
          entity: c,
          search: [c.name].filter(Boolean).map(fold),
        }));
    case "religion":
      return pack.religions
        .filter((r: any) => r.i && !r.removed)
        .map((r: any) => ({
          id: r.i,
          name: r.name,
          entity: r,
          search: [r.name].filter(Boolean).map(fold),
        }));
  }
}

/** Best (lowest) tier and its score for a folded query against one entity. */
function scoreCandidate(
  q: string,
  qTokens: string[],
  search: string[],
): { tier: number; score: number } {
  let best = { tier: Number.POSITIVE_INFINITY, score: 0 };
  const consider = (tier: number, score: number) => {
    if (tier < best.tier || (tier === best.tier && score > best.score)) {
      best = { tier, score };
    }
  };

  for (const s of search) {
    if (!s) continue;
    if (s === q) {
      consider(MatchTier.Exact, 1);
      continue;
    }
    if (q.length >= 2 && s.startsWith(q)) {
      consider(MatchTier.Prefix, q.length / s.length);
      continue;
    }
    if (q.length >= 2 && s.includes(q)) {
      consider(MatchTier.Substring, q.length / s.length);
      continue;
    }
    const sTokens = tokenize(s);
    const overlap = qTokens.filter((t) => sTokens.includes(t)).length;
    if (overlap > 0) {
      consider(MatchTier.Token, overlap / Math.max(qTokens.length, 1));
      continue;
    }
    const dist = damerauLevenshtein(q, s, FUZZY_MAX_DISTANCE);
    if (dist <= FUZZY_MAX_DISTANCE) {
      consider(MatchTier.Fuzzy, 1 - dist / Math.max(q.length, s.length, 1));
    }
  }
  return best;
}

/**
 * Resolve an entity by name with a deterministic ambiguity policy:
 * - exactly one candidate at the best non-fuzzy tier → match
 * - multiple candidates at the best tier, or only a fuzzy match → ambiguous
 * - nothing within the fuzzy threshold → none (with did-you-mean suggestions)
 */
export function resolveEntity(
  type: ResolvableType,
  query: string,
): ResolveResult {
  const q = fold(query || "");
  const list = listCandidates(type);
  if (!q) return { kind: "none", suggestions: [] };

  const qTokens = tokenize(q);
  const scored = list
    .map((c) => ({ ...c, ...scoreCandidate(q, qTokens, c.search) }))
    .filter((c) => Number.isFinite(c.tier));

  if (scored.length === 0) {
    // Did-you-mean: the three closest names by raw edit distance.
    const suggestions = list
      .map((c) => ({
        id: c.id,
        name: c.name,
        dist: Math.min(...c.search.map((s) => damerauLevenshtein(q, s))),
      }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3)
      .map(({ id, name }) => ({ id, name, score: 0 }));
    return { kind: "none", suggestions };
  }

  const bestTier = Math.min(...scored.map((c) => c.tier));
  const atBest = scored
    .filter((c) => c.tier === bestTier)
    .sort((a, b) => b.score - a.score);

  if (atBest.length === 1 && bestTier < MatchTier.Fuzzy) {
    const c = atBest[0];
    return {
      kind: "match",
      id: c.id,
      name: c.name,
      entity: c.entity,
      score: c.score,
      tier: c.tier,
    };
  }

  const candidates = scored
    .sort((a, b) => a.tier - b.tier || b.score - a.score)
    .slice(0, 5)
    .map((c) => ({ id: c.id, name: c.name, score: c.score }));
  return { kind: "ambiguous", candidates };
}

/** Numeric metrics available for superlative resolution on states. */
export type StateMetric = "area" | "cells" | "burgs";

/**
 * Resolve a superlative reference ("largest"/"smallest" state). Triggers
 * `States.collectStatistics()` first if the stat fields look un-computed.
 */
export function resolveSuperlative(
  _type: "state",
  which: "largest" | "smallest",
  metric: StateMetric = "area",
): ResolveResult {
  const active = pack.states.filter((s: any) => s.i && !s.removed);
  if (active.length === 0) return { kind: "none", suggestions: [] };

  const hasStats = active.some((s: any) => Number(s[metric] ?? 0) > 0);
  if (
    !hasStats &&
    typeof States !== "undefined" &&
    typeof States.collectStatistics === "function"
  ) {
    States.collectStatistics();
  }

  const val = (s: any) => Number(s[metric] ?? 0);
  const sorted = [...active].sort((a, b) =>
    which === "largest" ? val(b) - val(a) : val(a) - val(b),
  );
  const winner = sorted[0];
  return {
    kind: "match",
    id: winner.i,
    name: winner.name,
    entity: winner,
    score: 1,
    tier: MatchTier.Exact,
  };
}

export interface ResolveSuccess {
  ok: true;
  id: number;
  name: string;
  entity: any;
}

export interface ResolveFailure {
  ok: false;
  needsClarification: boolean;
  message: string;
  candidates?: ResolveCandidate[];
}

/**
 * Convenience wrapper for commands: resolve a single entity and produce a
 * prescriptive failure message (the 5-round tool loop is the retry mechanism,
 * so a good error message is a successful round two).
 */
export function resolveOne(
  type: ResolvableType,
  query: string,
  label = type,
): ResolveSuccess | ResolveFailure {
  const res = resolveEntity(type, query);
  if (res.kind === "match") {
    return { ok: true, id: res.id, name: res.name, entity: res.entity };
  }
  if (res.kind === "ambiguous") {
    const list = res.candidates.map((c) => `${c.id}:${c.name}`).join(", ");
    return {
      ok: false,
      needsClarification: true,
      message: `Multiple ${label}s match "${query}": ${list}. Which one did you mean?`,
      candidates: res.candidates,
    };
  }
  const closest = res.suggestions.map((c) => `${c.name} (${c.id})`).join(", ");
  return {
    ok: false,
    needsClarification: false,
    message: `No ${label} named "${query}" found.${closest ? ` Closest: ${closest}.` : ""}`,
    candidates: res.suggestions,
  };
}

/** Turn a resolve failure into a CommandResult the controller can relay. */
export function failureToResult(failure: ResolveFailure): CommandResult {
  return {
    success: false,
    message: failure.message,
    needsClarification: failure.needsClarification,
    data: failure.candidates ? { candidates: failure.candidates } : undefined,
  };
}
