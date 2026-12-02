/** The mark: an arc over a bar, a loaded barbell seen side-on. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-lg bg-brand text-onBrand shadow-sm"
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
        <path d="M4 17a8 8 0 0 1 16 0" />
        <path d="M3 20h18" />
      </svg>
    </span>
  );
}
