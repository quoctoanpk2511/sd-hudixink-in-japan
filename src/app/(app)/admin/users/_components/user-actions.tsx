"use client";

import { useActionState, useState, useTransition } from "react";
import { KeyRound, Lock, LockOpen, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Alert } from "@/components/ui/alert";
import { useT } from "@/i18n/client";
import type { ActionResult } from "@/lib/action-result";
import { resetPasswordAction, setUserActiveAction, updateUserAction } from "../actions";
import type { RoleOption } from "./create-user-form";

export type UserRowData = {
  id: string;
  email: string;
  fullName: string;
  region: string | null;
  isActive: boolean;
  roleCodes: string[];
  isSelf: boolean;
};

export function UserActions({ user, roles }: { user: UserRowData; roles: RoleOption[] }) {
  const t = useT();
  const displayName = user.fullName || user.email;
  const [editOpen, setEditOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [togglePending, startToggle] = useTransition();

  const [editState, editAction] = useActionState<ActionResult | null, FormData>(async (prev, fd) => {
    const res = await updateUserAction(prev, fd);
    if (res.ok) setEditOpen(false);
    return res;
  }, null);
  const [pwState, pwAction] = useActionState<ActionResult | null, FormData>(async (prev, fd) => {
    const res = await resetPasswordAction(prev, fd);
    if (res.ok) setPwOpen(false);
    return res;
  }, null);

  function toggleActive() {
    setToggleError(null);
    const fd = new FormData();
    fd.set("userId", user.id);
    fd.set("isActive", String(!user.isActive));
    startToggle(async () => {
      const res = await setUserActiveAction(fd);
      if (!res.ok) setToggleError(res.error);
    });
  }

  const err = (k: string) => (editState && !editState.ok ? editState.fieldErrors?.[k] : undefined);

  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      <Button variant="ghost" size="sm" onClick={() => setEditOpen(true)} aria-label={t("admin.users.action.editLabel", { name: displayName })}>
        <Pencil aria-hidden="true" />
        {t("admin.users.action.edit")}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setPwOpen(true)} aria-label={t("admin.users.action.passwordLabel", { name: displayName })}>
        <KeyRound aria-hidden="true" />
        {t("admin.users.action.password")}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={toggleActive}
        disabled={togglePending || (user.isSelf && user.isActive)}
        aria-label={t(user.isActive ? "admin.users.action.lockLabel" : "admin.users.action.unlockLabel", { name: displayName })}
        title={user.isSelf && user.isActive ? t("admin.users.action.cannotLockSelf") : undefined}
      >
        {user.isActive ? <Lock aria-hidden="true" /> : <LockOpen aria-hidden="true" />}
        {user.isActive ? t("admin.users.action.lock") : t("admin.users.action.unlock")}
      </Button>
      {toggleError ? (
        <Alert variant="error" className="w-full text-left">
          {toggleError}
        </Alert>
      ) : null}

      <Dialog open={editOpen} onClose={() => setEditOpen(false)} title={t("admin.users.action.editTitle")} description={user.email}>
        <form action={editAction} className="space-y-4" noValidate>
          <input type="hidden" name="userId" value={user.id} />
          <Field label={t("admin.users.form.fullName")} required error={err("fullName")}>
            <Input name="fullName" defaultValue={user.fullName} />
          </Field>
          <Field label={t("admin.users.form.region")} error={err("region")}>
            <Select name="region" defaultValue={user.region ?? ""}>
              <option value="">{t("admin.users.form.regionNone")}</option>
              <option value="JP">{t("admin.users.form.regionJp")}</option>
              <option value="VN">{t("admin.users.form.regionVn")}</option>
            </Select>
          </Field>
          <fieldset>
            <legend className="text-sm font-medium">{t("admin.users.form.roles")}</legend>
            <div className="flex flex-wrap gap-x-6">
              {roles.map((r) => (
                <Checkbox key={r.code} name="roleCodes" value={r.code} label={r.name} defaultChecked={user.roleCodes.includes(r.code)} />
              ))}
            </div>
            {err("roleCodes") ? (
              <p role="alert" className="text-xs font-medium text-shu-ink">
                {err("roleCodes")}
              </p>
            ) : null}
          </fieldset>
          <FormMessage result={editState && !editState.ok ? editState : null} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              {t("common.cancel")}
            </Button>
            <SubmitButton pendingLabel={t("common.saving")}>{t("common.save")}</SubmitButton>
          </div>
        </form>
      </Dialog>

      <Dialog open={pwOpen} onClose={() => setPwOpen(false)} title={t("admin.users.action.resetTitle")} description={user.email}>
        <form action={pwAction} className="space-y-4" noValidate>
          <input type="hidden" name="userId" value={user.id} />
          <Field label={t("admin.users.action.newPassword")} required hint={t("admin.users.action.newPasswordHint")} error={pwState && !pwState.ok ? pwState.fieldErrors?.password : undefined}>
            <Input name="password" type="text" autoComplete="new-password" />
          </Field>
          <FormMessage result={pwState && !pwState.ok ? pwState : null} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPwOpen(false)}>
              {t("common.cancel")}
            </Button>
            <SubmitButton pendingLabel={t("common.saving")}>{t("admin.users.action.reset")}</SubmitButton>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
