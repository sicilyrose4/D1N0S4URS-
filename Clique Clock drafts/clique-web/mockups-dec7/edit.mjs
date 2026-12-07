import { page, shot, startRec, stopRec, tap, drag, wait, inject, b, fs, D } from "./lib.mjs";
const EI = fs.readFileSync(D + "/edit-inpage.js", "utf8");
const job = process.argv[2] || "all", want = (k) => job === "all" || job === k;
async function openEdit(video) {
  const p = await page({ video: !!video }); await inject(p); await p.addScriptTag({ content: EI });
  if (video) startRec(p, video); await wait(p, 900);
  const box = await p.locator(".hpg .dedit").first().boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await p.waitForSelector(".cqe.quick .qs-body .sgw"); await p.evaluate(() => buildEdit());
  await wait(p, 1100);
  return p;
}
const typeIn = async (p, sel, text) => { await tap(p, sel); await p.keyboard.press("Meta+A"); await p.keyboard.type(text, { delay: 110 }); };
if (want("png")) {
  const p = await openEdit(); await shot(p, "edit-main");
  await tap(p, '[data-x="alarm"]'); await shot(p, "edit-alarm"); await tap(p, '[data-x="alok"]'); await wait(p, 500);
  await tap(p, '[data-x="date"]'); await shot(p, "edit-date"); await tap(p, '[data-x="daok"]'); await wait(p, 500);
  await tap(p, '[data-x="loc"]'); await wait(p, 500); await shot(p, "loc-empty"); await p.locator("[data-li]").pressSequentially("Rec", { delay: 60 }); await shot(p, "loc-typed");
  await tap(p, '[data-pick="Rec Center"]'); await wait(p, 400);
  await p.evaluate(() => W.scrollLeft = W.scrollWidth / 3); await shot(p, "edit-after");
  await p.context().close();
}
if (want("vid")) {
  const p = await openEdit("edit");
  await tap(p, '[data-x="alarm"]'); await wait(p, 800);
  let r = await p.locator('.xal [data-w="h"]').boundingBox(); await drag(p, r.x + r.width / 2, r.y + r.height / 2, r.x + r.width / 2, r.y + r.height / 2 - 62, 420, 12); await wait(p, 900);
  r = await p.locator('.xal [data-w="m"]').boundingBox(); await drag(p, r.x + r.width / 2, r.y + r.height / 2, r.x + r.width / 2, r.y + r.height / 2 - 210, 90, 6); await wait(p, 2600);
  await tap(p, '[data-x="alok"]'); await wait(p, 1000);
  await tap(p, '[data-x="date"]'); await wait(p, 800); await tap(p, '.xda [data-dow="5"]'); await wait(p, 700); await tap(p, '[data-x="daok"]'); await wait(p, 1000);
  await typeIn(p, '[data-in="title"]', "Morning Lift"); await wait(p, 700); await p.evaluate(() => document.activeElement.blur());
  await tap(p, '[data-x="loc"]'); await wait(p, 900); await p.locator("[data-li]").pressSequentially("Rec", { delay: 180 }); await wait(p, 1200);
  await tap(p, '[data-pick="Rec Center"]'); await wait(p, 1000);
  await tap(p, "[data-rfrow]"); await wait(p, 900); await tap(p, '[data-who="p3"]'); await wait(p, 600); await tap(p, '[data-act="pclose"]'); await wait(p, 1000);
  await p.evaluate(() => document.querySelector(".qs-body").scrollTo({ top: 400, behavior: "smooth" })); await wait(p, 700);
  await p.evaluate(() => swipePages(W, 1)); await wait(p, 700); await tap(p, '.stile[data-tile="sunrise"]'); await wait(p, 1400);
  const t = await p.evaluate(() => document.querySelector('[data-v="alarm"]').textContent);
  const sb = await p.locator('.qs .foot [data-act="next"]').boundingBox();
  await p.evaluate(() => addEventListener("click", (e) => { if (e.target.closest('.qs .foot [data-act="next"]')) e.stopPropagation(); }, true));
  await p.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2);
  await p.evaluate((t) => { const q = document.querySelector(".cqe.quick"); const s = q.querySelector(".qs"); s.style.transition = "transform .45s cubic-bezier(.4,0,1,1)"; s.style.transform = "translateY(100%)"; const bg = q.querySelector(".qbg"); bg.style.transition = "opacity .45s"; bg.style.opacity = 0;
    setTimeout(() => { q.remove(); document.querySelectorAll("[inert]").forEach((n) => (n.inert = false)); const pg = document.querySelector(".hpg"); pg.querySelector(".atitle").textContent = "Morning Lift";
      const hm = t.split(" ")[0]; pg.querySelector(".center > :first-child").outerHTML = CQ.led(hm, 5, 2); CQ.toast("Alarm saved"); }, 470); }, t);
  await wait(p, 2400); await stopRec(p); await p.context().close();
}
if (want("locvid")) {
  const p = await openEdit("location"); await wait(p, 300);
  await tap(p, '[data-x="loc"]'); await wait(p, 1000); await p.locator("[data-li]").pressSequentially("Rec", { delay: 240 }); await wait(p, 1500);
  await tap(p, '[data-pick="Rec Center"]'); await wait(p, 1600); await stopRec(p); await p.context().close();
}
await b.close();
