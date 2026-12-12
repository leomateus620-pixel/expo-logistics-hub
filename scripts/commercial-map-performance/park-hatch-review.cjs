// Absolute colour change when the synthetic hatch mask alone is cleared.
// Keep alpha and depth state identical within a build.
const sharp = require('sharp');
const fs = require('node:fs');
const [dir, out] = process.argv.slice(2);
if (!out) throw Error('Expected capture directory and evidence directory');
(async () => {
  const frames = [];
  for (const port of [4781, 4784]) {
    const images = [];
    for (const name of ['visible', 'cleared'])
      images.push(
        await sharp(dir + '/hatch-' + port + '-' + name + '.png')
          .removeAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true }),
      );
    frames.push(images);
  }
  const { width, height } = frames[0][0].info;
  if (!frames.flat().every(({ info: i }) => i.width === width && i.height === height && i.channels === 3))
    throw Error('Mismatched frame dimensions');
  const delta = (x, y, i) => Math.max(...[0, 1, 2].map((k) => Math.abs(x.data[i + k] - y.data[i + k])));
  const stats = [];
  for (const threshold of [0, 3, 8, 12]) {
    const common = [],
      missing = [];
    let base = 0,
      candidate = 0,
      total = 0;
    const mask = Buffer.alloc(width * height * 3);
    for (let i = 0; i < mask.length; i += 3) {
      const [a, b] = frames.map(([on, off]) => delta(on, off, i) > threshold);
      if (a) base++;
      if (b) candidate++;
      if (a || b) total++;
      if (a && b) common.push(delta(frames[0][0], frames[1][0], i));
      if (a !== b) missing.push({ x: (i / 3) % width, y: Math.floor(i / 3 / width), base: a });
      mask.set(a && b ? [86, 211, 180] : a ? [255, 92, 52] : b ? [255, 219, 83] : [14, 34, 37], i);
    }
    common.sort((a, b) => a - b);
    const quantile = (p) => common[Math.floor((common.length - 1) * p)];
    stats.push({
      threshold,
      base,
      candidate,
      intersection: common.length,
      union: total,
      iou: common.length / total,
      deltaP50: quantile(0.5),
      deltaP95: quantile(0.95),
      deltaMax: quantile(1),
      missing,
    });
    if (threshold === 8)
      await sharp(mask, { raw: { width, height, channels: 3 } })
        .webp({ lossless: true })
        .toFile(out + '/hachuras.webp');
  }
  fs.writeFileSync(out + '/hachuras.json', JSON.stringify({ width, height, stats }, null, 2) + '\n');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
