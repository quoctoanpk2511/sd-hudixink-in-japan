"use client";

import { ClipboardPaste, Loader2, Plus, Trash2, X } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { parsePastedItemsAction } from "../actions";
import { pasteSummary } from "../_lib/paste-list";
import type { VariantHit } from "../_lib/types";
import { PickedVariant, VariantSearch, variantTitle } from "./variant-search";

/** Giá trị ban đầu của một dòng (dòng tách từ danh sách dán vào). */
type RowInit = { text: string; qty: number; picked: VariantHit | null; hits: VariantHit[] };
type Row = { key: number; init?: RowInit };

function ItemRow({
  index,
  init,
  onRemove,
  onContentChange,
  canRemove,
  autoFocus,
}: {
  index: number;
  init?: RowInit;
  onRemove: () => void;
  onContentChange: (hasContent: boolean) => void;
  canRemove: boolean;
  autoFocus: boolean;
}) {
  const t = useT();
  const [text, setText] = useState(init?.text ?? "");
  const [picked, setPicked] = useState<VariantHit | null>(init?.picked ?? null);
  // Bấm X bỏ khớp thì ô nhập hiện lại và nhận con trỏ.
  const [reopened, setReopened] = useState(false);
  const focusRef = (el: HTMLInputElement | null) => {
    if (el && (autoFocus || reopened)) el.focus();
  };
  const ambiguous = !picked && (init?.hits.length ?? 0) > 1 && text === init?.text;

  return (
    <li className="space-y-3 rounded-lg border border-line bg-card p-3 shadow-card sm:p-4">
      <div className="flex items-start gap-2">
        <span className="mt-2.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-medium text-ink-muted">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          {/* Đã chọn SKU thì ẩn ô nhập cho khỏi nhầm; lời khách vẫn gửi kèm qua ô ẩn. */}
          {picked ? (
            <>
              <input type="hidden" name="item_text" value={text} />
              <PickedVariant
                title={t("orders.editor.matched", { name: variantTitle(picked) })}
                sub={[picked.brandName, picked.variantSku ?? picked.sku].filter(Boolean).join(" · ")}
                onClear={() => {
                  const typed = text === variantTitle(picked) ? "" : text;
                  setText(typed);
                  setPicked(null);
                  setReopened(true);
                  onContentChange(Boolean(typed.trim()));
                }}
              />
              {text.trim() && text !== variantTitle(picked) ? (
                <p className="text-xs break-words text-ink-muted">
                  {t("orders.dialog.customerText")}
                  {text}
                </p>
              ) : null}
            </>
          ) : (
            <VariantSearch
              name="item_text"
              inputRef={focusRef}
              value={text}
              onValueChange={(v) => {
                setText(v);
                onContentChange(Boolean(v.trim()));
              }}
              initialHits={init && !init.picked && text === init.text ? init.hits : undefined}
              ariaLabel={t("orders.editor.requestAria", { n: index + 1 })}
              onPick={(h) => {
                setPicked(h);
                if (!text.trim()) setText(variantTitle(h));
                onContentChange(true);
              }}
            />
          )}
          {!picked && text.trim() ? (
            <p className="text-xs text-yamabuki-ink">
              {ambiguous ? `${t("orders.editor.ambiguous")} ` : ""}
              {t("orders.editor.unmatchedNotice")}
            </p>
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
              defaultValue={init?.qty ?? 1}
              aria-label={t("orders.editor.qtyAria", { n: index + 1 })}
              className="text-right tabular-nums"
            />
            <Input name="item_note" placeholder={t("orders.editor.notePlaceholder")} aria-label={t("orders.editor.noteAria", { n: index + 1 })} />
          </div>
        </div>
        {canRemove ? (
          <button
            type="button"
            onClick={onRemove}
            aria-label={t("orders.editor.removeRow", { n: index + 1 })}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-shu-soft hover:text-shu-ink"
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>
    </li>
  );
}

type Notice = { variant: "success" | "warning" | "error"; text: string };

/** Khung dán danh sách từ tin nhắn: tách dòng + gợi ý SKU ở server, rồi trả về các dòng. */
function PastePanel({ onRows, onClose }: { onRows: (rows: RowInit[]) => void; onClose: () => void }) {
  const t = useT();
  const [value, setValue] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pending, startTransition] = useTransition();

  const run = () =>
    startTransition(async () => {
      const r = await parsePastedItemsAction(value);
      if (!r.ok) {
        setNotice({ variant: "error", text: r.error });
        return;
      }
      const { lines, truncated, matchFailed } = r.data;
      if (lines.length === 0) {
        setNotice({ variant: "warning", text: t("orders.editor.pasteNone") });
        return;
      }
      const rows: RowInit[] = lines.map((l) => ({
        text: l.text,
        qty: l.qty,
        picked: l.autoVariantId ? (l.hits.find((h) => h.variantId === l.autoVariantId) ?? null) : null,
        hits: l.hits,
      }));
      onRows(rows);
      setValue("");
      const matched = rows.filter((x) => x.picked).length;
      let text = pasteSummary(t, rows.length, matched, truncated);
      if (matchFailed) text += ` ${t("orders.editor.pasteMatchFailed")}`;
      setNotice({ variant: matched === rows.length && !matchFailed ? "success" : "warning", text });
    });

  return (
    <div className="space-y-3 rounded-lg border border-primary/25 bg-primary-soft/40 p-3 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-ink">{t("orders.editor.pasteTitle")}</p>
          <p className="text-xs text-ink-muted">
            {t("orders.editor.pasteHint")}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("orders.editor.pasteClose")}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-surface lg:size-9"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        rows={6}
        aria-label={t("orders.editor.pasteAria")}
        placeholder={t("orders.editor.pastePlaceholder")}
      />
      {notice ? <Alert variant={notice.variant}>{notice.text}</Alert> : null}
      <Button variant="secondary" onClick={run} disabled={pending || !value.trim()} className="w-full sm:w-auto">
        {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <ClipboardPaste aria-hidden="true" />}
        {pending ? t("orders.editor.splitting") : t("orders.editor.split")}
      </Button>
    </div>
  );
}

/**
 * Trình soạn các dòng hàng: mỗi dòng gửi item_text / item_variant / item_label / item_qty / item_note
 * (parse bằng parseItemRows ở server). Dòng trống bị bỏ qua.
 * Có khung "Dán danh sách": dòng tách ra được thêm sau các dòng đã nhập, dòng trống bị thay thế.
 */
export function OrderItemsEditor({ initialRows = 1 }: { initialRows?: number }) {
  const t = useT();
  const next = useRef(initialRows);
  const filled = useRef(new Set<number>());
  const [rows, setRows] = useState<Row[]>(() => Array.from({ length: initialRows }, (_, i) => ({ key: i })));
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const [pasting, setPasting] = useState(false);

  const addPasted = (inits: RowInit[]) => {
    const added: Row[] = inits.map((init) => {
      const key = next.current++;
      filled.current.add(key);
      return { key, init };
    });
    setRows((rs) => [...rs.filter((r) => filled.current.has(r.key)), ...added]);
    setFocusKey(null);
  };

  return (
    <div className="space-y-3">
      {pasting ? (
        <PastePanel onRows={addPasted} onClose={() => setPasting(false)} />
      ) : (
        <Button variant="outline" className="w-full sm:w-auto" onClick={() => setPasting(true)}>
          <ClipboardPaste aria-hidden="true" />
          {t("orders.editor.pasteOpen")}
        </Button>
      )}
      <ol className="space-y-3">
        {rows.map((r, i) => (
          <ItemRow
            key={r.key}
            index={i}
            init={r.init}
            autoFocus={focusKey === r.key}
            canRemove={rows.length > 1}
            onContentChange={(has) => {
              if (has) filled.current.add(r.key);
              else filled.current.delete(r.key);
            }}
            onRemove={() => {
              filled.current.delete(r.key);
              setRows((rs) => rs.filter((x) => x.key !== r.key));
            }}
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
        {t("orders.editor.addRow")}
      </Button>
    </div>
  );
}
