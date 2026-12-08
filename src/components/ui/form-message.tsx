import { Alert } from "./alert";

export type FormResult = { ok: true; message?: string } | { ok: false; error: string };

/** Hiển thị kết quả Server Action (ActionResult tương thích). Không render gì khi `result` rỗng. */
export function FormMessage({
  result,
  successFallback = "Đã lưu.",
  className,
}: {
  result: FormResult | null | undefined;
  successFallback?: string;
  className?: string;
}) {
  if (!result) return null;
  return result.ok ? (
    <Alert variant="success" className={className}>
      {result.message ?? successFallback}
    </Alert>
  ) : (
    <Alert variant="error" className={className}>
      {result.error}
    </Alert>
  );
}
