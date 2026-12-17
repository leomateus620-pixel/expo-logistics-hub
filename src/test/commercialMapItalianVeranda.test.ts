import { describe, expect, it } from "vitest";
import { italianVeranda } from "@/features/commercial-map/utils/italianVeranda";

describe("C6 opening onto the square", () => {
  it.each([2.53, 2.57])(
    "seats every tread, landing, column and rail for a %s unit frontage",
    (width) => {
      const depth = 2.57;
      const height = Math.max(width, depth) * 0.84;
      const {
        treads,
        platform,
        boards,
        columns,
        trim,
        height: deck,
      } = italianVeranda(
        width * 0.9,
        depth * 0.31,
        depth * 0.22,
        height * 0.32,
        height * 0.26,
      );
      let y = platform;
      let z = depth * (0.31 + 0.22 * 1.34);
      const rise = (deck - platform) / treads.length;
      for (const step of treads) {
        expect(step.position[1] - step.scale[1] / 2).toBeCloseTo(0);
        expect(step.position[1] + step.scale[1] / 2).toBeCloseTo(y + rise);
        expect(step.position[2] + step.scale[2] / 2).toBeCloseTo(z);
        for (const other of [...boards, ...columns]) {
          const gap = (axis: number) =>
            Math.abs(step.position[axis] - other.position[axis]) -
            (step.scale[axis] + other.scale[axis]) / 2;
          expect(Math.max(gap(0), gap(2))).toBeGreaterThan(-1e-6);
        }
        y += rise;
        z -= step.scale[2];
      }
      expect(boards[0].position[2] + boards[0].scale[2] / 2).toBeCloseTo(z);
      expect(boards[0].position[1] + boards[0].scale[1] / 2).toBeCloseTo(y);
      for (const c of columns)
        expect(c.position[1] - c.scale[1] / 2).toBeCloseTo(y);
      const rails = trim.filter((p) => p.rotation);
      expect(rails).toHaveLength(2);
      for (const r of rails)
        expect(Math.sin(r.rotation![0]) * r.scale[2]).toBeCloseTo(
          y - platform - rise,
        );
    },
  );
});
