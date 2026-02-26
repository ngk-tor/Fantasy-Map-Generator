# Fantasy Map Generator -- UI Redesign Implementation Plan

## Executive Summary

This document defines a phased implementation plan to modernize the Fantasy Map Generator UI from its current utilitarian Consolas/monospace aesthetic to a polished dark-surface design system with warm gold accents. The redesign transforms the collapsed side-menu pattern into a persistent icon rail with slide-out panels, replaces the tooltip bar with a minimal status bar, introduces a command palette for power users, and establishes a component library for visual consistency across 48+ editor dialogs.

The plan is structured into **7 phases**, each independently deployable and testable. Each phase preserves backward compatibility with all existing functionality including the SVG map canvas, the generation pipeline, and all editor modules.

**Design inspiration:** Mapbox Studio (dark UI, vibrant canvas), Figma (minimal chrome, floating panels, inspector), Google Earth Studio (cinematic creative tool).

**Core principle:** The map is the product. Every pixel of chrome is a tax on the creative experience. The UI should be a dark, elegant frame that makes the map glow.

---

## Architecture Decisions

### ADR-1: CSS Custom Properties as the Token Layer

**Decision:** Build the design token system entirely on CSS custom properties (no preprocessor).

**Rationale:** The codebase already uses CSS variables (`--header`, `--bg-main`, `--dark-solid`, etc.) computed dynamically by `changeDialogsTheme()` in `public/modules/ui/options.js`. Extending this pattern is lower-risk than introducing Sass/PostCSS. The existing function sets properties on `document.documentElement.style`, so the token system can coexist and eventually replace it.

### ADR-2: New CSS File Alongside Existing

**Decision:** Create new CSS files (`tokens.css`, `icon-rail.css`, `components.css`, etc.) that layer on top of `public/index.css` during migration, eventually replacing it.

**Rationale:** A parallel stylesheet approach allows incremental migration. Components can be opted in via a `.fmg-v2` class on the body. This avoids a big-bang rewrite of 2,689 lines and lets both old and new styles coexist.

### ADR-3: Icon Rail as a Separate DOM Structure

**Decision:** Add the icon rail as new HTML rather than modifying `#optionsContainer` in place.

**Rationale:** The existing `#optionsContainer` / `#options` / `#collapsible` structure is deeply coupled to `showOptions()` / `hideOptions()` / `toggleOptions()` in `public/modules/ui/options.js` and all 48+ editor modules. Adding a parallel navigation structure and bridging it to the existing tab content is far safer than restructuring the existing DOM.

### ADR-4: jQuery UI Dialog Wrapper Pattern

**Decision:** Create a thin wrapper function `openPanel(elementId, options)` that internally calls `$().dialog()` but applies new styling classes and behaviors. Migrate dialogs file-by-file.

**Rationale:** With ~260 `.dialog()` calls across 50 files, a cold-turkey jQuery UI removal is infeasible. The wrapper pattern lets us add new styling, positioning, and animation to each dialog incrementally while preserving all existing event handlers and button configurations.

### ADR-5: Font Loading Strategy

**Decision:** Load Inter and DM Serif Display via `@font-face` with `font-display: swap`, bundled as WOFF2 files in `public/fonts/`.

**Rationale:** The app runs entirely client-side. Self-hosting fonts avoids external dependencies and Google Fonts privacy/blocking issues. `font-display: swap` prevents FOIT.

---

## Phase 1: Design Token Foundation

### Objective
Establish the CSS custom property token system and new font stack without changing any visible UI behavior.

### Scope
- Create token definitions for colors, spacing, typography, transitions, radii
- Load new fonts (Inter, DM Serif Display)
- Bridge existing `changeDialogsTheme()` to new tokens

### Files to Create
| File | Purpose | Est. Lines |
|------|---------|------------|
| `public/tokens.css` | Design token definitions | ~150 |
| `public/fonts/Inter-*.woff2` | Inter font files (Regular, Medium, SemiBold) | -- |
| `public/fonts/DMSerifDisplay-*.woff2` | DM Serif Display font files | -- |

### Files to Modify
| File | Change |
|------|--------|
| `src/index.html` | Add `<link>` for `tokens.css`, add `@font-face` declarations |
| `public/modules/ui/options.js` | Update `changeDialogsTheme()` to set new token values alongside legacy ones |

### Token Definitions

```css
:root {
  /* Surface palette (dark mode) */
  --fmg-surface-0: #1A1B1E;
  --fmg-surface-1: #25262B;
  --fmg-surface-2: #2C2E33;
  --fmg-surface-3: #373A40;
  --fmg-surface-4: #45464D;

  /* Accent (warm gold -- evokes parchment, compass brass) */
  --fmg-accent: #C9915E;
  --fmg-accent-hover: #D9A574;
  --fmg-accent-active: #B87F4E;

  /* Semantic accents */
  --fmg-success: #6B8F71;    /* forest green */
  --fmg-warning: #D4A843;    /* amber */
  --fmg-error: #C75D5D;      /* muted red */
  --fmg-info: #5D8EC7;       /* ocean blue */

  /* Text */
  --fmg-text-primary: #E4E5E7;
  --fmg-text-secondary: #9CA0A8;
  --fmg-text-muted: #6B7080;

  /* Borders */
  --fmg-border-subtle: #333438;
  --fmg-border-default: #45464D;

  /* Spacing (4px base) */
  --fmg-space-1: 4px;
  --fmg-space-2: 8px;
  --fmg-space-3: 12px;
  --fmg-space-4: 16px;
  --fmg-space-5: 20px;
  --fmg-space-6: 24px;
  --fmg-space-8: 32px;
  --fmg-space-10: 40px;

  /* Typography */
  --fmg-font-ui: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
  --fmg-font-heading: 'DM Serif Display', Georgia, serif;
  --fmg-font-mono: 'JetBrains Mono', Consolas, monospace;

  --fmg-text-xs: 11px;
  --fmg-text-sm: 12px;
  --fmg-text-base: 14px;
  --fmg-text-md: 16px;
  --fmg-text-lg: 18px;
  --fmg-text-xl: 22px;
  --fmg-text-2xl: 28px;

  /* Radii */
  --fmg-radius-sm: 4px;
  --fmg-radius-md: 8px;
  --fmg-radius-lg: 12px;
  --fmg-radius-full: 9999px;

  /* Transitions */
  --fmg-ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --fmg-ease-in-out: cubic-bezier(0.65, 0, 0.35, 1);
  --fmg-duration-fast: 150ms;
  --fmg-duration-normal: 250ms;
  --fmg-duration-slow: 400ms;

  /* Shadows */
  --fmg-shadow-sm: 0 1px 2px rgba(0,0,0,0.3);
  --fmg-shadow-md: 0 4px 12px rgba(0,0,0,0.4);
  --fmg-shadow-lg: 0 8px 24px rgba(0,0,0,0.5);

  /* Glass morphism */
  --fmg-glass-bg: rgba(26, 27, 30, 0.85);
  --fmg-glass-border: rgba(255, 255, 255, 0.08);
  --fmg-glass-blur: 12px;
}
```

### Testing / Validation
- Run `npm run dev` -- verify **no visual changes** (tokens are defined but not consumed yet)
- Inspect `:root` in DevTools -- confirm all `--fmg-*` variables are present
- Verify fonts load (Network tab shows WOFF2 requests)
- Run `npm run build` -- no compilation errors

### Complexity: **Small (S)**
### Dependencies: None (first phase)
### Risks
- **Low:** Font file size. Mitigation: subset fonts to Latin + Latin Extended (~50KB total).
- **Low:** Token naming conflicts. Mitigation: `--fmg-` prefix isolates from existing `--header` etc.

---

## Phase 2: Typography Overhaul

### Objective
Migrate from 10px body / Consolas to 14px base / Inter, updating all em-based sizing throughout the application.

### Scope
- Change base font-size from 10px to 14px
- Apply Inter to all UI elements, preserve Consolas only for code/data display
- Update all em-based values that depend on the 10px base
- Apply DM Serif Display to dialog titles and section headers

### Files to Modify
| File | Change |
|------|--------|
| `src/index.html` | Change inline `font-size: 10px` to `font-size: 14px` |
| `public/index.css` | Update all `em`-based values (scale factor: 10/14 = 0.714) |
| `public/index.css` | Update font-family from `var(--monospace)` to `var(--fmg-font-ui)` in `#options` |

### Implementation Steps

1. **Audit all em-based values.** Since `em` is relative to parent font-size and the root changes from 10px to 14px, every absolute-intent value needs to be scaled by 0.714x or converted to `px`/`rem`. Key areas:
   - `#optionsTrigger`: `padding: 0.6em 0.45em` (currently 6px/4.5px)
   - `.tabcontent button`: `padding: 0.45em 0.75em`
   - `.tabcontent li`: `padding: 0.35em`, `width: 28%`
   - All `font-size: smaller` / `font-size: 0.9em` / `font-size: 0.8em` declarations

2. **Convert critical dimensions to px or rem** for layout-structural values (panel widths, button sizes).

3. **Update font-family declarations:**
   - `var(--monospace)` in `#options` selectors -> `var(--fmg-font-ui)`
   - Add `var(--fmg-font-heading)` to `.ui-widget-header`, `.separator`, dialog titles

4. **Update the inline style** in `src/index.html`: `font-size: 14px`

### Testing / Validation
- Visual check: open each tab (Layers, Style, Options, Tools, About)
- Open 5+ editor dialogs (States, Cultures, Burgs, Rivers, Routes)
- Verify tooltip text is legible
- Verify layer toggles fit without overflow
- Mobile viewport test (max-width: 600px media query)
- Run `npm run test:e2e` -- snapshot tests will need updating

### Complexity: **Large (L)** -- High surface area, many cascading layout effects
### Dependencies: Phase 1
### Risks
- **High:** em-based cascade -- many elements will need individual attention. Mitigation: create a typography audit grep of all em-based values before starting.
- **Medium:** jQuery UI dialog internal sizing (applies inline styles). Mitigation: test each dialog type.
- **Medium:** 48+ editor modules may have hardcoded inline styles.

---

## Phase 3: Icon Rail + Slide-Out Panel Layout

### Objective
Replace the collapsible `#optionsContainer` with a permanent 40px icon rail on the left edge and a 280px slide-out panel.

### Scope
- New HTML structure for icon rail
- CSS for rail layout, panel slide animation
- JavaScript bridge connecting rail icons to existing tab content
- Preserve existing `showOptions`/`hideOptions`/`toggleOptions` as fallback

### Files to Create
| File | Purpose | Est. Lines |
|------|---------|------------|
| `public/modules/ui/icon-rail.js` | Rail behavior and panel management | ~200 |
| `public/icon-rail.css` | Rail and panel styles | ~250 |

### Files to Modify
| File | Change |
|------|--------|
| `src/index.html` | Add icon rail markup before `#optionsContainer` |
| `public/modules/ui/hotkeys.js` | Update `Tab` key to toggle new rail panel |
| `public/modules/ui/options.js` | Bridge `showOptions`/`hideOptions` to new rail |

### Layout Architecture

```
+------+------------+----------------------------------------+
|      |            |                                        |
| Icon | Slide-Out  |           Map Canvas (SVG)             |
| Rail | Panel      |                                        |
| 40px | 280px      |                                        |
|      |            |                                        |
|      |            |                                 [FABs] |
|      |            |                                        |
+------+------------+----------------------------------------+
| Status Bar (24px)                                          |
+------------------------------------------------------------+
```

### Icon Rail Structure
```html
<nav id="iconRail" class="fmg-icon-rail" aria-label="Main navigation">
  <button data-panel="layers" class="rail-icon active">Layers</button>
  <button data-panel="style" class="rail-icon">Style</button>
  <button data-panel="options" class="rail-icon">Options</button>
  <button data-panel="tools" class="rail-icon">Tools</button>
  <button data-panel="about" class="rail-icon">About</button>
  <div class="rail-spacer"></div>
  <button data-panel="ai-chat" class="rail-icon">AI Chat</button>
</nav>
```

### Implementation Steps

1. **Add icon rail HTML** in `src/index.html` after the `#map` SVG element
2. **Create `public/icon-rail.css`** with fixed positioning, flex column layout, slide transitions
3. **Create `public/modules/ui/icon-rail.js`:**
   - On rail button click: move corresponding tab content div into `.panel-body`
   - Toggle `.open` class on `#slidePanel`
   - Bridge to existing `showOptions()`/`hideOptions()` for state consistency
4. **Update hotkeys:** Map `Tab` to toggle panel, `Escape` to close
5. **Hide `#optionsContainer`** when rail is active; add feature flag `window.useIconRail = true`
6. **Offset SVG map** by 40px on the left: `margin-left: var(--fmg-space-10)`

### Testing / Validation
- Click each rail icon -- correct panel content appears
- Panel slides in/out with smooth animation
- Tab key toggles panel, Escape closes
- All layer toggles work from within the panel
- All style options work, tools launch correct editors
- Map canvas is not obscured when panel is closed
- Feature flag allows fallback to old menu

### Complexity: **Extra Large (XL)** -- Core navigation architecture change
### Dependencies: Phase 1, Phase 2
### Risks
- **High:** Moving DOM elements between containers can break jQuery UI dialog initialization and event listeners. Mitigation: clone-and-bridge approach.
- **Medium:** Z-index stacking with jQuery UI dialogs. Mitigation: rail z-index 100, panel 99; dialogs 101+.
- **Medium:** `graphWidth`/`graphHeight` calculations may need updating. Mitigation: verify `fitMapToScreen()`.

---

## Phase 4: Layer Category Grouping + Component Library

### Objective
Group the 25 layer toggles into 4 collapsible categories and establish reusable component CSS classes.

### Scope
- Restructure `#mapLayers` into grouped `<details>` elements
- Create component classes for buttons, inputs, selects, sliders, chips, cards
- Apply new styling to the layers panel and options panel

### Files to Create
| File | Purpose | Est. Lines |
|------|---------|------------|
| `public/components.css` | Reusable component library | ~400 |

### Files to Modify
| File | Change |
|------|--------|
| `src/index.html` | Restructure `#mapLayers` into grouped `<details>` elements |
| `public/modules/ui/layers.js` | Update preset logic for grouped structure |
| `public/index.css` | Migrate button/input/form styles to component classes |

### Layer Groups

| Group | Layers |
|-------|--------|
| **Geography** | Texture, Heightmap, Biomes, Rivers, Relief, Ice, Temperature, Precipitation |
| **Political** | Cultures, States, Provinces, Zones, Borders, Religions, Routes, Population |
| **Labels & Icons** | Labels, Burg Icons, Emblems, Military, Markers, Compass |
| **Overlay** | Cells, Grid, Coordinates, Rulers, Scale Bar, Vignette |

### Component Classes

```css
/* Button tiers */
.fmg-btn { /* base */ }
.fmg-btn-primary { background: var(--fmg-accent); color: #1A1B1E; }
.fmg-btn-secondary { background: var(--fmg-surface-3); }
.fmg-btn-ghost { background: transparent; }

/* Layer chips */
.layer-chip { /* inline-flex, rounded, subtle border */ }
.layer-chip.active { /* accent tint background, accent border */ }
.layer-chip.active::before { /* 6px accent dot indicator */ }

/* Inputs */
.fmg-input { /* dark bg, border, focus ring */ }
.fmg-select { /* matching select */ }
.fmg-range { /* custom track + thumb */ }

/* Cards & Panels */
.fmg-card { /* surface-2, border, radius-md */ }
.fmg-panel { /* surface-1, border-right, shadow */ }
```

### Testing / Validation
- All 25 layer toggles work (click toggles visibility)
- Layer presets apply correctly (Political, Cultural, etc.)
- Ctrl+click opens style editor for each layer
- Group collapse/expand works, active count badges update
- Keyboard shortcuts for layer toggles still work

### Complexity: **Large (L)**
### Dependencies: Phase 3 (panel layout must exist)
### Risks
- **Medium:** Drag-to-reorder layers may need adjustment for grouped structure.
- **Medium:** CSS selector specificity -- existing styles target `#mapLayers li`.

---

## Phase 5: Map Canvas Integration -- Status Bar, FABs, Glass UI

### Objective
Replace the red-gradient tooltip bar with a slim status bar, add floating action buttons, and apply glass-morphism to all floating UI.

### Scope
- Redesign `#tooltip` as a 24px status bar
- Add floating action buttons (zoom, new map) in bottom-right
- Apply glass-morphism to slide panel and dialogs
- Auto-hiding icon rail on mouse inactivity

### Files to Create
| File | Purpose | Est. Lines |
|------|---------|------------|
| `public/status-bar.css` | Status bar styles | ~80 |

### Files to Modify
| File | Change |
|------|--------|
| `src/index.html` | Add FAB container; restructure `#sticked` |
| `public/index.css` | Update `#tooltip` styles, `#sticked` styles |
| `public/modules/ui/general.js` | Update `tip()`, `showDataTip()`, `clearMainTip()` |
| `public/modules/ui/icon-rail.js` | Add auto-hide logic (3s inactivity timer) |

### Implementation Steps

1. **Redesign tooltip** from red gradient bar to slim dark status bar:
   - `height: 24px`, `background: var(--fmg-surface-0)`, `border-top: 1px solid var(--fmg-glass-border)`
   - Shows: coordinates, zoom level, context info

2. **Replace `#sticked`** with floating action buttons:
   - Zoom in/out/reset + New Map as circular FABs in bottom-right
   - Move Export, Save, Load into Options panel or File section in icon rail

3. **Apply glass-morphism** to `.fmg-slide-panel` and `.ui-dialog`:
   - `backdrop-filter: blur(12px)`, semi-transparent backgrounds
   - `@supports` fallback to solid background

4. **Auto-hide icon rail** after 3 seconds of mouse inactivity (never when panel is open)

### Testing / Validation
- Tooltip text appears in slim status bar with correct semantic colors
- FABs work for zoom and new map
- Glass-morphism renders (check browser support)
- Icon rail auto-hides/reappears on mouse movement

### Complexity: **Medium (M)**
### Dependencies: Phase 3 (icon rail), Phase 1 (tokens)
### Risks
- **Medium:** `backdrop-filter` browser support. Mitigation: `@supports` fallback.
- **Medium:** Moving Export/Save/Load changes muscle memory. Mitigation: keyboard shortcuts unchanged.

---

## Phase 6: jQuery UI Dialog Migration

### Objective
Create a dialog wrapper system that applies new styling to jQuery UI dialogs and provides a migration path to custom dialogs.

### Scope
- Create `openPanel()` wrapper function
- Restyle all `.ui-dialog` and `.ui-widget-header` globally
- Migrate high-frequency dialogs to wrapper
- Begin path toward native `<dialog>` element

### Files to Create
| File | Purpose | Est. Lines |
|------|---------|------------|
| `public/modules/ui/dialog-wrapper.js` | Dialog wrapper | ~150 |
| `public/dialog.css` | New dialog styles | ~200 |

### Migration Tiers

**Tier 1: CSS-only (immediate).** Override `.ui-dialog` and `.ui-widget-header` styles globally. All 260+ dialogs get new colors/fonts with zero JS changes. Handles 100% of dialogs immediately.

**Tier 2: Wrapper adoption (file-by-file).** Replace `.dialog({...})` with `openPanel('#id', {...})`. Priority order:
1. `editors.js` (8 calls -- common patterns)
2. `options.js` (20 calls)
3. States/Provinces/Cultures editors (40+ calls combined)
4. All remaining UI modules

**Tier 3: Native `<dialog>` (future, post-redesign).** Build lightweight custom dialog component. This removes the jQuery UI dependency entirely.

### Dialog Wrapper

```javascript
function openPanel(selector, userOptions = {}) {
  const defaults = {
    dialogClass: 'fmg-dialog',
    show: { effect: 'fade', duration: 150 },
    hide: { effect: 'fade', duration: 100 },
    draggable: true,
    resizable: false,
    ...userOptions
  };
  const $el = $(selector).dialog(defaults);
  $el.parent().find('.ui-dialog-titlebar').addClass('fmg-dialog-header');
  return $el;
}
```

### Testing / Validation
- Open every editor dialog -- renders with new styling
- Dialog dragging, buttons, close (X and Escape) all work
- Range inputs render correctly in dialogs
- Run `npm run test:e2e` -- update snapshots

### Complexity: **Extra Large (XL)** -- 50 files, 260+ call sites
### Dependencies: Phase 1 (tokens), Phase 2 (typography)
### Risks
- **High:** jQuery UI applies inline styles that override CSS. Mitigation: `!important` selectively in `.fmg-dialog`.
- **Medium:** Complex `open`/`close` callbacks. Mitigation: test each dialog individually.

---

## Phase 7: Micro-interactions + Command Palette

### Objective
Add polish animations and implement the Ctrl+K command palette for power-user navigation.

### Scope
- Panel slide animations with cubic-bezier easing
- Layer toggle pulse/fade animations
- Loading shimmer for map generation
- Command palette with fuzzy search

### Files to Create
| File | Purpose | Est. Lines |
|------|---------|------------|
| `public/modules/ui/command-palette.js` | Command palette logic | ~300 |
| `public/command-palette.css` | Command palette styles | ~150 |

### Files to Modify
| File | Change |
|------|--------|
| `src/index.html` | Add command palette modal markup |
| `public/modules/ui/hotkeys.js` | Add Ctrl+K / Cmd+K binding |
| `public/icon-rail.css` | Add hover/active micro-interactions |
| `public/components.css` | Add animation keyframes |

### Command Registry Sources
- All 25 layer toggles (with shortcut keys)
- All 17 tool editor buttons
- All 15 regeneration tools
- All hotkey actions
- File operations (New Map, Save, Load, Export)

### Key Animations

```css
@keyframes layerTogglePulse {
  0%   { box-shadow: 0 0 0 0 var(--fmg-accent); }
  70%  { box-shadow: 0 0 0 6px transparent; }
  100% { box-shadow: 0 0 0 0 transparent; }
}

@keyframes shimmer {
  0%   { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}
```

### Testing / Validation
- Ctrl+K opens palette; type "states" -> shows "Edit States", "Toggle States", "Regenerate States"
- Enter executes, Escape closes, arrow keys navigate
- Layer toggle pulse animation fires on toggle
- Panel slide is smooth 60fps
- All micro-interactions are subtle, non-distracting

### Complexity: **Large (L)**
### Dependencies: Phase 3 (icon rail), Phase 4 (layer chips)
### Risks
- **Low:** Command palette fuzzy search performance (registry <100 commands).
- **Low:** Animation jank. Mitigation: only animate `transform` and `opacity` (GPU-accelerated).
- **Low:** Ctrl+K browser conflict. Mitigation: `event.preventDefault()`.

---

## Rollback Plan

Each phase is independently revertible:

| Phase | Rollback Method |
|-------|----------------|
| 1 (Tokens) | Remove `<link>` for `tokens.css`. Delete file + fonts. No behavioral changes. |
| 2 (Typography) | Revert `font-size: 14px` -> `10px`. Revert em-value changes. **Highest-risk revert** -- maintain git branch boundary. |
| 3 (Icon Rail) | Set `window.useIconRail = false`. Old `#optionsContainer` renders. Remove new markup + JS. |
| 4 (Layer Groups) | Revert `#mapLayers` HTML to flat `<ul>`. Preset system works with either structure. |
| 5 (Canvas Integration) | Revert `#tooltip` CSS. Restore `#sticked` HTML. Remove FAB container. |
| 6 (Dialog Migration) | Remove CSS overrides on `.ui-widget-header`. Revert wrapper calls to direct `.dialog()`. File-by-file. |
| 7 (Micro-interactions) | Remove command-palette.js/css, hotkey binding, animation keyframes. Pure additive. |

**Global rollback:** Reverting to the pre-redesign git commit restores the original UI completely.

---

## jQuery UI Full Removal Timeline (Post-Redesign)

| Stage | Scope | Effort |
|-------|-------|--------|
| Phase 6 | jQuery UI remains loaded, styling overridden by new CSS | Included |
| Post-Phase 7 | Begin replacing `.dialog()` with native `<dialog>` one file at a time | 8-12 weeks |
| Final | Remove `libs/jquery-ui.css` and jQuery UI JS dependency | 1 week |

---

## Definition of Done

### Visual Criteria
- [ ] All UI surfaces use dark palette (`#1A1B1E` to `#45464D`)
- [ ] Gold accent (`#C9915E`) for primary actions, active states, focus indicators
- [ ] Inter font for all UI text at 14px base
- [ ] DM Serif Display for panel titles and dialog headers
- [ ] No visible remnants of mauve (`#997787`) palette
- [ ] Glass-morphism effect on all floating UI panels

### Structural Criteria
- [ ] 40px icon rail permanently visible on left edge
- [ ] Clicking rail icon opens 280px slide-out panel with correct content
- [ ] Layer toggles organized into 4 collapsible groups with active counts
- [ ] 24px status bar at bottom replacing red tooltip bar
- [ ] FABs for zoom and new map in bottom-right corner
- [ ] Command palette opens with Ctrl+K / Cmd+K

### Behavioral Criteria
- [ ] All 25 layer toggles work correctly
- [ ] All 17 editor dialogs open and function
- [ ] All 15 regeneration tools work
- [ ] All hotkey shortcuts unchanged
- [ ] Map generation pipeline produces correct output
- [ ] SVG map canvas renders identically
- [ ] File save/load/export works correctly

### Quality Criteria
- [ ] All E2E tests pass (with updated snapshots)
- [ ] All unit tests pass
- [ ] `npm run build` succeeds with no errors
- [ ] No console errors in browser
- [ ] All animations run at 60fps
- [ ] Works on Chrome, Firefox, Safari, Edge (latest 2 versions)
- [ ] Responsive: functional on 1024px+ width screens

---

## Critical Files Reference

| File | Role | Lines |
|------|------|-------|
| `public/index.css` | Central stylesheet -- all current UI rules | 2,689 |
| `src/index.html` | Main HTML -- options panel, 25 layers, 28 dialogs | 8,595 |
| `public/modules/ui/options.js` | `changeDialogsTheme()`, `showOptions()`/`hideOptions()` | -- |
| `public/modules/ui/general.js` | Tooltip system (`tip()`, `showDataTip()`), `fitMapToScreen()` | -- |
| `public/modules/ui/layers.js` | Layer preset management, toggle state tracking | -- |
| `public/modules/ui/hotkeys.js` | All keyboard shortcut bindings | -- |
