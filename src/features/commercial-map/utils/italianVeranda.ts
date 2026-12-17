type Triple = [number, number, number];
interface Piece {
  position: Triple;
  scale: Triple;
  rotation?: Triple;
}

/**
 * C6, local +Z faces the square. Fit a straight flight in the previous
 * stair envelope. The number of risers and the joinery are estimates.
 * The landing is not a solid slab through which the upper steps pass.
 */
export function italianVeranda(
  bodyWidth: number,
  frontZ: number,
  depth: number,
  stone: number,
  upper: number,
) {
  const height = stone + 0.0975;
  const platform = 0.1;
  const run = depth * 1.02;
  const landing = frontZ + depth * 0.32;
  const width = bodyWidth * 0.152;
  const center = bodyWidth * 0.31;
  const left = center - width / 2,
    right = center + width / 2;
  const risers = 14;
  const rise = (height - platform) / risers;
  const tread = run / risers;
  const treads: Piece[] = Array.from({ length: risers }, (_, i) => {
    // The lower treads project beyond the platform. Continue their
    // risers to grade so the nosing never hangs above the footpath.
    const h = platform + rise * (i + 1);
    return {
      position: [center, h / 2, landing + run - tread * (i + 0.5)],
      scale: [width, h, tread],
    };
  });
  const boards: Piece[] = [];
  function board(x0: number, x1: number, z0: number, z1: number) {
    boards.push({
      position: [(x0 + x1) / 2, height - 0.0375, (z0 + z1) / 2],
      scale: [x1 - x0, 0.075, z1 - z0],
    });
  }
  const start = -0.04 * bodyWidth,
    end = 0.48 * bodyWidth,
    edge = frontZ + depth * 1.075;
  board(start, end, frontZ, landing);
  board(start, left, landing, edge);
  board(right, end, landing, edge);

  const railHeight = upper * 0.26;
  const trim: Piece[] = [];
  const z = frontZ + depth * 0.82;
  const railEnd = left - 0.027;
  trim.push({
    position: [(start + railEnd) / 2, height + railHeight, z],
    scale: [railEnd - start, 0.032, 0.03],
  });
  for (let i = 0; i <= 5; i++) {
    trim.push({
      position: [
        start + ((railEnd - start) * i) / 5,
        height + railHeight / 2,
        z,
      ],
      scale: [0.018, railHeight, 0.022],
    });
  }
  for (const x of [left + 0.012, right - 0.012]) {
    const slope = height - platform - rise;
    // Rail endpoints are anchored at the first and last tread nosings.
    trim.push({
      position: [
        x,
        height + railHeight - slope / 2,
        landing + (run + tread) / 2,
      ],
      rotation: [Math.atan2(slope, run - tread), 0, 0],
      scale: [0.024, 0.024, Math.hypot(run - tread, slope)],
    });
    for (const i of [0, 4, 9, risers - 1]) {
      trim.push({
        position: [
          x,
          platform + rise * (i + 1) + railHeight / 2,
          landing + run - i * tread,
        ],
        scale: [0.017, railHeight, 0.017],
      });
    }
  }
  const columnZ = frontZ + depth * 0.72;
  const roofSoffit =
    stone +
    upper +
    0.075 -
    Math.tan(0.1) * (columnZ - frontZ - depth * 0.5) -
    0.0325 / Math.cos(0.1);
  const columns: Piece[] = [0.04, 0.21, 0.415].map((ratio) => ({
    position: [ratio * bodyWidth, (height + roofSoffit) / 2, columnZ],
    scale: [0.045, roofSoffit - height, 0.045],
  }));
  return { boards, columns, treads, trim, height, platform };
}
