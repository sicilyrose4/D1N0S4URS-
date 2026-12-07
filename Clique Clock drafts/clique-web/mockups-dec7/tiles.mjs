import { page, shot, startRec, stopRec, tap, wait, inject, b } from "./lib.mjs";
const job = process.argv[2] || "all", want = (k) => job === "all" || job === k;
async function toSound(o = {}) {
  const p = await page(o); await inject(p);
  await tap(p, ".plusbtn"); await wait(p, 700); await tap(p, '.cqe [data-act="next"]'); await wait(p, 600);
  await p.locator(".cqe [data-cg] button").filter({ hasText: /^9$/ }).first().click(); await tap(p, '.cqe [data-act="next"]'); await wait(p, 700);
  return p;
}
for (const per of [9, 6]) {
  if (want("png" + per)) {
    const p = await toSound(); await p.evaluate((per) => window.W = SP(document.querySelector(".cqe"), per), per); await wait(p, 300);
    const n = per === 9 ? 2 : 3;
    for (let i = 0; i < n; i++) { await p.evaluate((i) => { W.scrollLeft = i * (W.scrollWidth / W.children.length); playPage(W, i); }, i); await wait(p, 260); await shot(p, `tiles${per === 9 ? "33" : "32"}-p${i + 1}`); }
    await p.context().close();
  }
  if (want("vid" + per)) {
    const p = await toSound({ video: 1 }); await p.evaluate((per) => window.W = SP(document.querySelector(".cqe"), per), per); await wait(p, 300);
    startRec(p, `tiles${per === 9 ? "33" : "32"}`); await wait(p, 900);
    const n = per === 9 ? 2 : 3;
    for (let i = 1; i < n; i++) { await p.evaluate((i) => swipePages(W, i), i); await wait(p, 450); await p.evaluate((i) => playPage(W, i), i); await wait(p, 1900); }
    await tap(p, '[data-new="gong"]'); await wait(p, 1500); await tap(p, '[data-new="lofi"]'); await wait(p, 1600);
    await p.evaluate(() => swipePages(W, 0)); await wait(p, 900); await tap(p, '.stile[data-tile="silent"]'); await wait(p, 1400);
    await stopRec(p); await p.context().close();
  }
}
await b.close();
