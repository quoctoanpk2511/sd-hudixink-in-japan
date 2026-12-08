"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionResult } from "@/lib/action-result";
import { VN_BANKS } from "@/lib/banks";
import { updateBankSettingsAction } from "../actions";

export type BankValues = {
  bin: string;
  accountNo: string;
  accountName: string;
  prefix: string;
};

export function BankForm({ values }: { values: BankValues }) {
  const [state, action] = useActionState<ActionResult | null, FormData>(updateBankSettingsAction, null);
  const [clearState, clearAction] = useActionState<ActionResult | null, FormData>(updateBankSettingsAction, null);
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);
  const hasValue = Boolean(values.bin || values.accountNo || values.accountName);
  const knownBin = !values.bin || VN_BANKS.some((b) => b.bin === values.bin);

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-5" noValidate>
        {/* key: nạp lại ô nhập khi giá trị đã lưu đổi (sau lưu / xoá), nhưng giữ nguyên thông báo của form. */}
        <div key={JSON.stringify(values)} className="grid gap-5 sm:grid-cols-2">
          <Field label="Ngân hàng" error={err("bankBin")}>
            <Select name="bankBin" defaultValue={values.bin}>
              <option value="">Chưa chọn</option>
              {knownBin ? null : <option value={values.bin}>Mã BIN {values.bin}</option>}
              {VN_BANKS.map((b) => (
                <option key={b.bin} value={b.bin}>
                  {b.shortName} — {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Số tài khoản" error={err("bankAccountNo")}>
            <Input name="bankAccountNo" inputMode="numeric" autoComplete="off" defaultValue={values.accountNo} />
          </Field>
          <Field
            label="Tên chủ tài khoản"
            hint="Tự chuyển thành chữ IN HOA không dấu khi lưu."
            error={err("bankAccountName")}
          >
            <Input name="bankAccountName" autoComplete="off" defaultValue={values.accountName} />
          </Field>
          <Field
            label="Tiền tố nội dung chuyển khoản"
            hint="Ví dụ HDX sẽ cho nội dung “HDX SO0012”. Chữ IN HOA hoặc số, tối đa 10 ký tự."
            error={err("paymentContentPrefix")}
          >
            <Input name="paymentContentPrefix" autoComplete="off" defaultValue={values.prefix} />
          </Field>
        </div>
        <p className="text-xs text-ink-muted">
          Mã BIN lấy theo danh sách NAPAS phổ biến; hãy đối chiếu lại với ngân hàng trước khi thu tiền thật. Chưa có thông tin
          cũng không sao: để trống và quay lại điền sau, mã QR sẽ tạm ẩn.
        </p>
        <SubmitButton pendingLabel="Đang lưu…">Lưu tài khoản nhận tiền</SubmitButton>
        <FormMessage result={state} />
      </form>

      <form action={clearAction} className="space-y-3 border-t border-line pt-4" hidden={!hasValue && !clearState}>
        <input type="hidden" name="bankBin" value="" />
        <input type="hidden" name="bankAccountNo" value="" />
        <input type="hidden" name="bankAccountName" value="" />
        <input type="hidden" name="paymentContentPrefix" value={values.prefix} />
        {hasValue ? (
          <SubmitButton variant="outline" pendingLabel="Đang xoá…">
            Xoá thông tin
          </SubmitButton>
        ) : null}
        <FormMessage result={clearState} />
      </form>
    </div>
  );
}
