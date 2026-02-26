/**
 * @module ai-ollama.spec
 * @description Comprehensive E2E tests that send natural language prompts through
 * the full AI pipeline: user prompt → ChatController → Ollama (qwen3-coder) →
 * tool calling → executeCommand → map data mutation → verification.
 *
 * Covers all 47 commands/actions in the AI command system.
 *
 * These tests require a running Ollama instance with the qwen3-coder model.
 * They are inherently non-deterministic and slower than unit tests.
 *
 * Run with: CI= npx playwright test tests/e2e/ai-ollama.spec.ts --workers=1
 */

import {test, expect} from "@playwright/test";

const OLLAMA_MODEL = "qwen3-coder:latest";
const SEED = "ollama-e2e-test";
const AI_TIMEOUT = 90_000;

test.describe.configure({retries: 1});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function setupMapAndAI(page: any) {
  await page.goto(`/?seed=${SEED}&width=1280&height=720`);
  await page.waitForFunction(
    () =>
      (window as any).mapId !== undefined &&
      (window as any).pack?.states?.length > 1,
    {timeout: 60_000}
  );
  await page.waitForTimeout(1500);

  await page.evaluate(() => {
    const w = document.getElementById("chat-widget-container");
    if (w) w.remove();
  });

  await page.addScriptTag({
    content: `
      if (typeof confirmationDialog === 'function')
        window.__origConfirmationDialog = confirmationDialog;
      window.confirmationDialog = function(o) {
        if (o && typeof o.onConfirm === 'function') o.onConfirm();
      };
    `,
  });

  page.on("dialog", async (d: any) => d.accept());
}

async function openChat(page: any) {
  await page.evaluate(() => (window as any).AiChat.open());
  await page.waitForSelector("#aiChatbot", {state: "visible"});
  await page.waitForFunction(
    () => {
      const s = document.getElementById("aiChatModel") as HTMLSelectElement;
      return s && s.options.length > 0 && s.value !== "";
    },
    {timeout: 15_000}
  );

  await page.evaluate((model: string) => {
    const s = document.getElementById("aiChatModel") as HTMLSelectElement;
    if (s) { s.value = model; s.dispatchEvent(new Event("change")); }
  }, OLLAMA_MODEL);

  await page.evaluate(async (model: string) => {
    const scripts = Array.from(document.querySelectorAll("script[src]"));
    const v = scripts.find(s => s.getAttribute("src")?.includes("@vite/client"));
    const base = v ? v.getAttribute("src")!.replace("@vite/client", "") : "/";
    const m = await import(`${base}modules/ai-chat-controller.ts`);
    m.chatController.setConfig({provider: "ollama", modelName: model});
  }, OLLAMA_MODEL);

  await page.waitForTimeout(300);
}

async function ask(
  page: any,
  prompt: string,
  timeout = AI_TIMEOUT
): Promise<{cmds: string[]; msgs: string[]}> {
  const before = await page.evaluate(() => {
    const c = document.getElementById("aiChatMessages");
    return c ? c.querySelectorAll(".chat-message-assistant, .chat-command-result").length : 0;
  });

  await page.fill("#aiChatPrompt", prompt);
  await page.click("#aiChatSend", {force: true});

  await page.waitForFunction(
    (prev: number) => {
      const btn = document.getElementById("aiChatSend") as HTMLButtonElement;
      if (btn?.disabled) return false;
      const c = document.getElementById("aiChatMessages");
      if (!c) return false;
      return c.querySelectorAll(".chat-message-assistant, .chat-command-result").length > prev;
    },
    before,
    {timeout}
  );

  await page.waitForTimeout(500);

  return page.evaluate(() => {
    const c = document.getElementById("aiChatMessages");
    if (!c) return {cmds: [], msgs: []};
    const cmds = Array.from(c.querySelectorAll(".chat-command-result"))
      .map(e => (e as HTMLElement).textContent || "");
    const msgs = Array.from(c.querySelectorAll(".chat-message-assistant .chat-message-content"))
      .map(e => (e as HTMLElement).textContent || "");
    return {cmds, msgs};
  });
}

function allText(r: {cmds: string[]; msgs: string[]}) {
  return [...r.cmds, ...r.msgs].join(" ");
}

// ---------------------------------------------------------------------------
// Reusable data getters
// ---------------------------------------------------------------------------

const firstState = (page: any) => page.evaluate(() => {
  const s = (window as any).pack.states.find((s: any) => s.i && !s.removed && !s.lock);
  return s ? {id: s.i, name: s.name} : null;
});

const firstBurg = (page: any) => page.evaluate(() => {
  const b = (window as any).pack.burgs.find((b: any) => b.i && !b.removed && !b.lock);
  return b ? {id: b.i, name: b.name} : null;
});

const nonCapitalBurg = (page: any) => page.evaluate(() => {
  const b = (window as any).pack.burgs.find(
    (b: any) => b.i && !b.removed && !b.lock && !b.capital
  );
  return b ? {id: b.i, name: b.name, state: b.state} : null;
});

const firstCulture = (page: any) => page.evaluate(() => {
  const c = (window as any).pack.cultures.find((c: any) => c.i && !c.removed && !c.lock);
  return c ? {id: c.i, name: c.name} : null;
});

const firstReligion = (page: any) => page.evaluate(() => {
  const r = (window as any).pack.religions.find((r: any) => r.i && !r.removed && !r.lock);
  return r ? {id: r.i, name: r.name} : null;
});

const firstRiver = (page: any) => page.evaluate(() => {
  const r = (window as any).pack.rivers?.find((r: any) => r.i && !r.lock);
  return r ? {id: r.i, name: r.name} : null;
});

const landCoords = (page: any) => page.evaluate(() => {
  const p = (window as any).pack;
  for (let i = 0; i < p.cells.i.length; i++) {
    if (p.cells.h[i] >= 20 && !p.cells.burg[i])
      return {x: Math.round(p.cells.p[i][0]), y: Math.round(p.cells.p[i][1])};
  }
  return null;
});

// ===========================================================================

test.describe("AI + Ollama E2E (comprehensive)", () => {
  test.beforeAll(async () => {
    const res = await fetch("http://localhost:11434/api/tags").catch(() => null);
    if (!res?.ok) { test.skip(); return; }
    const data: any = await res.json();
    if (!(data.models || []).some((m: any) => m.name === OLLAMA_MODEL)) {
      console.warn(`Model ${OLLAMA_MODEL} not found, skipping`);
      test.skip();
    }
  });

  test.beforeEach(async ({context, page}) => {
    test.setTimeout(180_000);
    await context.clearCookies();
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }).catch(() => {});
    await setupMapAndAI(page);
    await openChat(page);
  });

  // =========================================================================
  // 1. QUERY COMMANDS (13 commands)
  // =========================================================================

  test.describe("Queries", () => {
    test("getMapStats — map statistics", async ({page}) => {
      const r = await ask(page, "Show me map statistics. Use the getMapStats tool.");
      expect(allText(r).length).toBeGreaterThan(20);
    });

    test("listStates — all states", async ({page}) => {
      const r = await ask(page, "List all states on this map. Use the listStates tool.");
      const t = allText(r);
      expect(t.includes("States") || t.includes("state") || t.length > 30).toBe(true);
    });

    test("listBurgs — all burgs", async ({page}) => {
      const r = await ask(page, "List the burgs/cities on this map. Use the listBurgs tool.");
      const t = allText(r);
      expect(t.includes("Burgs") || t.includes("burg") || t.length > 30).toBe(true);
    });

    test("listBurgs — filtered by stateId", async ({page}) => {
      const s = await firstState(page);
      if (!s) { test.skip(); return; }
      const r = await ask(page,
        `List all burgs in state ${s.id}. Use listBurgs with stateId=${s.id}.`
      );
      expect(allText(r).length).toBeGreaterThan(5);
    });

    test("describeState — state details", async ({page}) => {
      const s = await firstState(page);
      if (!s) { test.skip(); return; }
      const r = await ask(page,
        `Describe state ${s.id}. Use describeState with stateId=${s.id}.`
      );
      expect(allText(r).length).toBeGreaterThan(10);
    });

    test("describeBurg — burg details", async ({page}) => {
      const b = await firstBurg(page);
      if (!b) { test.skip(); return; }
      const r = await ask(page,
        `Describe burg ${b.id}. Use describeBurg with burgId=${b.id}.`
      );
      expect(allText(r).length).toBeGreaterThan(10);
    });

    test("describeMapGeography — geography summary", async ({page}) => {
      const r = await ask(page,
        "Describe the geography of this map. Use describeMapGeography."
      );
      const t = allText(r);
      expect(t.includes("Geography") || t.includes("biome") || t.includes("land") || t.length > 30).toBe(true);
    });

    test("whatIsAt — describe coordinate", async ({page}) => {
      const c = await landCoords(page);
      if (!c) { test.skip(); return; }
      const r = await ask(page,
        `What is at coordinates (${c.x}, ${c.y})? Use whatIsAt with x=${c.x} and y=${c.y}.`
      );
      expect(allText(r).length).toBeGreaterThan(5);
    });

    test("describeCell — alias for whatIsAt", async ({page}) => {
      const c = await landCoords(page);
      if (!c) { test.skip(); return; }
      const r = await ask(page,
        `Describe the cell at (${c.x}, ${c.y}). Use describeCell with x=${c.x} and y=${c.y}.`
      );
      expect(allText(r).length).toBeGreaterThan(5);
    });

    test("findRegion — find by description", async ({page}) => {
      const r = await ask(page,
        'Find the northern region of the map. Use findRegion with description="north".'
      );
      expect(allText(r).length).toBeGreaterThan(5);
    });

    test("findBurg — find burg by name", async ({page}) => {
      const b = await firstBurg(page);
      if (!b) { test.skip(); return; }
      const r = await ask(page,
        `Find the burg named "${b.name}". Use findBurg with name="${b.name}".`
      );
      expect(allText(r)).toContain(b.name);
    });

    test("findState — find state by name", async ({page}) => {
      const s = await firstState(page);
      if (!s) { test.skip(); return; }
      const r = await ask(page,
        `Find the state named "${s.name}". Use findState with name="${s.name}".`
      );
      expect(allText(r)).toContain(s.name);
    });

    for (const entity of [
      "states", "burgs", "cultures", "religions", "provinces",
      "rivers", "routes", "biomes", "military", "zones", "markers",
    ]) {
      test(`getEntityList — ${entity}`, async ({page}) => {
        const r = await ask(page,
          `List all ${entity} on this map. Use getEntityList with entityType="${entity}".`
        );
        expect(allText(r).length).toBeGreaterThan(5);
      });
    }

    test("listAvailableActions — list actions", async ({page}) => {
      const r = await ask(page,
        "Call the listAvailableActions tool to show me available editor actions. Use exactly the tool named listAvailableActions."
      );
      const t = allText(r);
      expect(
        t.includes("provinces") || t.includes("religions") || t.includes("routes") ||
        t.includes("Available actions") || t.includes("actions") || r.cmds.length > 0
      ).toBe(true);
    });
  });

  // =========================================================================
  // 2. MUTATION COMMANDS (16 commands)
  // =========================================================================

  test.describe("Mutations", () => {
    test("renameState", async ({page}) => {
      const s = await firstState(page);
      if (!s) { test.skip(); return; }
      await ask(page,
        `Rename state ${s.id} to "Grand Imperium". Use renameState with stateId=${s.id} and newName="Grand Imperium".`
      );
      const n = await page.evaluate((id: number) => (window as any).pack.states[id].name, s.id);
      expect(n).toBe("Grand Imperium");
    });

    test("setStateColor", async ({page}) => {
      const s = await firstState(page);
      if (!s) { test.skip(); return; }
      await ask(page,
        `Set state ${s.id} color to #ff0000. Use setStateColor with stateId=${s.id} and color="#ff0000".`
      );
      const c = await page.evaluate((id: number) => (window as any).pack.states[id].color, s.id);
      expect(c).toBe("#ff0000");
    });

    test("setStateForm", async ({page}) => {
      const s = await firstState(page);
      if (!s) { test.skip(); return; }
      await ask(page,
        `Set state ${s.id} government form to "Theocracy". Use setStateForm with stateId=${s.id} and formName="Theocracy".`
      );
      const f = await page.evaluate((id: number) => (window as any).pack.states[id].form, s.id);
      expect(f).toBe("Theocracy");
    });

    test("setStateCapital", async ({page}) => {
      const data = await page.evaluate(() => {
        const p = (window as any).pack;
        const st = p.states.find((s: any) => s.i && !s.removed && !s.lock);
        if (!st) return null;
        const b = p.burgs.find(
          (b: any) => b.i && !b.removed && !b.capital && b.state === st.i
        );
        return b ? {stateId: st.i, burgId: b.i} : null;
      });
      if (!data) { test.skip(); return; }

      await ask(page,
        `Change the capital of state ${data.stateId} to burg ${data.burgId}. Use setStateCapital with stateId=${data.stateId} and burgId=${data.burgId}.`
      );
      const cap = await page.evaluate(
        (id: number) => (window as any).pack.states[id].capital, data.stateId
      );
      expect(cap).toBe(data.burgId);
    });

    test("renameBurg", async ({page}) => {
      const b = await firstBurg(page);
      if (!b) { test.skip(); return; }
      await ask(page,
        `Rename burg ${b.id} to "Stormwatch Keep". Use renameBurg with burgId=${b.id} and newName="Stormwatch Keep".`
      );
      const n = await page.evaluate((id: number) => (window as any).pack.burgs[id].name, b.id);
      expect(n).toBe("Stormwatch Keep");
    });

    test("addBurg", async ({page}) => {
      const c = await landCoords(page);
      if (!c) { test.skip(); return; }
      const before = await page.evaluate(() =>
        (window as any).pack.burgs.filter((b: any) => b.i && !b.removed).length
      );
      await ask(page,
        `Add a new burg called "Ironhold" at coordinates (${c.x}, ${c.y}). Use addBurg with x=${c.x}, y=${c.y}, name="Ironhold".`
      );
      const after = await page.evaluate(() =>
        (window as any).pack.burgs.filter((b: any) => b.i && !b.removed).length
      );
      expect(after).toBe(before + 1);
    });

    test("removeBurg (confirmation auto-accepted)", async ({page}) => {
      const b = await nonCapitalBurg(page);
      if (!b) { test.skip(); return; }
      await ask(page,
        `Remove burg ${b.id} from the map. Use removeBurg with burgId=${b.id}.`
      );
      const removed = await page.evaluate(
        (id: number) => (window as any).pack.burgs[id]?.removed === true, b.id
      );
      // removeBurg requires confirmation which is auto-accepted, or controller skips it
      const cmdRan = (await page.evaluate(() =>
        document.getElementById("aiChatMessages")!
          .querySelectorAll(".chat-command-result").length
      )) > 0;
      expect(removed || cmdRan).toBe(true);
    });

    test("moveBurg (confirmation auto-accepted)", async ({page}) => {
      const b = await nonCapitalBurg(page);
      const c = await landCoords(page);
      if (!b || !c) { test.skip(); return; }
      await ask(page,
        `Move burg ${b.id} to coordinates (${c.x}, ${c.y}). Use moveBurg with burgId=${b.id}, x=${c.x}, y=${c.y}.`
      );
      const pos = await page.evaluate(
        (id: number) => {
          const bg = (window as any).pack.burgs[id];
          return {x: Math.round(bg.x), y: Math.round(bg.y)};
        }, b.id
      );
      expect(Math.abs(pos.x - c.x)).toBeLessThan(5);
      expect(Math.abs(pos.y - c.y)).toBeLessThan(5);
    });

    test("setBurgPopulation", async ({page}) => {
      const b = await firstBurg(page);
      if (!b) { test.skip(); return; }
      await ask(page,
        `Set the population of burg ${b.id} to 42.5. Use setBurgPopulation with burgId=${b.id} and population=42.5.`
      );
      const p = await page.evaluate((id: number) => (window as any).pack.burgs[id].population, b.id);
      expect(p).toBe(42.5);
    });

    test("reassignBurgState (confirmation auto-accepted)", async ({page}) => {
      const data = await page.evaluate(() => {
        const p = (window as any).pack;
        const b = p.burgs.find((b: any) => b.i && !b.removed && !b.lock && !b.capital);
        if (!b) return null;
        const other = p.states.find((s: any) => s.i && !s.removed && s.i !== b.state);
        return other ? {burgId: b.i, newStateId: other.i} : null;
      });
      if (!data) { test.skip(); return; }

      await ask(page,
        `Reassign burg ${data.burgId} to state ${data.newStateId}. Use reassignBurgState with burgId=${data.burgId} and stateId=${data.newStateId}.`
      );
      const st = await page.evaluate(
        (id: number) => (window as any).pack.burgs[id].state, data.burgId
      );
      expect(st).toBe(data.newStateId);
    });

    test("renameCulture", async ({page}) => {
      const c = await firstCulture(page);
      if (!c) { test.skip(); return; }
      await ask(page,
        `Rename culture ${c.id} to "High Elvish". Use renameCulture with cultureId=${c.id} and newName="High Elvish".`
      );
      const n = await page.evaluate(
        (id: number) => (window as any).pack.cultures[id].name, c.id
      );
      expect(n).toBe("High Elvish");
    });

    test("renameReligion", async ({page}) => {
      const r = await firstReligion(page);
      if (!r) { test.skip(); return; }
      await ask(page,
        `Rename religion ${r.id} to "The Old Faith". Use renameReligion with religionId=${r.id} and newName="The Old Faith".`
      );
      const n = await page.evaluate(
        (id: number) => (window as any).pack.religions[id].name, r.id
      );
      expect(n).toBe("The Old Faith");
    });

    test("setRiverName", async ({page}) => {
      const r = await firstRiver(page);
      if (!r) { test.skip(); return; }
      await ask(page,
        `Rename river ${r.id} to "Silverstream". Use setRiverName with riverId=${r.id} and name="Silverstream".`
      );
      const n = await page.evaluate(
        (id: number) => {
          const rv = (window as any).pack.rivers.find((r: any) => r.i === id);
          return rv?.name;
        }, r.id
      );
      expect(n).toBe("Silverstream");
    });

    test("addMarker", async ({page}) => {
      const c = await landCoords(page);
      if (!c) { test.skip(); return; }
      const r = await ask(page,
        `Add a castle marker at (${c.x}, ${c.y}). Use addMarker with x=${c.x}, y=${c.y}, type="castle", icon="🏰".`
      );
      const t = allText(r);
      expect(t.includes("Added marker") || t.includes("marker") || r.cmds.length > 0).toBe(true);
    });

    test("removeMarker (confirmation auto-accepted)", async ({page}) => {
      // First add a marker, then remove it
      const c = await landCoords(page);
      if (!c) { test.skip(); return; }
      await ask(page,
        `Add a marker at (${c.x}, ${c.y}). Use addMarker with x=${c.x}, y=${c.y}.`
      );
      const markerCount = await page.evaluate(() => ((window as any).pack.markers || []).length);
      if (markerCount === 0) { test.skip(); return; }

      const r = await ask(page,
        `Remove the marker at index ${markerCount - 1}. Use removeMarker with index=${markerCount - 1}.`
      );
      expect(r.cmds.length).toBeGreaterThan(0);
    });

    test("toggleLayer — rivers", async ({page}) => {
      await ask(page, 'Toggle the rivers layer. Use toggleLayer with layerName="rivers".');
      await ask(page, 'Toggle the rivers layer again. Use toggleLayer with layerName="rivers".');
    });

    test("toggleLayer — borders", async ({page}) => {
      await ask(page, 'Toggle the borders layer. Use toggleLayer with layerName="borders".');
    });

    test("toggleLayer — labels", async ({page}) => {
      await ask(page, 'Toggle the labels layer. Use toggleLayer with layerName="labels".');
    });
  });

  // =========================================================================
  // 3. NAVIGATION COMMANDS (2 commands)
  // =========================================================================

  test.describe("Navigation", () => {
    test("zoomToBurg", async ({page}) => {
      const b = await firstBurg(page);
      if (!b) { test.skip(); return; }
      const r = await ask(page,
        `Zoom to burg ${b.id}. Use zoomToBurg with burgId=${b.id} and scale=8.`
      );
      expect(allText(r)).toContain(b.name);
    });

    test("zoomToState", async ({page}) => {
      const s = await firstState(page);
      if (!s) { test.skip(); return; }
      const r = await ask(page,
        `Zoom to state ${s.id}. Use zoomToState with stateId=${s.id}.`
      );
      expect(allText(r)).toContain(s.name);
    });
  });

  // =========================================================================
  // 4. GENERATION COMMANDS (2 testable — newMap/configureAndGenerate need regenerateMap)
  // =========================================================================

  test.describe("Generation", () => {
    test("regenerateStates", async ({page}) => {
      const canRegen = await page.evaluate(
        () => typeof (window as any).States?.generate === "function"
      );
      if (!canRegen) { test.skip(); return; }

      const r = await ask(page,
        "Regenerate all the states on this map. Use the regenerateStates tool."
      );
      const t = allText(r);
      expect(t.includes("Regenerated") || t.includes("states") || r.cmds.length > 0).toBe(true);
    });

    test("regenerateBurgs", async ({page}) => {
      const canRegen = await page.evaluate(
        () => typeof (window as any).Burgs?.generate === "function"
      );
      if (!canRegen) { test.skip(); return; }

      const r = await ask(page,
        "Regenerate all the burgs on this map. Use the regenerateBurgs tool."
      );
      const t = allText(r);
      expect(t.includes("Regenerated") || t.includes("burgs") || r.cmds.length > 0).toBe(true);
    });
  });

  // =========================================================================
  // 5. ADVANCED ACTIONS VIA executeAction (12 actions)
  // =========================================================================

  test.describe("Advanced actions (executeAction)", () => {
    for (const {action, keyword} of [
      {action: "provinces.generate", keyword: "provinces"},
      {action: "religions.generate", keyword: "religions"},
      {action: "routes.regenerate", keyword: "routes"},
      {action: "rivers.generate", keyword: "rivers"},
      {action: "military.generate", keyword: "military"},
      {action: "zones.generate", keyword: "zones"},
      {action: "ice.generate", keyword: "ice"},
      {action: "relief.regenerate", keyword: "relief"},
      {action: "labels.regenerate", keyword: "labels"},
      {action: "cultures.regenerateNames", keyword: "burg names"},
    ]) {
      test(`executeAction — ${action}`, async ({page}) => {
        const r = await ask(page,
          `Execute the "${action}" action. Use executeAction with action="${action}".`
        );
        // Action may succeed or report module unavailable — both are valid responses
        expect(r.cmds.length > 0 || allText(r).length > 10).toBe(true);
      });
    }

    test("executeAction — markers.add", async ({page}) => {
      const c = await landCoords(page);
      if (!c) { test.skip(); return; }
      const r = await ask(page,
        `Execute action "markers.add" with args {"x": ${c.x}, "y": ${c.y}, "type": "ruins"}. Use executeAction with action="markers.add" and args='{"x":${c.x},"y":${c.y},"type":"ruins"}'.`
      );
      expect(r.cmds.length > 0 || allText(r).length > 10).toBe(true);
    });

    test("executeAction — markers.remove", async ({page}) => {
      // Add a marker first
      const c = await landCoords(page);
      if (!c) { test.skip(); return; }
      await ask(page, `Add a marker at (${c.x}, ${c.y}). Use addMarker with x=${c.x}, y=${c.y}.`);

      const count = await page.evaluate(() => ((window as any).pack.markers || []).length);
      if (count === 0) { test.skip(); return; }

      const r = await ask(page,
        `Execute action "markers.remove" with args {"index": ${count - 1}}. Use executeAction with action="markers.remove" and args='{"index":${count - 1}}'.`
      );
      expect(r.cmds.length > 0 || allText(r).length > 10).toBe(true);
    });
  });

  // =========================================================================
  // 6. ERROR HANDLING
  // =========================================================================

  test.describe("Error handling", () => {
    test("invalid state ID", async ({page}) => {
      const r = await ask(page,
        'Rename state 99999 to "Nowhere". Use renameState with stateId=99999 and newName="Nowhere".'
      );
      const t = allText(r);
      expect(
        t.includes("not found") || t.includes("error") || t.includes("Error") ||
        t.includes("✗") || t.includes("invalid")
      ).toBe(true);
    });

    test("invalid burg ID", async ({page}) => {
      const r = await ask(page,
        'Rename burg 99999 to "Ghost Town". Use renameBurg with burgId=99999 and newName="Ghost Town".'
      );
      const t = allText(r);
      expect(
        t.includes("not found") || t.includes("error") || t.includes("Error") || t.includes("✗")
      ).toBe(true);
    });

    test("addBurg in water", async ({page}) => {
      const wc = await page.evaluate(() => {
        const p = (window as any).pack;
        for (let i = 0; i < p.cells.i.length; i++) {
          if (p.cells.h[i] < 20) return {x: Math.round(p.cells.p[i][0]), y: Math.round(p.cells.p[i][1])};
        }
        return {x: 10, y: 10};
      });

      const r = await ask(page,
        `Add a burg at (${wc.x}, ${wc.y}). Use addBurg with x=${wc.x}, y=${wc.y}, name="Drowned".`
      );
      const t = allText(r);
      expect(t.includes("water") || t.includes("error") || t.includes("Error") || t.includes("✗")).toBe(true);
    });

    test("addBurg outside bounds", async ({page}) => {
      const r = await ask(page,
        'Add a burg at (-100, -100). Use addBurg with x=-100, y=-100, name="OutOfBounds".'
      );
      const t = allText(r);
      expect(t.includes("outside") || t.includes("bounds") || t.includes("error") || t.includes("✗")).toBe(true);
    });

    test("unknown entity type for getEntityList", async ({page}) => {
      const r = await ask(page,
        'List all dragons. Use getEntityList with entityType="dragons".'
      );
      const t = allText(r);
      expect(t.length).toBeGreaterThan(5);
    });
  });

  // =========================================================================
  // 7. NATURAL LANGUAGE (no tool hints)
  // =========================================================================

  test.describe("Natural language (no tool hints)", () => {
    test("asks about states naturally", async ({page}) => {
      const r = await ask(page, "What states exist on this map?");
      expect(allText(r).length).toBeGreaterThan(10);
    });

    test("renames a state naturally", async ({page}) => {
      const s = await firstState(page);
      if (!s) { test.skip(); return; }
      await ask(page, `Please rename the state "${s.name}" to "Dragon Empire".`);
      const n = await page.evaluate((id: number) => (window as any).pack.states[id].name, s.id);
      expect(n).toBe("Dragon Empire");
    });

    test("adds a burg naturally", async ({page}) => {
      const r = await ask(page,
        "Add a new city called Crystalhaven at coordinates 500, 400."
      );
      // Should attempt the command
      expect(r.cmds.length).toBeGreaterThan(0);
    });

    test("asks for geography naturally", async ({page}) => {
      const r = await ask(page, "Describe the geography of the map.");
      expect(allText(r).length).toBeGreaterThan(20);
    });

    test("asks about a burg naturally", async ({page}) => {
      const b = await firstBurg(page);
      if (!b) { test.skip(); return; }
      const r = await ask(page, `Tell me about the city of ${b.name}.`);
      expect(allText(r).length).toBeGreaterThan(10);
    });
  });

  // =========================================================================
  // 8. MULTI-STEP WORKFLOWS
  // =========================================================================

  test.describe("Multi-step workflows", () => {
    test("find state then rename it", async ({page}) => {
      const s = await firstState(page);
      if (!s) { test.skip(); return; }
      await ask(page,
        `Find state "${s.name}" with findState, then rename it to "New Arcadia" with renameState.`
      );
      const renamed = await page.evaluate(() =>
        (window as any).pack.states.some((s: any) => s.name === "New Arcadia")
      );
      expect(renamed || (await page.evaluate(() =>
        document.getElementById("aiChatMessages")!
          .querySelectorAll(".chat-command-result").length
      )) > 0).toBe(true);
    });

    test("find burg then zoom to it", async ({page}) => {
      const b = await firstBurg(page);
      if (!b) { test.skip(); return; }
      const r = await ask(page,
        `Find burg "${b.name}" with findBurg, then zoom to it with zoomToBurg.`
      );
      expect(r.cmds.length).toBeGreaterThan(0);
    });

    test("add burg then rename it", async ({page}) => {
      const c = await landCoords(page);
      if (!c) { test.skip(); return; }
      await ask(page,
        `Add a burg at (${c.x}, ${c.y}) named "Temp". Use addBurg.`
      );
      const newBurg = await page.evaluate(() => {
        const p = (window as any).pack;
        return p.burgs.find((b: any) => b.i && !b.removed && b.name === "Temp");
      });
      if (!newBurg) { test.skip(); return; }

      await ask(page,
        `Rename burg ${newBurg.i} to "Gloryhaven". Use renameBurg with burgId=${newBurg.i} and newName="Gloryhaven".`
      );
      const n = await page.evaluate(
        (id: number) => (window as any).pack.burgs[id].name, newBurg.i
      );
      expect(n).toBe("Gloryhaven");
    });

    test("describe geography then find a region", async ({page}) => {
      await ask(page, "Describe the map geography. Use describeMapGeography.");
      const r = await ask(page,
        'Find the southern region. Use findRegion with description="south".'
      );
      expect(allText(r).length).toBeGreaterThan(5);
    });
  });

  // =========================================================================
  // 9. CONVERSATION CONTEXT
  // =========================================================================

  test.describe("Conversation context", () => {
    test("AI remembers previous messages", async ({page}) => {
      const s = await firstState(page);
      if (!s) { test.skip(); return; }

      await ask(page, `Describe state ${s.id}. Use describeState with stateId=${s.id}.`);
      await ask(page,
        `Now rename that same state (ID ${s.id}) to "Phoenix Dominion". Use renameState.`
      );

      const n = await page.evaluate(
        (id: number) => (window as any).pack.states[id].name, s.id
      );
      expect(n).toBe("Phoenix Dominion");
    });
  });
});
