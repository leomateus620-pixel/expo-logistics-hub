// Assemble the captured frames without changing exposure or geometry.
// Use Node with sharp. No input or generated review media belongs in the client.
const fs = require('node:fs');
const sharp = require('sharp');
const [qa, out] = process.argv.slice(2);
if (!out) throw Error('Expected capture and evidence directories');
sharp.concurrency(2);
const ink = '#112c30',
  secondary = '#466464',
  paper = '#f4f4ed',
  accent = '#097860';
const label = (text, x, y, size, bold = false, color = ink) =>
  '<text x="' +
  x +
  '" y="' +
  y +
  '" fill="' +
  color +
  '" font-family="Arial, sans-serif" font-weight="' +
  (bold ? 700 : 400) +
  '" font-size="' +
  size +
  '">' +
  text +
  '</text>';
async function grid(name, title, columns, rows, w, h, { lossless = false } = {}) {
  const gap = 12,
    pad = 34,
    top = 130,
    rowHeight = h + 52;
  const width = 2 * pad + columns.length * w + (columns.length - 1) * gap,
    height = top + rowHeight * rows.length + 16;
  const layers = [];
  let text = label('FENASOJA     /     PARQUE  2028', pad, 37, 16, true, accent) + label(title, pad, 80, 36, true);
  text += label('SANTA ROSA     ·     RS', width - pad - 165, 37, 15, true, secondary);
  for (const [c, head] of columns.entries()) text += label(head, pad + c * (w + gap), 119, 18, true, secondary);
  for (const [r, [caption, ...cells]] of rows.entries()) {
    const y = top + r * rowHeight;
    text +=
      label(String(r + 1).padStart(2, '0'), pad, y + h + 27, 18, true, accent) +
      label(caption, pad + 39, y + h + 27, 18, false);
    for (const [i, cell] of cells.entries()) {
      let source;
      if (Buffer.isBuffer(cell)) source = sharp(cell);
      else if (typeof cell === 'string') source = sharp(qa + '/' + cell);
      else {
        const [file, left, top, width = w, height = h] = cell;
        source = sharp(qa + '/' + file).extract({ left, top, width, height });
      }
      const input = await source.resize(w, h, { fit: 'fill' }).png().toBuffer();
      layers.push({ input, top: y, left: pad + i * (w + gap) });
    }
  }
  layers.unshift({
    input: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '">' + text + '</svg>',
    ),
  });
  await sharp({ create: { width, height, channels: 3, background: paper } })
    .composite(layers)
    .webp({ quality: 91, lossless })
    .toFile(out + '/' + name + '.webp');
}
const ab = ['Base     /     d873d0c883', 'Candidata     /     07a7a6c4'];
const labs = ['lab-4781', 'lab-4784'];
async function bench() {
  const rows = [];
  for (const [key, caption, pose, x, y] of [
    ['park-natural-metal', 'Chapa galvanizada   ·   cor em 1,60 m', 'brasilia', 374, 342],
    ['pavilion-2026-shared-zinc', 'Zinco   ·   40 nervuras a cada 4 m', 'telha', 117, 431],
    ['pavilion-2026-shared-paint', 'Reboco   ·   4 m', 'arvoredo', 40, 170],
    ['pavilion-2026-shared-brick', 'Alvenaria   ·   18 tijolos por 4 m', 'fachada', 82, 231],
    ['pavilion-2026-shared-siding', 'Revestimento   ·   28 fiadas a cada 4 m', 'fachada', 412, 167],
    ['park-natural-asphalt', 'Asfalto   ·   cor em 1,60 m', 'argentina', 505, 491],
    ['park-natural-grass', 'Grama   ·   fibra em 1,60 m', 'rural', 557, 502],
    ['internal-irregular-small-leaf-spray', 'Folhas   ·   cartão com alfa', 'rural', 503, 192],
  ]) {
    const path = qa + '/passes-4784/tile-' + key + '.png';
    if (!fs.existsSync(path)) continue;
    const tile = await sharp(path).resize(120, 120).flatten({ background: '#d2d5c5' }).png().toBuffer();
    const repeated = await sharp({ create: { width: 480, height: 480, channels: 3, background: paper } })
      .composite([{ input: tile, tile: true }])
      .removeAlpha()
      .png()
      .toBuffer();
    const { data, info } = await sharp(repeated).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const dst = Buffer.alloc(480 * 480 * 3);
    for (let j = 0; j < 480; j++)
      for (let i = 0; i < 480; i++) {
        const scale = 1 / (0.4 + (1.6 * j) / 479);
        const x = Math.floor(240 + (i - 240) * scale + 960) % 480;
        const y = Math.floor(240 * (2.5 - scale)) % 480;
        const from = (y * 480 + x) * info.channels;
        data.copy(dst, (j * 480 + i) * 3, from, from + 3);
      }
    const raking = await sharp(dst, { raw: { width: 480, height: 480, channels: 3 } })
      .png()
      .toBuffer();
    const crop = await sharp(qa + '/lab-4784/' + pose + '.png')
      .extract({ left: x, top: y, width: 480, height: 258 })
      .png()
      .toBuffer();
    const native = await sharp({ create: { width: 480, height: 480, channels: 3, background: '#e7eae1' } })
      .composite([{ input: crop, top: 111, left: 0 }])
      .png()
      .toBuffer();
    rows.push([caption, repeated, raking, native]);
  }
  if (rows.length)
    await grid(
      'bancada',
      'Escala e repetição',
      ['Amostra 4 × 4', 'Projeção rasante sem luz', 'Contexto no parque   ·   1:1'],
      rows,
      480,
      480,
    );
}
async function main() {
  fs.mkdirSync(out, { recursive: true });
  const topics = [
    ['brasilia', 'Rua Brasília   /   inclinação dos panos de cobertura e ritmo das chapas'],
    ['fachada', 'Pavilhão 3   /   vidro, sombra do beiral e asfalto'],
    ['arvoredo', 'Calçada do Arvoredo   /   encontro do passeio com a base'],
    ['rural', 'Expo Rural   /   árvores, vagas e torre'],
    ['torre', 'Estacionamento posterior   /   céu sobre a linha das árvores'],
  ];
  await grid(
    'percurso',
    'Do telhado à sombra das árvores',
    ab,
    topics.map(([view, title]) => [title, ...labs.map((l) => l + '/' + view + '.png')]),
    768,
    432,
  );
  await grid(
    'laboratorio',
    'Mesma câmera, três etapas',
    ['01   Base', '02   Materiais', '03   Materiais e iluminação'],
    topics
      .filter((_, i) => i !== 2)
      .map(([view, title]) => [title, ...['lab-4781', 'lab-mat', 'lab-4784'].map((l) => l + '/' + view + '.png')]),
    546,
    307,
  );
  await grid(
    'recortes',
    'Detalhes no tamanho original',
    ab,
    [
      ['brasilia', 272, 296, 'Cobertura do P3'],
      ['fachada', 33, 172, 'Caixilhos e vedação'],
      ['argentina', 360, 467, 'Agregado do pavimento'],
      ['rural', 492, 182, 'Silhueta das copas'],
      ['torre', 510, 137, 'Luz no horizonte'],
    ].map(([view, x, y, title]) => [title, ...labs.map((l) => [l + '/' + view + '.png', x, y])]),
    670,
    270,
    { lossless: true },
  );
  await grid(
    'etapas',
    'Da primeira interação ao acabamento',
    ab,
    ['primeiro', 'completo'].map((k, i) => [
      i ? 'Após a fila de refinamento' : 'Primeiro quadro capturado após a liberação',
      ...labs.map((l) => l + '/' + k + '.png'),
    ]),
    768,
    432,
  );
  await grid(
    'rotas',
    'As duas entradas do parque',
    ab,
    [
      ['Gestão   /   vista aérea', 'm0/01-geral.jpg', 'mfinal/01-geral.jpg'],
      ['Parque Completo   /   vista aérea', 'p0/01-geral.jpg', 'pfinal/01-geral.jpg'],
      ['Gestão   /   pavilhões', 'm0/05-pavilhoes.jpg', 'mfinal/05-pavilhoes.jpg'],
      ['Parque Completo   /   pavilhões', 'p0/05-pavilhoes.jpg', 'pfinal/05-pavilhoes.jpg'],
      ['Parque Completo   /   interior publicado', 'p0/pavilhao-13.jpg', 'pfinal/pavilhao-13.jpg'],
    ],
    768,
    432,
  );
  const files = ['brasilia', 'fachada', 'rural'];
  await grid(
    'passes',
    'Leitura dos canais no shader',
    ['Cobertura', 'Fachada', 'Expo Rural'],
    Object.entries({
      baseColor: 'Cor difusa antes da iluminação',
      normal: 'Normais no espaço da vista',
      roughness: 'Rugosidade dos materiais físicos',
      uv: 'Coordenadas UV   /   relevo repetido por metro nos pavilhões',
      depth: 'Profundidade relativa',
      shadow: 'Visibilidade da luz direta no mapa de sombras',
    }).map(([key, name]) => [name, ...files.map((f) => 'passes-4784/' + f + '-' + key + '.png')]),
    512,
    264,
  );
  await grid(
    'separacao',
    'Luz e materiais em ensaios isolados',
    ['A', 'B', 'C'],
    [
      [
        'Céu sem nuvens   /   gradiente, físico, mistura a 50%',
        ...['gradient', 'physical', 'balanced'].map((k) => ['passes-4784/torre-' + k + '.png', 0, 69, 856, 368]),
      ],
      [
        'Folhagem   /   base, normais curvas, normais e contraluz',
        ['passes-4781/rural.png', 300, 175, 760, 327],
        ['passes-4784/rural-curved.png', 300, 111, 760, 327],
        ['passes-4784/rural.png', 300, 175, 760, 327],
      ],
      [
        'Rua   /   sem cor, sem normal, sem rugosidade mapeada',
        ...['noGrain', 'noNormal', 'noRoughness'].map((k) => ['passes-4784/fachada-' + k + '.png', 420, 414, 670, 288]),
      ],
    ],
    512,
    220,
  );
  await grid(
    'setores',
    'Circulação e situação comercial',
    ab,
    Object.entries({
      'CALCADA-ARVOREDO': 'Calçada do Arvoredo',
      A1: 'Acesso A1',
      'RUA-LESTE-EXPORURAL': 'Via leste da Expo Rural',
      'Q-D-01': 'Quadra D',
      'Q-O-01': 'Quadra O',
      D1: 'Alameda Gastronômica',
    }).map(([id, title]) => [title, ...[4781, 4784].map((p) => 'hatch-' + p + '-sectors/' + id + '.jpg')]),
    676,
    380,
  );
  await bench();
  if (process.env.PARK_CONTROLS === '1') {
    await grid(
      'toque',
      'Consulta por toque',
      ['Palco Semear', 'Emater / Ascar', 'Parque de Diversões', 'Parque Completo'],
      [
        [
          'Identidade, ficha e projeção pública em cenários locais distintos   /   390 × 844',
          'cessions/mapa-r72-celular.jpg',
          'cessions/emater-celular.jpg',
          'points-final/parque-ficha-celular.jpg',
          'functional/celular-parque.jpg',
        ],
      ],
      390,
      844,
    );
    await grid(
      'clima',
      'Iluminação e camadas',
      ['A', 'B'],
      [
        ['Amanhecer e dia', 'weather/amanhecer.jpg', 'weather/dia.jpg'],
        ['Chuva e hidrologia', 'weather/chuva.jpg', 'weather/hidrologia.jpg'],
        ['Árvore Lunar e vegetação oculta', 'weather/arvore-lunar.jpg', 'weather/arvores-ocultas.jpg'],
        [
          'Parque de Diversões e Palco Semear à noite',
          ...(await Promise.all(
            ['points-final/parque-noturno-reduzido-desktop.jpg', 'cessions/palco-noturno-desktop.jpg'].map((file) =>
              sharp(qa + '/' + file)
                .resize(720, 405, { fit: 'contain', background: paper })
                .png()
                .toBuffer(),
            ),
          )),
        ],
      ],
      720,
      405,
    );
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
