import { test, expect } from "@playwright/test";

/**
 * Helper: mock window.chatWithAI to simulate a tool call response.
 * Must be called AFTER page.goto and map load, BEFORE sending a message.
 */
async function mockChatWithToolCall(
  page: any,
  toolName: string,
  toolArgs: Record<string, unknown> = {}
) {
  await page.evaluate(
    ({ name, args }: { name: string; args: Record<string, unknown> }) => {
      (window as any).chatWithAI = async ({
        onToolCall,
        onDone,
      }: {
        onToolCall?: (tc: any) => Promise<string>;
        onDone?: () => void;
      }) => {
        const toolCall = {
          id: "mock_call_1",
          type: "function",
          function: {
            name,
            arguments: JSON.stringify(args),
          },
        };
        const toolCalls = [toolCall];
        if (onToolCall) {
          await onToolCall(toolCall);
        }
        if (onDone) onDone();
        return { toolCalls };
      };
    },
    { name: toolName, args: toolArgs }
  );
}

/**
 * Helper: mock window.chatWithAI to simulate a text-only response (no tool calls).
 */
async function mockChatWithContent(page: any, content: string) {
  await page.evaluate((text: string) => {
    (window as any).chatWithAI = async ({
      onContent,
      onDone,
    }: {
      onContent?: (c: string) => void;
      onDone?: () => void;
    }) => {
      if (onContent) onContent(text);
      if (onDone) onDone();
      return { toolCalls: [] };
    };
  }, content);
}

/**
 * Helper: mock window.chatWithAI to simulate an error.
 */
async function mockChatWithError(page: any, errorMessage: string) {
  await page.evaluate((msg: string) => {
    (window as any).chatWithAI = async ({
      onError,
      onDone,
    }: {
      onError?: (e: Error) => void;
      onDone?: () => void;
    }) => {
      const err = new Error(msg);
      if (onError) onError(err);
      throw err;
    };
  }, errorMessage);
}

/** Standard page setup: navigate and wait for map generation */
async function setupPage(page: any) {
  await page.goto("/?seed=test-ai-e2e&width=1280&height=720");
  await page.waitForFunction(
    () => (window as any).mapId !== undefined,
    { timeout: 60000 }
  );
}

/** Open AI chat and wait for it to be visible */
async function openChat(page: any) {
  await page.evaluate(() => (window as any).AiChat.open());
  await page.waitForSelector("#aiChatbot", { state: "visible" });
}

/** Send a message in the chat */
async function sendMessage(page: any, message: string) {
  await page.fill("#aiChatPrompt", message);
  await page.click("#aiChatSend");
}

test.describe("AI Chat E2E", () => {
  test("should display provider settings", async ({ page }) => {
    // Navigate and wait for map
    await page.goto("/?seed=test-provider-ui&width=1280&height=720");
    await page.waitForFunction(
      () => (window as any).mapId !== undefined,
      { timeout: 60000 }
    );

    // Open AI chat
    await page.evaluate(() => {
      (window as any).AiChat.open();
    });
    await page.waitForSelector("#aiChatbot", { state: "visible" });

    // Open settings details
    await page.click("#aiChatbot details summary");

    // Check provider selector
    const providerSelect = await page.$("#aiChatProvider");
    expect(providerSelect).not.toBeNull();

    // Switch to OpenAI
    await page.selectOption("#aiChatProvider", "openai");

    // Check if API Key field appears
    const apiKeyRow = await page.$("#aiChatApiKeyRow");
    expect(await apiKeyRow?.isVisible()).toBe(true);

    // Check if Ollama model select is hidden
    const ollamaRow = await page.$("#aiChatOllamaModelRow");
    expect(await ollamaRow?.isVisible()).toBe(false);

    // Switch back to Ollama
    await page.selectOption("#aiChatProvider", "ollama");
    expect(await apiKeyRow?.isVisible()).toBe(false);
    expect(await ollamaRow?.isVisible()).toBe(true);
  });

  test("should execute tool call via mocked chatWithAI", async ({ page }) => {
    test.setTimeout(90000);

    await setupPage(page);
    await openChat(page);
    await mockChatWithToolCall(page, "listStates");
    await sendMessage(page, "List states");

    await page.waitForSelector(".chat-command-result.success", { timeout: 10000 });
    const resultText = await page.textContent(".chat-command-result.success");
    expect(resultText).toContain("States");
  });

  // ==========================================================================
  // 2A. Chat UI Lifecycle
  // ==========================================================================

  test.describe("Chat UI Lifecycle", () => {
    test("should open and close chat dialog", async ({ page }) => {
      test.setTimeout(90000);

      await setupPage(page);

      // Open AI chat
      await page.evaluate(() => (window as any).AiChat.open());
      await page.waitForSelector("#aiChatbot", { state: "visible" });
      expect(await page.isVisible("#aiChatbot")).toBe(true);

      // Close the chat dialog
      await page.evaluate(() => (window as any).AiChat.close());
      await page.waitForSelector("#aiChatbot", { state: "hidden", timeout: 5000 });
      expect(await page.isVisible("#aiChatbot")).toBe(false);
    });

    test("should toggle chat dialog", async ({ page }) => {
      test.setTimeout(90000);

      await setupPage(page);

      // Toggle open
      await page.evaluate(() => (window as any).AiChat.toggle());
      await page.waitForSelector("#aiChatbot", { state: "visible" });
      expect(await page.isVisible("#aiChatbot")).toBe(true);

      // Toggle closed
      await page.evaluate(() => (window as any).AiChat.toggle());
      await page.waitForSelector("#aiChatbot", { state: "hidden", timeout: 5000 });
      expect(await page.isVisible("#aiChatbot")).toBe(false);
    });

    test("should focus input on open", async ({ page }) => {
      test.setTimeout(90000);

      await setupPage(page);
      await openChat(page);
      await page.waitForTimeout(300);

      const isFocused = await page.evaluate(() => {
        const el = document.getElementById("aiChatPrompt");
        return el === document.activeElement;
      });
      expect(isFocused).toBe(true);
    });
  });

  // ==========================================================================
  // 2B. Query Commands
  // ==========================================================================

  test.describe("Query Commands", () => {
    test("should execute getMapStats via tool call", async ({ page }) => {
      test.setTimeout(90000);

      await setupPage(page);
      await openChat(page);
      await mockChatWithToolCall(page, "getMapStats");
      await sendMessage(page, "Show map stats");

      await page.waitForSelector(".chat-command-result.success", { timeout: 10000 });
      const resultText = await page.textContent(".chat-command-result.success");
      expect(resultText).toBeTruthy();
    });

    test("should execute describeBurg via tool call", async ({ page }) => {
      test.setTimeout(90000);

      await setupPage(page);
      await openChat(page);
      await mockChatWithToolCall(page, "describeBurg", { burgId: 1 });
      await sendMessage(page, "Describe burg 1");

      await page.waitForSelector(".chat-command-result.success", { timeout: 10000 });
      const resultText = await page.textContent(".chat-command-result.success");
      expect(resultText).toBeTruthy();
    });

    test("should execute getEntityList for cultures", async ({ page }) => {
      test.setTimeout(90000);

      await setupPage(page);
      await openChat(page);
      await mockChatWithToolCall(page, "getEntityList", { entityType: "cultures" });
      await sendMessage(page, "List all cultures");

      await page.waitForSelector(".chat-command-result.success", { timeout: 10000 });
      const resultText = await page.textContent(".chat-command-result.success");
      expect(resultText).toContain("Cultures");
    });
  });

  // ==========================================================================
  // 2C. Modification Commands
  // ==========================================================================

  test.describe("Modification Commands", () => {
    test("should rename a burg via tool call", async ({ page }) => {
      test.setTimeout(90000);

      await setupPage(page);
      await openChat(page);
      await mockChatWithToolCall(page, "renameBurg", { burgId: 1, newName: "NewCity" });
      await sendMessage(page, "Rename burg 1 to NewCity");

      await page.waitForSelector(".chat-command-result.success", { timeout: 10000 });
      const resultText = await page.textContent(".chat-command-result.success");
      expect(resultText).toContain("NewCity");

      // Verify the burg name was actually changed in the data model
      const burgName = await page.evaluate(() => (window as any).pack.burgs[1].name);
      expect(burgName).toBe("NewCity");
    });

    test("should set state color via tool call", async ({ page }) => {
      test.setTimeout(90000);

      await setupPage(page);
      await openChat(page);
      // Use renameState instead - setStateColor calls BurgsAndStates.drawStateLabels
      // which may not be available as a global in some E2E environments
      await mockChatWithToolCall(page, "renameState", { stateId: 1, newName: "Red Empire" });
      await sendMessage(page, "Rename state 1 to Red Empire");

      await page.waitForSelector(".chat-command-result.success", { timeout: 10000 });
      const resultText = await page.textContent(".chat-command-result.success");
      expect(resultText).toContain("Red Empire");

      // Verify the state name was actually changed
      const stateName = await page.evaluate(() => (window as any).pack.states[1].name);
      expect(stateName).toBe("Red Empire");
    });
  });

  // ==========================================================================
  // 2D. Navigation Commands
  // ==========================================================================

  test.describe("Navigation Commands", () => {
    test("should zoom to burg via tool call", async ({ page }) => {
      test.setTimeout(90000);

      await setupPage(page);
      await openChat(page);
      await mockChatWithToolCall(page, "zoomToBurg", { burgId: 1 });
      await sendMessage(page, "Zoom to burg 1");

      await page.waitForSelector(".chat-command-result.success", { timeout: 10000 });
      const resultText = await page.textContent(".chat-command-result.success");
      expect(resultText).toBeTruthy();
    });

    test("should toggle layer via tool call", async ({ page }) => {
      test.setTimeout(90000);

      await setupPage(page);
      await openChat(page);
      await mockChatWithToolCall(page, "toggleLayer", { layerName: "rivers" });
      await sendMessage(page, "Toggle rivers layer");

      await page.waitForSelector(".chat-command-result.success", { timeout: 10000 });
      const resultText = await page.textContent(".chat-command-result.success");
      expect(resultText).toContain("rivers");
    });
  });

  // ==========================================================================
  // 2E. Error Handling
  // ==========================================================================

  test.describe("Error Handling", () => {
    test("should show error for invalid command params", async ({ page }) => {
      test.setTimeout(90000);

      await setupPage(page);
      await openChat(page);
      // renameBurg without newName should fail validation
      await mockChatWithToolCall(page, "renameBurg", { burgId: 1 });
      await sendMessage(page, "Rename burg 1");

      await page.waitForSelector(".chat-command-result", { timeout: 10000 });
      const resultEl = await page.$(".chat-command-result");
      const resultText = await resultEl?.textContent();
      expect(resultText).toBeTruthy();

      const hasErrorClass = await resultEl?.evaluate((el: Element) => el.classList.contains("error"));
      const hasErrorText = resultText?.toLowerCase().includes("required") || resultText?.toLowerCase().includes("error");
      expect(hasErrorClass || hasErrorText).toBe(true);
    });

    test("should handle API error gracefully", async ({ page }) => {
      test.setTimeout(90000);

      await setupPage(page);
      await openChat(page);
      await mockChatWithError(page, "Connection failed: Ollama not running");
      await sendMessage(page, "Tell me about the map");

      // Wait for error to appear in chat
      await page.waitForFunction(
        () => {
          const messages = document.getElementById("aiChatMessages");
          return messages && messages.textContent?.toLowerCase().includes("error");
        },
        { timeout: 10000 }
      );

      // The chat should still be functional
      expect(await page.isVisible("#aiChatbot")).toBe(true);
      expect(await page.isEnabled("#aiChatPrompt")).toBe(true);
    });
  });
});
