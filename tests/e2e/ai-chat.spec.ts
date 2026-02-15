import { test, expect } from "@playwright/test";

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

  test("should execute tool call via Ollama simulation", async ({ page }) => {
    // Mock Ollama response with a tool call
    await page.route("**/api/chat", async (route) => {
      const json = {
        model: "llama3.1",
        created_at: new Date().toISOString(),
        message: {
          role: "assistant",
          content: "",
          tool_calls: [
            {
              function: {
                name: "listStates",
                arguments: {}
              }
            }
          ]
        },
        done: true
      };
      await route.fulfill({ json });
    });

    await page.goto("/?seed=test-tool-call&width=1280&height=720");
    await page.waitForFunction(() => (window as any).mapId !== undefined);

    await page.evaluate(() => (window as any).AiChat.open());
    await page.waitForSelector("#aiChatbot", { state: "visible" });

    // Send message
    await page.fill("#aiChatPrompt", "List states");
    await page.click("#aiChatSend");

    // Wait for success message in chat
    await page.waitForSelector(".chat-command-result.success");
    
    const resultText = await page.textContent(".chat-command-result.success");
    expect(resultText).toContain("States");
  });
});
