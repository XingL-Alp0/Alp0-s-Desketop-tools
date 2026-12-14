export function BrandMark({
  size = 36,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label="Alp0 工具箱"
    >
      <rect width="64" height="64" rx="18" fill="#141713" />
      <rect
        x="0.75"
        y="0.75"
        width="62.5"
        height="62.5"
        rx="17.25"
        fill="none"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="1.5"
      />
      <rect x="13" y="13" width="16" height="16" rx="6" fill="#d5f26b" />
      <rect x="35" y="13" width="16" height="16" rx="6" fill="#f6f4ed" />
      <rect x="13" y="35" width="16" height="16" rx="6" fill="#f6f4ed" />
      <rect x="35" y="35" width="16" height="16" rx="6" fill="#d5f26b" />
      <circle cx="43" cy="43" r="3.4" fill="#141713" />
    </svg>
  );
}
