// Dimensions in the unrotated house frame, in metres. A wall has a signed
// outward coordinate and one or more exposed intervals along its tangent.
export type WallAxis = "x" | "z";
export type WallSide = -1 | 1;
export interface HouseVolume {
  x: number;
  z: number;
  width: number;
  depth: number;
  base: number;
  height: number;
}
export interface WallSpan {
  start: number;
  end: number;
  face: number;
}

export function reserve(spans: WallSpan[], start: number, end: number) {
  return spans.flatMap((span) => {
    if (start >= span.end || end <= span.start) return [span];
    const parts: WallSpan[] = [];
    if (span.start < start) parts.push({ ...span, end: start });
    if (span.end > end) parts.push({ ...span, start: end });
    return parts;
  });
}

export function exposedWalls(
  volumes: HouseVolume[],
  axis: WallAxis,
  side: WallSide,
  bottom: number,
  top: number,
) {
  const sections = volumes
    .filter((v) => v.base < top && v.base + v.height > bottom)
    .map((v) => {
      const center = axis === "x" ? v.z : v.x;
      const half = (axis === "x" ? v.depth : v.width) / 2;
      const face = v[axis] + (side * (axis === "x" ? v.width : v.depth)) / 2;
      return {
        start: center - half,
        end: center + half,
        face,
        supports: v.base <= bottom + 0.001 && v.base + v.height >= top - 0.001,
      };
    });
  // Even a short wing can obstruct the path to a full-height wall behind it.
  const result: WallSpan[] = [];
  for (const { start, end, face, supports } of sections) {
    if (!supports) continue;
    let spans = [{ start, end, face }];
    for (const other of sections) {
      if ((other.face - face) * side > 0.001)
        spans = reserve(spans, other.start, other.end);
    }
    result.push(...spans);
  }
  return result;
}

export function nearestBay(
  spans: WallSpan[],
  preferred: number,
  width: number,
  margin: number,
) {
  let best: { center: number; face: number } | undefined;
  for (const { start, end, face } of spans) {
    const inset = width / 2 + margin;
    if (end - start < inset * 2) continue;
    const center = Math.max(start + inset, Math.min(end - inset, preferred));
    if (
      !best ||
      Math.abs(center - preferred) < Math.abs(best.center - preferred)
    )
      best = { center, face };
  }
  return best;
}
