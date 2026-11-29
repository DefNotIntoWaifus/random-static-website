/* Tamizio. Motion (motion.dev) drives the entrance, the sample CLI run, the marquee and every scroll scene.
   The hero background is a small WebGL shader written for this site. Everything rests under reduced motion. */
(function () {
  "use strict";
  var M = window.Motion;
  var root = document.documentElement;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var EASE = [0.23, 1, 0.32, 1];
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var fmt = new Intl.NumberFormat("en-US");

  function done() { root.classList.remove("js-enter"); }
  if (!M) { done(); return; }
  var animate = M.animate, scroll = M.scroll, inView = M.inView, stagger = M.stagger;

  /* ---------- nav: solid once the page moves ---------- */
  var nav = $("[data-nav]");
  function navState() { nav.classList.toggle("is-scrolled", window.scrollY > 24); }
  navState(); window.addEventListener("scroll", navState, { passive: true });

  /* ---------- hero shader (domain-warped noise in the brand colours, plus grain) ---------- */
  (function shader() {
    var canvas = $("[data-shader]");
    if (!canvas) return;
    var gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) { canvas.remove(); return; }
    var vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
    var fs = [
      "precision highp float;uniform vec2 r;uniform float t;",
      "vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}",
      "vec4 perm(vec4 x){return mod289(((x*34.)+1.)*x);}vec4 tis(vec4 r){return 1.79284291400159-.85373472095314*r;}",
      "float sn(vec3 v){const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);",
      "vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;",
      "i=mod289(i);vec4 p=perm(perm(perm(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));",
      "float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);",
      "vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);",
      "vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;",
      "vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);vec4 nm=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));",
      "p0*=nm.x;p1*=nm.y;p2*=nm.z;p3*=nm.w;vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;",
      "return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));}",
      "void main(){vec2 uv=gl_FragCoord.xy/r;vec2 p=uv;p.x*=r.x/r.y;float s=t*.06;",
      "vec2 q=vec2(sn(vec3(p*.9,s)),sn(vec3(p*.9+4.7,s)));",
      "vec2 w=p+q*.65;float a=sn(vec3(w*1.1,s*1.3+2.));float b=sn(vec3(w*.7+8.,s*.9));float c=sn(vec3(w*1.6+3.,s*1.6));",
      "vec3 ink=vec3(.043,.043,.078);vec3 blue=vec3(.231,.231,1.);vec3 coral=vec3(1.,.357,.227);vec3 lime=vec3(.776,.957,.196);vec3 sky=vec3(.62,.77,1.);",
      "vec3 col=ink;col=mix(col,blue,smoothstep(-.35,.75,a)*.95);col=mix(col,sky,smoothstep(.45,1.,a*b+.25)*.35);",
      "col=mix(col,coral,smoothstep(.15,.85,b)*.85);col=mix(col,lime,smoothstep(.5,.95,c*.8+b*.4)*.7);",
      "col=mix(col,ink,smoothstep(.55,.95,1.-uv.y)*.15);",
      "float g=fract(sin(dot(gl_FragCoord.xy+fract(t)*91.,vec2(12.9898,78.233)))*43758.5453);col+=(g-.5)*.07;",
      "gl_FragColor=vec4(col,1.);}"
    ].join("\n");
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { canvas.remove(); return; }
    gl.useProgram(pr);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, "p");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var uR = gl.getUniformLocation(pr, "r"), uT = gl.getUniformLocation(pr, "t");
    var scale = 0.5;
    function size() {
      var w = Math.max(1, Math.round(canvas.clientWidth * scale)), h = Math.max(1, Math.round(canvas.clientHeight * scale));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
      gl.uniform2f(uR, w, h);
    }
    var t0 = performance.now(), visible = true, raf = 0, last = 0, seed = 14;
    function frame(now) {
      raf = 0;
      if (!visible || document.hidden) return;
      if (now - last > 32) { last = now; size(); gl.uniform1f(uT, seed + (now - t0) / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      raf = requestAnimationFrame(frame);
    }
    size(); gl.uniform1f(uT, seed); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (reduce) return;
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible && !raf) raf = requestAnimationFrame(frame); }).observe(canvas);
    document.addEventListener("visibilitychange", function () { if (!document.hidden && visible && !raf) raf = requestAnimationFrame(frame); });
    window.addEventListener("resize", size);
  })();

  /* ---------- hero entrance ---------- */
  var h1 = $(".hero h1");
  function splitWords(el) {
    var label = el.textContent.replace(/\s+/g, " ").trim();
    el.setAttribute("aria-label", label);
    var out = [];
    Array.prototype.forEach.call(el.childNodes, function (n) {
      var cls = n.nodeType === 1 ? n.className : "";
      var words = n.textContent.split(/[ \n\t]+/).filter(Boolean);
      words.forEach(function (w) { out.push('<span class="w" aria-hidden="true"><span' + (cls ? ' class="' + cls + '"' : "") + ">" + w + "</span></span>"); });
    });
    el.innerHTML = out.join(" ");
    return $$(".w > span", el);
  }
  if (!reduce && root.classList.contains("js-enter")) {
    var inner = splitWords(h1);
    animate(inner, { transform: ["translateY(110%)", "translateY(0%)"] }, { duration: 0.9, delay: stagger(0.045, { startDelay: 0.1 }), ease: EASE });
    animate($$("[data-enter-item]"), { opacity: [0, 1], transform: ["translateY(14px)", "translateY(0px)"] }, { duration: 0.7, delay: stagger(0.08, { startDelay: 0.45 }), ease: EASE });
    var media = $("[data-enter-media]");
    if (media) animate(media, { opacity: [0, 1], transform: ["translateY(28px) scale(.97)", "translateY(0px) scale(1)"] }, { duration: 1.1, delay: 0.35, ease: EASE });
    setTimeout(done, 60);
  } else { done(); }

  /* ---------- sample CLI run ---------- */
  (function term() {
    var body = $("[data-term]"); if (!body) return;
    var replay = $("[data-replay]");
    var typeEl = $("[data-type]", body), cmd = typeEl.textContent;
    var bar = $("[data-bar]", body), doneTag = $("[data-done]", body);
    var lines = Array.prototype.slice.call(body.children);
    var table = $(".term__table", body);
    var cells = $$(".term__table > span", body);
    var timers = [];
    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
    function finished() { typeEl.textContent = cmd; lines.forEach(function (l) { l.style.opacity = 1; }); cells.forEach(function (c) { c.style.opacity = 1; }); bar.style.width = "14ch"; doneTag.style.opacity = 1; }
    function run() {
      timers.forEach(clearTimeout); timers = [];
      if (replay) replay.hidden = true;
      lines.forEach(function (l, i) { if (i > 0) l.style.opacity = 0; });
      cells.forEach(function (c) { c.style.opacity = 0; });
      bar.style.width = "0"; doneTag.style.opacity = 0; typeEl.textContent = "";
      var t = 700;
      for (var i = 1; i <= cmd.length; i++) (function (n) { at(t + n * 28, function () { typeEl.textContent = cmd.slice(0, n); }); })(i);
      t += cmd.length * 28 + 350;
      lines.forEach(function (l, idx) {
        if (idx === 0) return;
        if (l === table) {
          l.style.opacity = 1;
          for (var r = 0; r < cells.length / 3; r++) (function (row, when) {
            at(when, function () { animate(cells.slice(row * 3, row * 3 + 3), { opacity: [0, 1], transform: ["translateX(-6px)", "translateX(0px)"] }, { duration: 0.3, ease: EASE }); });
          })(r, t + r * 100);
          t += (cells.length / 3) * 100 + 200; return;
        }
        (function (line, when) { at(when, function () { animate(line, { opacity: [0, 1] }, { duration: 0.2 }); }); })(l, t);
        if ($("[data-bar]", l)) {
          (function (when) {
            at(when, function () { animate(bar, { width: ["0ch", "14ch"] }, { duration: 1.1, ease: [0.65, 0, 0.35, 1] }); });
            at(when + 1150, function () { animate(doneTag, { opacity: [0, 1] }, { duration: 0.2 }); });
          })(t + 100);
          t += 1400;
        } else t += 240;
      });
      at(t + 200, function () { if (replay) replay.hidden = false; });
    }
    if (reduce) finished(); else { run(); if (replay) replay.addEventListener("click", run); }
  })();

  /* ---------- marquee: loops, and runs faster while the page scrolls ---------- */
  (function marquee() {
    var track = $("[data-marquee]"); if (!track) return;
    var group = track.firstElementChild;
    for (var k = 0; k < 2; k++) track.appendChild(group.cloneNode(true));
    if (reduce) return;
    var w = 0, x = 0, speed = 60, boost = 0, lastY = window.scrollY, prev = performance.now();
    function measure() { w = group.getBoundingClientRect().width; }
    measure(); window.addEventListener("resize", measure);
    function tick(now) {
      var dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      var y = window.scrollY, dy = y - lastY; lastY = y;
      boost += (Math.abs(dy) * 6 - boost) * 0.08;
      var dir = dy < 0 ? -1 : 1;
      x -= (speed + boost) * dt * (boost > 40 ? dir : 1);
      if (x <= -w) x += w; if (x > 0) x -= w;
      track.style.transform = "translate3d(" + x.toFixed(2) + "px,0,0)";
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  })();

  /* ---------- the sieve: scroll scrubs the redaction ---------- */
  (function sieve() {
    var sec = $("[data-sieve]"); if (!sec) return;
    var tokens = $$(".pii", sec), records = $$(".record", sec);
    var found = $("[data-c-found]", sec), recs = $("[data-c-records]", sec), prog = $("[data-progress]", sec);
    var line = $("[data-scanline]", sec), box = $("[data-records]", sec);
    var wide = matchMedia("(min-width: 1024px)");
    function render(p) {
      var n = tokens.length, count = 0;
      tokens.forEach(function (tk, i) {
        var at = 0.1 + (i / (n - 1)) * 0.72;
        tk.classList.toggle("is-hit", p >= at);
        tk.classList.toggle("is-done", p >= at + 0.045);
        if (p >= at) count++;
      });
      records.forEach(function (r) { r.classList.toggle("is-clean", $$(".pii", r).every(function (t) { return t.classList.contains("is-done"); })); });
      found.textContent = count;
      recs.textContent = fmt.format(Math.round(clamp((p - 0.05) / 0.85, 0, 1) * 120000));
      prog.style.transform = "scaleX(" + clamp(p / 0.92, 0, 1).toFixed(4) + ")";
      if (line) {
        // the scan line sits on the item being caught (or the next one)
        var cur = tokens[Math.min(n - 1, count)], bb = box.getBoundingClientRect(), tb = cur.getBoundingClientRect();
        var y = count >= n ? box.offsetHeight : tb.top - bb.top + tb.height / 2;
        line.style.transform = "translateY(" + y.toFixed(1) + "px)";
        line.style.opacity = p > 0.04 && p < 0.92 ? 1 : 0;
      }
    }
    if (reduce || !wide.matches) {
      // Phones and reduced motion: the finished state, played once when it comes into view (not on reduced motion).
      render(1);
      if (!reduce) {
        render(0);
        inView(box, function () {
          var start = performance.now();
          (function step(now) { var p = clamp((now - start) / 3200, 0, 1); render(p); if (p < 1) requestAnimationFrame(step); })(start);
        }, { amount: 0.35 });
      }
      return;
    }
    render(0);
    scroll(function (p) { render(p); }, { target: sec, offset: ["start start", "end end"] });
  })();

  /* ---------- statement: words light up as it scrolls through ---------- */
  (function statement() {
    var el = $("[data-words]"); if (!el) return;
    var html = [];
    Array.prototype.forEach.call(el.childNodes, function (n) {
      var c = n.nodeType === 1 ? n.getAttribute("data-c") : "";
      n.textContent.split(/\s+/).filter(Boolean).forEach(function (w) { html.push('<span class="w' + (c ? " " + c : "") + '">' + w + "</span>"); });
    });
    el.innerHTML = html.join(" ");
    var words = $$(".w", el);
    if (reduce) { words.forEach(function (w) { w.classList.add("on"); }); return; }
    scroll(function (p) {
      var k = Math.round(clamp((p - 0.1) / 0.5, 0, 1) * words.length);
      words.forEach(function (w, i) { w.classList.toggle("on", i < k); });
    }, { target: el, offset: ["start end", "end start"] });
  })();

  /* ---------- spotlight cards follow the pointer ---------- */
  $$(".spot").forEach(function (c) {
    c.addEventListener("pointermove", function (e) {
      var r = c.getBoundingClientRect();
      c.style.setProperty("--mx", e.clientX - r.left + "px"); c.style.setProperty("--my", e.clientY - r.top + "px");
    });
  });

  /* ---------- how: vertical scroll moves the panels sideways ---------- */
  (function how() {
    var sec = $("[data-how]"), track = $("[data-how-track]"), num = $("[data-how-n]");
    if (!sec || !track) return;
    var wide = matchMedia("(min-width: 1024px)");
    var cis = $$("[data-ci] .ci");
    if (reduce || !wide.matches) return;
    var dist = 0;
    function measure() { dist = Math.max(0, track.scrollWidth - window.innerWidth + parseFloat(getComputedStyle(track).paddingLeft)); }
    measure(); window.addEventListener("resize", measure);
    scroll(function (p) {
      var q = clamp((p - 0.04) / 0.92, 0, 1);
      track.style.transform = "translate3d(" + (-q * dist).toFixed(1) + "px,0,0)";
      num.textContent = "0" + Math.min(3, 1 + Math.floor(q * 3.2));
      // the confidence intervals grow in as panel two arrives
      var g = clamp((q - 0.18) / 0.22, 0, 1);
      cis.forEach(function (c) { c.style.transform = "scaleX(" + g.toFixed(3) + ")"; });
    }, { target: sec, offset: ["start start", "end end"] });
  })();

  /* ---------- number tickers ---------- */
  $$("[data-count]").forEach(function (el) {
    var to = parseFloat(el.getAttribute("data-count")), dec = parseInt(el.getAttribute("data-dec") || "0", 10), suf = el.getAttribute("data-suffix") || "";
    var f = new Intl.NumberFormat("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
    if (reduce) return;
    el.textContent = f.format(0) + suf;
    inView(el, function () {
      animate(0, to, { duration: 1.6, ease: EASE, onUpdate: function (v) { el.textContent = f.format(v) + suf; } });
    }, { amount: 0.6 });
  });

  /* ---------- stats and price cards rise in once ---------- */
  if (!reduce) {
    [".stats", ".prices", ".statement__grid", ".qs"].forEach(function (s) {
      var g = $(s); if (!g) return;
      var kids = Array.prototype.slice.call(g.children);
      kids.forEach(function (k) { k.style.opacity = 0; });
      inView(g, function () {
        animate(kids, { opacity: [0, 1], transform: ["translateY(28px)", "translateY(0px)"] }, { duration: 0.8, delay: stagger(0.08), ease: EASE });
      }, { amount: 0.2 });
    });
  }

  /* ---------- evidence pack walk-through ---------- */
  (function pack() {
    var paper = $("[data-paper]"), inner = $("[data-paper-inner]"), chapters = $$("[data-chapter]");
    if (!paper || !inner || !chapters.length) return;
    var wide = matchMedia("(min-width: 1024px)");
    var FOCUS = [
      { x: 0.50, y: 0.250, z: 1.12, box: [0.06, 0.205, 0.87, 0.115] },
      { x: 0.50, y: 0.440, z: 1.08, box: [0.06, 0.325, 0.87, 0.230] },
      { x: 0.27, y: 0.705, z: 1.65, box: [0.06, 0.625, 0.43, 0.165] },
      { x: 0.72, y: 0.700, z: 1.65, box: [0.51, 0.625, 0.43, 0.150] }
    ];
    var RATIO = 1755 / 1240, active = -1;
    var hl = document.createElement("div");
    hl.setAttribute("aria-hidden", "true");
    hl.style.cssText = "position:absolute;border:2px solid #ff5b3a;border-radius:8px;background:rgba(255,91,58,.07);box-shadow:0 0 0 6px rgba(255,91,58,.12);opacity:0;pointer-events:none;left:6%;top:20%;width:87%;height:12%";
    var pageBox = document.createElement("div");
    pageBox.style.cssText = "position:absolute;left:0;top:0;width:100%;aspect-ratio:1240/1755;pointer-events:none";
    pageBox.appendChild(hl); inner.appendChild(pageBox);
    $(".pack").classList.add("js-pack");
    function tf(i) {
      var W = paper.clientWidth, H = paper.clientHeight, s, tx, ty;
      if (i < 0) { s = Math.min(1, H / (W * RATIO)); tx = (W - W * s) / 2; ty = (H - W * RATIO * s) / 2; }
      else {
        var f = FOCUS[i]; s = f.z;
        tx = clamp(W / 2 - f.x * W * s, W - W * s, 0);
        ty = clamp(H / 2 - f.y * W * RATIO * s, H - W * RATIO * s, 0);
      }
      return "translate(" + tx.toFixed(1) + "px," + ty.toFixed(1) + "px) scale(" + s.toFixed(4) + ")";
    }
    function set(i) {
      if (i === active || !wide.matches) return;
      active = i;
      chapters.forEach(function (c, k) { c.classList.toggle("is-active", k === i); });
      var o = { duration: reduce ? 0 : 0.9, ease: EASE };
      animate(inner, { transform: tf(i) }, o);
      if (i >= 0) { var b = FOCUS[i].box; animate(hl, { left: b[0] * 100 + "%", top: b[1] * 100 + "%", width: b[2] * 100 + "%", height: b[3] * 100 + "%", opacity: 1 }, o); }
      else animate(hl, { opacity: 0 }, o);
    }
    function layout() {
      if (wide.matches) inner.style.transform = tf(active);
      else { inner.style.transform = "none"; hl.style.opacity = 0; chapters.forEach(function (c) { c.classList.remove("is-active"); }); }
    }
    layout(); window.addEventListener("resize", layout);
    chapters.forEach(function (c, k) {
      inView(c, function () {
        set(k);
        return function () { if (k === 0 && c.getBoundingClientRect().top > window.innerHeight / 2) set(-1); };
      }, { margin: "-48% 0px -48% 0px" });
    });
  })();
})();
