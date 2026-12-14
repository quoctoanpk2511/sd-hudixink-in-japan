"use client";

import { Loader2, PackageSearch, X } from "lucide-react";
import { useEffect, useRef, useState, type Ref } from "react";
import { useT } from "@/i18n/client";
import { Input } from "@/components/ui/input";
import { formatCost } from "@/lib/cost-currency";
import { searchVariantsAction } from "../actions";
import type { VariantHit } from "../_lib/types";

export function variantTitle(h: Pick<VariantHit, "productName" | "variantLabel">): string {
  return h.variantLabel && h.variantLabel !== "Mặc định" ? `${h.productName} · ${h.variantLabel}` : h.productName;
}

/**
 * Ô nhập + gợi ý SKU (RPC search_variants qua Server Action, debounce 300ms).
 * `enabled=false` (đã chọn SKU) thì không gợi ý.
 * `initialHits`: gợi ý có sẵn cho giá trị ban đầu (từ lượt tách danh sách dán), không gọi lại server
 * cho tới khi người dùng sửa chữ.
 */
export function VariantSearch({
  value,
  onValueChange,
  onPick,
  enabled = true,
  name,
  placeholder,
  ariaLabel,
  inputRef,
  initialHits,
}: {
  value: string;
  onValueChange: (v: string) => void;
  onPick: (hit: VariantHit) => void;
  enabled?: boolean;
  name?: string;
  placeholder?: string;
  ariaLabel?: string;
  inputRef?: Ref<HTMLInputElement>;
  initialHits?: VariantHit[];
}) {
  const t = useT();
  const [hits, setHits] = useState<VariantHit[]>(initialHits ?? []);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);
  const seededQuery = useRef<string | null>(initialHits ? value.trim() : null);
  const q = value.trim();
  const active = enabled && q.length >= 2;

  useEffect(() => {
    if (!active) return;
    if (seededQuery.current !== null) {
      if (seededQuery.current === q) return;
      seededQuery.current = null;
    }
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      const r = await searchVariantsAction(q);
      if (mine !== seq.current) return;
      setHits(r.ok ? r.data : []);
      setLoading(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [q, active]);

  const visible = active ? hits : [];

  return (
    <div className="space-y-2">
      <div className="relative">
        <Input
          ref={inputRef}
          name={name}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          placeholder={placeholder ?? t("orders.variant.placeholder")}
          aria-label={ariaLabel ?? t("orders.variant.ariaLabel")}
          autoComplete="off"
          enterKeyHint="search"
        />
        {active && loading ? (
          <Loader2 aria-hidden="true" className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-ink-muted" />
        ) : null}
      </div>
      {visible.length > 0 ? (
        <ul
          aria-label={t("orders.variant.suggestions")}
          className="max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line-strong bg-card shadow-card"
        >
          {visible.map((h) => (
            <li key={h.variantId}>
              <button
                type="button"
                onClick={() => {
                  onPick(h);
                  setHits([]);
                }}
                className="flex min-h-11 w-full items-start gap-3 px-3 py-2 text-left hover:bg-surface focus-visible:bg-surface"
              >
                <PackageSearch aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink">{variantTitle(h)}</span>
                  <span className="block text-xs text-ink-muted">
                    {[h.brandName, h.variantSku ?? h.sku].filter(Boolean).join(" · ")}
                    {h.refCostJpy != null ? ` · ${t("orders.variant.refPrice", { price: formatCost(h.refCostJpy, h.refCostCurrency) })}` : ""}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Chip "Đã khớp: tên SP" kèm nút bỏ khớp. */
export function PickedVariant({ title, sub, onClear }: { title: string; sub?: string; onClear?: () => void }) {
  const t = useT();
  return (
    <div className="flex items-center gap-2 rounded-md border border-matcha/30 bg-matcha-soft px-3 py-1.5 text-sm text-matcha-ink">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        {sub ? <span className="block truncate text-xs">{sub}</span> : null}
      </span>
      {onClear ? (
        <button
          type="button"
          onClick={onClear}
          aria-label={t("orders.variant.unmatch")}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-matcha/10"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
