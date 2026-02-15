/**
 * @module ai-chat
 * @description Main AI chatbot module for Fantasy Map Generator.
 *
 * Provides a conversational interface for users to create and modify
 * fantasy maps using natural language with Ollama (local models)
 * or cloud providers (OpenAI, Anthropic).
 *
 * @example
 * // Open the chat dialog
 * AiChat.open();
 *
 * // Close the chat dialog
 * AiChat.close();
 */

import { byId } from "../utils";
import { chatController } from "./ai-chat-controller";
import type { CommandResult, ParsedCommand } from "./ai-chat-types";

declare global {
  var AiChat: AiChatModule;
  function confirmationDialog(options: {
    title: string;
    message: string;
    confirm: string;
    onConfirm: () => void;
    onCancel?: () => void;
  }): void;
}

/** Ollama model info from /api/tags */
interface OllamaModel {
  name: string;
  modified_at: string;
  size: number;
}

/**
 * AI Chat module class.
 */
class AiChatModule {
  private isInitialized = false;
  private pendingConfirmation: {
    command: ParsedCommand;
    message: string;
  } | null = null;
  private availableModels: OllamaModel[] = [];

  /**
   * Initialize the chat UI and event handlers.
   */
  init(): void {
    if (this.isInitialized) return;
    this.isInitialized = true;

    // Inject UI elements for provider configuration
    this.injectProviderUI();

    // Set up event handlers
    this.setupEventHandlers();

    // Render existing messages
    this.renderMessages();
  }

  /**
   * Inject provider configuration UI into the settings area.
   */
  private injectProviderUI(): void {
    const settingsDetails = document.querySelector("#aiChatbot details");
    if (!settingsDetails) return;

    // Create container for new settings if it doesn't exist
    let providerContainer = byId("aiChatProviderSettings");
    if (!providerContainer) {
      providerContainer = document.createElement("div");
      providerContainer.id = "aiChatProviderSettings";
      providerContainer.style.marginTop = "10px";
      providerContainer.style.display = "flex";
      providerContainer.style.flexDirection = "column";
      providerContainer.style.gap = "5px";
      
      // Insert after the existing model selector but before clear button
      const modelSelect = byId("aiChatModel");
      if (modelSelect && modelSelect.parentNode) {
        modelSelect.parentNode.insertBefore(providerContainer, modelSelect);
      } else {
        settingsDetails.appendChild(providerContainer);
      }
    }

    // Provider Selector
    if (!byId("aiChatProvider")) {
      const row = document.createElement("div");
      row.innerHTML = `
        <label for="aiChatProvider" style="display:inline-block;width:80px">Provider:</label>
        <select id="aiChatProvider" style="width:calc(100% - 90px)">
          <option value="ollama">Ollama (Local)</option>
          <option value="openai">OpenAI / Compatible</option>
          <option value="anthropic">Anthropic</option>
        </select>
      `;
      providerContainer.appendChild(row);
    }

    // API Key Input
    if (!byId("aiChatApiKey")) {
      const row = document.createElement("div");
      row.id = "aiChatApiKeyRow";
      row.style.display = "none";
      row.innerHTML = `
        <label for="aiChatApiKey" style="display:inline-block;width:80px">API Key:</label>
        <input type="password" id="aiChatApiKey" placeholder="sk-..." style="width:calc(100% - 90px)">
      `;
      providerContainer.appendChild(row);
    }

    // Base URL Input
    if (!byId("aiChatBaseUrl")) {
      const row = document.createElement("div");
      row.id = "aiChatBaseUrlRow";
      row.style.display = "none";
      row.innerHTML = `
        <label for="aiChatBaseUrl" style="display:inline-block;width:80px">Base URL:</label>
        <input type="text" id="aiChatBaseUrl" placeholder="https://api.openai.com/v1" style="width:calc(100% - 90px)">
      `;
      providerContainer.appendChild(row);
    }

    // Model Input (Text fallback for non-Ollama)
    if (!byId("aiChatModelInput")) {
      const row = document.createElement("div");
      row.id = "aiChatModelInputRow";
      row.style.display = "none";
      row.innerHTML = `
        <label for="aiChatModelInput" style="display:inline-block;width:80px">Model:</label>
        <input type="text" id="aiChatModelInput" placeholder="gpt-4o" style="width:calc(100% - 90px)">
      `;
      providerContainer.appendChild(row);
    }

    // Move existing model select to container
    const modelSelect = byId("aiChatModel");
    const refreshBtn = byId("aiChatRefreshModels");
    if (modelSelect && refreshBtn) {
      const row = document.createElement("div");
      row.id = "aiChatOllamaModelRow";
      row.innerHTML = `<label for="aiChatModel" style="display:inline-block;width:80px">Model:</label>`;
      row.appendChild(modelSelect);
      row.appendChild(refreshBtn);
      providerContainer.appendChild(row);
    }
  }

  /**
   * Update UI visibility based on selected provider.
   */
  private updateProviderUI(): void {
    const providerSelect = byId("aiChatProvider") as HTMLSelectElement;
    const provider = providerSelect ? providerSelect.value : "ollama";
    
    const ollamaRow = byId("aiChatOllamaModelRow");
    const modelInputRow = byId("aiChatModelInputRow");
    const apiKeyRow = byId("aiChatApiKeyRow");
    const baseUrlRow = byId("aiChatBaseUrlRow");

    if (ollamaRow) ollamaRow.style.display = provider === "ollama" ? "block" : "none";
    if (modelInputRow) modelInputRow.style.display = provider !== "ollama" ? "block" : "none";
    if (apiKeyRow) apiKeyRow.style.display = provider !== "ollama" ? "block" : "none";
    
    // Base URL only for OpenAI (custom endpoints)
    if (baseUrlRow) baseUrlRow.style.display = provider === "openai" ? "block" : "none";

    // Restore config values
    const config = chatController.getConfig();
    if (config.provider !== provider) {
      // Provider changed via UI, don't overwrite config yet
    } else {
      const apiKeyInput = byId("aiChatApiKey") as HTMLInputElement;
      const baseUrlInput = byId("aiChatBaseUrl") as HTMLInputElement;
      const modelInput = byId("aiChatModelInput") as HTMLInputElement;

      if (apiKeyInput && config.apiKey) apiKeyInput.value = config.apiKey;
      if (baseUrlInput && config.baseUrl) baseUrlInput.value = config.baseUrl;
      if (modelInput && config.modelName) modelInput.value = config.modelName;
    }
  }

  /**
   * Fetch available models from Ollama.
   */
  private async fetchAvailableModels(): Promise<OllamaModel[]> {
    try {
      const response = await fetch("http://localhost:11434/api/tags");
      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.status}`);
      }
      const data = await response.json();
      return data.models || [];
    } catch (error) {
      console.error("Failed to fetch Ollama models:", error);
      return [];
    }
  }

  /**
   * Populate the model dropdown with available models.
   */
  private async populateModelDropdown(): Promise<void> {
    const modelSelect = byId("aiChatModel") as HTMLSelectElement;
    if (!modelSelect) return;

    // Show loading state
    modelSelect.innerHTML = '<option value="">Loading models...</option>';
    modelSelect.disabled = true;

    // Fetch models
    this.availableModels = await this.fetchAvailableModels();

    // Clear and populate
    modelSelect.innerHTML = "";

    if (this.availableModels.length === 0) {
      modelSelect.innerHTML =
        '<option value="">No models found - is Ollama running?</option>';
      modelSelect.disabled = true;
      return;
    }

    // Add models to dropdown
    for (const model of this.availableModels) {
      const option = document.createElement("option");
      option.value = model.name;
      // Format size for display (convert bytes to GB)
      const sizeGB = (model.size / 1024 / 1024 / 1024).toFixed(1);
      option.textContent = `${model.name} (${sizeGB}GB)`;
      modelSelect.appendChild(option);
    }

    modelSelect.disabled = false;

    // Restore saved model selection if available
    const config = chatController.getConfig();
    if (config.provider === "ollama" && config.modelName && this.availableModels.some((m) => m.name === config.modelName)) {
      modelSelect.value = config.modelName;
    } else if (this.availableModels.length > 0) {
      // Select first model and save it
      modelSelect.value = this.availableModels[0].name;
      chatController.setConfig({ modelName: this.availableModels[0].name });
    }
  }

  /**
   * Set up event handlers for the chat UI.
   */
  private setupEventHandlers(): void {
    const sendButton = byId("aiChatSend");
    const promptInput = byId("aiChatPrompt") as HTMLTextAreaElement;
    const modelSelect = byId("aiChatModel") as HTMLSelectElement;
    const refreshModelsButton = byId("aiChatRefreshModels");
    const clearButton = byId("aiChatClear");
    
    // New UI elements
    const providerSelect = byId("aiChatProvider") as HTMLSelectElement;
    const apiKeyInput = byId("aiChatApiKey") as HTMLInputElement;
    const baseUrlInput = byId("aiChatBaseUrl") as HTMLInputElement;
    const modelInput = byId("aiChatModelInput") as HTMLInputElement;

    if (sendButton) {
      // Remove old listeners (not easily possible, assume fresh init or idempotent)
      // Ideally we'd use .onclick = ... to replace, but strict event listeners are safer
      // We'll just add new ones and rely on UI state
      const newBtn = sendButton.cloneNode(true);
      if (sendButton.parentNode) sendButton.parentNode.replaceChild(newBtn, sendButton);
      newBtn.addEventListener("click", () => this.handleSend());
    }

    if (promptInput) {
      // Re-attaching logic for enter key
      const newInput = promptInput.cloneNode(true);
      if (promptInput.parentNode) promptInput.parentNode.replaceChild(newInput, promptInput);
      newInput.addEventListener("keydown", (e: Event) => {
        const ke = e as KeyboardEvent;
        // Send on Enter (without Shift)
        if (ke.key === "Enter" && !ke.shiftKey) {
          ke.preventDefault();
          this.handleSend();
        }
      });
    }

    // Provider change
    if (providerSelect) {
      providerSelect.addEventListener("change", () => {
        this.updateProviderUI();
        const provider = providerSelect.value;
        chatController.setConfig({ provider });
        
        // If switching to Ollama, refresh models
        if (provider === "ollama") {
          this.populateModelDropdown();
        }
      });
    }

    // Config inputs change
    const updateConfig = () => {
      chatController.setConfig({
        apiKey: apiKeyInput?.value,
        baseUrl: baseUrlInput?.value,
        modelName: modelInput?.value
      });
    };

    if (apiKeyInput) apiKeyInput.addEventListener("change", updateConfig);
    if (baseUrlInput) baseUrlInput.addEventListener("change", updateConfig);
    if (modelInput) modelInput.addEventListener("change", updateConfig);

    if (modelSelect) {
      modelSelect.addEventListener("change", () => {
        if (providerSelect?.value === "ollama") {
          chatController.setConfig({ modelName: modelSelect.value });
        }
      });
    }

    if (refreshModelsButton) {
      refreshModelsButton.addEventListener("click", () => {
        this.populateModelDropdown();
      });
    }

    if (clearButton) {
      clearButton.addEventListener("click", () => this.clearChat());
    }
  }

  /**
   * Handle sending a message.
   */
  private async handleSend(): Promise<void> {
    const promptInput = byId("aiChatPrompt") as HTMLTextAreaElement;
    const userMessage = promptInput?.value?.trim();

    if (!userMessage) return;

    // Validate config
    const config = chatController.getConfig();
    const providerSelect = byId("aiChatProvider") as HTMLSelectElement;
    const provider = providerSelect ? providerSelect.value : config.provider;
    
    let modelName = config.modelName;
    if (provider === "ollama") {
      const modelSelect = byId("aiChatModel") as HTMLSelectElement;
      modelName = modelSelect?.value;
    } else {
      const modelInput = byId("aiChatModelInput") as HTMLInputElement;
      modelName = modelInput?.value;
    }

    if (!modelName) {
      tip("Please select or enter a model name", true, "error");
      return;
    }

    // Ensure controller has latest config
    chatController.setConfig({
      provider,
      modelName,
      apiKey: (byId("aiChatApiKey") as HTMLInputElement)?.value,
      baseUrl: (byId("aiChatBaseUrl") as HTMLInputElement)?.value
    });

    // Clear input
    promptInput.value = "";

    // Add user message to display
    this.appendMessage("user", userMessage);

    // Create assistant message container for streaming
    const assistantContainer = this.appendMessage("assistant", "");
    const contentSpan = assistantContainer.querySelector(
      ".chat-message-content",
    );

    // Disable send button
    this.setLoading(true);

    try {
      await chatController.sendMessage(userMessage, {
        onContent: (content) => {
          if (contentSpan) {
            contentSpan.textContent += content;
            this.scrollToBottom();
          }
        },
        onCommandExecuted: (result) => {
          this.appendCommandResult(result);
        },
        onConfirmationNeeded: (command, message) => {
          this.showConfirmation(command, message);
        },
        onError: (error) => {
          if (contentSpan) {
            contentSpan.textContent = `Error: ${error.message}`;
            contentSpan.classList.add("error");
          }
          tip(error.message, true, "error");
        },
        onDone: () => {
          this.setLoading(false);
          this.scrollToBottom();
        },
      });
    } catch (error) {
      this.setLoading(false);
      if (contentSpan && error instanceof Error) {
        contentSpan.textContent = `Error: ${error.message}`;
        contentSpan.classList.add("error");
      }
    }
  }

  /**
   * Append a message to the chat display.
   */
  private appendMessage(
    role: "user" | "assistant",
    content: string,
  ): HTMLElement {
    const messagesContainer = byId("aiChatMessages");
    if (!messagesContainer) {
      const div = document.createElement("div");
      return div;
    }

    const messageDiv = document.createElement("div");
    messageDiv.className = `chat-message chat-message-${role}`;

    const roleLabel = document.createElement("span");
    roleLabel.className = "chat-message-role";
    roleLabel.textContent = role === "user" ? "You" : "Assistant";

    const contentSpan = document.createElement("span");
    contentSpan.className = "chat-message-content";
    contentSpan.textContent = content;

    messageDiv.appendChild(roleLabel);
    messageDiv.appendChild(contentSpan);
    messagesContainer.appendChild(messageDiv);

    this.scrollToBottom();
    return messageDiv;
  }

  /**
   * Append a command result indicator.
   */
  private appendCommandResult(result: CommandResult): void {
    const messagesContainer = byId("aiChatMessages");
    if (!messagesContainer) return;

    const resultDiv = document.createElement("div");
    resultDiv.className = `chat-command-result ${result.success ? "success" : "error"}`;
    resultDiv.textContent = result.success
      ? `✓ ${result.message}`
      : `✗ ${result.message}`;

    messagesContainer.appendChild(resultDiv);
    this.scrollToBottom();
  }

  /**
   * Show confirmation dialog for destructive commands.
   */
  private showConfirmation(command: ParsedCommand, message: string): void {
    this.pendingConfirmation = { command, message };

    // Use the app's confirmation dialog if available
    if (typeof confirmationDialog === "function") {
      confirmationDialog({
        title: "Confirm Action",
        message: `${message}\n\nCommand: ${command.name}`,
        confirm: "Confirm",
        onConfirm: () => this.executeConfirmedCommand(),
        onCancel: () => this.cancelConfirmation(),
      });
    } else {
      // Fallback to native confirm
      const confirmed = confirm(`${message}\n\nCommand: ${command.name}`);
      if (confirmed) {
        this.executeConfirmedCommand();
      } else {
        this.cancelConfirmation();
      }
    }
  }

  /**
   * Execute a confirmed command.
   */
  private async executeConfirmedCommand(): Promise<void> {
    if (!this.pendingConfirmation) return;

    const { command } = this.pendingConfirmation;
    this.pendingConfirmation = null;

    try {
      const result = await chatController.executeConfirmedCommand(command);
      this.appendCommandResult(result);

      // Add result to chat
      chatController.addSystemMessage(
        result.success
          ? `Executed ${command.name}: ${result.message}`
          : `Failed: ${result.message}`,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      this.appendCommandResult({ success: false, message });
    }
  }

  /**
   * Cancel a pending confirmation.
   */
  private cancelConfirmation(): void {
    if (!this.pendingConfirmation) return;

    const { command } = this.pendingConfirmation;
    this.pendingConfirmation = null;

    this.appendCommandResult({
      success: false,
      message: `Cancelled ${command.name}`,
    });

    chatController.addSystemMessage(`User cancelled ${command.name}`);
  }

  /**
   * Render existing messages from history.
   */
  private renderMessages(): void {
    const messagesContainer = byId("aiChatMessages");
    if (!messagesContainer) return;

    messagesContainer.innerHTML = "";

    const messages = chatController.getMessages();
    for (const msg of messages) {
      if (msg.role === "user" || msg.role === "assistant") {
        this.appendMessage(msg.role, msg.content);
      }
    }
  }

  /**
   * Clear the chat history.
   */
  clearChat(): void {
    chatController.clearHistory();
    const messagesContainer = byId("aiChatMessages");
    if (messagesContainer) {
      messagesContainer.innerHTML = "";
    }
    tip("Chat history cleared", false, "info");
  }

  /**
   * Set loading state.
   */
  private setLoading(loading: boolean): void {
    const sendButton = byId("aiChatSend") as HTMLButtonElement;
    const promptInput = byId("aiChatPrompt") as HTMLTextAreaElement;

    if (sendButton) {
      sendButton.disabled = loading;
      sendButton.classList.toggle("loading", loading);
    }

    if (promptInput) {
      promptInput.disabled = loading;
    }
  }

  /**
   * Scroll the messages container to the bottom.
   */
  private scrollToBottom(): void {
    const messagesContainer = byId("aiChatMessages");
    if (messagesContainer) {
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
  }

  /**
   * Open the chat dialog.
   */
  open(): void {
    this.init();

    $("#aiChatbot").dialog({
      title: "AI Map Assistant",
      position: { my: "right bottom", at: "right-10 bottom-10", of: window },
      width: 400,
      height: 500,
      resizable: true,
      classes: { "ui-dialog": "ai-chat-dialog" },
      open: () => {
        this.scrollToBottom();
        
        // Restore config
        const config = chatController.getConfig();
        const providerSelect = byId("aiChatProvider") as HTMLSelectElement;
        if (providerSelect && config.provider) {
          providerSelect.value = config.provider;
          this.updateProviderUI();
        }

        // Load models if Ollama
        if (config.provider === "ollama") {
          this.populateModelDropdown();
        }

        const promptInput = byId("aiChatPrompt") as HTMLTextAreaElement;
        if (promptInput) promptInput.focus();
      },
    });
  }

  /**
   * Close the chat dialog.
   */
  close(): void {
    if ($("#aiChatbot").is(":visible")) {
      $("#aiChatbot").dialog("close");
    }
  }

  /**
   * Toggle the chat dialog.
   */
  toggle(): void {
    if ($("#aiChatbot").is(":visible")) {
      this.close();
    } else {
      this.open();
    }
  }

  /**
   * Cancel the current request.
   */
  cancel(): void {
    chatController.cancel();
    this.setLoading(false);
  }
}

// Create and export singleton
const AiChat = new AiChatModule();

// Register globally
if (typeof window !== "undefined") {
  (window as unknown as { AiChat: AiChatModule }).AiChat = AiChat;
}

export { AiChat };
