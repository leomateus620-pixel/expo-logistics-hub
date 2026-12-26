// Render only local synthetic-scene captures. Drive photographs stay private.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const [before, after, out] = process.argv.slice(2);
const sites = {
  B3: "Pavilhão 12",
  B4: "Pavilhão 8",
  B5: "Pavilhão 13",
  B6: "Pavilhão 3 e Brigada",
  B10: "Pavilhão 7 · Agroindústrias",
  B11: "Centro Administrativo",
  C1: "Centro de Eventos",
  B28: "Espaço do Cooperativismo",
  A3: "Portão 3",
  A: "Quadra A",
  rotula: "Rótula da Tuparendi",
};
const views = {
  vertical: "Aérea vertical",
  obliqua: "Aérea oblíqua",
  frente: "Frente",
  esquerda: "Lateral esquerda",
  direita: "Lateral direita",
  fundos: "Fundos",
  pedestre: "Pedestre",
  ampla: "Visão ampla",
};
const extras = {
  parque: "Parque completo",
  sequencia: "Da Brasília para a Tuparendi",
  fileira: "Rua Argentina",
  fileira2: "Argentina, segunda posição",
  argentina: "Vista da Brigada",
  chegada: "Chegada pela Benvenuto",
  quadra: "Quadra A e passeio",
  administrativo: "Fachada para a Brasília",
  fachada: "Centro de Eventos",
  lateral: "Centro de Eventos e via lateral",
  eventos: "Centro de Eventos, cobertura",
  cooperativo: "Cooperativismo, alas",
  cooperativa: "Cooperativismo, pórtico",
  letreiro: "Letreiro da Tuparendi",
  portaria: "Portão 3, guaritas",
};

function metadata(folder) {
  const { poses, errors, quality } = JSON.parse(
    fs.readFileSync(path.join(folder, "views.json"), "utf8"),
  );
  assert.equal(quality, "detail");
  assert.deepEqual(errors, []);
  return Object.fromEntries(
    Object.entries(poses).map(([key, { position, target, buffer, health }]) => {
      assert.equal(health.status, "ready");
      assert.equal(health.contextLosses, 0);
      return [key, { position, target, buffer }];
    }),
  );
}

async function board(file, title, rows) {
  const w = 672,
    h = 401,
    margin = 24,
    gap = 12;
  const width = 2 * (w + margin) + gap,
    height = 122 + rows.length * (h + 48);
  const layers = [];
  function label(text, left, top, size = 18, color = "#e7f0ed") {
    const input = Buffer.from(
      `<svg width="${w}" height="${size + 10}"><text x="0" y="${size}" font-family="Arial,sans-serif" font-size="${size}" font-weight="bold" fill="${color}">${text}</text></svg>`,
    );
    layers.push({ input, left, top });
  }
  label(title, margin, 15, 27);
  label(
    "FENASOJA    /    MAPA 3D    •    2028",
    margin + w + gap,
    22,
    17,
    "#debc6b",
  );
  label("ANTES    /    0a557635", margin, 63, 16, "#c3d1cb");
  label("DEPOIS    /    RECONSTRUÇÃO", margin + w + gap, 63, 16, "#88e0b1");
  for (const [row, [key, caption]] of rows.entries()) {
    const y = 96 + row * (h + 48);
    label(caption, margin, y);
    for (const [column, folder] of [before, after].entries()) {
      const input = await sharp(path.join(folder, key + ".webp"))
        .resize(w, h, { fit: "contain" })
        .png()
        .toBuffer();
      layers.push({ input, left: margin + column * (w + gap), top: y + 32 });
    }
  }
  await sharp({ create: { width, height, channels: 3, background: "#102928" } })
    .composite(layers)
    .webp({ quality: 84 })
    .toFile(path.join(out, file + ".webp"));
}
async function run() {
  const a = metadata(before),
    b = metadata(after);
  assert.deepEqual(a, b, "Compare the exact same cameras and resolutions");
  assert.equal(
    Object.keys(a).length,
    Object.keys(sites).length * Object.keys(views).length +
      Object.keys(extras).length,
  );
  fs.mkdirSync(out, { recursive: true });
  for (const [id, title] of Object.entries(sites))
    await board(
      id,
      title,
      Object.entries(views).map(([pose, label]) => [id + "-" + pose, label]),
    );
  await board(
    "conjunto",
    "Conjunto e acessos",
    Object.entries(extras).slice(0, 7),
  );
  await board(
    "detalhes",
    "Fachadas e coberturas",
    Object.entries(extras).slice(7),
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
