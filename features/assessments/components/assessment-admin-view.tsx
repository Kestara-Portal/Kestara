import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { Alert } from "@/components/ui/alert";
import { IconClipboardCheck } from "@/components/ui/icons";
import { AppShell, getCurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";

import type { AssessmentEvaluationRecapItemDTO, AssessmentSummaryDTO } from "../dto";
import { listAssessmentsForAdmin, listEvaluationRecapForAdmin } from "../service";
import { AssessmentAdminClient } from "./assessment-admin-client";

export const metadata: Metadata = {
  title: "Kelola Asesmen & Bank Soal",
};

const ACTIVE_PATH = "/admin/assessments";

export default function AssessmentAdminView() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Memuat daftar bank soal kompetensi...</p>
        </div>
      }
    >
      <AdminAssessmentsContent />
    </Suspense>
  );
}

async function AdminAssessmentsContent() {
  await connection();

  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }
  if (user.role !== "admin") {
    redirect("/dashboard");
  }

  let assessments: AssessmentSummaryDTO[] = [];
  let recap: AssessmentEvaluationRecapItemDTO[] = [];
  let loadError: string | null = null;
  let recapError: string | null = null;

  try {
    assessments = await listAssessmentsForAdmin();
  } catch (error) {
    loadError =
      error instanceof AppError
        ? error.message
        : "Daftar bank soal gagal dimuat. Coba muat ulang halaman.";
  }

  if (!loadError) {
    try {
      recap = await listEvaluationRecapForAdmin();
    } catch (error) {
      recapError =
        error instanceof AppError
          ? error.message
          : "Rekap hasil evaluasi gagal dimuat. Coba muat ulang halaman.";
    }
  }

  return (
    <AppShell user={user} title="Kelola Asesmen & Bank Soal" activePath={ACTIVE_PATH}>
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
            <IconClipboardCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Kelola Tes Keterampilan &amp; Rekap Evaluasi
            </h1>
            <p className="mt-1 text-sm text-muted">
              Kelola kategori tes, perbarui deskripsi dan bank soal, serta pantau pembaruan skor
              dan sertifikat hasil asesmen pencari kerja.
            </p>
          </div>
        </div>

        {loadError ? (
          <Alert tone="error">{loadError}</Alert>
        ) : (
          <AssessmentAdminClient
            assessments={assessments}
            recap={recap}
            recapError={recapError}
          />
        )}
      </main>
    </AppShell>
  );
}
