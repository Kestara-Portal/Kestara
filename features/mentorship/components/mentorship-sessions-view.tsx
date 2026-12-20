import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Alert } from "@/components/ui/alert";
import { AppShell } from "@/features/auth/server";
import { getCurrentUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";

import { MentorshipSessionsPanel } from "./mentorship-sessions-panel";
import { getMentorAvailability, getMyMentorshipSessions } from "../service";

export const metadata: Metadata = {
  title: "Sesi Mentorship",
};

export default function MentorshipSessionsView() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
          <p role="status" className="text-sm text-muted">
            Memuat sesi mentorship.
          </p>
        </div>
      }
    >
      <MentorshipSessionsContent />
    </Suspense>
  );
}

async function MentorshipSessionsContent() {
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  if (user.role !== "jobseeker" && user.role !== "mentor") redirect("/dashboard");

  let sessions = null;
  let availability = undefined;
  let loadError: string | null = null;
  try {
    if (user.role === "mentor") {
      const [loadedSessions, loadedAvailability] = await Promise.all([
        getMyMentorshipSessions(user),
        getMentorAvailability(user),
      ]);
      sessions = loadedSessions;
      availability = loadedAvailability;
    } else {
      sessions = await getMyMentorshipSessions(user);
    }
  } catch (error) {
    loadError =
      error instanceof AppError
        ? error.message
        : "Daftar sesi mentorship belum dapat dimuat. Silakan coba lagi.";
  }

  return (
    <AppShell user={user} title="Sesi Mentorship" activePath="/mentorship/sessions">
      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <header className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">
            Mentorship karir
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {user.role === "mentor" ? "Kelola Jadwal & Sesi" : "Sesi bimbingan Anda"}
          </h1>
        </header>
        {loadError ? (
          <Alert tone="error">{loadError}</Alert>
        ) : sessions ? (
          <MentorshipSessionsPanel
            sessions={sessions}
            viewerRole={user.role}
            initialAvailability={availability}
          />
        ) : null}
      </main>
    </AppShell>
  );
}
