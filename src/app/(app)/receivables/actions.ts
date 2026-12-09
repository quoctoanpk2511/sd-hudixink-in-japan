"use server";

import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { runAction, zodFail, type ActionResult } from "@/lib/action-result";
import { buildReminderText, paymentTransferContent } from "@/lib/receivables";
import { getBankSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { buildVietQrPayload, vietQrSvg } from "@/lib/vietqr";

/** Lỗi nghiệp vụ: code P0001 để toActionError giữ nguyên thông báo tiếng Việt. */
const userError = (message: string) => Object.assign(new Error(message), { code: "P0001" });

const NO_BANK = "Chưa cấu hình tài khoản nhận tiền. Super Admin vào Cài đặt để thêm.";

const qrInput = z.object({
  customerId: z.uuid({ error: "Khách hàng không hợp lệ" }),
  salesOrderId: z.uuid({ error: "Đơn hàng không hợp lệ" }).optional(),
  amountVnd: z
    .number({ error: "Số tiền không hợp lệ" })
    .int({ error: "Số tiền phải là số nguyên" })
    .positive({ error: "Số tiền phải lớn hơn 0" })
    .max(9_999_999_999_999, { error: "Số tiền quá lớn" })
    .optional(),
});

export type PaymentQr = {
  svg: string;
  payload: string;
  amountVnd: number;
  content: string;
  bank: { shortName: string; accountNo: string; accountName: string };
};

async function readBalance(customerId: string) {
  const supabase = await createClient();
  const [cust, bal] = await Promise.all([
    supabase.from("customers").select("code, name").eq("id", customerId).maybeSingle(),
    supabase.from("v_customer_balance").select("balance_vnd").eq("customer_id", customerId).maybeSingle(),
  ]);
  if (cust.error) throw cust.error;
  if (bal.error) throw bal.error;
  if (!cust.data) throw userError("Không tìm thấy khách hàng.");
  const c = cust.data as { code: string; name: string };
  const b = bal.data as { balance_vnd: number | string | null } | null;
  return { supabase, customer: c, balanceVnd: Number(b?.balance_vnd ?? 0) };
}

/** Tạo mã VietQR thu tiền. Số tiền mặc định = công nợ hiện tại (đọc từ DB). */
export async function getPaymentQrAction(input: {
  customerId: string;
  salesOrderId?: string;
  amountVnd?: number;
}): Promise<ActionResult<PaymentQr>> {
  const parsed = qrInput.safeParse(input);
  if (!parsed.success) return zodFail(parsed.error);
  const { customerId, salesOrderId, amountVnd } = parsed.data;

  return runAction(async () => {
    await requirePermission("payment.read");
    await requirePermission("finance.view_price");
    const settings = await getBankSettings();
    if (!settings.configured || !settings.bin || !settings.accountNo || !settings.accountName) {
      throw userError(NO_BANK);
    }
    const { supabase, customer, balanceVnd } = await readBalance(customerId);

    let ref = customer.code;
    if (salesOrderId) {
      const so = await supabase
        .from("sales_orders")
        .select("so_number, customer_id")
        .eq("id", salesOrderId)
        .maybeSingle();
      if (so.error) throw so.error;
      const row = so.data as { so_number: string; customer_id: string } | null;
      if (!row || row.customer_id !== customerId) throw userError("Không tìm thấy đơn hàng của khách này.");
      ref = row.so_number;
    }

    if (salesOrderId && amountVnd == null) throw userError("Mã QR theo đơn cần nhập số tiền.");
    const amount = amountVnd ?? balanceVnd;
    if (!(amount > 0)) throw userError("Khách không còn công nợ cần thu.");

    const content = paymentTransferContent(settings.prefix, ref);
    const payload = buildVietQrPayload({ bin: settings.bin, accountNo: settings.accountNo, amountVnd: amount, content });
    const svg = await vietQrSvg(payload);
    return {
      svg,
      payload,
      amountVnd: amount,
      content,
      bank: {
        shortName: settings.bank?.shortName ?? settings.bin,
        accountNo: settings.accountNo,
        accountName: settings.accountName,
      },
    };
  });
}

/** Tin nhắc nợ Zalo cho khách (công nợ lấy từ DB). */
export async function getReminderTextAction(customerId: string): Promise<ActionResult<string>> {
  const parsed = z.uuid({ error: "Khách hàng không hợp lệ" }).safeParse(customerId);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Khách hàng không hợp lệ" };

  return runAction(async () => {
    await requirePermission("payment.read");
    await requirePermission("finance.view_price");
    const [settings, { customer, balanceVnd }] = await Promise.all([getBankSettings(), readBalance(parsed.data)]);
    if (!(balanceVnd > 0)) throw userError("Khách không còn công nợ cần nhắc.");
    const bank =
      settings.configured && settings.accountNo && settings.accountName
        ? {
            shortName: settings.bank?.shortName ?? settings.bin ?? "",
            accountNo: settings.accountNo,
            accountName: settings.accountName,
          }
        : null;
    return buildReminderText({
      customerName: customer.name,
      balanceVnd,
      bank,
      transferContent: bank ? paymentTransferContent(settings.prefix, customer.code) : null,
    });
  });
}
