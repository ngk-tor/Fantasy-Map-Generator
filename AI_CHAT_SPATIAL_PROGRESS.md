# AI Chat Spatial Commands — Progress

Tracks implementation of `AI_CHAT_SPATIAL_PLAN.md`. Read the plan for the full
design rationale; this file is the "where things stand / how to resume" handoff.

**Status:** Phases A–D implemented. Committed on branch `docs/ai-chat-spatial-plan`
as `a5e01d75` (not pushed, no PR yet).

**Automated validation (all green):**
- `npx vitest run` → 500 tests pass (70 new).
- `npx vite build` → succeeds (the real ship path).
- `npx tsc --noEmit` → 326 errors, **one fewer than the 327 baseline**, zero new
  error signatures. (The repo's `tsc` is known-broken per CLAUDE.md; it ships via
  Vite. Don't be alarmed by the count — verify *delta*, see "Measuring tsc delta".)

---

## What's done

### Phase A — resolution & spatial core
- **New `src/modules/ai-chat-resolve.ts`**: `resolveEntity` (match ladder
  exact→prefix→substring→token→Damerau-Levenshtein ≤2, diacritic folding),
  `resolveSuperlative`, `resolveOne`/`failureToResult`. Ambiguity policy: single
  non-fuzzy match proceeds; fuzzy match or tie → `needsClarification`; no match →
  did-you-mean suggestions.
- **`src/modules/ai-chat-spatial.ts`** extended: `classifyOctant`,
  `parseDirection`, `statesInRegion`, `pickCellNearRiver`, `pickCellNearBurg`,
  `pickCellInState`, `snapToValidLand`, `corridorBetween`; `describeCoordinate`
  now includes state IDs.
- **Test-utils**: `src/test-utils/fixtures/spatial-pack.ts` (`createSpatialPack`),
  `src/test-utils/mocks/spatial.ts` (`setupSpatialMocks` — real brute-force
  `findCell`/`findGridCell`/`findAll`). Added additively so the existing 256-test
  command suite stayed green (it relies on a fixed `findCell` stub).

### Phase B — command surface
- **New commands** (in `ai-chat-commands.ts`): `findRiver`, `describeRiver`,
  `findStatesInRegion`, `resizeBurg`, `addMountainRange` (land-only height
  write-back — coastline & rivers untouched; heightmap-editor.js land-brush pattern).
- **Fixed commands**: `addBurg` (nearRiver/nearBurg/inState refs + snap-to-land
  instead of hard-fail), `renameState` (name/id/direction + `fullName` recompose +
  `drawStateLabels`), `setBurgPopulation` (display→stored ÷populationRate÷urbanization
  + `.lock` + `changeGroup`), `moveBurg` (clears stale cell, rejects occupied),
  `renameRiver` (+ `setRiverName` alias), `findState` searches `fullName`,
  `relief.regenerate`→`drawReliefIcons`, provinces `center`→`burg` bug.
- **`ai-chat-context.ts`**: `detectIntent` rewritten — generation needs a
  creation-verb + world-noun (or explicit phrase); "make X bigger" → modification
  (the Q2 map-destroyer). `getToolsForIntent` merges lookup+spatial tools into
  every intent. Richer STATES line (capital id, octant, cells); small profile now
  includes RIVERS; caps raised to 10/10. `getStateDetails` adds capital id/octant/area.
- **Plumbing**: `coerceParams` validation in `executeCommand`;
  `ToolParameter.optional` flag; `required` inference no longer case-sensitive on
  the "optional" substring.

### Phase C — transport & fallback
- **`public/modules/ui/ai-generator.js`**: `options:{temperature:0}` always;
  `format:"json"` on the tool-less fallback path.
- **`ai-chat-controller.ts`**: real tool-call arguments echoed back in
  tool-result feedback (was `{}`/`"{}"`); `parseJsonCommands` rewritten with
  fence extraction + balanced-brace scanning, dropped the apostrophe-corrupting
  global single-quote→double-quote substitution (repairs only trailing commas).
- **`ai-chat.ts`**: recommended-models hint in the chat UI (qwen2.5:7b+/llama3.1:8b+).

### Phase D — acceptance
- `src/modules/ai-chat-acceptance.test.ts`: 5 end-to-end tests driving the real
  `ChatController` with a scripted `chatWithAI` — the four plan queries
  (Q1 add city near river Ebro, Q2 resize largest state's capital, Q3 rename NW
  kingdom, Q4 mountain range between states) + the "make…bigger" intent regression.

---

## Live Ollama acceptance run — DONE (2026-06-14)

Ran headlessly via a Playwright driver against `npm run dev`, provider `ollama`,
model **`qwen3-coder:latest`** (recommended `qwen2.5:7b` not installed; qwen3-coder
is same lineage + tool-capable, → "small" profile). Queries used real entity names
pulled from the freshly-generated map; each query's effect was verified by reading
`window.pack` deltas + a screenshot (`/tmp/fmg-acceptance/*.png`). Map rendered
correctly across many regenerations (each driver run generates a fresh map).

| Q | Query | Result |
|---|-------|--------|
| Q1 | add a city next to the river *<real name>* | **PASS** — burg added next to the named river (resolved real river, placed + snapped, `pack.burgs` +1) |
| Q2 | make the largest state's capital bigger | **PARTIAL** — `resizeBurg`/`setBurgPopulation` executed & pop increased, BUT qwen3-coder picked the *first-listed* state, not the actually-largest (didn't compare areas). Command works; model's superlative reasoning is unreliable. |
| Q3 | rename the kingdom in the north-west to Aldoria | **PASS** — NW state spatially resolved, renamed (`fullName` recomposed, label redrawn) |
| Q4 | add a mountain range between *A* and *B* | **FAIL (model, not code)** — `addMountainRange` is correctly wired (intent=`modification`, in the tool list, accepts `betweenA`/`betweenB` state names) but **no local model would emit the call**: qwen3-coder verbalizes a confirmation request instead; both qwen3-coder *and* mistral-small3.2:24b gather lookups then stall. Logic itself is covered by the unit suite. |
| Q5 | make the capital of *<state>* bigger | **PASS** — capital resized; crucially did **not** misroute to generation (the Q2 intent-destroyer regression stays fixed) |

**Verdict:** the spatial/entity feature works end-to-end for single-step commands
(add-near-river, rename-by-direction, resize-named-capital) and the intent fix holds.
Two weak spots are **local-model tool-selection limits, not feature bugs**:
superlative selection ("largest") and the multi-arg `addMountainRange` call.

Possible follow-ups (if we want these robust on small local models): (a) surface a
sortable size/area field in the STATES list line so "largest" is selectable without
the model doing math, or add a `resolveSuperlative`-backed convenience; (b) make
`addMountainRange` more inviting to the planner (simpler description, drop the
pre-lookup nudge, and/or reconsider `requiresConfirmation` which qwen3-coder answers
in prose). A still-better tool-caller (e.g. a 70B / cloud model) should be spot-checked.

Driver was a throwaway Playwright script (not committed); reproduce with the steps below.

### Reproduce
1. Ollama running with a tool-capable model (`qwen3-coder:latest`, `mistral-small3.2:24b`, or `ollama pull qwen2.5:7b`).
2. `npm run dev`; in the browser set chat provider=ollama + the model (or seed `localStorage["fmg-ai-chat-config"]={"provider":"ollama","modelName":"…"}`).
3. Generate a map, then run the five queries above (use a real river name / state names from the current map).
4. CLAUDE.md validation steps (New Map!, layers, regenerate a few times).

**Optional / deferred (explicitly out of scope this pass — see plan §3.3):**
creating/deleting rivers, territory reassignment beyond single-burg, coastline-
changing terrain edits (the reGraph cascade), culture/religion spatial ops,
per-burg icon scaling, undo/rollback, plaintext-API-key and Cancel/AbortController
issues (tracked separately).

**Not yet done:** push branch / open PR (waiting on user).

---

## Resume notes / gotchas

- **Measuring tsc delta** (don't trust the raw count): capture current error
  signatures, `git stash -u`, capture baseline, diff line-agnostically:
  ```
  npx tsc --noEmit 2>&1 | grep "error TS" | sed -E 's/\([0-9]+,[0-9]+\)//' | sort -u > /tmp/cur
  git stash push -u >/dev/null; npx tsc --noEmit 2>&1 | grep "error TS" | sed -E 's/\([0-9]+,[0-9]+\)//' | sort -u > /tmp/base; git stash pop >/dev/null
  diff /tmp/base /tmp/cur | grep '^>'   # should be empty
  ```
- **Don't re-declare canonical globals.** `findCell`, `grid`, `drawBurgIcon/Label`,
  `drawStateLabels`, `drawReliefIcons`, `drawHeightmap`, `populationRate`,
  `urbanization`, `Burgs`, `States`, `HeightmapGenerator`, `Biomes`, `layerIsOn`
  are typed in `src/types/global.ts` / generator / renderer modules — re-declaring
  them with `any` causes TS2403 conflicts. Only `findGridCell`, `findAll`,
  `drawBiomes`, `calculateTemperatures`, `rankCells` lack ambient types and are
  declared locally in the ai-chat modules.
- **Existing command tests** pin `window.findCell` to a fixed cell and override per
  test — that's why spatial mocks are opt-in (`setupSpatialMocks`) rather than baked
  into `setupGlobalMocks`.
- **addMountainRange** is land-only by design: it writes back only cells that were
  already land (≥20), so the coastline never moves and no `reGraph`/entity-restore
  cascade is needed. Rivers are intentionally not regenerated (`Rivers.generate()`
  would rename every river).
- Memory file: `~/.claude/.../memory/ai-chat-spatial-commands.md` is up to date.
