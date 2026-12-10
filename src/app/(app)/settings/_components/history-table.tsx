import { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";
import { getT } from "@/i18n/server";
import { formatDateTimeVN, formatSettingValue, settingLabel } from "../settings-meta";

export type HistoryRow = {
  id: number;
  key: string;
  old_value: unknown;
  new_value: unknown;
  changed_at: string;
  who: string | null;
};

export async function HistoryTable({
  rows,
  caption,
  showKey,
  carrierNames,
}: {
  rows: HistoryRow[];
  caption: string;
  showKey?: boolean;
  carrierNames?: ReadonlyMap<string, string>;
}) {
  const t = await getT();
  if (rows.length === 0) {
    return <p className="px-5 pb-5 text-sm text-ink-muted">{t("settings.history.empty")}</p>;
  }
  return (
    <Table caption={caption} wrapperClassName="rounded-none border-0 border-t shadow-none">
      <THead>
        <tr>
          <THeadCell>{t("settings.history.at")}</THeadCell>
          <THeadCell>{t("settings.history.who")}</THeadCell>
          {showKey ? <THeadCell>{t("settings.history.setting")}</THeadCell> : null}
          <THeadCell>{t("settings.history.change")}</THeadCell>
        </tr>
      </THead>
      <TBody>
        {rows.map((r) => (
          <TRow key={r.id}>
            <TCell className="whitespace-nowrap tabular-nums">{formatDateTimeVN(r.changed_at)}</TCell>
            <TCell>{r.who ?? t("settings.history.system")}</TCell>
            {showKey ? <TCell>{settingLabel(r.key, t)}</TCell> : null}
            <TCell className="whitespace-nowrap">
              <span className="text-ink-muted">
                {r.old_value == null ? "—" : formatSettingValue(r.key, r.old_value, t, carrierNames)}
              </span>
              <span aria-hidden="true" className="mx-2 text-shu">
                →
              </span>
              <span className="sr-only">{t("settings.history.changedTo")}</span>
              <span className="font-medium">{formatSettingValue(r.key, r.new_value, t, carrierNames)}</span>
            </TCell>
          </TRow>
        ))}
      </TBody>
    </Table>
  );
}
