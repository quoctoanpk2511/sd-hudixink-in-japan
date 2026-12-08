"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { VariantHit } from "../_lib/types";
import { PickedVariant, VariantSearch, variantTitle } from "./variant-search";

type Row = { key: number };

function ItemRow({
  index,
  onRemove,
  canRemove,
  autoFocus,
}: {
  index: number;
  onRemove: () => void;
  canRemove: boolean;
  autoFocus: boolean;
}) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<VariantHit | null>(null);
  const focusRef = (el: HTMLInputElement | null) => {
    if (el && autoFocus) el.focus();
  };

  return (
    <li className="space-y-3 rounded-lg border border-line bg-card p-3 shadow-card sm:p-4">
      <div className="flex items-start gap-2">
        <span className="mt-2.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-medium text-ink-muted">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <VariantSearch
            name="item_text"
            inputRef={focusRef}
            value={text}
            onValueChange={setText}
            enabled={!picked}
            ariaLabel={`Lời khách đặt, dòng ${index + 1}`}
            onPick={(h) => {
              setPicked(h);
              if (!text.trim()) setText(variantTitle(h));
            }}
          />
          {picked ? (
            <PickedVariant
              title={`Đã khớp: ${variantTitle(picked)}`}
              sub={[picked.brandName, picked.variantSku ?? picked.sku].filter(Boolean).join(" · ")}
              onClear={() => setPicked(null)}
            />
          ) : text.trim() ? (
            <p className="text-xs text-yamabuki-ink">Chưa khớp SKU: dòng sẽ được gắn &quot;Cần xác nhận&quot;.</p>
          ) : null}
          <input type="hidden" name="item_variant" value={picked?.variantId ?? ""} />
          <input type="hidden" name="item_label" value={picked ? variantTitle(picked) : ""} />
          <div className="grid grid-cols-[5.5rem_1fr] gap-2">
            <Input
              name="item_qty"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              defaultValue={1}
              aria-label={`Số lượng, dòng ${index + 1}`}
              className="text-right tabular-nums"
            />
            <Input name="item_note" placeholder="Ghi chú (tuỳ chọn)" aria-label={`Ghi chú, dòng ${index + 1}`} />
          </div>
        </div>
        {canRemove ? (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Xoá dòng ${index + 1}`}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-shu-soft hover:text-shu-ink"
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Trình soạn các dòng hàng: mỗi dòng gửi item_text / item_variant / item_label / item_qty / item_note
 * (parse bằng parseItemRows ở server). Dòng trống bị bỏ qua.
 */
export function OrderItemsEditor({ initialRows = 1 }: { initialRows?: number }) {
  const next = useRef(initialRows);
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: initialRows }, (_, i) => ({ key: i })));
  const [focusKey, setFocusKey] = useState<number | null>(null);

  return (
    <div className="space-y-3">
      <ol className="space-y-3">
        {rows.map((r, i) => (
          <ItemRow
            key={r.key}
            index={i}
            autoFocus={focusKey === r.key}
            canRemove={rows.length > 1}
            onRemove={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
          />
        ))}
      </ol>
      <Button
        variant="outline"
        className="w-full sm:w-auto"
        onClick={() => {
          const key = next.current++;
          setRows((rs) => [...rs, { key }]);
          setFocusKey(key);
        }}
      >
        <Plus aria-hidden="true" />
        Thêm dòng
      </Button>
    </div>
  );
}
