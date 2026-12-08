"use client";

import { useState, type ReactNode } from "react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

/** Nút mở hộp thoại; nội dung (form render từ server) truyền qua children. */
export function DialogButton({
  label,
  title,
  description,
  icon,
  variant = "outline",
  size,
  closeText = "Đóng",
  children,
}: {
  label: string;
  title: string;
  description?: string;
  icon?: ReactNode;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  closeText?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)}>
        {icon}
        {label}
      </Button>
      <Dialog
        open={open}
        onClose={close}
        title={title}
        description={description}
        footer={
          <Button variant="outline" onClick={close}>
            {closeText}
          </Button>
        }
      >
        {children}
      </Dialog>
    </>
  );
}
