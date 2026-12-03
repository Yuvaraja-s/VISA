// Interactive particle universe. Thousands of instanced mini-meshes (one draw
// call) form text, a shield, a helmet or a globe. Morphing, drift and mouse
// repulsion all run in the vertex shader; the CPU only swaps target buffers.

import * as THREE from 'three';
import { createRenderer, Loop, autoResize, damp } from './core.js';

const vertex = /* glsl */ `
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute vec4 aRand;
  uniform float uProgress;
  uniform float uTime;
  uniform vec3 uMouse;
  uniform float uForce;
  uniform float uSize;
  varying vec3 vNormal;
  varying float vMix;
  varying float vPush;

  float ease(float t) { return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0; }

  void main() {
    float local = clamp(uProgress * 1.5 - aRand.x * 0.5, 0.0, 1.0);
    float e = ease(local);
    vec3 p = mix(aFrom, aTo, e);
    // swirl outward mid-transition
    float lift = sin(e * 3.14159);
    p += normalize(vec3(aRand.y - 0.5, aRand.z - 0.5, aRand.w - 0.5) + 1e-4) * lift * 1.4;

    // idle drift
    p += vec3(sin(uTime * 0.8 + aRand.w * 40.0), cos(uTime * 0.7 + aRand.y * 40.0), sin(uTime * 0.6 + aRand.z * 40.0)) * 0.035;

    // mouse repulsion (in world space, on the group plane)
    vec4 world = modelMatrix * vec4(p, 1.0);
    vec2 d = world.xy - uMouse.xy;
    float dist = length(d);
    float push = smoothstep(1.6, 0.0, dist) * uForce;
    world.xy += normalize(d + 1e-4) * push * 0.9;
    world.z += push * 1.2;
    vPush = push;

    float size = uSize * (0.55 + aRand.y * 0.9) * (1.0 + push * 0.8);
    vec4 mv = viewMatrix * (world + vec4(position * size, 0.0));
    gl_Position = projectionMatrix * mv;
    vNormal = normalize(normalMatrix * normal);
    vMix = aRand.z;
  }
`;

const fragment = /* glsl */ `
  uniform vec3 cA;
  uniform vec3 cB;
  uniform vec3 cC;
  varying vec3 vNormal;
  varying float vMix;
  varying float vPush;
  void main() {
    vec3 base = mix(cA, cB, smoothstep(0.2, 0.9, vMix));
    base = mix(base, cC, step(0.9, vMix));
    float light = 0.55 + 0.45 * max(dot(vNormal, normalize(vec3(0.4, 0.7, 0.6))), 0.0);
    vec3 col = base * light + vec3(1.0, 0.85, 0.4) * vPush * 0.7;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

/* ------------------------------------------------------------ shape samplers */
function sampleCanvas(draw, count, width, depth = 0.25) {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  draw(g, W, H);
  const data = g.getImageData(0, 0, W, H).data;
  const pts = [];
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (data[(y * W + x) * 4 + 3] > 128) pts.push(x, y);
  const out = new Float32Array(count * 3);
  const s = width / W;
  for (let i = 0; i < count; i++) {
    const k = (Math.floor(Math.random() * (pts.length / 2)) * 2) | 0;
    out[i * 3] = (pts[k] - W / 2 + Math.random() * 2) * s;
    out[i * 3 + 1] = -(pts[k + 1] - H / 2 + Math.random() * 2) * s;
    out[i * 3 + 2] = (Math.random() - 0.5) * depth;
  }
  return out;
}

const shapes = {
  text: (n) =>
    sampleCanvas(
      (g, W, H) => {
        g.font = '900 170px Satoshi, "Arial Black", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('VISA', W / 2, H / 2 + 8);
      },
      n,
      9,
    ),
  shield: (n) =>
    sampleCanvas(
      (g, W, H) => {
        const cx = W / 2;
        g.beginPath();
        g.moveTo(cx, 18);
        g.lineTo(cx + 92, 48);
        g.lineTo(cx + 92, 120);
        g.quadraticCurveTo(cx + 88, 200, cx, 240);
        g.quadraticCurveTo(cx - 88, 200, cx - 92, 120);
        g.lineTo(cx - 92, 48);
        g.closePath();
        g.lineWidth = 16;
        g.stroke();
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.lineWidth = 22;
        g.beginPath();
        g.moveTo(cx - 44, 128);
        g.lineTo(cx - 10, 162);
        g.lineTo(cx + 50, 96);
        g.stroke();
      },
      n,
      9,
      0.5,
    ),
  helmet: (n) => {
    const out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = Math.random();
      let x, y, z;
      if (r < 0.72) {
        // dome
        const u = Math.random() * Math.PI * 2;
        const vv = Math.acos(Math.random());
        x = Math.sin(vv) * Math.cos(u) * 2;
        z = Math.sin(vv) * Math.sin(u) * 2.3;
        y = Math.cos(vv) * 1.7;
        if (Math.abs(x) < 0.15) y += 0.12;
      } else {
        // brim
        const u = Math.random() * Math.PI * 2;
        const rr = 2 + Math.random() * 0.45 + Math.max(0, Math.sin(u)) * 0.5;
        x = Math.cos(u) * rr;
        z = Math.sin(u) * rr * 1.1;
        y = (Math.random() - 0.5) * 0.08;
      }
      out[i * 3] = x;
      out[i * 3 + 1] = y - 0.6;
      out[i * 3 + 2] = z;
    }
    return out;
  },
  globe: (n) => {
    const out = new Float32Array(n * 3);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = golden * i;
      const R = 2.3 + (Math.random() < 0.08 ? Math.random() * 1.5 : 0);
      out[i * 3] = Math.cos(th) * r * R;
      out[i * 3 + 1] = y * R;
      out[i * 3 + 2] = Math.sin(th) * r * R;
    }
    return out;
  },
};

export async function mount(el, { reducedMotion, lowPower }) {
  const section = el.closest('.particles-section');
  const buttons = [...section.querySelectorAll('[data-shape]')];
  await document.fonts?.ready;

  const canvas = document.createElement('canvas');
  el.appendChild(canvas);
  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0, 11);

  const COUNT = lowPower ? 3500 : 14000;
  const base = new THREE.IcosahedronGeometry(1, 0);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('normal', base.attributes.normal);
  geo.instanceCount = COUNT;

  const rand = new Float32Array(COUNT * 4);
  for (let i = 0; i < rand.length; i++) rand[i] = Math.random();
  const first = shapes.text(COUNT);
  const aFrom = new THREE.InstancedBufferAttribute(shapes.globe(COUNT), 3);
  const aTo = new THREE.InstancedBufferAttribute(first, 3);
  geo.setAttribute('aFrom', aFrom);
  geo.setAttribute('aTo', aTo);
  geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(rand, 4));

  const uniforms = {
    uProgress: { value: reducedMotion ? 1 : 0 },
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector3(99, 99, 0) },
    uForce: { value: 0 },
    uSize: { value: lowPower ? 0.045 : 0.032 },
    cA: { value: new THREE.Color('#4da3ff') },
    cB: { value: new THREE.Color('#086ad8') },
    cC: { value: new THREE.Color('#f6b500') },
  };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms }));
  mesh.frustumCulled = false;
  const group = new THREE.Group();
  group.add(mesh);
  scene.add(group);

  autoResize(renderer, camera, el, (w, h) => {
    const halfW = Math.tan(THREE.MathUtils.degToRad(20)) * camera.position.z * (w / h);
    group.scale.setScalar(Math.min(0.85, halfW / 5.2));
    group.position.y = w < 760 ? 1.8 : 1.5;
    loop.wake(200);
  });

  // ---- shape switching
  let current = 'text';
  let progressTarget = 1;
  let cycleTimer = 0;
  const order = ['text', 'shield', 'helmet', 'globe'];

  function setShape(name, user = false) {
    if (name === current) return;
    // Freeze current resting positions as the new start.
    aFrom.array.set(aTo.array);
    aTo.array.set(shapes[name](COUNT));
    aFrom.needsUpdate = aTo.needsUpdate = true;
    uniforms.uProgress.value = reducedMotion ? 1 : 0;
    progressTarget = 1;
    current = name;
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.shape === name)));
    loop.wake(reducedMotion ? 0 : 2600);
    if (user) scheduleCycle(12000);
  }
  function scheduleCycle(delay = 6500) {
    clearTimeout(cycleTimer);
    if (reducedMotion) return;
    cycleTimer = setTimeout(() => {
      if (loop.inView && !document.hidden) setShape(order[(order.indexOf(current) + 1) % order.length]);
      scheduleCycle();
    }, delay);
  }
  buttons.forEach((b) => b.addEventListener('click', () => setShape(b.dataset.shape, true)));

  // ---- mouse → world point on the z=0 plane
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hit = new THREE.Vector3();
  let forceTarget = 0;
  let rotTarget = 0;
  section.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.ray.intersectPlane(plane, hit)) uniforms.uMouse.value.copy(hit);
    forceTarget = 1;
    rotTarget = ndc.x * 0.35;
    loop.wake(reducedMotion ? 300 : 6000);
  });
  section.addEventListener('pointerleave', () => {
    forceTarget = 0;
    rotTarget = 0;
    loop.wake(1500);
  });

  // ---- loop: drift runs only while recently interacted or transitioning
  let time = 0;
  const loop = new Loop(el, (dt) => {
    if (!reducedMotion) time += dt;
    uniforms.uTime.value = time;
    uniforms.uForce.value = damp(uniforms.uForce.value, forceTarget, 5, dt);
    if (!reducedMotion) uniforms.uProgress.value = Math.min(progressTarget, uniforms.uProgress.value + dt / 2.2);
    const spin = current === 'helmet' || current === 'globe' ? time * 0.25 : 0;
    group.rotation.y = damp(group.rotation.y, rotTarget + spin, 3, dt);
    group.rotation.x = current === 'helmet' ? 0.5 : 0;
    renderer.render(scene, camera);
    return uniforms.uProgress.value < progressTarget || Math.abs(uniforms.uForce.value - forceTarget) > 0.01;
  });
  loop.wake(reducedMotion ? 0 : 2600);
  scheduleCycle();
}
