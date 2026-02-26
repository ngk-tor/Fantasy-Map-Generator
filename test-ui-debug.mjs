import {chromium} from "playwright";
import {join} from "path";

const URL = "http://localhost:5173/Fantasy-Map-Generator/";
const OUT = join(import.meta.dirname, "screenshots");

async function main() {
  const browser = await chromium.launch({headless: true});
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});

  await page.goto(URL, {waitUntil: "networkidle", timeout: 30000});
  await page.waitForTimeout(3000);

  // Check FAB visibility
  const fabDisplay = await page.evaluate(() => {
    const fab = document.getElementById("fabContainer");
    if (!fab) return "FAB element not found";
    const style = window.getComputedStyle(fab);
    return {
      display: style.display,
      visibility: style.visibility,
      opacity: style.opacity,
      position: style.position,
      bottom: style.bottom,
      right: style.right,
      zIndex: style.zIndex,
      childCount: fab.children.length,
      innerHTML: fab.innerHTML.substring(0, 200)
    };
  });
  console.log("FAB state:", JSON.stringify(fabDisplay, null, 2));

  // Check icon rail
  const railState = await page.evaluate(() => {
    const rail = document.getElementById("iconRail");
    if (!rail) return "Rail not found";
    const style = window.getComputedStyle(rail);
    return {
      display: style.display,
      transform: style.transform,
      width: style.width,
      zIndex: style.zIndex
    };
  });
  console.log("Rail state:", JSON.stringify(railState, null, 2));

  // Check slide panel
  const panelState = await page.evaluate(() => {
    const panel = document.getElementById("slidePanel");
    if (!panel) return "Panel not found";
    const style = window.getComputedStyle(panel);
    return {
      classList: Array.from(panel.classList),
      transform: style.transform,
      width: style.width,
      panelBodyChildren: document.getElementById("panelBody")?.children.length || 0,
      panelTitle: panel.querySelector(".panel-title")?.textContent
    };
  });
  console.log("Panel state:", JSON.stringify(panelState, null, 2));

  // Check computed colors on command palette
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(500);

  const paletteState = await page.evaluate(() => {
    const palette = document.getElementById("commandPalette");
    if (!palette) return "Palette not found";
    const selected = palette.querySelector(".palette-result.selected");
    if (!selected) return "No selected result found";
    const style = window.getComputedStyle(selected);
    return {
      background: style.backgroundColor,
      color: style.color,
      parentBg: window.getComputedStyle(palette.querySelector(".palette-dialog")).backgroundColor
    };
  });
  console.log("Palette selected state:", JSON.stringify(paletteState, null, 2));

  // Check CSS variable values
  const tokenValues = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    return {
      surface0: root.getPropertyValue("--fmg-surface-0").trim(),
      surface1: root.getPropertyValue("--fmg-surface-1").trim(),
      surface2: root.getPropertyValue("--fmg-surface-2").trim(),
      surface3: root.getPropertyValue("--fmg-surface-3").trim(),
      accent: root.getPropertyValue("--fmg-accent").trim(),
      textPrimary: root.getPropertyValue("--fmg-text-primary").trim(),
      textSecondary: root.getPropertyValue("--fmg-text-secondary").trim(),
      railWidth: root.getPropertyValue("--fmg-rail-width").trim(),
      panelWidth: root.getPropertyValue("--fmg-panel-width").trim(),
      statusBarHeight: root.getPropertyValue("--fmg-status-bar-height").trim(),
      fontUI: root.getPropertyValue("--fmg-font-ui").trim(),
      fontHeading: root.getPropertyValue("--fmg-font-heading").trim(),
    };
  });
  console.log("Token values:", JSON.stringify(tokenValues, null, 2));

  // Check body classes
  const bodyClasses = await page.evaluate(() => Array.from(document.body.classList));
  console.log("Body classes:", bodyClasses);

  // Check if optionsContainer is hidden
  const optionsState = await page.evaluate(() => {
    const opts = document.getElementById("optionsContainer");
    if (!opts) return "Not found";
    const style = window.getComputedStyle(opts);
    return { display: style.display, opacity: style.opacity };
  });
  console.log("Options container:", JSON.stringify(optionsState));

  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // Take a wider screenshot to see the right edge where FABs should be
  await page.screenshot({
    path: join(OUT, "debug-right-edge.png"),
    clip: {x: 1300, y: 700, width: 140, height: 200}
  });

  // Take full page with annotations
  await page.screenshot({path: join(OUT, "debug-full.png")});

  await browser.close();
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
