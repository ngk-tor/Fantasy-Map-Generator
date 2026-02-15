/**
 * @module ai-chat-controller.test
 * @description Tests for AI chat controller message processing and history.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Use vi.hoisted to set up storage mocks BEFORE any module imports
const { mockLocalStorage, mockSessionStorage, localStorageMock, sessionStorageMock } = vi.hoisted(() => {
  const mockLocalStorage: Record<string, string> = {};
  const mockSessionStorage: Record<string, string> = {};

  const localStorageMock = {
    getItem: (key: string) => mockLocalStorage[key] ?? null,
    setItem: (key: string, value: string) => {
      mockLocalStorage[key] = value;
    },
    removeItem: (key: string) => {
      delete mockLocalStorage[key];
    },
    clear: () => {
      for (const key in mockLocalStorage) {
        delete mockLocalStorage[key];
      }
    },
  };

  const sessionStorageMock = {
    getItem: (key: string) => mockSessionStorage[key] ?? null,
    setItem: (key: string, value: string) => {
      mockSessionStorage[key] = value;
    },
    removeItem: (key: string) => {
      delete mockSessionStorage[key];
    },
    clear: () => {
      for (const key in mockSessionStorage) {
        delete mockSessionStorage[key];
      }
    },
  };

  // Apply mocks to globalThis immediately
  (globalThis as any).localStorage = localStorageMock;
  (globalThis as any).sessionStorage = sessionStorageMock;
  (globalThis as any).chatWithAI = () => Promise.resolve({ toolCalls: [] }); // Use generic chatWithAI

  return { mockLocalStorage, mockSessionStorage, localStorageMock, sessionStorageMock };
});

import {
  createMinimalGrid,
  createMinimalPack,
  resetGlobalMocks,
  setupGlobalMocks,
} from "../test-utils";

import { ChatController } from "./ai-chat-controller";

describe("ai-chat-controller", () => {
  let controller: ChatController;

  beforeEach(() => {
    // Reset storage state
    localStorageMock.clear();
    sessionStorageMock.clear();

    setupGlobalMocks();
    globalThis.pack = createMinimalPack();
    globalThis.grid = createMinimalGrid();
    globalThis.customization = 0;

    // Mock chatWithAI global
    globalThis.chatWithAI = vi.fn().mockResolvedValue({ toolCalls: [] });

    // Mock console.error
    vi.spyOn(console, "error").mockImplementation(() => {});

    // Mock document
    globalThis.document = {
      querySelector: vi.fn().mockReturnValue(null),
      getElementById: vi.fn().mockReturnValue(null),
    } as any;

    controller = new ChatController();
  });

  afterEach(() => {
    resetGlobalMocks();
    vi.clearAllMocks();
  });

  describe("Configuration Handling", () => {
    it("should default to ollama provider", () => {
      const config = controller.getConfig();
      expect(config.provider).toBe("ollama");
      expect(config.modelName).toBe("llama3.1");
    });

    it("should update configuration", () => {
      controller.setConfig({ provider: "openai", apiKey: "sk-test" });
      const config = controller.getConfig();
      expect(config.provider).toBe("openai");
      expect(config.apiKey).toBe("sk-test");
    });

    it("should persist configuration", () => {
      controller.setConfig({ provider: "anthropic" });
      expect(mockLocalStorage["fmg-ai-chat-config"]).toContain("anthropic");
    });

    it("should detect model profile correctly", () => {
      controller.setModelName("llama3.1:70b");
      expect(controller.getModelProfile()).toBe("large");

      controller.setModelName("mistral:7b");
      expect(controller.getModelProfile()).toBe("small");
    });
  });

  describe("sendMessage", () => {
    it("should call chatWithAI with correct config", async () => {
      controller.setConfig({ provider: "openai", apiKey: "sk-test", modelName: "gpt-4" });
      
      await controller.sendMessage("Hello", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      expect(globalThis.chatWithAI).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: "openai",
          apiKey: "sk-test",
          modelName: "gpt-4",
        })
      );
    });

    it("should filter tools based on intent", async () => {
      // Intent "create a map" -> generation intent
      await controller.sendMessage("Create a map", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      const callArgs = (globalThis.chatWithAI as any).mock.calls[0][0];
      const toolNames = callArgs.tools.map((t: any) => t.function.name);
      
      expect(toolNames).toContain("configureAndGenerate");
      expect(toolNames).not.toContain("renameBurg"); // Should filter out modification tools
    });
  });

  describe("Fuzzy Parameter Matching (Retry Logic)", () => {
    it("should retry with fixed parameters on failure", async () => {
      const onCommandExecuted = vi.fn();

      // Mock chatWithAI to return a malformed tool call first
      (globalThis.chatWithAI as any).mockImplementation(async ({ onToolCall }: any) => {
        await onToolCall({
          id: "call_1",
          type: "function",
          function: { 
            name: "renameBurg", 
            arguments: JSON.stringify({ burgId: 1, name: "NewName" }) // Close match "name" instead of "newName"
          }
        });
        return { toolCalls: [] };
      });

      await controller.sendMessage("Rename burg", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      // Should have executed successfully despite wrong param name
      expect(onCommandExecuted).toHaveBeenCalledWith(
        expect.objectContaining({ success: true })
      );
    });
  });

  describe("Enhanced JSON Parsing", () => {
    it("should parse markdown code blocks", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(async ({ onContent }: any) => {
        onContent("Here is the command:\n```json\n{\"commands\": [{\"name\": \"listStates\", \"params\": {}}]}\n```");
        return { toolCalls: [] };
      });

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalled();
    });

    it("should parse single loose JSON object", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(async ({ onContent }: any) => {
        onContent("Some text\n{\"name\": \"listStates\", \"params\": {}}\nMore text");
        return { toolCalls: [] };
      });

      await controller.sendMessage("List", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalled();
    });
  });
});
