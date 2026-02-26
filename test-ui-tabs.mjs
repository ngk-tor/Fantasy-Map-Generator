import {chromium} from "playwright";
import {join} from "path";

const URL = "http://localhost:5173/Fantasy-Map-Generator/";
const OUT = join(import.meta.dirname, "screenshots");

async function main() {
  const browser = await chromium.launch({headless: true});
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});

  await page.goto(URL, {waitUntil: "networkidle", timeout: 30000});
  await page.waitForTimeout(3000);

  const tabs = ["layers", "style", "options", "tools", "about"];

  for (const tab of tabs) {
    const btn = await page.$(`[data-panel="${tab}"]`);
    if (btn) {
      await btn.click();
      await page.waitForTimeout(600);

      // Take full page screenshot
      await page.screenshot({path: join(OUT, `tab-${tab}-full.png`)});

      // Take panel-only screenshot (left 320px)
      await page.screenshot({
        path: join(OUT, `tab-${tab}-panel.png`),
        clip: {x: 0, y: 0, width: 320, height: 900}
      });

      // Check what's inside the panel
      const panelInfo = await page.evaluate((tabName) => {
        const body = document.getElementById("panelBody");
        if (!body) return {error: "no panelBody"};
        const content = body.querySelector(`#${tabName}Content`);
        if (!content) return {error: `no ${tabName}Content found`, children: Array.from(body.children).map(c => c.id || c.tagName)};
        const style = window.getComputedStyle(content);

        // Check for links
        const links = content.querySelectorAll("a[href]");
        const linkInfo = Array.from(links).map(a => ({
          text: a.textContent.trim().substring(0, 50),
          href: a.href,
          visible: a.offsetParent !== null
        }));

        return {
          display: style.display,
          height: content.scrollHeight,
          childCount: content.children.length,
          innerHTML: content.innerHTML.substring(0, 500),
          links: linkInfo
        };
      }, tab);

      console.log(`\n=== ${tab.toUpperCase()} TAB ===`);
      console.log(JSON.stringify(panelInfo, null, 2));
    } else {
      console.log(`WARN: No button for ${tab}`);
    }
  }

  // Also check all links globally on the page
  const allLinks = await page.evaluate(() => {
    const links = document.querySelectorAll("a[href]");
    return Array.from(links).map(a => ({
      text: a.textContent.trim().substring(0, 60),
      href: a.href,
      id: a.id,
      parentId: a.parentElement?.id || a.parentElement?.className?.substring(0, 30)
    }));
  });

  console.log("\n=== ALL PAGE LINKS ===");
  console.log(JSON.stringify(allLinks, null, 2));

  await browser.close();
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
