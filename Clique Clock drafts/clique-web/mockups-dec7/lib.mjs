// Round 2 mockups: the real app with fake data, patched in this browser only.
const { chromium } = await import("/Users/nathanwituk/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/index.mjs");
export const fs = await import("node:fs");
export const D = "/private/tmp/claude-502/s/675710368207/scratchpad/d7/r2";
const WEB = "/Users/nathanwituk/Desktop/ClaudeAIProjects/BringTogetherIXD415/clique-clock-app/web";
const rep = (s, a, b) => { if (!s.includes(a)) throw new Error("patch miss: " + a.slice(0, 60)); return s.replace(a, b); };
let ED = fs.readFileSync(WEB + "/editor.js", "utf8");
ED = rep(ED, "${-d * o.row}px)", "${d * o.row}px)");
ED = rep(ED, "w.pos = rub(g.p + dy / o.row)", "w.pos = rub(g.p - dy / o.row)");
ED = rep(ED, "Math.round(w.pos - (e.clientY - (r.top + r.height / 2)) / o.row)", "Math.round(w.pos + (e.clientY - (r.top + r.height / 2)) / o.row)");
ED = rep(ED, "w.pos -= e.deltaY / o.row / 2", "w.pos += e.deltaY / o.row / 2");
ED = rep(ED, "g.v = (e.clientY - g.ly) / Math.max(1, e.timeStamp - g.lt); g.ly = e.clientY; g.lt = e.timeStamp;",
  "(g.s ||= []).push([e.timeStamp, e.clientY]); while (g.s.length > 2 && e.timeStamp - g.s[0][0] > 80) g.s.shift(); g.v = (e.clientY - g.s[0][1]) / Math.max(1, e.timeStamp - g.s[0][0]);");
ED = rep(ED, "w.to(Math.round(w.pos + G.v * 6));",
  "{ let vp = -G.v / o.row, t0 = performance.now(); const gl = (t) => { const dt = Math.min(32, t - t0); t0 = t; w.pos += vp * dt; vp *= Math.pow(0.997, dt); w.draw(); tick(); if (Math.abs(vp) < 0.004) return w.to(Math.round(w.pos)); w.raf = requestAnimationFrame(gl); }; w.raf = requestAnimationFrame(gl); }");
ED = rep(rep(ED, "dates: [date || addDays(today, 1)]", "dates: date ? [date] : []"), 'key === "day" ? dayWord(true)', 'key === "day" ? (s.dates.length || s.days.length ? dayWord(true) : "Pick a day")');
export const EDITOR = ED;
export const APP = fs.readFileSync(WEB + "/app.js", "utf8");
export const MOCK = fs.readFileSync(WEB + "/options/ut6-mock.js", "utf8");
export const MOCK_MORE = rep(MOCK, '  const team = {', `  alarms.push(
    { id: "a3", title: "Lift", hour: 6, minute: 15, days: [2, 4], dates: [], next: at(2, 6, 15), last: null, rings: true, sound: "default:stadium", muted: [], paused: [], location: "Rec Center" },
    { id: "a4", title: "Game day", hour: 16, minute: 0, days: [], dates: [ymd(3)], next: at(3, 16, 0), last: null, rings: true, sound: "default:airhorn", muted: [], paused: [], location: "Allen Fieldhouse" },
    { id: "a5", title: "Film session", hour: 19, minute: 30, days: [], dates: [ymd(1)], next: at(1, 19, 30), last: null, rings: false, sound: "default:bell", muted: [], paused: [], location: "" });
  const team = {`).replace('"Lab", hour: 8, minute: 0', '"Lab", hour: 8, minute: 0, location: "Science Hall"');
export const MOCK_ONE = MOCK.replace(/\{ id: "a2"[^\n]*\n/, "");
export const TAPCSS = `.tapdot{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.28);border:2px solid rgba(255,255,255,.75);pointer-events:none;z-index:99999;animation:tdo .5s ease-out forwards}
@keyframes tdo{from{transform:scale(.6);opacity:1}to{transform:scale(1.25);opacity:0}}`;
export const b = await chromium.launch({ channel: "chrome" });
export async function page(o = {}) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: o.video ? 1 : 2, isMobile: !o.video, hasTouch: true });
  if (o.init) await ctx.addInitScript(o.init);
  const p = await ctx.newPage();
  await p.route("**/options/ut6-mock.js", (r) => r.fulfill({ contentType: "text/javascript", body: o.mock || MOCK }));
  await p.route("**/editor.js*", (r) => r.fulfill({ contentType: "text/javascript", body: EDITOR }));
  if (o.app) await p.route("**/app.js*", (r) => r.fulfill({ contentType: "text/javascript", body: o.app }));
  await p.goto("http://localhost:5191/options/build.html#home");
  await p.waitForSelector(".screen.main", { timeout: 15000 });
  await p.addStyleTag({ content: TAPCSS + (o.css || "") });
  await p.evaluate(() => addEventListener("pointerdown", (e) => { const d = document.createElement("i"); d.className = "tapdot"; d.style.left = e.clientX + "px"; d.style.top = e.clientY + "px"; document.body.append(d); setTimeout(() => d.remove(), 600); }, true));
  await p.waitForTimeout(1200);
  return p;
}
export const shot = async (p, n) => { await p.waitForTimeout(700); await p.screenshot({ path: `${D}/png/${n}.png` }); console.log("png", n); };
const recs = new Map();
export const startRec = (p, name) => { const dir = `${D}/vid/${name}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); const r = { on: true, list: [] };
  r.done = (async () => { let n = 0; while (r.on) { const f = `f${String(n++).padStart(4, "0")}.jpg`; await p.screenshot({ path: `${dir}/${f}`, type: "jpeg", quality: 85 }); r.list.push([f, Date.now()]); } })(); recs.set(p, [r, dir, name]); };
export const stopRec = async (p) => { const [r, dir, name] = recs.get(p); r.on = false; await r.done;
  fs.writeFileSync(`${dir}/list.txt`, r.list.map(([f, t], i) => `file '${f}'\nduration ${(((r.list[i + 1]?.[1] ?? t + 40) - t) / 1000).toFixed(3)}`).join("\n") + `\nfile '${r.list.at(-1)[0]}'\n`); console.log("vid", name, r.list.length); };
// finger gestures with the tap dot
export const tap = async (p, sel, i = 0) => { const box = await p.locator(sel).nth(i).boundingBox(); if (!box) throw new Error("no " + sel); await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); };
export const drag = async (p, x1, y1, x2, y2, ms = 300, steps = 14) => { await p.mouse.move(x1, y1); await p.mouse.down(); for (let i = 1; i <= steps; i++) { await p.mouse.move(x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps); await p.waitForTimeout(ms / steps); } await p.mouse.up(); };
export const wait = (p, ms) => p.waitForTimeout(ms);
export const INPAGE = fs.readFileSync(D + "/inpage.js", "utf8");
export const inject = (p) => p.addScriptTag({ content: INPAGE });
