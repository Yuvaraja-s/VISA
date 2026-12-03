// 3D project exploration: projects are pavilions placed along a winding path
// in a foggy virtual site. Visitors drag, scroll, use arrow keys or click a
// pavilion to travel. Project data is read from the accessible HTML list.

import * as THREE from 'three';
import { createRenderer, Loop, autoResize, damp } from './core.js';

const SPACING = 10;

function readProjects() {
  return [...document.querySelectorAll('#project-data > li')].map((li) => ({
    tag: li.querySelector('.tag').textContent.trim(),
    title: li.querySelector('h3').textContent.trim(),
    desc: li.querySelector('p').textContent.trim(),
    points: [...li.querySelectorAll('ul li')].map((x) => x.textContent.trim()),
    color: li.dataset.color || '#086ad8',
    icon: li.dataset.icon,
  }));
}

function iconImage(id, color = '#ffffff') {
  const sym = document.getElementById(`i-${id}`);
  if (!sym) return Promise.resolve(null);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${sym.getAttribute('viewBox')}" color="${color}" style="color:${color}">${sym.innerHTML.replace(/currentColor/g, color)}</svg>`;
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

function wrap(g, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  lines.push(line);
  return lines;
}

async function panelTexture(p, i, total) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 1024, 640);
  grad.addColorStop(0, '#0a3fa8');
  grad.addColorStop(1, '#031a4a');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 640);

  // accent glow
  const glow = g.createRadialGradient(860, 520, 0, 860, 520, 420);
  glow.addColorStop(0, p.color + 'aa');
  glow.addColorStop(1, p.color + '00');
  g.fillStyle = glow;
  g.fillRect(0, 0, 1024, 640);

  // grid lines
  g.strokeStyle = 'rgba(255,255,255,0.06)';
  g.lineWidth = 1;
  for (let x = 0; x < 1024; x += 48) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 640);
    g.stroke();
  }

  const img = await iconImage(p.icon, '#ffffff');
  if (img) {
    g.globalAlpha = 0.9;
    g.drawImage(img, 760, 330, 210, 210);
    g.globalAlpha = 1;
  }

  g.fillStyle = p.color;
  g.fillRect(64, 70, 70, 8);
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.font = '700 30px Satoshi, Arial, sans-serif';
  g.fillText(p.tag.toUpperCase(), 64, 130);

  g.fillStyle = '#ffffff';
  g.font = '800 76px Satoshi, Arial, sans-serif';
  wrap(g, p.title, 700).forEach((l, k) => g.fillText(l, 64, 230 + k * 84));

  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.font = '800 180px Satoshi, Arial, sans-serif';
  g.fillText(String(i + 1).padStart(2, '0'), 56, 600);

  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.font = '600 28px Satoshi, Arial, sans-serif';
  g.fillText(`${String(i + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}  ·  VISA SAFETY`, 380, 590);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export async function mount(el, { reducedMotion, lowPower }) {
  const projects = readProjects();
  if (!projects.length) return;
  await document.fonts?.ready;

  const section = el.closest('.explore');
  const canvas = document.createElement('canvas');
  el.appendChild(canvas);
  const renderer = createRenderer(canvas, { alpha: false });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#031a4a');
  scene.fog = new THREE.Fog('#031a4a', 10, 42);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 120);

  scene.add(new THREE.HemisphereLight('#9cc4ff', '#031a4a', 1.2));
  const sun = new THREE.DirectionalLight('#ffffff', 1.5);
  sun.position.set(5, 10, 5);
  scene.add(sun);

  // Floor grid
  const grid = new THREE.GridHelper(260, 130, '#1f5fd1', '#0e3384');
  grid.position.set(0, 0, -SPACING * (projects.length - 1) * 0.5);
  scene.add(grid);

  // Station layout along a winding path
  const stations = projects.map((_, i) => new THREE.Vector3(Math.sin(i * 1.1) * 7, 0, -i * SPACING));
  const camPts = stations.map((s, i) => s.clone().add(new THREE.Vector3(Math.sin(i * 1.1 + 0.6) * 1.2, 2.2, 7.5)));
  const lookPts = stations.map((s) => s.clone().add(new THREE.Vector3(0, 2.1, 0)));
  const camCurve = new THREE.CatmullRomCurve3(camPts, false, 'centripetal');
  const lookCurve = new THREE.CatmullRomCurve3(lookPts, false, 'centripetal');

  // Path ribbon on the floor
  const pathCurve = new THREE.CatmullRomCurve3(stations.map((s) => s.clone().setY(0.02)));
  const path = new THREE.Mesh(
    new THREE.TubeGeometry(pathCurve, 200, 0.05, 6, false),
    new THREE.MeshBasicMaterial({ color: '#f6b500', transparent: true, opacity: 0.7 }),
  );
  scene.add(path);

  const pickables = [];
  const floaters = [];
  for (let i = 0; i < projects.length; i++) {
    const p = projects[i];
    const s = stations[i];
    const pav = new THREE.Group();
    pav.position.copy(s);
    pav.rotation.y = -Math.sin(i * 1.1 + 0.6) * 0.12;

    const tex = await panelTexture(p, i, projects.length);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 3), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    panel.position.y = 2.1;
    panel.userData.index = i;
    pav.add(panel);
    pickables.push(panel);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.2, 0.12), new THREE.MeshStandardMaterial({ color: '#0b1d44', roughness: 0.4, metalness: 0.6 }));
    frame.position.set(0, 2.1, -0.08);
    pav.add(frame);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(frame.geometry), new THREE.LineBasicMaterial({ color: p.color }));
    edge.position.copy(frame.position);
    pav.add(edge);

    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 12), frame.material);
    post.position.y = 0.25;
    pav.add(post);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.12, 48), new THREE.MeshStandardMaterial({ color: '#0e2a66', roughness: 0.5, metalness: 0.4 }));
    plinth.position.y = 0.06;
    pav.add(plinth);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.62, 1.7, 64), new THREE.MeshBasicMaterial({ color: p.color, side: THREE.DoubleSide, toneMapped: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    pav.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 14, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    beam.position.set(-2.9, 7, 0);
    pav.add(beam);

    const floater = new THREE.Mesh(
      i % 2 ? new THREE.TorusKnotGeometry(0.32, 0.1, 96, 12) : new THREE.IcosahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.25, metalness: 0.3, flatShading: true }),
    );
    floater.position.set(2.9, 3.9, 0.4);
    pav.add(floater);
    floaters.push(floater);

    scene.add(pav);
  }

  // Ambient dust
  const DUST = lowPower ? 400 : 1600;
  const dpos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    dpos[i * 3] = (Math.random() - 0.5) * 40;
    dpos[i * 3 + 1] = Math.random() * 12;
    dpos[i * 3 + 2] = 10 - Math.random() * (SPACING * projects.length + 20);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: '#9cc4ff', size: 0.06, transparent: true, opacity: 0.7, depthWrite: false }));
  scene.add(dust);

  // ---- navigation state
  const last = projects.length - 1;
  let u = 0; // continuous position along the path (0..last)
  let target = 0;
  let index = 0;
  let dragging = null;
  let time = 0;

  const card = section.querySelector('.explore-card');
  const tagEl = card.querySelector('#pc-tag');
  const titleEl = card.querySelector('#pc-title');
  const descEl = card.querySelector('#pc-desc');
  const pointsEl = card.querySelector('#pc-points');
  const countEl = card.querySelector('#pc-count');
  let switchTimer = 0;

  function showCard(i) {
    const p = projects[i];
    clearTimeout(switchTimer);
    card.classList.add('is-switching');
    switchTimer = setTimeout(
      () => {
        tagEl.textContent = p.tag;
        titleEl.textContent = p.title;
        descEl.textContent = p.desc;
        pointsEl.innerHTML = '';
        p.points.forEach((t) => {
          const li = document.createElement('li');
          li.textContent = t;
          pointsEl.appendChild(li);
        });
        countEl.textContent = `${String(i + 1).padStart(2, '0')} / ${String(projects.length).padStart(2, '0')}`;
        card.classList.remove('is-switching');
      },
      reducedMotion ? 0 : 250,
    );
  }

  function go(i) {
    target = THREE.MathUtils.clamp(i, 0, last);
    loop.wake(reducedMotion ? 50 : 5000);
  }

  card.querySelector('#pc-prev').addEventListener('click', () => go(Math.round(target) - 1));
  card.querySelector('#pc-next').addEventListener('click', () => go(Math.round(target) + 1));

  window.addEventListener('keydown', (e) => {
    if (/input|textarea|select/i.test(document.activeElement?.tagName)) return;
    const r = section.getBoundingClientRect();
    if (r.bottom < 100 || r.top > window.innerHeight - 100) return;
    if (e.key === 'ArrowRight') go(Math.round(target) + 1);
    if (e.key === 'ArrowLeft') go(Math.round(target) - 1);
  });

  // Wheel travels through the space, but lets the page scroll at either end.
  let wheelAcc = 0;
  let wheelLock = 0;
  el.addEventListener(
    'wheel',
    (e) => {
      const dir = Math.sign(e.deltaY || e.deltaX);
      const atEnd = (dir > 0 && Math.round(target) >= last) || (dir < 0 && Math.round(target) <= 0);
      if (atEnd) return;
      e.preventDefault();
      if (performance.now() < wheelLock) return;
      wheelAcc += e.deltaY || e.deltaX;
      if (Math.abs(wheelAcc) > 40) {
        go(Math.round(target) + Math.sign(wheelAcc));
        wheelAcc = 0;
        wheelLock = performance.now() + 650;
      }
    },
    { passive: false },
  );

  // Drag to travel; click (no drag) on a pavilion to fly to it.
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hovered = null;
  const pick = (e) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(pickables)[0]?.object || null;
  };
  canvas.addEventListener('pointerdown', (e) => {
    dragging = { x: e.clientX, startU: u, moved: 0 };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragging) {
      const dx = e.clientX - dragging.x;
      dragging.moved = Math.max(dragging.moved, Math.abs(dx));
      target = THREE.MathUtils.clamp(dragging.startU - dx / Math.max(260, canvas.clientWidth * 0.35), 0, last);
      loop.wake(3000);
      return;
    }
    const hit = pick(e);
    if (hit !== hovered) {
      hovered = hit;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      loop.wake(600);
    }
  });
  const endDrag = (e) => {
    if (!dragging) return;
    if (dragging.moved < 5) {
      const hit = pick(e);
      if (hit) go(hit.userData.index);
    } else go(Math.round(target));
    dragging = null;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  autoResize(renderer, camera, el, (w) => {
    camera.fov = w < 760 ? 62 : 50;
    camera.updateProjectionMatrix();
    loop.wake(200);
  });

  const look = new THREE.Vector3();
  const loop = new Loop(el, (dt) => {
    time += dt;
    u = reducedMotion ? target : damp(u, target, dragging ? 10 : 3.2, dt);
    const t = last ? u / last : 0;
    camCurve.getPoint(t, camera.position);
    lookCurve.getPoint(t, look);
    camera.lookAt(look);

    const nearest = Math.round(u);
    if (nearest !== index) {
      index = nearest;
      showCard(index);
    }

    if (!reducedMotion) {
      floaters.forEach((f, i) => {
        f.rotation.x = time * 0.6 + i;
        f.rotation.y = time * 0.8 + i;
        f.position.y = 3.9 + Math.sin(time * 1.5 + i) * 0.15;
      });
      dust.rotation.y = Math.sin(time * 0.05) * 0.05;
    }
    pickables.forEach((p) => {
      const s = p === hovered ? 1.04 : 1;
      p.scale.setScalar(damp(p.scale.x, s, 8, dt));
    });

    renderer.render(scene, camera);
    return Math.abs(u - target) > 0.0005 || !!dragging;
  });
  loop.wake(reducedMotion ? 50 : 4000);
}
