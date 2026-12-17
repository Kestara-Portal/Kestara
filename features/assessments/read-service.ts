import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/utils/errors";

import {
  normaliseAssessmentFilters,
  toCandidateAssessmentAttemptDTO,
  toCandidateAssessmentDetailDTO,
  toCandidateAssessmentSummaryDTO,
  type AssessmentAttemptRow,
  type CandidateAssessmentAttemptDTO,
  type CandidateAssessmentCatalogue,
  type CandidateAssessmentDetailDTO,
  type CandidateAssessmentSummaryRow,
} from "./dto";
import { validateAssessmentId, type SubmitAssessmentInput } from "./validations";

/**
 * E06-R: pembacaan tes kompetensi dan pertanyaan oleh Pencari Kerja.
 *
 * Seluruh query melewati RPC `list_published_assessments_for_candidate` dan
 * `get_published_assessment_for_candidate` yang hanya mengembalikan tes
 * berstatus `published` tanpa `is_correct` maupun `explanation`.
 */

function toCandidateReadError(code: string | undefined, fallbackMessage: string): AppError {
  if (code === "42501") {
    return new AppError(
      "Asesmen kompetensi hanya dapat diakses oleh akun pencari kerja yang aktif.",
      "FORBIDDEN",
      403,
    );
  }
  if (code === "P0002") {
    return new AppError(
      "Tes kompetensi tidak ditemukan atau belum tersedia.",
      "NOT_FOUND",
      404,
    );
  }
  if (code === "22023" || code === "23514" || code === "23502" || code === "22P02") {
    return new AppError(
      "Jawaban yang dikirim belum lengkap atau tidak valid. Pastikan seluruh pertanyaan terjawab.",
      "VALIDATION_ERROR",
      422,
    );
  }
  return new AppError(fallbackMessage, "ASSESSMENT_READ_FAILED", 500);
}

export async function listPublishedAssessmentsForCandidate(
  rawParams: { q?: string | string[]; category?: string | string[] } = {},
): Promise<CandidateAssessmentCatalogue> {
  const filters = normaliseAssessmentFilters(rawParams);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("list_published_assessments_for_candidate");

  if (error) {
    console.error("listPublishedAssessmentsForCandidate gagal:", error.code);
    throw toCandidateReadError(error.code, "Daftar tes kompetensi gagal dimuat.");
  }

  const allItems = ((data ?? []) as unknown as CandidateAssessmentSummaryRow[]).map(
    toCandidateAssessmentSummaryDTO,
  );

  const categories = [...new Set(allItems.map((item) => item.category))].sort((a, b) =>
    a.localeCompare(b, "id"),
  );

  const loweredQuery = filters.query.toLowerCase();
  const filteredItems = allItems.filter((item) => {
    if (filters.category && item.category !== filters.category) return false;
    if (loweredQuery.length === 0) return true;
    return (
      item.title.toLowerCase().includes(loweredQuery) ||
      item.category.toLowerCase().includes(loweredQuery) ||
      (item.skillTag?.toLowerCase().includes(loweredQuery) ?? false) ||
      item.description.toLowerCase().includes(loweredQuery)
    );
  });

  return {
    items: filteredItems,
    total: filteredItems.length,
    categories,
    filters,
  };
}

export async function getPublishedAssessmentForCandidate(
  id: string,
): Promise<CandidateAssessmentDetailDTO> {
  const idError = validateAssessmentId(id);
  if (idError) {
    throw new AppError("Tes kompetensi tidak ditemukan.", "NOT_FOUND", 404);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_published_assessment_for_candidate", {
    p_assessment_id: id.trim(),
  });

  if (error) {
    console.error("getPublishedAssessmentForCandidate gagal:", error.code);
    throw toCandidateReadError(error.code, "Pertanyaan asesmen gagal dimuat.");
  }

  if (!data || typeof data !== "object") {
    throw new AppError("Tes kompetensi tidak ditemukan atau belum tersedia.", "NOT_FOUND", 404);
  }

  return toCandidateAssessmentDetailDTO(
    data as Parameters<typeof toCandidateAssessmentDetailDTO>[0],
  );
}

export async function getLatestAttemptForCandidate(
  assessmentId: string,
  userId: string,
  passingScore: number,
): Promise<CandidateAssessmentAttemptDTO | null> {
  if (validateAssessmentId(assessmentId)) return null;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assessment_attempts")
    .select(
      "id, assessment_id, user_id, earned_points, total_points, score, passed, answered_count, total_questions, submitted_at",
    )
    .eq("assessment_id", assessmentId.trim())
    .eq("user_id", userId)
    .order("submitted_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return toCandidateAssessmentAttemptDTO(
    data as unknown as AssessmentAttemptRow,
    passingScore,
  );
}

export async function submitAssessmentAttempt(
  assessmentId: string,
  input: SubmitAssessmentInput,
): Promise<CandidateAssessmentAttemptDTO> {
  const idError = validateAssessmentId(assessmentId);
  if (idError) {
    throw new AppError("Tes kompetensi tidak ditemukan.", "NOT_FOUND", 404);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_assessment_attempt", {
    p_assessment_id: assessmentId.trim(),
    p_answers: input.answers,
  });

  if (error) {
    console.error("submitAssessmentAttempt gagal:", error.code);
    throw toCandidateReadError(error.code, "Jawaban asesmen gagal dikirim. Coba lagi nanti.");
  }

  if (!data || typeof data !== "object") {
    throw new AppError("Gagal memproses hasil pengiriman jawaban.", "ASSESSMENT_SUBMIT_FAILED", 500);
  }

  const payload = data as Record<string, unknown>;
  return {
    attemptId: String(payload.attemptId ?? ""),
    assessmentId: String(payload.assessmentId ?? assessmentId),
    earnedPoints: Number(payload.earnedPoints ?? 0),
    totalPoints: Number(payload.totalPoints ?? 0),
    score: Number(payload.score ?? 0),
    passed: Boolean(payload.passed),
    passingScore: Number(payload.passingScore ?? 0),
    answeredCount: Number(payload.answeredCount ?? 0),
    totalQuestions: Number(payload.totalQuestions ?? 0),
    submittedAt: String(payload.submittedAt ?? new Date().toISOString()),
  };
}
