import {
  BufferGeometry,
  Color,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Path,
  Shape,
  Vector2,
} from "three";
import { ACCESS_JUNCTION } from "../data/accessJunctionReconstruction";

// Relative registration in DJI_0622: 96 pixels of lettering on a 230 px
// island, 42 px before its centre. Front elevation from 2H5A2648.
const [cx, cz] = ACCESS_JUNCTION.center;
const radius = ACCESS_JUNCTION.islandRadius;
export const TUPARENDI_LANDMARK = {
  text: "FENASOJA",
  ground:
    ACCESS_JUNCTION.elevation +
    ACCESS_JUNCTION.curbRise +
    ACCESS_JUNCTION.sodThickness,
  railHeight: 0.062,
  rail: [cx - 0.36 * radius, cz - 0.06 * radius],
  yaw: -Math.PI / 2,
  length: radius * 0.84,
  height: radius * 0.13,
  depth: radius * 0.045,
  obelisk: [cx - 0.2 * radius, cz],
  obeliskHeight: radius * 0.875,
  obeliskWidth: radius * 0.19,
} as const;

// Outlines in cap-height units. The J hangs below the common rail.
// Only the emblems in this small installation are needed, no runtime font.
const alphabet = {
  F: [[0, 0, 0, 16, 10, 16, 10, 12, 4, 12, 4, 9, 9, 9, 9, 5, 4, 5, 4, 0]],
  E: [
    [
      0, 0, 0, 16, 10, 16, 10, 12, 4, 12, 4, 10, 9, 10, 9, 6, 4, 6, 4, 4, 10, 4,
      10, 0,
    ],
  ],
  N: [[0, 0, 0, 16, 4.5, 16, 10, 7, 10, 16, 14, 16, 14, 0, 9.5, 0, 4, 9, 4, 0]],
  A: [
    [0, 0, 6, 16, 10, 16, 16, 0, 11.5, 0, 10.7, 2.6, 5.3, 2.6, 4.5, 0],
    [6.4, 6, 8, 11, 9.6, 6],
  ],
  S: [
    [
      0, 1, 1, 5, 5, 3.7, 7.2, 4.2, 7.5, 5.6, 2.3, 8, 0.6, 9.7, 0.4, 12, 1.5,
      14.6, 4.5, 16, 8, 16.2, 11.3, 15.1, 10.4, 11.5, 7.1, 12.5, 5.2, 12.2, 5,
      10.8, 10.3, 8.4, 11.8, 6.6, 11.9, 4.1, 10.7, 1.4, 7, -0.3, 3.8, -0.3,
    ],
  ],
  O: [8.3, 3.9].map((r) =>
    Array.from({ length: 16 }, (_, i) => [
      8.3 + r * Math.cos((Math.PI * i) / 8),
      8 + r * Math.sin((Math.PI * i) / 8),
    ]).flat(),
  ),
  J: [[0, -1, 2.4, 1.7, 2.4, 16, 7, 16, 7, 2, 6, -1.2, 3, -4]],
};

function contours(reduced: boolean) {
  let x = 0;
  const points = (path: number[]) =>
    Array.from(
      { length: path.length / 2 },
      (_, i) => new Vector2(path[2 * i] + x, path[2 * i + 1]),
    );
  return [...TUPARENDI_LANDMARK.text].map((letter) => {
    const [outer, ...holes] = alphabet[letter as keyof typeof alphabet];
    const path = (coords: number[]) => {
      const contour = points(coords);
      return reduced && letter === "O"
        ? contour.filter((_, i) => i % 2 === 0)
        : contour;
    };
    const outline = path(outer);
    const shape = new Shape(outline);
    shape.holes = holes.map((coords) => new Path(path(coords)));
    x = Math.max(...outline.map((p) => p.x)) + 1.15;
    return shape;
  });
}

/** One static vertex-coloured stream for the lettering, plinth, cut-metal
 * silhouette and small botanical motif. It shares the existing gable draw. */
export function tuparendiLandmarkGeometry(ground: number, reduced: boolean) {
  const l = TUPARENDI_LANDMARK;
  const railY = ground + l.railHeight;
  const letters = new ExtrudeGeometry(contours(reduced), {
    depth: l.depth,
    bevelEnabled: false,
    steps: 1,
  });
  letters.computeBoundingBox();
  const end = letters.boundingBox!.max.x;
  letters.translate(-end / 2, 0, -l.depth / 2);
  letters.scale(l.length / end, l.height / 16, 1);
  letters.rotateY(l.yaw);
  letters.translate(l.rail[0], railY, l.rail[1]);
  const positions = Array.from(letters.attributes.position.array);
  const colors: number[] = [];
  const paint = new Color();
  const white = new Color("#f4f0e4"),
    edge = new Color("#d7d2bf");
  const normals = letters.attributes.normal;
  for (let i = 0; i < normals.count; i++) {
    (normals.getX(i) < -0.99 ? white : edge).toArray(colors, i * 3);
  }
  letters.dispose();

  type Point = [number, number, number];
  function face(tone: string, a: Point, b: Point, c: Point, d?: Point) {
    paint.set(tone);
    for (const point of d ? [a, b, c, a, c, d] : [a, b, c]) {
      positions.push(...point);
      colors.push(paint.r, paint.g, paint.b);
    }
  }
  function prism(
    tone: string,
    x: number,
    z: number,
    bottom: number,
    top: number,
    depth: number,
    length: number,
  ) {
    const rect = (y: number): Point[] => [
      [x - depth, y, z - length],
      [x - depth, y, z + length],
      [x + depth, y, z + length],
      [x + depth, y, z - length],
    ];
    const lower = rect(bottom),
      upper = rect(top);
    face(tone, upper[0], upper[1], upper[2], upper[3]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(tone, lower[i], lower[j], upper[j], upper[i]);
    }
  }
  prism(
    "#edeada",
    l.rail[0],
    l.rail[1],
    railY - 0.019,
    railY,
    0.04,
    l.length / 2,
  );
  for (const offset of reduced ? [-0.46, 0.46] : [-0.46, 0, 0.46]) {
    prism(
      "#726855",
      l.rail[0],
      l.rail[1] + offset * l.length,
      ground,
      railY - 0.019,
      0.013,
      0.012,
    );
  }
  const [x, z] = l.obelisk;
  const top = ground + l.obeliskHeight;
  const half = l.obeliskWidth / 2;
  const apex: Point = [x, top, z];
  const frontLeft: Point = [x - 0.075, ground, z - half],
    frontRight: Point = [x - 0.075, ground, z + half];
  const back: Point = [x + 0.12, ground, z];
  face("#d7a34e", frontLeft, frontRight, apex);
  face("#c18a43", frontRight, back, apex);
  face("#bd8742", back, frontLeft, apex);
  // Raised dark strokes approximate the pod and sun perforations in
  // 2H5A2648. The silhouette is the same on economy graphics.
  const engraving = (u: number, v: number): Point => [
    x - 0.075 * (1 - v) - 0.002,
    ground + v * l.obeliskHeight,
    z + u * half,
  ];
  for (let i = 0; i < 9; i++) {
    const u = (i - 4) / 6;
    face(
      "#855124",
      engraving(u - 0.02, 0.08),
      engraving(u + 0.02, 0.08),
      engraving(u * 0.42, 0.206),
    );
  }
  if (!reduced) {
    // Sunburst behind the seeds, sharply notched like the pierced plate.
    for (let i = 0; i < 11; i++) {
      const u = (i - 5) * 0.112;
      const v = 0.273 + 0.034 * Math.cos((i - 5) * 0.51);
      face(
        "#855124",
        engraving(u - 0.052, 0.22),
        engraving(u - 0.026, 0.22),
        engraving(u, v),
      );
      face(
        "#855124",
        engraving(u + 0.026, 0.22),
        engraving(u + 0.052, 0.22),
        engraving(u, v),
      );
    }
    const stem = (i: number) => 0.29 * Math.sin(i * 0.92) * (1 - i / 17);
    for (let i = 0; i < 14; i++) {
      const v = 0.25 + i * 0.043,
        a = stem(i),
        b = stem(i + 1);
      face(
        "#855124",
        engraving(a - 0.013, v),
        engraving(a + 0.013, v),
        engraving(b + 0.013, v + 0.043),
        engraving(b - 0.013, v + 0.043),
      );
      if (i % 2 === 0) {
        const tip = a + (i % 4 ? -1 : 1) * 0.34 * (1 - i / 17);
        face(
          "#945d29",
          engraving(a, v),
          engraving((a + tip) / 2 + 0.052, v + 0.013),
          engraving(tip, v + 0.047),
          engraving((a + tip) / 2 - 0.052, v + 0.024),
        );
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
