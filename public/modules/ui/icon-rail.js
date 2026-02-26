// Icon Rail + Slide-Out Panel Controller
// Manages the new navigation system and bridges to existing tab content

(function () {
  "use strict";

  const PANEL_MAP = {
    layers: {contentId: "layersContent", title: "Layers"},
    style: {contentId: "styleContent", title: "Style"},
    options: {contentId: "optionsContent", title: "Options"},
    tools: {contentId: "toolsContent", title: "Tools"},
    about: {contentId: "aboutContent", title: "About"}
  };

  let currentPanel = null;
  let autoHideTimer = null;

  function init() {
    const rail = document.getElementById("iconRail");
    const slidePanel = document.getElementById("slidePanel");
    const fabContainer = document.getElementById("fabContainer");
    if (!rail || !slidePanel) return;

    // Show new UI elements
    rail.style.display = "";
    if (fabContainer) fabContainer.style.display = "";
    document.body.classList.add("has-icon-rail");

    // Bind rail icon clicks
    rail.querySelectorAll(".rail-icon").forEach(btn => {
      btn.addEventListener("click", () => handleRailClick(btn));
    });

    // Close button
    const closeBtn = slidePanel.querySelector(".panel-close");
    if (closeBtn) closeBtn.addEventListener("click", closePanel);

    // Auto-hide rail on inactivity
    setupAutoHide(rail);

    // AI Chat button (opens dialog directly, not a slide panel)
    const aiChatBtn = document.getElementById("railAiChat");
    if (aiChatBtn) {
      aiChatBtn.addEventListener("click", () => {
        if (typeof AiChat !== "undefined" && AiChat.open) {
          AiChat.open();
        } else {
          tip("AI Chat module not loaded", true, "error", 3000);
        }
      });
    }

    // Open layers panel by default
    const layersBtn = rail.querySelector('[data-panel="layers"]');
    if (layersBtn) handleRailClick(layersBtn);
  }

  function handleRailClick(btn) {
    const panel = btn.dataset.panel;
    const rail = document.getElementById("iconRail");
    const slidePanel = document.getElementById("slidePanel");

    // Toggle off if clicking the already-active panel
    if (currentPanel === panel && slidePanel.classList.contains("open")) {
      closePanel();
      return;
    }

    // Update active state on rail icons
    rail.querySelectorAll(".rail-icon").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");

    // Load panel content
    const config = PANEL_MAP[panel];
    if (config) {
      loadPanelContent(config);
    }

    currentPanel = panel;
    slidePanel.classList.add("open");
  }

  function returnPanelChildren(panelBody) {
    Array.from(panelBody.children).forEach(child => {
      if (child._originalParent) {
        child.style.display = "none";
        child._originalParent.appendChild(child);
      } else {
        panelBody.removeChild(child);
      }
    });
  }

  function loadPanelContent(config) {
    const slidePanel = document.getElementById("slidePanel");
    const panelBody = document.getElementById("panelBody");
    const titleEl = slidePanel.querySelector(".panel-title");

    if (titleEl) titleEl.textContent = config.title;

    // Return existing children to their original DOM parents before swapping
    returnPanelChildren(panelBody);

    const content = document.getElementById(config.contentId);
    if (content) {
      if (!content._originalParent) {
        content._originalParent = content.parentElement;
      }

      panelBody.appendChild(content);
      content.style.display = "block";
    }
  }

  function closePanel() {
    const slidePanel = document.getElementById("slidePanel");
    const rail = document.getElementById("iconRail");
    const panelBody = document.getElementById("panelBody");

    slidePanel.classList.remove("open");
    returnPanelChildren(panelBody);

    rail.querySelectorAll(".rail-icon").forEach(b => b.classList.remove("active"));
    currentPanel = null;
  }

  function setupAutoHide(rail) {
    document.addEventListener("mousemove", () => {
      rail.classList.remove("auto-hidden");
      clearTimeout(autoHideTimer);
      autoHideTimer = setTimeout(() => {
        const slidePanel = document.getElementById("slidePanel");
        if (!slidePanel.classList.contains("open")) {
          rail.classList.add("auto-hidden");
        }
      }, 3000);
    });
  }

  // Public API
  window.iconRail = {
    init,
    closePanel,
    openPanel(panelName) {
      const btn = document.querySelector(`[data-panel="${panelName}"]`);
      if (btn) handleRailClick(btn);
    }
  };

  // Initialize after DOM is ready
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    // Delay slightly to ensure all other UI modules are loaded
    setTimeout(init, 100);
  }
})();
