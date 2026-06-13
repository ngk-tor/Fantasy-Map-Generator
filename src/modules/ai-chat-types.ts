/**
 * @module ai-chat-types
 * @description TypeScript interfaces for the AI chatbot system.
 */

/** Chat message role */
export type MessageRole = "user" | "assistant" | "system";

/** Chat message structure */
export interface ChatMessage {
  role: MessageRole;
  content: string;
  timestamp?: number;
  /** Tool calls from the assistant */
  tool_calls?: ToolCall[];
  /** Tool call result */
  tool_call_id?: string;
}

/** Tool call from LLM */
export interface ToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

/** Tool definition for Ollama/OpenAI */
export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, ToolParameter>;
      required?: string[];
    };
  };
}

/** Tool parameter definition */
export interface ToolParameter {
  type: "string" | "number" | "boolean" | "array";
  description: string;
  enum?: string[];
  items?: { type: string };
  /**
   * When true, the parameter is excluded from the generated `required` list.
   * Preferred over the legacy "optional" description-substring heuristic.
   */
  optional?: boolean;
}

/** Command parsed from LLM response (JSON fallback) */
export interface ParsedCommand {
  name: string;
  params: Record<string, unknown>;
}

/** Command execution result */
export interface CommandResult {
  success: boolean;
  message: string;
  data?: unknown;
  requiresConfirmation?: boolean;
  confirmationMessage?: string;
  /**
   * Set when a command could not act because a symbolic reference was
   * ambiguous or unresolved. The controller relays the message so the model
   * can ask the user / retry on the next round rather than guessing.
   */
  needsClarification?: boolean;
}

/** Command definition */
export interface CommandDefinition {
  name: string;
  description: string;
  parameters: Record<string, ToolParameter>;
  requiresConfirmation: boolean;
  execute: (
    params: Record<string, unknown>,
  ) => Promise<CommandResult> | CommandResult;
}

/** Chat configuration */
export interface ChatConfig {
  provider: string;
  modelName: string;
  temperature?: number;
  baseUrl?: string;
  apiKey?: string;
}

/** Map context summary for LLM */
export interface MapContext {
  statesCount: number;
  burgsCount: number;
  culturesCount: number;
  religionsCount: number;
  riversCount: number;
  largestState?: { name: string; burgsCount: number };
  mapSeed: string;
  mapWidth: number;
  mapHeight: number;
}

/** Ollama chat request */
export interface OllamaChatRequest {
  modelName: string;
  messages: ChatMessage[];
  tools?: ToolDefinition[];
  onContent: (content: string) => void;
  onToolCall?: (toolCall: ToolCall) => Promise<string>;
  onError?: (error: Error) => void;
  onDone?: () => void;
}

/** Ollama chat response chunk (streaming) */
export interface OllamaChatChunk {
  model: string;
  created_at: string;
  message: {
    role: "assistant";
    content: string;
    tool_calls?: ToolCall[];
  };
  done: boolean;
  done_reason?: string;
}

/** Chat UI state */
export interface ChatUIState {
  isOpen: boolean;
  isLoading: boolean;
  messages: ChatMessage[];
  pendingConfirmation?: {
    command: ParsedCommand;
    message: string;
  };
}

/** User Intent Categories */
export type UserIntent =
  | "generation" // create, generate, new map
  | "query" // what, describe, list
  | "modification" // rename, add, remove, change
  | "navigation" // show, zoom, toggle
  | "general"; // fallback

/** Model Profile (Context Size & Capabilities) */
export type ModelProfile = "small" | "medium" | "large";

/** Provider Configuration */
export interface ProviderConfig {
  id: string;
  name: string;
  endpoint: string;
  requiresKey: boolean;
  defaultModel: string;
  supportsImages: boolean;
}

/** Spatial Summary Data */
export interface SpatialSummary {
  quadrants: {
    nw: string;
    ne: string;
    sw: string;
    se: string;
  };
  biomes: Record<string, number>; // percentage
  landWaterRatio: number; // percentage land
  majorFeatures: string[];
}
