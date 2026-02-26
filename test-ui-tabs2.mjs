import {chromium} from "playwright";
import {join} from "path";

const URL = "http://localhost:5173/Fantasy-Map-Generator/";
const OUT = join(import.meta.dirname, "screenshots");

async function main() {
  const browser = await chromium.launch({headless: true});
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});

  await page.goto(URL, {waitUntil: "networkidle", timeout: 30000});
  await page.waitForTimeout(3000);

  // Close the initial layers panel first
  const closeBtn = await page.$(".panel-close");
  if (closeBtn) {
    await closeBtn.click();
    await page.waitForTimeout(500);
  }

  const tabs = ["layers", "style", "options", "tools", "about"];

  for (const tab of tabs) {
    const btn = await page.$(`[data-panel="${tab}"]`);
    if (btn) {
      await btn.click();
      await page.waitForTimeout(600);

      // Scroll panel body to top
      await page.evaluate(() => {
        const body = document.getElementById("panelBody");
        if (body) body.scrollTop = 0;
      });

      // Take panel-only screenshot
      await page.screenshot({
        path: join(OUT, `tab-${tab}-panel.png`),
        clip: {x: 0, y: 0, width: 330, height: 900}
      });
      console.log(`${tab} tab screenshot taken`);

      // If panel is tall, scroll down and take another
      const scrollHeight = await page.evaluate(() => {
        const body = document.getElementById("panelBody");
        return body ? body.scrollHeight : 0;
      });

      if (scrollHeight > 800) {
        await page.evaluate(() => {
          const body = document.getElementById("panelBody");
          if (body) body.scrollTop = body.scrollHeight;
        });
        await page.waitForTimeout(200);
        await page.screenshot({
          path: join(OUT, `tab-${tab}-panel-bottom.png`),
          clip: {x: 0, y: 0, width: 330, height: 900}
        });
        console.log(`${tab} tab bottom screenshot taken`);
      }

      // Close panel before next tab
      const close = await page.$(".panel-close");
      if (close) {
        await close.click();
        await page.waitForTimeout(500);
      }
    }
  }

  // Check all links for broken-ness
  console.log("\n=== CHECKING LINKS ===");
  const allLinks = await page.evaluate(() => {
    const links = document.querySelectorAll("a[href]");
    return [...new Set(Array.from(links).map(a => a.href))].filter(h => h.startsWith("http"));
  });

  for (const url of allLinks) {
    try {
      const resp = await fetch(url, {method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(8000)});
      const status = resp.status;
      if (status >= 400) {
        console.log(`BROKEN [${status}]: ${url}`);
      } else if (status >= 300) {
        console.log(`REDIRECT [${status}]: ${url}`);
      } else {
        console.log(`OK [${status}]: ${url}`);
      }
    } catch (e) {
      console.log(`ERROR [${e.message?.substring(0, 40)}]: ${url}`);
    }
  }

  await browser.close();
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
