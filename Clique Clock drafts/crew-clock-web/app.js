// Crew Clock web prototype. Screens follow Figma frame 222:8592 ("Crew Clock — App flow").
// S = shared state from the Mac (server.py). L = this phone's own state (localStorage).
"use strict";

// ---------- setup ----------
const qs = new URLSearchParams(location.search);
if (qs.has("reset")) { localStorage.removeItem("cc"); history.replaceState(null, "", location.pathname); }
const L = Object.assign({ id: Math.random().toString(36).slice(2, 10), role: null, first: "", last: "", screen: "welcome", stack: [] },
  JSON.parse(localStorage.getItem("cc") || "{}"));
const save = () => localStorage.setItem("cc", JSON.stringify(L));
let S = null;            // shared state
let draft = {};          // in-progress form values for the current screen
const app = document.getElementById("app");
const $ = (sel, root = app) => root.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const COLORS = {
  red:    { t: "#7a2b2b", t2: "#cb3f3f", tint: "#f3d6d6", tint2: "#f0bcbc", deep: "#5e1f1f", stripe: "#c96a6a", tab: "#e06a6a" },
  blue:   { t: "#233f7a", t2: "#3f6fcb", tint: "#d6e0f3", tint2: "#bccbf0", deep: "#1a2f5e", stripe: "#6a8ac9", tab: "#6a95e0" },
  green:  { t: "#1f5a3a", t2: "#3f9a63", tint: "#d6f0df", tint2: "#bce6cb", deep: "#154229", stripe: "#6ac98e", tab: "#6ae08f" },
  purple: { t: "#4f2a7a", t2: "#8f4fcb", tint: "#e6d6f3", tint2: "#d6bcf0", deep: "#3a1f5e", stripe: "#a06ac9", tab: "#b06ae0" },
  orange: { t: "#9a4f17", t2: "#e08a3a", tint: "#f6e2cf", tint2: "#f0d0b0", deep: "#7a3d10", stripe: "#e0a06a", tab: "#f0a060" },
  dark:   { t: "#2e2e2e", t2: "#5a5a5a", tint: "#e0e0e0", tint2: "#c8c8c8", deep: "#222222", stripe: "#7a7a7a", tab: "#aaaaaa" },
};
const AV = ["#9cc0f5", "#e0907a", "#e8d3a0", "#c3a6e8", "#a6dcb0", "#f0b0c8", "#9adbe0"];
const DOW = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SPORTS = ["Baseball", "Basketball", "Soccer", "Football", "Track", "Swim", "Volleyball"];
const LEVELS = ["Varsity", "JV", "Freshman", "Club"];
const SOUNDS = ["Stadium horn", "Whistle", "Radar", "Buzzer"];

// ---------- server ----------
async function act(action, body = {}) {
  try {
    await fetch("/api/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, id: L.id, ...body }) });
  } catch { toast("Can't reach the Mac"); }
}
function listen() {
  const es = new EventSource("/api/events");
  es.onmessage = (e) => { const first = !S; S = JSON.parse(e.data); onState(first); };
  es.onerror = () => { es.close(); setTimeout(listen, 1500); };
}

// ---------- derived ----------
const me = () => S?.members[L.id];
const isCoach = () => L.role === "coach";
const theme = () => COLORS[S?.team.color] || COLORS.red;
function roster() { // everyone on the team except coaches
  const real = Object.entries(S.members).filter(([, m]) => m.role !== "coach").map(([id, m]) => ({ ...m, id, joined: true, real: true }));
  const fakes = S.fakes.map((f, i) => ({ ...f, id: "f" + i }));
  // Keep an 18-person team: real players replace fake teammates who never joined.
  const list = [...real, ...fakes];
  for (let i = list.length - 1; list.length > 18 && i >= 0; i--) if (!list[i].real && !list[i].joined) list.splice(i, 1);
  while (list.length < 18) list.push({ first: "", last: "", id: "p" + list.length, joined: false });
  return list;
}
function upTimes() { // id -> ms the person got up, for the current ring
  const out = {};
  if (!S.ring) return out;
  const now = Date.now();
  S.ring.fakeUp.forEach((off, i) => { if (off != null && S.ring.at + off <= now) out["f" + i] = S.ring.at + off; });
  Object.assign(out, S.up);
  return out;
}
const initials = (p) => ((p.first?.[0] || "") + (p.last?.[0] || "")).toUpperCase() || "?";
function avatars(list, n) {
  return `<div class="avs">${list.slice(0, n).map((p, i) => `<span class="av" style="background:${AV[i % AV.length]}">${esc(initials(p))}</span>`).join("")}</div>`;
}
const fmt = (h, m) => `${h}:${String(m).padStart(2, "0")}`;
function to24(a) { return (a.h % 12) + (a.pm ? 12 : 0); }
function addMin(a, mins) {
  const t = (to24(a) * 60 + a.m + mins + 1440) % 1440, h24 = Math.floor(t / 60);
  return { h: h24 % 12 || 12, m: t % 60, pm: h24 >= 12 };
}
function nextAlarm(a) { // Date of the next ring
  const now = new Date();
  for (let d = 0; d < 8; d++) {
    const t = new Date(now); t.setDate(now.getDate() + d); t.setHours(to24(a), a.m, 0, 0);
    if (t > now && (a.days.length === 0 || a.days.includes(t.getDay()))) return t;
  }
  return null;
}
function dayName(t) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(t).setHours(0, 0, 0, 0) - today) / 864e5);
  return diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][t.getDay()];
}
function countdown(t) {
  const s = Math.max(0, Math.floor((t - Date.now()) / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

// ---------- LED digits (5x7 bulbs) ----------
const FONT = {
  0: "01110100011001110101110011000101110", 1: "00100011000010000100001000010001110",
  2: "01110100010000100010001000100011111", 3: "11111000100010000010000011000101110",
  4: "00010001100101010010111110001000010", 5: "11111100001111000001000011000101110",
  6: "00110010001000011110100011000101110", 7: "11111000010001000100010000100001000",
  8: "01110100011000101110100011000101110", 9: "01110100011000101111000010001001100",
};
function digit(ch, drag) {
  if (ch === ":") return `<div class="dig" style="--c:1">${[0, 0, 1, 0, 1, 0, 0].map((b) => `<i class="${b ? "on" : ""}"></i>`).join("")}</div>`;
  return `<div class="dig${drag ? " drag" : ""}"${drag ? ` data-drag="${drag}"` : ""}>${[...FONT[ch]].map((b) => `<i class="${b === "1" ? "on" : ""}"></i>`).join("")}</div>`;
}
function led(h, m, opts = {}) {
  const hs = String(h), ms = String(m).padStart(2, "0"), d = opts.drag;
  return `<div class="led${opts.sm ? " sm" : ""}">${[...hs].map((c) => digit(c, d && "h")).join("")}${digit(":")}${digit(ms[0], d && "m10")}${digit(ms[1], d && "m1")}</div>`;
}

// ---------- shared bits ----------
const logo = `<img src="assets/logo.svg" alt="">`;
const teamLogo = (cls) => `<img class="${cls}" src="assets/team-w.png" alt="">`;
const clockIcon = `<svg viewBox="0 0 14 14" fill="none" stroke="var(--gold)" stroke-width="1.4"><circle cx="7" cy="7" r="5.5"/><path d="M7 4v3l2 1.3" stroke-linecap="round"/></svg>`;
function bar(left, right, back = true) {
  return `<div class="topbar">${back ? `<button class="back" data-act="back">‹&nbsp;&nbsp;${left}</button>` : `<button class="back" data-act="${left === "Cancel" ? "cancel" : ""}">${left}</button>`}<span class="step">${right}</span></div>`;
}
const progress = (n) => `<div class="progress">${[1, 2, 3].map((i) => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</div>`;
const pad = (h) => `<div style="height:${h}px"></div>`;

// ---------- screens ----------
const screens = {
  welcome: () => `
    <div class="field tall">
      <div class="brand">${logo}CREW CLOCK</div>
      <div class="spacer"></div>
      ${led(6, 0)}
      ${pad(10)}
      <p class="hero">Wake up<br>together.</p>
      <p class="sub" style="font-size:16px;width:320px">Your coach sets one alarm. The whole team gets up to it.</p>
    </div>
    <div class="body">
      <button class="btn lime" data-act="go" data-to="role">Create account</button>
      <button class="btn ghost" data-act="login">Log in</button>
      <p class="note">By continuing you agree to the Terms and Privacy Policy.</p>
    </div>`,

  role: () => {
    const r = draft.role ?? L.role ?? "coach";
    const opt = (k, t, s) => `<button class="opt${r === k ? " sel" : ""}" data-act="role" data-v="${k}"><div><b>${t}</b><span>${s}</span></div><i class="radio"></i></button>`;
    return `
    <div class="field">${bar("Back", "STEP 1 OF 3")}${pad(28)}<p class="h1">Are you a coach or a player?</p>${progress(1)}</div>
    <div class="body">
      ${opt("coach", "Coach", "Set alarms and see who’s up")}
      ${opt("player", "Player", "Join your team’s alarms")}
      ${opt("parent", "Parent or staff", "Follow along with a team")}
      <div class="spacer"></div>
      <button class="btn lime" data-act="roleNext">Continue</button>
    </div>`;
  },

  name: () => `
    <div class="field">${bar("Back", "STEP 2 OF 3")}${pad(28)}<p class="h1">What should your team call you?</p><p class="sub">This is how you show up on the roster.</p>${progress(2)}</div>
    <div class="body gap26">
      <label class="fieldin"><span class="label">First name</span><input id="first" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" value="${esc(L.first)}"></label>
      <label class="fieldin"><span class="label">Last name</span><input id="last" autocomplete="family-name" autocapitalize="words" enterkeyhint="done" value="${esc(L.last)}"></label>
      <div class="spacer"></div>
      <button class="btn lime" data-act="nameNext">Continue</button>
    </div>`,

  code: () => `
    <div class="field">${bar("Back", "STEP 3 OF 3")}${pad(28)}<p class="h1">Enter your team code</p><p class="sub">Your coach can share it from their Crew Clock.</p>${progress(3)}</div>
    <div class="body gap18">
      <div class="cells" id="cells"><input id="codein" maxlength="6" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" inputmode="text" enterkeyhint="go">${cells(draft.code || "", true)}</div>
      <button class="paste" data-act="paste">Paste from clipboard</button>
      <p class="err" id="err"></p>
      <div class="spacer"></div>
      <button class="btn lime" data-act="findTeam">Find my team</button>
      <button class="link" data-act="go" data-to="confirm" style="margin-top:4px">No code yet? Skip for now</button>
    </div>`,

  confirm: () => {
    const r = roster().filter((p) => p.joined);
    return `
    <div class="field team center" style="gap:10px;padding-bottom:40px">${bar("Back", "STEP 3 OF 3")}${pad(36)}
      ${teamLogo("teamlogo")}${pad(6)}
      <p class="h1">${esc(S.team.name)}</p>
      <p class="sub" style="font-weight:600">${esc(S.team.level)} · ${esc(S.team.coach)}</p>
      <div class="joined">${avatars(r, 5)}<span>${r.length} players&nbsp; joined</span></div>
    </div>
    <div class="body center" style="gap:16px;padding-top:24px">
      <p style="font-size:26px;font-weight:800">Is this your team?</p>
      <p class="small" style="font-size:15px;width:300px">You’ll get every alarm ${esc(S.team.coach)} sets for this team.</p>
      <div class="spacer"></div>
      <button class="btn lime" data-act="joinTeam" style="color:var(--gold-ink)">Yes, join team</button>
      <button class="btn ghost" data-act="back" style="margin-top:0">Not my team</button>
    </div>`;
  },

  setup: () => {
    const d = draft, c = d.color;
    return `
    <div class="field">${bar("Back", "STEP 3 OF 3")}${pad(28)}<p class="h1">Set up your team</p><p class="sub">Your color shows up on every screen your players see.</p>${progress(3)}</div>
    <div class="body" style="padding-top:8px">
      <label class="row"><span class="label">Team name</span><input class="val" id="tname" value="${esc(d.name)}" autocapitalize="words"></label>
      <button class="row" data-act="cycle" data-k="sport"><span class="label">Sport</span><span class="val">${esc(d.sport)}&nbsp;&nbsp;›</span></button>
      <button class="row" data-act="cycle" data-k="level"><span class="label">Level</span><span class="val">${esc(d.level)}&nbsp;&nbsp;›</span></button>
      <div class="row col"><span class="label">Team color</span><div class="swatches">${Object.keys(COLORS).map((k) => `<button class="sw${k === c ? " sel" : ""}" data-act="color" data-v="${k}" aria-label="${k}"><i style="background:${COLORS[k].t}"></i></button>`).join("")}</div></div>
      <button class="row" data-act="toast" data-msg="Logo upload is coming soon"><span class="label">Logo</span><span class="val">Upload&nbsp;&nbsp;›</span></button>
      <div class="spacer"></div>
      <button class="btn lime" data-act="createTeam">Create team</button>
    </div>`;
  },

  alarm: () => {
    const a = draft;
    return `
    <div class="field team alarm">${bar("Cancel", "NEW TEAM ALARM", false)}${pad(14)}
      <div class="picker"><div id="ledwrap">${led(a.h, a.m, { drag: true })}</div>
        <div class="ampm"><button class="${a.pm ? "" : "on"}" data-act="ampm" data-v="0">AM</button><button class="${a.pm ? "on" : ""}" data-act="ampm" data-v="1">PM</button></div>
      </div>
      <p class="hint">Drag a number up or down to change it</p>
    </div>
    <div class="body" style="padding-top:10px">
      <label class="row"><span class="label">Title</span><input class="val" id="atitle" value="${esc(a.title)}"></label>
      <div class="row col" style="gap:12px;padding-bottom:16px"><span class="label">Repeat</span>
        <div class="days">${"SMTWTFS".split("").map((ch, i) => `<button class="day${a.days.includes(i) ? " on" : ""}" data-act="day" data-v="${i}">${ch}</button>`).join("")}</div></div>
      <label class="row"><span class="label">Where</span><input class="val" id="awhere" value="${esc(a.where)}"></label>
      <button class="row" data-act="cycle" data-k="sound"><span class="label">Sound</span><span class="val">${esc(a.sound)}&nbsp;&nbsp;›</span></button>
      <button class="row" data-act="snooze"><span class="label">Let players snooze</span><i class="toggle${a.snooze ? " on" : ""}"></i></button>
      <div class="spacer"></div>
      <button class="btn gold" data-act="sendAlarm">Send to team</button>
    </div>`;
  },

  sent: () => {
    const a = S.alarm, r = roster(), j = r.filter((p) => p.joined);
    return `
    <div class="field team">${bar("", "ALARM SENT", false)}${pad(8)}
      <p class="h1">Your team’s set.</p>
      <div class="sentline">${led(a.h, a.m, { sm: true })}<div><b>${esc(a.title)} · ${a.pm ? "PM" : "AM"}</b><span>${a.days.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(" · ")}${a.where ? " · " + esc(a.where) : ""}</span></div></div>
    </div>
    <div class="body gap14" style="padding-top:24px">
      <p class="label">Team code</p>
      <div class="cells gold">${cells(S.team.code)}</div>
      <p class="small">Players enter this code to join. New players get every future alarm too.</p>
      <div class="joinrow">${avatars(j, 3)}<p>${j.length} of ${r.length} joined so far</p><small>Roster ›</small></div>
      <div class="spacer"></div>
      <button class="btn gold" data-act="share">Share invite link</button>
      <button class="btn ghost" data-act="home" style="margin-top:0">Back to home</button>
    </div>`;
  },

  home: () => {
    const a = S.alarm, t = theme();
    const week = weekDays(), sel = draft.day ?? defaultDay();
    const selDate = week[sel];
    const has = (d) => a.days.includes(d.getDay());
    const cardsHtml = [
      has(selDate) ? `<button class="card press" data-act="${isCoach() ? "editAlarm" : ""}"><b>${fmt(a.h, a.m)}</b><div><p>${esc(a.title)}</p><small>${a.pm ? "PM" : "AM"}${a.where ? " · " + esc(a.where) : ""}</small></div><span id="cardcount"></span></button>` : "",
      selDate.getDay() >= 1 && selDate.getDay() <= 5 ? `<div class="card"><b>3:30</b><div><p>Practice</p><small>PM · Bus leaves 3:15</small></div><span>18/18</span></div>` : "",
    ].join("") || `<p class="empty">Nothing scheduled.</p>`;
    return `
    <div class="field team homefield">
      <div class="homehead"><div class="teamsel">${teamLogo("")}${esc(S.team.name)}<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 4.5 6 7.5 9 4.5"/></svg></div>
        <button class="me press" data-act="menu">${esc((L.first[0] || "?").toUpperCase())}</button></div>
      <p class="alarmtitle">${esc(a.title.toUpperCase())}</p>
      <div class="timeline">${led(a.h, a.m)}<span class="ap">${a.pm ? "PM" : "AM"}</span></div>
      <p class="when" id="when"></p>
      <div class="status" id="status"></div>
    </div>
    ${isCoach() ? `<button class="fab" data-act="newAlarm"><b>+</b>New team alarm</button>` : `<div style="height:0"></div>`}
    <div class="body">
      <div class="sec"><b>This week</b><small>Full schedule ›</small></div>
      <div class="tabs">${week.map((d, i) => `<button class="tab${i === sel ? " sel" : ""}${has(d) ? " has" : ""}" data-act="day2" data-v="${i}"><small>${DOW[d.getDay()]}</small><b>${d.getDate()}</b>${clockIcon}</button>`).join("")}</div>
      <div class="sec dayhead"><b>${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][selDate.getDay()]}, ${MON[selDate.getMonth()]} ${selDate.getDate()}</b></div>
      <div class="cards">${cardsHtml}
        ${isCoach() ? `<button class="dashed press" data-act="newAlarm"><b>+</b>Add event</button>` : ""}
        <button class="dashed demo press" data-act="ringNow">Ring the team now (demo)</button>
      </div>
    </div>`;
  },

  up: () => {
    const a = S.alarm, start = addMin(a, 30), lift = addMin(a, 45);
    return `
    <div class="field team upfield">
      <p class="kicker" id="kicker"></p>
      <p class="bigup">You’re up.</p>
      <p class="sub" style="font-size:16px;width:330px" id="rank"></p>
      ${pad(18)}
      <div class="whorow"><span>WHO’S UP</span><span id="upcount"></span></div>
      <div class="lights" id="lights"></div>
    </div>
    <div class="body" style="padding-top:24px">
      <p class="label">Before you go</p>${pad(6)}
      <div class="sched"><b>${fmt(start.h, start.m)}</b><div><p>Leave the house</p><small>${esc(a.where || "Practice")} is 12 min away</small></div></div>
      <div class="sched"><b>${fmt(lift.h, lift.m)}</b><div><p>${esc(a.title)} starts</p><small>Bring your training log</small></div></div>
      <div class="sched"><b>3:30</b><div><p>Practice</p><small>PM · Bus leaves 3:15</small></div></div>
      <div class="spacer"></div>
      <button class="btn gold" data-act="home">Back to home</button>
    </div>`;
  },

  ring: () => {
    const a = S.alarm, now = new Date();
    return `
    <div class="wall"></div>
    <div class="content" id="lockc">
      <svg class="lockic" viewBox="0 0 14 18" fill="#fff"><path d="M3 7V5a4 4 0 0 1 8 0v2h.5A1.5 1.5 0 0 1 13 8.5v7a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 1 15.5v-7A1.5 1.5 0 0 1 2.5 7H3Zm1.6 0h4.8V5a2.4 2.4 0 0 0-4.8 0v2Z"/></svg>
      <p class="date">${now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</p>
      <p class="clock" id="lockclock">${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}</p>
      <div class="alert glass">
        <div class="app"><span class="appicon">${logo}</span>Crew Clock</div>
        <p class="atitle">${esc(a.title)}</p>
        <p class="asub">${esc(S.team.coach)}${a.where ? " · " + esc(a.where) : ""}</p>
        <div class="slider glass" id="slider">
          <div class="fill" id="sfill"></div>
          <span class="txt" id="stxt">slide to stop</span>
          <div class="thumb" id="thumb"><svg viewBox="0 0 24 24" fill="none" stroke="#1c1c1c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></div>
        </div>
      </div>
      ${a.snooze ? "" : `<p class="nosnooze">Coach turned off snooze for this alarm</p>`}
    </div>`;
  },
};

function cells(code, input) {
  return [0, 1, 2, 3, 4, 5].map((i) => `<div class="cell${input && i === code.length ? " cur" : ""}">${esc(code[i] || "")}</div>`).join("");
}
function weekDays() {
  const s = new Date(); s.setHours(0, 0, 0, 0); s.setDate(s.getDate() - s.getDay());
  return [...Array(7)].map((_, i) => { const d = new Date(s); d.setDate(s.getDate() + i); return d; });
}
function defaultDay() {
  const n = nextAlarm(S.alarm), week = weekDays();
  const i = n ? week.findIndex((d) => d.toDateString() === n.toDateString()) : -1;
  return i >= 0 ? i : new Date().getDay();
}

// ---------- navigation ----------
const HOME_SCREENS = new Set(["home", "up", "ring", "sent"]);
let navAt = 0, rerenderT;
function go(to, mode = "push") {
  if (to === L.screen && mode !== "replace") return;
  if (mode === "push") L.stack.push(L.screen);
  if (mode === "pop") L.stack.pop();
  if (HOME_SCREENS.has(to)) L.stack = [];
  L.screen = to; save(); navAt = Date.now();
  draft = initDraft(to);
  render(mode === "replace" ? "none" : mode);
}
function back() { if (L.stack.length) go(L.stack[L.stack.length - 1], "pop"); }
function initDraft(s) {
  if (s === "setup") return { name: S.team.name, sport: S.team.sport, level: S.team.level, color: S.team.color };
  if (s === "alarm") return { ...S.alarm, days: [...S.alarm.days] };
  if (s === "role") return { role: L.role || "coach" };
  return {};
}
function render(mode = "none") {
  if (!S) return;
  const old = app.querySelector(".screen:not(.leaving)");
  const el = document.createElement("section");
  el.className = "screen " + L.screen + (L.screen === "ring" ? " lock" : "");
  const t = theme();
  for (const k in t) el.style.setProperty("--" + k, t[k]);
  el.innerHTML = screens[L.screen]();
  app.appendChild(el);
  const anim = { push: ["push-in", "push-out"], pop: ["pop-in", "pop-out"], fade: ["fade-in", "fade-out"] }[mode];
  if (old) {
    if (anim) {
      old.classList.add("leaving", anim[1]); el.classList.add(anim[0]);
      setTimeout(() => old.remove(), 520);
    } else old.remove();
  }
  mount(el);
  live();
}

// ---------- live parts (updated every second without re-rendering) ----------
function live() {
  if (!S) return;
  const el = app.querySelector(".screen:not(.leaving)");
  if (!el) return;
  const r = roster(), ups = upTimes(), upN = r.filter((p) => ups[p.id]).length;
  const set = (id, html) => { const n = $("#" + id, el); if (n && n.innerHTML !== html) n.innerHTML = html; };
  if (L.screen === "home") {
    const n = nextAlarm(S.alarm), j = r.filter((p) => p.joined);
    set("when", S.ring ? `Ringing now · ${upN} of ${r.length} up` : n ? `${dayName(n)}, ${MON[n.getMonth()]} ${n.getDate()} · in ${countdown(n)} · Set by ${isCoach() ? "you" : esc(S.team.coach)}` : "No days picked");
    if (S.ring) {
      const asleep = r.filter((p) => p.joined && !ups[p.id]).length;
      set("status", `<div class="lights" style="flex:1;gap:4px;justify-content:flex-start;flex-wrap:wrap">${r.map((p) => `<i class="${ups[p.id] ? "on" : ""}"></i>`).join("")}</div>
        ${isCoach() ? `<button class="pill" data-act="remind">${asleep ? `Remind ${asleep}` : "End"}</button>` : ""}`);
    } else {
      set("status", `${avatars(j, 4)}<div class="txt"><b>${j.length} of ${r.length} joined</b><small>${r.length - j.length} haven’t opened it</small></div>
        ${isCoach() ? `<button class="pill" data-act="remind">Remind ${r.length - j.length}</button>` : ""}`);
    }
    set("cardcount", S.ring ? `${upN}/${r.length}` : `${j.length}/${r.length}`);
  }
  if (L.screen === "up") {
    const mine = ups[L.id] || Date.now();
    const rank = Object.values(ups).filter((t) => t < mine).length + 1;
    const d = new Date(mine);
    set("kicker", `${esc(S.alarm.title.toUpperCase())} · ${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() >= 12 ? "PM" : "AM"}`);
    set("rank", `${ordinal(rank)} on the team. ${rank === 1 ? "First one up. " : ""}Coach can see you’re awake.`);
    set("upcount", `${upN} of ${r.length}`);
    set("lights", r.map((p) => `<i class="${p.id === L.id ? "me" : ups[p.id] ? "on" : ""}"></i>`).join(""));
  }
  if (L.screen === "ring") {
    const now = new Date();
    set("lockclock", `${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, "0")}`);
  }
}
const ordinal = (n) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
setInterval(live, 1000);

// ---------- state changes from the Mac ----------
function onState(first) {
  if (first) {
    if (!screens[L.screen]) L.screen = "welcome";
    // If the Mac restarted, quietly rejoin so this phone stays on the team.
    if (!me() && L.first && HOME_SCREENS.has(L.screen)) { act("join", { first: L.first, last: L.last, role: L.role }); }
    draft = initDraft(L.screen); render();
  }
  const ringing = S.ring && Date.now() - S.ring.at < 15 * 60e3;
  const shouldRing = ringing && me() && L.role === "player" && !S.up[L.id] && L.dismissed !== S.ring.at;
  if (shouldRing && L.screen !== "ring") { go("ring", "fade"); startSound(); return; }
  if (!shouldRing && L.screen === "ring") { stopSound(); go(me() ? "home" : "welcome", "fade"); return; }
  if (!first && ["home", "sent", "confirm"].includes(L.screen)) {
    // Re-render screens that show shared data, after any push animation finishes.
    clearTimeout(rerenderT);
    rerenderT = setTimeout(render, Math.max(0, 560 - (Date.now() - navAt)));
  } else live();
}

// ---------- interactions ----------
function mount(el) {
  el.addEventListener("click", onClick);
  if (L.screen === "name") {
    const f = $("#first", el), l = $("#last", el);
    f.addEventListener("keydown", (e) => { if (e.key === "Enter") l.focus(); });
    l.addEventListener("keydown", (e) => { if (e.key === "Enter") l.blur(); });
  }
  if (L.screen === "code") {
    const inp = $("#codein", el), box = $("#cells", el);
    inp.value = draft.code || "";
    inp.addEventListener("input", () => {
      draft.code = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6); inp.value = draft.code;
      [...box.querySelectorAll(".cell")].forEach((c, i) => { c.textContent = draft.code[i] || ""; c.classList.toggle("cur", i === draft.code.length); });
      $("#err", el).textContent = "";
      if (draft.code.length === 6) { inp.blur(); setTimeout(findTeam, 250); }
    });
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") findTeam(); });
  }
  if (L.screen === "alarm") mountPicker(el);
  if (L.screen === "ring") mountSlider(el);
}

function onClick(e) {
  const b = e.target.closest("[data-act]");
  if (!b || !b.dataset.act) return;
  const a = b.dataset.act, v = b.dataset.v;
  const el = b.closest(".screen");
  switch (a) {
    case "back": back(); break;
    case "go": go(b.dataset.to); break;
    case "login": go(me() ? "home" : "role"); break;
    case "role":
      draft.role = v;
      el.querySelectorAll(".opt").forEach((o) => o.classList.toggle("sel", o.dataset.v === v)); haptic(); break;
    case "roleNext": L.role = draft.role; save(); go("name"); break;
    case "nameNext": {
      const f = $("#first", el).value.trim(), l = $("#last", el).value.trim();
      if (!f) { $("#first", el).focus(); shake($("#first", el)); return; }
      L.first = f; L.last = l; save();
      go(isCoach() ? "setup" : "code"); break;
    }
    case "paste": paste(); break;
    case "findTeam": findTeam(); break;
    case "joinTeam":
      act("join", { first: L.first, last: L.last, role: L.role }); haptic(); go("home"); break;
    case "cycle": {
      const list = { sport: SPORTS, level: LEVELS, sound: SOUNDS }[b.dataset.k];
      draft[b.dataset.k] = list[(list.indexOf(draft[b.dataset.k]) + 1) % list.length];
      b.querySelector(".val").innerHTML = esc(draft[b.dataset.k]) + "&nbsp;&nbsp;›"; haptic(); break;
    }
    case "color":
      draft.color = v; for (const k in COLORS[v]) el.style.setProperty("--" + k, COLORS[v][k]);
      el.querySelectorAll(".sw").forEach((s) => s.classList.toggle("sel", s.dataset.v === v)); haptic(); break;
    case "createTeam":
      draft.name = $("#tname", el).value.trim() || "My Team";
      act("team", { name: draft.name, sport: draft.sport, level: draft.level, color: draft.color, coach: "Coach " + (L.last || L.first) });
      act("join", { first: L.first, last: L.last, role: "coach" });
      L.fromSetup = true; save(); go("alarm"); break;
    case "ampm":
      draft.pm = v === "1"; el.querySelectorAll(".ampm button").forEach((x) => x.classList.toggle("on", x.dataset.v === v)); haptic(); break;
    case "day":
      draft.days = draft.days.includes(+v) ? draft.days.filter((d) => d !== +v) : [...draft.days, +v].sort();
      b.classList.toggle("on"); haptic(); break;
    case "snooze": draft.snooze = !draft.snooze; b.querySelector(".toggle").classList.toggle("on", draft.snooze); haptic(); break;
    case "sendAlarm":
      draft.title = $("#atitle", el).value.trim() || "Team alarm";
      draft.where = $("#awhere", el).value.trim();
      act("alarm", { h: draft.h, m: draft.m, pm: draft.pm, title: draft.title, days: draft.days, where: draft.where, sound: draft.sound, snooze: draft.snooze });
      haptic();
      if (L.fromSetup) { L.fromSetup = false; save(); go("sent"); } else go("home", "pop");
      break;
    case "cancel": L.fromSetup ? back() : go("home", "pop"); break;
    case "share": share(); break;
    case "home": go("home", L.screen === "up" ? "fade" : "push"); break;
    case "newAlarm": case "editAlarm": go("alarm"); break;
    case "day2": draft.day = +v; render(); break;
    case "remind":
      if (S.ring && !roster().some((p) => p.joined && !upTimes()[p.id])) { act("endRing"); toast("Alarm ended"); }
      else toast("Reminder sent"); haptic(); break;
    case "ringNow": unlockAudio(); act("ring"); toast("Ringing the team"); break;
    case "menu":
      if (confirm("Sign out of this phone? (Demo reset)")) { act("leave"); localStorage.removeItem("cc"); location.reload(); }
      break;
    case "toast": toast(b.dataset.msg); break;
  }
}

function findTeam() {
  const el = app.querySelector(".screen:not(.leaving)"), code = draft.code || "";
  if (code === S.team.code) { haptic(); go("confirm"); return; }
  const box = $("#cells", el); box.classList.remove("shake"); void box.offsetWidth; box.classList.add("shake");
  $("#err", el).textContent = code.length < 6 ? "Codes are 6 characters." : "No team with that code.";
}
async function paste() {
  let txt = "";
  try { txt = await navigator.clipboard.readText(); } catch {}
  txt = (txt || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const inp = $("#codein"); inp.value = txt || S.team.code; // demo: fills the team code if the clipboard is empty or blocked
  inp.dispatchEvent(new Event("input"));
}
async function share() {
  const text = `Join ${S.team.name} on Crew Clock. Team code ${S.team.code}`;
  try { if (navigator.share) return await navigator.share({ title: "Crew Clock", text, url: location.origin }); } catch { return; }
  try { await navigator.clipboard.writeText(`${text} ${location.origin}`); toast("Invite link copied"); } catch { toast(location.origin); }
}
function shake(n) { n.classList.remove("shake"); void n.offsetWidth; n.classList.add("shake"); }
let toastT;
function toast(msg) {
  let t = document.querySelector(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; app.appendChild(t); }
  t.textContent = msg; requestAnimationFrame(() => t.classList.add("show"));
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 1800);
}

// ---------- 07 time picker: drag a digit up or down ----------
function mountPicker(el) {
  const wrap = $("#ledwrap", el);
  let key = null, y0 = 0;
  wrap.addEventListener("pointerdown", (e) => {
    key = e.target.closest("[data-drag]")?.dataset.drag;
    if (!key) return;
    wrap.setPointerCapture(e.pointerId); y0 = e.clientY;
  });
  wrap.addEventListener("pointermove", (e) => {
    if (!key) return;
    const steps = Math.trunc((y0 - e.clientY) / 22);
    if (!steps) return;
    y0 -= steps * 22;
    if (key === "h") draft.h = ((draft.h - 1 + steps) % 12 + 12) % 12 + 1;
    if (key === "m10") draft.m = ((Math.floor(draft.m / 10) + steps) % 6 + 6) % 6 * 10 + draft.m % 10;
    if (key === "m1") draft.m = Math.floor(draft.m / 10) * 10 + ((draft.m % 10 + steps) % 10 + 10) % 10;
    wrap.innerHTML = led(draft.h, draft.m, { drag: true });
    haptic();
  });
  const end = () => (key = null);
  wrap.addEventListener("pointerup", end); wrap.addEventListener("pointercancel", end);
}

// ---------- slide to stop (spring physics) ----------
function mountSlider(el) {
  const slider = $("#slider", el), thumb = $("#thumb", el), fill = $("#sfill", el), txt = $("#stxt", el);
  let x = 0, v = 0, dragging = false, raf = 0, max = 0, grabX = 0, lastX = 0, lastT = 0, armed = false, done = false;
  const draw = () => {
    thumb.style.transform = `translateX(${x}px)`;
    fill.style.width = `${x + 60}px`;
    txt.style.opacity = Math.max(0, 1 - x / (max * 0.45));
  };
  const spring = (target, onRest) => { // damped spring, k=420, slight overshoot like UIKit
    cancelAnimationFrame(raf);
    let t0 = performance.now();
    const step = (t) => {
      const dt = Math.min(0.032, (t - t0) / 1000); t0 = t;
      const a = -420 * (x - target) - 2 * 0.78 * Math.sqrt(420) * v;
      v += a * dt; x += v * dt; draw();
      if (Math.abs(x - target) < 0.3 && Math.abs(v) < 4) { x = target; v = 0; draw(); onRest?.(); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
  slider.addEventListener("pointerdown", (e) => {
    if (done) return;
    max = slider.clientWidth - 12 - 60;
    const r = thumb.getBoundingClientRect();
    if (e.clientX < r.left - 10 || e.clientX > r.right + 10) return; // grab the knob, not the track
    dragging = true; cancelAnimationFrame(raf); slider.setPointerCapture(e.pointerId);
    grabX = e.clientX - x; lastX = e.clientX; lastT = e.timeStamp; v = 0;
    thumb.style.transition = "none";
    thumb.animate([{ scale: 1 }, { scale: 1.06 }], { duration: 160, fill: "forwards", easing: "ease-out" });
    unlockAudio();
  });
  slider.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    let nx = e.clientX - grabX;
    if (nx < 0) nx = nx / 3;                              // rubber band at the start
    if (nx > max) nx = max + (nx - max) / 4;              // and at the end
    const dt = Math.max(1, e.timeStamp - lastT);
    v = ((e.clientX - lastX) / dt) * 1000; lastX = e.clientX; lastT = e.timeStamp;
    x = nx; draw();
    const nowArmed = x > max * 0.92;
    if (nowArmed !== armed) { armed = nowArmed; haptic(); }
  });
  const release = () => {
    if (!dragging) return;
    dragging = false;
    thumb.animate([{ scale: 1.06 }, { scale: 1 }], { duration: 220, fill: "forwards", easing: "ease-out" });
    const projected = x + v * 0.12;                       // where a flick would land
    if (x > max * 0.92 || (projected > max && x > max * 0.5)) {
      done = true; haptic();
      spring(max, () => stopAlarm(el));
    } else spring(0);
  };
  slider.addEventListener("pointerup", release);
  slider.addEventListener("pointercancel", release);
}
function stopAlarm(el) {
  stopSound(); haptic();
  L.dismissed = S.ring.at; save();
  act("up");
  $("#lockc", el).classList.add("leave");
  setTimeout(() => go("up", "fade"), 380);
}

// ---------- haptics (iOS 18+ Safari switch trick, Android vibrate) ----------
const hapLabel = document.getElementById("hap");
function haptic() { try { hapLabel.click(); } catch {} navigator.vibrate?.(12); }

// ---------- alarm sound (Web Audio, unlocked on first tap) ----------
let ctx, soundT;
function unlockAudio() {
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ctx = new C(); }
  if (ctx.state !== "running") ctx.resume();
  const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start();
}
function beep(t, f) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "square"; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.01); g.gain.setValueAtTime(0.12, t + 0.09); g.gain.linearRampToValueAtTime(0, t + 0.11);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.12);
}
function startSound() {
  if (!ctx) return;
  stopSound(); ctx.resume();
  const burst = () => { const t = ctx.currentTime + 0.05; for (let i = 0; i < 4; i++) beep(t + i * 0.16, i % 2 ? 1568 : 1319); };
  burst(); soundT = setInterval(burst, 1100);
}
function stopSound() { clearInterval(soundT); soundT = null; }

// Every tap unlocks audio and keeps the screen awake, so a ring can play sound.
let wake;
document.addEventListener("pointerdown", async () => {
  unlockAudio();
  try { if (!wake && navigator.wakeLock) { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => (wake = null)); } } catch {}
}, { passive: true });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { wake = null; } });

listen();
