# Global Variables Reference

This document describes the global variables used throughout the Fantasy Map Generator. Understanding these is essential for safely modifying the codebase.

## Core Data Structures

### `pack` (PackedGraph)
**Type**: `PackedGraph` (see `src/types/PackedGraph.ts`)
**Purpose**: Main compressed map data structure
**Initialized**: After grid generation

The central data structure containing all map entities and cell data.

#### `pack.cells` - Cell Data
| Field | Type | Description |
|-------|------|-------------|
| `i` | `number[]` | Cell indices (0 to n-1) |
| `c` | `number[][]` | Neighboring cell indices for each cell |
| `v` | `number[][]` | Neighboring vertex indices for each cell |
| `p` | `[number, number][]` | Cell center points (x, y coordinates) |
| `b` | `boolean[]` | Whether cell is on map border |
| `h` | `TypedArray` | Cell heights (0-255). Values < 20 are water |
| `t` | `TypedArray` | Terrain type / distance from coast |
| `r` | `TypedArray` | River ID passing through cell (0 = no river) |
| `f` | `TypedArray` | Feature ID occupying cell |
| `fl` | `TypedArray` | Water flux (river volume) |
| `s` | `TypedArray` | Cell suitability score for settlement |
| `pop` | `TypedArray` | Cell population |
| `conf` | `TypedArray` | River confluence marker |
| `haven` | `TypedArray` | Adjacent water cell ID (harbor haven) |
| `harbor` | `TypedArray` | Number of adjacent water cells |
| `g` | `number[]` | Grid cell reference |
| `culture` | `number[]` | Culture ID assigned to cell |
| `biome` | `TypedArray` | Biome ID (0-12) |
| `burg` | `TypedArray` | Burg ID in cell (0 = no burg) |
| `religion` | `TypedArray` | Religion ID assigned to cell |
| `state` | `number[]` | State ID assigned to cell |
| `area` | `TypedArray` | Cell area in pixels |
| `province` | `TypedArray` | Province ID assigned to cell |
| `routes` | `Record<number, Record<number, number>>` | Route connections |

#### `pack.vertices` - Vertex Data
| Field | Type | Description |
|-------|------|-------------|
| `i` | `number[]` | Vertex indices |
| `c` | `[number, number, number][]` | Three neighboring cells for each vertex |
| `v` | `number[][]` | Neighboring vertices |
| `x` | `number[]` | X coordinates |
| `y` | `number[]` | Y coordinates |
| `p` | `[number, number][]` | Vertex points (x, y) |

#### Entity Arrays
| Field | Type | Description |
|-------|------|-------------|
| `pack.features` | `PackedGraphFeature[]` | Islands, lakes, oceans |
| `pack.rivers` | `River[]` | River entities |
| `pack.burgs` | `Burg[]` | City/settlement entities |
| `pack.states` | `State[]` | Nation/state entities |
| `pack.cultures` | `Culture[]` | Cultural group entities |
| `pack.religions` | `Religion[]` | Religion entities |
| `pack.provinces` | `Province[]` | Province entities |
| `pack.routes` | `Route[]` | Route/road entities |
| `pack.zones` | `Zone[]` | Special zone entities |
| `pack.markers` | `Marker[]` | Map marker entities |

### `grid`
**Type**: Currently `any` (see Grid type definition needed)
**Purpose**: Initial coarse Voronoi graph
**Initialized**: First step of generation

Contains the initial lower-resolution graph before packing:

| Field | Description |
|-------|-------------|
| `grid.cells.i` | Cell indices |
| `grid.cells.c` | Neighboring cells |
| `grid.cells.v` | Neighboring vertices |
| `grid.cells.b` | Border cells |
| `grid.cells.h` | Heights (before packing) |
| `grid.cells.t` | Distance field |
| `grid.cells.f` | Feature IDs |
| `grid.cells.temp` | Temperature values |
| `grid.cells.prec` | Precipitation values |
| `grid.points` | Original point array |
| `grid.features` | Grid-level features |

### `options`
**Type**: Currently `any` (see Options type definition needed)
**Purpose**: Map generation and display options
**Initialized**: On page load

Contains user settings for map generation:

| Field | Description |
|-------|-------------|
| `options.year` | Current year in map world |
| `options.era` | Era name (e.g., "AD", "BC") |
| `options.eraShort` | Short era name |
| `options.burgs` | Burg-related options |
| `options.burgs.groups` | Burg group definitions |

### `seed`
**Type**: `string`
**Purpose**: Random seed for reproducible generation
**Initialized**: On new map or load

Used with the Alea PRNG for deterministic random generation.

## Dimension Globals

| Variable | Type | Description |
|----------|------|-------------|
| `graphWidth` | `number` | Map width in pixels |
| `graphHeight` | `number` | Map height in pixels |
| `svgWidth` | `number` | SVG viewport width |
| `svgHeight` | `number` | SVG viewport height |
| `scale` | `number` | Current zoom scale |

## SVG Selection Globals

D3 selections for SVG elements:

| Variable | Description |
|----------|-------------|
| `svg` | Main SVG element |
| `viewbox` | Viewbox group |
| `defs` | SVG definitions |
| `rivers` | Rivers layer |
| `lakes` | Lakes layer |
| `coastline` | Coastline layer |
| `oceanLayers` | Ocean decoration layers |
| `labels` | General labels |
| `burgLabels` | City labels |
| `burgIcons` | City icons |
| `anchors` | Anchor markers |
| `markers` | Custom markers |
| `emblems` | Coat of arms |
| `ice` | Ice/glacier layer |
| `temperature` | Temperature overlay |
| `terrs` | Terrain layer |
| `routes` | Routes layer |

## Module Globals

Singleton module instances attached to window:

| Variable | Module | Purpose |
|----------|--------|---------|
| `Features` | `FeatureModule` | Feature detection |
| `Cultures` | `CulturesModule` | Culture generation |
| `Burgs` | `BurgModule` | Burg/city operations |
| `States` | `StatesModule` | State generation |
| `Routes` | `RoutesModule` | Route generation |
| `Lakes` | - | Lake operations |
| `Names` | - | Name generation |
| `COA` | - | Coat of arms generation |

## Configuration Globals

| Variable | Type | Description |
|----------|------|-------------|
| `populationRate` | `number` | Population multiplier |
| `urbanDensity` | `number` | Urban density factor |
| `urbanization` | `number` | Urbanization rate |
| `distanceScale` | `number` | Distance unit scale |
| `nameBases` | `NameBase[]` | Name generation data |
| `biomesData` | `object` | Biome configuration |
| `heightmapTemplates` | `any` | Heightmap templates |

## Debug Flags

| Variable | Description |
|----------|-------------|
| `TIME` | Enable console.time logging |
| `WARN` | Enable warning messages |
| `ERROR` | Enable error messages |
| `DEBUG` | Debug options object |

## DOM Element Globals

HTML input elements accessed globally:

| Variable | Element Type | Purpose |
|----------|--------------|---------|
| `pointsInput` | `HTMLInputElement` | Points count |
| `culturesInput` | `HTMLInputElement` | Cultures count |
| `culturesSet` | `HTMLSelectElement` | Culture set selection |
| `heightExponentInput` | `HTMLInputElement` | Height curve |
| `mapName` | `HTMLInputElement` | Map name |
| `religionsNumber` | `HTMLInputElement` | Religion count |
| `distanceUnitInput` | `HTMLInputElement` | Distance unit |
| `alertMessage` | `HTMLElement` | Alert dialog content |

## Utility Functions

| Function | Purpose |
|----------|---------|
| `layerIsOn(layerId)` | Check if SVG layer is visible |
| `drawRoute(route)` | Render a route |
| `invokeActiveZooming()` | Trigger zoom handler |
| `tip(message, autoHide?, type?)` | Show tooltip |
| `locked(settingId)` | Check if setting is locked |
| `unlock(settingId)` | Unlock a setting |
| `$(selector)` | jQuery-like selector |
| `getColorScheme(scheme)` | Get color interpolator |
| `getColor(height, scheme)` | Get height-based color |

## Initialization Order

1. DOM elements bound to globals
2. `seed` initialized (random or from URL)
3. `grid` created (Voronoi)
4. `pack` created and populated (generation pipeline)
5. SVG selections bound
6. Module instances created

## Thread Safety Notes

The application is single-threaded. All global mutations happen synchronously during generation or user interaction. No concurrent access guards are needed.

## Memory Considerations

- `pack` can be large for high point counts
- Entity arrays use index 0 as placeholder (not stored)
- TypedArrays used where possible for memory efficiency
- Removed entities stay in arrays (marked with `.removed = true`)
