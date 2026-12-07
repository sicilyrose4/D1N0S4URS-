// Schedule list card options (A-D), hold menu with less blur, and 3 swipe-to-delete styles.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ic = (d, s = 18, w = 2) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const I = {
    bell: ic('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>'),
    off: ic('<path d="M6 16V11a6 6 0 0 1 9.5-4.9M18 10.5V16l1.5 2H8M10 20.5a2 2 0 0 0 4 0M4 4l16 16"/>'),
    pin: ic('<path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>', 13),
    ppl: ic('<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5M16 5.5a3 3 0 0 1 0 5.6M18 14.4c1.6.7 2.6 2.2 3 4.6"/>', 13),
    moon: ic('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>', 16),
    rise: ic('<path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 6v3M5 10.5l1.8 1.5M19 10.5 17.2 12"/>', 16),
    sun: ic('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', 16),
    set: ic('<path d="M3 18h18M7 18a5 5 0 0 1 10 0M12 4v6M9 7l3 3 3-3"/>', 16),
    trash: ic('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', 22),
    pen: ic('<path d="M4 20h4L19 9l-4-4L4 16z"/>'), pause: ic('<path d="M9 5v14M15 5v14"/>'),
  };
  const GR = { bell: "linear-gradient(160deg, #1fd1b5, #062a27)", stadium: "linear-gradient(180deg, #ffcc33 0%, #ff8a3d 18%, #2b5bff 55%, #0a1236 100%)", airhorn: "radial-gradient(70% 60% at 82% 18%, #ffe259, transparent 65%), radial-gradient(85% 80% at 8% 92%, #ff3cac, transparent 70%), #784ba0" };
  const tod = (h) => (h < 5 || h >= 21 ? ["moon", "Night"] : h < 9 ? ["rise", "Early"] : h < 17 ? ["sun", "Day"] : ["set", "Evening"]);
  const css = document.createElement("style");
  css.textContent = `
  .xl { padding: 4px 16px 140px; }
  .xl .dh { display: flex; align-items: baseline; gap: 8px; margin: 18px 4px 8px; font-size: 12px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; color: var(--sub); }
  .xl .dh b { color: #fff; font-family: var(--display); font-size: 15px; letter-spacing: 0; text-transform: none; }
  .xl .dh.today b { color: #d5f8a0; }
  .xc { position: relative; margin-bottom: 10px; border-radius: 20px; overflow: hidden; isolation: isolate; touch-action: pan-y; }
  .xc .in { position: relative; display: flex; align-items: center; gap: 14px; padding: 14px 16px; min-height: 76px; background: #1b1b1b; border-radius: inherit; }
  .xc .tm { font-family: var(--display); font-weight: 800; color: #fff; line-height: .9; letter-spacing: -.03em; font-variant-numeric: tabular-nums; }
  .xc .tm small { font-size: .38em; letter-spacing: 0; margin-left: 3px; color: #d5f8a0; font-weight: 800; }
  .xc .nm { font-weight: 700; font-size: 15.5px; color: #fff; }
  .xc .sub { display: flex; gap: 10px; color: var(--sub); font-size: 12.5px; font-weight: 600; margin-top: 3px; }
  .xc .sub { overflow: hidden; } .xc .sub span { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
  .xc .mid { flex: 1; min-width: 0; }
  .xc .chip { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: rgba(213,248,160,.14); color: #d5f8a0; flex: none; }
  .xc.info .chip { background: rgba(255,255,255,.08); color: var(--muted); }
  .grain::after { content: ""; position: absolute; inset: 0; z-index: 0; pointer-events: none; background: var(--grain); background-size: var(--grain-size, 128px); mix-blend-mode: soft-light; opacity: .5; border-radius: inherit; }
  .xc .in > * { position: relative; z-index: 1; }
  /* A: big time, line texture, lime edge */
  .oA .xc .in { background: repeating-linear-gradient(0deg, rgba(255,255,255,.035) 0 1px, transparent 1px 5px), linear-gradient(100deg, #222 0%, #191919 100%); box-shadow: inset 3px 0 0 #d5f8a0; }
  .oA .xc.info .in { box-shadow: inset 3px 0 0 #555; }
  .oA .xc .tm { font-size: 38px; min-width: 112px; }
  /* B: the alarm's sound gradient */
  .oB .xc .in { background: linear-gradient(90deg, rgba(10,10,10,.82) 0%, rgba(10,10,10,.55) 55%, rgba(10,10,10,.1) 100%), var(--g); min-height: 84px; }
  .oB .xc .tm { font-size: 40px; min-width: 116px; text-shadow: 0 2px 14px rgba(0,0,0,.4); }
  .oB .xc .chip { background: rgba(255,255,255,.18); color: #fff; -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); }
  .oB .xc .sub { color: rgba(255,255,255,.75); }
  /* C: timeline */
  .oC .xc { overflow: visible; margin-left: 0; }
  .oC .xc .in { background: none; padding: 6px 0; gap: 0; align-items: stretch; }
  .oC .xc .tcol { width: 104px; flex: none; text-align: right; padding: 12px 14px 0 0; }
  .oC .xc .tm { font-size: 30px; }
  .oC .xc .rail { width: 28px; flex: none; position: relative; display: grid; justify-items: center; }
  .oC .xc .rail::before { content: ""; position: absolute; top: -10px; bottom: -16px; width: 2px; background: repeating-linear-gradient(180deg, rgba(255,255,255,.22) 0 3px, transparent 3px 7px); }
  .oC .xc .node { position: relative; margin-top: 12px; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; background: #d5f8a0; color: #111; box-shadow: 0 0 0 4px #121212, 0 0 18px rgba(213,248,160,.4); }
  .oC .xc.info .node { background: #3a3a3a; color: #bbb; box-shadow: 0 0 0 4px #121212; }
  .oC .xc .card { flex: 1; margin-left: 12px; padding: 12px 14px; border-radius: 16px; background: linear-gradient(160deg, #222, #181818); position: relative; overflow: hidden; }
  /* D: LED time, countdown, people */
  .oD .xc .in { background: radial-gradient(120% 140% at 0% 0%, rgba(213,248,160,.12), transparent 55%), #161616; flex-wrap: wrap; row-gap: 8px; box-shadow: inset 0 0 0 1px rgba(255,255,255,.07); }
  .oD .xc .led { flex: none; } .oD .xc .led svg { display: block; }
  .oD .xc .kk { font-size: 11px; font-weight: 800; letter-spacing: .08em; color: #d5f8a0; text-transform: uppercase; }
  .oD .xc.info .kk { color: var(--muted); }
  .oD .xc .avs { display: flex; } .oD .xc .avs i { width: 22px; height: 22px; margin-left: -6px; border-radius: 50%; background: #333; box-shadow: 0 0 0 2px #161616; font: 700 9px/22px system-ui; font-style: normal; text-align: center; color: #ddd; }
  /* hold menu: lighter blur */
  .xblur { position: absolute; inset: 0; z-index: 30; background: rgba(0,0,0,.42); -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); animation: scFade .25s both; }
  .xlift { position: absolute; z-index: 31; transform: scale(1.03); box-shadow: 0 24px 60px rgba(0,0,0,.6); }
  /* swipe to delete layers */
  .xc .bk { position: absolute; inset: 0; z-index: -1; display: flex; align-items: center; justify-content: flex-end; padding-right: 24px; color: #fff; background: #3a1414; border-radius: inherit; }
  .xc .bk .db { height: calc(100% - 12px); padding: 0 18px; border-radius: 14px; background: #ff453a; display: flex; align-items: center; gap: 6px; font-weight: 800; font-size: 15px; }
  .xc .bk .tb { width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; background: rgba(255,69,58,.35); transition: background .15s, transform .2s cubic-bezier(.3,1.6,.5,1); }
  .xc .bk.hot { background: #ff453a; } .xc .bk.hot .tb { background: rgba(0,0,0,.18); transform: scale(1.15); }
  .undo { display: flex; align-items: center; justify-content: space-between; height: 52px; margin-bottom: 10px; padding: 0 18px; border-radius: 16px; background: #2a1515; color: #ffb4ae; font-weight: 700; font-size: 14.5px; overflow: hidden; }
  .undo b { color: #fff; }`;
  document.head.append(css);
  const fmt = (a) => { const h = a.hour % 12 || 12; return [`${h}:${String(a.minute).padStart(2, "0")}`, a.hour >= 12 ? "PM" : "AM"]; };
  const ymd = (d) => d.toISOString().slice(0, 10);
  window.buildList = (opt) => {
    const ag = $(".sc-ag"); if (!ag) return false;
    const alarms = CQ.st.alarms, people = CQ.members();
    const t0 = new Date(); t0.setHours(12, 0, 0, 0);
    let html = "";
    for (let i = 0; i < 7; i++) {
      const d = new Date(t0); d.setDate(d.getDate() + i); const k = ymd(d);
      const list = alarms.filter((a) => (a.days?.length ? a.days.includes(d.getDay()) : (a.dates || []).includes(k))).sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
      if (!list.length) continue;
      const lab = i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString("en-US", { weekday: "long" });
      html += `<p class="dh${i === 0 ? " today" : ""}"><b>${lab}</b>${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p>`;
      html += list.map((a) => card(opt, a, i, people)).join("");
    }
    ag.innerHTML = `<div class="xl o${opt}">${html}</div>`;
    return true;
  };
  function card(opt, a, dayOff, people) {
    const [t, ap] = fmt(a), info = !a.rings, [ti] = tod(a.hour), snd = (a.sound || "").split(":")[1] || "bell";
    const sub = `<div class="sub">${a.location ? `<span>${I.pin}${a.location}</span>` : ""}<span>${I.ppl}${people.length}</span></div>`;
    const cls = `xc${info ? " info" : ""}`;
    const nm = `<div class="nm">${a.title}</div>`;
    if (opt === "A") return `<div class="${cls}" data-xc="${a.id}"><div class="in grain"><div class="tm">${t}<small>${ap}</small></div><div class="mid">${nm}${sub}</div><span class="chip">${info ? I.off : I.bell}</span></div></div>`;
    if (opt === "B") return `<div class="${cls}" data-xc="${a.id}" style="--g:${info ? "linear-gradient(90deg,#333,#222)" : GR[snd] || GR.bell}"><div class="in grain"><div class="tm">${t}<small>${ap}</small></div><div class="mid">${nm}${sub}</div><span class="chip">${info ? I.off : I.bell}</span></div></div>`;
    if (opt === "C") return `<div class="${cls}" data-xc="${a.id}"><div class="in"><div class="tcol"><div class="tm">${t}<small>${ap}</small></div></div><div class="rail"><span class="node">${I[ti]}</span></div><div class="card grain">${nm}${sub}</div></div></div>`;
    const mins = Math.round(((dayOff * 24 + a.hour) * 60 + a.minute - (new Date().getHours() * 60 + new Date().getMinutes())));
    const left = mins > 0 ? `In ${Math.floor(mins / 60)}h ${mins % 60}m` : "Earlier";
    const avs = people.slice(0, 4).map((m) => `<i>${(m.first[0] + m.last[0]).toUpperCase()}</i>`).join("");
    return `<div class="${cls}" data-xc="${a.id}"><div class="in grain"><span class="led">${CQ.led(t.padStart(5, " ").trim(), 3.2, 1.3)}</span><div class="mid"><div class="kk">${ap} · ${info ? "Reminder" : left}</div>${nm}<div class="sub">${a.location ? `<span>${I.pin}${a.location}</span>` : ""}</div></div><span class="avs">${avs}</span></div></div>`;
  }
  window.holdMenu = (i) => {
    const scr = $(".screen.main"), c = $$(".xc")[i], or = scr.getBoundingClientRect(), rr = c.getBoundingClientRect();
    const blur = document.createElement("div"); blur.className = "xblur";
    const lift = c.cloneNode(true); lift.classList.add("xlift"); Object.assign(lift.style, { top: rr.top - or.top + "px", left: rr.left - or.left + "px", width: rr.width + "px", margin: 0 });
    const m = document.createElement("div"); m.className = "sc-menu"; m.style.zIndex = 31;
    m.innerHTML = `<button>Edit${I.pen}</button><button>Pause this day${I.pause}</button><button class="red">Delete${I.trash.replace(/22/g, "18")}</button>`;
    Object.assign(m.style, { left: rr.left - or.left + "px", top: rr.bottom - or.top + 12 + "px" });
    scr.append(blur, lift, m);
  };
  // ---- swipe to delete: a scripted finger drives each style ----
  const anim = (el, kf, o) => el.animate(kf, { fill: "forwards", easing: "cubic-bezier(.2,.8,.2,1)", ...o }).finished;
  const collapse = async (el) => { el.style.overflow = "hidden"; const h = el.offsetHeight; await el.animate([{ height: h + "px", marginBottom: "10px", opacity: 1 }, { height: "0px", marginBottom: "0px", opacity: 0 }], { duration: 320, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }).finished; el.remove(); };
  const fingerAt = (x, y) => { const d = document.createElement("i"); d.className = "fdot"; d.style.left = x + "px"; d.style.top = y + "px"; document.body.append(d); return d; };
  const drive = (c, dot, from, to, ms, onMove) => new Promise((res) => { const inn = $(".in", c), r = c.getBoundingClientRect(), y = r.top + r.height / 2, x0 = r.right - 40; const t0 = performance.now();
    const f = (t) => { const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, x = from + (to - from) * e; inn.style.transform = `translateX(${x}px)`; dot.style.left = x0 + x + "px"; dot.style.top = y + "px"; onMove?.(x); if (k < 1) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  window.swipeDel = async (style, i) => {
    const c = $$(".xc")[i], r = c.getBoundingClientRect(), W = r.width, inn = $(".in", c);
    const bk = document.createElement("div"); bk.className = "bk";
    if (style === 1) bk.innerHTML = `<span class="db">${I.trash.replace(/22/g, "18")}Delete</span>`, bk.style.background = "#1a1a1a";
    else bk.innerHTML = `<span class="tb">${I.trash}</span>`;
    c.prepend(bk);
    const dot = fingerAt(r.right - 40, r.top + r.height / 2); await new Promise((s) => setTimeout(s, 250));
    if (style === 1) { // iOS: reveal a button, then tap it
      await drive(c, dot, 0, -122, 420); dot.remove(); await new Promise((s) => setTimeout(s, 700));
      const db = $(".db", bk).getBoundingClientRect(); const t = fingerAt(db.left + db.width / 2, db.top + db.height / 2); t.className = "tapdot"; setTimeout(() => t.remove(), 600);
      await new Promise((s) => setTimeout(s, 220)); await anim(inn, [{ transform: "translateX(-122px)" }, { transform: `translateX(${-W}px)` }], { duration: 260 }); await collapse(c);
    } else if (style === 2) { // full swipe: the trash grows, goes hot past halfway, flies off
      const tb = $(".tb", bk); await drive(c, dot, 0, -W * 0.62, 700, (x) => { const k = Math.min(1, -x / (W * .5)); tb.style.transform = `scale(${.6 + .5 * k})`; bk.classList.toggle("hot", -x > W * .5); });
      dot.remove(); await anim(inn, [{ transform: `translateX(${-W * .62}px)` }, { transform: `translateX(${-W - 20}px)` }], { duration: 220 }); await collapse(c);
    } else { // swipe away, leave an Undo row for a moment
      await drive(c, dot, 0, -W * 0.45, 420); dot.remove(); await anim(inn, [{ transform: `translateX(${-W * .45}px)` }, { transform: `translateX(${-W - 20}px)` }], { duration: 220 });
      const u = document.createElement("div"); u.className = "undo"; u.innerHTML = `<span>Morning PT deleted</span><b>Undo</b>`; c.replaceWith(u);
      u.animate([{ height: r.height + "px", opacity: .3 }, { height: "52px", opacity: 1 }], { duration: 300, easing: "cubic-bezier(.2,.8,.2,1)" });
      await new Promise((s) => setTimeout(s, 2200)); await collapse(u);
    }
  };
})();
