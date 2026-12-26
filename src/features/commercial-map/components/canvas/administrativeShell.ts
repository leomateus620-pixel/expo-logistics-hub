import type { AdministrativeCenterEntranceLayout } from "../../utils/administrativeCenterEntrance";
import { shellParts } from "./shellParts";

/** DJI_0490 and 0493, looking across Brasília. The long axis is local X.
 * Do not reproduce the white festival tent that masks the lower openings. */
export function administrativeShell(
  layout: AdministrativeCenterEntranceLayout,
  height: number,
) {
  const parts = shellParts(),
    { add } = parts;
  const {
    body: { width: w, depth: d, centerZ: z },
    promenade,
  } = layout;
  const floor = 0.09,
    wall = height * 0.76,
    eave = floor + wall,
    rise = height * 0.088;
  const half = d / 2 + 0.065,
    span = Math.hypot(half, rise),
    pitch = Math.atan2(rise, half);
  const trim = "#f6f5ea",
    steel = "#4c5655",
    zinc = "#e2dbce";
  add("wall", [0, floor + wall / 2, z], [w, wall, d]);
  add("platform", [0, 0.055, z], [w + 0.024, 0.24, d + 0.024], "#966849");
  // Flat coping on the short masonry ends. Each roof slope meets the
  // ridge exactly, with the small replacement sheets in the same plane.
  for (const side of [-1, 1]) {
    const x = (side * w) / 2;
    add(
      "wall",
      [x, eave - 0.01, z],
      [d, rise + 0.01, 1],
      "#f6f6ed",
      [0, (side * Math.PI) / 2, 0],
      false,
      true,
    );
    for (const slope of [-1, 1]) {
      add(
        "trim",
        [x, eave + rise / 2 + 0.04, z + (slope * half) / 2],
        [0.055, 0.126, span + 0.02],
        trim,
        [slope * pitch, 0, 0],
      );
    }
    const face = z + (side * d) / 2;
    const panels = 18;
    for (let i = 0; i < panels; i++) {
      const tint = [2, 7, 13].includes(i + (side < 0 ? 2 : 0))
        ? "#d0c5bb"
        : i % 3 === 0
          ? "#ebe4da"
          : "#faf5ed";
      add(
        "roof",
        [
          ((i + 0.5 - panels / 2) * (w - 0.024)) / panels,
          eave + rise / 2,
          z + (side * half) / 2,
        ],
        [(w - 0.024) / panels, 0.036, span],
        tint,
        [side * pitch, 0, 0],
      );
    }
    add("trim", [0, eave - 0.02, z + side * half], [w, 0.052, 0.06], "#78807a");
    add(
      "trim",
      [0, eave - 0.086, face + side * 0.018],
      [w, 0.064, 0.052],
      trim,
    );
    add(
      "trim",
      [0, floor + wall * 0.468, face + side * 0.017],
      [w, 0.042, 0.045],
      trim,
    );
    for (const end of [-1, 1]) {
      add(
        "trim",
        [end * (w / 2 - 0.044), eave / 2, face + side * 0.028],
        [0.025, eave, 0.026],
        "#7b8078",
      );
    }
    // Upper steel awning windows, three panes per bay and projecting sills.
    for (const row of [0, 1]) {
      const n = side === 1 ? (row ? 12 : 9) : row ? 9 : 6;
      const bay = (w * (side === 1 ? 0.766 : 0.72)) / n;
      const y = floor + wall * (row ? 0.718 : 0.275),
        h = wall * (row ? 0.307 : 0.213);
      for (let i = 0; i < n; i++) {
        const cx = bay * (i - (n - 1) * 0.5) + (row ? 0 : w * 0.034),
          b = bay * 0.904;
        add(
          "trim",
          [cx, y, face + side * 0.009],
          [b + 0.024, h + 0.024, 0.024],
          steel,
        );
        add(
          "glass",
          [cx, y, face + side * 0.024],
          [b, h, 0.012],
          i % 3 === 0 ? "#d1d9d6" : "#f0ece7",
        );
        add(
          "trim",
          [cx, y - h / 2 - 0.014, face + side * 0.039],
          [b + 0.04, 0.018, 0.076],
          "#c0b7a3",
        );
        for (const k of [-1, 1]) {
          add(
            "trim",
            [cx + (k * b) / 6, y, face + side * 0.034],
            [0.009, h, 0.011],
            "#83847e",
            undefined,
            true,
          );
          add(
            "trim",
            [cx, y + (k * h) / 6, face + side * 0.034],
            [b, 0.011, 0.011],
            steel,
            undefined,
            true,
          );
        }
      }
    }
  }
  add("trim", [0, eave + rise + 0.013, z], [w, 0.035, 0.092], "#a4998d");
  const front = z + d / 2;
  for (const { minX, maxX, minZ, maxZ, elevation, height: slab } of promenade) {
    const cx = (minX + maxX) / 2,
      cz = (minZ + maxZ) / 2;
    add(
      "platform",
      [cx, elevation - slab / 2, cz],
      [maxX - minX, slab, maxZ - minZ],
    );
    const alongX = maxX - minX > maxZ - minZ;
    const count = Math.ceil(Math.max(maxX - minX, maxZ - minZ) / 0.27);
    for (let i = 1; i < count; i++)
      add(
        "platform",
        [
          alongX ? minX + (i * (maxX - minX)) / count : cx,
          elevation + 0.0008,
          alongX ? cz : minZ + (i * (maxZ - minZ)) / count,
        ],
        [alongX ? 0.004 : maxX - minX, 0.0018, alongX ? maxZ - minZ : 0.004],
        "#87827b",
        undefined,
        true,
      );
  }
  // The end facing the avenue is a return wall with a narrow service hood.
  add(
    "trim",
    [-w / 2 - 0.074, 0.725, z],
    [0.18, 0.045, d * 0.82],
    zinc,
    [0, 0, 0.089],
  );
  add("trim", [-w / 2 - 0.016, 0.69, z], [0.042, 0.052, d * 0.84], steel);
  for (const dx of [-1, 0, 1]) {
    const cz = z + dx * d * 0.264;
    add("glass", [-w / 2 - 0.016, 1.03, cz], [0.024, 0.28, d * 0.203]);
    add("trim", [-w / 2 - 0.035, 1.03, cz], [0.018, 0.017, d * 0.207], steel);
    add("trim", [-w / 2 - 0.035, 1.03, cz], [0.018, 0.286, 0.016], steel);
    add(
      "trim",
      [-w / 2 - 0.073, 0.648, cz],
      [0.164, 0.018, 0.021],
      steel,
      [0, 0, 0.65],
      true,
    );
  }
  const door = -0.425 * w;
  add("glass", [door, 0.355, front + 0.016], [0.45, 0.574, 0.024]);
  for (const dx of [-0.23, 0, 0.23])
    add("trim", [door + dx, 0.358, front + 0.034], [0.021, 0.59, 0.027], steel);
  add(
    "trim",
    [door, 0.669, front + 0.109],
    [0.58, 0.036, 0.25],
    trim,
    [0.08, 0, 0],
  );
  for (const [x, side] of [
    [-0.416, 1],
    [0.407, -1],
    [-0.23, -1],
  ]) {
    const face = z + (side * d) / 2;
    add(
      "trim",
      [x * w, 0.762, face + side * 0.074],
      [0.185, 0.106, 0.106],
      "#e1dfd6",
      undefined,
      true,
    );
    add(
      "trim",
      [x * w, 0.762, face + side * 0.132],
      [0.095, 0.076, 0.008],
      "#666864",
      undefined,
      true,
    );
    for (let i = 0; i < 5; i++)
      add(
        "trim",
        [x * w, 0.733 + 0.014 * i, face + side * 0.139],
        [0.097, 0.004, 0.009],
        trim,
        undefined,
        true,
      );
  }
  return parts;
}
