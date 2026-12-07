// In-page helpers for the round 2 mockups (runs inside the real app page).
(() => {
  const S = (d) => `<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  // Page 2 / 3 sounds: [name, icon, gradient, blur, motion]
  const NEW = {
    rooster: ["Rooster", S('<path d="M8 20h7M10 20l.6-3.2M13.6 20l-.6-3.2"/><path d="M7 12.5C7 9 9 7 11.5 7c.4-1.6 2.4-2.2 3.2-.8.9-.8 2.5-.2 2.2 1.2l2.1 1.1-2 1c.5 4.2-1.9 7-5.7 7H10c-2 0-3-1.6-3-4z"/><circle cx="15" cy="9.3" r=".7" fill="currentColor" stroke="none"/>'), "radial-gradient(60% 50% at 20% 10%, #ffd166, transparent 70%), linear-gradient(140deg, #ff8c42 0%, #e63946 48%, #5c0a1f 100%)", 3, "bob"],
    drumline: ["Drumline", S('<ellipse cx="12" cy="13" rx="7" ry="2.6"/><path d="M5 13v4.4c0 1.5 3.1 2.6 7 2.6s7-1.1 7-2.6V13"/><path class="stk l" d="M7.5 4.5 11 11"/><path class="stk r" d="M16.5 4.5 13 11"/>'), "conic-gradient(from 200deg at 60% 60%, #ff4d6d, #3a0ca3 40%, #4361ee 65%, #ff4d6d)", 10, "drum"],
    whistle: ["Whistle", S('<path d="M3.5 13.5a5 5 0 1 0 10 0h6.5V9.5H8.5a5 5 0 0 0-5 4z"/><circle cx="8.5" cy="13.5" r="1.6"/><path class="puff" d="M20 6.5l1.8-1.8M21.5 9.5h1.5"/>'), "linear-gradient(165deg, #e9fff9 0%, #8ee3ef 30%, #1d7f9e 70%, #072f3d 100%)", 4, "shake"],
    gong: ["Gong", S('<path d="M4 3.5h16M7.5 3.5v3M16.5 3.5v3"/><g class="g"><circle cx="12" cy="13.5" r="6.3"/><circle cx="12" cy="13.5" r="2.2"/></g>'), "radial-gradient(55% 55% at 50% 42%, #ffe8a3 0%, #e0a526 32%, #8a5300 62%, #241400 100%)", 2, "gong"],
    trumpet: ["Trumpet", S('<path d="M3 10.5h10.5L19 6v12l-5.5-4.5H3z"/><path d="M6.5 10.5V8M9.5 10.5V8"/><path class="nt" d="M21 4.5v2.5"/>'), "linear-gradient(120deg, #fff3b0 0%, #f4a261 34%, #e76f51 64%, #5e1a3a 100%)", 5, "pulse"],
    coach: ["Coach Call", S('<path d="M3 10v4l11 5V5z"/><path d="M14 9h1.5a3 3 0 0 1 0 6H14M6 14.5l1 4.5h3l-1-3.6"/>'), "linear-gradient(180deg, #00f5d4 0%, #00bbf9 38%, #3a0ca3 100%)", 6, "wiggle"],
    lofi: ["Lo-fi", S('<g class="vin"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.6"/><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5"/></g>'), "radial-gradient(45% 40% at 28% 26%, #ffc8dd, transparent 70%), linear-gradient(145deg, #cdb4db 0%, #a2d2ff 48%, #3d348b 100%)", 8, "spin"],
    birds: ["Birdsong", S('<path d="M4 15.5c3 0 5-2 6-5 1-3 4-4.2 6-3.2l3 1.2-3 1c0 5-4 8-9 8H4z"/><path d="M10.5 18.5 9.8 21M13.5 18l.7 2.5"/><path class="nt" d="M20 3v3.2a1.2 1.2 0 1 1-1-1.2"/>'), "radial-gradient(50% 45% at 78% 22%, #fdffb6, transparent 70%), linear-gradient(160deg, #caffbf 0%, #6ee7d8 45%, #14532d 100%)", 5, "hop"],
  };
  const css = document.createElement("style");
  css.textContent = `
  .spages { display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; margin: 0 -22px; padding: 0 22px; scroll-padding: 0 22px; gap: 44px; }
  .spages::-webkit-scrollbar { display: none; }
  .spages .sgrid { flex: 0 0 100%; scroll-snap-align: start; }
  .sdots { display: flex; justify-content: center; gap: 7px; margin: 14px 0 2px; }
  .sdots i { width: 7px; height: 7px; border-radius: 4px; background: rgba(255,255,255,.3); transition: width .3s, background .3s; }
  .sdots i.on { background: #fff; width: 20px; }
  .stile .tic svg { transform-box: fill-box; }
  .stile.mvp.mv-bob .tic svg { transform-origin: 50% 90%; animation: mvBob .38s ease-in-out 3; }
  @keyframes mvBob { 50% { transform: rotate(-14deg) translateY(-1px); } }
  .stile.mvp.mv-drum .stk { transform-box: fill-box; animation: mvHit .18s ease-in-out 6 alternate; }
  .stile.mvp.mv-drum .stk.l { transform-origin: 0% 0%; } .stile.mvp.mv-drum .stk.r { transform-origin: 100% 0%; animation-delay: .09s; }
  @keyframes mvHit { to { transform: rotate(16deg); } }
  .stile.mvp.mv-drum .stk.r { animation-name: mvHitR; } @keyframes mvHitR { to { transform: rotate(-16deg); } }
  .stile.mvp.mv-shake .tic svg { animation: mvShake .12s linear 7; }
  @keyframes mvShake { 25% { transform: translateX(-1.5px) rotate(-4deg); } 75% { transform: translateX(1.5px) rotate(4deg); } }
  .stile .puff, .stile .nt { opacity: .35; }
  .stile.mvp .puff, .stile.mvp .nt { animation: mvPuff .9s ease-out 1 both; }
  @keyframes mvPuff { 0% { opacity: 0; transform: translate(-3px, 3px); } 40% { opacity: 1; } 100% { opacity: .35; transform: none; } }
  .stile.mvp.mv-gong .g { transform-origin: 50% 0%; animation: mvGong 1.1s cubic-bezier(.3,1.6,.5,1) 1; }
  @keyframes mvGong { 20% { transform: rotate(14deg); } 45% { transform: rotate(-9deg); } 70% { transform: rotate(4deg); } }
  .stile.mvp.mv-pulse .tic svg { animation: mvPulse .3s ease-out 3; }
  @keyframes mvPulse { 50% { transform: scale(1.18); } }
  .stile.mvp.mv-wiggle .tic svg { transform-origin: 30% 50%; animation: mvWig .16s ease-in-out 6 alternate; }
  @keyframes mvWig { from { transform: rotate(-8deg); } to { transform: rotate(8deg) scale(1.08); } }
  .stile.mvp.mv-spin .vin { transform-origin: 50% 50%; animation: mvSpin 1.2s cubic-bezier(.3,.7,.4,1) 1; }
  @keyframes mvSpin { to { transform: rotate(540deg); } }
  .stile.mvp.mv-hop .tic svg { animation: mvHop .32s ease-out 3; }
  @keyframes mvHop { 50% { transform: translateY(-4px) rotate(-6deg); } }
  /* Silent: same box as every other tile */
  .fdot { position: fixed; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%; background: rgba(255,255,255,.28); border: 2px solid rgba(255,255,255,.75); pointer-events: none; z-index: 99999; }`;
  document.head.append(css);
  const tileNew = (id) => { const [n, ic, bg, blur, mv] = NEW[id];
    return `<button class="stile new mv-${mv}" role="radio" aria-checked="false" data-new="${id}"><span class="tbg" style="background:${bg};filter:blur(${blur}px) saturate(1.15)"></span><span class="tgr"></span><span class="tic">${ic}</span><span class="tnm">${n}</span></button>`; };
  // build the sound pages inside root (an editor .cqe). per: tiles per page (9 or 6); order lists ids.
  window.SP = (root, per) => {
    const L = root, old = L.querySelector(".sgrid"), sil = L.querySelector(".stile.silent");
    const real = (id) => L.querySelector(`[data-tile="${id}"]`);
    // Silent becomes a normal tile, built like Your own
    const s2 = document.createElement("button"); s2.className = "stile own"; s2.setAttribute("role", "radio"); s2.dataset.tile = "silent";
    s2.innerHTML = `<span class="tic">${sil.querySelector(".tic").innerHTML.replace('width="24" height="24"', 'width="30" height="30"')}</span><span class="tnm">Silent</span>`;
    sil.remove();
    const ORDER = per === 9
      ? ["bell", "marimba", "radar", "buzzer", "stadium", "airhorn", "chimes", "silent", "own", "sunrise", "rooster", "drumline", "whistle", "gong", "trumpet", "coach", "lofi", "birds"]
      : ["bell", "marimba", "radar", "buzzer", "silent", "own", "stadium", "airhorn", "chimes", "sunrise", "rooster", "drumline", "whistle", "gong", "trumpet", "coach", "lofi", "birds"];
    const wrap = document.createElement("div"); wrap.className = "spages"; old.before(wrap);
    for (let i = 0; i < ORDER.length; i += per) {
      const g = document.createElement("div"); g.className = "sgrid"; g.setAttribute("role", "radiogroup");
      ORDER.slice(i, i + per).forEach((id) => { if (id === "silent") g.append(s2); else if (NEW[id]) g.insertAdjacentHTML("beforeend", tileNew(id)); else g.append(real(id)); });
      wrap.append(g);
    }
    old.remove();
    const n = Math.ceil(ORDER.length / per);
    wrap.insertAdjacentHTML("afterend", `<div class="sdots">${"<i></i>".repeat(n)}</div>`);
    const dots = () => { const i = Math.round(wrap.scrollLeft / (wrap.clientWidth - 44 + 44)); L.querySelectorAll(".sdots i").forEach((d, j) => d.classList.toggle("on", i === j)); };
    wrap.addEventListener("scroll", dots); dots();
    // new tiles: select + play (the real picker only knows the first 9)
    wrap.addEventListener("click", (e) => { const t = e.target.closest("[data-new]"); if (!t) return; e.stopPropagation();
      L.querySelectorAll(".stile").forEach((x) => { x.classList.remove("sel"); x.querySelector(".tck")?.remove(); });
      t.classList.add("sel"); t.insertAdjacentHTML("beforeend", `<span class="tck" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5 9.5 17 19 7.5"/></svg></span>`);
      const lab = L.querySelector("[data-snd]"); if (lab) lab.textContent = NEW[t.dataset.new][0];
      play(t); }, true);
    return wrap;
  };
  const play = (t) => { t.classList.remove("mvp"); void t.offsetWidth; t.classList.add("mvp"); };
  window.playPage = (wrap, i) => [...wrap.children[i].querySelectorAll(".stile.new")].forEach((t, k) => setTimeout(() => play(t), k * 160));
  // a finger that slides across the screen (for scripted swipes)
  window.finger = (x1, y1, x2, y2, ms) => new Promise((res) => { const d = document.createElement("i"); d.className = "fdot"; document.body.append(d);
    const t0 = performance.now(); const f = (t) => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 2); d.style.left = x1 + (x2 - x1) * e + "px"; d.style.top = y1 + (y2 - y1) * e + "px"; if (k < 1) requestAnimationFrame(f); else { d.animate([{ opacity: 1 }, { opacity: 0 }], 250).onfinish = () => { d.remove(); res(); }; } }; requestAnimationFrame(f); });
  window.swipePages = async (wrap, to) => { const r = wrap.getBoundingClientRect(), y = r.top + r.height / 2, dir = to > Math.round(wrap.scrollLeft / wrap.clientWidth) ? 1 : -1;
    const f = finger(r.left + r.width * (dir > 0 ? .8 : .2), y, r.left + r.width * (dir > 0 ? .2 : .8), y, 380);
    wrap.scrollTo({ left: to * (wrap.scrollWidth / wrap.children.length), behavior: "smooth" }); await f; };
})();
