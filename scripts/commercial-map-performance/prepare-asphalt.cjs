// Offline albedo calibration only. Input is a delit 1.60 m square scan or synthesis.
const sharp = require('sharp');
const [file, output] = process.argv.slice(2);
if (!file || !output) throw Error('Supply the source and destination WebP paths');
(async () => {
  const size = 512;
  const source = await sharp(file).resize(size, size).greyscale().raw().toBuffer();
  const mean = source.reduce((sum, v) => sum + v, 0) / source.length;
  const pixels = Buffer.alloc(size * size);
  // Crossfade the opposite half at each edge. Keep the pooled asphalt's mean
  // reflectance so the road doesn't change value once the aggregate arrives.
  const edge = (p) => {
    const u = Math.max(0, 1 - Math.min(p, size - 1 - p) / 48);
    return u * u * (3 - 2 * u);
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const a = edge(x),
        b = edge(y);
      const row = (v) => source[v * size + x] * (1 - a) + source[v * size + ((x + size / 2) % size)] * a;
      const value = row(y) * (1 - b) + row((y + size / 2) % size) * b;
      pixels[y * size + x] = Math.round(Math.min(245, Math.max(115, 186 + (value - mean) * 1.65)));
    }
  await sharp(pixels, { raw: { width: size, height: size, channels: 1 } })
    .webp({ quality: 76 })
    .toFile(output);
})();
