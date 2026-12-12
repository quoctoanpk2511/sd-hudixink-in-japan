"use client";

import { Ban, CheckCircle2, RotateCcw, Send, XCircle, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { formatVND } from "@/lib/format";
import { Alert } from "@/components/ui/alert";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { ActionDialog } from "../../orders/_components/action-dialog";
import { fieldError } from "../../orders/_components/use-server-form";
import { convertQuotationAction, setQuotationStatusAction } from "../quotation-actions";

type Step = "send" | "reject" | "cancel" | "reopen";
const STEPS: Record<Step, { status: string; icon: LucideIcon; variant: ButtonProps["variant"]; danger?: boolean; noNote?: boolean }> = {
  send: { status: "SENT", icon: Send, variant: "secondary", noNote: true },
  reject: { status: "REJECTED", icon: XCircle, variant: "outline", danger: true },
  cancel: { status: "CANCELLED", icon: Ban, variant: "outline", danger: true },
  reopen: { status: "DRAFT", icon: RotateCcw, variant: "secondary", noNote: true },
};

/** Nút đổi trạng thái báo giá (mở hộp xác nhận). */
export function QuotationStepButton({ quotationId, step }: { quotationId: string; step: Step }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const s = STEPS[step];
  const Icon = s.icon;
  return (
    <>
      <Button variant={s.variant} className={s.danger ? "text-shu-ink" : undefined} onClick={() => setOpen(true)}>
        <Icon aria-hidden="true" />
        {t(`quotes.qt.step.${step}`)}
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t(`quotes.qt.step.${step}`)}
        description={t(`quotes.qt.stepHint.${step}`)}
        action={setQuotationStatusAction}
        submitLabel={t("common.confirm")}
        pendingLabel={t("common.saving")}
        danger={s.danger}
      >
        {(result) => (
          <>
            <input type="hidden" name="quotationId" value={quotationId} />
            <input type="hidden" name="status" value={s.status} />
            {s.noNote ? null : (
              <Field label={t("orders.bulk.reason")} error={fieldError(result, "note")}>
                <Textarea name="note" rows={2} />
              </Field>
            )}
          </>
        )}
      </ActionDialog>
    </>
  );
}

export type ConvertItem = { id: string; name: string; qty: string; amount: number | null; ready: boolean };

/** Khách đồng ý: chọn các mục khách lấy rồi tạo đơn bán. */
export function ConvertQuotationButton({ quotationId, items, expired }: { quotationId: string; items: ConvertItem[]; expired: boolean }) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <CheckCircle2 aria-hidden="true" />
        {t("quotes.qt.convert")}
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("quotes.qt.convertTitle")}
        description={t("quotes.qt.convertHint")}
        action={convertQuotationAction}
        onSuccess={(d) => router.push(`/orders/${d.orderId}`)}
        submitLabel={t("quotes.qt.convertSubmit")}
        pendingLabel={t("orders.create.submitting")}
      >
        {(result) => (
          <>
            <input type="hidden" name="quotationId" value={quotationId} />
            {expired ? <Alert variant="warning">{t("quotes.qt.expiredWarning")}</Alert> : null}
            <ul className="divide-y divide-line rounded-md border border-line">
              {items.map((i) => (
                <li key={i.id} className="px-3 py-1">
                  <Checkbox
                    name="itemIds"
                    value={i.id}
                    defaultChecked={i.ready}
                    className="w-full"
                    label={
                      <>
                        <span className="font-medium">{i.name}</span>
                        <span className="block text-xs text-ink-muted">
                          {t("quotes.qt.qty", { n: i.qty })}
                          {i.amount != null ? ` · ${formatVND(i.amount)}` : ""}
                          {i.ready ? "" : ` · ${t("quotes.qt.notReady")}`}
                        </span>
                      </>
                    }
                  />
                </li>
              ))}
            </ul>
            <Field label={t("quotes.waiting.noteLabel")} error={fieldError(result, "note")}>
              <Textarea name="note" rows={2} placeholder={t("quotes.waiting.notePlaceholder")} />
            </Field>
          </>
        )}
      </ActionDialog>
    </>
  );
}
