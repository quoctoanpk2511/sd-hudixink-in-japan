import { Pencil } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";
import { chargeableWeightKg, shippingFee, type Parcel, type WeightBasis } from "@/lib/finance";
import { formatJPY, formatVND } from "@/lib/format";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { deleteParcelAction } from "../actions";
import { formatKg, isBatchLocked, parcelNeedsDimensions, parcelVolumeKg, WEIGHT_BASES, type WeightBasisCode } from "../_lib/meta";
import type { BatchRow } from "../_lib/queries";
import { DeleteButton } from "./delete-button";
import { DialogButton } from "./dialog-button";
import { ParcelForm } from "./parcel-form";

export async function ParcelsTab({ batch, canWrite }: { batch: BatchRow; canWrite: boolean }) {
  const [supabase, t] = await Promise.all([createClient(), getT()]);
  const { data, error } = await supabase
    .from("batch_parcels")
    .select("id, weight_kg, length_cm, width_cm, height_cm")
    .eq("batch_id", batch.id)
    .order("id");
  if (error) throw error;
  const parcels = data ?? [];

  const editable = canWrite && !isBatchLocked(batch.status);
  const needsDims = parcelNeedsDimensions(batch.weight_basis);
  const basis = ((WEIGHT_BASES as readonly string[]).includes(batch.weight_basis) ? batch.weight_basis : "actual") as WeightBasisCode;

  const asParcels: Parcel[] = parcels.map((p) => ({
    weightKg: p.weight_kg,
    lengthCm: p.length_cm ?? undefined,
    widthCm: p.width_cm ?? undefined,
    heightCm: p.height_cm ?? undefined,
  }));
  const totalActual = parcels.reduce((s, p) => s + p.weight_kg, 0);
  const totalVolume = parcels.reduce((s, p) => s + parcelVolumeKg(
    { lengthCm: p.length_cm, widthCm: p.width_cm, heightCm: p.height_cm }, batch.volumetric_divisor), 0);
  const missingDims = parcels.some((p) => p.length_cm == null || p.width_cm == null || p.height_cm == null);

  // Chỉ để xem trước; số chính thức do "Tính lại & phân bổ" ghi vào đợt.
  const canPreview = parcels.length > 0 && !(needsDims && missingDims);
  const previewWeight = canPreview ? chargeableWeightKg(asParcels, basis as WeightBasis, batch.volumetric_divisor) : null;
  const previewFee =
    previewWeight != null && batch.rate_per_kg != null
      ? shippingFee(previewWeight, batch.rate_per_kg, batch.min_fee)
      : null;

  return (
    <div className="space-y-6">
      {editable ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("batches.parcels.addTitle")}</CardTitle>
            <CardDescription>
              {t(needsDims ? "batches.parcels.basisNeedDims" : "batches.parcels.basis", {
                basis: t(`enums.weightBasis.${basis}`),
              })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ParcelForm batchId={batch.id} needsDimensions={needsDims} />
          </CardContent>
        </Card>
      ) : null}

      {parcels.length === 0 ? (
        <Alert variant="info">{t("batches.parcels.empty")}</Alert>
      ) : (
        <Table caption={t("batches.parcels.caption", { code: batch.code })}>
          <THead>
            <tr>
              <THeadCell>{t("batches.parcels.colParcel")}</THeadCell>
              <THeadCell align="right">{t("batches.parcels.colActual")}</THeadCell>
              <THeadCell align="right">{t("batches.parcels.colDims")}</THeadCell>
              <THeadCell align="right">{t("batches.parcels.colVolumetric")}</THeadCell>
              {editable ? <THeadCell align="right">{t("batches.parcels.colActions")}</THeadCell> : null}
            </tr>
          </THead>
          <TBody>
            {parcels.map((p, i) => (
              <TRow key={p.id}>
                <TCell>#{i + 1}</TCell>
                <TCell align="right">{formatKg(p.weight_kg)}</TCell>
                <TCell align="right">
                  {p.length_cm != null && p.width_cm != null && p.height_cm != null
                    ? `${p.length_cm} × ${p.width_cm} × ${p.height_cm}`
                    : "—"}
                </TCell>
                <TCell align="right">
                  {p.length_cm != null && p.width_cm != null && p.height_cm != null
                    ? formatKg(parcelVolumeKg({ lengthCm: p.length_cm, widthCm: p.width_cm, heightCm: p.height_cm }, batch.volumetric_divisor))
                    : "—"}
                </TCell>
                {editable ? (
                  <TCell align="right">
                    <span className="inline-flex items-center gap-1">
                      <DialogButton
                        label={t("common.edit")}
                        title={t("batches.parcels.editTitle", { n: i + 1 })}
                        size="sm"
                        variant="ghost"
                        icon={<Pencil aria-hidden="true" />}
                      >
                        <ParcelForm batchId={batch.id} parcel={p} needsDimensions={needsDims} />
                      </DialogButton>
                      <DeleteButton
                        action={deleteParcelAction}
                        batchId={batch.id}
                        idName="parcelId"
                        idValue={p.id}
                        label={t("batches.parcels.deleteLabel", { n: i + 1 })}
                      />
                    </span>
                  </TCell>
                ) : null}
              </TRow>
            ))}
          </TBody>
        </Table>
      )}

      {parcels.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("batches.parcels.previewTitle")}</CardTitle>
            <CardDescription>
              {t("batches.parcels.previewDesc")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-ink-muted">{t("batches.parcels.totalActual")}</dt>
                <dd className="font-medium tabular-nums">{formatKg(totalActual)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t("batches.parcels.totalVolumetric", { divisor: batch.volumetric_divisor })}</dt>
                <dd className="font-medium tabular-nums">{missingDims ? t("batches.parcels.missingDims") : formatKg(totalVolume)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t("batches.parcels.chargeable")}</dt>
                <dd className="font-medium tabular-nums">{previewWeight != null ? formatKg(previewWeight) : "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t("batches.parcels.estimatedFee")}</dt>
                <dd className="font-medium tabular-nums">
                  {previewFee == null ? "—" : batch.rate_currency === "JPY" ? formatJPY(previewFee) : formatVND(previewFee)}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
