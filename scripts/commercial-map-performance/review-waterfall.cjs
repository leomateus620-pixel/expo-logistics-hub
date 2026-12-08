// Render the same paired run for both builds; excludes screen recording and profiler sessions.
const fs = require('node:fs');
const path = require('node:path');
const [series, summaryPath, output] = process.argv.slice(2);
const summary = JSON.parse(fs.readFileSync(summaryPath));
const rounds = summary.runs.filter(row => row.run.endsWith('-base')).map(row => row.run.split('-')[0]);
function distanceToMedian(round) {
  return ['base', 'final'].reduce((total, build) => {
    const observed = summary.runs.find(row => row.run === round + '-' + build);
    return total + Math.abs(observed.metrics.firstGestureVisible - summary.comparisons[build].metrics.firstGestureVisible.median);
  }, 0);
}
const round = rounds.sort((a, b) => distanceToMedian(a) - distanceToMedian(b))[0];
function lanes(build) {
  const r = JSON.parse(fs.readFileSync(path.join(series, round + '-' + build, 'result.json')));
  const m = r.marks, t = r.times;
  function resources(pattern) {
    const matching = r.resources.filter(row => pattern.test(row[0]) && row[1] < m['module-ready']);
    if (!matching.length) throw Error('Missing resource ' + pattern);
    return [Math.min(...matching.map(row => row[1])), Math.max(...matching.map(row => row[2]))];
  }
  const rendererChunks = r.resources.filter(row => /\/assets\/(CommercialMapCanvas-|maps-three-)/.test(row[0]));
  return [
    resources(/\/rpc\/fenasoja_session_status$/), resources(/\/(user_roles|org_members)$/),
    [m['module-requested'], m['module-ready']], [m['b12-worker:start'], m['b12-worker:end']],
    [m['essential-data:start'], m['essential-data:ok']],
    [Math.min(...rendererChunks.map(row => row[1])), Math.max(...rendererChunks.map(row => row[2]))],
    [m['webgl-context:start'], m['webgl-context:end']],
    [m['critical-scene:start'], m['critical-scene:start'] + r.boot.summary.sceneMs],
    [m['compile-direct:start'], m['compile-direct:end']], [m['texture-upload:start'], m['texture-upload:end']],
    [m['first-draw'], t.loaderClosed], [t.pointer, t.gestureFrame], [t.click, t.sheetFrame],
  ];
}
const labels = ['Sessão', 'Papel e organização', 'Módulo da rota', 'Worker B12', 'Inventário e preços', 'Chunks do renderer',
  'Contexto WebGL', 'Montagem essencial', 'Shaders · tentativa válida', 'Uploads · tentativa válida',
  'Desenho → saída da capa', 'Gesto → quadro', 'Clique → ficha'];
const base = lanes('base'), final = lanes('final');
const maxMs = Math.ceil(Math.max(base.at(-1)[1], final.at(-1)[1]) / 1000) * 1000;
const x = ms => 206 + 627 * ms / maxMs;
const text = (x, y, value, size = 14, other = '') =>
  '<text x="' + x + '" y="' + y + '" font-size="' + size + '" ' + other + '>' + value + '</text>';
const svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="570" viewBox="0 0 1100 570" role="img" aria-labelledby="title desc">',
  '<title id="title">Abertura da Gestão no mesmo par</title><desc id="desc">Tempos de CPU, rede, WebGL, primeiro gesto e ficha desde a navegação. A barra superior representa a base e a inferior a candidata.</desc>',
  '<rect width="100%" height="100%" fill="white"/><g font-family="system-ui,sans-serif" fill="#193830">',
  text(18, 30, 'Da navegação à primeira ficha', 22, 'font-weight="bold"'),
  text(18, 54, 'Gestão · par ' + round + ' · Mac M5 · 8/2 Mb/s · RTT configurado em 35 ms', 14),
  text(861, 82, 'Base (s)', 14, 'fill="#425772" font-weight="bold"'), text(978, 82, 'Candidata (s)', 14, 'fill="#08765e" font-weight="bold"')];
for (let tick = 0; tick <= maxMs; tick += 1000) {
  svg.push('<path d="M' + x(tick) + ' 92V534" stroke="#d8e2df"/>', text(x(tick), 82, tick / 1000 + ' s', 12, 'text-anchor="middle"'));
}
const seconds = value => (value / 1000).toFixed(2).replace('.', ',');
labels.forEach((label, i) => {
  const y = 99 + i * 33;
  svg.push(text(18, y + 13, label));
  for (const [points, color, offset, column] of [[base[i], '#526b87', 0, 861], [final[i], '#0a8167', 9, 978]]) {
    const [start, end] = points;
    if (!Number.isFinite(start + end) || end < start) throw Error('Invalid timing: ' + label);
    svg.push('<rect x="' + x(start).toFixed(1) + '" y="' + (y + offset) + '" width="' + Math.max(1.4, x(end) - x(start)).toFixed(1)
      + '" height="7" fill="' + color + '"/>', text(column, y + 13, seconds(start) + '–' + seconds(end), 13));
  }
});
svg.push(text(18, 552, 'Par com a menor soma das distâncias às medianas do primeiro gesto. Intervalos curtos têm largura mínima para leitura.', 12), '</g></svg>');
fs.writeFileSync(output, svg.join('\n') + '\n');
