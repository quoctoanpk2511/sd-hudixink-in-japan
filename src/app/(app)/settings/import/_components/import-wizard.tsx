"use client";

import { useRef, useState, useTransition } from "react";
import { CheckCircle2, Download, Loader2, Upload } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useT } from "@/i18n/client";
import { Table, TBody, TCell, THead, THeadCell, TRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { commitImportAction, previewImportAction } from "../actions";
import { validateUpload, type ProductStatus } from "../import-plan";
import type { ImportMode, ImportOutcome, ImportPreview } from "../import-types";

const STATUS_VARIANT: Record<ProductStatus, "matcha" | "indigo" | "neutral" | "yamabuki"> = {
  new_product: "matcha",
  new_variant: "indigo",
  duplicate: "neutral",
  duplicate_in_file: "yamabuki",
};

export function ImportWizard({ canTemplate, canOrder }: { canTemplate: boolean; canOrder: boolean }) {
  const t = useT();
  const formRef = useRef<HTMLFormElement>(null);
  const [mode, setMode] = useState<ImportMode>(canTemplate ? "template" : "legacy");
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
    const check = validateUpload(file instanceof File ? file : null, t);
    if (!check.ok) {
      setError(check.error);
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
    (preview.newProducts + preview.newVariants > 0 ||
      preview.orders.length > 0 ||
      preview.customersToCreate.length > 0 ||
      preview.customersNew + preview.customersUpdated > 0 ||
      preview.vendorsNew > 0);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>{t("settings.import.wizard.step1")}</CardTitle>
          <CardDescription>{t("settings.import.wizard.step1Desc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form ref={formRef} onSubmit={(e) => e.preventDefault()} className="space-y-5" noValidate>
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="sr-only">{t("settings.import.wizard.modeLegend")}</legend>
              {(
                [
                  { value: "template", title: t("settings.import.wizard.modeTemplate"), desc: t("settings.import.wizard.modeTemplateDesc"), ok: canTemplate },
                  { value: "legacy", title: t("settings.import.wizard.modeLegacy"), desc: t("settings.import.wizard.modeLegacyDesc"), ok: canOrder },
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
                <span className="min-w-0 flex-1 truncate">{fileName ?? t("settings.import.wizard.chooseFile")}</span>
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
                  {t("settings.import.wizard.downloadTemplate")}
                </a>
              ) : null}
              <Button onClick={onPreview} disabled={pending || !fileName} aria-busy={pending}>
                {pending && !preview ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
                {t("settings.import.wizard.preview")}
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
  const t = useT();
  const legacy = preview.mode === "legacy";
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("settings.import.wizard.step2")}{preview.batchLabel ? ` (${preview.batchLabel})` : ""}</CardTitle>
        <CardDescription>{t("settings.import.wizard.step2Desc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {!legacy ? (
            <>
              <Count label={t("settings.import.wizard.customersNew")} value={preview.customersNew} />
              <Count label={t("settings.import.wizard.customersUpdated")} value={preview.customersUpdated} />
              <Count label={t("settings.import.wizard.vendorsNew")} value={preview.vendorsNew} />
              <Count label={t("settings.import.wizard.newProducts")} value={preview.newProducts} />
              <Count label={t("settings.import.wizard.newVariants")} value={preview.newVariants} />
              <Count label={t("settings.import.wizard.duplicates")} value={preview.duplicateProducts} />
            </>
          ) : (
            <Count label={t("settings.import.wizard.productsToCreate")} value={preview.legacyProducts.filter((p) => !p.matchedName).length} />
          )}
          <Count label={t("settings.import.wizard.customersToCreate")} value={preview.customersToCreate.length} />
          <Count label={t("settings.import.wizard.ordersToCreate")} value={preview.orders.length} />
          <Count label={t("settings.import.wizard.orderItems")} value={preview.orderLineCount} />
          <Count label={t("settings.import.wizard.errorRows")} value={preview.errors.length} />
        </div>

        {preview.notes.map((n) => (
          <Alert key={n} variant="info">
            {n}
          </Alert>
        ))}

        {preview.errors.length > 0 ? (
          <section aria-labelledby="imp-errors" className="space-y-2">
            <h3 id="imp-errors" className="text-sm font-semibold text-shu-ink">
              {t("settings.import.wizard.errorsHeading")}
            </h3>
            <Table caption={t("settings.import.wizard.errorsCaption")}>
              <THead>
                <tr>
                  <THeadCell>{t("settings.import.wizard.colSheet")}</THeadCell>
                  <THeadCell>{t("settings.import.wizard.colRow")}</THeadCell>
                  <THeadCell>{t("settings.import.wizard.colError")}</THeadCell>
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
              {t("settings.import.wizard.productsHeading")}
            </h3>
            <Table caption={t("settings.import.wizard.productsCaption")}>
              <THead>
                <tr>
                  <THeadCell>{t("settings.import.wizard.colRow")}</THeadCell>
                  <THeadCell>{t("settings.import.wizard.colName")}</THeadCell>
                  <THeadCell>{t("settings.import.wizard.colVariant")}</THeadCell>
                  <THeadCell>{t("settings.import.wizard.colResult")}</THeadCell>
                </tr>
              </THead>
              <TBody>
                {preview.products.slice(0, 200).map((p) => (
                  <TRow key={p.row}>
                    <TCell align="right">{p.row}</TCell>
                    <TCell>{p.name}</TCell>
                    <TCell>{p.variant}</TCell>
                    <TCell>
                      <Badge variant={STATUS_VARIANT[p.status]}>{t(`settings.import.status.${p.status}`)}</Badge>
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
              {t("settings.import.wizard.legacyHeading")}
            </h3>
            <Table caption={t("settings.import.wizard.legacyCaption")}>
              <THead>
                <tr>
                  <THeadCell>{t("settings.import.wizard.colReportName")}</THeadCell>
                  <THeadCell>{t("settings.import.wizard.colResult")}</THeadCell>
                </tr>
              </THead>
              <TBody>
                {preview.legacyProducts.slice(0, 200).map((p) => (
                  <TRow key={p.name}>
                    <TCell>{p.name}</TCell>
                    <TCell>
                      {p.matchedName ? (
                        <Badge variant="indigo">{t("settings.import.wizard.matched", { name: p.matchedName })}</Badge>
                      ) : (
                        <Badge variant="matcha">{t("settings.import.wizard.createNew")}</Badge>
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
              {t("settings.import.wizard.ordersHeading")}
            </h3>
            <Table caption={t("settings.import.wizard.ordersCaption")}>
              <THead>
                <tr>
                  <THeadCell>{t("settings.import.wizard.colCustomer")}</THeadCell>
                  {!legacy ? <THeadCell>{t("settings.import.wizard.colOwner")}</THeadCell> : null}
                  <THeadCell>{t("settings.import.wizard.colDate")}</THeadCell>
                  <THeadCell align="right">{t("settings.import.wizard.colItems")}</THeadCell>
                  <THeadCell>{t("settings.import.wizard.colNote")}</THeadCell>
                </tr>
              </THead>
              <TBody>
                {preview.orders.slice(0, 200).map((o, i) => (
                  <TRow key={i}>
                    <TCell>{o.customer}</TCell>
                    {!legacy ? <TCell>{o.owner ?? t("settings.import.wizard.ownerSelf")}</TCell> : null}
                    <TCell>{o.date ?? t("settings.import.wizard.today")}</TCell>
                    <TCell align="right">{o.lineCount}</TCell>
                    <TCell className="space-x-2">
                      {o.isNewCustomer ? <Badge variant="matcha">{t("settings.import.wizard.newCustomer")}</Badge> : null}
                      {o.reviewCount > 0 ? <Badge variant="yamabuki">{t("settings.import.wizard.needsReview", { n: o.reviewCount })}</Badge> : null}
                    </TCell>
                  </TRow>
                ))}
              </TBody>
            </Table>
          </section>
        ) : null}

        <div className="flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-muted">
            {hasWork ? t("settings.import.wizard.irreversible") : t("settings.import.wizard.nothing")}
          </p>
          <Button onClick={onCommit} disabled={pending || !hasWork} aria-busy={pending}>
            {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : <CheckCircle2 aria-hidden="true" />}
            {pending ? t("settings.import.wizard.committing") : t("settings.import.wizard.commit")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function OutcomeCard({ outcome }: { outcome: ImportOutcome }) {
  const t = useT();
  const failed = outcome.errors.length > 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("settings.import.wizard.step3")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Alert variant={failed ? "warning" : "success"}>
          {failed ? t("settings.import.wizard.doneWithErrors") : t("settings.import.wizard.done")}
        </Alert>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Count label={t("settings.import.wizard.customersCreated")} value={outcome.customersCreated} />
          <Count label={t("settings.import.wizard.customersUpdatedDone")} value={outcome.customersUpdated} />
          <Count label={t("settings.import.wizard.vendorsCreated")} value={outcome.vendorsCreated} />
          <Count label={t("settings.import.wizard.productsCreated")} value={outcome.productsCreated} />
          <Count label={t("settings.import.wizard.variantsCreated")} value={outcome.variantsCreated} />
          <Count label={t("settings.import.wizard.ordersCreated")} value={outcome.ordersCreated} />
          <Count label={t("settings.import.wizard.itemsCreated")} value={outcome.linesCreated} />
          <Count label={t("settings.import.wizard.skipped")} value={outcome.skipped} />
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
