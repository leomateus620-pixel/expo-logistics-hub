import {
  MIRANTE_COMPLEX,
  type miranteComplexSourceBoundsToLocal,
} from "../data/miranteComplexReconstruction";

interface GroundBox {
  position: readonly [number, number, number];
  scale: readonly [number, number, number];
}

type Bounds = ReturnType<typeof miranteComplexSourceBoundsToLocal>;

// Terrace and street have fixed map coordinates. F17 and F21 show a
// narrow painted lip. Split it off the slab instead of laying a second
// box over its outer face, which flickered in a grazing view from the road.
export function miranteStreetEdge(
  sidewalk: Bounds,
  apron: Bounds,
  slabThickness: number,
) {
  const { road, sidewalk: top } = MIRANTE_COMPLEX.levels;
  const { curbPaintWidth: strip } = MIRANTE_COMPLEX.sidewalk;
  const lip = 0.005;
  const under = top - slabThickness + lip;
  const setback = 0.003;
  const x = sidewalk.minX + strip / 2;
  const slabY = top - slabThickness / 2;
  const concrete: GroundBox[] = [
    {
      position: [sidewalk.centerX + strip / 2, slabY, sidewalk.centerZ],
      scale: [sidewalk.width - strip, slabThickness, sidewalk.depth],
    },
    {
      position: [apron.centerX, slabY, apron.centerZ - strip / 2],
      scale: [apron.width, slabThickness, apron.depth - strip],
    },
    {
      position: [x + setback / 2, (road + under) / 2, sidewalk.centerZ],
      scale: [strip - setback, under - road, sidewalk.depth],
    },
  ];
  const curb: GroundBox[] = [
    {
      position: [x, (top + lip + under) / 2, sidewalk.centerZ],
      scale: [strip, top + lip - under, sidewalk.depth],
    },
    {
      position: [apron.centerX, slabY + lip / 2, apron.maxZ - strip / 2],
      scale: [apron.width, slabThickness + lip, strip],
    },
  ];
  return { concrete, curb };
}
