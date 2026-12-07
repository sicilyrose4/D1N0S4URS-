// Round 6 mockups: opens the scene, then applies one option. Hash: #scene.change.option
const [SCENE, CHANGE, OPT] = location.hash.slice(1).split(".");
const KEY = CHANGE ? `${CHANGE}.${OPT}` : "";
document.documentElement.dataset.opt = KEY;
const q = (s, r = document) => r.querySelector(s), qa = (s, r = document) => [...r.querySelectorAll(s)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 4000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = fn(); if (v) return v; await wait(50); } };
const OPTS = {};

(async () => {
  await until(() => !q("#bootload"));
  if (SCENE === "editor") { await wait(300); CQEditor.open({ alarm: null, date: null }); await until(() => q(".cqe.show")); }
  if (SCENE === "edit") { await wait(300); q('[data-act="editAlarm"]')?.click(); await until(() => q(".cqe.show")); }
  if (SCENE === "ring") { const s = await until(() => q(".layer.ring .sum")); await wait(400); }
  await wait(500);
  if (OPTS[KEY]) await OPTS[KEY]();
  document.activeElement?.blur();
  document.documentElement.dataset.ready = "1";
})();

// ---------- helpers ----------
const E = () => q(".cqe");
const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const after = (ref, html) => { const n = el(html); ref.after(n); return n; };
const before = (ref, html) => { const n = el(html); ref.before(n); return n; };
const timeLab = () => qa(".cqe .pg-time .lab")[1];
const titleLab = () => qa(".cqe .pg-time .lab")[0];
const setHero = (t) => { const h = q(".cqe [data-hero]"); if (h) h.textContent = t; };
const ICAL = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>`;
const IBELL = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/></svg>`;
const IPEN = (s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>`;
const ICHEV = `<svg width="8" height="13" viewBox="0 0 8 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 1.5 6.5 6.5l-5 5"/></svg>`;
const setHourLed = (center) => { // show the hour wheel as 24-hour numbers around `center`
  const its = qa('.cqe [data-w="h"] .it[data-v]').filter((n) => n.dataset.v !== "");
  its.forEach((n, i) => { const v = (center + i - 2 + 24) % 24; n.innerHTML = CQ.led(String(v).padStart(2, "0"), 6, 2.3); });
};
const hideAp = () => { const a = q(".cqe .ap"); if (a) a.style.display = "none"; };

// ---------- 1. AM / PM and military time (editor) ----------
OPTS["time.1"] = async () => { // big AM/PM switch above the numbers
  hideAp();
  after(timeLab(), `<div class="u-seg"><button>AM</button><button class="on">PM</button></div>`);
};
OPTS["time.2"] = async () => { // AM/PM sits right beside the minutes
  const ap = q(".cqe .ap"); ap.classList.add("u-side");
  ap.innerHTML = `<button>AM</button><button class="on">PM</button>`;
  q(".cqe .tw").classList.add("u-row");
};
OPTS["time.3"] = async () => { // 24-hour clock, with a 12H / 24H switch
  hideAp(); setHourLed(19);
  const lab = timeLab(); lab.classList.add("u-labrow"); lab.innerHTML = "Time";
  lab.append(el(`<span class="u-mini"><button>12H</button><button class="on">24H</button></span>`));
};

// ---------- 2. Name is optional (editor) ----------
OPTS["name.1"] = async () => { // time first, name below and optional
  setHero("Set the time");
  const tl = titleLab(), grp = tl.nextElementSibling, err = grp.nextElementSibling, tlab = timeLab();
  tl.innerHTML = `Name <span class="u-opt">Optional</span>`;
  q('.cqe [data-in="title"]').placeholder = "Add a name";
  q(".cqe .tw").after(tl, grp, err);
  q(".cqe .tw").classList.add("u-tight");
  tlab.innerHTML = "Time";
};
OPTS["name.2"] = async () => { // no name field; it names itself, tap to rename
  setHero("Set the time");
  const tl = titleLab(), grp = tl.nextElementSibling;
  tl.style.display = grp.style.display = "none";
  timeLab().innerHTML = "Time";
  after(q(".cqe .tw"), `<button class="u-autoname">${IPEN(15)}<span>Called <b>7:30 AM alarm</b></span><em>Rename</em></button>`);
};
OPTS["name.3"] = async () => { // one page: time, then simple rows, then Set alarm
  setHero("New alarm"); q(".cqe .progress").style.visibility = "hidden"; q(".cqe [data-stepn]").textContent = "";
  const tl = titleLab(), grp = tl.nextElementSibling;
  tl.style.display = grp.style.display = "none";
  timeLab().innerHTML = "Time";
  q(".cqe .tw").classList.add("u-tight");
  after(q(".cqe .tw"), `<div class="grp u-rows">
    <div class="frow"><span class="flab">Day</span><span class="fval">Tomorrow ${ICHEV}</span></div>
    <div class="frow"><span class="flab">Name</span><span class="fval u-dim">Optional ${ICHEV}</span></div>
    <div class="frow"><span class="flab">Rings for</span><span class="fval">Everyone ${ICHEV}</span></div></div>`);
  const f = q(".cqe .foot"); f.classList.add("u-one"); q('[data-act="next"]', f).textContent = "Set alarm";
};

// ---------- 3. Clear about which day it rings (editor) ----------
OPTS["day.1"] = async () => { // a sentence under the time that always says when it rings
  after(q(".cqe .tw"), `<button class="u-when">${ICAL}<span>Rings <b>tomorrow</b> · Mon, Dec 7</span>${ICHEV}</button>`);
  q(".cqe .tw").classList.add("u-tight");
};
OPTS["day.2"] = async () => { // pick the day right on the time screen
  q(".cqe .tw").classList.add("u-tight");
  after(q(".cqe .tw"), `<div><p class="lab">Day</p><div class="u-chips"><button>Today</button><button class="on">Tomorrow</button><button>${ICAL}Pick</button><button>Repeat</button></div></div>`);
};
OPTS["day.3"] = async () => { // smart default: next time it can ring, with a live countdown
  const its = qa('.cqe [data-w="h"] .it[data-v]').filter((n) => n.dataset.v !== "");
  its.forEach((n, i) => { n.innerHTML = CQ.led(String([12, 1, 2, 3, 4][i]).padStart(2, "0"), 6, 2.3); }); // center 02
  const mits = qa('.cqe [data-w="m"] .it[data-v]').filter((n) => n.dataset.v !== "");
  mits.forEach((n, i) => { n.innerHTML = CQ.led(String(45 + i).padStart(2, "0"), 6, 2.3); }); // center 47
  q('.cqe .ap [data-ap="1"]')?.click();
  q(".cqe .tw").classList.add("u-tight");
  after(q(".cqe .tw"), `<div class="u-count"><b>Today</b><span>Rings in 1 min</span></div>`);
};

// ---------- 4. Sign-up name field (welcome -> name) ----------
OPTS["su.1"] = async () => { document.documentElement.classList.add("u-su1"); const i = q("#first"); i.placeholder = "Type your first name"; };
OPTS["su.2"] = async () => {
  document.documentElement.classList.add("u-su2"); const i = q("#first"); i.placeholder = "";
  const f = q("#f-first"); f.append(el(`<span class="u-caret"></span>`));
  after(f, `<p class="u-hint">Type your name so your team knows who’s up.</p>`);
};
OPTS["su.3"] = async () => {
  document.documentElement.classList.add("u-su3"); const i = q("#first"); i.placeholder = "Your name";
  q("#f-first").append(el(`<span class="u-pen">${IPEN(20)}</span>`));
  const c = qa("button").find((b) => /Continue/.test(b.textContent)); if (c) { c.textContent = "Type your name to continue"; c.classList.add("u-off"); }
};

// ---------- 5. Edit button on the home screen ----------
const ringIcon = () => { const t = q(".hpg .tag.ring"); if (t) { t.innerHTML = IBELL; t.classList.add("u-icon"); t.setAttribute("aria-label", "Rings"); } };
OPTS["ed.1"] = async () => { // a real "Edit alarm" button under the title
  ringIcon(); const b = q(".hpg .editc"); b.style.display = "none";
  after(q(".hpg .titlerow"), `<div class="u-editrow"><button class="u-editpill">${IPEN(16)}Edit alarm</button></div>`);
};
OPTS["ed.2"] = async () => { // the pencil gets a ring and size, top right
  ringIcon(); const b = q(".hpg .editc"); b.classList.add("u-ring"); b.innerHTML = IPEN(20);
  document.documentElement.classList.add("u-ed2");
};
OPTS["ed.3"] = async () => { // tap the clock to edit
  ringIcon(); q(".hpg .editc").style.display = "none";
  const d = q(".hpg .dial"); d.classList.add("u-tapdial");
  d.append(el(`<span class="u-dialedit">${IPEN(15)}Tap to edit</span>`));
};

// ---------- 6. Exact wake time when you tap a person (ring screen) ----------
const wakeStr = (i = 0) => { const d = new Date(CQ.st.alarms[0].ring.wakes[i].at); return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" }); };
const rows = () => qa(".layer.ring .row:not(.asleep)");
const sec = (row, s) => { const tm = q(".tm", row); const [hm, ap] = tm.textContent.split(" "); return `${hm}:${String(s).padStart(2, "0")} ${ap}`; };
OPTS["pr.1"] = async () => { // seconds right in the list
  q(".layer.ring .sum").click(); await wait(700);
  const r = rows(); [[r[0], 0, "+9s"], [r[1], 1, "+41s"]].forEach(([row, i, d]) => { const tm = q(".tm", row); tm.innerHTML = `${wakeStr(i)}<small class="u-d">${d} after ring</small>`; tm.classList.add("u-two"); });
};
OPTS["pr.2"] = async () => { // tap a row and it opens a small card
  q(".layer.ring .sum").click(); await wait(700);
  const r = rows()[0]; r.classList.add("u-open");
  after(r, `<div class="u-card"><div><small>Up at</small><b>${wakeStr(0)}</b></div><div><small>After it rang</small><b>9.4 sec</b></div><div><small>Place</small><b>1st of 4</b></div></div>`);
};
OPTS["pr.3"] = async () => { // tap a face on the clock for a bubble
  const c = q(".layer.ring .chip"); c.classList.add("u-sel");
  const r = c.getBoundingClientRect();
  document.body.append(el(`<div class="u-bub" style="left:${r.left + r.width / 2}px;top:${r.bottom + 10}px"><b>Kat Rivera</b><span>Up at ${wakeStr()}</span><span class="u-l">9.4 sec after it rang · 1st</span></div>`));
};

// ================= Round 6b (Nathan's sketch, Dec 6) =================
const toStep = async (n) => { // fill the title so Next is allowed, then walk to step n (0-based)
  const t = q('.cqe [data-in="title"]'); t.value = "x"; t.dispatchEvent(new Event("input", { bubbles: true }));
  for (let i = 0; i < n; i++) { q('.cqe [data-act="next"]').click(); await wait(700); }
};
const killTitle = () => { const tl = titleLab(); if (!tl) return; const g = tl.nextElementSibling, e = g.nextElementSibling; [tl, g, e].forEach((n) => (n.style.display = "none")); };
// Long curved path: 9 numbers per column, each column bows out at the ends like the sketch's orange lines.
const longWheel = (w, vals, dir, { step = 66, bow = 4, shrink = 0.1 } = {}) => {
  const lw = q(`.cqe [data-w="${w}"]`); lw.innerHTML = ""; lw.classList.add("u-long");
  vals.forEach((v, i) => {
    const d = i - 4, a = Math.abs(d);
    const it = el(`<div class="it${d ? "" : " c"}">${CQ.led(String(v).padStart(2, "0"), 6, 2.3)}</div>`);
    it.style.transform = `translate(-50%,-50%) translate(${dir * bow * d * d}px, ${-d * step}px) scale(${Math.max(0.3, 1 - shrink * a)})`;
    it.style.opacity = Math.max(0.08, 1 - 0.21 * a);
    lw.append(it);
  });
};
const longTime = (o) => {
  killTitle(); setHero("Set the time"); timeLab().style.display = "none";
  qa(".cqe .chv").forEach((c) => (c.style.visibility = "hidden"));
  longWheel("h", [3, 4, 5, 6, 7, 8, 9, 10, 11], -1, o); // index 0 sits at the bottom
  longWheel("m", [26, 27, 28, 29, 30, 31, 32, 33, 34], 1, o);
  q(".cqe .tw").classList.add("u-longtw"); hideAp();
};
const glow = (cls, sel = "pm") => q(".cqe .scr").append(el(`<div class="u-apg ${cls}" data-sel="${sel}"><button class="am">AM</button><button class="pm">PM</button></div>`));

OPTS["t.1"] = async () => { longTime(); glow("g1"); };              // corner glows, chosen one bright
OPTS["t.2"] = async () => { longTime(); glow("g2"); };              // both glows full, chosen one gets a ring
OPTS["t.3"] = async () => { longTime({ step: 62, bow: 6.5, shrink: 0.12 }); glow("g3"); }; // stronger oval, one blended band

// Step 2: today dot + the chosen day in the big heading
const dotToday = () => { const t = q(".cqe .cc.today"); if (t) t.classList.add("u-dot"); };
OPTS["d.1"] = async () => { await toStep(1); dotToday(); setHero("Tomorrow, Dec 7"); };
OPTS["d.2"] = async () => { await toStep(1); dotToday(); setHero("Rings tomorrow");
  q(".cqe .tf .hero").after(el(`<p class="u-herosub">Monday, December 7 at 7:30 AM</p>`)); };
OPTS["d.3"] = async () => { await toStep(1); dotToday(); setHero("Mon, Dec 7");
  q(".cqe .calhd").classList.add("u-calhd"); q(".cqe .calhd b").after(el(`<span class="u-todaychip"><i></i>Today</span>`)); };

// Step 3: the name lives here
const nameField = (lab, ph) => el(`<div><p class="lab">${lab}</p><div class="grp"><label class="frow"><input class="u-namein" placeholder="${ph}" autocomplete="off"></label></div></div>`);
OPTS["n.1"] = async () => { await toStep(2); setHero("Name it"); q(".cqe .pg-det").prepend(nameField(`Name <span class="u-opt">Optional</span>`, "7:30 AM alarm")); };
OPTS["n.2"] = async () => { await toStep(2); setHero("Tomorrow at 7:30 AM"); q(".cqe .pg-det").prepend(nameField(`Name <span class="u-opt">Optional</span>`, "Add a name")); };
OPTS["n.3"] = async () => { await toStep(2); const h = q(".cqe .tf .hero"); h.innerHTML = `<span class="u-hname">Add a name</span>${IPEN(22)}`; h.classList.add("u-heroin");
  q(".cqe .tf .hero").after(el(`<p class="u-herosub">Optional · Tomorrow at 7:30 AM</p>`)); };

// Sign-up pick: ready to type, no hint line
OPTS["su.4"] = async () => { document.documentElement.classList.add("u-su2"); q("#first").placeholder = ""; q("#f-first").append(el(`<span class="u-caret"></span>`)); };

OPTS["d.0"] = async () => { await toStep(1); };
OPTS["n.0"] = async () => { await toStep(2); };

// ================= Round 6c (Dec 6, second sketch) =================
// Time: one blended band with grain, the pick marked with a white pill
OPTS["t.4"] = async () => { longTime({ step: 62, bow: 6.5, shrink: 0.12 }); glow("g3 g4"); };
// Step 3: Name, Location, Rings for in one box with chevrons; sounds as half-circle cards at the bottom
OPTS["n.4"] = async () => {
  await toStep(2); setHero("Tomorrow at 7:30 AM");
  const pg = q(".cqe .pg-det"); [...pg.children].forEach((c) => (c.style.display = "none"));
  const faces = ["NW", "GH", "KR"].map((x) => `<span class="av">${x}</span>`).join("");
  pg.prepend(el(`<div class="grp u-rows3">
    <div class="frow"><span class="flab">Name</span><span class="fval u-dim">Optional ${ICHEV}</span></div>
    <div class="frow"><span class="flab">Location</span><span class="fval u-dim">Optional ${ICHEV}</span></div>
    <div class="frow"><span class="flab">Rings for</span><span class="fval"><span class="fstack"><span class="faces">${faces}</span></span>Everyone ${ICHEV}</span></div></div>`));
  q(".cqe .scr").append(el(`<div class="u-snd">
    <p class="u-sndlab">Sound<b>Classic Bell</b></p>
    <div class="u-domes">
      <div class="u-dome on" style="--c1:rgba(150,220,70,.75);--c2:rgba(40,120,130,.6)"><img src="ut6-img/bell.webp" alt="Classic Bell"></div>
      <div class="u-dome" style="--c1:rgba(140,210,60,.6);--c2:rgba(40,110,130,.55)"><img src="ut6-img/marimba.webp" alt="Marimba"></div>
    </div>
    <div class="u-sdots"><i class="on"></i><i></i><i></i><i></i></div></div>`));
};

// ================= Round 6d: 9 sound tiles with grainy mesh gradients =================
const sv = (p) => `<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const SOUNDS = [ // name, icon, base, three color blobs
  ["Classic Bell", sv('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>'), "#062a27", "#d5f8a0", "#1fd1b5", "#0e6e8c"],
  ["Marimba", sv('<path d="M4 7h3v9H4zM9 7h3v7H9zM14 7h3v5h-3zM19 7h1.5v3H19M3 19h18"/>'), "#3a0d2e", "#ffb347", "#ff4e6a", "#a0306a"],
  ["Radar Ping", sv('<circle cx="12" cy="12" r="2"/><path d="M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>'), "#07081f", "#00e5ff", "#6c3bff", "#2a1a8a"],
  ["Buzzer", sv('<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>'), "#2a0606", "#ff2d2d", "#ffb347", "#8a0f1f"],
  ["Stadium Horn", sv('<path d="M4 10v4h3l6 4V6L7 10zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'), "#0a1236", "#2b5bff", "#ffcc33", "#1b2f8f"],
  ["Air Horn", sv('<path d="M3 10h4l9-5v14l-9-5H3zM7 14v4a2 2 0 0 0 2 2h1"/>'), "#2b0f3d", "#ff3cac", "#ffe259", "#784ba0"],
  ["Wind Chimes", sv('<path d="M4 4h16M7 4v9M12 4v13M17 4v7"/><rect x="5.6" y="13" width="2.8" height="4" rx="1"/><rect x="10.6" y="17" width="2.8" height="3.5" rx="1"/><rect x="15.6" y="11" width="2.8" height="4" rx="1"/>'), "#251d4d", "#c3a6ff", "#a8ffe0", "#6a5acd"],
  ["Sunrise", sv('<path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 6v3M5 10.5l1.8 1.5M19 10.5 17.2 12M8.5 21h7"/>'), "#2c1240", "#ffb88c", "#de6262", "#ff7a3d"],
  ["Your own", sv('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>'), "#141418", "#e0e0e0", "#8ec5fc", "#e0c3fc"],
];
const tile = ([n, ic, base, a, b, c], on) => `<button class="u-tile${on ? " on" : ""}" style="--base:${base};--a:${a};--b:${b};--c:${c}">
  <span class="u-tbg"></span><span class="u-tgr"></span><span class="u-tic">${ic}</span><span class="u-tnm">${n}</span>${on ? `<span class="u-tck">${IPEN(0).replace(/<path.*<\/svg>/, "")}</span>` : ""}</button>`;
const soundGrid = async (sel) => {
  await toStep(2); setHero("Tomorrow at 7:30 AM");
  const pg = q(".cqe .pg-det"); [...pg.children].forEach((c) => (c.style.display = "none"));
  const faces = ["NW", "GH", "KR"].map((x) => `<span class="av">${x}</span>`).join("");
  pg.prepend(el(`<div class="grp u-rows3">
    <div class="frow"><span class="flab">Name</span><span class="fval u-dim">Optional ${ICHEV}</span></div>
    <div class="frow"><span class="flab">Location</span><span class="fval u-dim">Optional ${ICHEV}</span></div>
    <div class="frow"><span class="flab">Rings for</span><span class="fval"><span class="fstack"><span class="faces">${faces}</span></span>Everyone ${ICHEV}</span></div></div>`));
  pg.append(el(`<div class="u-sgrid-wrap"><p class="u-shd"><span>Sound</span><b class="${sel == null ? "u-choose" : ""}">${sel == null ? "Choose sound" : SOUNDS[sel][0]}</b></p>
    <div class="u-sgrid">${SOUNDS.map((s, i) => tile(s, i === sel)).join("")}</div></div>`));
};
OPTS["n.5"] = () => soundGrid(0);      // Classic Bell picked
OPTS["n.6"] = () => soundGrid(null);   // nothing picked yet
// Step 1 with "Set alarm" as the heading
OPTS["t.5"] = async () => { await OPTS["t.4"](); setHero("Set alarm"); };

// ================= Round 6e: unique tile gradients + the pick radiates behind everything =================
// Each sound: its own recipe (orb spots, blur, linear / radial / conic), and two glow colors for the backdrop.
const LOOK = {
  "Classic Bell": { blur: 10, g: ["#b7f07a", "#1fbfae"], bg: "radial-gradient(120% 90% at 0% 0%, #d5f8a0 0%, transparent 55%), radial-gradient(90% 120% at 100% 100%, #0e6e8c 0%, transparent 60%), linear-gradient(160deg, #1fd1b5, #062a27)" },
  "Marimba":      { blur: 2,  g: ["#ff9f45", "#ff4e6a"], bg: "radial-gradient(38% 38% at 78% 22%, #ffd27a, transparent 70%), linear-gradient(115deg, #ffb347 0%, #ff4e6a 46%, #a0306a 72%, #3a0d2e 100%)" },
  "Radar Ping":   { blur: 8,  g: ["#00d9ff", "#6c3bff"], bg: "conic-gradient(from 210deg at 30% 70%, #00e5ff, #6c3bff 35%, #07081f 60%, #2a1a8a 80%, #00e5ff)" },
  "Buzzer":       { blur: 0,  g: ["#ff3b2d", "#ffae42"], bg: "radial-gradient(48% 48% at 38% 42%, #ffb347, transparent 72%), radial-gradient(52% 52% at 64% 62%, #ff2d2d, transparent 72%), radial-gradient(60% 50% at 20% 100%, #8a0f1f, transparent 70%), #2a0606" },
  "Stadium Horn": { blur: 4,  g: ["#2b5bff", "#ffcc33"], bg: "linear-gradient(180deg, #ffcc33 0%, #ff8a3d 18%, #2b5bff 55%, #0a1236 100%)" },
  "Air Horn":     { blur: 18, g: ["#ff3cac", "#ffe259"], bg: "radial-gradient(70% 60% at 82% 18%, #ffe259, transparent 65%), radial-gradient(85% 80% at 8% 92%, #ff3cac, transparent 70%), #784ba0" },
  "Wind Chimes":  { blur: 6,  g: ["#a8ffe0", "#c3a6ff"], bg: "radial-gradient(45% 35% at 70% 30%, rgba(255,255,255,.7), transparent 70%), linear-gradient(90deg, #a8ffe0, #c3a6ff 52%, #6a5acd)" },
  "Sunrise":      { blur: 3,  g: ["#ffb88c", "#de6262"], bg: "radial-gradient(95% 72% at 50% 112%, #ffe6a8 0%, #ffb88c 24%, #de6262 52%, #2c1240 100%)" },
  "Your own":     { blur: 14, g: ["#8ec5fc", "#e0c3fc"], bg: "conic-gradient(from 90deg at 60% 40%, #e0e0e0, #8ec5fc, #e0c3fc, #8a8a8a, #e0e0e0)" },
};
const radiate = (tileEl, instant) => {
  const scr = q(".cqe .scr"); let box = q(".u-rad", scr);
  if (!box) { box = el(`<div class="u-rad"><i></i><i></i><b></b></div>`); scr.prepend(box); }
  const name = q(".u-tnm", tileEl).textContent, [c1, c2] = LOOK[name].g;
  const s = scr.getBoundingClientRect(), t = tileEl.getBoundingClientRect();
  const x = ((t.left + t.width / 2 - s.left) / s.width) * 100, y = ((t.top + t.height / 2 - s.top) / s.height) * 100;
  const [a, b] = box.querySelectorAll("i"), next = a.classList.contains("on") ? b : a, prev = next === a ? b : a;
  next.style.background = `radial-gradient(85% 55% at ${x}% ${y}%, ${c1} 0%, ${c1}aa 22%, ${c1}33 48%, transparent 72%), radial-gradient(120% 45% at ${100 - x * 0.6}% 104%, ${c2} 0%, ${c2}88 35%, transparent 75%)`;
  if (instant) { next.style.transition = prev.style.transition = "none"; }
  next.classList.add("on"); prev.classList.remove("on");
  qa(".u-tile").forEach((n) => n.classList.toggle("on", n === tileEl));
  qa(".u-tile .u-tck").forEach((n) => n.remove()); tileEl.append(el(`<span class="u-tck"></span>`));
  const hd = q(".u-shd b"); hd.textContent = name; hd.classList.remove("u-choose");
};
const lookTiles = () => qa(".u-tile").forEach((n) => { const L = LOOK[q(".u-tnm", n).textContent]; const bg = q(".u-tbg", n); bg.style.background = L.bg; bg.style.filter = `blur(${L.blur}px) saturate(1.15)`; });
OPTS["n.7"] = async () => { // Classic Bell picked, glow spreads behind everything
  await soundGrid(null); lookTiles(); document.documentElement.classList.add("u-radon");
  qa(".u-tile").forEach((n) => n.addEventListener("click", () => radiate(n)));
  radiate(qa(".u-tile")[+(OPT.split("-")[1] || 0)] || qa(".u-tile")[0], true);
};
for (const i of [0, 5, 2, 7]) OPTS[`n.7-${i}`] = OPTS["n.7"];

// ================= Round 6f: the pick is one continuous gradient =================
// The picked tile is a window: its gradient is drawn on one big box (the whole lower screen),
// and the backdrop draws the same gradient on the same box, so the tile's colors carry on past its edges.
const big = () => { // the shared box, in .scr coordinates
  const scr = q(".cqe .scr").getBoundingClientRect(), g = q(".u-sgrid").getBoundingClientRect();
  return { left: 0, top: g.top - scr.top - 70, width: scr.width, height: scr.bottom - g.top + 70, sl: scr.left, st: scr.top };
};
const pick = (tileEl, instant) => {
  const scr = q(".cqe .scr"), R = big(), name = q(".u-tnm", tileEl).textContent, L = LOOK[name];
  let box = q(".u-cont", scr);
  if (!box) { box = el(`<div class="u-cont"><i></i><i></i><b></b></div>`); scr.prepend(box); }
  Object.assign(box.style, { top: `${R.top}px`, height: `${R.height}px` });
  const [a, b] = box.querySelectorAll("i"), next = a.classList.contains("on") ? b : a, prev = next === a ? b : a;
  next.style.background = L.own ? "none" : L.bg; next.style.filter = `blur(${L.blur * 2.5}px) saturate(1.15)`;
  if (instant) next.style.transition = prev.style.transition = "none";
  next.classList.add("on"); prev.classList.remove("on"); box.classList.toggle("u-none", !!L.own);
  qa(".u-tile").forEach((n) => { // reset every tile to its own look, then make the pick a window
    const bg = q(".u-tbg", n), Ln = LOOK[q(".u-tnm", n).textContent];
    n.classList.remove("on", "u-win"); bg.removeAttribute("style");
    if (!Ln.own) { bg.style.background = Ln.bg; bg.style.filter = `blur(${Ln.blur}px) saturate(1.15)`; }
  });
  qa(".u-tile .u-tck").forEach((n) => n.remove());
  tileEl.classList.add("on"); tileEl.append(el(`<span class="u-tck"></span>`));
  if (!L.own) tileEl.classList.add("u-win"); // see-through: it shows the backdrop, so the two always match, even mid-fade
  const hd = q(".u-shd b"); hd.textContent = name; hd.classList.remove("u-choose");
};
OPTS["n.8"] = async () => {
  await soundGrid(null);
  LOOK["Your own"].own = true;
  qa(".u-tile").find((n) => q(".u-tnm", n).textContent === "Your own").classList.add("u-own");
  lookTiles(); document.documentElement.classList.add("u-conton");
  qa(".u-tile").forEach((n) => n.addEventListener("click", () => pick(n)));
  pick(qa(".u-tile")[+(OPT.split("-")[1] || 0)] || qa(".u-tile")[0], true);
};
for (const i of [5, 2, 8]) OPTS[`n.8-${i}`] = OPTS["n.8"];

// ================= Round 6g: morphing mesh, glass pick, micro-interactions =================
// The backdrop is ONE mesh (4 color orbs on a base). Each sound sets the orbs' colors, spots and sizes,
// and CSS transitions the registered properties, so the gradient morphs from one sound into the next.
const SLOWX = () => +(getComputedStyle(document.documentElement).getPropertyValue("--slow") || 1);
const MESH = { // base, then 4 orbs: [color, x%, y%, size%]. Orb 1 is moved to sit on the tapped tile.
  "Classic Bell": ["#06302b", ["#c9f58c", 0, 0, 62], ["#1fd1b5", 80, 35, 70], ["#0e6e8c", 85, 95, 80], ["#2fa37a", 15, 90, 60]],
  "Marimba":      ["#3a0d2e", ["#ffb347", 0, 0, 58], ["#ff4e6a", 78, 30, 70], ["#a0306a", 30, 95, 75], ["#ffd27a", 90, 85, 45]],
  "Radar Ping":   ["#07081f", ["#00e5ff", 0, 0, 55], ["#6c3bff", 20, 60, 75], ["#2a1a8a", 85, 90, 70], ["#00b3ff", 90, 25, 40]],
  "Buzzer":       ["#2a0606", ["#ffb347", 0, 0, 55], ["#ff2d2d", 65, 55, 70], ["#8a0f1f", 15, 95, 70], ["#ff7a2d", 90, 15, 45]],
  "Stadium Horn": ["#0a1236", ["#ffcc33", 0, 0, 55], ["#2b5bff", 50, 70, 85], ["#ff8a3d", 90, 20, 45], ["#1b2f8f", 10, 95, 70]],
  "Air Horn":     ["#4a2470", ["#ff3cac", 0, 0, 65], ["#ffe259", 88, 85, 60], ["#784ba0", 20, 85, 75], ["#ff7ad0", 85, 20, 50]],
  "Wind Chimes":  ["#2b2460", ["#a8ffe0", 0, 0, 60], ["#c3a6ff", 75, 40, 70], ["#6a5acd", 30, 95, 75], ["#e8fff6", 90, 90, 40]],
  "Sunrise":      ["#2c1240", ["#ffb88c", 0, 0, 55], ["#de6262", 50, 85, 80], ["#ffe6a8", 50, 105, 50], ["#7a2f6a", 90, 20, 55]],
  "Your own":     ["#121212", ["#12121200", 0, 0, 40], ["#12121200", 50, 50, 40], ["#12121200", 50, 90, 40], ["#12121200", 90, 20, 40]],
};
const meshSet = (box, name, tileEl) => {
  const [base, ...orbs] = MESH[name], b = box.getBoundingClientRect(), t = tileEl.getBoundingClientRect(), m = box.querySelector("i");
  const tx = ((t.left + t.width / 2 - b.left) / b.width) * 100, ty = ((t.top + t.height / 2 - b.top) / b.height) * 100;
  m.style.setProperty("--base", base);
  orbs.forEach(([c, x, y, r], i) => {
    if (i === 0) { x = tx; y = ty; }
    m.style.setProperty(`--c${i + 1}`, c); m.style.setProperty(`--x${i + 1}`, `${x}%`); m.style.setProperty(`--y${i + 1}`, `${y}%`); m.style.setProperty(`--r${i + 1}`, `${r}%`);
  });
  box.classList.toggle("u-none", name === "Your own");
};
const ICON_MOVE = { "Classic Bell": "swing", "Wind Chimes": "swing", "Radar Ping": "pulse", "Your own": "pulse" };
const micro = (tileEl, name) => {
  const k = SLOWX(), sp = "cubic-bezier(.34,1.56,.64,1)";
  tileEl.animate([{ transform: "scale(1)" }, { transform: "scale(.92)", offset: .18 }, { transform: "scale(1.05)", offset: .55 }, { transform: "scale(1)" }], { duration: 620 * k, easing: "cubic-bezier(.23,1,.32,1)" });
  const ic = q(".u-tic", tileEl), mv = ICON_MOVE[name] || "hop";
  ic.animate(mv === "swing" ? [{ transform: "rotate(0)" }, { transform: "rotate(-16deg)" }, { transform: "rotate(12deg)" }, { transform: "rotate(-6deg)" }, { transform: "rotate(0)" }]
    : mv === "pulse" ? [{ transform: "scale(1)" }, { transform: "scale(1.25)" }, { transform: "scale(.95)" }, { transform: "scale(1)" }]
    : [{ transform: "translateY(0)" }, { transform: "translateY(-7px)" }, { transform: "translateY(1px)" }, { transform: "translateY(0)" }], { duration: 700 * k, easing: "ease-out" });
  const ck = q(".u-tck", tileEl); ck?.animate([{ transform: "scale(0) rotate(-45deg)", opacity: 0 }, { transform: "scale(1.2) rotate(0)", opacity: 1, offset: .6 }, { transform: "scale(1)", opacity: 1 }], { duration: 480 * k, easing: sp });
  const hd = q(".u-shd b"); hd.animate([{ transform: "translateY(10px)", opacity: 0, filter: "blur(4px)" }, { transform: "none", opacity: 1, filter: "blur(0)" }], { duration: 420 * k, easing: "cubic-bezier(.23,1,.32,1)" });
};
const pick2 = (tileEl, instant) => {
  const scr = q(".cqe .scr"), name = q(".u-tnm", tileEl).textContent;
  let box = q(".u-mesh", scr);
  if (!box) {
    box = el(`<div class="u-mesh"><i></i><b></b></div>`); scr.prepend(box);
    const s = scr.getBoundingClientRect(), d = q(".u-rows3").getBoundingClientRect();
    box.style.top = `${d.top - s.top + 40}px`; // starts inside the details box so it fades up underneath it
  }
  if (instant) box.classList.add("u-inst");
  meshSet(box, name, tileEl);
  if (instant) requestAnimationFrame(() => requestAnimationFrame(() => box.classList.remove("u-inst")));
  qa(".u-tile").forEach((n) => n.classList.remove("u-sel"));
  qa(".u-tile .u-tck").forEach((n) => n.remove());
  tileEl.classList.add("u-sel"); tileEl.append(el(`<span class="u-tck"></span>`));
  const hd = q(".u-shd b"); hd.textContent = name; hd.classList.remove("u-choose");
  if (!instant) micro(tileEl, name);
  if (!instant && name === "Your own") setTimeout(ownSheet, 450 * SLOWX());
};
const ownSheet = () => {
  const scr = q(".cqe .scr"), k = SLOWX();
  const sc = el(`<div class="u-scrim"></div>`), sh = el(`<div class="u-ownsheet">
    <div class="grab"></div><b class="display">Your own sound</b><p>Up to 30 seconds. Everyone on the team hears it.</p>
    <button class="u-ownopt">${sv('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>')}<span><b>Record your voice</b><small>Tap, talk, done</small></span>${ICHEV}</button>
    <button class="u-ownopt">${sv('<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>')}<span><b>Pick a song or video</b><small>From your phone. We keep only the sound, then you trim it.</small></span>${ICHEV}</button></div>`);
  scr.append(sc, sh);
  sc.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 * k, fill: "both" });
  sh.animate([{ transform: "translateY(105%)" }, { transform: "none" }], { duration: 520 * k, easing: "cubic-bezier(.32,.72,0,1)", fill: "both" });
};
OPTS["n.9"] = async () => {
  await soundGrid(null);
  LOOK["Your own"].own = true;
  qa(".u-tile").find((n) => q(".u-tnm", n).textContent === "Your own").classList.add("u-own");
  lookTiles(); document.documentElement.classList.add("u-meshon");
  qa(".u-tile").forEach((n) => n.addEventListener("click", () => pick2(n)));
  pick2(qa(".u-tile")[+(OPT.split("-")[1] || 0)] || qa(".u-tile")[0], true);
};
for (const i of [5, 2, 8]) OPTS[`n.9-${i}`] = OPTS["n.9"];
// Your own: a small sheet with the two ways in
OPTS["n.10"] = async () => { await OPTS["n.9"](); ownSheet(); };

// ================= Round 6h: instant pick, 1s strong-curve backdrop, drawn check =================
const CHECK = `<span class="u-tck2"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M5 12.5 10 17 19 7"/></svg></span>`;
const drawCheck = (tileEl, instant) => {
  qa(".u-tile .u-tck, .u-tile .u-tck2").forEach((n) => n.remove());
  const c = el(CHECK); tileEl.append(c); const path = q("path", c), k = SLOWX();
  if (instant) { path.style.strokeDashoffset = 0; return; }
  c.animate([{ transform: "scale(0)", opacity: 0 }, { transform: "scale(1.18)", opacity: 1, offset: .55 }, { transform: "scale(1)", opacity: 1 }], { duration: 380 * k, easing: "cubic-bezier(.34,1.56,.64,1)", fill: "both" });
  path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 300 * k, delay: 140 * k, easing: "cubic-bezier(.65,0,.35,1)", fill: "both" });
};
const pick3 = (tileEl, instant) => {
  const scr = q(".cqe .scr"), name = q(".u-tnm", tileEl).textContent;
  let box = q(".u-mesh", scr);
  if (!box) { box = el(`<div class="u-mesh"><i></i><b></b></div>`); scr.prepend(box); const s = scr.getBoundingClientRect(), d = q(".u-rows3").getBoundingClientRect(); box.style.top = `${d.top - s.top + 40}px`; }
  // 1) selection: instant
  qa(".u-tile").forEach((n) => n.classList.remove("u-sel")); tileEl.classList.add("u-sel");
  const hd = q(".u-shd b"); hd.textContent = name; hd.classList.remove("u-choose");
  drawCheck(tileEl, instant);
  // 2) backdrop: catches up over 1s on a strong ease-in-out
  if (instant) box.classList.add("u-inst");
  meshSet(box, name, tileEl);
  if (instant) requestAnimationFrame(() => requestAnimationFrame(() => box.classList.remove("u-inst")));
  if (!instant) { micro(tileEl, name); if (name === "Your own") setTimeout(ownSheet, 450 * SLOWX()); }
};
OPTS["n.11"] = async () => {
  await soundGrid(null);
  LOOK["Your own"].own = true;
  qa(".u-tile").find((n) => q(".u-tnm", n).textContent === "Your own").classList.add("u-own");
  lookTiles(); document.documentElement.classList.add("u-meshon");
  qa(".u-tile").forEach((n) => n.addEventListener("click", () => pick3(n)));
  pick3(qa(".u-tile")[0], true);
};
