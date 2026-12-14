import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Alert } from "@/components/ui/alert";
import { AppShell } from "@/features/auth/server";
import { getCurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";

import { MentorshipRequestForm } from "./mentorship-request-form";
import { getActiveMentors } from "../service";

export const metadata: Metadata = {
  title: "Ajukan Bimbingan Karir",
};

export default function MentorshipRequestView() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
          <p role="status" className="text-sm text-muted">
            Memuat daftar mentor.
          </p>
        </div>
      }
    >
      <MentorshipRequestContent />
    </Suspense>
  );
}

async function MentorshipRequestContent() {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  if (user.role !== "jobseeker") redirect("/dashboard");

  let mentors = null;
  let loadError: string | null = null;
  try {
    mentors = await getActiveMentors();
  } catch (error) {
    loadError =
      error instanceof AppError
        ? error.message
        : "Daftar mentor belum dapat dimuat. Silakan coba lagi.";
  }

  return (
    <AppShell user={user} title="Ajukan Bimbingan" activePath="/mentorship/request">
      <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <header className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">
            Mentorship karir
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Ajukan jadwal bimbingan
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Pilih mentor dan waktu yang tersedia. Permintaan akan menunggu persetujuan mentor.
          </p>
        </header>

        <div className="rounded-[16px] border border-line bg-white p-5 sm:p-7">
          {loadError ? (
            <Alert tone="error">{loadError}</Alert>
          ) : mentors ? (
            <MentorshipRequestForm mentors={mentors} />
          ) : null}
        </div>
      </main>
    </AppShell>
  );
}
