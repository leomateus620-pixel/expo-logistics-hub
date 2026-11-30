const { launch, context } = require('./browser-common.cjs');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const out = process.env.SURFACE_RESULTS || 'docs/validation/public-park';
const views = [
  [
    'exporural',
    [37, -23],
    38,
    [
      ['passagem-02', 33.55, -16],
      ['johan', 40, -26.75],
      ['bessel', 40, -20.2],
      ['passagem-leste', 46.95, -28.3],
    ],
  ],
  [
    'benvenuto',
    [-18, 24],
    43,
    [
      ['avenida', -20, 26.7],
      ['fachada', -19.2, 15.5],
      ['via', -7, 26.7],
    ],
  ],
  [
    'nacoes',
    [34, 36],
    29,
    [
      ['praca', 34.58, 35.3],
      ['pavilhao-C5', 29.1, 31.55],
      ['pavilhao-C8', 28.52, 38.8],
      ['pavilhao-B29', 28.5, 42.76],
    ],
  ],
];
(async () => {
  const browser = await launch();
  try {
    for (const [name, url, ready] of [
      [
        'parque',
        process.env.PARK_SURFACE_URL || 'http://mapafenasoja.com:56333/parque-completo',
        '.park-scene[data-ready=true] canvas',
      ],
      [
        'gestao',
        'http://127.0.0.1:56331/__dev/commercial-map-rendering?persistedStage=1&exporural2028=1&benvenutoQa=1',
        'canvas[data-commercial-map-ready=true]',
      ],
      [
        'dedicado',
        'http://mapafenasoja.com:56330/areas/exporural/synthetic-fixture-reference-only',
        'canvas[data-commercial-map-ready=true]',
      ],
    ]) {
      let c = await context(browser);
      let p = await c.newPage();
      await p.goto(url);
      await p.locator(ready).waitFor({ timeout: 95000 });
      await p.waitForFunction(() => window.qaRoot()?.controls);
      let res = {};
      for (const [part, [x, z], d, points] of views) {
        await p.evaluate(
          ([x, z, d]) => {
            const s = window.qaRoot();
            s.controls.target.set(x, 0, z);
            s.camera.position.set(x + d * 0.05, d * 0.72, z + d * 0.65);
            s.camera.zoom = 1;
            s.camera.fov = 38;
            s.camera.clearViewOffset();
            s.camera.updateProjectionMatrix();
            s.controls.update();
            s.invalidate();
          },
          [x, z, d],
        );
        await p.waitForTimeout(1000);
        res[part] = await p.evaluate((points) => {
          const s = window.qaRoot(),
            objects = [];
          s.scene.updateMatrixWorld(true);
          s.scene.traverseVisible((o) => {
            if (o.isMesh && !o.isLineSegments2 && !o.isLine2 && o.material && s.camera.layers.test(o.layers))
              objects.push(o);
          });
          return Object.fromEntries(
            points.map(([label, x, z]) => {
              const ray = new s.raycaster.constructor();
              ray.camera = s.camera;
              ray.layers.enableAll();
              ray.ray.origin.set(x, 100, z);
              ray.ray.direction.set(0, -1, 0);
              const hits = [];
              for (const o of objects) {
                const ints = [];
                Object.getPrototypeOf(o).raycast.call(o, ray, ints);
                for (const h of ints) {
                  let a = o,
                    ns = [];
                  while (a) {
                    if (a.name) ns.push(a.name);
                    a = a.parent;
                  }
                  const m = Array.isArray(o.material) ? o.material[h.face?.materialIndex ?? 0] : o.material;
                  if (m.visible && m.opacity > 0.05)
                    hits.push({
                      y: +h.point.y.toFixed(3),
                      n: ns.slice(0, 5).join('/'),
                      t: m.name || m.map?.name || m.type,
                      c: m.color?.getHexString(),
                      a: m.opacity,
                      depth: m.depthTest,
                      write: m.depthWrite,
                      order: o.renderOrder,
                    });
                }
              }
              hits.sort((a, b) => b.y - a.y);
              return [label, hits.filter((e, i) => !i || e.y !== hits[i - 1].y || e.n !== hits[i - 1].n).slice(0, 10)];
            }),
          );
        }, points);
        await p.screenshot({ path: out + '/superficie-' + name + '-' + part + '.jpg', type: 'jpeg', quality: 83 });
      }
      if (name === 'parque') {
        for (const hits of Object.values(res.exporural)) {
          const surface = hits.find((hit) => !hit.n.includes('world-labels'));
          assert.ok(surface && Math.abs(surface.y - 0.032) < 0.007, 'Pavimento na cota oficial ' + JSON.stringify(hits));
          assert.ok(!hits.some((h) => h.c === '657f3f'), 'Contorno rural sem placa opaca');
        }
        assert.ok(res.nacoes.praca[0].n.includes('nations-context'), 'Pavimentação da praça presente');
        assert.ok(res.benvenuto.via[0].n.includes('park-access-asphalt'), 'Asfalto da avenida presente');
        assert.ok(res.benvenuto.fachada[0].y > 1, 'Cobertura acima do solo');
        fs.writeFileSync(out + '/superficies.json', JSON.stringify(res, null, 2) + '\n');
      }
      if (name === 'dedicado')
        assert.ok(res.nacoes.praca[0].n.includes('nations-context'), 'Praça presente também no contexto dedicado');
      await c.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
