/**
 * @module test-utils
 * @description Test utilities for Fantasy Map Generator.
 *
 * Provides fixtures, mocks, and helpers for testing generation modules
 * and renderers without requiring a full browser environment.
 *
 * @example
 * import { createMinimalPack, createMinimalGrid, setupGlobalMocks } from "../test-utils";
 *
 * beforeEach(() => {
 *   setupGlobalMocks();
 *   globalThis.pack = createMinimalPack();
 *   globalThis.grid = createMinimalGrid();
 * });
 */

export { createMinimalGrid } from "./fixtures/minimal-grid";
export { createMinimalPack } from "./fixtures/minimal-pack";
export { createSpatialPack } from "./fixtures/spatial-pack";
export { resetGlobalMocks, setupGlobalMocks } from "./mocks/globals";
export { setupSpatialMocks } from "./mocks/spatial";
