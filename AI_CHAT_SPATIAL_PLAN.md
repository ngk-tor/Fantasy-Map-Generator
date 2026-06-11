# AI Chat Spatial Commands — Investigation & Implementation Plan

Goal: a locally-running Ollama model reliably handles spatial, entity-aware editing
commands in natural language. Acceptance queries:

1. "add a city next to the river Ebro"
2. "make the largest state's capital bigger"
3. "rename the kingdom in the north-west to Aldoria"
4. "add a mountain range between [state A] and [state B]"

All findings below were verified against the working tree (every cited line opened,
absence claims grepped repo-wide).

---

## Part 1 — How the pipeline works today

### Message → command execution

```
AiChatModule.handleSend()                      src/modules/ai-chat.ts:385
  → ChatController.sendMessage()               src/modules/ai-chat-controller.ts:211
      detectIntent(msg)                        ai-chat-context.ts:15   (keyword match → generation|query|modification|navigation|general)
      getModelProfile()                        ai-chat-controller.ts:114 (model-name sniffing → small|medium|large; ALL typical local models → "small")
      getSystemPrompt(intent, profile)         ai-chat-context.ts:387
      tools = getToolsForIntent(intent) ∩ getToolDefinitions()   ai-chat-controller.ts:250
      loop ≤ MAX_TOOL_ROUNDS=5 (tools stripped on final round)   ai-chat-controller.ts:263,353
        → window.chatWithAI(...)               public/modules/ui/ai-generator.js:503 (provider transport)
        → handleToolCall → executeWithRetry    ai-chat-controller.ts:267,433
        → executeCommand(name, params)         ai-chat-commands.ts:85 (registry Map, refuses during customization mode)
        → tool results JSON fed back to model  ai-chat-controller.ts:397,529
```

### Command schema

- **Primary**: native function tool calls. Definitions auto-generated from the registry
  by `getToolDefinitions()` (ai-chat-commands.ts:115-130) in OpenAI shape.
  `required` is inferred by `description.includes("optional")` — **case-sensitive**, so
  every param documented as "Optional ..." is wrongly advertised as required
  (ai-chat-commands.ts:124-126).
- **Fallback** (models without tool support): system prompt asks for
  `{"commands": [{"name": "cmd", "params": {...}}]}` in text; parsed by
  `parseJsonCommands` (ai-chat-controller.ts:607-655). Its `tryParse` repair replaces
  **every single quote with a double quote**, corrupting any value containing an
  apostrophe (ai-chat-controller.ts:614).
- 36 registered commands + 12 `SAFE_ACTIONS` sub-actions. No schema validation engine —
  per-command ad-hoc presence checks; params arrive as `Record<string, unknown>`.
- Errors ARE fed back to the model as tool results (the 5-round loop is the implicit
  retry mechanism). One automatic param-key repair retry exists (`fuzzyMatchParams`,
  ai-chat-controller.ts:474-514), triggered only when the failure message contains
  the word "required".
- Confirmation flow exists for destructive commands; **no undo of any kind**.

### Ollama transport (ai-generator.js:371-498)

- `POST http://localhost:11434/api/chat`, `stream: true`, native `tools` supported,
  graceful degradation to no-tools on HTTP 400 "does not support tools".
- **No `format` param, no `options`/`temperature`/`num_ctx`/seed ever sent** —
  `ChatConfig.temperature` exists in types but is dead.
- Tool-result feedback reconstructs the assistant turn with **empty arguments**
  (`{}` at ai-chat-controller.ts:547,569,591) — the model never sees what it called with.

### Map context sent to the model (ai-chat-context.ts)

- `id:name` lists per entity type; per-profile caps: **small = 5 states / 5 burgs /
  5 cultures / 5 religions and NO rivers/provinces/markers sections at all**
  (limits.other=0, ai-chat-context.ts:394-398, 419). Medium = 20/20/10/10/10,
  large = 100/100/50/50/50.
- **No coordinates for any entity except markers.** No areas, no populations, no
  capital burg IDs (capital appears by *name* only), no octants.
- Rivers (medium/large only): `7:Ebro` — id and name, nothing else.
- `generation` intent replaces the entire entity block with
  `"Current map will be replaced."` (ai-chat-context.ts:403-405).
- `ctx.largestState` is computed (by burg count) but **never rendered into the prompt**
  (dead code, ai-chat-context.ts:82-108 vs 441-462).

### Spatial primitives (ai-chat-spatial.ts)

- `getSpatialSummary()` — 2×2 quadrant prose ("NW: Land dominated by Grassland.
  States: A, B, C" — first 3 states by cell-iteration order), biome %, land/water %.
  Reachable only via `describeMapGeography` (query intent).
- `describeCoordinate(x,y)` — coordinate→text: terrain band, state (**name without
  ID**), burg, "River X flows here", nearest burg. Reachable only via
  `whatIsAt`/`describeCell` (query intent; `describeCell` is in NO intent list).
- `findRegionByDescription(desc)` — the ONLY text→coordinate path. Compass/terrain
  keyword scoring over a ~1000-cell sample. **No entity anchoring, no land/state
  filter, no "between" composition**; returns a bare `{x,y}` (no cell/state/burg).
  "north-west" typically resolves to the first sampled cell in the top-left 30% box —
  often open ocean.

### Useful primitives that already exist outside the chat layer

| Primitive | Location | Relevance |
|---|---|---|
| `pack.rivers[n].cells` (ordered path cell ids), `.source`, `.mouth` | river-generator.ts:34-48 | "next to river X" — geometry exists, just never surfaced |
| `pack.cells.r[cellId]` river raster, `pack.cells.c` adjacency, `pack.cells.p` cell→(x,y) | PackedGraph | adjacency placement |
| `pack.states[i].pole` ([x,y] label anchor), `.center`, `.area`, `.cells` (via `States.collectStatistics`) | states-generator.ts:285,363 | "north-west kingdom", "largest state" — computed, never surfaced |
| `Burgs.add([x,y])` — full creation: cross-refs, route hookup, self-renders | burgs-generator.ts:682-724 | city creation is solved |
| `Burgs.changeGroup(burg, null)` — recompute group from population + redraw | burgs-generator.ts:726-739 | the actual "size" lever |
| `HeightmapGenerator.setGraph(grid)` + `addRange("1", h, null, null, fromGridCell, toGridCell)` + `getHeights()` | heightmap-generator.ts:110,198,689 | mountain ridge between two **grid** cells (this is exactly what the editor's line brush does, heightmap-editor.js:678-681) |
| `findCell(x,y)` (pack), `findGridCell(x,y)` (grid), `findAll(x,y,r)`, `isLand/isWater` | src/utils/index.ts:196-213 | coordinate↔cell |
| `drawStateLabels([ids])`, `drawBurgIcon/Label(burg)`, `drawHeightmap()`, `drawReliefIcons()`, `drawBiomes()` | renderers | targeted re-render |

---

## Part 2 — Where the four acceptance queries break (all verified)

### Q1 "add a city next to the river Ebro" — breaks at resolution

- Intent → modification (OK). But a paraphrase with "create"/"make" → generation
  intent, whose toolset has no `addBurg` at all.
- Small profile (every local model) never sees river names in the prompt;
  `getEntityList("rivers")` can resolve Ebro→id, **but the id is a dead end**:
  no command or context function exposes river geometry. Repo-wide grep confirms the
  only `pack.cells.r` read in the chat layer is `describeCoordinate`'s single-cell line.
- `findRegion` can't anchor to entities ("river" isn't even a keyword → score 0 → fails).
- `addBurg` takes only raw x/y; water/occupied cells hard-fail with no
  snap-to-nearest-valid; effective budget is 4 tool rounds.
- **Silent wrong success**: hallucinated land coordinates → "✓ Added burg" with zero
  adjacency verification.

### Q2 "make the largest state's capital bigger" — breaks at intent, then everywhere

- `detectIntent` checks generation keywords FIRST and matches substring `"make"`
  (ai-chat-context.ts:19-27) → **generation intent**: entity context replaced by
  "Current map will be replaced.", toolset = `[configureAndGenerate, newMap,
  describeMapGeography, getMapStats, executeAction]`. The small-model system prompt
  simultaneously orders "You MUST use tool calls... call a lookup tool like findState"
  — tools the filter just removed. Realistic outcome: the model calls
  `configureAndGenerate`/`newMap` and one generic confirmation away from **destroying
  the map**.
- "largest" is unanswerable: `state.area`/`.cells` are computed but surfaced nowhere.
- Capital burg ID is never exposed (name only) — needs a findBurg round-trip.
- `setBurgPopulation`: **no `.lock` check** (sole lock violation in the registry),
  1000× units trap (stored raw; displayed = population×populationRate×urbanization),
  **no re-render**, and population alone never changes icon size anyway —
  visual size is the burg *group's* `<g>` font-size attr; capitals stay in the
  "capital" group regardless of population.

### Q3 "rename the kingdom in the north-west to Aldoria" — breaks at resolution AND rendering

- No position data for states anywhere in context or tools (`state.pole` never
  referenced in any ai-chat file). `whatIsAt`/`describeMapGeography` (the only
  coordinate→state / compass→states paths) are excluded from the modification toolset.
- `findRegion("north-west")` → bare {x,y}, usually ocean; no state attached.
- `findState("kingdom")` fails — searches `s.name` only; "Kingdom" lives in
  `s.fullName`.
- `renameState` (if an id is somehow obtained): sets **only `state.name`**, not
  `fullName/formName` (the canonical editor sets all three, states-editor.js:443-462);
  its DOM patch `#states text[data-id=...]` **matches nothing** (state labels are
  `id="stateLabel{N}"` with no data-id; the pattern was copied from burg labels which
  DO have data-id) → silently skipped → **green ✓ chip while the map shows the old
  name**. Even with `drawStateLabels([id])`, the default "auto" mode renders
  `fullName` → "Kingdom of OldName" would still display.

### Q4 "add a mountain range between A and B" — the intent is inexpressible

- **No terrain/height-editing command exists** in the 36-command registry.
- The one mountain-adjacent action the model will find,
  `executeAction("relief.regenerate")`, is broken in production: calls
  `window.ReliefIcons?.draw` which doesn't exist (real global: `window.drawReliefIcons`;
  only the unit test mocks `ReliefIcons`) — and would only redraw icons from existing
  heights anyway.
- State positions unavailable (same as Q3), though capitals' coords are reachable via
  `getEntityList("burgs")` (returns `pos=(x,y)` for up to 50 burgs in one call).
- Heights live on **`grid.cells.h`**, not pack; the raise primitive needs grid cell ids
  (`findGridCell`); nothing tells the model or the command layer this.
- After editing grid heights there is **no exported consistency function** — the three
  recompute cascades (`regenerateErasedData`/`restoreKeptData`/`restoreRiskedData`)
  are closures inside heightmap-editor.js. "erase" wipes all states/burgs; "risk" runs
  `reGraph()` which invalidates every pack cell index and needs the full restore dance.
- Renderer split: `drawHeightmap` reads grid.cells.h; relief icons, biomes, rivers read
  pack.cells.h — editing one side renders inconsistently.

### Cross-cutting defects confirmed along the way

| Defect | Location |
|---|---|
| `required` params inferred from lowercase "optional" substring | ai-chat-commands.ts:124-126 |
| Tool-result feedback always echoes `{}` as the call arguments | ai-chat-controller.ts:547,569,591 |
| `tryParse` single-quote→double-quote corrupts apostrophes | ai-chat-controller.ts:614 |
| No temperature/options ever sent to any provider | ai-generator.js:155-159,273-279,374-382 |
| `moveBurg` leaves stale `pack.cells.burg[oldCell]`, no occupied-target check | ai-chat-commands.ts:1851-1854 |
| `setStateCapital` mutates two burgs without checking either burg's `.lock` | ai-chat-commands.ts:2049-2056 |
| `renameCulture`/`renameReligion` mutate with no re-render | ai-chat-commands.ts:529,567 |
| `getEntityList("provinces")` shows `pack.burgs[p.center]` — `center` is a **cell** id, should be `p.burg` | ai-chat-commands.ts:671 |
| Chat history is in sessionStorage, not localStorage as CLAUDE.md claims | ai-chat-controller.ts:164,183,194 |
| AbortController created but never wired to fetch (Cancel doesn't abort) | ai-chat-controller.ts:227; ai-generator.js (no signal) |
| API keys persisted in plaintext localStorage | ai-chat-controller.ts:94 |

---

## Part 3 — The plan

### Design principle: the model parses intent; deterministic code resolves space

Small local models are bad at coordinates and IDs but good at copying **names and
relations** out of the user's sentence. So commands accept *symbolic references*
("river named Ebro", "largest state", "north-west", "between A and B") and a new
TS resolver layer turns them into entities/cells deterministically. The model should
never need to emit raw coordinates for any acceptance query. This is the single
biggest reliability lever — everything downstream of the model becomes unit-testable
code instead of prompt engineering.

### 3.1 New module: `src/modules/ai-chat-resolve.ts` (entity resolution)

```
resolveEntity(type: "state"|"burg"|"river"|"culture"|"religion", query: string)
  → { kind: "match", entity, score }
  | { kind: "ambiguous", candidates: {id, name, score}[] }   // ≤5, ranked
  | { kind: "none", suggestions: {id, name}[] }              // did-you-mean
```

- Match ladder: exact (case/diacritic-folded) → unique prefix → unique substring →
  token overlap → Damerau-Levenshtein ≤ 2 (no new deps; ~30-line implementation).
  States search `name` AND `fullName` (fixes "kingdom"). Always filter
  `e.i && !e.removed` (rivers: `r.i` only — they're hard-deleted, no `.removed`).
- Superlatives: `resolveSuperlative("state", "largest"|"smallest", metric)` over
  `state.cells`/`area`/`burgs` (call `States.collectStatistics()` first if stats are
  zeroed). Default metric: area.
- **Ambiguity policy** (deterministic, testable): exactly one candidate at the top
  match tier → proceed. Multiple candidates within the same tier, or only fuzzy-tier
  matches → the command returns
  `{success: false, needsClarification: true, message: "Multiple rivers match 'Ebro': 7:Ebro, 23:Ebron. Which one?", data: {candidates}}`.
  The controller feeds this back as a tool result; the model relays the question.
  Zero matches → error message embedding the 3 closest names so round 2 can succeed.
  Best-guess only at the unambiguous tiers — never on fuzzy ties.

### 3.2 Extend `src/modules/ai-chat-spatial.ts` (spatial resolution)

- `classifyOctant(x, y)` → `"north-west" | "north" | ... | "center"` (3×3 grid;
  inverse parser `parseDirection(text)` for user phrasing incl. "NW", "top left").
- `statesInRegion(direction)` → `{id, name, pole}[]` — states whose `pole` falls in
  the octant (data-returning inverse of today's prose-only `getQuadrantSummary`).
- `pickCellNearRiver(riverId)` → candidate cells = river path cells (skip the `-1`
  border sentinel) ∪ their `cells.c` neighbors, filtered `h>=20 && !cells.burg`,
  ranked by suitability `cells.s` — deterministic argmax. Returns `{cellId, x, y}`.
- `pickCellNearBurg(burgId)` / `pickCellInState(stateId)` — same shape, for "near
  [burg]" and "in [state]" placement.
- `snapToValidLand(x, y, maxRadius)` — nearest land+unoccupied cell via `findAll`;
  used by `addBurg`/`moveBurg` instead of hard-failing (result message reports the
  snap distance so the model/user knows).
- `corridorBetween(stateA, stateB)` → endpoints for the ridge: each state's `pole`,
  pulled 25% inward toward the midpoint (avoids burying capitals/labels), mapped to
  **grid** cells via `findGridCell`. `HeightmapGenerator.addRange` does the actual
  ridge walk between them.
- `describeCoordinate` gains IDs: `"Part of Avaria (state 3)"`.

### 3.3 Command scope for this pass

**New commands** (all resolver-aware — accept names, IDs optional):

| Command | Params | Behavior |
|---|---|---|
| `findRiver` | `name` | mirror of findBurg over `pack.rivers`; returns `data.riverIds` |
| `describeRiver` | `river` (name or id) | source/mouth coords (`cells.p[source/mouth]`), length, ~5 sampled path coords — makes river geometry visible to the model for free-form follow-ups |
| `findStatesInRegion` | `direction` | wraps `statesInRegion`; returns ids+names+poles as data |
| `resizeBurg` | `burg` (name or id), `change` (enum `"bigger"|"smaller"`) or `factor` | population ×1.5 (or ×factor), `.lock` check, `Burgs.changeGroup(burg, null)` + `drawBurgIcon/Label` re-render; message reports old→new displayed population and any group promotion. *Honest caveat: icon size is per-group, so a capital's icon doesn't grow — the message says exactly what changed. Visible promotion does happen for village→town→city.* |
| `addMountainRange` | `betweenA`, `betweenB` (state names) **or** `x1,y1,x2,y2`; optional `height` (default 50) | `corridorBetween` → `HeightmapGenerator.setGraph(grid)` + `addRange("1", height, null, null, fromCell, toCell)` + `getHeights()` → **land-constrained write-back** (below). `requiresConfirmation: true`. |

**Terrain consistency strategy (the key design decision).** Full correctness requires
the "risk"-mode cascade (`reGraph()` + entity restore) — a large, dangerous refactor of
heightmap-editor.js closures. For this pass: **land-only terrain edits** (the editor's
own `changeOnlyLand` mode, heightmap-editor.js:686):

1. Revert any grid cell the raise would flip across the height-20 threshold
   (coastline guaranteed unchanged → no `reGraph`, no entity invalidation).
2. Copy back: `pack.cells.h[i] = grid.cells.h[pack.cells.g[i]]` (the exact
   `restoreKeptData` pattern, heightmap-editor.js:271-276).
3. Recompute the cheap derived layers: `calculateTemperatures()` (altitude affects
   temp), `Biomes.define()`, `rankCells()` — all global functions, called behind the
   existing `typeof === "function"` guards.
4. Re-render: `drawHeightmap()` (if layer on), `drawReliefIcons()` (mountains appear at
   pack h≥50, "mount" icons at h>70 — default height 50 makes the ridge visibly
   mountainous), `drawBiomes()` (if on).
5. **Rivers intentionally untouched** — `Rivers.generate()` would rebuild and *rename
   every river* (Ebro would vanish). A river may visually cross the new ridge; the
   command's success message states this and suggests the river editor. Documented
   limitation, revisit in a later pass.

**Changed/fixed commands:**

| Command | Fix |
|---|---|
| `addBurg` | add optional `nearRiver` / `nearBurg` / `inState` name params (resolver + `pickCellNear*` choose the cell server-side); raw x/y path gains `snapToValidLand` instead of hard-fail; success message includes `describeCoordinate` snippet (adjacency verified, no silent wrong success) |
| `renameState` | accept `state` name or `direction`; update `name` **and recompose `fullName`** (pattern: states-editor.js:434-440 / `getFullName`); replace dead DOM patch with `drawStateLabels([id])` |
| `renameBurg`, `setRiverName`→`renameRiver` | accept names via resolver (old id params still work) |
| `findState` | also search `fullName` |
| `setBurgPopulation` | add `.lock` check; accept display-population and convert (÷ populationRate·urbanization); `Burgs.changeGroup(burg, null)` after |
| `moveBurg` | clear `pack.cells.burg[oldCell]`; reject occupied target; snap-to-land |
| `executeAction("relief.regenerate")` | call `window.drawReliefIcons` (the global that actually exists) |
| `describeState` / `listStates` / states prompt line | add capital **burg id**, octant (from `pole`), area/cells — makes "largest"/"north-west" answerable even without the new tools |

**Explicitly out of scope this pass** (defer; listed so it's a decision, not an
accident): creating/deleting rivers, territory reassignment beyond the existing
single-burg command, coastline-changing terrain edits (the reGraph cascade),
culture/religion spatial ops, per-burg icon scaling (needs renderer + .map format
changes), undo/rollback, the plaintext-API-key and Cancel/AbortController issues
(tracked separately).

### 3.4 Intent routing & context fixes (prerequisite for Q2)

- `detectIntent`: generation requires an explicit map-scale signal
  (`"new map"`, `"generate a map"`, `"regenerate the map"`, "start over") — bare
  `make`/`create`/`add` no longer routes to generation. Modification verbs checked
  before generation. (This single bug turns "make X bigger" into a map-destroying
  suggestion today.)
- `getToolsForIntent`: lookup + spatial tools (`whatIsAt`, `describeMapGeography`,
  `findRegion`, `findStatesInRegion`, `getEntityList`, `findBurg/State/River`) are
  merged into **every** intent's toolset. Intent now only adds mutation tools, never
  removes the ability to look at the map.
- Context: STATES line becomes `3:Avaria (capital: Korin#12, NW, 1240 cells)`;
  RIVERS section (id:name) included for **all** profiles incl. small (≤10 entries,
  ~80 tokens); small-profile caps raised to 10/10 (still ~700-token prompts).

### 3.5 Robustness on small local models

- **Structured-first**: keep native Ollama tool calling (`/api/chat` already supports
  it). Tool definitions get an explicit `optional?: boolean` on `ToolParameter`;
  `required` computed from it (kills the "optional"-substring bug). Params stay flat
  (strings/numbers/enums) — no nested objects; small models fumble nesting.
- **Send `options: {temperature: 0}`** on the Ollama chat path (field already exists
  in ChatConfig; currently dead). Deterministic decoding measurably reduces malformed
  tool calls on 7-8B models.
- **Echo real arguments in tool-result feedback** (fix the `{}` placeholders) so the
  model can self-correct across rounds.
- **Central param validation** before `execute`: type-check + coerce against
  `ToolParameter` (numeric strings → numbers), unknown-key fuzzy remap (reuse
  `fuzzyMatchParams` unconditionally, not only on "required" messages). Error messages
  are prescriptive and embed valid options ("state 'Avarja' not found — closest:
  Avaria (3), Arvia (9)") because **the 5-round loop is the retry mechanism**; a good
  error is a successful round 2.
- **JSON fallback hardening** (for tool-less models): replace the regex stack with
  fence extraction + balanced-brace scanning; drop the global quote substitution
  (repair only structural trailing commas). When the tools-unsupported degradation
  triggers, re-request with Ollama `format: "json"` + a one-line envelope instruction —
  constrained decoding instead of regex hopes.
- **Recommended local models** documented in the chat UI hint: qwen2.5:7b+ /
  llama3.1:8b+ (native tool support); the fallback path covers the rest.

### 3.6 Testing plan (matches existing `*.test.ts` patterns)

Test-utils extensions first (the current fixture has exactly one of each entity and a
stubbed `findCell`, so resolution/ambiguity is untestable today):

- `createSpatialPack()` — ~25-cell grid, 3 states ("Avaria" NW / "Belmora" SE /
  "Avaland" — deliberate near-collision for fuzzy tests) with poles/areas, 2 named
  rivers ("Ebro" with a multi-cell path, "Ebron"), capitals + towns, a locked state and
  a removed burg baked in.
- Real brute-force `findCell`/`findGridCell` over fixture `cells.p` in
  `setupGlobalMocks` (replaces per-file `vi.fn().mockReturnValue(4)`).
- `setupCommandMocks()` helper consolidating the ~60-line beforeEach block every
  command-test file currently copies.

Unit tests:

- `ai-chat-resolve.test.ts` — match ladder tiers, fullName search, ambiguity verdicts,
  did-you-mean, superlatives (incl. stats-zeroed → collectStatistics path), index-0 /
  removed / locked exclusion.
- `ai-chat-spatial.test.ts` (extend) — octant classification incl. boundaries,
  statesInRegion, pickCellNearRiver (land-only, skips occupied + `-1` sentinel,
  deterministic), snapToValidLand radius behavior, corridorBetween endpoint pull-in.
- `ai-chat-commands.test.ts` (extend) — for EVERY new/changed command the existing
  battery: success + pack mutation + render-mock calls, locked rejection, removed
  rejection, index-0 rejection, missing-param, water rejection, plus new:
  needsClarification result shape, snap-distance reporting, addMountainRange
  threshold-revert (no cell crosses 20), rivers-untouched assertion.
- `ai-chat-controller.test.ts` (extend) — scripted `chatWithAI` mock emitting the
  exact tool-call sequences for the four acceptance queries (the established
  "model emits → command executes → pack asserted" pattern); malformed-JSON repair
  cases; argument echo in tool results.
- Four end-to-end fixture tests, one per acceptance query, asserting final pack state
  AND render calls (e.g. Q3: `pack.states[1].name === "Aldoria"`,
  `fullName === "Kingdom of Aldoria"`, `drawStateLabels` called with `[1]`).

### 3.7 Phasing & validation

1. **Phase A — resolution & spatial core** (`ai-chat-resolve.ts`, spatial extensions,
   test-utils upgrades). Pure TS, no behavior change to existing commands. Tests green.
2. **Phase B — command surface** (new commands, fixes table, intent routing, context
   lines, registry plumbing: optional-flag, arg echo, validation layer). Tests green.
3. **Phase C — transport & fallback** (Ollama temperature/format, JSON repair).
4. **Phase D — acceptance**: `npm run dev`, real map, local Ollama (qwen2.5:7b and one
   tool-less model for the fallback path), run the four queries verbatim + the
   "make"/"create" paraphrases that used to misroute; CLAUDE.md validation steps
   (New Map!, layers, regeneration); `npm run build` (note: pre-existing tsc errors
   may need triage since `tsc` gates the build).

"Done" = all four queries execute end-to-end against local Ollama and render
correctly, every new command path unit-tested, gotchas (index 0, .removed, .lock,
height 20) respected and covered by tests.
