/* Tamizio v3 scroll scenes. Plain JS + Motion (window.Motion = {animate, scroll, inView, stagger}).
   One rAF per scroll reads scrollY only; every layout offset is cached in measure() (resize / fonts / RO). */
(function () {
  "use strict";
  var doc = document.documentElement;
  var M = window.Motion || {};
  var reduce = doc.classList.contains("reduce");
  var mq = matchMedia("(min-width: 1024px)");
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var fmt = function (n) { return Math.round(n).toLocaleString("en-US"); };
  var scenes = function () { return doc.classList.contains("scenes"); };
  var paused = function () { return doc.classList.contains("paused"); };
  var setVar = function (el, k, v) { if (el._v === undefined) el._v = {}; if (el._v[k] !== v) { el._v[k] = v; el.style.setProperty(k, v); } };
  var unVar = function (el, k) { if (el._v && el._v[k] !== undefined) { delete el._v[k]; el.style.removeProperty(k); } };

  /* stored motion preference: applied before canvas.js listeners need it (script runs at end of body) */
  var STORE = "tamizio-motion";
  try { if (localStorage.getItem(STORE) === "paused") doc.classList.add("paused"); } catch (e) {}

  /* inView once (cb return ignored) */
  function onView(el, cb, opts) {
    opts = opts || {};
    if (M.inView) return M.inView(el, function () { cb(el); }, { margin: opts.margin, amount: opts.amount || 0.2 });
    if (!("IntersectionObserver" in window)) { cb(el); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { cb(el); io.unobserve(el); } });
    }, { rootMargin: opts.margin || "0px", threshold: opts.amount || 0.2 });
    io.observe(el);
  }
  /* inView with enter + leave, keeps watching */
  function watch(el, enter, leave, opts) {
    opts = opts || {};
    if (M.inView) return M.inView(el, function () { enter(el); return function () { leave(el); }; }, { margin: opts.margin, amount: opts.amount || 0 });
    if (!("IntersectionObserver" in window)) { enter(el); return; }
    new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) enter(el); else leave(el); });
    }, { rootMargin: opts.margin || "0px", threshold: opts.amount || 0 }).observe(el);
  }

  /* ---------------------------------------------------------------- state */
  var nav = $("[data-nav]");
  var grounds = $$("main [data-ground], footer[data-ground]");
  var meshes = $$(".mesh");
  var meshOn = [];
  var off = { grounds: [], cards: [] };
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
  var tokInfo = [], tLines = 1, tLh = 1, tTop = 0, catchPlayed = false, lastS = -1;
  var tickAnim = null, meterReady = false;
  var raws = ticket ? $$(".tok__raw", ticket) : [];
  /* below the pin breakpoint the ticket tightens by crossfade, not reflow (CLS 0): an aria-hidden copy of the
     paragraph with the removed/pseudonymised raws stripped sits over the original; only opacity changes */
  var tightP = null, softOK = false, softT = 0;
  function buildTightP() {
    if (tightP || !tp) return;
    tightP = tp.cloneNode(true);
    tightP.setAttribute("aria-hidden", "true");
    tightP.className = "ticket__tight";
    $$(".vh", tightP).forEach(function (n) { n.parentNode.removeChild(n); });
    $$("[data-tok]", tightP).forEach(function (t) {
      t.removeAttribute("data-tok"); t.classList.remove("is-hit"); t.classList.add("is-on");
      var r = $(".tok__raw", t);
      if (r && !t.classList.contains("tok--keep")) t.removeChild(r);
    });
    var st = tightP.style;
    st.position = "absolute"; st.margin = "0"; st.opacity = "0"; st.visibility = "hidden";
    st.pointerEvents = "none"; st.userSelect = "none";
    ticket.appendChild(tightP);
  }
  function placeTightP() {
    if (!tightP) return;
    tightP.style.left = tp.offsetLeft + "px"; tightP.style.top = tp.offsetTop + "px"; tightP.style.width = tp.offsetWidth + "px";
  }
  /* the box closes up too: the ticket loses d px of height and the wrap gains d px of bottom margin in the
     same frame, so nothing after it moves (a size change, not a start-position change: no layout shift) */
  /* the held margin is dropped (collapse) only while the box is wholly below the viewport, where it moves nothing on screen */
  var shrink = { raf: 0, d: 0, held: false, collapsed: false };
  function shrinkBox(on, still) {
    var wrap = ticket.closest(".ticket-wrap");
    cancelAnimationFrame(shrink.raf); shrink.raf = 0;
    ticket.style.height = ""; if (wrap) wrap.style.marginBottom = "";
    if (!wrap || !on) { shrink.d = 0; shrink.held = false; shrink.collapsed = false; return; }
    var H0 = ticket.offsetHeight, pb = parseFloat(getComputedStyle(ticket).paddingBottom) || 0;
    var d = Math.floor(H0 - (tightP.offsetTop + tightP.offsetHeight + pb));
    var mb0 = parseFloat(getComputedStyle(wrap).marginBottom) || 0;
    shrink.d = d;
    if (d < 2) { shrink.held = false; return; }
    var put = function (k) {
      var q = Math.round(d * k);
      ticket.style.height = (H0 - q) + "px";
      wrap.style.marginBottom = shrink.collapsed ? "" : (mb0 + q) + "px";
    };
    shrink.held = !shrink.collapsed;
    if (still) { put(1); return; }
    var t0 = 0;
    var step = function (now) {
      if (!t0) t0 = now;
      var k = clamp((now - t0) / 550, 0, 1);
      put(1 - Math.pow(1 - k, 3));
      shrink.raf = k < 1 ? requestAnimationFrame(step) : 0;
    };
    shrink.raf = requestAnimationFrame(step);
  }
  function softTight(on, force) {
    /* on: show the tightened copy (no pin); off: back to the scrubbed original */
    if (!tightP || (tightP._on === on && !force)) return;
    var still = force || reduce || paused();
    tightP._on = on;
    var tr = still ? "none" : "opacity .45s cubic-bezier(.23,1,.32,1), visibility 0s linear " + (on ? "0s" : ".45s");
    tp.style.transition = still ? "none" : "opacity .45s cubic-bezier(.23,1,.32,1)"; tightP.style.transition = tr;
    tightP.style.visibility = on ? "visible" : "hidden";
    tightP.style.opacity = on ? "1" : "0";
    tp.style.opacity = on ? "0" : "";
    shrinkBox(on, still);
  }

  function measureTicket() {
    if (!tp) return;
    /* measure the untightened layout: drop .is-tight and --rw (transitions off), read, then restore */
    var wasTight = ticket.classList.contains("is-tight"), wasSoft = !!(tightP && tightP._on), wasCollapsed = shrink.collapsed;
    if (wasSoft) shrinkBox(false);
    raws.forEach(function (r) { r.style.transition = "none"; unVar(r, "--rw"); });
    if (wasTight) ticket.classList.remove("is-tight");
    var wrap = ticket.closest(".ticket-wrap"), grid = wrap && wrap.parentElement;
    if (wrap) { wrap.style.alignSelf = ""; wrap.style.marginTop = ""; grid.style.minHeight = ""; }
    var rw = raws.map(function (r) { return r.offsetWidth; });
    /* pinned scene: pin the ticket's top where centring put it and hold the stage height, so the tightened
       ticket shrinks from its bottom edge instead of re-centring (no shift of the box or the stage) */
    if (wrap && scenes()) {
      var gt = grid.getBoundingClientRect().top, wt = wrap.getBoundingClientRect().top;
      grid.style.minHeight = grid.offsetHeight + "px";
      wrap.style.alignSelf = "start";
      wrap.style.marginTop = (wt - gt).toFixed(1) + "px";
    }
    tLh = parseFloat(getComputedStyle(tp).lineHeight) || 40;
    tLines = Math.max(1, Math.round(tp.offsetHeight / tLh));
    tTop = tp.offsetTop;
    var w = tp.offsetWidth || 1;
    tokInfo = toks.map(function (t) {
      var line = Math.floor((t.offsetTop + t.offsetHeight / 2) / tLh);
      var xf = (t.offsetLeft + t.offsetWidth / 2) / w;
      return { el: t, at: line + 0.3 + 0.4 * xf, st: -1, kind: t.classList.contains("tok--ps") ? "ps" : t.classList.contains("tok--keep") ? "keep" : "rm" };
    });
    raws.forEach(function (r, i) { setVar(r, "--rw", Math.ceil(rw[i]) + "px"); });
    if (wasTight) ticket.classList.add("is-tight");
    void ticket.offsetWidth; /* commit the restored state before transitions come back */
    raws.forEach(function (r) { r.style.transition = ""; });
    placeTightP();
    if (wasSoft) { shrink.collapsed = wasCollapsed; softTight(!scenes() && !mq.matches, true); } /* re-fit the closed-up box to the new width, no animation */
    lastS = -1;
  }

  function setText(el, v) { if (el && el._t !== v) { el._t = v; el.textContent = v; } }
  /* meters roll in on each change (transient fade, transform only: no layout shift) */
  function setMeter(el, v) {
    if (!el || el._t === v) return;
    setText(el, v);
    if (!meterReady || reduce || paused() || !el.animate) return;
    if (el._roll) el._roll.cancel();
    el._roll = el.animate([{ translate: "0 .3em", opacity: 0 }, { translate: "0 0", opacity: 1 }], { duration: 160, easing: "cubic-bezier(.23,1,.32,1)" });
  }

  function setTicket(s, showScan) {
    /* s: 0..1 progress of the sieve through the ticket. Writes only what changed. */
    if (!ticket) return;
    var key = s.toFixed(4) + (showScan ? "s" : "") + (softOK ? "t" : "");
    if (key === lastS) return; lastS = key;
    /* pos starts below 0 so nothing is hit at s = 0 */
    var pos = s * (tLines + 0.2) - 0.12, c = { rm: 0, ps: 0, keep: 0 };
    for (var i = 0; i < tokInfo.length; i++) {
      var ti = tokInfo[i], st = s <= 0 ? 0 : pos >= ti.at ? 2 : pos >= ti.at - 0.45 ? 1 : 0;
      if (st !== ti.st) {
        /* hit (vermilion flash) always lands before on */
        ti.el.classList.toggle("is-hit", st >= 1);
        ti.el.classList.toggle("is-on", st === 2);
        ti.st = st;
      }
      if (st === 2) c[ti.kind]++;
    }
    if (scan) setVar(scan, "transform", "translateY(" + (tTop + clamp(pos, 0, tLines) * tLh).toFixed(1) + "px)"); /* transform, not top: no layout shift */
    var sc = !!showScan && s > 0 && s < 1;
    if (ticket._sc !== sc) { ticket._sc = sc; ticket.classList.toggle("is-scanning", sc); }
    /* tighten: with every token on (s = 1, pinned scene only), removed/pseudonymised raws collapse */
    /* below 1024 (no pin) it tightens once the play-once has finished (softOK), as a crossfade */
    var soft = s >= 1 && softOK && !scenes() && !mq.matches, tight = (s >= 1 && scenes()) || soft;
    if (ticket._ti !== tight) { ticket._ti = tight; ticket.classList.toggle("is-tight", tight); }
    softTight(soft);
    setMeter(meter.found, String(c.rm + c.ps + c.keep));
    setMeter(meter.rm, String(c.rm));
    setMeter(meter.ps, String(c.ps));
    setMeter(meter.keep, String(c.keep));
    if (meterBar) setVar(meterBar, "--p", s.toFixed(4));
  }

  /* fully redacted (no pin): tighten after a 600ms beat, or at once when still (reduce / paused) */
  function allowTight(delay) {
    clearTimeout(softT);
    var go = function () { softOK = true; if (!scenes()) setTicket(1, false); };
    if (delay) softT = setTimeout(go, delay); else go();
  }
  function playTicket() {
    if (catchPlayed) return; catchPlayed = true;
    if (M.animate && !paused() && !reduce) tickAnim = M.animate(0, 1, { duration: 3.6, ease: "linear", onUpdate: function (v) { if (!scenes()) setTicket(v, true); }, onComplete: function () { tickAnim = null; if (!scenes()) { setTicket(1, false); allowTight(600); } } });
    else { setTicket(1, false); allowTight(0); }
  }

  /* ---------------------------------------------------------------- local */
  var stretch = $("[data-stretch]");
  var diagram = $("[data-diagram]");
  var packet = diagram && $("[data-packet]", diagram);

  /* packet loop: dataset -> tamizio -> pack (1.4s), on toward the internet, hits the X, springs back, rests */
  var PK = { x0: 92, x1: 362, hit: 465, t1: 1.4, t2: 0.34, t3: 0.9, t4: 0.6 };
  PK.T = PK.t1 + PK.t2 + PK.t3 + PK.t4;
  var pk = { t: 0, raf: 0, last: 0, inView: false, cx: -1, hitT: 0, under: null };
  /* node spans in SVG user units (same space as cx): the node the packet is under gets .is-under */
  var pkNodes = diagram ? $$(".dg-node", diagram).map(function (g) {
    var r = $("rect", g), x = r ? parseFloat(r.getAttribute("x")) : NaN, w = r ? parseFloat(r.getAttribute("width")) : NaN;
    return { el: g, a: x, b: x + w };
  }).filter(function (n) { return !isNaN(n.a) && !isNaN(n.b); }) : [];
  function pkUnder(x) {
    var u = null;
    if (x !== null) for (var i = 0; i < pkNodes.length; i++) if (x >= pkNodes[i].a && x <= pkNodes[i].b) { u = pkNodes[i].el; break; }
    if (u === pk.under) return;
    if (pk.under) pk.under.classList.remove("is-under");
    if (u) u.classList.add("is-under");
    pk.under = u;
  }
  function pkUnhit() { clearTimeout(pk.hitT); pk.hitT = 0; diagram.classList.remove("is-hit"); }
  function pkHit() { clearTimeout(pk.hitT); diagram.classList.add("is-hit"); pk.hitT = setTimeout(pkUnhit, 450); }
  function inOut(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function spring(t) { /* 0..1 settle, damping ratio .7 (bounce .3) */
    var z = 0.7, w = 11, wd = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z * w / wd) * Math.sin(wd * t));
  }
  function packetX(t) {
    if (t < PK.t1) return PK.x0 + (PK.x1 - PK.x0) * inOut(t / PK.t1);
    t -= PK.t1;
    if (t < PK.t2) { var q = t / PK.t2; return PK.x1 + (PK.hit - PK.x1) * q * q; }
    t -= PK.t2;
    if (t < PK.t3) return PK.hit + (PK.x1 - PK.hit) * spring(t);
    return PK.x1;
  }
  function pkFrame(now) {
    pk.raf = 0;
    var dt = pk.last ? Math.min(0.05, (now - pk.last) / 1000) : 0;
    pk.last = now;
    var t0 = pk.t, t1 = t0 + dt, th = PK.t1 + PK.t2;
    if (t0 < th && t1 >= th) pkHit(); /* impact with the X */
    pk.t = t1 % PK.T;
    var x = packetX(pk.t).toFixed(1);
    if (x !== pk.cx) { pk.cx = x; packet.setAttribute("cx", x); pkUnder(+x); }
    pk.raf = requestAnimationFrame(pkFrame);
  }
  function pkSync() {
    if (!packet) return;
    var run = pk.inView && !paused() && !reduce && !document.hidden;
    if (run && !pk.raf) { pk.last = 0; pk.raf = requestAnimationFrame(pkFrame); }
    else if (!run && pk.raf) { cancelAnimationFrame(pk.raf); pk.raf = 0; }
    if (!run) pkUnhit();
    /* is-live while looping, or held still mid-path when paused in view after it has moved */
    var live = !reduce && (run || (pk.inView && paused() && pk.t > 0));
    diagram.classList.toggle("is-live", live);
    /* the packet is shown only while live: so is the node highlight (held while paused in view) */
    pkUnder(live ? parseFloat(packet.getAttribute("cx")) : null);
  }

  /* ---------------------------------------------------------------- deck */
  var cards = $$("[data-card]");

  /* ---------------------------------------------------------------- paper */
  var FOCUS = [{ x: .50, y: .250, z: 1.12, box: [.06, .205, .87, .115] }, { x: .50, y: .440, z: 1.08, box: [.06, .325, .87, .230] },
    { x: .27, y: .705, z: 1.65, box: [.06, .625, .43, .165] }, { x: .72, y: .700, z: 1.65, box: [.51, .625, .43, .150] }];
  var paper = $("[data-paper]"), inner = $("[data-paper-inner]"), pbox = $("[data-paper-box]");
  var walk = $(".walk");
  var chapters = $$(".chapter[data-chapter]");
  var activeCh = -1;

  function setChapter(i) {
    if (i === activeCh) return;
    activeCh = i;
    chapters.forEach(function (c, k) { c.classList.toggle("is-active", k === i); c.classList.toggle("is-done", i >= 0 && k < i); });
    if (walk) { if (i >= 0) walk.setAttribute("data-active", String(i)); else walk.removeAttribute("data-active"); }
    if (!paper || !inner || !pbox) return;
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
    var tw = ticket && ticket.closest(".ticket-wrap");
    off.wrapTop = tw ? absTop(tw) : Infinity;
    if (stretch) off.stretchTop = absTop(stretch);
    if (diagram) { off.diagTop = absTop(diagram); off.diagH = diagram.offsetHeight; }
    /* deck: natural (unstuck) tops, built from the deck top + heights + margins, since sticky skews offsetTop */
    off.cards = [];
    if (cards.length && scenes()) {
      var deck = cards[0].parentElement, ds = getComputedStyle(deck);
      var top = absTop(deck) + (parseFloat(ds.borderTopWidth) || 0) + (parseFloat(ds.paddingTop) || 0);
      cards.forEach(function (c) {
        var cs = getComputedStyle(c), stick = parseFloat(cs.top); /* resolved sticky top: nav + 16px + i * tab */
        top += parseFloat(cs.marginTop) || 0;
        off.cards.push({ top: top, stick: isNaN(stick) ? 88 : stick });
        top += c.offsetHeight + (parseFloat(cs.marginBottom) || 0);
      });
    }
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
      var top = y < 8;
      if (nav._top !== top) { nav._top = top; nav.classList.toggle("is-top", top); }
      setVar(nav, "--p", clamp(y / Math.max(1, off.docH - vh), 0, 1).toFixed(4));
    }

    /* closed-up ticket (no pin): once the box is wholly below the viewport, drop its held margin and remeasure */
    if (shrink.held && !shrink.raf && off.wrapTop > y + vh + 4) {
      var tw = ticket.closest(".ticket-wrap");
      shrink.held = false; shrink.collapsed = true;
      if (tw) tw.style.marginBottom = "";
      measure(); request(); return;
    }
    if (reduce) return;

    /* mesh drift: only strips currently in view */
    if (meshOn.length) {
      var mx = ((y * 0.12) % 12).toFixed(2) + "px";
      for (var m = 0; m < meshOn.length; m++) setVar(meshOn[m], "--mx", mx);
    }

    /* 01 catch: scrubbed redaction (desktop pin), only inside the pin range; s = 1 (then tighten) at p = .78 */
    if (catchSec && scenes() && off.catchH) {
      var span = Math.max(1, off.catchH - vh), p = (y - off.catchTop) / span;
      if (p > -0.05 && p < 1.05) setTicket(clamp((clamp(p, 0, 1) - 0.02) / 0.76, 0, 1), true);
      else setTicket(p <= -0.05 ? 0 : 1, false);
    }

    /* 02 local: headline width (desktop scenes only: no layout shift on mobile) + diagram draw */
    if (stretch) {
      if (scenes()) {
        var ps = clamp((y + vh * 0.95 - off.stretchTop) / (vh * 0.7), 0, 1), e = ps * ps * (3 - 2 * ps);
        setVar(stretch, "--w", (62 + 63 * e).toFixed(1) + "%");
        setVar(stretch, "--o", ((1 - e) * 14).toFixed(2) + "vw");
      } else { unVar(stretch, "--w"); unVar(stretch, "--o"); }
    }
    if (diagram) {
      var pd = clamp((y + vh * 0.9 - off.diagTop) / (off.diagH + vh * 0.25), 0, 1);
      setVar(diagram, "--d", (1 - clamp(pd / 0.8, 0, 1)).toFixed(4));
      /* the X pops from .85 with a small overshoot once the out-line reaches it */
      var b = clamp((pd - 0.74) / 0.2, 0, 1), c1 = 1.70158, back = 1 + (c1 + 1) * Math.pow(b - 1, 3) + c1 * Math.pow(b - 1, 2);
      setVar(diagram, "--bs", (0.85 + 0.15 * back).toFixed(3));
    }

    /* 03 deck: earlier cards shrink as the next one covers them (scale only) */
    if (off.cards.length && scenes()) {
      for (var k = 0; k < cards.length; k++) {
        var depth = 0;
        for (var j = k + 1; j < cards.length; j++) {
          var st = off.cards[j].stick, tj = off.cards[j].top - y;
          depth += clamp(1 - (tj - st) / Math.max(1, vh - st), 0, 1);
        }
        setVar(cards[k], "--s", Math.max(0.94, 1 - depth * 0.05).toFixed(4));
      }
    } else if (cards.length) {
      cards.forEach(function (c) { unVar(c, "--s"); });
    }
  }

  /* ---------------------------------------------------------------- motion toggle */
  var toggles = $$("[data-motion-toggle]");
  function applyPaused(p, announce) {
    doc.classList.toggle("paused", p);
    toggles.forEach(function (b) {
      b.setAttribute("aria-pressed", p ? "true" : "false");
      b.setAttribute("title", "Pause motion"); /* label stays constant; aria-pressed carries the state */
    });
    if (p && tickAnim) { tickAnim.stop && tickAnim.stop(); tickAnim = null; if (!scenes()) { setTicket(1, false); allowTight(0); } }
    pkSync();
    if (announce) document.dispatchEvent(new CustomEvent("tamizio:motion", { detail: { paused: p } }));
  }

  /* ---------------------------------------------------------------- init */
  function init() {
    doc.classList.add("anim");
    buildTightP();
    measure();

    toggles.forEach(function (b) {
      b.addEventListener("click", function () {
        var p = !paused();
        try { if (p) localStorage.setItem(STORE, "paused"); else localStorage.removeItem(STORE); } catch (e) {}
        applyPaused(p, true);
      });
    });
    applyPaused(paused(), paused());

    var reveals = $$("[data-reveal]");
    var plays = $$(".card[data-card]");
    var stamp = $("[data-stamp]");
    var big = $(".request__big");

    /* chapters re-fire on every entry into the middle band (callback returns its cleanup) */
    chapters.forEach(function (c, i) { watch(c, function () { setChapter(i); }, function () {}, { margin: "-48% 0px -48% 0px", amount: 0 }); });

    if (reduce) {
      /* final states at once; no pins, scrubs or loops (tightened below 1024) */
      softOK = true;
      setTicket(1, false);
      reveals.forEach(function (el) { el.classList.add("is-in"); });
      plays.forEach(function (el) { el.classList.add("is-play"); });
      meshes.forEach(function (el) { el.classList.add("is-in"); });
      if (stamp) stamp.classList.add("is-in");
      if (big) big.classList.add("is-in");
      frame();
      window.addEventListener("scroll", request, { passive: true });
      window.addEventListener("resize", function () { measure(); request(); });
      return;
    }

    setTicket(0, false);
    meterReady = true;

    /* below the pin breakpoint, the ticket plays once when it comes into view */
    if (ticket) watch(ticket, function () { if (!scenes()) playTicket(); }, function () {}, { amount: 0.45 });

    /* reveals by role: head 0s/32px, body .08s/16px, aux .13s/0 (fade only); sibling stagger, capped at .4s */
    var ROLE = { head: [0, 32], body: [0.08, 16], aux: [0.13, 0] };
    reveals.forEach(function (el) {
      var role = el.getAttribute("data-reveal") || (el.classList.contains("fig") ? "aux" : "body");
      var r = ROLE[role] || ROLE.body;
      var sib = $$("[data-reveal]", el.parentElement).filter(function (s) { return s.parentElement === el.parentElement && (s.getAttribute("data-reveal") || "") === (el.getAttribute("data-reveal") || ""); });
      el.style.setProperty("--rd", Math.min(0.4, r[0] + Math.max(0, sib.indexOf(el)) * 0.08).toFixed(2) + "s");
      el.style.setProperty("--ry", r[1] + "px");
      onView(el, function () { el.classList.add("is-in"); }, { amount: 0.15 });
    });

    /* figures: the DOM already holds the final value; an aria-hidden copy counts up (<=0.9s) at 50% visible */
    $$("[data-count]").forEach(function (el) {
      var num = $("[data-count-num]", el);
      if (!num || !M.animate) return;
      var to = parseFloat(el.getAttribute("data-to")), dec = +(el.getAttribute("data-dec") || 0), suf = el.getAttribute("data-suffix") || "";
      if (isNaN(to)) return;
      var final = num.textContent;
      var show = function (v) { num.textContent = (dec ? v.toFixed(dec) : fmt(v)) + suf; };
      onView(el, function () {
        /* count only when the reader scrolled it into view: never for an above-the-fold figure,
           a resize or a full-page capture; whatever happens, the final value is back within 1s */
        if (paused() || scrollY < 1) return;
        var done = false, end = function () { if (!done) { done = true; num.textContent = final; } };
        M.animate(0, to, { duration: 0.9, ease: [0.16, 1, 0.3, 1], onUpdate: function (v) { if (!done) show(v); }, onComplete: end });
        setTimeout(end, 1000);
      }, { amount: 0.5 });
    });

    /* deck cards play their inner sequence once, at 60% visible (or as much as fits the viewport) */
    plays.forEach(function (c) {
      var amt = Math.min(0.6, (innerHeight * 0.85) / Math.max(1, c.offsetHeight));
      onView(c, function () { c.classList.add("is-play"); }, { amount: amt });
    });

    /* diagram packet: loops only while in view and not paused */
    if (diagram && packet) watch(diagram, function () { pk.inView = true; pkSync(); }, function () { pk.inView = false; pkSync(); }, { amount: 0.25 });
    document.addEventListener("visibilitychange", pkSync);

    /* mesh strips: drift only while in view, ripple once */
    meshes.forEach(function (el) {
      watch(el, function () {
        el.classList.add("is-in");
        if (meshOn.indexOf(el) < 0) meshOn.push(el);
        request();
      }, function () { var k = meshOn.indexOf(el); if (k >= 0) meshOn.splice(k, 1); }, { amount: 0 });
    });

    /* stamp + finale */
    if (stamp) onView(stamp, function () { stamp.classList.add("is-in"); }, { amount: 0.6 });
    if (big) onView(big, function () { big.classList.add("is-in"); }, { amount: 0.5 });

    /* scenes breakpoint */
    var onMq = function () {
      doc.classList.toggle("scenes", mq.matches);
      var cur = activeCh; activeCh = -2; setChapter(cur);
      measure();
      if (!mq.matches) setTicket(catchPlayed ? 1 : 0, false);
      request();
    };
    if (mq.addEventListener) mq.addEventListener("change", onMq); else if (mq.addListener) mq.addListener(onMq);

    window.addEventListener("scroll", request, { passive: true });
    var rT = 0, lastH = 0, lastW = 0;
    var remeasure = function () { measure(); request(); };
    window.addEventListener("resize", function () { clearTimeout(rT); rT = setTimeout(remeasure, 100); });
    if ("ResizeObserver" in window) new ResizeObserver(function (es) {
      var r = es[0].contentRect;
      if (Math.abs(r.height - lastH) < 1 && Math.abs(r.width - lastW) < 1) return;
      lastH = r.height; lastW = r.width; clearTimeout(rT); rT = setTimeout(remeasure, 60);
    }).observe(document.body);
    if (document.fonts) {
      if (document.fonts.ready) document.fonts.ready.then(remeasure);
      /* late faces change card heads and ticket widths: remeasure the deck and --rw */
      if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", function () { clearTimeout(rT); rT = setTimeout(remeasure, 60); });
    }
    request();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
