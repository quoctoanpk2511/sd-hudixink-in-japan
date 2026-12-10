"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/i18n/client";
import type { ActionResult } from "@/lib/action-result";
import { RESTRICTIONS } from "../_lib/labels";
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
  const t = useT();
  const f = useEntityAction(action);
  return (
    <form action={f.formAction} className="space-y-5" noValidate>
      {product ? <input type="hidden" name="id" value={product.id} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("masterData.product.form.nameVi")} required error={f.error("nameVi")} className="sm:col-span-2">
          <Input name="nameVi" maxLength={500} defaultValue={f.val("nameVi", product?.nameVi)} />
        </Field>
        <Field label={t("masterData.product.form.nameOriginJa")} error={f.error("nameOrigin")} className="sm:col-span-2">
          <Input name="nameOrigin" lang="ja" maxLength={500} defaultValue={f.val("nameOrigin", product?.nameOrigin)} />
        </Field>
        <Field label={t("masterData.product.form.brand")} error={f.error("brandId")}>
          <Select name="brandId" defaultValue={f.val("brandId", product?.brandId)}>
            <option value="">{t("masterData.shared.notSelected")}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label={t("masterData.product.form.newBrand")}
          hint={t("masterData.product.form.newBrandHint")}
          error={f.error("brandName")}
        >
          <Input name="brandName" maxLength={200} defaultValue={f.val("brandName", "")} />
        </Field>
        <Field label={t("masterData.product.form.category")} error={f.error("categoryId")}>
          <Select name="categoryId" defaultValue={f.val("categoryId", product?.categoryId)}>
            <option value="">{t("masterData.shared.notSelected")}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={t("masterData.product.form.uom")} error={f.error("uom")}>
          <Input name="uom" maxLength={30} placeholder={t("masterData.product.form.uomPlaceholder")} defaultValue={f.val("uom", product?.uom)} />
        </Field>
        <Field
          label={t("masterData.shared.ownMarkup")}
          hint={t("masterData.product.form.markupHint")}
          error={f.error("markupPct")}
        >
          <Input name="markupPct" inputMode="decimal" defaultValue={f.val("markupPct", product?.markupPct)} />
        </Field>
        <Field label={t("masterData.product.form.sourceUrl")} error={f.error("sourceUrl")}>
          <Input name="sourceUrl" type="url" inputMode="url" maxLength={1000} defaultValue={f.val("sourceUrl", product?.sourceUrl)} />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-medium text-ink">{t("masterData.product.form.restrictions")}</legend>
        <div className="flex flex-wrap gap-x-5">
          {RESTRICTIONS.map((value) => (
            <Checkbox
              key={value}
              name="shippingRestrictions"
              value={value}
              label={t(`masterData.product.restriction.${value}`)}
              defaultChecked={f.list("shippingRestrictions", product?.shippingRestrictions ?? []).includes(value)}
            />
          ))}
        </div>
      </fieldset>

      <Field label={t("common.note")} error={f.error("note")}>
        <Textarea name="note" defaultValue={f.val("note", product?.note)} />
      </Field>

      <input type="hidden" name="isActive" value="false" />
      <Checkbox
        name="isActive"
        label={t("masterData.product.form.activeLabel")}
        defaultChecked={f.checked("isActive", product?.isActive ?? true)}
      />

      <div className="space-y-3">
        <FormMessage result={f.result} />
        <SubmitButton pendingLabel={t("common.saving")}>
          {product ? t("masterData.product.form.save") : t("masterData.product.form.create")}
        </SubmitButton>
      </div>
    </form>
  );
}
