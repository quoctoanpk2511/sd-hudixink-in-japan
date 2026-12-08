import { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";
import { formatDateTimeVN, formatSettingValue, SETTING_LABELS } from "../settings-meta";

export type HistoryRow = {
  id: number;
  key: string;
  old_value: unknown;
  new_value: unknown;
  changed_at: string;
  who: string | null;
};

export function HistoryTable({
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
  if (rows.length === 0) {
    return <p className="px-5 pb-5 text-sm text-ink-muted">Chưa có thay đổi nào được ghi lại.</p>;
  }
  return (
    <Table caption={caption} wrapperClassName="rounded-none border-0 border-t shadow-none">
      <THead>
        <tr>
          <THeadCell>Lúc</THeadCell>
          <THeadCell>Người sửa</THeadCell>
          {showKey ? <THeadCell>Cài đặt</THeadCell> : null}
          <THeadCell>Cũ → mới</THeadCell>
        </tr>
      </THead>
      <TBody>
        {rows.map((r) => (
          <TRow key={r.id}>
            <TCell className="whitespace-nowrap tabular-nums">{formatDateTimeVN(r.changed_at)}</TCell>
            <TCell>{r.who ?? "Hệ thống"}</TCell>
            {showKey ? <TCell>{SETTING_LABELS[r.key] ?? r.key}</TCell> : null}
            <TCell className="whitespace-nowrap">
              <span className="text-ink-muted">
                {r.old_value == null ? "—" : formatSettingValue(r.key, r.old_value, carrierNames)}
              </span>
              <span aria-hidden="true" className="mx-2 text-shu">
                →
              </span>
              <span className="sr-only">đổi thành</span>
              <span className="font-medium">{formatSettingValue(r.key, r.new_value, carrierNames)}</span>
            </TCell>
          </TRow>
        ))}
      </TBody>
    </Table>
  );
}
