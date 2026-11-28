import type { CurrentUser } from "@/lib/auth/session";
import {
  buildProfileCompleteness,
  summarizeApplications,
  summarizeVacancies,
  type ApplicationCounts,
  type ProfileCompleteness,
  type VacancySummary,
} from "@/lib/services/dashboard-summary";
import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/utils/errors";
import type { ApplicationStatus } from "@/types/database";

/**
 * Role-scoped overviews for `/dashboard`.
 *
 * Every number here comes from the database through the caller's own session
 * client, so RLS and the company-scoping rules apply unchanged. There is no
 * mock fallback: a failed query throws, and the page renders an error state
 * instead of an empty or invented dashboard.
 */

export interface JobseekerApplicationItem {
  id: string;
  jobId: string;
  jobTitle: string;
  companyName: string | null;
  status: ApplicationStatus;
  appliedAt: string;
}

export interface PublishedVacancyItem {
  id: string;
  title: string;
  companyName: string | null;
  location: string | null;
  type: string | null;
  createdAt: string;
}

export interface JobseekerOverview {
  counts: ApplicationCounts;
  recentApplications: JobseekerApplicationItem[];
  completeness: ProfileCompleteness;
  latestVacancies: PublishedVacancyItem[];
}

export interface RecruiterCompany {
  id: string;
  name: string;
}

export interface RecruiterOverview {
  companies: RecruiterCompany[];
  publishedJobs: number;
  totalApplicants: number;
  awaitingReview: number;
  vacancies: VacancySummary[];
}

export interface AdminOverview {
  totalUsers: number;
  totalCompanies: number;
  pendingVerifications: number;
  publishedJobs: number;
}

function dbError(message: string): AppError {
  return new AppError(message, "DB_ERROR", 500);
}

// -----------------------------------------------------------------------------
// Jobseeker
// -----------------------------------------------------------------------------

type RawApplicationRow = {
  id: string;
  job_id: string;
  status: ApplicationStatus;
  created_at: string;
  jobs: {
    id: string;
    title: string;
    companies: { name: string } | { name: string }[] | null;
  } | null;
};

export async function getJobseekerOverview(actor: CurrentUser): Promise<JobseekerOverview> {
  if (actor.role !== "jobseeker") {
    throw new AppError("Ringkasan ini hanya tersedia untuk pencari kerja.", "FORBIDDEN", 403);
  }

  const supabase = await createClient();

  const [applicationsRes, profileRes, skillCountRes, portfolioCountRes, vacanciesRes] =
    await Promise.all([
      supabase
        .from("applications")
        .select("id, job_id, status, created_at, jobs ( id, title, companies ( name ) )")
        .eq("applicant_id", actor.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("users")
        .select(
          "bio, phone_number, education_level, years_of_experience, experience_summary",
        )
        .eq("id", actor.id)
        .maybeSingle(),
      supabase
        .from("user_skills")
        .select("id", { count: "exact", head: true })
        .eq("user_id", actor.id),
      supabase
        .from("portfolio_items")
        .select("id", { count: "exact", head: true })
        .eq("user_id", actor.id),
      supabase
        .from("jobs")
        .select("id, title, location, type, created_at, companies ( name )")
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .limit(5),
    ]);

  if (applicationsRes.error) {
    throw dbError("Gagal memuat daftar lamaran Anda.");
  }
  if (profileRes.error) {
    throw dbError("Gagal memuat data profil Anda.");
  }
  if (skillCountRes.error || portfolioCountRes.error) {
    throw dbError("Gagal menghitung keahlian dan portofolio Anda.");
  }
  if (vacanciesRes.error) {
    throw dbError("Gagal memuat lowongan terbaru.");
  }

  const rows = (applicationsRes.data ?? []) as unknown as RawApplicationRow[];

  const recentApplications: JobseekerApplicationItem[] = rows.slice(0, 5).map((row) => {
    const company = Array.isArray(row.jobs?.companies)
      ? row.jobs?.companies[0]
      : row.jobs?.companies;

    return {
      id: row.id,
      jobId: row.job_id,
      jobTitle: row.jobs?.title ?? "Lowongan tidak tersedia",
      companyName: company?.name ?? null,
      status: row.status,
      appliedAt: row.created_at,
    };
  });

  const vacancies = (vacanciesRes.data ?? []) as unknown as Array<{
    id: string;
    title: string;
    location: string | null;
    type: string | null;
    created_at: string;
    companies: { name: string } | { name: string }[] | null;
  }>;

  return {
    counts: summarizeApplications(rows.map((row) => row.status)),
    recentApplications,
    completeness: buildProfileCompleteness({
      bio: (profileRes.data?.bio as string | null) ?? null,
      phoneNumber: (profileRes.data?.phone_number as string | null) ?? null,
      educationLevel: (profileRes.data?.education_level as string | null) ?? null,
      yearsOfExperience: (profileRes.data?.years_of_experience as number | null) ?? null,
      experienceSummary: (profileRes.data?.experience_summary as string | null) ?? null,
      skillCount: skillCountRes.count ?? 0,
      portfolioCount: portfolioCountRes.count ?? 0,
    }),
    latestVacancies: vacancies.map((row) => {
      const company = Array.isArray(row.companies) ? row.companies[0] : row.companies;
      return {
        id: row.id,
        title: row.title,
        companyName: company?.name ?? null,
        location: row.location,
        type: row.type,
        createdAt: row.created_at,
      };
    }),
  };
}

// -----------------------------------------------------------------------------
// Recruiter
// -----------------------------------------------------------------------------

export async function getRecruiterOverview(actor: CurrentUser): Promise<RecruiterOverview> {
  if (actor.role !== "recruiter") {
    throw new AppError("Ringkasan ini hanya tersedia untuk rekruter.", "FORBIDDEN", 403);
  }

  const supabase = await createClient();

  // Company scope comes from the membership table, the single source of truth
  // (migration 20261128100000). Pending and verified memberships may manage the
  // company; revoked ones may not.
  const membershipRes = await supabase
    .from("company_memberships")
    .select("company_id, membership_status")
    .eq("user_id", actor.id)
    .in("membership_status", ["pending", "verified"]);

  if (membershipRes.error) {
    throw dbError("Gagal memuat keanggotaan perusahaan Anda.");
  }

  const companyIds = [
    ...new Set((membershipRes.data ?? []).map((row) => row.company_id as string)),
  ];

  if (companyIds.length === 0) {
    return {
      companies: [],
      publishedJobs: 0,
      totalApplicants: 0,
      awaitingReview: 0,
      vacancies: [],
    };
  }

  const [companiesRes, jobsRes] = await Promise.all([
    supabase.from("companies").select("id, name").in("id", companyIds).order("name"),
    supabase
      .from("jobs")
      .select("id, title, status, created_at")
      .in("company_id", companyIds)
      .order("created_at", { ascending: false }),
  ]);

  if (companiesRes.error) {
    throw dbError("Gagal memuat data perusahaan Anda.");
  }
  if (jobsRes.error) {
    throw dbError("Gagal memuat lowongan perusahaan Anda.");
  }

  const jobs = (jobsRes.data ?? []) as unknown as Array<{
    id: string;
    title: string;
    status: VacancySummary["status"];
    created_at: string;
  }>;

  const jobIds = jobs.map((job) => job.id);

  let applications: Array<{ job_id: string; status: ApplicationStatus }> = [];

  if (jobIds.length > 0) {
    const applicationsRes = await supabase
      .from("applications")
      .select("job_id, status")
      .in("job_id", jobIds);

    if (applicationsRes.error) {
      throw dbError("Gagal memuat lamaran untuk lowongan Anda.");
    }

    applications = (applicationsRes.data ?? []) as Array<{
      job_id: string;
      status: ApplicationStatus;
    }>;
  }

  return {
    companies: (companiesRes.data ?? []) as RecruiterCompany[],
    publishedJobs: jobs.filter((job) => job.status === "published").length,
    totalApplicants: applications.length,
    awaitingReview: summarizeApplications(applications.map((a) => a.status)).inReview,
    vacancies: summarizeVacancies(jobs, applications),
  };
}

// -----------------------------------------------------------------------------
// Admin
// -----------------------------------------------------------------------------

export async function getAdminOverview(): Promise<AdminOverview> {
  const supabase = await createClient();

  const [usersRes, companiesRes, pendingRes, publishedRes] = await Promise.all([
    supabase.from("users").select("id", { count: "exact", head: true }),
    supabase.from("companies").select("id", { count: "exact", head: true }),
    supabase
      .from("company_memberships")
      .select("id", { count: "exact", head: true })
      .eq("membership_status", "pending"),
    supabase.from("jobs").select("id", { count: "exact", head: true }).eq("status", "published"),
  ]);

  if (usersRes.error || companiesRes.error || pendingRes.error || publishedRes.error) {
    throw dbError("Gagal menghitung statistik platform.");
  }

  return {
    totalUsers: usersRes.count ?? 0,
    totalCompanies: companiesRes.count ?? 0,
    pendingVerifications: pendingRes.count ?? 0,
    publishedJobs: publishedRes.count ?? 0,
  };
}
