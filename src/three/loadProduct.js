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
    label: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, side: THREE.DoubleSide }),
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

// Canvas texture for extinguisher instruction label.
export function makeLabelTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#262626';
  g.font = '800 64px Satoshi, Arial, sans-serif';
  g.textAlign = 'center';
  g.fillText('FIRE EXTINGUISHER', 768, 110);
  g.font = '600 34px Satoshi, Arial, sans-serif';
  g.fillText('ABC DRY POWDER · 6 KG', 768, 165);
  g.fillStyle = '#086ad8';
  g.fillRect(560, 190, 416, 10);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.offset.x = 0.75; // centre the text block (u=0.75) on the front of the cylinder (u=0)
  return tex;
}
