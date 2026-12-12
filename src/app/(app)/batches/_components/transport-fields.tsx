"use client";

import { useState, type ReactNode } from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useT } from "@/i18n/client";
import { TRANSPORT_MODES, type TransportMode } from "../_lib/meta";

/**
 * Hình thức vận chuyển và các ô đi kèm: qua đơn vị vận chuyển thì chọn đơn vị (+ mã vận đơn),
 * xách tay thì nhập người xách (+ SĐT, chuyến bay). `full` = form sửa, `false` = form tạo.
 */
export function TransportFields({
  carriers,
  batch,
  full = false,
  carrierHint,
}: {
  carriers: { id: string; name: string }[];
  batch?: {
    transport_mode: string;
    carrier_id: string | null;
    tracking_no: string | null;
    courier_name: string | null;
    courier_phone: string | null;
    flight_no: string | null;
  };
  full?: boolean;
  carrierHint?: ReactNode;
}) {
  const t = useT();
  const [mode, setMode] = useState<TransportMode>(batch?.transport_mode === "HAND_CARRY" ? "HAND_CARRY" : "CARRIER");
  return (
    <>
      <Field label={t("batches.transport.label")}>
        <Select name="transportMode" value={mode} onChange={(e) => setMode(e.target.value as TransportMode)}>
          {TRANSPORT_MODES.map((m) => (
            <option key={m} value={m}>
              {t(`enums.transportMode.${m}`)}
            </option>
          ))}
        </Select>
      </Field>
      {mode === "CARRIER" ? (
        <>
          <Field label={t("nav.carriers")} hint={carrierHint}>
            <Select name="carrierId" defaultValue={batch?.carrier_id ?? ""}>
              <option value="">{t("batches.settings.notChosen")}</option>
              {carriers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          {full ? (
            <Field label={t("batches.settings.tracking")} hint={t("batches.settings.trackingHint")}>
              <Input name="trackingNo" defaultValue={batch?.tracking_no ?? ""} maxLength={100} autoComplete="off" />
            </Field>
          ) : null}
        </>
      ) : (
        <>
          <Field label={t("batches.transport.courierName")} hint={t("batches.transport.courierHint")}>
            <Input name="courierName" defaultValue={batch?.courier_name ?? ""} maxLength={200} autoComplete="off" />
          </Field>
          {full ? (
            <>
              <Field label={t("batches.transport.courierPhone")}>
                <Input name="courierPhone" type="tel" defaultValue={batch?.courier_phone ?? ""} maxLength={50} autoComplete="off" />
              </Field>
              <Field label={t("batches.transport.flightNo")}>
                <Input name="flightNo" defaultValue={batch?.flight_no ?? ""} maxLength={50} autoComplete="off" placeholder="VN301" />
              </Field>
            </>
          ) : null}
        </>
      )}
    </>
  );
}
