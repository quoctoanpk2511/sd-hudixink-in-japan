import { can, getCurrentUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { buildImportTemplate } from "@/lib/excel/template";
import { createClient } from "@/lib/supabase/server";

/** Tải file Excel mẫu. Cần một trong các quyền nhập: sản phẩm, đơn hàng, khách hàng, nhà cung cấp. */
export async function GET() {
  const user = await getCurrentUser();
  const allowed =
    can(user, "product.write") ||
    (can(user, "order.create") && can(user, "customer.write")) ||
    can(user, "customer.write") ||
    can(user, "vendor.write");
  if (!allowed) return new Response((await getT())("settings.import.noPermission"), { status: 403 });

  // Cột "Giá vốn tham khảo" ghi theo tiền tệ giá mua hiện hành (mặc định VND).
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("value").eq("key", "purchase_currency").maybeSingle();
  const buf = await buildImportTemplate({ costCurrency: data?.value === "JPY" ? "JPY" : "VND" });
  return new Response(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="mau-nhap-du-lieu.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
