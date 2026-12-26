// Offline build only. Node + sharp, optionally pass a previously downloaded EXR.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { FloatType } from 'three';
import { EXRLoader } from 'three/examples/jsm/loaders/EXRLoader.js';

const sharp = createRequire(import.meta.url)(process.env.SHARP_PATH || 'sharp');
const asset = file => fileURLToPath(new URL('../public/alvorada/' + file, import.meta.url));
const source = 'https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004800/a004851/starmap_2020_4k_gal.exr';
const bytes = process.argv[2] ? await readFile(process.argv[2]) : Buffer.from(await (await fetch(source)).arrayBuffer());
if (createHash('sha256').update(bytes).digest('hex') !== 'bce1d2c364720fd13ebbfaf1d444404a96b7cb4d7d8ddc88d44447358552361a') {
  throw new Error('Unexpected Deep Star Maps data. Review the source before updating.');
}
const sky = new EXRLoader().setDataType(FloatType).parse(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
// Local crop of the galactic plane. Keep sub-pixel stars, dust lanes and the
// relative brightness of the bulge without shipping a floating point texture.
const width = 1728;
const height = 896;
const rgb = Buffer.alloc(width * height * 3);
const inclination = 0.24;
const sin = Math.sin(inclination);
const cos = Math.cos(inclination);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const dx = x - width * 0.205;
    const dy = y - height * 0.64;
    const u = sky.width / 2 + dx * cos - dy * sin;
    const v = sky.height / 2 - dx * sin - dy * cos;
    const i = (Math.floor(u) + sky.width * Math.floor(v)) * 4;
    const a = u % 1;
    const b = v % 1;
    for (let c = 0; c < 3; c++) {
      const j = i + c;
      const k = j + sky.width * 4;
      const radiance = (1 - b) * ((1 - a) * sky.data[j] + a * sky.data[j + 4])
        + b * ((1 - a) * sky.data[k] + a * sky.data[k + 4]);
      const light = Math.max(0, radiance - 0.002);
      const tone = 255 * (1 - Math.exp(-1.92 * (light ** 0.83)));
      rgb[(y * width + x) * 3 + c] = Math.min(255, Math.round(tone * [0.76, 0.91, 1.16][c] + [2, 6, 14][c]));
    }
  }
}
await sharp(rgb, { raw: { width, height, channels: 3 } }).webp({ quality: 82 }).toFile(asset('milky-way.webp'));

// Preserve the base globe resolution on all devices. Spend fewer bytes and
// texels on the secondary samplers, especially on small screens.
await sharp(asset('earth-night-lights-2048.png')).webp({ quality: 91 }).toFile(asset('night-lights.webp'));
await sharp(asset('earth-clouds-2048.webp')).resize(1280).webp({ quality: 85 }).toFile(asset('earth-clouds-1280.webp'));
await sharp(asset('earth-normal-2048.jpg')).resize(1024).webp({ quality: 86 }).toFile(asset('earth-normal-1024.webp'));
// Only this region resolves beyond the base map's texel density on approach.
// The patch covers 101.25°W to 11.25°W and 67.5°S to 22.5°N.
await sharp(asset('earth-surface-4096.webp'))
  .extract({ left: 896, top: 768, width: 1024, height: 1024 })
  .webp({ quality: 94 }).toFile(asset('south-america-detail.webp'));
