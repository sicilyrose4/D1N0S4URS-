// Team dropdown (push + dim) and the team photo "bulb burst" in Settings.
import { page, shot, startRec, stopRec, tap, drag, wait, b, D, MOCK } from "./lib.mjs";
// the fake server keeps the new logo, so the page shows the cropped photo
const MOCK_LOGO = MOCK.replace("const fn = u.split(\"/\").pop();", "const fn = u.split(\"/\").pop(); if (fn === \"cc_set_logo\") { try { team.logo = JSON.parse(o.body).p_logo; } catch {} }");
const job = process.argv[2] || "all", want = (k) => job === "all" || job === k;
const ease = (c) => [[.85, 0], [.74, 12], [.6, 24], [.45, 36], [.3, 48], [.18, 60], [.08, 72], [.02, 84], [0, 100]].map(([a, x]) => `rgba(${c},${a}) ${x}%`).join(", ");
const SW = `.topfill.open .tfbg { background: radial-gradient(62% 52% at 25% 100%, ${ease("213,248,160")}), radial-gradient(62% 52% at 75% 100%, ${ease("124,214,255")}), linear-gradient(#1b1a17 0%, #22221f 55%, #2a2f26) !important; }
  .tabpage { transition: transform .55s cubic-bezier(.2,.9,.25,1.05); } .push .tabpage { transform: translateY(var(--push)); }
  .scrim.show { background: rgba(0,0,0,.55) !important; opacity: 1 !important; }`;
const pushJS = () => document.querySelector("#pill").addEventListener("click", () => setTimeout(() => { const s = document.querySelector(".screen.main"); const h = parseFloat(getComputedStyle(s.querySelector("#topfill")).getPropertyValue("--openh")); s.style.setProperty("--push", h - 70 + "px"); s.classList.toggle("push"); }, 0));
if (want("sw")) for (const video of [false, true]) {
  const p = await page({ css: SW, video }); await p.evaluate(pushJS);
  if (!video) { await tap(p, "#pill"); await shot(p, "switch-dim"); }
  else { startRec(p, "switch-dim"); await wait(p, 700); await tap(p, "#pill"); await wait(p, 1800); await tap(p, "#pill"); await wait(p, 1300); await stopRec(p); }
  await p.context().close();
}
// Bulb burst (option B), no words
const BURST = `.bb { position: absolute; pointer-events: none; z-index: 5; }
  .bb i { position: absolute; left: 50%; top: 50%; width: 10px; height: 10px; margin: -5px; border-radius: 50%; background: #d5f8a0; box-shadow: 0 0 10px rgba(213,248,160,.8); opacity: 0;
    animation: bbB 1.15s cubic-bezier(.2,.8,.2,1) both; animation-delay: calc(var(--k) * 22ms); }
  @keyframes bbB { 0% { opacity: 0; transform: rotate(var(--a)) translateY(0) scale(.4); } 35% { opacity: 1; transform: rotate(var(--a)) translateY(calc(var(--r) * -1.28)) scale(1.25); } 100% { opacity: 1; transform: rotate(var(--a)) translateY(calc(var(--r) * -1)) scale(.75); } }
  .bbthump { animation: bbT .5s cubic-bezier(.3,1.5,.5,1); } @keyframes bbT { 40% { transform: scale(.92); } }`;
const burstJS = () => { const el = document.querySelector(".logoprev .badge") || document.querySelector(".logoprev > *"); const r = el.getBoundingClientRect(), host = el.closest(".screen") || document.body, hr = host.getBoundingClientRect();
  const bb = document.createElement("div"); bb.className = "bb"; Object.assign(bb.style, { left: r.left - hr.left + "px", top: r.top - hr.top + "px", width: r.width + "px", height: r.height + "px" });
  const R = r.width / 2 + 18; for (let k = 0; k < 16; k++) { const i = document.createElement("i"); i.style.setProperty("--a", k * 22.5 + "deg"); i.style.setProperty("--k", k); i.style.setProperty("--r", R + "px"); bb.append(i); }
  host.append(bb); el.classList.remove("bbthump"); void el.offsetWidth; el.classList.add("bbthump"); };
if (want("logo")) for (const video of [false, true]) {
  const p = await page({ css: BURST + ".toast { display: none !important; }", video, mock: MOCK_LOGO });
  if (video) startRec(p, "photo-burst");
  await wait(p, 600); await tap(p, '[data-act="tab"][data-v="settings"]'); await wait(p, 900);
  await tap(p, '[data-act="setPage"][data-v="logo"]'); await wait(p, 900);
  const [fc] = await Promise.all([p.waitForEvent("filechooser"), tap(p, '[data-act="pickLogo"]')]); await fc.setFiles(D + "/team.png");
  await p.waitForSelector(".crop"); await wait(p, 900);
  const fr = await p.locator(".cropframe").boundingBox(); await drag(p, fr.x + fr.width / 2, fr.y + fr.height / 2, fr.x + fr.width / 2 - 40, fr.y + fr.height / 2 + 30, 600, 16); await wait(p, 400);
  await p.locator(".cropzoom input").fill("1.6"); await p.locator(".cropzoom input").dispatchEvent("input"); await wait(p, 700);
  await tap(p, '[data-c="use"]'); await wait(p, 650);
  await p.waitForSelector(".logoprev"); await p.evaluate(burstJS);
  if (!video) { await wait(p, 300); await p.screenshot({ path: D + "/png/photo-burst-mid.png" }); await wait(p, 1200); await shot(p, "photo-burst-end"); }
  else { await wait(p, 2200); await stopRec(p); }
  await p.context().close();
}
await b.close();
