"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/lib/action-result";

export type EntityActionState = {
  result: ActionResult<unknown> | null;
  /** Giá trị người dùng vừa gửi, để form không bị React 19 reset về giá trị cũ khi có lỗi. */
  values: Record<string, string[]>;
};

const INITIAL: EntityActionState = { result: null, values: {} };

/**
 * Bọc Server Action (nhận FormData, trả ActionResult) cho form dùng useActionState.
 * Trả về helper: `val` (giá trị hiện tại của field), `checked`, `error` (lỗi theo field).
 */
export function useEntityAction(
  action: (fd: FormData) => Promise<ActionResult<unknown>>,
  options: { resetOnSuccess?: boolean } = {},
) {
  const [state, formAction] = useActionState<EntityActionState, FormData>(async (_prev, fd) => {
    const result = await action(fd);
    const values: Record<string, string[]> = {};
    for (const [key, value] of fd.entries()) {
      if (typeof value === "string") (values[key] ??= []).push(value);
    }
    return { result, values };
  }, INITIAL);

  const submitted = state.result !== null && !(options.resetOnSuccess && state.result.ok);
  return {
    formAction,
    result: state.result,
    val: (name: string, initial: string | number | null | undefined) =>
      submitted && name in state.values ? (state.values[name]?.[state.values[name].length - 1] ?? "") : (initial ?? ""),
    checked: (name: string, initial: boolean) =>
      submitted ? (state.values[name] ?? []).some((v) => v === "on" || v === "true") : initial,
    list: (name: string, initial: readonly string[]) => (submitted ? (state.values[name] ?? []) : initial),
    error: (name: string) =>
      state.result && !state.result.ok ? state.result.fieldErrors?.[name] : undefined,
  };
}
