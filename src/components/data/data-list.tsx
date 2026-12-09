import type { Key, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { SelectAllCheckbox } from "./bulk-action-bar";
import { Checkbox } from "@/components/ui/checkbox";

export type DataColumn<T> = {
  key: string;
  header: string;
  /** Renderer của ô. */
  cell: (row: T) => ReactNode;
  align?: "left" | "right";
  /** Trên mobile: cột làm tiêu đề thẻ (không hiện nhãn). Nên chọn đúng 1 cột. */
  primary?: boolean;
  /** Ẩn cột trên mobile. */
  hideOnMobile?: boolean;
  className?: string;
};

/**
 * Danh sách dữ liệu: bảng ở >= 1024px, thẻ xếp dọc ở dưới đó (cùng một DOM, chỉ đổi bằng CSS
 * nên checkbox chọn dòng không bị nhân đôi). Server Component — `cell` là hàm render nên chỉ dùng
 * từ Server Component khác.
 *
 * `selectable` = { name, formId }: thêm cột checkbox `name={name} value={rowKey} form={formId}`;
 * ghép với <BulkActionBar name formId>. `isSelectable(row)` = false thì dòng đó không có checkbox
 * ("Chọn tất cả" cũng bỏ qua), ví dụ dòng đã chuyển khách.
 */
export function DataList<T>({
  columns,
  rows,
  rowKey,
  caption,
  empty,
  selectable,
  className,
}: {
  columns: DataColumn<T>[];
  rows: T[];
  rowKey: (row: T) => Key & string;
  caption: string;
  empty?: ReactNode;
  selectable?: { name?: string; formId?: string; isSelectable?: (row: T) => boolean };
  className?: string;
}) {
  if (rows.length === 0 && empty) return <>{empty}</>;
  const selName = selectable?.name ?? "ids";

  return (
    <div className={cn("lg:overflow-x-auto lg:rounded-lg lg:border lg:border-line lg:bg-card lg:shadow-card", className)}>
      <table className="w-full text-left text-sm max-lg:block lg:min-w-max lg:border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-line-strong bg-surface/60 max-lg:hidden">
          <tr>
            {selectable ? (
              <th scope="col" className="w-12 px-4 py-3">
                <SelectAllCheckbox name={selName} formId={selectable.formId} />
              </th>
            ) : null}
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cn(
                  "px-4 py-3 text-xs font-semibold tracking-wide whitespace-nowrap text-ink-muted",
                  c.align === "right" && "text-right",
                  c.className,
                )}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-lg:flex max-lg:flex-col max-lg:gap-3 lg:divide-y lg:divide-line">
          {rows.map((row) => {
            const id = rowKey(row);
            return (
              <tr
                key={id}
                className={cn(
                  "transition-colors has-[input[name]:checked]:bg-primary-soft/60 lg:hover:bg-surface/50",
                  "max-lg:relative max-lg:block max-lg:rounded-lg max-lg:border max-lg:border-line max-lg:bg-card max-lg:p-4 max-lg:shadow-card",
                )}
              >
                {selectable ? (
                  <td className="lg:w-12 lg:px-4 lg:py-3 max-lg:absolute max-lg:top-1 max-lg:right-1">
                    {selectable.isSelectable && !selectable.isSelectable(row) ? null : (
                      <Checkbox
                        name={selName}
                        value={id}
                        form={selectable.formId}
                        aria-label="Chọn dòng này"
                        className="max-lg:min-h-11 max-lg:min-w-11 max-lg:justify-center"
                      />
                    )}
                  </td>
                ) : null}
                {columns.map((c) => (
                  <td
                    key={c.key}
                    data-label={c.header}
                    className={cn(
                      "lg:px-4 lg:py-3 lg:align-middle",
                      c.align === "right" && "lg:text-right lg:tabular-nums",
                      c.primary
                        ? "max-lg:block max-lg:pr-10 max-lg:pb-2 max-lg:font-medium"
                        : "max-lg:flex max-lg:items-baseline max-lg:justify-between max-lg:gap-4 max-lg:py-1 max-lg:before:shrink-0 max-lg:before:text-xs max-lg:before:text-ink-muted max-lg:before:content-[attr(data-label)]",
                      c.hideOnMobile && "max-lg:hidden",
                      c.className,
                    )}
                  >
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
