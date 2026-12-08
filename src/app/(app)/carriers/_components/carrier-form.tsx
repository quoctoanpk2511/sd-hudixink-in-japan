"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { useEntityAction } from "../../products/_components/use-entity-action";
import { CURRENCY_LABEL, WEIGHT_BASIS_LABEL } from "../_lib/labels";

export type CarrierFormValues = {
  id: string;
  name: string;
  contact: string | null;
  ratePerKg: number | null;
  rateCurrency: string;
  weightBasis: string;
  volumetricDivisor: number;
  minFee: number | null;
  leadTimeDays: number | null;
  trackingUrlTpl: string | null;
  note: string | null;
  isActive: boolean;
};

export function CarrierForm({
  action,
  carrier,
}: {
  action: (fd: FormData) => Promise<ActionResult<unknown>>;
  carrier?: CarrierFormValues;
}) {
  const f = useEntityAction(action);
  const [currency, setCurrency] = useState(carrier?.rateCurrency ?? "VND");
  const [basis, setBasis] = useState(carrier?.weightBasis ?? "actual");
  const suffix = currency === "JPY" ? "¥" : "₫";
  const usesVolume = basis !== "actual";

  return (
    <form action={f.formAction} className="space-y-5" noValidate>
      {carrier ? <input type="hidden" name="id" value={carrier.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tên đơn vị vận chuyển" required error={f.error("name")}>
          <Input name="name" maxLength={200} defaultValue={f.val("name", carrier?.name)} />
        </Field>
        <Field label="Liên hệ" error={f.error("contact")}>
          <Input name="contact" maxLength={500} placeholder="Tên, số điện thoại, Zalo…" defaultValue={f.val("contact", carrier?.contact)} />
        </Field>
        <Field label="Tiền tệ đơn giá" error={f.error("rateCurrency")}>
          <Select name="rateCurrency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {Object.entries(CURRENCY_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={`Đơn giá mỗi kg (${suffix})`} error={f.error("ratePerKg")}>
          <Input name="ratePerKg" inputMode="decimal" defaultValue={f.val("ratePerKg", carrier?.ratePerKg)} />
        </Field>
        <Field label="Cách tính cân" error={f.error("weightBasis")}>
          <Select name="weightBasis" value={basis} onChange={(e) => setBasis(e.target.value)}>
            {Object.entries(WEIGHT_BASIS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Hệ số quy đổi"
          hint={
            usesVolume
              ? "Cân quy đổi (kg) = dài × rộng × cao (cm) ÷ hệ số. Thường là 6000."
              : "Chỉ dùng khi tính theo cân quy đổi hoặc số lớn hơn."
          }
          error={f.error("volumetricDivisor")}
        >
          <Input
            name="volumetricDivisor"
            inputMode="numeric"
            defaultValue={f.val("volumetricDivisor", carrier?.volumetricDivisor ?? 6000)}
          />
        </Field>
        <Field label={`Phí tối thiểu mỗi đợt (${suffix})`} hint="Để trống nếu không có." error={f.error("minFee")}>
          <MoneyInput name="minFee" suffix={suffix} defaultValue={carrier?.minFee ?? null} />
        </Field>
        <Field label="Thời gian dự kiến (ngày)" error={f.error("leadTimeDays")}>
          <Input name="leadTimeDays" inputMode="numeric" defaultValue={f.val("leadTimeDays", carrier?.leadTimeDays)} />
        </Field>
        <Field
          label="Link tra vận đơn"
          hint="Dùng {tracking_no} thay cho mã vận đơn, ví dụ https://track.example.com/?no={tracking_no}"
          error={f.error("trackingUrlTpl")}
          className="sm:col-span-2"
        >
          <Input name="trackingUrlTpl" inputMode="url" maxLength={1000} defaultValue={f.val("trackingUrlTpl", carrier?.trackingUrlTpl)} />
        </Field>
      </div>
      <Field label="Ghi chú" error={f.error("note")}>
        <Textarea name="note" defaultValue={f.val("note", carrier?.note)} />
      </Field>
      <input type="hidden" name="isActive" value="false" />
      <Checkbox
        name="isActive"
        label="Đang sử dụng (bỏ chọn = ngừng dùng)"
        defaultChecked={f.checked("isActive", carrier?.isActive ?? true)}
      />
      <div className="space-y-3">
        <FormMessage result={f.result} />
        <SubmitButton pendingLabel="Đang lưu…">{carrier ? "Lưu đơn vị vận chuyển" : "Tạo đơn vị vận chuyển"}</SubmitButton>
      </div>
    </form>
  );
}
