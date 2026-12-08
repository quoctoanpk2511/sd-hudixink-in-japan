"use client";

import { Star, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { ConfirmActionButton } from "../../products/_components/confirm-action-button";
import { useEntityAction } from "../../products/_components/use-entity-action";

type Action = (fd: FormData) => Promise<ActionResult<unknown>>;

export type AddressView = {
  id: string;
  label: string;
  recipient: string | null;
  phone: string | null;
  address: string;
  isDefault: boolean;
};

function AddressForm({
  customerId,
  address,
  action,
  submitLabel,
}: {
  customerId: string;
  address?: AddressView;
  action: Action;
  submitLabel: string;
}) {
  const f = useEntityAction(action, { resetOnSuccess: !address });
  return (
    <form action={f.formAction} className="space-y-4" noValidate>
      <input type="hidden" name="customerId" value={customerId} />
      {address ? <input type="hidden" name="id" value={address.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Nhãn địa chỉ" required error={f.error("label")}>
          <Input name="label" maxLength={100} placeholder="Nhà, Công ty…" defaultValue={f.val("label", address?.label)} />
        </Field>
        <Field label="Người nhận" error={f.error("recipient")}>
          <Input name="recipient" maxLength={200} defaultValue={f.val("recipient", address?.recipient)} />
        </Field>
        <Field label="Số điện thoại nhận" error={f.error("phone")}>
          <Input name="phone" type="tel" inputMode="tel" maxLength={30} defaultValue={f.val("phone", address?.phone)} />
        </Field>
      </div>
      <Field label="Địa chỉ" required error={f.error("addressLine")}>
        <Textarea name="addressLine" rows={2} maxLength={500} defaultValue={f.val("addressLine", address?.address)} />
      </Field>
      <input type="hidden" name="isDefault" value="false" />
      <Checkbox name="isDefault" label="Đặt làm địa chỉ mặc định" defaultChecked={f.checked("isDefault", address?.isDefault ?? false)} />
      <div className="flex flex-wrap items-center gap-3">
        <SubmitButton size="sm" pendingLabel="Đang lưu…">
          {submitLabel}
        </SubmitButton>
      </div>
      <FormMessage result={f.result} />
    </form>
  );
}

export function AddressSection({
  customerId,
  addresses,
  canWrite,
  saveAction,
  deleteAction,
}: {
  customerId: string;
  addresses: AddressView[];
  canWrite: boolean;
  saveAction: Action;
  deleteAction: Action;
}) {
  return (
    <div className="space-y-4">
      {addresses.length === 0 ? <p className="text-sm text-ink-muted">Chưa có địa chỉ giao hàng.</p> : null}
      <ul className="space-y-3">
        {addresses.map((a) => (
          <li key={a.id} className="rounded-lg border border-line p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-medium">{a.label}</h3>
                  {a.isDefault ? (
                    <Badge variant="shu">
                      <Star aria-hidden="true" className="size-3" />
                      Mặc định
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-1 text-sm break-words">{a.address}</p>
                {a.recipient || a.phone ? (
                  <p className="mt-0.5 text-sm text-ink-muted">{[a.recipient, a.phone].filter(Boolean).join(" · ")}</p>
                ) : null}
              </div>
              {canWrite ? (
                <ConfirmActionButton
                  action={deleteAction}
                  fields={{ addressId: a.id, customerId }}
                  confirm={`Xoá địa chỉ "${a.label}"?`}
                  label={`Xoá địa chỉ ${a.label}`}
                  size="icon"
                >
                  <Trash2 aria-hidden="true" />
                </ConfirmActionButton>
              ) : null}
            </div>
            {canWrite ? (
              <details className="mt-2 border-t border-line">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-primary">Sửa địa chỉ</summary>
                <div className="pb-1">
                  <AddressForm customerId={customerId} address={a} action={saveAction} submitLabel="Lưu địa chỉ" />
                </div>
              </details>
            ) : null}
          </li>
        ))}
      </ul>
      {canWrite ? (
        <details className="rounded-lg border border-dashed border-line-strong">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium text-primary">Thêm địa chỉ mới</summary>
          <div className="p-4 pt-0">
            <AddressForm customerId={customerId} action={saveAction} submitLabel="Thêm địa chỉ" />
          </div>
        </details>
      ) : null}
    </div>
  );
}
