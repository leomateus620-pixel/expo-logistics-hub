import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  LATERAL_DISTRICT_METERS_TO_WORLD,
  LATERAL_DISTRICT_BLOCKS,
  LATERAL_DISTRICT_ROADS,
  lateralDistrictPointToWorld,
  lateralDistrictWorldPointToLocal,
} from "../features/commercial-map/data/lateralResidentialDistrict";
import { PARK_ACCESS_SPATIAL_PLAN } from "../features/commercial-map/data/parkAccessSpatialPlan";
import {
  districtBatchesForDisplay,
  auditLateralResidentialRenderPlan,
  LATERAL_RESIDENTIAL_RENDER_CONFIG,
  buildLateralResidentialRenderPlan,
  LATERAL_RESIDENTIAL_SHARED_ACCESS,
  type ResidentialInstance,
} from "../features/commercial-map/utils/lateralResidentialGeometry";
import { splitLateralResidentialSidewalk } from "../features/commercial-map/utils/lateralResidentialStreetIntegration";
import { pointInPolygon } from "../features/commercial-map/utils/spatialSurface";

const plan = buildLateralResidentialRenderPlan();
const matrix = (item: ResidentialInstance) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...item.position),
    new THREE.Quaternion().setFromEuler(
      new THREE.Euler(...item.rotation, "YXZ"),
    ),
    new THREE.Vector3(...item.scale),
  );
const bodyParts = (prefix: string) =>
  plan
    .flatMap((cell) => cell.batches.masonry)
    .filter(
      (item) =>
        item.id.startsWith(prefix) &&
        !item.id.includes("-wall-") &&
        !item.id.includes("-front-wall-") &&
        !item.id.endsWith("-plinth"),
    );

// Independent separating-axis check detects crossings even when all rectangle
// vertices lie exactly along another rectangle's horizontal edges.
function overlaps(
  a: readonly (readonly number[])[],
  b: readonly (readonly number[])[],
) {
  return [a, b].every((polygon) =>
    polygon.every((point, i) => {
      const next = polygon[(i + 1) % polygon.length];
      const axis = [-(next[1] - point[1]), next[0] - point[0]];
      const projection = (points: readonly (readonly number[])[]) =>
        points.map((p) => p[0] * axis[0] + p[1] * axis[1]);
      const pa = projection(a),
        pb = projection(b);
      return (
        Math.min(Math.max(...pa), Math.max(...pb)) -
          Math.max(Math.min(...pa), Math.min(...pb)) >
        1e-7
      );
    }),
  );
}
function footprint(item: ResidentialInstance) {
  const transform = matrix(item);
  return [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ].map(([x, z]) => {
    const p = new THREE.Vector3(x, 0, z).applyMatrix4(transform);
    return [p.x, p.z];
  });
}

describe("lateral residential architectural attachments and shared access", () => {
  it("attaches every facade pane, entry and garage to an emitted wall at its own floor", () => {
    for (const parcel of LATERAL_DISTRICT_BLOCKS.flatMap(
      (block) => block.parcels,
    ).filter((item) => item.house)) {
      const fittings = plan
        .flatMap((cell) => [...cell.batches.glass, ...cell.batches.detail])
        .filter(
          (item) =>
            item.id.startsWith(`${parcel.id}-`) &&
            /-(front-window|side-window|street-window|garden-window|entry-door|garage-shutter)/.test(
              item.id,
            ),
        );
      expect(fittings.length, parcel.id).toBeGreaterThan(2);
      expect(
        fittings.filter((item) => item.id.endsWith("-entry-door")),
        parcel.id,
      ).toHaveLength(1);
      for (const fitting of fittings) {
        const entry = /-(entry-door|garage-shutter)$/.test(fitting.id);
        const shared = LATERAL_RESIDENTIAL_SHARED_ACCESS.find(
          (access) => access.parcelId === parcel.id,
        )?.path[0];
        const side = entry
          ? fitting.scale[0] < fitting.scale[2]
            ? "x"
            : "z"
          : /-(side|street)-window/.test(fitting.id)
            ? "x"
            : "z";
        const sign = entry
          ? shared
            ? shared[side === "x" ? 0 : 1] >
              parcel.house!.center[side === "x" ? 0 : 1]
              ? 1
              : -1
            : parcel.frontage === "north"
              ? 1
              : -1
          : fitting.id.includes("-side-window") ||
              fitting.id.includes("-front-window")
            ? -1
            : 1;
        if (entry && !shared)
          expect(side, `${fitting.id} faces its street`).toBe(
            parcel.frontage === "avenue" ? "z" : "x",
          );
        const attached = bodyParts(`${parcel.id}-`).some((body) => {
          const center = new THREE.Vector3(...fitting.position).applyMatrix4(
            matrix(body).invert(),
          );
          const cross = side === "x" ? "z" : "x";
          const axisIndex = side === "x" ? 0 : 2,
            crossIndex = side === "x" ? 2 : 0;
          const thickness = fitting.scale[axisIndex] / body.scale[axisIndex];
          const crossRadius =
            fitting.scale[crossIndex] / body.scale[crossIndex] / 2;
          const verticalRadius = fitting.scale[1] / body.scale[1] / 2;
          const faceGap =
            (sign * center[side] - 0.5 - thickness / 2) * body.scale[axisIndex];
          return (
            Math.abs(center[cross]) + crossRadius <= 0.501 &&
            Math.abs(center.y) + verticalRadius <= 0.501 &&
            faceGap >= -0.001 &&
            faceGap <= 0.003
          );
        });
        expect
          .soft(
            attached,
            `${fitting.id} must touch a wall, including upper storeys`,
          )
          .toBe(true);
      }
    }
  });

  it("keeps entry canopies inside parcels and connects each driveway to its garage", () => {
    const surfaces = plan.flatMap((cell) => cell.surfaces);
    const details = plan.flatMap((cell) => cell.batches.detail);
    for (const parcel of LATERAL_DISTRICT_BLOCKS.flatMap(
      (block) => block.parcels,
    ).filter((item) => item.house)) {
      const canopy = details.find(
        (item) => item.id === `${parcel.id}-entry-canopy`,
      );
      if (canopy)
        for (const corner of footprint(canopy)) {
          const p = lateralDistrictWorldPointToLocal(
            corner as [number, number],
          );
          expect.soft(p[0], canopy.id).toBeGreaterThanOrEqual(parcel.bounds[0]);
          expect.soft(p[0], canopy.id).toBeLessThanOrEqual(parcel.bounds[2]);
          expect.soft(p[1], canopy.id).toBeGreaterThanOrEqual(parcel.bounds[1]);
          expect.soft(p[1], canopy.id).toBeLessThanOrEqual(parcel.bounds[3]);
        }
      const driveway = surfaces.find(
        (surface) => surface.id === `${parcel.id}-driveway`,
      );
      if (!driveway) continue;
      for (const wall of plan
        .flatMap((cell) => cell.batches.masonry)
        .filter((item) => item.id.includes("-wall-"))) {
        expect
          .soft(
            overlaps(driveway.polygon, footprint(wall)),
            `${parcel.id} driveway blocked by ${wall.id}`,
          )
          .toBe(false);
      }
      const garage = details.find(
        (item) => item.id === `${parcel.id}-garage-shutter`,
      )!;
      expect(garage, parcel.id).toBeDefined();
      const sill = garage.position[1] - garage.scale[1] / 2;
      expect(
        Math.abs(sill - driveway.elevation) / LATERAL_DISTRICT_METERS_TO_WORLD,
      ).toBeLessThan(0.01);
      const garageCenter = lateralDistrictWorldPointToLocal([
        garage.position[0],
        garage.position[2],
      ]);
      const polygon = driveway.polygon.map(lateralDistrictWorldPointToLocal);
      const closest = Math.min(
        ...polygon.map((p, i) => {
          const q = polygon[(i + 1) % polygon.length];
          const dx = q[0] - p[0],
            dz = q[1] - p[1];
          const ratio = Math.max(
            0,
            Math.min(
              1,
              ((garageCenter[0] - p[0]) * dx + (garageCenter[1] - p[1]) * dz) /
                (dx * dx + dz * dz),
            ),
          );
          return Math.hypot(
            garageCenter[0] - p[0] - ratio * dx,
            garageCenter[1] - p[1] - ratio * dz,
          );
        }),
      );
      expect
        .soft(closest, `${parcel.id} driveway reaches garage`)
        .toBeLessThan(0.15);
    }
  });

  it("fits each solar array to the actual roof slope with a small mounting clearance", () => {
    for (const cell of plan)
      for (const panel of cell.batches.solar) {
        const prefix = panel.id.replace(/-solar-array$/, "-");
        const roofs = [
          ...cell.batches.hipRoof,
          ...cell.batches.gableRoof,
          ...cell.batches.flatRoof,
        ].filter((item) => item.id.startsWith(prefix));
        const worldCorners = [-0.5, 0.5].flatMap((x) =>
          [-0.5, 0.5].map((z) =>
            new THREE.Vector3(x, -0.5, z).applyMatrix4(matrix(panel)),
          ),
        );
        const supported = roofs.some((roof) => {
          const inverse = matrix(roof).invert();
          const flat = cell.batches.flatRoof.includes(roof);
          return worldCorners.every((world) => {
            const point = world.clone().applyMatrix4(inverse);
            const surfaceY = flat
              ? 0.5
              : Math.min(
                  1 - Math.abs(point.z) * 2,
                  cell.batches.hipRoof.includes(roof)
                    ? (0.5 - Math.abs(point.x)) / 0.26
                    : 1,
                );
            const gap = (point.y - surfaceY) * roof.scale[1];
            return (
              Math.abs(point.x) <= 0.5 &&
              Math.abs(point.z) <= 0.5 &&
              gap >= 0.001 &&
              gap < 0.025
            );
          });
        });
        expect
          .soft(supported, `${panel.id} must follow a roof plane`)
          .toBe(true);
        expect(
          cell.batches.detail.filter((item) =>
            item.id.startsWith(`${prefix}solar-rail-`),
          ),
        ).toHaveLength(2);
      }
  });

  it("replaces landlocked vehicle driveways with open pedestrian links through compounds", () => {
    const surfaces = plan.flatMap((cell) => cell.surfaces);
    const fenasojaSidewalk = surfaces.find(
      (surface) => surface.id === "district-fenasoja-1-walk--1",
    )!;
    const solids = plan
      .flatMap((cell) => [
        ...cell.batches.masonry,
        ...cell.batches.poolRect,
        ...cell.batches.poolRounded,
        ...cell.batches.poolKidney,
      ])
      .filter(
        (item) =>
          !item.id.endsWith("-plinth") &&
          (!item.id.includes("-pool-") || item.id.endsWith("-pool-deck")),
      );
    for (const connection of LATERAL_RESIDENTIAL_SHARED_ACCESS) {
      expect(
        surfaces.some((item) => item.id === `${connection.parcelId}-driveway`),
      ).toBe(false);
      const paths = surfaces.filter((item) =>
        item.id.startsWith(`${connection.parcelId}-shared-access-`),
      );
      expect(paths).toHaveLength(connection.path.length - 1);
      expect(
        LATERAL_DISTRICT_BLOCKS.flatMap((block) => block.parcels).some(
          (parcel) => parcel.id === connection.ownerId,
        ),
      ).toBe(true);
      for (const path of paths)
        for (const solid of solids) {
          expect
            .soft(
              overlaps(path.polygon, footprint(solid)),
              `${path.id} blocked by ${solid.id}`,
            )
            .toBe(false);
        }
      const lastSegment = paths.at(-1)!.polygon;
      if (connection.parcelId.startsWith("Q5-")) {
        expect(
          lastSegment.some((point) =>
            pointInPolygon(point, fenasojaSidewalk.polygon),
          ),
          connection.parcelId,
        ).toBe(true);
      } else {
        const endpoint = lastSegment.map(lateralDistrictWorldPointToLocal);
        expect(
          endpoint.some(
            ([s, t]) => t <= 10.2 || s < 98 || (s < 250 && s > 248),
          ),
          connection.parcelId,
        ).toBe(true);
      }
    }
  });

  it("connects the new avenue house to the existing south sidewalk", () => {
    const sidewalk = PARK_ACCESS_SPATIAL_PLAN.sidewalkSurfaces.find(
      ({ id }) => id === "benvenuto-south-sidewalk",
    )!;
    const driveway = plan
      .flatMap((cell) => cell.surfaces)
      .find(({ id }) => id === "Q5-moderna-benvenuto-driveway")!;
    expect(
      splitLateralResidentialSidewalk(sidewalk).some((fragment) =>
        driveway.polygon.some((point) =>
          pointInPolygon(point, fragment.polygon),
        ),
      ),
    ).toBe(true);
  });
});

describe("usable openings across the five blocks", () => {
  it("keeps 37 vehicle bays and 46 individual front doors unobstructed with or without vegetation", () => {
    for (const vegetation of [true, false]) {
      const cells = buildLateralResidentialRenderPlan(undefined, vegetation);
      const all = cells.flatMap((cell) => Object.values(cell.batches).flat());
      const openings = all.filter((item) =>
        /-(garage-shutter|entry-door)$/.test(item.id),
      );
      expect(
        openings.filter((item) => item.id.endsWith("garage-shutter")),
      ).toHaveLength(37);
      expect(
        openings.filter((item) => item.id.endsWith("entry-door")),
      ).toHaveLength(46);
      const conflicts: string[][] = [];
      for (const opening of openings) {
        const prefix = opening.id.replace(/(garage-shutter|entry-door)$/, "");
        const box = footprint(opening);
        for (const item of all) {
          if (
            item === opening ||
            !item.id.startsWith(prefix) ||
            /-plinth$/.test(item.id)
          )
            continue;
          const overlapY =
            (item.scale[1] + opening.scale[1]) / 2 -
            Math.abs(item.position[1] - opening.position[1]);
          if (overlapY > 0.00015 && overlaps(box, footprint(item)))
            conflicts.push([opening.id, item.id]);
        }
      }
      expect(conflicts).toEqual([]);
    }
  });
});

it("keeps the pedestrian and vehicle approaches clear of trees, wings, barriers and veranda supports", () => {
  // A projecting upper storey at 3.19 m leaves the full approach clear.
  const clearance =
    LATERAL_RESIDENTIAL_RENDER_CONFIG.groundElevation +
    (2.12 + 0.14) * LATERAL_DISTRICT_METERS_TO_WORLD;
  const obstacles = plan
    .flatMap((cell) => [
      ...cell.batches.trunk,
      ...cell.batches.masonry,
      ...cell.batches.poolRect,
      ...cell.batches.poolRounded,
      ...cell.batches.poolKidney,
      ...cell.batches.detail.filter((i) =>
        /-porch-column-|-pergola-post-/.test(i.id),
      ),
    ])
    .filter(
      (item) =>
        !item.id.endsWith("-plinth") &&
        item.position[1] - item.scale[1] / 2 < clearance,
    );
  const hits = [];
  for (const path of plan
    .flatMap((cell) => cell.surfaces)
    .filter((s) => /-driveway$|-shared-access-|-footpath$/.test(s.id))) {
    for (const item of obstacles) {
      if (overlaps(path.polygon, footprint(item)))
        hits.push([path.id, item.id]);
    }
  }
  expect(hits).toEqual([]);
});

it("keeps the instancing budget, six typologies, gardens and stable IDs", () => {
  const audit = auditLateralResidentialRenderPlan(plan);
  expect(audit).toMatchObject({
    houseCount: 46,
    poolCount: 31,
    palmCount: 38,
    broadleafCount: 96,
    poleCount: 14,
    duplicateInstanceIds: [],
    nonPositiveScales: [],
    nonFiniteTransforms: [],
  });
  expect(audit.typologies).toHaveLength(6);
  expect(audit.maximumDrawCalls).toBeLessThanOrEqual(72);
  expect(audit.instances).toBeLessThan(4500);
  expect(buildLateralResidentialRenderPlan()).toEqual(plan);
});

it("retains the silhouette, garage and social entrance without duplicate geometry at distance", () => {
  for (const cell of plan) {
    const display = districtBatchesForDisplay(cell.batches);
    const ids = (items: ResidentialInstance[]) =>
      items.map((item) => item.id).sort();
    const primary = cell.batches.detail.filter((item) =>
      /-(entry-door|door-threshold|garage-shutter|entry-canopy|porch-column--?1)$/.test(
        item.id,
      ),
    );
    expect(ids(display.masonry)).toEqual(
      ids([...cell.batches.masonry, ...primary]),
    );
    expect(ids(Object.values(display).flat())).toEqual(
      ids(Object.values(cell.batches).flat()),
    );
  }
});

it("seats both porch posts on the landing in each display level", () => {
  let porches = 0;
  for (const cell of plan) {
    const main = districtBatchesForDisplay(cell.batches).masonry;
    for (const shade of main.filter((i) => i.id.endsWith("-entry-canopy"))) {
      const prefix = shade.id.slice(0, -"entry-canopy".length);
      const slab = main.find((i) => i.id === prefix + "door-threshold")!;
      const worldToSlab = matrix(slab).invert();
      for (const side of [-1, 1]) {
        const post = main.find(
          (i) => i.id === prefix + "porch-column-" + side,
        )!;
        expect(post.position[1] - post.scale[1] / 2).toBeCloseTo(
          slab.position[1] + slab.scale[1] / 2,
          9,
        );
        expect(post.position[1] + post.scale[1] / 2).toBeCloseTo(
          shade.position[1] - shade.scale[1] / 2,
          9,
        );
        for (const [x, z] of footprint(post)) {
          const p = new THREE.Vector3(x, slab.position[1], z).applyMatrix4(
            worldToSlab,
          );
          expect(Math.abs(p.x), post.id).toBeLessThan(0.5);
          expect(Math.abs(p.z), post.id).toBeLessThan(0.5);
        }
      }
      porches++;
    }
  }
  expect(porches).toBe(44);
});

it("keeps the full garage width clear of local street curbs and power posts", () => {
  let crossings = 0;
  const obstacles = plan
    .flatMap((cell) => [...cell.batches.masonry, ...cell.batches.trunk])
    .filter((i) => /-curb-|-pole-/.test(i.id));
  for (const road of LATERAL_DISTRICT_ROADS.filter((r) => r.kind === "local")) {
    const station = road.centerline[0][0];
    for (const path of plan
      .flatMap((cell) => cell.surfaces)
      .filter((p) => p.id.endsWith("-driveway"))) {
      const mouth = path.polygon
        .map(lateralDistrictWorldPointToLocal)
        .filter((p) => Math.abs(p[0] - station) <= road.width / 2 + 2.15);
      if (mouth.length !== 2 || Math.abs(mouth[0][1] - mouth[1][1]) < 2)
        continue;
      const area = [
        ...mouth,
        [station, mouth[1][1]] as const,
        [station, mouth[0][1]] as const,
      ].map(lateralDistrictPointToWorld);
      for (const obstacle of obstacles)
        expect(
          overlaps(area, footprint(obstacle)),
          path.id + " at " + obstacle.id,
        ).toBe(false);
      crossings++;
    }
  }
  expect(crossings).toBe(28);
});

it("brings all 46 pedestrian paths to their own thresholds", () => {
  const paths = plan.flatMap((c) => c.surfaces);
  const direct = paths.filter((p) => p.id.endsWith("-footpath"));
  const shared = paths.filter((p) => p.id.endsWith("-shared-access-1"));
  expect(direct).toHaveLength(37);
  expect(shared).toHaveLength(9);
  const steps = plan.flatMap((c) =>
    c.batches.detail.filter((i) => i.id.endsWith("-door-threshold")),
  );
  expect(steps).toHaveLength(46);
  for (const step of steps) {
    const id = step.id.slice(0, -"-door-threshold".length);
    const path = [...direct, ...shared].find(
      (p) => p.id === id + "-footpath" || p.id === id + "-shared-access-1",
    );
    expect(overlaps(path!.polygon, footprint(step)), step.id).toBe(true);
    const top = step.position[1] + step.scale[1] / 2;
    expect(
      Math.abs(top - path!.elevation) / LATERAL_DISTRICT_METERS_TO_WORLD,
    ).toBeLessThan(0.016);
  }
});
