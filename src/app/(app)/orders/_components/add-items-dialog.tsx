"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { addItemsAction } from "../actions";
import { ActionDialog } from "./action-dialog";
import { OrderItemsEditor } from "./items-editor";

export function AddItemsDialog({ orderId }: { orderId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus aria-hidden="true" />
        Thêm dòng
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Thêm dòng hàng"
        description="Gõ lời khách và chọn sản phẩm gợi ý, hoặc dán tin nhắn để tách dòng. Chưa khớp thì dòng được gắn “Cần xác nhận”."
        action={addItemsAction}
        submitLabel="Thêm vào đơn"
        pendingLabel="Đang thêm…"
      >
        {() => (
          <>
            <input type="hidden" name="orderId" value={orderId} />
            <OrderItemsEditor />
          </>
        )}
      </ActionDialog>
    </>
  );
}
