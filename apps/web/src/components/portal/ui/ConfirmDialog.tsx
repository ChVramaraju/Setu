"use client";

import { useEffect, useId, useRef } from "react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Accessible native modal `<dialog>` confirmation (replaces browser confirm/alert).
 * Uses `showModal()`, native `Esc` handling, `overscroll-behavior: contain`,
 * and puts `autofocus` on the safe Cancel action.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open && typeof dialog.showModal === "function") {
        dialog.showModal();
      }
    } else if (dialog.open && typeof dialog.close === "function") {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="setu-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      <div className="portal-surface-elevated rounded-3xl p-6 space-y-4">
        <h2 id={titleId} className="font-[family-name:var(--font-display)] text-2xl font-medium text-[#F3E7D4]">
          {title}
        </h2>
        <p className="text-sm leading-relaxed text-[#F3E7D4]/76">{description}</p>
        <div className="flex flex-wrap justify-end gap-2.5 pt-2">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="landing-cta-outline min-h-10 px-4 text-xs"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={
              destructive
                ? "inline-flex min-h-10 items-center justify-center rounded-full bg-[#C87958] px-5 text-xs font-semibold text-[#081522] transition hover:brightness-105"
                : "landing-cta-gold min-h-10 px-5 text-xs"
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
