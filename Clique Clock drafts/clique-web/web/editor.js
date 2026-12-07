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
const CAL = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>`;
const IC = {
  up: svg(`<path d="M6 15l6-6 6 6"/>`, 20, 2.4), down: svg(`<path d="M6 9l6 6 6-6"/>`, 20, 2.4),
  chev: svg(`<path d="M9 5l7 7-7 7"/>`, 15, 2.2), left: svg(`<path d="M15 5l-7 7 7 7"/>`, 16, 2.2), right: svg(`<path d="M9 5l7 7-7 7"/>`, 16, 2.2),
  play: `<svg class="pl" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg><svg class="ps" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`,
  check: svg(`<path d="M5 12.5 10 17 19 7"/>`, 20, 2.6), tick: svg(`<path d="M5 12.5 10 17 19 7"/>`, 14, 3),
  x: svg(`<path d="M6 6l12 12M18 6 6 18"/>`, 16, 2.4),
  people: svg(`<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.3c1.6.7 2.6 2.4 3 4.7"/>`, 18, 2),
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
  // r10: 8 more (Dec 7)
  ["rooster", "Classic", "Rooster", "Cock-a-doodle-doo", (c, t, o) => [0, 1.45].forEach((s) => [[520, 900, 0.12], [900, 1150, 0.16], [1150, 1020, 0.2], [1050, 560, 0.55]].reduce((at, [a, b, d]) => (sweep(c, o, t + s + at, a, b, d, "sawtooth", 0.3), at + d + 0.02), 0))],
  ["drumline", "Hype", "Drumline", "Snare roll and big hits", (c, t, o) => { "x.xxx.x.x.xxx.xx".split("").forEach((k, i) => k === "x" && noise(c, o, t + i * 0.11, 0.09, i % 4 ? 0.25 : 0.45, 1400)); [1.9, 2.25, 2.6].forEach((s) => { sweep(c, o, t + s, 150, 60, 0.35, "sine", 0.6); noise(c, o, t + s, 0.15, 0.4, 900); }); }],
  ["whistle", "Hype", "Whistle", "Two short, one long", (c, t, o) => [[0, 0.14], [0.24, 0.14], [0.5, 0.7], [1.6, 0.14], [1.84, 0.14], [2.1, 0.7]].forEach(([s, d]) => { sweep(c, o, t + s, 2850, 3050, d, "sine", 0.32); noise(c, o, t + s, d, 0.03, 4000); })],
  ["gong", "Chill", "Gong", "One deep, long ring", (c, t, o) => { [[98, 0.3], [196 * 1.19, 0.14], [294 * 1.5, 0.07], [523, 0.04], [741, 0.025]].forEach(([f, v]) => tone(c, o, t, f, 2.9, "sine", v)); noise(c, o, t, 0.4, 0.12, 300); }],
  ["trumpet", "Hype", "Trumpet", "A wake-up fanfare", (c, t, o) => [[392, 0, 0.13], [392, 0.16, 0.13], [392, 0.32, 0.13], [523, 0.48, 0.45], [392, 1.05, 0.13], [523, 1.21, 0.13], [659, 1.37, 0.9]].forEach(([f, s, d]) => { tone(c, o, t + s, f, d, "sawtooth", 0.28); tone(c, o, t + s, f * 2, d, "square", 0.07); })],
  ["coach", "Hype", "Coach Call", "Bullhorn blasts", (c, t, o) => [0, 1.5].forEach((s) => [[0, 0.18], [0.3, 0.18], [0.6, 0.55]].forEach(([a, d]) => { tone(c, o, t + s + a, 320, d, "square", 0.25); tone(c, o, t + s + a, 640, d, "sawtooth", 0.1); }))],
  ["lofi", "Chill", "Lo-fi", "Soft keys, slow start", (c, t, o) => { [262, 330, 392, 494, 392, 330, 294, 440].forEach((f, i) => { tone(c, o, t + i * 0.34, f, 1.3, "triangle", 0.18); tone(c, o, t + i * 0.34, f * 1.003, 1.3, "sine", 0.1); }); noise(c, o, t, 2.9, 0.012, 2500); }],
  ["birds", "Chill", "Birdsong", "Morning chirps", (c, t, o) => [0, 1.4].forEach((s) => { [0, 0.11, 0.22].forEach((a) => sweep(c, o, t + s + a, 2500, 4300, 0.08, "sine", 0.32)); [0.55, 0.75].forEach((a) => sweep(c, o, t + s + a, 3900, 2600, 0.13, "sine", 0.3)); })],
];
function sweep(c, out, t, f1, f2, d, type, v) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
}
function noise(c, out, t, d, v, hp) {
  const n = Math.ceil(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0);
  for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = "highpass"; f.frequency.value = hp;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(f); f.connect(g); g.connect(out); s.start(t);
}
const GENRES = ["Classic", "Hype", "Chill"];
const LIST = [{ ref: "default:bell", name: "Classic Bell", genre: "Classic", sub: "The original Clique ring" },
  ...SYNTH.map(([id, genre, name, sub]) => ({ ref: `default:${id}`, name, genre, sub }))].sort((a, b) => GENRES.indexOf(a.genre) - GENRES.indexOf(b.genre)); // stable: grouped for the list sheet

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
  // a sound's tile gradient (schedule cards); null for Your own sounds
  grad(ref) { const k = String(ref || "").split(":")[1]; return String(ref).startsWith("custom:") ? null : (TILES[k] || TILES.bell)[2]; },
};

// ---------- custom player: TikTok-style trim ----------
// A fixed lime frame (30 s = 70% of the strip, centred) sits still; the waveform scrolls under it.
// P.off = the file time at the frame's left edge. Clip [a, b] lives inside the frame: off <= a < b <= off + win.
// The handles only shorten the clip (min 1 s); scrolling moves the whole clip through the file.
const MAXC = 30, MINC = 1, BAR = 5; // bar slot: 3 px bar + 2 px gap
const players = new Set(); // live players; one resize handler redraws them all
addEventListener("resize", () => players.forEach((p) => p.draw()));
function makePlayer(host, noun) {
  host.classList.add("cqp");
  host.innerHTML = `<div class="cqp-strip" role="slider" tabindex="0" aria-label="Clip position. Drag the sound left or right to pick where it starts.">
      <canvas></canvas><i class="cqp-frame"></i><i class="cqp-head"></i>
      <span class="cqp-h l" role="slider" tabindex="0" aria-label="Trim start"></span><span class="cqp-h r" role="slider" tabindex="0" aria-label="Trim end"></span></div>
    <div class="cqp-row"><button class="cqp-play" aria-label="Play">${IC.play}</button>
      <p class="cqp-read" aria-live="off"><b class="tnum"></b><small class="tnum"></small></p><span></span></div>`;
  const btn = $(".cqp-play", host), strip = $(".cqp-strip", host), cv = $("canvas", host), hl = $(".cqp-h.l", host), hr = $(".cqp-h.r", host);
  const frame = $(".cqp-frame", host), head = $(".cqp-head", host);
  const P = { buf: null, dur: 1, off: 0, a: 0, b: 1, pos: 0, src: null, peaks: null, pps: 0, dirty: false };
  const geo = () => { const W = strip.clientWidth, pps = (W * 0.7) / MAXC, win = Math.min(MAXC, P.dur); return { W, pps, win, x0: (W - win * pps) / 2 }; };
  const xAt = (t, g) => g.x0 + (t - P.off) * g.pps;
  // Scroll the waveform: the clip keeps its place in the frame, start stays in [0, dur - len]
  const setOff = (o) => {
    const ins = P.a - P.off, len = P.b - P.a;
    P.off = clamp(o, -ins, P.dur - ins - len); P.a = P.off + ins; P.b = P.a + len;
    if (!P.src) P.pos = P.a; P.dirty = true;
  };
  const draw = () => {
    if (!P.buf) return;
    const g = geo(), H = strip.clientHeight, dpr = devicePixelRatio || 1;
    if (!g.W) return;
    if (cv.width !== Math.round(g.W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(g.W * dpr); cv.height = Math.round(H * dpr); }
    if (P.pps !== g.pps) { // peaks for the whole file at this scale, one per bar slot
      P.pps = g.pps;
      const d = P.buf.getChannelData(0), n = Math.max(1, Math.ceil((P.dur * g.pps) / BAR)), step = d.length / n;
      P.peaks = new Float32Array(n); let mx = 0.01;
      for (let i = 0; i < n; i++) { let p = 0; for (let j = Math.floor(i * step), e = Math.min(d.length, Math.floor((i + 1) * step)); j < e; j += 16) { const v = Math.abs(d[j]); if (v > p) p = v; } P.peaks[i] = p; if (p > mx) mx = p; }
      P.max = mx;
    }
    const x = cv.getContext("2d"); x.clearRect(0, 0, cv.width, cv.height);
    const shift = P.off * g.pps - g.x0, i0 = Math.max(0, Math.floor(shift / BAR)), i1 = Math.min(P.peaks.length, Math.ceil((shift + g.W) / BAR) + 1);
    const paths = [new Path2D(), new Path2D(), new Path2D()]; // outside the clip, inside, played
    for (let i = i0; i < i1; i++) {
      const t = ((i + 0.5) * BAR) / g.pps, bx = i * BAR - shift, bh = Math.max(3, (P.peaks[i] / P.max) * (H - 28));
      const k = t < P.a || t > P.b ? 0 : P.src && t <= P.pos ? 2 : 1;
      const r = [(bx + 1) * dpr, ((H - bh) / 2) * dpr, 3 * dpr, bh * dpr];
      paths[k].roundRect ? paths[k].roundRect(...r, 1.5 * dpr) : paths[k].rect(...r);
    }
    ["rgba(255,255,255,.28)", "rgba(255,255,255,.92)", "#d5f8a0"].forEach((c, k) => { x.fillStyle = c; x.fill(paths[k]); });
    const xa = xAt(P.a, g), xb = xAt(P.b, g);
    frame.style.transform = `translateX(${xa}px) scaleX(${(xb - xa) / g.W})`;
    head.style.transform = `translateX(${xAt(P.pos, g)}px)`; head.classList.toggle("on", !!P.src);
    hl.style.transform = `translateX(${xa}px)`; hr.style.transform = `translateX(${xb}px)`;
    $(".cqp-read b", host).textContent = mmss(Math.round(P.b - P.a));
    $(".cqp-read small", host).textContent = `Starts at ${mmss(P.a)} · ${mmss(Math.round(P.dur))} ${noun}`;
    const mx = Math.round(P.dur);
    [[strip, P.a], [hl, P.a], [hr, P.b]].forEach(([el, v]) => { el.setAttribute("aria-valuemin", 0); el.setAttribute("aria-valuemax", mx); el.setAttribute("aria-valuenow", Math.round(v)); });
    strip.setAttribute("aria-valuetext", `Starts at ${mmss(P.a)}`);
    hl.setAttribute("aria-valuetext", `Starts at ${mmss(P.a)}`); hr.setAttribute("aria-valuetext", `Ends at ${mmss(P.b)}, clip is ${Math.round(P.b - P.a)} seconds`);
  };
  P.pause = () => {
    if (!P.src) return;
    cancelAnimationFrame(P.raf); try { P.src.stop(); } catch {} P.src.disconnect(); P.src = null;
    btn.classList.remove("playing"); btn.setAttribute("aria-label", "Play");
    if (cur?.p === P) cur = null;
    draw();
  };
  P.play = () => {
    stop(); cur = { p: P, off: P.pause };
    const c = ac(); if (P.pos >= P.b - 0.05 || P.pos < P.a) P.pos = P.a;
    const s = c.createBufferSource(); s.buffer = P.buf; s.connect(c.destination); s.start(0, P.pos, P.b - P.pos);
    P.src = s; const t0 = c.currentTime - P.pos;
    btn.classList.add("playing"); btn.setAttribute("aria-label", "Pause");
    const loop = () => {
      P.pos = Math.min(P.b, c.currentTime - t0);
      if (P.pos >= P.b - 0.01) { P.pos = P.a; return P.pause(); }
      draw(); P.raf = requestAnimationFrame(loop);
    };
    loop();
  };
  P.load = (buf) => {
    P.pause(); cancelAnimationFrame(P.mo);
    P.buf = buf; P.dur = buf.duration; P.off = 0; P.a = 0; P.b = Math.min(MAXC, P.dur); P.pos = 0; P.pps = 0; P.dirty = true;
    host.hidden = false; requestAnimationFrame(draw);
  };
  P.reset = () => { P.pause(); cancelAnimationFrame(P.mo); P.buf = null; P.dirty = false; };
  P.clip = () => ({ buf: P.buf, a: P.a, b: P.b });
  btn.addEventListener("click", () => (P.src ? P.pause() : P.play()));

  // Handles: left moves the start (end stays), right moves the end; both stay inside the frame.
  const setEdge = (h, t) => {
    const g = geo(), [lo, hi] = h === "l" ? [Math.max(P.off, 0), P.b - MINC] : [P.a + MINC, Math.min(P.off + g.win, P.dur)];
    if (hi < lo) return;
    const v = clamp(t, lo, hi), hit = v !== t;
    if (hit && !P.hit) CQ.haptic(); P.hit = hit;
    if (h === "l") P.a = v; else P.b = v;
    P.pos = P.a; P.dirty = true; draw();
  };
  [hl, hr].forEach((el) => {
    const h = el === hl ? "l" : "r";
    el.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      e.stopPropagation(); P.pause(); cancelAnimationFrame(P.mo); el.setPointerCapture(e.pointerId); el.classList.add("drag");
      const g = geo(), r = strip.getBoundingClientRect(), grab = e.clientX - (r.left + xAt(h === "l" ? P.a : P.b, g));
      el.onpointermove = (ev) => setEdge(h, P.off + (ev.clientX - grab - r.left - g.x0) / g.pps);
    });
    const up = () => { el.onpointermove = null; el.classList.remove("drag"); P.hit = false; };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("keydown", (e) => {
      const d = { ArrowLeft: -0.5, ArrowRight: 0.5 }[e.key]; if (!d) return;
      e.preventDefault(); e.stopPropagation(); P.pause(); setEdge(h, (h === "l" ? P.a : P.b) + d);
    });
  });
  // Drag the waveform under the frame (with momentum); a tap inside the clip seeks.
  strip.addEventListener("pointerdown", (e) => {
    if (!P.buf || e.button) return;
    cancelAnimationFrame(P.mo); // a new touch stops any glide
    const was = !!P.src, g = geo(), d = { x: e.clientX, o: P.off, lx: e.clientX, lt: e.timeStamp, v: 0, moved: false };
    strip.setPointerCapture(e.pointerId);
    strip.onpointermove = (ev) => {
      const dx = ev.clientX - d.x;
      if (!d.moved && Math.abs(dx) < 5) return;
      if (!d.moved) { d.moved = true; P.pause(); strip.classList.add("drag"); }
      d.v = (ev.clientX - d.lx) / Math.max(1, ev.timeStamp - d.lt); d.lx = ev.clientX; d.lt = ev.timeStamp;
      setOff(d.o - dx / g.pps); draw();
    };
    strip.onpointerup = strip.onpointercancel = (ev) => {
      strip.onpointermove = strip.onpointerup = strip.onpointercancel = null; strip.classList.remove("drag");
      if (!d.moved) {
        const t = P.off + (ev.clientX - strip.getBoundingClientRect().left - g.x0) / g.pps;
        if (t >= P.a && t <= P.b) { P.pause(); P.pos = t; if (was) P.play(); else draw(); }
        return;
      }
      if (CQ.RM || ev.timeStamp - d.lt > 80 || Math.abs(d.v) < 0.05) return;
      let v = d.v; // px per ms, decays each frame
      const glide = () => { const o = P.off; setOff(o - (v * 16) / g.pps); draw(); v *= 0.93; if (P.off !== o && Math.abs(v) > 0.02) P.mo = requestAnimationFrame(glide); };
      P.mo = requestAnimationFrame(glide);
    };
  });
  // Trackpad / horizontal wheel scrolls the waveform; plain vertical wheel scrolls the panel.
  strip.addEventListener("wheel", (e) => {
    const dx = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (!P.buf || !dx) return;
    e.preventDefault(); cancelAnimationFrame(P.mo); P.pause(); setOff(P.off + dx / geo().pps); draw();
  }, { passive: false });
  strip.addEventListener("keydown", (e) => {
    if (e.target !== strip || !P.buf) return;
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); P.pause(); setOff(P.off + d); draw(); }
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
  // o.vis: how far from the centre values still show; the long path (round 6) shows 4 each side, shrinking and fading slower
  const vis = o.vis || 2.6, shrink = o.shrink ?? 0.26, fade = o.fade ?? 0.3, minS = o.minS ?? 0.38, minO = o.minO ?? 0;
  const pool = [...Array(Math.ceil(vis) * 2 + 1)].map(() => { const d = document.createElement("div"); d.className = "it"; host.append(d); return d; });
  const half = (pool.length - 1) / 2;
  const w = { pos: o.get(), raf: 0 };
  const rub = (p) => p;
  w.val = () => { const i = Math.round(w.pos); return ((i % o.n) + o.n) % o.n; };
  let lastI = Math.round(w.pos);
  const tick = () => { const i = Math.round(w.pos); if (i !== lastI) { lastI = i; CQ.haptic(); } };
  w.draw = () => {
    const base = Math.round(w.pos);
    pool.forEach((node, i) => {
      const idx = base + i - half, d = idx - w.pos, ad = Math.abs(d), v = ((idx % o.n) + o.n) % o.n;
      if (ad > vis) { node.style.opacity = 0; node.dataset.v = ""; return; }
      if (node.dataset.v !== String(v)) { node.dataset.v = v; node.innerHTML = o.fmt(v); }
      node.style.transform = `translate(-50%,-50%) translate(${o.side * o.curve * d * d}px, ${d * o.row}px) scale(${Math.max(minS, 1 - shrink * ad)})`;
      node.style.opacity = Math.max(minO, 1 - fade * ad);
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
    (g.s ||= []).push([e.timeStamp, e.clientY]); while (g.s.length > 2 && e.timeStamp - g.s[0][0] > 80) g.s.shift(); g.v = (e.clientY - g.s[0][1]) / Math.max(1, e.timeStamp - g.s[0][0]);
    w.pos = rub(g.p - dy / o.row); w.draw(); tick();
  });
  const end = (e) => {
    if (!g || g.id !== e.pointerId) return; const G = g; g = null;
    if (!G.moved) { const r = host.getBoundingClientRect(); return w.to(Math.round(w.pos + (e.clientY - (r.top + r.height / 2)) / o.row)); }
    // fling speed from the last 80 ms before the finger lifted; a pause before lifting means no glide. Capped so jitter can't spin it.
    const rec = (G.s || []).filter(([t]) => e.timeStamp - t <= 80), span = rec.length ? e.timeStamp - rec[0][0] : 0;
    const v = span >= 16 ? clamp((e.clientY - rec[0][1]) / span, -4, 4) : 0;
    if (!v) return w.to(Math.round(w.pos));
    { let vp = -v / o.row, t0 = performance.now(); const gl = (t) => { const dt = clamp(t - t0, 0, 32); t0 = t; w.pos += vp * dt; vp *= Math.pow(0.997, dt); w.draw(); tick(); if (Math.abs(vp) < 0.004) return w.to(Math.round(w.pos)); w.raf = requestAnimationFrame(gl); }; w.raf = requestAnimationFrame(gl); }
  };
  host.addEventListener("pointerup", end); host.addEventListener("pointercancel", end);
  host.addEventListener("wheel", (e) => {
    e.preventDefault(); cancelAnimationFrame(w.raf);
    w.pos += e.deltaY / o.row / 2; w.draw(); tick();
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
const wcol = (k, label, max) => `<div class="wcol"><button class="chv" data-st="${k}:-1" aria-label="${label}, previous">${IC.up}</button>
  <div class="lw" data-w="${k}" role="spinbutton" tabindex="0" aria-label="${label}" aria-valuemin="0" aria-valuemax="${max}"></div>
  <button class="chv" data-st="${k}:1" aria-label="${label}, next">${IC.down}</button></div>`;
// Round 6 sound tiles (approved Dec 6, options/ut6.js). [name, icon, tile gradient, tile blur, backdrop mesh: base + 4 orbs [color, x%, y%, size%]]
// Orb 1 is moved onto the tapped tile, so the colour flows out from it.
const ti = (d) => svg(d, 30, 1.9);
const TILES = {
  bell: ["Classic Bell", ti('<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>'), "radial-gradient(120% 90% at 0% 0%, #d5f8a0 0%, transparent 55%), radial-gradient(90% 120% at 100% 100%, #0e6e8c 0%, transparent 60%), linear-gradient(160deg, #1fd1b5, #062a27)", 10,
    ["#06302b", ["#c9f58c", 0, 0, 62], ["#1fd1b5", 80, 35, 70], ["#0e6e8c", 85, 95, 80], ["#2fa37a", 15, 90, 60]]],
  marimba: ["Marimba", ti('<path d="M4 7h3v9H4zM9 7h3v7H9zM14 7h3v5h-3zM19 7h1.5v3H19M3 19h18"/>'), "radial-gradient(38% 38% at 78% 22%, #ffd27a, transparent 70%), linear-gradient(115deg, #ffb347 0%, #ff4e6a 46%, #a0306a 72%, #3a0d2e 100%)", 2,
    ["#3a0d2e", ["#ffb347", 0, 0, 58], ["#ff4e6a", 78, 30, 70], ["#a0306a", 30, 95, 75], ["#ffd27a", 90, 85, 45]]],
  radar: ["Radar Ping", ti('<circle cx="12" cy="12" r="2"/><path d="M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>'), "conic-gradient(from 210deg at 30% 70%, #00e5ff, #6c3bff 35%, #07081f 60%, #2a1a8a 80%, #00e5ff)", 8,
    ["#07081f", ["#00e5ff", 0, 0, 55], ["#6c3bff", 20, 60, 75], ["#2a1a8a", 85, 90, 70], ["#00b3ff", 90, 25, 40]]],
  buzzer: ["Buzzer", ti('<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>'), "radial-gradient(48% 48% at 38% 42%, #ffb347, transparent 72%), radial-gradient(52% 52% at 64% 62%, #ff2d2d, transparent 72%), radial-gradient(60% 50% at 20% 100%, #8a0f1f, transparent 70%), #2a0606", 0,
    ["#2a0606", ["#ffb347", 0, 0, 55], ["#ff2d2d", 65, 55, 70], ["#8a0f1f", 15, 95, 70], ["#ff7a2d", 90, 15, 45]]],
  stadium: ["Stadium Horn", ti('<path d="M4 10v4h3l6 4V6L7 10zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'), "linear-gradient(180deg, #ffcc33 0%, #ff8a3d 18%, #2b5bff 55%, #0a1236 100%)", 4,
    ["#0a1236", ["#ffcc33", 0, 0, 55], ["#2b5bff", 50, 70, 85], ["#ff8a3d", 90, 20, 45], ["#1b2f8f", 10, 95, 70]]],
  airhorn: ["Air Horn", ti('<path d="M3 10h4l9-5v14l-9-5H3zM7 14v4a2 2 0 0 0 2 2h1"/>'), "radial-gradient(70% 60% at 82% 18%, #ffe259, transparent 65%), radial-gradient(85% 80% at 8% 92%, #ff3cac, transparent 70%), #784ba0", 18,
    ["#4a2470", ["#ff3cac", 0, 0, 65], ["#ffe259", 88, 85, 60], ["#784ba0", 20, 85, 75], ["#ff7ad0", 85, 20, 50]]],
  chimes: ["Wind Chimes", ti('<path d="M4 4h16M7 4v9M12 4v13M17 4v7"/><rect x="5.6" y="13" width="2.8" height="4" rx="1"/><rect x="10.6" y="17" width="2.8" height="3.5" rx="1"/><rect x="15.6" y="11" width="2.8" height="4" rx="1"/>'), "radial-gradient(45% 35% at 70% 30%, rgba(255,255,255,.7), transparent 70%), linear-gradient(90deg, #a8ffe0, #c3a6ff 52%, #6a5acd)", 6,
    ["#2b2460", ["#a8ffe0", 0, 0, 60], ["#c3a6ff", 75, 40, 70], ["#6a5acd", 30, 95, 75], ["#e8fff6", 90, 90, 40]]],
  sunrise: ["Sunrise", ti('<path d="M3 18h18M6.5 18a5.5 5.5 0 0 1 11 0M12 6v3M5 10.5l1.8 1.5M19 10.5 17.2 12M8.5 21h7"/>'), "radial-gradient(95% 72% at 50% 112%, #ffe6a8 0%, #ffb88c 24%, #de6262 52%, #2c1240 100%)", 3,
    ["#2c1240", ["#ffb88c", 0, 0, 55], ["#de6262", 50, 85, 80], ["#ffe6a8", 50, 105, 50], ["#7a2f6a", 90, 20, 55]]],
  rooster: ["Rooster", ti('<path d="M8 20h7M10 20l.6-3.2M13.6 20l-.6-3.2"/><path d="M7 12.5C7 9 9 7 11.5 7c.4-1.6 2.4-2.2 3.2-.8.9-.8 2.5-.2 2.2 1.2l2.1 1.1-2 1c.5 4.2-1.9 7-5.7 7H10c-2 0-3-1.6-3-4z"/><circle cx="15" cy="9.3" r=".7" fill="currentColor" stroke="none"/>'), "radial-gradient(60% 50% at 20% 10%, #ffd166, transparent 70%), linear-gradient(140deg, #ff8c42 0%, #e63946 48%, #5c0a1f 100%)", 3,
    ["#5c0a1f", ["#ff8c42", 0, 0, 58], ["#e63946", 75, 35, 70], ["#ffd166", 15, 90, 50], ["#9b1d3a", 85, 95, 70]], "bob"],
  drumline: ["Drumline", ti('<ellipse cx="12" cy="13" rx="7" ry="2.6"/><path d="M5 13v4.4c0 1.5 3.1 2.6 7 2.6s7-1.1 7-2.6V13"/><path class="stk l" d="M7.5 4.5 11 11"/><path class="stk r" d="M16.5 4.5 13 11"/>'), "conic-gradient(from 200deg at 60% 60%, #ff4d6d, #3a0ca3 40%, #4361ee 65%, #ff4d6d)", 10,
    ["#1a0a4a", ["#ff4d6d", 0, 0, 58], ["#4361ee", 78, 40, 72], ["#3a0ca3", 25, 95, 75], ["#ff8fa3", 90, 90, 40]], "drum"],
  whistle: ["Whistle", ti('<path d="M3.5 13.5a5 5 0 1 0 10 0h6.5V9.5H8.5a5 5 0 0 0-5 4z"/><circle cx="8.5" cy="13.5" r="1.6"/><path class="puff" d="M20 6.5l1.8-1.8M21.5 9.5h1.5"/>'), "linear-gradient(165deg, #e9fff9 0%, #8ee3ef 30%, #1d7f9e 70%, #072f3d 100%)", 4,
    ["#072f3d", ["#8ee3ef", 0, 0, 60], ["#1d7f9e", 70, 45, 75], ["#e9fff9", 90, 15, 40], ["#0d5a73", 20, 95, 70]], "shake"],
  gong: ["Gong", ti('<path d="M4 3.5h16M7.5 3.5v3M16.5 3.5v3"/><g class="g"><circle cx="12" cy="13.5" r="6.3"/><circle cx="12" cy="13.5" r="2.2"/></g>'), "radial-gradient(55% 55% at 50% 42%, #ffe8a3 0%, #e0a526 32%, #8a5300 62%, #241400 100%)", 2,
    ["#241400", ["#e0a526", 0, 0, 60], ["#ffe8a3", 55, 50, 45], ["#8a5300", 80, 90, 75], ["#b87a10", 15, 85, 60]], "gong"],
  trumpet: ["Trumpet", ti('<path d="M3 10.5h10.5L19 6v12l-5.5-4.5H3z"/><path d="M6.5 10.5V8M9.5 10.5V8"/><path class="nt" d="M21 4.5v2.5"/>'), "linear-gradient(120deg, #fff3b0 0%, #f4a261 34%, #e76f51 64%, #5e1a3a 100%)", 5,
    ["#5e1a3a", ["#f4a261", 0, 0, 60], ["#e76f51", 70, 50, 72], ["#fff3b0", 90, 15, 40], ["#a8344a", 20, 95, 70]], "pulse"],
  coach: ["Coach Call", ti('<path d="M3 10v4l11 5V5z"/><path d="M14 9h1.5a3 3 0 0 1 0 6H14M6 14.5l1 4.5h3l-1-3.6"/>'), "linear-gradient(180deg, #00f5d4 0%, #00bbf9 38%, #3a0ca3 100%)", 6,
    ["#1d0a5c", ["#00f5d4", 0, 0, 58], ["#00bbf9", 60, 40, 75], ["#3a0ca3", 20, 95, 75], ["#7bf1ff", 90, 85, 40]], "wiggle"],
  lofi: ["Lo-fi", ti('<g class="vin"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.6"/><path d="M12 3.5a8.5 8.5 0 0 1 8.5 8.5"/></g>'), "radial-gradient(45% 40% at 28% 26%, #ffc8dd, transparent 70%), linear-gradient(145deg, #cdb4db 0%, #a2d2ff 48%, #3d348b 100%)", 8,
    ["#2a2468", ["#ffc8dd", 0, 0, 55], ["#a2d2ff", 75, 40, 72], ["#cdb4db", 25, 90, 70], ["#3d348b", 85, 95, 70]], "spin"],
  birds: ["Birdsong", ti('<path d="M4 15.5c3 0 5-2 6-5 1-3 4-4.2 6-3.2l3 1.2-3 1c0 5-4 8-9 8H4z"/><path d="M10.5 18.5 9.8 21M13.5 18l.7 2.5"/><path class="nt" d="M20 3v3.2a1.2 1.2 0 1 1-1-1.2"/>'), "radial-gradient(50% 45% at 78% 22%, #fdffb6, transparent 70%), linear-gradient(160deg, #caffbf 0%, #6ee7d8 45%, #14532d 100%)", 5,
    ["#0f3d22", ["#caffbf", 0, 0, 58], ["#6ee7d8", 70, 45, 72], ["#fdffb6", 88, 12, 40], ["#14532d", 20, 95, 70]], "hop"],
  own: ["Your own", ti('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>')],
  silent: ["Silent", ti('<path d="M6 16V11a6 6 0 0 1 9.5-4.9M18 10.5V16l1.5 2H8M10 20.5a2 2 0 0 0 4 0M4 4l16 16"/>')],
};
// r10: Silent is a normal tile. New alarm: 3 x 3 pages; edit sheet: 3 x 2 pages. Page 1 ends with Silent and Your own.
const ORDER9 = ["bell", "marimba", "radar", "buzzer", "stadium", "airhorn", "chimes", "silent", "own", "sunrise", "rooster", "drumline", "whistle", "gong", "trumpet", "coach", "lofi", "birds"];
const ORDER6 = ["bell", "marimba", "radar", "buzzer", "silent", "own", "stadium", "airhorn", "chimes", "sunrise", "rooster", "drumline", "whistle", "gong", "trumpet", "coach", "lofi", "birds"];
const pagesHTML = (per) => { const o = per === 9 ? ORDER9 : ORDER6, pages = [];
  for (let i = 0; i < o.length; i += per) pages.push(`<div class="sgrid" role="group" aria-label="Sounds, page ${pages.length + 1}">${o.slice(i, i + per).map(tileHTML).join("")}</div>`);
  return `<div class="spages noscroll" role="radiogroup" aria-label="Sound">${pages.join("")}</div><div class="sdots" aria-hidden="true">${"<i></i>".repeat(pages.length)}</div>`; };
const PIN = svg('<path d="M12 21s7-6.3 7-12a7 7 0 0 0-14 0c0 5.7 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>', 18, 2);
// Location suggestions near the phone: ask for its location once, keep it rounded (about 1 km).
const geoGet = () => { try { const v = localStorage.getItem("cq-geo"); return v ? v.split(",").map(Number) : null; } catch { return null; } };
function askGeo() {
  let asked = true; try { asked = !!localStorage.getItem("cq-geo-asked"); localStorage.setItem("cq-geo-asked", "1"); } catch {}
  if ((asked && !geoGet()) || !navigator.geolocation) return; // asked before and not allowed: never ask again
  navigator.geolocation.getCurrentPosition((p) => { try { localStorage.setItem("cq-geo", `${p.coords.latitude.toFixed(2)},${p.coords.longitude.toFixed(2)}`); } catch {} }, () => {}, { maximumAge: 36e5, timeout: 10000 });
}
const DARK = ["#121212", ...[0, 1, 2, 3].map(() => ["#12121200", 50, 50, 40])]; // Your own / Silent: the backdrop fades to plain dark
const ICON_MOVE = { bell: "swing", chimes: "swing", radar: "pulse", own: "pulse" };
const tileHTML = (id) => { const [n, ic, bg, blur, , mv] = TILES[id];
  return `<button class="stile${bg ? "" : " own"}${mv ? ` mv-${mv}` : ""}" role="radio" aria-checked="false" data-tile="${id}">${bg ? `<span class="tbg" style="background:${bg};filter:blur(${blur}px) saturate(1.15)"></span><span class="tgr"></span>` : ""}<span class="tic">${ic}</span><span class="tnm">${n}</span></button>`; };

// ---------- the editor ----------
const ROLE = { owner: "Owner", editor: "Editor" };
const ini = (m) => ((m.first?.[0] || "") + (m.last?.[0] || "")).toUpperCase() || "?";
const fullName = (m) => `${m.first || ""} ${m.last || ""}`.trim() || "Someone";
const short = (n) => (n.length > 40 ? n.slice(0, 39).trimEnd() + "…" : n); // long sound names in toasts
// A person rings unless every one of their devices is muted (same rule as app.js mutedPerson).
const ringsFor = (a, m) => !((m.ids || []).length && m.ids.every((id) => (a.muted || []).includes(id)));

// quick = the one-page bottom sheet for editing an existing alarm (round 5). Same state, markup pieces and save path.
function editor({ alarm = null, date = null, onClose } = {}, quick = false) {
  if (CQ.root.querySelector(".cqe")) return; // one editor at a time
  const today = CQ.ymd(new Date(CQ.now()));
  const A = CQ.variant !== "b";
  const order = A ? ["time", "day", "det"] : ["day", "time", "det"];
  const mine = CQ.myDeviceIds() || [];
  const people = CQ.members?.() || [];
  const s = alarm ? {
    title: alarm.title || "", h: alarm.hour, m: alarm.minute,
    mode: alarm.days?.length ? "rep" : "once", days: [...(alarm.days || [])], dates: [...(alarm.dates || [])],
    loc: alarm.location || "", rings: alarm.rings !== false, me: !mine.some((id) => (alarm.muted || []).includes(id)), sound: alarm.sound || "default:bell",
  } : CQ.x === "2" && !date // A/B x=2: a new alarm starts on Repeat with no days
    ? { title: "", h: 7, m: 30, mode: "rep", days: [], dates: [], loc: "", rings: true, me: true, sound: "default:bell" }
    : { title: "", h: 7, m: 30, mode: "once", days: [], dates: date ? [date] : [], loc: "", rings: true, me: true, sound: "default:bell" };
  // Variant A: who it rings for (person keys). Default everyone; an existing alarm keeps whoever isn't muted.
  s.ringFor = new Set(people.filter((m) => !alarm || ringsFor(alarm, m)).map((m) => m.id));
  const shortDay = (k) => parse(k).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); // "Thu, Dec 4"
  // the "when" of the alarm: only changes here make the repeat prompts worth asking
  const whenSig = () => JSON.stringify([s.h, s.m, s.mode, [...s.days].sort(), [...s.dates].sort()]);
  s.step = 0;
  const oneDay = () => !!(alarm?.days?.length && date && CQ.occursOn(alarm, date) && !CQ.isPaused(alarm, date));
  // An alarm with both weekdays and dates loads as Repeat; its dates go back to the server unchanged.
  const keepDates = alarm?.days?.length ? [...(alarm.dates || [])] : [];
  const snap = () => JSON.stringify([s.title, s.h, s.m, s.mode, [...s.days].sort(), [...s.dates].sort(), s.loc, s.rings, s.me, s.sound, [...s.ringFor].sort()]);
  const initial = snap(), when0 = whenSig();
  const firstDate = [...s.dates].sort().find((k) => k >= today) || today;
  const monthsFrom = (k) => { const a = parse(today), b = parse(k); return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); };
  s.cm = clamp(monthsFrom(firstDate), 0, 11);

  // Round 6: the name is optional and lives in one box on the last step with Location and Rings for; the sound is a grid of tiles.
  const PAGES = {
    time: quick ? `<div class="tw"><div class="cols">${wcol("h", "Hour", 11)}<div class="colon">${CQ.led(":", 6, 2.3)}</div>${wcol("m", "Minute", 59)}</div></div>
      <div class="xap" role="radiogroup" aria-label="AM or PM"><button role="radio" data-ap="0">AM</button><button role="radio" data-ap="1">PM</button></div>`
      : `<div class="tw long"><div class="cols">${wcol("h", "Hour", 11)}<div class="colon">${CQ.led(":", 6, 2.3)}</div>${wcol("m", "Minute", 59)}</div></div>`,
    day: `${seg("rmode", [["once", "Once"], ["rep", "Repeat"]], "Once or repeat")}
      <div class="pn" data-pn="once"><div class="calhd"><button class="press" data-cm="-1" aria-label="Previous month">${IC.left}</button><b data-cml aria-live="polite"></b><button class="press" data-cm="1" aria-label="Next month">${IC.right}</button></div>
        <div class="wk" aria-hidden="true">${"MTWTFSS".split("").map((c) => `<span>${c}</span>`).join("")}</div><div class="cg" data-cg></div></div>
      <div class="pn" data-pn="rep"><div class="wdays">${WEEK.map((d) => `<button class="day" data-dow="${d}" aria-label="${DOW[d]}">${DOW[d][0]}</button>`).join("")}</div><p class="repsum" data-repsum></p></div>
      <p class="err" data-err="day" role="alert"></p>`,
    det: `<div class="grp dbox">
        <label class="frow"><span class="flab">Name</span><input data-in="title" maxlength="40" placeholder="Optional" autocomplete="off" enterkeyhint="next" aria-label="Name, optional"></label>
        <button class="frow press" data-act="loc"><span class="flab">Location</span><span class="fval"><b data-v="loc"></b>${IC.chev}</span></button>
        ${A ? `<button class="frow press" data-act="ppl" data-rfrow><span class="flab">Rings for</span><span class="fval"><span class="fstack" data-faces></span>${IC.chev}</span></button>`
          : `<div class="frow" data-merow><span class="flab">Ring me too<small>Turn off if you're up early anyway.</small></span>${tg("me", "Ring me too")}</div>`}</div>
      <p class="err" data-err="det" role="alert"></p>
      <div class="sgw"><p class="shd"><span>Sound</span><b data-snd aria-live="polite"></b></p>
        ${pagesHTML(quick ? 6 : 9)}${oneDay() ? `<p class="snote">A new sound changes ${esc(shortDay(date))} only.</p>` : ""}</div>
      ${alarm ? `<button class="del press" data-act="del">Delete alarm</button>` : ""}`,
  };
  const sheetHd = (title, act, label) => `<div class="snd-hd"><div class="grab"></div><div class="snd-bar"><span></span><b class="display">${title}</b><button class="done press" data-act="${act}">${label}</button></div></div>`;

  const L = document.createElement("div");
  L.className = quick ? "cqe quick" : "cqe"; L.setAttribute("role", "dialog"); L.setAttribute("aria-modal", "true"); L.setAttribute("aria-label", alarm ? "Edit alarm" : "New alarm");
  L.innerHTML = (quick
    ? `<div class="qbg" data-act="cancel"></div>
      <div class="qs"><div class="qs-hd"><div class="grab"></div><div class="qs-bar"><span></span><b class="display">Edit alarm</b><button class="qx press" data-act="cancel" aria-label="Close">${IC.x}</button></div></div>
        <div class="qs-body noscroll"><div class="grp dbox eb">
          <button class="frow press" data-act="xal"><span class="flab">Alarm</span><span class="fval"><b data-v="alarm"></b>${IC.chev}</span></button>
          <button class="frow press" data-act="xda"><span class="flab">Date</span><span class="fval"><b data-v="date"></b>${IC.chev}</span></button></div>${PAGES.det}</div>
        <div class="foot"><button class="btn lime" data-act="next">Save</button></div></div>`
    : `<div class="scr"><div class="smesh" aria-hidden="true"><i></i><b></b></div>
    <header class="tf"><div class="topbar"><button class="back press" data-act="cancel">Cancel</button><span class="step" data-stepn></span></div>
      <p class="display hero" data-hero></p>
      <button class="dchip press" data-act="toDay" data-dchip>${CAL}<span data-dcht></span>${IC.chev}</button><div class="progress" aria-hidden="true"><i></i><i></i><i></i></div></header>
    <div class="track" style="--s:0">${order.map((k) => `<div class="pg pg-${k} noscroll" data-pg="${k}">${PAGES[k]}</div>`).join("")}</div>
    <div class="apb" role="radiogroup" aria-label="AM or PM"><button role="radio" data-ap="0">AM</button><button role="radio" data-ap="1">PM</button></div>
    <div class="foot first"><button class="btn ghost" data-act="prev" tabindex="-1">Back</button><button class="btn lime" data-act="next">Next</button></div></div>
  <div class="donev" aria-live="polite"><div class="check">${IC.bigcheck}</div><p class="display h1">Alarm set</p><p class="lead" data-dones></p><button class="btn lime press" data-act="done">Done</button></div>`) + `
  <div class="scrim" data-act="sclose"></div>
  ${quick ? `<div class="snd x xal glass" role="dialog" aria-modal="true" aria-label="Alarm" inert>${sheetHd("Alarm", "xclose", "Done")}<div class="xb noscroll">${PAGES.time}</div></div>
  <div class="snd x xda glass" role="dialog" aria-modal="true" aria-label="Date" inert>${sheetHd("Date", "xclose", "Done")}<div class="xb noscroll">${PAGES.day}</div></div>` : ""}
  <div class="snd x xlo glass" role="dialog" aria-modal="true" aria-label="Location" inert>${sheetHd("Location", "xclose", "Done")}
    <div class="xb noscroll"><label class="lfield">${PIN}<input data-in="loc" maxlength="40" placeholder="Search places" autocomplete="off" autocapitalize="words" enterkeyhint="done" aria-label="Location"></label>
      <div class="lsug" data-lsug aria-live="polite"></div></div></div>
  <div class="snd ppl glass" role="dialog" aria-modal="true" aria-label="Rings for" inert>${sheetHd("Rings for", "pclose", "Done")}
    <div class="spn on noscroll" data-plist></div></div>
  <div class="snd osh glass" role="dialog" aria-modal="true" aria-label="Your own sound" inert>${sheetHd("Your own sound", "oclose", "Close")}
    <div class="osb"><p class="small">Up to 30 seconds. Everyone on the team hears it.</p>
      <button class="oopt press" data-act="orec">${TILES.own[1]}<span><b>Record your voice</b><small>Tap, talk, done</small></span>${IC.chev}</button>
      <button class="oopt press" data-act="ofile">${ti('<path d="M9 18V6l11-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>')}<span><b>Pick a song or video</b><small>From your phone. We keep only the sound, then you trim it.</small></span>${IC.chev}</button>
      <div data-omine></div></div></div>
  <div class="snd ssnd glass" role="dialog" aria-modal="true" aria-label="Sound" inert>${sheetHd("Sound", "ssave", "Save")}
    ${seg("stab", [["def", "Default"], ["file", "Your file"], ["rec", "Record"]], "Sound source")}
    <div class="spn on noscroll" data-spn="def"><div data-deflist></div><div data-mylist></div></div>
    <div class="spn col noscroll" data-spn="file">
      <div data-fprev hidden><p class="fname" data-fname></p><div data-fp hidden></div></div>
      <p class="small fhint" data-fhint>Any song or clip on your phone. For videos, we keep only the sound. Up to 30 seconds.</p>
      <div class="spacer"></div>
      <div class="sfoot"><button class="btn lime press" data-act="pick">Choose audio or video</button><input type="file" accept="audio/*,video/*" hidden data-file>
        <button class="btn lime press" data-act="usefile" hidden>Use this sound</button></div></div>
    <div class="spn col noscroll" data-spn="rec">
      <div class="meter" aria-hidden="true">${"<i></i>".repeat(28)}</div>
      <p class="rtime tnum" data-rtime>0:00</p>
      <button class="mic" data-act="rec" aria-label="Start recording">${IC.mic}</button>
      <p class="small rhint" data-rhint>Tap to record. Up to 30 seconds.</p>
      <p class="err" data-rerr></p>
      <div data-rprev hidden><div data-rp hidden></div></div>
      <div class="spacer"></div>
      <div class="sfoot" data-rfoot hidden><button class="btn lime press" data-act="userec">Use this recording</button></div></div>
  </div>`;
  const behind = [...CQ.root.children].filter((n) => !n.inert && !n.classList.contains("toast")); // keep Tab inside the editor; toasts stay live
  behind.forEach((n) => (n.inert = true));
  CQ.root.append(L);
  const prevFocus = document.activeElement;
  $('[data-in="title"]', L).value = s.title; $('[data-in="loc"]', L).value = s.loc;

  // Wheels (a little shorter in the quick sheet so the whole form scrolls less)
  const big = (str) => CQ.led(str, 6, 2.3);
  // the 3-step editor uses the long curved path: 4 values each side, bowing out like an hourglass
  const shape = quick ? { row: 60, curve: 8 } : { row: 62, curve: 6.5, vis: 4.6, shrink: 0.12, fade: 0.21, minS: 0.3, minO: 0.08 };
  const W = {
    h: makeWheel($('[data-w="h"]', L), { n: 12, ...shape, side: -1, get: () => s.h % 12,
      fmt: (v) => big(pad(v || 12)), label: (v) => `${v || 12} o'clock`, set: (v) => { s.h = v + (s.h >= 12 ? 12 : 0); sync(); } }),
    m: makeWheel($('[data-w="m"]', L), { n: 60, ...shape, side: 1, get: () => s.m,
      fmt: (v) => big(pad(v)), label: (v) => `${v} minutes`, set: (v) => { s.m = v; sync(); } }),
  };
  const setAp = (pm) => { if ((s.h >= 12) === pm) return; s.h = (s.h % 12) + (pm ? 12 : 0); CQ.haptic(); sync(); };

  // Players
  const FP = makePlayer($("[data-fp]", L), "song"), RP = makePlayer($("[data-rp]", L), "recording");
  FP.host = $("[data-fp]", L); RP.host = $("[data-rp]", L);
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
  // Face stack for the "Rings for" row: up to 3 avatars, then "+N", or "Everyone" when all are ticked.
  function faces() {
    const on = people.filter((m) => s.ringFor.has(m.id)), all = on.length === people.length;
    const el = $("[data-faces]", L), row = $("[data-rfrow]", L);
    if (!people.length) { el.innerHTML = "<span>Everyone</span>"; return row.setAttribute("aria-label", "Rings for: everyone"); } // team list not loaded
    el.innerHTML = on.length ? `<span class="faces">${on.slice(0, 3).map((m) => `<span class="av">${esc(ini(m))}</span>`).join("")}${!all && on.length > 3 ? `<span class="av more">+${on.length - 3}</span>` : ""}</span>${all ? "<span>Everyone</span>" : ""}`
      : "<span>No one</span>";
    row.setAttribute("aria-label", `Rings for: ${all ? "everyone" : `${on.length} of ${people.length} people`}`);
  }
  // Headings say when it rings: "Tomorrow, Dec 7" on the day step, "Tomorrow at 7:30 AM" on the last one.
  const dayWord = (long) => {
    if (s.mode === "rep") return s.days.length ? CQ.daysText({ days: s.days, dates: [], paused: [] }) : "Pick the days";
    const ds = [...s.dates].sort();
    if (ds.length !== 1) return ds.length ? `${ds.length} days` : "Pick a day";
    const k = ds[0], md = parse(k).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const rel = k === today ? "Today" : k === addDays(today, 1) ? "Tomorrow" : "";
    return rel ? (long ? `${rel}, ${md}` : rel) : shortDay(k);
  };
  const heroFor = (key) => key === "time" ? "Set alarm" : key === "day" ? (s.dates.length || s.days.length ? dayWord(true) : "Pick a day") : `${dayWord(false)} at ${CQ.fmtTime(s.h, s.m)}`;
  function sync() {
    if (!quick) {
      const key = order[s.step];
      L.dataset.step = key;
      $("[data-stepn]", L).textContent = `STEP ${s.step + 1} OF 3`;
      $("[data-hero]", L).textContent = heroFor(key);
      // Saj #3: the day shows on the time screen too, and tapping it opens the day step
      const picked = s.dates.length || s.days.length;
      $("[data-dcht]", L).textContent = picked ? dayWord(true) : "Pick a day";
      $("[data-dchip]", L).classList.toggle("mut", !picked);
      $("[data-dchip]", L).setAttribute("aria-label", picked ? `Day: ${dayWord(true)}. Change` : "Pick a day");
      $$(".progress i", L).forEach((b, i) => b.classList.toggle("on", i <= s.step));
      $(".track", L).style.setProperty("--s", s.step);
      $$("[data-pg]", L).forEach((p, i) => (p.inert = i !== s.step)); // off-screen pages stay out of the tab order
      $(".foot", L).classList.toggle("first", s.step === 0);
      $('[data-act="prev"]', L).tabIndex = s.step ? 0 : -1;
    }
    const nx = $('[data-act="next"]', L); if (!saving) nx.textContent = quick ? "Save" : s.step === 2 ? "Set alarm" : "Next";
    $$("[data-ap]", L).forEach((b) => { const on = +b.dataset.ap === (s.h >= 12 ? 1 : 0); b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    setSeg($('[data-seg="rmode"]', L), s.mode);
    $$("[data-pn]", L).forEach((p) => p.classList.toggle("on", p.dataset.pn === s.mode));
    renderCal();
    $$("[data-dow]", L).forEach((b) => { const on = s.days.includes(+b.dataset.dow); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    $("[data-repsum]", L).textContent = s.days.length ? "" : "Pick the days it repeats";
    $$("[data-tg]", L).forEach((b) => { const on = !!s[b.dataset.tg]; b.classList.toggle("on", on); b.setAttribute("aria-checked", on); });
    if (A) { faces(); const rf = $("[data-rfrow]", L); rf.disabled = !s.rings; if (!s.rings) $("[data-faces]", L).innerHTML = "<span>No one, it's silent</span>"; }
    else $("[data-merow]", L).hidden = !s.rings;
    const vSet = (k, t, mut) => { const el = $(`[data-v="${k}"]`, L); if (el) { el.textContent = t; el.classList.toggle("mut", !!mut); } };
    vSet("alarm", CQ.fmtTime(s.h, s.m)); vSet("date", dayWord(true)); vSet("loc", s.loc.trim() || "Add", !s.loc.trim());
    markTiles();
  }
  // ---------- sound tiles ----------
  const tileId = () => { const k = String(s.sound).split(":")[1];
    return !s.rings ? "silent" : String(s.sound).startsWith("custom:") ? "own" : TILES[k] ? k : "bell"; };
  let meshOn = false;
  function markTiles(fresh) {
    const id = tileId();
    $$("[data-tile]", L).forEach((t) => {
      const on = t.dataset.tile === id; t.classList.toggle("sel", on); t.setAttribute("aria-checked", on);
      const ck = $(".tck", t);
      if (on && !ck) t.insertAdjacentHTML("beforeend", `<span class="tck" aria-hidden="true"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M5 12.5 10 17 19 7"/></svg></span>`);
      if (!on && ck) ck.remove();
    });
    $("[data-snd]", L).textContent = id === "own" ? CQSounds.name(s.sound) : TILES[id][0];
    if (!quick && order[s.step] === "det") meshTo(id, fresh);
  }
  // The backdrop: one mesh of 4 orbs; registered CSS properties let it morph from one sound into the next.
  function meshTo(id, fresh) {
    const box = $(".smesh", L), t = $(`[data-tile="${id}"]`, L), m = $("i", box);
    const sb = $(".scr", L).getBoundingClientRect(), db = $(".dbox", L).getBoundingClientRect();
    box.style.top = `${db.top - sb.top + 40}px`; // starts inside the details box, so it fades up softly behind it
    const b = box.getBoundingClientRect(), r = t.getBoundingClientRect();
    const [base, ...orbs] = TILES[id][4] || DARK;
    if (!meshOn || fresh) box.classList.add("inst");
    m.style.setProperty("--base", base);
    orbs.forEach(([c, x, y, rr], i) => {
      if (i === 0 && TILES[id][4]) { x = ((r.left - t.closest(".pg").getBoundingClientRect().left + r.width / 2) / b.width) * 100; /* measured inside the page, so the sliding track doesn't matter */ y = ((r.top + r.height / 2 - b.top) / b.height) * 100; }
      m.style.setProperty(`--c${i + 1}`, c); m.style.setProperty(`--x${i + 1}`, `${x}%`); m.style.setProperty(`--y${i + 1}`, `${y}%`); m.style.setProperty(`--r${i + 1}`, `${rr}%`);
    });
    box.classList.toggle("none", !TILES[id][4]);
    if (box.classList.contains("inst")) requestAnimationFrame(() => requestAnimationFrame(() => box.classList.remove("inst")));
    meshOn = true;
  }
  // Tap: the pick is instant (glass, check drawn in, name slides up); the backdrop catches up over 2 s.
  function micro(t, id) {
    if (CQ.RM) return;
    t.animate([{ transform: "scale(1)" }, { transform: "scale(.92)", offset: .18 }, { transform: "scale(1.05)", offset: .55 }, { transform: "scale(1)" }], { duration: 620, easing: "cubic-bezier(.23,1,.32,1)" });
    const ic = $(".tic", t), mv = ICON_MOVE[id] || "hop";
    if (TILES[id][5]) { t.classList.remove("mvp"); void t.offsetWidth; t.classList.add("mvp"); } else ic.animate(mv === "swing" ? [{ transform: "rotate(0)" }, { transform: "rotate(-16deg)" }, { transform: "rotate(12deg)" }, { transform: "rotate(-6deg)" }, { transform: "rotate(0)" }]
      : mv === "pulse" ? [{ transform: "scale(1)" }, { transform: "scale(1.25)" }, { transform: "scale(.95)" }, { transform: "scale(1)" }]
      : [{ transform: "translateY(0)" }, { transform: "translateY(-7px)" }, { transform: "translateY(1px)" }, { transform: "translateY(0)" }], { duration: 700, easing: "ease-out" });
    const ck = $(".tck", t);
    if (ck) { ck.animate([{ transform: "scale(0)", opacity: 0 }, { transform: "scale(1.18)", opacity: 1, offset: .55 }, { transform: "scale(1)", opacity: 1 }], { duration: 380, easing: "cubic-bezier(.34,1.56,.64,1)", fill: "both" });
      $("path", ck).animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 300, delay: 140, easing: "cubic-bezier(.65,0,.35,1)", fill: "both" }); }
    $("[data-snd]", L).animate([{ transform: "translateY(10px)", opacity: 0, filter: "blur(4px)" }, { transform: "none", opacity: 1, filter: "blur(0)" }], { duration: 420, easing: "cubic-bezier(.23,1,.32,1)" });
  }
  function pickTile(id, t) {
    CQ.haptic();
    if (id === "own") { if (!CQ.RM) t.animate([{ transform: "scale(1)" }, { transform: "scale(.92)", offset: .3 }, { transform: "scale(1)" }], { duration: 360, easing: "cubic-bezier(.23,1,.32,1)" }); return openOwn(true); }
    const was = tileId();
    if (id === "silent") { stop(); s.rings = false; }
    else { if (!s.rings) s.ringTouched = true; s.rings = true; s.sound = `default:${id}`; preview(s.sound, null); }
    setErr("det", ""); sync();
    if (was !== id) micro(t, id);
  }
  function openOwn(on) {
    const osh = $(".osh", L);
    showSheet(osh, on);
    if (on) {
      $("[data-omine]", L).innerHTML = ""; // the team's saved sounds, to reuse one
      loadLib().then((l) => { if (closing || !l.length) return;
        $("[data-omine]", L).innerHTML = `<p class="sec">Your team's sounds</p><div class="grp">${l.map((x) => `<button class="frow press" data-pick="custom:${esc(x.id)}"><span class="flab">${esc(x.name)}</span>${String(s.sound) === `custom:${x.id}` ? IC.tick : ""}</button>`).join("")}</div>`; });
      setTimeout(() => $(".done", osh).focus({ preventScroll: true }), 50);
    } else $('[data-tile="own"]', L)?.focus({ preventScroll: true });
  }
  const setTab = (k) => { setSeg($('[data-seg="stab"]', L), k); $$("[data-spn]", L).forEach((p) => p.classList.toggle("on", p.dataset.spn === k)); stop(); if (k !== "rec" && rec?.state === "recording") rec.stop(); };
  function setErr(k, msg) {
    const el = $(`[data-err="${k}"]`, L); if (!el) return;
    el.textContent = msg;
    if (msg) CQ.haptic();
  }
  const valid = (key) => {
    if (key === "day" && !(s.mode === "once" ? s.dates.length : s.days.length)) { setErr("day", s.mode === "once" ? "Pick at least one date" : "Pick at least one day"); return false; }
    if (key === "det" && A && s.rings && people.length && !s.ringFor.size) { setErr("det", "Pick at least one person, or pick Silent"); return false; }
    return true;
  };
  const go = (n) => { s.step = n; sync(); };

  // ---------- drawers (sound, people) ----------
  const snd = $(".ssnd", L), ppl = $(".ppl", L), scrim = $(".scrim", L);
  const isOpen = (el) => el.classList.contains("show");
  const showSheet = (el, on) => { el.classList.toggle("show", on); scrim.classList.toggle("show", on); el.inert = !on; $(quick ? ".qs" : ".scr", L).inert = on; };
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
    showSheet(snd, on);
    if (on) { renderSounds(); loadLib().then(() => !closing && (renderSounds(), sync())); setTimeout(() => $(".done", snd).focus({ preventScroll: true }), 50); }
    else { stop(); if (rec?.state === "recording") rec.stop(); $('[data-tile="own"]', L)?.focus({ preventScroll: true }); }
  }
  const useRef = (ref, name) => { if (!s.rings) s.ringTouched = true; s.rings = true; s.sound = ref; sync(); markPick(); if (name) { openSound(false); CQ.toast(`Sound set to “${short(name)}”`); } };
  // People drawer: "Everyone" on top, then one row per person, radio on the left.
  function renderPpl() {
    const row = (who, av, name, sub, tag) => `<button class="pr" role="checkbox" aria-checked="false" data-who="${esc(who)}"><span class="rad">${IC.tick}</span>${av}<span class="pr-n">${name}${sub ? `<small>${sub}</small>` : ""}</span>${tag ? `<span class="rtag">${tag}</span>` : ""}</button>`;
    $("[data-plist]", L).innerHTML = `<div class="grp">${row("*", `<span class="av all">${IC.people}</span>`, "Everyone", `${people.length} ${people.length === 1 ? "person" : "people"}`)}</div>
      <div class="grp">${people.map((m) => row(m.id, `<span class="av">${esc(ini(m))}</span>`, esc(fullName(m)), (m.ids || []).some((id) => mine.includes(id)) ? "You" : "", ROLE[m.role] || "")).join("")}</div>`;
    markPpl();
  }
  const markPpl = () => {
    const all = people.every((m) => s.ringFor.has(m.id));
    $$("[data-who]", L).forEach((r) => {
      if (r.dataset.who !== "*") { const on = s.ringFor.has(r.dataset.who); r.classList.toggle("on", on); return r.setAttribute("aria-checked", on); }
      const some = !all && s.ringFor.size > 0; // "Everyone" shows a dash when only some are ticked
      r.classList.toggle("on", all); r.classList.toggle("mixed", some); r.setAttribute("aria-checked", all ? "true" : some ? "mixed" : "false");
    });
  };
  function openPpl(on) {
    showSheet(ppl, on);
    if (on) { s.ringTouched = true; renderPpl(); setTimeout(() => $(".done", ppl).focus({ preventScroll: true }), 50); }
    else $("[data-rfrow]", L)?.focus({ preventScroll: true });
  }
  // Alarm, Date (edit sheet) and Location drawers
  let xOpen = null, lt = 0, lq = null;
  const kb = () => { const v = window.visualViewport; L.style.setProperty("--kb", `${v ? Math.max(0, innerHeight - v.height - v.offsetTop) : 0}px`); };
  function openX(cls, on) {
    const el = $(`.${cls}`, L); if (!el) return;
    showSheet(el, on); xOpen = on ? cls : null;
    if (cls === "xlo") {
      const inp = $('[data-in="loc"]', L);
      if (on) { askGeo(); locSearch(); visualViewport?.addEventListener("resize", kb); visualViewport?.addEventListener("scroll", kb); inp.focus({ preventScroll: true }); } // focus in the tap so the keyboard opens
      else { clearTimeout(lt); lq?.abort(); visualViewport?.removeEventListener("resize", kb); visualViewport?.removeEventListener("scroll", kb); inp.blur(); L.style.removeProperty("--kb"); }
    } else if (on) { if (cls === "xal") Object.values(W).forEach((w) => w.draw()); setTimeout(() => $(".done", el).focus({ preventScroll: true }), 50); }
    if (!on) { sync(); $(`[data-act="${cls === "xlo" ? "loc" : cls}"]`, L)?.focus({ preventScroll: true }); }
  }
  const hl = (n, q) => { const i = n.toLowerCase().indexOf(q.toLowerCase()); return i < 0 ? esc(n) : esc(n.slice(0, i)) + `<u>${esc(n.slice(i, i + q.length))}</u>` + esc(n.slice(i + q.length)); };
  // Photon (photon.komoot.io, no key): after 3 letters and a 0.3 s pause, 4 places. Typed text always works.
  function locSearch() {
    const q = $('[data-in="loc"]', L).value.trim(), box = $("[data-lsug]", L);
    clearTimeout(lt); lq?.abort();
    if (q.length < 3) { box.innerHTML = `<p class="hint">Type a gym, field or building.</p>`; return; }
    lt = setTimeout(async () => {
      const ctl = (lq = new AbortController()), g = geoGet();
      try {
        const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&lang=en${g ? `&lat=${g[0]}&lon=${g[1]}` : ""}`, { signal: ctl.signal });
        if (!r.ok) throw new Error("photon " + r.status);
        const j = await r.json(); if (ctl !== lq || closing) return;
        const seen = new Set(), line = (...a) => a.filter(Boolean).join(", ");
        const rows = (j.features || []).map((x) => x.properties || {})
          .map((p) => [p.name || line([p.housenumber, p.street].filter(Boolean).join(" ")), line(p.name ? [p.housenumber, p.street].filter(Boolean).join(" ") : "", p.city, p.state)])
          .filter(([n]) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase())).slice(0, 4);
        box.innerHTML = rows.length ? rows.map(([n, a], i) => `<button class="sg press" data-loc="${esc(n.slice(0, 40))}" style="animation-delay:${i * 40}ms">${PIN}<span><b>${hl(n, q)}</b>${a ? `<small>${esc(a)}</small>` : ""}</span></button>`).join("")
          : `<p class="hint">No places found. Tap Done to use “${esc(q)}”.</p>`;
      } catch (e) { if (e.name !== "AbortError" && ctl === lq) box.innerHTML = `<p class="hint">Suggestions aren't loading. Tap Done to use what you typed.</p>`; }
    }, 300);
  }
  function toggleWho(who) {
    if (who === "*") s.ringFor = new Set(people.every((m) => s.ringFor.has(m.id)) ? [] : people.map((m) => m.id));
    else s.ringFor.has(who) ? s.ringFor.delete(who) : s.ringFor.add(who);
    if (s.ringFor.size) setErr("det", "");
    CQ.haptic(); markPpl(); sync();
  }

  // Drag a sheet down to close it: from its header, or (quick sheet) from content scrolled to the top.
  function dragDown(hd, sheet, done, body) {
    let dg = null;
    const begin = (e) => { dg = { id: e.pointerId, y: e.clientY, ly: e.clientY, lt: e.timeStamp, dy: 0, v: 0, on: false }; };
    const live = (el, e) => { dg.on = true; dg.y = e.clientY; try { el.setPointerCapture(e.pointerId); } catch {} sheet.style.transition = "none"; };
    hd.addEventListener("pointerdown", (e) => { if (e.button || e.target.closest("button")) return; begin(e); live(hd, e); });
    body?.addEventListener("pointerdown", (e) => { if (e.button || body.scrollTop > 0 || e.target.closest("input,.lw")) return; begin(e); });
    const move = (e) => {
      if (!dg || dg.id !== e.pointerId) return;
      const raw = e.clientY - dg.y;
      if (!dg.on) { // content: only a downward pull while scrolled to the top becomes a sheet drag
        if (Math.abs(raw) < 8) return;
        if (raw < 0 || body.scrollTop > 0) { dg = null; return; }
        return live(body, e);
      }
      dg.dy = raw > 0 ? raw : raw / 5; // a little resistance upwards
      dg.v = (e.clientY - dg.ly) / Math.max(1, e.timeStamp - dg.lt); dg.ly = e.clientY; dg.lt = e.timeStamp;
      sheet.style.transform = `translateY(${dg.dy}px)`;
    };
    const up = () => { if (!dg) return; const { on, dy, v } = dg; dg = null; if (!on) return; sheet.style.transition = ""; sheet.style.transform = ""; if (dy > 110 || (v > 0.5 && dy > 20)) done(); };
    [hd, body].filter(Boolean).forEach((el) => { el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); });
    body?.addEventListener("touchmove", (e) => { if (dg?.on) e.preventDefault(); }, { passive: false }); // keep iOS from scrolling while we drag
  }
  dragDown($(".snd-hd", snd), snd, () => openSound(false));
  dragDown($(".snd-hd", ppl), ppl, () => openPpl(false));
  ["xal", "xda", "xlo"].forEach((c) => { const el = $(`.${c}`, L); if (el) dragDown($(".snd-hd", el), el, () => openX(c, false)); });
  if (quick) dragDown($(".qs-hd", L), $(".qs", L), () => cancel()); // header only: content drags fight touch scrolling

  async function decodeInto(P, blob, errEl, msg) {
    try { const buf = await ac().decodeAudioData(await blob.arrayBuffer()); if (!closing) P.load(buf); return true; }
    catch { P.reset(); P.host?.setAttribute("hidden", ""); if (errEl) errEl.textContent = msg; else CQ.toast(msg); return false; }
  }
  async function useClip(P, name, btn) {
    if (!P.buf || btn.disabled) return;
    P.pause(); const label = btn.textContent, save = $('[data-act="ssave"]', L);
    btn.disabled = save.disabled = true; btn.innerHTML = `<span class="spin" aria-hidden="true"></span>Saving sound`;
    try {
      const data = await encodeClip(P.clip());
      const add = (n) => CQ.rpc("cc_add_sound", { p_team: teamId(), p_name: n, p_data: data });
      // the server's name filter can reject a file name: retry once with a neutral one
      const id = await add(name).catch((e) => { if (!/different name/i.test(e?.message || "")) throw e; name = "Your sound"; return add(name); });
      const ref = `custom:${id}`;
      urls.set(ref, Promise.resolve(data)); if (lib.team === teamId()) lib.list.push({ id, name });
      P.dirty = false;
      if (!closing) useRef(ref, name);
    } catch (e) { CQ.toast(plain(e, "Couldn't save the sound. Try again.")); }
    btn.disabled = save.disabled = false; btn.textContent = label;
  }
  // Header "Save": uploads the clip loaded on the open tab (same as its lime button), else just closes.
  function saveSound() {
    const tab = $('[data-seg="stab"] .on', L)?.dataset.stab, P = tab === "file" ? FP : tab === "rec" ? RP : null;
    if (P?.buf && P.dirty) return useClip(P, tab === "file" ? fname : "Voice memo", $(`[data-act="use${tab}"]`, L));
    openSound(false);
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
    r.onstop = async () => {
      cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); src.disconnect();
      pane.classList.remove("recon"); $("[data-rtime]", L).hidden = $(".meter", L).hidden = true; mic.setAttribute("aria-label", "Record again"); hint.textContent = "Tap to record again."; bars.forEach((b) => b.style.removeProperty("--s"));
      if (closing) return;
      $("[data-rprev]", L).hidden = false;
      const ok = await decodeInto(RP, new Blob(chunks, { type: r.mimeType || "audio/webm" }), err, "Couldn't read that recording. Try again.");
      $("[data-rfoot]", L).hidden = !ok;
    };
    r.start(); pane.classList.add("recon"); $("[data-rtime]", L).hidden = $(".meter", L).hidden = false; mic.setAttribute("aria-label", "Stop recording"); hint.textContent = "Recording. Tap to stop.";
    $("[data-rprev]", L).hidden = true; $("[data-rfoot]", L).hidden = true;
    raf = requestAnimationFrame(loop);
  }

  // Small iOS-style action sheet. Resolves the chosen index, or -1 for Cancel.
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
    // Opened from a day on a weekly alarm: still weekly -> ask which ones; switched to Once -> confirm the series stops.
    if (alarm?.days?.length && date && whenSig() !== when0) { // title, place, people or sound edits never split
      if (s.mode === "rep" && CQ.occursOn(alarm, date) && !CQ.isPaused(alarm, date)) {
        const i = await choose("Change which ones?", `This alarm repeats every week. Change only ${shortDay(date)}, or every week?`, ["Just this day", "Every week"]);
        if (i < 0) return; split = i === 0;
      } else if (s.mode === "once") {
        const on = dates.length === 1 ? longDay(dates[0]) : CQ.daysText({ days: [], dates, paused: [] });
        if (await choose("Stop repeating?", `It becomes a one-time alarm on ${on}.`, ["Make one-time"]) < 0) return;
      }
    } else if (oneDay() && (s.sound !== alarm.sound || s.rings !== (alarm.rings !== false))) split = true; // r10: a sound picked from a list day changes only that day
    const nx = $('[data-act="next"]', L);
    saving = true; nx.disabled = true; nx.innerHTML = `<span class="spin" aria-hidden="true"></span>${quick ? "Saving" : "Setting alarm"}`;
    const p_team = teamId();
    // every field is sent explicitly: null means "keep the current value" on the server ("" clears location)
    const base = { p_team, p_title: s.title.trim() || "Alarm", /* the name is optional; the server needs one */ p_hour: s.h, p_minute: s.m, p_location: s.loc.trim(), p_rings: s.rings, p_sound: s.sound,
      // A: the people list (Reminder sends null so the choice survives a flip back); B: the "Ring me too" switch
      // An existing alarm only sends the list once the people were touched, so people who joined later aren't muted by a title edit.
      ...(A ? { p_ring_me: null, p_ring_for: s.rings && people.length && (!alarm || s.ringTouched) ? [...s.ringFor] : null } : { p_ring_me: s.me }) };
    const ringList = s.rings && people.length ? [...s.ringFor] : null; // the one-day copy is a new alarm: carry the people over
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; // null on update keeps the alarm's own zone
    const shown = split ? { days: [], dates: [date], paused: [] } : { days, dates, paused: [] };
    try {
      if (split) {
        // new one-date copy first, then pause the original; undo the copy if the pause fails
        const nid = await CQ.rpc("cc_save_alarm", { ...base, ...(A ? { p_ring_for: ringList } : {}), p_alarm: null, p_days: [], p_dates: [date], p_tz: alarm.tz || tz });
        try { await CQ.rpc("cc_remove_day", { p_team, p_alarm: alarm.id, p_day: date, p_removed: true }); } // the copy takes this day's place
        catch (e) { await CQ.rpc("cc_delete_alarm", { p_team, p_alarm: nid }).catch(() => {}); throw e; }
      } else await CQ.rpc("cc_save_alarm", { ...base, p_alarm: alarm?.id || null, p_days: days, p_dates: dates, p_tz: alarm ? null : tz });
    } catch (e) {
      saving = false; nx.disabled = false; sync();
      return CQ.toast(plain(e, "Couldn't save. Check your connection."));
    }
    saving = false; nx.disabled = false; sync();
    stop(); CQ.haptic(); s.saved = true;
    CQ.refresh()?.catch?.(() => {}); // the screen behind is fresh by the time the sheet slides away
    if (quick) { CQ.toast(split ? `Changed for ${shortDay(date)} only` : "Alarm saved"); return close(); }
    $("[data-dones]", L).innerHTML = `<b>${esc(base.p_title)}</b><br>${esc(CQ.fmtTime(s.h, s.m))} · ${esc(CQ.daysText(shown))}`;
    $(".donev", L).classList.add("show"); $(".scr", L).inert = true;
    setTimeout(() => $('[data-act="done"]', L).focus({ preventScroll: true }), 80);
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
    setTimeout(() => { behind.forEach((n) => (n.inert = false)); L.remove(); prevFocus?.focus?.({ preventScroll: true }); onClose?.(!!s.saved); }, CQ.RM ? 160 : 260);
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
    if (xOpen) return openX(xOpen, false);
    if (isOpen(ppl)) return openPpl(false);
    if (isOpen(snd)) return openSound(false);
    if (isOpen($(".osh", L))) return openOwn(false);
    if ($(".donev", L)?.classList.contains("show")) return close();
    if (!L.asking) cancel();
  }
  document.addEventListener("keydown", onKey);

  // ---------- wiring ----------
  L.addEventListener("input", (e) => {
    const k = e.target.dataset.in; if (!k) return;
    s[k] = e.target.value; if (k === "title" && s.title.trim()) setErr("time", "");
    if (k === "loc") locSearch();
  });
  $('[data-in="title"]', L).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
  $('[data-in="loc"]', L).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); openX("xlo", false); } });
  L.addEventListener("keydown", (e) => {
    const r = e.target.closest?.(".sr"); if (r && e.target === r && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); useRef(r.dataset.pick); }
  });
  $("[data-file]", L).addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return; e.target.value = "";
    stop(); fname = f.name.replace(/\.[^.]+$/, "").slice(0, 40) || "Your sound";
    $("[data-fname]", L).textContent = f.name; $("[data-fprev]", L).hidden = false; $("[data-fhint]", L).hidden = true;
    const ok = await decodeInto(FP, f, null, "Couldn't read the sound in that file. Try another.");
    $("[data-fprev]", L).hidden = $('[data-act="usefile"]', L).hidden = !ok; $("[data-fhint]", L).hidden = ok;
    const pb = $('[data-act="pick"]', L), has = ok || !!FP.buf; // lime while it's the only action, outline once "Use this sound" shows
    pb.textContent = has ? "Choose a different file" : "Choose audio or video"; pb.classList.toggle("lime", !has); pb.classList.toggle("ghost", has);
  });
  L.addEventListener("click", (e) => {
    const t = e.target.closest("[data-act],[data-tg],[data-st],[data-ap],[data-rmode],[data-tile],[data-who],[data-date],[data-dow],[data-cm],[data-stab],[data-play],[data-pick],[data-loc]");
    if (!t || saving) return;
    const d = t.dataset;
    if (d.st) { const [k, n] = d.st.split(":"); return W[k].step(+n); }
    if (d.ap) return setAp(d.ap === "1");
    if (d.tg) { s[d.tg] = !s[d.tg]; CQ.haptic(); return sync(); }
    if (d.tile) return pickTile(d.tile, t);
    if (d.who) return toggleWho(d.who);
    if (d.rmode) {
      const was = s.mode; s.mode = d.rmode;
      if (d.rmode === "rep" && !s.days.length) s.days = [...new Set(s.dates.map((k) => parse(k).getDay()))]; // carry picked dates over
      if (d.rmode === "once" && was !== "once" && alarm?.days?.length && date && date >= today) { s.dates = [date]; s.cm = clamp(monthsFrom(date), 0, 11); } // weekly opened from a day: that day only
      setErr("day", ""); return sync();
    }
    if (d.date) { const k = d.date; s.dates = s.dates.includes(k) ? s.dates.filter((x) => x !== k) : [...s.dates, k]; s.popK = k; setErr("day", ""); return sync(); }
    if (d.dow) { const n = +d.dow; s.days = s.days.includes(n) ? s.days.filter((x) => x !== n) : [...s.days, n]; setErr("day", ""); return sync(); }
    if (d.cm) { s.cm = clamp(s.cm + +d.cm, 0, 11); return sync(); }
    if (d.stab) return setTab(d.stab);
    if (d.loc) { s.loc = d.loc; $('[data-in="loc"]', L).value = d.loc; CQ.haptic(); return openX("xlo", false); }
    if (d.play) return preview(d.play, t);
    if (d.pick) { useRef(d.pick); if (isOpen($(".osh", L))) openOwn(false); return; }
    switch (d.act) {
      case "sound": return openSound(true);
      case "ppl": return openPpl(true);
      case "pclose": return openPpl(false);
      case "xal": case "xda": return openX(d.act, true);
      case "loc": return openX("xlo", true);
      case "xclose": return xOpen && openX(xOpen, false);
      case "sclose": return xOpen ? openX(xOpen, false) : isOpen(ppl) ? openPpl(false) : isOpen($(".osh", L)) ? openOwn(false) : openSound(false);
      case "oclose": return openOwn(false);
      case "orec": openOwn(false); openSound(true); return setTab("rec");
      case "ofile": openOwn(false); openSound(true); setTab("file"); return $("[data-file]", L).click();
      case "ssave": return saveSound();
      case "pick": return $("[data-file]", L).click();
      case "usefile": return useClip(FP, fname, t);
      case "userec": return useClip(RP, "Voice memo", t);
      case "rec": return toggleRec();
      case "del": return del();
      case "cancel": return cancel();
      case "done": return close();
      case "prev": return s.step && go(s.step - 1);
      case "toDay": return go(order.indexOf("day"));
      case "next":
        if (quick) { // one page: show the first problem
          const bad = ["time", "day", "det"].find((k) => !valid(k));
          if (bad === "day") openX("xda", true);
          else if (bad) $(`[data-err="${bad}"]`, L)?.scrollIntoView({ block: "nearest", behavior: CQ.RM ? "auto" : "smooth" });
          return bad || finish();
        }
        if (!valid(order[s.step])) return;
        if (s.step < 2) return go(s.step + 1);
        // Last step: make sure earlier steps are still fine (B order can skip back)
        for (let i = 0; i < 2; i++) if (!valid(order[i])) return go(i);
        return finish();
    }
  });

  const sp = $(".spages", L), spDots = $$(".sdots i", L);
  const spIdx = () => Math.round(sp.scrollLeft / sp.clientWidth);
  const spMark = () => { const i = spIdx(); spDots.forEach((d, j) => d.classList.toggle("on", i === j)); };
  sp.addEventListener("scroll", spMark, { passive: true });
  sync();
  { const pg = $(".stile.sel", L)?.closest(".sgrid"); if (pg) sp.scrollLeft = [...sp.children].indexOf(pg) * sp.clientWidth; spMark(); }
  requestAnimationFrame(() => requestAnimationFrame(() => { L.classList.add("show"); $(quick ? ".qx" : '[data-act="cancel"]', L).focus({ preventScroll: true }); }));
  if (String(s.sound).startsWith("custom:")) loadLib().then(() => !closing && sync());
}
const open = (o) => editor(o, false);
// Quick edit is for existing alarms; a new one still gets the 3 steps.
const quick = (o = {}) => editor(o, !!o.alarm);

window.CQSounds = CQSounds;
window.CQEditor = { open, quick };
})();
