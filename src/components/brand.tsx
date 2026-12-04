// Abide mark — same paths as the marketing site's logo, recoloured via currentColor.
export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={className}>
      <g stroke="currentColor" strokeWidth="5.2" strokeLinecap="round">
        <path d="M16.26 13H47.74" />
        <path d="M10 22H54" />
        <path d="M14.02 31H49.98" />
        <path d="M9.26 40H54.74" />
        <path d="M14.32 49H49.68" />
      </g>
    </svg>
  );
}

export function Brand({
  size = "md",
  inverted = false,
}: {
  size?: "sm" | "md" | "lg";
  inverted?: boolean;
}) {
  const sizes = {
    sm: { text: "text-lg", mark: "size-6", gap: "gap-2" },
    md: { text: "text-[26px]", mark: "size-8", gap: "gap-3" },
    lg: { text: "text-[32px]", mark: "size-10", gap: "gap-3" },
  }[size];
  return (
    <span
      className={`inline-flex items-center ${sizes.gap} ${inverted ? "text-paper" : "text-ink"}`}
    >
      <BrandMark className={sizes.mark} />
      <span className={`${sizes.text} leading-[1.3] tracking-[-0.03em]`}>Abide</span>
    </span>
  );
}
