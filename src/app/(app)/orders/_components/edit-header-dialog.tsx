"use client";

import { Pencil } from "lucide-react";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { OwnerSelect } from "@/components/data/owner-select";
import type { OwnerOption } from "@/lib/owners";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ORDER_CHANNEL_CODES } from "../_lib/order-logic";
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
  owners,
  ownerId,
  ownerName,
}: {
  orderId: string;
  addressId: string | null;
  addresses: AddressOption[];
  channel: string;
  depositPct: number;
  note: string | null;
  customerName: string;
  owners: OwnerOption[];
  ownerId: string | null;
  ownerName: string | null;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Pencil aria-hidden="true" />
        {t("orders.dialog.editHeader")}
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("orders.dialog.editHeaderTitle")}
        description={t("orders.dialog.editHeaderDescription", { name: customerName })}
        action={updateOrderHeaderAction}
        submitLabel={t("common.save")}
        pendingLabel={t("common.saving")}
      >
        {(result) => (
          <>
            <input type="hidden" name="orderId" value={orderId} />
            <Field label={t("orders.customer.shipTo")} error={fieldError(result, "addressId")}>
              <Select name="addressId" defaultValue={addressId ?? ""}>
                <option value="">{t("orders.customer.noAddressOption")}</option>
                {addresses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}: {a.address}
                  </option>
                ))}
              </Select>
            </Field>
            <OwnerSelect owners={owners} defaultValue={ownerId} currentName={ownerName} error={fieldError(result, "ownerId")} />
            <Field label={t("orders.create.channel")} error={fieldError(result, "channel")}>
              <Select name="channel" defaultValue={channel}>
                {ORDER_CHANNEL_CODES.map((c) => (
                  <option key={c} value={c}>
                    {t(`enums.channel.${c}`)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("orders.create.depositPct")} error={fieldError(result, "depositPct")}>
              <Input name="depositPct" type="number" inputMode="decimal" min={0} max={100} step="0.01" defaultValue={depositPct} className="text-right tabular-nums" />
            </Field>
            <Field label={t("common.note")} error={fieldError(result, "note")}>
              <Textarea name="note" rows={3} defaultValue={note ?? ""} />
            </Field>
          </>
        )}
      </ActionDialog>
    </>
  );
}
