import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AdminOverviewView } from "./admin-overview";
import { JobseekerOverviewView } from "./jobseeker-overview";
import { RecruiterOverviewView } from "./recruiter-overview";
import { AppShell } from "@/features/auth/server";
import { CtaLink } from "@/components/ui/cta-link";
import type { CurrentUser } from "@/features/auth/server";
import { getCurrentUser } from "@/features/auth/server";
import {
  getAdminOverview,
  getJobseekerOverview,
  getRecruiterOverview,
  type AdminOverview,
  type JobseekerOverview,
  type RecruiterOverview,
} from "../service";
import { AppError } from "@/lib/utils/errors";
import {
  getMentorAvailability,
  getMyMentorshipSessions,
} from "@/features/mentorship/server";
import {
  MentorshipSessionsPanel,
  type MentorAvailabilitySchedule,
  type MentorshipSessionSummary,
} from "@/features/mentorship";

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
  | {
      kind: "jobseeker";
      overview: JobseekerOverview;
      mentorshipSessions: MentorshipSessionSummary[];
    }
  | { kind: "recruiter"; overview: RecruiterOverview }
  | { kind: "admin"; overview: AdminOverview }
  | {
      kind: "mentor";
      mentorshipSessions: MentorshipSessionSummary[];
      availability: MentorAvailabilitySchedule;
    }
  | { kind: "error"; message: string };

async function loadOverview(user: CurrentUser): Promise<OverviewResult> {
  try {
    if (user.role === "jobseeker") {
      const [overview, mentorshipSessions] = await Promise.all([
        getJobseekerOverview(user),
        getMyMentorshipSessions(user),
      ]);
      return { kind: "jobseeker", overview, mentorshipSessions };
    }

    if (user.role === "recruiter") {
      return { kind: "recruiter", overview: await getRecruiterOverview(user) };
    }

    if (user.role === "admin") {
      return { kind: "admin", overview: await getAdminOverview() };
    }

    const [mentorshipSessions, availability] = await Promise.all([
      getMyMentorshipSessions(user),
      getMentorAvailability(user),
    ]);

    return {
      kind: "mentor",
      mentorshipSessions,
      availability,
    };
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
        mentorshipSessions={result.mentorshipSessions}
      />
    );
  }

  if (result.kind === "recruiter") {
    return <RecruiterOverviewView overview={result.overview} />;
  }

  if (result.kind === "admin") {
    return <AdminOverviewView overview={result.overview} />;
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">Beranda Mentor</h1>
        <p className="mt-1 text-sm text-muted">Kelola permintaan bimbingan karir yang masuk.</p>
      </header>
      <div className="flex flex-wrap gap-3">
        <CtaLink href="/profile">Kelola profil</CtaLink>
        <CtaLink href="/lowongan" variant="secondary">
          Lihat lowongan
        </CtaLink>
      </div>
      <MentorshipSessionsPanel
        sessions={result.mentorshipSessions}
        viewerRole="mentor"
        initialAvailability={result.availability}
      />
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
