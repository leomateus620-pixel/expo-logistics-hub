import { BoxGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  COMMERCIAL_MAP_GROUND_ELEVATION,
  MAP_REFERENCE_HEIGHT,
  PAVILION_COURT_ELEVATION,
} from "../constants";
import type { CommercialPavilionLayout } from "./commercialPavilions";

type Vector = [number, number, number];
type Box = { position: Vector; scale: Vector };

// The B10 slab ends on PDF row 2379. Rua Paraguai starts on row
// 2444. Stop exactly at its near edge. B2 meets the existing elevated
// concrete walk instead. Local +Z faces out at both entrances.
function approach(layout: CommercialPavilionLayout) {
  const { slab } = layout.exterior;
  const b10 = layout.publicIdentifier === "B10";
  const start = slab.depth / 2;
  const length = b10 ? ((2444 - 2379) * MAP_REFERENCE_HEIGHT) / 4150 : 0.46;
  const level = b10 ? 0.032 : PAVILION_COURT_ELEVATION;
  const fall = (slab.height - level) / length;
  const at = (z: number) => slab.height - Math.max(0, z - start) * fall;
  return { start, length, level, fall, at };
}

export function pavilionEntranceSlab(layout: CommercialPavilionLayout) {
  const { slab, facade } = layout.exterior;
  const { start, length, level, at } = approach(layout);
  const base = COMMERCIAL_MAP_GROUND_ELEVATION;
  const floor = new BoxGeometry(
    slab.width,
    slab.height - base,
    slab.depth,
  ).translate(0, (slab.height + base) / 2, 0);
  const bottom = layout.publicIdentifier === "B10" ? base : level - 0.008;
  const paths = facade.entrances.map((door) => {
    const path = new BoxGeometry(door.width + 0.21, 1, length);
    const positions = path.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const z = start + length / 2 + positions.getZ(i);
      const top = at(z);
      positions.setXYZ(
        i,
        positions.getX(i) + door.centerX,
        positions.getY(i) > 0 ? top : bottom,
        z,
      );
    }
    path.computeVertexNormals();
    return path;
  });
  const result = mergeGeometries([floor, ...paths], false)!;
  floor.dispose();
  paths.forEach((path) => path.dispose());
  return result;
}

// Schematic fallback for P14. P7 now shares only its approach slab. Keep a
// clear opening over the full projected span, including in front of it.
// Gauges are illustrative. No changes to access metadata or interior plans.
export function pavilionEntranceTrim(layout: CommercialPavilionLayout) {
  const { facade, structure, shell, slab } = layout.exterior;
  const path = approach(layout);
  const trim: Box[] = [],
    metal: Box[] = [],
    canopies: Box[] = [];
  const gauge = 0.022;
  const yMax = slab.height + shell.height;
  const width = Math.min(0.055, structure.columnSize * 0.54);
  // Use the existing bays. The centreline of B10 would otherwise add a
  // column through its door.
  for (const x of structure.columnXs) {
    if (Math.abs(x) > shell.width / 2 - structure.columnSize * 1.5) continue;
    if (
      facade.entrances.some(
        (d) => Math.abs(x - d.centerX) < d.width / 2 + width / 2 + 0.04,
      )
    )
      continue;
    trim.push({
      position: [x, slab.height + shell.height / 2, facade.frontZ + 0.051],
      scale: [width, shell.height, 0.062],
    });
  }
  trim.push({
    position: [0, yMax - 0.021, facade.frontZ + 0.064],
    scale: [shell.width, 0.042, 0.085],
  });
  // Flashing at the plinth is split at each opening. No raised bar across a path.
  let left = -shell.width / 2;
  for (const d of [...facade.entrances].sort((a, b) => a.centerX - b.centerX)) {
    const right = d.centerX - d.width / 2;
    if (right > left)
      metal.push({
        position: [
          (left + right) / 2,
          slab.height + 0.024,
          facade.frontZ + 0.051,
        ],
        scale: [right - left, 0.048, 0.014],
      });
    left = d.centerX + d.width / 2;
  }
  if (left < shell.width / 2)
    metal.push({
      position: [
        (left + shell.width / 2) / 2,
        slab.height + 0.024,
        facade.frontZ + 0.051,
      ],
      scale: [shell.width / 2 - left, 0.048, 0.014],
    });
  let top = 0;
  for (const door of facade.entrances) {
    const { centerX: x, centerY: y, height: h, width: w } = door;
    const z = facade.frontZ;
    const lintel = y + h / 2;
    for (const side of [-1, 1]) {
      trim.push({
        position: [x + (side * (w + gauge)) / 2, y, z],
        scale: [gauge, h, 0.15],
      });
      // Keep the bollards and their feet outside the walking line.
      const post = x + side * (w / 2 + 0.065);
      const foot = path.at(z + 0.35);
      metal.push(
        {
          position: [post, foot + 0.075, z + 0.35],
          scale: [0.021, 0.15, 0.021],
        },
        {
          position: [post, foot + 0.008, z + 0.35],
          scale: [0.046, 0.02, 0.046],
        },
      );
    }
    trim.push({
      position: [x, lintel + gauge / 2, z],
      scale: [w + 2 * gauge, gauge, 0.15],
    });
    const cap = lintel + gauge + 0.036;
    canopies.push({
      position: [x, cap - 0.018, z + 0.191],
      scale: [w + 0.14, 0.036, 0.42],
    });
    metal.push({
      position: [x, cap - 0.027, z + 0.399],
      scale: [w + 0.14, 0.054, 0.014],
    });
    top = Math.max(top, cap);
  }
  return { trim, metal, canopies, top, path };
}

// Keep the face readable above the canopy instead of cutting its lettering
// with the fascia. The backing extends .05 units beyond the printed panel.
export function pavilionPlanSign(
  layout: CommercialPavilionLayout,
  width: number,
  top = layout.exterior.shell.height,
): Vector {
  return [0, top + width / 8 + 0.05, layout.exterior.facade.frontZ + 0.386];
}
