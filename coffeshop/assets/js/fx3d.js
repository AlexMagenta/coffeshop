/* assets/js/fx3d.js */
/* global THREE */
(() => {
  const canvas = document.getElementById('fx');
  if (!canvas || !window.THREE) return;

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const isTouch = matchMedia?.('(pointer: coarse)')?.matches;

  // На очень слабых устройствах можно выключить (порог можно настроить)
  const dprCap = isTouch ? 1.25 : 1.75;

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---------- renderer ----------
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: !isTouch,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // ---------- scene / camera ----------
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 60);
  camera.position.set(0, 0, 10);

  // Group for "camera rig" (чтобы красиво слегка "качало")
  const rig = new THREE.Group();
  rig.add(camera);
  scene.add(rig);

  // ---------- lights ----------
  const key = new THREE.DirectionalLight(0xffffff, 1.15);
  key.position.set(4, 3, 6);
  scene.add(key);

  const fill = new THREE.DirectionalLight(0xfff2df, 0.55);
  fill.position.set(-6, -2, 2);
  scene.add(fill);

  const rim = new THREE.PointLight(0xd2a16e, 1.1, 35, 2);
  rim.position.set(-2.5, 1.8, 7);
  scene.add(rim);

  // ---------- background sphere (soft gradient) ----------
  function makeGradientTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const g = c.getContext('2d');

    const grd = g.createRadialGradient(92, 92, 10, 128, 128, 160);
    grd.addColorStop(0, 'rgba(240,210,173,0.18)');
    grd.addColorStop(0.55, 'rgba(210,161,110,0.10)');
    grd.addColorStop(1, 'rgba(0,0,0,0.00)');

    g.fillStyle = grd;
    g.fillRect(0, 0, c.width, c.height);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  const bgGeo = new THREE.SphereGeometry(22, 64, 64);
  const bgMat = new THREE.MeshBasicMaterial({
    map: makeGradientTexture(),
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const bgSphere = new THREE.Mesh(bgGeo, bgMat);
  bgSphere.position.set(0, 0, 0);
  scene.add(bgSphere);

  // ---------- bean (main hero object) ----------
  // "Зерно" делаем без шейдеров: две сферы + капсула-грув (темный "разрез") + глянец.
  const bean = new THREE.Group();

  const beanMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0x8a5a2b),
    roughness: 0.35,
    metalness: 0.05,
    clearcoat: 0.85,
    clearcoatRoughness: 0.25,
    reflectivity: 0.7,
  });

  const a = new THREE.Mesh(new THREE.SphereGeometry(1.55, 64, 64), beanMat);
  const b = new THREE.Mesh(new THREE.SphereGeometry(1.45, 64, 64), beanMat);
  a.scale.set(1.2, 0.95, 1.0);
  b.scale.set(1.1, 0.90, 0.95);
  a.position.set(-0.55, 0.05, 0);
  b.position.set(0.65, -0.03, 0);

  // Groove (разрез)
  const grooveMat = new THREE.MeshStandardMaterial({
    color: 0x1b0f08,
    roughness: 0.9,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
  });

  const groove = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 2.2, 8, 16), grooveMat);
  groove.rotation.z = Math.PI * 0.12;
  groove.position.set(0.10, 0.0, 0.70);
  groove.scale.set(1.0, 1.0, 1.0);

  // Specular “sheen” plane (подсветка)
  const sheenMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
  });
  const sheen = new THREE.Mesh(new THREE.CircleGeometry(1.6, 48), sheenMat);
  sheen.position.set(0.2, 0.35, 1.55);

  bean.add(a, b, groove, sheen);
  bean.rotation.set(0.22, -0.45, 0.12);
  bean.position.set(0.0, 0.15, 0.0);
  scene.add(bean);

  // ---------- particles (steam/dust) ----------
  const particleCount = isTouch ? 520 : 900;
  const pos = new Float32Array(particleCount * 3);
  const spd = new Float32Array(particleCount);
  const rad = 6.8;

  for (let i = 0; i < particleCount; i++) {
    const i3 = i * 3;

    // сферическое распределение вокруг объекта
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);

    const r = rad * (0.35 + Math.random() * 0.75);
    pos[i3 + 0] = r * Math.sin(phi) * Math.cos(theta);
    pos[i3 + 1] = r * Math.cos(phi) * 0.75; // чуть приплюснем по Y
    pos[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    spd[i] = 0.2 + Math.random() * 0.8;
  }

  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));

  const pMat = new THREE.PointsMaterial({
    color: 0xf0d2ad,
    size: isTouch ? 0.035 : 0.028,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const particles = new THREE.Points(pGeo, pMat);
  scene.add(particles);

  // ---------- chapters (one per section) ----------
  // 0 hero, 1 about, 2 menu, 3 specials, 4 contact
  const chapters = [
    { hue: 35,  key: 1.15, rim: 1.15, camZ: 10.0, beanY: 0.10, part: 0.58 },
    { hue: 28,  key: 1.05, rim: 1.00, camZ: 10.6, beanY: 0.12, part: 0.52 },
    { hue: 42,  key: 1.20, rim: 1.25, camZ: 9.6,  beanY: 0.08, part: 0.60 },
    { hue: 22,  key: 1.00, rim: 1.05, camZ: 10.8, beanY: 0.16, part: 0.48 },
    { hue: 34,  key: 1.10, rim: 1.10, camZ: 10.2, beanY: 0.10, part: 0.54 },
  ];

  const state = {
    chap: 0,
    tx: 0, ty: 0,   // pointer (camera drift)
    x: 0, y: 0,     // smoothed
    t: 0,
    target: { ...chapters[0] },
    cur: { ...chapters[0] },
  };

  function setChapter(i) {
    const idx = clamp(i | 0, 0, chapters.length - 1);
    state.chap = idx;
    state.target = { ...chapters[idx] };

    // цвет "кофе-материала" через hue (более теплый/холодный по секциям)
    const h = state.target.hue / 360;
    const col = new THREE.Color().setHSL(h, 0.55, 0.38);
    beanMat.color.copy(col);
  }

  // expose for main.js
  window.FX3D = { setChapter };

  // ---------- pointer -> rig sway ----------
  function onPointer(x, y) {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    state.tx = (x / w) * 2 - 1;
    state.ty = (y / h) * 2 - 1;
  }

  window.addEventListener('mousemove', (e) => onPointer(e.clientX, e.clientY), { passive: true });
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch') return;
    onPointer(e.clientX, e.clientY);
  }, { passive: true });

  window.addEventListener('mouseleave', () => { state.tx = 0; state.ty = 0; });

  // ---------- resize ----------
  function resize() {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    const dpr = Math.min(window.devicePixelRatio || 1, dprCap);

    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);

    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize, { passive: true });
  resize();

  // ---------- animation loop ----------
  function animate() {
    if (reduceMotion) return;

    state.t += 0.01;

    // smooth pointer
    state.x = lerp(state.x, state.tx, 0.08);
    state.y = lerp(state.y, state.ty, 0.08);

    // lerp chapter params
    state.cur.key  = lerp(state.cur.key,  state.target.key,  0.06);
    state.cur.rim  = lerp(state.cur.rim,  state.target.rim,  0.06);
    state.cur.camZ = lerp(state.cur.camZ, state.target.camZ, 0.06);
    state.cur.beanY= lerp(state.cur.beanY,state.target.beanY,0.06);
    state.cur.part = lerp(state.cur.part, state.target.part, 0.06);

    key.intensity = state.cur.key;
    rim.intensity = state.cur.rim;

    // camera breathing + pointer sway
    camera.position.z = state.cur.camZ;
    rig.rotation.y = state.x * 0.18;
    rig.rotation.x = -state.y * 0.14;

    // bean motion (slow orbit feel)
    bean.position.y = state.cur.beanY + Math.sin(state.t * 0.8) * 0.04;
    bean.rotation.y += 0.0045;
    bean.rotation.x = 0.22 + Math.sin(state.t * 0.55) * 0.03;

    // background sphere subtle spin
    bgSphere.rotation.y -= 0.0011;
    bgSphere.rotation.x += 0.0006;

    // particles orbit + shimmer
    particles.rotation.y += 0.0016;
    particles.rotation.x -= 0.0007;
    pMat.opacity = state.cur.part;

    // slight particle "steam drift"
    const arr = pGeo.attributes.position.array;
    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;
      const s = spd[i] * 0.0022;

      arr[i3 + 1] += Math.sin(state.t * 1.2 + i) * s * 0.12; // gentle up/down
      arr[i3 + 0] += Math.cos(state.t * 0.7 + i * 0.13) * s * 0.04;
      arr[i3 + 2] += Math.sin(state.t * 0.9 + i * 0.19) * s * 0.04;
    }
    pGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  // init
  setChapter(0);
  if (!reduceMotion) requestAnimationFrame(animate);
})();
