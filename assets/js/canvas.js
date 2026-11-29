/* Tamizio canvases: the hero "live sieve" and the footer halftone wordmark.
   Self-contained. DPR capped at 2, paused offscreen / on "Pause motion", one static frame under reduced motion. */
(function () {
  "use strict";
  var root = document.documentElement;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var CREAM = "rgb(242,237,227)";
  var VERM = "#ff4a1c";
  var ON_VERM = "#070a4d";
  var BLUE = "#1e2bff";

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
  function hero(canvas) {
    var host = canvas.closest("#hero") || canvas.parentElement;
    var sieve = host.querySelector("[data-hero-sieve]");
    var ctx = canvas.getContext("2d");
    if (!ctx) return;

    var WORDS = ["refund", "order", "ticket", "Friday", "please", "invoice", "delivery", "account", "thanks", "hola", "pedido",
      "factura", "gracias", "mañana", "status", "cancel", "update", "shipping", "reembolso", "the", "my", "llamar", "since",
      "contract", "plan", "router", "error 502", "reset", "login", "cuenta", "urgent", "tracking", "billing", "renewal"];
    var PII = [["Ana Ruiz", "[NAME]"], ["Tom Becker", "[NAME]"], ["Lucía Gómez", "[NAME]"], ["Marc Puig", "[NAME]"],
      ["ana.ruiz@example.com", "[EMAIL]"], ["t.becker@example.org", "[EMAIL]"], ["+34 600 123 456", "[PHONE]"],
      ["+34 911 555 010", "[PHONE]"], ["12345678Z", "[DNI]"], ["X1234567L", "[NIE]"], ["ES91 2100 0418 4502", "[IBAN]"],
      ["Calle Mayor 12", "[ADDRESS]"], ["CUST-48213", "h:9f2c41d7"], ["CUST-50977", "h:3a7e0b12"]];

    /* timings (s) of a catch: land + slide, wipe, hold, exit */
    var T_SLIDE = 0.18, T_LAND = 0.12, T_SHOW = 0.22, T_WIPE = 0.28, T_HOLD = 2.2, T_OUT = 0.3;
    var GAP = 14, ROW = 11, PADX = 10, BOXGAP = 10;

    var W = 0, H = 0, dpr = 1, meshY = 0, fs = 13, bh = 25, band = 14, top0 = 72, spawnY = 60;
    var dots = [], toks = [], kicks = [], masks = [], nL = 2, LW = 150;
    var raf = 0, running = false, inView = false, last = 0, acc = 0, now = 0, lastClean = false, bag = [], catches = 0, misses = 0;
    var ptr = { x: -1e4, y: -1e4, sx: -1e4, sy: -1e4 };

    function font(w) { return (w || 500) + " " + fs + "px \"Geist Mono\", ui-monospace, monospace"; }

    /* layout box relative to the hero, ignoring transforms (the copy rises in on load) */
    function rel(el) {
      var x = 0, y = 0, e = el;
      while (e && e !== host) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; }
      if (e !== host) { var b = el.getBoundingClientRect(), r = host.getBoundingClientRect(); x = b.left - r.left; y = b.top - r.top; }
      return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
    }

    function resize() {
      var r = host.getBoundingClientRect();
      W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      meshY = sieve ? rel(sieve).y + sieve.offsetHeight / 2 : H * 0.58;
      fs = W < 640 ? 11.5 : 13; bh = fs + 12; band = Math.max(12, bh / 2 + 1.5);
      top0 = (parseFloat(getComputedStyle(root).getPropertyValue("--nav-h")) || 64) + 8;
      spawnY = top0 - fs;
      /* contract §12: no falling glyph inside these rects (+8px) */
      masks = [];
      var els = host.querySelectorAll("[data-hero-mask], .tag-line, .hero__h, .hero__lead, .hero__actions, .hero__note");
      for (var m = 0; m < els.length; m++) {
        var b = rel(els[m]);
        if (b.w && b.h) masks.push({ x: b.x - 8, y: b.y - 8, w: b.w + 16, h: b.h + 16 });
      }
      nL = Math.max(2, Math.floor(W / 150)); LW = W / nL;
      dots = [];
      for (var row = -1; row <= 1; row++) {
        for (var x = (row & 1 ? GAP / 2 : 0); x < W + GAP; x += GAP) dots.push({ x: x, y: meshY + row * ROW, r: row === 0 ? 1.9 : 1.6 });
      }
      toks = []; kicks = []; acc = 0;
      seed();
    }

    /* spawns per second; PII share is .5 per draw, never two clean words in a row (~a catch every .8s at 1440) */
    function rate() { return Math.max(1.3, W / 1440 * 3.2) * 0.6 * (W < 640 ? 0.5 : 1); }

    function nextPII() { if (!bag.length) bag = shuffle(PII.slice()); return bag.pop(); }
    function measure(text, w) { ctx.font = font(w); return ctx.measureText(text).width; }

    /* a lane is free when no falling token in it is within 60px, and nothing overlaps the new word */
    function free(lane, x, w, y) {
      for (var i = 0; i < toks.length; i++) {
        var o = toks[i];
        if (o.st !== 0) continue;
        if (o.lane === lane && Math.abs(o.y - y) < 60) return false;
        if (x < o.x + o.w + 14 && o.x < x + w + 14 && Math.abs(o.y - y) < fs + 14) return false;
      }
      return true;
    }

    function spawn(y) {
      var pii = lastClean || Math.random() < 0.5, p = pii ? nextPII() : null;
      var text = pii ? p[0] : WORDS[(Math.random() * WORDS.length) | 0];
      var w = measure(text), tw = pii ? measure(p[1], 650) : 0;
      var order = shuffle(Array.apply(null, Array(nL)).map(function (_, i) { return i; }));
      for (var k = 0; k < order.length; k++) {
        var lane = order[k];
        var x = clamp(lane * LW + (LW - w) / 2 + rnd(-LW * 0.12, LW * 0.12), PADX, Math.max(PADX, W - w - PADX));
        if (!free(lane, x, w, y)) continue;
        var d = Math.max(0, y - spawnY), v0 = rnd(18, 30);
        toks.push({ x: x, y: y, vy: Math.min(140, Math.sqrt(v0 * v0 + 440 * d)), text: text, tag: pii ? p[1] : "",
          pii: pii, w: w, tw: tw, lane: lane, st: 0, t: 0, x0: x, x1: x, y0: y });
        lastClean = !pii;
        return toks[toks.length - 1];
      }
      return null;
    }

    function seed() {
      var n = Math.round(rate() * (meshY - spawnY) / 115);
      var still = reduce || paused;
      for (var i = 0, made = 0; i < n * 6 && made < n; i++) {
        var t = spawn(rnd(spawnY, meshY - band - 24));
        if (t && still && alpha(t) < 1) { toks.pop(); t = null; } /* a still frame holds no half-faded word */
        if (t) made++;
      }
      if (still) stillTags();
    }

    /* the reduced / paused-at-boot still: three caught tags, spaced so they never touch */
    function stillTags() {
      var picks = W < 640 ? [PII[0], PII[6], PII[8]] : [PII[4], PII[1], PII[12]];
      var slot = W / 3;
      for (var k = 0; k < 3; k++) {
        var p = picks[k], w = measure(p[0]), tw = measure(p[1], 650);
        var x = clamp(slot * k + (slot - tw - 14) / 2 + 7, PADX + 7, W - tw - 7 - PADX);
        toks.push({ x: x, y: meshY, vy: 0, text: p[0], tag: p[1], pii: true, w: w, tw: tw, lane: -1, st: 1, t: T_SHOW + T_WIPE + 0.4,
          x0: x, x1: x, y0: meshY, res: true, sl: 1 });
      }
    }

    /* the caught box: left edge, width, wipe progress */
    function box(t) {
      var x = t.x - 7;
      if (t.st === 2) { var c = EASE(clamp(t.t / T_OUT, 0, 1)) * (t.tw + 14); return { x: x + c / 2, w: t.tw + 14 - c, q: 1 }; } /* exit: pinch shut */
      var q = clamp((t.t - T_SHOW) / T_WIPE, 0, 1), e = EASE(q);
      return { x: x, w: (t.w + 14) + (t.tw - t.w) * e, q: e };
    }
    function boxes(except) {
      var out = [];
      for (var i = 0; i < toks.length; i++) {
        var o = toks[i];
        if (o === except || (o.st !== 1 && o.st !== 2)) continue;
        var b = box(o); b.x = o.x1 - 7; out.push(b); /* reserve the slide target */
      }
      for (var j = 0; j < toks.length; j++) { /* and the slots of words already steering in */
        var r = toks[j];
        if (r !== except && r.st === 0 && r.res) out.push({ x: r.x1 - 7, w: r.w + 14 });
      }
      return out;
    }
    function clear(x, w, bs) {
      if (x < PADX || x + w > W - PADX) return false;
      for (var i = 0; i < bs.length; i++) if (x < bs[i].x + bs[i].w + BOXGAP && bs[i].x < x + w + BOXGAP) return false;
      return true;
    }

    /* just above the mesh, book a slot: slide to the nearest free spot (180ms), or pass through if there is none */
    function book(t) {
      var bs = boxes(t), w = t.w + 14, bx = t.x - 7, best = null;
      t.res = true;
      if (clear(bx, w, bs)) best = bx;
      else {
        var cands = [];
        for (var i = 0; i < bs.length; i++) { cands.push(bs[i].x - BOXGAP - w - 1); cands.push(bs[i].x + bs[i].w + BOXGAP + 1); }
        var lim = Math.max(240, LW * 2);
        for (var c = 0; c < cands.length; c++) {
          if (Math.abs(cands[c] - bx) <= lim && clear(cands[c], w, bs) && (best === null || Math.abs(cands[c] - bx) < Math.abs(best - bx))) best = cands[c];
        }
      }
      if (best === null) { t.pii = false; canvas.setAttribute("data-misses", ++misses); return; }
      t.x0 = t.x; t.x1 = best + 7; t.sl = 0;
    }
    function land(t) {
      t.st = 1; t.t = 0; t.y0 = t.y;
      catches++; canvas.setAttribute("data-catches", catches);
      kicks.push({ x: t.x1 + t.w / 2, t: now, a: 3 });
    }
    function slide(t, dt) { if (t.res && t.sl < T_SLIDE) { t.sl += dt; t.x = t.x0 + (t.x1 - t.x0) * EASE(t.sl / T_SLIDE); } }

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
      if (ptr.sx > -1e3) {
        var dx = d.x - ptr.sx, dyp = d.y - ptr.sy, dist = Math.sqrt(dx * dx + dyp * dyp);
        dy += 6 * Math.exp(-(dist * dist) / (110 * 110)) * Math.sin(dist / 13 - now * 7);
      }
      return dy;
    }

    /* words slip behind the copy whole: fade over 18px as they near a mask rect they share columns with */
    function occl(t) {
      var a = 1, top = t.y - fs / 2, bot = t.y + fs / 2;
      for (var i = 0; i < masks.length; i++) {
        var m = masks[i];
        if (t.x >= m.x + m.w || t.x + t.w <= m.x) continue;
        var d = bot < m.y ? m.y - bot : top > m.y + m.h ? top - m.y - m.h : 0;
        a = Math.min(a, d / 18);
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
      /* falling words: solid cream, fading only on entry (under the nav) and exit (below the mesh) */
      ctx.font = font(); ctx.fillStyle = CREAM;
      for (i = 0; i < toks.length; i++) {
        t = toks[i];
        if (t.st !== 0) continue;
        a = alpha(t);
        if (a <= 0) continue;
        ctx.globalAlpha = a;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.globalAlpha = 1;
      /* masks: nav band, copy blocks, and the mesh band itself (words pass "through" it) */
      ctx.clearRect(0, 0, W, top0);
      for (i = 0; i < masks.length; i++) ctx.clearRect(masks[i].x, masks[i].y, masks[i].w, masks[i].h);
      ctx.clearRect(0, meshY - band, W, band * 2);
      /* mesh */
      ctx.fillStyle = CREAM;
      var live = kicks.length || ptr.sx > -1e3;
      for (i = 0; i < dots.length; i++) {
        var d = dots[i], oy = live ? meshOffset(d) : 0;
        ctx.beginPath(); ctx.arc(d.x, d.y + oy, d.r + Math.abs(oy) * 0.06, 0, 6.2832); ctx.fill();
      }
      /* caught tokens */
      for (i = 0; i < toks.length; i++) {
        t = toks[i];
        if (t.st !== 1 && t.st !== 2) continue;
        b = box(t);
        var cy = t.y + (kicks.length ? sag(t.x + t.w / 2) : 0);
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
      for (var i = toks.length - 1; i >= 0; i--) {
        var t = toks[i];
        t.t += dt;
        if (t.st === 0) {
          var was = t.y;
          t.vy = Math.min(t.vy + 220 * dt, 140);
          t.y += t.vy * dt;
          if (t.pii && !t.res && t.y >= meshY - band - fs / 2 - 44) book(t);
          slide(t, dt);
          if (t.pii && t.y >= meshY - band - fs / 2) land(t);
          if (!t.pii && was < meshY && t.y >= meshY) kicks.push({ x: t.x + t.w / 2, t: now, a: 1.1 });
          if (t.y > meshY + band + 100 || t.y > H + 20) toks.splice(i, 1);
        } else if (t.st === 1) {
          slide(t, dt);
          t.y = t.y0 + (meshY - t.y0) * EASE(clamp(t.t / T_LAND, 0, 1));
          if (t.t > T_SHOW + T_WIPE + T_HOLD) { t.st = 2; t.t = 0; }
        } else if (t.st === 2) {
          if (t.t > T_OUT) toks.splice(i, 1);
        }
      }
      for (var j = kicks.length - 1; j >= 0; j--) if (now - kicks[j].t > 1.2) kicks.splice(j, 1);
      ptr.sx += (ptr.x - ptr.sx) * Math.min(1, dt * 8);
      ptr.sy += (ptr.y - ptr.sy) * Math.min(1, dt * 8);
      if (ptr.x < -1e3) ptr.sx = ptr.sy = -1e4;
    }

    function frame(ts) {
      raf = 0;
      if (!running) return;
      var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
      last = ts; now = ts / 1000;
      step(dt); draw();
      raf = requestAnimationFrame(frame);
    }
    function start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); }
    function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }
    function sync() { document.hidden || !inView || paused || reduce ? stop() : start(); }

    host.addEventListener("pointermove", function (e) {
      var r = host.getBoundingClientRect(); ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top;
      if (ptr.sx < -1e3) { ptr.sx = ptr.x; ptr.sy = ptr.y; }
    }, { passive: true });
    host.addEventListener("pointerleave", function () { ptr.x = ptr.y = -1e4; }, { passive: true });

    var rT = 0, lastW = 0;
    function onResize() {
      clearTimeout(rT);
      rT = setTimeout(function () {
        var hr = host.getBoundingClientRect();
        if (hr.width === lastW && Math.abs(hr.height - H) < 120) return; /* ignore mobile URL-bar jitter */
        lastW = hr.width; resize(); draw();
      }, 120);
    }
    window.addEventListener("resize", onResize);

    function boot() {
      resize(); lastW = W; draw();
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

    function boot() {
      build(); lw = W;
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
