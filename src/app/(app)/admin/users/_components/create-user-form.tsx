"use client";

import { useActionState, useRef } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionResult } from "@/lib/action-result";
import { createUserAction } from "../actions";

export type RoleOption = { code: string; name: string };

export function CreateUserForm({ roles }: { roles: RoleOption[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action] = useActionState<ActionResult | null, FormData>(async (prev, fd) => {
    const res = await createUserAction(prev, fd);
    if (res.ok) formRef.current?.reset();
    return res;
  }, null);
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <form ref={formRef} action={action} className="space-y-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Họ tên" required error={err("fullName")}>
          <Input name="fullName" autoComplete="off" />
        </Field>
        <Field label="Email đăng nhập" required error={err("email")}>
          <Input name="email" type="email" autoComplete="off" />
        </Field>
        <Field label="Mật khẩu tạm" required hint="Tối thiểu 8 ký tự. Người dùng nên đổi sau khi đăng nhập." error={err("password")}>
          <Input name="password" type="text" autoComplete="new-password" />
        </Field>
        <Field label="Khu vực" error={err("region")}>
          <Select name="region" defaultValue="">
            <option value="">Không xác định</option>
            <option value="JP">Nhật Bản (JP)</option>
            <option value="VN">Việt Nam (VN)</option>
          </Select>
        </Field>
      </div>
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">
          Vai trò<span aria-hidden="true" className="ml-0.5 text-shu">*</span>
        </legend>
        <div className="flex flex-wrap gap-x-6">
          {roles.map((r) => (
            <Checkbox key={r.code} name="roleCodes" value={r.code} label={r.name} />
          ))}
        </div>
        {err("roleCodes") ? (
          <p role="alert" className="text-xs font-medium text-shu-ink">
            {err("roleCodes")}
          </p>
        ) : null}
      </fieldset>
      <FormMessage result={state} successFallback="Đã tạo tài khoản." />
      <SubmitButton pendingLabel="Đang tạo…">Tạo tài khoản</SubmitButton>
    </form>
  );
}
