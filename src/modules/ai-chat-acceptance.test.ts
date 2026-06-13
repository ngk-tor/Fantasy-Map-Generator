/**
 * @module ai-chat-acceptance.test
 * @description End-to-end acceptance tests for the four spatial-command queries
 * from AI_CHAT_SPATIAL_PLAN.md, driven through the real ChatController with a
 * scripted `chatWithAI` mock (model emits → command executes → pack asserted).
 *
 *   Q1: "add a city next to the river Ebro"
 *   Q2: "make the largest state's capital bigger"
 *   Q3: "rename the kingdom in the north-west to Aldoria"
 *   Q4: "add a mountain range between [A] and [B]"
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { localStorageMock, sessionStorageMock } = vi.hoisted(() => {
  const make = () => {
    const store: Record<string, string> = {};
    return {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
      removeItem: (k: string) => {
        delete store[k];
      },
      clear: () => {
        for (const k in store) delete store[k];
      },
    };
  };
  const localStorageMock = make();
  const sessionStorageMock = make();
  (globalThis as any).localStorage = localStorageMock;
  (globalThis as any).sessionStorage = sessionStorageMock;
  (globalThis as any).chatWithAI = () => Promise.resolve({ toolCalls: [] });
  return { localStorageMock, sessionStorageMock };
});

import {
  createSpatialPack,
  resetGlobalMocks,
  setupGlobalMocks,
  setupSpatialMocks,
} from "../test-utils";
import { ChatController } from "./ai-chat-controller";
import { resolveSuperlative } from "./ai-chat-resolve";
import type { ParsedCommand, ToolCall } from "./ai-chat-types";

/** Build a scripted chatWithAI that emits a single tool call, then text. */
function scriptToolCall(name: string, args: Record<string, unknown>) {
  let round = 0;
  return vi.fn(async ({ onToolCall }: any) => {
    round++;
    if (round === 1) {
      const call: ToolCall = {
        id: "call_1",
        type: "function",
        function: { name, arguments: JSON.stringify(args) },
      };
      await onToolCall(call);
      return { toolCalls: [call] };
    }
    return { toolCalls: [] };
  });
}

describe("AI chat — acceptance queries", () => {
  let controller: ChatController;

  beforeEach(() => {
    localStorageMock.clear();
    sessionStorageMock.clear();
    setupGlobalMocks();
    globalThis.pack = createSpatialPack();
    globalThis.customization = 0;
    globalThis.graphWidth = 100;
    globalThis.graphHeight = 100;
    globalThis.populationRate = 1000;
    globalThis.urbanization = 1;

    globalThis.grid = {
      cellsDesired: pack.cells.i.length,
      points: pack.cells.p,
      cells: {
        i: pack.cells.i.slice(),
        c: pack.cells.c,
        h: Uint8Array.from(pack.cells.h),
      },
    } as any;
    setupSpatialMocks();

    let hmHeights: Uint8Array = new Uint8Array(0);
    globalThis.HeightmapGenerator = {
      setGraph: (g: any) => {
        hmHeights = Uint8Array.from(g.cells.h);
      },
      addRange: (_c: string, height: string) => {
        const h = Number(height);
        for (let i = 0; i < hmHeights.length; i++) {
          if (hmHeights[i] >= 20)
            hmHeights[i] = Math.min(100, hmHeights[i] + h);
        }
      },
      getHeights: () => hmHeights,
    } as any;

    globalThis.document = {
      querySelector: vi.fn().mockReturnValue(null),
      getElementById: vi.fn().mockReturnValue(null),
    } as any;
    vi.spyOn(console, "error").mockImplementation(() => {});

    globalThis.Burgs = {
      add: vi.fn().mockImplementation(([x, y]: [number, number]) => {
        const id = pack.burgs.length;
        const cell = globalThis.findCell(x, y) as number;
        pack.burgs.push({
          i: id,
          cell,
          x,
          y,
          name: `Burg${id}`,
          state: pack.cells.state[cell] || 0,
          population: 1,
        } as any);
        pack.cells.burg[cell] = id;
        return id;
      }),
      changeGroup: vi.fn().mockImplementation((burg: any) => {
        burg.group = (burg.population ?? 0) > 4 ? "cities" : "towns";
      }),
    } as any;
    globalThis.drawBurgIcon = vi.fn();
    globalThis.drawBurgLabel = vi.fn();
    globalThis.drawStateLabels = vi.fn();
    globalThis.drawReliefIcons = vi.fn();
    globalThis.calculateTemperatures = vi.fn();
    globalThis.rankCells = vi.fn();
    globalThis.Biomes = { define: vi.fn() } as any;
    globalThis.layerIsOn = () => false;
    globalThis.States = {
      getFullName: (s: any) => `${s.formName} of ${s.name}`,
    } as any;

    controller = new ChatController();
  });

  afterEach(() => {
    resetGlobalMocks();
    vi.restoreAllMocks();
  });

  /** Drive the controller and return executed command results. */
  async function run(message: string) {
    const results: any[] = [];
    const confirmations: { command: ParsedCommand; message: string }[] = [];
    await controller.sendMessage(message, {
      onContent: () => {},
      onCommandExecuted: (r) => results.push(r),
      onConfirmationNeeded: (command, message) =>
        confirmations.push({ command, message }),
      onError: () => {},
      onDone: () => {},
    });
    return { results, confirmations };
  }

  it("Q1: adds a city next to the river Ebro", async () => {
    globalThis.chatWithAI = scriptToolCall("addBurg", { nearRiver: "Ebro" });

    const burgsBefore = pack.burgs.length;
    const { results } = await run("add a city next to the river Ebro");

    expect(Burgs.add).toHaveBeenCalledTimes(1);
    expect(pack.burgs.length).toBe(burgsBefore + 1);
    // Placed on land adjacent to Ebro (path cells 10-14 ∪ neighbours).
    const [x, y] = (Burgs.add as any).mock.calls[0][0];
    const cell = globalThis.findCell(x, y) as number;
    expect(pack.cells.h[cell]).toBeGreaterThanOrEqual(20);
    expect(results[0].success).toBe(true);
  });

  it("Q2: makes the largest state's capital bigger", async () => {
    // The model resolves "largest state" from context; here we compute it the
    // same deterministic way the resolver does, then resize that capital.
    const largest = resolveSuperlative("state", "largest", "area");
    expect(largest.kind).toBe("match");
    const capitalId = largest.kind === "match" ? largest.entity.capital : 0;
    const capital = pack.burgs[capitalId];
    const popBefore = capital.population;

    globalThis.chatWithAI = scriptToolCall("resizeBurg", {
      burg: capital.name,
      change: "bigger",
    });
    const { results } = await run("make the largest state's capital bigger");

    expect(capital.population).toBeGreaterThan(popBefore!);
    expect(Burgs.changeGroup).toHaveBeenCalled();
    expect(results[0].success).toBe(true);
  });

  it("Q3: renames the kingdom in the north-west to Aldoria", async () => {
    globalThis.chatWithAI = scriptToolCall("renameState", {
      direction: "north-west",
      newName: "Aldoria",
    });

    const { results } = await run(
      "rename the kingdom in the north-west to Aldoria",
    );

    // Avaria is the NW state.
    expect(pack.states[1].name).toBe("Aldoria");
    expect(pack.states[1].fullName).toBe("Kingdom of Aldoria");
    expect(drawStateLabels).toHaveBeenCalledWith([1]);
    expect(results[0].success).toBe(true);
  });

  it("Q4: adds a mountain range between two states", async () => {
    // addMountainRange requires confirmation; the controller surfaces it, then
    // we execute the confirmed command (as the UI would on user approval).
    globalThis.chatWithAI = scriptToolCall("addMountainRange", {
      betweenA: "Avaria",
      betweenB: "Belmora",
      height: 60,
    });

    const waterBefore = (pack.cells.i as number[]).filter(
      (i) => pack.cells.h[i] < 20,
    );
    const { confirmations } = await run(
      "add a mountain range between Avaria and Belmora",
    );

    expect(confirmations.length).toBe(1);
    const result = await controller.executeConfirmedCommand(
      confirmations[0].command,
    );

    expect(result.success).toBe(true);
    expect((result.data as any).raised).toBeGreaterThan(0);
    // Coastline preserved: every previously-water cell is still water.
    for (const i of waterBefore) {
      expect(pack.cells.h[i]).toBeLessThan(20);
    }
    expect(calculateTemperatures).toHaveBeenCalled();
  });

  it("does not route 'make ... bigger' to map-destroying generation", async () => {
    // Regression for the Q2 intent bug: "make" must not trigger generation.
    globalThis.chatWithAI = vi.fn().mockResolvedValue({ toolCalls: [] });
    await run("make the largest state's capital bigger");

    const callArgs = (globalThis.chatWithAI as any).mock.calls[0][0];
    const toolNames = callArgs.tools.map((t: any) => t.function.name);
    // Modification intent → resize/rename present, generation tools absent.
    expect(toolNames).toContain("resizeBurg");
    expect(toolNames).not.toContain("configureAndGenerate");
    expect(toolNames).not.toContain("newMap");
  });
});
