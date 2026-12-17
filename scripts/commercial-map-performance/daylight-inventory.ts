// Run locally with tsx. Cross-check photos, locations and compiled assignments
// without mounting a map or querying the live commercial database.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Box3, Matrix4, Ray, Vector3 } from "three";
import {
  MIRANTE_COMPLEX,
  miranteComplexSourceBoundsToLocal,
} from "../../src/features/commercial-map/data/miranteComplexReconstruction";
import { createArenaAccessLayout } from "../../src/features/commercial-map/utils/arenaAccessStructure";
import { buildLateralResidentialRenderPlan } from "../../src/features/commercial-map/utils/lateralResidentialGeometry";
import { LATERAL_DISTRICT_METERS_TO_WORLD } from "../../src/features/commercial-map/data/lateralResidentialDistrict";
import {
  OFFICIAL_EXTERIOR_ENTITIES,
  isNonPermanentRemovedIdentifier,
} from "../../src/features/commercial-map/data/officialExterior2026";
import {
  EXTERIOR_ARCHITECTURE_CATALOG,
  architectureForBuilding,
} from "../../src/features/commercial-map/data/exteriorArchitecture";
import { TERRITORY_BUILDINGS } from "../../src/features/commercial-map/data/territorialEnvironment";
import {
  resolveStrategicLandmarkKind,
  strategicLandmarkBounds,
} from "../../src/features/commercial-map/utils/landmarks";
import { VISITOR_GRILLE_GATE_IDS } from "../../src/features/commercial-map/utils/visitorGateArchitecture";
import type { MapEntity } from "../../src/features/commercial-map/types";

import {
  commercialPavilionModelBounds,
  COMMERCIAL_PAVILION_DEFINITIONS,
  createCommercialPavilionLayout,
} from "../../src/features/commercial-map/utils/commercialPavilions";
import { resolveCommercialPavilionModulePlan } from "../../src/features/commercial-map/utils/commercialPavilionModules";
import {
  createPavilionArchitectureLayout,
  pavilionArchitectureHeight,
} from "../../src/features/commercial-map/utils/pavilionArchitectureLayout";
import { pavilion5ExteriorSection } from "../../src/features/commercial-map/utils/pavilion5Architecture";
import { exporuralPavilion5ExteriorLift } from "../../src/features/commercial-map/utils/exporuralLandscape";
import { OFFICIAL_REFERENCE_ENTITIES } from "../../src/features/commercial-map/data/officialReference2026";

const dir = process.argv[2];
if (!dir) throw new Error("Provide the inspection output directory");
mkdirSync(dir, { recursive: true });
function csv(name: string, rows: string[][]) {
  const text = rows
    .map((line) =>
      line
        .map((value) =>
          /[,"\n]/.test(value)
            ? '"' + value.replaceAll('"', '""') + '"'
            : value,
        )
        .join(","),
    )
    .join("\n");
  writeFileSync(join(dir, name + ".csv"), text + "\n");
}
const reference: Record<string, string> = {
  B1: "F01",
  B6: "F02–03",
  B8: "F04–06",
  B4: "F07–08",
  B3: "F09–10",
  B5: "F11",
  C1: "F12–13",
  B9: "F16",
  D1: "F23",
  B28: "F24",
  C2: "F25–29 · passeio",
  C5: "A01",
  C6: "A01",
  C7: "A01",
  C8: "A01",
  B20: "A01",
  B29: "A01",
  "TEST-DRIVE": "F14–15 · sede vizinha",
};
const camera: Record<string, string> = {
  B1: "C-frente-b1",
  B2: "P14",
  B3: "C-frente-b3",
  B4: "C-frente-b4",
  B5: "C-frente-b5",
  B6: "C-frente-b6",
  B8: "P5-porta",
  B9: "pecuaria",
  B10: "P7",
  B11: "C-frente-b11",
  B12: "C-casa",
  C1: "C1",
  C2: "arvoredo",
  C5: "polonia",
  C6: "italia",
  C7: "afro",
  C8: "alemanha",
  D1: "alameda",
  D3: "mirante",
  B20: "praca",
  "TEST-DRIVE": "costeiros",
  J: "E-buenos-aires",
};
const owners: Record<string, string> = {
  A1: "ParkAccessInfrastructure",
  A2: "ParkAccessInfrastructure",
  A3: "ParkAccessInfrastructure",
  A5: "RearParkEnvironmentLayer",
  B19: "BrigadaMilitaryWing",
  B11: "AdministrativeCenterEntrance",
  B12: "FenasojaHeadquarters",
  C1: "FenasojaEventCenter",
  C2: "StrategicLandmarks + RestaurantFrontageLayer",
  C3: "StrategicLandmarks",
  D2: "ViaExpressa",
  B20: "NationsDistrict",
  F: "SicrediArena",
  "RES-A9": "SoyGateInfrastructure",
  "E-07": "SoyGateInfrastructure",
};
function owner(entity: MapEntity) {
  const id = entity.publicIdentifier;
  if (isNonPermanentRemovedIdentifier(id)) return "officialExterior2026";
  if (owners[id]) return owners[id];
  if (VISITOR_GRILLE_GATE_IDS.some((g) => g === id))
    return "visitorGateArchitecture";
  const kind = resolveStrategicLandmarkKind(entity);
  if (kind === "commercial-pavilion")
    return ["B10", "B2"].includes(id)
      ? "CommercialPavilion"
      : "PhotoReferencedPavilion";
  return kind ? "StrategicLandmarks" : "CommercialMapCanvas";
}
function status(entity: MapEntity) {
  const id = entity.publicIdentifier;
  if (isNonPermanentRemovedIdentifier(id)) return "temporário retirado da cena";
  if (id.startsWith("ESPACO-ETNIA-")) return "espaço reservado";
  if (id === "B37" || id === "B38")
    return "sobreposição preservada em " + entity.metadata.hostLot;
  if (entity.classification === "PARKING") return "área de implantação";
  if (entity.classification === "GATE") return "acesso cadastrado";
  if (id === "B19") return "ala do conjunto B6";
  if (id === "C3") return "edifício integrado a C2";
  return resolveStrategicLandmarkKind(entity)
    ? "modelo especializado"
    : "representação de base";
}
const sites = OFFICIAL_EXTERIOR_ENTITIES.filter(
  (e) =>
    ![
      "RURAL_EXHIBITION",
      "SELLABLE_LOT",
      "QUADRA",
      "PEDESTRIAN_PATH",
      "ROAD",
    ].includes(e.classification),
);
csv("parque", [
  [
    "id",
    "nome",
    "camada",
    "tratamento",
    "componente_ou_fonte",
    "referência",
    "câmera",
  ],
  ...sites.map((e) => {
    const id = e.publicIdentifier;
    const hidden = isNonPermanentRemovedIdentifier(id);
    return [
      id,
      e.name,
      e.classification,
      status(e),
      owner(e),
      hidden ? "cadastro" : reference[id] || "A03 · implantação",
      hidden ? "" : camera[id] || "sitio-" + id,
    ];
  }),
]);
const models = TERRITORY_BUILDINGS.map((b) => [
  b.id,
  architectureForBuilding(b).id,
]);
csv("entorno", [
  ["id", "família", "forma", "cobertura", "implantações", "identificadores"],
  ...EXTERIOR_ARCHITECTURE_CATALOG.map((m) => {
    const owners = models
      .filter(([, model]) => model === m.id)
      .map(([id]) => id);
    return [
      m.id,
      m.category,
      m.plan,
      m.roof,
      String(owners.length),
      owners.join(" "),
    ];
  }),
]);
// This file is test input only. Include reserve areas in the overview without
// fabricating a specific front or a surveyed camera for unseen buildings.
const poses = sites
  .filter(
    (e) =>
      !isNonPermanentRemovedIdentifier(e.publicIdentifier) &&
      !camera[e.publicIdentifier],
  )
  .map((e) => {
    const { centerX: x, centerZ: z, width, depth } = strategicLandmarkBounds(e);
    const r = Math.max(2.55, Math.hypot(width, depth) * 0.84);
    const y = Math.max(0.63, e.geometry.extrusionHeight * 0.5);
    // From the other side the tree crowns occlude the entire A5 portal.
    if (e.publicIdentifier === "A5")
      return [
        "sitio-A5",
        [x + 2.3 * Math.sin(4.56), 2.75, z + 2.5 * Math.cos(4.56)],
        [x, 0.6 * y, z],
      ];
    return [
      "sitio-" + e.publicIdentifier,
      [x - 0.54 * r, y + 0.79 * r, z + 0.85 * r],
      [x, y * 0.6, z],
    ];
  });
// Choose the view once on the candidate. Apply it unchanged to both builds.
// Probe the exposed face of every property, including the nine rear doors.
// A wall or trunk between camera and entry trades distance for a clear view.
const district = buildLateralResidentialRenderPlan();
const metre = LATERAL_DISTRICT_METERS_TO_WORLD;
const occluders = district.flatMap(({ batches: b }) =>
  [...b.masonry, ...b.trunk, ...b.canopy].map((item) => {
    const inv = new Matrix4()
      .makeRotationY(item.rotation[1])
      .setPosition(...item.position)
      .invert();
    const size = new Vector3(...item.scale);
    return { inv, box: new Box3().setFromCenterAndSize(new Vector3(), size) };
  }),
);
const ray = new Ray(),
  start = new Vector3(),
  end = new Vector3(),
  hit = new Vector3();
function blocked(a: Vector3, b: Vector3) {
  return occluders.some(({ inv, box }) => {
    start.copy(a).applyMatrix4(inv);
    end.copy(b).applyMatrix4(inv);
    if (box.containsPoint(start)) return true;
    ray.origin.copy(start);
    ray.direction.subVectors(end, start).normalize();
    return (
      ray.intersectBox(box, hit) &&
      start.distanceToSquared(hit) < start.distanceToSquared(end)
    );
  });
}
const homes = district.flatMap(({ batches: { detail } }) =>
  detail
    .filter((i) => i.id.endsWith("-entry-door"))
    .map((door) => {
      const id = door.id.slice(0, -"-entry-door".length);
      const garage = detail.find((i) => i.id === id + "-garage-shutter");
      const face = garage ?? door;
      const trim = detail.find(
        (i) => i.id === id + (garage ? "-garage-divider" : "-door-lintel"),
      )!;
      const normal = new Vector3(...trim.position)
        .sub(new Vector3(...face.position))
        .setY(0)
        .normalize();
      const across = new Vector3(-normal.z, 0, normal.x);
      const entry = new Vector3(...face.position).addScaledVector(
        normal,
        0.12 * metre,
      );
      const leaf = new Vector3(...door.position).addScaledVector(
        normal,
        0.11 * metre,
      );
      const probes = [-0.34, 0, 0.34].map((t) =>
        entry.clone().addScaledVector(across, t * Math.max(...face.scale)),
      );
      probes.push(leaf);
      const offset = leaf.clone().sub(entry).dot(across);
      const target = entry.clone().addScaledVector(across, 0.39 * offset);
      target.y += 0.08;
      const ideal = Math.max(
        garage ? 0.94 : 0.71,
        0.78 * Math.abs(offset) + 0.46,
      );
      const trials = [
        [1, 0, 0],
        [1, -0.32, 0],
        [1, 0.32, 0],
        [0.76, 0, 0],
        [0.66, 0, 0.2],
        [1.15, 0, 0.42],
        [0.51, 0, 0],
      ];
      let score = Infinity,
        eye = target.clone();
      for (const [distance, shift, lift] of trials) {
        const option = target
          .clone()
          .addScaledVector(normal, ideal * distance)
          .addScaledVector(across, ideal * shift);
        option.y += 0.135 + lift;
        const cost = probes.filter((p) => blocked(option, p)).length;
        if (cost < score) {
          eye = option;
          score = cost;
        }
        if (!score) break;
      }
      if (score) console.log("Check view", id, score);
      return ["acesso-" + id, eye.toArray(), target.toArray(), 54];
    }),
);
writeFileSync(join(dir, "entradas.json"), JSON.stringify(homes));
writeFileSync(join(dir, "sitios.json"), JSON.stringify([...poses, ...homes]));
console.log({
  sites: sites.length,
  poses: poses.length,
  homes: homes.length,
  models: models.length,
  used: new Set(models.map((m) => m[1])).size,
});

// Both roofs face the same direction. Use the water without solar panels.
// The horizontal metre stays parallel to the sensor at either incidence.
const roofs = district.flatMap((c) => c.batches.gableRoof);
const samples = [
  "Q3-casa-noroeste-upper-roof",
  "Q3-casa-jardim-central-main-roof",
].flatMap((key, i) => {
  const instance = roofs.find((r) => r.id === key)!;
  const [width, rise, depth] = instance.scale;
  const up = new Vector3(0, 1, 0);
  const rotate = (v: Vector3) => v.applyAxisAngle(up, instance.rotation[1]);
  const center = rotate(new Vector3(0, rise / 2, depth / 4)).add(
    new Vector3(...instance.position),
  );
  const across = rotate(new Vector3(metre, 0, 0));
  const down = rotate(
    new Vector3(0, -rise, depth / 2).normalize().multiplyScalar(metre),
  );
  const normal = new Vector3().crossVectors(down, across).normalize();
  return [0, 30].map((degrees) => {
    const offset = normal
      .clone()
      .applyAxisAngle(across.clone().normalize(), (degrees * Math.PI) / 180);
    const eye = center.clone().addScaledVector(offset, 0.56);
    return {
      key,
      width: width / metre,
      degrees,
      across: across.toArray(),
      down: down.toArray(),
      pose: [
        "telhado-" + (i + 1) + "-" + degrees,
        eye.toArray(),
        center.toArray(),
        48,
      ],
    };
  });
});
writeFileSync(
  join(dir, "telhados.json"),
  JSON.stringify(samples.map((s) => s.pose)),
);
writeFileSync(join(dir, "regua.json"), JSON.stringify(samples));

// Local coordinates for fitting the original, uncropped site photographs.
// The numeric dump stays outside the application and the public map.
const elevations = (["B8", "B4", "B5"] as const).map((id) => {
  const entity = OFFICIAL_REFERENCE_ENTITIES.find(
    (e) => e.publicIdentifier === id,
  )!;
  const definition = COMMERCIAL_PAVILION_DEFINITIONS[id];
  const global = strategicLandmarkBounds(entity);
  const bounds = commercialPavilionModelBounds(
    global,
    definition.facingRadians,
  );
  const layout = createCommercialPavilionLayout(
    bounds,
    definition,
    undefined,
    resolveCommercialPavilionModulePlan(entity),
  );
  const lift =
    id === "B8"
      ? exporuralPavilion5ExteriorLift(OFFICIAL_REFERENCE_ENTITIES)
      : 0;
  const a = createPavilionArchitectureLayout(layout, true, lift)!;
  const h = pavilionArchitectureHeight(layout);
  return [
    id,
    {
      global,
      rot: definition.facingRadians,
      y: entity.geometry.elevation + lift,
      h,
      shell: layout.exterior.shell,
      slab: layout.exterior.slab,
      a,
      section: id === "B8" ? pavilion5ExteriorSection(layout, h) : undefined,
    },
  ];
});
const canopy = miranteComplexSourceBoundsToLocal(
  MIRANTE_COMPLEX.lateralStructure.sourceBounds,
);
const access = createArenaAccessLayout(canopy, MIRANTE_COMPLEX.levels.deck);
writeFileSync(
  join(dir, "fachadas.json"),
  JSON.stringify({
    ...Object.fromEntries(elevations),
    F: {
      global: canopy,
      rot: -Math.PI / 2,
      y: 0,
      a: { ...access, frontZ: access.roof.halfSpan },
    },
  }),
);
