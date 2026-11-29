/* Tamizio. Motion (motion.dev) runs three things: the hero entrance, the sample CLI run, and the evidence-pack walk-through. */
(function () {
  "use strict";
  var M = window.Motion;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var root = document.documentElement;
  var EASE = [0.22, 1, 0.36, 1];

  function done() { root.classList.remove("js-enter"); }
  if (!M) { done(); return; }
  var animate = M.animate, stagger = M.stagger, inView = M.inView;

  /* ---------- 1. Hero entrance: the claim first, then what to do ---------- */
  var h1 = document.getElementById("hero-h");
  var items = document.querySelectorAll("[data-enter-item]");
  var media = document.querySelector("[data-enter-media]");

  function splitWords(el) {
    var words = el.textContent.trim().split(/\s+/);
    el.setAttribute("aria-label", el.textContent.trim());
    el.innerHTML = words.map(function (w) {
      return '<span class="w" aria-hidden="true"><span>' + w + "</span></span>";
    }).join(" ");
    return el.querySelectorAll(".w > span");
  }

  if (!reduce && root.classList.contains("js-enter")) {
    var inner = splitWords(h1);
    animate(inner, { transform: ["translateY(105%)", "translateY(0%)"] }, { duration: 0.75, delay: stagger(0.035), ease: EASE });
    animate(items, { opacity: [0, 1], transform: ["translateY(12px)", "translateY(0px)"] }, { duration: 0.55, delay: stagger(0.07, { startDelay: 0.35 }), ease: EASE });
    if (media) animate(media, { opacity: [0, 1], transform: ["translateY(16px) scale(.98)", "translateY(0px) scale(1)"] }, { duration: 0.9, delay: 0.2, ease: EASE });
    setTimeout(done, 60);
  } else {
    done();
  }

  /* ---------- 2. The sample CLI run (plays once, then holds; Replay runs it again) ---------- */
  var body = document.querySelector("[data-term]");
  var replay = document.querySelector("[data-replay]");
  if (body) {
    var typeEl = body.querySelector("[data-type]");
    var cmd = typeEl.textContent;
    var bar = body.querySelector("[data-bar]");
    var doneTag = body.querySelector("[data-done]");
    var lines = Array.prototype.slice.call(body.children);
    var cells = Array.prototype.slice.call(body.querySelectorAll(".term__table > span"));
    var timers = [];
    var BAR_W = "16ch";

    function finished() {
      typeEl.textContent = cmd;
      lines.forEach(function (l) { l.style.opacity = 1; });
      cells.forEach(function (c) { c.style.opacity = 1; });
      bar.style.width = BAR_W; doneTag.style.opacity = 1;
    }
    function clear() { timers.forEach(clearTimeout); timers = []; }
    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }

    function run() {
      clear();
      if (replay) replay.hidden = true;
      lines.forEach(function (l, i) { if (i > 0) l.style.opacity = 0; });
      cells.forEach(function (c) { c.style.opacity = 0; });
      bar.style.width = "0"; doneTag.style.opacity = 0;
      typeEl.textContent = "";
      var t = 500;
      for (var i = 1; i <= cmd.length; i++) (function (n) { at(t + n * 26, function () { typeEl.textContent = cmd.slice(0, n); }); })(i);
      t += cmd.length * 26 + 350;
      var table = body.querySelector(".term__table");
      lines.forEach(function (l, idx) {
        if (idx === 0) return;
        if (l === table) {
          l.style.opacity = 1;
          for (var r = 0; r < cells.length / 3; r++) (function (row, when) {
            at(when, function () {
              animate(cells.slice(row * 3, row * 3 + 3), { opacity: [0, 1], transform: ["translateY(4px)", "translateY(0px)"] }, { duration: 0.25, ease: EASE });
            });
          })(r, t + r * 110);
          t += (cells.length / 3) * 110 + 200;
          return;
        }
        (function (line, when) {
          at(when, function () { animate(line, { opacity: [0, 1] }, { duration: 0.2 }); });
        })(l, t);
        if (l.querySelector("[data-bar]")) {
          (function (when) {
            at(when, function () { animate(bar, { width: ["0ch", "16ch"] }, { duration: 1.1, ease: [0.65, 0, 0.35, 1] }); });
            at(when + 1150, function () { animate(doneTag, { opacity: [0, 1] }, { duration: 0.2 }); });
          })(t + 100);
          t += 1400;
        } else {
          t += 260;
        }
      });
      at(t + 200, function () { if (replay) replay.hidden = false; });
    }

    if (reduce) {
      finished();
    } else {
      run();
      if (replay) replay.addEventListener("click", run);
    }
  }

  /* ---------- 3. Evidence pack walk-through: the page moves to the part each chapter describes ---------- */
  var paper = document.querySelector("[data-paper]");
  var inner2 = document.querySelector("[data-paper-inner]");
  var chapters = document.querySelectorAll("[data-chapter]");
  var wide = matchMedia("(min-width: 1024px)");
  // Focus areas on the A4 page, as fractions of its width (x) and height (y), and a zoom relative to "page width fills the frame".
  var FOCUS = [
    { x: 0.50, y: 0.250, z: 1.12, box: [0.06, 0.205, 0.87, 0.115] },
    { x: 0.50, y: 0.440, z: 1.08, box: [0.06, 0.325, 0.87, 0.230] },
    { x: 0.27, y: 0.705, z: 1.65, box: [0.06, 0.625, 0.43, 0.165] },
    { x: 0.72, y: 0.700, z: 1.65, box: [0.51, 0.625, 0.43, 0.150] }
  ];
  var RATIO = 1755 / 1240;
  var active = -1;

  function transformFor(i) {
    var W = paper.clientWidth, H = paper.clientHeight;
    var s, tx, ty;
    if (i < 0) {
      s = Math.min(1, H / (W * RATIO));
      tx = (W - W * s) / 2; ty = (H - W * RATIO * s) / 2;
    } else {
      var f = FOCUS[i];
      s = f.z;
      tx = W / 2 - f.x * W * s;
      ty = H / 2 - f.y * W * RATIO * s;
      tx = Math.min(0, Math.max(W - W * s, tx));
      ty = Math.min(0, Math.max(H - W * RATIO * s, ty));
    }
    return "translate(" + tx.toFixed(1) + "px," + ty.toFixed(1) + "px) scale(" + s.toFixed(4) + ")";
  }

  var hl;
  function setActive(i, instant) {
    if (i === active) return;
    active = i;
    if (!wide.matches) return;
    chapters.forEach(function (c, k) { c.classList.toggle("is-active", k === i); });
    var opts = { duration: instant || reduce ? 0 : 0.9, ease: EASE };
    animate(inner2, { transform: transformFor(i) }, opts);
    if (i >= 0) {
      var b = FOCUS[i].box;
      animate(hl, { left: b[0] * 100 + "%", top: (b[1] * 100) + "%", width: b[2] * 100 + "%", height: (b[3] * 100) + "%", opacity: 1 }, opts);
    } else {
      animate(hl, { opacity: 0 }, opts);
    }
  }

  if (paper && inner2 && chapters.length) {
    // Highlight box sits inside the moving page, so it moves with it. Its top/height are fractions of the page height.
    hl = document.createElement("div");
    hl.setAttribute("aria-hidden", "true");
    hl.style.cssText = "position:absolute;border:2px solid #1f2de6;border-radius:6px;background:rgba(31,45,230,.05);opacity:0;pointer-events:none;left:6%;top:20%;width:87%;height:12%";
    var pageBox = document.createElement("div");
    pageBox.style.cssText = "position:absolute;left:0;top:0;width:100%;aspect-ratio:1240/1755;pointer-events:none";
    pageBox.appendChild(hl);
    inner2.appendChild(pageBox);

    document.querySelector(".pack").classList.add("js-pack");

    function layout() {
      if (wide.matches) {
        inner2.style.transform = transformFor(active);
      } else {
        chapters.forEach(function (c) { c.classList.remove("is-active"); });
        inner2.style.transform = "none";
        hl.style.opacity = 0;
      }
    }
    layout();
    inner2.style.transform = transformFor(-1);
    window.addEventListener("resize", layout);
    wide.addEventListener && wide.addEventListener("change", layout);

    chapters.forEach(function (c, k) {
      inView(c, function () {
        setActive(k);
        return function () {
          // Leaving the top chapter upwards returns to the whole page.
          if (k === 0 && c.getBoundingClientRect().top > window.innerHeight / 2) setActive(-1);
        };
      }, { margin: "-48% 0px -48% 0px" });
    });
  }
})();
