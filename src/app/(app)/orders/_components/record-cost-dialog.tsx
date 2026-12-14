"use client";

import { ReceiptText } from "lucide-react";
import { useState } from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { useT } from "@/i18n/client";
import { COST_CURRENCY_FIELD, costSymbol, type CostCurrency } from "@/lib/cost-currency";
import { recordItemCostAction } from "../actions";
import { ActionDialog } from "./action-dialog";
import { fieldError } from "./use-server-form";

/**
 * Ghi nhanh giá mua cho một mục Đã xác nhận đặt: giá (theo tiền tệ hiện hành), nơi mua và ngày mua tuỳ chọn.
 * Người dùng không cần mở phiếu mua.
 */
export function RecordCostDialog({
  itemId,
  title,
  currency,
  vendors,
}: {
  itemId: string;
  title: string;
  currency: CostCurrency;
  vendors: { id: string; name: string }[];
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:min-h-0"
      >
        <ReceiptText aria-hidden="true" className="size-3.5" />
        {t("orders.recordCost.button")}
      </button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("orders.recordCost.title")}
        description={title}
        action={recordItemCostAction}
        submitLabel={t("orders.recordCost.submit")}
        pendingLabel={t("common.saving")}
      >
        {(result) => (
          <>
            <input type="hidden" name="itemId" value={itemId} />
            <input type="hidden" name={COST_CURRENCY_FIELD} value={currency} />
            <Field
              label={t("orders.recordCost.unitCost", { symbol: costSymbol(currency) })}
              hint={t("orders.recordCost.unitCostHint")}
              required
              error={fieldError(result, "unitCost")}
            >
              <MoneyInput name="unitCost" suffix={costSymbol(currency)} />
            </Field>
            <Field label={t("orders.recordCost.vendor")} hint={t("orders.recordCost.vendorHint")} error={fieldError(result, "vendorId")}>
              <Select name="vendorId" defaultValue="">
                <option value="">{t("orders.recordCost.vendorNone")}</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("orders.recordCost.date")} hint={t("orders.recordCost.dateHint")} error={fieldError(result, "purchaseDate")}>
              <Input type="date" name="purchaseDate" />
            </Field>
          </>
        )}
      </ActionDialog>
    </>
  );
}
