// Run against two clean worktrees. Each bundle uses the actual label code and
// geometry from that checkout, after a warm-up outside the timed samples.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildSync } = require('esbuild');
const [base, candidate, output] = process.argv.slice(2);
if (!base || !candidate || !output) throw Error('Expected base worktree, candidate worktree and output JSON');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'map-labels-'));
try {
  const variants = Object.entries({ base, candidate }).map(([version, checkout]) => {
    const outfile = path.join(temp, version + '.cjs');
    buildSync({
      stdin: {
        contents: `
      export { OFFICIAL_REFERENCE_DATA as model } from './src/features/commercial-map/data/officialReference2026';
      export { prepareTerritorialOrientation as prepare } from './src/features/commercial-map/utils/territorialOrientation';
    `,
        resolveDir: path.resolve(checkout),
      },
      bundle: true,
      platform: 'node',
      outfile,
    });
    return { version, ...require(outfile) };
  });
  const result = { environment: 'Node CPU only, official synthetic geometry', runtime: process.version, rows: [] };
  let expected;
  for (let round = 0; round <= 10; round++) {
    for (const { version, model, prepare } of round % 2 ? variants.slice().reverse() : variants) {
      const t = performance.now(),
        labels = prepare(model.entities, model.lots),
        ms = performance.now() - t;
      expected ??= labels;
      assert.equal(labels.length, expected.length);
      labels.forEach((label, i) => {
        assert.equal(label.id, expected[i].id);
        assert(Math.hypot(label.anchor[0] - expected[i].anchor[0], label.anchor[1] - expected[i].anchor[1]) < 1e-8);
        assert(Math.abs(label.clearance - expected[i].clearance) < 1e-8);
      });
      if (round) result.rows.push({ round, version, labels: labels.length, ms });
    }
  }
  fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
