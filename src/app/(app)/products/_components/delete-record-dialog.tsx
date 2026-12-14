"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useT } from "@/i18n/client";
import type { ActionResult } from "@/lib/action-result";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ActionDialog } from "../../orders/_components/action-dialog";

/**
 * Nút + hộp xác nhận "Xoá hẳn" dữ liệu gốc (sản phẩm, khách hàng, người bán, vận chuyển).
 * Server Action tự kiểm tra quyền và chuyển về danh sách khi thành công; lỗi (đang có chứng từ dùng…) hiện ngay trong hộp.
 */
export function DeleteRecordDialog({
  id,
  title,
  warning,
  action,
}: {
  id: string;
  title: string;
  warning: string;
  action: (fd: FormData) => Promise<ActionResult>;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}>
        <Trash2 aria-hidden="true" />
        {t("masterData.shared.delete.button")}
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        action={action}
        submitLabel={t("masterData.shared.delete.submit")}
        pendingLabel={t("masterData.shared.delete.pending")}
        danger
      >
        {() => (
          <>
            <input type="hidden" name="id" value={id} />
            <Alert variant="warning">{warning}</Alert>
          </>
        )}
      </ActionDialog>
    </>
  );
}
