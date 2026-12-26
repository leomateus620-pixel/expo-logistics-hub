import { describe, expect, it } from "vitest";
import { Euler, Vector3 } from "three";
import { OFFICIAL_REFERENCE_ENTITIES as entities } from "@/features/commercial-map/data/officialReference2026";
import {
  strategicLandmarkBounds,
  strategicLandmarkFacingRadians,
  strategicLandmarkVisualHeight,
} from "@/features/commercial-map/utils/landmarks";
import { createAdministrativeCenterEntranceLayout } from "@/features/commercial-map/utils/administrativeCenterEntrance";
import { createCooperativismLayout } from "@/features/commercial-map/utils/fenasojaReferenceStructures";
import {
  commercialPavilionModelBounds,
  createCommercialPavilionLayout,
  resolveCommercialPavilionDefinition,
} from "@/features/commercial-map/utils/commercialPavilions";
import { createPavilionArchitectureLayout } from "@/features/commercial-map/utils/pavilionArchitectureLayout";
import { createEventCenterArchitecture } from "@/features/commercial-map/utils/eventCenterArchitecture";
import {
  eventCenterModelBounds,
  FENASOJA_EVENT_CENTER_RENDER_BUDGET as limits,
} from "@/features/commercial-map/utils/eventCenter";
import { distanceToPolygon } from "@/features/commercial-map/utils/spatialSurface";
import { normalizeMapEntityMetadata } from "@/features/commercial-map/utils/mapMetadata";
import { resolveGastronomyMarkerAnchor } from "@/features/commercial-map/components/canvas/gastronomyMarkerAnchor";
import { administrativeShell } from "@/features/commercial-map/components/canvas/administrativeShell";
import { cooperativismShell } from "@/features/commercial-map/components/canvas/cooperativismShell";
import { eventCenterHips } from "@/features/commercial-map/components/canvas/eventCenterHips";
import { buildEventCenterGeometry } from "@/features/commercial-map/components/canvas/EventCenterGeometry";
import { palmGeometry } from "@/features/commercial-map/components/canvas/palmGeometry";

function structure(id: string) {
  const entity = entities.find((e) => e.publicIdentifier === id)!;
  const bounds = strategicLandmarkBounds(entity),
    yaw = strategicLandmarkFacingRadians(entity);
  return {
    entity,
    bounds,
    local: commercialPavilionModelBounds(bounds, yaw),
    yaw,
    height: strategicLandmarkVisualHeight(entity)!,
  };
}

describe("Arquitetura permanente da FENASOJA", () => {
  it("mantém o passeio na calçada entre B11, Argentina e Brasília, com as três palmeiras livres", () => {
    const { local, height, bounds, entity } = structure("B11");
    const layout = createAdministrativeCenterEntranceLayout(local, height);
    expect(layout.palms).toHaveLength(3);
    const tiles = [...layout.promenade, layout.walkway, ...layout.steps];
    for (const { x, z } of layout.palms) {
      for (const t of tiles)
        expect(
          Math.hypot(
            Math.max(t.minX - x, 0, x - t.maxX),
            Math.max(t.minZ - z, 0, z - t.maxZ),
          ),
        ).toBeGreaterThan(0.08);
    }
    expect(bounds.centerZ - layout.steps[0].maxX).toBeCloseTo(
      layout.streetEdgeZ,
      6,
    );
    const street = structure("RUA-BRASILIA").entity.geometry.coordinates[0];
    expect(Math.max(...tiles.map((t) => bounds.centerX + t.maxZ))).toBeCloseTo(
      Math.min(...street.map(([x]) => x)),
      6,
    );
    expect(
      administrativeShell(layout, height).batches.size,
    ).toBeLessThanOrEqual(6);
    const anchor = resolveGastronomyMarkerAnchor(entity)!;
    expect(anchor[1]).toBeCloseTo(
      entity.geometry.elevation + layout.ridgeY + 0.025,
    );
    expect(anchor[0]).toBeCloseTo(bounds.centerX + layout.body.centerZ);
    const { geo, near, far } = palmGeometry();
    expect(near).toBeGreaterThan(far);
    expect(Math.max(...geo.index!.array)).toBeLessThan(
      geo.attributes.position.count,
    );
    geo.dispose();
  });
  it("confere as extremidades do telhado, fundação e degraus de B28 contra as duas ruas", () => {
    const { entity, bounds, local, height, yaw } = structure("B28");
    const layout = createCooperativismLayout(local, height);
    const roads = ["RUA-BOLIVIA", "RUA-PARAGUAI"].map(
      (id) => structure(id).entity.geometry.coordinates[0],
    );
    const parts = cooperativismShell(layout);
    expect(parts.batches.size).toBeLessThanOrEqual(6);
    expect(parts.batches.get("glass-gable")!.items).toHaveLength(2);
    for (const k of ["roof", "platform"])
      for (const { size, at, angle } of parts.batches.get(k)!.items) {
        for (const dx of [-0.5, 0.5])
          for (const dy of [-0.5, 0.5])
            for (const dz of [-0.5, 0.5]) {
              const vertex = new Vector3(
                size[0] * dx,
                size[1] * dy,
                size[2] * dz,
              )
                .applyEuler(new Euler(...angle))
                .add(new Vector3(...at))
                .applyEuler(new Euler(0, yaw, 0));
              expect(Math.abs(vertex.z)).toBeLessThanOrEqual(
                bounds.depth / 2 + 1e-7,
              );
              for (const road of roads)
                expect(
                  distanceToPolygon(
                    [bounds.centerX + vertex.x, bounds.centerZ + vertex.z],
                    road,
                  ),
                ).toBeGreaterThan(0.001);
            }
      }
    expect(resolveGastronomyMarkerAnchor(entity)![1]).toBeGreaterThan(
      entity.geometry.elevation + layout.roof.ridgeY + 0.038,
    );
  });
  it("cobre a planta de C1 uma vez com quatro águas, sem inversão de normais ou lacunas", () => {
    const { entity, bounds, yaw, height } = structure("C1");
    const layout = createEventCenterArchitecture(
      eventCenterModelBounds(bounds, yaw),
      height,
    );
    const { roof } = layout;
    const geo = eventCenterHips(
      roof.width,
      roof.depth,
      roof.ridgeY - roof.eaveY,
    );
    const pos = geo.attributes.position;
    let area = 0;
    for (let i = 0; i < pos.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((j) =>
        new Vector3().fromBufferAttribute(pos, i + j),
      );
      const cross = b.sub(a).cross(c.sub(a));
      expect(cross.y).toBeGreaterThan(0);
      area += cross.y / 2;
    }
    expect(area).toBeCloseTo(roof.width * roof.depth, 4);
    geo.dispose();
    const compiled = buildEventCenterGeometry(layout.parts, "focus");
    const surfaces = [...compiled.surfaces.values()];
    const triangles = () =>
      surfaces.reduce((s, g) => s + g.drawRange.count / 3, 0);
    const high = triangles();
    expect(layout.parts.length).toBeLessThanOrEqual(
      limits.maxRepeatedOrBatchedElements,
    );
    expect(high).toBeLessThanOrEqual(limits.maxApproximateTriangles);
    expect(surfaces.length + 3).toBeLessThanOrEqual(
      limits.focusPrimaryDrawCalls,
    );
    const buffers = surfaces.map((g) => g.attributes.position);
    compiled.setDetail("base");
    const base = triangles();
    compiled.setDetail("detail");
    expect(triangles()).toBeGreaterThan(base);
    compiled.setDetail("focus");
    expect(triangles()).toBe(high);
    surfaces.forEach((g, i) => expect(g.attributes.position).toBe(buffers[i]));
    expect(resolveGastronomyMarkerAnchor(entity)![1]).toBeGreaterThan(
      entity.geometry.elevation + layout.monitor.eaveY + layout.monitor.rise,
    );
    compiled.dispose();
  });
  it.each(["B3", "B4", "B5", "B6", "B10"])(
    "mantém o marcador de Gastronomia de %s acima da cobertura",
    (id) => {
      const { entity, local, height } = structure(id);
      const layout = createCommercialPavilionLayout(
        local,
        resolveCommercialPavilionDefinition(entity)!,
        height,
      );
      const anchor = resolveGastronomyMarkerAnchor(entity)!;
      expect(anchor[1]).toBeGreaterThan(
        entity.geometry.elevation +
          createPavilionArchitectureLayout(layout, false)!.ridgeY,
      );
    },
  );
  it("transfere a elevação da Exporural apenas para o marcador do Pavilhão 5", () => {
    for (const id of ["B8", "B5"]) {
      const { entity } = structure(id);
      const flat = resolveGastronomyMarkerAnchor(entity)!;
      const lifted = resolveGastronomyMarkerAnchor(entity, undefined, 0.245)!;
      expect(lifted[1] - flat[1]).toBeCloseTo(id === "B8" ? 0.245 : 0);
    }
  });
  it("normaliza a apresentação sem alterar o texto cadastral usado na busca", () => {
    const { entity } = structure("C1");
    const name = entity.name;
    const meta = normalizeMapEntityMetadata(entity);
    expect(meta.officialDisplayName).toContain("FENASOJA");
    expect(entity.name).toEqual(name);
    expect(meta.searchKeywords).toContain(name);
  });
});
