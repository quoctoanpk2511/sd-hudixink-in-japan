"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionResult } from "@/lib/action-result";
import { updateDefaultsAction } from "../actions";

export type DefaultsValues = {
  defaultMarkupPct: number;
  priceRoundingVnd: number;
  defaultPackingPerUnitVnd: number;
  defaultDepositPct: number;
  defaultCarrierId: string | null;
  defaultWeightBasis: string;
  defaultVolumetricDivisor: number;
  defaultAllocationMethod: string;
  quoteReminderDays: number;
};

export function DefaultsForm({
  values,
  carriers,
}: {
  values: DefaultsValues;
  carriers: { id: string; name: string }[];
}) {
  const [state, action] = useActionState<ActionResult | null, FormData>(updateDefaultsAction, null);
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <form action={action} className="space-y-6" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="% lãi mặc định" hint="Dùng khi gợi ý giá; khách hoặc sản phẩm có % riêng sẽ ưu tiên." error={err("defaultMarkupPct")}>
          <Input name="defaultMarkupPct" inputMode="decimal" defaultValue={String(values.defaultMarkupPct)} />
        </Field>
        <Field label="Bước làm tròn giá" hint="Giá gợi ý làm tròn lên theo bước này." error={err("priceRoundingVnd")}>
          <MoneyInput name="priceRoundingVnd" defaultValue={values.priceRoundingVnd} />
        </Field>
        <Field label="Đóng gói ước tính mỗi sản phẩm" error={err("defaultPackingPerUnitVnd")}>
          <MoneyInput name="defaultPackingPerUnitVnd" defaultValue={values.defaultPackingPerUnitVnd} />
        </Field>
        <Field label="% cọc mặc định" hint="Điền sẵn khi tạo đơn mới (0 – 100)." error={err("defaultDepositPct")}>
          <Input name="defaultDepositPct" inputMode="decimal" defaultValue={String(values.defaultDepositPct)} />
        </Field>
        <Field label="Đơn vị vận chuyển mặc định" hint="Dùng để ước tính cước khi mua hàng." error={err("defaultCarrierId")}>
          <Select name="defaultCarrierId" defaultValue={values.defaultCarrierId ?? ""}>
            <option value="">Chưa chọn</option>
            {carriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Cách tính cân" error={err("defaultWeightBasis")}>
          <Select name="defaultWeightBasis" defaultValue={values.defaultWeightBasis}>
            <option value="actual">Cân thực tế</option>
            <option value="volumetric">Cân quy đổi thể tích</option>
            <option value="max">Lớn hơn của hai loại</option>
          </Select>
        </Field>
        <Field label="Hệ số quy đổi thể tích" hint="Thường là 6000 (cm³ / kg)." error={err("defaultVolumetricDivisor")}>
          <Input name="defaultVolumetricDivisor" inputMode="numeric" defaultValue={String(values.defaultVolumetricDivisor)} />
        </Field>
        <Field label="Cách phân bổ chi phí đợt" error={err("defaultAllocationMethod")}>
          <Select name="defaultAllocationMethod" defaultValue={values.defaultAllocationMethod}>
            <option value="by_weight">Theo cân nặng</option>
            <option value="by_qty">Theo số lượng</option>
            <option value="manual">Nhập tay</option>
          </Select>
        </Field>
        <Field label="Nhắc báo giá chưa phản hồi sau (ngày)" hint="Chỉ nhắc, không tự chuyển sang từ chối." error={err("quoteReminderDays")}>
          <Input name="quoteReminderDays" inputMode="numeric" defaultValue={String(values.quoteReminderDays)} />
        </Field>
      </div>
      <FormMessage result={state} />
      <SubmitButton pendingLabel="Đang lưu…">Lưu cài đặt</SubmitButton>
    </form>
  );
}
