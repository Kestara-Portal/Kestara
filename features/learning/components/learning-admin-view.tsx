import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Alert } from "@/components/ui/alert";
import { IconBookOpen } from "@/components/ui/icons";
import { AppShell } from "@/features/auth/server";
import { getCurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";

import type { LearningMaterialSummary } from "../dto";
import { listTrainingMaterialsForAdmin } from "../service";
import { LearningAdminClient } from "./learning-admin-client";

export const metadata: Metadata = {
  title: "Kelola Materi Pelatihan",
};

const ACTIVE_PATH = "/admin/learning";

export default function LearningAdminView() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Memuat materi pelatihan…</p>
        </div>
      }
    >
      <AdminContent />
    </Suspense>
  );
}

async function AdminContent() {
  await connection();

  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }
  if (user.role !== "admin") {
    redirect("/dashboard");
  }

  let materials: LearningMaterialSummary[] = [];
  let loadError: string | null = null;
  try {
    materials = await listTrainingMaterialsForAdmin();
  } catch (error) {
    loadError =
      error instanceof AppError ? error.message : "Daftar materi gagal dimuat. Coba muat ulang halaman.";
  }

  return (
    <AppShell user={user} title="Kelola Materi Pelatihan" activePath={ACTIVE_PATH}>
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
            <IconBookOpen className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Materi Pelatihan
            </h1>
            <p className="mt-1 text-sm text-muted">
              Kelola artikel, video, dan modul micro-learning yang tampil untuk pencari kerja.
            </p>
          </div>
        </div>

        {loadError ? (
          <Alert tone="error">{loadError}</Alert>
        ) : (
          <LearningAdminClient materials={materials} />
        )}
      </main>
    </AppShell>
  );
}
