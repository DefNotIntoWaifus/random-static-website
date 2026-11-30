/* Tamizio canvases: the hero "live sieve" and the footer halftone wordmark.
   Self-contained. DPR capped at 2, paused offscreen / on "Pause motion", one static frame under reduced motion. */
(function () {
  "use strict";
  var root = document.documentElement;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var CREAM = "rgb(238,234,225)";
  var VERM = "#ff5a1f";
  var ON_VERM = "#131411";
  var BLUE = "#131411";

  /* ---- global "Pause motion" state (contract §2): event + class, whichever lands first */
  var paused = root.classList.contains("paused");
  var subs = [];
  function setPaused(p) { p = !!p; if (p === paused) return; paused = p; for (var i = 0; i < subs.length; i++) subs[i](); }
  document.addEventListener("tamizio:motion", function (e) { setPaused(e && e.detail ? e.detail.paused : root.classList.contains("paused")); });
  if ("MutationObserver" in window) {
    new MutationObserver(function () { setPaused(root.classList.contains("paused")); }).observe(root, { attributes: true, attributeFilter: ["class"] });
  }

  function onVisible(el, cb) {
    if (!("IntersectionObserver" in window)) { cb(true); return; }
    new IntersectionObserver(function (es) { cb(es[es.length - 1].isIntersecting); }, { rootMargin: "80px" }).observe(el);
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  /* cubic-bezier(x1,y1,x2,y2) as an easing function of progress 0..1 */
  function bezier(x1, y1, x2, y2) {
    return function (x) {
      if (x <= 0) return 0; if (x >= 1) return 1;
      var t = x;
      for (var i = 0; i < 8; i++) {
        var u = 1 - t, fx = 3 * x1 * t * u * u + 3 * x2 * t * t * u + t * t * t - x;
        if (Math.abs(fx) < 1e-5) break;
        t = clamp(t - fx / (3 * x1 * u * u + 6 * (x2 - x1) * t * u + 3 * (1 - x2) * t * t), 0, 1);
      }
      var v = 1 - t;
      return 3 * y1 * t * v * v + 3 * y2 * t * t * v + t * t * t;
    };
  }
  var EASE = bezier(0.23, 1, 0.32, 1);

  /* ------------------------------------------------------------ hero sieve */
  /* ------------------------------------------------------------ hero sieve */
  function hero(canvas) {
    var host = canvas.closest("#hero") || canvas.parentElement;
    var sieve = host.querySelector("[data-hero-sieve]");
    var tally = host.querySelector("[data-hero-tally]");
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var WORDS = ["refund", "order", "ticket", "Friday", "please", "invoice", "delivery", "account", "thanks", "hola", "pedido",
      "factura", "gracias", "mañana", "status", "cancel", "update", "shipping", "reembolso", "the", "my", "llamar", "since",
      "contract", "plan", "router", "error 502", "reset", "login", "cuenta", "urgent", "tracking", "billing", "renewal"];
    var PII = [["Ana Ruiz", "[NAME]"], ["Tom Becker", "[NAME]"], ["Lucía Gómez", "[NAME]"], ["Marc Puig", "[NAME]"],
      ["ana.ruiz@example.com", "[EMAIL]"], ["t.becker@example.org", "[EMAIL]"], ["+34 600 123 456", "[PHONE]"],
      ["+34 911 555 010", "[PHONE]"], ["12345678Z", "[DNI]"], ["X1234567L", "[NIE]"], ["ES91 2100 0418 4502", "[IBAN]"],
      ["Calle Mayor 12", "[ADDRESS]"], ["CUST-48213", "h:9f2c41d7"], ["CUST-50977", "h:3a7e0b12"]];
    var PHONE = [["ana@example.com", "[EMAIL]"], ["tom@example.org", "[EMAIL]"]];
    /* the pre-placed, already wiped tags (seed and still frame), in placing order */
    var SEED = [PII[4], PII[1], PII[12], PII[6], PII[11], PII[8], PII[10], PII[2]];

    /* timings (s) of a catch: slide, land, wipe start, wipe, eviction (caught tags have no expiry) */
    var T_SLIDE = 0.18, T_LAND = 0.12, T_SHOW = 0.22, T_WIPE = 0.28, T_OUT = 0.3;
    var GAP = 14, ROW = 11, PADX = 10, BOXGAP = 10, THREAD = 16;

    var W = 0, H = 0, dpr = 1, meshY = 0, fs = 13, bh = 25, band = 14, top0 = 72, spawnY = 60, small = false, G = 220, VMAX = 140;
    var dots = [], toks = [], kicks = [], masks = [], nL = 3, LW = 120;
    var raf = 0, running = false, inView = false, last = 0, acc = 0, now = 0, bag = [], catches = 0, misses = 0, passed = 0, seeded = 0;
    var flying = 0, held = 0, probeT = -1, tallyLen = -1;
    var ptr = { x: -1e4, y: -1e4, sx: -1e4, sy: -1e4, on: false }, amp = 0;

    function font(w) { return (w || 500) + " " + fs + "px \"Geist Mono\", ui-monospace, monospace"; }

    /* layout box relative to the hero, ignoring transforms (the copy rises in on load) */
    function rel(el) {
      var x = 0, y = 0, e = el;
      while (e && e !== host) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
      if (e !== host) { var b = el.getBoundingClientRect(), r = host.getBoundingClientRect(); x = b.left - r.left; y = b.top - r.top; }
      return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
    }

    /* contract §12: no falling glyph inside these rects (+8px). The headline is masked per text line, so words
       fall freely through the empty space beside a short line. */
    function measureMasks() {
      masks = [];
      var els = host.querySelectorAll("[data-hero-mask], .tag-line, .hero__h, .hero__lead, .hero__actions, .hero__note");
      for (var m = 0; m < els.length; m++) {
        var b = rel(els[m]), ls = els[m].matches(".hero__h") ? lines(els[m], b) : null;
        if (ls && ls.length) { for (var l = 0; l < ls.length; l++) masks.push(ls[l]); continue; }
        if (b.w && b.h) masks.push({ x: b.x - 8, y: b.y - 8, w: b.w + 16, h: b.h + 16, el: els[m] });
      }
    }
    /* the text line boxes of el (Range rects of its text, plus inline-block highlights), merged per line, +8px,
       in hero layout coordinates (the transform of the rise-in is taken out, as rel() does) */
    function lines(el, b) {
      if (!document.createRange || !document.createTreeWalker) return null;
      var hr = host.getBoundingClientRect(), eb = el.getBoundingClientRect();
      var dx = eb.left - hr.left - b.x, dy = eb.top - hr.top - b.y, rs = [], out = [], i, k, n, cr;
      var walk = document.createTreeWalker(el, 4), range = document.createRange();
      while ((n = walk.nextNode())) {
        if (!/\S/.test(n.nodeValue)) continue;
        range.selectNodeContents(n); cr = range.getClientRects();
        for (i = 0; i < cr.length; i++) if (cr[i].width && cr[i].height) rs.push(cr[i]);
      }
      var hl = el.querySelectorAll(".redact");
      for (i = 0; i < hl.length; i++) { cr = hl[i].getBoundingClientRect(); if (cr.width) rs.push(cr); }
      rs.sort(function (p, q) { return p.top - q.top; });
      for (i = 0; i < rs.length; i++) {
        var r = rs[i], hit = null;
        for (k = 0; k < out.length && !hit; k++) {
          var o = out[k], ov = Math.min(o.b, r.bottom) - Math.max(o.t, r.top);
          if (ov > 0.5 * Math.min(o.b - o.t, r.height)) hit = o;
        }
        if (hit) { hit.l = Math.min(hit.l, r.left); hit.r = Math.max(hit.r, r.right); hit.t = Math.min(hit.t, r.top); hit.b = Math.max(hit.b, r.bottom); }
        else out.push({ l: r.left, r: r.right, t: r.top, b: r.bottom });
      }
      return out.map(function (o) {
        return { x: o.l - hr.left - dx - 8, y: o.t - hr.top - dy - 8, w: o.r - o.l + 16, h: o.b - o.t + 16, el: el };
      });
    }

    function resize() {
      var r = host.getBoundingClientRect();
      W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      meshY = sieve ? rel(sieve).y + sieve.offsetHeight / 2 : H * 0.58;
      small = W < 640;
      fs = small ? 11.5 : 13; bh = fs + 12; band = Math.max(12, bh / 2 + 1.5);
      G = small ? 120 : 220; VMAX = small ? 80 : 140;
      top0 = (parseFloat(getComputedStyle(root).getPropertyValue("--nav-h")) || 64) + 8;
      measureMasks();
      spawnY = top0 - fs;
      if (small) { /* phones: words start under the headline, so each one is on screen for over a second */
        var hh = host.querySelector(".hero__h");
        if (hh) { var hb = rel(hh); spawnY = Math.min(hb.y + hb.h + 8 + fs, meshY - 2 * bh - 40); }
      }
      nL = Math.max(3, Math.floor(W / 120)); LW = W / nL;
      dots = [];
      for (var row = -1; row <= 1; row++) {
        for (var x = (row & 1 ? GAP / 2 : 0); x < W + GAP; x += GAP) dots.push({ x: x, y: meshY + row * ROW, r: row === 0 ? 1.9 : 1.6 });
      }
      toks = []; kicks = []; bag = []; acc = 0; catches = 0; misses = 0; passed = 0;
      seed();
    }

    /* spawns per second; PII share .3 per draw */
    function rate() { return small ? 5.4 : Math.max(3.4, W / 1440 * 6.6); }

    /* phones get the shorter raw values, so a caught word's unwiped box fits between resting tags */
    function nextPII() {
      if (!bag.length) bag = shuffle(PII.filter(function (p) { return !small || p[0].length <= 15; }).concat(small ? PHONE : []));
      return bag.pop();
    }
    function measure(text, w) { ctx.font = font(w); return ctx.measureText(text).width; }

    /* a lane is free when no falling token in it is within 60px, and nothing overlaps the new word */
    function free(lane, x, w, y) {
      for (var i = 0; i < toks.length; i++) {
        var o = toks[i];
        if (o.st !== 0) continue;
        if (o.lane === lane && Math.abs(o.y - y) < (small ? 40 : 60)) return false;
        if (x < o.x + o.w + 14 && o.x < x + w + 14 && Math.abs(o.y - y) < fs + 14) return false;
      }
      return true;
    }

    function spawn(y) {
      var pii = Math.random() < 0.3, p = pii ? nextPII() : null;
      var text = pii ? p[0] : WORDS[(Math.random() * WORDS.length) | 0];
      var w = measure(text), tw = pii ? measure(p[1], 650) : 0;
      var order = shuffle(Array.apply(null, Array(nL)).map(function (_, i) { return i; }));
      var ws = pii ? null : walls(null), fb = null, k, x;
      for (k = 0; k < order.length; k++) {
        var lane = order[k];
        x = clamp(lane * LW + (LW - w) / 2 + rnd(-LW * 0.12, LW * 0.12), PADX, Math.max(PADX, W - w - PADX));
        if (ws) { /* a clean word falls where it can pass the tags: the nearest open column within reach of its lane */
          var g = gate(x, w, y, ws, lane);
          if (g === null) { if (fb === null && free(lane, x, w, y)) fb = [lane, x]; continue; }
          x = g;
        }
        if (!free(lane, x, w, y)) continue;
        return add(text, p, w, tw, lane, x, y);
      }
      return fb ? add(text, p, w, tw, fb[0], fb[1], y) : null; /* no open column: it fades out above the tags */
    }
    function add(text, p, w, tw, lane, x, y) {
      var d = Math.max(0, y - spawnY), v0 = rnd(18, 30);
      toks.push({ x: x, y: y, vy: Math.min(VMAX, Math.sqrt(v0 * v0 + 2 * G * d)), text: text, tag: p ? p[1] : "",
        pii: !!p, clean: !p, w: w, tw: tw, lane: lane, st: 0, t: 0, x0: x, x1: x, y0: y, row: 0, ry: meshY, born: 0, fa: 1, fd: -1 });
      return toks[toks.length - 1];
    }

    /* the boxes no falling word may touch: caught tags as drawn, over the whole span they slide or settle across,
       and the slots booked for words still on their way (pad 2px, plus 3px for the mesh sag) */
    function walls(except) {
      var out = [];
      for (var i = 0; i < toks.length; i++) {
        var o = toks[i];
        if (o === except || (o.st === 0 && !o.res) || o.row < 0) continue;
        var wd = (o.st === 0 || box(o).q < 1 ? Math.max(o.w, o.tw) : o.tw) + 14;
        /* a booked box appears where land() puts it: just under row 1 on the mesh, or at the landing line on row 1 */
        var ya = o.st === 0 ? (o.row ? landY(1) : o.ry - 4) : Math.min(o.y, o.ry), yb = o.st === 0 ? o.ry : Math.max(o.y, o.ry);
        var xa = (o.st === 0 ? o.x1 : Math.min(o.x, o.x1)) - 7, xb = (o.st === 0 ? o.x1 : Math.max(o.x, o.x1)) - 7 + wd;
        out.push({ x0: xa - 2, x1: xb + 2, y0: ya - bh / 2 - 3, y1: yb + bh / 2 + 3 });
      }
      return out;
    }
    /* vertical room between a falling word and the first wall under it in its columns (0 when touching) */
    function room(t, ws) {
      var top = t.y - fs / 2, bot = t.y + fs / 2, d = Infinity;
      for (var i = 0; i < ws.length; i++) {
        var q = ws[i];
        if (t.x - 1 >= q.x1 || q.x0 >= t.x + t.w + 1 || q.y1 <= top) continue;
        d = Math.min(d, Math.max(0, q.y0 - bot));
      }
      return d;
    }
    /* the left edge nearest x whose column [x - 6, x + w + 6] misses every wall below y, within reach of the lane */
    function gate(x, w, y, ws, lane) {
      var lo = Math.max(PADX, lane * LW - LW * 0.3), hi = Math.min(W - PADX - w, (lane + 1) * LW + LW * 0.3 - w);
      var cands = [x], best = null, i;
      for (i = 0; i < ws.length; i++) { cands.push(ws[i].x1 + 7); cands.push(ws[i].x0 - w - 7); }
      for (var c = 0; c < cands.length; c++) {
        var cx = cands[c];
        if (cx < lo || cx > hi || (best !== null && Math.abs(cx - x) >= Math.abs(best - x))) continue;
        for (i = 0; i < ws.length; i++) if (ws[i].y1 > y - fs && cx - 6 < ws[i].x1 && ws[i].x0 < cx + w + 6) break;
        if (i === ws.length) best = cx;
      }
      return best;
    }

    function seed() {
      var still = reduce || paused;
      var n = Math.round(rate() * (meshY - spawnY) / (small ? 60 : 115));
      seedTags(still ? (small ? 4 : 8) : (small ? 3 : 5));
      var tags = toks.slice();
      for (var i = 0, made = 0; i < n * 6 && made < n; i++) {
        var t = spawn(rnd(spawnY, meshY - band - 24));
        if (t && still && (alpha(t) < 1 || hidden(t, tags))) { toks.pop(); t = null; } /* a still frame: whole, unique, uncovered words */
        if (t && !still && !t.pii && room(t, walls(t)) < t.vy * 0.12 + 16) { toks.pop(); t = null; } /* not born on a tag */
        if (t && t.pii && !still && t.y > landY(1) - 40) { toks.pop(); t = null; } /* room to book and slide first */
        if (t) made++;
      }
    }
    function hidden(t, tags) {
      for (var i = 0; i < toks.length - 1; i++) if (toks[i].text === t.text) return true;
      if (room(t, walls(t)) < 24) return true;
      for (var k = 0; k < tags.length; k++) {
        var g = tags[k];
        if (t.x - 4 < g.x + g.tw + 7 && g.x - 7 < t.x + t.w + 4 && Math.abs(t.y - g.y) < (bh + fs) / 2 + 4) return true;
      }
      return false;
    }

    /* pre-placed, already wiped tags: about two thirds on the mesh, the rest stacked on a mesh tag */
    function seedTags(n) {
      var n1 = Math.floor(n / 3), n0 = n - n1, base = [];
      seeded = 0;
      for (var k = 0; k < n; k++) {
        var p = SEED[k % SEED.length], tw = measure(p[1], 650), w = tw + 14, r = k < n0 ? 0 : 1, bx;
        if (r === 0) bx = W * (k + 0.5) / n0 - w / 2;
        else { var under = base[(1 + (k - n0) * 2) % base.length]; bx = under ? under.x - 7 : W / 2; }
        var x = slot(null, r, bx, w, W);
        if (x === null && r === 0) { r = 1; x = slot(null, 1, bx, w, W); }
        if (x === null) continue;
        var t = { x: x + 7, y: rowY(r), vy: 0, text: p[0], tag: p[1], pii: true, w: measure(p[0]), tw: tw, lane: -1, st: 1,
          t: T_SHOW + T_WIPE + 0.4, x0: x + 7, x1: x + 7, y0: rowY(r), res: true, sl: T_SLIDE, row: r, ry: rowY(r), born: -100 + k };
        toks.push(t); seeded++;
        if (r === 0) base.push(t);
      }
    }

    function rowY(r) { return r ? meshY - bh - 6 : meshY; }
    /* the line at which a falling word lands on row r */
    function landY(r) { return r ? rowY(1) - bh / 2 - 3 - fs / 2 : meshY - band - fs / 2; }

    /* the caught box: left edge, width, wipe progress */
    function box(t) {
      var x = t.x - 7;
      if (t.st === 2) { var c = EASE(clamp(t.t / T_OUT, 0, 1)) * (t.tw + 14); return { x: x + c / 2, w: t.tw + 14 - c, q: 1 }; } /* exit: pinch shut */
      var q = clamp((t.t - T_SHOW) / T_WIPE, 0, 1), e = EASE(q);
      return { x: x, w: (t.w + 14) + (t.tw - t.w) * e, q: e };
    }
    /* the boxes a new tag must keep clear of on row r: resting tags (at their slide target) and slots already booked.
       Tags being evicted are left out: they are gone before the booked word lands (T_OUT < the 50px book lead). */
    function boxes(except, r) {
      var out = [];
      for (var i = 0; i < toks.length; i++) {
        var o = toks[i];
        if (o === except || o.row !== r) continue;
        if (o.st === 1) out.push({ x: o.x1 - 7, w: (box(o).q < 1 ? Math.max(o.w, o.tw) : o.tw) + 14 });
        else if (o.st === 0 && o.res) out.push({ x: o.x1 - 7, w: Math.max(o.w, o.tw) + 14 });
      }
      return out;
    }
    function clear(x, w, bs, r) {
      if (x < PADX || x + w > W - PADX) return false;
      for (var i = 0; i < bs.length; i++) if (x < bs[i].x + bs[i].w + BOXGAP && bs[i].x < x + w + BOXGAP) return false;
      var y0 = rowY(r) - bh / 2 - 4, y1 = rowY(r) + bh / 2 + 4; /* never over the copy */
      for (var m = 0; m < masks.length; m++) {
        var k = masks[m];
        if (x < k.x + k.w && k.x < x + w && y0 < k.y + k.h && k.y < y1) return false;
      }
      return true;
    }
    /* nearest clear left edge on row r within lim of bx, or null */
    function slot(t, r, bx, w, lim) {
      var bs = boxes(t, r);
      if (clear(bx, w, bs, r)) return bx;
      var cands = [clamp(bx, PADX, W - PADX - w)], best = null;
      for (var i = 0; i < bs.length; i++) { cands.push(bs[i].x - BOXGAP - w - 1); cands.push(bs[i].x + bs[i].w + BOXGAP + 1); }
      for (var c = 0; c < cands.length; c++) {
        var d = Math.abs(cands[c] - bx);
        if (d <= lim && (best === null || d < Math.abs(best - bx)) && clear(cands[c], w, bs, r)) best = cands[c];
      }
      return best;
    }
    /* make room on row r by sliding the tags (and booked slots) beside [x, x + w] apart, in order, by at most 140px
       each; every gap stays >= BOXGAP during the slide since all of them ease together. Returns x, or null. */
    function shove(t, r, x, w) {
      var L = [], R = [], P = [], i, o, it, cur, moves = [];
      for (i = 0; i < toks.length; i++) {
        o = toks[i];
        if (o.st === 2 && o.row === r) { P.push({ x: o.x1 - 7, w: o.tw + 14 }); continue; } /* pinching out: never slid over */
        if (o.st === 1 && o.row === r && o.sl < T_SLIDE) return null; /* one shove at a time: gaps hold only for a shared start */
        if (o === t || o.row !== r || !(o.st === 1 || (o.st === 0 && o.res))) continue;
        it = { o: o, l: o.x1 - 7, w: (o.st === 1 && box(o).q >= 1 ? o.tw : Math.max(o.w, o.tw)) + 14 };
        (it.l + it.w / 2 < x + w / 2 ? L : R).push(it);
      }
      if (!clear(x, w, [], r)) return null;
      R.sort(function (a, b) { return a.l - b.l; }); L.sort(function (a, b) { return b.l - a.l; });
      for (cur = x + w + BOXGAP, i = 0; i < R.length; i++) {
        var nl = Math.max(R[i].l, cur); cur = nl + R[i].w + BOXGAP;
        if (nl - R[i].l > 140 || !clear(nl, R[i].w, [], r) || (nl !== R[i].l && !clear(R[i].l, nl - R[i].l + R[i].w, P, r))) return null;
        if (nl !== R[i].l) moves.push([R[i].o, nl]);
      }
      for (cur = x - BOXGAP, i = 0; i < L.length; i++) {
        var nr = Math.min(L[i].l, cur - L[i].w); cur = nr - BOXGAP;
        if (L[i].l - nr > 140 || !clear(nr, L[i].w, [], r) || (nr !== L[i].l && !clear(nr, L[i].l - nr + L[i].w, P, r))) return null;
        if (nr !== L[i].l) moves.push([L[i].o, nr]);
      }
      for (i = 0; i < moves.length; i++) { o = moves[i][0]; o.x0 = o.x; o.x1 = moves[i][1] + 7; o.sl = 0; }
      return x;
    }
    /* resting tags on row r that a box at [x, x + w] would touch */
    function touching(r, x, w) {
      var out = [];
      for (var i = 0; i < toks.length; i++) {
        var q = toks[i];
        if (q.st === 1 && q.row === r && q.x1 - 7 < x + w + BOXGAP && x < q.x1 - 7 + Math.max(q.w, q.tw) + 14 + BOXGAP) out.push(q);
      }
      return out;
    }

    /* above the mesh, book a slot: row 0 (on the mesh), then row 1 (stacked); if neither has room within lim,
       the oldest tag in range pinches out and its room is reused. Slide to the slot over 180ms. */
    function book(t) {
      var w = Math.max(t.w, t.tw) + 14, bx = t.x - 7, lim = small ? W : Math.max(240, LW * 2);
      t.res = true;
      var r, x = null, n = 0, i;
      for (i = 0; i < toks.length; i++) if (toks[i].st === 1 || (toks[i].st === 0 && toks[i].res && toks[i] !== t)) n++;
      /* the mesh keeps showing: past CAP resting tags, every catch reuses an old slot (FIFO) */
      if (n < (small ? 9 : Math.round(W / 72))) {
        for (r = 0; r < 2 && x === null; r++) { t.row = r; x = slot(t, r, bx, w, lim); }
        for (r = 0; r < 2 && x === null; r++) { t.row = r; x = shove(t, r, clamp(bx, PADX, W - PADX - w), w); }
      }
      if (x === null) {
        /* reuse the slot of an old tag in range: it pinches out, with any neighbour the new (wider, unwiped) box
           would touch. The oldest wins among the slots that cost the fewest evictions. */
        /* first choice: the oldest tags in range, one at a time, with neighbours sliding outward to fit the new box */
        var old = toks.filter(function (c) { return c.st === 1 && Math.abs(c.x1 + c.tw / 2 - (bx + w / 2)) <= lim; })
          .sort(function (a, b) { return a.born - b.born; });
        for (i = 0; i < old.length && i < 4 && x === null; i++) {
          var e = old[i], ex = clamp(e.x1 - 7 + (e.tw + 14 - w) / 2, PADX, W - PADX - w);
          e.st = 2; t.row = e.row;
          x = shove(t, e.row, ex, w);
          if (x === null) e.st = 1; else { r = e.row; e.t = 0; }
        }
        if (x !== null) { t.ry = rowY(r); t.x0 = t.x; t.x1 = x + 7; t.sl = 0; return; }
        var o = null, ox = 0, ok = Infinity;
        for (var j = 0; j < toks.length; j++) {
          var c = toks[j];
          if (c.st !== 1 || Math.abs(c.x1 + c.tw / 2 - (bx + w / 2)) > lim) continue;
          var cx = clamp(c.x1 - 7 + (c.tw + 14 - w) / 2, PADX, W - PADX - w), ev = touching(c.row, cx, w).length;
          var score = ev * 1e4 + c.born;
          if (score < ok) { ok = score; o = c; ox = cx; }
        }
        if (o) {
          r = t.row = o.row; x = ox;
          var gone = touching(r, x, w);
          for (i = 0; i < gone.length; i++) { gone[i].st = 2; gone[i].t = 0; }
          if (!clear(x, w, boxes(t, r), r)) x = slot(t, r, bx, w, lim);
        }
      } else r = t.row;
      if (x !== null) { t.ry = rowY(r); t.x0 = t.x; t.x1 = x + 7; t.sl = 0; return; }
      t.pii = false; t.res = false; t.row = -1; misses++;
    }
    function land(t) {
      t.st = 1; t.t = 0; t.born = now;
      /* a new box never touches a stacked one: on the mesh it drops in from just under row 1, on row 1 from above */
      t.y = t.y0 = t.row ? Math.min(t.y, t.ry) : Math.max(t.y, t.ry - 4);
      catches++; writeTally();
      kicks.push({ x: t.x1 + t.w / 2, t: now, a: t.row ? 1.6 : 3 });
    }
    function slide(t, dt) { if (t.res && t.sl < T_SLIDE) { t.sl += dt; t.x = t.x0 + (t.x1 - t.x0) * EASE(Math.min(1, t.sl / T_SLIDE)); } }

    function writeTally() {
      if (!tally) return;
      var s = " · " + (catches + seeded) + " PII caught" + (passed ? " · " + passed + " clean through" : "");
      tally.textContent = s;
      if (s.length !== tallyLen) { tallyLen = s.length; measureMasks(); } /* the note can widen: keep its mask true */
    }
    /* probes for the QA scripts, at most two attribute writes per second */
    function probe(force) {
      if (!force && now - probeT < 0.5) return;
      probeT = now;
      held = 0;
      for (var i = 0; i < toks.length; i++) if (toks[i].st === 1) held++;
      var v = [["data-flying", flying], ["data-held", held], ["data-catches", catches], ["data-misses", misses]];
      for (var k = 0; k < v.length; k++) if (canvas.getAttribute(v[k][0]) !== String(v[k][1])) canvas.setAttribute(v[k][0], v[k][1]);
    }

    /* mesh displacement: a 3px sag per catch, plus the pointer ripple */
    function sag(x) {
      var dy = 0;
      for (var i = 0; i < kicks.length; i++) {
        var k = kicks[i], dt = now - k.t, ex = (x - k.x) / 44, s;
        s = dt < 0.12 ? Math.sin(dt / 0.12 * Math.PI / 2) : Math.exp(-(dt - 0.12) * 6) * Math.cos((dt - 0.12) * 16);
        dy += k.a * Math.exp(-ex * ex) * s;
      }
      return dy;
    }
    function meshOffset(d) {
      var dy = kicks.length ? sag(d.x) : 0;
      if (amp > 0) {
        var dx = d.x - ptr.sx, dyp = d.y - ptr.sy, dist = Math.sqrt(dx * dx + dyp * dyp);
        dy += 6 * amp * Math.exp(-(dist * dist) / (110 * 110)) * Math.sin(dist / 13 - now * 7);
      }
      return dy;
    }

    /* words slip behind the copy whole: fade over 10px as they near a mask rect they share columns with */
    function occl(t) {
      var a = 1, top = t.y - fs / 2, bot = t.y + fs / 2;
      for (var i = 0; i < masks.length; i++) {
        var m = masks[i];
        if (t.x >= m.x + m.w || t.x + t.w <= m.x) continue;
        var d = bot < m.y ? m.y - bot : top > m.y + m.h ? top - m.y - m.h : 0;
        a = Math.min(a, d / 10);
        if (a <= 0) return 0;
      }
      return a;
    }

    function alpha(t) {
      var a = clamp((t.y - fs / 2 - top0) / 32, 0, 1);
      if (t.y > meshY) a = Math.min(a, clamp(1 - (t.y - meshY - band) / 90, 0, 1));
      return a > 0 ? Math.min(a, occl(t)) : 0;
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      var i, t, a, b, by;
      ctx.textBaseline = "middle";
      ctx.fillStyle = CREAM;
      /* lane threads: solid dots drifting down each lane, under the words */
      var off = (reduce ? 0 : now * 24) % THREAD, ty1 = meshY - band - 4;
      for (i = 0; i < nL; i++) {
        var lx = Math.round(i * LW + LW / 2);
        for (var yy = top0 + off; yy < ty1; yy += THREAD) { ctx.beginPath(); ctx.arc(lx, yy, 0.9, 0, 6.2832); ctx.fill(); }
      }
      /* falling words: solid cream, fading only on entry (under the nav), near the copy and on exit (below the mesh) */
      ctx.font = font(); flying = 0;
      for (i = 0; i < toks.length; i++) {
        t = toks[i];
        if (t.st !== 0) continue;
        a = alpha(t) * clamp(t.fa, 0, 1);
        if (a <= 0) continue;
        ctx.clearRect(t.x - 4, t.y - fs / 2 - 3, t.w + 8, fs + 6); /* threads break around the word */
        ctx.globalAlpha = a;
        ctx.fillText(t.text, t.x, t.y);
        flying++;
      }
      ctx.globalAlpha = 1;
      /* masks: nav band, copy blocks, and the mesh band itself (words pass "through" it) */
      ctx.clearRect(0, 0, W, top0);
      for (i = 0; i < masks.length; i++) ctx.clearRect(masks[i].x, masks[i].y, masks[i].w, masks[i].h);
      ctx.clearRect(0, meshY - band, W, band * 2);
      /* mesh */
      ctx.fillStyle = CREAM;
      var live = kicks.length || amp > 0;
      for (i = 0; i < dots.length; i++) {
        var d = dots[i], oy = live ? meshOffset(d) : 0;
        ctx.beginPath(); ctx.arc(d.x, d.y + oy, d.r + Math.abs(oy) * 0.06, 0, 6.2832); ctx.fill();
      }
      /* caught tokens, both rows */
      for (i = 0; i < toks.length; i++) {
        t = toks[i];
        if (t.st !== 1 && t.st !== 2) continue;
        b = box(t);
        var cy = t.y + (kicks.length ? clamp(sag(t.x + t.w / 2), -2.5, 2.5) : 0); /* rows are 6px apart: never touch */
        by = cy - bh / 2;
        ctx.save();
        ctx.beginPath(); ctx.rect(b.x, by, b.w, bh); ctx.clip();
        if (b.q < 1) {
          ctx.fillStyle = BLUE; ctx.fillRect(b.x, by, b.w, bh);
          /* the raw value leaves within the first 40% of the wipe, so no fragment of it trails the tag */
          var ra = clamp(1 - b.q / 0.4, 0, 1);
          if (ra > 0) { ctx.globalAlpha *= ra; ctx.font = font(); ctx.fillStyle = CREAM; ctx.fillText(t.text, t.x, cy); ctx.globalAlpha = 1; }
          if (b.q <= 0) { ctx.strokeStyle = VERM; ctx.lineWidth = 2; ctx.strokeRect(b.x + 1, by + 1, b.w - 2, bh - 2); }
        }
        if (b.q > 0) {
          var vw = b.w * b.q;
          ctx.beginPath(); ctx.rect(b.x, by, vw, bh); ctx.clip();
          ctx.fillStyle = VERM; ctx.fillRect(b.x, by, vw, bh);
          ctx.font = font(650); ctx.fillStyle = ON_VERM; ctx.fillText(t.tag, t.x, cy + 0.5);
        }
        ctx.restore();
      }
    }

    function step(dt) {
      acc = Math.min(acc + dt * rate(), 2);
      if (acc >= 1 && spawn(spawnY)) acc -= 1;
      var bookY = landY(1) - 50, ws = walls(null);
      for (var i = toks.length - 1; i >= 0; i--) {
        var t = toks[i];
        t.t += dt;
        if (t.st === 0) {
          var was = t.y;
          t.vy = Math.min(t.vy + G * dt, VMAX);
          t.y += t.vy * dt;
          if (t.pii && !t.res && t.y >= bookY) { book(t); ws = walls(null); }
          slide(t, dt);
          /* never over a tag: a free word that would touch one within 120ms fades out over those 120ms and is gone;
             a booked word on its way to the mesh fades behind a stacked tag over 12px and lands unseen */
          var g = room(t, t.res ? walls(t) : ws);
          if (t.res) t.fa = clamp(g / 12, 0, 1);
          else {
            if (t.fd < 0 && g <= t.vy * 0.12 + 3) t.fd = 0;
            if (t.fd >= 0) t.fd += dt;
            t.fa = Math.min(t.fd < 0 ? 1 : 1 - t.fd / 0.12, g / 3);
            if (t.fd >= 0.12) { toks.splice(i, 1); continue; }
          }
          if (t.pii && t.res && t.sl >= T_SLIDE && t.y >= landY(t.row)) land(t);
          else if (!t.pii && was < meshY && t.y >= meshY) {
            kicks.push({ x: t.x + t.w / 2, t: now, a: 1.1 });
            if (t.clean) { passed++; writeTally(); }
          }
          if (t.y > meshY + band + 100 || t.y > H + 20) toks.splice(i, 1);
        } else if (t.st === 1) {
          slide(t, dt);
          t.y = t.y0 + (t.ry - t.y0) * EASE(clamp(t.t / T_LAND, 0, 1));
        } else if (t.st === 2) {
          if (t.t > T_OUT) toks.splice(i, 1);
        }
      }
      for (var j = kicks.length - 1; j >= 0; j--) if (now - kicks[j].t > 1.2) kicks.splice(j, 1);
      /* pointer ripple: follows the pointer, and fades out over 300ms after it leaves */
      amp = ptr.on ? Math.min(1, amp + dt / 0.3) : Math.max(0, amp - dt / 0.3);
      if (ptr.on) {
        ptr.sx += (ptr.x - ptr.sx) * Math.min(1, dt * 8);
        ptr.sy += (ptr.y - ptr.sy) * Math.min(1, dt * 8);
      }
    }

    function frame(ts) {
      raf = 0;
      if (!running) return;
      var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
      last = ts; now = ts / 1000;
      step(dt); draw(); probe();
      raf = requestAnimationFrame(frame);
    }
    function start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); }
    function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    function sync() { document.hidden || !inView || paused || reduce ? stop() : start(); }

    host.addEventListener("pointermove", function (e) {
      var r = host.getBoundingClientRect(); ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top;
      if (amp <= 0) { ptr.sx = ptr.x; ptr.sy = ptr.y; }
      ptr.on = true;
    }, { passive: true });
    host.addEventListener("pointerleave", function () { ptr.on = false; }, { passive: true });

    var rT = 0, lastW = 0;
    function onResize() {
      clearTimeout(rT);
      rT = setTimeout(function () {
        var hr = host.getBoundingClientRect();
        if (hr.width === lastW && Math.abs(hr.height - H) < 120) return; /* ignore mobile URL-bar jitter */
        lastW = hr.width; resize(); draw(); writeTally(); probe(true);
      }, 120);
    }
    window.addEventListener("resize", onResize);

    function boot() {
      now = performance.now() / 1000;
      resize(); lastW = W; draw(); writeTally(); probe(true);
      host.classList.add("is-live");
      onVisible(host, function (v) { inView = v; sync(); });
      document.addEventListener("visibilitychange", sync);
      subs.push(sync);
    }
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(boot, boot);
  }


  /* ------------------------------------------------------------ footer halftone */
  function halftone(canvas) {
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var host = canvas.parentElement;
    var text = canvas.getAttribute("data-text") || "Tamizio";
    var W = 0, H = 0, dpr = 1, cell = 8, dots = [], raf = 0, visible = false, seen = false, born = -1e6, last = 0, color = BLUE;
    var ptr = { x: -1e4, y: -1e4 };

    function build() {
      var r = canvas.getBoundingClientRect();
      W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!W || !H) return;
      color = getComputedStyle(canvas).color || BLUE;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cell = Math.max(5, Math.min(11, W / 150));
      var off = document.createElement("canvas"), ow = Math.ceil(W), oh = Math.ceil(H);
      off.width = ow; off.height = oh;
      var o = off.getContext("2d", { willReadFrequently: true });
      if ("fontStretch" in o) o.fontStretch = "expanded";
      o.font = "900 100px Archivo, system-ui, sans-serif";
      var m = o.measureText(text), fsz = Math.min(100 * (ow * 0.995) / m.width, oh * 1.18);
      o.font = "900 " + fsz + "px Archivo, system-ui, sans-serif";
      o.textBaseline = "alphabetic"; o.fillStyle = "#000";
      var m2 = o.measureText(text);
      var asc = m2.actualBoundingBoxAscent || fsz * 0.72, desc = m2.actualBoundingBoxDescent || 0;
      o.fillText(text, (ow - m2.width) / 2, (oh + asc - desc) / 2);
      var data = o.getImageData(0, 0, ow, oh).data;
      dots = [];
      for (var y = cell / 2; y < oh; y += cell) {
        for (var x = cell / 2; x < ow; x += cell) {
          var s = 0, n = 0;
          for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
            var px = Math.min(ow - 1, Math.max(0, Math.round(x + dx * cell / 3))), py = Math.min(oh - 1, Math.max(0, Math.round(y + dy * cell / 3)));
            s += data[(py * ow + px) * 4 + 3]; n++;
          }
          var a = s / n / 255;
          if (a > 0.04) dots.push({ x: x, y: y, r: cell * 0.56 * Math.pow(a, 0.7), ox: 0, oy: 0, g: 1, d: (x / ow) * 0.7 + Math.random() * 0.25 });
        }
      }
    }

    function live() { return visible && !reduce && !paused; }
    function render(ts) {
      raf = 0;
      var now = ts / 1000, dt = last ? Math.min(0.05, now - last) : 0.016; last = now;
      if (born === -1) born = now;
      var intro = reduce ? 9 : (now - born) / 1.3;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = color;
      var R = Math.max(70, W / 10), moving = intro < 1.2, still = !live();
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i], tx = 0, ty = 0, g = 1;
        if (ptr.x > -1e3 && !still) {
          var dx = d.x - ptr.x, dy = d.y - ptr.y, dist2 = dx * dx + dy * dy, f = Math.exp(-dist2 / (R * R));
          if (f > 0.01) { var dist = Math.sqrt(dist2) || 1; tx = dx / dist * 16 * f; ty = dy / dist * 16 * f; g = 1 + 0.9 * f; }
        }
        if (!still) {
          var e = Math.min(1, dt * 10);
          d.ox += (tx - d.ox) * e; d.oy += (ty - d.oy) * e; d.g += (g - d.g) * e;
          if (Math.abs(tx - d.ox) > 0.05 || Math.abs(ty - d.oy) > 0.05 || Math.abs(g - d.g) > 0.005) moving = true;
          else { d.ox = tx; d.oy = ty; d.g = g; }
        }
        var k = Math.max(0, Math.min(1, (intro - d.d) / 0.35));
        k = k * k * (3 - 2 * k);
        var rr = d.r * d.g * k;
        if (rr < 0.2) continue;
        ctx.beginPath(); ctx.arc(d.x + d.ox, d.y + d.oy, Math.min(rr, cell * 0.75), 0, 6.2832); ctx.fill();
      }
      if (live() && moving) raf = requestAnimationFrame(render);
    }
    function kick() { if (!raf && live()) { last = 0; raf = requestAnimationFrame(render); } }
    function paint() { if (raf) cancelAnimationFrame(raf); raf = 0; render(performance.now()); }

    var hostEl = canvas.closest("footer") || host;
    hostEl.addEventListener("pointermove", function (e) {
      var r = canvas.getBoundingClientRect(); ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top; kick();
    }, { passive: true });
    hostEl.addEventListener("pointerleave", function () { ptr.x = ptr.y = -1e4; kick(); }, { passive: true });

    var rT = 0, lw = 0;
    window.addEventListener("resize", function () {
      clearTimeout(rT);
      rT = setTimeout(function () {
        var w = canvas.getBoundingClientRect().width; if (w === lw) return; lw = w; build();
        if (live()) kick(); else paint();
      }, 150);
    });

    var word = canvas.closest(".footer__word");
    function boot() {
      /* contract r3 §3: .is-live shows the canvas (and hides the text fallback); keep it only if a wordmark was drawn */
      if (word) word.classList.add("is-live");
      build(); lw = W;
      if (!dots.length) { if (word) word.classList.remove("is-live"); return; }
      /* the finished wordmark is drawn at once (full-page captures); the intro plays on first view */
      paint();
      onVisible(canvas, function (v) {
        visible = v;
        if (v && !seen) { seen = true; if (!reduce && !paused) { born = -1; last = 0; } }
        if (v) { if (live()) kick(); else paint(); }
      });
      subs.push(function () { if (live()) kick(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } });
    }
    var ready = document.fonts && document.fonts.load ? document.fonts.load("900 100px Archivo") : Promise.resolve();
    ready.then(boot, boot);
  }

  function init() {
    var h = document.querySelector("[data-hero-canvas]");
    if (h) hero(h);
    var f = document.querySelectorAll("[data-halftone]");
    for (var i = 0; i < f.length; i++) halftone(f[i]);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
