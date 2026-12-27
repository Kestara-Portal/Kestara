import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Alert } from "@/components/ui/alert";
import { AppShell, getCurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";

import type { CandidateAssessmentDetailDTO } from "../dto";
import { getPublishedAssessmentForCandidate } from "../read-service";
import { AssessmentReaderClient } from "./assessment-reader-client";

export const metadata: Metadata = {
  title: "Baca Soal Asesmen Kompetensi",
};

const ACTIVE_PATH = "/assessments";

function BackLink() {
  return (
    <Link
      href="/assessments"
      className="mb-4 inline-flex min-h-11 items-center text-sm text-muted hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      ← Kembali ke daftar asesmen
    </Link>
  );
}

export default function AssessmentDetailView({ assessmentId }: { assessmentId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Memuat pertanyaan asesmen kompetensi...</p>
        </div>
      }
    >
      <DetailContent assessmentId={assessmentId} />
    </Suspense>
  );
}

async function DetailContent({ assessmentId }: { assessmentId: string }) {
  await connection();

  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }
  if (user.role !== "jobseeker") {
    redirect("/dashboard");
  }

  let assessment: CandidateAssessmentDetailDTO | null = null;
  let loadError: string | null = null;
  try {
    assessment = await getPublishedAssessmentForCandidate(assessmentId);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) {
      notFound();
    }
    loadError =
      error instanceof AppError
        ? error.message
        : "Pertanyaan asesmen gagal dimuat. Coba muat ulang halaman.";
  }

  return (
    <AppShell user={user} title="Asesmen Kompetensi" activePath={ACTIVE_PATH}>
      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <BackLink />
        {loadError ? <Alert tone="error">{loadError}</Alert> : null}
        {assessment ? (
          <div className="space-y-6">
            <header className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand-dark">
                  {assessment.category}
                </span>
                {assessment.skillTag ? (
                  <span className="rounded-full border border-line px-2.5 py-1 text-xs text-muted">
                    {assessment.skillTag}
                  </span>
                ) : null}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                {assessment.title}
              </h1>
              <p className="text-sm text-muted">{assessment.description}</p>
            </header>

            <AssessmentReaderClient assessment={assessment} />
          </div>
        ) : null}
      </main>
    </AppShell>
  );
}
