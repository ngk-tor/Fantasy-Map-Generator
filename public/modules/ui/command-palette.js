// Command Palette (Ctrl+K / Cmd+K)
// Fuzzy search across all tools, layers, editors, and actions

(function () {
  "use strict";

  let isOpen = false;
  let selectedIndex = 0;
  let filteredCommands = [];

  // Command registry
  const commands = [];

  function buildRegistry() {
    commands.length = 0;

    // Layer toggles
    const layers = document.querySelectorAll("#mapLayers li");
    layers.forEach(li => {
      commands.push({
        label: `Toggle ${li.textContent.trim()}`,
        category: "Layer",
        shortcut: li.dataset.shortcut || "",
        action: () => li.click()
      });
    });

    // Tool buttons
    const toolGrids = document.querySelectorAll("#toolsContent .grid button");
    toolGrids.forEach(btn => {
      const text = btn.textContent.trim();
      if (text) {
        commands.push({
          label: text,
          category: "Tool",
          shortcut: "",
          action: () => btn.click()
        });
      }
    });

    // Tab navigation
    ["layers", "style", "options", "tools", "about"].forEach(tab => {
      commands.push({
        label: `Open ${tab.charAt(0).toUpperCase() + tab.slice(1)} panel`,
        category: "Navigation",
        shortcut: "",
        action: () => {
          if (window.iconRail) window.iconRail.openPanel(tab);
        }
      });
    });

    // Core actions
    commands.push(
      {
        label: "New Map",
        category: "Action",
        shortcut: "F2",
        action: () => typeof regeneratePrompt === "function" && regeneratePrompt()
      },
      {
        label: "Save Map",
        category: "Action",
        shortcut: "Ctrl+S",
        action: () => document.getElementById("saveButton")?.click()
      },
      {
        label: "Load Map",
        category: "Action",
        shortcut: "",
        action: () => document.getElementById("loadButton")?.click()
      },
      {
        label: "Export Map",
        category: "Action",
        shortcut: "",
        action: () => document.getElementById("exportButton")?.click()
      },
      {
        label: "Reset Zoom",
        category: "Action",
        shortcut: "0",
        action: () => typeof resetZoom === "function" && resetZoom()
      },
      {
        label: "Zoom In",
        category: "Action",
        shortcut: "+",
        action: () => typeof zoom === "function" && zoom(1)
      },
      {
        label: "Zoom Out",
        category: "Action",
        shortcut: "-",
        action: () => typeof zoom === "function" && zoom(-1)
      }
    );
  }

  function fuzzyMatch(query, text) {
    query = query.toLowerCase();
    text = text.toLowerCase();
    if (text.includes(query)) return true;

    let qi = 0;
    for (let ti = 0; ti < text.length && qi < query.length; ti++) {
      if (text[ti] === query[qi]) qi++;
    }
    return qi === query.length;
  }

  function scoreMatch(query, text) {
    query = query.toLowerCase();
    text = text.toLowerCase();
    if (text === query) return 100;
    if (text.startsWith(query)) return 80;
    if (text.includes(query)) return 60;
    return 40; // fuzzy match
  }

  function open() {
    if (isOpen) return;

    buildRegistry();

    const el = document.getElementById("commandPalette");
    const input = document.getElementById("paletteInput");
    if (!el || !input) return;

    el.style.display = "";
    input.value = "";
    input.focus();
    isOpen = true;
    selectedIndex = 0;

    renderResults("");

    // Click backdrop to close
    el.querySelector(".palette-backdrop").addEventListener("click", close, {once: true});
  }

  function close() {
    const el = document.getElementById("commandPalette");
    if (el) el.style.display = "none";
    isOpen = false;
    selectedIndex = 0;
  }

  function renderResults(query) {
    const container = document.getElementById("paletteResults");
    if (!container) return;

    if (!query) {
      filteredCommands = commands.slice(0, 12);
    } else {
      filteredCommands = commands
        .filter(cmd => fuzzyMatch(query, cmd.label) || fuzzyMatch(query, cmd.category))
        .sort((a, b) => scoreMatch(query, b.label) - scoreMatch(query, a.label))
        .slice(0, 12);
    }

    if (filteredCommands.length === 0) {
      container.innerHTML = '<div class="palette-empty">No commands found</div>';
      return;
    }

    container.innerHTML = filteredCommands.map((cmd, i) => `
      <div class="palette-result ${i === selectedIndex ? 'selected' : ''}" data-index="${i}">
        <div>
          <span class="palette-result-label">${cmd.label}</span>
          <span class="palette-result-category"> &middot; ${cmd.category}</span>
        </div>
        ${cmd.shortcut ? `<span class="palette-result-shortcut">${cmd.shortcut}</span>` : ''}
      </div>
    `).join("");

    // Click to execute
    container.querySelectorAll(".palette-result").forEach(el => {
      el.addEventListener("click", () => {
        const idx = parseInt(el.dataset.index);
        executeCommand(idx);
      });
    });
  }

  function executeCommand(index) {
    const cmd = filteredCommands[index];
    if (cmd) {
      close();
      cmd.action();
    }
  }

  function handleKeydown(e) {
    if (!isOpen) return;

    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      selectedIndex = Math.min(selectedIndex + 1, filteredCommands.length - 1);
      renderResults(document.getElementById("paletteInput")?.value || "");
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      selectedIndex = Math.max(selectedIndex - 1, 0);
      renderResults(document.getElementById("paletteInput")?.value || "");
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      executeCommand(selectedIndex);
      return;
    }
  }

  // Initialize
  function init() {
    // Global keyboard shortcut
    document.addEventListener("keydown", e => {
      // Ctrl+K / Cmd+K to open
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        if (isOpen) close();
        else open();
        return;
      }

      handleKeydown(e);
    });

    // Input filtering
    const input = document.getElementById("paletteInput");
    if (input) {
      input.addEventListener("input", () => {
        selectedIndex = 0;
        renderResults(input.value);
      });
    }
  }

  // Public API
  window.commandPalette = {open, close};

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    setTimeout(init, 200);
  }
})();
