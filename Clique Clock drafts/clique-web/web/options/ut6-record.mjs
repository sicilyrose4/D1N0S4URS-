// Records the sound picker: taps through tiles so the backdrop glow can be seen changing.
// Trick for smooth, sharp frames: run every transition SLOW times slower, take 2x screenshots
// as fast as possible, then play them back SLOW times faster. Writes frames + list.txt to $FRAMES.
const { chromium } = await import(process.env.PW || "playwright");
const fs = await import("node:fs");
const DIR = process.env.FRAMES || new URL("./ut6-frames", import.meta.url).pathname;
const SLOW = 4;
fs.mkdirSync(DIR, { recursive: true });
const b = await chromium.launch({ channel: "chrome" });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
await p.goto("http://localhost:5191/options/ut6.html#editor.n.7");
await p.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 15000 });
await p.addStyleTag({ content: `.u-rad i { transition-duration: ${0.9 * SLOW}s, ${1.1 * SLOW}s !important; } .u-tile { transition-duration: ${0.4 * SLOW}s !important; }` });
await p.waitForTimeout(1000);
const list = []; let n = 0, last = Date.now();
const grab = async (ms) => { const end = Date.now() + ms; while (Date.now() < end) { const f = `f${String(n++).padStart(4, "0")}.jpg`; await p.screenshot({ path: `${DIR}/${f}`, type: "jpeg", quality: 86 }); const t = Date.now(); list.push([f, (t - last) / 1000 / SLOW]); last = t; } };
await grab(800 * SLOW);
for (const i of [5, 2, 7, 3, 6, 4, 1, 8, 0]) { await p.locator(".u-tile").nth(i).click(); last = Date.now(); await grab(1500 * SLOW); }
const lines = list.map(([f], i) => `file '${f}'\nduration ${(list[i + 1]?.[1] ?? 0.033).toFixed(4)}`);
fs.writeFileSync(`${DIR}/list.txt`, lines.join("\n") + `\nfile '${list.at(-1)[0]}'\n`);
await b.close(); console.log("frames", n);
