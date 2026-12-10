"use client";

import Link from "next/link";
import { ArrowRightLeft, GripVertical } from "lucide-react";
import { useEffect, useOptimistic, useRef, useState, useTransition, type PointerEvent } from "react";
import { useT } from "@/i18n/client";
import { Alert } from "@/components/ui/alert";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { StatusBadge } from "@/components/ui/status-badge";
import { Textarea } from "@/components/ui/textarea";
import { allowedNextStatuses, type ItemStatusCode } from "@/lib/order-status";
import { cn } from "@/lib/utils";
import { setItemsStatusAction } from "../actions";
import { canDrop, type BoardCard } from "../_lib/board";
import { NOTE_REQUIRED_STATUSES, formatQty } from "../_lib/order-logic";
import { ActionDialog } from "./action-dialog";
import { ItemStatusBadge, PriceStatusBadge } from "./badges";
import { fieldError } from "./use-server-form";

const DRAG_THRESHOLD = 6;
const EDGE = 56;

/**
 * Bảng Kanban kéo-thả bằng Pointer Events (chuột: kéo cả thẻ; cảm ứng: kéo ở tay nắm ⠿ để vẫn cuộn được).
 * Nút "Chuyển trạng thái" trên thẻ làm được cùng việc bằng bàn phím / trình đọc màn hình.
 */
export function KanbanBoard({ cards, columns, permissions }: { cards: BoardCard[]; columns: ItemStatusCode[]; permissions: string[] }) {
  const t = useT();
  const [, start] = useTransition();
  const [shown, move] = useOptimistic(cards, (list: BoardCard[], m: { id: string; to: string }) =>
    list.map((c) => (c.id === m.id ? { ...c, status: m.to } : c)),
  );
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ card: BoardCard; over: string | null } | null>(null);
  const [dialog, setDialog] = useState<{ card: BoardCard; to: string } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const origin = useRef<{ id: string; x: number; y: number } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const dragging = drag !== null;

  // Đang kéo: thẻ bóng bám con trỏ, tự cuộn ngang khi tới mép, Esc để bỏ.
  useEffect(() => {
    if (!dragging) return;
    let frame = 0;
    const tick = () => {
      const { x, y } = pointer.current;
      if (ghost.current) ghost.current.style.transform = `translate(${x + 8}px, ${y + 8}px)`;
      const el = scroller.current;
      if (el) {
        const box = el.getBoundingClientRect();
        if (x < box.left + EDGE) el.scrollLeft -= 12;
        else if (x > box.right - EDGE) el.scrollLeft += 12;
      }
      frame = requestAnimationFrame(tick);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        origin.current = null;
        setDrag(null);
      }
    };
    frame = requestAnimationFrame(tick);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
    };
  }, [dragging]);

  function columnAt(x: number, y: number): string | null {
    return document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-column]")?.dataset.column ?? null;
  }

  function onPointerDown(e: PointerEvent<HTMLElement>, card: BoardCard) {
    if (!e.isPrimary || e.button !== 0) return;
    const target = e.target as HTMLElement;
    const onGrip = target.closest("[data-grip]") !== null;
    if (!onGrip && (e.pointerType !== "mouse" || target.closest("a, button"))) return;
    origin.current = { id: card.id, x: e.clientX, y: e.clientY };
  }

  function onPointerMove(e: PointerEvent<HTMLElement>, card: BoardCard) {
    const o = origin.current;
    if (!o || o.id !== card.id) return;
    // Nhả chuột ở ngoài thẻ trước khi đủ ngưỡng kéo: bỏ, tránh tự kéo khi rê chuột lại.
    if (e.buttons === 0) {
      origin.current = null;
      return;
    }
    pointer.current = { x: e.clientX, y: e.clientY };
    if (!drag) {
      if (Math.hypot(e.clientX - o.x, e.clientY - o.y) < DRAG_THRESHOLD) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setError(null);
      setDrag({ card, over: null });
      return;
    }
    const over = columnAt(e.clientX, e.clientY);
    if (over !== drag.over) setDrag({ card, over });
  }

  function onPointerUp(e: PointerEvent<HTMLElement>) {
    const active = origin.current && drag ? drag.card : null;
    origin.current = null;
    setDrag(null);
    if (!active) return;
    const to = columnAt(e.clientX, e.clientY);
    if (!to || to === active.status) return;
    if (!canDrop(active.status, to, permissions)) {
      setError(t("orders.board.notAllowed", { from: t(`itemStatus.${active.status as ItemStatusCode}`), to: t(`itemStatus.${to as ItemStatusCode}`) }));
      return;
    }
    if (NOTE_REQUIRED_STATUSES.includes(to)) {
      setDialog({ card: active, to });
      return;
    }
    const fd = new FormData();
    fd.append("ids", active.id);
    fd.set("status", to);
    start(async () => {
      move({ id: active.id, to });
      try {
        const r = await setItemsStatusAction(fd);
        if (!r.ok) setError(r.error);
      } catch {
        setError(t("ui.networkError"));
      }
    });
  }

  function onPointerCancel() {
    origin.current = null;
    setDrag(null);
  }

  const targets = dialog ? allowedNextStatuses(dialog.card.status, permissions) : [];
  const needNote = dialog ? NOTE_REQUIRED_STATUSES.includes(dialog.to) : false;

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-muted">{t("orders.board.hint")}</p>
      <div aria-live="polite">{error ? <Alert variant="error">{error}</Alert> : null}</div>

      <div ref={scroller} role="region" aria-label={t("orders.board.label")} tabIndex={0} className="-mx-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
        <div className="flex min-w-max items-stretch gap-3">
          {columns.map((status) => {
            const list = shown.filter((c) => c.status === status);
            const allowed = drag ? canDrop(drag.card.status, status, permissions) : false;
            return (
              <section
                key={status}
                data-column={status}
                aria-label={t(`itemStatus.${status}`)}
                className={cn(
                  "flex w-64 shrink-0 flex-col rounded-lg border border-line bg-surface/50 transition-colors",
                  drag && allowed && "border-dashed border-primary",
                  drag && allowed && drag.over === status && "bg-primary-soft",
                  drag && !allowed && drag.card.status !== status && "opacity-50",
                )}
              >
                <h3 className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5 font-sans">
                  <ItemStatusBadge status={status} />
                  <span className="text-xs text-ink-muted tabular-nums">{list.length}</span>
                </h3>
                <ul className="max-h-[65dvh] min-h-32 flex-1 space-y-2 overflow-y-auto p-2">
                  {list.map((c) => {
                    const canMove = allowedNextStatuses(c.status, permissions);
                    return (
                      <li
                        key={c.id}
                        onPointerDown={canMove.length ? (e) => onPointerDown(e, c) : undefined}
                        onPointerMove={(e) => onPointerMove(e, c)}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerCancel}
                        className={cn(
                          "rounded-md border border-line bg-card p-3 shadow-card",
                          canMove.length > 0 && "select-none lg:cursor-grab",
                          drag?.card.id === c.id && "opacity-40",
                        )}
                      >
                        <div className="flex items-start gap-1">
                          <p className="min-w-0 flex-1 text-sm font-medium break-words text-ink">
                            {c.title}
                            <span className="ml-1 text-ink-muted tabular-nums">× {formatQty(c.qty)}</span>
                          </p>
                          {canMove.length > 0 ? (
                            <span
                              data-grip=""
                              aria-hidden="true"
                              className="-mt-2.5 -mr-2.5 inline-flex size-11 shrink-0 touch-none items-center justify-center text-ink-muted"
                            >
                              <GripVertical className="size-4" />
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-ink-muted">
                          <Link
                            href={`/orders/${c.orderId}`}
                            draggable={false}
                            className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline lg:min-h-0"
                          >
                            {c.soNumber}
                          </Link>
                          {c.customer ? ` · ${c.customer}` : ""}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <PriceStatusBadge status={c.priceStatus} />
                          {c.needsReview ? <StatusBadge tone="yamabuki" label={t("term.incomplete")} /> : null}
                          {c.batchCode ? <span className="text-xs text-ink-muted">{c.batchCode}</span> : null}
                          {canMove.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => setDialog({ card: c, to: canMove[0] })}
                              aria-label={t("orders.board.moveItem", { item: c.title })}
                              title={t("orders.bulk.changeStatus")}
                              className="-mr-2 ml-auto inline-flex size-11 items-center justify-center rounded-md text-ink-muted hover:bg-surface hover:text-ink lg:size-8"
                            >
                              <ArrowRightLeft aria-hidden="true" className="size-4" />
                            </button>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                  {list.length === 0 ? <li className="px-1 py-6 text-center text-xs text-ink-muted">{t("orders.board.emptyColumn")}</li> : null}
                </ul>
              </section>
            );
          })}
        </div>
      </div>

      {drag ? (
        <div
          ref={ghost}
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 z-50 w-56 rounded-md border border-primary bg-card p-3 text-sm font-medium shadow-pop"
        >
          {drag.card.title}
        </div>
      ) : null}

      <ActionDialog
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={t("orders.bulk.statusTitle")}
        description={dialog?.card.title}
        action={setItemsStatusAction}
        submitLabel={t("orders.bulk.apply")}
        pendingLabel={t("orders.bulk.applying")}
        danger={needNote}
      >
        {(result) =>
          dialog ? (
            <>
              <input type="hidden" name="ids" value={dialog.card.id} />
              <Field label={t("orders.bulk.moveTo")} required error={fieldError(result, "status")}>
                <Select name="status" value={dialog.to} onChange={(e) => setDialog({ ...dialog, to: e.target.value })}>
                  {targets.map((s) => (
                    <option key={s} value={s}>
                      {t(`itemStatus.${s}`)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field
                label={needNote ? t("orders.bulk.reason") : t("common.note")}
                required={needNote}
                hint={needNote ? t("orders.bulk.reasonHint") : undefined}
                error={fieldError(result, "note")}
              >
                <Textarea name="note" rows={2} />
              </Field>
            </>
          ) : null
        }
      </ActionDialog>
    </div>
  );
}
