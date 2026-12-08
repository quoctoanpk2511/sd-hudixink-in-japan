"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { updateOrderHeaderAction } from "../actions";
import type { AddressOption } from "../_lib/types";
import { ActionDialog } from "./action-dialog";
import { fieldError } from "./use-server-form";

export function EditHeaderDialog({
  orderId,
  addressId,
  addresses,
  channel,
  depositPct,
  note,
  customerName,
}: {
  orderId: string;
  addressId: string | null;
  addresses: AddressOption[];
  channel: string;
  depositPct: number;
  note: string | null;
  customerName: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Pencil aria-hidden="true" />
        Sửa thông tin
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Sửa thông tin đơn"
        description={`Khách hàng: ${customerName} (không đổi được).`}
        action={updateOrderHeaderAction}
        submitLabel="Lưu"
        pendingLabel="Đang lưu…"
      >
        {(result) => (
          <>
            <input type="hidden" name="orderId" value={orderId} />
            <Field label="Địa chỉ nhận hàng" error={fieldError(result, "addressId")}>
              <Select name="addressId" defaultValue={addressId ?? ""}>
                <option value="">— Chưa chọn địa chỉ —</option>
                {addresses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}: {a.address}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Kênh" error={fieldError(result, "channel")}>
              <Select name="channel" defaultValue={channel}>
                <option value="zalo">Zalo</option>
                <option value="facebook">Facebook</option>
                <option value="direct">Trực tiếp</option>
                <option value="other">Khác</option>
              </Select>
            </Field>
            <Field label="% cọc" error={fieldError(result, "depositPct")}>
              <Input name="depositPct" type="number" inputMode="decimal" min={0} max={100} step="0.01" defaultValue={depositPct} className="text-right tabular-nums" />
            </Field>
            <Field label="Ghi chú" error={fieldError(result, "note")}>
              <Textarea name="note" rows={3} defaultValue={note ?? ""} />
            </Field>
          </>
        )}
      </ActionDialog>
    </>
  );
}
