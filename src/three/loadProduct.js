// Loads a product GLB (Draco geometry, KTX2/Basis textures supported) and
// upgrades its materials for the configurator. Falls back to the procedural
// model if the GLB can't be fetched.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { BUILDERS } from '../models/products.js';
import { lowPower } from '../lib/perf.js';

const BASE = import.meta.env.BASE_URL;
let gltfLoader;

function getLoader(renderer) {
  if (gltfLoader) return gltfLoader;
  // three r187+ bundles the Draco and Basis decoders and resolves them via import.meta.url,
  // so Vite emits them as hashed assets that are only fetched on first use.
  const draco = new DRACOLoader();
  const ktx2 = new KTX2Loader().detectSupport(renderer);
  gltfLoader = new GLTFLoader().setDRACOLoader(draco).setKTX2Loader(ktx2);
  return gltfLoader;
}

const cache = new Map();

export async function loadProduct(name, renderer) {
  if (!cache.has(name)) {
    cache.set(
      name,
      getLoader(renderer)
        .loadAsync(`${BASE}models/${name}.glb`)
        .then((gltf) => gltf.scene)
        .catch((err) => {
          console.warn(`[3D] ${name}.glb unavailable, using procedural model`, err);
          return BUILDERS[name]();
        }),
    );
  }
  const source = await cache.get(name);
  const root = source.clone(true);
  return prepare(root);
}

// Shared physical materials per role so colour/finish changes are one assignment.
export function prepare(root) {
  const mats = {
    shell: new THREE.MeshPhysicalMaterial({ color: '#f6b500', roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    accent: new THREE.MeshPhysicalMaterial({ color: '#d93025', roughness: 0.45 }),
    dark: new THREE.MeshStandardMaterial({ color: '#1d2430', roughness: 0.85 }),
    metal: new THREE.MeshStandardMaterial({ color: '#c9ced6', metalness: 1, roughness: 0.28 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#d6eeff',
      metalness: 0,
      roughness: 0.04,
      transmission: lowPower ? 0 : 0.9, // transmission costs an extra render pass
      thickness: 0.05,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    screen: new THREE.MeshStandardMaterial({ color: '#06120c', emissive: '#19c37d', emissiveIntensity: 0.9, roughness: 0.2 }),
    led: new THREE.MeshStandardMaterial({ color: '#ff3b30', emissive: '#ff3b30', emissiveIntensity: 1.2, roughness: 0.3 }),
    decal: new THREE.MeshStandardMaterial({ transparent: true, opacity: 1, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }),
    label: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.45, side: THREE.DoubleSide }),
    blue: new THREE.MeshPhysicalMaterial({ color: '#086ad8', roughness: 0.3, clearcoat: 0.6 }),
    copper: new THREE.MeshStandardMaterial({ color: '#c27a4a', metalness: 1, roughness: 0.32 }),
    heat: new THREE.MeshStandardMaterial({ color: '#ff6a13', emissive: '#ff4d00', emissiveIntensity: 1.4, roughness: 0.4 }),
    uv: new THREE.MeshStandardMaterial({ color: '#b9a6ff', emissive: '#7c4dff', emissiveIntensity: 2, roughness: 0.2 }),
    filter: new THREE.MeshPhysicalMaterial({ color: '#eef3fa', roughness: 0.45, clearcoat: 0.4 }),
  };

  const parts = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const role = o.userData.role || 'shell';
    o.material = mats[role] || mats.shell;
    o.castShadow = role !== 'glass' && role !== 'decal';
    o.receiveShadow = true;
    o.userData.basePosition = o.position.clone();
    const name = o.userData.part || o.name;
    if (!parts.has(name)) parts.set(name, []);
    parts.get(name).push(o);
  });

  // Normalise size: fit into a ~2.4 unit tall box, centred.
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  const scale = 2.4 / Math.max(size.x, size.y, size.z);
  root.position.sub(center);
  wrap.add(root);
  wrap.scale.setScalar(scale);

  return { object: wrap, inner: root, materials: mats, parts };
}

// Apply exploded-view amount t (0..1) to every part.
export function setExplode(product, t) {
  product.inner.traverse((o) => {
    if (!o.isMesh || !o.userData.explode) return;
    const [x, y, z] = o.userData.explode;
    o.position.set(o.userData.basePosition.x + x * t, o.userData.basePosition.y + y * t, o.userData.basePosition.z + z * t);
  });
}

// Canvas texture for the helmet badge / custom company text.
export function makeBadgeTexture(text = 'VISA', color = '#086ad8') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  const t = (text || '').slice(0, 14).toUpperCase();
  if (t) {
    g.fillStyle = color;
    g.font = '800 150px Satoshi, "Segoe UI", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const w = Math.min(900, g.measureText(t).width);
    g.save();
    g.translate(512, 250);
    g.scale(w / Math.max(1, g.measureText(t).width), 1);
    g.fillText(t, 0, 0);
    g.restore();
    g.fillRect(512 - w / 2, 345, w, 14);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Canvas texture for the water heater's front control panel.
export function makeLabelTexture(capacity = '25 L') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 840;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 840);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#e9eef7');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 840);
  g.fillStyle = '#0a2a66';
  g.textAlign = 'center';
  g.font = '800 150px Satoshi, Arial, sans-serif';
  g.fillText('VISA', 512, 250);
  g.fillStyle = '#f7941d';
  g.fillRect(412, 290, 200, 14);
  g.fillStyle = '#5f6573';
  g.font = '600 52px Satoshi, Arial, sans-serif';
  g.fillText('STORAGE WATER HEATER', 512, 420);
  g.fillStyle = '#086ad8';
  g.font = '800 96px Satoshi, Arial, sans-serif';
  g.fillText(capacity, 512, 560);
  g.fillStyle = '#5f6573';
  g.font = '600 44px Satoshi, Arial, sans-serif';
  g.fillText('5 ★ ENERGY EFFICIENT', 512, 680);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
