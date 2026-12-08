"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { RESTRICTION_LABEL } from "../_lib/labels";
import { useEntityAction } from "./use-entity-action";

export type ProductFormValues = {
  id: string;
  nameVi: string;
  nameOrigin: string | null;
  brandId: string | null;
  categoryId: string | null;
  uom: string;
  markupPct: number | null;
  shippingRestrictions: string[];
  sourceUrl: string | null;
  note: string | null;
  isActive: boolean;
};

export function ProductForm({
  action,
  product,
  brands,
  categories,
}: {
  action: (fd: FormData) => Promise<ActionResult<unknown>>;
  product?: ProductFormValues;
  brands: { id: string; name: string }[];
  categories: { id: string; name: string }[];
}) {
  const f = useEntityAction(action);
  return (
    <form action={f.formAction} className="space-y-5" noValidate>
      {product ? <input type="hidden" name="id" value={product.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tên tiếng Việt" required error={f.error("nameVi")} className="sm:col-span-2">
          <Input name="nameVi" maxLength={500} defaultValue={f.val("nameVi", product?.nameVi)} />
        </Field>
        <Field label="Tên gốc (tiếng Nhật)" error={f.error("nameOrigin")} className="sm:col-span-2">
          <Input name="nameOrigin" lang="ja" maxLength={500} defaultValue={f.val("nameOrigin", product?.nameOrigin)} />
        </Field>
        <Field label="Thương hiệu" error={f.error("brandId")}>
          <Select name="brandId" defaultValue={f.val("brandId", product?.brandId)}>
            <option value="">— Chưa chọn —</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Hoặc tạo thương hiệu mới"
          hint="Nhập tên để tạo mới (nếu đã có sẽ dùng lại); ưu tiên hơn ô chọn bên cạnh."
          error={f.error("brandName")}
        >
          <Input name="brandName" maxLength={200} defaultValue={f.val("brandName", "")} />
        </Field>
        <Field label="Danh mục" error={f.error("categoryId")}>
          <Select name="categoryId" defaultValue={f.val("categoryId", product?.categoryId)}>
            <option value="">— Chưa chọn —</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Đơn vị tính" error={f.error("uom")}>
          <Input name="uom" maxLength={30} placeholder="cái" defaultValue={f.val("uom", product?.uom)} />
        </Field>
        <Field
          label="% lãi riêng"
          hint="Để trống = dùng % lãi mặc định (ưu tiên: khách, sản phẩm, mặc định)."
          error={f.error("markupPct")}
        >
          <Input name="markupPct" inputMode="decimal" defaultValue={f.val("markupPct", product?.markupPct)} />
        </Field>
        <Field label="Link nguồn" error={f.error("sourceUrl")}>
          <Input name="sourceUrl" type="url" inputMode="url" maxLength={1000} defaultValue={f.val("sourceUrl", product?.sourceUrl)} />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-ink">Hạn chế vận chuyển</legend>
        <div className="flex flex-wrap gap-x-5">
          {Object.entries(RESTRICTION_LABEL).map(([value, label]) => (
            <Checkbox
              key={value}
              name="shippingRestrictions"
              value={value}
              label={label}
              defaultChecked={f.list("shippingRestrictions", product?.shippingRestrictions ?? []).includes(value)}
            />
          ))}
        </div>
      </fieldset>

      <Field label="Ghi chú" error={f.error("note")}>
        <Textarea name="note" defaultValue={f.val("note", product?.note)} />
      </Field>

      <input type="hidden" name="isActive" value="false" />
      <Checkbox
        name="isActive"
        label="Đang bán (bỏ chọn = ngừng bán)"
        defaultChecked={f.checked("isActive", product?.isActive ?? true)}
      />

      <div className="space-y-3">
        <FormMessage result={f.result} />
        <SubmitButton pendingLabel="Đang lưu…">{product ? "Lưu sản phẩm" : "Tạo sản phẩm"}</SubmitButton>
      </div>
    </form>
  );
}
