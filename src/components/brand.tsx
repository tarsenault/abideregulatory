export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex flex-col justify-between ${className}`}
      aria-hidden="true"
    >
      <i className="block h-[2px] w-full rounded-sm bg-current" />
      <i className="block h-[2px] w-[72%] rounded-sm bg-current" />
      <i className="block h-[2px] w-[50%] rounded-sm bg-current" />
    </span>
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
    sm: { text: "text-base", mark: "h-3.5 w-5 gap-[2px]" },
    md: { text: "text-lg", mark: "h-4 w-6 gap-[3px]" },
    lg: { text: "text-3xl font-serif", mark: "h-5 w-7 gap-[3px]" },
  }[size];
  return (
    <span
      className={`inline-flex items-center gap-3 ${inverted ? "text-paper" : "text-ink"} ${sizes.text}`}
    >
      <BrandMark className={sizes.mark} />
      <span className="font-medium tracking-tight">Abide</span>
    </span>
  );
}
