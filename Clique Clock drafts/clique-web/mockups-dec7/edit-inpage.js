// Turns the real quick-edit sheet into the round 2 edit page: two boxes of rows, then the 3 x 2 sound pages.
(() => {
  const chev = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="opacity:.5;flex:none"><path d="m9 6 6 6-6 6"/></svg>';
  const pin = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#d5f8a0" stroke-width="2" stroke-linecap="round" style="flex:none"><path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>';
  const css = document.createElement("style");
  css.textContent = `
  .cqe .eb { margin-top: 12px; }
  .cqe .eb .fval b { color: #fff; font-weight: 700; }
  .cqe .eshd { display: flex; justify-content: space-between; align-items: baseline; margin: 22px 4px 10px; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--sub); font-weight: 700; }
  .cqe .eshd b { text-transform: none; letter-spacing: 0; font-size: 15px; color: #fff; font-family: var(--display); }
  .cqe .snd.x { height: auto; max-height: 88%; }
  .cqe .snd.x .xb { padding: 6px 20px 26px; overflow: auto; }
  .cqe .xal .tw { margin-top: 6px; } .cqe .xal .ap { display: none; }
  .xap { position: relative; display: grid; grid-template-columns: 1fr 1fr; height: 96px; margin: 8px -20px -26px; isolation: isolate; align-items: center; }
  .xap::before, .xap::after { content: ""; position: absolute; inset: 0; z-index: -1; }
  .xap::before { background: linear-gradient(90deg, rgba(213,248,160,.95), rgba(190,240,190,.55) 38%, rgba(124,214,255,.10) 85%); transition: background .5s ease; }
  .xap.pm::before { background: linear-gradient(90deg, rgba(213,248,160,.10) 15%, rgba(150,225,230,.55) 62%, rgba(124,214,255,.95)); }
  .xap::after { background: var(--grain); background-size: var(--grain-size, 128px); mix-blend-mode: soft-light; opacity: .4; }
  .xap button { justify-self: center; width: 112px; height: 54px; border-radius: 27px; font-family: var(--display); font-size: 24px; font-weight: 800; color: rgba(255,255,255,.55); }
  .xap button.on { color: #fff; box-shadow: inset 0 0 0 2px #fff; }
  .cqe .xda .seg { margin: 4px 0 14px; }
  .cqe .snd.xlo { --kb: 336px; height: auto; max-height: calc(100% - 40px); }
  .cqe .snd.x.xlo .xb { padding: 4px 16px calc(var(--kb) + 10px); }
  .lfield { display: flex; align-items: center; gap: 10px; height: 52px; padding: 0 14px; border-radius: 14px; background: rgba(255,255,255,.09); }
  .lfield input { all: unset; flex: 1; height: 100%; caret-color: #d5f8a0; min-width: 0; font-size: 17px; font-weight: 600; background: none; border: 0; color: #fff; outline: none; }
  .lfield input:focus, .lfield input:focus-visible { outline: none !important; box-shadow: none !important; } .lfield:focus-within { box-shadow: inset 0 0 0 1.5px rgba(213,248,160,.7); }
  .lsug { margin-top: 8px; min-height: 236px; }
  .lsug .sg { display: flex; gap: 12px; align-items: center; width: 100%; padding: 11px 6px; text-align: left; border-bottom: 1px solid var(--line); animation: sugIn .28s cubic-bezier(.2,.8,.2,1) both; }
  .lsug .sg b { display: block; font-size: 16px; } .lsug .sg small { color: var(--sub); font-size: 13px; } .lsug .sg u { text-decoration: none; color: #d5f8a0; }
  .lsug .hint { color: var(--muted); font-size: 14px; padding: 14px 6px; }
  @keyframes sugIn { from { opacity: 0; transform: translateY(6px); } }
  .kb { position: absolute; left: 0; right: 0; bottom: 0; height: var(--kb); border-top: 1.5px dashed rgba(255,255,255,.25); display: grid; place-items: center; color: rgba(255,255,255,.35); font-size: 13px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; pointer-events: none; background: rgba(0,0,0,.25); }`;
  document.head.append(css);
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const hd = (t, act) => `<div class="snd-hd"><div class="grab"></div><div class="snd-bar"><span></span><b class="display">${t}</b><button class="done press" data-x="${act}">Done</button></div></div>`;
  const fmtTime = (L) => { const h = +$('[data-w="h"]', L).getAttribute("aria-valuenow"), m = +$('[data-w="m"]', L).getAttribute("aria-valuenow"), pm = $('.ap [data-ap="1"]', L).classList.contains("on"); return `${h || 12}:${String(m).padStart(2, "0")} ${pm ? "PM" : "AM"}`; };
  const fmtDate = (L) => { const seg = $('[data-seg="rmode"] .on', L)?.dataset.rmode;
    if (seg === "rep") { const on = $$(".wdays .day.on", L).map((b) => b.getAttribute("aria-label").slice(0, 3)); if (on.join() === "Mon,Tue,Wed,Thu,Fri") return "Weekdays"; if (on.length === 7) return "Every day"; return on.join(", ") || "Pick a day"; }
    const d = $$("[data-cg] button.on", L).map((b) => b.textContent.trim()); return d.length ? `${$("[data-cml]", L).textContent.split(" ")[0].slice(0, 3)} ${d.join(", ")}` : "Pick a day"; };
  const SUG = { Rec: [["Rec Center", "Ambler Student Rec Center, Campus"], ["Rec Fields", "Shenk Sports Complex"], ["Recreation Center", "W 6th St"], ["Recovery Lab", "Robinson Center"]] };
  window.buildEdit = () => {
    const L = $(".cqe.quick"), body = $(".qs-body", L);
    const tw = $(".tw", L), seg = $('[data-seg="rmode"]', L), once = $('[data-pn="once"]', L), rep = $('[data-pn="rep"]', L), err = $('[data-err="day"]', L);
    const nameRow = $('[data-in="title"]', L).closest(".frow"), locIn = $('[data-in="loc"]', L), rf = $("[data-rfrow]", L), sgw = $(".sgw", L), del = $(".del", L);
    const b1 = document.createElement("div"); b1.className = "grp dbox eb";
    b1.innerHTML = `<button class="frow press" data-x="alarm"><span class="flab">Alarm</span><span class="fval"><b data-v="alarm">${fmtTime(L)}</b>${chev}</span></button>
      <button class="frow press" data-x="date"><span class="flab">Date</span><span class="fval"><b data-v="date">${fmtDate(L)}</b>${chev}</span></button>`;
    const b2 = document.createElement("div"); b2.className = "grp dbox eb";
    const lr = document.createElement("button"); lr.className = "frow press"; lr.dataset.x = "loc";
    lr.innerHTML = `<span class="flab">Location</span><span class="fval"><b data-v="loc" style="color:var(--muted);font-weight:500">Add</b>${chev}</span>`;
    b2.append(nameRow, lr, rf);
    const shd = $(".shd", sgw); shd.className = "eshd";
    body.innerHTML = ""; body.append(b1, b2, sgw); if (del) body.append(del);
    window.W = SP(L, 6);
    const mk = (cls, title, act, inner) => { const s = document.createElement("div"); s.className = `snd glass x ${cls}`; s.inert = true; s.innerHTML = hd(title, act) + `<div class="xb">${inner}</div>`; L.append(s); return s; };
    const al = mk("xal", "Alarm", "alok", ""); $(".xb", al).append(tw);
    $(".xb", al).insertAdjacentHTML("beforeend", `<div class="xap"><button data-xap="0">AM</button><button data-xap="1">PM</button></div>`);
    const syncAp = () => { const pm = $('.ap [data-ap="1"]', L).classList.contains("on"); $(".xap", al).classList.toggle("pm", pm); $$("[data-xap]", al).forEach((b) => b.classList.toggle("on", +b.dataset.xap === (pm ? 1 : 0))); }; syncAp();
    const da = mk("xda", "Date", "daok", ""); $(".xb", da).append(seg, once, rep, err);
    const lo = mk("xlo", "Location", "lock", `<div class="lfield">${pin}<input data-li placeholder="Search places" autocomplete="off"></div><div class="lsug"><p class="hint">Type a gym, field or building.</p></div><div class="kb">Keyboard</div>`);
    const scrim = $(".scrim", L);
    const open = (s, on) => { s.inert = !on; s.classList.toggle("show", on); scrim.classList.toggle("show", on); };
    const li = $("[data-li]", lo);
    li.addEventListener("input", () => { const q = li.value.trim(), box = $(".lsug", lo);
      if (q.length < 3) return (box.innerHTML = `<p class="hint">Type a gym, field or building.</p>`);
      const res = SUG[q.slice(0, 3)] || [];
      box.innerHTML = res.map(([n, a], i) => `<button class="sg" data-pick="${n}" style="animation-delay:${i * 40}ms">${pin}<span><b><u>${n.slice(0, q.length)}</u>${n.slice(q.length)}</b><small>${a}</small></span></button>`).join(""); });
    L.addEventListener("click", (e) => {
      const t = e.target.closest("[data-x],[data-xap],[data-pick]"); if (!t) return; e.stopPropagation();
      if (t.dataset.xap) { $(`.ap [data-ap="${t.dataset.xap}"]`, L).click(); return setTimeout(syncAp, 30); }
      if (t.dataset.pick) { const v = $('[data-v="loc"]', L); v.textContent = t.dataset.pick; v.style.cssText = ""; locIn.value = t.dataset.pick; return open(lo, false); }
      const x = t.dataset.x;
      if (x === "alarm") open(al, true); if (x === "alok") { $('[data-v="alarm"]', L).textContent = fmtTime(L); open(al, false); }
      if (x === "date") open(da, true); if (x === "daok") { $('[data-v="date"]', L).textContent = fmtDate(L); open(da, false); }
      if (x === "loc") { open(lo, true); setTimeout(() => li.focus(), 350); } if (x === "lock") open(lo, false);
    }, true);
    return true;
  };
})();
