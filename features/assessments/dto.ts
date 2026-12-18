/**
 * E06-C: bentuk data kategori tes kompetensi dan bank soal untuk panel admin.
 * Aman dipakai di client: tidak mengimpor modul server dan tidak menyimpan
 * aturan akses.
 */

export const ASSESSMENT_STATUSES = ["draft", "published", "archived"] as const;
export type AssessmentStatus = (typeof ASSESSMENT_STATUSES)[number];

export const ASSESSMENT_INITIAL_STATUSES = ["draft", "published"] as const;
export type AssessmentInitialStatus = (typeof ASSESSMENT_INITIAL_STATUSES)[number];

export const ASSESSMENT_STATUS_LABELS: Record<AssessmentStatus, string> = {
  draft: "Draf",
  published: "Terbit",
  archived: "Arsip",
};

export const ASSESSMENT_SUGGESTED_CATEGORIES = [
  "Teknis",
  "Logika & Analitik",
  "Komunikasi",
  "Bahasa Inggris",
  "Kesiapan Kerja",
] as const;

export const QUESTION_TYPES = ["multiple_choice"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const ATTEMPT_STATUSES = ["in_progress", "completed"] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

export const CERTIFICATE_STATUSES = ["active", "revoked"] as const;
export type CertificateStatus = (typeof CERTIFICATE_STATUSES)[number];

export const CERTIFICATE_STATUS_LABELS: Record<CertificateStatus, string> = {
  active: "Aktif",
  revoked: "Dicabut",
};

export function isCertificateStatus(value: unknown): value is CertificateStatus {
  return (
    typeof value === "string" &&
    (CERTIFICATE_STATUSES as readonly string[]).includes(value)
  );
}

export function certificateStatusLabel(status: CertificateStatus): string {
  return CERTIFICATE_STATUS_LABELS[status];
}

export function isAssessmentStatus(value: unknown): value is AssessmentStatus {
  return (
    typeof value === "string" &&
    (ASSESSMENT_STATUSES as readonly string[]).includes(value)
  );
}

export function assessmentStatusLabel(status: AssessmentStatus): string {
  return ASSESSMENT_STATUS_LABELS[status];
}

/** Teks durasi yang jujur: null berarti belum dicantumkan, bukan 0 menit. */
export function assessmentDurationLabel(minutes: number | null): string {
  return typeof minutes === "number" && Number.isFinite(minutes)
    ? `± ${minutes} menit`
    : "Durasi belum dicantumkan";
}

export function formatAssessmentDate(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export interface AssessmentOptionAdminDTO {
  id: string;
  label: string;
  isCorrect: boolean;
  sortOrder: number;
}

export interface AssessmentQuestionAdminDTO {
  id: string;
  assessmentId: string;
  prompt: string;
  questionType: QuestionType;
  points: number;
  sortOrder: number;
  explanation: string | null;
  options: AssessmentOptionAdminDTO[];
}

export interface AssessmentSummaryDTO {
  id: string;
  title: string;
  category: string;
  skillTag: string | null;
  description: string;
  durationMinutes: number | null;
  passingScore: number;
  status: AssessmentStatus;
  questionCount: number;
  questions: AssessmentQuestionAdminDTO[];
  createdAt: string;
  updatedAt: string;
}

/** Baris mentah tabel public.assessments. */
export interface AssessmentRow {
  id: string;
  title: string;
  category: string;
  skill_tag: string | null;
  description: string;
  duration_minutes: number | null;
  passing_score: number;
  status: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

/** Baris mentah tabel public.assessment_questions. */
export interface AssessmentQuestionRow {
  id: string;
  assessment_id: string;
  prompt: string;
  question_type: string;
  points: number;
  sort_order: number;
  explanation: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

/** Baris mentah tabel public.assessment_options. */
export interface AssessmentOptionRow {
  id: string;
  question_id: string;
  label: string;
  is_correct: boolean;
  sort_order: number;
  created_at: string;
}

export function toAssessmentOptionAdminDTO(row: AssessmentOptionRow): AssessmentOptionAdminDTO {
  return {
    id: row.id,
    label: row.label,
    isCorrect: row.is_correct,
    sortOrder: row.sort_order,
  };
}

export function toAssessmentQuestionAdminDTO(
  row: AssessmentQuestionRow,
  options: AssessmentOptionRow[],
): AssessmentQuestionAdminDTO {
  const sortedOptions = [...options]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(toAssessmentOptionAdminDTO);

  return {
    id: row.id,
    assessmentId: row.assessment_id,
    prompt: row.prompt,
    questionType: "multiple_choice",
    points: row.points,
    sortOrder: row.sort_order,
    explanation: row.explanation,
    options: sortedOptions,
  };
}

export function toAssessmentSummaryDTO(
  row: AssessmentRow,
  questions: AssessmentQuestionAdminDTO[] = [],
): AssessmentSummaryDTO {
  const sortedQuestions = [...questions].sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    skillTag: row.skill_tag,
    description: row.description,
    durationMinutes: row.duration_minutes,
    passingScore: row.passing_score,
    status: isAssessmentStatus(row.status) ? row.status : "draft",
    questionCount: sortedQuestions.length,
    questions: sortedQuestions,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Baris mentah tabel public.assessment_attempts. */
export interface AssessmentAttemptRow {
  id: string;
  assessment_id: string;
  user_id: string;
  status: string;
  earned_points: number;
  max_points: number;
  score: number | null;
  passed: boolean;
  passing_score_snapshot: number;
  started_at: string;
  completed_at: string | null;
  evaluated_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Baris mentah tabel public.assessment_certificates. */
export interface AssessmentCertificateRow {
  id: string;
  attempt_id: string;
  assessment_id: string;
  user_id: string;
  certificate_number: string;
  assessment_title_snapshot: string;
  skill_tag_snapshot: string | null;
  score_snapshot: number;
  status: string;
  issued_at: string;
  revoked_at: string | null;
  revoked_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssessmentCertificateDTO {
  id: string;
  attemptId: string;
  assessmentId: string;
  userId: string;
  certificateNumber: string;
  assessmentTitleSnapshot: string;
  skillTagSnapshot: string | null;
  scoreSnapshot: number;
  status: CertificateStatus;
  issuedAt: string;
  revokedAt: string | null;
  revokedReason: string | null;
}

export interface AssessmentEvaluationRecapItemDTO {
  attemptId: string;
  assessmentId: string;
  assessmentTitle: string;
  userId: string;
  candidateName: string;
  status: AttemptStatus;
  earnedPoints: number;
  maxPoints: number;
  score: number | null;
  passed: boolean;
  passingScoreSnapshot: number;
  completedAt: string | null;
  evaluatedAt: string | null;
  certificate: AssessmentCertificateDTO | null;
}

export interface CandidateAssessmentOptionDTO {
  id: string;
  label: string;
  sortOrder: number;
}

export interface CandidateAssessmentQuestionDTO {
  id: string;
  prompt: string;
  questionType: QuestionType;
  points: number;
  sortOrder: number;
  options: CandidateAssessmentOptionDTO[];
}

export interface CandidateAssessmentDetailDTO {
  id: string;
  title: string;
  category: string;
  skillTag: string | null;
  description: string;
  durationMinutes: number | null;
  passingScore: number;
  status: AssessmentStatus;
  questionCount: number;
  questions: CandidateAssessmentQuestionDTO[];
  updatedAt: string;
}

export interface CandidateAttemptSummaryDTO {
  id: string;
  assessmentId: string;
  assessmentTitle: string;
  status: AttemptStatus;
  earnedPoints: number;
  maxPoints: number;
  score: number | null;
  passed: boolean;
  passingScoreSnapshot: number;
  completedAt: string | null;
  evaluatedAt: string | null;
  certificate: AssessmentCertificateDTO | null;
}

export interface CandidateAssessmentSummaryDTO {
  id: string;
  title: string;
  category: string;
  skillTag: string | null;
  description: string;
  durationMinutes: number | null;
  passingScore: number;
  questionCount: number;
  latestAttempt: CandidateAttemptSummaryDTO | null;
  activeCertificate: AssessmentCertificateDTO | null;
  updatedAt: string;
}

export function toAssessmentCertificateDTO(
  row: AssessmentCertificateRow,
): AssessmentCertificateDTO {
  return {
    id: row.id,
    attemptId: row.attempt_id,
    assessmentId: row.assessment_id,
    userId: row.user_id,
    certificateNumber: row.certificate_number,
    assessmentTitleSnapshot: row.assessment_title_snapshot,
    skillTagSnapshot: row.skill_tag_snapshot,
    scoreSnapshot: row.score_snapshot,
    status: isCertificateStatus(row.status) ? row.status : "revoked",
    issuedAt: row.issued_at,
    revokedAt: row.revoked_at,
    revokedReason: row.revoked_reason,
  };
}

export function toCandidateAttemptSummaryDTO(
  row: AssessmentAttemptRow,
  assessmentTitle: string,
  certificate: AssessmentCertificateDTO | null,
): CandidateAttemptSummaryDTO {
  return {
    id: row.id,
    assessmentId: row.assessment_id,
    assessmentTitle,
    status: row.status === "completed" ? "completed" : "in_progress",
    earnedPoints: row.earned_points,
    maxPoints: row.max_points,
    score: row.score,
    passed: row.passed,
    passingScoreSnapshot: row.passing_score_snapshot,
    completedAt: row.completed_at,
    evaluatedAt: row.evaluated_at,
    certificate,
  };
}

export function toAssessmentEvaluationRecapItemDTO(
  row: AssessmentAttemptRow,
  assessmentTitle: string,
  candidateName: string,
  certificate: AssessmentCertificateDTO | null,
): AssessmentEvaluationRecapItemDTO {
  return {
    attemptId: row.id,
    assessmentId: row.assessment_id,
    assessmentTitle,
    userId: row.user_id,
    candidateName,
    status: row.status === "completed" ? "completed" : "in_progress",
    earnedPoints: row.earned_points,
    maxPoints: row.max_points,
    score: row.score,
    passed: row.passed,
    passingScoreSnapshot: row.passing_score_snapshot,
    completedAt: row.completed_at,
    evaluatedAt: row.evaluated_at,
    certificate,
  };
}
