// Home: an "Add Alarm" page after the last alarm, with the bulb ring. Three looks.
import { page, shot, startRec, stopRec, tap, drag, wait, b, APP, MOCK_ONE } from "./lib.mjs";
const rep = (s, a, b) => { if (!s.includes(a)) throw new Error("miss " + a.slice(0, 50)); return s.split(a).join(b); };
let app = APP;
app = rep(app, "homePos = Math.min(homePos, A.length - 1);", "homePos = Math.min(homePos, A.length - (canEdit() ? 0 : 1));");
app = rep(app, '</section>`).join("")}</div></div>', '</section>`).join("")}${canEdit() ? window.PLUS_PAGE(bulbRing(300, 140)) : ""}</div></div>');
app = rep(app, "${A.length > 1 ? `<div class=\"pdots\"", "${A.length + 1 > 1 ? `<div class=\"pdots\"");
app = rep(app, 'aria-valuemax="${A.length}"', 'aria-valuemax="${A.length + 1}"');
app = rep(app, "esc(A[homePos].title)", 'esc(A[homePos]?.title || "Add alarm")');
app = rep(app, 'A.map(() => `<i></i>`).join("")', '[...A, 0].map(() => `<i></i>`).join("")');
app = rep(app, "`${A[t].title}, ${fmtTime(A[t].hour, A[t].minute)}`", "(A[t] ? `${A[t].title}, ${fmtTime(A[t].hour, A[t].minute)}` : \"Add alarm\")");
app = rep(app, "const A = homeAlarms(), N = A.length;", "const A = homeAlarms(), N = A.length + (canEdit() ? 1 : 0);");
const PLUS = '<svg width="74" height="74" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
// LED plus: a 7 x 7 dot grid
const ledPlus = (() => { let s = ""; for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) { const on = x === 3 || y === 3; s += `<circle cx="${x * 12 + 6}" cy="${y * 12 + 6}" r="4.3" fill="${on ? "#d5f8a0" : "rgba(255,255,255,.07)"}"/>`; } return `<svg width="88" height="88" viewBox="0 0 84 84">${s}</svg>`; })();
const OPT = {
  1: { css: `.hpg.addp .face.plus { background: radial-gradient(circle at 35% 30%, #eaffc6, #c4f07e 55%, #8fc94a) !important; color: #111; box-shadow: 0 0 60px rgba(213,248,160,.35); }
       .hpg.addp .bulb { opacity: .35; }`,
       html: (ring) => `<p class="meta2"><span>Chain your next alarm</span></p><div class="titlerow"><h2 class="atitle">Add Alarm</h2></div>
       <div class="dial tapedit" data-act="newAlarm">${ring}<div class="face plus"><div class="center">${PLUS}</div></div></div>` },
  2: { css: `.hpg.addp .face.plus { color: #d5f8a0; }
       .hpg.addp .bulb { animation: bsw 2.4s linear infinite; animation-delay: calc(var(--k) * 40ms); }
       @keyframes bsw { 0%, 70%, 100% { background: rgba(255,255,255,.18); box-shadow: none; } 8% { background: #d5f8a0; box-shadow: 0 0 8px #d5f8a0; } }
       .hpg.addp .pill { position: absolute; left: 50%; bottom: -4px; transform: translateX(-50%); display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 16px; border-radius: 18px; background: #d5f8a0; color: #111; font-weight: 800; font-size: 15px; white-space: nowrap; }`,
       html: (ring) => `<p class="meta2"><span>Next in the chain</span></p><div class="titlerow"><h2 class="atitle">&nbsp;</h2></div>
       <div class="dial tapedit" data-act="newAlarm">${ring}<div class="face glass plus"><div class="center">${PLUS}</div></div><span class="pill">${'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>'}Add Alarm</span></div>` },
  3: { css: `.hpg.addp .bulb { animation: bbr 2.6s ease-in-out infinite; }
       @keyframes bbr { 50% { background: #d5f8a0; box-shadow: 0 0 6px rgba(213,248,160,.8); } }
       .hpg.addp .face.plus .center { gap: 12px; } .hpg.addp .face.plus .kicker { color: #d5f8a0; }`,
       html: (ring) => `<p class="meta2"><span>Nothing after 5:30 AM</span></p><div class="titlerow"><h2 class="atitle">Add Alarm</h2></div>
       <div class="dial tapedit" data-act="newAlarm">${ring}<div class="face glass plus"><div class="center">${ledPlus}<span class="kicker">TAP TO ADD</span></div></div></div>` },
};
const job = process.argv[2] || "all";
export const DBG = process.argv[3] === "dbg";
for (const o of [1, 2, 3]) {
  if (job !== "all" && job !== String(o)) continue;
  const opt = OPT[o];
  for (const video of [false, true]) {
    const html = `<section class="hpg addp" aria-label="Add alarm">${opt.html("%RING%")}</section>`;
    const init = `window.PLUS_PAGE = (ring) => { let k = 0; ring = ring.replace(/class="bulb" style="/g, () => 'class="bulb" style="--k:' + (k++) + ';'); return ${JSON.stringify(html)}.replace("%RING%", ring); };`;
    const p = await page({ mock: MOCK_ONE, app, video, init, css: opt.css + `.hpg.addp .face.plus .center { display: grid; place-items: center; }` });
    if (DBG) { p.on('console', (m) => console.log('C', m.type(), m.text())); p.on('pageerror', (e) => console.log('ERR', e.message)); await drag(p, 330, 420, 60, 420, 260, 12); await wait(p, 1500); console.log(await p.evaluate(() => [document.querySelector('#track').style.transform, document.querySelectorAll('.hpg').length])); await p.context().close(); break; }
    if (!video) {
      await shot(p, `add${o}-peek`);
      await p.evaluate(() => { const vp = document.querySelector("#vp"); }); await drag(p, 330, 420, 60, 420, 260, 12); await wait(p, 900); await shot(p, `add${o}-page`);
    } else {
      startRec(p, `add${o}`); await wait(p, 1000); await drag(p, 330, 420, 60, 420, 300, 14); await wait(p, 2400); await tap(p, ".hpg.addp .dial"); await wait(p, 1500); await stopRec(p);
    }
    await p.context().close();
  }
}
await b.close();
