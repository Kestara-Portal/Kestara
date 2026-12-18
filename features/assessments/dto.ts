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

// -----------------------------------------------------------------------------
// E06-R: Proyeksi aman untuk pencari kerja (tanpa isCorrect & explanation)
// -----------------------------------------------------------------------------

export const ASSESSMENT_SEARCH_MAX = 80;
export const ASSESSMENT_CATEGORY_FILTER_MAX = 60;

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

export interface CandidateAssessmentSummaryDTO {
  id: string;
  title: string;
  category: string;
  skillTag: string | null;
  description: string;
  durationMinutes: number | null;
  passingScore: number;
  questionCount: number;
  createdAt: string;
}

export interface CandidateAssessmentDetailDTO {
  id: string;
  title: string;
  category: string;
  skillTag: string | null;
  description: string;
  durationMinutes: number | null;
  passingScore: number;
  questionCount: number;
  questions: CandidateAssessmentQuestionDTO[];
}

export interface CandidateAssessmentFilters {
  query: string;
  category: string | null;
}

export interface CandidateAssessmentCatalogue {
  items: CandidateAssessmentSummaryDTO[];
  total: number;
  categories: string[];
  filters: CandidateAssessmentFilters;
}

export interface CandidateAssessmentSummaryRow {
  id: string;
  title: string;
  category: string;
  skill_tag: string | null;
  description: string;
  duration_minutes: number | null;
  passing_score: number;
  question_count: number;
  created_at: string;
}

export function normaliseAssessmentFilters(params: {
  q?: string | string[];
  category?: string | string[];
}): CandidateAssessmentFilters {
  const rawQuery = Array.isArray(params.q) ? params.q[0] : params.q;
  const rawCategory = Array.isArray(params.category) ? params.category[0] : params.category;

  const query = (rawQuery ?? "").trim().replace(/\s+/g, " ").slice(0, ASSESSMENT_SEARCH_MAX);
  const category = (rawCategory ?? "").trim().slice(0, ASSESSMENT_CATEGORY_FILTER_MAX);

  return { query, category: category.length > 0 ? category : null };
}

export function toCandidateAssessmentSummaryDTO(
  row: CandidateAssessmentSummaryRow,
): CandidateAssessmentSummaryDTO {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    skillTag: row.skill_tag,
    description: row.description,
    durationMinutes: row.duration_minutes,
    passingScore: row.passing_score,
    questionCount: Number(row.question_count) || 0,
    createdAt: row.created_at,
  };
}

/**
 * Memilih secara eksplisit hanya kolom aman untuk kandidat agar kunci jawaban
 * (`isCorrect` / `is_correct`) maupun pembahasan (`explanation`) tidak pernah
 * terbawa ke boundary klien.
 */
export function toCandidateAssessmentDetailDTO(raw: {
  id: string;
  title: string;
  category: string;
  skillTag?: string | null;
  description: string;
  durationMinutes?: number | null;
  passingScore: number;
  questionCount?: number;
  questions?: Array<{
    id: string;
    prompt: string;
    questionType?: string;
    points: number;
    sortOrder: number;
    options?: Array<{
      id: string;
      label: string;
      sortOrder: number;
    }>;
  }>;
}): CandidateAssessmentDetailDTO {
  const safeQuestions: CandidateAssessmentQuestionDTO[] = [...(raw.questions ?? [])]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((question) => ({
      id: question.id,
      prompt: question.prompt,
      questionType: "multiple_choice",
      points: question.points,
      sortOrder: question.sortOrder,
      options: [...(question.options ?? [])]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((option) => ({
          id: option.id,
          label: option.label,
          sortOrder: option.sortOrder,
        })),
    }));

  return {
    id: raw.id,
    title: raw.title,
    category: raw.category,
    skillTag: raw.skillTag ?? null,
    description: raw.description,
    durationMinutes: raw.durationMinutes ?? null,
    passingScore: raw.passingScore,
    questionCount: raw.questionCount ?? safeQuestions.length,
    questions: safeQuestions,
  };
}

export interface CandidateAssessmentAttemptDTO {
  attemptId: string;
  assessmentId: string;
  earnedPoints: number;
  totalPoints: number;
  score: number;
  passed: boolean;
  passingScore: number;
  answeredCount: number;
  totalQuestions: number;
  submittedAt: string;
}

export interface AssessmentAttemptRow {
  id: string;
  assessment_id: string;
  user_id: string;
  earned_points: number;
  total_points: number;
  score: number;
  passed: boolean;
  answered_count: number;
  total_questions: number;
  submitted_at: string;
}

export function toCandidateAssessmentAttemptDTO(
  row: AssessmentAttemptRow,
  passingScore: number,
): CandidateAssessmentAttemptDTO {
  return {
    attemptId: row.id,
    assessmentId: row.assessment_id,
    earnedPoints: row.earned_points,
    totalPoints: row.total_points,
    score: row.score,
    passed: row.passed,
    passingScore,
    answeredCount: row.answered_count,
    totalQuestions: row.total_questions,
    submittedAt: row.submitted_at,
  };
}
