/* Tamizio hero: support tickets flow down through the sieve; PII is tagged as each row crosses it.
   Transforms only. Pauses offscreen, on a hidden tab and on "Pause motion"; static under reduced motion. */
(function () {
  "use strict";
  var el = document.querySelector("[data-stream]");
  if (!el) return;
  var root = document.documentElement;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var win = el.querySelector(".stream__win");
  var track = el.querySelector("[data-stream-track]");
  var sieve = el.querySelector(".stream__sieve");
  var recEl = el.querySelector("[data-stream-rec]");
  var piiEl = el.querySelector("[data-stream-pii]");

  /* two copies of the list so the loop never shows a gap */
  var src = Array.prototype.slice.call(track.children);
  src.forEach(function (li) { var c = li.cloneNode(true); track.appendChild(c); });
  var rows = Array.prototype.slice.call(track.children).map(function (li) { return { el: li, h: 0, base: 0, sifted: false, pii: +li.getAttribute("data-pii") || 0 }; });

  var H = 0, total = 0, sieveY = 0, off = 0, last = 0, raf = 0, visible = true;
  var rec = 120000 - 2400, pii = 0, n = 1;
  var SPEED = 30; /* px per second */

  function fmt(v) { return v.toLocaleString("en-US"); }
  function layout() {
    el.classList.add("is-live");
    H = win.clientHeight;
    var y = 0;
    rows.forEach(function (r) { r.el.style.transform = "none"; r.h = r.el.offsetHeight; r.base = y; y += r.h; });
    total = y;
    sieveY = Math.round(H * 0.5);
    sieve.style.setProperty("--sieve-y", sieveY + "px");
    el.style.setProperty("--sieve-y", sieveY + "px");
    sieve.style.top = sieveY + "px";
  }
  function place(init) {
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      /* rows move down; y wraps around the doubled list */
      var y = ((r.base + off) % total + total) % total - (total - H) ;
      r.el.style.transform = "translate3d(0," + y.toFixed(1) + "px,0)";
      var mid = y + r.h / 2;
      var below = mid > sieveY;
      if (below !== r.sifted) {
        if (below && y < sieveY + 4 && !init) {
          /* crossed the sieve just now */
          r.el.classList.remove("no-t");
          r.el.classList.add("is-sifted");
          rec += 1; pii += r.pii;
          if (recEl) recEl.textContent = fmt(rec);
          if (piiEl) piiEl.textContent = fmt(pii);
        } else if (below) {
          r.el.classList.add("no-t", "is-sifted");
        } else {
          /* wrapped back to the top: reset without animating */
          r.el.classList.add("no-t");
          r.el.classList.remove("is-sifted");
        }
        r.sifted = below;
      }
    }
  }
  function frame(t) {
    raf = 0;
    if (!running()) { last = 0; return; }
    var dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
    last = t;
    off += SPEED * dt;
    place(false);
    raf = requestAnimationFrame(frame);
  }
  function running() { return visible && !document.hidden && !root.classList.contains("paused") && !reduce; }
  function kick() { if (running() && !raf) { last = 0; raf = requestAnimationFrame(frame); } }

  function start() {
    layout();
    /* start with the sieve already half-way through the list, so the lower half shows tagged rows */
    off = 0;
    place(true);
    var seeded = 0;
    rows.forEach(function (r) { if (r.sifted) seeded += r.pii; });
    pii = seeded;
    if (piiEl) piiEl.textContent = fmt(pii);
    if (recEl) recEl.textContent = fmt(rec);
    kick();
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (es) { visible = es[es.length - 1].isIntersecting; kick(); }).observe(el);
  }
  document.addEventListener("visibilitychange", kick);
  document.addEventListener("tamizio:motion", function () { setTimeout(kick, 0); });
  if ("MutationObserver" in window) new MutationObserver(kick).observe(root, { attributes: true, attributeFilter: ["class"] });
  var rt = 0;
  addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { var w = win.clientWidth; if (w !== start.w) { start.w = w; layout(); place(true); } }, 150); });

  function go() { start.w = win.clientWidth; start(); }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(go); else go();
})();
