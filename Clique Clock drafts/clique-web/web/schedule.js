// Clique: Schedule tab. Option 3 "Agenda first" (Week / Month + agenda below) and the round 3
// day overlay "Hold for options". Defines window.CQSchedule only; CQ is read at call time (app.js boots last).
"use strict";
(() => {
  const svg = (d, s = 24, w = 1.9) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const dots = (pts) => `<svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6"/>`).join("")}</svg>`;
  const IC = {
    week: dots([[2, 7], [7, 7], [12, 7]]),
    month: dots([[2, 2], [7, 2], [12, 2], [2, 7], [7, 7], [12, 7], [2, 12], [7, 12], [12, 12]]),
    left: svg(`<path d="M15 5l-7 7 7 7"/>`, 18, 2.2), right: svg(`<path d="M9 5l7 7-7 7"/>`, 18, 2.2),
    down: svg(`<path d="M6 9l6 6 6-6"/>`, 14, 2.4),
    bell: svg(`<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>`, 12, 2.4),
    info: svg(`<path d="M8.5 6A6 6 0 0 1 18 11v4M6 10.5V16l-1.5 2H17M10 20.5a2 2 0 0 0 4 0M3 3l18 18"/>`, 12, 2.4), // bell-slash, same as Home
    pin: svg(`<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>`, 13, 2),
    plus: svg(`<path d="M12 5v14M5 12h14"/>`, 18, 2.6), plusL: svg(`<path d="M12 5v14M5 12h14"/>`, 22, 2.8),
    pencil: svg(`<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>`, 18, 2),
    pause: svg(`<path d="M9 6v12M15 6v12"/>`, 18, 2.2), play: svg(`<path d="M8 5.5v13l10-6.5z"/>`, 18, 2),
    trash: svg(`<path d="M4 7h16M10 7V4.5h4V7M6.5 7l1 13h9l1-13"/>`, 18, 2),
    trashL: svg(`<path d="M4 7h16M10 7V4.5h4V7M6.5 7l1 13h9l1-13"/>`, 22, 2),
    bellM: svg(`<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>`, 17, 2.2),
    infoM: svg(`<path d="M8.5 6A6 6 0 0 1 18 11v4M6 10.5V16l-1.5 2H17M10 20.5a2 2 0 0 0 4 0M3 3l18 18"/>`, 17, 2.2),
    ppl: svg(`<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5M16 5.5a3 3 0 0 1 0 5.6M18 14.4c1.6.7 2.6 2.2 3 4.6"/>`, 13, 2),
  };
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  // ---------- dates: "YYYY-MM-DD" strings (they sort and compare as text) ----------
  const pd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const add = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return CQ.ymd(d); };
  const today = () => CQ.ymd(new Date(CQ.now()));
  const monday = (s) => add(s, -((pd(s).getDay() + 6) % 7));
  const first = (s) => s.slice(0, 8) + "01";
  const addMonth = (s, n) => { const d = pd(s); return CQ.ymd(new Date(d.getFullYear(), d.getMonth() + n, 1)); };
  const dayName = (s) => { const d = pd(s); return `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`; };

  // ---------- data ----------
  const esc = (s) => CQ.esc(s);
  const alarms = () => CQ.st?.alarms || [];
  const mins = (a) => a.hour * 60 + a.minute;
  const repeats = (a) => (a.days || []).length > 0 || (a.dates || []).length > 1;
  const hidden = (a, s) => (S.del?.a.id === a.id && (!S.del.one || S.del.s === s));
  const onDay = (s) => alarms().filter((a) => !hidden(a, s) && CQ.occursOn(a, s)).sort((a, b) => mins(a) - mins(b));
  const find = (id) => alarms().find((a) => a.id === id);
  const time = (a) => CQ.fmtTime(a.hour, a.minute);
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  // Everything the tab draws from. update() compares this and skips the render when nothing changed.
  const sigOf = () => JSON.stringify([CQ.team?.id, today(), CQ.canEdit(), (CQ.st?.members || []).length,
    alarms().map((a) => [a.id, a.title, a.hour, a.minute, a.days, a.dates, a.paused, a.location, a.rings, a.sound, a.muted, a.removed]), S.del?.a.id, S.del?.s]);

  // Module state survives the tab being re-rendered (html + mount again).
  const S = { view: null, team: null, sel: null, wk: null, mo: null, sig: "", el: null, ov: null, menu: null, hist: {}, open: new Set() };
  const init = () => { S.view ||= CQ.x === "2" ? "month" : "week"; if (!S.sel) { S.sel = today(); S.wk = monday(S.sel); S.mo = first(S.sel); } };
  // Switching teams starts the tab fresh: no old selection, history or open card from the other team.
  const teamCheck = () => {
    const t = CQ.team?.id || null; if (t === S.team) return;
    S.team = t; S.sel = null; S.hist = {}; S.open.clear(); closeOv(true); init();
  };
  const hkey = (s) => `${S.team}|${s}`;
  const plain = (e) => CQ.plain?.(e) || "Something went wrong. Try again."; // never show raw server text

  // ---------- pieces ----------
  // A/B (?x=2): "Skip" wording instead of "Pause"; default view Month instead of Week.
  const skip = () => CQ.x === "2";
  const tag = (a, s, sm = "") => CQ.isPaused(a, s) ? `<span class="sc-tag pause${sm}">${skip() ? "Skipped" : "Paused"}</span>`
    : a.rings ? `<span class="sc-tag ring${sm}">${IC.bell}Rings</span>` : `<span class="sc-tag info${sm}">${IC.info}${esc(CQ.infoWord())}</span>`;
  const mod = (a, s) => (a.rings ? "" : " info") + (CQ.isPaused(a, s) ? " paused" : "");

  function visibleDays() {
    if (S.view === "week") return [...Array(7)].map((_, i) => add(S.wk, i));
    const m = pd(S.mo), last = CQ.ymd(new Date(m.getFullYear(), m.getMonth() + 1, 0));
    const end = add(last, 6 - ((pd(last).getDay() + 6) % 7)), out = [];
    for (let s = monday(S.mo); s <= end; s = add(s, 1)) out.push(s);
    return out;
  }

  function calHTML(dir = 0) {
    const t = today(), days = visibleDays(), wk = S.view === "week";
    const a = pd(days[0]), b = pd(days[6]);
    const label = !wk ? `${MONTH[pd(S.mo).getMonth()]} ${pd(S.mo).getFullYear()}`
      : a.getMonth() === b.getMonth() ? `${MONTH[a.getMonth()]} ${a.getFullYear()}` : `${MON[a.getMonth()]} to ${MON[b.getMonth()]} ${b.getFullYear()}`;
    const cells = days.map((s) => {
      const d = pd(s), n = onDay(s).length;
      const c = [s < t && "past", s === t && "today", s === S.sel && "sel", n && "has", !wk && s.slice(0, 7) !== S.mo.slice(0, 7) && "out"].filter(Boolean).join(" ");
      return `<button class="sc-c ${c}" data-day="${s}"${s === t ? ' aria-current="date"' : ""} aria-label="${DOW[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()}${s === t ? ", today" : ""}, ${n ? plural(n, "alarm") : "no alarms"}"><b>${d.getDate()}</b><i></i></button>`;
    }).join("");
    const unit = wk ? "week" : "month";
    // The Today pill only appears when today is off screen, so it never competes with the month label.
    return `<div class="sc-mh"><p class="sc-ml display" aria-live="polite">${label}</p>
        ${days.includes(t) ? "" : `<button class="sc-today press" data-act="today">Today</button>`}
        <button class="sc-ar press" data-act="prev" aria-label="Previous ${unit}">${IC.left}</button><button class="sc-ar press" data-act="next" aria-label="Next ${unit}">${IC.right}</button></div>
      <div class="sc-wk" aria-hidden="true">${"MTWTFSS".split("").map((c) => `<span>${c}</span>`).join("")}</div>
      <div class="sc-mg${dir ? " slide" : ""}" style="--dir:${dir}">${cells}</div>`;
  }

  function agendaHTML() {
    if (!alarms().length) return CQ.canEdit()
      ? `<button class="sc-first btn lime" data-act="add">${IC.plusL}Add your first alarm</button>`
      : `<p class="sc-empty">No alarms yet. When your team sets one, it shows up here.</p>`;
    const t = today(), groups = [];
    for (let i = 0; i < 14; i++) { const s = add(S.sel, i), list = onDay(s); if (list.length || S.del?.s === s) groups.push([s, list]); } // keep the day while its Undo row shows
    if (!groups.length) return `<p class="sc-empty">Nothing in the two weeks from ${dayName(S.sel)}.</p>`;
    const ed = CQ.canEdit(), tm = add(t, 1);
    return groups.map(([s, list]) => { const d = pd(s), label = s === t ? "Today" : s === tm ? "Tomorrow" : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d.getDay()];
      const undo = S.del?.s === s ? `<div class="sc-undo" role="status"><span><b>“${esc(S.del.a.title)}” deleted</b>${S.del.one ? `<small>Just ${dayName(s)}. Other days stay.</small>` : ""}</span><button class="press" data-act="undo">Undo</button></div>` : "";
      return `<section class="sc-g${s < t ? " past" : ""}${s === t ? " today" : ""}"><button class="sc-dh press" data-day="${s}"><b>${label}</b>${MON[d.getMonth()]} ${d.getDate()}</button>
        ${undo}${list.map((a) => xcard(a, s, ed && s >= t)).join("")}</section>`; }).join("");
  }
  // A list card: big time over the alarm's sound colours. Editors: tap edits, hold for the menu, swipe left deletes.
  function xcard(a, s, ed) {
    const [hm, ap] = time(a).split(" "), paused = CQ.isPaused(a, s), g = (a.rings && window.CQSounds?.grad(a.sound)) || "linear-gradient(90deg, #333, #222)";
    const ring = members().filter((m) => !((m.ids || []).length && m.ids.every((id) => (a.muted || []).includes(id)))).length;
    const sub = [a.location ? `<span>${IC.pin}<span>${esc(a.location)}</span></span>` : "", a.rings && members().length ? `<span>${IC.ppl}${ring}</span>` : "", paused ? `<span>${skip() ? "Skipped" : "Paused"}</span>` : ""].join("");
    const label = `${esc(a.title)}, ${time(a)}${paused ? (skip() ? ", skipped" : ", paused") : a.rings ? "" : `, ${esc(CQ.infoWord())}`}`;
    return `<div class="sc-xc${mod(a, s)}" style="--g:${g}"${ed ? ` data-xc="${a.id}" data-s="${s}"` : ""}><button class="sc-xin press" ${ed ? `data-id="${a.id}" aria-describedby="sc-lhint"` : `data-day="${s}"`} aria-label="${label}">
      <span class="sc-xt display">${hm}<small>${ap}</small></span><span class="sc-xm"><span class="sc-xn">${esc(a.title)}</span>${sub ? `<span class="sc-xs">${sub}</span>` : ""}</span>
      <span class="sc-chip" aria-hidden="true">${a.rings ? IC.bellM : IC.infoM}</span></button></div>`;
  }

  // ---------- render the tab ----------
  function render(el, dir = 0) {
    const cal = el.querySelector(".sc-cal"), ag = el.querySelector(".sc-ag");
    if (!cal || !ag) return;
    const top = ag.scrollTop;
    cal.innerHTML = calHTML(dir);
    ag.innerHTML = agendaHTML() + (CQ.canEdit() && alarms().length ? `<p class="sc-lhint" id="sc-lhint">Tap to edit. Hold for more. Swipe left to delete.</p>` : ""); ag.scrollTop = top;
    const seg = el.querySelector(".sc-seg"); seg.dataset.i = S.view === "month" ? 1 : 0;
    seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === S.view)));
  }

  function shift(n) {
    if (S.view === "week") S.wk = add(S.wk, 7 * n); else S.mo = addMonth(S.mo, n);
    S.el.querySelector(".sc-cal").innerHTML = calHTML(CQ.RM ? 0 : n);
  }
  function setView(v) {
    if (v === S.view) return;
    if (v === "month") S.mo = first(visibleDays().includes(S.sel) ? S.sel : add(S.wk, 3));
    else S.wk = monday(visibleDays().includes(S.sel) ? S.sel : S.mo);
    S.view = v; render(S.el);
  }
  function pick(s, e) {
    S.sel = s; render(S.el);
    S.el.querySelector(".sc-ag").scrollTop = 0;
    openDay(s, e);
  }

  function mount(el) {
    S.el = el; S.sig = sigOf();
    if (el._sc) return; el._sc = true;
    let sw = null; // horizontal swipe on the calendar = prev / next
    const cal = el.querySelector(".sc-cal");
    cal.addEventListener("pointerdown", (e) => { sw = { x: e.clientX, y: e.clientY }; });
    cal.addEventListener("pointerup", (e) => {
      if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y; sw = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { S.swiped = true; setTimeout(() => (S.swiped = false)); shift(dx < 0 ? 1 : -1); }
    });
    cal.addEventListener("pointercancel", () => (sw = null));
    el.addEventListener("click", (e) => {
      if (S.swiped) return;
      const t = e.target.closest("[data-day],[data-act],[data-view],[data-id]"); if (!t) return;
      const d = t.dataset;
      if (d.view) return setView(d.view);
      if (d.day) return pick(d.day, e);
      if (d.act === "prev") return shift(-1);
      if (d.act === "next") return shift(1);
      if (d.act === "today") { S.sel = today(); S.wk = monday(S.sel); S.mo = first(S.sel); return render(S.el); }
      if (d.act === "add") return openEditor(null, today());
      if (d.act === "undo") return undoDel();
      if (d.id) { if (S.lheld || S.lswiped) return; const a = find(d.id), c = t.closest("[data-s]"); if (a) openEditor(a, c?.dataset.s); }
    });
    wireList(el);
  }

  // ---------- list cards: hold for the menu, swipe left to delete (style 3: slides away, Undo row for a moment) ----------
  function wireList(el) {
    const ag = el.querySelector(".sc-ag"); let g = null;
    el.addEventListener("contextmenu", (e) => { const c = e.target.closest(".sc-ag [data-xc]"); if (c) { e.preventDefault(); openMenu(c.querySelector("[data-id]"), c.dataset.s); } });
    ag.addEventListener("pointerdown", (e) => {
      if (e.button || S.menu) return;
      const c = e.target.closest("[data-xc]"); if (!c) return;
      g = { c, inn: c.querySelector(".sc-xin"), x: e.clientX, y: e.clientY, lx: e.clientX, lt: e.timeStamp, v: 0, dx: 0, id: e.pointerId, on: false,
        t: setTimeout(() => { if (g && !g.on) { const r = g.c; g = null; S.lheld = true; openMenu(r.querySelector("[data-id]"), r.dataset.s); } }, 350) };
    });
    ag.addEventListener("pointermove", (e) => {
      if (!g || e.pointerId !== g.id) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      if (!g.on) {
        if (Math.hypot(dx, dy) > 8) clearTimeout(g.t);
        if (dx < -10 && Math.abs(dx) > Math.abs(dy) * 1.4) { g.on = true; try { g.c.setPointerCapture(e.pointerId); } catch {} g.inn.style.transition = "none"; g.c.classList.add("swiping"); }
        else if (Math.abs(dy) > 10 || dx > 10) { g = null; }
        return;
      }
      g.v = (e.clientX - g.lx) / Math.max(1, e.timeStamp - g.lt); g.lx = e.clientX; g.lt = e.timeStamp;
      g.dx = dx < 0 ? dx : dx / 4;
      g.inn.style.transform = `translateX(${g.dx}px)`;
      g.c.classList.toggle("hot", -g.dx > g.c.offsetWidth * 0.35);
    });
    const end = (e) => {
      if (S.lheld) setTimeout(() => (S.lheld = false)); // swallow the click that ends a long press
      if (!g || e.pointerId !== g.id) return;
      clearTimeout(g.t); const s = g; g = null; if (!s.on) return;
      S.lswiped = true; setTimeout(() => (S.lswiped = false));
      const w = s.c.offsetWidth;
      if (-s.dx > w * 0.35 || (s.v < -0.6 && s.dx < -30)) swipeDel(s.c, s.inn, s.dx);
      else { s.inn.style.transition = "transform .45s var(--spring)"; s.inn.style.transform = ""; s.c.classList.remove("swiping", "hot"); }
    };
    ag.addEventListener("pointerup", end); ag.addEventListener("pointercancel", end);
  }
  async function swipeDel(c, inn, dx) {
    const a = find(c.dataset.xc), s = c.dataset.s; if (!a) return;
    CQ.haptic?.();
    if (S.del) sendDel(); // one pending delete at a time: the earlier one goes now
    const w = c.offsetWidth;
    await inn.animate([{ transform: `translateX(${dx}px)` }, { transform: `translateX(${-w - 30}px)` }], { duration: CQ.RM ? 0 : 200, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" }).finished.catch(() => {});
    S.del = { a, s, team: CQ.team.id, one: repeats(a), t: setTimeout(sendDel, 4000) }; // repeating: only this day goes
    S.sig = sigOf(); render(S.el);
  }
  async function sendDel() {
    const d = S.del; if (!d) return; clearTimeout(d.t); S.del = null;
    try { await (d.one ? CQ.rpc("cc_remove_day", { p_team: d.team, p_alarm: d.a.id, p_day: d.s, p_removed: true }) : CQ.rpc("cc_delete_alarm", { p_team: d.team, p_alarm: d.a.id })); await CQ.refresh(); } // d.team: the team it was swiped on, even after a switch
    catch (err) { CQ.toast(plain(err)); }
    if (S.el?.isConnected) { S.sig = ""; update(S.el); }
  }
  // leaving the app (home screen, lock, app switch) sends a pending delete now, so it is never lost
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && S.del) sendDel(); });
  function undoDel() {
    const d = S.del; if (!d) return; clearTimeout(d.t); S.del = null; CQ.haptic?.();
    S.sig = sigOf(); render(S.el);
  }

  function update(el) {
    S.el = el; teamCheck();
    const sig = sigOf(); if (sig === S.sig) return;
    S.sig = sig; render(el);
    if (S.ov) S.menu ? (S.dirty = true) : fillOv();
  }

  function html() {
    teamCheck(); init();
    return `<div class="sc">
      <div class="sc-tt"><h1 class="display">Schedule</h1>
        <div class="sc-seg" data-i="${S.view === "month" ? 1 : 0}" role="group" aria-label="Calendar view"><i></i>
          <button class="press" data-view="week" aria-pressed="${S.view === "week"}">${IC.week}Week</button><button class="press" data-view="month" aria-pressed="${S.view === "month"}">${IC.month}Month</button></div></div>
      <div class="sc-cal">${calHTML()}</div>
      <div class="sc-ag">${agendaHTML()}</div></div>`;
  }

  // ---------- day overlay ----------
  const members = () => CQ.st?.members || [];
  const ini = (m) => ((m.first?.[0] || "") + (m.last?.[0] || "")).toUpperCase() || "?";
  const at = (iso) => { const d = new Date(iso); return CQ.fmtTime(d.getHours(), d.getMinutes()); };

  function whoHTML(a, s) {
    const h = S.hist[hkey(s)];
    if (!h || h === "loading") return `<p class="sc-wl0 loading">Checking who got up</p>`;
    if (h === "error") return `<p class="sc-wl0">Couldn't load who got up.</p>`;
    const r = h.find((x) => x.alarm_id === a.id);
    if (!r) return `<p class="sc-wl0">No ring this day</p>`;
    const wakes = [...(r.wakes || [])].sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
    // People who muted this alarm (all their devices) weren't expected up, so they're left out of the count.
    const muted = (m) => (m.ids || []).length && m.ids.every((id) => (a.muted || []).includes(id));
    const upIds = new Set(wakes.map((w) => w.id)), asleep = members().filter((m) => !upIds.has(m.id) && !muted(m));
    const total = wakes.length + asleep.length, key = a.id + s, open = S.open.has(key), last = wakes.length - 1;
    return `<button class="sc-who press" data-who="${key}" aria-expanded="${open}">${wakes.length} of ${total} up ${IC.down}</button>
      ${open ? `<div class="sc-wl">${wakes.map((w, i) => `<div class="sc-wr"><span class="av ${i === last && i > 0 ? "last" : "up"}">${esc(ini(w))}</span>
          <span class="n">${esc([w.first, w.last].filter(Boolean).join(" "))}</span><span class="t${i === 0 ? " first" : i === last ? " last" : ""}">${at(w.at)}</span></div>`).join("")}
        ${asleep.map((m) => `<div class="sc-wr out"><span class="av">${esc(ini(m))}</span><span class="n">${esc([m.first, m.last].filter(Boolean).join(" "))}</span><span class="t">Not up</span></div>`).join("")}</div>` : ""}`;
  }

  function cardHTML(s) {
    const t = today(), past = s < t, ed = CQ.canEdit() && !past, list = onDay(s);
    const kick = past ? "Past" : s === t ? "Today" : s === add(t, 1) ? "Tomorrow" : DOW[pd(s).getDay()];
    const rows = list.map((a) => {
      const inner = `<span class="sc-top"><span class="sc-time display">${time(a)}</span>${tag(a, s)}</span><span class="sc-ti">${esc(a.title)}</span>`;
      // Editors get a real button (tap = edit, hold = menu). Past days and members get a plain row.
      return ed ? `<button class="sc-hr sc-edit${mod(a, s)}" data-id="${a.id}" aria-label="Edit ${esc(a.title)}" aria-describedby="sc-hint">${inner}<span class="sc-pen" aria-hidden="true">${IC.pencil}</span></button>`
        : `<div class="sc-hr${mod(a, s)}">${inner}${past && a.rings && !CQ.isPaused(a, s) ? whoHTML(a, s) : ""}</div>`;
    }).join("");
    return `<div class="sc-hd"><i class="sc-grab" aria-hidden="true"></i><p class="kicker${s === t ? " lime" : ""}">${kick}</p><h2 class="display sc-day" id="sc-ovt">${dayName(s)}</h2></div>
      ${rows || `<p class="sc-empty">${past ? "No alarms this day." : "Nothing set for this day."}</p>`}
      ${ed && list.length ? `<p class="sc-hint" id="sc-hint">Tap to edit. Hold for more.</p>` : ""}
      ${ed ? `<button class="sc-addrow press" data-act="add">${IC.plus}Add an alarm</button>` : ""}`;
  }

  function fillOv() {
    const o = S.ov; if (!o) return; S.dirty = false;
    const c = o.card, top = c.scrollTop;
    c.innerHTML = cardHTML(o.s); c.scrollTop = top;
    // Short card: the whole card drags. Scrolling card: only the header drags, the body scrolls.
    c.style.touchAction = c.scrollHeight > c.clientHeight + 1 ? "pan-y" : "none";
  }

  async function loadHist(s) {
    const k = hkey(s), team = S.team; let v;
    S.hist[k] = "loading";
    try { v = (await CQ.rpc("cc_ring_history", { p_team: team, p_day: s })) || []; } catch { v = "error"; }
    if (team !== S.team) return; // answer for a team we've since left
    S.hist[k] = v;
    if (S.ov?.s === s) S.menu ? (S.dirty = true) : fillOv();
  }

  function openDay(s, e) {
    if (S.ov) closeOv(true);
    const root = CQ.root || document.body, el = document.createElement("div");
    el.className = "sc-ov";
    el.innerHTML = `<div class="sc-scrim" data-act="close"></div><div class="sc-card glass" role="dialog" aria-modal="true" aria-labelledby="sc-ovt" tabindex="-1"></div>`;
    root.append(el);
    const card = el.querySelector(".sc-card");
    S.ov = { s, el, card, ret: e?.target?.closest("button") };
    fillOv(); wireOv(el, card);
    // Grow from where the finger was (falls back to centre for keyboard).
    if (e?.clientX) { const r = card.getBoundingClientRect(); card.style.transformOrigin = `${e.clientX - r.left}px ${e.clientY - r.top}px`; }
    void el.offsetWidth; el.classList.add("show");
    card.focus({ preventScroll: true });
    if (s < today() && onDay(s).some((a) => a.rings) && (!S.hist[hkey(s)] || S.hist[hkey(s)] === "error")) loadHist(s);
  }

  function closeOv(now) {
    const o = S.ov; if (!o) return;
    closeMenu(); S.ov = null; document.removeEventListener("keydown", o.key);
    o.el.classList.remove("show");
    setTimeout(() => o.el.remove(), now || CQ.RM ? 0 : 220);
    const ret = o.ret?.isConnected ? o.ret : S.el?.querySelector(`[data-day="${o.s}"]`);
    if (!now) ret?.focus({ preventScroll: true });
  }

  function openEditor(alarm, date) {
    closeOv(true);
    // an existing alarm opens the quick edit drawer; "Add" keeps the 3-step editor
    if (window.CQEditor) (alarm && CQEditor.quick ? CQEditor.quick : CQEditor.open)({ alarm, date });
    else CQ.toast("The editor isn't loaded");
  }

  function wireOv(el, card) {
    let h = null, d = null;
    // Escape on the document: focus may be on body after the confirm sheet closes.
    const key = (e) => { if (e.key === "Escape" && S.ov?.el === el) { e.stopPropagation(); S.menu ? closeMenu(true) : closeOv(); } };
    document.addEventListener("keydown", key); S.ov.key = key;
    el.addEventListener("contextmenu", (e) => { const r = e.target.closest("[data-id]"); if (r) { e.preventDefault(); openMenu(r); } });
    el.addEventListener("click", (e) => {
      const t = e.target.closest("[data-act],[data-id],[data-who],[data-m]");
      if (S.dragged) return;
      if (S.held && !t?.dataset.m) { S.held = false; return; } // the click that ends a long press
      if (!t) return;
      const ds = t.dataset, s = S.ov?.s;
      if (ds.act === "close") return closeOv();
      if (ds.act === "menuclose") return closeMenu(true);
      if (ds.act === "add") return openEditor(null, s);
      if (ds.m) return menuAct(ds.m);
      if (ds.who) { S.open.has(ds.who) ? S.open.delete(ds.who) : S.open.add(ds.who); return fillOv(); }
      if (ds.id) { const a = find(ds.id); if (a) openEditor(a, s); }
    });
    // Hold an alarm ~350ms for the menu. Moving more than 8px cancels (that's a scroll or a drag).
    el.addEventListener("pointerdown", (e) => {
      if (e.button || S.menu) return;
      const r = e.target.closest(".sc-card [data-id]");
      if (r) h = { x: e.clientX, y: e.clientY, t: setTimeout(() => { h = null; openMenu(r); }, 350) };
      if (e.target.closest(".sc-card")) d = { y0: e.clientY, x0: e.clientX, ly: e.clientY, lt: e.timeStamp, v: 0, dy: 0, id: e.pointerId, on: false };
    });
    el.addEventListener("pointermove", (e) => {
      if (h && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 8) { clearTimeout(h.t); h = null; }
      if (!d || e.pointerId !== d.id) return;
      const dy = e.clientY - d.y0, dx = e.clientX - d.x0;
      if (!d.on) {
        if (dy > 8 && dy > Math.abs(dx) && card.scrollTop <= 0) { d.on = true; card.setPointerCapture(e.pointerId); card.style.transition = "none"; }
        else if (Math.abs(dx) > 8 || dy < -8) { d = null; }
        return;
      }
      d.v = (e.clientY - d.ly) / Math.max(1, e.timeStamp - d.lt); d.ly = e.clientY; d.lt = e.timeStamp; d.dy = dy;
      card.style.transform = `translateY(${Math.max(0, dy)}px)`;
      el.querySelector(".sc-scrim").style.opacity = String(Math.max(0, 1 - dy / 400));
    });
    const end = (e) => {
      if (h) { clearTimeout(h.t); h = null; }
      if (S.held) setTimeout(() => (S.held = false)); // swallow the click that ends a long press
      if (!d || e.pointerId !== d.id) return;
      const g = d; d = null; if (!g.on) return;
      S.dragged = true; setTimeout(() => (S.dragged = false));
      const scrim = el.querySelector(".sc-scrim");
      if (g.dy > 110 || g.v > 0.6) { // fling it away from where it is, then close
        card.style.transition = "transform .2s cubic-bezier(.23,1,.32,1), opacity .2s";
        card.style.transform = `translateY(${g.dy + 160}px)`; card.style.opacity = "0"; scrim.style.opacity = "";
        closeOv();
      } else { card.style.transition = "transform .45s var(--spring)"; card.style.transform = ""; scrim.style.opacity = ""; }
    };
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  }

  // ---------- hold menu: the alarm lifts, the card blurs, a menu grows from it ----------
  function openMenu(r, day) {
    const a = find(r?.dataset.id), o = S.ov, host = o ? o.el : S.el?.closest(".screen") || S.el, s = o ? o.s : day; if (!a || !host || S.menu) return;
    if (o) S.held = true; CQ.haptic?.();
    const src = o ? r : r.closest(".sc-xc") || r; // the list lifts the whole card
    const or = host.getBoundingClientRect(), rr = src.getBoundingClientRect(), paused = CQ.isPaused(a, s);
    const blur = document.createElement("div"); blur.className = o ? "sc-blur" : "sc-blur inl"; blur.dataset.act = "menuclose";
    const lift = src.cloneNode(true); lift.classList.add("sc-lift"); lift.removeAttribute("data-id"); lift.removeAttribute("data-xc"); lift.querySelectorAll("[data-id]").forEach((n) => n.removeAttribute("data-id")); lift.setAttribute("aria-hidden", "true"); lift.tabIndex = -1;
    Object.assign(lift.style, { top: rr.top - or.top + "px", left: rr.left - or.left + "px", width: rr.width + "px" });
    const m = document.createElement("div"); m.className = "sc-menu"; m.setAttribute("role", "menu"); m.setAttribute("aria-label", a.title);
    m.innerHTML = `<button role="menuitem" data-m="edit">Edit${IC.pencil}</button>
      <button role="menuitem" data-m="pause">${paused ? `${skip() ? "Don't skip" : "Resume this day"}${IC.play}` : `${skip() ? "Skip this day" : "Pause this day"}${IC.pause}`}</button>
      <button role="menuitem" class="red" data-m="delete">Delete${IC.trash}</button>`;
    if (!o) { lift.classList.add("inl"); m.classList.add("inl");
      const on = (e) => { const t = e.target.closest("[data-m],[data-act]"); if (!t) return; e.stopPropagation(); t.dataset.m ? menuAct(t.dataset.m) : closeMenu(true); };
      blur.addEventListener("click", on); m.addEventListener("click", on);
      m.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); closeMenu(true); } }); }
    host.append(blur, lift, m);
    const below = rr.bottom - or.top + 10, up = below + m.offsetHeight > or.height - 20;
    if (up) m.classList.add("up");
    Object.assign(m.style, { left: rr.left - or.left + "px", top: (up ? rr.top - or.top - m.offsetHeight - 10 : below) + "px" });
    src.style.visibility = "hidden";
    S.menu = { r, src, a, s, nodes: [blur, lift, m] };
    m.querySelector("button").focus({ preventScroll: true });
  }
  function closeMenu(refocus) {
    const mn = S.menu; if (!mn) return; S.menu = null;
    mn.nodes.forEach((n) => n.remove()); mn.src.style.visibility = "";
    if (S.dirty) fillOv(); else if (refocus) mn.r.focus({ preventScroll: true });
  }

  async function menuAct(what) {
    const { a, s } = S.menu; closeMenu();
    if (what === "edit") return openEditor(a, s);
    try {
      if (what === "pause") {
        const p = !CQ.isPaused(a, s);
        await CQ.rpc("cc_pause_alarm", { p_team: CQ.team.id, p_alarm: a.id, p_day: s, p_paused: p });
        CQ.toast(p ? (skip() ? `Skipping ${dayName(s)}` : `Paused for ${dayName(s)}`) : skip() ? "Not skipping" : "Resumed");
      } else {
        const one = repeats(a);
        const ok = await CQ.confirmSheet({ title: one ? `Delete “${a.title}” on ${dayName(s)}?` : `Delete “${a.title}”?`, destructive: true, action: one ? "Delete this day" : "Delete alarm",
          message: one ? "Only this day is removed, for everyone on the team. The other days stay." : "It's removed for everyone on the team." });
        if (!ok) return;
        if (one) await CQ.rpc("cc_remove_day", { p_team: CQ.team.id, p_alarm: a.id, p_day: s, p_removed: true });
        else await CQ.rpc("cc_delete_alarm", { p_team: CQ.team.id, p_alarm: a.id });
        CQ.toast(one ? `Deleted for ${dayName(s)}` : "Alarm deleted");
      }
      await CQ.refresh();
      if (S.el?.isConnected) update(S.el);
    } catch (err) { CQ.toast(plain(err)); }
  }

  window.CQSchedule = { html, mount, update };
})();
