import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Alert } from "@/components/ui/alert";
import { IconClipboardCheck } from "@/components/ui/icons";
import { AppShell, getCurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";

import type {
  AssessmentCertificateDTO,
  CandidateAssessmentSummaryDTO,
  CandidateAttemptSummaryDTO,
} from "../dto";
import { listCandidateResults, listPublishedAssessmentsForCandidate } from "../service";
import { CandidateAssessmentsClient } from "./candidate-assessments-client";

export const metadata: Metadata = {
  title: "Asesmen Karier & Sertifikat",
};

const ACTIVE_PATH = "/assessments";

export default function CandidateAssessmentsView() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Memuat daftar asesmen keterampilan...</p>
        </div>
      }
    >
      <CandidateAssessmentsContent />
    </Suspense>
  );
}

async function CandidateAssessmentsContent() {
  await connection();

  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }
  if (user.role !== "jobseeker") {
    redirect("/dashboard");
  }

  let assessments: CandidateAssessmentSummaryDTO[] = [];
  let attempts: CandidateAttemptSummaryDTO[] = [];
  let certificates: AssessmentCertificateDTO[] = [];
  let loadError: string | null = null;

  try {
    const [published, results] = await Promise.all([
      listPublishedAssessmentsForCandidate(user.id),
      listCandidateResults(user.id),
    ]);
    assessments = published;
    attempts = results.attempts;
    certificates = results.certificates;
  } catch (error) {
    loadError =
      error instanceof AppError
        ? error.message
        : "Daftar asesmen keterampilan gagal dimuat. Coba muat ulang halaman.";
  }

  return (
    <AppShell user={user} title="Asesmen Karier" activePath={ACTIVE_PATH}>
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
            <IconClipboardCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Asesmen Keterampilan &amp; Sertifikat
            </h1>
            <p className="mt-1 text-sm text-muted">
              Ikuti tes kompetensi untuk mengukur kesiapan kerja Anda dan pantau rekap skor
              serta sertifikat kelulusan yang tercatat di sistem.
            </p>
          </div>
        </div>

        {loadError ? (
          <Alert tone="error">{loadError}</Alert>
        ) : (
          <CandidateAssessmentsClient
            assessments={assessments}
            attempts={attempts}
            certificates={certificates}
          />
        )}
      </main>
    </AppShell>
  );
}
