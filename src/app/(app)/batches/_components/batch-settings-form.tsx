import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { updateBatchAction } from "../actions";
import { ALLOCATION_LABEL, ALLOCATION_METHODS, RATE_CURRENCIES, WEIGHT_BASES, WEIGHT_BASIS_LABEL } from "../_lib/meta";
import type { BatchRow } from "../_lib/queries";
import { ActionForm } from "./action-form";

export function BatchSettingsForm({
  batch,
  carriers,
  locked,
}: {
  batch: BatchRow;
  carriers: { id: string; name: string }[];
  locked: boolean;
}) {
  return (
    <ActionForm action={updateBatchAction} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="batchId" value={batch.id} />
      <fieldset disabled={locked} className="contents">
        <Field label="Tên đợt">
          <Input name="name" defaultValue={batch.name ?? ""} maxLength={200} autoComplete="off" />
        </Field>
        <Field label="Đơn vị vận chuyển">
          <Select name="carrierId" defaultValue={batch.carrier_id ?? ""}>
            <option value="">Chưa chọn</option>
            {carriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Mã vận đơn" hint="Cần có mã vận đơn và đơn vị vận chuyển trước khi chuyển dòng sang Đã chuyển.">
          <Input name="trackingNo" defaultValue={batch.tracking_no ?? ""} maxLength={100} autoComplete="off" />
        </Field>
        <Field label="Ngày gửi">
          <Input name="shipDate" type="date" defaultValue={batch.ship_date ?? ""} />
        </Field>
        <Field label="Ngày dự kiến về (ETA)">
          <Input name="eta" type="date" defaultValue={batch.eta ?? ""} />
        </Field>
        <Field label="Ngày về">
          <Input name="arrivedDate" type="date" defaultValue={batch.arrived_date ?? ""} />
        </Field>
        <Field label="Cách tính cân">
          <Select name="weightBasis" defaultValue={batch.weight_basis}>
            {WEIGHT_BASES.map((w) => (
              <option key={w} value={w}>
                {WEIGHT_BASIS_LABEL[w]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Hệ số quy đổi thể tích" hint="Cân quy đổi = dài × rộng × cao ÷ hệ số">
          <Input
            name="volumetricDivisor"
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            defaultValue={batch.volumetric_divisor}
          />
        </Field>
        <Field label="Đơn giá cước / kg">
          <Input
            name="ratePerKg"
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            defaultValue={batch.rate_per_kg ?? undefined}
          />
        </Field>
        <Field label="Tiền tệ đơn giá cước">
          <Select name="rateCurrency" defaultValue={batch.rate_currency}>
            {RATE_CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c === "VND" ? "VND (₫)" : "JPY (¥)"}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Phí tối thiểu" hint="Theo tiền tệ của đơn giá cước">
          <MoneyInput name="minFee" defaultValue={batch.min_fee} suffix={batch.rate_currency === "JPY" ? "¥" : "₫"} />
        </Field>
        <Field label="Cách phân bổ chi phí">
          <Select name="allocationMethod" defaultValue={batch.allocation_method}>
            {ALLOCATION_METHODS.map((m) => (
              <option key={m} value={m}>
                {ALLOCATION_LABEL[m]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Cước thực tế (VND)" hint="Số bên vận chuyển báo; phân bổ xuống dòng luôn dùng số này.">
          <MoneyInput name="shippingActualVnd" defaultValue={batch.shipping_actual_vnd} />
        </Field>
        <Field label="Ghi chú" className="sm:col-span-2">
          <Textarea name="note" rows={2} defaultValue={batch.note ?? ""} />
        </Field>
      </fieldset>
      {locked ? null : (
        <div className="sm:col-span-2">
          <SubmitButton pendingLabel="Đang lưu…" className="w-full sm:w-auto">
            Lưu thông tin đợt
          </SubmitButton>
        </div>
      )}
    </ActionForm>
  );
}
