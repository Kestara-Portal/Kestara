import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AppShell } from "@/features/auth/server";
import { getCurrentUser } from "@/features/auth/server";

import RecruiterApplicationsClient from "./recruiter-applications-client";

export const metadata = {
  title: "Kelola Lamaran",
};

export default function RecruiterApplicationsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-500">Memuat data lamaran…</p>
        </div>
      }
    >
      <RecruiterApplicationsContent />
    </Suspense>
  );
}

async function RecruiterApplicationsContent() {
  // The session read compares the Supabase token expiry with the current time,
  // so it must run at request time, not during prerender.
  await connection();
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }
  // This console is for hiring staff only; the proxy enforces the same rule.
  if (user.role !== "recruiter" && user.role !== "admin") {
    redirect("/dashboard");
  }

  return (
    <AppShell user={user} title="Kelola Lamaran" activePath="/recruiter/applications">
      <RecruiterApplicationsClient />
    </AppShell>
  );
}
