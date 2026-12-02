export function usesPortraitPublicFraming(width: number, height: number) {
  return width > 0 && width <= 430 && height > width;
}
