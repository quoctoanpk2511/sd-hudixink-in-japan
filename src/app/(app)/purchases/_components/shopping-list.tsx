"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ShoppingCart, Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useT } from "@/i18n/client";
import { formatCost } from "@/lib/cost-currency";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { shoppingToPurchaseHref, type ShoppingVendor } from "../_lib/purchase-logic";

export type ShoppingLine = {
  id: string;
  soNumber: string;
  customerName: string;
  variantId: string | null;
  groupKey: string;
  name: string;
  qty: number;
};

/**
 * Giữ dấu tick khi tải lại trang trong lúc đang ở cửa hàng (theo máy, không lưu lên máy chủ).
 * Khoá: cửa hàng + món; giá trị: danh sách id dòng đơn lúc tick. Có dòng mới (khách đặt thêm) hoặc
 * dòng đã mua xong thì chữ ký đổi → dấu tick cũ tự mất, không gộp nhầm dòng mới vào phiếu.
 */
const STORAGE_KEY = "hudixink.shopping.ticked.v2";

function loadTicked(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== "object") return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, v]) => typeof v === "string")) as Record<string, string>;
  } catch {
    return {};
  }
}

const tickKey = (vendorId: string | null, itemKey: string) => `${vendorId ?? "unknown"}|${itemKey}`;
const signature = (lines: readonly { id: string }[]) => lines.map((l) => l.id).sort().join(",");

export function ShoppingList({ vendors }: { vendors: ShoppingVendor<ShoppingLine>[] }) {
  const t = useT();
  const vendorLabel = (v: ShoppingVendor<ShoppingLine>) =>
    v.vendorId === null ? t("purchases.shopping.unknownVendor") : v.vendorName;
  // Tick theo (cửa hàng, món): tick ở cửa hàng A không kéo món vào phiếu của cửa hàng B.
  const [ticked, setTicked] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const current = new Map(vendors.flatMap((v) => v.items.map((i) => [tickKey(v.vendorId, i.key), signature(i.lines)])));
    // Chỉ giữ dấu tick còn khớp đúng các dòng đơn hiện tại.
    const saved = Object.fromEntries(Object.entries(loadTicked()).filter(([k, sig]) => current.get(k) === sig));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đọc localStorage sau khi hydrate
    setTicked(saved);
    setLoaded(true);
  }, [vendors]);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ticked));
    } catch {
      // Bộ nhớ trình duyệt đầy / bị chặn: bỏ qua, tick chỉ còn trong phiên.
    }
  }, [ticked, loaded]);

  const isTicked = (vendorId: string | null, item: { key: string; lines: { id: string }[] }) =>
    ticked[tickKey(vendorId, item.key)] === signature(item.lines);
  const toggle = (vendorId: string | null, item: { key: string; lines: { id: string }[] }, on: boolean) =>
    setTicked((prev) => {
      const next = { ...prev };
      const k = tickKey(vendorId, item.key);
      if (on) next[k] = signature(item.lines);
      else delete next[k];
      return next;
    });

  return (
    <div className="space-y-6">
      <p className="text-sm text-ink-muted">
        {t("purchases.shopping.intro")}
      </p>
      <nav aria-label={t("purchases.shopping.navLabel")} className="flex flex-wrap gap-2">
        {vendors.map((v) => (
          <a
            key={v.vendorId ?? "unknown"}
            href={`#vendor-${v.vendorId ?? "unknown"}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm hover:border-primary"
          >
            {vendorLabel(v)}
            <span className="text-ink-muted tabular-nums">{v.items.length}</span>
          </a>
        ))}
      </nav>

      {vendors.map((v) => {
        const anchor = `vendor-${v.vendorId ?? "unknown"}`;
        const chosen = v.items.filter((i) => isTicked(v.vendorId, i));
        const ids = chosen.flatMap((i) => i.lines.map((l) => l.id));
        return (
          <section
            key={anchor}
            id={anchor}
            aria-labelledby={`${anchor}-title`}
            className="scroll-mt-20 overflow-hidden rounded-lg border border-line bg-card shadow-card"
          >
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface/60 px-4 py-3">
              <h2 id={`${anchor}-title`} className="flex items-center gap-2 font-serif text-lg font-semibold text-ink">
                <Store aria-hidden="true" className="size-5 text-primary" />
                {vendorLabel(v)}
                <span className="text-sm font-normal text-ink-muted">
                  {t("purchases.shopping.itemCount", { done: chosen.length, total: v.items.length })}
                </span>
              </h2>
              <Link
                href={shoppingToPurchaseHref(v.vendorId, ids)}
                className={cn(
                  buttonVariants({ size: "sm", variant: ids.length > 0 ? "primary" : "outline" }),
                  "max-sm:w-full",
                )}
              >
                <ShoppingCart aria-hidden="true" />
                {ids.length > 0 ? t("purchases.shopping.create", { n: chosen.length }) : t("purchases.shopping.openForm")}
              </Link>
            </header>
            <ul className="divide-y divide-line">
              {v.items.map((i) => (
                <li key={i.key} className="flex items-start gap-3 px-4 py-3">
                  <Checkbox
                    checked={isTicked(v.vendorId, i)}
                    onChange={(e) => toggle(v.vendorId, i, e.currentTarget.checked)}
                    aria-label={t("purchases.shopping.picked", { name: i.name })}
                    className="-ml-1 shrink-0"
                  />
                  <div className="min-w-0 flex-1 pt-2.5">
                    <p className={cn("font-medium text-ink", isTicked(v.vendorId, i) && "text-ink-muted line-through")}>
                      {i.name} <span className="font-normal text-ink-muted">× {i.totalQty}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {i.lines.map((l) => `${l.customerName} (${l.qty})`).join(" · ")}
                    </p>
                    {i.lastDate ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-ink-muted">
                          {t("purchases.shopping.last")} {i.lastCostJpy != null ? <strong className="text-ink tabular-nums">{formatCost(i.lastCostJpy, i.lastCurrency)}</strong> : null}{" "}
                          {t("purchases.shopping.lastMeta", { date: formatDate(i.lastDate), n: i.timesBought })}
                        </span>
                        {i.cheaperAt ? (
                          <Badge variant="yamabuki">
                            {t("purchases.shopping.cheaper", { vendor: i.cheaperAt.vendorName, price: formatCost(i.cheaperAt.costJpy, i.lastCurrency) })}
                          </Badge>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
