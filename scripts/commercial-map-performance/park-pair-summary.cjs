// Extract only timings and renderer counters. No URLs, user records, tokens or page content.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const [input, out] = process.argv.slice(2);
if (!out) throw Error('Expected working directory (pairs/ and public-series.json) and report directory');
const read = (name) => JSON.parse(fs.readFileSync(input + '/' + name));
const round = (n) => (typeof n === 'number' ? Math.round(n * 100) / 100 : n);
const quantile = (nums, p) => {
  const v = [...nums].sort((a, b) => a - b);
  assert(v.length && v.every(Number.isFinite));
  const i = (v.length - 1) * p;
  return v[Math.floor(i)] * (1 - (i % 1)) + v[Math.ceil(i)] * (i % 1);
};
const med = (nums) => quantile(nums, 0.5);
const records = [];
function extract(route, pair, build, cache, a) {
  const mg = route === 'gestao',
    t = mg ? a.times : a.milestones;
  assert(t.valid && t.matrixDelta > 0);
  const perf = mg ? a.boot.summary : a.summary;
  const draw = mg ? a.final.runtime : a.complete;
  const pointer = t.pointer ?? t.firstPointer;
  const frames = mg ? a.orbit.intervalsMs : a.gestureIntervals;
  const event = (name) => a.boot?.events.find((e) => e.name === name);
  const beforeGesture = (name) => a.boot?.events.filter((e) => e.name === name && e.at <= t.gestureFrame);
  const attempts = beforeGesture('program-introspection');
  const shader = attempts?.at(-1)?.detail;
  if (mg) {
    assert.deepEqual(a.errors, []);
    assert.equal(shader.outcome, 'complete');
  }
  const sumWork = (events) => events?.reduce((sum, e) => sum + e.duration, 0);
  const upload = event('texture-upload:end')?.detail;
  const paving = event('appearance:asphalt:ready');
  const tasks = mg ? a.boot.longTasks.map((x) => [x.at, x.duration]) : a.longTasks;
  const complete = mg ? a.marks['secondary-hydration-complete'] : draw.at;
  const bytes = mg ? a.resources.filter((r) => r[2] <= t.gestureFrame).reduce((n, r) => n + r[4], 0) : t.readyBytes;
  assert(complete > t.gestureFrame && !draw.lost);
  const row = {
    route,
    pair,
    build,
    cache,
    tier: mg ? draw.qualityTier : a.tier,
    buffer: mg ? [draw.width, draw.height] : a.renderBuffer,
    dpr: mg ? draw.dpr : a.rendererDpr,
    matrixDelta: t.matrixDelta,
    ready: t.loaderClosed ?? t.ready,
    pointer,
    gesture: t.gestureFrame,
    response: t.gestureFrame - pointer,
    complete,
    refinement: complete - t.gestureFrame,
    sheet: mg ? t.sheetFrame - t.click : t.detailFrame - t.detailEnter,
    bytes,
    afterGestureBytes: mg ? undefined : a.resourceBytesAfterGesture,
    scriptBytes: mg ? undefined : a.throughGestureAssets.scripts.transferBytes,
    task: Math.max(0, ...tasks.filter(([at]) => at <= t.gestureFrame).map(([, ms]) => ms)),
    module: perf.rendererModuleMs,
    data: perf.dataMs,
    context: perf.webglContextMs,
    mount: perf.sceneMs,
    textureCpu: perf.proceduralTextureCpuMs,
    shader: perf.shaderDirectMs,
    programAttempts: attempts?.length,
    recoveries: beforeGesture('essential-scene:automatic-recovery')?.length,
    linkSubmission: sumWork(beforeGesture('program-submission')),
    introspection: sumWork(attempts),
    batches: shader?.batches,
    uploadSlices: upload?.slices,
    firstPrograms: shader?.programCount,
    upload: perf.textureUploadMs,
    uploadCpu: upload?.submittedMs,
    uploads: upload?.count,
    draw: perf.firstDrawMs,
    asphaltAt: paving?.at,
    asphaltDecode: paving?.detail.decodeMs,
    asphaltSubmit: paving?.detail.uploadSubmissionMs,
    ...Object.fromEntries(['calls', 'triangles', 'geometries', 'textures', 'programs'].map((k) => [k, draw[k]])),
    heap: draw.heapBytes / 1048576 || undefined,
    p50: med(frames),
    p95: quantile(frames, 0.95),
    p99: quantile(frames, 0.99),
    above50: frames.filter((x) => x > 50).length,
    above100: frames.filter((x) => x > 100).length,
    frames: frames.map(round),
  };
  records.push(Object.fromEntries(Object.entries(row).map(([k, v]) => [k, round(v)])));
}
for (let i = 1; i <= 10; i++)
  for (const build of ['base', 'candidate'])
    for (const cache of ['cold', 'warm']) {
      extract(
        'gestao',
        i,
        build,
        cache,
        read('pairs/' + i + '-' + build + '/' + (cache === 'cold' ? 'cold' : 'result') + '.json'),
      );
    }
const pub = read('public-series.json');
for (const a of pub.rows) extract('publico', a.round, a.build, a.cache, a);
assert.equal(records.length, 80);
const fmt = (n, dec = 1) => n.toLocaleString('pt-BR', { maximumFractionDigits: dec });
const lines = [
  '# Do acesso ao primeiro movimento',
  '',
  'Chrome ' +
    pub.browser +
    ' · MacBook Air M5 · WebGL2 ANGLE Metal · 1.366 × 768 · 60 Hz · DPR 1 · HIGH · Natural quente · 8/2 Mb/s · 35 ms. [Amostras individuais e intervalos](amostras.json).',
  '',
  'Cada bloco traz dez pares completos, em ordem alternada. Tempos em ms. As colunas mostram mediana [P25–P75] e p90 por interpolação linear. Δ é a mediana de candidata menos base dentro do mesmo par. Ganho é a razão entre medianas. Diferenças pequenas ou com sinal instável são inconclusivas.',
  '',
  'O primeiro gesto exige variação da matriz, controles e quadro novo com a cena liberada. A confirmação da ficha usa o quadro seguinte ao DOM. O fim visual usa a marca de hidratação secundária, que mede a conclusão da fila e não garante a residência de todo ativo opcional. A órbita da Gestão mede 90 intervalos do renderer. No público a janela de gesto mede callbacks de animação. Nenhuma série é um cronômetro de GPU ou de varredura da tela.',
  '',
  'Os bytes são transferSize local concluído até o gesto na Gestão, sem o documento, e até a liberação no Parque Completo, incluindo o HTML nessa rota. A coleta pública adicional ocorre após o arraste e mais 750 ms e exclui o HTML. A maior tarefa começa até o gesto. A duração de preparo direto é a primeira marca da aplicação. Submissão e introspecção somam as tentativas anteriores ao gesto, inclusive se houver recuperação. Preparo e envio são intervalos de parede. A submissão mede o tempo síncrono no cliente. Contadores finais são a amostra do renderer ao concluir o refinamento e podem variar com o último quadro. Memória JS em MiB.',
  '',
];
for (const [route, title] of [
  ['gestao', 'Gestão'],
  ['publico', 'Parque Completo'],
])
  for (const cache of ['cold', 'warm']) {
    const rows = records.filter((r) => r.route === route && r.cache === cache);
    const select = (b, k) =>
      rows
        .filter((r) => r.build === b)
        .sort((x, y) => x.pair - y.pair)
        .map((x) => x[k]);
    const values = (k) => [select('base', k), select('candidate', k)];
    const timing = (v) =>
      fmt(med(v)) + ' [' + fmt(quantile(v, 0.25)) + '–' + fmt(quantile(v, 0.75)) + '] · ' + fmt(quantile(v, 0.9));
    assert.equal(new Set(rows.map((r) => [r.tier, r.buffer, r.dpr].join())).size, 1);
    assert.equal(new Set(rows.map((r) => r.build + r.pair)).size, 20);
    const [g, h] = values('gesture'),
      threshold = med(g) / 10;
    lines.push(
      '## ' + title + ' · ' + (cache === 'cold' ? 'frio' : 'quente'),
      '',
      rows[0].buffer.join(' × ') +
        ' px. 20/20 seleções válidas. Para 10× seria preciso chegar a ' +
        fmt(threshold) +
        ' ms. Faltam ' +
        fmt(med(h) - threshold) +
        ' ms de redução.',
      '',
      '| Jornada | Base | Candidata | Ganho | Δ pareado | Pares mais rápidos |',
      '|---|---:|---:|---:|---:|---:|',
    );
    for (const [k, label] of Object.entries({
      gesture: 'Entrada → gesto visível',
      complete: 'Entrada → fim da fila visual',
      refinement: 'Gesto → fim da fila',
      response: 'Pressão → quadro',
      sheet: route === 'gestao' ? 'Clique → ficha' : 'Enter → ficha',
      p50: 'Intervalo p50',
      p95: 'Intervalo p95',
      p99: 'Intervalo p99',
    })) {
      const [a, b] = values(k),
        d = a.map((v, i) => b[i] - v);
      lines.push(
        '| ' +
          [
            label,
            timing(a),
            timing(b),
            fmt(med(a) / med(b), 2) + '×',
            fmt(med(d)),
            d.filter((v) => v < 0).length + '/10',
          ].join(' | ') +
          ' |',
      );
    }
    lines.push('', '| Custos e contadores | Base | Candidata |', '|---|---:|---:|');
    for (const [k, label] of Object.entries({
      bytes: 'Bytes críticos',
      afterGestureBytes: 'Bytes na coleta após o gesto',
      scriptBytes: 'JS transferido nessa coleta',
      task: 'Maior tarefa',
      module: 'Módulo do renderer',
      data: 'Dados',
      context: 'Contexto WebGL',
      mount: 'Montagem',
      textureCpu: 'Texturas procedurais',
      shader: 'Preparo direto',
      linkSubmission: 'Submissão de programas',
      introspection: 'Introspecção síncrona',
      firstPrograms: 'Programas iniciais',
      recoveries: 'Recuperações de programa, soma',
      batches: 'Lotes de introspecção',
      uploadSlices: 'Lotes de envio',
      upload: 'Etapa de envio',
      uploadCpu: 'Submissão das texturas',
      uploads: 'Texturas enviadas',
      draw: 'Primeiro desenho',
      asphaltAt: 'Asfalto pronto desde entrada',
      asphaltDecode: 'Decodificação do asfalto',
      asphaltSubmit: 'Envio do asfalto',
      heap: 'Heap JS',
      programs: 'Programas finais',
      textures: 'Texturas',
      geometries: 'Geometrias',
      calls: 'Chamadas',
      triangles: 'Triângulos',
      above50: 'Pausas > 50 ms, soma',
      above100: 'Pausas > 100 ms, soma',
    })) {
      const [a, b] = values(k);
      const cost = (v) =>
        v.every(Number.isFinite)
          ? fmt(k.startsWith('above') || k === 'recoveries' ? v.reduce((s, x) => s + x) : med(v), 2)
          : '—';
      if (a.some(Number.isFinite) || b.some(Number.isFinite))
        lines.push('| ' + [label, cost(a), cost(b)].join(' | ') + ' |');
    }
    lines.push('');
  }
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(out + '/desempenho.md', lines.join('\n'));
fs.writeFileSync(out + '/amostras.json', '[\n' + records.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n');
