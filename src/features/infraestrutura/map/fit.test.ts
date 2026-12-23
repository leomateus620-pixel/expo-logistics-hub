import { describe, expect, it } from "vitest";
import { PerspectiveCamera, Vector3 } from "three";
import { frame, type XZ } from "./model";

describe("Enquadramento operacional XZ", () => {
  for (const [w, h, bottom] of [
    [360, 768, true],
    [390, 844, true],
    [768, 1024, false],
    [1078, 768, false],
    [1152, 920, false],
    [1632, 1080, false],
  ] as const) {
    it(
      "mantém os extremos e o centro visíveis com a ficha em " + w + " × " + h,
      () => {
        const candidates: XZ[][] = [
          [[-2, 5]],
          [
            [-22.95, 13.63],
            [-15.16, 13.63],
          ],
          [
            [-27.3, -10.8],
            [-4, 4],
            [9, 11],
            [10, -11],
          ],
          [
            [2, -28],
            [1, 21],
            [11, 11],
          ],
        ];
        for (const points of candidates) {
          const p = frame(points, { w, h, bottom })!;
          const cam = new PerspectiveCamera(p.fov, w / h, 0.1, 1500);
          cam.position.fromArray(p.position!);
          cam.lookAt(...p.target!);
          cam.updateMatrixWorld();
          for (const [x, z] of points) {
            const hit = new Vector3(x, 0.35, z).project(cam);
            const px = ((hit.x + 1) / 2) * w,
              py = ((1 - hit.y) / 2) * h;
            expect(px).toBeGreaterThanOrEqual(33);
            expect(px).toBeLessThanOrEqual(w - (bottom ? 33 : 449));
            expect(py).toBeGreaterThanOrEqual(98);
            expect(py).toBeLessThanOrEqual(bottom ? h * 0.49 - 35 : h - 85);
          }
        }
      },
    );
  }
  it("não inventa destino sem coordenadas", () =>
    expect(frame([], { w: 375, h: 812, bottom: true })).toBeUndefined());
});
