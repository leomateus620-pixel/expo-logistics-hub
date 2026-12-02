const portraitMedia = '(max-width: 900px) and (orientation: portrait)';
const portrait = '/portal/soybean-atmosphere-2028-portrait';
const landscape = '/portal/soybean-atmosphere-2028-landscape';

export function FenasojaSoyField({ className, priority = false }: { className: string; priority?: boolean }) {
  return (
    <div className={className} aria-hidden="true">
      <picture>
        <source media={portraitMedia} type="image/avif" srcSet={`${portrait}.avif`} />
        <source media={portraitMedia} type="image/webp" srcSet={`${portrait}.webp`} />
        <source media={portraitMedia} srcSet={`${portrait}.jpg`} />
        <source type="image/avif" srcSet={`${landscape}.avif`} />
        <source type="image/webp" srcSet={`${landscape}.webp`} />
        <img src={`${landscape}.jpg`} alt="" decoding="async" fetchPriority={priority ? 'high' : undefined} />
      </picture>
    </div>
  );
}
