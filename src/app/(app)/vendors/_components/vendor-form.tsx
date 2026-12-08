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
import { VENDOR_TYPE_LABEL } from "../_lib/labels";

export type VendorFormValues = {
  id: string;
  name: string;
  type: string;
  url: string | null;
  address: string | null;
  taxFree: boolean;
  note: string | null;
  isActive: boolean;
};

export function VendorForm({
  action,
  vendor,
}: {
  action: (fd: FormData) => Promise<ActionResult<unknown>>;
  vendor?: VendorFormValues;
}) {
  const f = useEntityAction(action);
  return (
    <form action={f.formAction} className="space-y-5" noValidate>
      {vendor ? <input type="hidden" name="id" value={vendor.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tên người bán" required error={f.error("name")}>
          <Input name="name" maxLength={200} placeholder="Matsumoto Kiyoshi, Rakuten…" defaultValue={f.val("name", vendor?.name)} />
        </Field>
        <Field label="Loại" error={f.error("type")}>
          <Select name="type" defaultValue={f.val("type", vendor?.type ?? "store")}>
            {Object.entries(VENDOR_TYPE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Website / URL" error={f.error("url")}>
          <Input name="url" type="url" inputMode="url" maxLength={1000} defaultValue={f.val("url", vendor?.url)} />
        </Field>
        <Field label="Địa chỉ cửa hàng" error={f.error("address")}>
          <Input name="address" maxLength={500} defaultValue={f.val("address", vendor?.address)} />
        </Field>
      </div>
      <Field label="Ghi chú" error={f.error("note")}>
        <Textarea name="note" defaultValue={f.val("note", vendor?.note)} />
      </Field>
      <div className="flex flex-wrap gap-x-6">
        <input type="hidden" name="taxFree" value="false" />
        <Checkbox name="taxFree" label="Có miễn thuế (tax-free)" defaultChecked={f.checked("taxFree", vendor?.taxFree ?? false)} />
        <input type="hidden" name="isActive" value="false" />
        <Checkbox
          name="isActive"
          label="Đang sử dụng (bỏ chọn = ngừng dùng)"
          defaultChecked={f.checked("isActive", vendor?.isActive ?? true)}
        />
      </div>
      <div className="space-y-3">
        <FormMessage result={f.result} />
        <SubmitButton pendingLabel="Đang lưu…">{vendor ? "Lưu người bán" : "Tạo người bán"}</SubmitButton>
      </div>
    </form>
  );
}
