// Clique v2 web core: identity, server, navigation, onboarding, home, ringing, settings.
// The alarm editor (editor.js) and the schedule tab (schedule.js) plug in through window.CQ. See ../V2-CONTRACT.md.
"use strict";

// ---------- device identity (no logins: this phone remembers you) ----------
const rnd = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const uuid = () => { const h = rnd(16).split(""); h[12] = "4"; h[16] = "89ab"[parseInt(h[16], 16) & 3]; const x = h.join(""); return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`; };
const L = Object.assign({ x: "1", id: crypto.randomUUID ? crypto.randomUUID() : uuid(), secret: rnd(24), first: "", last: "", team: null, screen: "welcome", stack: [], registered: false, tab: "home", variant: "a" },
  (() => { try { return JSON.parse(localStorage.getItem("cc2") || "{}"); } catch { return {}; } })());
const save = () => { try { localStorage.setItem("cc2", JSON.stringify(L)); } catch {} };
// A/B build: ?v=b (or ?v=a) picks the version and this phone remembers it. ?join=CODE is an invite link.
{
  const q = new URLSearchParams(location.search);
  if (/^[ab]$/.test(q.get("v") || "")) L.variant = q.get("v");
  if (/^[12]$/.test(q.get("x") || "")) L.x = q.get("x");
  const j = (q.get("join") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (j.length === 6) L.pendingJoin = j;
  if (q.has("v") || q.has("x") || q.has("join")) history.replaceState(null, "", location.pathname);
}
save();

const app = document.getElementById("app");
// Grain on gradients: Nathan's tuned settings (Dec 3): riso specks, 1 screen pixel each, 23% of pixels,
// soft light at 25%, still. Drawn per device pixel so it stays crisp.
const NOISE = { density: 0.23, strength: 0.25, blend: "soft-light" };
(() => {
  try {
    const dpr = Math.max(1, Math.round(devicePixelRatio || 1)), n = 256, c = document.createElement("canvas"); c.width = c.height = n;
    const g = c.getContext("2d"), im = g.createImageData(n, n), d = im.data;
    for (let i = 0; i < n * n; i++) { const r = Math.random(), v = r < NOISE.density / 2 ? 0 : r > 1 - NOISE.density / 2 ? 255 : 128; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    const root = document.documentElement.style;
    root.setProperty("--grain", `url(${c.toDataURL("image/png")})`); root.setProperty("--grain-size", `${n / dpr}px`);
    root.setProperty("--noise-op", NOISE.strength); root.setProperty("--noise-blend", NOISE.blend);
  } catch {}
})();
const $ = (s, r = app) => r.querySelector(s);
const $$ = (s, r = app) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
let teams = [], st = null, draft = {}, navAt = 0, serverOffset = 0, stateSeq = 0;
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
  const out = txt ? JSON.parse(txt) : null;
  // tell the team's iPhones: a test ring, or an alarm someone set or changed
  if (fn === "cc_ring_now" || fn === "cc_save_alarm") notifyTeam(args.p_team, fn === "cc_ring_now" ? args.p_alarm : out, fn === "cc_ring_now" ? "ring" : "alarm");
  return out;
}
function notifyTeam(team, alarm, kind) {
  fetch(`${CC_CONFIG.url}/functions/v1/push`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ device: L.id, secret: L.secret, team, alarm, kind }) }).catch(() => {});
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
    st = s2; serverOffset = Date.parse(st.now) - Date.now(); prefetchSounds();
  } catch (e) {
    if (/not on this team/.test(e.message)) { st = null; await loadTeams(); render("fade"); }
  }
}

// ---------- time + alarm helpers (shared with the modules through CQ) ----------
const h12 = (h) => h % 12 || 12;
const ampm = (h) => (h >= 12 ? "PM" : "AM");
const hm = (h, m) => `${h12(h)}:${String(m).padStart(2, "0")}`;
const fmtTime = (h, m) => `${hm(h, m)} ${ampm(h)}`;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parseYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const isPaused = (a, day) => (a.paused || []).includes(day);
const occursOn = (a, day) => !(a.removed || []).includes(day) && ((a.dates || []).includes(day) || (a.days || []).includes(parseYmd(day).getDay())); // scheduled that day (a removed day is not); check isPaused separately
function daysText(a) {
  const d = [...(a.days || [])].sort();
  if (d.length) {
    const k = d.join("");
    if (k === "0123456") return "Every day";
    if (k === "12345") return "Weekdays";
    if (k === "06") return "Weekends";
    // a run of 3+ days in a row reads as "Mon to Thu"
    const mon = d.map((x) => (x + 6) % 7).sort();
    if (mon.length >= 3 && mon.every((x, i) => !i || x === mon[i - 1] + 1)) return `${DAYS[(mon[0] + 1) % 7]} to ${DAYS[(mon[mon.length - 1] + 1) % 7]}`;
    return mon.map((x) => DAYS[(x + 1) % 7]).join(", ");
  }
  const ds = [...(a.dates || [])].sort().map(parseYmd);
  if (ds.length === 1) return `${MONS[ds[0].getMonth()]} ${ds[0].getDate()}`;
  if (ds.length <= 3) return ds.map((x) => `${MONS[x.getMonth()]} ${x.getDate()}`).join(", ");
  return `${ds.length} dates`;
}
function dayWord(t) { // "Today", "Tomorrow", "Thursday", "Dec 12"
  const d = new Date(t), n = new Date(now()), a = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - a) / 864e5);
  if (diff === 0) return "Today"; if (diff === 1) return "Tomorrow";
  if (diff > 1 && diff < 7) return ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getDay()];
  return `${MONS[d.getMonth()]} ${d.getDate()}`;
}
const countdown = (t) => { const m = Math.max(0, Math.round((t - now()) / 60e3)); return m >= 1440 ? `IN ${Math.floor(m / 1440)}D ${Math.floor((m % 1440) / 60)}H` : m >= 60 ? `IN ${Math.floor(m / 60)}H ${m % 60}M` : `IN ${Math.max(1, m)}M`; };

// ---------- people + rings ----------
const RING_WINDOW = 30 * 60e3;
const me = () => (st?.members || []).find((m) => (m.ids || []).includes(L.id));
const myKey = () => me()?.id;
const isMe = (m) => (m.ids || []).includes(L.id);
const role = () => st?.me?.role || me()?.role || teams.find((t) => t.id === L.team)?.role || "member";
const canEdit = () => ["owner", "editor"].includes(role());
const myDeviceIds = () => me()?.ids || [L.id];
const mutedPerson = (a, m) => (m.ids || []).length > 0 && m.ids.every((id) => (a.muted || []).includes(id));
const ringsForMe = (a) => a.rings && !myDeviceIds().every((id) => (a.muted || []).includes(id));
function ringInfo(a) { // is this alarm ringing right now, since when, and who's up
  if (!a?.rings) return { active: false, wakes: [], start: 0 };
  const t = now(), occ = a.last ? Date.parse(a.last) : 0, rAt = a.ring ? Date.parse(a.ring.at) : 0;
  const start = Math.max(occ, rAt), cur = rAt && rAt >= occ - 90e3;
  const wakes = cur ? a.ring.wakes : [], ended = cur && !!a.ring.ended;
  const active = !!start && t - start < RING_WINDOW && !ended;
  const people = (st?.members || []).filter((m) => !mutedPerson(a, m));
  const upIds = new Set(wakes.map((w) => w.id));
  return { active, start, wakes, people, upN: people.filter((m) => upIds.has(m.id)).length, iAmUp: upIds.has(myKey()) };
}

// ---------- LED digits (5x7) ----------
const FONT = { 0: "01110100011001110101110011000101110", 1: "00100011000010000100001000010001110", 2: "01110100010000100010001000100011111",
  3: "11111000100010000010000011000101110", 4: "00010001100101010010111110001000010", 5: "11111100001111000001000011000101110",
  6: "00110010001000011110100011000101110", 7: "11111000010001000100010000100001000", 8: "01110100011000101110100011000101110",
  9: "01110100011000101111000010001001100", A: "01110100011000111111100011000110001", P: "11110100011000111110100001000010000",
  M: "10001110111010110101100011000110001", " ": "00000000000000000000000000000000000" };
const digit = (ch) => `<div class="dig" style="${ch === ":" ? "--c:1" : ""}">${[...(ch === ":" ? "0010100" : FONT[ch] || FONT[" "])].map((b) => `<i class="${b === "1" ? "on" : ""}"></i>`).join("")}</div>`;
const led = (text, d = 6, g = 2) => `<div class="led" style="--d:${d}px;--g:${g}px" aria-hidden="true">${[...String(text)].map(digit).join("")}</div>`;

// ---------- icons + bits ----------
const svg = (w, body, sw = 2) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const I = {
  home: svg(24, '<path d="M4 10.5 12 4l8 6.5V20h-5v-6H9v6H4z"/>'),
  cal: svg(24, '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
  gear: svg(22, '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', 1.8),
  plus: svg(26, '<path d="M12 5v14M5 12h14"/>', 2.6), plusBig: svg(74, '<path d="M12 5v14M5 12h14"/>', 2.2), plusS: svg(16, '<path d="M12 5v14M5 12h14"/>', 2.6),
  joinCode: svg(22, '<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1.5a2.5 2.5 0 0 0 0 5V16a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1.5a2.5 2.5 0 0 0 0-5z"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>', 2),
  newTeam: svg(22, '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 19.5a6.5 6.5 0 0 1 13 0M18.5 8v6M15.5 11h6"/>', 2),
  pencil: svg(18, '<path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/>'),
  bell: svg(13, '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>', 2.2),
  bellOff: svg(13, '<path d="M8.5 6A6 6 0 0 1 18 11v4M6 10.5V16l-1.5 2H17M10 20.5a2 2 0 0 0 4 0M3 3l18 18"/>', 2.2),
  chev: svg(14, '<path d="M6 9.5 12 15.5 18 9.5"/>', 2.4),
  chevR: `<svg width="8" height="13" viewBox="0 0 8 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5 6.5 6.5l-5 5"/></svg>`,
  back: `<svg width="10" height="17" viewBox="0 0 10 17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 1.5 1.5 8.5l7 7"/></svg>`,
  arrow: svg(28, '<path d="M5 12h14M13 6l6 6-6 6"/>', 2.4),
  x: svg(16, '<path d="M5 5l14 14M19 5 5 19"/>', 2.4),
  check: (s = 56, c = "#1d2a0c") => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" d="M5 12.5 10 17 19 7"/></svg>`,
  slideArrow: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1d2a0c" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`,
};
const initials = (m) => ((m.first?.[0] || "") + (m.last?.[0] || "")).toUpperCase() || "?";
const fullName = (m) => `${m.first || ""} ${m.last || ""}`.trim();
const teamInitials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const badge = (t, cls = "") => t?.logo && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(t.logo)
  ? `<span class="badge logo ${cls}"><img src="${t.logo}" alt=""></span>` : `<span class="badge ${cls}">${esc(teamInitials(t?.name || ""))}</span>`;
const phase = (id) => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 27) / 10; };
const ZZ = `<span class="zz" aria-hidden="true"><i>z</i><i>z</i><i>z</i></span>`;
const avatar = (m, cls = "") => cls ? `<span class="av ${cls}">${esc(initials(m))}</span>` : `<span class="av asleep" style="--zz-delay:-${phase(m.id)}s">${esc(initials(m))}${ZZ}</span>`;
const backBtn = (label = "Back") => `<button class="back press" data-act="back">${I.back}${label}</button>`;
const ROLE = { owner: "Owner", editor: "Editor", member: "Member" };
const bulbRing = (size, r, cls = "bulb") => [...Array(60)].map((_, i) => { const a = (i * 6 * Math.PI) / 180; return `<i class="${cls}" style="left:${size / 2 - 3 + r * Math.sin(a)}px;top:${size / 2 - 3 - r * Math.cos(a)}px"></i>`; }).join("");
const liveTime = () => { const d = new Date(now()); return { t: hm(d.getHours(), d.getMinutes()), ap: ampm(d.getHours()), date: `${["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][d.getDay()]} ${MONS[d.getMonth()].toUpperCase()} ${d.getDate()}` }; };
const cells = (code, cls = "", input = true) => `<div class="cells ${cls}" id="cells">${input ? `<input id="codein" maxlength="6" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Team code">` : ""}${[0, 1, 2, 3, 4, 5].map((i) => `<div class="cell${input && i === code.length ? " cur" : ""}">${esc(code[i] || "")}</div>`).join("")}</div>`;
const nameFields = (f, l, idp = "") => `
  <label class="field" id="f-${idp}first"><span class="label">First name<span class="req">*</span></span><input id="${idp}first" maxlength="30" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" value="${esc(f)}"></label>
  <label class="field" id="f-${idp}last"><span class="label">Last name<span class="optl">Optional</span></span><input id="${idp}last" maxlength="30" autocomplete="family-name" autocapitalize="words" enterkeyhint="done" value="${esc(l)}"></label>
  <p class="err" id="${idp}err" role="alert"></p>`;
// Letters from any language, single spaces, hyphens, apostrophes, periods: "Mary Kate", "Anne-Marie", "José", "O'Neil". The server checks the word list.
const NAME_OK = /^\p{L}[\p{L}\p{M}.]*(?:[ '’-]\p{L}[\p{L}\p{M}.]*)*$/u;
const tidy = (s) => s.normalize("NFC").replace(/\s+/g, " ").trim();
function nameError(f, l) {
  if (!f) return ["first", "Add your first name so your team knows who’s up."];
  if (!NAME_OK.test(f)) return ["first", "Use letters, spaces, hyphens, or apostrophes."];
  if (l && !NAME_OK.test(l)) return ["last", "Use letters, spaces, hyphens, or apostrophes."];
  return null;
}
const plain = (e) => { const m = e?.message || String(e || ""); return /fetch|network|Failed|Load failed/i.test(m) ? "Can’t reach Clique. Check your connection." : /violates|duplicate|syntax|null value|function|relation|column/i.test(m) ? "Something went wrong. Try again." : friendly(m) || "Something went wrong. Try again."; };
const infoWord = () => (L.x === "2" ? "Event" : "Reminder"); // matches the editor's "Alarm | Reminder"
const friendly = (msg) => /different (alarm )?name/i.test(msg) ? "Let’s keep it friendly. Try a different name." : /different location/i.test(msg) ? "Let’s keep it friendly. Try a different location." : msg;

// ---------- screens ----------
const SPLIT = new Set(["welcome", "name"]);
const screens = {
  welcome: () => `
    <header class="tf lime grow sunrise">
      <div class="brand"><img src="logo.svg" alt="">CLIQUE</div>
      <div class="spacer"></div>
      <div id="liveled">${led(liveTime().t, 12, 3)}</div>
      <div style="height:10px"></div>
      <p class="display hero">Wake up<br>together.</p>
    </header>
    <div class="bd tight">
      <button class="btn lime" data-act="go" data-to="name">Get started</button>
      <p class="note">No password. This phone remembers you.</p>
    </div>`,

  name: () => `
    <header class="tf">
      <div class="topbar">${L.stack.length ? backBtn() : "<span></span>"}<span></span></div>
      <div style="height:20px"></div>
      <p class="display h1">What should your team call you?</p>
      <p class="sub">This is how you show up when the alarm rings.</p>
    </header>
    <div class="bd gap26">${nameFields(L.first, L.last)}<div class="spacer"></div>
      <button class="btn lime" data-act="saveName">Continue</button></div>`,

  // Home with no team yet: the live clock and two big actions
  start: () => `
    <div class="hrow"><span class="kicker">Hi, ${esc(L.first)}</span></div>
    <div class="spacer"></div>
    <div class="dial live" id="livedial">${bulbRing(300, 140)}<div class="face glass"><div class="center"><div id="liveled">${led(liveTime().t, 6, 2)}</div><span class="kicker" id="livedate">${liveTime().date}</span></div></div></div>
    <div class="spacer"></div>
    ${L.x === "2"
      ? `<button class="bigrow press lime" data-act="go" data-to="create">Create a team${I.arrow}</button><button class="bigrow press" data-act="go" data-to="join">Join a team${I.arrow}</button>`
      : `<button class="bigrow press lime" data-act="go" data-to="join">Join a team${I.arrow}</button><button class="bigrow press" data-act="go" data-to="create">Create a team${I.arrow}</button>`}`,

  join: () => `
    <div class="hrow">${L.stack.length ? backBtn() : "<span></span>"}<span></span></div>
    <div style="height:18px"></div>
    <p class="display huge">Team code</p>
    <p class="lead" style="margin-top:8px">Ask your team’s owner for the code, or tap their invite link.</p>
    <div style="height:28px"></div>
    ${cells(draft.code || "", "clean big")}
    <p class="err" id="err" role="alert" style="margin-top:12px"></p>
    <div id="preview"></div>`,

  create: () => `
    <div class="hrow">${L.stack.length ? backBtn() : "<span></span>"}<span></span></div>
    <div style="height:18px"></div>
    <p class="display huge">Name your team</p>
    <p class="lead" style="margin:8px 0 26px">You’ll be the owner. You can make others editors later.</p>
    <div class="stack gap18" style="display:flex;flex:1">
      <label class="field" id="f-tname"><span class="label">Team name<span class="req">*</span></span><input id="tname" class="bigin" maxlength="40" autocapitalize="words" enterkeyhint="done" placeholder="Westside Baseball" value="${esc(draft.tname || "")}"></label>
      <button class="formrow logorow press" data-act="pickLogo"><span class="label">Logo<span class="optl">Optional</span></span><span class="val" id="logoval">${draft.logo ? `<span class="badge logo"><img src="${draft.logo}" alt=""></span> Change` : "Add"} ${I.chevR}</span></button>
      <p class="err" id="err" role="alert"></p>
      <div class="spacer"></div>
      <button class="btn lime" data-act="createTeam">Create team</button>
    </div>`,

  code: () => {
    const t = teams.find((x) => x.id === L.team);
    return `
    <div class="hrow"><span></span></div>
    <div style="height:18px"></div>
    <p class="display huge">${esc(t?.name)}<br>is ready.</p>
    <div style="height:26px"></div>
    <div class="stack gap14" style="display:flex;flex:1">
      <p class="label">Team code</p>
      ${cells(t?.code || "", "gold cascade big", false)}
      <p class="small">Anyone with this code can join. Share the invite link and they join with one tap, no typing.</p>
      <div class="spacer"></div>
      <button class="btn gold" data-act="share">Share invite</button>
      <button class="btn ghost" data-act="toMain">Done</button>
    </div>`;
  },

  // The app: top bar, a tab, bottom nav
  main: () => {
    const t = teams.find((x) => x.id === L.team);
    return `
    <div class="topspace" aria-hidden="true"></div>
    <div class="tabpage" id="tabpage"></div>
    <nav class="nav2${canEdit() ? " canadd" : ""}" aria-label="Tabs">
      <div class="tabs glass">
        ${[["home", I.home, "Home"], ["schedule", I.cal, "Schedule"], ["settings", I.gear, "Settings"]].map(([k, ic, lab]) =>
          `<button class="tab2 press${L.tab === k ? " on" : ""}" data-act="tab" data-v="${k}" aria-label="${lab}" aria-current="${L.tab === k ? "page" : "false"}">${ic}</button>`).join("")}
      </div>
      <button class="plusbtn press" data-act="newAlarm" aria-label="New alarm" ${canEdit() ? "" : "tabindex=\"-1\" aria-hidden=\"true\""}>${I.plus}</button>
    </nav>
    <div class="scrim" id="scrim" data-act="closeOverlays"></div>
    <div class="topfill" id="topfill"><div class="tfbg noisy" aria-hidden="true" data-act="closeOverlays"></div>
      <button class="teambtn press" data-act="switcher" id="pill" aria-haspopup="menu" aria-expanded="false" aria-controls="switcher" aria-label="Team: ${esc(t?.name)}. Switch team">${badge(t)}<span class="name">${esc(t?.name)}</span>${I.chev}</button>
      <div class="switcher" id="switcher" role="menu" aria-label="Your teams" inert></div></div>`;
  },
};

// ---------- navigation ----------
function go(to, mode = "push", d = {}) {
  if (Date.now() - navAt < 450) return; // ignore a fast double tap
  if (mode === "push") L.stack.push(L.screen);
  if (to === "main" || to === "start") L.stack = [];
  L.screen = to; save(); navAt = Date.now();
  draft = d; render(mode);
}
function backNav() { if (Date.now() - navAt < 450) return; navAt = Date.now(); if (L.stack.length) { L.screen = L.stack.pop(); save(); draft = {}; render("pop"); } }
function render(mode = "none") {
  if (L.screen === "main" && !teams.find((x) => x.id === L.team)) { L.screen = L.registered ? "start" : "welcome"; L.stack = []; save(); }
  if (RM && mode !== "none") mode = "fade";
  const old = $(".screen:not(.leaving)");
  const el = document.createElement("section");
  el.className = "screen " + L.screen + (SPLIT.has(L.screen) ? " split" : "");
  el.innerHTML = screens[L.screen]();
  app.insertBefore(el, $(".layer") || null);
  const anim = { push: ["push-in", "push-out"], pop: ["pop-in", "pop-out"], fade: ["fade-in", "fade-out"], rise: ["rise-in", "fade-out"] }[mode];
  if (old) { if (anim) { old.classList.add("leaving", anim[1]); el.classList.add(anim[0]); setTimeout(() => old.remove(), 470); } else old.remove(); }
  el.addEventListener("click", onClick);
  mount(el);
}

// ---------- the main screen's tabs ----------
let homePos = 0; // which alarm page home shows
function renderTab(anim) {
  const el = $(".screen.main:not(.leaving)"); if (!el) return;
  const page = $("#tabpage", el);
  const html = L.tab === "schedule" ? (window.CQSchedule ? `<div class="schedwrap">${CQSchedule.html()}</div>` : `<p class="small c">Schedule is loading…</p>`)
    : L.tab === "settings" ? settingsHTML() : homeHTML();
  page.innerHTML = `<div class="tabin ${L.tab}${anim && !RM ? " tabfade" : ""}">${html}</div>`;
  $$(".tab2", el).forEach((b) => { const on = b.dataset.v === L.tab; b.classList.toggle("on", on); b.setAttribute("aria-current", on ? "page" : "false"); });
  if (L.tab === "schedule") window.CQSchedule?.mount($(".schedwrap", page));
  if (L.tab === "home") mountHome(page);
  lastHomeSig = "";
  updateLive();
}
function setTab(t) {
  if (t === L.tab) { if (t === "home") pager?.to(0); return; }
  L.tab = t; save(); haptic(); renderTab(true);
}

// ---------- home: one full page per upcoming alarm ----------
function homeAlarms() { // alarms that will ring or show, soonest first; a ringing one comes first
  const list = (st?.alarms || []).filter((a) => a.next || ringInfo(a).active);
  const key = (a) => (ringInfo(a).active ? 0 : Date.parse(a.next || 0));
  return list.sort((a, b) => key(a) - key(b));
}
const tag = (a) => a.rings ? `<span class="tag ring icon" role="img" aria-label="Rings">${I.bell}</span>` : `<span class="tag info">${I.bellOff}${infoWord()}</span>`;
function homeHTML() {
  const A = homeAlarms();
  if (!A.length) {
    return canEdit()
      ? `<div class="empty"><div class="dial live sm">${bulbRing(246, 117)}<div class="face"><div class="center"><div id="liveled">${led(liveTime().t, 5, 2)}</div><span class="kicker" id="livedate">${liveTime().date}</span></div></div></div>
          <button class="btn lime bigadd press" data-act="newAlarm">${I.plus}Add your first alarm</button></div>`
      : `<div class="empty"><div class="dial live sm">${bulbRing(246, 117)}<div class="face glass"><div class="center"><div id="liveled">${led(liveTime().t, 5, 2)}</div><span class="kicker" id="livedate">${liveTime().date}</span></div></div></div>
          <p class="lead c">No alarms yet.</p><p class="small c">When your team sets one, it shows up here.</p></div>`;
  }
  const add = canEdit(), N = A.length + (add ? 1 : 0); // r10: editors get an "Add Alarm" page after the last alarm
  homePos = Math.min(homePos, N - 1);
  return `<div class="vp" id="vp"><div class="htrack" id="track">${A.map((a, i) => `
    <section class="hpg" data-id="${a.id}" aria-label="${esc(a.title)}" ${i === homePos ? "" : 'aria-hidden="true"'}>
      <p class="meta2">${tag(a)}<span data-when="${a.id}"></span></p>
      <div class="titlerow"><h2 class="atitle">${esc(a.title)}</h2></div>
      <div class="dial${a.rings ? "" : " info"}${canEdit() ? " tapedit" : ""}" data-dial="${a.id}"${canEdit() ? ` data-act="editAlarm" data-v="${a.id}"` : ""}>${bulbRing(300, 140)}<div class="face glass"><div class="center">${led(hm(a.hour, a.minute), 5, 2)}<span class="kicker" data-cap="${a.id}"></span></div></div><div class="chips"></div>${canEdit() ? `<button class="dedit press" data-act="editAlarm" data-v="${a.id}" aria-label="Edit ${esc(a.title)}">${I.pencil}Tap to edit</button>` : ""}</div>
      <div class="pgfoot" data-foot="${a.id}"></div>
    </section>`).join("")}${add ? addPageHTML(A.length === homePos) : ""}</div></div>
    ${N > 1 ? `<div class="pdots" id="pdots" tabindex="0" role="slider" aria-label="Alarms" aria-valuemin="1" aria-valuemax="${N}" aria-valuenow="${homePos + 1}" aria-valuetext="${esc(A[homePos]?.title || "Add alarm")}">${"<i></i>".repeat(N)}<span class="bub glass"></span></div>` : ""}`;
}
// The Add Alarm page: glass face, a lime light sweeping the bulb ring, "Next in the chain", an "Add Alarm" pill.
function addPageHTML(on) {
  let k = 0; const ring = bulbRing(300, 140).replace(/class="bulb" style="/g, () => `class="bulb" style="--k:${k++};`);
  return `<section class="hpg addp" aria-label="Add alarm" ${on ? "" : 'aria-hidden="true"'}>
      <p class="meta2"><span>Next in the chain</span></p><div class="titlerow"><h2 class="atitle" aria-hidden="true">&nbsp;</h2></div>
      <div class="dial tapedit" data-act="newAlarm">${ring}<div class="face glass plus"><div class="center">${I.plusBig}</div></div>
        <button class="addpill press" data-act="newAlarm">${I.plusS}Add Alarm</button></div>
      <div class="pgfoot"></div>
    </section>`;
}
let pager = null, lastHomeSig = "";
const PEEK = 118; // px the next page's dial slides in, so a sliver shows at the edge
addEventListener("resize", () => pager?.redraw?.());
function mountHome(page) {
  if (pager?.raf) cancelAnimationFrame(pager.raf);
  pager = null;
  const vp = $("#vp", page); if (!vp) return;
  const A = homeAlarms(), N = A.length + (canEdit() ? 1 : 0);
  const W = () => vp.clientWidth;
  const renderP = (p) => {
    $("#track", page).style.transform = `translate3d(${-p * W()}px,0,0)`;
    $$(".hpg", page).forEach((pg, i) => {
      const d = i - p, a = Math.min(1, Math.abs(d)), c = Math.max(-1, Math.min(1, d));
      const dial = pg.querySelector(".dial");
      if (dial) { dial.style.transform = `translateX(${-c * PEEK}px) scale(${1 - 0.06 * a})`; dial.style.opacity = 1 - 0.3 * a; dial.style.willChange = Math.abs(d) < 1.5 ? "transform, opacity" : "auto"; }
      for (const n of pg.children) if (n !== dial) n.style.opacity = 1 - a;
    });
    $$("#pdots i", page).forEach((d, i) => { const t = Math.max(0, 1 - Math.abs(i - p)); d.style.width = `${6 + 14 * t}px`; d.style.background = `rgba(${255 - 42 * t},${255 - 7 * t},${255 - 95 * t},${0.25 + 0.75 * t})`; });
  };
  const s = { pos: homePos, v: 0, target: homePos, ratio: 1, raf: 0, last: 0, dragAt: 0 };
  const K = 230;
  const step = (t) => {
    const dt = Math.min(0.032, s.last ? (t - s.last) / 1000 : 0.016); s.last = t;
    s.v += (-K * (s.pos - s.target) - 2 * s.ratio * Math.sqrt(K) * s.v) * dt; s.pos += s.v * dt;
    if (Math.abs(s.v) < 0.003 && Math.abs(s.pos - s.target) < 0.001) { s.pos = s.target; s.v = 0; s.raf = 0; renderP(s.pos); return; }
    renderP(s.pos); s.raf = requestAnimationFrame(step);
  };
  s.grab = () => { cancelAnimationFrame(s.raf); s.raf = 0; s.v = 0; };
  s.set = (p) => { s.pos = p; renderP(p); };
  s.to = (t, v, bouncy) => {
    t = Math.max(0, Math.min(N - 1, t));
    if (t !== s.target) { haptic(); homePos = t; $$(".hpg", page).forEach((pg, i) => { pg.toggleAttribute("aria-hidden", i !== t); pg.inert = i !== t; }); const pd = $("#pdots", page); if (pd) { pd.setAttribute("aria-valuenow", t + 1); pd.setAttribute("aria-valuetext", A[t] ? `${A[t].title}, ${fmtTime(A[t].hour, A[t].minute)}` : "Add alarm"); } }
    s.target = t; if (v != null) s.v = v; s.ratio = bouncy ? 0.8 : 1;
    if (RM) { s.grab(); s.set(t); return; }
    if (!s.raf) { s.last = 0; s.raf = requestAnimationFrame(step); }
  };
  pager = s;
  const rb = (x) => (x * 0.55) / (x * 0.55 + 1);
  const rubber = (p) => (p < 0 ? -rb(-p) : p > N - 1 ? N - 1 + rb(p - N + 1) : p);
  // swipe: 1:1 with the finger, velocity from the last 100 ms, one page per flick
  let g = null;
  vp.addEventListener("pointerdown", (e) => { if (e.button || e.target.closest("button")) return; s.grab(); g = { x: e.clientX, y: e.clientY, p: s.pos, on: false, id: e.pointerId, h: [[e.clientX, e.timeStamp]] }; });
  vp.addEventListener("pointermove", (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.on) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx)) { g = null; s.to(Math.round(s.pos)); return; }
      g.on = true; g.x = e.clientX; vp.setPointerCapture(e.pointerId);
    }
    g.h.push([e.clientX, e.timeStamp]); if (g.h.length > 8) g.h.shift();
    s.set(rubber(g.p - (e.clientX - g.x) / W()));
  });
  const end = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const d = g; g = null;
    if (!d.on) { if (s.pos !== Math.round(s.pos)) s.to(Math.round(s.pos)); return; }
    s.dragAt = performance.now();
    const recent = d.h.filter(([, t]) => e.timeStamp - t < 100);
    const vx = recent.length && e.timeStamp > recent[0][1] ? (e.clientX - recent[0][0]) / ((e.timeStamp - recent[0][1]) / 1000) : 0;
    const v = -vx / W(), from = Math.round(d.p);
    s.to(Math.max(from - 1, Math.min(from + 1, Math.round(s.pos + v * 0.18))), v, Math.abs(vx) > 400);
  };
  vp.addEventListener("pointerup", end); vp.addEventListener("pointercancel", end);
  // dots: tap jumps; hold or drag to scrub with a label (like Instagram)
  const wrap = $("#pdots", page);
  if (wrap) {
    const bub = $(".bub", wrap); let h = null;
    const pick = (x) => {
      const ds = $$("i", wrap), r = wrap.getBoundingClientRect();
      let best = 0, bd = 1e9; ds.forEach((d, i) => { const b = d.getBoundingClientRect(), dd = Math.abs(b.left + b.width / 2 - x); if (dd < bd) { bd = dd; best = i; } });
      if (best !== s.target) s.to(best);
      bub.innerHTML = A[best] ? `${esc(A[best].title)}<small>${fmtTime(A[best].hour, A[best].minute)}</small>` : "Add alarm";
      bub.style.left = `${Math.max(0, Math.min(r.width, x - r.left))}px`;
    };
    const enter = () => { if (!h) return; h.scrub = true; wrap.classList.add("scrub"); pick(h.lx); };
    wrap.addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); s.to(s.target + d); } });
    wrap.addEventListener("pointerdown", (e) => { wrap.setPointerCapture(e.pointerId); h = { x: e.clientX, lx: e.clientX, scrub: false, t: setTimeout(enter, 200) }; });
    wrap.addEventListener("pointermove", (e) => { if (!h) return; h.lx = e.clientX; if (!h.scrub && Math.abs(e.clientX - h.x) > 8) { clearTimeout(h.t); enter(); } if (h.scrub) pick(e.clientX); });
    const up = (e) => { if (!h) return; clearTimeout(h.t); if (!h.scrub) pick(e.clientX); h = null; wrap.classList.remove("scrub"); };
    wrap.addEventListener("pointerup", up); wrap.addEventListener("pointercancel", up);
  }
  s.redraw = () => renderP(s.pos);
  $$(".hpg", page).forEach((pg, i) => (pg.inert = i !== homePos));
  renderP(homePos);
}

// Live parts of the visible tab (every poll)
function updateLive() {
  const el = $(".screen.main:not(.leaving)");
  // live clocks on start screens and the empty home
  $$("#liveled").forEach((n) => { const t = liveTime(); const h = led(t.t, n.closest(".tf") ? 12 : n.closest(".sm") ? 5 : 6, n.closest(".tf") ? 3 : 2); if (n.dataset.t !== t.t) { n.dataset.t = t.t; n.innerHTML = h; } });
  $$("#livedate").forEach((n) => (n.textContent = liveTime().date));
  $$(".dial.live").forEach((d) => { const s = new Date(now()).getSeconds(); $$(".bulb", d).forEach((b, i) => b.classList.toggle("on", i <= s)); });
  if (!el || !st) return;
  if (L.tab === "home") {
    // the alarm list changed (added, removed, reordered): rebuild the pager
    const sig = homeAlarms().map((a) => `${a.id}${a.title}${a.hour}${a.minute}${a.rings}`).join("|") + canEdit();
    if (lastHomeSig && sig !== lastHomeSig) { lastHomeSig = sig; renderTab(false); return; }
    lastHomeSig = sig;
    for (const a of homeAlarms()) {
      const ri = ringInfo(a), when = $(`[data-when="${a.id}"]`, el), cap = $(`[data-cap="${a.id}"]`, el), dial = $(`[data-dial="${a.id}"]`, el), foot = $(`[data-foot="${a.id}"]`, el);
      if (!dial) continue;
      const nx = a.next ? Date.parse(a.next) : 0;
      if (when) when.textContent = ri.active ? "Ringing now" : nx ? `${dayWord(nx)} · ${fmtTime(a.hour, a.minute)}` : "";
      if (cap) cap.textContent = ri.active ? `${ri.upN} OF ${ri.people.length} UP` : nx ? countdown(nx) : "";
      dial.classList.toggle("ringing", ri.active);
      const litN = ri.active ? Math.min(60, Math.floor((now() - ri.start) / 10e3) + 1) : 0;
      $$(".bulb", dial).forEach((b, i) => b.classList.toggle("on", i < litN));
      drawChips($(".chips", dial), ri, 140, 150);
      const f = ri.active ? `<button class="btn ghost press" data-act="openRing" data-v="${a.id}">${ri.iAmUp || !ringsForMe(a) ? "See who’s up" : "Stop alarm"}</button>${canEdit() ? `<button class="link press endbtn" data-act="endRing" data-v="${a.id}">End alarm for everyone</button>` : ""}`
        : canEdit() && a.rings ? `<button class="link press" data-act="ringNow" data-v="${a.id}">Test ring</button>` : `<p class="small c">${esc(daysText(a))}${a.location ? ` · ${esc(a.location)}` : ""}</p>`;
      if (foot && foot.dataset.sig !== f) { foot.dataset.sig = f; foot.innerHTML = f; }
    }
  }
  if (L.tab === "schedule") window.CQSchedule?.update($(".schedwrap", el));
}
// Initials sit on the bulb ring where each person woke, in wake order, never overlapping.
function drawChips(box, ri, r, c) {
  if (!box) return;
  const want = (ri.active ? ri.wakes : []).map((w) => ({ id: w.id, deg: Math.min(354, Math.max(0, ((Date.parse(w.at) - ri.start) / 600e3) * 360)) }));
  want.forEach((w, i) => { if (i && w.deg < want[i - 1].deg + 13) w.deg = want[i - 1].deg + 13; });
  [...box.children].forEach((n) => { if (!want.find((w) => w.id === n.dataset.id)) n.remove(); });
  want.forEach((w) => {
    let n = box.querySelector(`[data-id="${CSS.escape(w.id)}"]`);
    const m = (st.members || []).find((x) => x.id === w.id) || { first: "?" };
    if (!n) { n = document.createElement("div"); n.className = "chip"; n.dataset.id = w.id; n.innerHTML = `<span class="av up">${esc(initials(m))}</span>`; box.appendChild(n); }
    const rad = (w.deg * Math.PI) / 180;
    n.style.left = `${c - 14 + r * Math.sin(rad)}px`; n.style.top = `${c - 14 - r * Math.cos(rad)}px`;
    n.dataset.deg = w.deg;
  });
}

// ---------- ringing: a full-screen layer for one alarm ----------
let R = null; // the open ringing layer
const dismissed = new Set(JSON.parse(sessionStorage.getItem("ccDismissed") || "[]")); // ring keys this phone closed
const dismiss = (k) => { dismissed.add(k); try { sessionStorage.setItem("ccDismissed", JSON.stringify([...dismissed].slice(-30))); } catch {} };
const ringKey = (a, ri) => `${a.id}@${ri.start}`;
function checkRinging() {
  if (!st || L.screen !== "main" || R || $(".cqe") || $(".sc-ov")) return;
  for (const a of st.alarms || []) {
    const ri = ringInfo(a);
    if (!ri.active || dismissed.has(ringKey(a, ri))) continue;
    if (ringsForMe(a) && !ri.iAmUp) return openRinging(a.id);
    if (canEdit() && !ringsForMe(a) && ri.people.length && ri.upN === ri.people.length) return openRinging(a.id); // the coach's green check
  }
}
function openRinging(id) {
  if (R) return;
  const a0 = st.alarms.find((x) => x.id === id); if (!a0) return;
  const ri0 = ringInfo(a0);
  const startPhase = ri0.active && ringsForMe(a0) && !ri0.iAmUp ? "ring" : "after";
  const el = document.createElement("div");
  el.className = "layer ring" + (startPhase === "after" ? " afteron" : "");
  el.setAttribute("role", "dialog"); el.setAttribute("aria-label", `${a0.title} alarm`);
  el.innerHTML = `
    <div class="rscr">
      <div class="green"></div>
      <button class="x press" data-r="close" aria-label="Close">${I.x}</button>
      <h1 class="ratitle">${esc(a0.title)}</h1>
      <div class="dialw"><div class="rring"><canvas class="wv" width="390" height="390"></canvas>${bulbRing(270, 125, "b")}
        <div class="face glass"><div class="c">
          <div class="cl">${led(hm(a0.hour, a0.minute), 5, 2)}<span class="kicker ck">Ringing</span></div>
          <div class="cg">${I.check(30, "currentColor")}<b>Everyone’s up</b></div>
        </div></div><div class="chips"></div></div></div>
      <p class="upline tnum" aria-live="polite"></p>
      <div class="who"><button class="sum press" data-r="sum" aria-expanded="false"><span class="sumt"></span>${I.chev}</button><div class="rowsw"><div class="rowsin"></div></div></div>
      <div class="slp"><div class="slw"><div class="slider glass"><div class="fill"></div><span class="txt">Slide to stop</span><button class="thumb" aria-label="Stop alarm">${I.slideArrow}</button></div></div></div>
    </div>`;
  app.appendChild(el);
  R = { el, id, phase: startPhase, raf: 0, burstAt: -9, lastBeat: -1, amp: startPhase === "ring" ? 1 : 0, slAmp: 1, t0: performance.now(), frozen: new Array(120).fill(null), vals: new Float32Array(120), notes: [], greenDone: false, seen: new Set(), key: ringKey(a0, ri0) };
  el.animate([{ opacity: 0, transform: "scale(1.03)" }, { opacity: 1, transform: "none" }], { duration: RM ? 1 : 380, easing: "cubic-bezier(.23,1,.32,1)" });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-r]"); if (!b) return;
    if (b.dataset.r === "close") closeRinging();
    if (b.dataset.r === "sum") { const o = $(".who", el).classList.toggle("open"); b.setAttribute("aria-expanded", o); haptic(); }
  });
  mountRingDrag(el);
  if (startPhase === "ring") { mountRingSlider(el); setRingSound(a0); startSound(); setTimeout(() => $(".thumb", el)?.focus({ preventScroll: true }), 400); }
  else { $(".slp", el).classList.add("gone"); $(".who", el).classList.add("open"); }
  updateRinging(true);
  R.raf = requestAnimationFrame(ringFrame);
}
function updateRinging(fresh) {
  if (!R || !st) return;
  const a = st.alarms.find((x) => x.id === R.id);
  if (!a) return closeRinging();
  const ri = ringInfo(a), el = R.el;
  if (!ri.active && R.phase === "ring") { stopSound(); return closeRinging(); } // ended by the editor, or timed out
  const total = ri.people.length, n = ri.upN;
  const wakeAt = Object.fromEntries(ri.wakes.map((w) => [w.id, Date.parse(w.at)]));
  // chips (new ones freeze the waves at their spot)
  const box = $(".chips", el);
  const before = new Set([...box.children].map((c) => c.dataset.id));
  drawChips(box, ri, 125, 135);
  [...box.children].forEach((c) => { if (!before.has(c.dataset.id)) { freezeAt(+c.dataset.deg); if (!fresh) haptic(); if (!fresh && !RM) c.animate([{ transform: "scale(.4)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 500, easing: "cubic-bezier(.34,1.56,.64,1)" }); } });
  // count line and list
  const ul = $(".upline", el), prevN = +(ul.dataset.n || -1);
  ul.innerHTML = `<b>${n}</b> of ${total} up`; ul.dataset.n = n;
  if (!fresh && prevN !== n && !RM) ul.querySelector("b").animate([{ transform: "translateY(7px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, easing: "cubic-bezier(.23,1,.32,1)" });
  $(".ck", el).textContent = R.phase === "ring" ? "Ringing" : "You’re up";
  $(".sumt", el).textContent = `${n} of ${total} up`;
  const up = ri.people.filter((m) => wakeAt[m.id]).sort((x, y) => wakeAt[x.id] - wakeAt[y.id]), asleep = ri.people.filter((m) => !wakeAt[m.id]);
  const rows = up.map((m, i) => { const t = new Date(wakeAt[m.id]); const nw = !R.seen.has(m.id) && !fresh; R.seen.add(m.id);
    return `<div class="row${nw ? " new" : ""}"><span class="rank">${i + 1}</span>${avatar(m, "up")}<span class="nm">${esc(fullName(m))}${isMe(m) ? " <small>You</small>" : i === 0 ? "<small>First up</small>" : ""}</span><span class="tm two${i === 0 ? " first" : ""}">${t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit" })}<small>${afterRing(wakeAt[m.id] - ri.start)} after ring</small></span></div>`; })
    .concat(asleep.map((m) => `<div class="row asleep"><span class="rank"></span>${avatar(m)}<span class="nm">${esc(fullName(m))}${isMe(m) ? " <small>You</small>" : "<small>Still asleep</small>"}</span><span class="tm"></span></div>`));
  const rs = $(".rowsin", el), html = rows.join("");
  if (rs.dataset.h !== html) { rs.dataset.h = html; rs.innerHTML = html; }
  if (total && n >= total && R.phase !== "ring" && !R.greenDone) goGreen();
}
const afterRing = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `+${s}s` : `+${Math.floor(s / 60)}m ${s % 60}s`; };
function freezeAt(deg) { if (!R) return; const c = Math.round(deg / 3), t = rt(); for (let d = -5; d <= 5; d++) { const i = ((c + d) % 120 + 120) % 120; if (!R.frozen[i]) R.frozen[i] = { v: R.vals[i], at: t }; } }
const rt = () => (performance.now() - R.t0) / 1000;
// Slide to stop: drag 1:1, rubber band at both ends, flick projection, spring back.
function mountRingSlider(el) {
  const slider = $(".slider", el), thumb = $(".thumb", el), fill = $(".fill", el), txt = $(".txt", el);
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
    grabX = e.clientX - x; lastX = e.clientX; lastT = e.timeStamp; v = 0; unlockAudio(); R && (R.dragging = true);
    thumb.classList.add("held");
  });
  slider.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    let nx = e.clientX - grabX;
    if (nx < 0) nx /= 3; if (nx > max) nx = max + (nx - max) / 4;
    v = ((e.clientX - lastX) / Math.max(1, e.timeStamp - lastT)) * 1000; lastX = e.clientX; lastT = e.timeStamp;
    x = nx; draw();
    const a = x > max * 0.92; if (a !== armed) { armed = a; haptic(); }
  });
  const complete = () => {
    done = true; haptic(); slider.classList.add("done"); max = max || slider.clientWidth - 72;
    spring(max, () => { thumb.innerHTML = I.check(26); iAmUp(() => { done = false; slider.classList.remove("done"); thumb.innerHTML = I.slideArrow; spring(0); }); });
  };
  thumb.addEventListener("click", (e) => { if (e.detail === 0 && !done) { unlockAudio(); complete(); } }); // keyboard / VoiceOver; a finger tap still has to slide
  const release = () => {
    if (!dragging) return; dragging = false; R && (R.dragging = false);
    thumb.classList.remove("held");
    const projected = x + (v / 1000) * 0.998 / (1 - 0.998) * 0.25;
    if (x > max * 0.92 || (projected > max && x > max * 0.5)) complete();
    else spring(0);
  };
  slider.addEventListener("pointerup", release); slider.addEventListener("pointercancel", release);
}
async function iAmUp(onFail) {
  if (!R) return;
  stopSound();
  let r;
  try { r = await rpc("cc_im_up", { p_team: L.team, p_alarm: R.id }); }
  catch (e) { toast(e.message || "Couldn’t reach the team. Try again."); startSound(); onFail(); return; }
  const a = st.alarms.find((x) => x.id === R.id);
  if (a && myKey()) { // count yourself right away, even if the next refresh fails
    if (!a.ring || a.ring.id !== r.ring) a.ring = { id: r.ring, at: new Date(ringInfo(a).start || now()).toISOString(), wakes: [] };
    if (!a.ring.wakes.some((w) => w.id === myKey())) a.ring.wakes.push({ id: myKey(), at: new Date(now()).toISOString() });
  }
  R.phase = "after";
  // the check on the thumb flies into your chip on the ring
  const el = R.el, thumb = $(".thumb", el), r0 = thumb.getBoundingClientRect(), appR = app.getBoundingClientRect();
  updateRinging(false);
  const chip = $(`.chip[data-id="${CSS.escape(myKey() || "")}"]`, el);
  $(".slp", el).classList.add("gone");
  if (chip && !RM) {
    chip.style.visibility = "hidden";
    const f = document.createElement("div");
    f.className = "flyer"; f.style.cssText = `left:${r0.left - appR.left}px;top:${r0.top - appR.top}px;width:${r0.width}px;height:${r0.height}px`;
    f.innerHTML = `<span class="fcheck">${I.check(28)}</span><span class="fini">${esc(initials(me() || { first: L.first, last: L.last }))}</span>`;
    app.appendChild(f); thumb.style.visibility = "hidden";
    setTimeout(() => f.remove(), 2000);
    await f.animate([{ transform: "scale(1)" }, { transform: "scale(1.12)" }, { transform: "scale(.94)" }], { duration: 260, easing: "ease-in-out" }).finished;
    f.classList.add("morph"); await new Promise((res) => setTimeout(res, 160));
    const tr = chip.getBoundingClientRect(), dx = tr.left - r0.left, dy = tr.top - r0.top, sc = tr.width / r0.width;
    await f.animate([{ transform: "translate(0,0) scale(1)" }, { transform: `translate(${dx * 0.45 + 30}px,${dy * 0.55}px) scale(${(1 + sc) / 2})`, offset: 0.55 },
      { transform: `translate(${dx}px,${dy}px) scale(${sc})` }], { duration: 650, easing: "cubic-bezier(.32,.72,0,1)", fill: "forwards" }).finished;
    f.remove(); chip.style.visibility = ""; chip.classList.add("landed");
  }
  haptic();
  if (!R) return;
  R.el.classList.add("afteron");
  const rs = $(".rowsin", R.el); rs.classList.add("reveal"); $(".who", R.el).classList.add("open"); setTimeout(() => rs.classList.remove("reveal"), 700);
  loadState().then(() => updateRinging(false));
}
// Everyone's up: green fills the circle, a breath, then blooms to the edges. Then home, on its own.
function goGreen() {
  if (!R || R.greenDone) return;
  R.greenDone = true;
  const el = R.el, scr = $(".rscr", el), green = $(".green", el), ring = $(".rring", el);
  for (let i = 0; i < 120; i++) if (!R.frozen[i]) R.frozen[i] = { v: R.vals[i], at: rt() };
  haptic(); setTimeout(haptic, 120);
  const rr = ring.getBoundingClientRect(), cy = rr.top + rr.height / 2 - scr.getBoundingClientRect().top;
  const center = () => $(".c", el).classList.add("cdone");
  const flip = () => { el.classList.add("allup"); $(".who", el).classList.remove("open"); $(".sum", el).setAttribute("aria-expanded", "false"); };
  green.classList.add("go");
  if (RM) { green.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: "forwards" }); center(); flip(); }
  else {
    green.animate([
      { clipPath: `circle(0px at 50% ${cy}px)`, easing: "cubic-bezier(.3,.7,.3,1)" },
      { clipPath: `circle(99px at 50% ${cy}px)`, offset: 0.3 },
      { clipPath: `circle(99px at 50% ${cy}px)`, offset: 0.42, easing: "cubic-bezier(.6,0,.2,1)" },
      { clipPath: `circle(1100px at 50% ${cy}px)` }], { duration: 1300, fill: "forwards" });
    setTimeout(center, 380); setTimeout(flip, 760);
    setTimeout(() => $(".dialw", el)?.animate([{ transform: "scale(1)" }, { transform: "scale(1.04)" }, { transform: "scale(1)" }], { duration: 500, easing: "ease-out" }), 520);
  }
  setTimeout(() => { if (R && R.greenDone && !R.held) closeRinging(true); }, 4200);
}
// Close: X, swipe down, or on its own after everyone's up. Going home after a finished alarm:
// that alarm grays and blurs, shrinks a little, then the pager swipes to the next alarm.
function closeRinging(finished) {
  if (!R) return;
  const r = R; R = null;
  cancelAnimationFrame(r.raf); stopSound();
  dismiss(r.key);
  const done = () => r.el.remove();
  if (RM) { r.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 }).finished.then(done); }
  else r.el.animate([{ transform: getComputedStyle(r.el).transform === "none" ? "none" : getComputedStyle(r.el).transform }, { transform: `translateY(${app.clientHeight + 40}px)` }], { duration: 420, easing: "cubic-bezier(.32,.72,0,1)", fill: "forwards" }).finished.then(done);
  if (L.tab !== "home") { L.tab = "home"; save(); renderTab(false); }
  if (finished && !RM) {
    const pg = $(`.hpg[data-id="${CSS.escape(r.id)}"]`);
    if (pg) {
      setTimeout(() => {
        pg.animate([{ filter: "none", opacity: 1, transform: "none" }, { filter: "grayscale(1) blur(2px)", opacity: 0.5, transform: "none", offset: 0.45 }, { filter: "grayscale(1) blur(3px)", opacity: 0.35, transform: "scale(.94)" }], { duration: 700, easing: "cubic-bezier(.23,1,.32,1)", fill: "forwards" });
        const A = homeAlarms(), i = A.findIndex((x) => x.id === r.id), nextId = A[i + 1]?.id;
        setTimeout(() => {
          if (nextId) pager?.to(i + 1);
          setTimeout(() => loadState().then(() => { homePos = Math.max(0, homeAlarms().findIndex((x) => x.id === nextId)); renderTab(false); }), 560);
        }, 720);
      }, 350);
      return;
    }
  }
  loadState().then(() => updateLive());
}
// Swipe the ringing screen down to go home (only once you're up)
function mountRingDrag(el) {
  let g = null;
  el.addEventListener("pointerdown", (e) => {
    if (!R || R.phase === "ring" || e.target.closest("button, .slider")) return;
    g = { y: e.clientY, dy: 0, ly: e.clientY, lt: e.timeStamp, v: 0, id: e.pointerId }; el.setPointerCapture(e.pointerId); R.held = true;
  });
  el.addEventListener("pointermove", (e) => {
    if (!g || g.id !== e.pointerId) return;
    let dy = e.clientY - g.y; if (dy < 0) dy /= 4;
    g.v = ((e.clientY - g.ly) / Math.max(1, e.timeStamp - g.lt)) * 1000; g.ly = e.clientY; g.lt = e.timeStamp; g.dy = dy;
    el.style.transform = `translateY(${dy}px)`;
  });
  const up = () => {
    if (!g) return; const d = g; g = null; if (R) R.held = false;
    if (d.dy + d.v * 0.2 > 180 && d.v > -200) return closeRinging(R?.greenDone);
    el.animate([{ transform: `translateY(${d.dy}px)` }, { transform: "none" }], { duration: RM ? 1 : 420, easing: "cubic-bezier(.32,.72,0,1)" }); el.style.transform = "";
  };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
}
// Every frame while ringing: bulbs, the radial sound bars, the bell rattle (small shudder + a big swing every 3 s)
function ringFrame() {
  if (!R) return;
  R.raf = requestAnimationFrame(ringFrame);
  const el = R.el, t = rt(), a = st?.alarms.find((x) => x.id === R.id); if (!a) return;
  const ri = ringInfo(a);
  if (!R.greenDone) { const lit = ri.active ? Math.min(60, Math.floor((now() - ri.start) / 10e3) + 1) : 60; $$(".rring > i.b", el).forEach((b, i) => b.classList.toggle("on", i < lit)); }
  const beat = Math.floor(t);
  if (beat !== R.lastBeat) {
    R.lastBeat = beat;
    if (!R.greenDone) {
      const big = R.phase === "ring" && beat % 3 === 1;
      (big ? [0, 0.14, 0.28, 0.42, 0.6, 0.74] : [0, 0.18, 0.36, 0.54]).forEach((o) => R.notes.push([t + o, 1]));
      while (R.notes.length > 20) R.notes.shift();
      if (big) { R.burstAt = t; haptic(); navigator.vibrate?.([50, 40, 50]); }
    }
  }
  R.amp += ((R.phase === "ring" ? (R.dragging ? 0.2 : 1) : 0) - R.amp) * 0.12;
  R.slAmp += ((R.phase === "ring" && !R.dragging ? 1 : 0) - R.slAmp) * 0.2;
  rattle(t, t - R.burstAt);
  if (!R.greenDone || t < 1e9) { sampleWaves(t); drawWaves(t); }
}
function rattle(t, b) {
  const dialw = $(".dialw", R.el), slw = $(".slw", R.el), s = Math.sin, TAU = Math.PI * 2;
  if (R.amp < 0.004 && R.slAmp < 0.004) { dialw.style.transform = slw.style.transform = ""; return; }
  if (RM) { const p = b < 0.9 ? s((b / 0.9) * Math.PI) : 0; dialw.style.transform = `scale(${1 + 0.02 * p * R.amp})`; return; }
  const e = b < 1 ? Math.exp(-b * 4.5) : 0;
  dialw.style.transform = `translateX(${R.amp * (0.6 * s(t * TAU * 23) + 2 * e * s(b * TAU * 11 + 1))}px) rotate(${R.amp * (0.5 * s(t * TAU * 17) + 6 * e * s(b * TAU * 11))}deg)`;
  slw.style.transform = `translateX(${R.slAmp * (0.5 * s(t * TAU * 21) + 5 * e * s(b * TAU * 11 + 0.5))}px)`;
}
function sampleWaves(t) {
  let env = 0; for (const n of R.notes) if (t >= n[0]) env += n[1] * Math.exp(-(t - n[0]) * 5);
  env = Math.min(1.1, env) * (R.phase === "ring" ? 1 : 0.45);
  for (let i = 0; i < 120; i++) {
    const deg = i * 3, u = deg <= 180 ? deg / 180 : (360 - deg) / 180;
    const v = RM ? 0.3 : env * (0.35 + 0.65 * (1 - u)) * (0.6 + 0.4 * Math.sin(u * 17 + t * 5)) * (0.75 + 0.25 * Math.sin((deg * Math.PI * 2) / 120 - t * 2));
    R.vals[i] += (v - R.vals[i]) * (RM ? 1 : 0.35);
  }
}
function drawWaves(t) {
  const cv = $(".wv", R.el); if (!cv) return;
  const ctx = cv.getContext("2d"), dpr = Math.min(2, devicePixelRatio || 1);
  if (cv.width !== 390 * dpr) { cv.width = cv.height = 390 * dpr; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, 390, 390); ctx.lineCap = "round"; ctx.lineWidth = 2;
  const green = R.el.classList.contains("allup");
  for (let i = 0; i < 120; i++) {
    const f = R.frozen[i]; let v = R.vals[i], al = 1;
    if (f) { const p = RM ? 1 : Math.min(1, (t - f.at) / 0.35); v = R.vals[i] + (f.v - R.vals[i]) * p; al = 1 - 0.6 * p; }
    const deg = (i * 3 * Math.PI) / 180, r1 = 145, r2 = 149 + v * 36;
    ctx.strokeStyle = green ? `rgba(29,42,12,${(0.15 + 0.4 * Math.min(1, v)) * al})` : `rgba(255,255,255,${(0.2 + 0.6 * Math.min(1, v)) * al})`;
    ctx.beginPath(); ctx.moveTo(195 + r1 * Math.sin(deg), 195 - r1 * Math.cos(deg)); ctx.lineTo(195 + r2 * Math.sin(deg), 195 - r2 * Math.cos(deg)); ctx.stroke();
  }
}

// ---------- team switcher ----------
function openSwitcher() {
  const el = $(".screen.main:not(.leaving)"); if (!el) return;
  const sw = $("#switcher", el);
  sw.innerHTML = `
    ${teams.map((t, i) => `<button class="item press${t.id === L.team ? " cur" : ""}" role="menuitem" data-act="pickTeam" data-v="${t.id}" style="--i:${i}">
      ${badge(t)}<span style="flex:1;min-width:0"><b>${esc(t.name)}</b><small>${ROLE[t.role] || ""} · ${t.alarms} ${t.alarms === 1 ? "alarm" : "alarms"} · ${t.members} ${t.members === 1 ? "person" : "people"}</small></span>
      ${t.id === L.team ? I.check(18, "#d5f8a0") : ""}</button>`).join("")}
    <div class="swacts" style="--i:${teams.length}">
      <button class="swact press" role="menuitem" data-act="go" data-to="join">${I.joinCode}<b>Join a team</b></button>
      <button class="swact press" role="menuitem" data-act="go" data-to="create">${I.newTeam}<b>Create a team</b></button>
    </div>`;
  const fill = $("#topfill", el);
  sw.inert = false;
  fill.style.setProperty("--openh", `${Math.min(app.clientHeight - 40, sw.offsetTop + sw.scrollHeight + 14)}px`);
  setTimeout(() => $(".item.cur", sw)?.focus({ preventScroll: true }), 80);
  el.style.setProperty("--push", `${Math.max(0, parseFloat(fill.style.getPropertyValue("--openh")) - 70)}px`);
  requestAnimationFrame(() => { el.classList.add("push"); fill.classList.add("open"); sw.classList.add("show"); $("#scrim", el).classList.add("show"); const p = $("#pill", el); p.classList.add("open"); p.setAttribute("aria-expanded", "true"); });
  haptic();
}
function closeOverlays() {
  const el = $(".screen.main:not(.leaving)"); if (!el) return;
  ["#switcher", "#scrim"].forEach((s) => $(s, el)?.classList.remove("show"));
  $("#topfill", el)?.classList.remove("open"); el.classList.remove("push");
  const sw = $("#switcher", el); if (sw) sw.inert = true;
  const p = $("#pill", el); p?.classList.remove("open"); p?.setAttribute("aria-expanded", "false");
}

// ---------- settings tab (pages push inside the tab, like iOS Settings) ----------
let setPage = "main", setArg = null;
function settingsHTML() {
  const t = teams.find((x) => x.id === L.team), r = role();
  const notif = "Notification" in window ? Notification.permission : "unsupported";
  const people = st?.members || [];
  const P = {
    main: () => `
      <p class="display stitle2">Settings</p>
      <p class="grouplabel">You</p>
      <div class="group"><button class="gi press" data-act="setPage" data-v="name"><span>Name</span><span>${esc(fullName(L))} ${I.chevR}</span></button>
        <button class="gi press" data-act="notify"><span>Notifications</span><span>${notif === "granted" ? "On" : notif === "denied" ? "Off in Settings" : notif === "unsupported" ? "In the app" : `Turn on ${I.chevR}`}</span></button></div>
      <p class="grouplabel">${esc(t?.name)}</p>
      <div class="group">
        <button class="gi press" data-act="setPage" data-v="members"><span>Members</span><span>${people.length} ${I.chevR}</span></button>
        <div class="gi"><span>You are</span><span>${ROLE[r]}</span></div>
        <button class="gi press" data-act="share"><span>Invite link</span><span class="codeval">${esc(t?.code)} ${I.chevR}</span></button>
        ${r === "owner" ? `<button class="gi press" data-act="setPage" data-v="logo"><span>Team logo</span><span>${badge(t, "mini")} ${I.chevR}</span></button>` : ""}
      </div>
      <div class="group"><button class="gi danger press" data-act="leave"><span>Leave team</span><span></span></button>
        ${r === "owner" ? `<button class="gi danger press" data-act="deleteTeam"><span>Delete team</span><span></span></button>` : ""}</div>
      <p class="small" style="margin:10px 4px 0">${r === "owner" ? (people.length > 1 ? "You made this team. To leave, you first hand it to someone." : "You made this team. Leaving deletes it.") : "Only the owner can delete the team."}</p>
      <p class="grouplabel">Clique</p>
      <div class="group"><button class="gi press" data-act="setPage" data-v="privacy"><span>Privacy policy</span><span>${I.chevR}</span></button>
        <div class="gi" title="${L.variant}${L.x}"><span>Version</span><span>2.0</span></div>
        <button class="gi danger press" data-act="signout"><span>Sign out</span><span></span></button></div>
      <div style="height:20px"></div>`,
    name: () => `
      <div class="hrow">${`<button class="back press" data-act="setPage" data-v="main">${I.back}Settings</button>`}<span></span></div>
      <p class="display stitle2">Name</p>
      <div class="stack" style="gap:22px;margin-top:18px;display:flex">${nameFields(L.first, L.last, "s")}</div>
      <p class="small" style="margin-top:14px">Use the same name on every phone so your team sees you once.</p>
      <button class="btn lime" style="margin-top:26px" data-act="saveSheetName">Save</button>`,
    members: () => `
      <div class="hrow"><button class="back press" data-act="setPage" data-v="main">${I.back}Settings</button><span></span></div>
      <p class="display stitle2">Members</p>
      <p class="small" style="margin:6px 2px 14px">${r === "owner" ? "Tap someone to make them an editor. Editors can set and change alarms." : "The owner and editors set the alarms."}</p>
      <div class="group">${["owner", "editor", "member"].flatMap((k) => people.filter((m) => m.role === k)).map((m) => `
        <button class="gi mrow press" data-act="${r === "owner" && !isMe(m) ? "memberMenu" : "noop"}" data-v="${esc(m.id)}">
          <span class="mi">${avatar(m, "up")}<span><b>${esc(fullName(m))}</b>${isMe(m) ? " <small>You</small>" : ""}</span></span><span>${ROLE[m.role]}${r === "owner" && !isMe(m) ? " " + I.chevR : ""}</span></button>`).join("")}</div>
      <button class="btn ghost" style="margin-top:18px" data-act="share">Invite people</button>`,
    newowner: () => `
      <div class="hrow"><button class="back press" data-act="setPage" data-v="main">${I.back}Settings</button><span></span></div>
      <p class="display stitle2">Pick a new owner</p>
      <p class="lead" style="margin-top:8px">You made ${esc(t?.name)}, so someone has to own it before you go. They’ll set alarms and pick editors.</p>
      <div style="margin-top:10px">${people.filter((m) => !isMe(m)).map((m) => `<button class="opt${setArg === m.id ? " sel" : ""}" data-act="pickOwner" data-v="${esc(m.id)}">${avatar(m, "up")}<span><b>${esc(fullName(m))}</b><small>${ROLE[m.role]}</small></span><i class="radio"></i></button>`).join("")}</div>
      <div style="height:22px"></div>
      <button class="btn lime" data-act="handoff" ${setArg ? "" : "disabled"}>Make owner and leave</button>`,
    logo: () => `
      <div class="hrow"><button class="back press" data-act="setPage" data-v="main">${I.back}Settings</button><span></span></div>
      <p class="display stitle2">Team logo</p>
      <div class="logoprev">${badge(t, "huge")}</div>
      <p class="small" style="text-align:center;margin-top:12px">Shows next to ${esc(t?.name)} on everyone’s phone.</p>
      <button class="btn lime" style="margin-top:26px" data-act="pickLogo">${t?.logo ? "Choose a new photo" : "Choose a photo"}</button>
      ${t?.logo ? `<button class="btn ghost" style="margin-top:12px" data-act="removeLogo">Remove logo</button>` : ""}`,
    privacy: () => `
      <div class="hrow"><button class="back press" data-act="setPage" data-v="main">${I.back}Settings</button><span></span></div>
      <p class="display stitle2">Privacy</p><div class="prose">
      <p>Clique is a student prototype for a class project. It keeps as little as it can.</p>
      <h3>What we store</h3><p>The name you type, the teams you join, your team’s alarms and sounds, and when you stopped each alarm. If you turn on notifications in the app, a token so we can send them.</p>
      <h3>Who sees it</h3><p>Only people on the same team see your name and when you woke up. No ads, no trackers, nothing sold.</p>
      <h3>Deleting it</h3><p>Leave a team to remove yourself. The owner can delete a team, which removes everything about it.</p></div>`,
  };
  return `<div class="setp">${(P[setPage] || P.main)()}</div>`;
}
function settingsNav(page, arg = null, dir = 1) {
  setPage = page; setArg = arg;
  const tp = $(".screen.main:not(.leaving) #tabpage"); if (!tp) return;
  const old = $(".tabin", tp);
  const n = document.createElement("div"); n.className = "tabin settings"; n.innerHTML = settingsHTML();
  tp.appendChild(n); tp.scrollTop = 0;
  if (old) {
    const d = RM ? 1 : 420, e = "cubic-bezier(.32,.72,0,1)";
    n.animate([{ transform: `translateX(${dir * 100}%)` }, { transform: "none" }], { duration: d, easing: e });
    old.style.position = "absolute"; old.style.inset = "0";
    old.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${-dir * 30}%)`, opacity: 0 }], { duration: d, easing: e, fill: "forwards" }).finished.then(() => old.remove());
  }
  haptic();
}

// ---------- action sheets ----------
// iOS style: message card + actions, Cancel below. Resolves with the picked action key, or null.
function actionSheet({ title, message, actions }) {
  return new Promise((resolve) => {
    const ov = document.createElement("div"); ov.className = "asheetwrap";
    ov.innerHTML = `<div class="ascrim"></div><div class="asheet2" role="alertdialog" aria-label="${esc(title || "")}">
      <div class="acard">${title || message ? `<div class="amsg">${title ? `<b>${esc(title)}</b>` : ""}${message ? esc(message) : ""}</div>` : ""}
        ${actions.map((a) => `<button class="${a.destructive ? "destr" : ""}" data-k="${esc(a.key)}">${esc(a.label)}</button>`).join("")}</div>
      <div class="acard cancelc"><button data-k="">Cancel</button></div></div>`;
    app.appendChild(ov);
    requestAnimationFrame(() => ov.classList.add("show"));
    haptic();
    const done = (k) => { ov.classList.remove("show"); setTimeout(() => ov.remove(), 300); resolve(k || null); };
    ov.addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) done(b.dataset.k); else if (e.target.classList.contains("ascrim")) done(null); });
    setTimeout(() => $("button", ov)?.focus(), 50);
  });
}
const confirmSheet = async ({ title, message, action, destructive = true }) => (await actionSheet({ title, message, actions: [{ key: "ok", label: action, destructive }] })) === "ok";

// Undo toast: the action waits a few seconds so Undo can cancel it.
let undoT = null;
addEventListener("pagehide", () => { if (undoT) { clearTimeout(undoT.timer); const u = undoT; undoT = null; u.run(); } });
function undoToast(msg, run, onUndo, ms = 5000) {
  let t = $(".undotoast", document);
  if (!t) { t = document.createElement("div"); t.className = "undotoast glass"; t.setAttribute("role", "status"); app.appendChild(t); }
  if (undoT) { clearTimeout(undoT.timer); undoT.run(); }
  t.innerHTML = `<span>${esc(msg)}</span><button class="press">Undo</button>`;
  requestAnimationFrame(() => t.classList.add("show"));
  const me = { run: () => { t.classList.remove("show"); run(); } };
  me.timer = setTimeout(() => { undoT = null; me.run(); }, ms);
  undoT = me;
  $("button", t).onclick = () => { clearTimeout(me.timer); undoT = null; t.classList.remove("show"); haptic(); onUndo?.(); };
}

// ---------- interactions ----------
async function joinWith(code, el) {
  try { const t = await rpc("cc_join_team", { p_code: code }); L.team = t.id; L.tab = "home"; save(); await loadTeams(); await loadState(); haptic(); navAt = 0; go("main", "fade"); }
  catch (err) { if (el) { $("#err", el).textContent = err.message; shake($("#cells", el)); } else toast(err.message); }
}
function onClick(e) {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v, el = b.closest(".screen");
  if (pager && performance.now() - pager.dragAt < 250 && b.closest("#vp")) return; // the end of a swipe is not a tap
  ({
    back: backNav,
    noop: () => {},
    go: () => { closeOverlays(); go(b.dataset.to); },
    toMain: () => { L.tab = "home"; go("main", "fade"); },
    tab: () => { if (v === "settings") setPage = "main"; setTab(v); },
    saveName: async () => {
      const f = tidy($("#first", el).value), l = tidy($("#last", el).value);
      const bad = nameError(f, l);
      $$(".field", el).forEach((x) => x.classList.remove("bad"));
      if (bad) { $(`#f-${bad[0]}`, el).classList.add("bad"); $("#err", el).textContent = bad[1]; return shake($(`#${bad[0]}`, el)); }
      try { await rpc("cc_register", { p_first: f, p_last: l }); }
      catch (err) { $("#err", el).textContent = friendly(err.message); $("#f-first", el).classList.add("bad"); return shake($("#first", el)); }
      L.first = f; L.last = l; L.registered = true; save();
      await loadTeams();
      if (L.pendingJoin) { const c = L.pendingJoin; delete L.pendingJoin; save(); navAt = 0; return go("join", "push", { code: c }); }
      navAt = 0; go(teams.length ? "main" : "start", "push");
    },
    createTeam: async () => {
      const n = tidy($("#tname", el).value);
      if (!n) { $("#err", el).textContent = "Give your team a name."; $("#f-tname", el).classList.add("bad"); return shake($("#tname", el)); }
      b.disabled = true;
      try {
        const t = await rpc("cc_create_team", { p_name: n }); L.team = t.id; save();
        if (draft.logo) await rpc("cc_set_logo", { p_team: t.id, p_logo: draft.logo }).catch(() => toast("Logo didn’t upload. Add it in Settings."));
        await loadTeams(); await loadState();
      } catch (err) { b.disabled = false; $("#err", el).textContent = friendly(err.message).replace("name.", "team name."); $("#f-tname", el).classList.add("bad"); return shake($("#tname", el)); }
      navAt = 0; go("code", "rise");
    },
    joinTeam: () => joinWith(draft.code, el),
    share,
    switcher: () => ($("#switcher", el).classList.contains("show") ? closeOverlays() : openSwitcher()),
    closeOverlays,
    pickTeam: async () => {
      closeOverlays();
      if (v === L.team) return;
      L.team = v; save(); st = null; homePos = 0; setPage = "main";
      await loadState(); render("fade");
    },
    newAlarm: () => { if (!canEdit()) return; haptic(); window.CQEditor?.open({ alarm: null, date: null }); },
    editAlarm: () => { const al = st?.alarms.find((x) => x.id === v); if (al) (window.CQEditor?.quick || window.CQEditor?.open)?.({ alarm: al, date: al.next && (al.days || []).length ? ymd(new Date(al.next)) : null }); },
    openRing: () => openRinging(v),
    endRing: async () => {
      if (!(await confirmSheet({ title: "End this alarm for everyone?", message: "Phones stop ringing. People still asleep stay asleep.", action: "End alarm" }))) return;
      try { await rpc("cc_end_ring", { p_team: L.team, p_alarm: v }); toast("Alarm ended"); await loadState(); updateLive(); }
      catch (err) { toast(plain(err)); }
    },
    ringNow: async () => {
      unlockAudio();
      if (!(await confirmSheet({ title: "Ring the whole team now?", message: "Every phone on the team rings like a real alarm.", action: "Ring now", destructive: false }))) return;
      try { await rpc("cc_ring_now", { p_team: L.team, p_alarm: v }); toast("Ringing the team"); await loadState(); updateLive(); checkRinging(); }
      catch (err) { toast(err.message === "already ringing" ? "Already ringing" : plain(err)); }
    },
    setPage: () => { const back = v === "main"; settingsNav(v, null, back ? -1 : 1); },
    memberMenu: async () => {
      const m = st?.members.find((x) => x.id === v); if (!m) return;
      const k = await actionSheet({ title: fullName(m), message: m.role === "editor" ? "Editors can set and change alarms." : "Make them an editor so they can set and change alarms.",
        actions: [m.role === "editor" ? { key: "member", label: "Remove editor" } : { key: "editor", label: "Make editor" }, { key: "owner", label: "Make owner" }, { key: "remove", label: "Remove from team", destructive: true }] });
      if (!k) return;
      if (k === "remove") {
        if (!(await confirmSheet({ title: `Remove ${m.first}?`, message: "They can rejoin with the code.", action: "Remove" }))) return;
        try { await rpc("cc_remove_member", { p_team: L.team, p_person: m.id }); await loadTeams(); await loadState(); settingsNav("members", null, 0); toast(`Removed ${m.first}`); } catch (err) { toast(plain(err)); }
        return;
      }
      if (k === "owner" && !(await confirmSheet({ title: `Make ${m.first} the owner?`, message: "You’ll become an editor. Only the owner can delete the team or pick editors.", action: "Make owner", destructive: false }))) return;
      try { await rpc("cc_set_role", { p_team: L.team, p_person: m.id, p_role: k }); await loadTeams(); await loadState(); settingsNav("members", null, 0); render("none"); toast(k === "owner" ? `${m.first} owns the team now` : k === "editor" ? `${m.first} is an editor` : `${m.first} is a member`); }
      catch (err) { toast(plain(err)); }
    },
    pickOwner: () => { setArg = v; $$(".opt", el).forEach((o) => o.classList.toggle("sel", o.dataset.v === v)); $("[data-act=handoff]", el).disabled = false; haptic(); },
    handoff: async () => {
      const m = st?.members.find((x) => x.id === setArg), t = teams.find((x) => x.id === L.team); if (!m) return;
      if (!(await confirmSheet({ title: `Leave ${t.name}?`, message: `${fullName(m)} becomes the owner. You can rejoin with the code.`, action: "Leave team" }))) return;
      doLeave(t, () => rpc("cc_set_role", { p_team: t.id, p_person: m.id, p_role: "owner" }));
    },
    pickLogo: () => pickLogo(async (dataUrl) => {
      if (L.screen === "create") { draft.logo = dataUrl; draft.tname = $("#tname", el)?.value; render(); return; }
      try { await rpc("cc_set_logo", { p_team: L.team, p_logo: dataUrl }); } catch (err) { return toast(plain(err)); }
      await loadTeams(); await loadState(); render("none"); toast("Logo updated");
    }),
    removeLogo: async () => {
      try { await rpc("cc_set_logo", { p_team: L.team, p_logo: "" }); } catch (err) { return toast(plain(err)); }
      await loadTeams(); render("none"); toast("Logo removed");
    },
    saveSheetName: async () => {
      const f = tidy($("#sfirst", el).value), l = tidy($("#slast", el).value);
      const bad = nameError(f, l);
      if (bad) { $("#serr", el).textContent = bad[1]; return shake($(`#s${bad[0]}`, el)); }
      try { await rpc("cc_register", { p_first: f, p_last: l }); } catch (err) { $("#serr", el).textContent = friendly(err.message); return shake($("#sfirst", el)); }
      L.first = f; L.last = l; save(); await loadState();
      settingsNav("main", null, -1); setTimeout(() => toast("Name saved"), 250);
    },
    deleteTeam: async () => {
      const t = teams.find((x) => x.id === L.team);
      if (!(await confirmSheet({ title: `Delete ${t.name}?`, message: "This deletes the team, its alarms and history for everyone.", action: "Delete team" }))) return;
      const id = t.id;
      hideTeam(id);
      undoToast(`Deleted ${t.name}`, async () => { try { await rpc("cc_delete_team", { p_team: id }); } catch (err) { toast(plain(err)); } await afterTeamGone(); }, restoreTeam);
    },
    leave: async () => {
      const t = teams.find((x) => x.id === L.team);
      if (role() === "owner" && (st?.members || []).length > 1) { setArg = null; return settingsNav("newowner"); }
      if (!(await confirmSheet({ title: `Leave ${t.name}?`, message: "You can rejoin with the code.", action: "Leave team" }))) return;
      doLeave(t);
    },
    notify: async () => { if ("Notification" in window && Notification.permission === "default") { await Notification.requestPermission(); renderTab(false); } else toast("Get alerts in the Clique app"); },
    signout: async () => { if (await confirmSheet({ title: "Sign out on this phone?", message: "This phone forgets you. To get back in, rejoin each team with its code.", action: "Sign out" })) { localStorage.removeItem("cc2"); location.reload(); } },
  }[a] || (() => {}))();
}
// Leaving and deleting wait 5 s behind an Undo toast. The team hides right away.
let hiddenTeam = null;
function hideTeam(id) { hiddenTeam = { id, teams: teams.slice() }; teams = teams.filter((x) => x.id !== id); L.team = teams[0]?.id || null; st = null; setPage = "main"; L.tab = "home"; save(); loadState().then(() => render("fade")); }
function restoreTeam() { if (!hiddenTeam) return; L.team = hiddenTeam.id; teams = hiddenTeam.teams; hiddenTeam = null; save(); if (L.screen !== "main") { L.screen = "main"; } loadState().then(() => render("fade")); }
async function afterTeamGone() { hiddenTeam = null; await loadTeams(); await loadState(); if (L.screen === "main" && !teams.length) render("fade"); }
function doLeave(t, first) {
  const id = t.id;
  hideTeam(id);
  undoToast(`Left ${t.name}`, async () => { try { if (first) await first(); await rpc("cc_leave_team", { p_team: id }); } catch (err) { toast(plain(err)); } await afterTeamGone(); }, restoreTeam);
}

function mount(el) {
  if (L.screen === "name") {
    $("#first", el).addEventListener("keydown", (e) => e.key === "Enter" && $("#last", el).focus());
    $("#last", el).addEventListener("keydown", (e) => e.key === "Enter" && el.querySelector("[data-act=saveName]").click());
    setTimeout(() => !$("#first", el).value && $("#first", el).focus(), 450);
  }
  if (L.screen === "join") {
    const inp = $("#codein", el), box = $("#cells", el);
    const onInput = async () => {
      draft.code = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6); inp.value = draft.code;
      $$(".cell", box).forEach((c, i) => {
        const ch = draft.code[i] || "";
        if (ch && c.textContent !== ch) { c.classList.remove("popin"); void c.offsetWidth; c.classList.add("popin"); }
        c.textContent = ch; c.classList.toggle("cur", i === draft.code.length);
      });
      $("#err", el).textContent = ""; $("#preview", el).innerHTML = "";
      if (draft.code.length < 6) return;
      inp.blur();
      const asked = draft.code;
      let p = null, err = null;
      try { p = await rpc("cc_preview_team", { p_code: asked }); } catch (x) { err = x.message; }
      if (asked !== draft.code) return; // they kept typing
      if (!p) { shake(box); $("#err", el).textContent = err || "No team with that code."; return; }
      // the team card itself is the join button
      $("#preview", el).innerHTML = `<button class="tcard glass" data-act="joinTeam" aria-label="Join ${esc(p.name)}">${badge(p, "big")}
        <span class="tx"><b>${esc(p.name)}</b><small>${p.owner ? `Owner ${esc(p.owner)} · ` : ""}${p.members} ${p.members === 1 ? "person" : "people"}</small></span><span class="go"><span>Join</span></span></button>`;
      haptic();
    };
    inp.addEventListener("input", onInput);
    box.addEventListener("pointerup", () => inp.focus());
    if (draft.code) { inp.value = draft.code; onInput(); } else setTimeout(() => inp.focus(), 450);
  }
  if (L.screen === "create") setTimeout(() => !$("#tname", el).value && $("#tname", el).focus(), 450);
  if (L.screen === "main") renderTab(false);
}

async function share() {
  const t = teams.find((x) => x.id === L.team); if (!t) return;
  const url = `${location.origin}/?join=${t.code}`;
  const text = `Join ${t.name} on Clique. Tap the link, or enter code ${t.code}.`;
  try { if (navigator.share) return await navigator.share({ title: "Clique", text, url }); } catch { return; }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast("Invite link copied"); } catch { toast(`Code: ${t.code}`); }
}
function shake(n) { if (!n) return; n.classList.remove("shake"); void n.offsetWidth; n.classList.add("shake"); haptic(); }
let toastT;
function toast(msg) {
  let t = $(".toast", document);
  if (!t) { t = document.createElement("div"); t.className = "toast glass"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); app.appendChild(t); }
  t.classList.toggle("low", L.screen === "main");
  requestAnimationFrame(() => { t.classList.add("show"); t.textContent = msg; });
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
        <input type="range" min="1" max="12" step="0.001" value="1" aria-label="Zoom"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/></svg></div>
      <p class="crophint">Drag to move. Pinch or slide to zoom.</p>`;
    app.appendChild(ov);
    const frame = $(".cropframe", ov), pic = $("img", ov), range = $("input", ov);
    pic.src = url;
    const ZMAX = 12; // zoom in as far as you want (the group asked); 12x is past any real use
    const F = frame.clientWidth, base = F / Math.min(img.naturalWidth, img.naturalHeight);
    let z = 1, x = 0, y = 0;
    const size = () => [img.naturalWidth * base * z, img.naturalHeight * base * z];
    const limits = () => { const [w, h] = size(); return [(w - F) / 2, (h - F) / 2]; };
    const clamp = () => { const [mx, my] = limits(); x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); };
    const rubber = (val, m) => (Math.abs(val) <= m ? val : Math.sign(val) * (m + (Math.abs(val) - m) / 3));
    const draw = (soft) => {
      const [w, h] = size(), [mx, my] = limits();
      const dx = soft ? rubber(x, mx) : x, dy = soft ? rubber(y, my) : y;
      pic.style.width = `${w}px`; pic.style.height = `${h}px`;
      pic.style.transform = `translate(${dx - w / 2 + F / 2}px, ${dy - h / 2 + F / 2}px)`;
    };
    const settle = () => { pic.style.transition = "transform .35s cubic-bezier(.32,.72,0,1)"; clamp(); draw(false); setTimeout(() => (pic.style.transition = ""), 360); };
    draw(false);
    ov.animate([{ opacity: 0, transform: "scale(1.04)" }, { opacity: 1, transform: "none" }], { duration: RM ? 1 : 300, easing: "ease-out" });
    const pts = new Map(); let last = null;
    const stage = $(".cropstage", ov);
    const snap = () => { const p = [...pts.values()]; return p.length === 2 ? { cx: (p[0].x + p[1].x) / 2, cy: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) } : p.length ? { cx: p[0].x, cy: p[0].y, d: 0 } : null; };
    stage.addEventListener("pointerdown", (e) => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = snap(); pic.style.transition = ""; });
    stage.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const n = snap(); if (!n || !last) return;
      x += n.cx - last.cx; y += n.cy - last.cy;
      if (n.d && last.d) { const nz = Math.max(1, Math.min(ZMAX, z * (n.d / last.d))); x *= nz / z; y *= nz / z; z = nz; range.value = z; }
      last = n; draw(true);
    });
    const up = (e) => { pts.delete(e.pointerId); last = snap(); if (!pts.size) settle(); };
    stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up);
    stage.addEventListener("wheel", (e) => { e.preventDefault(); const nz = Math.max(1, Math.min(ZMAX, z * Math.exp(-e.deltaY / 300))); x *= nz / z; y *= nz / z; z = nz; range.value = z; clamp(); draw(false); }, { passive: false });
    range.addEventListener("input", () => { const nz = +range.value; x *= nz / z; y *= nz / z; z = nz; clamp(); draw(false); });
    stage.addEventListener("dblclick", () => { z = 1; x = 0; y = 0; range.value = 1; settle(); });
    const close = () => { ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: RM ? 1 : 200 }).finished.then(() => ov.remove()); URL.revokeObjectURL(url); };
    ov.addEventListener("click", (e) => {
      const c = e.target.closest("[data-c]")?.dataset.c; if (!c) return;
      if (c === "cancel") return close();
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

// ---------- haptics + sound ----------
const hapLabel = document.getElementById("hap");
function haptic() { try { hapLabel.click(); } catch {} try { navigator.vibrate?.(12); } catch {} }
// The alarm is a looping <audio> element. iPhone mutes Web Audio when the ringer switch is on silent,
// but media playback still plays. It has to be unlocked by a tap first.
const ringAudio = new Audio("ring.wav"); ringAudio.loop = true; ringAudio.preload = "auto";
const SILENT = "data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA";
let unlocking = false, audioUnlocked = false, wantSound = false, soundRef = "default:bell";
function unlockAudio() {
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
  if (audioUnlocked || unlocking) return;
  if (wantSound) { ringAudio.play().then(() => { audioUnlocked = true; }).catch(() => {}); return; }
  // unlock with a silent clip so a tap never makes a sound; then put the ring sound back
  unlocking = true; const real = ringAudio.src; ringAudio.src = SILENT;
  ringAudio.play().then(() => { audioUnlocked = true; }).catch(() => {}).finally(() => {
    unlocking = false; ringAudio.pause(); if (ringAudio.src === SILENT) ringAudio.src = real; if (wantSound) startSound();
  });
}
async function setRingSound(a) {
  if (a.sound === soundRef) return;
  const want = a.sound; soundRef = want;
  let u = "ring.wav";
  try { u = (await window.CQSounds?.url(want)) || "ring.wav"; } catch { soundRef = "default:bell"; }
  if (soundRef !== want && soundRef !== "default:bell") return;
  ringAudio.src = u; if (wantSound && audioUnlocked) ringAudio.play().catch(() => {});
}
// fetch each alarm's custom sound ahead of time so the first ring isn't silent while it downloads
const prefetched = new Set();
function prefetchSounds() { for (const a of st?.alarms || []) if (a.rings && /^custom:/.test(a.sound) && !prefetched.has(a.sound)) { prefetched.add(a.sound); window.CQSounds?.url(a.sound).catch(() => prefetched.delete(a.sound)); } }
function startSound() { wantSound = true; if (audioUnlocked) { ringAudio.currentTime = 0; ringAudio.play().catch(() => {}); } }
function stopSound() { wantSound = false; ringAudio.pause(); }
["pointerdown", "touchend", "click"].forEach((ev) => document.addEventListener(ev, () => { unlockAudio(); if (R && R.phase === "ring" && !wantSound) startSound(); }, { passive: true }));
document.addEventListener("touchstart", () => {}, { passive: true });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#topfill.open")) { closeOverlays(); $("#pill")?.focus(); } });

// ---------- the API the modules use ----------
window.CQ = {
  rpc, get st() { return st; }, get team() { return teams.find((t) => t.id === L.team) || null; },
  canEdit, myDeviceIds, get variant() { return L.variant; }, now,
  refresh: async () => { await loadTeams(); await loadState(); const m = $(".screen.main:not(.leaving)"); if (m) { $(".nav2", m)?.classList.toggle("canadd", canEdit()); lastHomeSig = ""; renderTab(false); } },
  toast, haptic, esc, led, confirmSheet, plain, infoWord, get x() { return L.x; }, actionSheet, occursOn, isPaused, ymd, fmtTime, daysText, dayWord,
  members: () => st?.members || [], memberName: (k) => { const m = (st?.members || []).find((x) => x.id === k); return m ? fullName(m) : ""; },
  get root() { return app; }, RM,
};

// ---------- one-time heads-ups on the home screen (r11, Saj #4 and #7) ----------
// 1. Ownership was handed to you: say who did it, once. 2. Before the first alarm: is your sound on?
let headsBusy = false;
async function heads() {
  if (headsBusy || L.screen !== "main" || document.hidden || (R && R.phase) || $(".cqe, .asheetwrap", document)) return;
  const t = teams.find((x) => x.owner_from && x.role === "owner");
  if (t) {
    headsBusy = true;
    await actionSheet({ title: `You’re the owner of ${t.name} now`, message: `${t.owner_from} handed the team to you. Only the owner can pick editors, change the logo or delete the team.`,
      actions: [{ key: "ok", label: "Got it" }] });
    t.owner_from = null;
    await rpc("cc_owner_seen", { p_team: t.id }).catch(() => {});
    headsBusy = false; return;
  }
  if (L.soundOk || !teams.length) return;
  headsBusy = true;
  const k = await actionSheet({ title: "Is your sound on?", message: "Alarms ring out loud from this page. Turn your volume up. On iPhone, also turn off Silent mode.",
    actions: [{ key: "test", label: "Play a test sound" }, { key: "ok", label: "My sound is on" }] });
  if (k === "test") {
    const a = new Audio("ring.wav"); a.play().catch(() => {});
    setTimeout(() => a.pause(), 2500);
    const k2 = await actionSheet({ title: "Did you hear it?", actions: [{ key: "ok", label: "Yes, I heard it" }, { key: "no", label: "No" }] });
    a.pause();
    if (k2 === "no") { toast("Turn off Silent mode and turn the volume up. We’ll ask again next time."); L.soundAsk = Date.now(); headsBusy = false; return; }
  }
  L.soundOk = true; save(); headsBusy = false;
}

// ---------- start ----------
async function boot() {
  try { if (L.registered) { await loadTeams(); await loadState(); } }
  catch { toast("Can’t reach the server"); }
  if (!L.registered) L.screen = ["welcome", "name"].includes(L.screen) ? L.screen : "welcome";
  else if (!screens[L.screen] || ["code"].includes(L.screen)) L.screen = teams.length ? "main" : "start";
  else if (L.screen === "main" && !teams.length) L.screen = "start";
  if (L.registered && L.pendingJoin) { const c = L.pendingJoin; delete L.pendingJoin; save(); L.screen = "join"; L.stack = teams.length ? ["main"] : ["start"]; draft = { code: c }; render(); }
  else render();
  document.getElementById("bootload")?.remove();
  setInterval(async () => {
    if (document.hidden) return;
    if (L.screen === "main" && L.team) { await loadState(); updateLive(); updateRinging(false); checkRinging(); if (!L.soundAsk || Date.now() - L.soundAsk > 6e5) heads(); }
    else updateLive();
  }, 2000);
  setInterval(async () => {
    if (document.hidden || !L.registered) return;
    try { await loadTeams(); } catch { return; }
    if (L.screen === "start" && teams.length) { await loadState(); navAt = 0; go("main", "fade"); }
  }, 20000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && L.screen === "main") loadState().then(() => { updateLive(); checkRinging(); }); });
  checkRinging();
  setTimeout(heads, 1200);
}
boot();
