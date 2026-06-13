"use strict";

const PROVIDERS = {
  openai: {
    keyLink: "https://platform.openai.com/account/api-keys",
    generate: generateWithOpenAI,
    chat: chatWithOpenAI
  },
  anthropic: {
    keyLink: "https://console.anthropic.com/account/keys",
    generate: generateWithAnthropic,
    chat: chatWithAnthropic
  },
  ollama: {
    keyLink: "https://github.com/Azgaar/Fantasy-Map-Generator/wiki/Ollama-text-generation",
    generate: generateWithOllama,
    chat: chatWithOllama
  }
};

const DEFAULT_MODEL = "gpt-4o-mini";

const MODELS = {
  "gpt-4o-mini": "openai",
  "chatgpt-4o-latest": "openai",
  "gpt-4o": "openai",
  "gpt-4-turbo": "openai",
  "o3-mini": "openai",
  "claude-3-5-sonnet-latest": "anthropic",
  "claude-3-opus-latest": "anthropic",
  "ollama (local models)": "ollama"
};

const SYSTEM_MESSAGE = "I'm working on my fantasy map.";

async function generateWithOpenAI({key, model, prompt, temperature, onContent}) {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${key}`
  };

  const messages = [
    {role: "system", content: SYSTEM_MESSAGE},
    {role: "user", content: prompt}
  ];

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers,
    body: JSON.stringify({model, messages, temperature, stream: true})
  });

  const getContent = json => {
    const content = json.choices?.[0]?.delta?.content;
    if (content) onContent(content);
  };

  await handleStream(response, getContent);
}

async function generateWithAnthropic({key, model, prompt, temperature, onContent}) {
  const headers = {
    "Content-Type": "application/json",
    "x-api-key": key,
    "anthropic-version": "2023-06-01",
    "anthropic-dangerous-direct-browser-access": "true"
  };

  const messages = [{role: "user", content: prompt}];

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers,
    body: JSON.stringify({model, system: SYSTEM_MESSAGE, messages, temperature, max_tokens: 4096, stream: true})
  });

  const getContent = json => {
    const content = json.delta?.text;
    if (content) onContent(content);
  };

  await handleStream(response, getContent);
}

async function generateWithOllama({key, model, prompt, temperature, onContent}) {
  const ollamaModelName = key; // for Ollama, 'key' is the actual model name entered by the user

  const response = await fetch("http://localhost:11434/api/generate", {
    method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify({
      model: ollamaModelName,
      prompt,
      system: SYSTEM_MESSAGE,
      options: {temperature},
      stream: true
    })
  });

  const getContent = json => {
    if (json.response) onContent(json.response);
  };

  await handleStream(response, getContent);
}

async function handleStream(response, getContent) {
  if (!response.ok) {
    let errorMessage = `Failed to generate (${response.status} ${response.statusText})`;
    try {
      const json = await response.json();
      errorMessage = json.error?.message || json.error || errorMessage;
    } catch {}
    throw new Error(errorMessage);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const {done, value} = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, {stream: true});
    const lines = buffer.split("\n");

    for (let i = 0; i < lines.length - 1; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (line === "data: [DONE]") break;

      try {
        const parsed = line.startsWith("data: ") ? JSON.parse(line.slice(6)) : JSON.parse(line);
        getContent(parsed);
      } catch (error) {
        ERROR && console.error("Failed to parse line:", line, error);
      }
    }

    buffer = lines.at(-1);
  }
}

/**
 * Chat with OpenAI (or compatible) with tool calling.
 */
async function chatWithOpenAI({modelName, messages, tools, apiKey, baseUrl, onContent, onToolCall, onError, onDone}) {
  const url = baseUrl || "https://api.openai.com/v1/chat/completions";
  const headers = {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${apiKey}`
  };

  const body = {
    model: modelName,
    messages,
    stream: true
  };

  if (tools && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = "auto";
  }

  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error?.message || `OpenAI request failed: ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let toolCallBuffer = {}; // Map of index -> partial tool call

    while (true) {
      const {done, value} = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, {stream: true});
      const lines = buffer.split("\n");

      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        if (line === "data: [DONE]") break;
        if (!line.startsWith("data: ")) continue;

        try {
          const json = JSON.parse(line.slice(6));
          const delta = json.choices?.[0]?.delta;
          
          if (!delta) continue;

          // Content
          if (delta.content) {
            onContent(delta.content);
          }

          // Tool calls
          if (delta.tool_calls) {
            for (const tc of delta.tool_calls) {
              const idx = tc.index;
              if (!toolCallBuffer[idx]) {
                toolCallBuffer[idx] = { id: "", function: { name: "", arguments: "" } };
              }
              
              if (tc.id) toolCallBuffer[idx].id = tc.id;
              if (tc.function?.name) toolCallBuffer[idx].function.name += tc.function.name;
              if (tc.function?.arguments) toolCallBuffer[idx].function.arguments += tc.function.arguments;
            }
          }
        } catch (e) {
          console.error("Error parsing OpenAI stream:", e);
        }
      }
      buffer = lines.at(-1);
    }

    // Process completed tool calls
    const collectedToolCalls = [];
    if (onToolCall && Object.keys(toolCallBuffer).length > 0) {
      for (const idx in toolCallBuffer) {
        const tc = toolCallBuffer[idx];
        const toolCall = {
          id: tc.id,
          type: "function",
          function: {
            name: tc.function.name,
            arguments: tc.function.arguments // string, to be parsed by controller
          }
        };
        collectedToolCalls.push(toolCall);
        await onToolCall(toolCall);
      }
    }

    return {toolCalls: collectedToolCalls};

  } catch (err) {
    if (onError) onError(err);
    return {toolCalls: []};
  } finally {
    if (onDone) onDone();
  }
}

/**
 * Chat with Anthropic with tool calling.
 */
async function chatWithAnthropic({modelName, messages, tools, apiKey, onContent, onToolCall, onError, onDone}) {
  const headers = {
    "Content-Type": "application/json",
    "x-api-key": apiKey,
    "anthropic-version": "2023-06-01",
    "anthropic-dangerous-direct-browser-access": "true"
  };

  // Anthropic tools format is slightly different
  const anthropicTools = tools?.map(t => ({
    name: t.function.name,
    description: t.function.description,
    input_schema: t.function.parameters
  }));

  const body = {
    model: modelName,
    messages: messages.filter(m => m.role !== "system"), // System goes in top-level field
    system: messages.find(m => m.role === "system")?.content || "",
    max_tokens: 4096,
    stream: true
  };

  if (anthropicTools && anthropicTools.length > 0) {
    body.tools = anthropicTools;
  }

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers,
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error?.message || `Anthropic request failed: ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let currentToolCall = null;
    const collectedToolCalls = [];

    while (true) {
      const {done, value} = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, {stream: true});
      const lines = buffer.split("\n");

      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i].trim();
        if (!line || !line.startsWith("data: ")) continue;

        try {
          const json = JSON.parse(line.slice(6));
          
          if (json.type === "content_block_delta" && json.delta?.type === "text_delta") {
            onContent(json.delta.text);
          }
          
          if (json.type === "content_block_start" && json.content_block?.type === "tool_use") {
            currentToolCall = {
              id: json.content_block.id,
              name: json.content_block.name,
              args: ""
            };
          }
          
          if (json.type === "content_block_delta" && json.delta?.type === "input_json_delta") {
            if (currentToolCall) {
              currentToolCall.args += json.delta.partial_json;
            }
          }
          
          if (json.type === "content_block_stop" && currentToolCall) {
            const tc = {
              id: currentToolCall.id,
              type: "function",
              function: {
                name: currentToolCall.name,
                arguments: currentToolCall.args // JSON string
              }
            };
            collectedToolCalls.push(tc);
            if (onToolCall) {
              await onToolCall(tc);
            }
            currentToolCall = null;
          }

        } catch (e) {
          console.error("Error parsing Anthropic stream:", e);
        }
      }
      buffer = lines.at(-1);
    }

    return {toolCalls: collectedToolCalls};

  } catch (err) {
    if (onError) onError(err);
    return {toolCalls: []};
  } finally {
    if (onDone) onDone();
  }
}

/**
 * Chat with Ollama using the /api/chat endpoint with tool calling support.
 */
async function chatWithOllama({modelName, messages, tools, onContent, onToolCall, onError, onDone}) {
  // Internal function to make the chat request
  async function makeRequest(includeTools) {
    const body = {
      model: modelName,
      messages,
      stream: true,
      // Deterministic decoding measurably reduces malformed tool calls on 7-8B
      // local models. ChatConfig.temperature was previously dead.
      options: {temperature: 0}
    };

    // Add tools if provided and requested (for models that support tool calling)
    if (includeTools && tools && tools.length > 0) {
      body.tools = tools;
    } else if (tools && tools.length > 0) {
      // Tool-less fallback path: constrain decoding to JSON so the model emits a
      // parseable {"commands": [...]} envelope instead of free prose.
      body.format = "json";
    }

    const response = await fetch("http://localhost:11434/api/chat", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(body)
    });

    return response;
  }

  let response;
  let toolsSupported = true;

  try {
    // First, try with tools if provided
    response = await makeRequest(true);

    // Check if the model doesn't support tools
    if (!response.ok && response.status === 400) {
      const errorData = await response.clone().json().catch(() => ({}));
      const errorMessage = errorData.error || "";

      // If the error indicates tools aren't supported, retry without tools
      if (errorMessage.includes("does not support tools") || errorMessage.includes("tool")) {
        toolsSupported = false;
        response = await makeRequest(false);
      }
    }
  } catch (error) {
    const err = new Error(`Failed to connect to Ollama at localhost:11434. Make sure Ollama is running.`);
    if (onError) onError(err);
    throw err;
  }

  if (!response.ok) {
    let errorMessage = `Ollama request failed (${response.status} ${response.statusText})`;
    try {
      const json = await response.json();
      errorMessage = json.error || errorMessage;
    } catch {}
    const err = new Error(errorMessage);
    if (onError) onError(err);
    throw err;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let accumulatedToolCalls = [];
  let chunkCount = 0;
  let contentLength = 0;

  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, {stream: true});
      const lines = buffer.split("\n");

      for (let i = 0; i < lines.length - 1; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        try {
          const parsed = JSON.parse(line);
          const message = parsed.message;
          chunkCount++;

          if (message) {
            // Handle content
            if (message.content) {
              contentLength += message.content.length;
              onContent(message.content);
            }

            // Handle tool calls (native Ollama tool calling)
            if (toolsSupported && message.tool_calls && message.tool_calls.length > 0) {
              for (const toolCall of message.tool_calls) {
                // Normalize arguments to string if object (Ollama returns object)
                if (typeof toolCall.function.arguments === "object") {
                  toolCall.function.arguments = JSON.stringify(toolCall.function.arguments);
                }
                accumulatedToolCalls.push(toolCall);
              }
            }
          }

          // Check if stream is done
          if (parsed.done) {
            // Process any accumulated tool calls
            if (accumulatedToolCalls.length > 0 && onToolCall) {
              for (const toolCall of accumulatedToolCalls) {
                try {
                  await onToolCall(toolCall);
                  // Tool results are handled by the caller
                } catch (toolError) {
                  ERROR && console.error("Tool call failed:", toolError);
                }
              }
            }
          }
        } catch (parseError) {
          ERROR && console.error("Failed to parse Ollama response line:", line, parseError);
        }
      }

      buffer = lines.at(-1);
    }
  } finally {
    if (onDone) onDone();
  }

  return {toolCalls: accumulatedToolCalls, toolsSupported};
}

/**
 * Generic chat function that delegates to the appropriate provider.
 */
async function chatWithAI({provider, modelName, apiKey, baseUrl, messages, tools, onContent, onToolCall, onError, onDone}) {
  const providerKey = provider || "ollama";
  
  let result;
  if (providerKey === "openai") {
    result = await chatWithOpenAI({modelName, messages, tools, apiKey, baseUrl, onContent, onToolCall, onError, onDone});
  } else if (providerKey === "anthropic") {
    result = await chatWithAnthropic({modelName, messages, tools, apiKey, onContent, onToolCall, onError, onDone});
  } else {
    // Default to Ollama
    result = await chatWithOllama({modelName, messages, tools, onContent, onToolCall, onError, onDone});
  }

  return result;
}

function generateWithAi(defaultPrompt, onApply) {
  updateValues();

  $("#aiGenerator").dialog({
    title: "AI Text Generator",
    position: {my: "center", at: "center", of: "svg"},
    resizable: false,
    buttons: {
      Generate: function (e) {
        generate(e.target);
      },
      Apply: function () {
        const result = byId("aiGeneratorResult").value;
        if (!result) return tip("No result to apply", true, "error", 4000);
        onApply(result);
        $(this).dialog("close");
      },
      Close: function () {
        $(this).dialog("close");
      }
    }
  });

  if (modules.generateWithAi) return;
  modules.generateWithAi = true;

  byId("aiGeneratorKeyHelp").on("click", function (e) {
    const model = byId("aiGeneratorModel").value;
    const provider = MODELS[model];
    openURL(PROVIDERS[provider].keyLink);
  });

  function updateValues() {
    byId("aiGeneratorResult").value = "";
    byId("aiGeneratorPrompt").value = defaultPrompt;
    byId("aiGeneratorTemperature").value = localStorage.getItem("fmg-ai-temperature") || "1";

    const select = byId("aiGeneratorModel");
    select.options.length = 0;
    Object.keys(MODELS).forEach(model => select.options.add(new Option(model, model)));
    select.value = localStorage.getItem("fmg-ai-model");
    if (!select.value || !MODELS[select.value]) select.value = DEFAULT_MODEL;

    const provider = MODELS[select.value];
    byId("aiGeneratorKey").value = localStorage.getItem(`fmg-ai-kl-${provider}`) || "";
  }

  async function generate(button) {
    const key = byId("aiGeneratorKey").value;
    if (!key) return tip("Please enter an API key", true, "error", 4000);

    const model = byId("aiGeneratorModel").value;
    if (!model) return tip("Please select a model", true, "error", 4000);
    localStorage.setItem("fmg-ai-model", model);

    const provider = MODELS[model];
    localStorage.setItem(`fmg-ai-kl-${provider}`, key);

    const prompt = byId("aiGeneratorPrompt").value;
    if (!prompt) return tip("Please enter a prompt", true, "error", 4000);

    const temperature = byId("aiGeneratorTemperature").valueAsNumber;
    if (isNaN(temperature)) return tip("Temperature must be a number", true, "error", 4000);
    localStorage.setItem("fmg-ai-temperature", temperature);

    try {
      button.disabled = true;
      const resultArea = byId("aiGeneratorResult");
      resultArea.disabled = true;
      resultArea.value = "";
      const onContent = content => (resultArea.value += content);

      await PROVIDERS[provider].generate({key, model, prompt, temperature, onContent});
    } catch (error) {
      return tip(error.message, true, "error", 4000);
    } finally {
      button.disabled = false;
      byId("aiGeneratorResult").disabled = false;
    }
  }
}

// Expose chatWithAI globally
window.chatWithAI = chatWithAI;
window.chatWithOllama = chatWithOllama; // Keep for compatibility
