import * as THREE from "three";

/** A tapered, ringed stem and arching pinnate fronds in one indexed mesh.
 * The last (fine) index interval is used only on approach. */
export function palmGeometry() {
  const positions: number[] = [],
    colours: number[] = [],
    base: number[] = [],
    fine: number[] = [];
  const colour = new THREE.Color();
  function vertex(x: number, y: number, z: number, tint: string, factor = 1) {
    positions.push(x, y, z);
    colour.set(tint).multiplyScalar(factor).toArray(colours, colours.length);
    return positions.length / 3 - 1;
  }
  for (let i = 0; i <= 28; i++) {
    const t = i / 28,
      rad =
        0.044 +
        0.017 * (1 - t) +
        0.016 * Math.pow(1 - t, 14) +
        (i % 2 ? 0 : 0.003);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const j = vertex(
        rad * Math.cos(a) + 0.047 * t * t,
        t * 2.16,
        rad * Math.sin(a),
        t > 0.88 ? "#748148" : "#988169",
        0.78 + 0.18 * (i % 2),
      );
      const next = j + (k === 7 ? -7 : 1);
      if (i) base.push(j - 8, j, next, next, next - 8, j - 8);
    }
  }
  for (let j = 0; j < 17; j++) {
    const a = j * 2.39996,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const length = 0.68 + 0.14 * Math.sin(j * 5) - (0.25 * j) / 17,
      lift = 0.08 + j * 0.041;
    const tint = ["#436635", "#56803c", "#708f41", "#46652e"][j % 4];
    const frond = (t: number, s: number, fall: number) => {
      const r = t * length,
        y =
          2.09 +
          lift * t +
          1.24 * t * (1 - t) -
          0.62 * t * t * (1 - j / 18) -
          fall;
      return vertex(
        0.047 + r * dx - s * dz,
        y,
        r * dz + s * dx,
        tint,
        0.46 + 0.46 * t + 0.17 * (j % 3),
      );
    };
    let lastL = frond(0, -0.016, 0),
      lastR = frond(0, 0.016, 0);
    for (let i = 1; i <= 9; i++) {
      const t = i / 9,
        w = 0.008 + 0.053 * Math.sin(t * Math.PI);
      const l = frond(t, -w, 0.008),
        r = frond(t, w, 0);
      base.push(lastL, lastR, l, l, lastR, r);
      for (const side of [-1, 1]) {
        const spread =
          Math.sin(t * Math.PI * 0.89) * (0.125 + 0.022 * Math.sin(j + i * 4));
        const start = side > 0 ? lastR : lastL;
        fine.push(
          start,
          frond(t - 0.024, side * w, 0.003),
          frond(t + 0.115, side * (w + spread), spread * 1.17),
        );
        fine.push(
          start,
          frond(t - 0.052, side * w, 0.003),
          frond(t + 0.03, side * (w + spread * 0.89), spread * 1.3),
        );
      }
      lastL = l;
      lastR = r;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geo.setIndex([...base, ...fine]);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return { geo, far: base.length, near: base.length + fine.length };
}
