import { PAVILION_COURTYARD } from "@/features/commercial-map/data/pavilionCourtyard";
import { describe, expect, it } from "vitest";
import {
  Box3,
  Color,
  Euler,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Ray,
  Vector3,
} from "three";
import { OFFICIAL_REFERENCE_ENTITIES } from "@/features/commercial-map/data/officialReference2026";
import {
  PAVILION_ARCHITECTURE_RENDER_BUDGET,
  PHOTOGRAPHED_PAVILION_IDS,
  resolvePavilionArchitecture2026,
} from "@/features/commercial-map/data/pavilionArchitecture2026";
import {
  createPavilionArchitectureLayout,
  pavilionArchitectureEaveY,
  pavilionArchitectureHeight,
  pavilionArchitectureSignPose,
} from "@/features/commercial-map/utils/pavilionArchitectureLayout";
import {
  COMMERCIAL_PAVILION_DEFINITIONS,
  commercialPavilionModelBounds,
  createCommercialPavilionLayout,
} from "@/features/commercial-map/utils/commercialPavilions";
import { resolveCommercialPavilionModulePlan } from "@/features/commercial-map/utils/commercialPavilionModules";
import { strategicLandmarkBounds } from "@/features/commercial-map/utils/landmarks";
import { pavilion5ExteriorSection } from "@/features/commercial-map/utils/pavilion5Architecture";
import { exporuralPavilion5ExteriorLift } from "@/features/commercial-map/utils/exporuralLandscape";
import { buildPavilionConnectedComplex } from "@/features/commercial-map/utils/pavilionConnectedComplex";
import { buildBrigadaMilitaryWingPresentation } from "@/features/commercial-map/utils/brigadaMilitaryWingConnection";
import { createPavilionJoinGeometry } from "@/features/commercial-map/components/canvas/pavilions/PavilionConnectedComplex";
import { createPavilion3SheetMap } from "@/features/commercial-map/components/canvas/pavilions/pavilionRoofDetails";
import {
  applyPavilionMaterialPresentation,
  pavilionFrameTints,
} from "@/features/commercial-map/components/canvas/pavilions/PavilionArchitectureMaterials";
import { PAVILION_ARCHITECTURE_PALETTES } from "@/features/commercial-map/data/pavilionArchitecturePalettes";

function officialLayout(id: (typeof PHOTOGRAPHED_PAVILION_IDS)[number]) {
  const entity = OFFICIAL_REFERENCE_ENTITIES.find(
    (candidate) => candidate.publicIdentifier === id,
  )!;
  const definition = COMMERCIAL_PAVILION_DEFINITIONS[id];
  const bounds = commercialPavilionModelBounds(
    strategicLandmarkBounds(entity),
    definition.facingRadians,
  );
  return createCommercialPavilionLayout(
    bounds,
    definition,
    undefined,
    resolveCommercialPavilionModulePlan(entity),
  );
}

describe("arquitetura fotográfica dos pavilhões", () => {
  it("identifica exatamente as placas e exclui os landmarks B12/B13 e os outros pavilhões", () => {
    expect(
      PHOTOGRAPHED_PAVILION_IDS.map((id) => [
        id,
        resolvePavilionArchitecture2026(id)?.pavilionNumber,
      ]),
    ).toEqual([
      ["B1", 1],
      ["B3", 12],
      ["B4", 8],
      ["B5", 13],
      ["B6", 3],
      ["B8", 5],
      ["B10", 7],
    ]);
    for (const id of ["B2", "B12", "B13", "B1-extra"])
      expect(resolvePavilionArchitecture2026(id)).toBeNull();
    expect(
      Object.values(PHOTOGRAPHED_PAVILION_IDS).every(
        (id) =>
          !resolvePavilionArchitecture2026(id)!.photos.includes(
            "WhatsApp Image 2026-10-30 at 10.39.51 (1).jpeg",
          ),
      ),
    ).toBe(true);
  });

  it.each(PHOTOGRAPHED_PAVILION_IDS)(
    "%s não modifica planta, orientação, acessos nem cota do piso",
    (id) => {
      const layout = officialLayout(id);
      const before = JSON.stringify(layout);
      const plan = resolveCommercialPavilionModulePlan({
        publicIdentifier: id,
      })!;
      const planBefore = JSON.stringify(plan);
      const detailed = createPavilionArchitectureLayout(layout, true)!;
      const reduced = createPavilionArchitectureLayout(layout, false)!;
      expect(JSON.stringify(layout)).toBe(before);
      expect(JSON.stringify(plan)).toBe(planBefore);
      expect(detailed.floorY).toBe(layout.interior.floorY);
      expect(detailed.frontZ).toBe(layout.exterior.shell.frontZ);
      expect(detailed.eaveY).toBe(pavilionArchitectureEaveY(layout));
      expect(reduced.batches.roof).toEqual(detailed.batches.roof);
      expect(reduced.ventilators).toEqual(detailed.ventilators);
      expect(reduced.batches.wall).toEqual(detailed.batches.wall);
      expect(reduced.batches.cladding).toEqual(detailed.batches.cladding);
      const exteriorSilhouette = (profile: typeof reduced) =>
        profile.triangles.filter((triangle) => triangle.material !== "metal");
      expect(exteriorSilhouette(reduced)).toEqual(exteriorSilhouette(detailed));
      if (id === "B8")
        expect(reduced.triangles.length).toBeLessThan(
          detailed.triangles.length,
        );
    },
  );

  it.each(PHOTOGRAPHED_PAVILION_IDS)(
    "%s usa lotes de desenho finitos e mantém estrutura fora do conteúdo comercial",
    (id) => {
      const layout = officialLayout(id);
      const architecture = createPavilionArchitectureLayout(layout)!;
      expect(
        Object.keys(architecture.batches).length +
          new Set(architecture.triangles.map((item) => item.material)).size,
      ).toBeLessThanOrEqual(
        PAVILION_ARCHITECTURE_RENDER_BUDGET.maxBatchesPerPavilion,
      );
      expect(architecture.boxCount).toBeLessThan(
        PAVILION_ARCHITECTURE_RENDER_BUDGET.maxBoxesPerPavilion,
      );
      for (const [material, instances] of Object.entries(architecture.batches))
        for (const instance of instances) {
          expect(instance.position.every(Number.isFinite)).toBe(true);
          expect(
            instance.scale.every(
              (value) => value > 0 && Number.isFinite(value),
            ),
          ).toBe(true);
          expect((instance.rotation ?? []).every(Number.isFinite)).toBe(true);
          // Low wall/column/gate boxes belong to the perimeter, never to the module floor.
          if (
            material !== "platform" &&
            instance.position[1] + instance.scale[1] / 2 <
              architecture.eaveY * 0.8
          ) {
            expect(
              Math.abs(instance.position[0]) >=
                layout.interior.clearWidth / 2 ||
                Math.abs(instance.position[2]) >=
                  layout.interior.clearDepth / 2,
            ).toBe(true);
          }
        }
      for (const triangle of architecture.triangles) {
        expect(triangle.vertices).toHaveLength(3);
        expect(triangle.vertices.flat().every(Number.isFinite)).toBe(true);
      }
    },
  );

  it.each(PHOTOGRAPHED_PAVILION_IDS)(
    "%s recorta alvenaria nas esquadrias sem sobrepor portões e janelas",
    (id) => {
      const layout = officialLayout(id);
      const architecture = createPavilionArchitectureLayout(layout)!;
      const holes = architecture.facadeOpenings;
      expect(
        holes.every((hole) => hole.y + hole.height / 2 < architecture.eaveY),
      ).toBe(true);
      for (let i = 0; i < holes.length; i++)
        for (let j = i + 1; j < holes.length; j++) {
          const a = holes[i],
            b = holes[j];
          expect(
            Math.abs(a.x - b.x) >= (a.width + b.width) / 2 - 1e-8 ||
              Math.abs(a.y - b.y) >= (a.height + b.height) / 2 - 1e-8,
          ).toBe(true);
        }
      for (const material of ["wall", "brick", "cladding", "accent"] as const)
        for (const piece of architecture.batches[material] ?? []) {
          if (
            Math.abs(piece.position[2] - architecture.frontZ) > 0.1 ||
            piece.rotation
          )
            continue;
          for (const hole of holes) {
            const intersects =
              Math.abs(piece.position[0] - hole.x) <
                (piece.scale[0] + hole.width) / 2 - 1e-8 &&
              Math.abs(piece.position[1] - hole.y) <
                (piece.scale[1] + hole.height) / 2 - 1e-8;
            expect(intersects).toBe(false);
          }
        }
    },
  );

  it.each(PHOTOGRAPHED_PAVILION_IDS)(
    "%s usa altura de fachada e placa proporcionais, sem mudar a cota do piso",
    (id) => {
      const layout = officialLayout(id);
      const profile = resolvePavilionArchitecture2026(id)!;
      expect(pavilionArchitectureHeight(layout)).toBe(
        layout.exterior.shell.width * profile.facadeHeightToWidth,
      );
      const sign = pavilionArchitectureSignPose(layout);
      expect(sign.width / layout.exterior.shell.width).toBeLessThan(0.23);
      expect(sign.height).toBeLessThanOrEqual(
        pavilionArchitectureHeight(layout) * (id === "B8" ? 0.17 : 0.12),
      );
      expect(sign.width / sign.height).toBe(4);
      expect(sign.position[2] - sign.supportDepth).toBeCloseTo(
        sign.supportSurfaceZ,
        12,
      );
      expect(sign.supportDepth).toBeGreaterThan(sign.height * 0.085);
      expect(sign.supportSurfaceZ).toBeGreaterThanOrEqual(
        layout.exterior.shell.frontZ,
      );
    },
  );

  it.each(PHOTOGRAPHED_PAVILION_IDS)(
    "%s fixa os dois suportes da placa em superfícies físicas existentes",
    (id) => {
      const layout = officialLayout(id),
        sign = pavilionArchitectureSignPose(layout);
      const architecture = createPavilionArchitectureLayout(layout)!;
      const box = new Box3(
        new Vector3(-0.500001, -0.500001, -0.500001),
        new Vector3(0.500001, 0.500001, 0.500001),
      );
      for (const side of [-1, 1]) {
        const attachment = new Vector3(
          side * sign.width * 0.34,
          sign.supportAnchorY,
          -sign.supportDepth,
        )
          .applyEuler(new Euler(...sign.rotation))
          .add(new Vector3(...sign.position));
        const attached = Object.values(architecture.batches)
          .flat()
          .some((part) => {
            const matrix = new Matrix4().compose(
              new Vector3(...part.position),
              new Quaternion().setFromEuler(
                new Euler(...(part.rotation ?? [0, 0, 0])),
              ),
              new Vector3(...part.scale),
            );
            return box.containsPoint(
              attachment.clone().applyMatrix4(matrix.invert()),
            );
          });
        expect(attached).toBe(true);
      }
    },
  );

  it.each(PHOTOGRAPHED_PAVILION_IDS)(
    "%s deixa o centro e todos os cantos da placa sem corte pela própria arquitetura",
    (id) => {
      const layout = officialLayout(id);
      const sign = pavilionArchitectureSignPose(layout);
      const architecture = createPavilionArchitectureLayout(layout)!;
      const box = new Box3(
        new Vector3(-0.5, -0.5, -0.5),
        new Vector3(0.5, 0.5, 0.5),
      );
      const transforms = Object.values(architecture.batches)
        .flat()
        .map((part) => {
          const matrix = new Matrix4().compose(
            new Vector3(...part.position),
            new Quaternion().setFromEuler(
              new Euler(...(part.rotation ?? [0, 0, 0])),
            ),
            new Vector3(...part.scale),
          );
          return { matrix, inverse: matrix.clone().invert() };
        });
      for (const [x, y] of [
        [0, 0],
        [-0.5, -0.5],
        [-0.5, 0.5],
        [0.5, -0.5],
        [0.5, 0.5],
      ]) {
        const origin = new Vector3(x * sign.width, y * sign.height, 0)
          .applyEuler(new Euler(...sign.rotation))
          .add(new Vector3(...sign.position));
        for (const direction of [
          new Vector3(0, 0, 1),
          new Vector3(-0.55, 0.16, 1).normalize(),
          new Vector3(0.55, 0.16, 1).normalize(),
          new Vector3(0, 0.6, 1).normalize(),
        ]) {
          const ray = new Ray(origin, direction);
          for (const transform of transforms)
            expect(
              ray
                .clone()
                .applyMatrix4(transform.inverse)
                .intersectBox(box, new Vector3()),
            ).toBeNull();
          for (const triangle of architecture.triangles)
            expect(
              ray.intersectTriangle(
                ...(triangle.vertices.map((point) => new Vector3(...point)) as [
                  Vector3,
                  Vector3,
                  Vector3,
                ]),
                false,
                new Vector3(),
              ),
            ).toBeNull();
        }
      }
    },
  );

  it.each(
    PHOTOGRAPHED_PAVILION_IDS.filter((id) => id !== "B8" && id !== "B10"),
  )(
    "%s mantém nervuras e travessas dos portões na família escura opaca",
    (id) => {
      const architecture = createPavilionArchitectureLayout(
        officialLayout(id),
      )!;
      const gates = architecture.facadeOpenings.filter(
        (opening) => opening.kind === "gate",
      );
      const gateFacesAndRibs = architecture.batches.dark ?? [];
      expect(gateFacesAndRibs).toHaveLength(gates.length * 11);
    },
  );

  it("mantém platibanda no 1 e troca as coberturas sem evidência de 8 e 13 por duas águas", () => {
    const one = createPavilionArchitectureLayout(officialLayout("B1"))!;
    expect(one.profile.roof).toBe("concealed-low-gable");
    expect(one.triangles).toHaveLength(0);
    expect(one.canopyFrontZ).toBeNull();
    for (const id of ["B4", "B5"] as const) {
      const architecture = createPavilionArchitectureLayout(
        officialLayout(id),
      )!;
      expect(architecture.profile.roof).toBe("gable");
      expect(architecture.triangles).toHaveLength(2);
      expect(architecture.canopyFrontZ).toBeGreaterThan(architecture.frontZ);
      expect(
        architecture.facadeOpenings.filter(
          (opening) => opening.kind === "gate",
        ),
      ).toHaveLength(2);
    }
  });

  it("fecha a cobertura do P5 e apoia ambos os beirais e as duas empenas na mesma seção", () => {
    const layout = officialLayout("B8");
    const architecture = createPavilionArchitectureLayout(layout)!;
    const section = pavilion5ExteriorSection(
      layout,
      pavilionArchitectureHeight(layout),
    );
    const roof = architecture.triangles.filter(
      (triangle) => triangle.material === "roof",
    );
    const edgeCounts = new Map<string, number>();
    for (const { vertices } of roof) {
      for (let index = 0; index < vertices.length; index++) {
        const key = [vertices[index], vertices[(index + 1) % vertices.length]]
          .map((point) => point.join(","))
          .sort()
          .join("|");
        edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
      }
      for (const [x, , z] of vertices) {
        expect(Math.abs(x)).toBeLessThanOrEqual(layout.width / 2);
        expect(Math.abs(z)).toBeLessThanOrEqual(layout.depth / 2);
      }
    }
    expect(architecture.profile.roof).toBe("longitudinal-low-gable");
    expect(roof).toHaveLength(20);
    expect([...edgeCounts.values()].every((count) => count === 2)).toBe(true);
    expect(architecture.batches.roof).toBeUndefined();
    expect(section.ridgeY).toBeGreaterThan(section.eaveY);
    expect(section.fascia.top).toBeGreaterThan(0.8);
    expect(section.fascia.top).toBeLessThan(0.85);
    expect(
      (section.soffitAt(0) - section.eaveY) / section.wallHalfZ,
    ).toBeLessThan(0.07);
    for (const gable of architecture.triangles.filter(
      (triangle) => triangle.material === "cladding",
    )) {
      for (const [, y, z] of gable.vertices)
        expect(y).toBeCloseTo(section.soffitAt(z), 12);
    }
    for (const direction of [-1, 1]) {
      const wallPlane = direction * section.wallHalfZ;
      const wall = architecture.batches.brick!.find(
        (piece) =>
          Math.abs(
            piece.position[2] + (direction * piece.scale[2]) / 2 - wallPlane,
          ) < 1e-8,
      );
      expect(wall).toBeDefined();
      expect(wall!.position[1] + wall!.scale[1] / 2).toBeCloseTo(
        section.soffitAt(wallPlane),
        12,
      );
    }
  });

  it("fixa a fachada fotografada no acesso sul e mantém a faixa e os balizadores fora da passagem", () => {
    const layout = officialLayout("B8");
    const architecture = createPavilionArchitectureLayout(layout)!;
    const plan = resolveCommercialPavilionModulePlan({
      publicIdentifier: "B8",
    })!;
    const sign = pavilionArchitectureSignPose(layout);
    const { fascia } = pavilion5ExteriorSection(
      layout,
      pavilionArchitectureHeight(layout),
    );
    const gate = architecture.facadeOpenings.find(
      (opening) => opening.kind === "gate",
    )!;
    const sideDoor = architecture.batches.dark?.find(
      (piece) =>
        Math.abs(piece.position[0]) > layout.exterior.shell.width * 0.45,
    );
    expect(gate.x).toBe(0);
    expect(gate.y + gate.height / 2).toBeLessThan(fascia.bottom);
    expect(sideDoor).toBeDefined();
    expect(fascia.width).toBeLessThan(layout.exterior.shell.width / 2);
    expect(sign.supportSurfaceZ).toBe(fascia.front);
    expect(plan.cells).toHaveLength(81);
    expect(plan.wallAccesses?.map((access) => access.id)).toEqual([
      "north-central-exit",
      "west-central-entrance",
      "south-central-exit",
    ]);
    const bollards = architecture.batches.metal!.filter(
      (piece) =>
        piece.position[2] > architecture.frontZ && piece.scale[1] > 0.06,
    );
    expect(bollards).toHaveLength(6);
    expect(
      bollards.every(
        (piece) =>
          Math.abs(piece.position[0]) - piece.scale[0] / 2 > gate.width / 2,
      ),
    ).toBe(true);
  });

  it("apoia a fachada no patamar Exporural e conserva a cota cadastral no corte", () => {
    const layout = officialLayout("B8");
    const lift = exporuralPavilion5ExteriorLift(OFFICIAL_REFERENCE_ENTITIES);
    expect(lift).toBeCloseTo(0.245, 12);
    expect(
      exporuralPavilion5ExteriorLift(
        OFFICIAL_REFERENCE_ENTITIES.filter(
          (entity) => entity.publicIdentifier !== "Q-R-14",
        ),
      ),
    ).toBe(0);
    const architecture = createPavilionArchitectureLayout(layout, true, lift)!;
    const foundation = architecture.batches.platform!.find(
      (piece) => piece.scale[0] === layout.exterior.shell.width,
    )!;
    expect(foundation.position[1] - foundation.scale[1] / 2 + lift).toBeCloseTo(
      0,
      12,
    );
    const mainGate = architecture.facadeOpenings.find(
      (opening) => opening.kind === "gate",
    )!;
    const frontApron = architecture.batches.platform!.find(
      (piece) => piece.position[2] > layout.exterior.shell.frontZ,
    )!;
    const sideApron = architecture.batches.platform!.find(
      (piece) => piece.position[0] > layout.exterior.shell.width / 2,
    )!;
    for (const platform of [frontApron, sideApron])
      expect(platform.position[1] + platform.scale[1] / 2).toBeCloseTo(
        mainGate.y - mainGate.height / 2,
        12,
      );
    expect(architecture.floorY).toBe(layout.interior.floorY);
  });
});

it("contabiliza a geometria de cada acabamento uma vez na cena externa", async () => {
  const { BoxGeometry } = await import("three");
  const { pavilionSurfaceBatches } =
    await import("@/features/commercial-map/components/canvas/pavilions/pavilionSurfaceBatches");
  const box = new BoxGeometry();
  for (const detail of [true, false]) {
    let calls = 0;
    for (const id of PHOTOGRAPHED_PAVILION_IDS) {
      const architecture = createPavilionArchitectureLayout(
        officialLayout(id),
        detail,
      )!;
      const { boxes, surfaces, frameRanges, floor } = pavilionSurfaceBatches(
        architecture,
        box,
      );
      if (id === "B1" || id === "B6") {
        expect(boxes.platform).toBeUndefined();
        expect(floor).toBe(architecture.batches.platform![0]);
      }
      if (frameRanges) {
        expect(boxes.trim).toEqual([
          ...architecture.batches.trim!,
          ...architecture.batches.metal!,
          ...(architecture.batches.accent ?? []),
        ]);
      }
      // Include the separately instanced exhausts and the P7 path. B1 and
      // B6 reuse their existing threshold draw for the matching slab.
      calls +=
        Object.keys(boxes).length +
        surfaces.length +
        Number(!!architecture.ventilators?.length) +
        Number(id === "B10");
      for (const { key, geometry } of surfaces) {
        expect(boxes[key]).toBeUndefined();
        const triangles = architecture.triangles.filter(
          (t) => t.material === key,
        ).length;
        const instances = architecture.batches[key]?.length ?? 0;
        expect(geometry.attributes.position.count).toBe(
          3 * triangles + 36 * instances,
        );
        expect(geometry.boundingSphere?.radius).toBeGreaterThan(0);
        geometry.dispose();
      }
    }
    expect(calls).toBeLessThanOrEqual(
      PAVILION_ARCHITECTURE_RENDER_BUDGET.targetAddedColorCalls,
    );
  }
  box.dispose();
});

it.each(["B3", "B4", "B5"] as const)(
  "%s conecta o limite do pátio ao piso no mesmo grupo da fachada",
  (id) => {
    const layout = officialLayout(id);
    for (const detail of [false, true]) {
      const arch = createPavilionArchitectureLayout(layout, detail)!;
      const platform = arch.batches.platform!;
      const slabs = platform.filter((b) => b.position[2] <= layout.depth / 2);
      const bounds = slabs.map(({ position, scale }) =>
        new Box3().setFromCenterAndSize(
          new Vector3(...position),
          new Vector3(...scale),
        ),
      );
      const [floor, nose, lateral, west] = bounds;
      expect(bounds).toHaveLength(4);
      expect(nose.min.z).toBeCloseTo(floor.max.z, 10);
      expect(nose.max.z).toBeCloseTo(layout.depth / 2, 10);
      expect(nose.min.x).toBeCloseTo(-layout.width / 2, 10);
      expect(nose.max.x).toBeCloseTo(layout.width / 2, 10);
      expect(lateral.max.x).toBeCloseTo(floor.min.x, 10);
      expect(west.min.x).toBeCloseTo(floor.max.x, 10);
      expect(west.min.z).toBeCloseTo(
        id === "B3" ? floor.min.z : layout.depth / 2 - 1,
        10,
      );
      expect(lateral.min.z).toBeCloseTo(layout.depth / 2 - 1, 10);
      for (const flank of [west, lateral])
        expect(flank.max.z).toBeCloseTo(nose.min.z, 10);
      for (let i = 1; i < bounds.length; ++i) {
        expect(bounds[i].max.y).toBeCloseTo(PAVILION_COURTYARD.elevation, 10);
        for (let j = 0; j < i; ++j) {
          const size = bounds[i]
            .clone()
            .intersect(bounds[j])
            .getSize(new Vector3());
          expect(size.x * size.y * size.z).toBeLessThan(1e-10);
        }
      }
      for (const gate of arch.facadeOpenings.filter((g) => g.kind === "gate")) {
        expect(gate.x - gate.width / 2).toBeGreaterThan(nose.min.x);
        expect(gate.x + gate.width / 2).toBeLessThan(nose.max.x);
        expect(gate.y - gate.height / 2).toBeCloseTo(floor.max.y, 10);
      }
    }
  },
);

describe("Marcos das fotos F06 a F08 e F11", () => {
  it.each(["B4", "B5"] as const)(
    "%s preserva os dois portões sob a treliça e a folga da Rua Argentina",
    (id) => {
      const layout = officialLayout(id);
      for (const detail of [false, true]) {
        const arch = createPavilionArchitectureLayout(layout, detail)!;
        const width = layout.exterior.shell.width;
        const feet = arch.batches.platform!.filter(
          (piece) => piece.position[2] > layout.depth / 2,
        );
        expect(feet).toHaveLength(2);
        for (const foot of feet) {
          expect(foot.position[1] + foot.scale[1] / 2).toBeCloseTo(
            PAVILION_COURTYARD.elevation + 0.0045,
            10,
          );
          expect(foot.position[2] - foot.scale[2] / 2).toBeGreaterThan(
            layout.depth / 2,
          );
        }
        const [a, b] = feet;
        const span = b.position[0] - a.position[0];
        expect(span / width).toBeCloseTo(id === "B4" ? 0.83 : 0.88, 10);
        const middle = (a.position[0] + b.position[0]) / 2;
        expect(b.position[0] / width).toBeCloseTo(0.49, 10);
        const sign = pavilionArchitectureSignPose(layout);
        expect(sign.position[0]).toBeCloseTo(middle, 10);
        expect(sign.position[2] - arch.frontZ).toBeLessThan(0.24);
        const gates = arch.facadeOpenings.filter(
          (hole) => hole.kind === "gate",
        );
        const front = arch.canopyFrontZ!;
        expect(front - arch.frontZ).toBeCloseTo(0.19, 10);
        // Include the support brackets below the sign. A clear centreline
        // alone would miss their lower 16% over the sliding doors.
        for (const gate of gates) {
          expect(
            sign.position[1] + sign.supportAnchorY - sign.height * 0.16,
          ).toBeGreaterThan(gate.y + gate.height / 2);
        }
        const nearFace = arch.batches.metal!.filter(
          (part) =>
            Math.abs(part.position[2] - front) < 1e-8 &&
            Math.abs(part.rotation?.[2] ?? 0) < 1e-8 &&
            part.scale[0] >= span * 0.98,
        );
        expect(nearFace).toHaveLength(2);
        expect(
          Math.abs(nearFace[0].position[1] - nearFace[1].position[1]),
        ).toBeGreaterThan(nearFace[0].scale[1] + nearFace[1].scale[1]);
        const upper = nearFace[1].position[1];
        const chords = arch.batches.metal!.filter(
          (part) =>
            Math.abs(part.position[2] - front) < 1e-8 &&
            part.scale[0] >= span * 0.49 &&
            part.scale[0] < span * 0.98,
        );
        expect(chords).toHaveLength(2);
        for (const part of chords) {
          const fall =
            (Math.abs(Math.sin(part.rotation![2])) * part.scale[0]) / 2;
          expect(part.position[1] - fall).toBeCloseTo(upper, 9);
        }
        expect(arch.batches.brick!.length).toBeGreaterThan(0);
        expect(arch.batches.wall).toBeUndefined();
        // Check the projected extent of the angled braces, not just the
        // centres of the footings. Include the chord across the two gates.
        for (const part of [...arch.batches.metal!, ...feet]) {
          const box = new Box3(
            new Vector3(-0.5, -0.5, -0.5),
            new Vector3(0.5, 0.5, 0.5),
          ).applyMatrix4(
            new Matrix4().compose(
              new Vector3(...part.position),
              new Quaternion().setFromEuler(
                new Euler(...(part.rotation ?? [0, 0, 0])),
              ),
              new Vector3(...part.scale),
            ),
          );
          if (box.max.z < arch.frontZ + 0.03) continue;
          expect(box.max.z - arch.frontZ).toBeLessThan(0.24);
          expect(
            Math.max(Math.abs(box.min.x), Math.abs(box.max.x)),
          ).toBeLessThan(width / 2);
          for (const gate of gates) {
            if (
              box.min.x >= gate.x + gate.width / 2 ||
              box.max.x <= gate.x - gate.width / 2
            )
              continue;
            expect(box.min.y).toBeGreaterThan(gate.y + gate.height / 2);
          }
        }
      }
    },
  );

  it("organiza as venezianas do P5 em pares visíveis até a quina e fora dos pilares", () => {
    const layout = officialLayout("B8");
    const arch = createPavilionArchitectureLayout(layout, true)!;
    const width = layout.exterior.shell.width;
    const fascia = pavilion5ExteriorSection(
      layout,
      pavilionArchitectureHeight(layout),
    ).fascia;
    const windows = arch.facadeOpenings.filter(
      (o) => o.kind === "window" && o.x > 0,
    );
    expect(windows).toHaveLength(8);
    expect(arch.facadeOpenings).toHaveLength(14);
    const edge = fascia.x + fascia.width / 2;
    expect(edge).toBeGreaterThan(windows[1].x + windows[1].width / 2);
    expect(edge).toBeLessThan(windows[2].x - windows[2].width / 2);
    const columns = arch.batches.trim!.filter(
      (piece) => piece.position[2] > arch.frontZ && piece.scale[1] > 0.5,
    );
    expect(columns).toHaveLength(9);
    for (const hole of arch.facadeOpenings) {
      expect(Math.abs(hole.x) + hole.width / 2).toBeLessThan(width / 2);
      for (const p of columns)
        expect(Math.abs(p.position[0] - hole.x)).toBeGreaterThan(
          (p.scale[0] + hole.width) / 2,
        );
    }
  });
});

describe("coberturas da Rua Argentina e Agroindústrias", () => {
  it.each(["B3", "B4", "B5", "B6", "B10"] as const)(
    "%s faz cada água chegar à cumeeira e ao beiral no mesmo eixo lido pelo Ultra",
    (id) => {
      const layout = officialLayout(id);
      const arch = createPavilionArchitectureLayout(layout)!;
      const longitudinal = id === "B3" || id === "B10";
      const axis = longitudinal ? "z" : "x";
      const { width, depth } = layout.exterior.shell;
      const spans = id === "B6" ? 3 : 1;
      const span = (longitudinal ? depth : width) / spans;
      const slopes = arch.batches.roof!.filter(({ scale }) => scale[2] >= 1.1);
      expect(slopes).toHaveLength(spans * 2);
      for (const [index, slope] of slopes.entries()) {
        const sign = index % 2 ? 1 : -1;
        const middle = (Math.floor(index / 2) - (spans - 1) / 2) * span;
        const end = (side: number) =>
          new Vector3((side * slope.scale[0]) / 2, 0, 0)
            .applyEuler(new Euler(...slope.rotation!))
            .add(new Vector3(...slope.position));
        const apex = end(-sign),
          eave = end(sign);
        expect(apex.y).toBeCloseTo(arch.ridgeY, 8);
        expect(eave.y).toBeCloseTo(arch.eaveY, 8);
        expect(eave[axis]).toBeCloseTo(middle + (sign * span) / 2, 8);
        const peak = arch.triangles[Math.floor(index / 2) * 2].vertices[2];
        expect(apex[axis]).toBeCloseTo(peak[longitudinal ? 2 : 0], 8);
        if (id === "B5") expect(apex.x).toBeLessThan(0);
        else expect(apex[axis]).toBeCloseTo(middle, 8);
      }
    },
  );

  it("alterna os sete exaustores do 8 e mantém três eixos e dois vales no 3", () => {
    const vents = createPavilionArchitectureLayout(
      officialLayout("B4"),
    )!.ventilators!;
    expect(vents).toHaveLength(7);
    for (let i = 1; i < vents.length; i++) {
      expect(vents[i].position[0] * vents[i - 1].position[0]).toBeLessThan(0);
      expect(vents[i].position[2]).toBeLessThan(vents[i - 1].position[2]);
    }
    const layout = officialLayout("B6");
    const arch = createPavilionArchitectureLayout(layout, false)!;
    const span = layout.exterior.shell.width / 3;
    expect([...new Set(arch.ventilators!.map((v) => v.position[0]))]).toEqual([
      -span,
      0,
      span,
    ]);
    for (const side of [-1, 1]) {
      expect(
        arch.batches.metal!.some(
          ({ position, scale }) =>
            Math.abs(position[0] - (side * span) / 2) < 1e-6 &&
            Math.abs(position[1] - arch.eaveY) < 0.01 &&
            scale[2] === layout.exterior.shell.depth,
        ),
      ).toBe(true);
    }
  });

  it("mantém a chapa cinza voltada à Brigada e oxidação localizada nas outras duas naves", () => {
    const { width, depth } = officialLayout("B6").exterior.shell;
    const { map, tileMetres } = createPavilion3SheetMap(width, depth);
    const { width: size } = map.image;
    const data = map.image.data!;
    const intensity = (x: number) => {
      const y = Math.floor(((x / (0.15 * tileMetres) + 1) % 1) * size);
      let sum = 0;
      for (let i = 0; i < size; i++) {
        const k = (y * size + i) * 4;
        sum += data[k] - data[k + 2];
      }
      return sum / size;
    };
    expect(intensity(-width / 3)).toBe(0);
    expect(intensity(0)).toBeGreaterThan(10);
    expect(intensity(width / 3)).toBeGreaterThan(10);
    expect(map.generateMipmaps).toBe(true);
    map.dispose();
  });

  it("fecha as juntas só entre vizinhos ativos do mesmo projeto e acompanha o caimento de B19", () => {
    const entities = OFFICIAL_REFERENCE_ENTITIES;
    const joints = buildPavilionConnectedComplex(entities);
    expect(joints.map((j) => j.identifiers)).toEqual([
      ["B4", "B5"],
      ["B5", "B6"],
    ]);
    const scoped = entities.filter((e) => e.publicIdentifier !== "B5");
    expect(buildPavilionConnectedComplex(scoped)).toHaveLength(0);
    const other = entities.map((e) =>
      e.publicIdentifier === "B5" ? { ...e, projectId: "other" } : e,
    );
    expect(buildPavilionConnectedComplex(other)).toHaveLength(0);
    const annex = buildBrigadaMilitaryWingPresentation(entities)!;
    expect(annex.join.eastRearEaveY!).toBeLessThan(annex.join.eastEaveY);
    expect(annex.join.westEaveY).toBeCloseTo(joints[1].eastEaveY, 8);
    for (const joint of [...joints, annex.join]) {
      const { walls, roof } = createPavilionJoinGeometry(joint);
      const point = roof.attributes.position;
      expect(roof.attributes.color.count).toBe(point.count);
      const corners = new Map<number, number>();
      for (let i = 0; i < point.count; i++) {
        if (roof.attributes.normal.getY(i) <= 0) continue;
        const x = point.getX(i);
        expect(x).toBeGreaterThanOrEqual(joint.minX - 1e-5);
        expect(x).toBeLessThanOrEqual(joint.maxX + 1e-5);
        if (Math.abs(point.getZ(i) - joint.minZ) < 1e-5)
          corners.set(x, point.getY(i));
      }
      const heights = [...corners.values()];
      expect(heights[0]).toBeCloseTo(joint.westEaveY, 5);
      expect(heights.at(-1)).toBeCloseTo(joint.eastEaveY, 5);
      if (joint !== annex.join) {
        expect(heights).toHaveLength(4);
        expect(heights[1]).toBeLessThan(
          Math.min(joint.westEaveY, joint.eastEaveY),
        );
      }
      walls.dispose();
      roof.dispose();
    }
  });

  it("preserva os 57 boxes e os quatro acessos do 7, inclusive o vão de 3 × 3,5 m", () => {
    const layout = officialLayout("B10");
    const plan = resolveCommercialPavilionModulePlan({
      publicIdentifier: "B10",
    })!;
    expect(plan.cells).toHaveLength(57);
    const arch = createPavilionArchitectureLayout(layout)!;
    const gate = arch.facadeOpenings.find(
      (opening) => opening.kind === "gate",
    )!;
    const { entrances, rearEntrances, rightEntrances } = layout.exterior.facade;
    expect(gate.x).toBe(entrances[0].centerX);
    expect(gate.width).toBe(entrances[0].width);
    expect(gate.height / gate.width).toBeCloseTo(3.5 / 3, 8);
    const doors = arch.batches.dark!;
    expect(doors).toHaveLength(4);
    for (const door of [...entrances, ...rearEntrances, ...rightEntrances]) {
      const side = door.edge === "right";
      const axis = side ? 2 : 0;
      const center = side ? door.centerZ : door.centerX;
      const width = side ? door.depth : door.width;
      expect(
        doors.some(
          ({ position, scale }) =>
            position[axis] === center &&
            scale[axis] === width &&
            Math.abs(position[1] - scale[1] / 2 - layout.exterior.slab.height) <
              1e-8,
        ),
      ).toBe(true);
    }
  });

  it("preserva a cor linear do metal e das faixas quando um filtro atenua a estrutura", () => {
    const item = new MeshStandardMaterial();
    for (const palette of Object.values(PAVILION_ARCHITECTURE_PALETTES)) {
      for (const toneDown of [0, 0.42, 1]) {
        const state = { toneDown, selected: false, hovered: false };
        applyPavilionMaterialPresentation({ trim: item }, palette, state);
        const tint = pavilionFrameTints(palette, toneDown);
        const frame = new Color().copy(item.color);
        for (const key of ["metal", "accent"] as const) {
          applyPavilionMaterialPresentation({ [key]: item }, palette, state);
          const actual = frame.clone().multiply(tint[key]);
          expect(actual.r).toBeCloseTo(item.color.r, 8);
          expect(actual.g).toBeCloseTo(item.color.g, 8);
          expect(actual.b).toBeCloseTo(item.color.b, 8);
        }
      }
    }
    item.dispose();
  });
});
