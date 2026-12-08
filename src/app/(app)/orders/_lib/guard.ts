import "server-only";
import { PermissionError, can, getCurrentUser, type CurrentUser } from "@/lib/auth";
import type { Permission } from "@/lib/permissions";

/** Cần ít nhất một trong các quyền. */
export async function requireAnyPermission(perms: readonly Permission[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!can(user, { anyOf: perms })) throw new PermissionError(perms[0]!);
  return user;
}
