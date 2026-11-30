/* Tamizio: the privacy guardian. A glowing 3D shield with a person in relief, lit by moving blue/cyan light,
   lit iris and apricot. It travels between screen sides section by section (camera.setViewOffset), turns and bobs
   with scroll, and stays with the pilot page because its canvas is sticky inside .stage, which ends before the footer. */
import * as THREE from "three";

const root = document.documentElement;
const stage = document.querySelector("[data-stage]");
const canvas = document.querySelector("[data-webgl]");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isPaused = () => root.classList.contains("paused");

function webglOK() {
  try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch (e) { return false; }
}

if (stage && canvas && webglOK()) {
  try { start(); } catch (e) { console.warn("WebGL scene disabled:", e); }
}

function start() {
  /* ---------------------------------------------------------------- renderer */
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0b0a0f, 0.11);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 1.2, 4.5);

  /* ------------------------------------------------- moving background light */
  const bgScene = new THREE.Scene();
  const bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bgU = { uT: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uF: { value: new THREE.Vector2(0.7, 0.5) }, uV: { value: 0 } };
  const bgMat = new THREE.ShaderMaterial({
    uniforms: bgU, depthTest: false, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `
      precision highp float;
      varying vec2 vUv; uniform float uT; uniform vec2 uRes; uniform vec2 uF; uniform float uV;
      vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;} vec2 mod289(vec2 x){return x-floor(x*(1.0/289.0))*289.0;}
      vec3 permute(vec3 x){return mod289(((x*34.0)+1.0)*x);}
      float snoise(vec2 v){const vec4 C=vec4(.211324865405187,.366025403784439,-.577350269189626,.024390243902439);
        vec2 i=floor(v+dot(v,C.yy)); vec2 x0=v-i+dot(i,C.xx); vec2 i1=(x0.x>x0.y)?vec2(1.,0.):vec2(0.,1.);
        vec4 x12=x0.xyxy+C.xxzz; x12.xy-=i1; i=mod289(i);
        vec3 p=permute(permute(i.y+vec3(0.,i1.y,1.))+i.x+vec3(0.,i1.x,1.));
        vec3 m=max(.5-vec3(dot(x0,x0),dot(x12.xy,x12.xy),dot(x12.zw,x12.zw)),0.); m=m*m; m=m*m;
        vec3 x=2.*fract(p*C.www)-1.; vec3 h=abs(x)-.5; vec3 ox=floor(x+.5); vec3 a0=x-ox;
        m*=1.79284291400159-.85373472095314*(a0*a0+h*h);
        vec3 g; g.x=a0.x*x0.x+h.x*x0.y; g.yz=a0.yz*x12.xz+h.yz*x12.yw; return 130.*dot(m,g);}
      float fbm(vec2 p){float s=0.,a=.5; for(int i=0;i<3;i++){s+=a*snoise(p); p*=2.03; a*=.5;} return s;}
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        vec2 uv=vUv; float asp=uRes.x/uRes.y; vec2 p=vec2(uv.x*asp,uv.y)*0.55;
        float t=uT*0.02;
        // large, sparse pools of purple and gold on a black ground; the two trade places every ~20 s; most of the screen stays dark
        vec2 q=vec2(fbm(p*0.6+vec2(0.,t)), fbm(p*0.6+vec2(5.2,1.3)-t));
        float n=fbm(p*0.7+1.1*q);
        float m=fbm(p*0.5+vec2(3.1,7.7)+0.8*q-t*0.7);
        vec3 ink=vec3(0.043,0.039,0.059), iris=vec3(0.24,0.19,0.52), gold=vec3(0.70,0.53,0.20), mist=vec3(0.30,0.29,0.34);
        float cyc=0.5+0.5*sin(uT*0.32+p.x*1.7-p.y*1.1);   // colour cycle that sweeps across the screen
        vec3 col=ink;
        col=mix(col, iris, smoothstep(0.18,0.75,n)*(0.38+0.24*(1.0-cyc)));
        col=mix(col, gold, smoothstep(0.12,0.62,m)*(0.06+0.34*cyc));
        col=mix(col, mist, smoothstep(0.55,0.95,q.y)*0.06);
        vec2 f=vec2(uF.x*asp,uF.y); float d=distance(vec2(uv.x*asp,uv.y), f);
        col+=iris*0.22*exp(-d*d*2.2);
        float vig=smoothstep(1.25,0.25,distance(uv,vec2(0.5)));
        col*=0.6+0.4*vig;
        col+=(hash(uv*uRes)-0.5)*0.025;
        gl_FragColor=vec4(col,1.0);
      }`
  });
  bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat));

  /* ------------------------------------------- the guardian, built from particles */
  // A shield with a person on it, and a galaxy-like orbit band, all made of points. On load the points fly in
  // and settle one by one; at rest each one drifts a little; the cursor scatters the ones it passes through and
  // a spring pulls them back into shape.
  const guardian = new THREE.Group();
  guardian.position.set(0, 0.5, 0);
  scene.add(guardian);
  const spin = new THREE.Group(); guardian.add(spin);
  const ringGroup = new THREE.Group(); ringGroup.rotation.x = THREE.MathUtils.degToRad(70); ringGroup.rotation.y = 0.25;
  guardian.add(ringGroup);

  // shield outline: flat top with rounded corners, curved sides to a point
  const S = new THREE.Shape();
  const w = 0.78, top = 0.86, r = 0.14;
  S.moveTo(-w + r, top);
  S.lineTo(w - r, top);
  S.quadraticCurveTo(w, top, w, top - r);
  S.lineTo(w, 0.12);
  S.bezierCurveTo(w, -0.52, 0.42, -0.86, 0, -1.08);
  S.bezierCurveTo(-0.42, -0.86, -w, -0.52, -w, 0.12);
  S.lineTo(-w, top - r);
  S.quadraticCurveTo(-w, top, -w + r, top);
  const rim = S.getSpacedPoints(600);
  const poly = S.getPoints(60);
  const bust = new THREE.Shape();
  bust.moveTo(-0.42, -0.42);
  bust.bezierCurveTo(-0.4, -0.08, -0.2, 0.03, 0, 0.03);
  bust.bezierCurveTo(0.2, 0.03, 0.4, -0.08, 0.42, -0.42);
  bust.quadraticCurveTo(0.42, -0.5, 0.34, -0.5);
  bust.lineTo(-0.34, -0.5);
  bust.quadraticCurveTo(-0.42, -0.5, -0.42, -0.42);
  const bustPoly = bust.getPoints(24);
  const inPoly = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
  const HEAD = { y: 0.37, r: 0.175 };
  const inPerson = (x, y) => { const yy = y - 0.06; return (x * x + (y - HEAD.y) * (y - HEAD.y) < HEAD.r * HEAD.r) || inPoly(bustPoly, x, yy); };
  const bustRim = bust.getSpacedPoints(300);
  const onRim = (k) => { const u = Math.random() * (rim.length - 1); const i = Math.floor(u), f = u - i; const a = rim[i], b = rim[i + 1]; return [(a.x + (b.x - a.x) * f) * k, (a.y + (b.y - a.y) * f) * k]; };
  const gauss = () => { let u = 0, v = 0; while (u === 0) u = Math.random(); v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

  const C = { iris: [0.604, 0.533, 1], lav: [0.8, 0.76, 1], deep: [0.36, 0.29, 0.8], paper: [0.965, 0.955, 0.935], gold: [0.914, 0.769, 0.416], goldHi: [1, 0.89, 0.62], goldLo: [0.62, 0.47, 0.18] };
  C.apri = C.gold; C.mint = C.paper;
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const FACE = 0.09 + 0.06;   // half depth + bevel, as on the solid shield

  function cloud() { return { tgt: [], col: [], size: [], alpha: [], extra: [] }; }
  function add(cl, x, y, z, col, size, alpha, extra) { cl.tgt.push(x, y, z); cl.col.push(col[0], col[1], col[2]); cl.size.push(size); cl.alpha.push(alpha); cl.extra.push(extra); }

  // shield + person (local to `spin`)
  const sh = cloud();
  for (let i = 0; i < 2200; i++) { const [x, y] = onRim(1); add(sh, x, y, (Math.random() * 2 - 1) * FACE, mix(C.goldLo, C.gold, Math.random()), 0.02, 0.8, y); }          // side wall
  for (const s of [1, -1]) {
    for (let i = 0; i < (s > 0 ? 900 : 500); i++) { const [x, y] = onRim(0.985); add(sh, x, y, s * FACE, mix(C.gold, C.goldHi, Math.random()), 0.024, 1, y); }                                     // face edge
    for (let i = 0; i < (s > 0 ? 650 : 400); i++) { const [x, y] = onRim(0.86); add(sh, x, y - 0.02, s * (FACE + 0.005), C.lav, 0.016, 0.7, y); }                   // inset line
    let n = 0, need = s > 0 ? 2300 : 1100;
    while (n < need) {                                                                                                                                                  // face fill
      const x = (Math.random() * 2 - 1) * w, y = -1.08 + Math.random() * 1.94;
      if (!inPoly(poly, x, y)) continue;
      const k = (y + 1.08) / 1.94;
      add(sh, x, y, s * (FACE + (Math.random() - 0.5) * 0.02), mix(C.deep, C.iris, k * 0.7 + Math.random() * 0.3), 0.018, s > 0 ? 0.5 : 0.25, y); n++;
    }
    n = 0; need = s > 0 ? 1700 : 300;
    const pz = () => s * (FACE + 0.05 + Math.random() * 0.03);
    while (n < need) {                                                                                                                                                  // the person, in relief
      const x = (Math.random() * 2 - 1) * 0.44, y = -0.46 + Math.random() * 0.98;
      if (!inPerson(x, y)) continue;
      add(sh, x, y, pz(), Math.random() < 0.14 ? C.apri : mix(C.paper, C.lav, Math.random() * 0.3), 0.02, s > 0 ? 0.7 : 0.3, y); n++;
    }
    if (s > 0) {                                                                                                                                                        // crisp contour of head and shoulders
      for (let i = 0; i < 520; i++) { const a = Math.random() * Math.PI * 2; add(sh, Math.cos(a) * HEAD.r, HEAD.y + Math.sin(a) * HEAD.r, pz(), C.paper, 0.022, 1, HEAD.y); }
      for (let i = 0; i < 700; i++) { const u = Math.random() * (bustRim.length - 1); const q = Math.floor(u), f = u - q; const a = bustRim[q], b = bustRim[q + 1];
        add(sh, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f + 0.06, pz(), C.paper, 0.022, 1, 0); }
    }
  }

  // orbit band: a thin bright core, a wider dust lane, a few large stars (local to `ringGroup`)
  const rg = cloud();
  for (let i = 0; i < 4600; i++) {
    const core = Math.random() < 0.6, th = Math.random() * Math.PI * 2;
    const rr = 1.2 + gauss() * (core ? 0.035 : 0.16), h = gauss() * (core ? 0.018 : 0.06);
    const star = Math.random() < 0.025;
    let col = core ? mix(C.lav, C.paper, Math.random()) : mix(C.deep, C.iris, Math.random());
    if (!core && Math.random() < 0.07) col = C.apri; else if (!core && Math.random() < 0.05) col = C.mint;
    add(rg, rr, th, h, col, star ? 0.042 : core ? 0.017 : 0.015, star ? 1 : core ? 0.85 : 0.55, th);   // tgt = (radius, angle, height)
  }

  const pointsMat = (n) => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uProj: { value: 1 }, uScale: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec3 aColor; attribute float aSize; attribute float aAlpha; attribute float aPhase;
      uniform float uTime, uProj, uScale; varying vec3 vC; varying float vA;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.72 + 0.28 * sin(uTime * (1.2 + aPhase * 2.2) + aPhase * 6.2831);
        gl_PointSize = max(1.0, aSize * uProj * uScale / -mv.z);
        vC = aColor; vA = aAlpha * tw;
      }`,
    fragmentShader: `
      varying vec3 vC; varying float vA;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC, a * a * vA); }`
  });
  function build(cl, parent, ring) {
    const N = cl.size.length;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 3), phase = new Float32Array(N);
    for (let i = 0; i < N; i++) phase[i] = Math.random();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(cl.col), 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(cl.size), 1));
    geo.setAttribute("aAlpha", new THREE.BufferAttribute(new Float32Array(cl.alpha), 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    const mat = pointsMat(N);
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; parent.add(pts);
    // assembly order: the shield builds from the top down, the band sweeps round
    const tgt = new Float32Array(cl.tgt), start = new Float32Array(N * 3), delay = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const u = new THREE.Vector3().randomDirection().multiplyScalar(2.4 + Math.random() * 2.6);
      start[i * 3] = u.x; start[i * 3 + 1] = u.y; start[i * 3 + 2] = u.z;
      delay[i] = ring ? 1.3 + (cl.extra[i] / (Math.PI * 2)) * 1.6 + Math.random() * 0.25
                      : 0.15 + (1 - (cl.extra[i] + 1.08) / 1.94) * 2.2 + Math.random() * 0.35;
    }
    const speed = new Float32Array(N);
    if (ring) for (let i = 0; i < N; i++) { const rr = tgt[i * 3]; speed[i] = 0.12 + 0.22 * Math.pow(1.2 / Math.max(0.6, rr), 3); }
    return { N, geo, mat, pts, pos, tgt, start, delay, phase, speed, ring, off: new Float32Array(N * 3), vel: new Float32Array(N * 3), awake: true };
  }
  const shield = build(sh, spin, false);
  const band = build(rg, ringGroup, true);
  const clouds = [shield, band];

  // soft halo behind it
  const haloTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d");
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(154,136,255,0.45)"); g.addColorStop(0.35, "rgba(154,136,255,0.12)"); g.addColorStop(0.7, "rgba(44,35,87,0.05)"); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.3, fog: false }));
  halo.scale.set(3.4, 3.4, 1); halo.renderOrder = -1; guardian.add(halo);

  // per-frame update: assembly, idle drift, cursor scatter with a spring back
  const ease = x => 1 - Math.pow(1 - x, 3);
  const inv = new THREE.Matrix4(), ro = new THREE.Vector3(), ra = new THREE.Vector3(), rb = new THREE.Vector3(), rd = new THREE.Vector3();
  function stepCloud(c, time, dt, still, hit) {
    const { N, pos, tgt, start, delay, phase, speed, off, vel, ring } = c;
    const R = 0.45, R2 = R * R, K = 11, D = 3.6;
    let energy = 0;
    // the cursor acts along the whole path it travelled since the last frame (a line, not a dotted trail):
    // rays from the previous and the current pointer position, as a segment at each particle's depth
    if (hit) { inv.copy(c.pts.matrixWorld).invert(); ro.copy(hit.origin).applyMatrix4(inv); ra.copy(hit.d0).transformDirection(inv); rb.copy(hit.d1).transformDirection(inv); rd.copy(ra).add(rb).normalize(); }
    for (let i = 0; i < N; i++) {
      const j = i * 3, ph = phase[i] * 6.2831;
      let x, y, z;
      if (ring) {
        const a = tgt[j + 1] + (still ? 0 : time * speed[i]), rr = tgt[j] + (still ? 0 : Math.sin(time * 0.8 + ph) * 0.01);
        x = Math.cos(a) * rr; y = Math.sin(a) * rr; z = tgt[j + 2];
      } else {
        x = tgt[j]; y = tgt[j + 1]; z = tgt[j + 2];
        if (!still) { x += Math.sin(time * 1.1 + ph) * 0.006; y += Math.sin(time * 0.9 + ph * 1.7) * 0.006; z += Math.sin(time * 1.3 + ph * 2.3) * 0.01; }
      }
      if (!still) {
        const k = (time - delay[i]) / 1.1;
        if (k < 1) { const e = k <= 0 ? 0 : ease(k); x = start[j] + (x - start[j]) * e; y = start[j + 1] + (y - start[j + 1]) * e; z = start[j + 2] + (z - start[j + 2]) * e; }
        if (hit) {
          const px = x + off[j], py = y + off[j + 1], pz = z + off[j + 2];
          const wx = px - ro.x, wy = py - ro.y, wz = pz - ro.z;
          const ta = wx * ra.x + wy * ra.y + wz * ra.z, tb = wx * rb.x + wy * rb.y + wz * rb.z;
          const ax = ra.x * ta, ay = ra.y * ta, az = ra.z * ta, sx = rb.x * tb - ax, sy = rb.y * tb - ay, sz = rb.z * tb - az;
          const sl = sx * sx + sy * sy + sz * sz, u = sl > 1e-9 ? Math.max(0, Math.min(1, ((wx - ax) * sx + (wy - ay) * sy + (wz - az) * sz) / sl)) : 0;
          const qx = wx - ax - sx * u, qy = wy - ay - sy * u, qz = wz - az - sz * u, d2 = qx * qx + qy * qy + qz * qz;
          if (d2 < R2) {
            const d = Math.sqrt(d2) + 1e-4, f = (1 - d / R) * (1 - d / R) * 70 * dt;
            // push out from the cursor line, with a little swirl around it
            vel[j] += (qx / d + (rd.y * qz - rd.z * qy) / d * 0.6) * f;
            vel[j + 1] += (qy / d + (rd.z * qx - rd.x * qz) / d * 0.6) * f;
            vel[j + 2] += (qz / d + (rd.x * qy - rd.y * qx) / d * 0.6) * f;
          }
        }
        for (let q = 0; q < 3; q++) { vel[j + q] += (-K * off[j + q] - D * vel[j + q]) * dt; off[j + q] += vel[j + q] * dt; energy += Math.abs(off[j + q]) + Math.abs(vel[j + q]); }
      } else { off[j] = off[j + 1] = off[j + 2] = 0; vel[j] = vel[j + 1] = vel[j + 2] = 0; }
      pos[j] = x + off[j]; pos[j + 1] = y + off[j + 1]; pos[j + 2] = z + off[j + 2];
    }
    c.geo.attributes.position.needsUpdate = true;
    return energy;
  }

  /* ------------------------------------------------------------- data motes */
  const N = 420;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), caught = new Float32Array(N);
  const ICE = new THREE.Color(0xb9adff), AMB = new THREE.Color(0xe9c46a);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 6; pos[i * 3 + 1] = (Math.random() - 0.5) * 6; pos[i * 3 + 2] = (Math.random() - 0.5) * 6;
    vel[i * 3] = (Math.random() - 0.5) * 0.004; vel[i * 3 + 1] = 0.004 + Math.random() * 0.008; vel[i * 3 + 2] = (Math.random() - 0.5) * 0.004;
    col[i * 3] = ICE.r; col[i * 3 + 1] = ICE.g; col[i * 3 + 2] = ICE.b;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  moteGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const dot = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "#fff"); g.addColorStop(0.4, "rgba(255,255,255,.7)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const moteMat = new THREE.PointsMaterial({ size: 0.032, map: dot, vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.position.y = 0.5;
  scene.add(motes);

  /* ------------------------------------------------------ layout and scroll */
  let W = 1, H = 1, mobile = false, projK = 1;
  const anchors = { what: null, pack: null, how: null, pilot: null };
  function measure() {
    W = window.innerWidth; H = window.innerHeight;
    mobile = W < 641;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    projK = (H / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * renderer.getPixelRatio();
    bgU.uRes.value.set(W, H);
    const top = el => el ? el.getBoundingClientRect().top + window.scrollY : 0;
    anchors.what = top(document.getElementById("what"));
    anchors.pack = top(document.getElementById("pack"));
    anchors.how = top(document.getElementById("how"));
    anchors.pilot = top(document.getElementById("pilot"));
    const sp = document.querySelector(".pilot__space");
    anchors.space = sp ? top(sp) + sp.offsetHeight * 0.55 : null;
    anchors.stageEnd = stage.offsetTop + stage.offsetHeight;
  }
  const smooth = x => x * x * (3 - 2 * x);
  const clamp01 = x => Math.max(0, Math.min(1, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  // target placement: x/y as fractions of the viewport (+ right/down), and scale.
  // Each section has a side; the guardian travels between them as a section reaches mid-screen,
  // and inside a section it keeps drifting with scroll so it never parks.
  function target(y) {
    const D = mobile
      ? { hero: [0, -0.24, 0.62], x: 0.3, ys: -0.37, s: 0.36, pilot: [0, -0.24, 0.6], dx: 0.04, dy: 0.03 }
      : W < 1025
        ? { hero: [0.2, -0.12, 0.8], x: 0.22, ys: -0.3, s: 0.62, pilot: [0, -0.2, 0.9], dx: 0.05, dy: 0.04 }
        : { hero: [0.28, 0.02, 0.82], x: 0.24, ys: 0, s: 0.9, pilot: [0, -0.2, 0.92], dx: 0.035, dy: 0.09 };
    // sides per section: what = left, pack = right, how = left (matches the text columns on desktop)
    const sides = [[anchors.what, -1], [anchors.pack, 1], [anchors.how, -1]];
    let x = D.hero[0], yy = D.hero[1], sc = D.hero[2];
    const a = smooth(clamp01(y / Math.max(1, Math.min(H, anchors.what))));               // first scroll: hero -> first side
    x = lerp(D.hero[0], sides[0][1] * D.x, a); yy = lerp(D.hero[1], D.ys, a); sc = lerp(D.hero[2], D.s, a);
    for (let i = 1; i < sides.length; i++) {
      const at = sides[i][0]; if (at == null) continue;
      const k = smooth(clamp01((y - (at - H * 0.85)) / (H * 0.85)));                    // cross over as the section arrives
      x = lerp(x, sides[i][1] * D.x, k);
      // dip while crossing so it travels on an arc, not a straight line
      yy += Math.sin(k * Math.PI) * 0.06;
    }
    // continuous drift inside sections (scroll-scrubbed, so it reverses on the way up)
    const ph = y / H;
    const live = a * (1 - smooth(clamp01((y - (anchors.pilot - H)) / (H * 0.9))));
    x += Math.sin(ph * 1.7) * D.dx * live;
    yy += Math.sin(ph * 1.1 + 0.6) * D.dy * live;
    sc *= 1 + Math.sin(ph * 0.9) * 0.05 * live;
    const b = smooth(clamp01((y - (anchors.pilot - H)) / (H * 0.9)));                     // pilot page enters: -> centre
    // on the pilot page the guardian rides with its reserved space, so it scrolls away with the page
    const pil = D.pilot.slice();
    if (anchors.space != null) pil[1] = (anchors.space - y) / H - 0.5;
    return [lerp(x, pil[0], b), lerp(yy, pil[1], b), lerp(sc, pil[2], b)];
  }

  /* ---------------------------------------------------------------- input */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, cx: 0, cy: 0, at: -1e9 };
  addEventListener("pointermove", e => {
    pointer.tx = (e.clientX / W) * 2 - 1; pointer.ty = (e.clientY / H) * 2 - 1;
    pointer.cx = e.clientX; pointer.cy = e.clientY; pointer.at = performance.now(); kick();
  }, { passive: true });
  addEventListener("pointerdown", e => { pointer.cx = pointer.px = e.clientX; pointer.cy = pointer.py = e.clientY; }, { passive: true });
  document.documentElement.addEventListener("mouseleave", () => { pointer.at = -1e9; pointer.px = null; });
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); const hitD0 = new THREE.Vector3();

  /* ----------------------------------------------------------------- loop */
  let t = 0, last = performance.now(), visible = true, cur = null, prog = 0, lastY = window.scrollY, vel2 = 0, raf = 0;
  const tmpV = new THREE.Vector3(), gWorld = new THREE.Vector3();
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const still = reduce || isPaused();
    if (!still) t += dt;
    const y = window.scrollY;
    const v = Math.abs(y - lastY) / Math.max(dt, 1e-3); lastY = y;
    vel2 += (Math.min(v / 2500, 1) - vel2) * Math.min(1, dt * 3);

    // placement
    const tgt = target(y);
    if (!cur || still) cur = tgt.slice(); else for (let k = 0; k < 3; k++) cur[k] += (tgt[k] - cur[k]) * Math.min(1, dt * 6);
    camera.setViewOffset(W, H, -cur[0] * W, -cur[1] * H, W, H);
    guardian.scale.setScalar(cur[2]);

    // orbit by scroll progress (damped)
    const span = Math.max(1, anchors.stageEnd - H);
    const pt = clamp01(y / span);
    prog = still ? pt : prog + (pt - prog) * Math.min(1, dt * 6);
    // camera stays put so the motes, lights and background do not swing while scrolling
    camera.position.set(0, 1.2, 4.5);
    camera.lookAt(0, 0.5, 0);

    // guardian: turns and tilts with scroll and pointer, bobs at rest
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 4); pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 4);
    spin.rotation.y = Math.sin(prog * Math.PI * 6) * 0.55 + (still ? 0 : Math.sin(t * 0.5) * 0.12) + pointer.x * 0.21;
    spin.rotation.x = pointer.y * 0.21 + Math.sin(prog * Math.PI * 4) * 0.12 + (still ? 0 : Math.sin(t * 0.7) * 0.04);
    guardian.position.y = 0.5 + (still ? 0 : Math.sin(t * 0.9) * 0.05);
    halo.material.opacity = 0.26 + (still ? 0 : Math.sin(t * 1.05) * 0.05);

    // particles: assemble, drift, scatter under the cursor, spring back
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    let hit = null;
    if (!still && now - pointer.at < 1500) {
      if (pointer.px == null) { pointer.px = pointer.cx; pointer.py = pointer.cy; }
      ndc.set((pointer.px / W) * 2 - 1, -(pointer.py / H) * 2 + 1); ray.setFromCamera(ndc, camera); hitD0.copy(ray.ray.direction);
      ndc.set((pointer.cx / W) * 2 - 1, -(pointer.cy / H) * 2 + 1); ray.setFromCamera(ndc, camera);
      hit = { origin: ray.ray.origin, d0: hitD0, d1: ray.ray.direction };
    }
    pointer.px = pointer.cx; pointer.py = pointer.cy;
    for (const c of clouds) {
      c.mat.uniforms.uTime.value = t; c.mat.uniforms.uProj.value = projK; c.mat.uniforms.uScale.value = guardian.scale.x;
      stepCloud(c, t, dt, still, hit);
    }

    // motes: rise, wrap; near the guardian they turn amber ("caught") for a second
    guardian.getWorldPosition(gWorld);
    if (!still) {
      for (let i = 0; i < N; i++) {
        const j = i * 3;
        pos[j] += vel[j]; pos[j + 1] += vel[j + 1]; pos[j + 2] += vel[j + 2];
        if (pos[j + 1] > 3) { pos[j + 1] = -3; pos[j] = (Math.random() - 0.5) * 6; pos[j + 2] = (Math.random() - 0.5) * 6; caught[i] = 0; }
        tmpV.set(pos[j], pos[j + 1] + 0.5, pos[j + 2]);
        if (caught[i] <= 0 && tmpV.distanceToSquared(gWorld) < 0.49 * guardian.scale.x * guardian.scale.x * 2) caught[i] = 1;
        if (caught[i] > 0) caught[i] -= dt;
        const c = Math.max(0, caught[i]);
        col[j] = ICE.r + (AMB.r - ICE.r) * c; col[j + 1] = ICE.g + (AMB.g - ICE.g) * c; col[j + 2] = ICE.b + (AMB.b - ICE.b) * c;
      }
      moteGeo.attributes.position.needsUpdate = true; moteGeo.attributes.color.needsUpdate = true;
    }

    // background: drift, pool follows the guardian on screen
    bgU.uT.value = t; bgU.uV.value = vel2;
    const fx = 0.5 + cur[0], fy = 0.5 - cur[1] - 0.02, fk = still ? 1 : Math.min(1, dt * 1.2);
    bgU.uF.value.x += (fx - bgU.uF.value.x) * fk; bgU.uF.value.y += (fy - bgU.uF.value.y) * fk;

    renderer.clear();
    renderer.render(bgScene, bgCam);
    renderer.clearDepth();
    renderer.render(scene, camera);

    if (running()) raf = requestAnimationFrame(frame);
  }
  function running() { return visible && !document.hidden && !(reduce || isPaused()); }
  function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  measure();
  stage.classList.add("is-gl");
  kick();
  addEventListener("resize", () => { measure(); kick(); });
  addEventListener("load", () => { measure(); kick(); });
  addEventListener("scroll", kick, { passive: true });
  document.addEventListener("visibilitychange", kick);
  new MutationObserver(kick).observe(root, { attributes: true, attributeFilter: ["class"] });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; kick(); }).observe(canvas.parentElement);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); kick(); });
  window.__tamizioScene = { measure };
}
