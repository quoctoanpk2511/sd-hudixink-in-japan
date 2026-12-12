"use client";

import { Loader2, QrCode } from "lucide-react";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { CopyButton } from "@/components/data/copy-button";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { useT } from "@/i18n/client";
import { formatVND } from "@/lib/format";
import { getPaymentQrAction, type PaymentQr } from "../actions";

type Props = {
  customerId: string;
  customerName: string;
  /** Công nợ hiện tại (> 0). Là số tiền mặc định trong mã QR. */
  balanceVnd: number;
  /** Đã có tài khoản nhận tiền chưa (đọc phía server). */
  bankConfigured: boolean;
  /** Người dùng có settings.write để chỉ đường tới Cài đặt. */
  canConfigure: boolean;
};

export function PaymentQrButton({ customerId, customerName, balanceVnd, bankConfigured, canConfigure }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState<number | null>(balanceVnd);
  const [qr, setQr] = useState<PaymentQr | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noBank, setNoBank] = useState(!bankConfigured);
  const [pending, setPending] = useState(false);
  const [session, setSession] = useState(0);
  const seq = useRef(0);

  const generate = useCallback(
    async (amountVnd: number | null) => {
      const mine = ++seq.current;
      setPending(true);
      setError(null);
      let res: Awaited<ReturnType<typeof getPaymentQrAction>>;
      try {
        res = await getPaymentQrAction({
          customerId,
          ...(amountVnd != null && amountVnd > 0 ? { amountVnd } : {}),
        });
      } catch {
        if (mine === seq.current) {
          setPending(false);
          setQr(null);
          setError(t("receivables.qr.failed"));
        }
        return;
      }
      // Chỉ nhận kết quả của lần gọi mới nhất (tránh QR của số tiền cũ).
      if (mine !== seq.current) return;
      setPending(false);
      if (res.ok) {
        setQr(res.data);
        setNoBank(false);
        return;
      }
      setQr(null);
      if (res.error === t("receivables.error.noBank")) setNoBank(true);
      else setError(res.fieldErrors?.amountVnd ?? res.error);
    },
    [customerId, t],
  );

  function openDialog() {
    setOpen(true);
    setSession((n) => n + 1);
    setAmount(balanceVnd);
    setQr(null);
    setError(null);
    if (bankConfigured) void generate(balanceVnd);
  }

  const amountInvalid = amount == null || amount <= 0;

  return (
    <>
      <Button type="button" onClick={openDialog}>
        <QrCode aria-hidden="true" />
        {t("receivables.qr.title")}
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("receivables.qr.title")}
        description={t("receivables.qr.description", { name: customerName })}
        footer={
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            {t("common.close")}
          </Button>
        }
      >
        {noBank ? (
          <Alert variant="warning" title={t("receivables.noBankTitle")}>
            {canConfigure ? (
              <>
                {t("receivables.qr.noBankBefore")}{" "}
                <Link href="/settings?tab=payment" className="font-medium underline underline-offset-2">
                  {t("nav.settings")}
                </Link>{" "}
                {t("receivables.qr.noBankAfter")}
              </>
            ) : (
              t("receivables.qr.noBankNoPermission")
            )}
          </Alert>
        ) : (
          <div className="space-y-4">
            <form
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                if (!amountInvalid) void generate(amount);
              }}
            >
              <Field label={t("receivables.qr.amount")} hint={t("receivables.qr.amountHint", { amount: formatVND(balanceVnd) })} className="sm:flex-1">
                <MoneyInput key={session} name="amount" defaultValue={balanceVnd} onValueChange={setAmount} />
              </Field>
              <Button type="submit" variant="secondary" disabled={pending || amountInvalid}>
                {t("receivables.qr.update")}
              </Button>
            </form>

            {error ? <Alert variant="error">{error}</Alert> : null}

            <div aria-live="polite" aria-busy={pending}>
              {pending && !qr ? (
                <div className="flex h-64 items-center justify-center text-ink-muted">
                  <Loader2 aria-hidden="true" className="size-6 animate-spin" />
                  <span className="sr-only">{t("receivables.qr.generating")}</span>
                </div>
              ) : null}
              {qr ? (
                <div className={pending ? "opacity-50" : undefined}>
                  <div
                    role="img"
                    aria-label={t("receivables.qr.ariaLabel", { amount: formatVND(qr.amountVnd) })}
                    className="mx-auto size-56 max-w-full rounded-md border border-line bg-white p-1 sm:size-64 [&_svg]:size-full"
                    // SVG do server tạo bằng thư viện qrcode từ dữ liệu của chính hệ thống, không chứa nội dung người dùng nhập tự do.
                    dangerouslySetInnerHTML={{ __html: qr.svg }}
                  />
                  <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                    <dt className="text-ink-muted">{t("receivables.qr.bank")}</dt>
                    <dd className="font-medium">{qr.bank.shortName}</dd>
                    <dt className="text-ink-muted">{t("receivables.qr.accountNo")}</dt>
                    <dd className="font-medium tabular-nums">{qr.bank.accountNo}</dd>
                    <dt className="text-ink-muted">{t("receivables.qr.accountName")}</dt>
                    <dd className="font-medium">{qr.bank.accountName}</dd>
                    <dt className="text-ink-muted">{t("receivables.qr.amountLabel")}</dt>
                    <dd className="font-semibold tabular-nums">{formatVND(qr.amountVnd)}</dd>
                    <dt className="text-ink-muted">{t("receivables.qr.content")}</dt>
                    <dd className="font-medium break-all" data-testid="qr-content">
                      {qr.content}
                    </dd>
                  </dl>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <CopyButton text={qr.content} label={t("receivables.qr.copyContent")} size="sm" />
                    <CopyButton text={qr.bank.accountNo} label={t("receivables.qr.copyAccount")} size="sm" />
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
