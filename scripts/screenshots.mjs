// README screenshots. Needs Edge and a running app: node scripts/screenshots.mjs http://localhost:3000 [profileDir]
// A persistent profile keeps paper trades (localStorage) between runs, so the portfolio shot shows
// trades that have really been open for a while.
import { chromium } from "playwright-core";

const [, , BASE = "http://localhost:3000", PROFILE = ".screenshot-profile", MODE = "all"] = process.argv;
const OUT = "docs/screenshots";

const ctx = await chromium.launchPersistentContext(PROFILE, {
  channel: "msedge",
  viewport: { width: 1280, height: 860 },
  deviceScaleFactor: 1.5,
  colorScheme: "dark",
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
const settle = async (sel) => {
  await page.waitForSelector(sel, { timeout: 180_000 });
  await page.waitForTimeout(800);
};

if (MODE === "all" || MODE === "scanner") {
  await page.goto(BASE + "/");
  await settle("table tbody tr");
  await page.screenshot({ path: `${OUT}/scanner.png` });
}

if (MODE === "all" || MODE === "asset") {
  const symbol = process.env.ASSET ?? "RENDER";
  await page.goto(`${BASE}/asset/${symbol}`);
  await settle("svg[role=img]");
  await page.screenshot({ path: `${OUT}/asset.png` });
  await page.getByText("Plan the trade").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/planner.png` });
}

if (MODE === "open") {
  // Open paper trades through the real UI (one per symbol passed in PAPER).
  for (const symbol of (process.env.PAPER ?? "RENDER").split(",")) {
    await page.goto(`${BASE}/asset/${symbol}`);
    await settle("text=Paper-trade this");
    await page.getByText("Paper-trade this").click();
    await page.waitForURL("**/portfolio");
  }
}

if (MODE === "all" || MODE === "portfolio") {
  await page.goto(BASE + "/portfolio");
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${OUT}/portfolio.png` });
}

if (MODE === "wallet") {
  await page.goto(`${BASE}/wallet/${process.env.WALLET}`);
  await page.waitForTimeout(8000);
  await page.screenshot({ path: `${OUT}/wallet-check.png`, fullPage: true });
}

if (MODE === "mobile") {
  const m = await ctx.browser()?.newContext?.({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
  const p = m ? await m.newPage() : page;
  if (!m) await page.setViewportSize({ width: 375, height: 812 });
  for (const [name, path] of [["m-scanner", "/"], ["m-asset", `/asset/${process.env.ASSET ?? "RENDER"}`], ["m-portfolio", "/portfolio"]]) {
    await p.goto(BASE + path);
    await p.waitForTimeout(6000);
    await p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  }
}

await ctx.close();
