import { Pencil } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";
import { chargeableWeightKg, shippingFee, type Parcel, type WeightBasis } from "@/lib/finance";
import { formatJPY, formatVND } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { deleteParcelAction } from "../actions";
import { formatKg, isBatchLocked, parcelNeedsDimensions, parcelVolumeKg, WEIGHT_BASIS_LABEL, type WeightBasisCode } from "../_lib/meta";
import type { BatchRow } from "../_lib/queries";
import { DeleteButton } from "./delete-button";
import { DialogButton } from "./dialog-button";
import { ParcelForm } from "./parcel-form";

export async function ParcelsTab({ batch, canWrite }: { batch: BatchRow; canWrite: boolean }) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("batch_parcels")
    .select("id, weight_kg, length_cm, width_cm, height_cm")
    .eq("batch_id", batch.id)
    .order("id");
  if (error) throw error;
  const parcels = data ?? [];

  const editable = canWrite && !isBatchLocked(batch.status);
  const needsDims = parcelNeedsDimensions(batch.weight_basis);
  const basis = (batch.weight_basis in WEIGHT_BASIS_LABEL ? batch.weight_basis : "actual") as WeightBasisCode;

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
            <CardTitle>Thêm thùng</CardTitle>
            <CardDescription>
              Cách tính cân: {WEIGHT_BASIS_LABEL[basis]}
              {needsDims ? " — cần đủ dài, rộng, cao." : "."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ParcelForm batchId={batch.id} needsDimensions={needsDims} />
          </CardContent>
        </Card>
      ) : null}

      {parcels.length === 0 ? (
        <Alert variant="info">Đợt chưa có thùng nào. Nhập cân từng thùng để tính cước.</Alert>
      ) : (
        <Table caption={`Thùng của đợt ${batch.code}`}>
          <THead>
            <tr>
              <THeadCell>Thùng</THeadCell>
              <THeadCell align="right">Cân thực tế</THeadCell>
              <THeadCell align="right">Dài × Rộng × Cao (cm)</THeadCell>
              <THeadCell align="right">Cân quy đổi</THeadCell>
              {editable ? <THeadCell align="right">Thao tác</THeadCell> : null}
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
                        label="Sửa"
                        title={`Sửa thùng #${i + 1}`}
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
                        label={`Xoá thùng #${i + 1}`}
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
            <CardTitle>Xem trước cân tính cước</CardTitle>
            <CardDescription>
              Chỉ là ước tính từ dữ liệu thùng hiện có; số chính thức được ghi khi bấm “Tính lại &amp; phân bổ”.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-ink-muted">Tổng cân thực tế</dt>
                <dd className="font-medium tabular-nums">{formatKg(totalActual)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Tổng cân quy đổi (÷ {batch.volumetric_divisor})</dt>
                <dd className="font-medium tabular-nums">{missingDims ? "Thiếu kích thước" : formatKg(totalVolume)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Cân tính cước</dt>
                <dd className="font-medium tabular-nums">{previewWeight != null ? formatKg(previewWeight) : "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Cước ước tính</dt>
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
