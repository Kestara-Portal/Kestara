import type { ApplicationStatus, JobStatus } from "@/types/database";

/**
 * Read models and pure rules behind the role dashboards.
 *
 * Kept free of server-only imports so the aggregation can be unit tested and
 * reused by presentational components, the same split as `application-dto.ts`.
 */

// -----------------------------------------------------------------------------
// Application stages
// -----------------------------------------------------------------------------

/** Still with the recruiter, no decision recorded yet. */
export const IN_REVIEW_STATUSES: readonly ApplicationStatus[] = [
  "submitted",
  "under_review",
  "screening",
  "shortlisted",
] as const;

/** The candidate moved forward (or was accepted). */
export const PROGRESSED_STATUSES: readonly ApplicationStatus[] = [
  "interview",
  "assessment",
  "accepted",
] as const;

/** Waiting on the recruiter's first decision. Drives the recruiter to-do count. */
export const AWAITING_REVIEW_STATUSES: readonly ApplicationStatus[] = [
  "submitted",
  "under_review",
] as const;

export interface ApplicationCounts {
  total: number;
  inReview: number;
  progressed: number;
  closed: number;
}

/**
 * Buckets application statuses into the three numbers the jobseeker dashboard
 * shows. Every status lands in exactly one bucket, so the parts always sum to
 * the total.
 */
export function summarizeApplications(
  statuses: readonly ApplicationStatus[],
): ApplicationCounts {
  let inReview = 0;
  let progressed = 0;
  let closed = 0;

  for (const status of statuses) {
    if (IN_REVIEW_STATUSES.includes(status)) inReview += 1;
    else if (PROGRESSED_STATUSES.includes(status)) progressed += 1;
    else closed += 1;
  }

  return { total: statuses.length, inReview, progressed, closed };
}

// -----------------------------------------------------------------------------
// Profile completeness
// -----------------------------------------------------------------------------

export const PROFILE_CHECKS = [
  { key: "bio", label: "Bio singkat" },
  { key: "phoneNumber", label: "Nomor telepon" },
  { key: "educationLevel", label: "Jenjang pendidikan" },
  { key: "yearsOfExperience", label: "Lama pengalaman kerja" },
  { key: "experienceSummary", label: "Ringkasan pengalaman" },
  { key: "skills", label: "Minimal satu keahlian" },
  { key: "portfolio", label: "Minimal satu portofolio" },
] as const;

export type ProfileCheckKey = (typeof PROFILE_CHECKS)[number]["key"];

export interface ProfileCompleteness {
  completed: number;
  total: number;
  /** Human labels of the checks that are still empty. */
  missing: string[];
}

export function buildProfileCompleteness(input: {
  bio: string | null;
  phoneNumber: string | null;
  educationLevel: string | null;
  yearsOfExperience: number | null;
  experienceSummary: string | null;
  skillCount: number;
  portfolioCount: number;
}): ProfileCompleteness {
  const done: Record<ProfileCheckKey, boolean> = {
    bio: Boolean(input.bio?.trim()),
    phoneNumber: Boolean(input.phoneNumber?.trim()),
    educationLevel: Boolean(input.educationLevel?.trim()),
    yearsOfExperience: input.yearsOfExperience !== null,
    experienceSummary: Boolean(input.experienceSummary?.trim()),
    skills: input.skillCount > 0,
    portfolio: input.portfolioCount > 0,
  };

  const missing = PROFILE_CHECKS.filter((check) => !done[check.key]).map(
    (check) => check.label,
  );

  return {
    completed: PROFILE_CHECKS.length - missing.length,
    total: PROFILE_CHECKS.length,
    missing,
  };
}

// -----------------------------------------------------------------------------
// Vacancy applicant counts
// -----------------------------------------------------------------------------

export interface VacancySummary {
  id: string;
  title: string;
  status: JobStatus;
  applicantCount: number;
  awaitingReviewCount: number;
}

/**
 * Joins a company's vacancies with the applications it received. Vacancies
 * without applications are kept with a zero count so the list stays complete.
 */
export function summarizeVacancies(
  jobs: ReadonlyArray<Pick<VacancySummary, "id" | "title" | "status">>,
  applications: ReadonlyArray<{ job_id: string; status: ApplicationStatus }>,
): VacancySummary[] {
  const perJob = new Map<string, { total: number; awaiting: number }>();

  for (const job of jobs) {
    perJob.set(job.id, { total: 0, awaiting: 0 });
  }

  for (const application of applications) {
    const bucket = perJob.get(application.job_id);
    if (!bucket) continue;
    bucket.total += 1;
    if (AWAITING_REVIEW_STATUSES.includes(application.status)) bucket.awaiting += 1;
  }

  return jobs.map((job) => {
    const bucket = perJob.get(job.id) ?? { total: 0, awaiting: 0 };
    return {
      id: job.id,
      title: job.title,
      status: job.status,
      applicantCount: bucket.total,
      awaitingReviewCount: bucket.awaiting,
    };
  });
}

// -----------------------------------------------------------------------------
// Display helpers
// -----------------------------------------------------------------------------

/** Statuses rendered with the brand tint: the candidate is moving forward. */
const POSITIVE_STATUSES: readonly ApplicationStatus[] = ["interview", "assessment", "accepted"];

export type StatusTone = "progress" | "positive" | "neutral";

export function applicationStatusTone(status: ApplicationStatus): StatusTone {
  if (POSITIVE_STATUSES.includes(status)) return "positive";
  if (IN_REVIEW_STATUSES.includes(status)) return "progress";
  return "neutral";
}

const JOB_STATUS_LABELS: Record<JobStatus, string> = {
  draft: "Draf",
  published: "Terbit",
  closed: "Ditutup",
  archived: "Diarsipkan",
};

export function jobStatusLabel(status: JobStatus): string {
  return JOB_STATUS_LABELS[status] ?? status;
}

/**
 * Date only, in the platform's display timezone. Fixed timezone keeps the
 * server render deterministic; there is no client re-render to disagree with.
 */
export function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}
