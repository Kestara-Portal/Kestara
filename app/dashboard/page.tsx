import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AdminOverviewView } from "@/components/dashboard/admin-overview";
import { JobseekerOverviewView } from "@/components/dashboard/jobseeker-overview";
import { RecruiterOverviewView } from "@/components/dashboard/recruiter-overview";
import { AppShell } from "@/components/layout/app-shell";
import { CtaLink } from "@/components/ui/cta-link";
import type { CurrentUser } from "@/lib/auth/session";
import { getCurrentUser } from "@/lib/auth/session";
import {
  getAdminOverview,
  getJobseekerOverview,
  getRecruiterOverview,
  type AdminOverview,
  type JobseekerOverview,
  type RecruiterOverview,
} from "@/lib/services/dashboard";
import { AppError } from "@/lib/utils/errors";

export const metadata = {
  title: "Beranda",
};

/**
 * Role-aware operational overview.
 *
 * Cache Components pattern: the shell prerenders, while the session read and
 * the role queries stream in behind the Suspense boundary. `connection()` opts
 * that boundary into request-time rendering, which the session read requires.
 */
export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  await connection();

  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/login");
  }

  return (
    <AppShell user={user} title="Beranda" activePath="/dashboard">
      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <RoleOverview user={user} />
      </main>
    </AppShell>
  );
}

/**
 * Data-only union. JSX is never built inside the try/catch: React renders later,
 * so a render error would escape it. Fetch first, decide after.
 */
type OverviewResult =
  | { kind: "jobseeker"; overview: JobseekerOverview }
  | { kind: "recruiter"; overview: RecruiterOverview }
  | { kind: "admin"; overview: AdminOverview }
  | { kind: "mentor" }
  | { kind: "error"; message: string };

async function loadOverview(user: CurrentUser): Promise<OverviewResult> {
  try {
    if (user.role === "jobseeker") {
      return { kind: "jobseeker", overview: await getJobseekerOverview(user) };
    }

    if (user.role === "recruiter") {
      return { kind: "recruiter", overview: await getRecruiterOverview(user) };
    }

    if (user.role === "admin") {
      return { kind: "admin", overview: await getAdminOverview() };
    }

    return { kind: "mentor" };
  } catch (error) {
    return {
      kind: "error",
      message:
        error instanceof AppError
          ? error.message
          : "Ringkasan belum dapat dimuat karena gangguan pada server.",
    };
  }
}

async function RoleOverview({ user }: { user: CurrentUser }) {
  const result = await loadOverview(user);

  if (result.kind === "error") {
    return (
      <div role="alert" className="rounded-[14px] border border-danger bg-white p-5">
        <h1 className="text-lg font-semibold text-foreground">Ringkasan belum dapat dimuat</h1>
        <p className="mt-1 text-sm text-muted">{result.message}</p>
        <div className="mt-4">
          <CtaLink href="/dashboard" variant="secondary">
            Muat ulang
          </CtaLink>
        </div>
      </div>
    );
  }

  if (result.kind === "jobseeker") {
    return (
      <JobseekerOverviewView
        firstName={user.fullName.trim().split(/\s+/)[0] || user.fullName}
        overview={result.overview}
      />
    );
  }

  if (result.kind === "recruiter") {
    return <RecruiterOverviewView overview={result.overview} />;
  }

  if (result.kind === "admin") {
    return <AdminOverviewView overview={result.overview} />;
  }

  // Mentor has no operational overview yet. Saying so is honest; showing a
  // jobseeker or admin view here would misreport the account's capabilities.
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">Beranda Mentor</h1>
        <p className="mt-1 text-sm text-muted">
          Ringkasan operasional untuk peran Mentor belum tersedia. Profil kompetensi dan portofolio
          tetap dapat dikelola sekarang.
        </p>
      </header>
      <div className="flex flex-wrap gap-3">
        <CtaLink href="/profile">Kelola profil</CtaLink>
        <CtaLink href="/lowongan" variant="secondary">
          Lihat lowongan
        </CtaLink>
      </div>
    </div>
  );
}

function DashboardLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <p role="status" className="text-sm text-muted">
        Memuat ringkasan akun Anda.
      </p>
    </div>
  );
}
