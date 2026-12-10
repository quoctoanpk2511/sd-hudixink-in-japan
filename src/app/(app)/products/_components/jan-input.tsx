"use client";

import { useRef, type InputHTMLAttributes } from "react";
import { BarcodeScanButton } from "@/components/data/barcode-scanner";
import { Input } from "@/components/ui/input";

/** Ô mã JAN có nút quét bằng camera. Nhận id / aria-* từ <Field>. */
export function JanInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex gap-2">
      <Input ref={input} inputMode="numeric" maxLength={20} {...props} />
      <BarcodeScanButton
        onScan={(code) => {
          if (input.current) input.current.value = code;
        }}
      />
    </div>
  );
}
