import Link from "next/link";
import { ArrowRight, FileSpreadsheet } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { getSessionUser } from "@/components/layout/session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth";
import { getBankSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { jsonNumber, jsonString } from "../settings-meta";
import { BankForm } from "./bank-form";
import { DefaultsForm, type DefaultsValues } from "./defaults-form";
import { FxForm } from "./fx-form";
import { HistoryTable, type HistoryRow } from "./history-table";

type RawHistory = {
  id: number;
  key: string;
  old_value: unknown;
  new_value: unknown;
  changed_at: string;
  profiles: { full_name: string } | null;
};

export async function SettingsContent() {
  const user = await getSessionUser();
  const canFx = can(user, { anyOf: ["settings.fx", "settings.write"] });
  if (!canFx) return <AccessDenied />;
  const canWrite = can(user, "settings.write");
  const canImport = can(user, { anyOf: ["product.write", "order.create"] });

  const supabase = await createClient();
  const [bank, settingsRes, carriersRes, historyRes] = await Promise.all([
    canWrite ? getBankSettings() : Promise.resolve(null),
    supabase.from("app_settings").select("key, value"),
    supabase.from("carriers").select("id, name").eq("is_active", true).order("name"),
    supabase
      .from("app_settings_history")
      .select("id, key, old_value, new_value, changed_at, profiles(full_name)")
      .order("changed_at", { ascending: false })
      .limit(80),
  ]);

  const settings = new Map((settingsRes.data ?? []).map((s) => [s.key, s.value as unknown]));
  const carriers = (carriersRes.data ?? []) as { id: string; name: string }[];
  const carrierNames = new Map(carriers.map((c) => [c.id, c.name]));
  const history: HistoryRow[] = ((historyRes.data ?? []) as unknown as RawHistory[]).map((h) => ({
    id: h.id,
    key: h.key,
    old_value: h.old_value,
    new_value: h.new_value,
    changed_at: h.changed_at,
    who: h.profiles?.full_name || null,
  }));

  const fx = jsonNumber(settings.get("fx_rate_jpy_vnd")) ?? 170;
  const defaults: DefaultsValues = {
    defaultMarkupPct: jsonNumber(settings.get("default_markup_pct")) ?? 20,
    priceRoundingVnd: jsonNumber(settings.get("price_rounding_vnd")) ?? 5000,
    defaultPackingPerUnitVnd: jsonNumber(settings.get("default_packing_per_unit_vnd")) ?? 10000,
    defaultDepositPct: jsonNumber(settings.get("default_deposit_pct")) ?? 0,
    defaultCarrierId: jsonString(settings.get("default_carrier_id")),
    defaultWeightBasis: jsonString(settings.get("default_weight_basis")) ?? "actual",
    defaultVolumetricDivisor: jsonNumber(settings.get("default_volumetric_divisor")) ?? 6000,
    defaultAllocationMethod: jsonString(settings.get("default_allocation_method")) ?? "by_weight",
    quoteReminderDays: jsonNumber(settings.get("quote_reminder_days")) ?? 3,
  };

  const fxHistory = history.filter((h) => h.key === "fx_rate_jpy_vnd").slice(0, 15);
  const otherHistory = history.filter((h) => h.key !== "fx_rate_jpy_vnd" && h.key !== "currency_display").slice(0, 30);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Tỷ giá hiện hành · 為替</CardTitle>
          <CardDescription>Một giá trị duy nhất cho toàn hệ thống, được chốt vào từng phiếu mua.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="font-serif text-3xl font-semibold text-ink tabular-nums">
            1 ¥ = {String(fx).replace(".", ",")} ₫
          </p>
          <FxForm key={fx} current={fx} />
        </CardContent>
        <div className="border-t border-line">
          <h3 className="px-5 pt-4 pb-2 text-sm font-semibold text-ink">Lịch sử tỷ giá</h3>
          <HistoryTable rows={fxHistory} caption="Lịch sử thay đổi tỷ giá" />
        </div>
      </Card>

      {canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle>Giá trị mặc định · 既定値</CardTitle>
            <CardDescription>Áp dụng cho chứng từ tạo sau khi lưu.</CardDescription>
          </CardHeader>
          <CardContent>
            <DefaultsForm key={JSON.stringify(defaults)} values={defaults} carriers={carriers} />
          </CardContent>
          <div className="border-t border-line">
            <h3 className="px-5 pt-4 pb-2 text-sm font-semibold text-ink">Lịch sử cài đặt</h3>
            <HistoryTable rows={otherHistory} caption="Lịch sử thay đổi cài đặt mặc định" showKey carrierNames={carrierNames} />
          </div>
        </Card>
      ) : null}

      {canWrite && bank ? (
        <Card>
          <CardHeader>
            <CardTitle>Tài khoản nhận tiền (VietQR) · 口座</CardTitle>
            <CardDescription>
              Dùng để tạo mã QR và tin nhắn nhắc nợ cho khách. Chỉ Super Admin thấy và sửa mục này.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-ink-muted">Trạng thái:</span>
              {bank.configured && bank.accountNo ? (
                <>
                  <Badge variant="matcha">Đã cấu hình</Badge>
                  <span className="font-medium">
                    {bank.bank?.shortName ?? `BIN ${bank.bin}`} · <span className="tabular-nums">{maskAccount(bank.accountNo)}</span>
                  </span>
                </>
              ) : (
                <Badge variant="yamabuki">Chưa cấu hình</Badge>
              )}
            </p>
            <BankForm
              values={{
                bin: bank.bin ?? "",
                accountNo: bank.accountNo ?? "",
                accountName: bank.accountName ?? "",
                prefix: bank.prefix,
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      {canImport ? (
        <Card>
          <Link
            href="/settings/import"
            className="group flex min-h-11 items-center gap-4 rounded-lg p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
              <FileSpreadsheet aria-hidden="true" className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-serif text-base font-semibold">Nhập dữ liệu từ Excel · 取込</span>
              <span className="block text-sm text-ink-muted">Sản phẩm, đơn hàng theo file mẫu, hoặc báo cáo đợt cũ.</span>
            </span>
            <ArrowRight aria-hidden="true" className="size-5 text-ink-muted transition-transform group-hover:translate-x-0.5" />
          </Link>
        </Card>
      ) : null}
    </div>
  );
}

/** "0011001234567" -> "•••• 4567". */
function maskAccount(no: string) {
  return no.length <= 4 ? no : `•••• ${no.slice(-4)}`;
}

export function SettingsSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      {[0, 1].map((i) => (
        <Card key={i}>
          <CardHeader>
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-9 w-40" />
            <Skeleton className="h-11 w-full max-w-sm" />
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
