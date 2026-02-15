# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Azgaar's Fantasy Map Generator is a web application for creating procedurally generated fantasy maps with countries, cities, rivers, biomes, cultures, and religions. It runs entirely in the browser.

**Live site**: https://azgaar.github.io/Fantasy-Map-Generator
**Wiki**: https://github.com/Azgaar/Fantasy-Map-Generator/wiki
**Data model**: https://github.com/Azgaar/Fantasy-Map-Generator/wiki/Data-model

## Architecture Documentation

Detailed architecture documentation is available in `/docs/architecture/`:

- **[OVERVIEW.md](docs/architecture/OVERVIEW.md)** - System architecture and module organization
- **[GENERATION_PIPELINE.md](docs/architecture/GENERATION_PIPELINE.md)** - Map generation stages and dependencies
- **[GLOBALS.md](docs/architecture/GLOBALS.md)** - Global variables reference

## Commands

```bash
npm install          # Install dependencies (requires Node.js >= 24.0.0)
npm run dev          # Start Vite dev server at http://localhost:5173
npm run build        # TypeScript compilation + Vite production build to /dist
npm run preview      # Preview production build locally
npm run test         # Run unit tests with Vitest
npm run test:browser # Run browser-based tests
npm run test:e2e     # Run Playwright end-to-end tests
npm run lint         # Lint and auto-fix with Biome
npm run format       # Format code with Biome
```

## Architecture

### Hybrid JavaScript/TypeScript Codebase

The project is gradually migrating from vanilla JavaScript to TypeScript. Core application logic remains in JavaScript (`public/`), while utilities, modules, and renderers are being migrated to TypeScript (`src/`).

### Source Structure

**`src/` - TypeScript source (Vite build input)**
- `src/modules/` - Generation modules: heightmap, rivers, states, cultures, religions, burgs, provinces, zones, routes
- `src/renderers/` - D3-based SVG rendering: borders, labels, icons, heightmap, military, emblems, markers
- `src/utils/` - Utility functions: graph, probability, path, string, array, color, language
- `src/types/` - Type definitions including `PackedGraph.ts` (core data structure)
- `src/test-utils/` - Test fixtures and mocks

**`public/` - Static assets and legacy JavaScript**
- `public/main.js` - Core application bootstrap and orchestration
- `public/versioning.js` - Version management (manual updates required)
- `public/modules/ui/` - 48+ UI editor modules (states, cultures, religions, burgs, etc.)
- `public/modules/dynamic/` - Lazy-loaded modules (export, installation, editors)
- `public/modules/io/` - File I/O (load, save, export, cloud)
- `public/libs/` - Third-party libraries (D3, TinyMCE, Three.js)

### Generation Pipeline

The map generation follows a strict order. Each stage depends on previous stages:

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

See [GENERATION_PIPELINE.md](docs/architecture/GENERATION_PIPELINE.md) for full details.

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

See [GLOBALS.md](docs/architecture/GLOBALS.md) for complete reference.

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

Reserved index 0 entities:
- `pack.states[0]` = "Neutrals" (unclaimed territory)
- `pack.cultures[0]` = "Wildlands" (no culture)
- `pack.burgs[0]` = Placeholder (no burg)
- `pack.religions[0]` = Placeholder (no religion)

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

- **Unit tests**: `src/utils/*.test.ts` - Run with `npm run test`
- **Browser tests**: Uses Playwright provider - Run with `npm run test:browser`
- **E2E tests**: `tests/e2e/*.spec.ts` - Run with `npm run test:e2e`
  - `layers.spec.ts` - Layer rendering with 30+ snapshot tests
  - `burgs.spec.ts` - City/settlement functionality
  - `states.spec.ts` - Political entity systems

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
