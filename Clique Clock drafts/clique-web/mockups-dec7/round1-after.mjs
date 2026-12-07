// Revised-design previews: the real app, patched in this browser only (repo files untouched).
const { chromium } = await import("/Users/nathanwituk/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs");
const fs = await import("node:fs");
const D = "/private/tmp/claude-502/s/675710368207/scratchpad/d7", OUT = D + "/after";
const WEB = "/Users/nathanwituk/Desktop/ClaudeAIProjects/BringTogetherIXD415/clique-clock-app/web";
const MOCK = fs.readFileSync(WEB + "/options/ut6-mock.js", "utf8");
const ED0 = fs.readFileSync(WEB + "/editor.js", "utf8");
const rep = (s, a, b) => { if (!s.includes(a)) throw new Error("patch miss: " + a.slice(0, 50)); return s.replace(a, b); };
// 1. numbers increase downward
export const flip = (s) => {
  s = rep(s, "${-d * o.row}px)", "${d * o.row}px)");
  s = rep(s, "w.pos = rub(g.p + dy / o.row)", "w.pos = rub(g.p - dy / o.row)");
  s = rep(s, "Math.round(w.pos - (e.clientY - (r.top + r.height / 2)) / o.row)", "Math.round(w.pos + (e.clientY - (r.top + r.height / 2)) / o.row)");
  return rep(s, "w.pos -= e.deltaY / o.row / 2", "w.pos += e.deltaY / o.row / 2");
};
// 2. glide: velocity from the last 80 ms, then friction 0.997 per ms (about iOS's), then settle on the nearest value
export const glide = (s) => {
  s = rep(s, "g.v = (e.clientY - g.ly) / Math.max(1, e.timeStamp - g.lt); g.ly = e.clientY; g.lt = e.timeStamp;",
    "(g.s ||= []).push([e.timeStamp, e.clientY]); while (g.s.length > 2 && e.timeStamp - g.s[0][0] > 80) g.s.shift(); g.v = (e.clientY - g.s[0][1]) / Math.max(1, e.timeStamp - g.s[0][0]);");
  return rep(s, "w.to(Math.round(w.pos + G.v * 6));",
    "{ let vp = -G.v / o.row, t0 = performance.now(); const gl = (t) => { const dt = Math.min(32, t - t0); t0 = t; w.pos += vp * dt; vp *= Math.pow(0.997, dt); w.draw(); tick(); if (Math.abs(vp) < 0.004) return w.to(Math.round(w.pos)); w.raf = requestAnimationFrame(gl); }; w.raf = requestAnimationFrame(gl); }");
};
// 3. no default day
const noDay = (s) => rep(rep(s, "dates: [date || addDays(today, 1)]", "dates: date ? [date] : []"),
  'key === "day" ? dayWord(true)', 'key === "day" ? (s.dates.length || s.days.length ? dayWord(true) : "Pick a day")');
const ED1 = noDay(glide(flip(ED0)));

const CSS = `
.cqe .apb::before { transition: background .5s ease; }
.cqe .apb:has([data-ap="0"].on)::before { background: linear-gradient(90deg, rgba(213,248,160,.95), rgba(190,240,190,.55) 38%, rgba(124,214,255,.10) 85%); }
.cqe .apb:has([data-ap="1"].on)::before { background: linear-gradient(90deg, rgba(213,248,160,.10) 15%, rgba(150,225,230,.55) 62%, rgba(124,214,255,.95)); }
.cqe .apb button:not(.on) { opacity: .55; }
.spages { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; margin: 0 -2px; }
.spages::-webkit-scrollbar { display: none; }
.spages .sgrid { flex: 0 0 100%; scroll-snap-align: start; padding: 0 2px; }
.sdots { display: flex; justify-content: center; gap: 8px; margin: 14px 0 4px; }
.sdots i { width: 7px; height: 7px; border-radius: 50%; background: rgba(255,255,255,.3); transition: all .25s; }
.sdots i.on { background: #fff; width: 20px; border-radius: 4px; }
.stile.ghost { border: 1.5px dashed rgba(255,255,255,.22) !important; background: none !important; color: rgba(255,255,255,.45); }
.cqe .stile.silent.tilev { display: flex; flex-direction: column; align-items: center; justify-content: center; width: auto; height: auto; aspect-ratio: auto; padding: 0; }
`;
const b = await chromium.launch({ channel: "chrome" });
export async function page(o = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...(o.video ? { deviceScaleFactor: 1 } : {}) });
  const p = await ctx.newPage();
  await p.route("**/options/ut6-mock.js", (r) => r.fulfill({ contentType: "text/javascript", body: o.mock || MOCK }));
  await p.route("**/editor.js*", (r) => r.fulfill({ contentType: "text/javascript", body: o.ed ?? ED1 }));
  await p.goto("http://localhost:5191/options/build.html#home");
  await p.waitForSelector(".screen.main", { timeout: 15000 });
  if (o.css !== false) await p.addStyleTag({ content: CSS });
  await p.waitForTimeout(1200);
  return p;
}
export const shot = async (p, n) => { await p.waitForTimeout(900); await p.screenshot({ path: `${OUT}/${n}.png` }); console.log("ok", n); };
export { b };
const only = process.argv[2];
const want = (k) => !only || only === k;
const chev = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="opacity:.5"><path d="m9 6 6 6-6 6"/></svg>';

if (want("editor")) {
  const p = await page(); await p.click(".plusbtn"); await shot(p, "ed-time-am");
  await p.click('.apb [data-ap="1"]'); await shot(p, "ed-time-pm"); await p.click('.apb [data-ap="0"]');
  await p.click('.cqe [data-act="next"]'); await shot(p, "ed-day");
  await p.locator(".cqe [data-cg] button").filter({ hasText: /^9$/ }).first().click();
  await p.click('.cqe [data-act="next"]');
  await p.evaluate(() => {
    const L = document.querySelector(".cqe"), g = L.querySelector(".sgrid"), sil = L.querySelector(".stile.silent");
    const t = (id) => L.querySelector(`.sgrid [data-tile="${id}"]`);
    const sun = t("sunrise"), own = t("own");
    sil.classList.add("own", "tilev"); sil.querySelector(".tnm").innerHTML = "Silent";
    g.append(sil, own); // page 1 ends: Silent, Your own
    const p2 = document.createElement("div"); p2.className = "sgrid"; p2.append(sun);
    ["Rooster", "Drumline", "Whistle", "Gong", "Trumpet", "Coach", "Lo-fi", "Birds"].forEach((n) => p2.insertAdjacentHTML("beforeend", `<button class="stile ghost"><span class="tnm">${n}</span></button>`));
    const wrap = document.createElement("div"); wrap.className = "spages"; g.before(wrap); wrap.append(g, p2);
    wrap.insertAdjacentHTML("afterend", '<div class="sdots"><i class="on"></i><i></i></div>');
    wrap.addEventListener("scroll", () => { const i = Math.round(wrap.scrollLeft / wrap.clientWidth); L.querySelectorAll(".sdots i").forEach((d, j) => d.classList.toggle("on", i === j)); });
  });
  await shot(p, "ed-sound-p1");
  await p.evaluate(() => { const w = document.querySelector(".spages"); w.scrollLeft = w.clientWidth; }); await shot(p, "ed-sound-p2");
  await p.evaluate(() => { const w = document.querySelector(".spages"); w.scrollLeft = 0; });
  // location suggestions (sample results; the real list comes from Photon, near you)
  await p.fill('[data-in="loc"]', "Gold");
  await p.evaluate(() => {
    const row = document.querySelector('[data-in="loc"]').closest(".frow");
    const res = [["Gold's Gym", "1200 Main St, Downtown"], ["Gold Field", "Campus Rec Complex"], ["Golden Valley Park", "Valley Rd"], ["Goldman Hall", "University Campus"]];
    row.insertAdjacentHTML("afterend", `<div class="sugg" style="margin:0 -16px;padding:4px 0;border-top:1px solid var(--line);background:rgba(255,255,255,.04)">${res.map(([n, a]) => `<div style="display:flex;gap:12px;align-items:center;padding:10px 16px"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#d5f8a0" stroke-width="2"><path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg><span><b style="display:block;font-size:16px"><u style="text-decoration:none;color:#d5f8a0">${n.slice(0, 4)}</u>${n.slice(4)}</b><small style="color:var(--sub);font-size:13px">${a}</small></span></div>`).join("")}</div>`);
  });
  await shot(p, "ed-location");
  await p.context().close();
}
if (want("drawer")) {
  const p = await page(); await p.click(".hpg .dedit"); await p.waitForTimeout(600);
  await p.evaluate((chev) => {
    const body = document.querySelector(".qs-body");
    const rows = [["Alarm", "5:30 AM"], ["Sound", "Classic Bell"], ["Date", "Weekdays"], ["Name", "Morning PT"], ["Location", '<span style="color:var(--muted)">Add</span>'], ["Rings for", '<span style="display:inline-flex;gap:2px;margin-right:4px">' + ["NW", "GH", "KR"].map((x) => `<i style="font:700 9px/22px var(--sans,system-ui);font-style:normal;width:22px;height:22px;border-radius:50%;background:#333;text-align:center">${x}</i>`).join("") + "</span>Everyone"]];
    body.innerHTML = `<div class="grp dbox" style="margin-top:8px">${rows.map(([k, v]) => `<button class="frow press"><span class="flab">${k}</span><span class="fval">${v}${chev}</span></button>`).join("")}</div>
      <p class="small" style="color:var(--sub);margin:14px 4px 0">Tap a row to change it. Each one opens on its own.</p>
      <button class="del press" style="margin-top:22px">Delete alarm</button>`;
  }, chev);
  await shot(p, "drawer");
  await p.context().close();
}
if (want("hold")) {
  const p = await page(); await p.click('[data-act="tab"][data-v="schedule"]'); await p.waitForTimeout(800);
  await p.evaluate(() => {
    const scr = document.querySelector(".screen.main"), card = [...scr.querySelectorAll(".tabpage .sc-g")][1];
    const or = scr.getBoundingClientRect(), rr = card.getBoundingClientRect();
    const blur = document.createElement("div"); blur.className = "sc-blur"; blur.style.zIndex = 30;
    const lift = card.cloneNode(true); lift.className += " sc-lift"; Object.assign(lift.style, { position: "absolute", zIndex: 31, top: rr.top - or.top + "px", left: rr.left - or.left + "px", width: rr.width + "px", borderRadius: "16px", transform: "scale(1.03)" });
    const m = document.createElement("div"); m.className = "sc-menu"; m.style.zIndex = 31;
    const ic = (d) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">${d}</svg>`;
    m.innerHTML = `<button>Edit${ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>')}</button><button>Pause this day${ic('<path d="M9 5v14M15 5v14"/>')}</button><button class="red">Delete${ic('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>')}</button>`;
    Object.assign(m.style, { left: rr.left - or.left + "px", top: rr.bottom - or.top + 10 + "px" });
    scr.append(blur, lift, m);
  });
  await shot(p, "hold");
  await p.context().close();
}
if (want("home")) {
  const p = await page({ mock: MOCK.replace(/\{ id: "a2"[^\n]*\n/, "") });
  await p.evaluate(() => {
    const tr = document.querySelector("#track"), pg = tr.querySelector(".hpg");
    const add = document.createElement("section"); add.className = "hpg"; add.style.cssText = pg.getAttribute("style") || "";
    add.innerHTML = `<p class="meta2" style="opacity:.6">Next in the chain</p><div class="titlerow"><h2 class="atitle">Add another alarm</h2></div>
      <div class="dial" style="display:grid;place-items:center"><div style="width:220px;height:220px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle at 35% 30%,#e6ffbf,#b7ec6e 60%,#7fbf3a);box-shadow:0 0 60px rgba(213,248,160,.35)"><svg width="84" height="84" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div></div>`;
    tr.append(add);
    const scr = document.querySelector(".tabpage");
    scr.insertAdjacentHTML("beforeend", '<div class="pdots" style="pointer-events:none"><i></i><i></i></div>');
  });
  await shot(p, "home-peek");
  // swipe to the plus page
  await p.evaluate(() => { const tr = document.querySelector("#track"); tr.style.transition = "none"; tr.style.transform = `translateX(-${tr.querySelector(".hpg").offsetWidth}px)`; });
  await shot(p, "home-plus");
  await p.context().close();
}
if (want("switch")) {
  const p = await page();
  await p.addStyleTag({ content: `
    .topfill.open .tfbg { background: radial-gradient(62% 52% at 25% 100%, rgba(213,248,160,0.85) 0%, rgba(213,248,160,0.74) 12%, rgba(213,248,160,0.6) 24%, rgba(213,248,160,0.45) 36%, rgba(213,248,160,0.3) 48%, rgba(213,248,160,0.18) 60%, rgba(213,248,160,0.08) 72%, rgba(213,248,160,0.02) 84%, rgba(213,248,160,0) 100%), radial-gradient(62% 52% at 75% 100%, rgba(124,214,255,0.85) 0%, rgba(124,214,255,0.74) 12%, rgba(124,214,255,0.6) 24%, rgba(124,214,255,0.45) 36%, rgba(124,214,255,0.3) 48%, rgba(124,214,255,0.18) 60%, rgba(124,214,255,0.08) 72%, rgba(124,214,255,0.02) 84%, rgba(124,214,255,0) 100%), linear-gradient(#1b1a17 0%, #22221f 55%, #2a2f26) !important; }
    .scrim.show { opacity: 0 !important; }
    .tabpage { transition: transform .55s cubic-bezier(.2,.9,.25,1.05); }
    .topfill.open ~ .x, .push .tabpage { transform: translateY(var(--push)); }` });
  await p.evaluate(() => document.querySelector("#pill").addEventListener("click", () => setTimeout(() => { const s = document.querySelector(".screen.main"); const h = parseFloat(getComputedStyle(s.querySelector("#topfill")).getPropertyValue("--openh")); s.style.setProperty("--push", h - 70 + "px"); s.classList.toggle("push"); }, 0)));
  await p.click("#pill"); await shot(p, "switcher");
  await p.context().close();
}
if (want("none")) {}
if (only !== "none") await b.close();
