import {chromium} from "playwright";
import {join} from "path";

const URL = "http://localhost:5173/Fantasy-Map-Generator/";
const OUT = join(import.meta.dirname, "screenshots");

async function main() {
  const browser = await chromium.launch({headless: true});
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});

  await page.goto(URL, {waitUntil: "networkidle", timeout: 30000});

  // Wait for map to be somewhat loaded
  await page.waitForTimeout(3000);

  // 1. Full page - initial state
  await page.screenshot({path: join(OUT, "01-full-page.png"), fullPage: false});
  console.log("1. Full page screenshot taken");

  // 2. Icon rail close-up (left side)
  const rail = await page.$("#iconRail");
  if (rail) {
    await rail.screenshot({path: join(OUT, "02-icon-rail.png")});
    console.log("2. Icon rail screenshot taken");
  } else {
    console.log("2. WARN: Icon rail not found");
  }

  // 3. Slide panel - Layers
  const layersBtn = await page.$('[data-panel="layers"]');
  if (layersBtn) {
    await layersBtn.click();
    await page.waitForTimeout(500);
    await page.screenshot({path: join(OUT, "03-layers-panel.png")});
    console.log("3. Layers panel screenshot taken");
  }

  // 4. Slide panel - Style
  const styleBtn = await page.$('[data-panel="style"]');
  if (styleBtn) {
    await styleBtn.click();
    await page.waitForTimeout(500);
    await page.screenshot({path: join(OUT, "04-style-panel.png")});
    console.log("4. Style panel screenshot taken");
  }

  // 5. Slide panel - Tools
  const toolsBtn = await page.$('[data-panel="tools"]');
  if (toolsBtn) {
    await toolsBtn.click();
    await page.waitForTimeout(500);
    await page.screenshot({path: join(OUT, "05-tools-panel.png")});
    console.log("5. Tools panel screenshot taken");
  }

  // 6. Slide panel - Options
  const optionsBtn = await page.$('[data-panel="options"]');
  if (optionsBtn) {
    await optionsBtn.click();
    await page.waitForTimeout(500);
    await page.screenshot({path: join(OUT, "06-options-panel.png")});
    console.log("6. Options panel screenshot taken");
  }

  // 7. Close panel and show FABs
  const closeBtn = await page.$(".panel-close");
  if (closeBtn) {
    await closeBtn.click();
    await page.waitForTimeout(500);
  }
  await page.screenshot({path: join(OUT, "07-fabs-visible.png")});
  console.log("7. FABs screenshot taken");

  // 8. Command palette (Ctrl+K)
  await page.keyboard.press("Control+k");
  await page.waitForTimeout(500);
  await page.screenshot({path: join(OUT, "08-command-palette.png")});
  console.log("8. Command palette screenshot taken");

  // 9. Command palette with search
  await page.keyboard.type("new map");
  await page.waitForTimeout(300);
  await page.screenshot({path: join(OUT, "09-command-palette-search.png")});
  console.log("9. Command palette search screenshot taken");

  // Close palette
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // 10. Status bar / tooltip area (bottom)
  await page.screenshot({
    path: join(OUT, "10-status-bar.png"),
    clip: {x: 0, y: 870, width: 1440, height: 30}
  });
  console.log("10. Status bar screenshot taken");

  // 11. Try opening a dialog (e.g. clicking on a burg or using menu)
  // Generate a new map first
  const newMapBtn = await page.$('#optionsContainer button[onclick*="regenerate"]');
  if (!newMapBtn) {
    // Try the FAB new map button
    const fabNew = await page.$('.fab-btn[title*="New"]');
    if (fabNew) {
      await fabNew.click();
      await page.waitForTimeout(5000);
      await page.screenshot({path: join(OUT, "11-after-new-map.png")});
      console.log("11. After new map generation screenshot taken");
    }
  }

  await browser.close();
  console.log("\nAll screenshots saved to ./screenshots/");
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
