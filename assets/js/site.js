/* Tamizio v3 scroll scenes. Plain JS + Motion (window.Motion = {animate, scroll, inView, stagger}).
   Reads scroll position only in one rAF per scroll; layout offsets are cached on resize. */
(function () {
  "use strict";
  var doc = document.documentElement;
  var M = window.Motion || {};
  var reduce = doc.classList.contains("reduce");
  var mq = matchMedia("(min-width: 1024px)");
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var ease = function (t) { return 1 - Math.pow(1 - t, 3); };
  var fmt = function (n) { return Math.round(n).toLocaleString("en-US"); };
  var scenes = function () { return doc.classList.contains("scenes"); };

  function onView(el, cb, opts) {
    opts = opts || {};
    if (M.inView) return M.inView(el, function () { cb(el); }, { margin: opts.margin, amount: opts.amount || 0.2 });
    if (!("IntersectionObserver" in window)) { cb(el); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { cb(el); io.unobserve(el); } });
    }, { rootMargin: opts.margin || "0px", threshold: opts.amount || 0.2 });
    io.observe(el);
  }

  /* ---------------------------------------------------------------- state */
  var nav = $("[data-nav]");
  var grounds = $$("main [data-ground], footer[data-ground]");
  var meshes = $$(".mesh");
  var off = { grounds: [] };
  var vh = innerHeight;

  function absTop(el) { var t = 0; while (el) { t += el.offsetTop; el = el.offsetParent; } return t; }

  /* ---------------------------------------------------------------- catch */
  var catchSec = $("[data-catch]");
  var ticket = $("[data-ticket]");
  var tp = ticket && $("p", ticket);
  var scan = ticket && $(".ticket__scan", ticket);
  var toks = ticket ? $$("[data-tok]", ticket) : [];
  var meter = {}; $$("[data-meter]").forEach(function (el) { meter[el.getAttribute("data-meter")] = el; });
  var meterBar = $("[data-meter-bar]");
  var tokInfo = [], tLines = 1, tLh = 1, catchPlayed = false;

  function measureTicket() {
    if (!tp) return;
    tLh = parseFloat(getComputedStyle(tp).lineHeight) || 40;
    tLines = Math.max(1, Math.round(tp.offsetHeight / tLh));
    var w = tp.offsetWidth || 1;
    tokInfo = toks.map(function (t) {
      var line = Math.floor((t.offsetTop + t.offsetHeight / 2) / tLh);
      var xf = (t.offsetLeft + t.offsetWidth / 2) / w;
      return { el: t, at: line + 0.3 + 0.4 * xf, kind: t.classList.contains("tok--ps") ? "ps" : t.classList.contains("tok--keep") ? "keep" : "rm" };
    });
  }

  function setTicket(s, showScan) {
    /* s: 0..1 progress of the sieve through the ticket */
    var pos = s * (tLines + 0.2), c = { rm: 0, ps: 0, keep: 0 };
    tokInfo.forEach(function (ti) {
      var on = pos >= ti.at;
      ti.el.classList.toggle("is-on", on);
      ti.el.classList.toggle("is-hit", !on && pos >= ti.at - 0.45);
      if (on) c[ti.kind]++;
    });
    if (scan) scan.style.top = (tp.offsetTop + Math.min(pos, tLines) * tLh) + "px";
    ticket.classList.toggle("is-scanning", !!showScan && s > 0 && s < 1);
    if (meter.found) meter.found.textContent = c.rm + c.ps + c.keep;
    if (meter.rm) meter.rm.textContent = c.rm;
    if (meter.ps) meter.ps.textContent = c.ps;
    if (meter.keep) meter.keep.textContent = c.keep;
    if (meter.records) meter.records.textContent = fmt(120000 * s);
    if (meterBar) meterBar.style.setProperty("--p", s.toFixed(4));
  }

  function playTicket() {
    if (catchPlayed) return; catchPlayed = true;
    if (M.animate) M.animate(0, 1, { duration: 4.2, ease: "linear", onUpdate: function (v) { if (!scenes()) setTicket(v, true); } });
    else setTicket(1, false);
  }

  /* ---------------------------------------------------------------- local */
  var stretch = $("[data-stretch]");
  var diagram = $("[data-diagram]");

  /* ---------------------------------------------------------------- deck */
  var cards = $$("[data-card]");

  /* ---------------------------------------------------------------- paper */
  var FOCUS = [{ x: .50, y: .250, z: 1.12, box: [.06, .205, .87, .115] }, { x: .50, y: .440, z: 1.08, box: [.06, .325, .87, .230] },
    { x: .27, y: .705, z: 1.65, box: [.06, .625, .43, .165] }, { x: .72, y: .700, z: 1.65, box: [.51, .625, .43, .150] }];
  var paper = $("[data-paper]"), inner = $("[data-paper-inner]"), pbox = $("[data-paper-box]");
  var chapters = $$(".chapter[data-chapter]");
  var activeCh = -1;

  function setChapter(i) {
    if (!paper || i === activeCh) return;
    activeCh = i;
    chapters.forEach(function (c, k) { c.classList.toggle("is-active", k === i); });
    if (i < 0 || !scenes()) {
      inner.style.setProperty("--tx", "0%"); inner.style.setProperty("--ty", "0%"); inner.style.setProperty("--z", "1");
      paper.classList.remove("is-focus"); return;
    }
    var f = FOCUS[i], lim = (f.z - 1) / 2 * 100;
    inner.style.setProperty("--tx", clamp(f.z * (0.5 - f.x) * 100, -lim, lim).toFixed(2) + "%");
    inner.style.setProperty("--ty", clamp(f.z * (0.5 - f.y) * 100, -lim, lim).toFixed(2) + "%");
    inner.style.setProperty("--z", f.z);
    pbox.style.setProperty("--bl", f.box[0]); pbox.style.setProperty("--bt", f.box[1]);
    pbox.style.setProperty("--bw", f.box[2]); pbox.style.setProperty("--bh", f.box[3]);
    paper.classList.add("is-focus");
  }

  /* ---------------------------------------------------------------- measure + frame */
  function measure() {
    vh = innerHeight;
    off.grounds = grounds.map(function (g) { var t = absTop(g); return [t, t + g.offsetHeight, g.getAttribute("data-ground")]; });
    off.docH = doc.scrollHeight;
    if (catchSec) { off.catchTop = absTop(catchSec); off.catchH = catchSec.offsetHeight; }
    if (stretch) off.stretchTop = absTop(stretch);
    if (diagram) { off.diagTop = absTop(diagram); off.diagH = diagram.offsetHeight; }
    measureTicket();
  }

  var ticking = false;
  function request() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }

  function frame() {
    ticking = false;
    var y = scrollY;

    /* nav ground + progress */
    if (nav) {
      var probe = y + 32, g = "blue";
      for (var i = 0; i < off.grounds.length; i++) if (probe >= off.grounds[i][0] && probe < off.grounds[i][1]) { g = off.grounds[i][2]; break; }
      if (nav.getAttribute("data-on") !== g) nav.setAttribute("data-on", g);
      nav.classList.toggle("is-top", y < 8);
      nav.style.setProperty("--p", clamp(y / Math.max(1, off.docH - vh), 0, 1).toFixed(4));
    }
    if (reduce) return;

    /* mesh drift: the sieve strips slide sideways with scroll */
    var mx = ((y * 0.12) % 12).toFixed(2) + "px";
    for (var m = 0; m < meshes.length; m++) meshes[m].style.setProperty("--mx", mx);

    /* 01 catch: scrubbed redaction (desktop pin) */
    if (catchSec && scenes()) {
      var p = clamp((y - off.catchTop) / Math.max(1, off.catchH - vh), 0, 1);
      setTicket(clamp((p - 0.06) / 0.84, 0, 1), true);
    }

    /* 02 local: headline width + diagram draw */
    if (stretch) {
      var ps = clamp((y + vh * 0.95 - off.stretchTop) / (vh * 0.7), 0, 1), e = ps * ps * (3 - 2 * ps);
      stretch.style.setProperty("--w", (62 + 63 * e).toFixed(1) + "%");
      stretch.style.setProperty("--o", ((1 - e) * 14).toFixed(2) + "vw");
    }
    if (diagram) {
      var pd = clamp((y + vh * 0.9 - off.diagTop) / (off.diagH + vh * 0.25), 0, 1);
      diagram.style.setProperty("--d", (1 - clamp(pd / 0.8, 0, 1)).toFixed(4));
      var bo = clamp((pd - 0.78) / 0.18, 0, 1);
      diagram.style.setProperty("--bo", bo.toFixed(3));
      diagram.style.setProperty("--bs", (0.3 + 0.7 * ease(bo)).toFixed(3));
    }

    /* 03 deck: earlier cards shrink and dim as the next one covers them */
    if (cards.length && scenes()) {
      var tops = cards.map(function (c) { return c.getBoundingClientRect().top; });
      var navH = 64;
      cards.forEach(function (c, k) {
        var depth = 0;
        for (var j = k + 1; j < cards.length; j++) {
          var stick = navH + 24 + j * 22;
          depth += clamp(1 - (tops[j] - stick) / Math.max(1, vh - stick), 0, 1);
        }
        c.style.setProperty("--s", (1 - depth * 0.05).toFixed(4));
        c.style.setProperty("--dim", (depth * 0.16).toFixed(3));
      });
    } else if (cards.length) {
      cards.forEach(function (c) { c.style.removeProperty("--s"); c.style.removeProperty("--dim"); });
    }
  }

  /* ---------------------------------------------------------------- init */
  function init() {
    measure();

    if (reduce) {
      setTicket(1, false);
      frame();
      window.addEventListener("scroll", request, { passive: true });
      window.addEventListener("resize", function () { measure(); request(); });
      return;
    }

    setTicket(0, false);

    /* below the pin breakpoint, the ticket plays once when it comes into view */
    if (ticket) onView(ticket, function () { if (!scenes()) playTicket(); }, { amount: 0.45 });

    /* reveals, staggered among siblings */
    $$("[data-reveal]").forEach(function (el) {
      var sib = $$("[data-reveal]", el.parentElement).filter(function (s) { return s.parentElement === el.parentElement; });
      el.style.setProperty("--rd", (sib.indexOf(el) * 0.09).toFixed(2) + "s");
      onView(el, function () { el.classList.add("is-in"); }, { amount: 0.15 });
    });

    /* figures count up */
    $$("[data-count]").forEach(function (el) {
      var to = parseFloat(el.getAttribute("data-to")), dec = +(el.getAttribute("data-dec") || 0), suf = el.getAttribute("data-suffix") || "";
      var show = function (v) { el.textContent = (dec ? v.toFixed(dec) : fmt(v)) + suf; };
      if (!M.animate) return;
      show(0);
      onView(el, function () { M.animate(0, to, { duration: 1.6, ease: [0.2, 0.8, 0.2, 1], onUpdate: show, onComplete: function () { show(to); } }); }, { amount: 0.5 });
    });

    /* pack walkthrough: chapter in the middle band of the viewport sets the focus */
    chapters.forEach(function (c, i) {
      if (M.inView) M.inView(c, function () { setChapter(i); }, { margin: "-48% 0px -48% 0px", amount: 0 });
    });

    /* stamp */
    var stamp = $("[data-stamp]");
    if (stamp) onView(stamp, function () { stamp.classList.add("is-in"); }, { amount: 0.6 });

    /* scenes breakpoint */
    var onMq = function () {
      doc.classList.toggle("scenes", mq.matches);
      activeCh = -2; setChapter(-1);
      measure();
      if (!mq.matches) setTicket(catchPlayed ? 1 : 0, false);
      request();
    };
    if (mq.addEventListener) mq.addEventListener("change", onMq); else if (mq.addListener) mq.addListener(onMq);

    window.addEventListener("scroll", request, { passive: true });
    var rT = 0;
    window.addEventListener("resize", function () { clearTimeout(rT); rT = setTimeout(function () { measure(); request(); }, 100); });
    if ("ResizeObserver" in window) new ResizeObserver(function () { measure(); request(); }).observe(document.body);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measure(); request(); });
    request();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
