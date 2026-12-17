import { describe, it, expect } from "vitest";
import {
  createArchitecturalPane,
  createPlantingGeometry,
} from "@/features/commercial-map/utils/architecturalDetails";

describe("shared daytime geometry", () => {
  it.each([
    ["hedge", 260],
    ["crown", 320],
  ] as const)(
    "keeps the %s inside its original envelope with deterministic colour and no extra passes",
    (kind, triangles) => {
      const mesh = createPlantingGeometry(kind);
      const repeat = createPlantingGeometry(kind);
      const { position, color, normal } = mesh.attributes;
      expect(position.count).toBe(triangles * 3);
      expect(color.count).toBe(position.count);
      expect(normal.count).toBe(position.count);
      expect(mesh.groups).toHaveLength(0);
      expect(position.array).toEqual(repeat.attributes.position.array);
      expect(color.array).toEqual(repeat.attributes.color.array);
      for (const attr of [position, color, normal])
        expect(Array.from(attr.array).every(Number.isFinite)).toBe(true);
      expect(Math.min(...color.array)).toBeGreaterThan(0);
      expect(
        Math.max(...Array.from(position.array, Math.abs)),
      ).toBeLessThanOrEqual(0.5);
      if (kind === "hedge") expect(mesh.boundingBox!.min.y).toBe(-0.5);
      mesh.dispose();
      repeat.dispose();
    },
  );
  it("keeps a common gradient on every pane at the same cost as a box", () => {
    const mesh = createArchitecturalPane();
    expect(mesh.index!.count).toBe(36);
    const { position, color } = mesh.attributes;
    for (let i = 0; i < position.count; i++) {
      expect(color.getZ(i)).toBeCloseTo(position.getY(i) > 0 ? 1.68 : 0.42, 4);
    }
    mesh.dispose();
  });
});

it("joins both palm meshes to the trunk without degenerate tips", async () => {
  const { createResidentialPalm } =
    await import("@/features/commercial-map/utils/lateralResidentialAssets");
  const { Triangle } = await import("three");
  for (const detail of [true, false]) {
    const mesh = createResidentialPalm(detail);
    const pos = mesh.attributes.position;
    const t = new Triangle();
    let roots = 0,
      minimum = Infinity;
    for (let i = 0; i < pos.count; i += 3) {
      t.a.fromBufferAttribute(pos, i);
      t.b.fromBufferAttribute(pos, i + 1);
      t.c.fromBufferAttribute(pos, i + 2);
      if ([t.a, t.b, t.c].some((v) => v.length() < 1e-6)) roots++;
      minimum = Math.min(minimum, t.getArea());
    }
    expect(roots).toEqual(detail ? 44 : 24);
    expect(minimum).toBeGreaterThan(1e-9);
    mesh.dispose();
  }
});
