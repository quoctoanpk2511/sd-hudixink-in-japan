"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { updateItemAction } from "../actions";
import { REVIEW_REASON_UNMATCHED } from "../_lib/order-logic";
import type { VariantHit } from "../_lib/types";
import { ActionDialog } from "./action-dialog";
import { fieldError } from "./use-server-form";
import { PickedVariant, VariantSearch, variantTitle } from "./variant-search";

export type EditableItem = {
  id: string;
  lineNo: number;
  status: string;
  requestedText: string;
  variantId: string | null;
  variantTitle: string | null;
  qty: number;
  note: string | null;
  needsReview: boolean;
  reviewReason: string | null;
};

function ItemFields({ item, result }: { item: EditableItem; result: Parameters<typeof fieldError>[0] }) {
  const t = useT();
  const [query, setQuery] = useState(item.variantId ? "" : item.requestedText);
  const [picked, setPicked] = useState<VariantHit | null>(null);
  const [review, setReview] = useState(item.needsReview);
  const [clearedVariant, setClearedVariant] = useState(false);
  const hasCurrent = item.variantId !== null && !clearedVariant && !picked;
  const effectiveVariant = picked?.variantId ?? (hasCurrent ? item.variantId : null);
  const isWishlist = item.status === "WISHLIST";
  // DB chỉ cho đổi SL khi dòng chưa mua (Wishlist / Đã chốt / Hết hàng).
  const qtyLocked = !["WISHLIST", "CONFIRMED", "OUT_OF_STOCK"].includes(item.status);

  return (
    <>
      <input type="hidden" name="itemId" value={item.id} />
      <input type="hidden" name="variantId" value={picked?.variantId ?? ""} />
      <p className="rounded-md bg-surface px-3 py-2 text-sm">
        <span className="text-ink-muted">{t("orders.dialog.customerText")}</span>
        <span className="font-medium">{item.requestedText}</span>
      </p>

      <div className="space-y-2">
        <span className="text-sm font-medium text-ink">{t("orders.dialog.sku")}</span>
        {picked ? (
          <PickedVariant
            title={variantTitle(picked)}
            sub={[picked.brandName, picked.variantSku ?? picked.sku].filter(Boolean).join(" · ")}
            onClear={() => setPicked(null)}
          />
        ) : hasCurrent ? (
          <PickedVariant
            title={item.variantTitle ?? t("orders.dialog.matchedProduct")}
            onClear={isWishlist ? () => setClearedVariant(true) : undefined}
          />
        ) : null}
        {!picked && !hasCurrent ? (
          <VariantSearch
            value={query}
            onValueChange={setQuery}
            ariaLabel={t("orders.dialog.matchAria")}
            placeholder={t("orders.dialog.matchPlaceholder")}
            onPick={(h) => {
              setPicked(h);
              if (item.reviewReason === REVIEW_REASON_UNMATCHED) setReview(false);
            }}
          />
        ) : null}
        {fieldError(result, "variantId") ? (
          <p role="alert" className="text-xs font-medium text-shu-ink">
            {fieldError(result, "variantId")}
          </p>
        ) : null}
        {hasCurrent ? <p className="text-xs text-ink-muted">{t("orders.dialog.changeHint")}</p> : null}
      </div>

      {isWishlist && effectiveVariant ? (
        <Checkbox name="confirm" defaultChecked label={t("orders.dialog.confirmAfterSave")} />
      ) : null}

      <Field
        label={t("orders.dialog.qty")}
        required
        hint={qtyLocked ? t("orders.dialog.qtyLocked") : undefined}
        error={fieldError(result, "qty")}
      >
        <Input
          name="qty"
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          defaultValue={item.qty}
          readOnly={qtyLocked}
          className="text-right tabular-nums"
        />
      </Field>
      <Field label={t("common.note")} error={fieldError(result, "note")}>
        <Textarea name="note" rows={2} defaultValue={item.note ?? ""} />
      </Field>
      <Checkbox
        name="needsReview"
        checked={review}
        onChange={(e) => setReview(e.target.checked)}
        label={t("orders.dialog.needsReview")}
      />
      {review ? (
        <Field label={t("orders.dialog.reviewReason")} error={fieldError(result, "reviewReason")}>
          <Input name="reviewReason" defaultValue={item.reviewReason ?? ""} maxLength={300} />
        </Field>
      ) : null}
    </>
  );
}

export function EditItemDialog({ item }: { item: EditableItem }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("orders.dialog.editItemAria", { n: item.lineNo })}
        className="inline-flex size-11 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface hover:text-ink lg:size-9"
      >
        <Pencil aria-hidden="true" className="size-4" />
      </button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("orders.dialog.editItemTitle", { n: item.lineNo })}
        action={updateItemAction}
        submitLabel={t("orders.dialog.saveItem")}
        pendingLabel={t("common.saving")}
      >
        {(result) => <ItemFields item={item} result={result} />}
      </ActionDialog>
    </>
  );
}
