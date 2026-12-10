// Hero: custom shader background with liquid ripples that follow the cursor,
// plus a refractive, gently wobbling water droplet that tracks the mouse.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createRenderer, Loop, autoResize, damp } from './core.js';

const RIPPLES = 8;

const bgVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const bgFragment = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uAspect;
  uniform vec2 uMouse;
  uniform float uMouseForce;
  uniform vec3 uRipples[${RIPPLES}];
  uniform vec3 cNight, cDeep, cBlue, cAmber;

  // Simplex-ish value noise + fbm
  vec2 hash(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return -1.0 + 2.0 * fract(sin(p) * 43758.5453123); }
  float noise(vec2 p) {
    const float K1 = 0.366025404; const float K2 = 0.211324865;
    vec2 i = floor(p + (p.x + p.y) * K1); vec2 a = p - i + (i.x + i.y) * K2;
    float m = step(a.y, a.x); vec2 o = vec2(m, 1.0 - m);
    vec2 b = a - o + K2; vec2 c = a - 1.0 + 2.0 * K2;
    vec3 h = max(0.5 - vec3(dot(a, a), dot(b, b), dot(c, c)), 0.0);
    vec3 n = h * h * h * h * vec3(dot(a, hash(i)), dot(b, hash(i + o)), dot(c, hash(i + 1.0)));
    return dot(n, vec3(70.0));
  }
  float fbm(vec2 p) { float f = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { f += a * noise(p); p *= 2.02; a *= 0.5; } return f; }

  void main() {
    vec2 uv = vUv;
    vec2 p = vec2(uv.x * uAspect, uv.y);

    // Liquid ripples: expanding rings that displace the UVs.
    vec2 disp = vec2(0.0);
    for (int i = 0; i < ${RIPPLES}; i++) {
      vec3 r = uRipples[i];
      float age = uTime - r.z;
      if (age < 0.0 || age > 3.0) continue;
      vec2 d = p - vec2(r.x * uAspect, r.y);
      float dist = length(d);
      float ring = sin(dist * 38.0 - age * 9.0) * exp(-age * 1.6) * exp(-dist * 5.0);
      disp += normalize(d + 1e-5) * ring * 0.035;
    }
    // Lens-like bulge under the cursor
    vec2 dm = p - vec2(uMouse.x * uAspect, uMouse.y);
    disp -= dm * exp(-dot(dm, dm) * 18.0) * 0.12 * uMouseForce;
    p += disp;

    // Domain-warped flowing fluid
    float t = uTime * 0.05;
    vec2 q = vec2(fbm(p * 0.7 + t), fbm(p * 0.7 - t + 4.2));
    vec2 r = vec2(fbm(p * 0.8 + 1.4 * q + vec2(1.7, 9.2) + t * 1.5), fbm(p * 0.8 + 1.4 * q + vec2(8.3, 2.8) - t));
    float f = fbm(p * 0.6 + 1.6 * r);

    vec3 col = mix(cNight, cDeep, smoothstep(-0.6, 0.4, f));
    col = mix(col, cBlue, smoothstep(0.05, 0.8, f + q.x * 0.4) * 0.85);
    col += cAmber * smoothstep(0.55, 1.05, r.y + f * 0.5) * 0.22;
    // Brighter region to the right where the product floats
    col += cBlue * 0.35 * exp(-pow(length((uv - vec2(0.72, 0.5)) * vec2(uAspect, 1.0)), 2.0) * 3.0);
    // Ripple highlights
    col += vec3(0.6, 0.8, 1.0) * length(disp) * 3.0;
    // Vignette
    col *= 1.0 - 0.45 * pow(length(uv - 0.5) * 1.2, 2.2);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export async function mount(el, { reducedMotion, lowPower }) {
  const canvas = document.createElement('canvas');
  el.appendChild(canvas);
  const section = el.closest('.hero');

  const renderer = createRenderer(canvas, { alpha: true });
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0, 9);

  // ---- shader background (skipped on low-power devices: CSS gradient shows instead)
  let bg;
  if (!lowPower) {
    bg = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        vertexShader: bgVertex,
        fragmentShader: bgFragment,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uAspect: { value: 1 },
          uMouse: { value: new THREE.Vector2(0.7, 0.5) },
          uMouseForce: { value: 0 },
          uRipples: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector3(0, 0, -10)) },
          cNight: { value: new THREE.Color('#012a3f') },
          cDeep: { value: new THREE.Color('#00648f') },
          cBlue: { value: new THREE.Color('#0aa3c8') },
          cAmber: { value: new THREE.Color('#e9a21b') },
        },
      }),
    );
    bg.frustumCulled = false;
    bg.renderOrder = -1;
    scene.add(bg);
  }

  // ---- lighting
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  const key = new THREE.DirectionalLight('#ffffff', 2.4);
  key.position.set(3, 5, 6);
  const rim = new THREE.PointLight('#e9a21b', 30, 20);
  rim.position.set(-4, 1, -2);
  const fill = new THREE.PointLight('#4cc6e6', 25, 20);
  fill.position.set(4, -3, 3);
  scene.add(key, rim, fill);

  // ---- water droplet (tip up): a round sphere-like base whose sides taper
  // smoothly into a sharp tip, the classic falling-drop silhouette.
  const profile = [];
  {
    const T = 2.35; // tip height, in units of the base radius
    const phi = Math.acos(1 / T); // where the tangent from the tip meets the base circle
    const ARC = 48;
    const CONE = 40;
    for (let i = 0; i <= ARC; i++) {
      const a = Math.PI - (Math.PI - phi) * (i / ARC); // bottom → shoulder
      profile.push([Math.sin(a), Math.cos(a)]);
    }
    // Cubic Bézier from the shoulder to the tip: first handle follows the tangent
    // (smooth join), second is pulled towards the axis (slender, pointed tip).
    const p0 = [Math.sin(phi), Math.cos(phi)];
    const p3 = [0, T];
    const p1 = [p0[0] + (p3[0] - p0[0]) * 0.45, p0[1] + (p3[1] - p0[1]) * 0.45];
    const p2 = [p0[0] * 0.126, T - (T - p0[1]) * 0.35];
    for (let i = 1; i <= CONE; i++) {
      const t = i / CONE;
      const u = 1 - t;
      const b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
      profile.push([b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0], b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1]]);
    }
  }
  const DROP_SCALE = 0.78;
  const DROP_SHIFT = -(2.35 - 1) / 2; // centre the drop vertically
  const dropPoints = profile.map(([x, y]) => new THREE.Vector2(Math.max(x, 0.0001) * DROP_SCALE, (y + DROP_SHIFT) * DROP_SCALE));
  const dropGeo = new THREE.LatheGeometry(dropPoints, lowPower ? 48 : 128);
  const dropMat = lowPower
    ? new THREE.MeshPhysicalMaterial({ color: '#1fb8c4', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.88 })
    : new THREE.MeshPhysicalMaterial({
        color: '#e3fffb',
        roughness: 0.02,
        transmission: 1,
        thickness: 1.6,
        ior: 1.33,
        attenuationColor: '#63e3d6', // sea-water turquoise
        attenuationDistance: 2.2,
        emissive: '#0b8c95',
        emissiveIntensity: 0.35,
        clearcoat: 1,
        specularIntensity: 1,
      });
  // Liquid wobble in the vertex shader.
  const wobble = { value: 0 };
  dropMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWobble = wobble;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWobble;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float w = sin(position.y * 5.0 + uWobble * 2.2) * 0.02 + sin(position.x * 7.0 - uWobble * 1.7) * 0.012;
        transformed += normal * w * smoothstep(1.2, 0.2, position.y);`,
      );
  };
  const drop = new THREE.Mesh(dropGeo, dropMat);

  // Small droplets orbiting the main one
  const orbit = new THREE.Group();
  const small = new THREE.MeshPhysicalMaterial({ color: '#9fe8e6', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.9 });
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.06 + (i % 3) * 0.035, 24, 16), small);
    const a = (i / 7) * Math.PI * 2;
    m.position.set(Math.cos(a) * 1.75, Math.sin(i * 1.7) * 0.6, Math.sin(a) * 1.75);
    orbit.add(m);
  }
  orbit.rotation.x = 0.35;

  const pivot = new THREE.Group();
  pivot.add(drop, orbit);
  scene.add(pivot);

  // ---- layout
  const home = new THREE.Vector3();
  let aspect = 1;
  autoResize(renderer, camera, el, (w, h) => {
    aspect = w / h;
    if (bg) bg.material.uniforms.uAspect.value = aspect;
    const narrow = w < 900;
    const s = narrow ? Math.min(0.62, w / 620) : Math.min(1.25, 0.9 + (w - 900) / 2000);
    pivot.scale.setScalar(s);
    // visible half-width at z=0
    const halfW = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z * aspect;
    home.set(narrow ? 0 : halfW * 0.45, narrow ? 1.55 : 0, 0);
    pivot.position.copy(home);
    loop.wake(200);
  });

  // ---- interaction
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, force: 0, tforce: 0 };
  let scrollP = 0;
  let rippleIndex = 0;
  let lastRipple = { x: 0, y: 0, t: 0 };
  let time = 0;

  const onMove = (e) => {
    const r = section.getBoundingClientRect();
    const u = (e.clientX - r.left) / r.width;
    const v = 1 - (e.clientY - r.top) / r.height;
    mouse.tx = u * 2 - 1;
    mouse.ty = v * 2 - 1;
    mouse.tforce = 1;
    if (bg && !reducedMotion) {
      bg.material.uniforms.uMouse.value.set(u, v);
      const dx = u - lastRipple.x;
      const dy = v - lastRipple.y;
      if (time - lastRipple.t > 0.12 && dx * dx + dy * dy > 0.0015) {
        bg.material.uniforms.uRipples.value[rippleIndex++ % RIPPLES].set(u, v, time);
        lastRipple = { x: u, y: v, t: time };
      }
    }
    loop.wake(reducedMotion ? 0 : 4000);
  };
  const onLeave = () => {
    mouse.tx = mouse.ty = 0;
    mouse.tforce = 0;
    loop.wake(1500);
  };
  const onScroll = () => {
    const r = section.getBoundingClientRect();
    scrollP = THREE.MathUtils.clamp(-r.top / r.height, 0, 1);
    loop.wake(reducedMotion ? 0 : 1200);
  };
  section.addEventListener('pointermove', onMove);
  section.addEventListener('pointerleave', onLeave);
  window.addEventListener('scroll', onScroll, { passive: true });

  // ---- loop (idles when nothing moves)
  const loop = new Loop(el, (dt) => {
    if (!reducedMotion) time += dt;
    const lambda = reducedMotion ? 1000 : 4;
    mouse.x = damp(mouse.x, mouse.tx, lambda, dt);
    mouse.y = damp(mouse.y, mouse.ty, lambda, dt);
    mouse.force = damp(mouse.force, mouse.tforce, 3, dt);

    const bob = reducedMotion ? 0 : Math.sin(time * 1.2) * 0.08;
    pivot.position.x = home.x + mouse.x * 0.45;
    pivot.position.y = home.y + mouse.y * 0.3 + bob + scrollP * 1.5;
    pivot.rotation.y = mouse.x * 0.5 + scrollP * 1.2;
    pivot.rotation.x = -mouse.y * 0.25 + scrollP * 0.3;
    orbit.rotation.y = reducedMotion ? 0 : time * 0.4;
    wobble.value = time;
    pivot.rotation.z = -mouse.x * 0.08;
    rim.position.x = -4 + mouse.x * 3;
    fill.position.y = -3 + mouse.y * 3;

    if (bg) {
      bg.material.uniforms.uTime.value = time;
      bg.material.uniforms.uMouseForce.value = reducedMotion ? 0 : mouse.force;
    }
    renderer.render(scene, camera);
    return Math.abs(mouse.x - mouse.tx) + Math.abs(mouse.y - mouse.ty) + Math.abs(mouse.force - mouse.tforce) > 0.002;
  });
  onScroll();
  loop.wake(reducedMotion ? 0 : 3000);
}
