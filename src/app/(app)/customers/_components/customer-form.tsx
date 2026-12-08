"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { useEntityAction } from "../../products/_components/use-entity-action";
import { GROUP_LABEL } from "../_lib/labels";

export type CustomerFormValues = {
  id: string;
  name: string;
  phone: string | null;
  zalo: string | null;
  facebook: string | null;
  groupCode: string;
  markupPct: number | null;
  note: string | null;
  isActive: boolean;
};

export function CustomerForm({
  action,
  customer,
}: {
  action: (fd: FormData) => Promise<ActionResult<unknown>>;
  customer?: CustomerFormValues;
}) {
  const f = useEntityAction(action);
  return (
    <form action={f.formAction} className="space-y-5" noValidate>
      {customer ? <input type="hidden" name="id" value={customer.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tên khách hàng" required error={f.error("name")} className="sm:col-span-2">
          <Input name="name" maxLength={200} defaultValue={f.val("name", customer?.name)} />
        </Field>
        <Field label="Số điện thoại" error={f.error("phone")}>
          <Input name="phone" type="tel" inputMode="tel" maxLength={30} defaultValue={f.val("phone", customer?.phone)} />
        </Field>
        <Field label="Zalo" error={f.error("zalo")}>
          <Input name="zalo" maxLength={100} defaultValue={f.val("zalo", customer?.zalo)} />
        </Field>
        <Field label="Facebook" error={f.error("facebook")}>
          <Input name="facebook" maxLength={200} defaultValue={f.val("facebook", customer?.facebook)} />
        </Field>
        <Field label="Nhóm khách" error={f.error("groupCode")}>
          <Select name="groupCode" defaultValue={f.val("groupCode", customer?.groupCode ?? "retail")}>
            {Object.entries(GROUP_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="% lãi riêng"
          hint="Để trống = dùng % lãi sản phẩm hoặc mặc định."
          error={f.error("markupPct")}
        >
          <Input name="markupPct" inputMode="decimal" defaultValue={f.val("markupPct", customer?.markupPct)} />
        </Field>
      </div>
      <Field label="Ghi chú" error={f.error("note")}>
        <Textarea name="note" defaultValue={f.val("note", customer?.note)} />
      </Field>
      <input type="hidden" name="isActive" value="false" />
      <Checkbox
        name="isActive"
        label="Đang hoạt động (bỏ chọn = ngừng giao dịch)"
        defaultChecked={f.checked("isActive", customer?.isActive ?? true)}
      />
      <div className="space-y-3">
        <FormMessage result={f.result} />
        <SubmitButton pendingLabel="Đang lưu…">{customer ? "Lưu khách hàng" : "Tạo khách hàng"}</SubmitButton>
      </div>
    </form>
  );
}
