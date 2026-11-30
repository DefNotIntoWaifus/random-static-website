/* Tamizio: the privacy guardian. A glowing 3D shield with a person in relief, lit by moving blue/cyan light,
   orbited by the camera as you scroll. It changes screen side per section (camera.setViewOffset), and stays
   with the pilot page because its canvas is sticky inside .stage, which ends before the footer. */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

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
  scene.fog = new THREE.FogExp2(0x05060a, 0.11);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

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
        float t=uT*0.012;
        vec2 q=vec2(fbm(p+vec2(0.,t)), fbm(p+vec2(5.2,1.3)-t));
        vec2 r=vec2(fbm(p+3.0*q+vec2(1.7,9.2)+t*1.3), fbm(p+3.0*q+vec2(8.3,2.8)-t));
        float n=fbm(p+3.5*r);
        vec3 deep=vec3(0.02,0.024,0.04), sapph=vec3(0.118,0.227,0.541), ice=vec3(0.22,0.74,0.97), cyan=vec3(0.13,0.83,0.93);
        vec3 col=mix(deep, sapph, smoothstep(-0.2,0.9,n)*0.55);
        col=mix(col, ice, smoothstep(0.35,1.1,length(q))*0.18);
        col=mix(col, cyan, smoothstep(0.55,1.2,r.x+n)*0.16);
        vec2 f=vec2(uF.x*asp,uF.y); float d=distance(vec2(uv.x*asp,uv.y), f);
        col+=cyan*0.16*exp(-d*d*5.0) + sapph*0.32*exp(-d*d*1.6);
        float vig=smoothstep(1.25,0.25,distance(uv,vec2(0.5)));
        col*=0.55+0.45*vig;
        col+=(hash(uv*uRes)-0.5)*0.035;
        gl_FragColor=vec4(col,1.0);
      }`
  });
  bgScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat));

  /* ----------------------------------------------------------------- lights */
  const key = new THREE.DirectionalLight(0x38bdf8, 2.4); key.position.set(3, 4, 2); scene.add(key);
  const rim = new THREE.DirectionalLight(0x22d3ee, 3.0); rim.position.set(-3, 2, -2); scene.add(rim);
  const p1 = new THREE.PointLight(0x1e3a8a, 1, 9, 1.6); scene.add(p1);
  const p2 = new THREE.PointLight(0x22d3ee, 1, 9, 1.6); scene.add(p2);
  scene.add(new THREE.AmbientLight(0x0e1e38, 0.6));

  /* ---------------------------------------------------------- the guardian */
  const guardian = new THREE.Group();
  guardian.position.set(0, 0.5, 0);
  scene.add(guardian);
  const spin = new THREE.Group(); guardian.add(spin);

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
  const DEPTH = 0.18;
  const shieldGeo = new THREE.ExtrudeGeometry(S, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 8, curveSegments: 48 });
  shieldGeo.translate(0, 0, -DEPTH / 2);
  const cA = new THREE.Color(0x0e1e38), cB = new THREE.Color(0x7cc4f0);
  const shieldMat = new THREE.MeshPhysicalMaterial({
    color: cA.clone(), metalness: 0.92, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1,
    iridescence: 0.9, iridescenceIOR: 1.7, envMapIntensity: 1.7, emissive: new THREE.Color(0x22d3ee), emissiveIntensity: 0.08
  });
  spin.add(new THREE.Mesh(shieldGeo, shieldMat));

  // inner rim: a thin glowing inset line on both faces
  const inner = new THREE.Shape(S.getPoints(96).map(v => v.clone().multiplyScalar(0.86)));
  const innerLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(inner.getPoints(96).map(v => new THREE.Vector3(v.x, v.y - 0.02, 0))), new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55 }));
  const lineF = innerLine.clone(); lineF.position.z = DEPTH / 2 + 0.065; spin.add(lineF);
  const lineB = innerLine.clone(); lineB.position.z = -(DEPTH / 2 + 0.065); spin.add(lineB);

  // the person: head + shoulders, extruded relief, on both faces
  const personMat = new THREE.MeshPhysicalMaterial({ color: 0xd6f3ff, metalness: 0.35, roughness: 0.2, clearcoat: 1, emissive: new THREE.Color(0x22d3ee), emissiveIntensity: 0.35, envMapIntensity: 1 });
  const head = new THREE.Shape(); head.absarc(0, 0.27, 0.19, 0, Math.PI * 2, false);
  const bust = new THREE.Shape();
  bust.moveTo(-0.42, -0.42);
  bust.bezierCurveTo(-0.4, -0.08, -0.2, 0.03, 0, 0.03);
  bust.bezierCurveTo(0.2, 0.03, 0.4, -0.08, 0.42, -0.42);
  bust.quadraticCurveTo(0.42, -0.5, 0.34, -0.5);
  bust.lineTo(-0.34, -0.5);
  bust.quadraticCurveTo(-0.42, -0.5, -0.42, -0.42);
  const relief = { depth: 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 5, curveSegments: 40 };
  const headGeo = new THREE.ExtrudeGeometry(head, relief), bustGeo = new THREE.ExtrudeGeometry(bust, relief);
  for (const side of [1, -1]) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(headGeo, personMat), new THREE.Mesh(bustGeo, personMat));
    g.position.z = side * (DEPTH / 2 + 0.05);
    if (side < 0) g.rotation.y = Math.PI;
    g.position.y = 0.06;
    spin.add(g);
  }

  // privacy ring with beads
  const ringGroup = new THREE.Group(); ringGroup.rotation.x = THREE.MathUtils.degToRad(70); ringGroup.rotation.y = 0.25;
  guardian.add(ringGroup);
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x22d3ee, emissiveIntensity: 1.4, metalness: 0.6, roughness: 0.3 });
  ringGroup.add(new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.011, 12, 200), ringMat));
  const beadMat = new THREE.MeshBasicMaterial({ color: 0xbaf3ff });
  const beads = [];
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 16), beadMat); beads.push(b); ringGroup.add(b); }

  // halo
  const haloTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d");
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(125,211,252,0.9)"); g.addColorStop(0.25, "rgba(34,211,238,0.35)"); g.addColorStop(0.6, "rgba(30,58,138,0.12)"); g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.45, fog: false }));
  halo.scale.set(3.4, 3.4, 1); halo.renderOrder = -1; guardian.add(halo);

  // scan ring on click
  const scanMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const scan = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.0, 128), scanMat); guardian.add(scan);
  let scanT = -1;

  /* ------------------------------------------------------------- data motes */
  const N = 1200;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), caught = new Float32Array(N);
  const ICE = new THREE.Color(0x38bdf8), AMB = new THREE.Color(0xf59e0b);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 6; pos[i * 3 + 1] = (Math.random() - 0.5) * 6; pos[i * 3 + 2] = (Math.random() - 0.5) * 6;
    vel[i * 3] = (Math.random() - 0.5) * 0.004; vel[i * 3 + 1] = 0.004 + Math.random() * 0.008; vel[i * 3 + 2] = (Math.random() - 0.5) * 0.004;
    col[i * 3] = ICE.r; col[i * 3 + 1] = ICE.g; col[i * 3 + 2] = ICE.b;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  moteGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const dot = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, "#fff"); g.addColorStop(0.4, "rgba(255,255,255,.7)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const moteMat = new THREE.PointsMaterial({ size: 0.035, map: dot, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.position.y = 0.5;
  scene.add(motes);

  /* ------------------------------------------------------ layout and scroll */
  let W = 1, H = 1, mobile = false;
  const anchors = { what: null, pack: null, pilot: null };
  function measure() {
    W = window.innerWidth; H = window.innerHeight;
    mobile = W < 641;
    renderer.setSize(W, H, false);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    bgU.uRes.value.set(W, H);
    const top = el => el ? el.getBoundingClientRect().top + window.scrollY : 0;
    anchors.what = top(document.getElementById("what"));
    anchors.pilot = top(document.getElementById("pilot"));
    const sp = document.querySelector(".pilot__space");
    anchors.space = sp ? top(sp) + sp.offsetHeight * 0.55 : null;
    anchors.stageEnd = stage.offsetTop + stage.offsetHeight;
  }
  const smooth = x => x * x * (3 - 2 * x);
  const clamp01 = x => Math.max(0, Math.min(1, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  // target placement: x/y as fractions of the viewport (+ right/down), and scale
  function target(y) {
    const D = mobile
      ? { hero: [0, -0.24, 0.62], side: [0.3, -0.37, 0.36], pilot: [0, -0.24, 0.6] }
      : W < 1025
        ? { hero: [0.2, -0.12, 0.8], side: [0, -0.3, 0.62], pilot: [0, -0.2, 0.9] }
        : { hero: [0.28, 0.02, 0.82], side: [-0.24, 0, 0.9], pilot: [0, -0.2, 0.92] };
    const a = smooth(clamp01(y / Math.max(1, Math.min(H, anchors.what))));               // first scroll: right -> left
    const b = smooth(clamp01((y - (anchors.pilot - H)) / (H * 0.9)));                     // pilot page enters: left -> centre
    // on the pilot page the guardian rides with its reserved space, so it scrolls away with the page
    const pil = D.pilot.slice();
    if (anchors.space != null) pil[1] = (anchors.space - y) / H - 0.5;
    const out = [0, 0, 0];
    for (let k = 0; k < 3; k++) out[k] = lerp(lerp(D.hero[k], D.side[k], a), pil[k], b);
    return out;
  }

  /* ---------------------------------------------------------------- input */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let drag = null, spinV = 0, spinA = 0;
  addEventListener("pointermove", e => {
    pointer.tx = (e.clientX / W) * 2 - 1; pointer.ty = (e.clientY / H) * 2 - 1;
    if (drag) { const dx = e.clientX - drag.x; drag.x = e.clientX; spinV = dx * 0.006; spinA += spinV; drag.moved += Math.abs(dx); }
  }, { passive: true });
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
  const hitSphere = new THREE.Sphere(new THREE.Vector3(), 1.1);
  function hitsGuardian(e) {
    if (e.target.closest("a, button, input, textarea, select, label, summary, details, .card, .panel, .demo, .price, .terms, .acc, .walk, .figs, .footer, .nav")) return false;
    ndc.set((e.clientX / W) * 2 - 1, -(e.clientY / H) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    hitSphere.center.copy(guardian.getWorldPosition(new THREE.Vector3())); hitSphere.radius = 1.1 * guardian.scale.x;
    return ray.ray.intersectsSphere(hitSphere);
  }
  addEventListener("pointerdown", e => { if (stage.getBoundingClientRect().bottom < 0) return; if (hitsGuardian(e)) { drag = { x: e.clientX, moved: 0 }; document.body.style.cursor = "grabbing"; } });
  addEventListener("pointerup", () => { if (drag) { if (drag.moved < 6) scanT = 0; drag = null; document.body.style.cursor = ""; } });
  addEventListener("pointercancel", () => { drag = null; document.body.style.cursor = ""; });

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
    const ang = prog * Math.PI * 2;
    camera.position.set(Math.sin(ang) * 4.5, 1.2 + Math.sin(prog * Math.PI) * 0.8, Math.cos(ang) * 4.5);
    camera.lookAt(0, 0.5, 0);

    // guardian idle + pointer tilt + drag spin
    pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 4); pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 4);
    if (!drag) { spinV *= Math.pow(0.04, dt); spinA += spinV; }
    spin.rotation.y = ang + spinA + (still ? 0 : Math.sin(t * 0.5) * 0.12) + pointer.x * 0.21;
    spin.rotation.x = pointer.y * 0.21 + (still ? 0 : Math.sin(t * 0.7) * 0.04);
    guardian.position.y = 0.5 + (still ? 0 : Math.sin(t * 0.9) * 0.05);
    ringGroup.rotation.z = t * 0.25;
    beads.forEach((b, i) => { const a = t * 0.6 + i * (Math.PI * 2 / 3); b.position.set(Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0); });

    // liquid metal colour drift + breathing glow
    const m = (Math.sin(t * Math.PI * 2 / 10) + 1) / 2;
    shieldMat.color.copy(cA).lerp(cB, 0.15 + m * 0.6);
    personMat.emissiveIntensity = 0.5 + Math.sin(t * 1.1) * 0.1;
    halo.material.opacity = 0.45 + Math.sin(t * 1.05) * 0.1;

    // moving light: key orbits every 14 s, rim opposite, points on Lissajous paths
    const k = t * Math.PI * 2 / 14;
    key.position.set(Math.cos(k) * 4, 3 + Math.sin(k * 2) * 1.2, Math.sin(k) * 4);
    rim.position.set(-key.position.x, 2, -key.position.z);
    p1.position.set(Math.sin(t * 0.37) * 2.6, 0.5 + Math.sin(t * 0.53) * 1.6, Math.cos(t * 0.29) * 2.6);
    p2.position.set(Math.cos(t * 0.41) * 2.4, 0.5 + Math.cos(t * 0.31) * 1.4, Math.sin(t * 0.47) * 2.4);
    p1.intensity = 1 + Math.sin(t * Math.PI * 2 / 6) * 0.4 + vel2 * 0.8;
    p2.intensity = 1 + Math.cos(t * Math.PI * 2 / 6) * 0.4 + vel2 * 0.8;

    // scan ring
    if (scanT >= 0) {
      scanT += dt * 0.9;
      scan.quaternion.copy(camera.quaternion); scan.scale.setScalar(0.5 + scanT * 2.4); scanMat.opacity = Math.max(0, 0.85 * (1 - scanT));
      if (scanT >= 1) { scanT = -1; scanMat.opacity = 0; }
    }

    // motes: rise, wrap; near the guardian they turn amber ("caught") for a second
    guardian.getWorldPosition(gWorld);
    if (!still) {
      for (let i = 0; i < N; i++) {
        const j = i * 3;
        pos[j] += vel[j] * (1 + vel2 * 2); pos[j + 1] += vel[j + 1] * (1 + vel2 * 2); pos[j + 2] += vel[j + 2];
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
  function running() { return visible && !document.hidden && (!(reduce || isPaused()) || drag || scanT >= 0); }
  function kick() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  measure();
  stage.classList.add("is-gl");
  kick();
  addEventListener("resize", () => { measure(); kick(); });
  addEventListener("load", () => { measure(); kick(); });
  addEventListener("scroll", kick, { passive: true });
  document.addEventListener("visibilitychange", kick);
  new MutationObserver(kick).observe(root, { attributes: true, attributeFilter: ["class"] });
  addEventListener("pointerdown", kick); addEventListener("pointerup", kick);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; kick(); }).observe(canvas.parentElement);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); kick(); });
  window.__tamizioScene = { measure };
}
