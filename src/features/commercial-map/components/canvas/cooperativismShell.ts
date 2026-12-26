import type { CooperativismLayout } from "../../utils/fenasojaReferenceStructures";
import { shellParts } from "./shellParts";

/** Long glazing and a clipped, glazed gable below the sloping ceiling
 * (2H5A5734). The exterior finishes keep the field survey's brick/steel. */
export function cooperativismShell({
  wall,
  foundation,
  roof,
  facade,
}: CooperativismLayout) {
  const parts = shellParts(),
    { add } = parts;
  const w = wall.width,
    z = wall.frontZ,
    base = foundation.topY;
  const portal = facade.entranceWidth,
    recess = facade.recessDepth,
    h = wall.height;
  const steel = "#373d3d",
    flashing = "#676d69";
  const pitch = roof.rise / roof.halfSpan;
  const gableBase = base + h,
    apex = roof.ridgeY - 0.026;
  const glassWidth = (2 * (apex - gableBase)) / pitch;
  const midY = base + h / 2;
  add("platform", [0, base / 2, 0], [foundation.width, base, foundation.depth]);
  add(
    "platform",
    [0, base * 0.34, z + foundation.frontApronDepth / 2],
    [portal * 1.47, base * 0.68, foundation.frontApronDepth],
    "#ded9cc",
  );
  add(
    "trim",
    [0, base + 0.009, z + 0.04],
    [portal * 1.17, 0.018, 0.113],
    "#f4ede2",
  );
  add("wall", [0, midY, -recess / 2], [w, h, wall.depth - recess]);
  for (const side of [-1, 1]) {
    const x = (side * (w + portal)) / 4;
    add("wall", [x, midY, z - recess / 2], [(w - portal) / 2, h, recess]);
    add(
      "roof",
      [(side * roof.halfSpan) / 2, (roof.ridgeY + roof.eaveY) / 2, 0],
      [roof.slopeLength, roof.thickness, roof.depth],
      "#ffffff",
      [0, 0, -side * roof.angle],
    );
    add(
      "trim",
      [side * roof.halfSpan, roof.eaveY - 0.023, 0],
      [0.046, 0.069, roof.depth],
      flashing,
    );
    const edge = side * (w / 2 + 0.016);
    // Service returns and stepped low wings under the extended eaves.
    const wing = (roof.halfSpan - w / 2) * 0.79;
    const wingTop = roof.eaveY - 0.07;
    add(
      "wall",
      [(side * (w + wing)) / 2, (base + wingTop) / 2, -0.045],
      [wing, wingTop - base, wall.depth * 0.83],
      "#a39990",
    );
    add(
      "trim",
      [(side * (w + wing)) / 2, wingTop, -0.045],
      [wing, 0.032, wall.depth * 0.86],
      steel,
    );
    for (let i = 0; i < 3; i++) {
      const cz = wall.depth * (i - 1) * 0.255;
      add(
        "glass",
        [edge, base + h * 0.774, cz],
        [0.019, h * 0.21, wall.depth * 0.205],
      );
      add(
        "trim",
        [edge + side * 0.01, base + h * 0.774, cz],
        [0.018, 0.018, wall.depth * 0.212],
        steel,
        undefined,
        true,
      );
    }
    // The roof runs past the wall. Close both ends below it.
    const face = side * (z + 0.003);
    add(
      "glass",
      [0, gableBase, face],
      [glassWidth, apex - gableBase, 1],
      side === 1 ? "#e7f0f0" : "#a8b6b8",
      [0, side === 1 ? 0 : Math.PI, 0],
      false,
      true,
    );
    add(
      "trim",
      [0, gableBase, face + side * 0.01],
      [w + 0.03, 0.074, 0.05],
      steel,
    );
    const top = apex - gableBase;
    for (let i = -4; i <= 4; i++) {
      const dx = (i * glassWidth) / 10,
        rise = top - Math.abs(dx) * pitch;
      add(
        "trim",
        [dx, gableBase + rise / 2, face + side * 0.017],
        [0.026, rise, 0.027],
        steel,
      );
    }
    for (const level of [0.25, 0.56]) {
      add(
        "trim",
        [0, gableBase + top * level, face + side * 0.019],
        [glassWidth * (1 - level), 0.026, 0.035],
        steel,
      );
    }
    for (const direction of [-1, 1]) {
      add(
        "trim",
        [
          (direction * roof.halfSpan) / 2,
          (roof.eaveY + roof.ridgeY) / 2,
          side * (roof.depth / 2 - 0.01),
        ],
        [roof.slopeLength, 0.075, 0.042],
        steel,
        [0, 0, -direction * roof.angle],
      );
    }
    add(
      "trim",
      [side * (portal / 2 + 0.036), midY, z + 0.016],
      [0.072, h, 0.054],
      steel,
    );
    add(
      "trim",
      [side * (w / 2 - 0.02), midY, z + 0.019],
      [0.059, h, 0.044],
      steel,
    );
    const wingBay = (w - portal) / 2;
    for (let i = 0; i < facade.sideWindowCount; i++) {
      const b = (wingBay - 0.16) / facade.sideWindowCount,
        cx = side * (portal / 2 + 0.08 + (i + 0.5) * b);
      add(
        "glass",
        [cx, base + h * 0.585, z + 0.013],
        [b - 0.034, h * 0.49, 0.022],
      );
      add(
        "trim",
        [cx, base + h * 0.72, z + 0.03],
        [b - 0.022, 0.016, 0.016],
        steel,
      );
      add(
        "trim",
        [cx, base + h * 0.331, z + 0.025],
        [b, 0.036, 0.051],
        flashing,
      );
      add(
        "trim",
        [cx, base + h * 0.59, z + 0.028],
        [0.009, h * 0.5, 0.012],
        steel,
        undefined,
        true,
      );
    }
    // Clerestory and service bays on the opposite elevation.
    add(
      "glass",
      [side * w * 0.235, base + h * 0.77, -z - 0.014],
      [w * 0.35, h * 0.235, 0.021],
      "#bac4c1",
    );
    for (let i = 1; i < 6; i++)
      add(
        "trim",
        [side * w * (0.061 + i * 0.058), base + h * 0.77, -z - 0.03],
        [0.015, h * 0.24, 0.023],
        steel,
        undefined,
        true,
      );
    add(
      "trim",
      [side * w * 0.235, base + h * 0.63, -z - 0.023],
      [w * 0.37, 0.033, 0.068],
    );
    add(
      "trim",
      [(side * (w + portal)) / 4, base + 0.048, z + 0.013],
      [wingBay, 0.094, 0.026],
      flashing,
    );
    add(
      "trim",
      [side * (portal / 2 - 0.016), midY, z - recess + 0.038],
      [0.031, h, 0.026],
      steel,
    );
    add(
      "trim",
      [
        side * (portal / 2 + 0.096),
        base + facade.entranceHeight - 0.005,
        z + 0.072,
      ],
      [0.026, 0.024, 0.187],
      steel,
      [0.76, 0, 0],
      true,
    );
  }
  add("trim", [0, base + 0.048, -z - 0.013], [w, 0.094, 0.026], flashing);
  add(
    "trim",
    [0, roof.ridgeY + 0.018, 0],
    [0.084, 0.041, roof.depth],
    flashing,
  );
  add(
    "glass",
    [0, facade.entranceCenterY, z - recess + 0.016],
    [portal, facade.entranceHeight, 0.02],
  );
  add(
    "trim",
    [0, facade.entranceCenterY, z - recess + 0.038],
    [0.024, facade.entranceHeight, 0.026],
    steel,
  );
  add(
    "trim",
    [0, base + facade.entranceHeight + 0.072, z + 0.044],
    [portal + 0.25, 0.045, 0.23],
    steel,
    [0.1, 0, 0],
  );
  for (const x of [-0.046, 0.046])
    add(
      "trim",
      [x, base + 0.354, z - recess + 0.06],
      [0.012, 0.17, 0.012],
      "#cdb58e",
      undefined,
      true,
    );
  return parts;
}
