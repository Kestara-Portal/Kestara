import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Alert } from "@/components/ui/alert";
import { AppShell, getCurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";

import type { CandidateAssessmentDetailDTO } from "../dto";
import { getPublishedAssessmentForCandidate } from "../service";
import { validateAssessmentId } from "../validations";
import { CandidateAssessmentTakeClient } from "./candidate-assessment-take-client";

export const metadata: Metadata = {
  title: "Pengerjaan Asesmen Keterampilan",
};

const ACTIVE_PATH = "/assessments";

export default function CandidateAssessmentTakeView({
  assessmentId,
}: {
  assessmentId: string;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Memuat soal asesmen kompetensi...</p>
        </div>
      }
    >
      <CandidateAssessmentTakeContent assessmentId={assessmentId} />
    </Suspense>
  );
}

async function CandidateAssessmentTakeContent({ assessmentId }: { assessmentId: string }) {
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

  const idError = validateAssessmentId(assessmentId);
  if (idError) {
    loadError = idError;
  } else {
    try {
      assessment = await getPublishedAssessmentForCandidate(assessmentId);
    } catch (error) {
      loadError =
        error instanceof AppError
          ? error.message
          : "Asesmen kompetensi gagal dimuat. Coba muat ulang halaman.";
    }
  }

  return (
    <AppShell user={user} title="Asesmen Karier" activePath={ACTIVE_PATH}>
      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        {loadError || !assessment ? (
          <div className="space-y-4">
            <Alert tone="error">{loadError ?? "Asesmen tidak ditemukan."}</Alert>
            <Link
              href="/assessments"
              className="inline-flex min-h-11 items-center rounded-[10px] border border-control-border bg-white px-4 text-sm font-medium text-foreground transition hover:bg-brand-soft"
            >
              Kembali ke Daftar Asesmen
            </Link>
          </div>
        ) : (
          <CandidateAssessmentTakeClient assessment={assessment} />
        )}
      </main>
    </AppShell>
  );
}
