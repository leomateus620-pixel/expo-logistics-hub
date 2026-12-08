// Synthetic CPU comparison on public reference geometry. No browser, GPU or backend.
const { build } = require('esbuild');
const { execFileSync } = require('node:child_process');
const { relative } = require('node:path');

const baseline = process.argv[2] || '4b971b9a';
const source = `
import { createHash } from 'node:crypto';
import { OFFICIAL_RENDERED_ENTITIES, OFFICIAL_REFERENCE_DATA } from './src/features/commercial-map/data/officialReference2026';
import { COMMERCIAL_MAP_TREES } from './src/features/commercial-map/data/commercialTrees';
import { buildPilotGroundAnchors } from './src/features/commercial-map/utils/vegetationPilot';
import { buildExporuralLandscape } from './src/features/commercial-map/utils/exporuralLandscape';
export function measure() {
  const start = performance.now();
  const anchors = buildPilotGroundAnchors(OFFICIAL_RENDERED_ENTITIES, COMMERCIAL_MAP_TREES);
  const afterAnchors = performance.now();
  const model = buildExporuralLandscape(OFFICIAL_REFERENCE_DATA.entities);
  const afterLandscape = performance.now();
  const hash = createHash('sha256');
  for (const geometry of Object.values(model)) {
    if (!geometry) continue;
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      hash.update(name);
      hash.update(Buffer.from(attribute.array.buffer, attribute.array.byteOffset, attribute.array.byteLength));
    }
    if (geometry.index) hash.update(Buffer.from(geometry.index.array.buffer, geometry.index.array.byteOffset, geometry.index.array.byteLength));
    geometry.dispose();
  }
  return { anchorsMs: afterAnchors - start, landscapeMs: afterLandscape - afterAnchors,
    trees: COMMERCIAL_MAP_TREES.length, anchors: anchors.length, meshHash: hash.digest('hex'),
    anchorsHash: createHash('sha256').update(JSON.stringify(anchors)).digest('hex') };
}`;

async function sampler(atBase) {
  const result = await build({
    stdin: { contents: source, resolveDir: process.cwd(), loader: 'ts' },
    bundle: true, write: false, format: 'cjs', platform: 'node',
    define: { 'import.meta.env.DEV': 'false' },
    plugins: atBase ? [{ name: 'baseline-layout', setup(context) {
      // Isolate only these algorithms. Both run the same fixture and dependencies.
      context.onLoad({ filter: /[/\\](commercialSiteEnvironment|vegetationPilot|exporuralLandscape)\.ts$/ }, ({ path }) => ({
        contents: execFileSync('git', ['show', baseline + ':' + relative(process.cwd(), path).replaceAll('\\', '/')], { encoding: 'utf8' }),
        loader: 'ts',
      }));
    } }] : [],
  });
  const module = { exports: {} };
  new Function('module', 'require', result.outputFiles[0].text)(module, require);
  return module.exports.measure;
}

async function main() {
  const [before, after] = await Promise.all([sampler(true), sampler(false)]);
  const report = { baseline, runtime: process.version, method: 'CPU sintética, mesma fixture de referência, processo Node, ordem alternada', fixture: {}, rounds: [] };
  for (let round = 0; round < 10; round++) {
    const rows = {};
    for (const [key, measure] of (round % 2 ? [['candidate', after], ['base', before]] : [['base', before], ['candidate', after]])) {
      const { anchorsMs, landscapeMs, ...fixture } = measure();
      if (round === 0 && key === 'base') report.fixture = fixture;
      if (JSON.stringify(report.fixture) !== JSON.stringify(fixture)) throw new Error('Vegetation anchors or mesh buffers differ');
      rows[key] = { anchorsMs: +anchorsMs.toFixed(2), landscapeMs: +landscapeMs.toFixed(2) };
    }
    report.rounds.push(rows);
  }
  console.log(JSON.stringify(report, null, 2));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
