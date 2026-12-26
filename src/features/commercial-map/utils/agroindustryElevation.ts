import openings from "../data/pavilionExteriorOpenings.json";
import type { PavilionArchitectureProfile } from "../data/pavilionArchitecture2026";
import type {
  CommercialPavilionEntrance,
  CommercialPavilionLayout,
} from "./commercialPavilions";
import type {
  ArchitecturePoint,
  PavilionArchitectureLayout,
  PavilionArchitectureMaterial,
  PavilionArchitectureOpening,
  PavilionArchitectureSignPose,
} from "./pavilionArchitectureLayout";

export function marketSignPose(
  layout: CommercialPavilionLayout,
  height: number,
): PavilionArchitectureSignPose {
  const supportSurfaceZ = layout.exterior.shell.frontZ + 0.058;
  const supportDepth = 0.026;
  return {
    width: height * 0.45,
    height: height * 0.1125,
    position: [
      layout.exterior.facade.entrances[0].centerX,
      height * 0.674,
      supportSurfaceZ + supportDepth,
    ],
    rotation: [0, 0, 0],
    supportSurfaceZ,
    supportDepth,
    supportAnchorY: 0,
    mounting: "wall-frame",
  };
}

// Ajuste_Pav07.pdf provides the door dimensions. The uncut plan uses schematic
// heights, so scale the exterior height by the physically projected clear span.
function doorOpening(
  door: CommercialPavilionEntrance,
  base: number,
  eave: number,
): PavilionArchitectureOpening {
  const spec = openings.B10.wallAccesses.find(
    (access) => access.id === door.id,
  );
  const lateral = door.edge === "left" || door.edge === "right";
  const width = lateral ? door.depth : door.width;
  const height = Math.min(
    (eave - base) * 0.8,
    spec ? (width * spec.openingHeightM) / spec.openingWidthM : door.height,
  );
  return {
    kind: "gate",
    width,
    x: lateral ? door.centerZ : door.centerX,
    y: base + height / 2,
    height,
  };
}

/** IMG_4147, IMG_4173: painted running bond, graphite portal, thin pivoting steel lights.
 * Start each wall from its actual access list. Temporary booths are omitted. */
export function createAgroindustryElevation(
  layout: CommercialPavilionLayout,
  profile: PavilionArchitectureProfile,
  eave: number,
  ridge: number,
  detail: boolean,
  batches: PavilionArchitectureLayout["batches"],
  triangles: PavilionArchitectureLayout["triangles"],
): PavilionArchitectureLayout {
  const { shell, slab, facade } = layout.exterior;
  const base = slab.height,
    half = shell.width / 2,
    front = shell.frontZ;
  const sign = marketSignPose(layout, ridge);
  const frame = 0.039,
    wall = 0.048,
    pier = 0.106;
  const facadeOpenings: PavilionArchitectureOpening[] = [];
  for (const [face, entries] of [
    ["front", facade.entrances],
    ["rear", facade.rearEntrances],
    ["left", facade.leftEntrances],
    ["right", facade.rightEntrances],
  ] as const) {
    const lateral = face === "left" || face === "right";
    const extent = lateral ? front - wall : half;
    const direction = face === "left" || face === "rear" ? -1 : 1;
    const pieces = entries.map((entry) => doorOpening(entry, base, eave));
    // Local X is the distance along the facade, Z is positive outwards.
    function strip(
      material: PavilionArchitectureMaterial,
      x: number,
      y: number,
      z: number,
      width: number,
      height: number,
      depth: number,
      rotation?: ArchitecturePoint,
    ) {
      if (width < 1e-6 || height < 1e-6) return;
      (batches[material] ??= []).push({
        position: lateral
          ? [direction * (half + z), y, x]
          : [x, y, direction * (front + z)],
        scale: lateral ? [depth, height, width] : [width, height, depth],
        ...(rotation && { rotation }),
      });
    }
    if (face === "front") {
      const door = pieces[0];
      // Repeated frames are inferred. Keep the projected doorway and both
      // jambs clear, independently of the width of the supplied footprint.
      for (const side of [-1, 1]) {
        const edge = Math.max(
          ...pieces
            .filter((p) => p.kind === "gate")
            .map((p) => side * p.x + p.width / 2),
        );
        const first = side * (edge + pier);
        const bay = (half - side * first - frame / 2) / 5;
        for (let i = 0; i < 5; i++) {
          const x = first + side * (i + 0.5) * bay;
          pieces.push({
            kind: "window",
            x,
            y: ridge * 0.54,
            width: bay * 0.68,
            height: ridge * 0.218,
          });
          strip(
            "trim",
            first + side * (i + 1) * bay,
            (eave + base) / 2,
            0,
            frame,
            eave - base,
            0.067,
          );
        }
      }
      strip(
        "trim",
        door.x,
        sign.position[1],
        0.02,
        Math.max(door.width + 2 * pier, sign.width + 0.05),
        sign.height + 0.037,
        0.076,
      );
      // Keep only the three small flush plates on the right-hand jamb,
      // without reproducing inscriptions or event-specific decorations.
      if (detail)
        for (const t of [0.29, 0.39, 0.49])
          strip(
            "metal",
            door.x + (door.width + pier) / 2,
            ridge * t,
            0.052,
            pier * 0.69,
            0.056,
            0.008,
          );
      facadeOpenings.push(...pieces);
    }
    // Span decomposition along each face leaves actual recessed openings.
    let start = -extent;
    const fill = (a: number, b: number, y0: number, y1: number) =>
      strip(
        "brick",
        (a + b) / 2,
        (y0 + y1) / 2,
        -wall / 2,
        b - a,
        y1 - y0,
        wall,
      );
    for (const { x, y, width, height, kind } of pieces.sort(
      (a, b) => a.x - b.x,
    )) {
      const left = x - width / 2,
        right = x + width / 2;
      const bottom = y - height / 2,
        top = y + height / 2;
      const gate = kind === "gate",
        gauge = gate ? (face === "front" ? pier : frame) : 0.014;
      // The masonry stops inside the steel jamb to avoid coplanar sides.
      const reveal = gate ? 0.004 : 0;
      fill(start, left - reveal, base, eave);
      fill(left - reveal, right + reveal, base, bottom);
      fill(left - reveal, right + reveal, top + reveal, eave);
      start = right + reveal;
      strip(gate ? "dark" : "glass", x, y, -0.035, width, height, 0.013);
      for (const side of [-1, 1]) {
        // Return into the recess so the bright brick reveals never bleed
        // between the jamb and the dark pane at grazing angles.
        strip(
          "trim",
          x + (side * (width + gauge)) / 2,
          y,
          gate ? 0 : -0.011,
          gauge + (gate ? 0 : 0.006),
          height,
          gate ? 0.096 : 0.061,
        );
      }
      const lintel = gate ? frame : gauge;
      strip(
        "trim",
        x,
        top + lintel / 2,
        gate ? 0 : -0.011,
        width + gauge * 2,
        lintel,
        gate ? 0.096 : 0.061,
      );
      if (gate) {
        strip("trim", x, y, -0.022, 0.012, height, 0.012);
        if (detail)
          for (let i = 1; i < 6; i++)
            strip(
              "metal",
              x,
              bottom + (i * height) / 6,
              -0.026,
              width,
              0.005,
              0.008,
            );
      } else {
        strip("trim", x, bottom, 0.004, width + gauge * 2, gauge, 0.044);
        for (const t of [-0.25, 0, 0.25])
          strip("trim", x + t * width, y, -0.01, 0.008, height, 0.018);
        for (const t of [-0.25, 0, 0.25])
          strip("trim", x, y + height * t, -0.009, width, 0.007, 0.017);
        if (detail)
          for (const t of [-0.25, 0.25]) {
            strip(
              "glass",
              x + t * width,
              y + 0.12 * height,
              0.007,
              width * 0.472,
              height * 0.26,
              0.005,
              [-0.54, 0, 0],
            );
            strip(
              "trim",
              x + t * width,
              y + 0.008 * height,
              0.021,
              width * 0.476,
              0.007,
              0.009,
            );
          }
      }
    }
    fill(start, extent, base, eave);
    if (!lateral) {
      strip("metal", 0, eave - 0.012, 0.018, shell.width, 0.027, 0.043);
      strip("trim", 0, eave - 0.042, -0.001, shell.width, 0.032, 0.04);
    }
  }
  return {
    profile,
    batches,
    triangles,
    floorY: layout.interior.floorY,
    frontZ: front,
    eaveY: eave,
    ridgeY: ridge,
    canopyFrontZ: null,
    facadeOpenings,
    boxCount: Object.values(batches).reduce(
      (sum, items) => sum + items.length,
      0,
    ),
  };
}
