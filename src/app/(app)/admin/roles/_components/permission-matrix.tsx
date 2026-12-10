"use client";

import { useState, useTransition } from "react";
import { Loader2, Lock } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { moduleLabel, permissionLabel } from "../../labels";
import { setRolePermissionAction } from "../actions";
import type { ModuleGroup } from "../role-input";

export type MatrixRole = { id: string; code: string; name: string };

export function PermissionMatrix({
  roles,
  groups,
  granted,
}: {
  roles: MatrixRole[];
  groups: ModuleGroup[];
  /** Danh sách "roleId|permissionCode" đang được cấp. */
  granted: string[];
}) {
  const t = useT();
  const [state, setState] = useState(() => new Set(granted));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function toggle(role: MatrixRole, code: string, next: boolean) {
    const key = `${role.id}|${code}`;
    setError(null);
    setBusy(key);
    setState((s) => {
      const n = new Set(s);
      if (next) n.add(key);
      else n.delete(key);
      return n;
    });
    startTransition(async () => {
      const res = await setRolePermissionAction({ roleId: role.id, permissionCode: code, granted: next });
      if (!res.ok) {
        setError(res.error);
        setState((s) => {
          const n = new Set(s);
          if (next) n.delete(key);
          else n.add(key);
          return n;
        });
      }
      setBusy(null);
    });
  }

  return (
    <div className="space-y-3">
      {error ? <Alert variant="error">{error}</Alert> : null}
      <div
        className="w-full overflow-x-auto rounded-lg border border-line bg-card shadow-card"
        role="region"
        aria-label={t("admin.roles.matrixRegion")}
        tabIndex={0}
      >
        <table className="w-full min-w-max border-collapse text-left text-sm">
          <caption className="sr-only">{t("admin.roles.matrixCaption")}</caption>
          <thead className="border-b border-line-strong bg-surface/60">
            <tr>
              <th scope="col" className="sticky left-0 z-10 min-w-56 bg-surface px-4 py-3 text-xs font-semibold text-ink-muted">
                {t("admin.roles.colPermission")}
              </th>
              {roles.map((r) => (
                <th key={r.id} scope="col" className="px-4 py-3 text-center text-xs font-semibold whitespace-nowrap text-ink-muted">
                  {r.name}
                  <span className="block font-mono text-[0.65rem] font-normal opacity-70">{r.code}</span>
                </th>
              ))}
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.module} className="divide-y divide-line border-b border-line last:border-b-0">
              <tr className="bg-surface/40">
                <th
                  scope="colgroup"
                  colSpan={roles.length + 1}
                  className="sticky left-0 px-4 py-2 font-serif text-sm font-semibold text-ink"
                >
                  {moduleLabel(g.module, t)}
                </th>
              </tr>
              {g.permissions.map((p) => (
                <tr key={p.code} className="hover:bg-surface/50">
                  <th scope="row" className="sticky left-0 z-10 bg-card px-4 py-2 text-left font-normal">
                    <span className="block text-ink">{permissionLabel(p.code, p.description, t)}</span>
                    <span className="block font-mono text-[0.7rem] text-ink-muted">{p.code}</span>
                  </th>
                  {roles.map((r) => {
                    const key = `${r.id}|${p.code}`;
                    const locked = r.code === "super_admin";
                    const checked = locked || state.has(key);
                    return (
                      <td key={r.id} className="px-4 py-0 text-center">
                        <label
                          className={cn(
                            "inline-flex size-11 items-center justify-center",
                            locked ? "cursor-not-allowed" : "cursor-pointer",
                          )}
                        >
                          {busy === key ? (
                            <Loader2 aria-hidden="true" className="size-4 animate-spin text-ink-muted" />
                          ) : locked ? (
                            <Lock aria-hidden="true" className="size-4 text-ink-muted" />
                          ) : (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => toggle(r, p.code, e.target.checked)}
                              className="size-5 cursor-pointer accent-[var(--color-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                            />
                          )}
                          <span className="sr-only">
                            {`${r.name}: ${permissionLabel(p.code, p.description, t)}${locked ? ` (${t("admin.roles.cellLocked")})` : ""}, ${checked ? t("admin.roles.cellGranted") : t("admin.roles.cellNotGranted")}`}
                          </span>
                        </label>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}
