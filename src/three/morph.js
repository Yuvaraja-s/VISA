// Scroll-controlled transformation: one mesh with morph targets
// sphere → rounded cube → diamond → safety helmet, driven by scroll progress
// through a pinned section. Colour and finish change with each stage.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createRenderer, Loop, autoResize, damp } from './core.js';

const R = 1.25;
const v = new THREE.Vector3();

const SHAPES = {
  cube: (d) => {
    const m = Math.max(Math.abs(d.x), Math.abs(d.y), Math.abs(d.z));
    return v.copy(d).divideScalar(m).multiplyScalar(0.92).lerp(d, 0.1).multiplyScalar(R);
  },
  diamond: (d) => {
    const s = Math.abs(d.x) + Math.abs(d.y) * 0.8 + Math.abs(d.z);
    return v.copy(d).divideScalar(s).multiplyScalar(1.2 * R);
  },
  helmet: (d) => {
    if (d.y >= -0.05) {
      const ridge = 0.1 * Math.exp(-Math.pow(d.x / 0.09, 2)) * Math.max(d.y, 0);
      return v.set(d.x, d.y * 0.86 + ridge, d.z * 1.14).multiplyScalar(R);
    }
    const t = (-0.05 - d.y) / 0.95;
    const h = Math.hypot(d.x, d.z) || 1;
    const hx = d.x / h;
    const hz = d.z / h;
    let r;
    let y;
    if (t < 0.22) {
      r = THREE.MathUtils.lerp(1, 1.36, t / 0.22);
      y = -0.04;
    } else {
      r = THREE.MathUtils.lerp(1.36, 0, (t - 0.22) / 0.78);
      y = -0.1;
    }
    const peak = 1 + 0.28 * Math.pow(Math.max(hz, 0), 2) * Math.min(1, t / 0.22 + (t > 0.22 ? 1 : 0));
    return v.set(hx * r * peak, y, hz * r * peak * 1.14).multiplyScalar(R);
  },
};

const STAGES = [
  { color: '#086ad8', rough: 0.25, metal: 0.1 },
  { color: '#002fa6', rough: 0.55, metal: 0.0 },
  { color: '#c9ced6', rough: 0.12, metal: 1.0 },
  { color: '#f6b500', rough: 0.22, metal: 0.0 },
];

function buildGeometry(segments) {
  const geo = new THREE.SphereGeometry(R, segments, Math.round(segments * 0.75));
  const pos = geo.attributes.position;
  const dir = new THREE.Vector3();
  geo.morphAttributes.position = [];
  geo.morphAttributes.normal = [];
  for (const fn of Object.values(SHAPES)) {
    const arr = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      dir.fromBufferAttribute(pos, i).normalize();
      fn(dir).toArray(arr, i * 3);
    }
    const tmp = new THREE.BufferGeometry();
    tmp.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    tmp.setIndex(geo.index);
    tmp.computeVertexNormals();
    geo.morphAttributes.position.push(new THREE.BufferAttribute(arr, 3));
    geo.morphAttributes.normal.push(tmp.attributes.normal);
  }
  return geo;
}

const smooth = (t) => t * t * (3 - 2 * t);

export async function mount(el, { reducedMotion, lowPower }) {
  const section = el.closest('.morph-section');
  const steps = [...section.querySelectorAll('.morph-steps li')];
  const bar = section.querySelector('.morph-progress');

  const canvas = document.createElement('canvas');
  el.appendChild(canvas);
  const renderer = createRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  camera.position.set(0, 0.6, 8.2);
  camera.lookAt(0, 0, 0);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight('#ffffff', 2);
  key.position.set(4, 6, 5);
  const amber = new THREE.PointLight('#f6b500', 20, 15);
  amber.position.set(-3, -1, 3);
  scene.add(key, amber);

  const geo = buildGeometry(lowPower ? 64 : 128);
  const mat = new THREE.MeshPhysicalMaterial({ color: STAGES[0].color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15 });
  const mesh = new THREE.Mesh(geo, mat);
  const wire = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#086ad8', wireframe: true, transparent: true, opacity: 0.08 }));
  wire.scale.setScalar(1.03);
  wire.morphTargetInfluences = mesh.morphTargetInfluences; // share weights so the wireframe morphs too
  const group = new THREE.Group();
  group.add(mesh, wire);
  scene.add(group);

  // Soft contact shadow
  const sc = document.createElement('canvas');
  sc.width = sc.height = 128;
  const g2 = sc.getContext('2d');
  const grad = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(3,26,74,0.35)');
  grad.addColorStop(1, 'rgba(3,26,74,0)');
  g2.fillStyle = grad;
  g2.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.9;
  scene.add(shadow);

  autoResize(renderer, camera, el, (w) => {
    group.scale.setScalar(w < 600 ? 0.8 : 1);
    loop.wake(100);
  });

  const colA = new THREE.Color();
  const colB = new THREE.Color();
  let target = 0; // 0..3
  let current = 0;
  let time = 0;
  let activeStep = -1;

  const pinned = () => getComputedStyle(section.querySelector('.morph-sticky')).position === 'sticky';

  const readScroll = () => {
    if (!pinned()) return;
    const r = section.getBoundingClientRect();
    const p = THREE.MathUtils.clamp(-r.top / (r.height - window.innerHeight), 0, 1);
    target = p * 3;
    loop.wake(reducedMotion ? 0 : 600);
  };
  window.addEventListener('scroll', readScroll, { passive: true });

  // Steps are also clickable (and the only control when the section isn't pinned).
  steps.forEach((li, i) => {
    li.tabIndex = 0;
    li.style.cursor = 'pointer';
    const go = () => {
      if (pinned()) {
        const top = section.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({ top: top + (i / 3) * (section.offsetHeight - window.innerHeight) + 2, behavior: reducedMotion ? 'auto' : 'smooth' });
      } else {
        target = i;
        loop.wake(reducedMotion ? 0 : 600);
      }
    };
    li.addEventListener('click', go);
    li.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), go()));
  });

  const loop = new Loop(el, (dt) => {
    time += dt;
    current = reducedMotion ? target : damp(current, target, 6, dt);

    const seg = Math.min(2, Math.floor(current));
    const t = smooth(THREE.MathUtils.clamp(current - seg, 0, 1));
    const inf = mesh.morphTargetInfluences;
    inf[0] = inf[1] = inf[2] = 0;
    if (seg === 0) inf[0] = t;
    else {
      inf[seg - 1] = 1 - t;
      inf[seg] = t;
    }

    const a = STAGES[seg];
    const b = STAGES[seg + 1];
    mat.color.copy(colA.set(a.color).lerp(colB.set(b.color), t));
    mat.roughness = THREE.MathUtils.lerp(a.rough, b.rough, t);
    mat.metalness = THREE.MathUtils.lerp(a.metal, b.metal, t);
    wire.material.opacity = 0.1 * (1 - Math.abs(Math.sin(current * Math.PI)));

    group.rotation.y = current * Math.PI * 0.75 - 0.5 + (reducedMotion ? 0 : time * 0.1);
    group.rotation.x = 0.25 * Math.sin(current * Math.PI) + (current > 2.5 ? -0.15 * (current - 2.5) * 2 : 0);
    group.position.y = reducedMotion ? 0 : Math.sin(time * 1.1) * 0.06;

    const step = Math.round(current);
    if (step !== activeStep) {
      activeStep = step;
      steps.forEach((li, i) => li.classList.toggle('is-active', i === step));
    }
    bar?.style.setProperty('--p', (current / 3).toFixed(3));

    renderer.render(scene, camera);
    return Math.abs(current - target) > 0.001;
  });

  readScroll();
  loop.wake(reducedMotion ? 0 : 1500);
}
