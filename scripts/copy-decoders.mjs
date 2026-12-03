// Copies the Draco (geometry) and Basis/KTX2 (texture) decoders that ship with
// three.js into /public so the loaders can fetch them at runtime.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const libs = resolve(root, 'node_modules/three/examples/jsm/libs');

for (const [from, to, files] of [
  ['draco/gltf', 'draco', ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']],
  ['basis', 'basis', ['basis_transcoder.js', 'basis_transcoder.wasm']],
]) {
  const dest = resolve(root, 'public', to);
  if (!existsSync(dest)) mkdirSync(dest, { recursive: true });
  for (const f of files) cpSync(resolve(libs, from, f), resolve(dest, f));
}
console.log('decoders copied to public/draco and public/basis');
