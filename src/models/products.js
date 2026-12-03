// Procedural product models.
//
// Each product is a THREE.Group of named parts. Every mesh carries:
//   userData.part    – human readable part name (shown in the UI)
//   userData.role    – material role: shell | accent | dark | metal | glass | screen | led | decal | label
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

/* ----------------------------------------------------------- extinguisher */
export function buildExtinguisher() {
  const g = new THREE.Group();
  g.name = 'extinguisher';

  const R = 0.46;
  const profile = [];
  profile.push(new THREE.Vector2(0, -1.0));
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    profile.push(new THREE.Vector2(R - 0.08 + Math.sin(a) * 0.08, -0.92 - Math.cos(a) * 0.08));
  }
  profile.push(new THREE.Vector2(R, 0.7));
  for (let i = 1; i <= 16; i++) {
    const a = (i / 16) * (Math.PI / 2);
    profile.push(new THREE.Vector2(Math.cos(a) * R, 0.7 + Math.sin(a) * R * 0.75));
  }
  g.add(part(new THREE.LatheGeometry(profile, 64), 'Cylinder Body', 'shell', [0, 0, 0]));

  g.add(
    part(new THREE.CylinderGeometry(R + 0.006, R + 0.006, 0.7, 64, 1, true), 'Instruction Label', 'label', [0, 0, 0.55], (m) => {
      m.position.y = -0.05;
    }),
  );

  g.add(
    part(new THREE.CylinderGeometry(R + 0.03, R + 0.03, 0.12, 64), 'Base Ring', 'dark', [0, -0.6, 0], (m) => {
      m.position.y = -0.97;
    }),
  );

  // Valve neck
  g.add(
    part(new THREE.CylinderGeometry(0.11, 0.14, 0.26, 32), 'Valve Assembly', 'metal', [0, 0.7, 0], (m) => {
      m.position.y = 1.15;
    }),
  );
  g.add(
    part(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 6), 'Valve Assembly', 'metal', [0, 0.7, 0], (m) => {
      m.position.y = 1.32;
    }),
  );

  // Carry handle + squeeze lever
  g.add(
    part(new THREE.BoxGeometry(0.1, 0.05, 0.75), 'Handle & Lever', 'dark', [0, 1.05, 0], (m) => {
      m.position.set(0, 1.4, -0.18);
      m.rotation.x = 0.1;
    }),
  );
  g.add(
    part(new THREE.BoxGeometry(0.1, 0.05, 0.7), 'Handle & Lever', 'metal', [0, 1.25, 0], (m) => {
      m.position.set(0, 1.52, -0.12);
      m.rotation.x = -0.28;
    }),
  );

  // Safety pin + ring
  g.add(
    part(new THREE.TorusGeometry(0.09, 0.014, 10, 32), 'Safety Pin', 'shell', [-0.75, 0.9, 0], (m) => {
      m.position.set(-0.14, 1.42, 0.06);
      m.rotation.y = Math.PI / 2;
    }),
  );
  g.add(
    part(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), 'Safety Pin', 'metal', [-0.75, 0.9, 0], (m) => {
      m.position.set(-0.02, 1.42, 0.06);
      m.rotation.z = Math.PI / 2;
    }),
  );

  // Pressure gauge
  g.add(
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 32), 'Pressure Gauge', 'metal', [0, 0.6, 0.75], (m) => {
      m.rotation.x = Math.PI / 2;
      m.position.set(0, 1.2, 0.16);
    }),
  );
  g.add(
    part(new THREE.CircleGeometry(0.08, 32), 'Pressure Gauge', 'screen', [0, 0.6, 0.75], (m) => {
      m.position.set(0, 1.2, 0.188);
    }),
  );

  // Hose + nozzle
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.12, 1.2, 0),
    new THREE.Vector3(0.36, 1.12, 0.05),
    new THREE.Vector3(0.56, 0.7, 0.12),
    new THREE.Vector3(0.58, 0.0, 0.18),
    new THREE.Vector3(0.56, -0.5, 0.2),
  ]);
  g.add(part(new THREE.TubeGeometry(curve, 64, 0.04, 12, false), 'Discharge Hose', 'dark', [0.75, 0, 0]));
  g.add(
    part(new THREE.CylinderGeometry(0.045, 0.085, 0.3, 24), 'Nozzle', 'dark', [1.0, -0.4, 0], (m) => {
      m.position.set(0.56, -0.64, 0.2);
    }),
  );

  g.position.y = -0.2;
  return g;
}

/* ----------------------------------------------------------- gas detector */
export function buildDetector() {
  const g = new THREE.Group();
  g.name = 'detector';

  g.add(part(new RoundedBoxGeometry(1.1, 1.8, 0.42, 6, 0.16), 'Housing', 'shell', [0, 0, 0]));

  for (const s of [-1, 1]) {
    g.add(
      part(new RoundedBoxGeometry(0.16, 1.5, 0.5, 4, 0.07), 'Rubber Bumpers', 'dark', [s * 0.65, 0, 0], (m) => {
        m.position.x = s * 0.56;
      }),
    );
  }

  g.add(
    part(new RoundedBoxGeometry(0.82, 0.6, 0.04, 3, 0.02), 'Display', 'dark', [0, 0.1, 0.7], (m) => {
      m.position.set(0, 0.32, 0.215);
    }),
  );
  g.add(
    part(new THREE.PlaneGeometry(0.72, 0.5), 'Display', 'screen', [0, 0.1, 0.7], (m) => {
      m.position.set(0, 0.32, 0.237);
    }),
  );

  const bx = [-0.28, 0, 0.28];
  bx.forEach((x, i) =>
    g.add(
      part(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 28), 'Control Buttons', i === 1 ? 'accent' : 'dark', [0, -0.1, 0.95], (m) => {
        m.rotation.x = Math.PI / 2;
        m.position.set(x, -0.2, 0.22);
      }),
    ),
  );

  // Sensor grille (4 ports)
  [-0.27, -0.09, 0.09, 0.27].forEach((x) =>
    g.add(
      part(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 24), 'Sensor Array', 'metal', [0, -0.75, 0.55], (m) => {
        m.rotation.x = Math.PI / 2;
        m.position.set(x, -0.62, 0.215);
      }),
    ),
  );

  g.add(
    part(new RoundedBoxGeometry(0.7, 0.12, 0.3, 3, 0.05), 'Alarm LED Bar', 'led', [0, 0.85, 0], (m) => {
      m.position.set(0, 0.93, 0);
    }),
  );

  g.add(
    part(new RoundedBoxGeometry(0.4, 0.9, 0.06, 3, 0.03), 'Belt Clip', 'metal', [0, 0, -0.85], (m) => {
      m.position.set(0, 0.25, -0.24);
    }),
  );

  return g;
}

export const BUILDERS = {
  helmet: buildHelmet,
  extinguisher: buildExtinguisher,
  detector: buildDetector,
};
