// Procedural product models.
//
// Each product is a THREE.Group of named parts. Every mesh carries:
//   userData.part    – human readable part name (shown in the UI)
//   userData.role    – material role: shell | accent | blue | dark | metal | copper | glass |
//                      screen | led | heat | uv | filter | decal | label
//   userData.explode – [x, y, z] offset used by the exploded view
//
// scripts/build-models.mjs exports these to Draco-compressed GLB files in
// /public/models. At runtime the site loads the GLB and only falls back to
// building them here if the file is missing. Swap in real CAD/photogrammetry
// GLBs later by keeping the same `part / role / explode` extras.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const BASE_COLORS = {
  shell: '#f6b500',
  accent: '#d93025',
  dark: '#1d2430',
  metal: '#c9ced6',
  glass: '#bfe3ff',
  screen: '#0b1a12',
  led: '#ff3b30',
  decal: '#ffffff',
  label: '#ffffff',
  blue: '#086ad8',
  copper: '#c27a4a',
  heat: '#ff6a13',
  uv: '#8f6bff',
  filter: '#eef3fa',
};

function part(geometry, name, role, explode = [0, 0, 0], transform) {
  const mat = new THREE.MeshStandardMaterial({ color: BASE_COLORS[role] ?? '#cccccc' });
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.name = name.replace(/\s+/g, '_');
  if (transform) transform(mesh);
  mesh.userData = { part: name, role, explode };
  return mesh;
}

/* ------------------------------------------------------------------ helmet */
export function buildHelmet() {
  const g = new THREE.Group();
  g.name = 'helmet';
  const S = new THREE.Vector3(1, 0.82, 1.15);

  // Shell dome
  g.add(
    part(new THREE.SphereGeometry(1, 72, 36, 0, Math.PI * 2, 0, Math.PI / 2), 'Shell', 'shell', [0, 0.55, 0], (m) =>
      m.scale.copy(S),
    ),
  );

  // Center ridge (front → back)
  g.add(
    part(new THREE.TorusGeometry(1.0, 0.055, 12, 64, Math.PI), 'Shell', 'shell', [0, 0.55, 0], (m) => {
      m.rotation.y = Math.PI / 2;
      m.scale.copy(S);
    }),
  );
  // Side ribs
  for (const s of [-1, 1]) {
    g.add(
      part(new THREE.TorusGeometry(1.0, 0.03, 8, 64, Math.PI), 'Shell', 'shell', [0, 0.55, 0], (m) => {
        m.rotation.y = Math.PI / 2;
        m.rotation.z = s * 0.32;
        m.scale.copy(S);
      }),
    );
  }

  // Brim with forward peak
  const outer = new THREE.Shape();
  outer.absellipse(0, -0.16, 1.13, 1.42, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, 0.985, 1.13, 0, Math.PI * 2, true);
  outer.holes.push(hole);
  g.add(
    part(
      new THREE.ExtrudeGeometry(outer, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 72 }),
      'Brim',
      'shell',
      [0, 0.25, 0.15],
      (m) => {
        m.rotation.x = -Math.PI / 2;
        m.position.y = -0.02;
      },
    ),
  );

  // Logo decal patch on the front of the shell (texture applied at runtime)
  g.add(
    part(new THREE.SphereGeometry(1, 40, 20, Math.PI / 2 - 0.55, 1.1, 0.78, 0.55), 'Logo Badge', 'decal', [0, 0.55, 0.25], (m) =>
      m.scale.copy(S).multiplyScalar(1.006),
    ),
  );

  // Suspension headband + crown straps
  g.add(
    part(new THREE.TorusGeometry(1, 0.035, 10, 72), 'Suspension Harness', 'dark', [0, -0.85, 0], (m) => {
      m.rotation.x = Math.PI / 2;
      m.scale.set(0.86, 1.02, 1);
      m.position.y = 0.08;
    }),
  );
  for (const r of [0, Math.PI / 2]) {
    g.add(
      part(new THREE.TorusGeometry(0.8, 0.025, 8, 48, Math.PI), 'Suspension Harness', 'dark', [0, -0.85, 0], (m) => {
        m.rotation.y = r;
        m.scale.set(1.04, 0.72, 1.18);
        m.position.y = 0.08;
      }),
    );
  }

  // Ratchet adjuster
  g.add(
    part(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 32), 'Ratchet Adjuster', 'accent', [0, -0.5, -0.85], (m) => {
      m.rotation.x = Math.PI / 2;
      m.position.set(0, -0.08, -1.08);
    }),
  );

  // Face visor
  g.add(
    part(new THREE.CylinderGeometry(1.16, 1.1, 0.72, 56, 1, true, -1.0, 2.0), 'Face Visor', 'glass', [0, -0.2, 1.1], (m) => {
      m.scale.set(1, 1, 1.12);
      m.position.set(0, -0.4, 0.02);
    }),
  );

  // Ear muffs (cups + arms)
  for (const s of [-1, 1]) {
    g.add(
      part(new THREE.CylinderGeometry(0.26, 0.24, 0.16, 36), 'Ear Muffs', 'accent', [s * 0.9, -0.2, 0], (m) => {
        m.rotation.z = Math.PI / 2;
        m.position.set(s * 1.05, -0.38, 0);
      }),
    );
    g.add(
      part(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 36), 'Ear Muffs', 'dark', [s * 0.9, -0.2, 0], (m) => {
        m.rotation.z = Math.PI / 2;
        m.position.set(s * 0.95, -0.38, 0);
      }),
    );
    g.add(
      part(new THREE.BoxGeometry(0.05, 0.42, 0.07), 'Ear Muffs', 'metal', [s * 0.9, -0.2, 0], (m) => {
        m.position.set(s * 1.08, -0.12, 0);
      }),
    );
  }

  // Chin strap
  g.add(
    part(new THREE.TorusGeometry(0.9, 0.02, 8, 48, Math.PI), 'Chin Strap', 'dark', [0, -1.0, 0.2], (m) => {
      m.rotation.z = Math.PI;
      m.scale.set(1.05, 1.05, 1);
      m.position.y = -0.1;
      m.rotation.y = 0.15;
    }),
  );

  return g;
}

/* -------------------------------------------------------- RO water purifier */
export function buildPurifier() {
  const g = new THREE.Group();
  g.name = 'purifier';
  const W = 1.0;
  const H = 1.5;
  const D = 0.42;

  g.add(part(new RoundedBoxGeometry(W, H, D, 6, 0.1), 'Cabinet', 'shell', [0, 0, -1.0]));
  g.add(
    part(new RoundedBoxGeometry(W + 0.02, 0.14, D + 0.02, 4, 0.06), 'Top Cover', 'blue', [0, 0.9, 0], (m) => {
      m.position.y = H / 2 - 0.05;
    }),
  );
  g.add(
    part(new RoundedBoxGeometry(0.86, 1.08, 0.04, 4, 0.02), 'Front Panel', 'dark', [0, 0, 0.9], (m) => {
      m.position.set(0, 0.02, D / 2 + 0.01);
    }),
  );
  g.add(
    part(new THREE.PlaneGeometry(0.42, 0.16), 'Smart Display', 'screen', [0, 0.1, 1.15], (m) => {
      m.position.set(0, 0.36, D / 2 + 0.035);
    }),
  );
  [-0.12, 0, 0.12].forEach((x) =>
    g.add(
      part(new THREE.CircleGeometry(0.022, 16), 'Smart Display', 'led', [0, 0.1, 1.15], (m) => {
        m.position.set(x, 0.2, D / 2 + 0.035);
      }),
    ),
  );

  // Faucet
  const tap = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.5, D / 2),
    new THREE.Vector3(0, -0.5, D / 2 + 0.18),
    new THREE.Vector3(0, -0.56, D / 2 + 0.3),
    new THREE.Vector3(0, -0.66, D / 2 + 0.32),
  ]);
  g.add(part(new THREE.TubeGeometry(tap, 32, 0.035, 12, false), 'Faucet', 'metal', [0, -0.35, 1.1]));
  g.add(
    part(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 20), 'Faucet', 'metal', [0, -0.35, 1.1], (m) => {
      m.rotation.x = Math.PI / 2;
      m.position.set(0, -0.5, D / 2 + 0.02);
    }),
  );

  // Purification stages inside the cabinet
  const cartridge = (name, role, x, explode) =>
    g.add(
      part(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 28), name, role, explode, (m) => {
        m.position.set(x, -0.08, 0);
      }),
    );
  cartridge('Sediment Filter', 'filter', -0.32, [-0.55, 0, 0.35]);
  cartridge('Carbon Filter', 'filter', -0.11, [-0.25, 0, 0.55]);
  cartridge('UF Cartridge', 'filter', 0.32, [0.55, 0, 0.35]);
  g.add(
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.78, 28), 'RO Membrane', 'blue', [0, 0.55, 0.45], (m) => {
      m.rotation.z = Math.PI / 2;
      m.position.set(0, 0.5, 0);
    }),
  );
  g.add(
    part(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 16), 'UV Lamp', 'uv', [0.3, 0, 0.6], (m) => {
      m.position.set(0.11, -0.08, 0);
    }),
  );
  g.add(
    part(new THREE.BoxGeometry(0.7, 0.08, 0.05), 'Wall Bracket', 'metal', [0, 0, -1.6], (m) => {
      m.position.set(0, 0.45, -D / 2 - 0.03);
    }),
  );
  return g;
}

/* ------------------------------------------------------- storage water heater */
function capsule(r, h, seg = 64) {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const a = -Math.PI / 2 + (i / 16) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(a) * r, -h / 2 + r * 0.6 + Math.sin(a) * r * 0.6));
  }
  for (let i = 1; i <= 16; i++) {
    const a = (i / 16) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.cos(a) * r, h / 2 - r * 0.6 + Math.sin(a) * r * 0.6));
  }
  return new THREE.LatheGeometry(pts, seg);
}

export function buildHeater() {
  const g = new THREE.Group();
  g.name = 'heater';

  g.add(part(capsule(0.55, 1.6), 'Outer Body', 'shell', [0, 0, -1.2]));
  g.add(part(capsule(0.46, 1.42), 'Inner Tank', 'copper', [0, 0, 0]));

  // Front control panel strip (brand label texture applied at runtime)
  g.add(
    part(new THREE.CylinderGeometry(0.556, 0.556, 0.5, 48, 1, true, -0.55, 1.1), 'Control Panel', 'label', [0, 0, 0.9], (m) => {
      m.position.y = 0.2;
    }),
  );
  g.add(
    part(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 28), 'Thermostat Knob', 'dark', [0, 0, 1.2], (m) => {
      m.rotation.x = Math.PI / 2;
      m.position.set(0.16, 0.06, 0.57);
    }),
  );
  g.add(
    part(new THREE.SphereGeometry(0.025, 16, 12), 'Thermostat Knob', 'led', [0, 0, 1.2], (m) => {
      m.position.set(-0.16, 0.06, 0.56);
    }),
  );

  // Heating element (helix)
  const helix = [];
  for (let i = 0; i <= 120; i++) {
    const t = i / 120;
    helix.push(new THREE.Vector3(Math.cos(t * Math.PI * 10) * 0.1, -0.55 + t * 0.7, Math.sin(t * Math.PI * 10) * 0.1));
  }
  g.add(part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix), 240, 0.018, 8, false), 'Heating Element', 'heat', [0.95, 0, 0.3]));
  g.add(
    part(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 12), 'Magnesium Anode', 'metal', [-0.95, 0, 0.3], (m) => {
      m.position.set(-0.22, -0.3, 0);
    }),
  );

  // Inlet / outlet
  for (const [x, role, name] of [
    [-0.18, 'blue', 'Cold Inlet'],
    [0.18, 'accent', 'Hot Outlet'],
  ]) {
    g.add(
      part(new THREE.CylinderGeometry(0.035, 0.035, 0.4, 16), name, 'metal', [0, -0.7, 0], (m) => {
        m.position.set(x, -0.98, 0);
      }),
    );
    g.add(
      part(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 16), name, role, [0, -0.7, 0], (m) => {
        m.position.set(x, -1.15, 0);
      }),
    );
  }
  g.add(
    part(new THREE.BoxGeometry(0.5, 0.12, 0.06), 'Wall Bracket', 'metal', [0, 0, -1.8], (m) => {
      m.position.set(0, 0.45, -0.57);
    }),
  );
  return g;
}

/* ------------------------------------------------------ pressure booster pump */
export function buildPump() {
  const g = new THREE.Group();
  g.name = 'pump';

  // Motor along X with cooling ribs
  g.add(
    part(new THREE.CylinderGeometry(0.34, 0.34, 0.95, 48), 'Motor', 'shell', [0, 0, 0], (m) => {
      m.rotation.z = Math.PI / 2;
      m.position.set(0.2, 0, 0);
    }),
  );
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.add(
      part(new THREE.BoxGeometry(0.85, 0.04, 0.05), 'Motor', 'shell', [0, 0, 0], (m) => {
        m.position.set(0.2, Math.cos(a) * 0.35, Math.sin(a) * 0.35);
        m.rotation.x = a;
      }),
    );
  }
  g.add(
    part(new THREE.CylinderGeometry(0.33, 0.33, 0.14, 48), 'Fan Cover', 'dark', [0.75, 0, 0], (m) => {
      m.rotation.z = Math.PI / 2;
      m.position.set(0.74, 0, 0);
    }),
  );

  // Stainless pump head + ports
  g.add(
    part(new THREE.CylinderGeometry(0.28, 0.3, 0.42, 48), 'Pump Head', 'metal', [-0.8, 0, 0], (m) => {
      m.rotation.z = Math.PI / 2;
      m.position.set(-0.48, 0, 0);
    }),
  );
  g.add(
    part(new THREE.CylinderGeometry(0.07, 0.07, 0.35, 24), 'Inlet Port', 'metal', [-1.35, 0, 0], (m) => {
      m.rotation.z = Math.PI / 2;
      m.position.set(-0.85, -0.05, 0);
    }),
  );
  g.add(
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 24), 'Inlet Port', 'blue', [-1.35, 0, 0], (m) => {
      m.rotation.z = Math.PI / 2;
      m.position.set(-1.03, -0.05, 0);
    }),
  );
  g.add(
    part(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 24), 'Outlet Port', 'metal', [0, 0.9, 0], (m) => {
      m.position.set(-0.48, 0.42, 0);
    }),
  );

  // Pressure tank
  const tank = [];
  for (let i = 0; i <= 24; i++) {
    const a = -Math.PI / 2 + (i / 24) * Math.PI;
    tank.push(new THREE.Vector2(Math.cos(a) * 0.3, Math.sin(a) * 0.45 + (a > 0 ? 0.12 : -0.12)));
  }
  g.add(
    part(new THREE.LatheGeometry(tank, 48), 'Pressure Tank', 'blue', [0, 0.2, -1.0], (m) => {
      m.position.set(-0.05, 0.25, -0.62);
    }),
  );
  g.add(
    part(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 16), 'Pressure Tank', 'metal', [0, 0.2, -1.0], (m) => {
      m.rotation.x = Math.PI / 2;
      m.position.set(-0.48, 0.2, -0.36);
    }),
  );

  // Smart controller
  g.add(
    part(new RoundedBoxGeometry(0.46, 0.18, 0.32, 3, 0.04), 'Smart Controller', 'dark', [0, 0.85, 0.2], (m) => {
      m.position.set(0.2, 0.42, 0);
    }),
  );
  g.add(
    part(new THREE.PlaneGeometry(0.2, 0.08), 'Smart Controller', 'screen', [0, 0.85, 0.2], (m) => {
      m.position.set(0.12, 0.42, 0.162);
    }),
  );

  g.add(
    part(new RoundedBoxGeometry(1.7, 0.08, 0.7, 3, 0.03), 'Base Frame', 'dark', [0, -0.6, 0], (m) => {
      m.position.set(0, -0.42, -0.15);
    }),
  );
  [-0.48, 0.2].forEach((x) =>
    g.add(
      part(new THREE.BoxGeometry(0.1, 0.12, 0.4), 'Base Frame', 'dark', [0, -0.6, 0], (m) => {
        m.position.set(x, -0.33, 0);
      }),
    ),
  );
  return g;
}

export const BUILDERS = {
  purifier: buildPurifier,
  heater: buildHeater,
  pump: buildPump,
  helmet: buildHelmet,
};
