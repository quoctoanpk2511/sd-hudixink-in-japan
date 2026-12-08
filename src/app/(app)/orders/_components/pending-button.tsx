import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";

/** Nút gửi cho form dùng useServerForm (useFormStatus không hoạt động với onSubmit). */
export function PendingButton({
  pending,
  pendingLabel,
  children,
  disabled,
  type = "submit",
  ...props
}: ButtonProps & { pending: boolean; pendingLabel?: string }) {
  return (
    <Button type={type} disabled={disabled || pending} aria-busy={pending} {...props}>
      {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
      {pending ? (pendingLabel ?? children) : children}
    </Button>
  );
}
