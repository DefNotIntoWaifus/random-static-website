/* Tamizio canvases: the hero "live sieve" and the footer halftone wordmark.
   Self-contained. DPR capped at 2, paused offscreen, one static frame under reduced motion. */
(function () {
  "use strict";
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var CREAM = "242,237,227";
  var VERM = "#ff4a1c";
  var ON_VERM = "#070a4d";
  var BLUE = "#1e2bff";

  function onVisible(el, cb) {
    if (!("IntersectionObserver" in window)) { cb(true); return; }
    new IntersectionObserver(function (es) { cb(es[es.length - 1].isIntersecting); }, { rootMargin: "80px" }).observe(el);
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[(Math.random() * a.length) | 0]; }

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

    var W = 0, H = 0, dpr = 1, meshY = 0, fs = 13, dots = [], toks = [], kicks = [];
    var raf = 0, running = false, last = 0, acc = 0, now = 0;
    var ptr = { x: -1e4, y: -1e4, sx: -1e4, sy: -1e4 };
    var GAP = 14, ROW = 11, hTop = -1, hBot = -1;
    var h1 = host.querySelector("h1");

    function font(w) { return (w || 500) + " " + fs + "px \"Geist Mono\", ui-monospace, monospace"; }

    function resize() {
      var r = host.getBoundingClientRect();
      W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      meshY = sieve ? sieve.getBoundingClientRect().top - r.top + sieve.offsetHeight / 2 : H * 0.58;
      fs = W < 640 ? 11.5 : 13;
      if (h1) { var hr = h1.getBoundingClientRect(); hTop = hr.top - r.top - 6; hBot = hr.bottom - r.top + 4; }
      dots = [];
      for (var row = -1; row <= 1; row++) {
        for (var x = (row & 1 ? GAP / 2 : 0); x < W + GAP; x += GAP) dots.push({ x: x, y: meshY + row * ROW, r: row === 0 ? 1.9 : 1.6 });
      }
      toks = [];
      seed();
    }

    function rate() { return Math.max(1.3, W / 1440 * 3.2); }

    function spawn(y) {
      var pii = Math.random() < 0.36, p = pii ? pick(PII) : null;
      var text = pii ? p[0] : pick(WORDS);
      ctx.font = font();
      var w = ctx.measureText(text).width;
      ctx.font = font(650);
      var tw = pii ? ctx.measureText(p[1]).width : 0;
      var pad = 20;
      toks.push({ x: rnd(pad, Math.max(pad + 1, W - w - pad)), y: y, vy: rnd(34, 62), text: text, tag: pii ? p[1] : "",
        pii: pii, w: w, tw: tw, st: 0, t: 0, a: 1 });
    }

    function seed() {
      var n = Math.round(rate() * (meshY / 48));
      for (var i = 0; i < n; i++) spawn(rnd(-10, meshY - 30));
      if (reduce) {
        for (var k = 0; k < Math.max(2, Math.round(W / 360)); k++) {
          spawn(meshY); var t = toks[toks.length - 1];
          if (!t.pii) { var p = pick(PII); t.pii = true; t.text = p[0]; t.tag = p[1]; ctx.font = font(); t.w = ctx.measureText(t.text).width; ctx.font = font(650); t.tw = ctx.measureText(t.tag).width; }
          t.st = 1; t.t = 1.2; t.y = meshY;
        }
      }
    }

    function meshOffset(d) {
      var dy = 0, i, k, dt, ex;
      for (i = 0; i < kicks.length; i++) {
        k = kicks[i]; dt = now - k.t; ex = (d.x - k.x) / 34;
        dy += k.a * Math.exp(-ex * ex) * Math.sin(dt * 18) * Math.exp(-dt * 4.5);
      }
      if (ptr.sx > -1e3) {
        var dx = d.x - ptr.sx, dyp = d.y - ptr.sy, dist = Math.sqrt(dx * dx + dyp * dyp);
        var f = Math.exp(-(dist * dist) / (110 * 110));
        dy += 7 * f * Math.sin(dist / 13 - now * 7);
      }
      return dy;
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      var i, t, a;
      ctx.textBaseline = "middle";
      /* falling tokens */
      for (i = 0; i < toks.length; i++) {
        t = toks[i];
        if (t.st !== 0 && t.st !== 3) continue;
        a = Math.min(1, (t.y + 10) / 70);
        if (t.st === 3) a = Math.max(0, 1 - (t.y - meshY) / 70);
        else if (t.y > hTop && t.y < hBot) a *= 0.35;
        ctx.font = font();
        ctx.fillStyle = "rgba(" + CREAM + "," + (0.36 * a).toFixed(3) + ")";
        ctx.fillText(t.text, t.x, t.y);
      }
      /* mesh */
      ctx.fillStyle = "rgba(" + CREAM + ",0.9)";
      for (i = 0; i < dots.length; i++) {
        var d = dots[i], oy = kicks.length || ptr.sx > -1e3 ? meshOffset(d) : 0;
        ctx.beginPath(); ctx.arc(d.x, d.y + oy, d.r + Math.abs(oy) * 0.08, 0, 6.2832); ctx.fill();
      }
      /* caught tokens on the mesh */
      for (i = 0; i < toks.length; i++) {
        t = toks[i];
        if (t.st !== 1 && t.st !== 2) continue;
        var age = t.t, fade = t.st === 2 ? Math.max(0, 1 - t.t / 0.6) : 1;
        var bw = Math.max(t.w, t.tw) + 14, bh = fs + 12, bx = t.x - 7, by = meshY - bh / 2;
        ctx.globalAlpha = fade;
        if (t.st === 1 && age < 0.22) {
          ctx.fillStyle = "rgba(30,43,255,.9)"; ctx.fillRect(bx, by, t.w + 14, bh);
          ctx.strokeStyle = VERM; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, t.w + 12, bh - 2);
          ctx.font = font(); ctx.fillStyle = "rgb(" + CREAM + ")"; ctx.fillText(t.text, t.x, meshY);
        } else if (t.st === 1 && age < 0.5) {
          var q = (age - 0.22) / 0.28;
          ctx.fillStyle = "rgba(30,43,255,.9)"; ctx.fillRect(bx, by, t.w + 14, bh);
          ctx.font = font(); ctx.fillStyle = "rgb(" + CREAM + ")"; ctx.fillText(t.text, t.x, meshY);
          ctx.fillStyle = VERM; ctx.fillRect(bx, by, (t.w + 14) * q, bh);
        } else {
          var tw = t.tw + 14;
          ctx.fillStyle = VERM; ctx.fillRect(bx, by, tw, bh);
          ctx.font = font(650); ctx.fillStyle = ON_VERM; ctx.fillText(t.tag, t.x, meshY + 0.5);
        }
        ctx.globalAlpha = 1;
      }
    }

    function step(dt) {
      acc += dt * rate();
      while (acc > 1) { acc -= 1; spawn(-12); }
      for (var i = toks.length - 1; i >= 0; i--) {
        var t = toks[i];
        t.t += dt;
        if (t.st === 0) {
          t.y += t.vy * dt;
          if (t.y >= meshY - 2) {
            if (t.pii) { t.st = 1; t.t = 0; t.y = meshY; kicks.push({ x: t.x + t.w / 2, t: now, a: 5 }); }
            else { t.st = 3; kicks.push({ x: t.x + t.w / 2, t: now, a: 2.2 }); }
          }
        } else if (t.st === 1) {
          if (t.t > 2.8) { t.st = 2; t.t = 0; }
        } else if (t.st === 2) {
          if (t.t > 0.6) toks.splice(i, 1);
        } else if (t.st === 3) {
          t.y += t.vy * 1.6 * dt;
          if (t.y > meshY + 72) toks.splice(i, 1);
        }
      }
      for (var k = kicks.length - 1; k >= 0; k--) if (now - kicks[k].t > 1.4) kicks.splice(k, 1);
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
    function start() { if (running || reduce) return; running = true; last = 0; raf = requestAnimationFrame(frame); }
    function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

    host.addEventListener("pointermove", function (e) {
      var r = host.getBoundingClientRect(); ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top;
      if (ptr.sx < -1e3) { ptr.sx = ptr.x; ptr.sy = ptr.y; }
    }, { passive: true });
    host.addEventListener("pointerleave", function () { ptr.x = ptr.y = -1e4; }, { passive: true });

    var rT = 0, lastW = 0;
    function onResize() {
      clearTimeout(rT);
      rT = setTimeout(function () {
        var w = host.getBoundingClientRect().width, h = host.getBoundingClientRect().height;
        if (w === lastW && Math.abs(h - H) < 120) return; /* ignore mobile URL-bar jitter */
        lastW = w; resize(); draw();
      }, 120);
    }
    window.addEventListener("resize", onResize);

    function boot() {
      resize(); lastW = W; draw();
      host.classList.add("is-live");
      onVisible(host, function (v) { v && !document.hidden ? start() : stop(); });
      document.addEventListener("visibilitychange", function () { document.hidden ? stop() : start(); });
    }
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(boot, boot);
  }

  /* ------------------------------------------------------------ footer halftone */
  function halftone(canvas) {
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var host = canvas.parentElement;
    var text = canvas.getAttribute("data-text") || "Tamizio";
    var W = 0, H = 0, dpr = 1, cell = 8, dots = [], raf = 0, visible = false, born = -1, last = 0;
    var ptr = { x: -1e4, y: -1e4 };

    function build() {
      var r = canvas.getBoundingClientRect();
      W = r.width; H = r.height; dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!W || !H) return;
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

    function render(ts) {
      raf = 0;
      var now = ts / 1000, dt = last ? Math.min(0.05, now - last) : 0.016; last = now;
      if (born === -1) born = now;
      var intro = reduce ? 1 : (now - born) / 1.3;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = getComputedStyle(canvas).color || BLUE;
      var R = Math.max(70, W / 10), moving = intro < 1.2;
      for (var i = 0; i < dots.length; i++) {
        var d = dots[i], tx = 0, ty = 0, g = 1;
        if (ptr.x > -1e3) {
          var dx = d.x - ptr.x, dy = d.y - ptr.y, dist2 = dx * dx + dy * dy, f = Math.exp(-dist2 / (R * R));
          if (f > 0.01) { var dist = Math.sqrt(dist2) || 1; tx = dx / dist * 16 * f; ty = dy / dist * 16 * f; g = 1 + 0.9 * f; }
        }
        d.ox += (tx - d.ox) * Math.min(1, dt * 10); d.oy += (ty - d.oy) * Math.min(1, dt * 10); d.g += (g - d.g) * Math.min(1, dt * 10);
        if (Math.abs(tx - d.ox) > 0.05 || Math.abs(d.g - g) > 0.005) moving = true;
        var k = Math.max(0, Math.min(1, (intro - d.d) / 0.35));
        k = k * k * (3 - 2 * k);
        var rr = d.r * d.g * k;
        if (rr < 0.2) continue;
        ctx.beginPath(); ctx.arc(d.x + d.ox, d.y + d.oy, Math.min(rr, cell * 0.75), 0, 6.2832); ctx.fill();
      }
      if (visible && !reduce && (moving || ptr.x > -1e3)) raf = requestAnimationFrame(render);
    }
    function kick() { if (!raf && visible) { last = 0; raf = requestAnimationFrame(render); } }

    var hostEl = canvas.closest("footer") || host;
    hostEl.addEventListener("pointermove", function (e) {
      var r = canvas.getBoundingClientRect(); ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top; kick();
    }, { passive: true });
    hostEl.addEventListener("pointerleave", function () { ptr.x = ptr.y = -1e4; kick(); }, { passive: true });

    var rT = 0, lw = 0;
    window.addEventListener("resize", function () {
      clearTimeout(rT);
      rT = setTimeout(function () { var w = canvas.getBoundingClientRect().width; if (w === lw) return; lw = w; build(); kick(); if (reduce) render(performance.now()); }, 150);
    });

    function boot() {
      build(); lw = W;
      /* draw the finished wordmark at once (full-page captures, offscreen start); intro only if it starts in view */
      var r0 = canvas.getBoundingClientRect();
      if (reduce || r0.top > innerHeight || r0.bottom < 0) { born = -1e6; render(performance.now()); }
      onVisible(canvas, function (v) {
        visible = v;
        if (v) { if (reduce) render(performance.now()); else kick(); }
      });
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
