// Clique alarm editor, sound drawer and CQSounds (see V2-CONTRACT.md).
// Only defines window.CQEditor and window.CQSounds at load. window.CQ is created later by app.js,
// so everything here reads CQ at call time.
(() => {
"use strict";
const $ = (s, el) => el.querySelector(s), $$ = (s, el) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Plain-language error text: CQ.plain if the core has it, else our fallback (no raw server text).
const plain = (e, fallback) => (CQ.plain ? CQ.plain(e) : fallback);
const pad = (n) => String(n).padStart(2, "0");
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const teamId = () => CQ.st?.team?.id || CQ.team?.id;
const mmss = (s) => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
const svg = (d, s = 24, w = 1.9) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  up: svg(`<path d="M6 15l6-6 6 6"/>`, 20, 2.4), down: svg(`<path d="M6 9l6 6 6-6"/>`, 20, 2.4),
  chev: svg(`<path d="M9 5l7 7-7 7"/>`, 15, 2.2), left: svg(`<path d="M15 5l-7 7 7 7"/>`, 16, 2.2), right: svg(`<path d="M9 5l7 7-7 7"/>`, 16, 2.2),
  play: `<svg class="pl" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg><svg class="ps" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`,
  check: svg(`<path d="M5 12.5 10 17 19 7"/>`, 20, 2.6),
  mic: `<svg class="mc" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg><svg class="sq" width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="3"/></svg>`,
  bigcheck: `<svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#1d2a0c" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" d="M5 12.5 10 17 19 7"/></svg>`,
};

// ---------- dates ("YYYY-MM-DD" everywhere; string order = date order) ----------
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const parse = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = parse(k); d.setDate(d.getDate() + n); return CQ.ymd(d); };
const longDay = (k) => parse(k).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

// ---------- audio ----------
let AC = null;
const ac = () => { AC ||= new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); return AC; };
function tone(c, out, t, f, d, type, v) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
}
// The round 3 synth sounds, unchanged. [id, genre, name, sub, play(ctx, start, out)]
const SYNTH = [
  ["marimba", "Classic", "Marimba Bounce", "Warm wooden notes", (c, t, o) => [523, 659, 784, 1047, 784, 659, 784, 1047].forEach((f, i) => { tone(c, o, t + i * 0.15, f, 0.35, "sine", 0.35); tone(c, o, t + i * 0.15, f * 4, 0.06, "sine", 0.04); })],
  ["radar", "Classic", "Radar Ping", "Quick bright beeps", (c, t, o) => { for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) tone(c, o, t + r * 0.9 + i * 0.14, 1320, 0.09, "square", 0.1); }],
  ["buzzer", "Classic", "Buzzer", "Old school, hard to ignore", (c, t, o) => { for (let i = 0; i < 3; i++) tone(c, o, t + i * 0.55, 180, 0.38, "sawtooth", 0.16); }],
  ["stadium", "Hype", "Stadium Horn", "Big and brassy", (c, t, o) => [0, 0.8].forEach((s) => [233, 294, 349].forEach((f) => tone(c, o, t + s, f, 0.62, "sawtooth", 0.08)))],
  ["airhorn", "Hype", "Air Horn", "Three loud blasts", (c, t, o) => [0, 0.3, 0.6].forEach((s, i) => { const f = i === 2 ? 440 : 466, d = i === 2 ? 0.7 : 0.22; tone(c, o, t + s, f, d, "square", 0.08); tone(c, o, t + s, f * 1.5, d, "square", 0.04); })],
  ["chimes", "Chill", "Wind Chimes", "Soft and airy", (c, t, o) => [1568, 1760, 2093, 1319, 1760, 2349, 1568].forEach((f, i) => tone(c, o, t + i * 0.24, f, 1.2, "sine", 0.1))],
  ["sunrise", "Chill", "Sunrise", "A slow rising glow", (c, t, o) => [262, 330, 392, 523, 659, 784].forEach((f, i) => tone(c, o, t + i * 0.3, f, 0.9, "triangle", 0.15))],
];
const LIST = [{ ref: "default:bell", name: "Classic Bell", genre: "Classic", sub: "The original Clique ring" },
  ...SYNTH.map(([id, genre, name, sub]) => ({ ref: `default:${id}`, name, genre, sub }))];

// 16-bit mono PCM WAV
function wav(data, sr) {
  const v = new DataView(new ArrayBuffer(44 + data.length * 2));
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + data.length * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) v.setInt16(44 + i * 2, clamp(data[i], -1, 1) * 0x7fff, true);
  return new Blob([v], { type: "audio/wav" });
}
const dataURL = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });

// Team sound library (names for custom refs)
let lib = { team: null, list: [], p: null };
function loadLib() {
  const t = teamId(); if (!t) return Promise.resolve([]);
  if (lib.team !== t) lib = { team: t, list: [], p: CQ.rpc("cc_list_sounds", { p_team: t }).then((l) => (lib.list = l || [])).catch(() => lib.list) };
  return lib.p;
}

const urls = new Map(); // ref -> Promise<url>
async function makeURL(ref) {
  const [kind, id] = ref.split(":");
  if (kind === "custom") {
    const d = await CQ.rpc("cc_get_sound", { p_team: teamId(), p_sound: id });
    if (!d) throw new Error("Sound not found");
    return d;
  }
  const s = SYNTH.find((x) => x[0] === id);
  if (!s) return "ring.wav";
  const sr = 22050, c = new OfflineAudioContext(1, sr * 3, sr);
  s[4](c, 0.02, c.destination);
  return URL.createObjectURL(wav((await c.startRendering()).getChannelData(0), sr));
}

// One thing plays at a time: a preview <audio> or the custom player.
let cur = null;
function stop() {
  if (!cur) return; const c = cur; cur = null;
  clearTimeout(c.t); c.a?.pause(); c.btn?.classList.remove("playing"); c.off?.();
}
async function preview(ref, btn) {
  const same = cur && cur.ref === ref && cur.btn === btn; stop(); if (same) return;
  const me = (cur = { ref, btn, a: new Audio() });
  btn?.classList.add("playing");
  try { me.a.src = await CQSounds.url(ref); } catch { if (cur === me) stop(); CQ.toast("That sound didn't load. Try again."); return; }
  if (cur !== me) return;
  me.a.loop = ref === "default:bell"; // ring.wav is one second long
  me.a.onended = () => cur === me && stop();
  if (ref.startsWith("default:")) me.t = setTimeout(() => cur === me && stop(), 3000);
  me.a.play().catch(() => cur === me && stop());
}

const CQSounds = {
  list: LIST,
  name(ref) {
    const d = LIST.find((s) => s.ref === ref); if (d) return d.name;
    if (String(ref).startsWith("custom:")) { loadLib(); return lib.list.find((s) => `custom:${s.id}` === ref)?.name || "Your sound"; }
    return LIST[0].name;
  },
  url(ref) {
    ref ||= "default:bell";
    if (!urls.has(ref)) { const p = makeURL(ref); urls.set(ref, p); p.catch(() => urls.delete(ref)); }
    return urls.get(ref);
  },
  preview, stop,
};

// ---------- custom player: the waveform is the scrubber, with Photos-style trim handles ----------
const MAXC = 30, MINC = 1;
const players = new Set(); // live players; one resize handler redraws them all
addEventListener("resize", () => players.forEach((p) => p.draw()));
function makePlayer(host) {
  host.classList.add("cqp");
  host.innerHTML = `<div class="cqp-row"><button class="cqp-play" aria-label="Play">${IC.play}</button>
    <div class="cqp-wave" role="slider" tabindex="0" aria-label="Playback position">
      <canvas></canvas><i class="cqp-dim l"></i><i class="cqp-dim r"></i><i class="cqp-frame"></i><i class="cqp-head"></i>
      <span class="cqp-h l" role="slider" tabindex="0" aria-label="Clip start"></span><span class="cqp-h r" role="slider" tabindex="0" aria-label="Clip end"></span>
    </div></div><p class="cqp-time tnum"><span></span> / <b></b></p>`;
  const btn = $(".cqp-play", host), wave = $(".cqp-wave", host), cv = $("canvas", host), hl = $(".cqp-h.l", host), hr = $(".cqp-h.r", host);
  const P = { buf: null, dur: 1, a: 0, b: 1, pos: 0, src: null, peaks: null };
  const draw = () => {
    if (!P.buf) return;
    const W = wave.clientWidth, H = wave.clientHeight, dpr = devicePixelRatio || 1;
    if (!W) return;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); P.peaks = null; }
    const n = Math.floor(W / 4);
    if (!P.peaks) {
      const d = P.buf.getChannelData(0), step = Math.max(1, Math.floor(d.length / n)); P.peaks = [];
      for (let b = 0; b < n; b++) { let p = 0; for (let j = b * step; j < (b + 1) * step && j < d.length; j += 16) p = Math.max(p, Math.abs(d[j])); P.peaks.push(p); }
      P.max = Math.max(0.01, ...P.peaks);
    }
    const x = cv.getContext("2d"); x.clearRect(0, 0, cv.width, cv.height);
    P.peaks.forEach((p, b) => {
      const t = ((b + 0.5) / n) * P.dur, bh = Math.max(2, (p / P.max) * (H - 14)) * dpr;
      x.fillStyle = t >= P.a && t <= P.pos ? "#d5f8a0" : "rgba(255,255,255,.4)";
      x.fillRect((b * 4 + 1) * dpr, (H * dpr - bh) / 2, 2 * dpr, bh);
    });
    const fa = P.a / P.dur, fb = P.b / P.dur;
    $(".cqp-dim.l", host).style.transform = `scaleX(${fa})`;
    $(".cqp-dim.r", host).style.transform = `scaleX(${1 - fb})`;
    $(".cqp-frame", host).style.transform = `translateX(${fa * W}px) scaleX(${fb - fa})`;
    $(".cqp-head", host).style.transform = `translateX(${(P.pos / P.dur) * W}px)`;
    hl.style.transform = `translateX(${fa * W}px)`; hr.style.transform = `translateX(${fb * W}px)`;
    $(".cqp-time span", host).textContent = mmss(P.pos - P.a);
    $(".cqp-time b", host).textContent = mmss(Math.round(P.b - P.a));
    wave.setAttribute("aria-valuetext", `${mmss(P.pos - P.a)} of ${mmss(P.b - P.a)}`);
    hl.setAttribute("aria-valuetext", `Starts at ${mmss(P.a)}`); hr.setAttribute("aria-valuetext", `Ends at ${mmss(P.b)}, clip is ${Math.round(P.b - P.a)} seconds`);
  };
  P.pause = () => {
    if (!P.src) return;
    cancelAnimationFrame(P.raf); try { P.src.stop(); } catch {} P.src.disconnect(); P.src = null;
    btn.classList.remove("playing"); btn.setAttribute("aria-label", "Play");
    if (cur?.p === P) cur = null;
  };
  P.play = () => {
    stop(); cur = { p: P, off: P.pause };
    const c = ac(); if (P.pos >= P.b - 0.05) P.pos = P.a;
    const s = c.createBufferSource(); s.buffer = P.buf; s.connect(c.destination); s.start(0, P.pos, P.b - P.pos);
    P.src = s; const t0 = c.currentTime - P.pos;
    btn.classList.add("playing"); btn.setAttribute("aria-label", "Pause");
    const loop = () => {
      P.pos = Math.min(P.b, c.currentTime - t0);
      if (P.pos >= P.b - 0.01) { P.pause(); P.pos = P.a; return draw(); }
      draw(); P.raf = requestAnimationFrame(loop);
    };
    loop();
  };
  P.load = (buf) => {
    P.pause(); P.buf = buf; P.dur = buf.duration; P.a = 0; P.b = Math.min(MAXC, P.dur); P.pos = 0; P.peaks = null;
    host.hidden = false; requestAnimationFrame(draw);
  };
  P.reset = () => { P.pause(); P.buf = null; };
  P.clip = () => ({ buf: P.buf, a: P.a, b: P.b });
  btn.addEventListener("click", () => (P.src ? P.pause() : P.play()));

  const tAt = (e) => { const r = wave.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1) * P.dur; };
  // Trim handles: they stop at 30 s max / 1 s min, with a haptic tick when they hit a limit.
  const limit = (h, t) => (h === "l" ? [Math.max(0, P.b - MAXC), P.b - MINC] : [P.a + MINC, Math.min(P.dur, P.a + MAXC)]);
  const setEdge = (h, t, tick) => {
    const [lo, hi] = limit(h, t), v = clamp(t, lo, hi), hit = v !== t;
    if (hit && !P.hit && tick) CQ.haptic(); P.hit = hit;
    if (h === "l") { P.a = v; P.pos = v; } else { P.b = v; P.pos = clamp(P.pos, P.a, v); }
    draw();
  };
  [hl, hr].forEach((el) => {
    const h = el === hl ? "l" : "r";
    el.addEventListener("pointerdown", (e) => {
      e.stopPropagation(); P.pause(); el.setPointerCapture(e.pointerId); el.classList.add("drag");
      const r = wave.getBoundingClientRect(), edge = h === "l" ? P.a : P.b, off = e.clientX - (r.left + (edge / P.dur) * r.width);
      el.onpointermove = (ev) => setEdge(h, clamp((ev.clientX - off - r.left) / r.width, 0, 1) * P.dur, true);
    });
    const up = () => { el.onpointermove = null; el.classList.remove("drag"); P.hit = false; };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("keydown", (e) => {
      const d = { ArrowLeft: -0.5, ArrowRight: 0.5 }[e.key]; if (!d) return;
      e.preventDefault(); P.pause(); setEdge(h, (h === "l" ? P.a : P.b) + d, true);
    });
  });
  // Scrub: tap or drag on the waveform, inside the selection
  wave.addEventListener("pointerdown", (e) => {
    if (!P.buf || e.button) return;
    const was = !!P.src; P.pause(); wave.setPointerCapture(e.pointerId);
    const seek = (ev) => { P.pos = clamp(tAt(ev), P.a, P.b); draw(); };
    seek(e); wave.onpointermove = seek;
    wave.onpointerup = wave.onpointercancel = () => { wave.onpointermove = wave.onpointerup = wave.onpointercancel = null; if (was) P.play(); };
  });
  wave.addEventListener("keydown", (e) => {
    if (e.target !== wave) return;
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); P.pos = clamp(P.pos + d, P.a, P.b); if (P.src) P.play(); else draw(); }
    if (e.key === " ") { e.preventDefault(); P.src ? P.pause() : P.play(); }
  });
  P.draw = draw; players.add(P);
  return P;
}

// Trimmed selection -> mono 16 kHz 16-bit WAV data URL (30 s is about 1.28M chars)
async function encodeClip({ buf, a, b }) {
  const sr = 16000, d = b - a, c = new OfflineAudioContext(1, Math.ceil(d * sr), sr);
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = buf; s.connect(g); g.connect(c.destination);
  g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(1, 0.01); // tiny fades so the loop doesn't click
  g.gain.setValueAtTime(1, Math.max(0.01, d - 0.02)); g.gain.linearRampToValueAtTime(0, d);
  s.start(0, a, d);
  return dataURL(wav((await c.startRendering()).getChannelData(0), sr));
}

// ---------- LED wheel (round 3, unchanged behaviour) ----------
// Higher values sit above the centre. Content follows the finger 1:1, a flick carries on,
// releasing eases onto the nearest value. Tap a faded value to jump to it.
function makeWheel(host, o) {
  const pool = [...Array(7)].map(() => { const d = document.createElement("div"); d.className = "it"; host.append(d); return d; });
  const w = { pos: o.get(), raf: 0 };
  const rub = (p) => p;
  w.val = () => { const i = Math.round(w.pos); return ((i % o.n) + o.n) % o.n; };
  let lastI = Math.round(w.pos);
  const tick = () => { const i = Math.round(w.pos); if (i !== lastI) { lastI = i; CQ.haptic(); } };
  w.draw = () => {
    const base = Math.round(w.pos);
    pool.forEach((node, i) => {
      const idx = base + i - 3, d = idx - w.pos, ad = Math.abs(d), v = ((idx % o.n) + o.n) % o.n;
      if (ad > 2.6) { node.style.opacity = 0; node.dataset.v = ""; return; }
      if (node.dataset.v !== String(v)) { node.dataset.v = v; node.innerHTML = o.fmt(v); }
      node.style.transform = `translate(-50%,-50%) translate(${o.side * o.curve * d * d}px, ${-d * o.row}px) scale(${Math.max(0.38, 1 - 0.26 * ad)})`;
      node.style.opacity = Math.max(0, 1 - 0.3 * ad);
      node.classList.toggle("c", ad < 0.5);
    });
    host.setAttribute("aria-valuetext", o.label(w.val()));
    host.setAttribute("aria-valuenow", w.val());
  };
  w.commit = () => o.set(w.val());
  w.to = (t) => {
    cancelAnimationFrame(w.raf);
    if (CQ.RM) { w.pos = t; w.draw(); return w.commit(); }
    const step = () => {
      w.pos += (t - w.pos) * 0.2; tick();
      if (Math.abs(t - w.pos) < 0.004) { w.pos = t; w.draw(); return w.commit(); }
      w.draw(); w.raf = requestAnimationFrame(step);
    };
    step();
  };
  let g = null;
  host.addEventListener("pointerdown", (e) => {
    if (e.button) return; cancelAnimationFrame(w.raf);
    g = { y: e.clientY, p: w.pos, id: e.pointerId, ly: e.clientY, lt: e.timeStamp, v: 0, moved: false };
    try { host.setPointerCapture(e.pointerId); } catch {}
  });
  host.addEventListener("pointermove", (e) => {
    if (!g || g.id !== e.pointerId) return;
    const dy = e.clientY - g.y; if (Math.abs(dy) > 5) g.moved = true;
    g.v = (e.clientY - g.ly) / Math.max(1, e.timeStamp - g.lt); g.ly = e.clientY; g.lt = e.timeStamp;
    w.pos = rub(g.p + dy / o.row); w.draw(); tick();
  });
  const end = (e) => {
    if (!g || g.id !== e.pointerId) return; const G = g; g = null;
    if (!G.moved) { const r = host.getBoundingClientRect(); return w.to(Math.round(w.pos - (e.clientY - (r.top + r.height / 2)) / o.row)); }
    w.to(Math.round(w.pos + G.v * 6));
  };
  host.addEventListener("pointerup", end); host.addEventListener("pointercancel", end);
  host.addEventListener("wheel", (e) => {
    e.preventDefault(); cancelAnimationFrame(w.raf);
    w.pos -= e.deltaY / o.row / 2; w.draw(); tick();
    clearTimeout(w.wt); w.wt = setTimeout(() => w.to(Math.round(w.pos)), 120);
  }, { passive: false });
  host.addEventListener("keydown", (e) => {
    const n = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key];
    if (n) { e.preventDefault(); w.to(Math.round(w.pos) + n); }
  });
  w.step = (n) => w.to(Math.round(w.pos) + n);
  w.draw();
  return w;
}

// ---------- markup pieces ----------
const seg = (name, opts, label) => `<div class="seg" role="radiogroup" aria-label="${label}" data-seg="${name}" style="--n:${opts.length}"><i></i>${opts.map(([v, l]) => `<button role="radio" data-${name}="${v}">${l}</button>`).join("")}</div>`;
const setSeg = (el, v) => { const bs = $$("button", el), i = Math.max(0, bs.findIndex((b) => Object.values(b.dataset)[0] === v)); el.style.setProperty("--i", i); bs.forEach((b, j) => { b.classList.toggle("on", j === i); b.setAttribute("aria-checked", j === i); }); };
const tg = (k, label) => `<button class="tg" role="switch" data-tg="${k}" aria-label="${label}"></button>`;
const wcol = (k, label, max) => `<div class="wcol"><button class="chv" data-st="${k}:1" aria-label="${label} up">${IC.up}</button>
  <div class="lw" data-w="${k}" role="spinbutton" tabindex="0" aria-label="${label}" aria-valuemin="0" aria-valuemax="${max}"></div>
  <button class="chv" data-st="${k}:-1" aria-label="${label} down">${IC.down}</button></div>`;
const HERO = { time: "Name and time", day: "Day", det: "Details" };

// ---------- the editor ----------
function open({ alarm = null, date = null, onClose } = {}) {
  if (CQ.root.querySelector(".cqe")) return; // one editor at a time
  const today = CQ.ymd(new Date(CQ.now()));
  const order = CQ.variant === "b" ? ["day", "time", "det"] : ["time", "day", "det"];
  const mine = CQ.myDeviceIds() || [];
  const s = alarm ? {
    title: alarm.title || "", h: alarm.hour, m: alarm.minute,
    mode: alarm.days?.length ? "rep" : "once", days: [...(alarm.days || [])], dates: [...(alarm.dates || [])],
    loc: alarm.location || "", rings: alarm.rings !== false, me: !mine.some((id) => (alarm.muted || []).includes(id)), sound: alarm.sound || "default:bell",
  } : CQ.x === "2" && !date // A/B x=2: a new alarm starts on Repeat with no days
    ? { title: "", h: 7, m: 30, mode: "rep", days: [], dates: [], loc: "", rings: true, me: true, sound: "default:bell" }
    : { title: "", h: 7, m: 30, mode: "once", days: [], dates: [date || addDays(today, 1)], loc: "", rings: true, me: true, sound: "default:bell" };
  const w0 = (CQ.infoWord?.() || "Info only").toLowerCase(), word = w0 === "event" ? "an event" : w0; // "an event" / "info only"
  s.step = 0;
  // An alarm with both weekdays and dates loads as Repeat; its dates go back to the server unchanged.
  const keepDates = alarm?.days?.length ? [...(alarm.dates || [])] : [];
  const snap = () => JSON.stringify([s.title, s.h, s.m, s.mode, [...s.days].sort(), [...s.dates].sort(), s.loc, s.rings, s.me, s.sound]);
  const initial = snap();
  const firstDate = [...s.dates].sort().find((k) => k >= today) || today;
  const monthsFrom = (k) => { const a = parse(today), b = parse(k); return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); };
  s.cm = clamp(monthsFrom(firstDate), 0, 11);

  const ringing = CQ.variant === "b"
    ? `<p class="lab">Ringing</p><div class="grp">
        <div class="frow"><span class="flab">Rings<small data-ringsub></small></span>${tg("rings", "Rings")}</div>
        <div class="frow" data-merow><span class="flab">Ring me too<small>Turn off if you're up early anyway.</small></span>${tg("me", "Ring me too")}</div>
        <button class="frow press" data-act="sound" data-sndrow><span class="flab">Sound</span><span class="fval"><span data-snd></span>${IC.chev}</span></button></div>`
    : `<p class="lab" id="cqe-rfor">Rings for</p>${seg("rfor", [["all", "Everyone"], ["others", "Everyone but me"], ["none", "No one"]], "Rings for")}
       <p class="small help">No one: ${word}. Shows on the schedule, no sound.</p>
       <div class="grp" data-sndrow><button class="frow press" data-act="sound"><span class="flab">Sound</span><span class="fval"><span data-snd></span>${IC.chev}</span></button></div>`;
  const PAGES = {
    time: `<p class="lab">Title<em aria-hidden="true">*</em></p><div class="grp"><label class="frow"><input data-in="title" maxlength="40" placeholder="Morning lift" autocomplete="off" enterkeyhint="next" aria-label="Title" aria-required="true" aria-describedby="cqe-terr"></label></div><p class="err" id="cqe-terr" data-err="time" role="alert"></p>
      <p class="lab">Time<em aria-hidden="true">*</em></p>
      <div class="tw"><div class="cols">${wcol("h", "Hour", 11)}<div class="colon">${CQ.led(":", 6, 2.3)}</div>${wcol("m", "Minute", 59)}</div>
        <div class="ap" role="radiogroup" aria-label="AM or PM"><button role="radio" data-ap="0" aria-label="AM">${CQ.led("AM", 3.6, 1.6)}</button><button role="radio" data-ap="1" aria-label="PM">${CQ.led("PM", 3.6, 1.6)}</button></div></div>`,
    day: `${seg("rmode", [["once", "Once"], ["rep", "Repeat"]], "Once or repeat")}
      <div class="pn" data-pn="once"><div class="calhd"><button class="press" data-cm="-1" aria-label="Previous month">${IC.left}</button><b data-cml aria-live="polite"></b><button class="press" data-cm="1" aria-label="Next month">${IC.right}</button></div>
        <div class="wk" aria-hidden="true">${"MTWTFSS".split("").map((c) => `<span>${c}</span>`).join("")}</div><div class="cg" data-cg></div></div>
      <div class="pn" data-pn="rep"><div class="wdays">${WEEK.map((d) => `<button class="day" data-dow="${d}" aria-label="${DOW[d]}">${DOW[d][0]}</button>`).join("")}</div><p class="repsum" data-repsum></p></div>
      <p class="err" data-err="day" role="alert"></p>`,
    det: `<p class="lab">Location</p><div class="grp"><label class="frow"><input data-in="loc" maxlength="40" placeholder="Optional" autocomplete="off" aria-label="Location"></label></div>
      ${ringing}
      ${alarm ? `<button class="del press" data-act="del">Delete alarm</button>` : ""}`,
  };

  const L = document.createElement("div");
  L.className = "cqe"; L.setAttribute("role", "dialog"); L.setAttribute("aria-modal", "true"); L.setAttribute("aria-label", alarm ? "Edit alarm" : "New alarm");
  L.innerHTML = `<div class="scr">
    <header class="tf"><div class="topbar"><button class="back press" data-act="cancel">Cancel</button><span class="step" data-stepn></span></div>
      <p class="display hero" data-hero></p><div class="progress" aria-hidden="true"><i></i><i></i><i></i></div></header>
    <div class="track" style="--s:0">${order.map((k) => `<div class="pg pg-${k} noscroll" data-pg="${k}">${PAGES[k]}</div>`).join("")}</div>
    <div class="foot first"><button class="btn ghost" data-act="prev" tabindex="-1">Back</button><button class="btn lime" data-act="next">Next</button></div></div>
  <div class="donev" aria-live="polite"><div class="check">${IC.bigcheck}</div><p class="display h1">Alarm set</p><p class="lead" data-dones></p><button class="btn lime press" data-act="done">Done</button></div>
  <div class="scrim" data-act="sclose"></div>
  <div class="snd glass" role="dialog" aria-modal="true" aria-label="Sound" inert>
    <div class="snd-hd"><div class="grab"></div><div class="snd-bar"><span></span><b class="display">Sound</b><button class="done press" data-act="sclose">Done</button></div></div>
    ${seg("stab", [["def", "Default"], ["file", "Your file"], ["rec", "Record"]], "Sound source")}
    <div class="spn on noscroll" data-spn="def"><div data-deflist></div><div data-mylist></div></div>
    <div class="spn noscroll" data-spn="file">
      <button class="btn ghost press filebtn" data-act="pick">Choose audio or video</button><input type="file" accept="audio/*,video/*" hidden data-file>
      <p class="small" style="margin-top:10px">Any song or clip on your phone. For videos, we keep only the sound.</p>
      <div data-fprev hidden><p class="fname" data-fname></p><div data-fp hidden></div>
        <p class="small trimhint">Drag the handles to pick up to 30 seconds.</p><button class="btn lime use" data-act="usefile">Use this sound</button></div></div>
    <div class="spn noscroll" data-spn="rec">
      <div class="meter" aria-hidden="true">${"<i></i>".repeat(28)}</div>
      <p class="rtime tnum" data-rtime>0:00</p>
      <button class="mic" data-act="rec" aria-label="Start recording">${IC.mic}</button>
      <p class="small rhint" data-rhint>Tap to record. Up to 30 seconds.</p>
      <p class="err" data-rerr></p>
      <div data-rprev hidden><div data-rp hidden></div><p class="small trimhint">Drag the handles to trim it.</p><button class="btn lime use" data-act="userec">Use this sound</button></div></div>
  </div>`;
  CQ.root.append(L);
  const prevFocus = document.activeElement;
  $('[data-in="title"]', L).value = s.title; $('[data-in="loc"]', L).value = s.loc;

  // Wheels
  const big = (str) => CQ.led(str, 6, 2.3);
  const W = {
    h: makeWheel($('[data-w="h"]', L), { n: 12, row: 60, curve: 8, side: -1, get: () => s.h % 12,
      fmt: (v) => big(pad(v || 12)), label: (v) => `${v || 12} o'clock`, set: (v) => { s.h = v + (s.h >= 12 ? 12 : 0); sync(); } }),
    m: makeWheel($('[data-w="m"]', L), { n: 60, row: 60, curve: 8, side: 1, get: () => s.m,
      fmt: (v) => big(pad(v)), label: (v) => `${v} minutes`, set: (v) => { s.m = v; sync(); } }),
  };
  const setAp = (pm) => { if ((s.h >= 12) === pm) return; s.h = (s.h % 12) + (pm ? 12 : 0); CQ.haptic(); sync(); };

  // Players
  const FP = makePlayer($("[data-fp]", L)), RP = makePlayer($("[data-rp]", L));
  let fname = "", rec = null, closing = false, saving = false;

  function renderCal() {
    const t = parse(today), first = new Date(t.getFullYear(), t.getMonth() + s.cm, 1), y = first.getFullYear(), mo = first.getMonth();
    const lead = (first.getDay() + 6) % 7, n = new Date(y, mo + 1, 0).getDate();
    $("[data-cml]", L).textContent = `${MONTHS[mo]} ${y}`;
    $('[data-cm="-1"]', L).disabled = s.cm <= 0; $('[data-cm="1"]', L).disabled = s.cm >= 11;
    $("[data-cg]", L).innerHTML = "<span></span>".repeat(lead) + [...Array(n)].map((_, i) => {
      const k = `${y}-${pad(mo + 1)}-${pad(i + 1)}`, on = s.dates.includes(k);
      const c = [k === today && "today", on && "on", k === s.popK && "pop"].filter(Boolean).join(" ");
      return `<button class="cc ${c}" data-date="${k}" ${k < today ? "disabled" : ""} aria-label="${longDay(k)}" aria-pressed="${on}"><b>${i + 1}</b></button>`;
    }).join("");
    s.popK = null;
  }
  function sync() {
    const key = order[s.step];
    $("[data-stepn]", L).textContent = `STEP ${s.step + 1} OF 3`;
    $("[data-hero]", L).textContent = HERO[key];
    $$(".progress i", L).forEach((b, i) => b.classList.toggle("on", i <= s.step));
    $(".track", L).style.setProperty("--s", s.step);
    $$("[data-pg]", L).forEach((p, i) => (p.inert = i !== s.step)); // off-screen pages stay out of the tab order
    $(".foot", L).classList.toggle("first", s.step === 0);
    $('[data-act="prev"]', L).tabIndex = s.step ? 0 : -1;
    const nx = $('[data-act="next"]', L); if (!saving) nx.textContent = s.step === 2 ? "Set alarm" : "Next";
    $$("[data-ap]", L).forEach((b) => { const on = +b.dataset.ap === (s.h >= 12 ? 1 : 0); b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    setSeg($('[data-seg="rmode"]', L), s.mode);
    $$("[data-pn]", L).forEach((p) => p.classList.toggle("on", p.dataset.pn === s.mode));
    renderCal();
    $$("[data-dow]", L).forEach((b) => { const on = s.days.includes(+b.dataset.dow); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    $("[data-repsum]", L).textContent = s.days.length ? "" : "Pick the days it repeats";
    $$("[data-tg]", L).forEach((b) => { const on = !!s[b.dataset.tg]; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    const sub = $("[data-ringsub]", L); if (sub) sub.textContent = s.rings ? "Everyone's phone rings" : `Off: ${word}. Shows on the schedule, no sound.`;
    const me = $("[data-merow]", L); if (me) me.hidden = !s.rings;
    const rf = $('[data-seg="rfor"]', L); if (rf) setSeg(rf, !s.rings ? "none" : s.me ? "all" : "others");
    $("[data-sndrow]", L).hidden = !s.rings;
    $("[data-snd]", L).textContent = CQSounds.name(s.sound);
  }
  function setErr(k, msg) {
    $(`[data-err="${k}"]`, L).textContent = msg;
    if (k === "time") { const r = $('[data-in="title"]', L).closest(".frow"); r.classList.toggle("bad", !!msg); r.firstElementChild.setAttribute("aria-invalid", !!msg); if (msg && !CQ.RM) { r.classList.remove("shake"); void r.offsetWidth; r.classList.add("shake"); } }
    if (msg) CQ.haptic();
  }
  const valid = (key) => {
    if (key === "time" && !s.title.trim()) { setErr("time", "Give the alarm a name"); return false; }
    if (key === "day" && !(s.mode === "once" ? s.dates.length : s.days.length)) { setErr("day", s.mode === "once" ? "Pick at least one date" : "Pick at least one day"); return false; }
    return true;
  };
  const go = (n) => { s.step = n; sync(); };

  // Sound drawer
  const snd = $(".snd", L), scrim = $(".scrim", L);
  function renderSounds() {
    let g = "";
    const row = (ref, name, sub) => `<div class="sr" role="radio" tabindex="0" aria-checked="false" data-pick="${esc(ref)}"><button class="play" data-play="${esc(ref)}" aria-label="Preview ${esc(name)}">${IC.play}</button><span class="sr-n">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ""}</span><span class="ck">${IC.check}</span></div>`;
    $("[data-deflist]", L).innerHTML = LIST.map((x) => {
      const head = x.genre !== g ? `${g ? "</div>" : ""}<p class="sec">${x.genre}</p><div class="grp">` : ""; g = x.genre;
      return head + row(x.ref, x.name, x.sub);
    }).join("") + "</div>";
    const mineL = lib.list;
    $("[data-mylist]", L).innerHTML = mineL.length ? `<p class="sec">Your team's sounds</p><div class="grp">${mineL.map((x) => row(`custom:${x.id}`, x.name)).join("")}</div>` : "";
    markPick();
  }
  const markPick = () => $$("[data-pick]", L).forEach((r) => { const on = r.dataset.pick === s.sound; r.classList.toggle("on", on); r.setAttribute("aria-checked", on); });
  function openSound(on) {
    snd.classList.toggle("show", on); scrim.classList.toggle("show", on); snd.inert = !on;
    if (on) { renderSounds(); loadLib().then(() => !closing && (renderSounds(), sync())); setTimeout(() => $(".done", snd).focus({ preventScroll: true }), 50); }
    else { stop(); if (rec?.state === "recording") rec.stop(); $('[data-act="sound"]', L)?.focus({ preventScroll: true }); }
  }
  const useRef = (ref, name) => { s.sound = ref; sync(); markPick(); if (name) { openSound(false); CQ.toast(`Sound set to “${name}”`); } };
  // drag the drawer down to close it
  {
    const hd = $(".snd-hd", L); let dg = null;
    hd.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; dg = { y: e.clientY, t: e.timeStamp, dy: 0 }; hd.setPointerCapture(e.pointerId); snd.style.transition = "none"; });
    hd.addEventListener("pointermove", (e) => {
      if (!dg) return; const raw = e.clientY - dg.y; dg.dy = raw > 0 ? raw : raw / 5; // a little resistance upwards
      dg.v = (e.clientY - (dg.ly ?? dg.y)) / Math.max(1, e.timeStamp - (dg.lt ?? dg.t)); dg.ly = e.clientY; dg.lt = e.timeStamp;
      snd.style.transform = `translateY(${dg.dy}px)`;
    });
    const up = () => { if (!dg) return; const { dy, v = 0 } = dg; dg = null; snd.style.transition = ""; snd.style.transform = ""; if (dy > 110 || v > 0.5) openSound(false); };
    hd.addEventListener("pointerup", up); hd.addEventListener("pointercancel", up);
  }

  async function decodeInto(P, blob, errEl, msg) {
    try { const buf = await ac().decodeAudioData(await blob.arrayBuffer()); if (!closing) P.load(buf); return true; }
    catch { P.reset(); P.host?.setAttribute("hidden", ""); if (errEl) errEl.textContent = msg; else CQ.toast(msg); return false; }
  }
  async function useClip(P, name, btn) {
    if (!P.buf || btn.disabled) return;
    P.pause(); const label = btn.textContent;
    btn.disabled = true; btn.innerHTML = `<span class="spin" aria-hidden="true"></span>Saving sound`;
    try {
      const data = await encodeClip(P.clip());
      const add = (n) => CQ.rpc("cc_add_sound", { p_team: teamId(), p_name: n, p_data: data });
      // the server's name filter can reject a file name: retry once with a neutral one
      const id = await add(name).catch((e) => { if (!/different name/i.test(e?.message || "")) throw e; name = "Your sound"; return add(name); });
      const ref = `custom:${id}`;
      urls.set(ref, Promise.resolve(data)); if (lib.team === teamId()) lib.list.push({ id, name });
      if (!closing) useRef(ref, name);
    } catch (e) { CQ.toast(plain(e, "Couldn't save the sound. Try again.")); }
    btn.disabled = false; btn.textContent = label;
  }
  async function toggleRec() {
    const pane = $('[data-spn="rec"]', L), err = $("[data-rerr]", L), hint = $("[data-rhint]", L), mic = $(".mic", L);
    if (rec?.state === "recording") return rec.stop();
    err.textContent = "";
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { err.textContent = "Recording isn't supported in this browser."; return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { err.textContent = "Microphone access was blocked. Allow it in your browser, then try again."; return; }
    if (closing) return stream.getTracks().forEach((t) => t.stop());
    stop(); RP.reset();
    const c = ac(), src = c.createMediaStreamSource(stream), an = c.createAnalyser(); an.fftSize = 512; src.connect(an);
    const buf = new Uint8Array(an.fftSize), bars = $$(".meter i", L), lv = Array(bars.length).fill(0), chunks = [];
    const r = (rec = new MediaRecorder(stream));
    let raf = 0, last = 0; const t0 = performance.now();
    const loop = (t) => {
      an.getByteTimeDomainData(buf);
      let sum = 0; for (const v of buf) sum += ((v - 128) / 128) ** 2;
      if (t - last > 60) { last = t; lv.shift(); lv.push(Math.min(1, Math.sqrt(sum / buf.length) * 4)); bars.forEach((b, i) => b.style.setProperty("--s", ((4 + lv[i] * 62) / 66).toFixed(3))); }
      const sec = Math.floor((t - t0) / 1000); $("[data-rtime]", L).textContent = `0:${pad(Math.min(30, sec))}`;
      if (t - t0 >= MAXC * 1000) r.stop(); else raf = requestAnimationFrame(loop);
    };
    r.ondataavailable = (e) => chunks.push(e.data);
    r.onstop = () => {
      cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); src.disconnect();
      pane.classList.remove("recon"); mic.setAttribute("aria-label", "Record again"); hint.textContent = "Tap to record again."; bars.forEach((b) => b.style.removeProperty("--s"));
      if (closing) return;
      $("[data-rprev]", L).hidden = false;
      decodeInto(RP, new Blob(chunks, { type: r.mimeType || "audio/webm" }), err, "Couldn't read that recording. Try again.");
    };
    r.start(); pane.classList.add("recon"); mic.setAttribute("aria-label", "Stop recording"); hint.textContent = "Recording. Tap to stop."; $("[data-rprev]", L).hidden = true;
    raf = requestAnimationFrame(loop);
  }

  // Small iOS-style action sheet with two or more choices. Resolves the index, or -1 for Cancel.
  function choose(title, message, opts) {
    return new Promise((res) => {
      const el = document.createElement("div"); el.className = "as";
      el.innerHTML = `<div class="as-scrim" data-i="-1"></div><div class="as-box" role="alertdialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="as-grp"><p class="as-t"><b>${esc(title)}</b>${esc(message)}</p>${opts.map((o, i) => `<button data-i="${i}">${esc(o)}</button>`).join("")}</div>
        <button class="as-c" data-i="-1">Cancel</button></div>`;
      L.append(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("show")));
      setTimeout(() => $("[data-i='0']", el)?.focus({ preventScroll: true }), 60);
      const done = (i) => { el.classList.remove("show"); el.onclick = null; L.chooser = null; setTimeout(() => el.remove(), 260); res(i); };
      el.onclick = (e) => { const b = e.target.closest("[data-i]"); if (b) done(+b.dataset.i); };
      L.chooser = done;
    });
  }

  async function finish() {
    if (saving) return;
    const days = s.mode === "rep" ? [...s.days].sort((a, b) => a - b) : [], dates = s.mode === "once" ? [...s.dates].sort() : keepDates;
    let split = false;
    if (alarm?.days?.length && date && CQ.occursOn(alarm, date) && !CQ.isPaused(alarm, date)) {
      const i = await choose("This alarm repeats", `Change only ${longDay(date)}, or this and every one after it?`, ["This one only", "All future ones"]);
      if (i < 0) return; split = i === 0;
    }
    const nx = $('[data-act="next"]', L);
    saving = true; nx.disabled = true; nx.innerHTML = `<span class="spin" aria-hidden="true"></span>Setting alarm`;
    const p_team = teamId();
    const base = { p_team, p_title: s.title.trim(), p_hour: s.h, p_minute: s.m, p_location: s.loc.trim(), p_rings: s.rings,
      // every field is sent explicitly: null means "keep the current value" on the server ("" clears location)
      p_ring_me: s.me, p_sound: s.sound };
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; // null on update keeps the alarm's own zone
    const shown = split ? { days: [], dates: [date], paused: [] } : { days, dates, paused: [] };
    try {
      if (split) {
        // new one-date copy first, then pause the original; undo the copy if the pause fails
        const nid = await CQ.rpc("cc_save_alarm", { ...base, p_alarm: null, p_days: [], p_dates: [date], p_tz: alarm.tz || tz });
        try { await CQ.rpc("cc_pause_alarm", { p_team, p_alarm: alarm.id, p_day: date, p_paused: true }); }
        catch (e) { await CQ.rpc("cc_delete_alarm", { p_team, p_alarm: nid }).catch(() => {}); throw e; }
      } else await CQ.rpc("cc_save_alarm", { ...base, p_alarm: alarm?.id || null, p_days: days, p_dates: dates, p_tz: alarm ? null : tz });
    } catch (e) {
      saving = false; nx.disabled = false; sync();
      return CQ.toast(plain(e, "Couldn't save. Check your connection."));
    }
    saving = false; nx.disabled = false; sync();
    stop(); CQ.haptic();
    $("[data-dones]", L).innerHTML = `<b>${esc(base.p_title)}</b><br>${esc(CQ.fmtTime(s.h, s.m))} · ${esc(CQ.daysText(shown))}`;
    $(".donev", L).classList.add("show"); $(".scr", L).inert = true;
    setTimeout(() => $('[data-act="done"]', L).focus({ preventScroll: true }), 80);
    CQ.refresh()?.catch?.(() => {}); // the schedule behind is fresh by the time the sheet slides away
    s.saved = true;
  }
  async function del() {
    const ok = await CQ.confirmSheet({ title: `Delete “${alarm.title}”?`, message: "It's removed for everyone on the team.", action: "Delete alarm", destructive: true });
    if (!ok) return;
    try { await CQ.rpc("cc_delete_alarm", { p_team: teamId(), p_alarm: alarm.id }); }
    catch (e) { return CQ.toast(plain(e, "Couldn't delete. Try again.")); }
    s.saved = true; CQ.toast("Alarm deleted"); CQ.refresh()?.catch?.(() => {}); close();
  }

  function close() {
    if (closing) return; closing = true;
    stop(); FP.reset(); RP.reset(); players.delete(FP); players.delete(RP); if (rec?.state === "recording") rec.stop();
    document.removeEventListener("keydown", onKey);
    L.classList.remove("show");
    setTimeout(() => { L.remove(); prevFocus?.focus?.({ preventScroll: true }); onClose?.(!!s.saved); }, CQ.RM ? 160 : 260);
  }
  async function cancel() {
    if (snap() !== initial && !s.saved && !L.asking) {
      L.asking = true;
      const ok = await CQ.confirmSheet({ title: alarm ? "Discard changes?" : "Discard this alarm?", message: "", action: "Discard", destructive: true });
      L.asking = false; if (!ok) return;
    }
    close();
  }
  function onKey(e) {
    if (e.key !== "Escape") return;
    if (L.chooser) return L.chooser(-1);
    if (snd.classList.contains("show")) return openSound(false);
    if ($(".donev", L).classList.contains("show")) return close();
    if (!L.asking) cancel();
  }
  document.addEventListener("keydown", onKey);

  // ---------- wiring ----------
  L.addEventListener("input", (e) => {
    const k = e.target.dataset.in; if (!k) return;
    s[k] = e.target.value; if (k === "title" && s.title.trim()) setErr("time", "");
  });
  $('[data-in="title"]', L).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); $('[data-act="next"]', L).click(); } });
  L.addEventListener("keydown", (e) => {
    const r = e.target.closest?.(".sr"); if (r && e.target === r && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); useRef(r.dataset.pick); }
  });
  $("[data-file]", L).addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return; e.target.value = "";
    stop(); fname = f.name.replace(/\.[^.]+$/, "").slice(0, 40) || "Your sound";
    $("[data-fname]", L).textContent = f.name; $("[data-fprev]", L).hidden = false;
    const ok = await decodeInto(FP, f, null, "Couldn't read the sound in that file. Try another.");
    if (!ok) $("[data-fprev]", L).hidden = true;
  });
  L.addEventListener("click", (e) => {
    const t = e.target.closest("[data-act],[data-tg],[data-st],[data-ap],[data-rmode],[data-rfor],[data-date],[data-dow],[data-cm],[data-stab],[data-play],[data-pick]");
    if (!t || saving) return;
    const d = t.dataset;
    if (d.st) { const [k, n] = d.st.split(":"); return W[k].step(+n); }
    if (d.ap) return setAp(d.ap === "1");
    if (d.tg) { s[d.tg] = !s[d.tg]; CQ.haptic(); return sync(); }
    if (d.rfor) { s.rings = d.rfor !== "none"; if (s.rings) s.me = d.rfor === "all"; return sync(); }
    if (d.rmode) {
      s.mode = d.rmode;
      if (d.rmode === "rep" && !s.days.length) s.days = [...new Set(s.dates.map((k) => parse(k).getDay()))]; // carry picked dates over
      setErr("day", ""); return sync();
    }
    if (d.date) { const k = d.date; s.dates = s.dates.includes(k) ? s.dates.filter((x) => x !== k) : [...s.dates, k]; s.popK = k; setErr("day", ""); return sync(); }
    if (d.dow) { const n = +d.dow; s.days = s.days.includes(n) ? s.days.filter((x) => x !== n) : [...s.days, n]; setErr("day", ""); return sync(); }
    if (d.cm) { s.cm = clamp(s.cm + +d.cm, 0, 11); return sync(); }
    if (d.stab) { setSeg($('[data-seg="stab"]', L), d.stab); $$("[data-spn]", L).forEach((p) => p.classList.toggle("on", p.dataset.spn === d.stab)); stop(); if (d.stab !== "rec" && rec?.state === "recording") rec.stop(); return; }
    if (d.play) return preview(d.play, t);
    if (d.pick) return useRef(d.pick);
    switch (d.act) {
      case "sound": return openSound(true);
      case "sclose": return openSound(false);
      case "pick": return $("[data-file]", L).click();
      case "usefile": return useClip(FP, fname, t);
      case "userec": return useClip(RP, "Voice memo", t);
      case "rec": return toggleRec();
      case "del": return del();
      case "cancel": return cancel();
      case "done": return close();
      case "prev": return s.step && go(s.step - 1);
      case "next":
        if (!valid(order[s.step])) return;
        if (s.step < 2) return go(s.step + 1);
        // Last step: make sure earlier steps are still fine (B order can skip back)
        for (let i = 0; i < 2; i++) if (!valid(order[i])) return go(i);
        return finish();
    }
  });
  FP.host = $("[data-fp]", L); RP.host = $("[data-rp]", L);

  sync();
  requestAnimationFrame(() => requestAnimationFrame(() => { L.classList.add("show"); $('[data-act="cancel"]', L).focus({ preventScroll: true }); }));
  if (String(s.sound).startsWith("custom:")) loadLib().then(() => !closing && sync());
}

window.CQSounds = CQSounds;
window.CQEditor = { open };
})();
