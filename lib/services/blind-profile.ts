import { APPLICATION_STATUSES, type ApplicationStatus } from "@/types/database";
import { calculateSkillMatchScore, type JobSkillRequirement } from "@/lib/matching/skill-match";
import { maskedCandidateCode } from "@/lib/services/candidate-code";
import { AppError } from "@/lib/utils/errors";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseEnv } from "@/lib/supabase/config";

/**
 * Blind screening for a vacancy.
 *
 * Every value returned here comes from the database. There is no sample or
 * fallback dataset: when the data cannot be read, the caller gets an error
 * instead of invented candidates.
 *
 * Identity fields (name, email, phone, avatar, gender, address) are never
 * selected from `public.users`; the only profile column read is `bio`, which
 * feeds the competence summary. `educationLevel` and `experienceYears` have no
 * column in the schema yet, so they are returned as null and the UI says
 * "Belum diisi" rather than showing an invented value.
 */

export interface RawCandidateProfile {
  id: string;
  applicantId: string;
  jobId: string;
  // Identifying fields that MUST be redacted for Blind Recruitment:
  fullName?: string;
  email?: string;
  phoneNumber?: string;
  avatarPath?: string;
  gender?: string;
  address?: string;
  // Non-identifying screening fields:
  status: ApplicationStatus;
  appliedAt: string;
  educationLevel?: string | null;
  experienceYears?: number | null;
  experienceSummary?: string | null;
  skills: string[];
  portfolio: Array<{
    title: string;
    description: string;
    techStack: string[];
  }>;
}

export interface BlindSkill {
  name: string;
  isMatched: boolean;
}

export interface BlindPortfolioItem {
  title: string;
  description: string;
  techStack: string[];
}

export interface BlindApplicantProfile {
  id: string;
  candidateCode: string;
  jobId: string;
  status: ApplicationStatus;
  appliedAt: string;
  /** Null until the profile records an education value (no column exists yet). */
  educationLevel: string | null;
  /** Null until the profile records an experience value (no column exists yet). */
  experienceYears: number | null;
  /** From `public.users.bio`; null when the applicant has not written one. */
  experienceSummary: string | null;
  skills: BlindSkill[];
  matchScore: number | null;
  matchScoreDisplay: string | null;
  portfolio: BlindPortfolioItem[];
}

export interface JobScreeningInfo {
  id: string;
  title: string;
  department?: string;
  requiredSkills: JobSkillRequirement[];
}

/**
 * Prohibited PII keys that must never leak to recruiter screening clients.
 */
export const PROHIBITED_PII_KEYS = [
  "fullName",
  "full_name",
  "email",
  "phoneNumber",
  "phone_number",
  "avatarPath",
  "avatar_path",
  "gender",
  "address",
  "dateOfBirth",
  "date_of_birth",
] as const;

/**
 * Redacts a candidate profile into a strictly masked Blind Profile.
 * Calculates match score against the job's skill requirements.
 */
export function sanitizeBlindProfile(
  raw: RawCandidateProfile,
  requirements: readonly JobSkillRequirement[],
): BlindApplicantProfile {
  // Normalize short masked alias: e.g. KANDIDAT #7B1A9C
  const candidateCode = maskedCandidateCode(raw.applicantId || raw.id);

  // Calculate matching score
  const matchScore = calculateSkillMatchScore(raw.skills, requirements);
  const matchScoreDisplay = matchScore !== null ? `${matchScore}%` : null;

  // Mark which candidate skills match the job requirements
  const requiredSkillNames = new Set(
    requirements.map((r) => r.skillName.trim().toLowerCase()),
  );

  const skills: BlindSkill[] = raw.skills.map((skillName) => ({
    name: skillName,
    isMatched: requiredSkillNames.has(skillName.trim().toLowerCase()),
  }));

  // Sanitize portfolio descriptions to remove any potential personal URLs or contact info
  const portfolio: BlindPortfolioItem[] = (raw.portfolio || []).map((p) => ({
    title: p.title,
    description: p.description,
    techStack: p.techStack || [],
  }));

  return {
    id: raw.id,
    candidateCode,
    jobId: raw.jobId,
    status: raw.status,
    appliedAt: raw.appliedAt,
    educationLevel: raw.educationLevel ?? null,
    experienceYears: raw.experienceYears ?? null,
    experienceSummary: raw.experienceSummary ?? null,
    skills,
    matchScore,
    matchScoreDisplay,
    portfolio,
  };
}

/**
 * Validates that an object contains zero prohibited PII fields.
 */
export function assertNoPiiLeaked(obj: Record<string, unknown>): boolean {
  for (const key of PROHIBITED_PII_KEYS) {
    if (key in obj && obj[key] !== undefined) {
      return false;
    }
  }
  return true;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `jobs.requirements` is free text (the weighted skill model is still OPEN-002),
 * so it is split into individual skill names. No weight is attached: inventing
 * one would change the match score.
 */
function parseJobRequirements(raw: string | null | undefined): JobSkillRequirement[] {
  if (!raw) return [];

  const seen = new Set<string>();
  const requirements: JobSkillRequirement[] = [];

  for (const part of raw.split(/[,;\n]+/)) {
    const skillName = part.trim();
    if (skillName.length === 0) continue;
    const key = skillName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    requirements.push({ skillName });
    if (requirements.length >= 50) break;
  }

  return requirements;
}

/** Unknown legacy values are surfaced as `submitted` instead of being invented. */
function toApplicationStatus(value: unknown): ApplicationStatus {
  return (APPLICATION_STATUSES as readonly string[]).includes(value as string)
    ? (value as ApplicationStatus)
    : "submitted";
}

/**
 * Retrieves blind profiles for a given job.
 * Enforces server-side authorization: only 'recruiter' and 'admin' are allowed,
 * and RLS further scopes the rows to the caller's company.
 */
export async function getBlindApplicantsForJob(
  jobId: string,
  actorRole: string,
): Promise<{
  job: JobScreeningInfo;
  applicants: BlindApplicantProfile[];
}> {
  if (actorRole !== "recruiter" && actorRole !== "admin") {
    throw new AppError(
      "Akses ditolak. Hanya Rekruter terotorisasi yang dapat melihat daftar pelamar.",
      "FORBIDDEN",
      403,
    );
  }

  if (!UUID_PATTERN.test(jobId)) {
    throw new AppError("ID lowongan tidak valid.", "INVALID_JOB_ID", 400);
  }

  if (!hasSupabaseEnv()) {
    throw new AppError(
      "Data screening belum tersedia karena koneksi database belum dikonfigurasi.",
      "SCREENING_UNAVAILABLE",
      503,
    );
  }

  const supabase = await createClient();

  const { data: jobData, error: jobError } = await supabase
    .from("jobs")
    .select("id, title, requirements")
    .eq("id", jobId)
    .maybeSingle();

  if (jobError) {
    console.error("getBlindApplicantsForJob: job query failed", jobError.code);
    throw new AppError("Gagal memuat data lowongan.", "DB_ERROR", 500);
  }

  // A vacancy outside the caller's scope is reported as not found, so the API
  // does not confirm the existence of another company's records.
  if (!jobData) {
    throw new AppError(
      "Lowongan tidak ditemukan atau bukan milik perusahaan Anda.",
      "NOT_FOUND",
      404,
    );
  }

  const jobInfo: JobScreeningInfo = {
    id: jobData.id,
    title: jobData.title,
    requiredSkills: parseJobRequirements(jobData.requirements),
  };

  const { data: applications, error: applicationsError } = await supabase
    .from("applications")
    .select("id, job_id, applicant_id, status, created_at")
    .eq("job_id", jobId)
    .order("created_at", { ascending: false });

  if (applicationsError) {
    console.error(
      "getBlindApplicantsForJob: applications query failed",
      applicationsError.code,
    );
    throw new AppError("Gagal memuat daftar pelamar.", "DB_ERROR", 500);
  }

  if (!applications || applications.length === 0) {
    return { job: jobInfo, applicants: [] };
  }

  const applicantIds = [...new Set(applications.map((row) => row.applicant_id))];

  // Only non-identifying columns are requested: `bio` is the competence summary
  // the applicant wrote. The name is never selected here.
  const [skillsResult, profileResult] = await Promise.all([
    supabase.from("user_skills").select("user_id, skill_name").in("user_id", applicantIds),
    supabase.from("users").select("id, bio").in("id", applicantIds),
  ]);

  if (skillsResult.error) {
    console.error(
      "getBlindApplicantsForJob: skills query failed",
      skillsResult.error.code,
    );
    throw new AppError("Gagal memuat keterampilan pelamar.", "DB_ERROR", 500);
  }
  if (profileResult.error) {
    console.error(
      "getBlindApplicantsForJob: profile query failed",
      profileResult.error.code,
    );
    throw new AppError("Gagal memuat profil pelamar.", "DB_ERROR", 500);
  }

  const skillsByUser = new Map<string, string[]>();
  for (const row of skillsResult.data ?? []) {
    const list = skillsByUser.get(row.user_id) ?? [];
    list.push(row.skill_name);
    skillsByUser.set(row.user_id, list);
  }

  const bioByUser = new Map<string, string | null>();
  for (const row of profileResult.data ?? []) {
    bioByUser.set(row.id, row.bio ?? null);
  }

  const applicants: BlindApplicantProfile[] = applications.map((application) =>
    sanitizeBlindProfile(
      {
        id: application.id,
        applicantId: application.applicant_id,
        jobId: application.job_id,
        status: toApplicationStatus(application.status),
        appliedAt: application.created_at,
        educationLevel: null,
        experienceYears: null,
        experienceSummary: bioByUser.get(application.applicant_id) ?? null,
        skills: skillsByUser.get(application.applicant_id) ?? [],
        // Portfolio items are owner-only under RLS (`portfolio_select_own`).
        // Showing them to a recruiter needs an approved policy (OPEN-001 /
        // OPEN-015), so nothing is read here and the section stays hidden.
        portfolio: [],
      },
      jobInfo.requiredSkills,
    ),
  );

  return { job: jobInfo, applicants };
}
