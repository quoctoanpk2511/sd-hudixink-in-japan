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
      <Button variant="ghost" size="sm" onClick={() => setEditOpen(true)} aria-label={`Sửa ${user.fullName || user.email}`}>
        <Pencil aria-hidden="true" />
        Sửa
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setPwOpen(true)} aria-label={`Đặt lại mật khẩu cho ${user.fullName || user.email}`}>
        <KeyRound aria-hidden="true" />
        Mật khẩu
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={toggleActive}
        disabled={togglePending || (user.isSelf && user.isActive)}
        aria-label={`${user.isActive ? "Khoá" : "Mở khoá"} tài khoản ${user.fullName || user.email}`}
        title={user.isSelf && user.isActive ? "Không thể tự khoá chính mình" : undefined}
      >
        {user.isActive ? <Lock aria-hidden="true" /> : <LockOpen aria-hidden="true" />}
        {user.isActive ? "Khoá" : "Mở khoá"}
      </Button>
      {toggleError ? (
        <Alert variant="error" className="w-full text-left">
          {toggleError}
        </Alert>
      ) : null}

      <Dialog open={editOpen} onClose={() => setEditOpen(false)} title="Sửa người dùng" description={user.email}>
        <form action={editAction} className="space-y-4" noValidate>
          <input type="hidden" name="userId" value={user.id} />
          <Field label="Họ tên" required error={err("fullName")}>
            <Input name="fullName" defaultValue={user.fullName} />
          </Field>
          <Field label="Khu vực" error={err("region")}>
            <Select name="region" defaultValue={user.region ?? ""}>
              <option value="">Không xác định</option>
              <option value="JP">Nhật Bản (JP)</option>
              <option value="VN">Việt Nam (VN)</option>
            </Select>
          </Field>
          <fieldset>
            <legend className="text-sm font-medium">Vai trò</legend>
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
              Huỷ
            </Button>
            <SubmitButton pendingLabel="Đang lưu…">Lưu</SubmitButton>
          </div>
        </form>
      </Dialog>

      <Dialog open={pwOpen} onClose={() => setPwOpen(false)} title="Đặt lại mật khẩu" description={user.email}>
        <form action={pwAction} className="space-y-4" noValidate>
          <input type="hidden" name="userId" value={user.id} />
          <Field label="Mật khẩu mới" required hint="Tối thiểu 8 ký tự." error={pwState && !pwState.ok ? pwState.fieldErrors?.password : undefined}>
            <Input name="password" type="text" autoComplete="new-password" />
          </Field>
          <FormMessage result={pwState && !pwState.ok ? pwState : null} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPwOpen(false)}>
              Huỷ
            </Button>
            <SubmitButton pendingLabel="Đang lưu…">Đặt lại</SubmitButton>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
