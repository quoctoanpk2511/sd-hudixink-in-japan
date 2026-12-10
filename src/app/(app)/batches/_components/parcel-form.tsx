"use client";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { useT } from "@/i18n/client";
import { saveParcelAction } from "../actions";
import { ActionForm } from "./action-form";

export type ParcelValue = {
  id: string;
  weight_kg: number;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
};

/** Form thêm (không có `parcel`) hoặc sửa thùng. */
export function ParcelForm({
  batchId,
  parcel,
  needsDimensions,
}: {
  batchId: string;
  parcel?: ParcelValue;
  needsDimensions: boolean;
}) {
  const t = useT();
  const dimHint = needsDimensions ? undefined : t("batches.parcels.dimHint");
  return (
    <ActionForm action={saveParcelAction} resetOnSuccess={!parcel} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-start">
      <input type="hidden" name="batchId" value={batchId} />
      {parcel ? <input type="hidden" name="parcelId" value={parcel.id} /> : null}
      <Field label={t("batches.parcels.weight")} required>
        <Input name="weightKg" type="number" inputMode="decimal" step="0.001" min="0.001" defaultValue={parcel?.weight_kg} />
      </Field>
      <Field label={t("batches.parcels.length")} required={needsDimensions} hint={dimHint}>
        <Input name="lengthCm" type="number" inputMode="decimal" step="0.1" min="0.1" defaultValue={parcel?.length_cm ?? undefined} />
      </Field>
      <Field label={t("batches.parcels.width")} required={needsDimensions}>
        <Input name="widthCm" type="number" inputMode="decimal" step="0.1" min="0.1" defaultValue={parcel?.width_cm ?? undefined} />
      </Field>
      <Field label={t("batches.parcels.height")} required={needsDimensions}>
        <Input name="heightCm" type="number" inputMode="decimal" step="0.1" min="0.1" defaultValue={parcel?.height_cm ?? undefined} />
      </Field>
      <div className="flex items-end lg:pt-[1.625rem]">
        <SubmitButton pendingLabel={t("common.saving")} className="w-full">
          {parcel ? t("batches.parcels.save") : t("batches.parcels.addTitle")}
        </SubmitButton>
      </div>
    </ActionForm>
  );
}
