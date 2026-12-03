// Clique Clock web. Talks to the shared Supabase server (same one the TestFlight app uses).
"use strict";

// ---------- device identity (no logins: this phone remembers you) ----------
const rnd = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const uuid = () => { const h = rnd(16).split(""); h[12] = "4"; h[16] = "89ab"[parseInt(h[16], 16) & 3]; const x = h.join(""); return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`; };
const L = Object.assign({ id: crypto.randomUUID ? crypto.randomUUID() : uuid(), secret: rnd(24), first: "", last: "", team: null, screen: "welcome", stack: [], registered: false },
  (() => { try { return JSON.parse(localStorage.getItem("cc2") || "{}"); } catch { return {}; } })());
const save = () => { try { localStorage.setItem("cc2", JSON.stringify(L)); } catch {} };
save();

const app = document.getElementById("app");
const $ = (s, r = app) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let teams = [], st = null, draft = {}, navAt = 0, serverOffset = 0, stateSeq = 0;
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
let landing = false; // true while the check mark is flying into your chip
const now = () => Date.now() + serverOffset; // server clock, so a phone with a wrong clock still agrees

// ---------- server ----------
async function rpc(fn, args = {}) {
  const r = await fetch(`${CC_CONFIG.url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: CC_CONFIG.key, Authorization: `Bearer ${CC_CONFIG.key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_device: L.id, p_secret: L.secret, ...args }),
  });
  const txt = await r.text();
  if (!r.ok) { let m = txt; try { m = JSON.parse(txt).message; } catch {} throw new Error(m); }
  return txt ? JSON.parse(txt) : null;
}
async function loadTeams() {
  teams = await rpc("cc_my_teams");
  if (!teams.find((t) => t.id === L.team)) L.team = teams[0]?.id || null;
  save();
}
async function loadState() {
  const team = L.team, seq = ++stateSeq;
  if (!team) { st = null; return; }
  try {
    const s2 = await rpc("cc_team_state", { p_team: team });
    if (seq !== stateSeq || team !== L.team) return; // a newer request or a team switch won
    st = s2; serverOffset = Date.parse(st.now) - Date.now();
  } catch (e) {
    if (/not on this team/.test(e.message)) { st = null; await loadTeams(); if (L.screen === "home") render("fade"); }
  }
}

// ---------- time helpers ----------
const h12 = (h) => h % 12 || 12;
const ampm = (h) => (h >= 12 ? "PM" : "AM");
const clock = (d) => `${h12(d.getHours())}:${String(d.getMinutes()).padStart(2, "0")}`;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function nextOccurrence(a) {
  if (!a?.on) return null;
  const n = new Date(now());
  for (let d = 0; d < 8; d++) {
    const t = new Date(n); t.setDate(n.getDate() + d); t.setHours(a.hour, a.minute, 0, 0);
    if (t > n && a.days.includes(t.getDay())) return t;
  }
  return null;
}
const RING_WINDOW = 30 * 60e3;
const myKey = () => (st?.members || []).find((m) => (m.ids || []).includes(L.id))?.id;
const isMe = (m) => (m.ids || []).includes(L.id);
function ringInfo() { // is the team ringing right now, since when, and who's up
  if (!st) return { active: false, recent: false, wakes: [] };
  const t = now();
  const occ = st.occurrence ? Date.parse(st.occurrence) : 0; // when the scheduled alarm last went off (server decides)
  const rAt = st.ring ? Date.parse(st.ring.at) : 0;          // a coach test ring, or the ring for that alarm
  const start = Math.max(occ, rAt);
  const ringIsCurrent = rAt && rAt >= occ - 90e3;
  const wakes = ringIsCurrent ? st.ring.wakes : [];
  const ended = ringIsCurrent && !!st.ring.ended; // the coach ended it early
  const active = !!start && t - start < RING_WINDOW && !ended;
  const recent = !!start && t - start < 18 * 3600e3;
  return { active, recent, start, wakes, iAmUp: wakes.some((w) => w.id === myKey()) };
}

// ---------- LED digits ----------
const FONT = { 0: "01110100011001110101110011000101110", 1: "00100011000010000100001000010001110", 2: "01110100010000100010001000100011111",
  3: "11111000100010000010000011000101110", 4: "00010001100101010010111110001000010", 5: "11111100001111000001000011000101110",
  6: "00110010001000011110100011000101110", 7: "11111000010001000100010000100001000", 8: "01110100011000101110100011000101110",
  9: "01110100011000101111000010001001100" };
function digit(ch, drag) {
  const bits = ch === ":" ? "0010100" : FONT[ch];
  return `<div class="dig${drag ? " drag" : ""}"${drag ? ` data-drag="${drag}"` : ""} style="${ch === ":" ? "--c:1" : ""}">${[...bits].map((b) => `<i class="${b === "1" ? "on" : ""}"></i>`).join("")}</div>`;
}
function led(text, d = 6, g = 2, drag = false) {
  const [hh, mm] = text.split(":");
  return `<div class="led" style="--d:${d}px;--g:${g}px">${[...hh].map((c) => digit(c, drag && "h")).join("")}${digit(":")}${digit(mm[0], drag && "m10")}${digit(mm[1], drag && "m1")}</div>`;
}

// ---------- bits ----------
const initials = (m) => ((m.first?.[0] || "") + (m.last?.[0] || "")).toUpperCase() || "?";
// Team mark: the coach's logo if there is one, otherwise the team's initials. Logos are data:image/jpeg URLs the server validated.
const badge = (t, cls = "") => t?.logo && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(t.logo)
  ? `<span class="badge logo ${cls}"><img src="${t.logo}" alt=""></span>` : `<span class="badge ${cls}">${esc(teamInitials(t?.name || ""))}</span>`;
const teamInitials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
// Asleep avatars get rising z's (zz.css). Each person gets their own phase so a list of sleepers doesn't move in lockstep.
const phase = (id) => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 27) / 10; };
const ZZ = `<span class="zz" aria-hidden="true"><i>z</i><i>z</i><i>z</i></span>`;
const avatar = (m, cls = "") => cls
  ? `<span class="av ${cls}">${esc(initials(m))}${cls.includes("waking") ? ZZ : ""}</span>`
  : `<span class="av asleep" style="--zz-delay:-${phase(m.id)}s">${esc(initials(m))}${ZZ}</span>`;
const back = `<button class="back press" data-act="back"><svg width="10" height="17" viewBox="0 0 10 17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 1.5 1.5 8.5l7 7"/></svg>Back</button>`;
// Figma "Team field" header: back + STEP n OF 3, title, sub, progress bars (step 0 = no steps, just Back)
const head = ({ step, title, sub }) => `<header class="tf">
  <div class="topbar">${L.stack.length ? back : "<span></span>"}${step ? `<span class="step">STEP ${step} OF 3</span>` : ""}</div>
  <div style="height:28px"></div>
  <p class="display h1">${title}</p>
  ${sub ? `<p class="sub">${sub}</p>` : ""}
  ${step ? `<div class="progress">${[1, 2, 3].map((i) => `<i class="${i <= step ? "on" : ""}"></i>`).join("")}</div>` : ""}
</header>`;
const SPLIT = new Set(["welcome", "role", "name", "join", "create", "alarm", "code"]);
const chevron = `<svg class="chev" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5"/></svg>`;
const gear = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>`;
const cells = (code, cur) => [0, 1, 2, 3, 4, 5].map((i) => `<div class="cell glass${cur && i === code.length ? " cur" : ""}">${esc(code[i] || "")}</div>`).join("");

// ---------- screens ----------
const screens = {
  welcome: () => `
    <header class="tf lime grow">
      <div class="brand"><img src="logo.svg" alt="">CLIQUE CLOCK</div>
      <div class="spacer"></div>
      ${led("6:00", 12, 3)}
      <div style="height:10px"></div>
      <p class="display hero">Wake up<br>together.</p>
      <p class="sub">Your coach sets one alarm. The whole team gets up to it.</p>
    </header>
    <div class="bd tight">
      <button class="btn lime" data-act="go" data-to="role">Get started</button>
      <button class="btn ghost" data-act="haveCode">I have a team code</button>
      <p class="note">No password. This phone remembers you.</p>
    </div>`,

  role: () => {
    const r = draft.role || L.role || "coach";
    const opt = (k, t, sub) => `<button class="opt${r === k ? " sel" : ""}" data-act="role" data-v="${k}"><span><b>${t}</b><small>${sub}</small></span><i class="radio"></i></button>`;
    return `
    ${head({ step: 1, title: "Are you a coach or a player?" })}
    <div class="bd">
      ${opt("coach", "Coach", "Set the alarm and see who’s up")}
      ${opt("player", "Player", "Join your team’s alarm")}
      ${opt("parent", "Parent or staff", "Follow along with a team")}
      <div class="spacer"></div>
      <button class="btn lime" data-act="roleNext">Continue</button>
    </div>`;
  },

  name: () => `
    ${head({ step: 2, title: "What should your team call you?", sub: "This is how you show up on the roster." })}
    <div class="bd gap26">
      <label class="field"><span class="label">First name</span><input id="first" maxlength="30" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" value="${esc(L.first)}"></label>
      <label class="field"><span class="label">Last name</span><input id="last" maxlength="30" autocomplete="family-name" autocapitalize="words" enterkeyhint="done" value="${esc(L.last)}"></label>
      <div class="spacer"></div>
      <button class="btn lime" data-act="saveName">Continue</button>
    </div>`,

  join: () => `
    ${head({ step: teams.length ? 0 : 3, title: "Enter your team code", sub: "Your coach can share it from their Clique Clock." })}
    <div class="bd gap18">
      <div class="cells" id="cells"><input id="codein" maxlength="6" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go">${cells(draft.code || "", true)}</div>
      <p class="err" id="err"></p>
      <div id="preview"></div>
      <div class="spacer"></div>
      <button class="btn lime" data-act="joinTeam" id="joinbtn" disabled>Join team</button>
    </div>`,

  create: () => `
    ${head({ step: teams.length ? 0 : 3, title: "Set up your team", sub: "You’re the coach. You set the alarm, everyone wakes up to it." })}
    <div class="bd gap26">
      <label class="field"><span class="label">Team name</span><input id="tname" autocapitalize="words" maxlength="40" enterkeyhint="done" placeholder="Westside Baseball"></label>
      <button class="formrow logorow press" data-act="pickLogo"><span class="label">Logo</span><span class="val" id="logoval">${draft.logo ? `<span class="badge logo"><img src="${draft.logo}" alt=""></span> Change` : "Add"} ${chevR}</span></button>
      <div class="spacer"></div>
      <button class="btn lime" data-act="createTeam">Create team</button>
    </div>`,

  alarm: () => {
    const a = draft;
    return `
    <header class="tf">
      <div class="topbar">${draft.fromCreate ? "<span></span>" : `<button class="back press" data-act="back">Cancel</button>`}<span class="step">${draft.fromCreate ? "NEW TEAM ALARM" : "EDIT ALARM"}</span></div>
      <div style="height:14px"></div>
      <div class="picker"><div id="ledwrap">${led(`${h12(a.hour)}:${String(a.minute).padStart(2, "0")}`, 9, 3, true)}</div>
        <div class="ampm"><button class="${a.hour < 12 ? "on" : ""}" data-act="ampm" data-v="am">AM</button><button class="${a.hour >= 12 ? "on" : ""}" data-act="ampm" data-v="pm">PM</button></div></div>
      <p class="hint">Drag a number up or down to change it</p>
    </header>
    <div class="bd" style="padding-top:6px">
      <label class="formrow"><span class="label">Title</span><input id="atitle" maxlength="40" value="${esc(a.title)}"></label>
      <div class="formrow col"><span class="label">Repeat</span>
        <div class="days">${"SMTWTFS".split("").map((c, i) => `<button class="day${a.days.includes(i) ? " on" : ""}" data-act="day" data-v="${i}" aria-label="${DAYS[i]}">${c}</button>`).join("")}</div></div>
      <label class="formrow"><span class="label">Where</span><input id="awhere" maxlength="40" placeholder="Weight room" value="${esc(a.where)}"></label>
      <div class="spacer"></div>
      <button class="btn gold" data-act="saveAlarm">${draft.fromCreate ? "Send to team" : "Save alarm"}</button>
    </div>`;
  },

  code: () => {
    const t = teams.find((x) => x.id === L.team), a = st?.alarm;
    return `
    <header class="tf">
      <div class="topbar"><span></span><span class="step">ALARM SENT</span></div>
      <div style="height:8px"></div>
      <p class="display h1">Your team’s set.</p>
      ${a ? `<div class="sentline">${led(`${h12(a.hour)}:${String(a.minute).padStart(2, "0")}`, 6.6, 1.65)}<span><b>${esc(a.title)} · ${ampm(a.hour)}</b><small>${a.days.map((d) => DAYS[d]).join(" · ")}${a.where ? " · " + esc(a.where) : ""}</small></span></div>` : ""}
    </header>
    <div class="bd gap14">
      <p class="label">Team code</p>
      <div class="cells gold cascade">${cells(t?.code || "")}</div>
      <p class="small">Players enter this code to join. New players get every future alarm too.</p>
      <div class="spacer"></div>
      <button class="btn gold" data-act="share">Share invite</button>
      <button class="btn ghost" data-act="home">Done</button>
    </div>`;
  },

  home: () => {
    const t = teams.find((x) => x.id === L.team);
    return `
    <div class="homebar">
      <button class="titlebtn press" data-act="switcher" id="pill" aria-haspopup="menu">${badge(t)}<span class="name">${esc(t.name)}</span>${chevron}</button>
      <button class="iconbtn glass press" data-act="settings" aria-label="Settings">${gear}</button>
    </div>
    <div class="homescroll" id="hs">
    <div class="meta"><span class="kicker" id="atitle"></span><span id="metaRight"></span></div>
    <div class="dial" id="dial">
      ${[...Array(60)].map((_, i) => { const a = (i * 6 * Math.PI) / 180; return `<i class="bulb" style="left:${147 + 140 * Math.sin(a)}px;top:${147 - 140 * Math.cos(a)}px"></i>`; }).join("")}
      <div class="face glass"><div class="center" id="center"></div></div>
      <div id="chips"></div>
    </div>
    <div class="teamup" id="teamup"></div>
    <div id="week"></div>
    <div class="list" id="list"></div>
    </div>
    <div id="bottom"></div>
    <div class="scrim" id="scrim" data-act="closeOverlays"></div>
    <div class="switcher glass" id="switcher"></div>
    <div class="sheet glass" id="sheet"></div>`;
  },

  up: () => `
    <div class="spacer"></div>
    <div class="check"><svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#1d2a0c" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M5 12.5 10 17 19 7"/></svg></div>
    <p class="display stage" style="--d:.35s;font-size:44px;text-align:center;margin-top:34px">You’re up.</p>
    <p class="lead stage" style="--d:.42s;text-align:center;margin-top:10px">${esc(draft.rankText || "")}</p>
    <div class="spacer"></div>
    <div style="height:60px"></div>`,
};

// ---------- navigation ----------
function go(to, mode = "push", d = {}) {
  if (Date.now() - navAt < 450) return; // ignore a fast double tap
  if (to !== "home") stopSound();
  if (mode === "push") L.stack.push(L.screen);
  if (to === "home" || to === "up") L.stack = [];

  L.screen = to; save(); navAt = Date.now();
  draft = d; render(mode);
}
function backNav() { if (Date.now() - navAt < 450) return; navAt = Date.now(); if (L.stack.length) { const to = L.stack.pop(); L.screen = to; save(); draft = {}; render("pop"); } }
function render(mode = "none") {
  if (L.screen === "home" && !teams.find((x) => x.id === L.team)) { L.screen = L.registered ? "role" : "welcome"; save(); }
  if (RM && mode !== "none") mode = "fade";
  const old = app.querySelector(".screen:not(.leaving)");
  const el = document.createElement("section");
  el.className = "screen " + L.screen + (SPLIT.has(L.screen) ? " split" : "");
  el.innerHTML = screens[L.screen]();
  app.appendChild(el);
  const anim = { push: ["push-in", "push-out"], pop: ["pop-in", "pop-out"], fade: ["fade-in", "fade-out"] }[mode];
  if (old) { if (anim) { old.classList.add("leaving", anim[1]); el.classList.add(anim[0]); setTimeout(() => old.remove(), 470); } else old.remove(); }
  el.addEventListener("click", onClick);
  mount(el);
  if (L.screen === "home") { lastSig = {}; seenRows = null; freshRows = new Set(); updateHome(true); seenRows = freshRows; }
}

// ---------- home: live parts ----------
let lastSig = {}, seenRows = new Set(), freshRows = null;
function updateHome(fresh) {
  const el = app.querySelector(".screen.home:not(.leaving)");
  if (!el || !st) return;
  const ri = ringInfo(), a = st.alarm, tnow = now();
  const members = st.members || [];
  const wakeAt = Object.fromEntries(ri.wakes.map((w) => [w.id, Date.parse(w.at)]));
  const set = (sel, html, key) => { const n = $(sel, el); if (n && lastSig[key || sel] !== html) { lastSig[key || sel] = html; n.innerHTML = html; } };

  set("#atitle", `${esc(a.title)} · ${clock(new Date(2000, 0, 1, a.hour, a.minute))} ${ampm(a.hour)}`);
  const coach = members.find(isMe)?.role === "coach";
  set("#metaRight", `${ri.active ? '<span class="ringing-label">Ringing now</span>' : ""}${coach && !ri.active ? '<button class="editbtn press" data-act="editAlarm">Edit</button>' : ""}`);

  // bulbs: one per 10 s since the ring, all dim when not ringing
  const litN = ri.active ? Math.min(60, Math.floor((tnow - ri.start) / 10e3) + 1) : 0;
  el.querySelectorAll(".bulb").forEach((b, i) => {
    const on = i < litN;
    if (on === b.classList.contains("on")) return;
    b.style.transitionDelay = fresh && !RM ? `${i * 8}ms` : "0ms";
    b.classList.toggle("on", on);
    if (on && !fresh && i === litN - 1 && !RM) { b.classList.remove("ignite"); void b.offsetWidth; b.classList.add("ignite"); }
  });

  // center: big LED time + caption
  const upN = members.filter((m) => wakeAt[m.id]).length;
  let caption;
  if (ri.active) caption = ri.iAmUp ? `${upN} OF ${members.length} UP` : "RINGING";
  else { const n = nextOccurrence(a); if (n) { const m = Math.round((n - tnow) / 60e3); caption = `IN ${Math.floor(m / 60)}H ${m % 60}M`; } else caption = "ALARM OFF"; }
  set("#center", `${led(`${h12(a.hour)}:${String(a.minute).padStart(2, "0")}`, 5, 2)}<span class="kicker">${caption}</span>`);

  // chips: initials pop in where on the ring each person woke up (keep existing ones so only new ones animate)
  const chips = $("#chips", el);
  const want = (ri.active ? ri.wakes : []).map((w, i) => ({ id: w.id, idx: i, r: 122, deg: Math.min(354, Math.max(0, ((Date.parse(w.at) - ri.start) / 600e3) * 360)) }));
  // Each chip sits on the bulb ring where its person woke. Too close to the one before? Slide it
  // further along the ring so they read as beads in wake-up order.
  want.forEach((w, i) => { if (i && w.deg < want[i - 1].deg + 12) w.deg = want[i - 1].deg + 12; w.r = 140; });
  [...chips.children].forEach((c) => { if (!want.find((w) => w.id === c.dataset.id)) c.remove(); });
  want.forEach((w) => {
    const m = members.find((x) => x.id === w.id) || { first: "?" };
    const cls = "up";
    let c = chips.querySelector(`[data-id="${CSS.escape(w.id)}"]`);
    const rad = (w.deg * Math.PI) / 180;
    if (!c) {
      c = document.createElement("div"); c.className = "chip" + (fresh ? " quiet" : ""); c.dataset.id = w.id; chips.appendChild(c);
      if (w.id === myKey() && landing) c.classList.add("landing"); // the flying check mark becomes this chip
      else if (fresh) c.style.animationDelay = `${w.idx * 40}ms`; else haptic();
    }
    c.style.left = `${136 + w.r * Math.sin(rad)}px`; c.style.top = `${136 - w.r * Math.cos(rad)}px`; // 150 - 14
    const h = `<span class="av ${cls}">${esc(initials(m))}</span>`;
    if (c.innerHTML !== h) c.innerHTML = h;
  });

  // list: ranked who's up, then everyone still asleep
  const showList = ri.active && ri.iAmUp;
  el.classList.toggle("ringing", !!ri.active); el.classList.toggle("haslist", showList);
  // normal days: this week, Monday to Sunday, with the alarm days marked (Figma 295-2119, smaller)
  if (!ri.active) {
    const today = new Date(tnow), ti = (today.getDay() + 6) % 7;
    const mon = new Date(today); mon.setDate(today.getDate() - ti);
    const ALARMIC = `<svg class="alarmic" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="7" cy="7.6" r="5"/><path d="M7 5v2.8l1.8 1.1M2.2 2.6 3.6 1.4M11.8 2.6 10.4 1.4" stroke-linecap="round"/></svg>`;
    const days = [...Array(7)].map((_, i) => {
      const d = new Date(mon); d.setDate(mon.getDate() + i);
      const has = a.on && a.days.includes(d.getDay());
      const c = [has ? "has" : "", i === ti ? "today" : "", i < ti ? "past" : ""].join(" ");
      return `<div class="d ${c}" aria-label="${DAYS[d.getDay()]} ${d.getDate()}${has ? ", alarm" : ""}"><small>${DAYS[d.getDay()].toUpperCase()}</small><b>${d.getDate()}</b>${ALARMIC}</div>`;
    }).join("");
    set("#week", `<${coach ? 'button class="week press" data-act="editAlarm" aria-label="This week. Tap to edit the alarm"' : 'div class="week"'}>${days}</${coach ? "button" : "div"}>`);
  } else set("#week", "");
  // before you slide: one dot per teammate instead of the list
  if (ri.active && !ri.iAmUp) {
    set("#teamup", `<div class="pips">${members.map((m) => `<i class="${wakeAt[m.id] ? "on" : ""}"></i>`).join("")}</div><span><b>${upN}</b> of ${members.length} up</span>`);
  } else set("#teamup", "");
  if (!showList) set("#list", "");
  else {
    const up = members.filter((m) => wakeAt[m.id]).sort((x, y) => wakeAt[x.id] - wakeAt[y.id]);
    const asleep = members.filter((m) => !wakeAt[m.id]);
    const rows = up.map((m, i) => {
      const t = new Date(wakeAt[m.id]);
      const isNew = rowNew("u" + m.id);
      return `<div class="row${isNew}"><span class="rank">${i + 1}</span>${avatar(m, isNew ? "up waking" : "up")}<span class="nm">${esc(m.first)} ${esc(m.last)}${isMe(m) ? " <small>You</small>" : ""}</span><span class="tm ${i === 0 ? "first" : ""}">${i === 0 ? "First up" : `${clock(t)} ${ampm(t.getHours())}`}</span></div>`;
    }).concat(asleep.map((m) => `<div class="row asleep${rowNew("a" + m.id)}"><span class="rank"></span>${avatar(m)}<span class="nm">${esc(m.first)} ${esc(m.last)}${isMe(m) ? " <small>You</small>" : ""}</span><span class="tm">Asleep</span></div>`));
    set("#list", `<div class="listhead"><span class="kicker">Who’s up</span><span class="kicker" style="color:#fff">${upN} of ${members.length}</span></div>${rows.join("")}`);
  }

  // bottom: slide to stop while ringing for me, otherwise a test ring button
  const mode = (ri.active && !ri.iAmUp ? "slide" : ri.active ? "none" : coach ? "ring" : "none") + (ri.active && coach ? "+end" : "");
  if (lastSig.bottom !== mode) {
    lastSig.bottom = mode;
    $("#bottom", el).innerHTML = (mode.startsWith("slide")
      ? `<div class="slider glass" id="slider"><div class="fill" id="sfill"></div><span class="txt" id="stxt">Slide to stop</span><div class="thumb" id="thumb"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1d2a0c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></div></div>`
      : mode.startsWith("ring") ? `<button class="btn ghost ringbtn" data-act="ringNow">Ring the team now (test)</button>` : "")
      + (mode.endsWith("+end") ? `<button class="link endbtn press" data-act="endRing">End alarm for everyone</button>` : "");
    if (mode.startsWith("slide")) { mountSlider(el); startSound(); } else stopSound();
  }
}

function rowNew(key) { // animate a row only the first time it appears
  if (!seenRows) { freshRows.add(key); return ""; }
  if (seenRows.has(key)) return ""; seenRows.add(key); return " new";
}

// ---------- overlays ----------
function openSwitcher() {
  const el = app.querySelector(".screen.home:not(.leaving)"); if (!el) return;
  const sw = $("#switcher", el);
  sw.innerHTML = `
    ${teams.map((t, i) => `<button class="item press${t.id === L.team ? " cur" : ""}" data-act="pickTeam" data-v="${t.id}" style="--i:${i}">
      ${badge(t)}<span style="flex:1"><b>${esc(t.name)}</b><small>${esc(t.alarm.title)} · ${clock(new Date(2000, 0, 1, t.alarm.hour, t.alarm.minute))} ${ampm(t.alarm.hour)} · ${t.members} ${t.members === 1 ? "person" : "people"}</small></span>
      ${t.id === L.team ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#d5f8a0" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17 19 7"/></svg>' : ""}</button>`).join("")}
    <div class="msep"></div>
    <button class="item add press" data-act="go" data-to="join" style="--i:${teams.length}"><span class="plus">+</span><b>Join with a code</b></button>
    <button class="item add press" data-act="go" data-to="create" style="--i:${teams.length + 1}"><span class="plus">+</span><b>Create a team</b></button>`;
  requestAnimationFrame(() => { sw.classList.add("show"); $("#scrim", el).classList.add("show"); $("#pill", el).classList.add("open"); });
  haptic();
}
// ---------- settings: a sheet with its own pages (push/pop inside the sheet, like iOS Settings) ----------
const chevR = `<svg width="8" height="13" viewBox="0 0 8 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5 6.5 6.5l-5 5"/></svg>`;
const sheetPages = {
  main: () => {
    const t = teams.find((x) => x.id === L.team);
    const coach = t?.role === "coach";
    const notif = "Notification" in window ? Notification.permission : "unsupported";
    return { title: "Settings", html: `
      <p class="grouplabel">You</p>
      <div class="group"><button class="gi" data-act="sheetPush" data-v="name"><span>Name</span><span>${esc(L.first)} ${esc(L.last)} ${chevR}</span></button>
        <button class="gi" data-act="notify"><span>Notifications</span><span>${notif === "granted" ? "On" : notif === "denied" ? "Off in Settings" : notif === "unsupported" ? "In the app" : `Turn on ${chevR}`}</span></button></div>
      <p class="grouplabel">${esc(t?.name)}</p>
      <div class="group">${coach ? `<button class="gi" data-act="sheetPush" data-v="logo"><span>Team logo</span><span>${badge(t, "mini")} ${chevR}</span></button>` : ""}<button class="gi" data-act="share"><span>Team code</span><span class="codeval">${esc(t?.code)}</span></button>
        <button class="gi danger" data-act="leave"><span>Leave team</span><span></span></button>
        ${coach ? `<button class="gi danger" data-act="deleteTeam"><span>Delete team</span><span></span></button>` : ""}</div>
      <p class="grouplabel">Clique Clock</p>
      <div class="group"><button class="gi" data-act="sheetPush" data-v="privacy"><span>Privacy policy</span><span>${chevR}</span></button>
        <button class="gi" data-act="rate"><span>Rate the app</span><span>${chevR}</span></button>
        <button class="gi danger" data-act="signout"><span>Sign out</span><span></span></button></div>` };
  },
  name: () => ({ title: "Name", html: `
      <div class="stack" style="gap:22px;margin-top:18px">
        <label class="field"><span class="label">First name</span><input id="sfirst" maxlength="30" autocapitalize="words" value="${esc(L.first)}"></label>
        <label class="field"><span class="label">Last name</span><input id="slast" maxlength="30" autocapitalize="words" value="${esc(L.last)}"></label>
      </div>
      <p class="small" style="margin-top:14px">Use the same name on every phone so your team sees you once.</p>
      <button class="btn lime" style="margin-top:26px" data-act="saveSheetName">Save</button>` }),
  logo: () => {
    const t = teams.find((x) => x.id === L.team);
    return { title: "Team logo", html: `
      <div class="logoprev">${badge(t, "huge")}</div>
      <p class="small" style="text-align:center;margin-top:12px">Shows next to ${esc(t?.name)} on everyone’s phone.</p>
      <button class="btn lime" style="margin-top:26px" data-act="pickLogo">${t?.logo ? "Choose a new photo" : "Choose a photo"}</button>
      ${t?.logo ? `<button class="btn ghost" style="margin-top:12px" data-act="removeLogo">Remove logo</button>` : ""}` };
  },
  privacy: () => ({ title: "Privacy", html: `<div class="prose">
      <p>Clique Clock is a student prototype for a class project. It keeps as little as it can.</p>
      <h3>What we store</h3><p>The name you type, the teams you join, your team’s alarm settings, and when you stopped each team alarm. If you turn on notifications in the app, a token so we can send them.</p>
      <h3>Who sees it</h3><p>Only people on the same team see your name and when you woke up. No ads, no trackers, nothing sold.</p>
      <h3>Deleting it</h3><p>Leave a team to remove yourself. Coaches can delete a team, which removes everything about it.</p></div>` }),
};
let sheetStack = [];
function sheetPageHTML(key) {
  const p = sheetPages[key]();
  return `<section class="spage" data-page="${key}">
    <div class="shead">${sheetStack.length > 1 ? `<button class="back press" data-act="sheetBack"><svg width="10" height="17" viewBox="0 0 10 17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 1.5 1.5 8.5l7 7"/></svg>Settings</button>` : ""}
      <p class="display stitle">${p.title}</p><button class="done press" data-act="closeOverlays">Done</button></div>
    <div class="sbody">${p.html}</div></section>`;
}
function openSettings() {
  const el = app.querySelector(".screen.home:not(.leaving)"); if (!el) return;
  sheetStack = ["main"];
  const sh = $("#sheet", el);
  sh.innerHTML = `<div class="grab" aria-hidden="true"></div><div class="spages">${sheetPageHTML("main")}</div>`;
  requestAnimationFrame(() => { sh.classList.add("show"); $("#scrim", el).classList.add("show"); });
  mountSheetDrag(sh);
}
function sheetNav(key) { // push a page (key) or pop (null) with a slide inside the sheet
  const sh = app.querySelector(".screen.home:not(.leaving) #sheet"); if (!sh) return;
  const pages = $(".spages", sh), cur = pages.lastElementChild;
  if (key) sheetStack.push(key); else { if (sheetStack.length < 2) return; sheetStack.pop(); }
  const wrap = document.createElement("div"); wrap.innerHTML = sheetPageHTML(sheetStack[sheetStack.length - 1]);
  const next = wrap.firstElementChild; pages.appendChild(next);
  const dur = RM ? 1 : 420, ease = "cubic-bezier(.32,.72,0,1)";
  if (key) { next.animate([{ transform: "translateX(100%)" }, { transform: "none" }], { duration: dur, easing: ease }); cur.animate([{ transform: "none", opacity: 1 }, { transform: "translateX(-30%)", opacity: 0 }], { duration: dur, easing: ease, fill: "forwards" }); }
  else { next.animate([{ transform: "translateX(-30%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: dur, easing: ease }); cur.animate([{ transform: "none" }, { transform: "translateX(100%)" }], { duration: dur, easing: ease, fill: "forwards" }); }
  setTimeout(() => cur.remove(), dur);
  haptic();
}
// Drag the sheet down to close: from the grabber/header anytime, from the content only when it's scrolled to the top.
function mountSheetDrag(sheet) {
  if (sheet.dataset.drag) return; sheet.dataset.drag = "1";
  let y0 = null, x0 = 0, dy = 0, lastY = 0, lastT = 0, v = 0, dragging = false, scroller = null;
  sheet.addEventListener("touchstart", (e) => {
    if (!sheet.classList.contains("show")) return;
    const t = e.touches[0]; y0 = lastY = t.clientY; x0 = t.clientX; lastT = e.timeStamp; v = 0; dy = 0; dragging = false;
    scroller = e.target.closest(".sbody");
    if (!scroller) dragging = true; // grabber or header
  }, { passive: true });
  sheet.addEventListener("touchmove", (e) => {
    if (y0 == null) return;
    const t = e.touches[0], d = t.clientY - y0;
    if (!dragging) {
      if (Math.abs(t.clientX - x0) > Math.abs(d)) { y0 = null; return; }
      if (d > 6 && scroller && scroller.scrollTop <= 0) { dragging = true; y0 = t.clientY; } else return;
    }
    e.preventDefault();
    dy = t.clientY - y0; if (dy < 0) dy /= 3;
    v = ((t.clientY - lastY) / Math.max(1, e.timeStamp - lastT)) * 1000; lastY = t.clientY; lastT = e.timeStamp;
    sheet.style.transition = "none"; sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: false });
  const end = () => {
    if (y0 == null) return; y0 = null;
    if (!dragging) return;
    sheet.style.transition = ""; sheet.style.transform = "";
    if (dy > sheet.offsetHeight * 0.25 || v > 500) closeOverlays();
    dy = 0; dragging = false;
  };
  sheet.addEventListener("touchend", end); sheet.addEventListener("touchcancel", end);
  // mouse (laptops): drag from the grabber/header
  sheet.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.target.closest(".sbody, button, input")) return;
    let my = e.clientY, mdy = 0; sheet.setPointerCapture(e.pointerId); sheet.style.transition = "none";
    const mv = (ev) => { mdy = Math.max(-20, ev.clientY - my); sheet.style.transform = `translateY(${mdy}px)`; };
    const up = () => { sheet.removeEventListener("pointermove", mv); sheet.style.transition = ""; sheet.style.transform = ""; if (mdy > sheet.offsetHeight * 0.25) closeOverlays(); };
    sheet.addEventListener("pointermove", mv); sheet.addEventListener("pointerup", up, { once: true });
  });
}
function closeOverlays() {
  const el = app.querySelector(".screen.home:not(.leaving)"); if (!el) return;
  ["#switcher", "#sheet", "#scrim"].forEach((s) => $(s, el)?.classList.remove("show"));
  $("#pill", el)?.classList.remove("open");
}

// ---------- interactions ----------
function onClick(e) {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v, el = b.closest(".screen");
  ({
    back: backNav,
    haveCode: () => { L.role = "player"; save(); go("name"); },
    role: () => { draft.role = v; el.querySelectorAll(".opt").forEach((o) => o.classList.toggle("sel", o.dataset.v === v)); haptic(); },
    roleNext: () => { L.role = draft.role || "coach"; save(); go("name"); },
    go: () => go(b.dataset.to),
    home: () => go("home", L.screen === "up" ? "fade" : "push"),
    saveName: async () => {
      const f = $("#first", el).value.trim(), l = $("#last", el).value.trim();
      if (!f) return shake($("#first", el));
      L.first = f; L.last = l; save();
      try { await rpc("cc_register", { p_first: f, p_last: l }); L.registered = true; save(); }
      catch (err) { return toast(err.message); }
      await loadTeams();
      go(L.role === "coach" ? "create" : "join");
    },
    createTeam: async () => {
      const n = $("#tname", el).value.trim(); if (!n) return shake($("#tname", el));
      try {
        const t = await rpc("cc_create_team", { p_name: n }); L.team = t.id; save();
        if (draft.logo) await rpc("cc_set_logo", { p_team: t.id, p_logo: draft.logo }).catch(() => toast("Logo didn’t upload. Add it in Settings."));
        await loadTeams(); await loadState();
      }
      catch (err) { return toast(err.message); }
      if (st) go("alarm", "push", { ...st.alarm, fromCreate: true });
    },
    joinTeam: async () => {
      try { const t = await rpc("cc_join_team", { p_code: draft.code }); L.team = t.id; save(); await loadTeams(); await loadState(); haptic(); go("home"); }
      catch (err) { $("#err", el).textContent = err.message; }
    },
    ampm: () => { const pm = v === "pm"; if (pm !== draft.hour >= 12) draft.hour = (draft.hour + 12) % 24; el.querySelectorAll(".ampm button").forEach((x) => x.classList.toggle("on", x.dataset.v === v)); haptic(); },
    day: () => { const d = +v; draft.days = draft.days.includes(d) ? draft.days.filter((x) => x !== d) : [...draft.days, d].sort(); b.classList.toggle("on"); haptic(); },
    saveAlarm: async () => {
      const title = $("#atitle", el).value.trim() || "Team alarm", where = $("#awhere", el).value.trim();
      try { await rpc("cc_set_alarm", { p_team: L.team, p_title: title, p_hour: draft.hour, p_minute: draft.minute, p_days: draft.days, p_where: where, p_on: draft.days.length > 0, p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone }); }
      catch (err) { return toast(err.message); }
      await loadTeams(); await loadState(); haptic();
      draft.fromCreate ? go("code") : go("home", "pop");
    },
    editAlarm: () => st && go("alarm", "push", { ...st.alarm }),
    share: share,
    switcher: () => ($("#switcher", el).classList.contains("show") ? closeOverlays() : openSwitcher()),
    settings: openSettings,
    closeOverlays,
    pickTeam: async () => {
      closeOverlays();
      if (v === L.team) return;
      // bulbs fade out one after another, then the new team lights up
      el.querySelectorAll(".bulb").forEach((bb, i) => { bb.style.transitionDelay = `${i * 6}ms`; bb.classList.remove("on"); });
      $("#chips", el).innerHTML = "";
      L.team = v; save(); st = null; await loadState();
      setTimeout(() => { if (L.screen === "home") render("fade"); }, 380);
    },
    endRing: async () => {
      if (!confirm("End the alarm for the whole team?")) return;
      try { await rpc("cc_end_ring", { p_team: L.team }); stopSound(); toast("Alarm ended"); await loadState(); updateHome(); }
      catch (err) { toast(err.message); }
    },
    ringNow: async () => {
      unlockAudio();
      try { await rpc("cc_ring_now", { p_team: L.team }); toast("Ringing the team"); await loadState(); updateHome(); }
      catch (err) { toast(err.message === "already ringing" ? "Already ringing" : err.message); }
    },
    sheetPush: () => sheetNav(v),
    pickLogo: () => pickLogo(async (dataUrl) => {
      if (L.screen === "create") { // keep it until the team exists
        draft.logo = dataUrl; const n = $("#tname", el)?.value; render(); if (n) $("#tname").value = n; return;
      }
      try { await rpc("cc_set_logo", { p_team: L.team, p_logo: dataUrl }); } catch (err) { return toast(err.message); }
      await loadTeams(); await loadState(); render(); toast("Logo updated");
    }),
    removeLogo: async () => {
      try { await rpc("cc_set_logo", { p_team: L.team, p_logo: "" }); } catch (err) { return toast(err.message); }
      await loadTeams(); render(); toast("Logo removed");
    },
    sheetBack: () => sheetNav(null),
    saveSheetName: async () => {
      const f = $("#sfirst", el).value.trim(), l = $("#slast", el).value.trim();
      if (!f) return shake($("#sfirst", el));
      try { await rpc("cc_register", { p_first: f, p_last: l }); } catch (err) { return toast(err.message); }
      L.first = f; L.last = l; save(); await loadState(); updateHome();
      sheetNav(null); setTimeout(() => toast("Name saved"), 250);
    },
    deleteTeam: async () => {
      const t = teams.find((x) => x.id === L.team);
      if (!confirm(`Delete ${t.name} for everyone? This can’t be undone.`)) return;
      try { await rpc("cc_delete_team", { p_team: L.team }); } catch (err) { return toast(err.message); }
      closeOverlays(); L.team = null; await loadTeams(); await loadState(); toast("Team deleted");
      go(teams.length ? "home" : "role", "fade");
    },
    notify: async () => { if ("Notification" in window && Notification.permission === "default") { await Notification.requestPermission(); openSettings(); } else toast("Get alerts in the Clique Clock app"); },
    leave: async () => {
      const t = teams.find((x) => x.id === L.team);
      if (!confirm(`Leave ${t.name}? You can rejoin with the code.`)) return;
      await rpc("cc_leave_team", { p_team: L.team }); L.team = null; await loadTeams(); await loadState();
      go(teams.length ? "home" : "role", "fade");
    },
    rate: () => toast("Rating opens once Clique Clock is in the App Store"),
    signout: () => { if (confirm("Sign out on this phone? Your teams stay, but you’ll need to rejoin with codes.")) { localStorage.removeItem("cc2"); location.reload(); } },
  }[a] || (() => {}))();
}

function mount(el) {
  if (L.screen === "name") {
    $("#first", el).addEventListener("keydown", (e) => e.key === "Enter" && $("#last", el).focus());
    $("#last", el).addEventListener("keydown", (e) => e.key === "Enter" && el.querySelector("[data-act=saveName]").click());
  }
  if (L.screen === "join") {
    const inp = $("#codein", el), box = $("#cells", el);
    inp.addEventListener("input", async () => {
      draft.code = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6); inp.value = draft.code;
      box.querySelectorAll(".cell").forEach((c, i) => {
        const ch = draft.code[i] || "";
        if (ch && c.textContent !== ch) { c.classList.remove("popin"); void c.offsetWidth; c.classList.add("popin"); }
        c.textContent = ch; c.classList.toggle("cur", i === draft.code.length);
      });
      $("#err", el).textContent = ""; $("#preview", el).innerHTML = ""; $("#joinbtn", el).disabled = true;
      if (draft.code.length < 6) return;
      inp.blur();
      const asked = draft.code;
      let p = null, err = null;
      try { p = await rpc("cc_preview_team", { p_code: asked }); } catch (e) { err = e.message; }
      if (asked !== draft.code) return; // they kept typing
      if (!p) { shake(box); $("#err", el).textContent = err || "No team with that code."; return; }
      $("#preview", el).innerHTML = `<div class="glass" style="border-radius:22px;padding:18px;display:flex;gap:14px;align-items:center;animation:rowIn .5s var(--spring) both">
        ${badge(p, "big")}
        <span><b class="display" style="font-size:20px">${esc(p.name)}</b><span class="small" style="display:block">Coach ${esc(p.coach || "")} · ${p.members} ${p.members === 1 ? "person" : "people"}</span></span></div>`;
      $("#joinbtn", el).disabled = false; haptic();
    });
    box.addEventListener("pointerup", () => inp.focus()); // belt and braces for any tap on the cells
    setTimeout(() => inp.focus(), 450);
  }
  if (L.screen === "create") setTimeout(() => $("#tname", el).focus(), 450);
  if (L.screen === "alarm") mountPicker(el);
}

async function share() {
  const t = teams.find((x) => x.id === L.team);
  const text = `Join ${t.name} on Clique Clock. Team code: ${t.code}`;
  try { if (navigator.share) return await navigator.share({ title: "Clique Clock", text, url: location.origin }); } catch { return; }
  try { await navigator.clipboard.writeText(`${text}\n${location.origin}`); toast("Invite copied"); } catch { toast(t.code); }
}
function shake(n) { n.classList.remove("shake"); void n.offsetWidth; n.classList.add("shake"); haptic(); }
let toastT;
function toast(msg) {
  let t = document.querySelector(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast glass"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); app.appendChild(t); }
  t.classList.toggle("low", L.screen === "home");
  t.textContent = msg; requestAnimationFrame(() => t.classList.add("show"));
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), Math.min(4000, Math.max(2000, msg.length * 40)));
}

// ---------- logo: pick a photo, then move and scale it inside a square frame ----------
function pickLogo(onDone) {
  const input = document.createElement("input");
  input.type = "file"; input.accept = "image/*";
  input.onchange = () => { const f = input.files?.[0]; if (f) openCrop(f, onDone); };
  input.click();
}
function openCrop(file, onDone) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onerror = () => { URL.revokeObjectURL(url); toast("That photo didn’t open. Try another."); };
  img.onload = () => {
    const ov = document.createElement("div");
    ov.className = "crop";
    ov.innerHTML = `<div class="cropbar"><button class="press" data-c="cancel">Cancel</button><b>Move and Scale</b><button class="press choose" data-c="use">Choose</button></div>
      <div class="cropstage"><div class="cropframe"><img alt="" draggable="false"></div></div>
      <div class="cropzoom"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3"/></svg>
        <input type="range" min="1" max="4" step="0.001" value="1" aria-label="Zoom"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/></svg></div>
      <p class="crophint">Drag to move. Pinch or slide to zoom.</p>`;
    app.appendChild(ov);
    const frame = $(".cropframe", ov), pic = $("img", ov), range = $("input", ov);
    pic.src = url;
    const F = frame.clientWidth, base = F / Math.min(img.naturalWidth, img.naturalHeight);
    let z = 1, x = 0, y = 0;
    const size = () => [img.naturalWidth * base * z, img.naturalHeight * base * z];
    const limits = () => { const [w, h] = size(); return [(w - F) / 2, (h - F) / 2]; };
    const clamp = () => { const [mx, my] = limits(); x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); };
    const rubber = (v, m) => (Math.abs(v) <= m ? v : Math.sign(v) * (m + (Math.abs(v) - m) / 3));
    const draw = (soft) => {
      const [w, h] = size(), [mx, my] = limits();
      const dx = soft ? rubber(x, mx) : x, dy = soft ? rubber(y, my) : y;
      pic.style.width = `${w}px`; pic.style.height = `${h}px`;
      pic.style.transform = `translate(${dx - w / 2 + F / 2}px, ${dy - h / 2 + F / 2}px)`;
    };
    const settle = () => { pic.style.transition = "transform .35s cubic-bezier(.32,.72,0,1)"; clamp(); draw(false); setTimeout(() => (pic.style.transition = ""), 360); };
    draw(false);
    ov.animate([{ opacity: 0, transform: "scale(1.04)" }, { opacity: 1, transform: "none" }], { duration: RM ? 1 : 300, easing: "ease-out" });
    // drag + pinch with pointer events
    const pts = new Map(); let last = null;
    const stage = $(".cropstage", ov);
    const snap = () => { const p = [...pts.values()]; return p.length === 2 ? { cx: (p[0].x + p[1].x) / 2, cy: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) } : p.length ? { cx: p[0].x, cy: p[0].y, d: 0 } : null; };
    stage.addEventListener("pointerdown", (e) => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = snap(); pic.style.transition = ""; });
    stage.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = snap(); if (!now || !last) return;
      x += now.cx - last.cx; y += now.cy - last.cy;
      if (now.d && last.d) { const nz = Math.max(1, Math.min(4, z * (now.d / last.d))); x *= nz / z; y *= nz / z; z = nz; range.value = z; }
      last = now; draw(true);
    });
    const up = (e) => { pts.delete(e.pointerId); last = snap(); if (!pts.size) settle(); };
    stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
    stage.addEventListener("wheel", (e) => { e.preventDefault(); const nz = Math.max(1, Math.min(4, z * Math.exp(-e.deltaY / 300))); x *= nz / z; y *= nz / z; z = nz; range.value = z; clamp(); draw(false); }, { passive: false });
    range.addEventListener("input", () => { const nz = +range.value; x *= nz / z; y *= nz / z; z = nz; clamp(); draw(false); });
    stage.addEventListener("dblclick", () => { z = 1; x = 0; y = 0; range.value = 1; settle(); });
    const close = () => { ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: RM ? 1 : 200 }).finished.then(() => ov.remove()); URL.revokeObjectURL(url); };
    ov.addEventListener("click", (e) => {
      const c = e.target.closest("[data-c]")?.dataset.c; if (!c) return;
      if (c === "cancel") return close();
      // render exactly what's inside the frame to a 256px square JPEG
      const out = document.createElement("canvas"); out.width = out.height = 256;
      const g = out.getContext("2d"), k = base * z;
      const sSize = F / k, sx = img.naturalWidth / 2 + (-F / 2 - x) / k, sy = img.naturalHeight / 2 + (-F / 2 - y) / k;
      g.fillStyle = "#121212"; g.fillRect(0, 0, 256, 256);
      g.drawImage(img, sx, sy, sSize, sSize, 0, 0, 256, 256);
      let q = 0.86, data = out.toDataURL("image/jpeg", q);
      while (data.length > 110000 && q > 0.4) { q -= 0.1; data = out.toDataURL("image/jpeg", q); }
      haptic(); close(); onDone(data);
    });
  };
  img.src = url;
}

// ---------- time picker: drag a digit up or down ----------
function mountPicker(el) {
  const wrap = $("#ledwrap", el); let key = null, y0 = 0;
  wrap.addEventListener("pointerdown", (e) => { key = e.target.closest("[data-drag]")?.dataset.drag; if (key) { wrap.setPointerCapture(e.pointerId); y0 = e.clientY; } });
  wrap.addEventListener("pointermove", (e) => {
    if (!key) return;
    const steps = Math.trunc((y0 - e.clientY) / 22); if (!steps) return; y0 -= steps * 22;
    const pm = draft.hour >= 12; let h = h12(draft.hour), m = draft.minute;
    if (key === "h") h = (((h - 1 + steps) % 12) + 12) % 12 + 1;
    if (key === "m10") m = ((((Math.floor(m / 10) + steps) % 6) + 6) % 6) * 10 + (m % 10);
    if (key === "m1") m = Math.floor(m / 10) * 10 + ((((m % 10) + steps) % 10) + 10) % 10;
    draft.hour = (h % 12) + (pm ? 12 : 0); draft.minute = m;
    wrap.innerHTML = led(`${h}:${String(m).padStart(2, "0")}`, 9, 3, true); haptic();
  });
  const end = () => (key = null); wrap.addEventListener("pointerup", end); wrap.addEventListener("pointercancel", end);
}

// ---------- slide to stop (springs, velocity handoff, rubber band) ----------
function mountSlider(el) {
  const slider = $("#slider", el), thumb = $("#thumb", el), fill = $("#sfill", el), txt = $("#stxt", el);
  let x = 0, v = 0, dragging = false, raf = 0, max = 0, grabX = 0, lastX = 0, lastT = 0, armed = false, done = false;
  const draw = () => { thumb.style.transform = `translateX(${x}px)`; fill.style.width = `${Math.max(0, x) + 60}px`; txt.style.opacity = Math.max(0, 1 - x / (max * 0.45)); };
  const spring = (target, onRest) => {
    cancelAnimationFrame(raf);
    if (RM) { x = target; v = 0; draw(); onRest?.(); return; }
    let t0 = performance.now();
    const step = (t) => { const dt = Math.min(0.032, (t - t0) / 1000); t0 = t;
      v += (-420 * (x - target) - 2 * 0.8 * Math.sqrt(420) * v) * dt; x += v * dt; draw();
      if (Math.abs(x - target) < 0.3 && Math.abs(v) < 4) { x = target; v = 0; draw(); onRest?.(); return; }
      raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
  };
  slider.addEventListener("pointerdown", (e) => {
    if (done) return; max = slider.clientWidth - 72;
    const r = thumb.getBoundingClientRect(); if (e.clientX < r.left - 12 || e.clientX > r.right + 12) return;
    dragging = true; cancelAnimationFrame(raf); slider.setPointerCapture(e.pointerId);
    grabX = e.clientX - x; lastX = e.clientX; lastT = e.timeStamp; v = 0; unlockAudio();
    thumb.animate([{ scale: 1 }, { scale: 1.06 }], { duration: 150, fill: "forwards" });
  });
  slider.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    let nx = e.clientX - grabX;
    if (nx < 0) nx /= 3; if (nx > max) nx = max + (nx - max) / 4;
    v = ((e.clientX - lastX) / Math.max(1, e.timeStamp - lastT)) * 1000; lastX = e.clientX; lastT = e.timeStamp;
    x = nx; draw();
    const nowArmed = x > max * 0.92; if (nowArmed !== armed) { armed = nowArmed; haptic(); }
  });
  const release = () => {
    if (!dragging) return; dragging = false;
    thumb.animate([{ scale: 1.06 }, { scale: 1 }], { duration: 200, fill: "forwards" });
    const projected = x + (v / 1000) * 0.998 / (1 - 0.998) * 0.25;
    if (x > max * 0.92 || (projected > max && x > max * 0.5)) {
      done = true; haptic(); slider.classList.add("done");
      spring(max, () => stopAlarm(() => { done = false; slider.classList.remove("done"); spring(0); }));
    } else spring(0);
  };
  slider.addEventListener("pointerup", release); slider.addEventListener("pointercancel", release);
}
async function stopAlarm(onFail) {
  stopSound();
  let r;
  try { r = await rpc("cc_im_up", { p_team: L.team }); }
  catch (e) { toast(e.message || "Couldn’t reach the team. Try again."); startSound(); onFail(); return; }
  if (st) { // count yourself as up right away, even if the next refresh fails
    if (!st.ring || st.ring.id !== r.ring) st.ring = { id: r.ring, at: new Date(ringInfo().start || now()).toISOString(), wakes: [] };
    if (myKey() && !st.ring.wakes.some((w) => w.id === myKey())) st.ring.wakes.push({ id: myKey(), at: new Date(now()).toISOString() });
  }
  const total = st?.members?.length || 0;
  const rankText = `${ordinal(r.rank)} of ${total} on the team. ${r.rank === 1 ? "First one up." : "Your coach can see you’re awake."}`;
  loadState();
  navAt = 0; // this navigation must happen
  go("up", "fade", { rankText });
  setTimeout(haptic, 550); // lands with the check mark finishing
  setTimeout(flyHome, RM ? 1500 : 3000);
}

async function flyHome() {
  if (L.screen !== "up") return;
  const upEl = app.querySelector(".screen.up:not(.leaving)"), check = upEl && $(".check", upEl);
  if (!check) return;
  const appR = app.getBoundingClientRect(), r0 = check.getBoundingClientRect();
  const me = (st?.members || []).find(isMe) || { first: L.first, last: L.last };
  const fly = document.createElement("div");
  try {
    // 1. the text steps back, the check squashes and turns into your initials
    upEl.querySelectorAll(".stage").forEach((n) => n.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-10px)" }], { duration: 220, easing: "ease-in", fill: "forwards" }));
    fly.className = "flyer";
    fly.style.cssText = `left:${r0.left - appR.left}px;top:${r0.top - appR.top}px;width:${r0.width}px;height:${r0.height}px`;
    fly.innerHTML = `<svg class="fcheck" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#1d2a0c" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 10 17 19 7"/></svg><span class="fini">${esc(initials(me))}</span>`;
    app.appendChild(fly);
    check.style.visibility = "hidden";
    await fly.animate([{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(.94)" }], { duration: RM ? 1 : 260, easing: "ease-in-out" }).finished;
    fly.classList.add("morph"); haptic();
    await new Promise((r) => setTimeout(r, 200));
    // 2. home comes in underneath (without its zoom, so positions are final)
    landing = true;
    await loadState().catch(() => {});
    L.stack = []; L.screen = "home"; save(); navAt = Date.now(); draft = {};
    render("fade");
    const home = app.querySelector(".screen.home:not(.leaving)");
    home.getAnimations().forEach((an) => an.finish());
    const chip = $(`.chip[data-id="${CSS.escape(myKey() || "")}"]`, home);
    const tr = (chip || $("#dial", home)).getBoundingClientRect();
    const tw = chip ? tr.width : 40;
    const tx = tr.left + tr.width / 2 - tw / 2, ty = tr.top + tr.height / 2 - tw / 2;
    // 3. fly along a gentle arc and shrink to chip size
    const dx = tx - r0.left, dy = ty - r0.top, sc = tw / r0.width;
    await fly.animate([
      { transform: "translate(0,0) scale(1)" },
      { transform: `translate(${dx * 0.45 + 30}px, ${dy * 0.55}px) scale(${(1 + sc) / 2})`, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(${sc})` },
    ], { duration: RM ? 1 : 650, easing: "cubic-bezier(.32,.72,0,1)", fill: "forwards" }).finished;
    haptic();
  } finally {
    fly.remove();
    landing = false;
    app.querySelectorAll(".chip.landing").forEach((c) => { c.classList.remove("landing"); c.classList.add("landed"); });
    if (L.screen === "up") { navAt = 0; go("home", "fade"); }
  }
}
const ordinal = (n) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

// ---------- haptics + sound ----------
const hapLabel = document.getElementById("hap");
function haptic() { try { hapLabel.click(); } catch {} navigator.vibrate?.(12); }
// The alarm is a looping <audio> element. iPhone mutes Web Audio when the ringer switch is on silent,
// but media playback still plays (at media volume). It has to be unlocked by a tap first.
const ringAudio = new Audio("ring.wav"); ringAudio.loop = true; ringAudio.preload = "auto";
let audioUnlocked = false, wantSound = false;
function unlockAudio() {
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  if (audioUnlocked) return;
  ringAudio.muted = true;
  ringAudio.play().then(() => { if (!wantSound) ringAudio.pause(); ringAudio.muted = false; audioUnlocked = true; if (wantSound) ringAudio.play(); }).catch(() => { ringAudio.muted = false; });
}
function startSound() { wantSound = true; if (audioUnlocked) { ringAudio.currentTime = 0; ringAudio.play().catch(() => {}); } }
function stopSound() { wantSound = false; ringAudio.pause(); }
// iOS only lets media start from a real tap (touchend/click), so unlock on those too.
["pointerdown", "touchend", "click"].forEach((ev) => document.addEventListener(ev, () => { unlockAudio(); if (String(lastSig.bottom).startsWith("slide") && L.screen === "home") startSound(); }, { passive: true }));
document.addEventListener("touchstart", () => {}, { passive: true });

// ---------- start ----------
async function boot() {
  try {
    if (L.registered) { await loadTeams(); await loadState(); }
  } catch (e) { toast("Can’t reach the server"); }
  if (!L.registered) L.screen = ["welcome", "name"].includes(L.screen) ? L.screen : "welcome";
  else if (L.screen === "home" && !L.team) L.screen = "role";
  else if (!screens[L.screen] || ["up", "alarm", "code"].includes(L.screen)) L.screen = L.team ? "home" : "role";
  render();
  setInterval(async () => {
    if (document.hidden || L.screen !== "home" || !L.team) return;
    await loadState(); updateHome();
  }, 2000);
  setInterval(() => { if (!document.hidden && L.registered) loadTeams().catch(() => {}); }, 20000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && L.screen === "home") loadState().then(() => updateHome()); });
}
boot();
