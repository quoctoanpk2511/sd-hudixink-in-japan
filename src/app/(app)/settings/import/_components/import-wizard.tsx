"use client";

import { useRef, useState, useTransition } from "react";
import { CheckCircle2, Download, Loader2, Upload } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { commitImportAction, previewImportAction } from "../actions";
import { MAX_UPLOAD_BYTES, type ProductStatus } from "../import-plan";
import type { ImportMode, ImportOutcome, ImportPreview } from "../import-types";

const STATUS_LABEL: Record<ProductStatus, { label: string; variant: "matcha" | "indigo" | "neutral" | "yamabuki" }> = {
  new_product: { label: "Sản phẩm mới", variant: "matcha" },
  new_variant: { label: "Biến thể mới", variant: "indigo" },
  duplicate: { label: "Đã có, bỏ qua", variant: "neutral" },
  duplicate_in_file: { label: "Trùng trong file", variant: "yamabuki" },
};

export function ImportWizard({ canProduct, canOrder }: { canProduct: boolean; canOrder: boolean }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [mode, setMode] = useState<ImportMode>(canProduct ? "template" : "legacy");
  const [fileName, setFileName] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function resetResults() {
    setPreview(null);
    setOutcome(null);
    setError(null);
  }

  function buildForm(): FormData | null {
    const form = formRef.current;
    if (!form) return null;
    const fd = new FormData(form);
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError("Vui lòng chọn file Excel (.xlsx).");
      return null;
    }
    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      setError("Chỉ nhận file .xlsx.");
      return null;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("File quá lớn (tối đa 5 MB).");
      return null;
    }
    return fd;
  }

  function onPreview() {
    resetResults();
    const fd = buildForm();
    if (!fd) return;
    startTransition(async () => {
      const res = await previewImportAction(fd);
      if (res.ok) setPreview(res.data);
      else setError(res.error);
    });
  }

  function onCommit() {
    setError(null);
    const fd = buildForm();
    if (!fd) return;
    startTransition(async () => {
      const res = await commitImportAction(fd);
      if (res.ok) {
        setOutcome(res.data);
        setPreview(null);
      } else setError(res.error);
    });
  }

  const hasWork =
    preview &&
    (preview.newProducts + preview.newVariants > 0 || preview.orders.length > 0 || preview.customersToCreate.length > 0);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>1. Chọn cách nhập · 方法</CardTitle>
          <CardDescription>Tải file mẫu, điền dữ liệu rồi tải lên; hoặc nhập từ báo cáo đợt cũ.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form ref={formRef} onSubmit={(e) => e.preventDefault()} className="space-y-5" noValidate>
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="sr-only">Chế độ nhập</legend>
              {(
                [
                  { value: "template", title: "Theo file mẫu", desc: "Sheet San_pham và Don_hang.", ok: canProduct || canOrder },
                  { value: "legacy", title: "Báo cáo đợt cũ", desc: "Sheet \"Báo Cáo Đợt N\": khách, sản phẩm, dòng đơn.", ok: canOrder },
                ] as const
              ).map((o) => (
                <label
                  key={o.value}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-start gap-3 rounded-md border bg-card p-4 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary",
                    mode === o.value ? "border-primary bg-primary-soft/40" : "border-line-strong hover:bg-surface",
                    !o.ok && "cursor-not-allowed opacity-50",
                  )}
                >
                  <input
                    type="radio"
                    name="mode"
                    value={o.value}
                    checked={mode === o.value}
                    disabled={!o.ok}
                    onChange={() => {
                      setMode(o.value);
                      resetResults();
                    }}
                    className="mt-1 size-4 accent-[var(--color-primary)]"
                  />
                  <span>
                    <span className="block text-sm font-semibold">{o.title}</span>
                    <span className="block text-sm text-ink-muted">{o.desc}</span>
                  </span>
                </label>
              ))}
            </fieldset>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="flex min-h-11 flex-1 cursor-pointer items-center gap-3 rounded-md border border-dashed border-line-strong bg-surface/50 px-4 py-2 text-sm hover:bg-surface has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary">
                <Upload aria-hidden="true" className="size-4 shrink-0 text-ink-muted" />
                <span className="min-w-0 flex-1 truncate">{fileName ?? "Chọn file .xlsx (tối đa 5 MB)"}</span>
                <input
                  type="file"
                  name="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="sr-only"
                  onChange={(e) => {
                    setFileName(e.target.files?.[0]?.name ?? null);
                    resetResults();
                  }}
                />
              </label>
              {mode === "template" ? (
                <a href="/settings/import/template" download className={buttonVariants({ variant: "outline" })}>
                  <Download aria-hidden="true" />
                  Tải file mẫu
                </a>
              ) : null}
              <Button onClick={onPreview} disabled={pending || !fileName} aria-busy={pending}>
                {pending && !preview ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
                Xem trước
              </Button>
            </div>
          </form>
          {error ? <Alert variant="error">{error}</Alert> : null}
        </CardContent>
      </Card>

      {preview ? (
        <PreviewCard preview={preview} hasWork={Boolean(hasWork)} pending={pending} onCommit={onCommit} />
      ) : null}
      {outcome ? <OutcomeCard outcome={outcome} /> : null}
    </div>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-line bg-card px-4 py-3">
      <p className="font-serif text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-ink-muted">{label}</p>
    </div>
  );
}

function PreviewCard({
  preview,
  hasWork,
  pending,
  onCommit,
}: {
  preview: ImportPreview;
  hasWork: boolean;
  pending: boolean;
  onCommit: () => void;
}) {
  const legacy = preview.mode === "legacy";
  return (
    <Card>
      <CardHeader>
        <CardTitle>2. Xem trước · 確認{preview.batchLabel ? ` (${preview.batchLabel})` : ""}</CardTitle>
        <CardDescription>Chưa có gì được ghi vào hệ thống. Kiểm tra rồi bấm xác nhận.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {!legacy ? (
            <>
              <Count label="Sản phẩm mới" value={preview.newProducts} />
              <Count label="Biến thể mới" value={preview.newVariants} />
              <Count label="Trùng / bỏ qua" value={preview.duplicateProducts} />
            </>
          ) : (
            <Count label="Sản phẩm sẽ tạo" value={preview.legacyProducts.filter((p) => !p.matchedName).length} />
          )}
          <Count label="Khách sẽ tạo" value={preview.customersToCreate.length} />
          <Count label="Đơn sẽ tạo" value={preview.orders.length} />
          <Count label="Dòng đơn" value={preview.orderLineCount} />
          <Count label="Dòng lỗi" value={preview.errors.length} />
        </div>

        {preview.notes.map((n) => (
          <Alert key={n} variant="info">
            {n}
          </Alert>
        ))}

        {preview.errors.length > 0 ? (
          <section aria-labelledby="imp-errors" className="space-y-2">
            <h3 id="imp-errors" className="text-sm font-semibold text-shu-ink">
              Dòng lỗi (sẽ bị bỏ qua)
            </h3>
            <Table caption="Dòng lỗi trong file">
              <THead>
                <tr>
                  <THeadCell>Sheet</THeadCell>
                  <THeadCell>Dòng</THeadCell>
                  <THeadCell>Lỗi</THeadCell>
                </tr>
              </THead>
              <TBody>
                {preview.errors.slice(0, 100).map((e, i) => (
                  <TRow key={i}>
                    <TCell>{e.sheet || "—"}</TCell>
                    <TCell align="right">{e.row || "—"}</TCell>
                    <TCell className="whitespace-normal">{e.message}</TCell>
                  </TRow>
                ))}
              </TBody>
            </Table>
          </section>
        ) : null}

        {preview.products.length > 0 ? (
          <section aria-labelledby="imp-products" className="space-y-2">
            <h3 id="imp-products" className="text-sm font-semibold">
              Sản phẩm
            </h3>
            <Table caption="Sản phẩm trong file">
              <THead>
                <tr>
                  <THeadCell>Dòng</THeadCell>
                  <THeadCell>Tên</THeadCell>
                  <THeadCell>Biến thể</THeadCell>
                  <THeadCell>Kết quả</THeadCell>
                </tr>
              </THead>
              <TBody>
                {preview.products.slice(0, 200).map((p) => (
                  <TRow key={p.row}>
                    <TCell align="right">{p.row}</TCell>
                    <TCell>{p.name}</TCell>
                    <TCell>{p.variant}</TCell>
                    <TCell>
                      <Badge variant={STATUS_LABEL[p.status].variant}>{STATUS_LABEL[p.status].label}</Badge>
                      {p.reason ? <span className="ml-2 text-xs text-ink-muted">{p.reason}</span> : null}
                    </TCell>
                  </TRow>
                ))}
              </TBody>
            </Table>
          </section>
        ) : null}

        {legacy && preview.legacyProducts.length > 0 ? (
          <section aria-labelledby="imp-legacy-products" className="space-y-2">
            <h3 id="imp-legacy-products" className="text-sm font-semibold">
              Sản phẩm đối chiếu
            </h3>
            <Table caption="Sản phẩm đối chiếu trong báo cáo">
              <THead>
                <tr>
                  <THeadCell>Tên trong báo cáo</THeadCell>
                  <THeadCell>Kết quả</THeadCell>
                </tr>
              </THead>
              <TBody>
                {preview.legacyProducts.slice(0, 200).map((p) => (
                  <TRow key={p.name}>
                    <TCell>{p.name}</TCell>
                    <TCell>
                      {p.matchedName ? (
                        <Badge variant="indigo">Khớp: {p.matchedName}</Badge>
                      ) : (
                        <Badge variant="matcha">Tạo sản phẩm mới</Badge>
                      )}
                    </TCell>
                  </TRow>
                ))}
              </TBody>
            </Table>
          </section>
        ) : null}

        {preview.orders.length > 0 ? (
          <section aria-labelledby="imp-orders" className="space-y-2">
            <h3 id="imp-orders" className="text-sm font-semibold">
              Đơn hàng
            </h3>
            <Table caption="Đơn hàng sẽ tạo">
              <THead>
                <tr>
                  <THeadCell>Khách</THeadCell>
                  <THeadCell>Ngày</THeadCell>
                  <THeadCell align="right">Số dòng</THeadCell>
                  <THeadCell>Ghi chú</THeadCell>
                </tr>
              </THead>
              <TBody>
                {preview.orders.slice(0, 200).map((o, i) => (
                  <TRow key={i}>
                    <TCell>{o.customer}</TCell>
                    <TCell>{o.date ?? "Hôm nay"}</TCell>
                    <TCell align="right">{o.lineCount}</TCell>
                    <TCell className="space-x-2">
                      {o.isNewCustomer ? <Badge variant="matcha">Khách mới</Badge> : null}
                      {o.reviewCount > 0 ? <Badge variant="yamabuki">{o.reviewCount} dòng cần xác nhận</Badge> : null}
                    </TCell>
                  </TRow>
                ))}
              </TBody>
            </Table>
          </section>
        ) : null}

        <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-muted">
            {hasWork ? "Việc nhập không thể hoàn tác hàng loạt." : "Không có gì để nhập."}
          </p>
          <Button onClick={onCommit} disabled={pending || !hasWork} aria-busy={pending}>
            {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <CheckCircle2 aria-hidden="true" />}
            {pending ? "Đang nhập…" : "Xác nhận nhập"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function OutcomeCard({ outcome }: { outcome: ImportOutcome }) {
  const failed = outcome.errors.length > 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>3. Kết quả · 結果</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert variant={failed ? "warning" : "success"}>
          {failed ? "Đã nhập xong nhưng có lỗi ở một số mục (xem bên dưới)." : "Đã nhập xong."}
        </Alert>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Count label="Khách đã tạo" value={outcome.customersCreated} />
          <Count label="Sản phẩm đã tạo" value={outcome.productsCreated} />
          <Count label="Biến thể đã tạo" value={outcome.variantsCreated} />
          <Count label="Đơn đã tạo" value={outcome.ordersCreated} />
          <Count label="Dòng đơn đã tạo" value={outcome.linesCreated} />
          <Count label="Bỏ qua" value={outcome.skipped} />
        </div>
        {outcome.notes.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted">
            {outcome.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        ) : null}
        {failed ? (
          <ul className="list-disc space-y-1 pl-5 text-sm text-shu-ink">
            {outcome.errors.slice(0, 50).map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}
