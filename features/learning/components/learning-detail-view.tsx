import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Alert } from "@/components/ui/alert";
import { AppShell } from "@/features/auth/server";
import { getCurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";

import {
  contentTypeLabel,
  formatLearningDate,
  type LearningMaterialDetail,
  type LearningProgressStatus,
} from "../dto";
import { getPublishedMaterial } from "../read-service";
import { getLearningProgressForUser } from "../service";
import { LearningMaterialContent } from "./learning-material-content";
import { LearningProgressPanel } from "./learning-progress-panel";

export const metadata: Metadata = {
  title: "Materi Pelatihan",
};

const ACTIVE_PATH = "/learning";

function BackLink() {
  return (
    <Link
      href="/learning"
      className="mb-4 inline-flex min-h-11 items-center text-sm text-muted hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      ← Kembali ke daftar materi
    </Link>
  );
}

function MaterialArticle({ material }: { material: LearningMaterialDetail }) {
  const updated = formatLearningDate(material.updatedAt);

  return (
    <article className="space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-dark">
            {contentTypeLabel(material.contentType)}
          </span>
          {material.category ? (
            <span className="text-xs text-muted">{material.category}</span>
          ) : null}
          {material.skillTag ? (
            <span className="text-xs text-muted">{material.skillTag}</span>
          ) : null}
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{material.title}</h1>
        <p className="text-sm text-muted">{material.summary}</p>
        {updated ? <p className="text-xs text-muted">Diperbarui {updated}</p> : null}
      </header>

      <LearningMaterialContent material={material} />
    </article>
  );
}

export default function LearningDetailView({ materialId }: { materialId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Memuat materi…</p>
        </div>
      }
    >
      <DetailContent materialId={materialId} />
    </Suspense>
  );
}

async function DetailContent({ materialId }: { materialId: string }) {
  await connection();

  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }

  let material: LearningMaterialDetail | null = null;
  let progressStatus: LearningProgressStatus | null = null;
  let loadError: string | null = null;
  let progressError: string | null = null;
  try {
    material = await getPublishedMaterial(materialId);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) {
      notFound();
    }
    loadError =
      error instanceof AppError ? error.message : "Materi gagal dimuat. Coba muat ulang halaman.";
  }

  if (material && user.role === "jobseeker") {
    try {
      const progress = await getLearningProgressForUser(user.id, material.id);
      progressStatus = progress?.status ?? "not_started";
    } catch (error) {
      progressError =
        error instanceof AppError
          ? error.message
          : "Progres belajar gagal dimuat. Coba muat ulang halaman.";
    }
  }

  return (
    <AppShell user={user} title="Materi Pelatihan" activePath={ACTIVE_PATH}>
      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <BackLink />
        {loadError ? <Alert tone="error">{loadError}</Alert> : null}
        {material ? (
          <>
            {progressError ? <Alert tone="error">{progressError}</Alert> : null}
            {progressStatus ? (
              <LearningProgressPanel materialId={material.id} initialStatus={progressStatus} />
            ) : null}
            <MaterialArticle material={material} />
          </>
        ) : null}
      </main>
    </AppShell>
  );
}
