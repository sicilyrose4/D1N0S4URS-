import { page, shot, startRec, stopRec, tap, wait, inject, b, fs, D, MOCK_MORE } from "./lib.mjs";
const CI = fs.readFileSync(D + "/cards-inpage.js", "utf8");
const job = process.argv[2] || "all", want = (k) => job === "all" || job === k;
async function sched(video) {
  const p = await page({ mock: MOCK_MORE, video: !!video }); await inject(p); await p.addScriptTag({ content: CI });
  await tap(p, '[data-act="tab"][data-v="schedule"]'); await wait(p, 900);
  return p;
}
if (want("png")) {
  const p = await sched();
  for (const o of ["A", "B", "C", "D"]) { await p.evaluate((o) => buildList(o), o); await p.evaluate(() => document.querySelector(".sc-ag").scrollTop = 0); await shot(p, `card-${o}`); }
  await p.evaluate(() => buildList("A")); await p.evaluate(() => holdMenu(1)); await shot(p, "hold-light");
  await p.context().close();
}
if (want("vid")) for (const s of [1, 2, 3]) {
  const p = await sched(true); await p.evaluate(() => buildList("A")); await wait(p, 400);
  startRec(p, `swipe${s}`); await wait(p, 700); await p.evaluate((s) => swipeDel(s, 0), s); await wait(p, 1200); await stopRec(p); await p.context().close();
}
await b.close();
