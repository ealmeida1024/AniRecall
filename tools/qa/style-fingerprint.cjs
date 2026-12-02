// Records the computed style of every visible element on the main pages, so CSS cleanups can be
// proven to change nothing. Needs `npm run dev` on 1420.
// Usage: node tools/qa/style-fingerprint.cjs out.json   then compare two outputs with `--diff a.json b.json`.
const { chromium } = require("playwright-core");
const fs = require("node:fs");

if (process.argv[2] === "--diff") {
  const [a, b] = [process.argv[3], process.argv[4]].map((f) => JSON.parse(fs.readFileSync(f, "utf8")));
  let diffs = 0;
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[key] ?? [], y = b[key] ?? [];
    for (let i = 0; i < Math.max(x.length, y.length); i++)
      if (x[i] !== y[i]) {
        if (diffs++ < 25) console.log(`${key} #${i}\n  before ${x[i]}\n  after  ${y[i]}`);
      }
  }
  console.log(diffs ? `${diffs} differences` : "identical");
  process.exit(diffs ? 1 : 0);
}

const props = ["display", "position", "width", "height", "margin", "padding", "color", "background-color",
  "background-image", "border", "border-radius", "font", "letter-spacing", "box-shadow", "opacity", "gap",
  "grid-template-columns", "flex-direction", "justify-content", "align-items", "text-align", "visibility"];

(async () => {
  const browser = await chromium.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" });
  const out = {};
  for (const width of [1180, 430])
    for (const theme of ["ink", "paper"]) {
      const page = await browser.newPage({ viewport: { width, height: 760 } });
      await page.goto("http://127.0.0.1:1420/?mock");
      await page.evaluate((theme) => {
        localStorage.clear();
        localStorage.setItem("anirecall", JSON.stringify({ reviews: {}, audit: [], sessions: [], xp: true, motion: false, theme, language: "en" }));
      }, theme);
      await page.goto("http://127.0.0.1:1420/?mock");
      const nav = page.getByRole("navigation", { name: "Navigation" });
      const go = async (name) => {
        const b = nav.getByRole("button", { name, exact: true });
        if (!(await b.isVisible())) await nav.getByText("More", { exact: true }).click();
        await b.click();
        await page.waitForTimeout(400);
        const panel = page.locator(".library-panel").first();
        if (await panel.isVisible().catch(() => false)) { await panel.click(); await page.waitForTimeout(1500); }
      };
      const snap = async (name) => {
        await page.waitForTimeout(500);
        out[`${width}/${theme}/${name}`] = await page.evaluate((props) =>
          [...document.querySelectorAll("body *")].filter((e) => e.getClientRects().length).map((e) => {
            const s = getComputedStyle(e);
            return e.tagName + "." + [...e.classList].join(".") + " " + props.map((p) => s.getPropertyValue(p)).join("|");
          }), props);
      };
      await snap("home-empty");
      await go(width < 700 ? "More" : "Accounts").catch(() => {});
      if (width < 700) await page.getByRole("button", { name: "Accounts", exact: true }).click();
      await page.getByRole("textbox", { name: "Public username" }).fill("demo");
      await page.getByRole("button", { name: "Import public list", exact: true }).click();
      await page.getByRole("heading", { name: "Last complete import" }).waitFor();
      await snap("home");
      for (const name of ["Smart Discovery", "Grid Discovery", "Pending Sync", "Rating Review", "Accounts", "Settings"]) {
        await go(name).catch(async () => {
          await page.getByRole("button", { name, exact: true }).first().click();
          await page.waitForTimeout(800);
        });
        await snap(name);
      }
      await page.close();
    }
  await browser.close();
  fs.writeFileSync(process.argv[2] || "fingerprint.json", JSON.stringify(out));
  console.log("pages:", Object.keys(out).length, "elements:", Object.values(out).reduce((n, v) => n + v.length, 0));
})();
