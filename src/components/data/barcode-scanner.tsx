"use client";

import { ScanBarcode } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

type ScanError = "denied" | "unavailable";

/** Nút mở camera sau, đọc mã vạch EAN-13 / EAN-8 (mã JAN) rồi trả về qua `onScan`. */
export function BarcodeScanButton({ onScan, className }: { onScan: (code: string) => void; className?: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="icon" aria-label={t("ui.scan.button")} title={t("ui.scan.button")} onClick={() => setOpen(true)} className={cn(className)}>
        <ScanBarcode aria-hidden="true" />
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t("ui.scan.title")} description={t("ui.scan.hint")}>
        {open ? (
          <Camera
            onCode={(code) => {
              setOpen(false);
              onScan(code);
            }}
          />
        ) : null}
      </Dialog>
    </>
  );
}

function Camera({ onCode }: { onCode: (code: string) => void }) {
  const t = useT();
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<ScanError | null>(null);
  const callback = useRef(onCode);
  useEffect(() => {
    callback.current = onCode;
  });

  useEffect(() => {
    let stopped = false;
    let stop: (() => void) | undefined;
    async function run() {
      try {
        // Chỉ có trên HTTPS / localhost.
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
        // Tải khi cần: thư viện giải mã khá nặng, iOS Safari chưa có sẵn BarcodeDetector.
        const [{ BrowserMultiFormatOneDReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        if (stopped || !video.current) return;
        const reader = new BrowserMultiFormatOneDReader(
          new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8]]]),
        );
        const controls = await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } } }, video.current, (result) => {
          if (!result || stopped) return;
          stopped = true;
          stop?.();
          callback.current(result.getText());
        });
        stop = () => controls.stop();
        // Đã đóng hộp thoại trong lúc chờ cấp quyền: tắt camera ngay.
        if (stopped) stop();
      } catch (e) {
        if (!stopped) setError(e instanceof DOMException && e.name === "NotAllowedError" ? "denied" : "unavailable");
      }
    }
    void run();
    return () => {
      stopped = true;
      stop?.();
    };
  }, []);

  if (error) return <Alert variant="warning">{t(`ui.scan.${error}`)}</Alert>;
  return <video ref={video} muted playsInline className="aspect-4/3 w-full rounded-md bg-ink object-cover" />;
}
