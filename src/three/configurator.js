// 3D product configurator:
//  - 360° rotation (drag/orbit, auto-spin, rotation slider, arrow keys)
//  - colour + material finish switching
//  - dynamic lighting presets, light angle, cursor-driven "torch"
//  - exploded view with part labels and part highlighting
//  - product-specific customisation (purification stages, heater capacity, pressure tank,
//    display colour, helmet visor / ear muffs / company name)

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createRenderer, Loop, autoResize, damp } from './core.js';
import { loadProduct, setExplode, makeBadgeTexture, makeLabelTexture } from './loadProduct.js';

const PRODUCTS = {
  purifier: {
    name: 'RO Water Purifier',
    desc: 'Wall-mount RO + UV + UF purifier with TDS control and smart display.',
    colors: [
      ['Pearl White', '#f4f5f7'],
      ['Midnight Black', '#1c1f26'],
      ['Ocean Blue', '#086ad8'],
      ['Silver', '#c3c8d0'],
    ],
  },
  heater: {
    name: 'Storage Water Heater',
    desc: '5-star electric water heater with inner tank, heating element and magnesium anode.',
    colors: [
      ['Classic White', '#f4f5f7'],
      ['Ivory', '#efe6d2'],
      ['Graphite', '#5b6372'],
      ['VISA Blue', '#086ad8'],
    ],
  },
  pump: {
    name: 'Pressure Booster Pump',
    desc: 'Smart booster pump with pressure tank, dry-run protection and a quiet motor.',
    colors: [
      ['Pump Blue', '#0b5cad'],
      ['Signal Red', '#c8102e'],
      ['Forest Green', '#1f7a4d'],
      ['Graphite', '#2b313c'],
    ],
  },
  helmet: {
    name: 'Safety Helmet',
    desc: 'HDPE shell with 6-point suspension, visor and ear muffs.',
    colors: [
      ['Safety Yellow', '#f6b500'],
      ['White', '#f4f5f7'],
      ['Hi-Vis Orange', '#ff6a13'],
      ['Signal Red', '#d93025'],
      ['VISA Blue', '#086ad8'],
      ['Site Green', '#1f9d55'],
    ],
  },
};

const FINISHES = {
  matte: { roughness: 0.85, metalness: 0, clearcoat: 0, iridescence: 0, sheen: 0 },
  gloss: { roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 0, sheen: 0 },
  metallic: { roughness: 0.3, metalness: 0.85, clearcoat: 0.5, clearcoatRoughness: 0.2, iridescence: 0, sheen: 0 },
  pearl: { roughness: 0.32, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 0.8, iridescenceIOR: 1.6, sheen: 1 },
};

const LIGHTS = {
  studio: { env: 1.0, key: ['#ffffff', 2.6], rim: ['#7fb7ff', 18], fill: ['#ffffff', 0.6], torch: 0, bg: 'radial-gradient(70% 70% at 50% 45%, #ffffff, #dfe6f7 70%, #cfd9f0)', exposure: 1.05 },
  sunset: { env: 0.45, key: ['#ffb066', 3.2], rim: ['#ff5e3a', 30], fill: ['#5a6cff', 0.35], torch: 0, bg: 'radial-gradient(70% 70% at 50% 40%, #ffe2c2, #f2a46e 55%, #6e3b5c)', exposure: 1.0 },
  night: { env: 0.18, key: ['#9cc4ff', 0.9], rim: ['#f6b500', 45], fill: ['#3a5bd9', 0.25], torch: 0, bg: 'radial-gradient(70% 70% at 50% 45%, #1b2f63, #0a1636 65%, #040a1c)', exposure: 1.15 },
  torch: { env: 0.08, key: ['#ffffff', 0.15], rim: ['#086ad8', 10], fill: ['#ffffff', 0.05], torch: 160, bg: 'radial-gradient(70% 70% at 50% 45%, #18223a, #070b16 70%)', exposure: 1.2 },
};

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const press = (group, attr, value) => $$(`[${attr}]`).forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute(attr) === String(value))));

export async function mount(el, { reducedMotion, lowPower }) {
  const canvas = document.createElement('canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '3D product. Use left and right arrow keys to rotate.');
  el.prepend(canvas);

  const renderer = createRenderer(canvas, { alpha: true });
  renderer.shadowMap.enabled = !lowPower;
  renderer.shadowMap.type = THREE.PCFShadowMap; // soft edges come from shadow.radius

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(3.6, 2.0, 5.6);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reducedMotion;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 3.4;
  controls.maxDistance = 10;
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.target.set(0, 0.1, 0);
  controls.autoRotate = !reducedMotion;
  controls.autoRotateSpeed = 4; // ≈ one full 360° turn every 15 s
  controls.update();
  const home = { pos: camera.position.clone(), target: controls.target.clone() };

  // ---- lights
  const hemi = new THREE.HemisphereLight('#ffffff', '#b9c4dd', 0.6);
  const key = new THREE.DirectionalLight('#ffffff', 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 20;
  key.shadow.camera.left = key.shadow.camera.bottom = -3;
  key.shadow.camera.right = key.shadow.camera.top = 3;
  key.shadow.radius = 6;
  key.shadow.bias = -0.0005;
  const rim = new THREE.PointLight('#7fb7ff', 18, 20);
  rim.position.set(-3.5, 2.5, -3);
  const torch = new THREE.SpotLight('#fff4d6', 0, 18, 0.32, 0.6, 1.2);
  torch.position.set(0, 1.5, 6);
  scene.add(hemi, key, rim, torch, torch.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.22 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.25;
  ground.receiveShadow = true;
  scene.add(ground);

  const pivot = new THREE.Group();
  scene.add(pivot);

  // ---- state
  const params = new URLSearchParams(location.search);
  const state = {
    product: PRODUCTS[params.get('product')] ? params.get('product') : 'purifier',
    color: null,
    colorName: '',
    finish: 'gloss',
    light: 'studio',
    lightAngle: 45,
    spin: 0,
    explode: 0,
    explodeTarget: 0,
    visor: true,
    muffs: true,
    text: 'VISA',
    capacity: 25,
    screen: '#29a8e0',
    uv: true,
    uf: true,
    tank: true,
  };
  let product = null;
  let swapping = false;
  let appear = 1;

  // Lighting values are damped toward the preset for smooth transitions.
  const live = {
    env: 1,
    keyC: new THREE.Color('#ffffff'),
    keyI: 2.6,
    rimC: new THREE.Color('#7fb7ff'),
    rimI: 18,
    fillI: 0.6,
    torchI: 0,
    exposure: 1.05,
  };
  const tmpC = new THREE.Color();

  // ---- DOM
  const hotspotLayer = el.querySelector('.hotspots');
  const hint = $('#stage-hint');
  const partsList = $('#parts');
  const swatchesEl = $('#swatches');

  function buildSwatches() {
    const def = PRODUCTS[state.product];
    swatchesEl.innerHTML = '';
    def.colors.forEach(([name, hex], i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch';
      b.style.setProperty('--c', hex);
      b.setAttribute('aria-label', name);
      b.title = name;
      b.dataset.color = hex;
      b.setAttribute('aria-pressed', String(i === 0));
      b.addEventListener('click', () => setColor(hex, name));
      swatchesEl.appendChild(b);
    });
    const custom = document.createElement('label');
    custom.className = 'swatch swatch-custom';
    custom.title = 'Custom colour';
    custom.innerHTML = '<input type="color" aria-label="Custom colour" value="#086ad8" />';
    custom.querySelector('input').addEventListener('input', (e) => setColor(e.target.value, `Custom ${e.target.value.toUpperCase()}`));
    swatchesEl.appendChild(custom);
    setColor(def.colors[0][1], def.colors[0][0]);
  }

  function buildParts() {
    partsList.innerHTML = '';
    hotspotLayer.innerHTML = '';
    for (const name of product.parts.keys()) {
      if (name === 'Logo Badge') continue;
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = name;
      b.addEventListener('pointerenter', () => highlight(name));
      b.addEventListener('focus', () => highlight(name));
      b.addEventListener('pointerleave', () => highlight(null));
      b.addEventListener('blur', () => highlight(null));
      b.addEventListener('click', () => {
        if (state.explodeTarget < 0.5) setExplodeTarget(1);
        highlight(name);
      });
      li.appendChild(b);
      partsList.appendChild(li);
      const tag = document.createElement('span');
      tag.className = 'hotspot';
      tag.textContent = name;
      tag.dataset.part = name;
      hotspotLayer.appendChild(tag);
    }
  }

  // ---- highlighting (temporarily swaps in an emissive clone)
  let highlighted = null;
  function highlight(name) {
    if (highlighted === name || !product) return;
    if (highlighted) product.parts.get(highlighted)?.forEach((m) => (m.material = m.userData.origMat));
    highlighted = name;
    if (name) {
      product.parts.get(name)?.forEach((m) => {
        m.userData.origMat = m.material;
        const h = m.material.clone();
        h.emissive = new THREE.Color('#086ad8');
        h.emissiveIntensity = 0.55;
        m.material = h;
      });
      hint.textContent = name;
    } else hint.textContent = 'Drag to rotate · Scroll or pinch to zoom · Click a part';
    loop.wake(100);
  }

  // ---- setters
  function setColor(hex, name) {
    state.color = hex;
    state.colorName = name;
    $('#color-name').textContent = name;
    swatchesEl.querySelectorAll('.swatch[data-color]').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.color === hex)));
    if (product) product.materials.shell.color.set(hex);
    updateBadge();
    summary();
    loop.wake(100);
  }

  function setFinish(f) {
    state.finish = f;
    press(null, 'data-finish', f);
    if (product) Object.assign(product.materials.shell, FINISHES[f]);
    if (product) product.materials.shell.needsUpdate = true;
    summary();
    loop.wake(100);
  }

  function setLight(l) {
    state.light = l;
    press(null, 'data-light', l);
    el.style.background = LIGHTS[l].bg;
    if (l === 'torch') hint.textContent = 'Move your cursor to aim the torch';
    loop.wake(reducedMotion ? 50 : 1500);
  }

  function setExplodeTarget(t) {
    state.explodeTarget = t;
    $('#btn-explode').setAttribute('aria-pressed', String(t > 0.5));
    $('#explode').value = Math.round(t * 100);
    $('#explode-out').textContent = `${Math.round(t * 100)}%`;
    loop.wake(reducedMotion ? 50 : 1200);
  }

  function updateBadge() {
    if (!product || state.product !== 'helmet') return;
    const old = product.materials.decal.map;
    // Dark text on light shells, white text on dark shells.
    const c = new THREE.Color(state.color);
    const lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    product.materials.decal.map = makeBadgeTexture(state.text, lum > 0.35 ? '#002fa6' : '#ffffff');
    product.materials.decal.needsUpdate = true;
    old?.dispose();
  }

  function applyOptions() {
    if (!product) return;
    const vis = (part, on) => product.parts.get(part)?.forEach((m) => (m.visible = on));
    if (state.product === 'helmet') {
      vis('Face Visor', state.visor);
      vis('Ear Muffs', state.muffs);
    }
    if (state.product === 'purifier') {
      vis('UV Lamp', state.uv);
      vis('UF Cartridge', state.uf);
    }
    if (state.product === 'pump') vis('Pressure Tank', state.tank);
    if (state.product === 'heater') {
      const s = { 10: 0.78, 15: 0.88, 25: 1 }[state.capacity];
      const old = product.materials.label.map;
      product.materials.label.map = makeLabelTexture(`${state.capacity} L`);
      product.materials.label.needsUpdate = true;
      old?.dispose();
      product.object.scale.y = product.baseScale * s;
      product.object.scale.x = product.object.scale.z = product.baseScale * (0.9 + s * 0.1);
      setExplode(product, 0);
      ground.position.y = new THREE.Box3().setFromObject(product.object).min.y - 0.02;
      setExplode(product, state.explode);
    }
    if (state.product === 'purifier' || state.product === 'pump') product.materials.screen.emissive.set(state.screen);
    summary();
    loop.wake(100);
  }

  function summary() {
    const def = PRODUCTS[state.product];
    const rows = [
      ['Product', def.name],
      ['Colour', state.colorName],
      ['Finish', state.finish[0].toUpperCase() + state.finish.slice(1)],
    ];
    if (state.product === 'helmet') {
      rows.push(['Visor', state.visor ? 'Yes' : 'No'], ['Ear muffs', state.muffs ? 'Yes' : 'No'], ['Shell text', state.text || 'None']);
    }
    const display = () => $(`[data-screen="${state.screen}"]`)?.textContent || '';
    if (state.product === 'purifier') {
      rows.push(['Purification', ['RO', state.uv && 'UV', state.uf && 'UF'].filter(Boolean).join(' + ')], ['Display', display()]);
    }
    if (state.product === 'heater') rows.push(['Capacity', `${state.capacity} litres`]);
    if (state.product === 'pump') rows.push(['Pressure tank', state.tank ? 'Yes' : 'No'], ['Display', display()]);
    $('#summary').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${String(v).replace(/</g, '&lt;')}</dd>`).join('');
    const spec = rows.map(([k, v]) => `${k}: ${v}`).join(', ');
    $('#quote-link').href = `contact.html?product=${state.product}&config=${encodeURIComponent(spec)}#enquiry`;
  }

  // ---- product loading / switching
  async function showProduct(name) {
    if (swapping) return;
    swapping = true;
    state.product = name;
    press(null, 'data-product', name);
    $$('[data-for]').forEach((b) => b.classList.toggle('is-hidden', b.dataset.for !== name));
    $('#product-name').textContent = PRODUCTS[name].name;
    $('#product-desc').textContent = PRODUCTS[name].desc;
    const url = new URL(location.href);
    url.searchParams.set('product', name);
    history.replaceState(null, '', url);

    // shrink out old
    if (product && !reducedMotion) {
      appear = 1;
      await new Promise((res) => {
        const t0 = performance.now();
        const step = () => {
          appear = 1 - Math.min(1, (performance.now() - t0) / 250);
          loop.wake(50);
          appear > 0 ? requestAnimationFrame(step) : res();
        };
        step();
      });
    }
    if (product) pivot.remove(product.object);
    highlighted = null;

    el.classList.remove('is-ready');
    product = await loadProduct(name, renderer);
    product.baseScale = product.object.scale.x;
    pivot.add(product.object);
    el.classList.add('is-ready');

    // ground under the model
    const box = new THREE.Box3().setFromObject(product.object);
    ground.position.y = box.min.y - 0.02;

    buildParts();
    buildSwatches();
    setFinish(state.finish);
    setExplode(product, state.explode);
    applyOptions();
    appear = reducedMotion ? 1 : 0;
    swapping = false;
    loop.wake(reducedMotion ? 50 : 1200);
  }

  // ---- UI wiring
  $$('[data-product]').forEach((b) => b.addEventListener('click', () => showProduct(b.dataset.product)));
  $$('[data-finish]').forEach((b) => b.addEventListener('click', () => setFinish(b.dataset.finish)));
  $$('[data-light]').forEach((b) => b.addEventListener('click', () => setLight(b.dataset.light)));
  $$('[data-capacity]').forEach((b) =>
    b.addEventListener('click', () => {
      state.capacity = +b.dataset.capacity;
      press(null, 'data-capacity', state.capacity);
      applyOptions();
    }),
  );
  $$('[data-screen]').forEach((b) =>
    b.addEventListener('click', () => {
      state.screen = b.dataset.screen;
      press(null, 'data-screen', state.screen);
      applyOptions();
    }),
  );
  $('#opt-uv').addEventListener('change', (e) => ((state.uv = e.target.checked), applyOptions()));
  $('#opt-uf').addEventListener('change', (e) => ((state.uf = e.target.checked), applyOptions()));
  $('#opt-tank').addEventListener('change', (e) => ((state.tank = e.target.checked), applyOptions()));
  $('#opt-visor').addEventListener('change', (e) => ((state.visor = e.target.checked), applyOptions()));
  $('#opt-muffs').addEventListener('change', (e) => ((state.muffs = e.target.checked), applyOptions()));
  $('#opt-text').addEventListener('input', (e) => {
    state.text = e.target.value.replace(/[^\w &.-]/g, '');
    updateBadge();
    summary();
    loop.wake(100);
  });

  $('#light-angle').addEventListener('input', (e) => {
    state.lightAngle = +e.target.value;
    $('#light-angle-out').textContent = `${state.lightAngle}°`;
    loop.wake(100);
  });
  $('#spin').addEventListener('input', (e) => {
    state.spin = +e.target.value;
    $('#spin-out').textContent = `${state.spin}°`;
    setAutoRotate(false);
    loop.wake(reducedMotion ? 50 : 800);
  });
  $('#explode').addEventListener('input', (e) => {
    state.explodeTarget = +e.target.value / 100;
    $('#explode-out').textContent = `${e.target.value}%`;
    $('#btn-explode').setAttribute('aria-pressed', String(state.explodeTarget > 0.5));
    loop.wake(reducedMotion ? 50 : 800);
  });

  function setAutoRotate(on) {
    controls.autoRotate = on;
    $('#btn-rotate').setAttribute('aria-pressed', String(on));
    loop.wake(100);
  }
  $('#btn-rotate').setAttribute('aria-pressed', String(controls.autoRotate));
  $('#btn-rotate').addEventListener('click', () => setAutoRotate(!controls.autoRotate));
  $('#btn-explode').addEventListener('click', () => setExplodeTarget(state.explodeTarget > 0.5 ? 0 : 1));
  $('#btn-reset').addEventListener('click', () => {
    camera.position.copy(home.pos);
    controls.target.copy(home.target);
    state.spin = 0;
    $('#spin').value = 0;
    $('#spin-out').textContent = '0°';
    setExplodeTarget(0);
    controls.update();
    loop.wake(600);
  });

  // keyboard rotation
  canvas.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    state.spin = (state.spin + (e.key === 'ArrowRight' ? 15 : -15) + 360) % 360;
    $('#spin').value = state.spin;
    $('#spin-out').textContent = `${state.spin}°`;
    loop.wake(reducedMotion ? 50 : 800);
  });

  controls.addEventListener('start', () => loop.wake(10000));
  controls.addEventListener('change', () => loop.wake(200));

  // ---- picking + torch aiming
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const torchAim = new THREE.Vector3(0, 0, 0);
  const torchTarget = new THREE.Vector3(0, 0, 0);
  let downAt = null;
  canvas.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY }));
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    if (state.light === 'torch') {
      ray.setFromCamera(ndc, camera);
      torchTarget.copy(ray.ray.at(camera.position.distanceTo(controls.target), new THREE.Vector3()));
      loop.wake(reducedMotion ? 50 : 800);
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5 || !product) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObject(product.object, true).find((h) => h.object.visible);
    highlight(hit ? hit.object.userData.part || null : null);
  });

  // ---- layout
  autoResize(renderer, camera, el, (w) => {
    controls.minDistance = w < 600 ? 4.4 : 3.4;
    loop.wake(200);
  });

  // ---- loop
  const v3 = new THREE.Vector3();
  const loop = new Loop(el, (dt) => {
    const L = LIGHTS[state.light];
    const k = reducedMotion ? 1000 : 4;
    live.env = damp(live.env, L.env, k, dt);
    live.keyI = damp(live.keyI, L.key[1], k, dt);
    live.rimI = damp(live.rimI, L.rim[1], k, dt);
    live.fillI = damp(live.fillI, L.fill[1], k, dt);
    live.torchI = damp(live.torchI, L.torch, k, dt);
    live.exposure = damp(live.exposure, L.exposure, k, dt);
    live.keyC.lerp(tmpC.set(L.key[0]), Math.min(1, k * dt));
    live.rimC.lerp(tmpC.set(L.rim[0]), Math.min(1, k * dt));

    scene.environmentIntensity = live.env;
    renderer.toneMappingExposure = live.exposure;
    key.intensity = live.keyI;
    key.color.copy(live.keyC);
    rim.intensity = live.rimI;
    rim.color.copy(live.rimC);
    hemi.intensity = live.fillI;
    hemi.color.set(L.fill[0]);
    torch.intensity = live.torchI;

    const a = THREE.MathUtils.degToRad(state.lightAngle);
    key.position.set(Math.cos(a) * 5, 6, Math.sin(a) * 5);
    rim.position.set(-Math.cos(a) * 4, 2.5, -Math.sin(a) * 4);

    torchAim.lerp(torchTarget, reducedMotion ? 1 : Math.min(1, 8 * dt));
    torch.position.copy(camera.position).add(v3.set(0.4, 0.6, 0));
    torch.target.position.copy(torchAim);

    pivot.rotation.y = damp(pivot.rotation.y, THREE.MathUtils.degToRad(state.spin), reducedMotion ? 1000 : 6, dt);

    state.explode = reducedMotion ? state.explodeTarget : damp(state.explode, state.explodeTarget, 5, dt);
    if (product) {
      setExplode(product, state.explode);
      if (appear < 1 && !swapping) appear = Math.min(1, appear + dt * 3);
      const s = appear < 1 ? 1 - Math.pow(1 - appear, 3) : 1;
      // zoom out a little while exploded so spread-out parts stay in frame
      pivot.scale.setScalar((0.001 + s * 0.999) * (1 - 0.22 * state.explode));
    }

    const controlsMoving = controls.update(dt);
    renderer.render(scene, camera);
    updateHotspots();

    const settling =
      Math.abs(state.explode - state.explodeTarget) > 0.001 ||
      Math.abs(live.keyI - L.key[1]) > 0.01 ||
      Math.abs(live.torchI - L.torch) > 0.1 ||
      Math.abs(pivot.rotation.y - THREE.MathUtils.degToRad(state.spin)) > 0.001 ||
      torchAim.distanceToSquared(torchTarget) > 1e-5 ||
      appear < 1;
    return controls.autoRotate || controlsMoving || settling;
  });

  // Project part centres to screen for the exploded-view labels.
  const box = new THREE.Box3();
  function updateHotspots() {
    const show = state.explode > 0.45 && product;
    hotspotLayer.classList.toggle('is-visible', !!show);
    if (!show) return;
    const w = el.clientWidth;
    const h = el.clientHeight;
    hotspotLayer.querySelectorAll('.hotspot').forEach((tag) => {
      const meshes = product.parts.get(tag.dataset.part);
      const visible = meshes?.some((m) => m.visible);
      if (!visible) return (tag.style.display = 'none');
      tag.style.display = '';
      box.setFromObject(meshes[0]);
      box.getCenter(v3).project(camera);
      tag.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px) translate(-50%, -50%)`;
    });
  }

  setLight(state.light);
  await showProduct(state.product);
}
