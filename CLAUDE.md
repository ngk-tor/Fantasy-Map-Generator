# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Azgaar's Fantasy Map Generator is a web application for creating procedurally generated fantasy maps with countries, cities, rivers, biomes, cultures, and religions. It runs entirely in the browser.

**Live site**: https://azgaar.github.io/Fantasy-Map-Generator
**Wiki**: https://github.com/Azgaar/Fantasy-Map-Generator/wiki
**Data model**: https://github.com/Azgaar/Fantasy-Map-Generator/wiki/Data-model

Detailed architecture docs are in `/docs/architecture/` (OVERVIEW.md, GENERATION_PIPELINE.md, GLOBALS.md).

## Commands

```bash
npm install          # Install dependencies (requires Node.js >= 24.0.0)
npm run dev          # Start Vite dev server at http://localhost:5173 (HMR enabled)
npm run build        # tsc + Vite production build to /dist
npm run preview      # Preview production build locally
npm run test         # Run unit tests with Vitest (watch mode)
npm run test:browser # Run browser-based tests (Playwright provider)
npm run test:e2e     # Run Playwright E2E tests (Chromium only)
npm run lint         # Lint and auto-fix with Biome (src/ only)
npm run format       # Format code with Biome (src/ only)
```

### Running Single Tests

```bash
# Unit tests (Vitest)
npx vitest run src/utils/graph.test.ts          # single file, run once
npx vitest src/modules/ai-chat                  # pattern match, watch mode

# E2E tests (Playwright)
npx playwright test tests/e2e/layers.spec.ts    # single spec file
npx playwright test --grep "test name"          # by test name
```

## Architecture

### Hybrid JavaScript/TypeScript Codebase

Gradually migrating from vanilla JS to TypeScript. Core application logic remains in `public/` (JS), while modules and renderers are being migrated to `src/` (TS).

**`src/` - TypeScript source (Vite build input)**
- `src/modules/` - Generation modules: heightmap, rivers, states, cultures, religions, burgs, provinces, zones, routes; also the AI chat system (see below)
- `src/renderers/` - D3-based SVG rendering: borders, labels, icons, heightmap, military, emblems, markers
- `src/utils/` - Utility functions: graph, probability, path, string, array, color, language
- `src/types/` - Type definitions including `PackedGraph.ts` (core data structure)
- `src/test-utils/` - Test fixtures and mocks

**`public/` - Static assets and legacy JavaScript**
- `public/main.js` - Core application bootstrap and orchestration
- `public/versioning.js` - Version management (manual updates required)
- `public/modules/ui/` - 48+ UI editor modules (states, cultures, religions, burgs, etc.)
  - `icon-rail.js` - Left-side navigation rail with slide-out panels
  - `command-palette.js` - Ctrl+K fuzzy search; scrapes DOM for registered commands — adding new features may require updating this registry
  - `ai-generator.js` - Bridges legacy JS AI UI to the TS `AiChat` module
- `public/modules/dynamic/` - Lazy-loaded modules (export, installation, editors)
- `public/modules/renderers/` - Legacy drawing and rendering logic
- `public/modules/io/` - File I/O (load, save, export, cloud)
- `public/components/` - Web Components (`slider-input.js`, `fill-box.js`)
- `public/libs/` - Third-party libraries (D3, TinyMCE, Three.js)
- `public/tokens.css` - Design token CSS variables (prefixed `--fmg-`) and font faces
- `public/styles/` - Visual style presets (JSON)
- `public/config/` - Heightmap templates and configurations
- `public/charges/` - Heraldic symbols and coat of arms elements

### The public/src Module Boundary

`public/` JS and `src/` TS communicate via **globals on `window`**:

- **TS consuming JS globals**: TS files use `declare global { var pack: PackedGraph; ... }` to type-check globals defined in `public/` JS
- **JS consuming TS exports**: TS modules register on `window` (e.g., `window.AiChat = AiChat`), then `public/` JS accesses them as globals

Loading order in `src/index.html`:
1. jQuery/jQuery UI load synchronously
2. `public/components/*.js` (Web Components) load synchronously — upgrade asynchronously, so DOM manipulation before registration may not reflect attributes correctly
3. ES module `<script type="module">` tags import TS modules
4. `<script defer>` loads remaining JS files

### Build System

- **Vite root is `src/`** — `src/index.html` is the entry point
- **`public/` is Vite's publicDir** — files are copied verbatim to `dist/`, not bundled
- **TypeScript is type-check only** (`noEmit: true`) — Vite handles compilation/bundling
- **Base path**: `/Fantasy-Map-Generator/` for GitHub Pages, `/` on Netlify
- **Known issue**: `tsc` may report pre-existing type errors even though `vite build` succeeds. The `npm run build` command runs `tsc && vite build`, so TS errors will block the build.

### Linting/Formatting

Biome **only covers `src/**/*.ts`** — it does not lint or format `public/` JavaScript files. Key style rules:
- Double quotes for strings, spaces (not tabs)
- `any` types and non-null assertions (`!`) are permitted (migration in progress)
- `parseInt()` must include radix; use `Number.isNaN()` instead of `isNaN()`
- Imports are auto-sorted

### Generation Pipeline

Map generation follows a strict order where each stage depends on previous stages:

```
Grid → Heightmap → Features → Biomes → Rivers → Cultures → Burgs → States → Provinces → Religions → Routes → Zones
```

**Key Dependencies:**
| Module | Requires | Produces |
|--------|----------|----------|
| `heightmap-generator` | `grid` | `grid.cells.h` |
| `features` | `grid.cells.h` | `pack.features`, `pack.cells.f` |
| `river-generator` | `pack.features`, `pack.cells.h` | `pack.rivers`, `pack.cells.r` |
| `cultures-generator` | biomes, rivers | `pack.cultures`, `pack.cells.culture` |
| `burgs-generator` | cultures | `pack.burgs`, `pack.cells.burg` |
| `states-generator` | burgs, cultures | `pack.states`, `pack.cells.state` |

Generation should complete in ~1 second for standard configurations. Timing logs appear in browser console (e.g., "TOTAL: ~0.76s").

### Core Data Model

The `PackedGraph` type (`src/types/PackedGraph.ts`) is the central data structure representing the map as a compressed Voronoi graph:

- `cells` - Cell data (indices, neighbors, heights, terrain, biomes, cultures, states, burgs, religions, etc.)
- `vertices` - Dual graph vertices for rendering
- `rivers`, `features`, `burgs`, `states`, `cultures`, `routes`, `religions`, `zones`, `provinces` - Entity arrays

### Critical Global Variables

| Variable | Type | Description |
|----------|------|-------------|
| `pack` | `PackedGraph` | Main map data structure |
| `grid` | `Grid` | Initial coarse Voronoi graph |
| `options` | `MapOptions` | User settings and configuration |
| `seed` | `string` | Random seed for reproducibility |
| `graphWidth`/`graphHeight` | `number` | Map dimensions in pixels |

### Key Dependencies

- **d3** - SVG visualization and rendering
- **delaunator** - Voronoi diagram generation for terrain cells
- **polylabel** - Optimal label placement
- **alea** - Seeded random number generator for reproducible maps

## Important Gotchas

### Index 0 Reserved

**Entity arrays use index 0 as a placeholder.** Never treat index 0 as a real entity:

```typescript
// WRONG - includes placeholder
pack.states.forEach(state => process(state));

// CORRECT - skip index 0
pack.states.filter(s => s.i).forEach(state => process(state));

// Also correct - start from index 1
for (let i = 1; i < pack.states.length; i++) { ... }
```

Reserved index 0 entities: `pack.states[0]` = "Neutrals", `pack.cultures[0]` = "Wildlands", `pack.burgs[0]` = Placeholder, `pack.religions[0]` = Placeholder.

### Height Threshold

The water/land boundary is at height value 20:
```typescript
const isWater = pack.cells.h[cellId] < 20;
const isLand = pack.cells.h[cellId] >= 20;
```

### Removed vs Deleted Entities

Entities are marked `.removed = true` rather than deleted from arrays:
```typescript
// WRONG - may process removed entities
pack.burgs.forEach(burg => render(burg));

// CORRECT - check removed flag
pack.burgs.filter(b => b.i && !b.removed).forEach(burg => render(burg));
```

### Locked Entities

Check `.lock` before modifying entities during regeneration:
```typescript
if (!state.lock) {
  // Safe to modify
}
```

### AI Chat System

The AI chat system (`src/modules/ai-chat*.ts`) provides a conversational interface for creating and modifying maps via natural language. It is registered on `window.AiChat` for access from `public/` JS.

| File | Role |
|------|------|
| `ai-chat.ts` | Public API, registers on `window` |
| `ai-chat-controller.ts` | Chat state and message history management |
| `ai-chat-commands.ts` | Command registry and execution |
| `ai-chat-context.ts` | Extracts map state as LLM-friendly context |
| `ai-chat-spatial.ts` | Spatial analysis helpers (`getSpatialSummary()`, `describeCoordinate()`) |
| `ai-chat-resolve.ts` | Resolves natural-language entity references (e.g. "the river near X") to map entities for spatial commands |
| `ai-chat-types.ts` | Shared type definitions |

Each module has a colocated `*.test.ts`; see also the cross-cutting `ai-chat-acceptance.test.ts`, `ai-chat-commands-spatial.test.ts`, and `ai-chat-spatial-resolve.test.ts` suites.

Supports Ollama (local), OpenAI, and Anthropic as providers. Provider/model config is persisted in `localStorage` under `fmg-ai-chat-config`; chat history is persisted in `sessionStorage` under `fmg-ai-chat-history` (max 50 messages).

## TypeScript Migration

`TS_MIGRATION_PLAN.md` (repo root, untracked) documents a phased plan to migrate ~40,000 lines across ~74 files in `public/` to TypeScript. The established pattern: migrate file to `src/`, register on `window` for backward compatibility, then clean up globals in a final phase. All JS files currently communicate via `window` globals — no ES imports between `public/` files.

## Validation

After making changes:

1. Run `npm run dev` and wait for "ready"
2. Open http://localhost:5173 in browser
3. Click "►" button to open menu, click "New Map!"
4. **Verify**: Countries, cities, roads, and geographic features render correctly
5. Test UI: Click "Layers" button, verify layer controls work
6. Test regeneration: Click "New Map!" multiple times

For production: `npm run build && npm run preview` then repeat validation.

**Expected warnings**: Google Analytics errors and font loading warnings (blocked external resources) are normal.

## Version Management

Uses semantic versioning in `public/versioning.js`:
- **MAJOR**: Breaking changes to `.map` file format
- **MINOR**: Backward-compatible additions (may require old `.map` updates)
- **PATCH**: Bug fixes not affecting `.map` format

When updating version:
1. Update `VERSION` constant in `public/versioning.js`
2. Update file hashes in `src/index.html` for changed files (format: `file.js?v=X.X.X`)
3. Describe user-facing changes in `showUpdateWindow()` function

## Testing

- **Unit tests**: `src/**/*.test.ts` - Run with `npm run test`. Default Vitest config lives in `vite.config.ts` (there is no standalone `vitest.config.ts`).
- **Browser tests**: Uses Playwright provider via `vitest.browser.config.ts` - Run with `npm run test:browser`
- **E2E tests**: `tests/e2e/*.spec.ts` - Run with `npm run test:e2e`
  - `layers.spec.ts` - Layer rendering with 30+ snapshot tests
  - `burgs.spec.ts` - City/settlement functionality
  - `states.spec.ts` - Political entity systems
  - E2E uses Chromium only, fixed 1280x720 viewport for consistent snapshots

### Test Utilities

Test fixtures and mocks are available in `src/test-utils/`:

```typescript
import { createMinimalPack, createMinimalGrid, setupGlobalMocks } from "../test-utils";

beforeEach(() => {
  setupGlobalMocks();
  globalThis.pack = createMinimalPack();
  globalThis.grid = createMinimalGrid();
});
```
