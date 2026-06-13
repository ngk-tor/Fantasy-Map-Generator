/**
 * @module ai-chat-controller.test
 * @description Tests for AI chat controller message processing and history.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Use vi.hoisted to set up storage mocks BEFORE any module imports
const {
  mockLocalStorage,
  mockSessionStorage,
  localStorageMock,
  sessionStorageMock,
} = vi.hoisted(() => {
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

  return {
    mockLocalStorage,
    mockSessionStorage,
    localStorageMock,
    sessionStorageMock,
  };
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
      controller.setConfig({
        provider: "openai",
        apiKey: "sk-test",
        modelName: "gpt-4",
      });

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
        }),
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
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          await onToolCall({
            id: "call_1",
            type: "function",
            function: {
              name: "renameBurg",
              arguments: JSON.stringify({ burgId: 1, name: "NewName" }), // Close match "name" instead of "newName"
            },
          });
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Rename burg", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      // Should have executed successfully despite wrong param name
      expect(onCommandExecuted).toHaveBeenCalledWith(
        expect.objectContaining({ success: true }),
      );
    });
  });

  describe("Enhanced JSON Parsing", () => {
    it("should parse markdown code blocks", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent(
            'Here is the command:\n```json\n{"commands": [{"name": "listStates", "params": {}}]}\n```',
          );
          return { toolCalls: [] };
        },
      );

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

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent(
            'Some text\n{"name": "listStates", "params": {}}\nMore text',
          );
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalled();
    });
  });

  describe("Full Pipeline Integration", () => {
    it("should execute tool call via onToolCall and fire onCommandExecuted", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          await onToolCall({
            id: "call_1",
            type: "function",
            function: { name: "listStates", arguments: "{}" },
          });
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalledWith(
        expect.objectContaining({ success: true }),
      );
    });

    it("should handle multiple tool calls in one response", async () => {
      const onCommandExecuted = vi.fn();

      let callCount = 0;
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          callCount++;
          if (callCount === 1) {
            await onToolCall({
              id: "call_1",
              type: "function",
              function: { name: "listStates", arguments: "{}" },
            });
            await onToolCall({
              id: "call_2",
              type: "function",
              function: { name: "getMapStats", arguments: "{}" },
            });
          }
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Show states and stats", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalledTimes(2);
    });

    it("should handle tool call with invalid JSON arguments", async () => {
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          const result = await onToolCall({
            id: "call_1",
            type: "function",
            function: { name: "listStates", arguments: "not json" },
          });
          expect(result).toContain("error");
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Do something", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });
    });

    it("should handle tool call with object arguments (not string)", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          await onToolCall({
            id: "call_1",
            type: "function",
            function: { name: "listStates", arguments: {} },
          });
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalledWith(
        expect.objectContaining({ success: true }),
      );
    });

    it("should pass provider config correctly to chatWithAI", async () => {
      controller.setConfig({
        provider: "anthropic",
        apiKey: "sk-ant-test",
        modelName: "claude-3-sonnet",
      });

      await controller.sendMessage("Hello", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      expect(globalThis.chatWithAI).toHaveBeenCalledWith(
        expect.objectContaining({
          provider: "anthropic",
          apiKey: "sk-ant-test",
          modelName: "claude-3-sonnet",
        }),
      );
    });

    it("should include system prompt in API messages", async () => {
      await controller.sendMessage("Hello", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      const callArgs = (globalThis.chatWithAI as any).mock.calls[0][0];
      expect(callArgs.messages[0].role).toBe("system");
      expect(callArgs.messages[0].content).toBeTruthy();
    });

    it("should accumulate conversation history across messages", async () => {
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent("Response 1");
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("First message", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent("Response 2");
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Second message", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      const messages = controller.getMessages();
      const userMessages = messages.filter((m) => m.role === "user");
      expect(userMessages.length).toBe(2);
      expect(userMessages[0].content).toBe("First message");
      expect(userMessages[1].content).toBe("Second message");
    });

    it("should call onDone in finally block on success", async () => {
      const onDone = vi.fn();

      await controller.sendMessage("Hello", {
        onContent: () => {},
        onError: () => {},
        onDone,
      });

      expect(onDone).toHaveBeenCalled();
    });

    it("should call onDone in finally block on error", async () => {
      const onDone = vi.fn();
      (globalThis.chatWithAI as any).mockRejectedValue(new Error("API Error"));

      await controller.sendMessage("Hello", {
        onContent: () => {},
        onError: () => {},
        onDone,
      });

      expect(onDone).toHaveBeenCalled();
    });

    it("should call onError when chatWithAI throws", async () => {
      const onError = vi.fn();
      (globalThis.chatWithAI as any).mockRejectedValue(new Error("API Error"));

      await controller.sendMessage("Hello", {
        onContent: () => {},
        onError,
        onDone: () => {},
      });

      expect(onError).toHaveBeenCalledWith(
        expect.objectContaining({ message: "API Error" }),
      );
    });

    it("should pass all tools when intent is general", async () => {
      await controller.sendMessage("hello", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      const callArgs = (globalThis.chatWithAI as any).mock.calls[0][0];
      expect(callArgs.tools.length).toBeGreaterThan(5);
    });

    it("should add assistant response to history", async () => {
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent("Hello from AI!");
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Hi", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      const messages = controller.getMessages();
      const assistantMessages = messages.filter((m) => m.role === "assistant");
      expect(assistantMessages.length).toBe(1);
      expect(assistantMessages[0].content).toBe("Hello from AI!");
    });
  });

  describe("Concurrency", () => {
    it("should reject concurrent messages with isProcessing flag", async () => {
      const onError = vi.fn();

      // Mock chatWithAI to never resolve
      (globalThis.chatWithAI as any).mockImplementation(
        () => new Promise(() => {}),
      );

      // Start first message (will not resolve)
      const _firstPromise = controller.sendMessage("First", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      // Try second message immediately
      await controller.sendMessage("Second", {
        onContent: () => {},
        onError,
        onDone: () => {},
      });

      expect(onError).toHaveBeenCalledWith(
        expect.objectContaining({ message: "Already processing a message" }),
      );

      // Clean up by cancelling
      controller.cancel();
    });

    it("should reset isProcessing after success", async () => {
      await controller.sendMessage("Hello", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      expect(controller.getIsProcessing()).toBe(false);
    });

    it("should reset isProcessing after error", async () => {
      (globalThis.chatWithAI as any).mockRejectedValue(new Error("fail"));

      await controller.sendMessage("Hello", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      expect(controller.getIsProcessing()).toBe(false);
    });
  });

  describe("Cancellation", () => {
    it("should handle AbortError silently (no onError)", async () => {
      const onError = vi.fn();
      const abortError = new Error("Aborted");
      abortError.name = "AbortError";
      (globalThis.chatWithAI as any).mockRejectedValue(abortError);

      await controller.sendMessage("Hello", {
        onContent: () => {},
        onError,
        onDone: () => {},
      });

      expect(onError).not.toHaveBeenCalled();
    });

    it("should cancel in-flight request via cancel()", async () => {
      // Mock chatWithAI to hang until abort
      (globalThis.chatWithAI as any).mockImplementation(
        () => new Promise(() => {}),
      );

      const _promise = controller.sendMessage("Hello", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      expect(controller.getIsProcessing()).toBe(true);
      controller.cancel();
      expect(controller.getIsProcessing()).toBe(false);
    });

    it("should have clean state after cancellation", () => {
      controller.cancel();
      expect(controller.getIsProcessing()).toBe(false);
    });
  });

  describe("Confirmation Flow", () => {
    it("should trigger onConfirmationNeeded for commands requiring confirmation", async () => {
      const onConfirmationNeeded = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          await onToolCall({
            id: "call_1",
            type: "function",
            function: { name: "newMap", arguments: "{}" },
          });
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Generate new map", {
        onContent: () => {},
        onCommandExecuted: () => {},
        onConfirmationNeeded,
        onError: () => {},
        onDone: () => {},
      });

      expect(onConfirmationNeeded).toHaveBeenCalledWith(
        expect.objectContaining({ name: "newMap" }),
        expect.any(String),
      );
    });

    it("should NOT execute command when confirmation is needed", async () => {
      const onCommandExecuted = vi.fn();
      const onConfirmationNeeded = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          await onToolCall({
            id: "call_1",
            type: "function",
            function: { name: "newMap", arguments: "{}" },
          });
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Generate new map", {
        onContent: () => {},
        onCommandExecuted,
        onConfirmationNeeded,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).not.toHaveBeenCalled();
    });

    it("should execute confirmed command via executeConfirmedCommand", async () => {
      const result = await controller.executeConfirmedCommand({
        name: "listStates",
        params: {},
      });
      expect(result.success).toBe(true);
    });

    it("should skip confirmation when onConfirmationNeeded not provided", async () => {
      const onCommandExecuted = vi.fn();

      // Mock regenerateMap to prevent actual execution
      (globalThis as any).regenerateMap = vi.fn().mockResolvedValue(undefined);

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          await onToolCall({
            id: "call_1",
            type: "function",
            function: { name: "newMap", arguments: "{}" },
          });
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Generate new map", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      // Without onConfirmationNeeded, command should execute directly
      expect(onCommandExecuted).toHaveBeenCalled();
    });

    it("should return confirmation_required status in tool call response", async () => {
      let toolCallResult = "";

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          toolCallResult = await onToolCall({
            id: "call_1",
            type: "function",
            function: { name: "newMap", arguments: "{}" },
          });
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Generate new map", {
        onContent: () => {},
        onConfirmationNeeded: () => {},
        onError: () => {},
        onDone: () => {},
      });

      expect(toolCallResult).toContain("confirmation_required");
    });
  });

  describe("Fuzzy Command Name Matching", () => {
    it("should match case-insensitive command names", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          await onToolCall({
            id: "call_1",
            type: "function",
            function: { name: "LISTSTATES", arguments: "{}" },
          });
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalledWith(
        expect.objectContaining({ success: true }),
      );
    });

    it("should match by substring", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          await onToolCall({
            id: "call_1",
            type: "function",
            function: { name: "call_listStates_fn", arguments: "{}" },
          });
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalledWith(
        expect.objectContaining({ success: true }),
      );
    });

    it("should return error for unknown command", async () => {
      let toolCallResult = "";

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          toolCallResult = await onToolCall({
            id: "call_1",
            type: "function",
            function: { name: "totallyFakeCommand", arguments: "{}" },
          });
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Do something", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      expect(toolCallResult).toContain("Unknown command");
    });

    it("should prefer exact match", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          await onToolCall({
            id: "call_1",
            type: "function",
            function: { name: "listStates", arguments: "{}" },
          });
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalledWith(
        expect.objectContaining({ success: true }),
      );
    });
  });

  describe("Fuzzy Parameter Retry", () => {
    it("should fix case-incorrect parameter keys", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          await onToolCall({
            id: "call_1",
            type: "function",
            function: {
              name: "renameBurg",
              arguments: JSON.stringify({ BurgId: 1, NewName: "TestCity" }),
            },
          });
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Rename burg", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalledWith(
        expect.objectContaining({ success: true }),
      );
    });

    it("should fix partial-match parameter keys", async () => {
      const onCommandExecuted = vi.fn();

      let callCount = 0;
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          callCount++;
          if (callCount === 1) {
            await onToolCall({
              id: "call_1",
              type: "function",
              function: {
                name: "renameBurg",
                arguments: JSON.stringify({ id: 1, newName: "TestCity" }),
              },
            });
          }
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Rename burg", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalledWith(
        expect.objectContaining({ success: true }),
      );
    });

    it("should not retry if params are already correct", async () => {
      const onCommandExecuted = vi.fn();

      let callCount = 0;
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          callCount++;
          if (callCount === 1) {
            await onToolCall({
              id: "call_1",
              type: "function",
              function: { name: "listStates", arguments: "{}" },
            });
          }
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalledTimes(1);
    });

    it("should not retry if error is not about 'required'", async () => {
      const onCommandExecuted = vi.fn();

      // Use renameState with a non-existent stateId - this produces "not found" error, not "required"
      let callCount = 0;
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          callCount++;
          if (callCount === 1) {
            await onToolCall({
              id: "call_1",
              type: "function",
              function: {
                name: "renameState",
                arguments: JSON.stringify({ stateId: 999, newName: "Test" }),
              },
            });
          }
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Rename state", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      // Should be called once with failure, no retry
      expect(onCommandExecuted).toHaveBeenCalledTimes(1);
      expect(onCommandExecuted).toHaveBeenCalledWith(
        expect.objectContaining({ success: false }),
      );
    });

    it("should give up if retry also fails", async () => {
      const onCommandExecuted = vi.fn();

      // Use completely wrong param names that can't be fuzzy-matched meaningfully
      let callCount = 0;
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall }: any) => {
          callCount++;
          if (callCount === 1) {
            await onToolCall({
              id: "call_1",
              type: "function",
              function: {
                name: "renameBurg",
                arguments: JSON.stringify({ zzz: 1, xxx: "TestCity" }),
              },
            });
          }
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Rename burg", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalledWith(
        expect.objectContaining({ success: false }),
      );
    });
  });

  describe("JSON Fallback Parsing", () => {
    it("should parse array format", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent(
            'Here:\n```json\n[{"name": "listStates", "params": {}}]\n```',
          );
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalled();
    });

    it("should parse {commands: [...]} wrapper", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent(
            'Result: {"commands": [{"name": "listStates", "params": {}}]}',
          );
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalled();
    });

    it("should handle trailing commas in JSON", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent('```json\n{"name": "listStates", "params": {},}\n```');
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalled();
    });

    it("preserves apostrophes in string values (no quote corruption)", async () => {
      // The old global single-quote→double-quote repair corrupted any value
      // containing an apostrophe. Proper JSON with an apostrophe must survive.
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent(
            '```json\n{"name": "renameBurg", "params": {"burgId": 1, "newName": "King\'s Landing"}}\n```',
          );
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Rename burg", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalled();
      // The burg was renamed with the apostrophe intact (not mangled).
      expect(globalThis.pack.burgs[1].name).toBe("King's Landing");
    });

    it("should skip fallback if native tool calls were used", async () => {
      const onCommandExecuted = vi.fn();

      let callCount = 0;
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onToolCall, onContent }: any) => {
          callCount++;
          if (callCount === 1) {
            // Native tool call
            await onToolCall({
              id: "call_1",
              type: "function",
              function: { name: "listStates", arguments: "{}" },
            });
            // Also emit JSON content
            onContent('```json\n{"name": "getMapStats", "params": {}}\n```');
          }
          // Return non-empty toolCalls to indicate native tool calls were used
          return {
            toolCalls:
              callCount === 1
                ? [
                    {
                      id: "call_1",
                      type: "function",
                      function: { name: "listStates", arguments: "{}" },
                    },
                  ]
                : [],
          };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      // Should only be called once (for the native tool call), not twice
      expect(onCommandExecuted).toHaveBeenCalledTimes(1);
    });

    it("should skip unrecognized command names in fallback", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent('{"name": "fakeCommand", "params": {}}');
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Do something", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).not.toHaveBeenCalled();
    });

    it("should parse multiple commands from code block", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent(
            '```json\n[{"name": "listStates", "params": {}}, {"name": "getMapStats", "params": {}}]\n```',
          );
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Show everything", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalledTimes(2);
    });

    it("should handle code block without json language tag", async () => {
      const onCommandExecuted = vi.fn();

      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent('```\n{"name": "listStates", "params": {}}\n```');
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalled();
    });

    it("extracts a balanced JSON object embedded in surrounding prose", async () => {
      const onCommandExecuted = vi.fn();
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent(
            'Sure! I will list the states now: {"name": "listStates", "params": {}} — done.',
          );
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalled();
    });

    it("does not double-execute when the same command appears in a fence", async () => {
      const onCommandExecuted = vi.fn();
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent('```json\n{"name": "listStates", "params": {}}\n```');
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("List states", {
        onContent: () => {},
        onCommandExecuted,
        onError: () => {},
        onDone: () => {},
      });

      expect(onCommandExecuted).toHaveBeenCalledTimes(1);
    });
  });

  describe("Tool-result argument echo", () => {
    it("echoes the real call arguments back to the model (Ollama)", async () => {
      const sentMessages: any[] = [];
      let round = 0;
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ messages, onToolCall }: any) => {
          round++;
          sentMessages.push(messages);
          if (round === 1) {
            await onToolCall({
              id: "call_1",
              type: "function",
              function: {
                name: "describeState",
                arguments: JSON.stringify({ stateId: 1 }),
              },
            });
            return {
              toolCalls: [
                {
                  id: "call_1",
                  type: "function",
                  function: {
                    name: "describeState",
                    arguments: JSON.stringify({ stateId: 1 }),
                  },
                },
              ],
            };
          }
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Describe state 1", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      // The follow-up round's messages must contain the assistant tool_call with
      // the REAL arguments (stateId: 1), not an empty object.
      const followUp = sentMessages[1];
      const assistantToolMsg = followUp.find(
        (m: any) => m.role === "assistant" && m.tool_calls,
      );
      expect(assistantToolMsg).toBeDefined();
      expect(assistantToolMsg.tool_calls[0].function.arguments).toMatchObject({
        stateId: 1,
      });
    });
  });

  describe("History Management", () => {
    it("should truncate history at 50 messages", async () => {
      // Send many messages to exceed MAX_HISTORY (50)
      for (let i = 0; i < 30; i++) {
        (globalThis.chatWithAI as any).mockImplementation(
          async ({ onContent }: any) => {
            onContent(`Response ${i}`);
            return { toolCalls: [] };
          },
        );

        await controller.sendMessage(`Message ${i}`, {
          onContent: () => {},
          onError: () => {},
          onDone: () => {},
        });
      }

      // 30 messages * 2 (user + assistant) = 60, should be capped at 50
      expect(controller.getMessages().length).toBeLessThanOrEqual(50);
    });

    it("should persist history to sessionStorage", async () => {
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent("Hi there");
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Hello", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      const stored = sessionStorageMock.getItem("fmg-ai-chat-history");
      expect(stored).toBeTruthy();
      const parsed = JSON.parse(stored!);
      expect(parsed.length).toBeGreaterThan(0);
    });

    it("should load history from sessionStorage", () => {
      const history = [
        { role: "user", content: "Previous message", timestamp: Date.now() },
        {
          role: "assistant",
          content: "Previous response",
          timestamp: Date.now(),
        },
      ];
      sessionStorageMock.setItem(
        "fmg-ai-chat-history",
        JSON.stringify(history),
      );

      const newController = new ChatController();
      const messages = newController.getMessages();
      expect(messages.length).toBe(2);
      expect(messages[0].content).toBe("Previous message");
    });

    it("should handle corrupted sessionStorage gracefully", () => {
      sessionStorageMock.setItem("fmg-ai-chat-history", "not json");

      const newController = new ChatController();
      expect(newController.getMessages()).toEqual([]);
    });

    it("should clear history via clearHistory()", async () => {
      (globalThis.chatWithAI as any).mockImplementation(
        async ({ onContent }: any) => {
          onContent("Response");
          return { toolCalls: [] };
        },
      );

      await controller.sendMessage("Hello", {
        onContent: () => {},
        onError: () => {},
        onDone: () => {},
      });

      expect(controller.getMessages().length).toBeGreaterThan(0);

      controller.clearHistory();
      expect(controller.getMessages()).toEqual([]);
      expect(sessionStorageMock.getItem("fmg-ai-chat-history")).toBeNull();
    });

    it("should add system message via addSystemMessage()", () => {
      controller.addSystemMessage("System notification");

      const messages = controller.getMessages();
      const systemMsg = messages.find(
        (m) => m.content === "System notification",
      );
      expect(systemMsg).toBeTruthy();
      expect(systemMsg!.role).toBe("assistant");
    });
  });
});
