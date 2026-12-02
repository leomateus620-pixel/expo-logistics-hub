export const cessionMarkMaxPixels = 34;

/** Every visible fair-use logo shares one CSS-pixel diameter. Start fitting a
 * parcel before it enters the screen, so panning past the edge is continuous. */
export function fairMarkSizeLimit(surface: { x: number; y: number; clearance: number }, width: number, height: number) {
  const outside = Math.max(0, -surface.x, surface.x - width, -surface.y, surface.y - height);
  const offscreenAllowance = Math.max(0, outside - cessionMarkMaxPixels) * .2;
  return Math.min(cessionMarkMaxPixels, surface.clearance * 1.65 + offscreenAllowance);
}
