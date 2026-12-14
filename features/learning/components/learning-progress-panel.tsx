"use client";

import { useEffect, useRef, useState } from "react";

import { Alert } from "@/components/ui/alert";

import { learningProgressLabel, type LearningProgressStatus } from "../dto";

type ProgressUpdate = {
  ok: boolean;
  message: string;
};

async function updateProgress(
  materialId: string,
  status: "in_progress" | "completed",
): Promise<ProgressUpdate> {
  const response = await fetch(`/api/learning/${materialId}/progress`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status }),
  });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  const apiError =
    typeof payload === "object" && payload !== null && "error" in payload
      ? payload.error
      : null;
  const apiMessage =
    typeof apiError === "object" && apiError !== null && "message" in apiError
      ? apiError.message
      : null;

  if (!response.ok) {
    return {
      ok: false,
      message:
        typeof apiMessage === "string" ? apiMessage : "Progres belajar belum dapat diperbarui.",
    };
  }
  return { ok: true, message: "" };
}

export function LearningProgressPanel({
  materialId,
  initialStatus,
}: {
  materialId: string;
  initialStatus: LearningProgressStatus;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestInFlight = useRef(false);
  const openedMaterials = useRef(new Set<string>());

  async function recordActivity(nextStatus: "in_progress" | "completed") {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setPending(true);
    setError(null);
    try {
      const result = await updateProgress(materialId, nextStatus);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setStatus(nextStatus);
    } catch (requestError) {
      console.error("learning activity update gagal:", requestError);
      setError("Progres belajar gagal disimpan. Periksa koneksi lalu coba lagi.");
    } finally {
      requestInFlight.current = false;
      setPending(false);
    }
  }

  useEffect(() => {
    if (initialStatus !== "not_started") return;
    if (openedMaterials.current.has(materialId)) return;
    openedMaterials.current.add(materialId);
    requestInFlight.current = true;
    void updateProgress(materialId, "in_progress")
      .then((result) => {
        if (result.ok) setStatus("in_progress");
        else setError(result.message);
      })
      .catch((requestError: unknown) => {
        console.error("learning activity update gagal:", requestError);
        setError("Progres belajar gagal disimpan. Periksa koneksi lalu coba lagi.");
      })
      .finally(() => {
        requestInFlight.current = false;
      });
  }, [initialStatus, materialId]);

  return (
    <section className="mb-6 rounded-2xl border border-[#A21CAF]/20 bg-white p-4 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
          Progres belajar
        </p>
        <span className="mt-2 inline-flex min-h-8 items-center rounded-full bg-brand-soft px-3 text-xs font-semibold text-brand">
          {learningProgressLabel(status)}
        </span>
      </div>
      {status !== "completed" ? (
        <button
          type="button"
          disabled={
            pending ||
            (initialStatus === "not_started" && status === "not_started" && error === null)
          }
          onClick={() => void recordActivity("completed")}
          className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:mt-0"
        >
          {pending
            ? "Menyimpan..."
            : initialStatus === "not_started" && status === "not_started" && error === null
              ? "Mencatat aktivitas..."
              : "Tandai selesai"}
        </button>
      ) : null}
      {error ? (
        <div className="mt-3 sm:mt-0">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}
    </section>
  );
}
