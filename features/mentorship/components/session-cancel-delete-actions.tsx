"use client";

import { useEffect, useId, useRef, useState } from "react";

import {
  CANCELLATION_REASON_MAX,
  MENTORSHIP_STATUS_LABELS,
  type MentorshipSessionStatus,
} from "../constants";
import type {
  CancelMentorshipSessionResult,
  SoftDeleteMentorshipSessionResult,
} from "../dto";
import {
  canCancelSessionAt,
  canSoftDeleteSessionStatus,
} from "../validations";

export interface SessionCancelDeleteActionsProps {
  sessionId: string;
  status: MentorshipSessionStatus;
  scheduledStart: string;
  sessionTitle?: string;
  showStatusBadge?: boolean;
  onCancelled?: (result: CancelMentorshipSessionResult) => void;
  onDeleted?: (result: SoftDeleteMentorshipSessionResult) => void;
}

type PendingAction = "cancel" | "delete" | null;

/**
 * KP-112 / E07-D: Accessible cancel and soft-delete action buttons with
 * confirmation dialog for mentorship sessions. Designed to plug into E07-R's
 * session list items once available.
 */
export function SessionCancelDeleteActions({
  sessionId,
  status,
  scheduledStart,
  sessionTitle,
  showStatusBadge = true,
  onCancelled,
  onDeleted,
}: SessionCancelDeleteActionsProps) {
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const dialogTitleId = useId();
  const reasonInputId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const cancelButtonRef = useRef<HTMLButtonElement | null>(null);
  const reasonTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isCancellable = canCancelSessionAt(status, scheduledStart);
  const isDeletable = canSoftDeleteSessionStatus(status);

  useEffect(() => {
    if (!pendingAction) return;

    if (pendingAction === "cancel") {
      reasonTextareaRef.current?.focus();
    } else {
      cancelButtonRef.current?.focus();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSubmitting) {
        setPendingAction(null);
        setErrorMessage(null);
        triggerRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pendingAction, isSubmitting]);

  function openDialog(
    action: Exclude<PendingAction, null>,
    triggerElement: HTMLButtonElement,
  ) {
    triggerRef.current = triggerElement;
    setErrorMessage(null);
    setSuccessMessage(null);
    if (action === "cancel") {
      setReason("");
    }
    setPendingAction(action);
  }

  function closeDialog() {
    if (isSubmitting) return;
    setPendingAction(null);
    setErrorMessage(null);
    triggerRef.current?.focus();
  }

  async function handleConfirm() {
    if (!pendingAction || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (pendingAction === "cancel") {
        const trimmedReason = reason.trim();
        if (trimmedReason.length > CANCELLATION_REASON_MAX) {
          setErrorMessage(
            `Alasan pembatalan maksimal ${CANCELLATION_REASON_MAX} karakter.`,
          );
          setIsSubmitting(false);
          return;
        }

        const response = await fetch(
          `/api/mentorship/sessions/${encodeURIComponent(sessionId)}/cancel`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              reason: trimmedReason.length > 0 ? trimmedReason : null,
            }),
          },
        );

        const payload = (await response.json().catch(() => null)) as {
          data?: { session?: CancelMentorshipSessionResult };
          error?: { message?: string };
        } | null;

        if (!response.ok || !payload?.data?.session) {
          setErrorMessage(
            payload?.error?.message ?? "Gagal membatalkan sesi bimbingan.",
          );
          return;
        }

        setPendingAction(null);
        setSuccessMessage("Sesi bimbingan berhasil dibatalkan.");
        onCancelled?.(payload.data.session);
        return;
      }

      const response = await fetch(
        `/api/mentorship/sessions/${encodeURIComponent(sessionId)}`,
        {
          method: "DELETE",
        },
      );

      const payload = (await response.json().catch(() => null)) as {
        data?: { session?: SoftDeleteMentorshipSessionResult };
        error?: { message?: string };
      } | null;

      if (!response.ok || !payload?.data?.session) {
        setErrorMessage(
          payload?.error?.message ?? "Gagal menghapus sesi bimbingan.",
        );
        return;
      }

      setPendingAction(null);
      setSuccessMessage("Sesi bimbingan berhasil dihapus dari daftar.");
      onDeleted?.(payload.data.session);
    } catch {
      setErrorMessage(
        "Terjadi gangguan jaringan. Silakan periksa koneksi dan coba lagi.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {showStatusBadge ? (
          <span className="inline-flex items-center rounded-full border border-line bg-brand-soft px-3 py-1 text-xs font-medium text-brand-dark">
            {MENTORSHIP_STATUS_LABELS[status]}
          </span>
        ) : null}

        {isCancellable ? (
          <button
            type="button"
            onClick={(event) => openDialog("cancel", event.currentTarget)}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-danger px-4 py-2 text-sm font-semibold text-danger transition-colors hover:bg-danger/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Batalkan Sesi
          </button>
        ) : null}

        {isDeletable ? (
          <button
            type="button"
            onClick={(event) => openDialog("delete", event.currentTarget)}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-control-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-danger hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Hapus Sesi
          </button>
        ) : null}
      </div>

      {successMessage ? (
        <p
          role="status"
          className="text-sm font-medium text-success"
        >
          {successMessage}
        </p>
      ) : null}

      {errorMessage && !pendingAction ? (
        <p
          role="alert"
          className="text-sm font-medium text-danger"
        >
          {errorMessage}
        </p>
      ) : null}

      {pendingAction ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={dialogTitleId}
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-line bg-background p-6 shadow-lg">
            <h2
              id={dialogTitleId}
              className="text-lg font-bold text-foreground"
            >
              {pendingAction === "cancel"
                ? "Konfirmasi Pembatalan Sesi"
                : "Konfirmasi Penghapusan Sesi"}
            </h2>

            <p className="mt-2 text-sm text-muted">
              {pendingAction === "cancel"
                ? `Apakah Anda yakin ingin membatalkan ${sessionTitle ?? "sesi bimbingan ini"}? Pihak lawan akan menerima notifikasi pembatalan.`
                : `Apakah Anda yakin ingin menghapus ${sessionTitle ?? "sesi bimbingan ini"} dari daftar aktif Anda?`}
            </p>

            {pendingAction === "cancel" ? (
              <div className="mt-4 space-y-1.5">
                <label
                  htmlFor={reasonInputId}
                  className="block text-sm font-medium text-foreground"
                >
                  Alasan pembatalan (opsional)
                </label>
                <textarea
                  ref={reasonTextareaRef}
                  id={reasonInputId}
                  rows={3}
                  maxLength={CANCELLATION_REASON_MAX}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  disabled={isSubmitting}
                  placeholder="Contoh: Ada jadwal mendadak yang tidak dapat ditinggalkan."
                  className="w-full rounded-lg border border-control-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
                />
                <p className="text-right text-xs text-muted">
                  {reason.trim().length}/{CANCELLATION_REASON_MAX} karakter
                </p>
              </div>
            ) : null}

            {errorMessage ? (
              <p role="alert" className="mt-3 text-sm font-medium text-danger">
                {errorMessage}
              </p>
            ) : null}

            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button
                ref={cancelButtonRef}
                type="button"
                onClick={closeDialog}
                disabled={isSubmitting}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-control-border px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-line/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
              >
                Kembali
              </button>

              <button
                type="button"
                onClick={handleConfirm}
                disabled={isSubmitting}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-danger px-4 py-2 text-sm font-semibold text-white transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-60"
              >
                {isSubmitting
                  ? "Memproses..."
                  : pendingAction === "cancel"
                    ? "Ya, Batalkan Sesi"
                    : "Ya, Hapus Sesi"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
