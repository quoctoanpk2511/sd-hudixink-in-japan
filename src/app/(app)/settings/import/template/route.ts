import { can, getCurrentUser } from "@/lib/auth";
import { getT } from "@/i18n/server";
import { buildImportTemplate } from "@/lib/excel/template";

/** Tải file Excel mẫu. Cần quyền nhập sản phẩm hoặc đơn hàng. */
export async function GET() {
  const user = await getCurrentUser();
  const allowed = can(user, "product.write") || (can(user, "order.create") && can(user, "customer.write"));
  if (!allowed) return new Response((await getT())("settings.import.noPermission"), { status: 403 });

  const buf = await buildImportTemplate();
  return new Response(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="mau-nhap-du-lieu.xlsx"',
      "Cache-Control": "private, no-store",
    },
  });
}
