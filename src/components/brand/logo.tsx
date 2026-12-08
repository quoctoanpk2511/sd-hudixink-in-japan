import { cn } from "@/lib/utils";

const SIZES = {
  sm: { box: "size-8 text-[17px]", word: "text-lg", sub: "text-[10px]" },
  md: { box: "size-10 text-[22px]", word: "text-xl", sub: "text-[11px]" },
  lg: { box: "size-20 text-[44px]", word: "text-4xl", sub: "text-xs" },
} as const;

/** Con dấu hanko: ô vuông son đỏ, viền hơi lệch tay, chữ 美 trắng. */
export function HankoSeal({ size = "md", className }: { size?: keyof typeof SIZES; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 -rotate-2 items-center justify-center bg-shu font-jp font-semibold leading-none text-shu-fg",
        "rounded-[0.5em_0.4em_0.55em_0.35em] shadow-[0_1px_2px_rgb(143_42_29/0.35)]",
        SIZES[size].box,
        className,
      )}
    >
      <span className="absolute inset-[11%] rounded-[0.3em_0.35em_0.28em_0.4em] border border-white/45" />
      <span className="relative">美</span>
    </span>
  );
}

type LogoProps = {
  size?: keyof typeof SIZES;
  /** Chữ sáng (trên nền chàm đậm). */
  inverted?: boolean;
  className?: string;
};

export function Logo({ size = "md", inverted = false, className }: LogoProps) {
  const s = SIZES[size];
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <HankoSeal size={size} />
      <span className="flex flex-col leading-tight">
        <span className={cn("font-serif font-semibold tracking-tight", s.word, inverted ? "text-sidebar-ink" : "text-ink")}>
          Hudixink
        </span>
        <span className={cn("tracking-wide", s.sub, inverted ? "text-sidebar-muted" : "text-ink-muted")}>
          Japan → Việt Nam
        </span>
      </span>
    </span>
  );
}
