"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Alert } from "@/components/ui/alert";

import {
  formatLearningDate,
  learningProgressLabel,
  isLearningProgressStatus,
  type LearningMaterialDetail,
  type LearningProgressRecord,
  type LearningProgressStatus,
} from "../dto";
import { LearningMaterialForm } from "./learning-material-form";

function LearningProgressAdminClient({
  materialId,
  progress,
}: {
  materialId: string;
  progress: LearningProgressRecord[];
}) {
  const router = useRouter();
  const [statuses, setStatuses] = useState<Record<string, LearningProgressStatus>>(() =>
    Object.fromEntries(progress.map((entry) => [entry.userId, entry.status])),
  );
  const [pendingUserId, setPendingUserId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  async function saveProgress(userId: string) {
    if (pendingUserId) return;
    setPendingUserId(userId);
    setFeedback(null);

    try {
      const response = await fetch(`/api/admin/learning/${materialId}/progress`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId, status: statuses[userId] }),
      });
      const result: unknown = await response.json();
      const error =
        typeof result === "object" && result !== null && "error" in result
          ? result.error
          : null;
      const message =
        typeof error === "object" && error !== null && "message" in error
          ? error.message
          : null;

      if (!response.ok) {
        setFeedback({
          ok: false,
          message: typeof message === "string" ? message : "Status progres belum dapat diperbarui.",
        });
        return;
      }

      setFeedback({ ok: true, message: "Status progres berhasil diperbarui." });
      router.refresh();
    } catch (error) {
      console.error("learning progress admin update gagal:", error);
      setFeedback({ ok: false, message: "Status progres gagal disimpan. Periksa koneksi lalu coba lagi." });
    } finally {
      setPendingUserId(null);
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="learning-progress-admin-heading">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
          Aktivitas pengguna
        </p>
        <h2 id="learning-progress-admin-heading" className="mt-1 text-lg font-semibold text-foreground">
          Progres belajar
        </h2>
        <p className="mt-1 text-sm text-muted">
          Admin dapat mengoreksi status progres untuk pengguna yang sudah membuka materi.
        </p>
      </div>
      {feedback ? <Alert tone={feedback.ok ? "success" : "error"}>{feedback.message}</Alert> : null}
      {progress.length === 0 ? (
        <p className="rounded-xl border border-dashed border-control-border px-4 py-5 text-sm text-muted">
          Belum ada pengguna yang memulai materi ini.
        </p>
      ) : (
        <ul className="space-y-3">
          {progress.map((entry) => (
            <li
              key={entry.userId}
              className="flex flex-col gap-3 rounded-xl border border-line bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{entry.userName}</p>
                <p className="mt-0.5 break-all text-xs text-muted">ID: {entry.userId}</p>
                <p className="mt-1 text-xs text-muted">
                  Aktivitas terakhir {formatLearningDate(entry.lastActivityAt) ?? "belum tersedia"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="sr-only" htmlFor={`progress-${entry.userId}`}>
                  Status progres {entry.userName}
                </label>
                <select
                  id={`progress-${entry.userId}`}
                  value={statuses[entry.userId] ?? entry.status}
                  onChange={(event) => {
                    if (!isLearningProgressStatus(event.target.value)) return;
                    setStatuses({ ...statuses, [entry.userId]: event.target.value });
                  }}
                  className="min-h-11 rounded-lg border border-control-border bg-white px-3 text-sm text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  <option value="not_started">{learningProgressLabel("not_started")}</option>
                  <option value="in_progress">{learningProgressLabel("in_progress")}</option>
                  <option value="completed">{learningProgressLabel("completed")}</option>
                </select>
                <button
                  type="button"
                  disabled={pendingUserId !== null}
                  onClick={() => void saveProgress(entry.userId)}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  {pendingUserId === entry.userId ? "Menyimpan..." : "Simpan status"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function LearningEditClient({
  material,
  progress,
  progressError,
}: {
  material: LearningMaterialDetail;
  progress: LearningProgressRecord[] | null;
  progressError: string | null;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState<string | null>(null);

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        {saved ? <Alert tone="success">{saved}</Alert> : null}
        <LearningMaterialForm
          mode="edit"
          material={material}
          onSuccess={(message) => {
            setSaved(message);
            router.refresh();
          }}
        />
      </div>
      <div className="border-t border-line pt-7">
        {progressError ? (
          <Alert tone="error">{progressError}</Alert>
        ) : progress ? (
          <LearningProgressAdminClient materialId={material.id} progress={progress} />
        ) : null}
      </div>
    </div>
  );
}
