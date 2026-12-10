import type { SupabaseClient } from "@supabase/supabase-js";
import { getT } from "@/i18n/server";
import { can, getCurrentUser } from "@/lib/auth";
import { buildBackupWorkbook, fetchAll, type BackupRow } from "@/lib/excel/backup";
import { BACKUP_RULE } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import { formatDateTimeVN } from "../../settings-meta";
import { BACKUP_TABLES } from "../tables";

/** Tải toàn bộ dữ liệu ra .xlsx. Đọc bằng phiên của người dùng nên RLS vẫn áp dụng. */
export async function GET() {
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  if (!can(user, BACKUP_RULE)) return new Response(t("settings.backup.noPermission"), { status: 403 });

  // Tên bảng động nên không dùng kiểu Database.
  const supabase = (await createClient()) as unknown as SupabaseClient;
  const tables: { name: string; rows: BackupRow[] }[] = [];
  try {
    for (const { name, key, columns } of BACKUP_TABLES) {
      const rows = await fetchAll(name, async (from, to) => {
        let q = supabase.from(name).select(columns ?? "*", { count: "exact" });
        for (const k of key) q = q.order(k);
        const { data, error, count } = await q.range(from, to);
        if (error || count === null) throw new Error(`Backup ${name}: ${error?.message ?? "no count"}`);
        return { rows: (data ?? []) as unknown as BackupRow[], total: count };
      });
      tables.push({ name, rows });
    }
  } catch (e) {
    console.error(e);
    return new Response(t("settings.backup.failed"), { status: 500, headers: { "Cache-Control": "no-store" } });
  }

  const now = new Date().toISOString();
  const buf = await buildBackupWorkbook(tables, {
    title: t("settings.backup.fileTitle"),
    createdLabel: t("settings.backup.createdAt"),
    createdAt: formatDateTimeVN(now),
    tableLabel: t("settings.backup.table"),
    rowsLabel: t("settings.backup.rows"),
  });
  return new Response(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="hudixink-backup-${now.slice(0, 10)}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
