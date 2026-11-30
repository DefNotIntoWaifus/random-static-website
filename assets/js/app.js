/* Tamizio: page interactions. Smooth scroll (Lenis), reveals, live redaction demo, CI calculator,
   pack walkthrough, roadmap fill, spotlight/tilt cards, magnetic CTA, ambient sound, pause toggle. */
import Lenis from "lenis";

const root = document.documentElement;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
const paused = () => root.classList.contains("paused");

/* ------------------------------------------------------------ smooth scroll */
let lenis = null;
if (!reduce) {
  lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true });
  const loop = t => { lenis.raf(t); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
$$('a[href^="#"]').forEach(a => a.addEventListener("click", e => {
  const id = a.getAttribute("href"); const el = id.length > 1 && document.querySelector(id);
  if (!el) return; e.preventDefault();
  if (lenis) lenis.scrollTo(el, { offset: id === "#top" ? 0 : -10, duration: 1.4 }); else el.scrollIntoView();
  history.replaceState(null, "", id);
}));

/* ------------------------------------------------------- pause motion toggle */
const motionBtn = $("[data-motion]");
function syncMotion() { const p = paused(); motionBtn.setAttribute("aria-pressed", String(p)); motionBtn.title = "Pause motion"; }
motionBtn.addEventListener("click", () => {
  root.classList.toggle("paused");
  try { localStorage.setItem("tamizio-motion", paused() ? "paused" : "on"); } catch (e) {}
  syncMotion();
});
syncMotion();

/* ------------------------------------------------------------ in-view helper */
function onView(els, cb, opts = { threshold: 0.2 }) {
  if (!("IntersectionObserver" in window)) { els.forEach(el => cb(el)); return; }
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { cb(e.target); io.unobserve(e.target); } }), opts);
  els.forEach(el => io.observe(el));
}

/* word-by-word reveal on titles */
$$("[data-words]").forEach(el => {
  const words = el.textContent.trim().split(/\s+/);
  el.setAttribute("aria-label", el.textContent.trim());
  el.innerHTML = words.map((w, i) => `<span class="w" aria-hidden="true" style="--i:${i}">${w.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span>`).join(" ");
});
onView($$("[data-words]"), el => el.classList.add("is-in"), { threshold: 0.4 });
onView($$(".reveal"), el => el.classList.add("is-in"), { threshold: 0.1 });

/* decrypt effect on eyebrows */
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%*/[]";
onView($$("[data-scramble]"), el => {
  if (reduce || paused()) return;
  const final = el.textContent; const len = final.length; const t0 = performance.now(); const dur = 700;
  const step = now => {
    const p = Math.min(1, (now - t0) / dur); const n = Math.floor(p * len);
    el.textContent = final.slice(0, n) + Array.from(final.slice(n), ch => ch === " " ? " " : GLYPHS[(Math.random() * GLYPHS.length) | 0]).join("");
    if (p < 1) requestAnimationFrame(step); else el.textContent = final;
  };
  requestAnimationFrame(step);
}, { threshold: 0.8 });

/* number tickers */
onView($$("[data-count]"), el => {
  if (reduce || paused()) return;
  const end = parseFloat(el.dataset.count); const dec = +(el.dataset.dec || 0); const t0 = performance.now(); const dur = 1400;
  const fmt = v => v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const step = now => { const p = Math.min(1, (now - t0) / dur); const e = 1 - Math.pow(1 - p, 4); el.textContent = fmt(end * e); if (p < 1) requestAnimationFrame(step); else el.textContent = fmt(end); };
  requestAnimationFrame(step);
}, { threshold: 0.6 });

/* CI chart bars grow in */
onView($$(".ci"), el => el.classList.add("is-in"), { threshold: 0.3 });

/* ------------------------------------------------------ spotlight + tilt */
$$("[data-spot], .card").forEach(el => {
  el.addEventListener("pointermove", e => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`); el.style.setProperty("--my", `${e.clientY - r.top}px`);
    if (finePointer && el.classList.contains("tilt") && !reduce && !paused()) {
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--ry", `${x * 6}deg`); el.style.setProperty("--rx", `${-y * 6}deg`);
    }
  });
  el.addEventListener("pointerleave", () => { el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); });
});
const foot = $(".footer__word");
if (foot) addEventListener("pointermove", e => { const r = foot.getBoundingClientRect(); foot.style.setProperty("--mx", `${e.clientX - r.left}px`); foot.style.setProperty("--my", `${e.clientY - r.top}px`); }, { passive: true });

/* magnetic CTA */
const mega = $("[data-magnet]");
if (mega && finePointer) {
  addEventListener("pointermove", e => {
    if (reduce || paused()) return;
    const r = mega.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); const R = Math.max(r.width, 260);
    const k = d < R ? (1 - d / R) * 0.22 : 0;
    mega.style.setProperty("--tx", `${dx * k}px`); mega.style.setProperty("--ty", `${dy * k}px`);
  }, { passive: true });
}

/* ------------------------------------------------- scroll-linked: progress, road */
const bar = $("[data-progress]"); const road = $("[data-road]"); const roadFill = $("[data-road-fill]");
const stageEl = $("[data-stage]"); const fb = $("[data-fallback]");
const navEl = $("[data-nav]"); let navY = window.scrollY;
function onScroll() {
  const y = window.scrollY, H = innerHeight, max = document.documentElement.scrollHeight - H;
  // the bar slides away while you scroll down (so it never covers text) and comes back when you scroll up
  if (navEl) {
    if (y < 80 || navEl.contains(document.activeElement)) navEl.classList.remove("nav--hide");
    else if (y > navY + 6) navEl.classList.add("nav--hide");
    else if (y < navY - 6) navEl.classList.remove("nav--hide");
    if (Math.abs(y - navY) > 6 || y < 80) navY = y;
  }
  if (bar) bar.style.setProperty("--p", (max > 0 ? y / max : 0).toFixed(4));
  if (road && roadFill && !reduce) {
    const r = road.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (H * 0.6 - r.top) / r.height));
    roadFill.style.setProperty("--f", f.toFixed(3));
    $$(".road__list li", road).forEach(li => li.classList.toggle("is-lit", li.getBoundingClientRect().top < H * 0.6));
  }
  if (fb && stageEl && !stageEl.classList.contains("is-gl")) {
    const what = $("#what").offsetTop, pilot = $("#pilot").offsetTop;
    const a = Math.min(1, y / Math.min(H, what)); const b = Math.max(0, Math.min(1, (y - (pilot - H)) / (H * 0.9)));
    const x = (22 + (-24 - 22) * a) * (1 - b);
    fb.style.setProperty("--fx", x.toFixed(2));
  }
}
addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", onScroll); onScroll();

/* ----------------------------------------------------------- live demo */
const TYPES = [
  { k: "EMAIL", re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, def: "remove" },
  { k: "IBAN", re: /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g, def: "remove" },
  { k: "CUSTOMER_ID", re: /\bCUST-\d{4,7}\b/g, def: "pseudo" },
  { k: "DNI", re: /\b\d{8}[A-HJ-NP-TV-Z]\b/g, def: "remove" },
  { k: "NIE", re: /\b[XYZ]\d{7}[A-HJ-NP-TV-Z]\b/g, def: "remove" },
  { k: "PHONE", re: /(?:\+\d{1,3}[ -]?)?\b[6789]\d{2}[ -]?\d{3}[ -]?\d{3}\b|\+\d{1,3}[ -]?\d{2,4}(?:[ -]?\d{2,4}){2,3}/g, def: "remove" },
  { k: "ADDRESS", re: /\b(?:Calle|C\/|Avenida|Avda\.?|Plaza|Paseo|Carrer)\s+(?:de\s+(?:la\s+)?)?[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+)*,?\s+\d+[A-Za-z]?\b|\b\d+\s+[A-Z][a-z]+\s+(?:Street|St|Road|Rd|Avenue|Ave|Lane)\b/g, def: "remove" },
  { k: "NAME", re: /\b(?:Ana|María|Maria|José|Jose|Juan|Carlos|Laura|Lucía|Lucia|Pablo|Javier|Elena|Sofía|Sofia|David|Marta|Tom|John|Sarah|Emma|James|Michael|Anna|Peter|Paul|Andrea|Sergio|Pedro|Carmen|Isabel|Miguel|Antonio|Manuel|Francisco|Luis|Diego|Alba|Irene|Raquel|Jorge|Alejandro|Daniel|Cristina|Paula|Mark|Lisa|Kate|Ben|Alice)\b(?:\s+(?!Support\b)[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){0,2}/g, def: "remove" }
];
const demo = $("[data-demo]");
if (demo) {
  const input = $("[data-demo-in]", demo), out = $("[data-demo-out]", demo), rulesEl = $("[data-demo-rules]", demo);
  const stats = { found: $("[data-demo-found]", demo), removed: $("[data-demo-removed]", demo), ps: $("[data-demo-ps]", demo), kept: $("[data-demo-kept]", demo) };
  const mode = {}; TYPES.forEach(t => mode[t.k] = t.def);
  const key = Math.random().toString(36).slice(2);
  const hash = s => { let h = 0x811c9dc5; const str = key + s; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, "0"); };
  const LABEL = { remove: "Remove", pseudo: "Pseudonymise", keep: "Keep" };
  TYPES.forEach(t => {
    const wrap = document.createElement("div"); wrap.className = "rule";
    const name = document.createElement("span"); name.className = "rule__name"; name.textContent = t.k.replace("_", " ").toLowerCase();
    const seg = document.createElement("span"); seg.className = "rule__seg"; seg.setAttribute("role", "group"); seg.setAttribute("aria-label", `${name.textContent}: what to do`);
    ["remove", "pseudo", "keep"].forEach(m => {
      const b = document.createElement("button"); b.type = "button"; b.textContent = LABEL[m]; b.setAttribute("aria-pressed", String(mode[t.k] === m));
      b.addEventListener("click", () => { mode[t.k] = m; $$("button", seg).forEach(x => x.setAttribute("aria-pressed", String(x === b))); render(); });
      seg.appendChild(b);
    });
    wrap.append(name, seg); rulesEl.appendChild(wrap);
  });
  function render() {
    const text = input.value.slice(0, 4000);
    const hits = [];
    TYPES.forEach(t => { t.re.lastIndex = 0; let m; while ((m = t.re.exec(text))) { if (m[0].trim().length < 2) continue; hits.push({ s: m.index, e: m.index + m[0].length, k: t.k, v: m[0] }); } });
    hits.sort((a, b) => a.s - b.s || (b.e - b.s) - (a.e - a.s));
    const kept = []; let end = -1; hits.forEach(h => { if (h.s >= end) { kept.push(h); end = h.e; } });
    out.textContent = "";
    let i = 0; const c = { found: 0, removed: 0, ps: 0, kept: 0 };
    kept.forEach(h => {
      if (h.s > i) out.appendChild(document.createTextNode(text.slice(i, h.s)));
      const span = document.createElement("span"); const m = mode[h.k]; c.found++;
      if (m === "remove") { span.className = "tag"; span.textContent = `[${h.k}]`; c.removed++; }
      else if (m === "pseudo") { span.className = "tag tag--ps"; span.textContent = `h:${hash(h.v)}`; c.ps++; }
      else { span.className = "tag tag--keep"; span.textContent = h.v; c.kept++; }
      out.appendChild(span); i = h.e;
    });
    if (i < text.length) out.appendChild(document.createTextNode(text.slice(i)));
    for (const k in c) if (stats[k]) stats[k].textContent = String(c[k]);
  }
  let tmo = 0; input.addEventListener("input", () => { clearTimeout(tmo); tmo = setTimeout(render, 80); });
  render();
}

/* ----------------------------------------------------- CI calculator (Wilson) */
const calc = $("[data-ci-calc]");
if (calc) {
  const range = $("[data-ci-range]", calc), nOut = $("[data-ci-n]", calc), out = $("[data-ci-out]", calc), band = $("[data-ci-band]", calc), hrs = $("[data-ci-hours]", calc);
  const P = 32 / 480, Z = 1.96, MAXP = 20;
  const upd = () => {
    const n = +range.value; const d = 1 + Z * Z / n; const c = P + Z * Z / (2 * n); const h = Z * Math.sqrt(P * (1 - P) / n + Z * Z / (4 * n * n));
    const lo = (c - h) / d * 100, hi = (c + h) / d * 100;
    nOut.textContent = String(n); out.textContent = `${lo.toFixed(1)}–${hi.toFixed(1)}%`;
    band.style.left = `${lo / MAXP * 100}%`; band.style.width = `${(hi - lo) / MAXP * 100}%`;
    const h1 = Math.max(1, Math.round(n / 480 * 2)), h2 = Math.max(h1 + 1, Math.round(n / 480 * 4));
    hrs.textContent = `· about ${h1} to ${h2} hours of labelling`;
  };
  range.addEventListener("input", upd); upd();
}

/* ----------------------------------------------------- pack walkthrough */
const walk = $("[data-walk]");
if (walk) {
  const FOCUS = [
    { x: .50, y: .250, z: 1.12, box: [.06, .205, .87, .115], t: "The dataset checked, its fingerprint, and the totals: found, removed, pseudonymised, kept." },
    { x: .50, y: .440, z: 1.08, box: [.06, .325, .87, .230], t: "Per PII type, the share missed on your labelled sample, each with a 95% confidence interval. A type with zero misses is not called clean." },
    { x: .27, y: .705, z: 1.65, box: [.06, .625, .43, .165], t: "The same engines and settings on an open English and Spanish set, so you can compare tools on equal terms." },
    { x: .72, y: .700, z: 1.65, box: [.51, .625, .43, .150], t: "Attachments, other languages, special-category data: every gap is listed. Then a line for your DPO to sign." }
  ];
  const RATIO = 1755 / 1240;
  const paper = $("[data-paper]", walk), inner = $("[data-paper-in]", walk), box = $("[data-paper-box]", walk), txt = $("[data-ch-txt]", walk);
  const tabs = $$("[data-ch]", walk);
  let cur = 0;
  function show(i) {
    cur = i; const f = FOCUS[i];
    const fw = paper.clientWidth, fh = paper.clientHeight, ih = fw * RATIO, s = f.z;
    let tx = fw / 2 - f.x * fw * s, ty = fh / 2 - f.y * ih * s;
    tx = Math.min(0, Math.max(fw - fw * s, tx)); ty = Math.min(0, Math.max(fh - ih * s, ty));
    inner.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
    Object.assign(box.style, { left: `${f.box[0] * 100}%`, top: `${f.box[1] * 100}%`, width: `${f.box[2] * 100}%`, height: `${f.box[3] * 100}%` });
    txt.textContent = f.t;
    tabs.forEach((b, j) => { b.setAttribute("aria-selected", String(j === i)); b.tabIndex = j === i ? 0 : -1; });
  }
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => show(i));
    b.addEventListener("keydown", e => { if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); tabs[(i + 1) % 4].focus(); show((i + 1) % 4); } if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); tabs[(i + 3) % 4].focus(); show((i + 3) % 4); } });
  });
  addEventListener("resize", () => show(cur));
  show(0);
}

/* ------------------------------------------------------- ambient sound */
const soundBtn = $("[data-sound]");
let audio = null;
function startSound() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  const ctx = new AC(); const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520; lp.Q.value = 0.7; lp.connect(master);
  [55, 82.4, 110.3, 164.8].forEach((f, i) => { const o = ctx.createOscillator(); o.type = i % 2 ? "triangle" : "sine"; o.frequency.value = f; o.detune.value = (i - 1.5) * 4; const g = ctx.createGain(); g.gain.value = [0.5, 0.25, 0.18, 0.08][i]; o.connect(g); g.connect(lp); o.start(); });
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 260; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
  master.gain.linearRampToValueAtTime(0.06, ctx.currentTime + 2.5);
  return { ctx, master };
}
soundBtn.addEventListener("click", () => {
  const on = soundBtn.getAttribute("aria-pressed") !== "true";
  soundBtn.setAttribute("aria-pressed", String(on));
  if (on) { if (!audio) audio = startSound(); else { audio.ctx.resume(); audio.master.gain.cancelScheduledValues(audio.ctx.currentTime); audio.master.gain.linearRampToValueAtTime(0.06, audio.ctx.currentTime + 1.2); } }
  else if (audio) { audio.master.gain.cancelScheduledValues(audio.ctx.currentTime); audio.master.gain.linearRampToValueAtTime(0, audio.ctx.currentTime + 0.6); setTimeout(() => audio && audio.ctx.suspend(), 700); }
});

/* accordion: one open at a time */
$$("[data-acc] details").forEach(d => d.addEventListener("toggle", () => { if (d.open) $$("[data-acc] details").forEach(o => { if (o !== d) o.open = false; }); }));

/* re-measure the 3D layout once fonts and images settle */
addEventListener("load", () => { if (window.__tamizioScene) window.__tamizioScene.measure(); onScroll(); });
