type Point = [number, number, number];
export type Surface = "wall" | "glass" | "roof" | "trim" | "platform";

/** The structural instances come first. Close-up joinery changes the live instance
 * count, never the buffer allocation or the number of batches at a threshold. */
export function shellParts() {
  const batches = new Map<
    string,
    {
      material: Surface;
      wedge: boolean;
      items: {
        at: Point;
        size: Point;
        angle: Point;
        tint: string;
        detail: boolean;
      }[];
    }
  >();
  function add(
    material: Surface,
    at: Point,
    size: Point,
    tint = "#ffffff",
    angle: Point = [0, 0, 0],
    detail = false,
    wedge = false,
  ) {
    const key = material + (wedge ? "-gable" : "");
    if (!batches.has(key)) batches.set(key, { material, wedge, items: [] });
    batches.get(key)!.items.push({ at, size, tint, angle, detail });
  }
  return { batches, add };
}
