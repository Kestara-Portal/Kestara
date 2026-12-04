"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";

import { deleteTrainingMaterialAction, setTrainingMaterialPublishedAction } from "../actions";
import {
  contentTypeLabel,
  durationLabel,
  formatLearningDate,
  type LearningMaterialSummary,
} from "../dto";
import { LearningMaterialForm } from "./learning-material-form";

function StatusBadge({ published }: { published: boolean }) {
  return (
    <span
      className={
        published
          ? "rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-dark"
          : "rounded-full border border-control-border px-2.5 py-1 text-xs font-medium text-muted"
      }
    >
      {published ? "Terbit" : "Draf"}
    </span>
  );
}

export function LearningAdminClient({ materials }: { materials: LearningMaterialSummary[] }) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(
    null,
  );
  const [toDelete, setToDelete] = useState<LearningMaterialSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleTogglePublished(material: LearningMaterialSummary) {
    if (pendingId) return;
    setPendingId(material.id);
    setFeedback(null);

    const result = await setTrainingMaterialPublishedAction(material.id, !material.isPublished);
    setPendingId(null);

    setFeedback({ tone: result.ok ? "success" : "error", message: result.message });
    if (result.ok) router.refresh();
  }

  async function handleDelete() {
    if (!toDelete || deleting) return;
    setDeleting(true);
    setDeleteError(null);

    const result = await deleteTrainingMaterialAction(toDelete.id);
    setDeleting(false);

    if (!result.ok) {
      setDeleteError(result.message);
      return;
    }

    setToDelete(null);
    setFeedback({ tone: "success", message: result.message });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-sm text-muted">
          {materials.length === 0
            ? "Belum ada materi tersimpan."
            : `${materials.length} materi tersimpan, ${materials.filter((m) => m.isPublished).length} terbit.`}
        </p>
        <Button
          type="button"
          onClick={() => {
            setShowForm((open) => !open);
            setFeedback(null);
          }}
          aria-expanded={showForm}
        >
          {showForm ? "Tutup formulir" : "Tambah materi"}
        </Button>
      </div>

      {feedback ? <Alert tone={feedback.tone}>{feedback.message}</Alert> : null}

      {showForm ? (
        <section
          aria-labelledby="learning-create-title"
          className="rounded-[14px] border border-line bg-white p-5 sm:p-6"
        >
          <h2 id="learning-create-title" className="text-lg font-semibold text-foreground">
            Materi baru
          </h2>
          <p className="mt-1 mb-5 text-sm text-muted">
            Materi tersimpan sebagai draf kecuali Anda mencentang Terbitkan sekarang.
          </p>
          <LearningMaterialForm
            mode="create"
            onSuccess={(message) => {
              setShowForm(false);
              setFeedback({ tone: "success", message });
              router.refresh();
            }}
            onCancel={() => setShowForm(false)}
          />
        </section>
      ) : null}

      {materials.length === 0 ? (
        <EmptyState
          title="Belum ada materi pelatihan"
          description="Materi yang Anda tambahkan akan muncul di sini, lengkap dengan status draf atau terbit."
        />
      ) : (
        <ul className="space-y-3">
          {materials.map((material) => {
            const date = formatLearningDate(material.createdAt);
            return (
              <li
                key={material.id}
                className="rounded-[14px] border border-line bg-white p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge published={material.isPublished} />
                      <span className="text-xs font-medium text-muted">
                        {contentTypeLabel(material.contentType)}
                      </span>
                      {material.category ? (
                        <span className="text-xs text-muted">{material.category}</span>
                      ) : null}
                    </div>
                    <h2 className="mt-2 text-base font-bold text-foreground">{material.title}</h2>
                    <p className="mt-1 text-sm text-muted">{material.summary}</p>
                    <p className="mt-2 text-xs text-muted">
                      {durationLabel(material.estimatedMinutes)}
                      {date ? ` · dibuat ${date}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/admin/learning/${material.id}/edit`}
                      className="inline-flex min-h-9 items-center rounded-[10px] border border-control-border bg-white px-3.5 text-sm font-medium text-foreground transition hover:bg-brand-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                    >
                      Ubah
                    </Link>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      loading={pendingId === material.id}
                      onClick={() => void handleTogglePublished(material)}
                    >
                      {material.isPublished ? "Tarik terbit" : "Terbitkan"}
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        setDeleteError(null);
                        setToDelete(material);
                      }}
                    >
                      Hapus
                    </Button>
                  </div>
                </div>

                {material.isPublished ? (
                  <p className="mt-3 text-xs text-muted">
                    <Link
                      href={`/learning/${material.id}`}
                      className="text-brand underline underline-offset-2 hover:text-brand-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                    >
                      Lihat tampilan pencari kerja
                    </Link>
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={toDelete !== null}
        title="Hapus materi ini?"
        description={
          toDelete
            ? `"${toDelete.title}" akan dihapus dari katalog materi. Tindakan ini tidak dapat dibatalkan.`
            : undefined
        }
        onClose={() => {
          if (deleting) return;
          setToDelete(null);
          setDeleteError(null);
        }}
      >
        <div className="space-y-4">
          {deleteError ? <Alert tone="error">{deleteError}</Alert> : null}
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              type="button"
              variant="secondary"
              disabled={deleting}
              onClick={() => {
                setToDelete(null);
                setDeleteError(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={deleting}
              onClick={() => void handleDelete()}
            >
              Hapus materi
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
