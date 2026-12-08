"use client";

import { useActionState, useRef } from "react";
import { Field } from "@/components/ui/field";
import { FormMessage } from "@/components/ui/form-message";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionResult } from "@/lib/action-result";
import { createRoleAction } from "../actions";

export function CreateRoleForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action] = useActionState<ActionResult | null, FormData>(async (prev, fd) => {
    const res = await createRoleAction(prev, fd);
    if (res.ok) formRef.current?.reset();
    return res;
  }, null);
  const err = (k: string) => (state && !state.ok ? state.fieldErrors?.[k] : undefined);

  return (
    <form ref={formRef} action={action} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Mã vai trò" required hint="Chữ thường, số, dấu gạch dưới. Không đổi được sau này." error={err("code")}>
          <Input name="code" placeholder="vd. kho_vn" autoComplete="off" />
        </Field>
        <Field label="Tên hiển thị" required error={err("name")}>
          <Input name="name" autoComplete="off" />
        </Field>
        <Field label="Mô tả" error={err("description")}>
          <Input name="description" autoComplete="off" />
        </Field>
      </div>
      <FormMessage result={state} successFallback="Đã tạo vai trò." />
      <SubmitButton pendingLabel="Đang tạo…">Tạo vai trò</SubmitButton>
    </form>
  );
}
