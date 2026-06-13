/**
 * @module ai-chat-commands.test
 * @description Tests for AI chat command registry and execution.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMinimalGrid,
  createMinimalPack,
  resetGlobalMocks,
  setupGlobalMocks,
} from "../test-utils";
import {
  executeCommand,
  getAllCommands,
  getCommand,
  getToolDefinitions,
} from "./ai-chat-commands";

describe("ai-chat-commands", () => {
  beforeEach(() => {
    setupGlobalMocks();
    globalThis.pack = createMinimalPack();
    globalThis.grid = createMinimalGrid();
    globalThis.customization = 0;
    globalThis.graphWidth = 1000;
    globalThis.graphHeight = 800;

    // Mock global functions needed by commands
    globalThis.zoomTo = vi.fn();
    globalThis.regenerateMap = vi.fn().mockResolvedValue(undefined);
    globalThis.drawStates = vi.fn();
    globalThis.drawBorders = vi.fn();
    globalThis.drawBurgIcons = vi.fn();
    globalThis.drawBurgLabels = vi.fn();
    globalThis.drawRoutes = vi.fn();
    globalThis.changeCultureSet = vi.fn();
    globalThis.applyOption = vi.fn();
    globalThis.BurgsAndStates = {
      drawStateLabels: vi.fn(),
    };

    // Mock Burgs and States global objects (partial mocks)
    globalThis.Burgs = {
      add: vi.fn().mockReturnValue(2),
      remove: vi.fn(),
      generate: vi.fn(),
      specify: vi.fn(),
    } as any;
    globalThis.States = {
      generate: vi.fn(),
    } as any;
    globalThis.Routes = {
      generate: vi.fn(),
    } as any;

    // Mock findCell function
    globalThis.window = {
      findCell: vi.fn().mockReturnValue(4), // Return land cell by default
    } as any;
    globalThis.findCell = globalThis.window.findCell;

    // Real brute-force findAll / findGridCell over the active pack so that
    // snap-to-land and grid placement work in command tests (findCell stays a
    // per-test-overridable stub).
    const bruteAll = (x: number, y: number, r: number) => {
      const pts = (globalThis.pack?.cells?.p ?? []) as number[][];
      const out: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        if ((pts[i][0] - x) ** 2 + (pts[i][1] - y) ** 2 <= r * r) out.push(i);
      }
      return out;
    };
    const bruteNearest = (x: number, y: number) => {
      const pts = (globalThis.grid?.points ??
        globalThis.pack?.cells?.p ??
        []) as number[][];
      let best = -1;
      let bestD = Number.POSITIVE_INFINITY;
      for (let i = 0; i < pts.length; i++) {
        const d = (pts[i][0] - x) ** 2 + (pts[i][1] - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      return best;
    };
    globalThis.findAll = bruteAll as any;
    globalThis.findGridCell = bruteNearest as any;
    (globalThis.window as any).findAll = bruteAll;
    (globalThis.window as any).findGridCell = bruteNearest;

    // Mock DOM elements
    const mockElements: Record<string, any> = {
      templateInput: { value: "" },
      statesNumber: { value: "" },
      culturesInput: { value: "" },
      culturesSet: { value: "" },
      religionsNumber: { value: "" },
      precInput: { value: "" },
      optionsSeed: { value: "" },
      statesHalo: { style: { display: "none" } },
    };

    globalThis.document = {
      querySelector: vi.fn().mockReturnValue(null),
      getElementById: vi
        .fn()
        .mockImplementation((id) => mockElements[id] || null),
    } as any;

    // Mock options
    globalThis.options = {};

    // Mock biomes data for spatial tests
    globalThis.biomesData = {
      i: [0, 1, 2],
      name: ["Marine", "Grassland", "Forest"],
      color: ["#000", "#0f0", "#050"],
    } as any;
  });

  afterEach(() => {
    resetGlobalMocks();
    vi.clearAllMocks();
  });

  // ============================================================================
  // SYSTEM TESTS
  // ============================================================================

  describe("getCommand", () => {
    it("should return command definition by name", () => {
      const command = getCommand("listStates");
      expect(command).toBeDefined();
      expect(command!.name).toBe("listStates");
    });

    it("should return undefined for unknown command", () => {
      const command = getCommand("nonExistentCommand");
      expect(command).toBeUndefined();
    });
  });

  describe("getAllCommands", () => {
    it("should return all registered commands", () => {
      const commands = getAllCommands();
      expect(Array.isArray(commands)).toBe(true);
      expect(commands.length).toBeGreaterThan(0);
    });

    it("should include expected command names", () => {
      const commands = getAllCommands();
      const names = commands.map((c) => c.name);
      expect(names).toContain("listStates");
      expect(names).toContain("listBurgs");
      expect(names).toContain("addBurg");
      expect(names).toContain("removeBurg");
      expect(names).toContain("renameBurg");
      expect(names).toContain("renameState");
      expect(names).toContain("newMap");
      expect(names).toContain("toggleLayer");
      expect(names).toContain("zoomToBurg");
      expect(names).toContain("zoomToState");
      expect(names).toContain("findBurg");
      expect(names).toContain("findState");
      expect(names).toContain("executeAction");
      expect(names).toContain("listAvailableActions");
      expect(names).toContain("getEntityList");
      expect(names).toContain("getMapStats");
      expect(names).toContain("describeState");
      expect(names).toContain("describeBurg");
      expect(names).toContain("describeCell");
      expect(names).toContain("configureAndGenerate");
      expect(names).toContain("describeMapGeography");
      expect(names).toContain("whatIsAt");
      expect(names).toContain("findRegion");
      expect(names).toContain("setStateColor");
      expect(names).toContain("setStateForm");
      expect(names).toContain("renameCulture");
      expect(names).toContain("renameReligion");
      expect(names).toContain("regenerateStates");
      expect(names).toContain("regenerateBurgs");
    });

    it("should return commands with required properties", () => {
      const commands = getAllCommands();
      for (const cmd of commands) {
        expect(cmd).toHaveProperty("name");
        expect(cmd).toHaveProperty("description");
        expect(cmd).toHaveProperty("parameters");
        expect(cmd).toHaveProperty("execute");
        expect(typeof cmd.execute).toBe("function");
      }
    });
  });

  describe("getToolDefinitions", () => {
    it("should return array of tool definitions", () => {
      const tools = getToolDefinitions();
      expect(Array.isArray(tools)).toBe(true);
      expect(tools.length).toBeGreaterThan(0);
    });

    it("should have correct structure for each tool", () => {
      const tools = getToolDefinitions();
      for (const tool of tools) {
        expect(tool.type).toBe("function");
        expect(tool.function).toBeDefined();
        expect(tool.function.name).toBeTruthy();
        expect(tool.function.description).toBeTruthy();
        expect(tool.function.parameters).toBeDefined();
        expect(tool.function.parameters.type).toBe("object");
        expect(tool.function.parameters.properties).toBeDefined();
        expect(Array.isArray(tool.function.parameters.required)).toBe(true);
      }
    });

    it("should mark non-optional parameters as required", () => {
      const tools = getToolDefinitions();
      // setStateColor: both params required (no "optional" in description).
      const setColor = tools.find((t) => t.function.name === "setStateColor");
      expect(setColor!.function.parameters.required).toContain("stateId");
      expect(setColor!.function.parameters.required).toContain("color");

      // renameBurg: newName required, burgId flagged optional via description.
      const renameBurg = tools.find((t) => t.function.name === "renameBurg");
      expect(renameBurg!.function.parameters.required).toContain("newName");
      expect(renameBurg!.function.parameters.required).not.toContain("burgId");
    });
  });

  describe("executeCommand", () => {
    it("should reject unknown commands", async () => {
      const result = await executeCommand("nonExistent", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("Unknown command");
    });

    it("should reject commands in customization mode", async () => {
      globalThis.customization = 1;
      const result = await executeCommand("listStates", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("customization mode");
    });

    it("should catch and wrap execution errors", async () => {
      // Make regenerateMap throw
      globalThis.regenerateMap = vi
        .fn()
        .mockRejectedValue(new Error("Generation failed"));
      const result = await executeCommand("newMap", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("Command failed");
      expect(result.message).toContain("Generation failed");
    });

    it("should handle non-Error exceptions", async () => {
      globalThis.regenerateMap = vi.fn().mockRejectedValue("string error");
      const result = await executeCommand("newMap", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("Unknown error");
    });
  });

  // ============================================================================
  // GENERATION & SPATIAL COMMANDS
  // ============================================================================

  describe("configureAndGenerate", () => {
    it("should apply parameters and trigger regeneration", async () => {
      const result = await executeCommand("configureAndGenerate", {
        template: "volcano",
        statesNumber: 10,
        culturesSet: "highFantasy",
        temperatureEquator: 30,
        seed: "new-seed",
      });

      expect(result.success).toBe(true);
      expect(applyOption).toHaveBeenCalledWith(expect.anything(), "volcano");
      expect(changeCultureSet).toHaveBeenCalled();
      expect(options.temperatureEquator).toBe(30);
      expect(regenerateMap).toHaveBeenCalled();
    });

    it("should clamp statesNumber to max 30", async () => {
      await executeCommand("configureAndGenerate", {
        statesNumber: 100,
      });
      const statesInput = document.getElementById(
        "statesNumber",
      ) as HTMLInputElement;
      expect(statesInput.value).toBe("30");
    });

    it("should clamp statesNumber to min 2", async () => {
      await executeCommand("configureAndGenerate", {
        statesNumber: 1,
      });
      const statesInput = document.getElementById(
        "statesNumber",
      ) as HTMLInputElement;
      expect(statesInput.value).toBe("2");
    });

    it("should clamp temperatureNorthPole to min -40", async () => {
      await executeCommand("configureAndGenerate", {
        temperatureNorthPole: -100,
      });
      expect(options.temperatureNorthPole).toBe(-40);
    });

    it("should clamp temperatureNorthPole to max 10", async () => {
      await executeCommand("configureAndGenerate", {
        temperatureNorthPole: 50,
      });
      expect(options.temperatureNorthPole).toBe(10);
    });

    it("should set temperatureSouthPole with clamping", async () => {
      await executeCommand("configureAndGenerate", {
        temperatureSouthPole: -50,
      });
      expect(options.temperatureSouthPole).toBe(-40);
    });

    it("should set temperatureEquator with clamping", async () => {
      await executeCommand("configureAndGenerate", {
        temperatureEquator: 50,
      });
      expect(options.temperatureEquator).toBe(35);
    });

    it("should set culturesInput with clamping", async () => {
      await executeCommand("configureAndGenerate", {
        culturesInput: 50,
      });
      const input = document.getElementById(
        "culturesInput",
      ) as HTMLInputElement;
      expect(input.value).toBe("30");
    });

    it("should clamp culturesInput to min 5", async () => {
      await executeCommand("configureAndGenerate", {
        culturesInput: 1,
      });
      const input = document.getElementById(
        "culturesInput",
      ) as HTMLInputElement;
      expect(input.value).toBe("5");
    });

    it("should set religionsNumber with clamping", async () => {
      await executeCommand("configureAndGenerate", {
        religionsNumber: 20,
      });
      const input = document.getElementById(
        "religionsNumber",
      ) as HTMLInputElement;
      expect(input.value).toBe("10");
    });

    it("should clamp religionsNumber to min 2", async () => {
      await executeCommand("configureAndGenerate", {
        religionsNumber: 1,
      });
      const input = document.getElementById(
        "religionsNumber",
      ) as HTMLInputElement;
      expect(input.value).toBe("2");
    });

    it("should set precipitation with clamping", async () => {
      await executeCommand("configureAndGenerate", {
        precipitation: 600,
      });
      const input = document.getElementById("precInput") as HTMLInputElement;
      expect(input.value).toBe("500");
    });

    it("should clamp precipitation to min 5", async () => {
      await executeCommand("configureAndGenerate", {
        precipitation: 1,
      });
      const input = document.getElementById("precInput") as HTMLInputElement;
      expect(input.value).toBe("5");
    });

    it("should pass seed to regenerateMap", async () => {
      await executeCommand("configureAndGenerate", {
        seed: "test-seed-123",
      });
      expect(regenerateMap).toHaveBeenCalledWith({ seed: "test-seed-123" });
    });

    it("should return stats and spatial data on success", async () => {
      const result = await executeCommand("configureAndGenerate", {});
      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty("stats");
      expect(result.data).toHaveProperty("spatial");
      expect(result.data).toHaveProperty("config");
    });
  });

  describe("describeMapGeography", () => {
    it("should return spatial summary", async () => {
      const result = await executeCommand("describeMapGeography", {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Map Geography Summary");
      expect(result.message).toContain("Quadrants");
      expect(result.data).toHaveProperty("quadrants");
    });

    it("should include biome data", async () => {
      const result = await executeCommand("describeMapGeography", {});
      expect(result.message).toContain("Biomes");
      expect(result.data).toHaveProperty("biomes");
    });

    it("should include land/water ratio", async () => {
      const result = await executeCommand("describeMapGeography", {});
      expect(result.message).toContain("Land/Water");
      expect(result.data).toHaveProperty("landWaterRatio");
    });

    it("should include major features", async () => {
      const result = await executeCommand("describeMapGeography", {});
      expect(result.message).toContain("Major Features");
      expect(result.data).toHaveProperty("majorFeatures");
    });
  });

  describe("whatIsAt", () => {
    it("should describe valid coordinates", async () => {
      const result = await executeCommand("whatIsAt", { x: 50, y: 50 });
      expect(result.success).toBe(true);
      expect(result.message).not.toBe("");
    });

    it("should require x coordinate", async () => {
      const result = await executeCommand("whatIsAt", { y: 50 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should require y coordinate", async () => {
      const result = await executeCommand("whatIsAt", { x: 50 });
      expect(result.success).toBe(false);
    });

    it("should require both coordinates", async () => {
      const result = await executeCommand("whatIsAt", {});
      expect(result.success).toBe(false);
    });
  });

  describe("describeCell", () => {
    it("should work as alias for whatIsAt", async () => {
      const result = await executeCommand("describeCell", { x: 50, y: 50 });
      expect(result.success).toBe(true);
      expect(result.message).not.toBe("");
    });

    it("should fail without coordinates", async () => {
      const result = await executeCommand("describeCell", {});
      expect(result.success).toBe(false);
    });
  });

  describe("findRegion", () => {
    it("should find region matching description", async () => {
      pack.cells.p = [
        [100, 100],
        [500, 500],
      ] as any;
      pack.cells.h = new Uint8Array([20, 20]);
      pack.cells.i = [0, 1];

      const result = await executeCommand("findRegion", {
        description: "north",
      });
      expect(result.success).toBe(true);
      expect(result.data).toHaveProperty("x");
      expect(result.data).toHaveProperty("y");
    });

    it("should return error if not found", async () => {
      const result = await executeCommand("findRegion", {
        description: "impossible place",
      });
      expect(result.success).toBe(false);
    });

    it("should require description parameter", async () => {
      const result = await executeCommand("findRegion", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should fail with empty description", async () => {
      const result = await executeCommand("findRegion", { description: "" });
      expect(result.success).toBe(false);
    });
  });

  // ============================================================================
  // MODIFICATION COMMANDS
  // ============================================================================

  describe("setStateColor", () => {
    it("should set state color and redraw", async () => {
      const result = await executeCommand("setStateColor", {
        stateId: 1,
        color: "#ff0000",
      });
      expect(result.success).toBe(true);
      expect(pack.states[1].color).toBe("#ff0000");
      expect(drawStates).toHaveBeenCalled();
      expect(drawBorders).toHaveBeenCalled();
      expect(BurgsAndStates.drawStateLabels).toHaveBeenCalled();
    });

    it("should reject locked state", async () => {
      pack.states[1].lock = true;
      const result = await executeCommand("setStateColor", {
        stateId: 1,
        color: "#ff0000",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("locked");
    });

    it("should reject invalid stateId", async () => {
      const result = await executeCommand("setStateColor", {
        stateId: 99,
        color: "#ff0000",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("not found");
    });

    it("should reject stateId 0 (Neutrals)", async () => {
      const result = await executeCommand("setStateColor", {
        stateId: 0,
        color: "#ff0000",
      });
      expect(result.success).toBe(false);
    });

    it("should require both stateId and color", async () => {
      const result = await executeCommand("setStateColor", { stateId: 1 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should update statesHalo display", async () => {
      const result = await executeCommand("setStateColor", {
        stateId: 1,
        color: "#ff0000",
      });
      expect(result.success).toBe(true);
      const halo = document.getElementById("statesHalo") as any;
      expect(halo.style.display).toBe("block");
    });

    it("should reject removed state", async () => {
      pack.states[1].removed = true;
      const result = await executeCommand("setStateColor", {
        stateId: 1,
        color: "#ff0000",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("not found");
    });
  });

  describe("setStateForm", () => {
    it("should set state form", async () => {
      const result = await executeCommand("setStateForm", {
        stateId: 1,
        formName: "Empire",
      });
      expect(result.success).toBe(true);
      expect(pack.states[1].form).toBe("Empire");
      expect(pack.states[1].formName).toBe("Empire");
    });

    it("should update state labels", async () => {
      await executeCommand("setStateForm", {
        stateId: 1,
        formName: "Republic",
      });
      expect(BurgsAndStates.drawStateLabels).toHaveBeenCalled();
    });

    it("should reject locked state", async () => {
      pack.states[1].lock = true;
      const result = await executeCommand("setStateForm", {
        stateId: 1,
        formName: "Empire",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("locked");
    });

    it("should reject invalid stateId", async () => {
      const result = await executeCommand("setStateForm", {
        stateId: 99,
        formName: "Empire",
      });
      expect(result.success).toBe(false);
    });

    it("should require both stateId and formName", async () => {
      const result = await executeCommand("setStateForm", { stateId: 1 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should include old form in success message", async () => {
      const result = await executeCommand("setStateForm", {
        stateId: 1,
        formName: "Empire",
      });
      expect(result.message).toContain("Monarchy");
      expect(result.message).toContain("Empire");
    });
  });

  describe("renameCulture", () => {
    it("should rename culture", async () => {
      const result = await executeCommand("renameCulture", {
        cultureId: 1,
        newName: "NewCulture",
      });
      expect(result.success).toBe(true);
      expect(pack.cultures[1].name).toBe("NewCulture");
    });

    it("should reject locked culture", async () => {
      pack.cultures[1].lock = true;
      const result = await executeCommand("renameCulture", {
        cultureId: 1,
        newName: "NewCulture",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("locked");
    });

    it("should reject invalid cultureId", async () => {
      const result = await executeCommand("renameCulture", {
        cultureId: 99,
        newName: "NewCulture",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("not found");
    });

    it("should reject cultureId 0 (Wildlands)", async () => {
      const result = await executeCommand("renameCulture", {
        cultureId: 0,
        newName: "NewCulture",
      });
      expect(result.success).toBe(false);
    });

    it("should require both cultureId and newName", async () => {
      const result = await executeCommand("renameCulture", { cultureId: 1 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should reject empty newName", async () => {
      const result = await executeCommand("renameCulture", {
        cultureId: 1,
        newName: "",
      });
      expect(result.success).toBe(false);
    });

    it("should include old name in success message", async () => {
      const result = await executeCommand("renameCulture", {
        cultureId: 1,
        newName: "NewCulture",
      });
      expect(result.message).toContain("Testian");
      expect(result.message).toContain("NewCulture");
    });

    it("should reject removed culture", async () => {
      pack.cultures[1].removed = true;
      const result = await executeCommand("renameCulture", {
        cultureId: 1,
        newName: "NewCulture",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("renameReligion", () => {
    it("should rename religion", async () => {
      const result = await executeCommand("renameReligion", {
        religionId: 1,
        newName: "NewFaith",
      });
      expect(result.success).toBe(true);
      expect(pack.religions[1].name).toBe("NewFaith");
    });

    it("should reject locked religion", async () => {
      pack.religions[1].lock = true;
      const result = await executeCommand("renameReligion", {
        religionId: 1,
        newName: "NewFaith",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("locked");
    });

    it("should reject invalid religionId", async () => {
      const result = await executeCommand("renameReligion", {
        religionId: 99,
        newName: "NewFaith",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("not found");
    });

    it("should reject religionId 0 (placeholder)", async () => {
      const result = await executeCommand("renameReligion", {
        religionId: 0,
        newName: "NewFaith",
      });
      expect(result.success).toBe(false);
    });

    it("should require both religionId and newName", async () => {
      const result = await executeCommand("renameReligion", { religionId: 1 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should reject empty newName", async () => {
      const result = await executeCommand("renameReligion", {
        religionId: 1,
        newName: "",
      });
      expect(result.success).toBe(false);
    });

    it("should include old name in success message", async () => {
      const result = await executeCommand("renameReligion", {
        religionId: 1,
        newName: "NewFaith",
      });
      expect(result.message).toContain("Test Faith");
      expect(result.message).toContain("NewFaith");
    });

    it("should reject removed religion", async () => {
      pack.religions[1].removed = true;
      const result = await executeCommand("renameReligion", {
        religionId: 1,
        newName: "NewFaith",
      });
      expect(result.success).toBe(false);
    });
  });

  // ============================================================================
  // QUERY COMMANDS
  // ============================================================================

  describe("getEntityList", () => {
    describe("states", () => {
      it("should list states", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "states",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("States");
        expect(result.message).toContain("Test Kingdom");
      });

      it("should show state details", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "states",
        });
        expect(result.message).toContain("form=Monarchy");
        expect(result.message).toContain("capital=Test City");
        expect(result.message).toContain("culture=Testian");
        expect(result.message).toContain("color=#4287f5");
      });

      it("should show locked indicator", async () => {
        pack.states[1].lock = true;
        const result = await executeCommand("getEntityList", {
          entityType: "states",
        });
        expect(result.message).toContain("[LOCKED]");
      });

      it("should show empty message when no states", async () => {
        pack.states = [{ i: 0, name: "Neutrals" } as any];
        const result = await executeCommand("getEntityList", {
          entityType: "states",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No states found");
      });
    });

    describe("burgs", () => {
      it("should list burgs", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "burgs",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("Burgs");
        expect(result.message).toContain("Test City");
      });

      it("should show burg details", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "burgs",
        });
        expect(result.message).toContain("state=Test Kingdom");
        expect(result.message).toContain("CAPITAL");
      });

      it("should show PORT flag for port burgs", async () => {
        pack.burgs[1].port = 1;
        const result = await executeCommand("getEntityList", {
          entityType: "burgs",
        });
        expect(result.message).toContain("PORT");
      });

      it("should show locked indicator", async () => {
        pack.burgs[1].lock = true;
        const result = await executeCommand("getEntityList", {
          entityType: "burgs",
        });
        expect(result.message).toContain("[LOCKED]");
      });

      it("should show empty message when no burgs", async () => {
        pack.burgs = [{ i: 0 } as any];
        const result = await executeCommand("getEntityList", {
          entityType: "burgs",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No burgs found");
      });
    });

    describe("cultures", () => {
      it("should list cultures", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "cultures",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("Cultures");
        expect(result.message).toContain("Testian");
      });

      it("should show culture details", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "cultures",
        });
        expect(result.message).toContain("type=Generic");
        expect(result.message).toContain("color=#e6194b");
      });

      it("should show empty message when no cultures", async () => {
        pack.cultures = [{ i: 0, name: "Wildlands" } as any];
        const result = await executeCommand("getEntityList", {
          entityType: "cultures",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No cultures found");
      });
    });

    describe("religions", () => {
      it("should list religions", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "religions",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("Religions");
        expect(result.message).toContain("Test Faith");
      });

      it("should show religion details", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "religions",
        });
        expect(result.message).toContain("type=Organized");
        expect(result.message).toContain("color=#ffcc00");
      });

      it("should show empty message when no religions", async () => {
        pack.religions = [{ i: 0 } as any];
        const result = await executeCommand("getEntityList", {
          entityType: "religions",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No religions found");
      });
    });

    describe("provinces", () => {
      it("should list provinces", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "provinces",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("Provinces");
        expect(result.message).toContain("Test Province");
      });

      it("should show province details", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "provinces",
        });
        expect(result.message).toContain("state=Test Kingdom");
      });

      it("should show empty message when no provinces", async () => {
        pack.provinces = [{ i: 0 } as any];
        const result = await executeCommand("getEntityList", {
          entityType: "provinces",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No provinces found");
      });

      it("should handle undefined provinces", async () => {
        pack.provinces = undefined as any;
        const result = await executeCommand("getEntityList", {
          entityType: "provinces",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No provinces found");
      });
    });

    describe("rivers", () => {
      it("should list rivers", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "rivers",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("Rivers");
        expect(result.message).toContain("Test River");
      });

      it("should show river details", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "rivers",
        });
        expect(result.message).toContain("type=River");
        expect(result.message).toContain("length=50");
      });

      it("should show empty message when no rivers", async () => {
        pack.rivers = [{ i: 0 } as any];
        const result = await executeCommand("getEntityList", {
          entityType: "rivers",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No rivers found");
      });

      it("should handle undefined rivers", async () => {
        pack.rivers = undefined as any;
        const result = await executeCommand("getEntityList", {
          entityType: "rivers",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No rivers found");
      });
    });

    describe("markers", () => {
      it("should list markers", async () => {
        pack.markers = [
          { type: "hill", icon: "mountain", x: 100, y: 200 },
        ] as any;
        const result = await executeCommand("getEntityList", {
          entityType: "markers",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("Markers");
        expect(result.message).toContain("type=hill");
      });

      it("should show empty message when no markers", async () => {
        pack.markers = [];
        const result = await executeCommand("getEntityList", {
          entityType: "markers",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No markers found");
      });

      it("should show locked indicator on markers", async () => {
        pack.markers = [
          { type: "hill", icon: "m", x: 100, y: 200, lock: true },
        ] as any;
        const result = await executeCommand("getEntityList", {
          entityType: "markers",
        });
        expect(result.message).toContain("[LOCKED]");
      });
    });

    describe("routes", () => {
      it("should list routes", async () => {
        pack.routes = [
          { i: 0 } as any,
          {
            i: 1,
            group: "roads",
            points: [
              [0, 0],
              [1, 1],
              [2, 2],
            ],
          } as any,
        ];
        const result = await executeCommand("getEntityList", {
          entityType: "routes",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("Routes");
        expect(result.message).toContain("group=roads");
        expect(result.message).toContain("points=3");
      });

      it("should show empty message when no routes", async () => {
        pack.routes = [];
        const result = await executeCommand("getEntityList", {
          entityType: "routes",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No routes found");
      });

      it("should handle undefined routes", async () => {
        pack.routes = undefined as any;
        const result = await executeCommand("getEntityList", {
          entityType: "routes",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No routes found");
      });
    });

    describe("zones", () => {
      it("should list zones", async () => {
        pack.zones = [
          { i: 0 } as any,
          {
            i: 1,
            name: "Danger Zone",
            type: "restricted",
            color: "#ff0000",
          } as any,
        ];
        const result = await executeCommand("getEntityList", {
          entityType: "zones",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("Zones");
        expect(result.message).toContain("Danger Zone");
        expect(result.message).toContain("type=restricted");
      });

      it("should show empty message when no zones", async () => {
        pack.zones = [];
        const result = await executeCommand("getEntityList", {
          entityType: "zones",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No zones found");
      });

      it("should handle undefined zones", async () => {
        pack.zones = undefined as any;
        const result = await executeCommand("getEntityList", {
          entityType: "zones",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No zones found");
      });
    });

    describe("biomes", () => {
      it("should list biomes from biomesData", async () => {
        (globalThis.window as any).biomesData = globalThis.biomesData;
        const result = await executeCommand("getEntityList", {
          entityType: "biomes",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("Biomes");
        expect(result.message).toContain("Marine");
        expect(result.message).toContain("Grassland");
        expect(result.message).toContain("Forest");
      });

      it("should handle missing biomesData", async () => {
        (globalThis.window as any).biomesData = undefined;
        const result = await executeCommand("getEntityList", {
          entityType: "biomes",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No biomes found");
      });
    });

    describe("military", () => {
      it("should list military units", async () => {
        pack.states[1].military = [
          { i: 1, name: "1st Army", type: "infantry", n: 500 },
        ];
        const result = await executeCommand("getEntityList", {
          entityType: "military",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("Military units");
        expect(result.message).toContain("1st Army");
        expect(result.message).toContain("state=Test Kingdom");
      });

      it("should show empty message when no military", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "military",
        });
        expect(result.success).toBe(true);
        expect(result.message).toContain("No military units found");
      });
    });

    describe("invalid type", () => {
      it("should reject invalid entity type", async () => {
        const result = await executeCommand("getEntityList", {
          entityType: "invalid",
        });
        expect(result.success).toBe(false);
        expect(result.message).toContain("Invalid entity type");
      });

      it("should reject missing entity type", async () => {
        const result = await executeCommand("getEntityList", {});
        expect(result.success).toBe(false);
      });
    });

    describe("limit parameter", () => {
      it("should respect limit parameter", async () => {
        // Add multiple burgs
        for (let i = 2; i <= 5; i++) {
          pack.burgs.push({
            i,
            cell: 3,
            x: 10,
            y: 10,
            state: 1,
            culture: 1,
            name: `Burg ${i}`,
            capital: 0,
            port: 0,
            population: 1,
            type: "Generic",
          } as any);
        }
        const result = await executeCommand("getEntityList", {
          entityType: "burgs",
          limit: 2,
        });
        expect(result.success).toBe(true);
        // Should have "and X more" indicator
        expect(result.message).toContain("more");
      });

      it("should cap limit at 100", async () => {
        // This should not crash with limit > 100
        const result = await executeCommand("getEntityList", {
          entityType: "states",
          limit: 200,
        });
        expect(result.success).toBe(true);
      });
    });
  });

  describe("listStates", () => {
    it("should return state summary", async () => {
      const result = await executeCommand("listStates", {});
      expect(result.success).toBe(true);
      expect(result.message).toBeTruthy();
    });
  });

  describe("listBurgs", () => {
    it("should return burg list", async () => {
      const result = await executeCommand("listBurgs", {});
      expect(result.success).toBe(true);
      expect(result.message).toBeTruthy();
    });

    it("should filter by stateId", async () => {
      const result = await executeCommand("listBurgs", { stateId: 1 });
      expect(result.success).toBe(true);
    });

    it("should accept limit parameter", async () => {
      const result = await executeCommand("listBurgs", { limit: 5 });
      expect(result.success).toBe(true);
    });

    it("should cap limit at 50", async () => {
      const result = await executeCommand("listBurgs", { limit: 100 });
      expect(result.success).toBe(true);
    });
  });

  describe("describeState", () => {
    it("should return state details", async () => {
      const result = await executeCommand("describeState", { stateId: 1 });
      expect(result.success).toBe(true);
      expect(result.message).toBeTruthy();
    });

    it("should require stateId", async () => {
      const result = await executeCommand("describeState", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });
  });

  describe("describeBurg", () => {
    it("should return burg details", async () => {
      const result = await executeCommand("describeBurg", { burgId: 1 });
      expect(result.success).toBe(true);
      expect(result.message).toBeTruthy();
    });

    it("should require burgId", async () => {
      const result = await executeCommand("describeBurg", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });
  });

  describe("getMapStats", () => {
    it("should return map statistics", async () => {
      const result = await executeCommand("getMapStats", {});
      expect(result.success).toBe(true);
      expect(result.message).toBeTruthy();
    });
  });

  // ============================================================================
  // BURG COMMANDS
  // ============================================================================

  describe("addBurg", () => {
    it("should add burg on land cell", async () => {
      // findCell returns 4 (land cell), but cell 4 already has a burg
      // Make findCell return cell 3 (land, no burg)
      (globalThis.window as any).findCell.mockReturnValue(3);
      globalThis.findCell = globalThis.window.findCell;

      // Mock the burg that gets added
      pack.burgs.push({
        i: 2,
        cell: 3,
        x: 16,
        y: 50,
        state: 1,
        culture: 1,
        name: "New City",
        capital: 0,
        port: 0,
        population: 1,
        type: "Generic",
      } as any);

      const result = await executeCommand("addBurg", { x: 16, y: 50 });
      expect(result.success).toBe(true);
      expect(result.message).toContain("Added burg");
      expect(Burgs.add).toHaveBeenCalledWith([16, 50]);
      expect(result.data).toHaveProperty("burgId", 2);
    });

    it("should add burg with custom name", async () => {
      (globalThis.window as any).findCell.mockReturnValue(3);
      globalThis.findCell = globalThis.window.findCell;

      pack.burgs.push({
        i: 2,
        cell: 3,
        x: 16,
        y: 50,
        state: 1,
        culture: 1,
        name: "Auto Name",
        capital: 0,
        port: 0,
        population: 1,
        type: "Generic",
      } as any);

      const result = await executeCommand("addBurg", {
        x: 16,
        y: 50,
        name: "Custom City",
      });
      expect(result.success).toBe(true);
      expect(pack.burgs[2].name).toBe("Custom City");
    });

    it("should snap to nearest land when the target is water", async () => {
      // Cell 0 is water (h=0); addBurg now snaps to the nearest valid land
      // cell instead of hard-failing.
      (globalThis.window as any).findCell.mockReturnValue(0);
      globalThis.findCell = globalThis.window.findCell;
      pack.burgs.push({ i: 2, cell: 3, name: "Snapped" } as any);

      const result = await executeCommand("addBurg", { x: 16, y: 16 });
      expect(result.success).toBe(true);
      expect(result.message).toContain("snapped");
      expect(Burgs.add).toHaveBeenCalled();
    });

    it("should fail when outside map bounds (negative x)", async () => {
      const result = await executeCommand("addBurg", { x: -10, y: 50 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("outside map bounds");
    });

    it("should fail when outside map bounds (x too large)", async () => {
      const result = await executeCommand("addBurg", { x: 1500, y: 50 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("outside map bounds");
    });

    it("should fail when outside map bounds (negative y)", async () => {
      const result = await executeCommand("addBurg", { x: 50, y: -10 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("outside map bounds");
    });

    it("should fail when outside map bounds (y too large)", async () => {
      const result = await executeCommand("addBurg", { x: 50, y: 900 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("outside map bounds");
    });

    it("should require coordinates or a placement reference", async () => {
      const result = await executeCommand("addBurg", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("placement reference");
    });

    it("should require both coordinates when one is missing", async () => {
      const result = await executeCommand("addBurg", { x: 50 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("placement reference");
    });

    it("should snap away when the target cell is already occupied", async () => {
      // Default findCell returns 4, which already has burg 1 — snap to a free cell.
      pack.burgs.push({ i: 2, cell: 3, name: "Snapped" } as any);
      const result = await executeCommand("addBurg", { x: 50, y: 50 });
      expect(result.success).toBe(true);
      expect(Burgs.add).toHaveBeenCalled();
      // It must not have placed on the occupied cell 4's exact center.
    });
  });

  describe("removeBurg", () => {
    it("should remove a valid non-capital burg", async () => {
      // Add a non-capital burg
      pack.burgs.push({
        i: 2,
        cell: 3,
        x: 16,
        y: 50,
        state: 1,
        culture: 1,
        name: "Small Town",
        capital: 0,
        port: 0,
        population: 1,
        type: "Generic",
      } as any);

      const result = await executeCommand("removeBurg", { burgId: 2 });
      expect(result.success).toBe(true);
      expect(result.message).toContain("Removed burg");
      expect(result.message).toContain("Small Town");
      expect(Burgs.remove).toHaveBeenCalledWith(2);
    });

    it("should fail when removing capital burg", async () => {
      const result = await executeCommand("removeBurg", { burgId: 1 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("capital");
    });

    it("should fail when burg is locked", async () => {
      pack.burgs.push({
        i: 2,
        cell: 3,
        x: 16,
        y: 50,
        state: 1,
        culture: 1,
        name: "Locked Town",
        capital: 0,
        port: 0,
        population: 1,
        type: "Generic",
        lock: true,
      } as any);

      const result = await executeCommand("removeBurg", { burgId: 2 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("locked");
    });

    it("should fail with invalid burgId", async () => {
      const result = await executeCommand("removeBurg", { burgId: 99 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("not found");
    });

    it("should fail with burgId 0 (placeholder)", async () => {
      const result = await executeCommand("removeBurg", { burgId: 0 });
      expect(result.success).toBe(false);
    });

    it("should require burgId", async () => {
      const result = await executeCommand("removeBurg", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should fail for removed burg", async () => {
      pack.burgs.push({
        i: 2,
        cell: 3,
        x: 16,
        y: 50,
        state: 1,
        culture: 1,
        name: "Gone Town",
        capital: 0,
        port: 0,
        population: 1,
        type: "Generic",
        removed: true,
      } as any);

      const result = await executeCommand("removeBurg", { burgId: 2 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("not found");
    });
  });

  describe("renameBurg", () => {
    it("should rename burg", async () => {
      const result = await executeCommand("renameBurg", {
        burgId: 1,
        newName: "New City Name",
      });
      expect(result.success).toBe(true);
      expect(pack.burgs[1].name).toBe("New City Name");
      expect(result.message).toContain("Test City");
      expect(result.message).toContain("New City Name");
    });

    it("should reject locked burg", async () => {
      pack.burgs[1].lock = true;
      const result = await executeCommand("renameBurg", {
        burgId: 1,
        newName: "New Name",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("locked");
    });

    it("should reject invalid burgId", async () => {
      const result = await executeCommand("renameBurg", {
        burgId: 99,
        newName: "New Name",
      });
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/not found|No burg/);
    });

    it("should require both burgId and newName", async () => {
      const result = await executeCommand("renameBurg", { burgId: 1 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should reject empty newName", async () => {
      const result = await executeCommand("renameBurg", {
        burgId: 1,
        newName: "",
      });
      expect(result.success).toBe(false);
    });

    it("should reject removed burg", async () => {
      pack.burgs[1].removed = true;
      const result = await executeCommand("renameBurg", {
        burgId: 1,
        newName: "New Name",
      });
      expect(result.success).toBe(false);
    });

    it("should reject burgId 0", async () => {
      const result = await executeCommand("renameBurg", {
        burgId: 0,
        newName: "New Name",
      });
      expect(result.success).toBe(false);
    });
  });

  // ============================================================================
  // STATE COMMANDS
  // ============================================================================

  describe("renameState", () => {
    it("should rename state", async () => {
      const result = await executeCommand("renameState", {
        stateId: 1,
        newName: "New Empire",
      });
      expect(result.success).toBe(true);
      expect(pack.states[1].name).toBe("New Empire");
      expect(result.message).toContain("Test Kingdom");
      expect(result.message).toContain("New Empire");
    });

    it("should reject locked state", async () => {
      pack.states[1].lock = true;
      const result = await executeCommand("renameState", {
        stateId: 1,
        newName: "New Name",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("locked");
    });

    it("should reject invalid stateId", async () => {
      const result = await executeCommand("renameState", {
        stateId: 99,
        newName: "New Name",
      });
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/not found|No state/);
    });

    it("should require both stateId and newName", async () => {
      const result = await executeCommand("renameState", { stateId: 1 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should reject empty newName", async () => {
      const result = await executeCommand("renameState", {
        stateId: 1,
        newName: "",
      });
      expect(result.success).toBe(false);
    });

    it("should reject stateId 0 (Neutrals)", async () => {
      const result = await executeCommand("renameState", {
        stateId: 0,
        newName: "New Name",
      });
      expect(result.success).toBe(false);
    });

    it("should reject removed state", async () => {
      pack.states[1].removed = true;
      const result = await executeCommand("renameState", {
        stateId: 1,
        newName: "New Name",
      });
      expect(result.success).toBe(false);
    });
  });

  // ============================================================================
  // MAP GENERATION COMMANDS
  // ============================================================================

  describe("newMap", () => {
    it("should call regenerateMap", async () => {
      const result = await executeCommand("newMap", {});
      expect(result.success).toBe(true);
      expect(regenerateMap).toHaveBeenCalled();
      expect(result.message).toContain("new random map");
    });
  });

  describe("regenerateStates", () => {
    it("should call States.generate and draw functions", async () => {
      const result = await executeCommand("regenerateStates", {});
      expect(result.success).toBe(true);
      expect(States.generate).toHaveBeenCalled();
      expect(drawStates).toHaveBeenCalled();
      expect(drawBorders).toHaveBeenCalled();
      expect(BurgsAndStates.drawStateLabels).toHaveBeenCalled();
    });

    it("should report state count in message", async () => {
      const result = await executeCommand("regenerateStates", {});
      expect(result.message).toContain("Regenerated states");
    });
  });

  describe("regenerateBurgs", () => {
    it("should call Burgs.generate, Burgs.specify, Routes.generate and draw functions", async () => {
      const result = await executeCommand("regenerateBurgs", {});
      expect(result.success).toBe(true);
      expect(Burgs.generate).toHaveBeenCalled();
      expect(Burgs.specify).toHaveBeenCalled();
      expect(Routes.generate).toHaveBeenCalled();
      expect(drawBurgIcons).toHaveBeenCalled();
      expect(drawBurgLabels).toHaveBeenCalled();
      expect(drawRoutes).toHaveBeenCalled();
    });

    it("should report burg count in message", async () => {
      const result = await executeCommand("regenerateBurgs", {});
      expect(result.message).toContain("Regenerated burgs");
    });
  });

  // ============================================================================
  // UI COMMANDS
  // ============================================================================

  describe("toggleLayer", () => {
    it("should toggle layer with window function", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).toggleRivers = mockToggle;

      const result = await executeCommand("toggleLayer", {
        layerName: "rivers",
      });
      expect(result.success).toBe(true);
      expect(result.message).toContain("Toggled rivers layer");
      expect(mockToggle).toHaveBeenCalledWith({ ctrlKey: false });
    });

    it("should toggle borders layer", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).toggleBorders = mockToggle;
      const result = await executeCommand("toggleLayer", {
        layerName: "borders",
      });
      expect(result.success).toBe(true);
      expect(mockToggle).toHaveBeenCalled();
    });

    it("should toggle labels layer", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).toggleLabels = mockToggle;
      const result = await executeCommand("toggleLayer", {
        layerName: "labels",
      });
      expect(result.success).toBe(true);
    });

    it("should toggle routes layer", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).toggleRoutes = mockToggle;
      const result = await executeCommand("toggleLayer", {
        layerName: "routes",
      });
      expect(result.success).toBe(true);
    });

    it("should toggle terrain layer (maps to toggleRelief)", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).toggleRelief = mockToggle;
      const result = await executeCommand("toggleLayer", {
        layerName: "terrain",
      });
      expect(result.success).toBe(true);
      expect(mockToggle).toHaveBeenCalled();
    });

    it("should toggle biomes layer", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).toggleBiomes = mockToggle;
      const result = await executeCommand("toggleLayer", {
        layerName: "biomes",
      });
      expect(result.success).toBe(true);
    });

    it("should toggle heightmap layer (maps to toggleHeight)", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).toggleHeight = mockToggle;
      const result = await executeCommand("toggleLayer", {
        layerName: "heightmap",
      });
      expect(result.success).toBe(true);
    });

    it("should toggle temperature layer", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).toggleTemp = mockToggle;
      const result = await executeCommand("toggleLayer", {
        layerName: "temperature",
      });
      expect(result.success).toBe(true);
    });

    it("should toggle population layer", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).togglePopulation = mockToggle;
      const result = await executeCommand("toggleLayer", {
        layerName: "population",
      });
      expect(result.success).toBe(true);
    });

    it("should toggle ice layer", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).toggleIce = mockToggle;
      const result = await executeCommand("toggleLayer", { layerName: "ice" });
      expect(result.success).toBe(true);
    });

    it("should toggle texture layer", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).toggleTexture = mockToggle;
      const result = await executeCommand("toggleLayer", {
        layerName: "texture",
      });
      expect(result.success).toBe(true);
    });

    it("should toggle emblems layer", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).toggleEmblems = mockToggle;
      const result = await executeCommand("toggleLayer", {
        layerName: "emblems",
      });
      expect(result.success).toBe(true);
    });

    it("should toggle markers layer", async () => {
      const mockToggle = vi.fn();
      (globalThis.window as any).toggleMarkers = mockToggle;
      const result = await executeCommand("toggleLayer", {
        layerName: "markers",
      });
      expect(result.success).toBe(true);
    });

    it("should fall back to clicking element if no window function", async () => {
      const mockElement = { click: vi.fn() };
      (globalThis.document as any).getElementById.mockImplementation(
        (id: string) => {
          if (id === "toggleRivers") return mockElement;
          return null;
        },
      );

      const result = await executeCommand("toggleLayer", {
        layerName: "rivers",
      });
      expect(result.success).toBe(true);
      expect(mockElement.click).toHaveBeenCalled();
    });

    it("should fail when neither function nor element exists", async () => {
      const result = await executeCommand("toggleLayer", {
        layerName: "rivers",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("Could not toggle");
    });

    it("should fail with unknown layer name", async () => {
      const result = await executeCommand("toggleLayer", {
        layerName: "nonexistent",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("Unknown layer");
    });

    it("should require layerName", async () => {
      const result = await executeCommand("toggleLayer", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });
  });

  describe("zoomToBurg", () => {
    it("should zoom to valid burg", async () => {
      const result = await executeCommand("zoomToBurg", { burgId: 1 });
      expect(result.success).toBe(true);
      expect(zoomTo).toHaveBeenCalledWith(50, 50, 8, 1000);
      expect(result.message).toContain("Test City");
    });

    it("should use custom scale", async () => {
      const result = await executeCommand("zoomToBurg", {
        burgId: 1,
        scale: 12,
      });
      expect(result.success).toBe(true);
      expect(zoomTo).toHaveBeenCalledWith(50, 50, 12, 1000);
    });

    it("should clamp scale to max 20", async () => {
      await executeCommand("zoomToBurg", { burgId: 1, scale: 50 });
      expect(zoomTo).toHaveBeenCalledWith(50, 50, 20, 1000);
    });

    it("should clamp scale to min 1", async () => {
      await executeCommand("zoomToBurg", { burgId: 1, scale: -5 });
      expect(zoomTo).toHaveBeenCalledWith(50, 50, 1, 1000);
    });

    it("should fail with invalid burgId", async () => {
      const result = await executeCommand("zoomToBurg", { burgId: 99 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("not found");
    });

    it("should fail with burgId 0", async () => {
      const result = await executeCommand("zoomToBurg", { burgId: 0 });
      expect(result.success).toBe(false);
    });

    it("should fail for removed burg", async () => {
      pack.burgs[1].removed = true;
      const result = await executeCommand("zoomToBurg", { burgId: 1 });
      expect(result.success).toBe(false);
    });

    it("should require burgId", async () => {
      const result = await executeCommand("zoomToBurg", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });
  });

  describe("zoomToState", () => {
    it("should zoom to state via capital", async () => {
      const result = await executeCommand("zoomToState", { stateId: 1 });
      expect(result.success).toBe(true);
      expect(zoomTo).toHaveBeenCalledWith(50, 50, 4, 1000);
      expect(result.message).toContain("Test Kingdom");
    });

    it("should zoom to state center when no capital", async () => {
      // Remove capital reference
      pack.states[1].capital = 0;
      // Cells 3-7 belong to state 1
      const result = await executeCommand("zoomToState", { stateId: 1 });
      expect(result.success).toBe(true);
      expect(zoomTo).toHaveBeenCalled();
    });

    it("should fail with invalid stateId", async () => {
      const result = await executeCommand("zoomToState", { stateId: 99 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("not found");
    });

    it("should fail with stateId 0 (Neutrals)", async () => {
      const result = await executeCommand("zoomToState", { stateId: 0 });
      expect(result.success).toBe(false);
    });

    it("should fail for removed state", async () => {
      pack.states[1].removed = true;
      const result = await executeCommand("zoomToState", { stateId: 1 });
      expect(result.success).toBe(false);
    });

    it("should require stateId", async () => {
      const result = await executeCommand("zoomToState", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });
  });

  // ============================================================================
  // FIND COMMANDS
  // ============================================================================

  describe("findBurg", () => {
    it("should find burg by exact name", async () => {
      const result = await executeCommand("findBurg", { name: "Test City" });
      expect(result.success).toBe(true);
      expect(result.message).toContain("Test City");
      expect(result.data!.burgIds).toContain(1);
    });

    it("should find burg by partial name (case-insensitive)", async () => {
      const result = await executeCommand("findBurg", { name: "test" });
      expect(result.success).toBe(true);
      expect(result.message).toContain("Test City");
    });

    it("should return no match message", async () => {
      const result = await executeCommand("findBurg", { name: "Nonexistent" });
      expect(result.success).toBe(false);
      expect(result.message).toContain("No burgs found");
    });

    it("should require name parameter", async () => {
      const result = await executeCommand("findBurg", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should skip removed burgs", async () => {
      pack.burgs[1].removed = true;
      const result = await executeCommand("findBurg", { name: "Test City" });
      expect(result.success).toBe(false);
    });

    it("should show state info in results", async () => {
      const result = await executeCommand("findBurg", { name: "Test" });
      expect(result.message).toContain("Test Kingdom");
    });

    it("should limit results to 10 and show remainder count", async () => {
      // Add 12 burgs matching "town"
      for (let i = 2; i <= 13; i++) {
        pack.burgs.push({
          i,
          cell: 3,
          x: 10,
          y: 10,
          state: 1,
          culture: 1,
          name: `Town ${i}`,
          capital: 0,
          port: 0,
          population: 1,
          type: "Generic",
        } as any);
      }
      const result = await executeCommand("findBurg", { name: "town" });
      expect(result.success).toBe(true);
      expect(result.message).toContain("more");
    });
  });

  describe("findState", () => {
    it("should find state by exact name", async () => {
      const result = await executeCommand("findState", {
        name: "Test Kingdom",
      });
      expect(result.success).toBe(true);
      expect(result.message).toContain("Test Kingdom");
      expect(result.data!.stateIds).toContain(1);
    });

    it("should find state by partial name (case-insensitive)", async () => {
      const result = await executeCommand("findState", { name: "test" });
      expect(result.success).toBe(true);
      expect(result.message).toContain("Test Kingdom");
    });

    it("should return no match message", async () => {
      const result = await executeCommand("findState", { name: "Nonexistent" });
      expect(result.success).toBe(false);
      expect(result.message).toContain("No states found");
    });

    it("should require name parameter", async () => {
      const result = await executeCommand("findState", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should skip removed states", async () => {
      pack.states[1].removed = true;
      const result = await executeCommand("findState", { name: "Test" });
      expect(result.success).toBe(false);
    });

    it("should show burg count in results", async () => {
      const result = await executeCommand("findState", { name: "Test" });
      expect(result.message).toContain("burgs");
    });
  });

  // ============================================================================
  // ADVANCED COMMANDS
  // ============================================================================

  describe("executeAction", () => {
    it("should fail with unknown action", async () => {
      const result = await executeCommand("executeAction", {
        action: "nonexistent.action",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("Unknown action");
    });

    it("should fail with missing action", async () => {
      const result = await executeCommand("executeAction", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should execute cultures.regenerateNames when available", async () => {
      const mockRegenNames = vi.fn();
      (globalThis.window as any).Cultures = { regenerateNames: mockRegenNames };
      const result = await executeCommand("executeAction", {
        action: "cultures.regenerateNames",
      });
      expect(result.success).toBe(true);
      expect(mockRegenNames).toHaveBeenCalled();
    });

    it("should fail cultures.regenerateNames when not available", async () => {
      const result = await executeCommand("executeAction", {
        action: "cultures.regenerateNames",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("not available");
    });

    it("should execute provinces.generate when available", async () => {
      const mockGenerate = vi.fn();
      const mockDraw = vi.fn();
      (globalThis.window as any).Provinces = { generate: mockGenerate };
      (globalThis.window as any).drawProvinces = mockDraw;
      const result = await executeCommand("executeAction", {
        action: "provinces.generate",
      });
      expect(result.success).toBe(true);
      expect(mockGenerate).toHaveBeenCalled();
      expect(mockDraw).toHaveBeenCalled();
    });

    it("should fail provinces.generate when not available", async () => {
      const result = await executeCommand("executeAction", {
        action: "provinces.generate",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("not available");
    });

    it("should execute religions.generate when available", async () => {
      const mockGenerate = vi.fn();
      const mockDraw = vi.fn();
      (globalThis.window as any).Religions = { generate: mockGenerate };
      (globalThis.window as any).drawReligions = mockDraw;
      const result = await executeCommand("executeAction", {
        action: "religions.generate",
      });
      expect(result.success).toBe(true);
      expect(mockGenerate).toHaveBeenCalled();
    });

    it("should fail religions.generate when not available", async () => {
      const result = await executeCommand("executeAction", {
        action: "religions.generate",
      });
      expect(result.success).toBe(false);
    });

    it("should execute routes.regenerate when available", async () => {
      (globalThis.window as any).Routes = { generate: vi.fn() };
      const result = await executeCommand("executeAction", {
        action: "routes.regenerate",
      });
      expect(result.success).toBe(true);
    });

    it("should fail routes.regenerate when not available", async () => {
      // Routes is set as globalThis.Routes, not window.Routes
      // The action checks (window as any).Routes
      const result = await executeCommand("executeAction", {
        action: "routes.regenerate",
      });
      expect(result.success).toBe(false);
    });

    it("should execute rivers.generate when available", async () => {
      (globalThis.window as any).Rivers = { generate: vi.fn() };
      (globalThis.window as any).drawRivers = vi.fn();
      const result = await executeCommand("executeAction", {
        action: "rivers.generate",
      });
      expect(result.success).toBe(true);
    });

    it("should fail rivers.generate when not available", async () => {
      const result = await executeCommand("executeAction", {
        action: "rivers.generate",
      });
      expect(result.success).toBe(false);
    });

    it("should execute markers.add when available", async () => {
      (globalThis.window as any).Markers = { add: vi.fn().mockReturnValue(0) };
      (globalThis.window as any).drawMarkers = vi.fn();
      const result = await executeCommand("executeAction", {
        action: "markers.add",
        args: '{"x": 100, "y": 200}',
      });
      expect(result.success).toBe(true);
    });

    it("should fail markers.add without coordinates", async () => {
      (globalThis.window as any).Markers = { add: vi.fn() };
      const result = await executeCommand("executeAction", {
        action: "markers.add",
        args: "{}",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should fail markers.add when not available", async () => {
      const result = await executeCommand("executeAction", {
        action: "markers.add",
        args: '{"x": 100, "y": 200}',
      });
      expect(result.success).toBe(false);
    });

    it("should execute markers.remove when available", async () => {
      pack.markers = [{ type: "hill", icon: "m", x: 100, y: 200 }] as any;
      (globalThis.window as any).Markers = { deleteMarker: vi.fn() };
      (globalThis.window as any).drawMarkers = vi.fn();
      const result = await executeCommand("executeAction", {
        action: "markers.remove",
        args: '{"index": 0}',
      });
      expect(result.success).toBe(true);
    });

    it("should fail markers.remove with invalid index", async () => {
      pack.markers = [];
      const result = await executeCommand("executeAction", {
        action: "markers.remove",
        args: '{"index": 5}',
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("Invalid marker index");
    });

    it("should fail markers.remove without index", async () => {
      const result = await executeCommand("executeAction", {
        action: "markers.remove",
        args: "{}",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should fail markers.remove for locked marker", async () => {
      pack.markers = [
        { type: "hill", icon: "m", x: 100, y: 200, lock: true },
      ] as any;
      const result = await executeCommand("executeAction", {
        action: "markers.remove",
        args: '{"index": 0}',
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("locked");
    });

    it("should fail markers.remove when Markers.deleteMarker not available", async () => {
      pack.markers = [{ type: "hill", icon: "m", x: 100, y: 200 }] as any;
      const result = await executeCommand("executeAction", {
        action: "markers.remove",
        args: '{"index": 0}',
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("not available");
    });

    it("should execute military.generate when available", async () => {
      (globalThis.window as any).Military = { generate: vi.fn() };
      (globalThis.window as any).drawMilitary = vi.fn();
      const result = await executeCommand("executeAction", {
        action: "military.generate",
      });
      expect(result.success).toBe(true);
    });

    it("should fail military.generate when not available", async () => {
      const result = await executeCommand("executeAction", {
        action: "military.generate",
      });
      expect(result.success).toBe(false);
    });

    it("should execute zones.generate when available", async () => {
      (globalThis.window as any).Zones = { generate: vi.fn() };
      (globalThis.window as any).drawZones = vi.fn();
      const result = await executeCommand("executeAction", {
        action: "zones.generate",
      });
      expect(result.success).toBe(true);
    });

    it("should fail zones.generate when not available", async () => {
      const result = await executeCommand("executeAction", {
        action: "zones.generate",
      });
      expect(result.success).toBe(false);
    });

    it("should execute ice.generate when available", async () => {
      (globalThis.window as any).Ice = { generate: vi.fn() };
      (globalThis.window as any).drawIce = vi.fn();
      const result = await executeCommand("executeAction", {
        action: "ice.generate",
      });
      expect(result.success).toBe(true);
    });

    it("should fail ice.generate when not available", async () => {
      const result = await executeCommand("executeAction", {
        action: "ice.generate",
      });
      expect(result.success).toBe(false);
    });

    it("should execute relief.regenerate when available", async () => {
      // The real global is drawReliefIcons (ReliefIcons.draw never existed).
      (globalThis.window as any).drawReliefIcons = vi.fn();
      const result = await executeCommand("executeAction", {
        action: "relief.regenerate",
      });
      expect(result.success).toBe(true);
      expect((globalThis.window as any).drawReliefIcons).toHaveBeenCalled();
    });

    it("should fail relief.regenerate when not available", async () => {
      const result = await executeCommand("executeAction", {
        action: "relief.regenerate",
      });
      expect(result.success).toBe(false);
    });

    it("should execute labels.regenerate when available", async () => {
      (globalThis.window as any).drawLabels = vi.fn();
      const result = await executeCommand("executeAction", {
        action: "labels.regenerate",
      });
      expect(result.success).toBe(true);
    });

    it("should fail labels.regenerate when not available", async () => {
      const result = await executeCommand("executeAction", {
        action: "labels.regenerate",
      });
      expect(result.success).toBe(false);
    });

    it("should parse JSON string args", async () => {
      (globalThis.window as any).Markers = { add: vi.fn().mockReturnValue(0) };
      (globalThis.window as any).drawMarkers = vi.fn();
      const result = await executeCommand("executeAction", {
        action: "markers.add",
        args: '{"x": 100, "y": 200, "type": "hill", "icon": "peak"}',
      });
      expect(result.success).toBe(true);
    });

    it("should accept object args directly", async () => {
      (globalThis.window as any).Markers = { add: vi.fn().mockReturnValue(0) };
      (globalThis.window as any).drawMarkers = vi.fn();
      const result = await executeCommand("executeAction", {
        action: "markers.add",
        args: { x: 100, y: 200 },
      });
      expect(result.success).toBe(true);
    });

    it("should fail with invalid JSON in args", async () => {
      const result = await executeCommand("executeAction", {
        action: "markers.add",
        args: "not valid json{",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("Invalid JSON");
    });

    it("should catch errors thrown by action execution", async () => {
      (globalThis.window as any).Cultures = {
        regenerateNames: vi.fn().mockImplementation(() => {
          throw new Error("Internal error");
        }),
      };
      const result = await executeCommand("executeAction", {
        action: "cultures.regenerateNames",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("Action failed");
    });
  });

  describe("listAvailableActions", () => {
    it("should return list of all actions", async () => {
      const result = await executeCommand("listAvailableActions", {});
      expect(result.success).toBe(true);
      expect(result.message).toContain("Available actions");
      expect(result.message).toContain("cultures.regenerateNames");
      expect(result.message).toContain("provinces.generate");
      expect(result.message).toContain("religions.generate");
      expect(result.message).toContain("routes.regenerate");
      expect(result.message).toContain("rivers.generate");
      expect(result.message).toContain("markers.add");
      expect(result.message).toContain("markers.remove");
      expect(result.message).toContain("military.generate");
      expect(result.message).toContain("zones.generate");
      expect(result.message).toContain("ice.generate");
      expect(result.message).toContain("relief.regenerate");
      expect(result.message).toContain("labels.regenerate");
    });

    it("should mark destructive actions", async () => {
      const result = await executeCommand("listAvailableActions", {});
      expect(result.message).toContain("[DESTRUCTIVE]");
    });

    it("should show action descriptions", async () => {
      const result = await executeCommand("listAvailableActions", {});
      expect(result.message).toContain("Regenerate all burg names");
      expect(result.message).toContain("Regenerate all provinces");
    });
  });

  // ============================================================================
  // CUSTOMIZATION MODE BLOCKING
  // ============================================================================

  describe("customization mode blocking", () => {
    it("should block query commands", async () => {
      globalThis.customization = 1;
      const result = await executeCommand("getMapStats", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("customization mode");
    });

    it("should block modification commands", async () => {
      globalThis.customization = 1;
      const result = await executeCommand("renameBurg", {
        burgId: 1,
        newName: "New",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("customization mode");
    });

    it("should block generation commands", async () => {
      globalThis.customization = 1;
      const result = await executeCommand("newMap", {});
      expect(result.success).toBe(false);
      expect(result.message).toContain("customization mode");
    });

    it("should block UI commands", async () => {
      globalThis.customization = 1;
      const result = await executeCommand("toggleLayer", {
        layerName: "rivers",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("customization mode");
    });

    it("should block advanced commands", async () => {
      globalThis.customization = 1;
      const result = await executeCommand("executeAction", {
        action: "labels.regenerate",
      });
      expect(result.success).toBe(false);
      expect(result.message).toContain("customization mode");
    });
  });

  // ============================================================================
  // SEQUENCING TESTS (multi-command scenarios)
  // ============================================================================

  describe("sequencing tests", () => {
    it("find then modify: findState then renameState", async () => {
      const findResult = await executeCommand("findState", { name: "Test" });
      expect(findResult.success).toBe(true);
      const stateId = findResult.data!.stateIds[0];

      const renameResult = await executeCommand("renameState", {
        stateId,
        newName: "Renamed Kingdom",
      });
      expect(renameResult.success).toBe(true);
      expect(pack.states[stateId].name).toBe("Renamed Kingdom");
    });

    it("find then zoom: findBurg then zoomToBurg", async () => {
      const findResult = await executeCommand("findBurg", { name: "Test" });
      expect(findResult.success).toBe(true);
      const burgId = findResult.data!.burgIds[0];

      const zoomResult = await executeCommand("zoomToBurg", { burgId });
      expect(zoomResult.success).toBe(true);
      expect(zoomTo).toHaveBeenCalledWith(50, 50, 8, 1000);
    });

    it("query then modify: listStates then setStateColor", async () => {
      const listResult = await executeCommand("listStates", {});
      expect(listResult.success).toBe(true);

      const colorResult = await executeCommand("setStateColor", {
        stateId: 1,
        color: "#00ff00",
      });
      expect(colorResult.success).toBe(true);
      expect(pack.states[1].color).toBe("#00ff00");
    });

    it("add then describe: addBurg then describeBurg", async () => {
      // Setup: make findCell return a land cell without a burg
      (globalThis.window as any).findCell.mockReturnValue(3);
      globalThis.findCell = globalThis.window.findCell;

      // Add the burg mock data
      pack.burgs.push({
        i: 2,
        cell: 3,
        x: 16,
        y: 50,
        state: 1,
        culture: 1,
        name: "New Town",
        capital: 0,
        port: 0,
        population: 1,
        type: "Generic",
      } as any);

      const addResult = await executeCommand("addBurg", {
        x: 16,
        y: 50,
        name: "New Town",
      });
      expect(addResult.success).toBe(true);
      const burgId = addResult.data!.burgId;

      const descResult = await executeCommand("describeBurg", { burgId });
      expect(descResult.success).toBe(true);
      expect(descResult.message).toBeTruthy();
    });
  });

  // ============================================================================
  // ADDITIONAL TESTS - executeAction edge cases
  // ============================================================================

  describe("executeAction (edge cases)", () => {
    it("should handle non-string non-object args (number)", async () => {
      // When args is a number, it is neither a string nor an object,
      // so the code skips parsing and args stays as empty object {}
      (globalThis.window as any).Markers = { add: vi.fn().mockReturnValue(0) };
      (globalThis.window as any).drawMarkers = vi.fn();
      const result = await executeCommand("executeAction", {
        action: "markers.add",
        args: 123,
      });
      // markers.add requires x and y, which will be undefined from empty args
      expect(result.success).toBe(false);
      expect(result.message).toContain("required");
    });

    it("should handle empty string args", async () => {
      // Empty string is falsy, so params.args check is false and args stays {}
      (globalThis.window as any).Cultures = { regenerateNames: vi.fn() };
      const result = await executeCommand("executeAction", {
        action: "cultures.regenerateNames",
        args: "",
      });
      // cultures.regenerateNames does not need args, so it should succeed
      expect(result.success).toBe(true);
    });
  });

  // ============================================================================
  // ADDITIONAL TESTS - getToolDefinitions detailed validation
  // ============================================================================

  describe("getToolDefinitions (detailed validation)", () => {
    it("should have unique function names across all tools", () => {
      const tools = getToolDefinitions();
      const names = tools.map((t) => t.function.name);
      const uniqueNames = new Set(names);
      expect(uniqueNames.size).toBe(names.length);
    });

    it("should have descriptions under 300 characters", () => {
      const tools = getToolDefinitions();
      for (const tool of tools) {
        expect(tool.function.description.length).toBeLessThanOrEqual(300);
      }
    });

    it("should include all registered commands", () => {
      const tools = getToolDefinitions();
      const commands = getAllCommands();
      expect(tools.length).toBe(commands.length);
    });

    it("should have valid parameter types", () => {
      const validTypes = ["string", "number", "boolean", "array"];
      const tools = getToolDefinitions();
      for (const tool of tools) {
        const props = tool.function.parameters.properties;
        for (const [, param] of Object.entries(props)) {
          const paramObj = param as { type: string };
          expect(validTypes).toContain(paramObj.type);
        }
      }
    });
  });

  // ============================================================================
  // ADDITIONAL TESTS - customization mode guard (find and describe commands)
  // ============================================================================

  describe("customization mode blocking (additional)", () => {
    it("should block find commands in customization mode", async () => {
      globalThis.customization = 1;
      const result = await executeCommand("findBurg", { name: "Test" });
      expect(result.success).toBe(false);
      expect(result.message).toContain("customization mode");
    });

    it("should block describe commands in customization mode", async () => {
      globalThis.customization = 1;
      const result = await executeCommand("describeBurg", { burgId: 1 });
      expect(result.success).toBe(false);
      expect(result.message).toContain("customization mode");
    });
  });

  // ============================================================================
  // ADDITIONAL TESTS - setStateColor additional
  // ============================================================================

  describe("setStateColor (additional)", () => {
    it("should accept 3-char hex color", async () => {
      const result = await executeCommand("setStateColor", {
        stateId: 1,
        color: "#f00",
      });
      expect(result.success).toBe(true);
      expect(pack.states[1].color).toBe("#f00");
      expect(result.message).toContain("#f00");
    });

    it("should accept named colors", async () => {
      const result = await executeCommand("setStateColor", {
        stateId: 1,
        color: "red",
      });
      expect(result.success).toBe(true);
      expect(pack.states[1].color).toBe("red");
      expect(result.message).toContain("red");
    });
  });
});
