import "server-only";
import { getLocale, getT } from "@/i18n/server";
import { translateError } from "@/i18n/error-catalog";
import type { Locale } from "@/i18n/config";
import type { Messages } from "@/i18n/messages";
import type { Translator } from "@/i18n/translate";
import { parseImportWorkbook, type ImportCustomerRow, type ImportVendorRow } from "@/lib/excel/parse-import";
import { parseLegacyBatchReport } from "@/lib/excel/parse-legacy-report";
import { createClient } from "@/lib/supabase/server";
import { getCostCurrency } from "@/lib/settings";
import {
  buildRpcItems,
  chunk,
  classifyCustomers,
  classifyProducts,
  classifyVendors,
  findCustomer,
  findOwner,
  findVariantExact,
  groupTemplateOrders,
  MATCH_SCORE_THRESHOLD,
  normKey,
  planLegacy,
  type ExistingCustomer,
  type ExistingVariant,
  type ExistingVendor,
  type OrderGroup,
  type OwnerProfile,
} from "./import-plan";
import type { ImportMode, ImportOutcome, ImportPreview } from "./import-types";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type ImportCaps = {
  product: boolean;
  order: boolean;
  customer: boolean;
  vendor: boolean;
  /** finance.view_cost: được ghi giá vốn tham khảo. */
  cost: boolean;
};

const MAX_ROWS = 2000;

/** Ngôn ngữ + hàm dịch của request, dùng để dịch câu thông báo và lỗi. */
type Ctx = { t: Translator<Messages>; locale: Locale };

async function makeCtx(): Promise<Ctx> {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  return { t, locale };
}

type RawVariant = {
  id: string;
  product_id: string;
  variant_sku: string;
  label: string;
  jan_code: string | null;
  products: { sku: string; name_vi: string } | null;
};

type Catalog = {
  customers: ExistingCustomer[];
  variants: ExistingVariant[];
  vendors: ExistingVendor[];
  owners: OwnerProfile[];
};

async function loadCatalog(supabase: Supabase): Promise<Catalog> {
  const [cRes, vRes, venRes, oRes] = await Promise.all([
    supabase.from("customers").select("id, code, name").limit(5000),
    supabase
      .from("product_variants")
      .select("id, product_id, variant_sku, label, jan_code, products(sku, name_vi)")
      .limit(5000),
    supabase.from("vendors").select("id, code, name").limit(5000),
    supabase.from("profiles").select("id, full_name").eq("is_active", true).limit(500),
  ]);
  if (cRes.error) throw cRes.error;
  if (vRes.error) throw vRes.error;
  // Không đọc được danh sách nhà cung cấp / người dùng thì coi như trống (bước sau báo rõ).
  const vendors = (venRes.data ?? []) as ExistingVendor[];
  const owners = (oRes.data ?? []).map((o) => ({ id: o.id, fullName: o.full_name, email: null }));
  const variants = ((vRes.data ?? []) as unknown as RawVariant[])
    .filter((v) => v.products)
    .map((v) => ({
      variantId: v.id,
      productId: v.product_id,
      productName: v.products!.name_vi,
      label: v.label,
      sku: v.products!.sku,
      variantSku: v.variant_sku,
      janCode: v.jan_code,
    }));
  return { customers: (cRes.data ?? []) as ExistingCustomer[], variants, vendors, owners };
}

type Resolved = { variantId: string; productName: string } | null;

/** Khớp tên → biến thể: chính xác trước, rồi search_variants (điểm ≥ ngưỡng). Lỗi RPC coi như chưa khớp. */
async function resolveNames(
  supabase: Supabase,
  names: readonly string[],
  variants: readonly ExistingVariant[],
): Promise<Map<string, Resolved>> {
  const out = new Map<string, Resolved>();
  const todo: string[] = [];
  for (const name of names) {
    const key = normKey(name);
    if (out.has(key)) continue;
    const exact = findVariantExact(variants, name);
    if (exact) out.set(key, { variantId: exact.variantId, productName: exact.productName });
    else {
      out.set(key, null);
      todo.push(name);
    }
  }
  for (const part of chunk(todo, 6)) {
    await Promise.all(
      part.map(async (name) => {
        const { data, error } = await supabase.rpc("search_variants", { p_query: name, p_limit: 3 });
        if (error || !data?.length) return;
        const top = data[0];
        if (top.score >= MATCH_SCORE_THRESHOLD) {
          out.set(normKey(name), { variantId: top.variant_id, productName: top.product_name });
        }
      }),
    );
  }
  return out;
}

/* --------------------------------- Xem trước -------------------------------- */

export async function buildPreview(buf: ArrayBuffer, mode: ImportMode, caps: ImportCaps): Promise<ImportPreview> {
  const { t } = await makeCtx();
  const supabase = await createClient();
  const { customers, variants, vendors, owners } = await loadCatalog(supabase);
  const base: ImportPreview = {
    mode,
    batchLabel: null,
    customersNew: 0,
    customersUpdated: 0,
    vendorsNew: 0,
    vendorsSkipped: 0,
    products: [],
    newProducts: 0,
    newVariants: 0,
    duplicateProducts: 0,
    customersToCreate: [],
    orders: [],
    orderLineCount: 0,
    legacyProducts: [],
    errors: [],
    notes: [],
  };

  if (mode === "legacy") {
    const parsed = await parseLegacyBatchReport(buf, t);
    base.batchLabel = parsed.batchLabel || null;
    base.errors = parsed.errors.map((message) => ({ sheet: "", row: 0, message }));
    if (parsed.lines.length > MAX_ROWS) {
      base.errors.push({ sheet: "", row: 0, message: t("settings.import.service.tooManyRows", { max: MAX_ROWS }) });
      return base;
    }
    const plan = planLegacy(parsed.lines, customers);
    const resolved = await resolveNames(supabase, plan.productNames, variants);
    base.customersToCreate = plan.customersToCreate;
    base.legacyProducts = plan.productNames.map((name) => ({
      name,
      matchedName: resolved.get(normKey(name))?.productName ?? null,
    }));
    base.orders = describeGroups(plan.groups, customers);
    base.orderLineCount = parsed.lines.length;
    if (!caps.product && base.legacyProducts.some((p) => !p.matchedName)) {
      base.notes.push(t("settings.import.service.noProductPermLegacy"));
    }
    base.notes.push(t("settings.import.service.legacyScope"));
    return base;
  }

  const parsed = await parseImportWorkbook(buf, t, { costCurrency: await getCostCurrency() });
  base.errors = parsed.errors;
  if ([parsed.customers, parsed.vendors, parsed.products, parsed.orders].some((rows) => rows.length > MAX_ROWS)) {
    base.errors.push({ sheet: "", row: 0, message: t("settings.import.service.tooManyRowsPerSheet", { max: MAX_ROWS }) });
    return base;
  }
  const customerNames = new Set<string>();
  if (parsed.customers.length > 0) {
    if (!caps.customer) {
      base.notes.push(t("settings.import.service.noCustomerPerm"));
    } else {
      const planned = classifyCustomers(parsed.customers, customers);
      base.customersNew = planned.filter((c) => c.status === "new").length;
      base.customersUpdated = planned.filter((c) => c.status === "update").length;
      for (const c of planned) if (c.status === "new") customerNames.add(normKey(c.row.name));
      const ambiguous = planned.filter((c) => c.status === "ambiguous").map((c) => c.row.name);
      if (ambiguous.length) {
        base.notes.push(t("settings.import.service.ambiguousCustomers", { names: ambiguous.join(", ") }));
      }
    }
  }
  if (parsed.vendors.length > 0) {
    if (!caps.vendor) {
      base.notes.push(t("settings.import.service.noVendorPerm"));
    } else {
      const planned = classifyVendors(parsed.vendors, vendors);
      base.vendorsNew = planned.filter((v) => v.status === "new").length;
      base.vendorsSkipped = planned.length - base.vendorsNew;
    }
  }
  if (parsed.products.length > 0) {
    if (caps.product && !caps.cost && parsed.products.some((p) => p.refCostJpy != null)) {
      base.notes.push(t("settings.import.service.noCostPerm"));
    }
    if (!caps.product) {
      base.notes.push(t("settings.import.service.noProductPerm"));
    } else {
      const planned = classifyProducts(parsed.products, variants, t);
      base.products = planned.map((p) => ({
        row: p.row.row,
        name: p.row.nameVi,
        variant: p.row.variantLabel,
        status: p.status,
        reason: p.reason,
      }));
      base.newProducts = planned.filter((p) => p.status === "new_product").length;
      base.newVariants = planned.filter((p) => p.status === "new_variant").length;
      base.duplicateProducts = planned.filter((p) => p.status.startsWith("duplicate")).length;
    }
  }
  if (parsed.orders.length > 0) {
    if (!caps.order) {
      base.notes.push(t("settings.import.service.noOrderPerm"));
    } else {
      const groups = groupTemplateOrders(parsed.orders);
      base.orders = describeGroups(groups, customers);
      base.orderLineCount = parsed.orders.length;
      const missing = new Map<string, string>();
      for (const g of groups) {
        const key = normKey(g.customerText);
        if (!findCustomer(customers, g.customerText) && !customerNames.has(key)) missing.set(key, g.customerText);
      }
      base.customersToCreate = [...missing.values()];
      const unknownOwners = [...new Set(groups.map((g) => g.ownerText).filter((o): o is string => !!o && !findOwner(owners, o)))];
      if (unknownOwners.length) {
        base.notes.push(t("settings.import.service.unknownOwners", { names: unknownOwners.join(", ") }));
      }
    }
  }
  return base;
}

function describeGroups(groups: OrderGroup[], customers: readonly ExistingCustomer[]) {
  return groups.map((g) => ({
    customer: g.customerText,
    owner: g.ownerText ?? null,
    isNewCustomer: !findCustomer(customers, g.customerText),
    date: g.orderDate,
    lineCount: g.lines.length,
    reviewCount: g.lines.filter((l) => l.needsReview).length,
  }));
}

/* ---------------------------------- Nhập ----------------------------------- */

function emptyOutcome(): ImportOutcome {
  return {
    customersCreated: 0,
    customersUpdated: 0,
    vendorsCreated: 0,
    productsCreated: 0,
    variantsCreated: 0,
    ordersCreated: 0,
    linesCreated: 0,
    skipped: 0,
    errors: [],
    notes: [],
  };
}

/** Thông điệp lỗi của DB / RPC, dịch theo ngôn ngữ của request (câu lạ giữ nguyên). */
const errMsg = (e: unknown, ctx: Ctx) =>
  e && typeof e === "object" && "message" in e
    ? translateError(String((e as { message: unknown }).message), ctx.locale)
    : ctx.t("settings.import.service.unknownError");

async function createCustomer(supabase: Supabase, name: string): Promise<ExistingCustomer> {
  // code = '' được trigger thay bằng số chứng từ.
  const { data, error } = await supabase.from("customers").insert({ code: "", name: name.trim() }).select("id, code, name").single();
  if (error) throw error;
  return data as ExistingCustomer;
}

async function createOrders(
  supabase: Supabase,
  ctx: Ctx,
  groups: readonly OrderGroup[],
  customers: ExistingCustomer[],
  variantFor: (text: string | null) => string | null,
  out: ImportOutcome,
  orderNote: string | null,
  owners: readonly OwnerProfile[] = [],
) {
  for (const g of groups) {
    try {
      let customer = findCustomer(customers, g.customerText);
      if (!customer) {
        customer = await createCustomer(supabase, g.customerText);
        customers.push(customer);
        out.customersCreated++;
      }
      const { items, reviews } = buildRpcItems(g.lines, variantFor);
      const args = {
        p_customer_id: customer.id,
        p_address_id: null,
        p_order_date: g.orderDate,
        p_channel: g.channel,
        p_deposit_pct: null,
        p_note: orderNote,
        p_items: items,
        // Không khớp người phụ trách: để trống, đơn thuộc người nhập.
        p_owner_id: findOwner(owners, g.ownerText ?? null)?.id ?? null,
      };
      const { data: orderId, error } = await supabase.rpc("create_sales_order", args as never);
      if (error) throw error;
      out.ordersCreated++;
      out.linesCreated += items.length;
      for (const r of reviews) {
        const { error: upErr } = await supabase
          .from("order_items")
          .update({ needs_review: true, review_reason: r.reason })
          .eq("sales_order_id", orderId as string)
          .eq("line_no", r.lineNo);
        if (upErr) out.notes.push(
            ctx.t("settings.import.service.reviewMarkFailed", { customer: g.customerText, n: r.lineNo, error: errMsg(upErr, ctx) }),
          );
      }
    } catch (e) {
      out.skipped += g.lines.length;
      out.errors.push(
        ctx.t("settings.import.service.orderFailed", { customer: g.customerText, n: g.lines.length, error: errMsg(e, ctx) }),
      );
    }
  }
}

export async function runImport(buf: ArrayBuffer, mode: ImportMode, caps: ImportCaps): Promise<ImportOutcome> {
  const ctx = await makeCtx();
  const { t } = ctx;
  const supabase = await createClient();
  const out = emptyOutcome();
  const catalog = await loadCatalog(supabase);

  if (mode === "legacy") {
    const parsed = await parseLegacyBatchReport(buf, t);
    if (parsed.errors.length) {
      out.errors.push(...parsed.errors);
      return out;
    }
    if (parsed.lines.length > MAX_ROWS) {
      out.errors.push(t("settings.import.service.tooManyRows", { max: MAX_ROWS }));
      return out;
    }
    const plan = planLegacy(parsed.lines, catalog.customers);
    const resolved = await resolveNames(supabase, plan.productNames, catalog.variants);
    const brandCache = new Map<string, string>();
    for (const name of plan.productNames) {
      const key = normKey(name);
      if (resolved.get(key) || !caps.product) continue;
      try {
        const variantId = await createProductWithVariant(supabase, { name, label: "Mặc định" }, brandCache);
        resolved.set(key, { variantId, productName: name });
        out.productsCreated++;
        out.variantsCreated++;
      } catch (e) {
        out.errors.push(t("settings.import.service.productFailed", { name, error: errMsg(e, ctx) }));
      }
    }
    await createOrders(
      supabase,
      ctx,
      plan.groups,
      catalog.customers,
      (text) => (text ? (resolved.get(normKey(text))?.variantId ?? null) : null),
      out,
      parsed.batchLabel ? `Nhập từ báo cáo ${parsed.batchLabel}` : "Nhập từ báo cáo đợt cũ",
    );
    return out;
  }

  const parsed = await parseImportWorkbook(buf, t, { costCurrency: await getCostCurrency() });
  if ([parsed.customers, parsed.vendors, parsed.products, parsed.orders].some((rows) => rows.length > MAX_ROWS)) {
    out.errors.push(t("settings.import.service.tooManyRowsPerSheet", { max: MAX_ROWS }));
    return out;
  }
  if (parsed.errors.length) out.notes.push(t("settings.import.service.rowsSkipped", { n: parsed.errors.length }));
  out.skipped += parsed.errors.length;

  // Thứ tự: khách hàng → nhà cung cấp → sản phẩm → đơn (đơn dùng khách / sản phẩm vừa tạo).
  if (caps.customer && parsed.customers.length) {
    await importCustomers(supabase, ctx, parsed.customers, catalog.customers, out);
  }
  if (caps.vendor && parsed.vendors.length) {
    await importVendors(supabase, ctx, parsed.vendors, catalog.vendors, out);
  }
  if (caps.product && parsed.products.length) {
    // Giá vốn tham khảo chỉ ghi khi có finance.view_cost (DB cũng chặn).
    const rows = caps.cost ? parsed.products : parsed.products.map((p) => ({ ...p, refCostJpy: null }));
    await importProducts(supabase, ctx, rows, catalog.variants, out);
  }
  if (caps.order && parsed.orders.length) {
    const changed = out.productsCreated + out.variantsCreated + out.customersCreated > 0;
    const fresh = changed ? await loadCatalog(supabase) : catalog;
    const groups = groupTemplateOrders(parsed.orders);
    const texts = [...new Set(groups.flatMap((g) => g.lines.map((l) => l.matchText).filter((m): m is string => !!m)))];
    const resolved = await resolveNames(supabase, texts, fresh.variants);
    await createOrders(
      supabase,
      ctx,
      groups,
      fresh.customers,
      (text) => (text ? (resolved.get(normKey(text))?.variantId ?? null) : null),
      out,
      "Nhập từ file Excel",
      fresh.owners,
    );
  }
  return out;
}

/* --------------------------- Khách hàng / nhà cung cấp -------------------------- */

/** Bỏ trường trống: cập nhật khách cũ không xoá thông tin đang có. */
function filled<T extends Record<string, unknown>>(obj: T): { [K in keyof T]?: Exclude<T[K], null> } {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined && v !== "")) as {
    [K in keyof T]?: Exclude<T[K], null>;
  };
}

async function importCustomers(
  supabase: Supabase,
  ctx: Ctx,
  rows: readonly ImportCustomerRow[],
  customers: readonly ExistingCustomer[],
  out: ImportOutcome,
) {
  for (const item of classifyCustomers(rows, customers)) {
    const r = item.row;
    if (item.status === "duplicate_in_file" || item.status === "duplicate" || item.status === "ambiguous") {
      out.skipped++;
      continue;
    }
    const fields = filled({
      name: r.name.trim(),
      phone: r.phone,
      zalo: r.zalo,
      facebook: r.facebook,
      group_code: r.groupCode,
      markup_pct: r.markupPct,
      note: r.note,
    });
    try {
      let customerId: string;
      if (item.existing) {
        const { name: _name, ...rest } = fields;
        void _name;
        if (Object.keys(rest).length) {
          const { error } = await supabase.from("customers").update(rest).eq("id", item.existing.id);
          if (error) throw error;
        }
        customerId = item.existing.id;
        out.customersUpdated++;
      } else {
        // code = '' được trigger thay bằng số chứng từ.
        const { data, error } = await supabase
          .from("customers")
          .insert({ ...fields, name: r.name.trim(), code: r.code ?? "" })
          .select("id")
          .single();
        if (error) throw error;
        customerId = data.id;
        out.customersCreated++;
      }
      if (r.address) {
        const { data: addrs } = await supabase.from("customer_addresses").select("address").eq("customer_id", customerId);
        const has = (addrs ?? []).some((a) => normKey(a.address) === normKey(r.address!));
        if (!has) {
          const { error } = await supabase.from("customer_addresses").insert({
            customer_id: customerId,
            recipient: r.recipient,
            phone: r.recipientPhone,
            address: r.address,
            is_default: (addrs ?? []).length === 0,
          });
          if (error) throw error;
        }
      }
    } catch (e) {
      out.errors.push(ctx.t("settings.import.service.customerFailed", { row: r.row, name: r.name, error: errMsg(e, ctx) }));
    }
  }
}

async function importVendors(
  supabase: Supabase,
  ctx: Ctx,
  rows: readonly ImportVendorRow[],
  vendors: readonly ExistingVendor[],
  out: ImportOutcome,
) {
  for (const item of classifyVendors(rows, vendors)) {
    const r = item.row;
    if (item.status !== "new") {
      out.skipped++;
      continue;
    }
    const { error } = await supabase.from("vendors").insert({
      code: r.code ?? "",
      name: r.name.trim(),
      type: r.type,
      url: r.url,
      address: r.address,
      tax_free: r.taxFree,
      note: r.note,
    });
    if (error) out.errors.push(ctx.t("settings.import.service.vendorFailed", { row: r.row, name: r.name, error: errMsg(error, ctx) }));
    else out.vendorsCreated++;
  }
}

/* -------------------------------- Sản phẩm --------------------------------- */

type NewProduct = {
  name: string;
  label: string;
  nameOrigin?: string | null;
  brand?: string | null;
  categoryCode?: string;
  uom?: string;
  weightG?: number | null;
  janCode?: string | null;
  refCostJpy?: number | null;
  aliases?: string[];
};

async function ensureBrand(supabase: Supabase, name: string, cache: Map<string, string>): Promise<string> {
  const key = normKey(name);
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size === 0) {
    const { data } = await supabase.from("brands").select("id, name").limit(5000);
    for (const b of data ?? []) cache.set(normKey(b.name), b.id);
    const again = cache.get(key);
    if (again) return again;
  }
  const { data, error } = await supabase.from("brands").insert({ name: name.trim() }).select("id").single();
  if (error) throw error;
  cache.set(key, data.id);
  return data.id;
}

async function addVariant(supabase: Supabase, productId: string, p: NewProduct): Promise<string> {
  const { data, error } = await supabase
    .from("product_variants")
    .insert({
      product_id: productId,
      variant_sku: "",
      label: p.label,
      jan_code: p.janCode ?? null,
      weight_g: p.weightG ?? null,
      ref_cost_jpy: p.refCostJpy ?? null,
    })
    .select("id")
    .single();
  if (error) throw error;
  const aliases = [...new Set((p.aliases ?? []).map((a) => a.trim().toLowerCase()).filter(Boolean))];
  if (aliases.length) {
    const { error: aErr } = await supabase
      .from("product_aliases")
      .insert(aliases.map((alias) => ({ variant_id: data.id, alias })));
    if (aErr) throw aErr;
  }
  return data.id;
}

async function createProductWithVariant(supabase: Supabase, p: NewProduct, brandCache: Map<string, string>): Promise<string> {
  const brandId = p.brand ? await ensureBrand(supabase, p.brand, brandCache) : null;
  let categoryId: string | null = null;
  if (p.categoryCode) {
    const { data } = await supabase.from("categories").select("id").eq("code", p.categoryCode).maybeSingle();
    categoryId = data?.id ?? null;
  }
  const { data, error } = await supabase
    .from("products")
    .insert({
      sku: "",
      name_vi: p.name.trim(),
      name_origin: p.nameOrigin ?? null,
      brand_id: brandId,
      category_id: categoryId,
      ...(p.uom ? { uom: p.uom } : {}),
    })
    .select("id")
    .single();
  if (error) throw error;
  return addVariant(supabase, data.id, p);
}

async function importProducts(
  supabase: Supabase,
  ctx: Ctx,
  rows: Parameters<typeof classifyProducts>[0],
  variants: readonly ExistingVariant[],
  out: ImportOutcome,
) {
  const planned = classifyProducts(rows, variants, ctx.t);
  const productIds = new Map<string, string>();
  for (const v of variants) {
    const k = normKey(v.productName);
    if (!productIds.has(k)) productIds.set(k, v.productId);
  }
  const brandCache = new Map<string, string>();

  for (const item of planned) {
    const r = item.row;
    if (item.status === "duplicate" || item.status === "duplicate_in_file") {
      out.skipped++;
      continue;
    }
    const np: NewProduct = {
      name: r.nameVi,
      label: r.variantLabel,
      nameOrigin: r.nameOrigin,
      brand: r.brand,
      categoryCode: r.categoryCode,
      uom: r.uom,
      weightG: r.weightG,
      janCode: r.janCode,
      refCostJpy: r.refCostJpy,
      aliases: r.aliases,
    };
    try {
      const key = normKey(r.nameVi);
      const pid = productIds.get(key);
      if (pid) {
        await addVariant(supabase, pid, np);
        out.variantsCreated++;
      } else {
        const brandId = r.brand ? await ensureBrand(supabase, r.brand, brandCache) : null;
        const { data: cat } = await supabase.from("categories").select("id").eq("code", r.categoryCode).maybeSingle();
        const { data, error } = await supabase
          .from("products")
          .insert({
            sku: "",
            name_vi: r.nameVi.trim(),
            name_origin: r.nameOrigin,
            brand_id: brandId,
            category_id: cat?.id ?? null,
            uom: r.uom,
          })
          .select("id")
          .single();
        if (error) throw error;
        productIds.set(key, data.id);
        await addVariant(supabase, data.id, np);
        out.productsCreated++;
        out.variantsCreated++;
      }
    } catch (e) {
      out.skipped++;
      out.errors.push(ctx.t("settings.import.service.productRowFailed", { row: r.row, name: r.nameVi, error: errMsg(e, ctx) }));
    }
  }
}
