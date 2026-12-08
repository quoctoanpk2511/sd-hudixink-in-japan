import { useId } from "react";
import { cn } from "@/lib/utils";

type SeigaihaProps = {
  /** Màu nét vẽ. */
  color?: string;
  /** Màu nền để "che" các vòng cung bên dưới (cần trùng nền chứa nó). */
  base?: string;
  opacity?: number;
  className?: string;
};

/**
 * Hoa văn seigaiha (sóng biển): các vòng cung đồng tâm xếp so le.
 * Tile 40×20; dùng làm nền phụ với độ mờ thấp.
 */
export function Seigaiha({
  color = "currentColor",
  base = "transparent",
  opacity = 0.08,
  className,
}: SeigaihaProps) {
  const id = useId();
  const rows = [-1, 0, 1, 2, 3];
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className={cn("pointer-events-none absolute inset-0 h-full w-full", className)}
      style={{ opacity }}
    >
      <defs>
        <pattern id={id} width="40" height="20" patternUnits="userSpaceOnUse">
          {rows.map((k) => {
            const y = k * 10;
            const xs = k % 2 === 0 ? [0, 40] : [20];
            return xs.map((x) =>
              [20, 15, 10, 5].map((r) => (
                <circle
                  key={`${k}-${x}-${r}`}
                  cx={x}
                  cy={y}
                  r={r}
                  fill={base}
                  stroke={color}
                  strokeWidth="0.8"
                />
              )),
            );
          })}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
