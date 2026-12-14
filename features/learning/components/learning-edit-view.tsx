import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { Alert } from "@/components/ui/alert";
import { AppShell } from "@/features/auth/server";
import { getCurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";

import type { LearningMaterialDetail, LearningProgressRecord } from "../dto";
import { getTrainingMaterialForAdmin, listLearningProgressForAdmin } from "../service";
import { LearningEditClient } from "./learning-edit-client";

export const metadata: Metadata = {
  title: "Ubah Materi Pelatihan",
};

const ACTIVE_PATH = "/admin/learning";

export default function LearningEditView({ materialId }: { materialId: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Memuat materi…</p>
        </div>
      }
    >
      <EditContent materialId={materialId} />
    </Suspense>
  );
}

async function EditContent({ materialId }: { materialId: string }) {
  await connection();

  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }
  if (user.role !== "admin") {
    redirect("/dashboard");
  }

  let material: LearningMaterialDetail | null = null;
  let loadError: string | null = null;
  let progress: LearningProgressRecord[] | null = null;
  let progressError: string | null = null;
  try {
    material = await getTrainingMaterialForAdmin(materialId);
  } catch (error) {
    if (error instanceof AppError && error.status === 404) {
      notFound();
    }
    loadError =
      error instanceof AppError ? error.message : "Materi gagal dimuat. Coba muat ulang halaman.";
  }
  if (material) {
    try {
      progress = await listLearningProgressForAdmin(material.id);
    } catch (error) {
      progressError =
        error instanceof AppError
          ? error.message
          : "Daftar progres belajar gagal dimuat. Coba muat ulang halaman.";
    }
  }

  return (
    <AppShell user={user} title="Ubah Materi Pelatihan" activePath={ACTIVE_PATH}>
      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <Link
          href="/admin/learning"
          className="mb-4 inline-flex min-h-11 items-center text-sm text-muted hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          ← Kembali ke kelola materi
        </Link>

        <h1 className="text-2xl font-bold tracking-tight text-foreground">Ubah materi</h1>
        <p className="mt-1 mb-6 text-sm text-muted">
          Perubahan langsung berlaku untuk pembaca setelah disimpan.
        </p>

        {loadError ? (
          <Alert tone="error">{loadError}</Alert>
        ) : material ? (
          <div className="rounded-[14px] border border-line bg-white p-5 sm:p-6">
            <LearningEditClient
              material={material}
              progress={progress}
              progressError={progressError}
            />
          </div>
        ) : null}
      </main>
    </AppShell>
  );
}
