import "server-only";
import { findBank, type Bank } from "@/lib/banks";
import { parseCostCurrency, type CostCurrency } from "@/lib/cost-currency";
import { createClient } from "@/lib/supabase/server";

export type BankSettings = {
  bin: string | null;
  accountNo: string | null;
  accountName: string | null;
  prefix: string;
  bank: Bank | null;
  configured: boolean;
};

/** Tiền tệ nhập giá mua hiện hành (request-time: gọi trong <Suspense> hoặc Server Action). Mặc định VND. */
export async function getCostCurrency(): Promise<CostCurrency> {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("value").eq("key", "purchase_currency").maybeSingle();
  return parseCostCurrency(data?.value);
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

/** Đọc cấu hình tài khoản nhận tiền (request-time: gọi trong <Suspense> hoặc Server Action). "" / null = chưa cấu hình. */
export async function getBankSettings(): Promise<BankSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("key, value")
    .in("key", ["bank_bin", "bank_account_no", "bank_account_name", "payment_content_prefix"]);
  if (error) throw error;
  const m = new Map<string, unknown>((data ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value]));
  const bin = str(m.get("bank_bin"));
  const accountNo = str(m.get("bank_account_no"));
  const accountName = str(m.get("bank_account_name"));
  const prefix = str(m.get("payment_content_prefix")) ?? "HDX";
  return {
    bin,
    accountNo,
    accountName,
    prefix,
    bank: findBank(bin),
    configured: !!(bin && accountNo && accountName),
  };
}
