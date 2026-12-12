// Assemble ungraded captures from light-clock-review.cjs. Node + sharp, outside the app.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const [root, out, study] = process.argv.slice(2);
if (!out) throw Error('Expected capture and publication directories');
sharp.concurrency(2);
fs.mkdirSync(out, { recursive: true });
const file = (name) => path.resolve(root, name + '.png');
const ink = '#f2f6fa',
  muted = '#bdd2df',
  gold = '#ffd282',
  background = '#102535';
const titles = { day: 'Padrão', dawn: 'Amanhecer', dusk: 'Entardecer', night: 'Noite' };
const text = (x, y, s, words, color = ink, strong = false) =>
  `<text x="${x}" y="${y}" font-family="Arial, sans-serif" font-size="${s}" font-weight="${strong ? 700 : 400}" fill="${color}">${words}</text>`;
async function board(id, title, headings, rows, w, h, options = {}) {
  const gap = 12,
    pad = 36,
    top = 139;
  const width = pad * 2 + headings.length * w + (headings.length - 1) * gap;
  const height = top + rows.length * (h + 53) + 12;
  let svg =
    text(pad, 37, 17, 'FENASOJA    /    GESTÃO    +    MAPA 3D', gold, true) +
    text(width - 251, 37, 17, 'SANTA ROSA    /    2028', muted, true);
  svg += text(pad, 81, 35, title, ink, true);
  const layers = [];
  for (const [i, heading] of headings.entries()) {
    const x = pad + i * (w + gap);
    svg += text(x, 122, 21, heading, muted, true);
  }
  for (const [j, [caption, images]] of rows.entries()) {
    const y = top + j * (h + 53);
    for (const [i, name] of images.entries()) {
      const src = sharp(file(name));
      if (options.crop) src.extract(options.crop);
      const input = await src.resize(w, h, { fit: 'fill' }).png().toBuffer();
      layers.push({ left: pad + i * (w + gap), top: y, input });
    }
    svg +=
      text(pad, y + h + 31, 18, String(j + 1).padStart(2, '0'), gold, true) + text(pad + 43, y + h + 31, 18, caption);
  }
  const input = Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`);
  await sharp({ create: { width, height, channels: 3, background } })
    .composite([{ input, left: 0, top: 0 }, ...layers])
    .webp({ quality: options.quality ?? 89, effort: 5 })
    .toFile(path.join(out, id + '.webp'));
}
const views = [
  ['geral', 'Parque inteiro   ·   ruas, setores e quadras'],
  ['brasilia', 'Rua Brasília   ·   inclinação das coberturas do Pavilhão 3'],
  ['fachada', 'Nível do passeio   ·   caixilhos, beirais e sombra na fachada'],
  ['rural', 'Expo Rural   ·   estacionamento posterior e sombras das árvores'],
  ['nascente', 'Torre   ·   em direção à luz da manhã'],
  ['poente', 'Torre   ·   em direção à luz do entardecer'],
];
(async () => {
  const scene = (directory, keys) =>
    views.map(([id, caption]) => [caption, keys.map((k) => directory + '/' + id + '-' + k)]);
  await board(
    'parque',
    'Quatro luzes no mesmo parque',
    Object.values(titles),
    scene('shots', Object.keys(titles)),
    683,
    384,
  );
  const twins = scene('shots', ['dawn', 'dusk']);
  await board('luz', 'O sol muda de lado', ['Amanhecer', 'Entardecer'], [twins[4], twins[5], twins[1]], 980, 458, {
    crop: { left: 193, top: 135, width: 980, height: 458 },
    quality: 93,
  });
  await board(
    'retrato',
    'O relógio ao toque',
    ['Amanhecer', 'Entardecer', 'Amanhecer', 'Entardecer'],
    [
      [
        'Expo Rural e Rua Brasília   ·   390 × 844 CSS px   ·   Fluidez',
        ['mobile/nascente-dawn', 'mobile/poente-dusk', 'mobile/brasilia-dawn', 'mobile/brasilia-dusk'],
      ],
    ],
    390,
    844,
  );
  // When an archived study is available, compare the original captures only.
  // It never ships with the map or replaces a missing main-branch preset.
  if (study) {
    const assert = require('node:assert/strict');
    const before = JSON.parse(fs.readFileSync(path.join(study, 'review.json')));
    const after = JSON.parse(fs.readFileSync(path.join(root, 'shots', 'review.json')));
    const sections = [
      ['Amanhecer   ·   vista para a torre', 'nascente-dawn'],
      ['Entardecer   ·   estacionamento posterior', 'poente-dusk'],
    ];
    for (const [, name] of sections) {
      const a = before.frames.find((frame) => frame.name === name);
      const b = after.frames.find((frame) => frame.name === name);
      for (const key of [
        'position',
        'target',
        'fov',
        'zoom',
        'exposure',
        'dpr',
        'buffer',
        'path',
        'shadow',
        'sun',
        'solar',
      ])
        assert.deepEqual(a[key], b[key]);
    }
    await board(
      'nuvens',
      'A luz entre as nuvens',
      ['Estudo descartado', 'Versão final'],
      sections.map(([label, name]) => [label, [path.resolve(study, name), 'shots/' + name]]),
      980,
      415,
      { crop: { left: 193, top: 135, width: 980, height: 415 }, quality: 93 },
    );
  }
  const codes = [
    ['01', 'Disponível'],
    ['02', 'Vendido'],
    ['04', 'Espaço cedido'],
    ['07', 'Venda em aberto'],
    ['11', 'Bloqueado'],
  ];
  await board(
    'fichas',
    'Quadra D com dados de teste',
    ['Amanhecer', 'Entardecer'],
    codes.map(([id, status]) => [
      'Lote ' + id + '   ·   ' + status,
      ['journey/Q-D-' + id + '-dawn', 'journey/Q-D-' + id + '-dusk'],
    ]),
    820,
    461,
  );
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
