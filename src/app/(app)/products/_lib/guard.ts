import { requirePermission, type CurrentUser } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action-result";
import type { Permission } from "@/lib/permissions";

/** Kiểm tra quyền trong Server Action và trả ActionResult lỗi (thay vì ném) khi thiếu quyền. */
export function guard(permission: Permission): Promise<ActionResult<CurrentUser>> {
  return runAction(() => requirePermission(permission));
}
