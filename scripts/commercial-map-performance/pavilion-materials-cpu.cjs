// Isolated CPU cost and texel identity. Canvas creation, GPU upload and network are excluded.
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');

const base = process.argv[2] || '4b971b9a';
const source = 'src/features/commercial-map/components/canvas/pavilions/PavilionArchitectureMaterials.ts';
function loadFactory(contents) {
  const module = { exports: {} };
  const { outputFiles } = buildSync({
    stdin: { contents, resolveDir: path.dirname(path.resolve(source)), loader: 'ts' },
    bundle: true, write: false, platform: 'node', format: 'cjs', external: ['react', 'three'],
  });
  const document = { createElement() {
    const canvas = { getContext() { return {
      createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
      putImageData(image) { canvas.pixels = image.data; },
    }; } };
    return canvas;
  } };
  new Function('module', 'require', 'document', outputFiles[0].text)(module, require, document);
  return module.exports.createPavilionArchitectureTexture;
}
const factories = [
  loadFactory(execFileSync('git', ['show', base + ':' + source], { encoding: 'utf8' })),
  loadFactory(readFileSync(source, 'utf8')),
];
const surfaces = ['paint', 'brick', 'zinc', 'siding'];
function makeTiles(index) {
  return surfaces.map(surface => factories[index](surface));
}
function hashes(index) {
  return makeTiles(index).map(texture => createHash('sha256').update(texture.image.pixels).digest('hex'));
}
const expected = hashes(0);
const actual = hashes(1);
const samples = [[], []];
for (let round = 0; round < 12; round++) {
  for (const index of round % 2 ? [1, 0] : [0, 1]) {
    const start = performance.now();
    makeTiles(index);
    samples[index].push(Number((performance.now() - start).toFixed(2)));
  }
}
const equal = expected.every((hash, i) => hash === actual[i]);
console.log(JSON.stringify({ base, runtime: process.version, surfaces, equal, expected, actual, samples }, null, 2));
if (!equal) process.exitCode = 1;
