"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useT } from "@/i18n/client";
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
  const t = useT();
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
          <Field label={t("settings.bank.bin")} error={err("bankBin")}>
            <Select name="bankBin" defaultValue={values.bin}>
              <option value="">{t("settings.value.notSelected")}</option>
              {knownBin ? null : <option value={values.bin}>{t("settings.bank.binOption", { bin: values.bin })}</option>}
              {VN_BANKS.map((b) => (
                <option key={b.bin} value={b.bin}>
                  {b.shortName} — {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("settings.bank.accountNo")} error={err("bankAccountNo")}>
            <Input name="bankAccountNo" inputMode="numeric" autoComplete="off" defaultValue={values.accountNo} />
          </Field>
          <Field
            label={t("settings.bank.accountName")}
            hint={t("settings.bank.accountNameHint")}
            error={err("bankAccountName")}
          >
            <Input name="bankAccountName" autoComplete="off" defaultValue={values.accountName} />
          </Field>
          <Field
            label={t("settings.bank.prefix")}
            hint={t("settings.bank.prefixHint")}
            error={err("paymentContentPrefix")}
          >
            <Input name="paymentContentPrefix" autoComplete="off" defaultValue={values.prefix} />
          </Field>
        </div>
        <p className="text-xs text-ink-muted">
          {t("settings.bank.note")}
        </p>
        <SubmitButton pendingLabel={t("common.saving")}>{t("settings.bank.submit")}</SubmitButton>
        <FormMessage result={state} />
      </form>

      <form action={clearAction} className="space-y-3 border-t border-line pt-4" hidden={!hasValue && !clearState}>
        <input type="hidden" name="bankBin" value="" />
        <input type="hidden" name="bankAccountNo" value="" />
        <input type="hidden" name="bankAccountName" value="" />
        <input type="hidden" name="paymentContentPrefix" value={values.prefix} />
        {hasValue ? (
          <SubmitButton variant="outline" pendingLabel={t("settings.bank.clearing")}>
            {t("settings.bank.clear")}
          </SubmitButton>
        ) : null}
        <FormMessage result={clearState} />
      </form>
    </div>
  );
}
