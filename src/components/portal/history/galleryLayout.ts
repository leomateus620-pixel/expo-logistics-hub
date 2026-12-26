/** The header stays compact; artwork size follows its real measured container. */
export function getGalleryLayout(
  containerWidth: number,
  actualHostHeight?: number,
  compact = containerWidth < 600,
) {
  const mobile = compact;
  const headerHeight = mobile ? 88 : 112;
  const hostHeight =
    typeof actualHostHeight === "number" && Number.isFinite(actualHostHeight)
      ? Math.max(0, actualHostHeight)
      : headerHeight;
  const compactArtHeight = containerWidth < 285 ? 33 : 42;
  const artHeight = Math.min(
    mobile ? compactArtHeight : 72,
    Math.max(0, hostHeight - 16),
  );
  const slotWidth = (artHeight * 4) / 3;
  const gap = mobile ? 10 : 20;
  return {
    mobile,
    headerHeight,
    artHeight,
    slotWidth,
    gap,
    stepPx: slotWidth + gap,
    speedPxPerSecond: mobile ? 12 : 16,
  };
}
