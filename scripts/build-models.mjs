// Builds the product models in src/models/products.js and writes them as
// Draco-compressed, quantised GLB files to public/models/*.glb.
//
//   npm run models
//
// Part metadata (part / role / explode) is stored as glTF node "extras", which
// GLTFLoader exposes as object.userData at runtime.

import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRDracoMeshCompression, KHRMaterialsEmissiveStrength } from '@gltf-transform/extensions';
import { dedup, draco, weld, prune } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { BUILDERS } from '../src/models/products.js';

const OUT = resolve(import.meta.dirname, '../public/models');
mkdirSync(OUT, { recursive: true });

const ROLE_PBR = {
  shell: { color: '#f6b500', metal: 0, rough: 0.35 },
  accent: { color: '#d93025', metal: 0, rough: 0.4 },
  dark: { color: '#1d2430', metal: 0, rough: 0.8 },
  metal: { color: '#c9ced6', metal: 1, rough: 0.28 },
  glass: { color: '#bfe3ff', metal: 0, rough: 0.05, alpha: 0.35 },
  screen: { color: '#0b1a12', metal: 0, rough: 0.2, emissive: [0.05, 0.6, 0.3] },
  led: { color: '#ff3b30', metal: 0, rough: 0.3, emissive: [1, 0.15, 0.1] },
  decal: { color: '#ffffff', metal: 0, rough: 0.5, alpha: 0.0 },
  label: { color: '#ffffff', metal: 0, rough: 0.6 },
  blue: { color: '#086ad8', metal: 0, rough: 0.35 },
  copper: { color: '#c27a4a', metal: 1, rough: 0.35 },
  heat: { color: '#ff6a13', metal: 0, rough: 0.4, emissive: [1, 0.25, 0.02] },
  uv: { color: '#8f6bff', metal: 0, rough: 0.2, emissive: [0.45, 0.25, 1] },
  filter: { color: '#eef3fa', metal: 0, rough: 0.5 },
};

const srgbToLinear = (hex) => {
  const c = new THREE.Color(hex); // three converts hex (sRGB) to linear working space
  return [c.r, c.g, c.b];
};

async function build(name, builder) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene(name);
  const materials = {};

  const material = (role) => {
    if (materials[role]) return materials[role];
    const p = ROLE_PBR[role];
    const m = doc
      .createMaterial(role)
      .setBaseColorFactor([...srgbToLinear(p.color), p.alpha ?? 1])
      .setMetallicFactor(p.metal)
      .setRoughnessFactor(p.rough)
      .setDoubleSided(role === 'glass' || role === 'decal' || role === 'label');
    if (p.alpha !== undefined) m.setAlphaMode('BLEND');
    if (p.emissive) m.setEmissiveFactor(p.emissive);
    return (materials[role] = m);
  };

  const group = builder();
  group.updateMatrixWorld(true);

  group.traverse((obj) => {
    if (!obj.isMesh) return;
    const geo = obj.geometry.clone().applyMatrix4(obj.matrixWorld);
    if (!geo.attributes.normal) geo.computeVertexNormals();

    const prim = doc
      .createPrimitive()
      .setMaterial(material(obj.userData.role))
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(geo.attributes.position.array)).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(geo.attributes.normal.array)).setBuffer(buffer));
    if (geo.attributes.uv) {
      prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(geo.attributes.uv.array)).setBuffer(buffer));
    }
    if (geo.index) {
      prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(geo.index.array)).setBuffer(buffer));
    }
    const mesh = doc.createMesh(obj.name).addPrimitive(prim);
    const node = doc.createNode(obj.name).setMesh(mesh).setExtras({ ...obj.userData });
    scene.addChild(node);
  });

  doc.createExtension(KHRMaterialsEmissiveStrength);
  doc.createExtension(KHRDracoMeshCompression).setRequired(true);

  await doc.transform(weld(), dedup(), prune({ keepAttributes: true }), draco({ method: 'edgebreaker', quantizePosition: 14, quantizeNormal: 10 }));

  const io = new NodeIO()
    .registerExtensions([KHRDracoMeshCompression, KHRMaterialsEmissiveStrength])
    .registerDependencies({
      'draco3d.encoder': await draco3d.createEncoderModule(),
      'draco3d.decoder': await draco3d.createDecoderModule(),
    });

  const file = resolve(OUT, `${name}.glb`);
  const bytes = await io.writeBinary(doc);
  await io.write(file, doc);
  console.log(`  ${name}.glb  ${(bytes.byteLength / 1024).toFixed(1)} KB (Draco)`);
}

console.log('Building product models →', OUT);
for (const [name, builder] of Object.entries(BUILDERS)) await build(name, builder);
