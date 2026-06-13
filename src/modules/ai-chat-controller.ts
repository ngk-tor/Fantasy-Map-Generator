/**
 * @module ai-chat-controller
 * @description Chat controller for managing conversations with Ollama.
 *
 * Handles message routing, tool calling, JSON command fallback parsing,
 * and conversation history management.
 */

import {
  executeCommand,
  getAllCommands,
  getCommand,
  getToolDefinitions,
} from "./ai-chat-commands";
import {
  detectIntent,
  getSystemPrompt,
  getToolsForIntent,
} from "./ai-chat-context";
import type {
  ChatConfig,
  ChatMessage,
  CommandResult,
  ModelProfile,
  ParsedCommand,
  ToolCall,
  UserIntent,
} from "./ai-chat-types";

declare global {
  function chatWithAI(options: {
    provider?: string;
    modelName: string;
    apiKey?: string;
    baseUrl?: string;
    messages: Array<{ role: string; content: string }>;
    tools?: unknown[];
    onContent: (content: string) => void;
    onToolCall?: (toolCall: ToolCall) => Promise<string>;
    onError?: (error: Error) => void;
    onDone?: () => void;
  }): Promise<{ toolCalls: ToolCall[] }>;
}

/** Storage key for chat history */
const HISTORY_KEY = "fmg-ai-chat-history";
const CONFIG_KEY = "fmg-ai-chat-config";

/** Maximum messages to keep in history */
const MAX_HISTORY = 50;

/**
 * Chat controller class managing conversation state and message routing.
 */
export class ChatController {
  private messages: ChatMessage[] = [];
  private config: ChatConfig;
  private isProcessing = false;
  private abortController: AbortController | null = null;

  constructor() {
    // Load config or set defaults
    const storedConfig = localStorage.getItem(CONFIG_KEY);
    if (storedConfig) {
      this.config = JSON.parse(storedConfig);
    } else {
      this.config = {
        modelName: "llama3.1",
        provider: "ollama",
      };
    }

    // Legacy fallback
    if (!this.config.modelName) {
      this.config.modelName =
        localStorage.getItem("fmg-ai-chat-model") || "llama3.1";
    }

    this.loadHistory();
  }

  /**
   * Get current configuration.
   */
  getConfig(): ChatConfig {
    return { ...this.config };
  }

  /**
   * Update configuration.
   */
  setConfig(config: Partial<ChatConfig>): void {
    this.config = { ...this.config, ...config };
    localStorage.setItem(CONFIG_KEY, JSON.stringify(this.config));
  }

  /**
   * Set the model name.
   */
  setModelName(name: string): void {
    this.setConfig({ modelName: name });
  }

  /**
   * Get the current model name.
   */
  getModelName(): string {
    return this.config.modelName;
  }

  /**
   * Determine model profile (small/medium/large) based on name.
   */
  getModelProfile(): ModelProfile {
    const name = this.config.modelName.toLowerCase();

    // Large models (70B+)
    if (
      name.includes("70b") ||
      name.includes("72b") ||
      name.includes("llama3.1:405b") ||
      name.includes("claude-3-opus") ||
      name.includes("gpt-4")
    ) {
      return "large";
    }

    // Medium models (13B-34B)
    if (
      name.includes("13b") ||
      name.includes("14b") ||
      name.includes("32b") ||
      name.includes("34b") ||
      name.includes("mixtral") ||
      name.includes("gpt-3.5") ||
      name.includes("claude-3-sonnet")
    ) {
      return "medium";
    }

    // Small models (7B-8B) - default for local
    return "small";
  }

  /**
   * Get conversation history.
   */
  getMessages(): ChatMessage[] {
    return [...this.messages];
  }

  /**
   * Check if currently processing a message.
   */
  getIsProcessing(): boolean {
    return this.isProcessing;
  }

  /**
   * Load conversation history from session storage.
   */
  private loadHistory(): void {
    try {
      const stored = sessionStorage.getItem(HISTORY_KEY);
      if (stored) {
        this.messages = JSON.parse(stored);
      }
    } catch (error) {
      console.error("Failed to load chat history:", error);
      this.messages = [];
    }
  }

  /**
   * Save conversation history to session storage.
   */
  private saveHistory(): void {
    try {
      // Keep only recent messages
      if (this.messages.length > MAX_HISTORY) {
        this.messages = this.messages.slice(-MAX_HISTORY);
      }
      sessionStorage.setItem(HISTORY_KEY, JSON.stringify(this.messages));
    } catch (error) {
      console.error("Failed to save chat history:", error);
    }
  }

  /**
   * Clear conversation history.
   */
  clearHistory(): void {
    this.messages = [];
    sessionStorage.removeItem(HISTORY_KEY);
  }

  /**
   * Cancel the current request.
   */
  cancel(): void {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.isProcessing = false;
  }

  /**
   * Send a user message and get a response.
   */
  async sendMessage(
    userMessage: string,
    callbacks: {
      onContent: (content: string) => void;
      onCommandExecuted?: (result: CommandResult) => void;
      onConfirmationNeeded?: (command: ParsedCommand, message: string) => void;
      onError: (error: Error) => void;
      onDone: () => void;
    },
  ): Promise<void> {
    if (this.isProcessing) {
      callbacks.onError(new Error("Already processing a message"));
      return;
    }

    this.isProcessing = true;
    this.abortController = new AbortController();

    // Add user message to history
    const userMsg: ChatMessage = {
      role: "user",
      content: userMessage,
      timestamp: Date.now(),
    };
    this.messages.push(userMsg);
    this.saveHistory();

    // Detect intent and profile
    const intent: UserIntent = detectIntent(userMessage);
    const profile = this.getModelProfile();

    // Build messages for API
    const systemPrompt = getSystemPrompt(intent, profile);
    const apiMessages: Array<{ role: string; content: string }> = [
      { role: "system", content: systemPrompt },
      ...this.messages.map((m) => ({ role: m.role, content: m.content })),
    ];

    // Filter tools based on intent/profile
    const recommendedTools = getToolsForIntent(intent);
    const allToolDefs = getToolDefinitions();

    const tools =
      recommendedTools.length > 0
        ? allToolDefs.filter((t) => recommendedTools.includes(t.function.name))
        : allToolDefs;

    let fullResponse = "";
    const toolResults: Array<{
      name: string;
      callId: string;
      result: string;
      args: Record<string, unknown>;
    }> = [];

    /** Maximum tool-calling rounds to prevent infinite loops */
    const MAX_TOOL_ROUNDS = 5;

    try {
      // Handle tool calls — track results for the feedback loop
      const handleToolCall = async (toolCall: ToolCall): Promise<string> => {
        const functionName = toolCall.function.name;
        let params: Record<string, unknown> = {};

        try {
          const args = toolCall.function.arguments;
          if (typeof args === "string") {
            params = JSON.parse(args);
          } else if (typeof args === "object" && args !== null) {
            params = args as Record<string, unknown>;
          }
        } catch {
          const errorResult = JSON.stringify({
            error: "Failed to parse tool arguments",
          });
          toolResults.push({
            name: functionName,
            callId: toolCall.id,
            result: errorResult,
            args: {},
          });
          return errorResult;
        }

        const command = getCommand(functionName);
        if (!command) {
          // Try fuzzy matching command name
          const allCmds = getAllCommands();
          const match = allCmds.find(
            (c) =>
              c.name.toLowerCase() === functionName.toLowerCase() ||
              functionName.toLowerCase().includes(c.name.toLowerCase()),
          );

          if (match) {
            const resultStr = await this.executeWithRetry(
              match.name,
              params,
              callbacks,
            );
            toolResults.push({
              name: match.name,
              callId: toolCall.id,
              result: resultStr,
              args: params,
            });
            return resultStr;
          }

          const errorResult = JSON.stringify({
            error: `Unknown command: ${functionName}`,
          });
          toolResults.push({
            name: functionName,
            callId: toolCall.id,
            result: errorResult,
            args: params,
          });
          return errorResult;
        }

        const resultStr = await this.executeWithRetry(
          functionName,
          params,
          callbacks,
        );
        toolResults.push({
          name: functionName,
          callId: toolCall.id,
          result: resultStr,
          args: params,
        });
        return resultStr;
      };

      // --- Tool-calling loop: call LLM, execute tools, feed results back ---
      let round = 0;
      let currentMessages = apiMessages;
      let anyNativeToolCalls = false;

      while (round < MAX_TOOL_ROUNDS) {
        round++;
        toolResults.length = 0; // Reset for this round

        const result = await chatWithAI({
          provider: this.config.provider,
          modelName: this.config.modelName,
          apiKey: this.config.apiKey,
          baseUrl: this.config.baseUrl,
          messages: currentMessages,
          tools: round < MAX_TOOL_ROUNDS ? tools : undefined, // No tools on last round to force text
          onContent: (content) => {
            fullResponse += content;
            callbacks.onContent(content);
          },
          onToolCall: handleToolCall,
          onError: callbacks.onError,
          onDone: () => {
            // Don't call onDone here, we do it after all rounds
          },
        });

        // Safely get tool call count (handle undefined result for OpenAI/Anthropic)
        const nativeToolCalls = result?.toolCalls?.length ?? 0;
        if (nativeToolCalls > 0) anyNativeToolCalls = true;

        // If no tool calls were made this round, we're done (LLM gave a text response)
        if (toolResults.length === 0) {
          // Check for JSON fallback parsing (models without native tool calling)
          if (!anyNativeToolCalls && fullResponse) {
            const parsedCommands = this.parseJsonCommands(fullResponse);
            if (parsedCommands.length > 0) {
              for (const cmd of parsedCommands) {
                const command = getCommand(cmd.name);
                const validCmd =
                  command ||
                  getAllCommands().find(
                    (c) => c.name.toLowerCase() === cmd.name.toLowerCase(),
                  );
                if (!validCmd) continue;
                await this.executeWithRetry(
                  validCmd.name,
                  cmd.params,
                  callbacks,
                );
              }
            }
          }
          break; // Done — LLM responded with text
        }

        // Tool calls were made — feed results back to LLM for next round
        // Format varies by provider
        const provider = this.config.provider || "ollama";
        const followUpMsgs = this.buildToolResultMessages(
          provider,
          toolResults,
        );

        // Update messages for next round
        currentMessages = [
          ...currentMessages,
          ...(followUpMsgs as Array<{ role: string; content: string }>),
        ];
      }

      // Add assistant response to history
      if (fullResponse) {
        const assistantMsg: ChatMessage = {
          role: "assistant",
          content: fullResponse,
          timestamp: Date.now(),
        };
        this.messages.push(assistantMsg);
        this.saveHistory();
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        callbacks.onError(error as Error);
      }
    } finally {
      this.isProcessing = false;
      this.abortController = null;
      callbacks.onDone();
    }
  }

  /**
   * Execute command with retry logic and fuzzy parameter matching.
   */
  private async executeWithRetry(
    name: string,
    params: Record<string, unknown>,
    callbacks: {
      onCommandExecuted?: (result: CommandResult) => void;
      onConfirmationNeeded?: (command: ParsedCommand, message: string) => void;
    },
  ): Promise<string> {
    const command = getCommand(name);
    if (!command) return JSON.stringify({ error: `Command ${name} not found` });

    // Check confirmation
    if (command.requiresConfirmation && callbacks.onConfirmationNeeded) {
      callbacks.onConfirmationNeeded(
        { name, params },
        `Are you sure you want to ${name}?`,
      );
      return JSON.stringify({ status: "confirmation_required" });
    }

    // Try execution
    let result = await executeCommand(name, params);

    // If failed, try parameter fuzzy matching (retry 1)
    if (!result.success && result.message.includes("required")) {
      const fixedParams = this.fuzzyMatchParams(name, params);
      if (fixedParams) {
        result = await executeCommand(name, fixedParams);
      }
    }

    if (callbacks.onCommandExecuted) {
      callbacks.onCommandExecuted(result);
    }

    return JSON.stringify(result);
  }

  /**
   * Attempt to fix parameters by matching incorrect keys to expected ones.
   */
  private fuzzyMatchParams(
    commandName: string,
    params: Record<string, unknown>,
  ): Record<string, unknown> | null {
    const command = getCommand(commandName);
    if (!command) return null;

    const expectedKeys = Object.keys(command.parameters);
    const newParams: Record<string, unknown> = { ...params };
    let changed = false;

    // Check for common issues
    for (const key of Object.keys(params)) {
      if (expectedKeys.includes(key)) continue;

      // Case insensitive match
      const caseMatch = expectedKeys.find(
        (k) => k.toLowerCase() === key.toLowerCase(),
      );
      if (caseMatch) {
        newParams[caseMatch] = params[key];
        delete newParams[key];
        changed = true;
        continue;
      }

      // Partial match
      const partialMatch = expectedKeys.find(
        (k) =>
          key.toLowerCase().includes(k.toLowerCase()) ||
          k.toLowerCase().includes(key.toLowerCase()),
      );
      if (partialMatch) {
        newParams[partialMatch] = params[key];
        delete newParams[key];
        changed = true;
      }
    }

    return changed ? newParams : null;
  }

  /**
   * Execute a confirmed command.
   */
  async executeConfirmedCommand(
    command: ParsedCommand,
  ): Promise<CommandResult> {
    return executeCommand(command.name, command.params);
  }

  /**
   * Build follow-up messages containing tool results, formatted for the given provider.
   * Each provider expects a different message structure for tool result feedback.
   */
  private buildToolResultMessages(
    provider: string,
    results: Array<{
      name: string;
      callId: string;
      result: string;
      args: Record<string, unknown>;
    }>,
  ): Array<Record<string, unknown>> {
    const getResultContent = (tr: { result: string }): string => {
      try {
        const parsed = JSON.parse(tr.result);
        return parsed.message || tr.result;
      } catch {
        return tr.result;
      }
    };

    if (provider === "ollama") {
      // Ollama format: arguments must be an OBJECT, no id/type fields, no tool_call_id.
      // Echo the REAL arguments so the model can see what it called with and
      // self-correct across rounds (previously always {}).
      const assistantMsg: Record<string, unknown> = {
        role: "assistant",
        content: "",
        tool_calls: results.map((tr) => ({
          function: { name: tr.name, arguments: tr.args },
        })),
      };

      const toolMsgs = results.map((tr) => ({
        role: "tool",
        content: getResultContent(tr),
      }));

      return [assistantMsg, ...toolMsgs];
    }

    if (provider === "anthropic") {
      // Anthropic format: tool_use blocks in assistant, tool_result blocks in user
      const assistantMsg: Record<string, unknown> = {
        role: "assistant",
        content: results.map((tr) => ({
          type: "tool_use",
          id: tr.callId,
          name: tr.name,
          input: tr.args,
        })),
      };

      const userMsg: Record<string, unknown> = {
        role: "user",
        content: results.map((tr) => ({
          type: "tool_result",
          tool_use_id: tr.callId,
          content: getResultContent(tr),
        })),
      };

      return [assistantMsg, userMsg];
    }

    // OpenAI format (default): arguments as JSON string, tool_call_id required
    const assistantMsg: Record<string, unknown> = {
      role: "assistant",
      content: null,
      tool_calls: results.map((tr) => ({
        id: tr.callId,
        type: "function",
        function: { name: tr.name, arguments: JSON.stringify(tr.args ?? {}) },
      })),
    };

    const toolMsgs = results.map((tr) => ({
      role: "tool",
      tool_call_id: tr.callId,
      content: getResultContent(tr),
    }));

    return [assistantMsg, ...toolMsgs];
  }

  /**
   * Parse JSON commands from response text (fallback for models without tool calling).
   */
  private parseJsonCommands(text: string): ParsedCommand[] {
    const collect = (json: any, into: ParsedCommand[]): void => {
      if (!json) return;
      if (Array.isArray(json.commands)) into.push(...json.commands);
      else if (Array.isArray(json)) into.push(...json);
      else if (json.name) into.push(json);
    };

    // Prefer fenced blocks, then any balanced JSON object found inline.
    const candidates = [
      ...this.extractCodeFences(text),
      ...this.extractBalancedObjects(text),
    ];

    const commands: ParsedCommand[] = [];
    const seen = new Set<string>();
    for (const candidate of candidates) {
      const json = this.tryParseJson(candidate);
      const before = commands.length;
      collect(json, commands);
      // De-duplicate (fences and balanced scan may overlap).
      for (let i = before; i < commands.length; i++) {
        const key = JSON.stringify(commands[i]);
        if (seen.has(key)) {
          commands.splice(i, 1);
          i--;
        } else {
          seen.add(key);
        }
      }
    }

    return commands.filter((c) => c && typeof c.name === "string");
  }

  /**
   * Parse JSON, repairing only STRUCTURAL trailing commas. The old global
   * single-quote→double-quote substitution corrupted any value containing an
   * apostrophe ("King's Landing" → invalid) and is intentionally gone — the
   * Ollama fallback now uses constrained `format: "json"` decoding instead.
   */
  private tryParseJson(str: string): any {
    try {
      return JSON.parse(str);
    } catch {
      try {
        return JSON.parse(str.replace(/,(\s*[}\]])/g, "$1"));
      } catch {
        return null;
      }
    }
  }

  /** Extract the inner text of every ```json fenced block. */
  private extractCodeFences(text: string): string[] {
    const out: string[] = [];
    const regex = /```(?:json)?\s*([\s\S]*?)\s*```/g;
    let match = regex.exec(text);
    while (match !== null) {
      out.push(match[1]);
      match = regex.exec(text);
    }
    return out;
  }

  /**
   * Scan for top-level balanced `{...}` objects, respecting string literals and
   * escapes so braces inside strings don't break the balance count.
   */
  private extractBalancedObjects(text: string): string[] {
    const out: string[] = [];
    let depth = 0;
    let start = -1;
    let inString = false;
    let escaped = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        if (depth === 0) start = i;
        depth++;
      } else if (ch === "}") {
        if (depth > 0) {
          depth--;
          if (depth === 0 && start !== -1) {
            out.push(text.slice(start, i + 1));
            start = -1;
          }
        }
      }
    }
    return out;
  }

  /**
   * Add a system message to the conversation.
   */
  addSystemMessage(content: string): void {
    this.messages.push({
      role: "assistant",
      content,
      timestamp: Date.now(),
    });
    this.saveHistory();
  }
}

// Export singleton instance
export const chatController = new ChatController();
