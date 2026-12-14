import Link from "next/link";
import { ArrowRight, DatabaseBackup, FileSpreadsheet } from "lucide-react";
import { AccessDenied } from "@/components/layout/access-denied";
import { LinkTabs } from "@/components/layout/link-tabs";
import { getSessionUser } from "@/components/layout/session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { getT } from "@/i18n/server";
import { can } from "@/lib/auth";
import { BACKUP_RULE } from "@/lib/permissions";
import { parseCostCurrency } from "@/lib/cost-currency";
import { getBankSettings } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { jsonNumber, jsonString } from "../settings-meta";
import { pickTab, visibleTabs, type SettingsTab } from "../settings-tabs";
import { BankForm } from "./bank-form";
import { CostCurrencyForm } from "./cost-currency-form";
import { DefaultsForm, type DefaultsValues } from "./defaults-form";
import { EmailForm } from "./email-form";
import { FxForm } from "./fx-form";
import { MarkupForm, type MarkupValues } from "./markup-form";
import { HistoryTable, type HistoryRow } from "./history-table";

type RawHistory = {
  id: number;
  key: string;
  old_value: unknown;
  new_value: unknown;
  changed_at: string;
  profiles: { full_name: string } | null;
};

type SP = Promise<Record<string, string | string[] | undefined>>;

export async function SettingsContent({ searchParams }: { searchParams: SP }) {
  const [user, t, sp] = await Promise.all([getSessionUser(), getT(), searchParams]);
  const canFx = can(user, { anyOf: ["settings.fx", "settings.write"] });
  const canMarkup = can(user, { anyOf: ["settings.markup", "settings.write"] });
  if (!canFx && !canMarkup) return <AccessDenied />;
  const canWrite = can(user, "settings.write");
  const canImport = can(user, { anyOf: ["product.write", "order.create"] });
  const canBackup = can(user, BACKUP_RULE);
  const tabs = visibleTabs({ fx: canFx, markup: canMarkup, write: canWrite, import: canImport, backup: canBackup });
  const tab = pickTab(sp.tab, tabs) as SettingsTab;
  const tabLabels: Record<SettingsTab, string> = {
    pricing: t("settings.tabs.pricing"),
    defaults: t("settings.tabs.defaults"),
    payment: t("settings.tabs.payment"),
    security: t("settings.tabs.security"),
    data: t("settings.tabs.data"),
  };

  const supabase = await createClient();
  const [bank, meRes, settingsRes, carriersRes, historyRes] = await Promise.all([
    canWrite ? getBankSettings() : Promise.resolve(null),
    supabase.from("profiles").select("email_verified_at").eq("id", user.id).maybeSingle(),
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
    priceRoundingVnd: jsonNumber(settings.get("price_rounding_vnd")) ?? 5000,
    defaultPackingPerUnitVnd: jsonNumber(settings.get("default_packing_per_unit_vnd")) ?? 10000,
    defaultDepositPct: jsonNumber(settings.get("default_deposit_pct")) ?? 0,
    defaultCarrierId: jsonString(settings.get("default_carrier_id")),
    defaultWeightBasis: jsonString(settings.get("default_weight_basis")) ?? "actual",
    defaultVolumetricDivisor: jsonNumber(settings.get("default_volumetric_divisor")) ?? 6000,
    defaultAllocationMethod: jsonString(settings.get("default_allocation_method")) ?? "by_weight",
  };

  const costCurrency = parseCostCurrency(settings.get("purchase_currency"));

  const markup: MarkupValues = {
    defaultPct: jsonNumber(settings.get("default_markup_pct")) ?? 20,
    retail: jsonNumber(settings.get("markup_pct_retail")),
    wholesale: jsonNumber(settings.get("markup_pct_wholesale")),
    family: jsonNumber(settings.get("markup_pct_family")),
  };

  const isMarkup = (key: string) => key === "default_markup_pct" || key.startsWith("markup_pct_");
  const markupHistory = history.filter((h) => isMarkup(h.key)).slice(0, 15);
  const fxHistory = history.filter((h) => h.key === "fx_rate_jpy_vnd").slice(0, 15);
  const otherHistory = history.filter((h) => h.key !== "fx_rate_jpy_vnd" && h.key !== "currency_display" && !isMarkup(h.key)).slice(0, 30);

  return (
    <div className="space-y-6">
      <LinkTabs
        label={t("settings.tabs.label")}
        active={tab}
        tabs={tabs.map((key) => ({ key, href: key === tabs[0] ? "/settings" : `/settings?tab=${key}`, label: tabLabels[key] }))}
      />
      {tab === "pricing" && canFx ? (
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.fx.title")}</CardTitle>
          <CardDescription>{t("settings.fx.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="font-serif text-3xl font-semibold text-ink tabular-nums">
            1 ¥ = {String(fx).replace(".", ",")} ₫
          </p>
          <FxForm current={fx} />
        </CardContent>
        <div className="border-t border-line">
          <h3 className="px-5 pt-4 pb-2 text-sm font-semibold text-ink">{t("settings.fx.history")}</h3>
          <HistoryTable rows={fxHistory} caption={t("settings.fx.historyCaption")} />
        </div>
      </Card>
      ) : null}

      {tab === "pricing" && canMarkup ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.markup.title")}</CardTitle>
            <CardDescription>{t("settings.markup.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            <MarkupForm values={markup} />
          </CardContent>
          <div className="border-t border-line">
            <h3 className="px-5 pt-4 pb-2 text-sm font-semibold text-ink">{t("settings.markup.history")}</h3>
            <HistoryTable rows={markupHistory} caption={t("settings.markup.history")} showKey />
          </div>
        </Card>
      ) : null}

      {tab === "defaults" && canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.costCurrency.title")}</CardTitle>
            <CardDescription>{t("settings.costCurrency.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            <CostCurrencyForm current={costCurrency} />
          </CardContent>
        </Card>
      ) : null}

      {tab === "defaults" && canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.defaults.title")}</CardTitle>
            <CardDescription>{t("settings.defaults.description")}</CardDescription>
          </CardHeader>
          <CardContent>
            <DefaultsForm values={defaults} carriers={carriers} />
          </CardContent>
          <div className="border-t border-line">
            <h3 className="px-5 pt-4 pb-2 text-sm font-semibold text-ink">{t("settings.defaults.history")}</h3>
            <HistoryTable rows={otherHistory} caption={t("settings.defaults.historyCaption")} showKey carrierNames={carrierNames} />
          </div>
        </Card>
      ) : null}

      {tab === "payment" && canWrite && bank ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.bank.title")}</CardTitle>
            <CardDescription>{t("settings.bank.description")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-ink-muted">{t("settings.bank.status")}</span>
              {bank.configured && bank.accountNo ? (
                <>
                  <Badge variant="matcha">{t("settings.bank.configured")}</Badge>
                  <span className="font-medium">
                    {bank.bank?.shortName ?? `BIN ${bank.bin}`} · <span className="tabular-nums">{maskAccount(bank.accountNo)}</span>
                  </span>
                </>
              ) : (
                <Badge variant="yamabuki">{t("settings.bank.notConfigured")}</Badge>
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

      {tab === "security" && canWrite ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.email.title")}</CardTitle>
            <CardDescription>{t("settings.email.description")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Badge variant={settings.get("email_enabled") === true ? "matcha" : "neutral"}>
              {settings.get("email_enabled") === true ? t("settings.email.on") : t("settings.email.off")}
            </Badge>
            <EmailForm enabled={settings.get("email_enabled") === true} verified={!!meRes.data?.email_verified_at} />
          </CardContent>
        </Card>
      ) : null}

      {tab === "data" && canImport ? (
        <Card>
          <Link
            href="/settings/import"
            className="group flex min-h-11 items-center gap-4 rounded-lg p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
              <FileSpreadsheet aria-hidden="true" className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-serif text-base font-semibold">{t("settings.importCard.title")}</span>
              <span className="block text-sm text-ink-muted">{t("settings.importCard.description")}</span>
            </span>
            <ArrowRight aria-hidden="true" className="size-5 text-ink-muted transition-transform group-hover:translate-x-0.5" />
          </Link>
        </Card>
      ) : null}

      {tab === "data" && canBackup ? (
        <Card>
          {/* <a> thường: đây là tải file, không phải chuyển trang. */}
          <a
            href="/settings/backup/export"
            className="flex min-h-11 items-center gap-4 rounded-lg p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
              <DatabaseBackup aria-hidden="true" className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-serif text-base font-semibold">{t("settings.backup.title")}</span>
              <span className="block text-sm text-ink-muted">{t("settings.backup.description")}</span>
            </span>
          </a>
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
