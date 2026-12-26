/**
 * The track moves right by one cycle. Keep the anchor at index zero, followed
 * by the previous editions. At the seam only the visible strip needs repeating.
 */
export function getGalleryStrip<T>(
  chronological: readonly T[],
  width: number,
  step: number,
) {
  const cycle = chronological.length
    ? [chronological[0], ...chronological.slice(1).reverse()]
    : [];
  const count =
    cycle.length && step > 0 ? Math.ceil(Math.max(0, width) / step) : 0;
  const repeat = Array.from(
    { length: count },
    (_, index) => cycle[index % cycle.length],
  );
  return { cycle, repeat };
}

export function getGalleryTrackKeyframes(groupLengthPx: number): Keyframe[] {
  return [
    { transform: `translate3d(${-groupLengthPx}px, 0, 0)` },
    { transform: "translate3d(0px, 0, 0)" },
  ];
}

interface GalleryPassage {
  width: number;
  brandWidth: number;
  step: number;
  slotWidth: number;
  groupLength: number;
  clearance: number;
}

/**
 * Map each poster's untransformed centre to a point on the ribbon. The
 * quadratic approach shortens the gaps as the cards recede. Its slope is
 * exactly one where it joins the straight track, mirrored on the way out.
 * Sample only the two bends, once per layout, never on animation frames.
 */
export function getGalleryPassageFrames(
  index: number,
  {
    width,
    brandWidth,
    step,
    slotWidth,
    groupLength,
    clearance,
  }: GalleryPassage,
): Keyframe[] {
  const throat = brandWidth / 2 + clearance;
  const bend = Math.min(throat * 0.9, step * 1.35, (width / 2 - throat) * 0.52);
  const end = index * step + slotWidth / 2 - width / 2;
  const start = end - groupLength;
  if (groupLength <= 0 || start >= throat + bend || end <= -throat - bend)
    return [];

  function frame(x: number): Keyframe {
    const side = Math.sign(x);
    const distance = Math.abs(x) - throat;
    const t =
      bend > 0 ? Math.min(1, Math.max(0, (distance + bend) / (2 * bend))) : 0;
    const size = t * t * (3 - 2 * t);
    const shift = side * Math.max(0, bend) * (1 - t) ** 2;
    return {
      offset: x === end ? 1 : (x - start) / groupLength,
      transform:
        t === 1
          ? "none"
          : `translateX(${shift}px) perspective(${slotWidth * 2.2}px) rotateY(${-side * 56 * (1 - size)}deg) scale(${size})`,
      opacity: Math.min(1, size * 1.8),
    };
  }

  const frames = [frame(start)];
  if (bend > 0) {
    for (const side of [-1, 1]) {
      for (let sample = -8; sample <= 8; sample++) {
        const x = side * throat + (bend * sample) / 8;
        if (x > start && x < end) frames.push(frame(x));
      }
    }
  }
  frames.push(frame(end));
  return frames;
}
