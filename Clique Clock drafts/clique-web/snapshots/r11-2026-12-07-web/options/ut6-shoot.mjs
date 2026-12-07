// Render ut6 mockups at a true 390x844 phone viewport, waiting for the page to say it's ready.
// Needs Playwright. Set PW to its index.mjs path if it is not installed in this folder.
const { chromium } = await import(process.env.PW || "playwright");
const OUT = new URL("./ut6-png", import.meta.url).pathname;
const BASE = "http://localhost:5191/options/";
const keys = process.argv.slice(2);
const b = await chromium.launch({ channel: "chrome" });
for (const k of keys) {
  const board = k.startsWith("board-");
  const ctx = await b.newContext(board ? { viewport: { width: 1760, height: 1130 }, deviceScaleFactor: 1 } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  await p.goto(BASE + (board ? `ut6-board.html#${k.slice(6)}` : `ut6.html#${k}`));
  if (board) await p.waitForLoadState("networkidle"); else await p.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 15000 });
  await p.waitForTimeout(board ? 600 : 1400);
  await p.screenshot({ path: `${OUT}/${k}.png`, fullPage: board });
  await ctx.close();
  console.log("ok", k);
}
await b.close();
