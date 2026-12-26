import * as THREE from "three";

/** Normalized galvanized vent. The throat and curved head share one indexed
 * mesh and the assembly is instanced per roof, including the flattened caps. */
export function createRidgeVentilator() {
  const profile = [
    [0.37, 0],
    [0.32, 0.062],
    [0.32, 0.42],
    [0.42, 0.49],
    [0.5, 0.68],
    [0.45, 0.86],
    [0.31, 0.96],
    [0.01, 1],
  ];
  const geometry = new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x, y)),
    12,
  );
  // A slight twist in the flutes catches moving daylight without animation.
  const positions = geometry.getAttribute("position");
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    if (y <= 0.42) continue;
    const x = positions.getX(i),
      z = positions.getZ(i);
    const radius =
      Math.hypot(x, z) * (Math.floor(i / profile.length) % 2 ? 0.91 : 1);
    const a = Math.atan2(z, x) + (y - 0.42) * 0.77;
    positions.setXYZ(i, radius * Math.cos(a), y, radius * Math.sin(a));
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** DJI_0487 and DJI_0712: two oxidized spans alongside a repaired grey one.
 * The sheet texture is projected ONCE across the actual B6 shell. Its existing
 * corrugated bump stays at 4 m, independent of the tint and the graphics mode.
 * No photo data, additional sampler, material variant or per-panel mesh. */
export function createPavilion3SheetMap(width: number, depth: number) {
  const period = Math.max(width, depth) * 1.11;
  const size = 384;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 487;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  // p.zx uses RepeatWrapping with the origin at the centre of the hall.
  const signed = (i: number) =>
    ((i + 0.5) / size - (i < size / 2 ? 0 : 1)) * period;
  const strips = Float32Array.from({ length: 45 }, () => noise());
  const age = new Float32Array(size);
  const lap = new Float32Array(size);
  const sheets = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const along = signed(i) / depth + 0.5;
    const u = along * strips.length;
    const sheet = Math.floor(u);
    sheets[i] = strips[sheet] ?? 0.5;
    lap[i] = Math.min(u - sheet, sheet + 1 - u) < 0.115 ? 0.35 : 0;
    age[i] = noise();
  }
  for (let j = 0; j < size; j++) {
    const across = signed(j) / width + 0.5;
    const bay = Math.floor(across * 3);
    const slope = Math.abs((across * 3 - bay) * 2 - 1);
    for (let i = 0; i < size; i++) {
      const along = signed(i) / depth + 0.5;
      const seam = sheets[i];
      let tone = 228 + seam * 15 + noise() * 9;
      let oxide = 0;
      if ((bay === 1 || bay === 2) && along > 0 && along < 1) {
        // Stronger streaks on the ridge caps and the P13 end of the frontage.
        const edge = bay === 2 ? Math.max(0, along - 0.68) * 0.95 : 0;
        // Short runs of wear follow the water down each fluted sheet.
        age[i] = 0.54 * age[i] + 0.46 * noise();
        const weather =
          age[i] * 0.65 +
          seam * 0.19 +
          edge +
          lap[i] +
          (slope < 0.044 ? 0.5 : 0);
        oxide = Math.min(1, Math.max(0, (weather - 0.435) * 3.6));
        tone -= 8 * slope;
      } else if (bay === 0 && across < 0.155) {
        // Staggered replacements towards B19. No dark blocks on the other spans.
        if (along > 0.27 && along < 0.56) {
          tone = seam > 0.76 ? 125 : seam > 0.36 ? 250 : 208;
          oxide = seam < 0.25 ? 0.47 * noise() : 0;
        } else if (along < 0.27) tone -= 22 + noise() * 12;
      }
      const k = (j * size + i) * 4;
      pixels[k] = tone - oxide * 60;
      pixels[k + 1] = tone - oxide * 136;
      pixels[k + 2] = tone - oxide * 153;
      pixels[k + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.name = "B6-sheet-repairs";
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return { map, tileMetres: period / 0.15 };
}
