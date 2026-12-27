"use client";

import { useState, type FormEvent } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField, textareaClasses } from "@/components/ui/form-field";
import { apiRequest } from "@/lib/client/api";

import {
  canMentorEditNotes,
  type MentorUpdatableSessionStatus,
  type MentorshipSessionSummary,
  type MentorshipSessionUpdateResult,
} from "../dto";
import { mentorshipSessionUpdateSchema } from "../validations";

export function MentorSessionActions({
  session,
  onUpdated,
}: {
  session: MentorshipSessionSummary;
  onUpdated: (updated: MentorshipSessionUpdateResult) => void;
}) {
  const [notesDraft, setNotesDraft] = useState(session.mentorNotes ?? "");
  const [pendingAction, setPendingAction] = useState<
    "approved" | "rejected" | "completed" | "notes" | null
  >(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  async function submitStatus(nextStatus: MentorUpdatableSessionStatus) {
    if (pendingAction) return;
    setFeedback(null);
    setPendingAction(nextStatus);

    const result = await apiRequest<{ session: MentorshipSessionUpdateResult }>(
      `/api/mentorship/sessions/${session.id}`,
      {
        method: "PATCH",
        body: { status: nextStatus },
      },
    );
    setPendingAction(null);

    if (!result.ok) {
      setFeedback({ tone: "error", message: result.message });
      return;
    }

    onUpdated(result.data.session);
    const labelMap: Record<MentorUpdatableSessionStatus, string> = {
      approved: "Permintaan sesi mentorship disetujui.",
      rejected: "Permintaan sesi mentorship ditolak.",
      completed: "Sesi mentorship ditandai selesai.",
    };
    setFeedback({ tone: "success", message: labelMap[nextStatus] });
  }

  async function handleSaveNotes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingAction) return;
    setFeedback(null);

    const parsed = mentorshipSessionUpdateSchema.safeParse({
      mentorNotes: notesDraft,
    });
    if (!parsed.success) {
      setFeedback({
        tone: "error",
        message:
          parsed.error.issues[0]?.message ??
          "Catatan bimbingan tidak boleh kosong.",
      });
      return;
    }

    setPendingAction("notes");
    const result = await apiRequest<{ session: MentorshipSessionUpdateResult }>(
      `/api/mentorship/sessions/${session.id}`,
      {
        method: "PATCH",
        body: { mentorNotes: parsed.data.mentorNotes },
      },
    );
    setPendingAction(null);

    if (!result.ok) {
      setFeedback({ tone: "error", message: result.message });
      return;
    }

    setNotesDraft(result.data.session.mentorNotes ?? "");
    onUpdated(result.data.session);
    setFeedback({
      tone: "success",
      message: "Catatan hasil bimbingan berhasil disimpan.",
    });
  }

  const showPendingActions = session.status === "pending";
  const showCompleteAction = session.status === "approved";
  const showNotesForm = canMentorEditNotes(session.status);

  if (!showPendingActions && !showCompleteAction && !showNotesForm) {
    return null;
  }

  return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      {showPendingActions ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            loading={pendingAction === "approved"}
            disabled={pendingAction !== null}
            onClick={() => void submitStatus("approved")}
          >
            {pendingAction === "approved" ? "Menyetujui..." : "Terima"}
          </Button>
          <Button
            type="button"
            variant="danger"
            loading={pendingAction === "rejected"}
            disabled={pendingAction !== null}
            onClick={() => void submitStatus("rejected")}
          >
            {pendingAction === "rejected" ? "Menolak..." : "Tolak"}
          </Button>
        </div>
      ) : null}

      {showNotesForm ? (
        <form onSubmit={handleSaveNotes} className="space-y-3" noValidate>
          <FormField
            id={`mentor-notes-${session.id}`}
            label="Catatan hasil bimbingan"
            hint="Catatan ini dapat dibaca oleh pencari kerja terkait (maksimal 2000 karakter)."
          >
            <textarea
              id={`mentor-notes-${session.id}`}
              rows={3}
              maxLength={2000}
              className={textareaClasses}
              value={notesDraft}
              onChange={(event) => {
                setFeedback(null);
                setNotesDraft(event.target.value);
              }}
              placeholder="Tulis ringkasan arahan, umpan balik, atau tindak lanjut sesi..."
              disabled={pendingAction !== null}
            />
          </FormField>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {showCompleteAction ? (
              <Button
                type="button"
                variant="secondary"
                loading={pendingAction === "completed"}
                disabled={pendingAction !== null}
                onClick={() => void submitStatus("completed")}
              >
                {pendingAction === "completed" ? "Menyimpan..." : "Tandai selesai"}
              </Button>
            ) : (
              <span />
            )}

            <Button
              type="submit"
              loading={pendingAction === "notes"}
              disabled={pendingAction !== null}
            >
              {pendingAction === "notes"
                ? "Menyimpan catatan..."
                : session.mentorNotes
                  ? "Perbarui catatan"
                  : "Simpan catatan"}
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
