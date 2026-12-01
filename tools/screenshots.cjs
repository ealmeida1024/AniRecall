// README screenshots from the dev mock library. Needs `npm run dev` running on 1420.
// Usage: node tools/screenshots.cjs  → .github/screenshots/*.png
const { chromium } = require("playwright-core");
const path = require("node:path");
const fs = require("node:fs");

const out = path.resolve(".github/screenshots");
fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" });
  const page = await browser.newPage({ viewport: { width: 1180, height: 720 }, colorScheme: "dark", deviceScaleFactor: 1.5 });
  page.setDefaultTimeout(15000);
  await page.goto("http://127.0.0.1:1420/?mock=catalog");
  await page.evaluate(() => localStorage.clear());
  await page.goto("http://127.0.0.1:1420/?mock=catalog");
  const nav = page.getByRole("navigation", { name: "Navigation" });
  const go = async (name) => {
    const b = nav.getByRole("button", { name, exact: true });
    if (!(await b.isVisible())) await nav.getByText("More", { exact: true }).click();
    await b.click();
  };
  await go("Accounts");
  await page.getByRole("textbox", { name: "Public username" }).fill("demo");
  await page.getByRole("button", { name: "Import public list", exact: true }).click();
  await page.getByRole("heading", { name: "Last complete import" }).waitFor();
  await page.screenshot({ path: path.join(out, "home.jpg"), type: "jpeg", quality: 80 });

  await go("Smart Discovery");
  await page.locator(".library-panel").first().click();
  await page.locator(".comic-panels").waitFor();
  await wait(1500);
  await page.screenshot({ path: path.join(out, "review.jpg"), type: "jpeg", quality: 80 });

  await go("Grid Discovery");
  await page.locator(".library-panel img").first().waitFor();
  await wait(1500);
  await page.screenshot({ path: path.join(out, "picker.jpg"), type: "jpeg", quality: 80 });
  await page.locator(".library-panel").first().click();
  await page.locator(".tile").nth(6).waitFor();
  await wait(3000);
  await page.screenshot({ path: path.join(out, "grid.jpg"), type: "jpeg", quality: 80 });

  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem("anirecall"));
    d.theme = "paper";
    localStorage.setItem("anirecall", JSON.stringify(d));
  });
  await page.reload();
  await go("Smart Discovery");
  await page.locator(".library-panel").first().click().catch(() => {});
  await page.locator(".comic-panels").waitFor();
  await wait(1500);
  await page.screenshot({ path: path.join(out, "review-light.jpg"), type: "jpeg", quality: 80 });
  await browser.close();
  console.log("Saved to", out);
})();
