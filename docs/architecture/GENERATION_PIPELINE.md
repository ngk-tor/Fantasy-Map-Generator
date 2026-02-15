# Generation Pipeline

This document describes the map generation pipeline in order of execution. Understanding this order is critical for making safe modifications.

## Pipeline Overview

```
┌──────────────┐    ┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ 1. Grid      │───▶│ 2. Heightmap │───▶│ 3. Features  │───▶│ 4. Climate   │
│ (Voronoi)    │    │ (Terrain)    │    │ (Land/Water) │    │ (Biomes)     │
└──────────────┘    └──────────────┘    └──────────────┘    └──────────────┘
                                                                    │
       ┌────────────────────────────────────────────────────────────┘
       ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ 5. Rivers    │───▶│ 6. Cultures  │───▶│ 7. Burgs     │───▶│ 8. States    │
│              │    │              │    │ (Cities)     │    │ (Nations)    │
└──────────────┘    └──────────────┘    └──────────────┘    └──────────────┘
                                                                    │
       ┌────────────────────────────────────────────────────────────┘
       ▼
┌──────────────┐    ┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ 9. Provinces │───▶│ 10. Religions│───▶│ 11. Routes   │───▶│ 12. Zones    │
│              │    │              │    │ (Roads)      │    │              │
└──────────────┘    └──────────────┘    └──────────────┘    └──────────────┘
```

## Stage Details

### Stage 1: Grid Generation
**Module**: `src/modules/voronoi.ts`
**Dependencies**: None (first stage)
**Output**: `grid` global variable

Creates the initial Voronoi diagram from random or configured points:
- `grid.cells.i` - Cell indices
- `grid.cells.c` - Neighboring cells (adjacency)
- `grid.cells.v` - Neighboring vertices
- `grid.cells.b` - Border cells (edge of map)
- `grid.points` - Original point coordinates

### Stage 2: Heightmap Generation
**Module**: `src/modules/heightmap-generator.ts`
**Dependencies**: `grid`
**Output**: `grid.cells.h`, later copied to `pack.cells.h`

Generates terrain elevation (0-255):
- Values 0-19: Water (ocean/lake)
- Values 20-100: Land (varying elevation)
- Uses templates or procedural algorithms

### Stage 3: Feature Detection
**Module**: `src/modules/features.ts`
**Dependencies**: `grid.cells.h` (heightmap)
**Output**: `pack.features`, `pack.cells.f`, `pack.cells.t`

Identifies geographic features:
- **Ocean**: Large water bodies touching map border
- **Lake**: Enclosed water bodies
- **Island**: Land masses

Also calculates distance field (`cells.t`):
- Positive values: Distance from coast (inland)
- Negative values: Distance from coast (water)

### Stage 4: Climate/Biomes
**Module**: `src/modules/biomes.ts`
**Dependencies**: `pack.cells.h`, `grid.cells.temp`, precipitation
**Output**: `pack.cells.biome`

Assigns biome types based on temperature and precipitation:
```
0: Hot Desert        6: Temperate Deciduous Forest
1: Cold Desert       7: Tropical Dry Forest
2: Savanna           8: Tropical Rainforest
3: Grassland         9: Wetland
4: Tropical Seasonal 10: Tundra
5: Temperate Rain    11: Glacier
                     12: Taiga
```

### Stage 5: River Generation
**Module**: `src/modules/river-generator.ts`
**Dependencies**: `pack.cells.h`, `pack.features`
**Output**: `pack.rivers`, `pack.cells.r`, `pack.cells.fl`

Simulates water flow:
- `cells.r` - River ID passing through cell
- `cells.fl` - Water flux (volume)
- `rivers[]` - River entity data (name, source, mouth)

### Stage 6: Culture Generation
**Module**: `src/modules/cultures-generator.ts`
**Dependencies**: `pack.cells.h`, biomes, rivers
**Output**: `pack.cultures`, `pack.cells.culture`

Creates cultural groups:
- Places culture centers based on suitability
- Expands cultures using cost-based algorithm
- Culture types: Generic, Naval, River, Lake, Nomadic, Hunting, Highland

**Important**: `pack.cultures[0]` is "Wildlands" (no culture assigned)

### Stage 7: Burg (City) Generation
**Module**: `src/modules/burgs-generator.ts`
**Dependencies**: `pack.cultures`, `pack.cells.culture`, `pack.cells.s` (suitability)
**Output**: `pack.burgs`, `pack.cells.burg`

Places settlements:
- Capital cities placed first (state centers)
- Towns placed based on suitability scores
- Burg types: Naval, River, Lake, Highland, Nomadic, Hunting, Generic

**Important**: `pack.burgs[0]` is a placeholder (index 0 reserved)

### Stage 8: State Generation
**Module**: `src/modules/states-generator.ts`
**Dependencies**: `pack.burgs`, `pack.cultures`
**Output**: `pack.states`, `pack.cells.state`

Creates nations/countries:
- Each capital burg becomes a state center
- States expand using cost-based algorithm
- Generates diplomacy, campaigns, government forms

**Important**: `pack.states[0]` is "Neutrals" (unclaimed territory)

### Stage 9: Province Generation
**Module**: `src/modules/provinces-generator.ts`
**Dependencies**: `pack.states`, `pack.burgs`
**Output**: `pack.provinces`, `pack.cells.province`

Subdivides states into provinces:
- Groups cells within each state
- Provincial capitals assigned

### Stage 10: Religion Generation
**Module**: `src/modules/religions-generator.ts`
**Dependencies**: `pack.states`, `pack.cultures`
**Output**: `pack.religions`, `pack.cells.religion`

Creates belief systems:
- Types: Folk, Organized, Cult, Heresy
- Expansion types: Culture, State, Global

### Stage 11: Route Generation
**Module**: `src/modules/routes-generator.ts`
**Dependencies**: `pack.burgs`, `pack.states`
**Output**: `pack.routes`, `pack.cells.routes`

Generates road networks:
- Connects burgs and important locations
- Route types: Roads, trails, sea routes

### Stage 12: Zone Generation
**Module**: `src/modules/zones-generator.ts`
**Dependencies**: All previous stages
**Output**: `pack.zones`

Creates special zones:
- Military, economic, administrative zones
- Custom user-defined zones

## Rendering Pipeline

After generation, renderers draw SVG layers:

```
Features → Coastline/Lakes → Borders → Routes →
Burgs → Labels → Relief → Markers → Emblems
```

## Regeneration Notes

When regenerating specific elements:

| To Regenerate | Must Also Regenerate |
|--------------|---------------------|
| Heightmap | Features, Rivers, all downstream |
| Features | Rivers, Cultures, all downstream |
| Cultures | Burgs, States, all downstream |
| Burgs | States, Provinces, Routes |
| States | Provinces, Religions, Routes |

## Common Pitfalls

1. **Index 0 Reserved**: Never use index 0 for real entities
2. **Height Threshold**: `cells.h >= 20` means land, `< 20` means water
3. **Dependencies**: Always respect the pipeline order
4. **Locked Entities**: Check `.lock` property before modifying
5. **Removed Entities**: Check `.removed` property before processing
