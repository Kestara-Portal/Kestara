import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/utils/errors";

import {
  toAssessmentQuestionAdminDTO,
  toAssessmentSummaryDTO,
  type AssessmentOptionRow,
  type AssessmentQuestionRow,
  type AssessmentRow,
  type AssessmentSummaryDTO,
} from "./dto";
import type { AssessmentQuestionInput, CreateAssessmentInput } from "./validations";

/**
 * E06-C: layanan pengelolaan kategori tes kompetensi & bank soal untuk Admin.
 *
 * Semua pembacaan dan penulisan melewati session client pemanggil sehingga RLS
 * (`public.is_admin()`) dan RPC atomik (`create_assessment_with_questions`,
 * `add_assessment_question`) tetap menjadi penjaga di sisi basis data.
 */

const ASSESSMENT_COLUMNS =
  "id, title, category, skill_tag, description, duration_minutes, passing_score, status, created_by, created_at, updated_at";

const QUESTION_COLUMNS =
  "id, assessment_id, prompt, question_type, points, sort_order, explanation, created_by, created_at, updated_at";

const OPTION_COLUMNS = "id, question_id, label, is_correct, sort_order, created_at";

function toAssessmentError(code: string | undefined, fallbackMessage: string): AppError {
  if (code === "42501") {
    return new AppError(
      "Anda tidak memiliki akses untuk mengelola bank soal tes kompetensi.",
      "FORBIDDEN",
      403,
    );
  }
  if (code === "P0002") {
    return new AppError("Kategori tes kompetensi tidak ditemukan.", "NOT_FOUND", 404);
  }
  if (
    code === "22023" ||
    code === "23514" ||
    code === "23502" ||
    code === "22001" ||
    code === "22P02"
  ) {
    return new AppError(
      "Data tes kompetensi atau bank soal tidak valid. Periksa kembali isian Anda.",
      "VALIDATION_ERROR",
      422,
    );
  }
  return new AppError(fallbackMessage, "ASSESSMENT_OPERATION_FAILED", 500);
}

export async function listAssessmentsForAdmin(): Promise<AssessmentSummaryDTO[]> {
  const supabase = await createClient();

  const { data: assessmentData, error: assessmentError } = await supabase
    .from("assessments")
    .select(ASSESSMENT_COLUMNS)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false });

  if (assessmentError) {
    console.error("listAssessmentsForAdmin gagal:", assessmentError.code);
    throw toAssessmentError(assessmentError.code, "Daftar tes kompetensi gagal dimuat.");
  }

  const assessmentRows = (assessmentData ?? []) as unknown as AssessmentRow[];
  if (assessmentRows.length === 0) return [];

  const assessmentIds = assessmentRows.map((row) => row.id);
  const { data: questionData, error: questionError } = await supabase
    .from("assessment_questions")
    .select(QUESTION_COLUMNS)
    .in("assessment_id", assessmentIds)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (questionError) {
    console.error("listAssessmentsForAdmin (questions) gagal:", questionError.code);
    throw toAssessmentError(questionError.code, "Bank soal gagal dimuat.");
  }

  const questionRows = (questionData ?? []) as unknown as AssessmentQuestionRow[];
  const questionIds = questionRows.map((q) => q.id);

  let optionRows: AssessmentOptionRow[] = [];
  if (questionIds.length > 0) {
    const { data: optionData, error: optionError } = await supabase
      .from("assessment_options")
      .select(OPTION_COLUMNS)
      .in("question_id", questionIds)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (optionError) {
      console.error("listAssessmentsForAdmin (options) gagal:", optionError.code);
      throw toAssessmentError(optionError.code, "Pilihan jawaban bank soal gagal dimuat.");
    }

    optionRows = (optionData ?? []) as unknown as AssessmentOptionRow[];
  }

  const optionsByQuestion = new Map<string, AssessmentOptionRow[]>();
  for (const opt of optionRows) {
    const existing = optionsByQuestion.get(opt.question_id) ?? [];
    existing.push(opt);
    optionsByQuestion.set(opt.question_id, existing);
  }

  const questionsByAssessment = new Map<string, ReturnType<typeof toAssessmentQuestionAdminDTO>[]>();
  for (const q of questionRows) {
    const dto = toAssessmentQuestionAdminDTO(q, optionsByQuestion.get(q.id) ?? []);
    const existing = questionsByAssessment.get(q.assessment_id) ?? [];
    existing.push(dto);
    questionsByAssessment.set(q.assessment_id, existing);
  }

  return assessmentRows.map((row) =>
    toAssessmentSummaryDTO(row, questionsByAssessment.get(row.id) ?? []),
  );
}

export async function getAssessmentForAdmin(id: string): Promise<AssessmentSummaryDTO> {
  const supabase = await createClient();

  const { data: assessmentData, error: assessmentError } = await supabase
    .from("assessments")
    .select(ASSESSMENT_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (assessmentError) {
    console.error("getAssessmentForAdmin gagal:", assessmentError.code);
    throw toAssessmentError(assessmentError.code, "Tes kompetensi gagal dimuat.");
  }

  const assessmentRow = assessmentData as unknown as AssessmentRow | null;
  if (!assessmentRow) {
    throw new AppError("Kategori tes kompetensi tidak ditemukan.", "NOT_FOUND", 404);
  }

  const { data: questionData, error: questionError } = await supabase
    .from("assessment_questions")
    .select(QUESTION_COLUMNS)
    .eq("assessment_id", id)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (questionError) {
    console.error("getAssessmentForAdmin (questions) gagal:", questionError.code);
    throw toAssessmentError(questionError.code, "Bank soal gagal dimuat.");
  }

  const questionRows = (questionData ?? []) as unknown as AssessmentQuestionRow[];
  const questionIds = questionRows.map((q) => q.id);

  let optionRows: AssessmentOptionRow[] = [];
  if (questionIds.length > 0) {
    const { data: optionData, error: optionError } = await supabase
      .from("assessment_options")
      .select(OPTION_COLUMNS)
      .in("question_id", questionIds)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (optionError) {
      console.error("getAssessmentForAdmin (options) gagal:", optionError.code);
      throw toAssessmentError(optionError.code, "Pilihan jawaban bank soal gagal dimuat.");
    }

    optionRows = (optionData ?? []) as unknown as AssessmentOptionRow[];
  }

  const optionsByQuestion = new Map<string, AssessmentOptionRow[]>();
  for (const opt of optionRows) {
    const existing = optionsByQuestion.get(opt.question_id) ?? [];
    existing.push(opt);
    optionsByQuestion.set(opt.question_id, existing);
  }

  const questions = questionRows.map((q) =>
    toAssessmentQuestionAdminDTO(q, optionsByQuestion.get(q.id) ?? []),
  );

  return toAssessmentSummaryDTO(assessmentRow, questions);
}

export async function createAssessmentWithQuestions(
  input: CreateAssessmentInput,
): Promise<AssessmentSummaryDTO> {
  const supabase = await createClient();

  const questionsPayload = input.questions.map((question) => ({
    prompt: question.prompt,
    points: question.points,
    explanation: question.explanation,
    options: question.options.map((option) => ({
      label: option.label,
      isCorrect: option.isCorrect,
    })),
  }));

  const { data, error } = await supabase.rpc("create_assessment_with_questions", {
    p_title: input.title,
    p_category: input.category,
    p_skill_tag: input.skillTag,
    p_description: input.description,
    p_duration_minutes: input.durationMinutes,
    p_passing_score: input.passingScore,
    p_status: input.status,
    p_questions: questionsPayload,
  });

  if (error) {
    console.error("createAssessmentWithQuestions gagal:", error.code);
    throw toAssessmentError(
      error.code,
      "Kategori tes kompetensi dan bank soal belum dapat disimpan. Coba lagi nanti.",
    );
  }

  const assessmentId = typeof data === "string" ? data : null;
  if (!assessmentId) {
    throw new AppError("Gagal menerima ID tes yang dibuat.", "ASSESSMENT_OPERATION_FAILED", 500);
  }

  return getAssessmentForAdmin(assessmentId);
}

export async function addQuestionToAssessment(
  assessmentId: string,
  input: AssessmentQuestionInput,
): Promise<string> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("add_assessment_question", {
    p_assessment_id: assessmentId,
    p_prompt: input.prompt,
    p_points: input.points,
    p_explanation: input.explanation,
    p_options: input.options.map((option) => ({
      label: option.label,
      isCorrect: option.isCorrect,
    })),
  });

  if (error) {
    console.error("addQuestionToAssessment gagal:", error.code);
    throw toAssessmentError(error.code, "Soal baru belum dapat ditambahkan ke bank soal.");
  }

  const questionId = typeof data === "string" ? data : null;
  if (!questionId) {
    throw new AppError("Gagal menerima ID soal yang dibuat.", "ASSESSMENT_OPERATION_FAILED", 500);
  }

  return questionId;
}
