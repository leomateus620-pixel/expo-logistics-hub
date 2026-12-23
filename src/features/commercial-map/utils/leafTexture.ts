import * as THREE from "three";

type Level = { data: Uint8Array; width: number; height: number };

// Match the alpha cutoff of the original sorted mip chain. Alpha is one byte,
// so an exact 256-bin count replaces allocating and sorting each level.
function levelsOf(data: Uint8Array, size: number): Level[] {
  const levels = [{ data, width: size, height: size }];
  let covered = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] >= 82) covered++;
  const ratio = covered / (size * size);
  const histogram = new Uint32Array(256);
  for (let width = size; width > 1; width /= 2) {
    const stride = width * 4;
    const size = width / 2;
    const next = new Uint8Array(size * size * 4);
    histogram.fill(0);
    let out = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const start = y * 2 * stride + x * 8;
        for (let i = start; i < start + 4; i++) {
          next[out++] =
            (data[i] + data[i + 4] + data[i + stride] + data[i + stride + 4]) /
            4;
        }
        histogram[next[out - 1]]++;
      }
    }
    let remaining = Math.max(1, Math.ceil(size * size * ratio));
    let cutoff = 255;
    while (cutoff > 1 && remaining > histogram[cutoff]) {
      remaining -= histogram[cutoff--];
    }
    const gain = 90 / cutoff;
    for (let i = 3; i < next.length; i += 4)
      next[i] = Math.min(255, next[i] * gain);
    levels.push({ data: next, width: size, height: size });
    data = next;
  }
  return levels;
}

/** Cache only the deterministic template with its fixed seed. Every owner
 * receives private bytes, a separate GPU upload and an independent lifetime. */
export function leafTexture(name: string, draw: (size: number) => Uint8Array) {
  const size = 256;
  let template: Level[] | undefined;
  return () => {
    template ??= levelsOf(draw(size), size);
    const levels = template.map(({ data, width, height }) => ({
      data: data.slice(),
      width,
      height,
    }));
    const texture = new THREE.DataTexture(levels[0].data, size, size);
    texture.name = name;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.mipmaps = levels;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  };
}
