import { describe, expect, it } from "vitest";
import { getGalleryLayout } from "./galleryLayout";
import {
  getGalleryPassageFrames,
  getGalleryStrip,
  getGalleryTrackKeyframes,
} from "./galleryAnimation";

describe("compact continuous gallery geometry", () => {
  it("fits a single ribbon inside the 112px desktop and 88px compact headers", () => {
    expect(getGalleryLayout(1_440)).toEqual({
      mobile: false,
      headerHeight: 112,
      artHeight: 72,
      slotWidth: 96,
      gap: 20,
      stepPx: 116,
      speedPxPerSecond: 16,
    });
    expect(getGalleryLayout(318)).toMatchObject({
      mobile: true,
      headerHeight: 88,
      artHeight: 42,
      slotWidth: 56,
      gap: 10,
      speedPxPerSecond: 12,
    });
    expect(getGalleryLayout(248)).toMatchObject({
      headerHeight: 88,
      artHeight: 33,
      slotWidth: 44,
    });
  });

  it("uses coarse-pointer compact geometry even in a wide landscape container", () => {
    expect(getGalleryLayout(900, undefined, true)).toMatchObject({
      headerHeight: 88,
      artHeight: 42,
      gap: 10,
      speedPxPerSecond: 12,
    });
    expect(getGalleryLayout(900, undefined, false).artHeight).toBe(72);
  });

  it("fits artwork in the actual host height", () => {
    expect(getGalleryLayout(1_440, 60)).toMatchObject({
      headerHeight: 112,
      artHeight: 44,
    });
    expect(getGalleryLayout(390, 40)).toMatchObject({
      headerHeight: 88,
      artHeight: 24,
    });
    expect(getGalleryLayout(1_440, 240).artHeight).toBe(72);
    expect(getGalleryLayout(390, 240).artHeight).toBe(42);
  });

  it("moves exactly one cycle rightward in chronological arrival order", () => {
    const chronological = ["1998", "2004", "2008", "2014", "2018", "2026"];
    const { cycle, repeat } = getGalleryStrip(chronological, 390, 116);
    const strip = [...cycle, ...repeat];
    expect(getGalleryTrackKeyframes(cycle.length * 116)).toEqual([
      { transform: "translate3d(-696px, 0, 0)" },
      { transform: "translate3d(0px, 0, 0)" },
    ]);
    expect(chronological.map((_, i) => strip[cycle.length - i])).toEqual(
      chronological,
    );
    expect(chronological[0]).toBe("1998");
  });

  it.each([248, 318, 390, 844, 1_130, 1_366, 1_440, 1_920])(
    "only repeats the visible strip and matches both sides of the seam at %ipx",
    (width) => {
      const ids = ["1998", "2004", "2008", "2014", "2018", "2026"];
      const { slotWidth, stepPx: step, mobile } = getGalleryLayout(width);
      const { cycle, repeat } = getGalleryStrip(ids, width, step);
      const passage = {
        width,
        step,
        slotWidth,
        groupLength: cycle.length * step,
        brandWidth: mobile ? 120 : 260,
        clearance: mobile ? 7 : 18,
      };
      expect(repeat).toHaveLength(Math.ceil(width / step));
      const strip = [...cycle, ...repeat];
      repeat.forEach((id, index) => {
        expect(id).toBe(strip[index]);
        const incoming = getGalleryPassageFrames(
          index + cycle.length,
          passage,
        )[0];
        const outgoing = getGalleryPassageFrames(index, passage).at(-1);
        expect(incoming?.transform ?? "none").toBe(
          outgoing?.transform ?? "none",
        );
        expect(incoming?.opacity ?? 1).toBe(outgoing?.opacity ?? 1);
      });
    },
  );

  it("shrinks and turns towards the fixed brand, vanishes behind it and reopens symmetrically", () => {
    const passage = {
      width: 1130,
      brandWidth: 262,
      groupLength: 1392,
      step: 116,
      slotWidth: 96,
      clearance: 18,
    };
    expect(getGalleryPassageFrames(0, passage)).toEqual([]);
    const frames = getGalleryPassageFrames(10, passage);
    const offsets = frames.map((frame) => frame.offset!);
    expect(offsets[0]).toBe(0);
    expect(offsets.at(-1)).toBe(1);
    expect(offsets.every((offset, i) => !i || offset > offsets[i - 1])).toBe(
      true,
    );
    const sizes = frames.map((frame) =>
      frame.transform === "none"
        ? 1
        : Number(/scale\(([^)]+)\)/.exec(String(frame.transform))![1]),
    );
    expect(sizes).toEqual([...sizes].reverse());
    expect(sizes[0]).toBe(1);
    expect(sizes).toContain(0.5);
    expect(sizes.filter((size) => size === 0)).toHaveLength(2);
    expect(frames.filter((frame) => frame.opacity === 0)).toHaveLength(2);
  });

  it("handles a single surviving image and no valid images", () => {
    expect(getGalleryStrip([2026], 1_920, 116).repeat).toEqual(
      Array(17).fill(2026),
    );
    expect(getGalleryStrip([], 1_920, 116)).toEqual({ cycle: [], repeat: [] });
  });
});
