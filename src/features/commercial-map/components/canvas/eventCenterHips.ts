import * as THREE from "three";

/** Four hips. Each slope is tiled in straight courses perpendicular to
 * drainage, clipped at its two diagonal edges. The neutral zinc map carries
 * the fine corrugation. Pale replacements are part of the same surface. */
export function eventCenterHips(width: number, depth: number, rise: number) {
  const positions: number[] = [],
    uvs: number[] = [],
    colors: number[] = [];
  const small = width < 2;
  const tint = new THREE.Color();
  for (let face = 0; face < 4; face++) {
    const side = face % 2 === 0,
      sign = face < 2 ? 1 : -1;
    const span = side ? depth : width,
      run = (side ? width : depth) / 2;
    const courses = small ? 2 : Math.max(4, Math.round(run / 0.5));
    const count = small ? 6 : Math.round(span / 0.266);
    const slope = Math.hypot(run, rise);
    const at = (u: number, t: number) => {
      const v = run * (1 - t);
      if (side) positions.push(sign * v, t * rise, -sign * u);
      else positions.push(sign * u, t * rise, sign * v);
      uvs.push(u / 0.6, (t * slope) / 0.6);
      tint.toArray(colors, colors.length);
    };
    // Split along the edges where a hip enters or leaves a column. Each
    // triangle meets its neighbour exactly, even on the last row at the apex.
    for (let i = 0; i < count; i++) {
      const x0 = span * (i / count - 0.5),
        x1 = span * ((i + 1) / count - 0.5);
      const limits = [
        1 - (2 * Math.abs(x0)) / span,
        1 - (2 * Math.abs(x1)) / span,
      ];
      for (let j = 0; j < courses; j++) {
        const t0 = j / courses,
          t1 = (j + 1) / courses;
        const value = Math.sin(i * 47.13 + face * 3.7 + j * 27.77) * 741.9;
        const random = value - Math.floor(value);
        tint.set(
          random < (small ? 0.21 : face === 1 ? 0.058 : 0.104)
            ? "#fffdf6"
            : random > 0.67
              ? "#d3ccc7"
              : random > 0.29
                ? "#c9c3bf"
                : "#c0b9b5",
        );
        const stops = [t0, ...limits.filter((t) => t > t0 && t < t1), t1].sort(
          (a, b) => a - b,
        );
        for (let k = 1; k < stops.length; k++) {
          const a = stops[k - 1],
            b = stops[k];
          if (b - a < 1e-8) continue;
          const left = (t: number) => Math.max(x0, (-span * (1 - t)) / 2);
          const right = (t: number) => Math.min(x1, (span * (1 - t)) / 2);
          if (right(a) - left(a) < 1e-8) continue;
          at(left(a), a);
          at(right(a), a);
          at(right(b), b);
          if (right(b) - left(b) > 1e-8) {
            at(left(a), a);
            at(right(b), b);
            at(left(b), b);
          }
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}
