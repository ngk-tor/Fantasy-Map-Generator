# Architecture Overview

This document provides a high-level overview of the Fantasy Map Generator architecture for AI agents and developers.

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                        User Interface (UI)                          │
│  public/modules/ui/*.js - 48+ editor modules for states, burgs,    │
│  cultures, religions, etc.                                          │
└─────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Main Application (public/main.js)                 │
│  - Bootstrap and orchestration                                       │
│  - Event handling and UI coordination                                │
│  - Map generation pipeline orchestration                             │
└─────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    ▼               ▼               ▼
┌─────────────────────┐ ┌─────────────────────┐ ┌─────────────────────┐
│   Generation        │ │    Rendering        │ │    Utilities        │
│   Modules           │ │    Modules          │ │                     │
│   src/modules/      │ │    src/renderers/   │ │    src/utils/       │
└─────────────────────┘ └─────────────────────┘ └─────────────────────┘
           │                       │                       │
           └───────────────────────┴───────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    Core Data Structures                              │
│  - grid: Initial Voronoi graph (coarse resolution)                  │
│  - pack: Packed/compressed graph (main data structure)              │
│  - options: Map generation and display settings                     │
└─────────────────────────────────────────────────────────────────────┘
```

## Module Categories

### Generation Modules (`src/modules/`)

These modules create map data in a specific order (see [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md)):

| Module | Purpose | Key Output |
|--------|---------|------------|
| `voronoi.ts` | Creates Voronoi diagram from points | `grid.cells`, `grid.vertices` |
| `heightmap-generator.ts` | Generates terrain elevation | `cells.h` (height values) |
| `features.ts` | Identifies islands, lakes, oceans | `pack.features`, `cells.f` |
| `river-generator.ts` | Creates river systems | `pack.rivers`, `cells.r` |
| `biomes.ts` | Assigns biomes to cells | `cells.biome` |
| `cultures-generator.ts` | Creates and expands cultures | `pack.cultures`, `cells.culture` |
| `burgs-generator.ts` | Places cities/settlements | `pack.burgs`, `cells.burg` |
| `states-generator.ts` | Creates nations/states | `pack.states`, `cells.state` |
| `provinces-generator.ts` | Subdivides states | `pack.provinces`, `cells.province` |
| `religions-generator.ts` | Creates belief systems | `pack.religions`, `cells.religion` |
| `routes-generator.ts` | Generates road networks | `pack.routes`, `cells.routes` |
| `zones-generator.ts` | Creates special zones | `pack.zones` |

### Rendering Modules (`src/renderers/`)

These modules render data to SVG:

| Module | Purpose |
|--------|---------|
| `draw-features.ts` | Coastlines, lakes, land masses |
| `draw-borders.ts` | State and province borders |
| `draw-burg-icons.ts` | City/town markers |
| `draw-burg-labels.ts` | City/town names |
| `draw-state-labels.ts` | Country/state names |
| `draw-emblems.ts` | Coats of arms |
| `draw-heightmap.ts` | Terrain coloring |
| `draw-relief-icons.ts` | Mountains, forests, etc. |
| `draw-markers.ts` | Custom map markers |
| `draw-ice.ts` | Ice/snow coverage |
| `draw-military.ts` | Military units |
| `draw-temperature.ts` | Temperature overlay |
| `draw-scalebar.ts` | Map scale indicator |

### Utility Modules (`src/utils/`)

Common utilities used across the codebase:

- `graph.ts` - Graph operations (neighbors, vertices, paths)
- `probability.ts` - Random number generation, weighted random
- `path.ts` - SVG path generation
- `string.ts` - String manipulation
- `array.ts` - Array utilities
- `color.ts` - Color manipulation
- `language.ts` - Name generation utilities

## Data Flow

1. **Input**: User triggers map generation (seed, options)
2. **Grid Creation**: Voronoi diagram created from random/configured points
3. **Heightmap**: Terrain elevation generated via templates or algorithms
4. **Feature Detection**: Land masses, water bodies identified
5. **Climate**: Temperature, precipitation, biomes calculated
6. **Rivers**: Water flow simulated, rivers formed
7. **Cultures**: Cultural centers placed and expanded
8. **Settlements**: Cities placed based on suitability
9. **States**: Nations formed around capitals
10. **Subdivisions**: Provinces, religions, routes added
11. **Rendering**: SVG layers drawn from data

## Key Design Patterns

### Global State Pattern
The application uses global variables extensively (see [GLOBALS.md](./GLOBALS.md)):
- `grid` - Initial graph data
- `pack` - Main compressed graph data
- `options` - User settings

### Module Pattern
Each generation/rendering module is a class attached to `window`:
```typescript
class StatesModule {
  generate() { /* ... */ }
  // ...
}
window.States = new StatesModule();
```

### Index 0 Convention
**Important**: Index 0 in entity arrays is reserved for "neutral" or placeholder entities:
- `pack.states[0]` = Neutrals (unassigned territory)
- `pack.cultures[0]` = Wildlands (unclaimed areas)
- `pack.burgs[0]` = Placeholder (no burg)

## File Organization

```
/
├── src/                    # TypeScript source
│   ├── modules/            # Generation logic
│   ├── renderers/          # SVG rendering
│   ├── utils/              # Shared utilities
│   └── types/              # TypeScript definitions
├── public/                 # Static assets + legacy JS
│   ├── main.js             # Application bootstrap
│   ├── modules/
│   │   ├── ui/             # UI editors
│   │   ├── dynamic/        # Lazy-loaded modules
│   │   └── io/             # File operations
│   └── libs/               # Third-party libraries
├── tests/                  # Test files
│   └── e2e/                # Playwright E2E tests
└── docs/                   # Documentation
    └── architecture/       # Architecture docs
```

## See Also

- [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md) - Detailed generation order
- [GLOBALS.md](./GLOBALS.md) - Global variables reference
- [Data Model Wiki](https://github.com/Azgaar/Fantasy-Map-Generator/wiki/Data-model) - External wiki
