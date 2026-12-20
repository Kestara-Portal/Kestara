"use server";

import { revalidatePath } from "next/cache";

import { AuthError, requireRole } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

import {
  addQuestionToAssessment,
  createAssessmentWithQuestions,
} from "./service";
import { submitAssessmentAttempt } from "./read-service";
import type { CandidateAssessmentAttemptDTO } from "./dto";
import {
  addAssessmentQuestionSchema,
  createAssessmentSchema,
  submitAssessmentSchema,
  validateAssessmentId,
} from "./validations";

/**
 * E06-C & E06-R: aksi server pengelolaan bank soal (admin) dan pengiriman
 * jawaban asesmen kompetensi (pencari kerja).
 *
 * Pemeriksaan peran dijalankan lewat requireRole sebelum menyentuh database,
 * dan hasil selalu berbentuk { ok, message, fieldErrors }.
 */

export interface AssessmentActionResult {
  ok: boolean;
  message: string;
  fieldErrors: Record<string, string>;
  assessmentId?: string;
  questionId?: string;
  attempt?: CandidateAssessmentAttemptDTO;
}

const GENERIC_FAILURE = "Terjadi kesalahan. Silakan coba lagi.";

function failure(
  message: string,
  fieldErrors: Record<string, string> = {},
): AssessmentActionResult {
  return { ok: false, message, fieldErrors };
}

function success(
  message: string,
  extra: {
    assessmentId?: string;
    questionId?: string;
    attempt?: CandidateAssessmentAttemptDTO;
  } = {},
): AssessmentActionResult {
  return { ok: true, message, fieldErrors: {}, ...extra };
}

async function runAdminAction(
  work: () => Promise<AssessmentActionResult>,
): Promise<AssessmentActionResult> {
  try {
    await requireRole(["admin"]);
    return await work();
  } catch (error) {
    if (error instanceof AuthError || error instanceof AppError) {
      return failure(error.message);
    }
    console.error("assessment action gagal:", error instanceof Error ? error.name : "unknown");
    return failure(GENERIC_FAILURE);
  }
}

function refreshAssessmentPaths() {
  revalidatePath("/admin/assessments");
}

export async function createAssessmentAction(input: unknown): Promise<AssessmentActionResult> {
  return runAdminAction(async () => {
    const parsed = createAssessmentSchema.safeParse(input);
    if (!parsed.success) {
      return failure(
        "Periksa kembali data kategori tes dan bank soal Anda.",
        zodFieldErrors(parsed.error),
      );
    }

    const assessment = await createAssessmentWithQuestions(parsed.data);
    refreshAssessmentPaths();

    return success(
      assessment.status === "published"
        ? `Tes "${assessment.title}" beserta ${assessment.questionCount} soal berhasil dibuat dan diterbitkan.`
        : `Kategori tes "${assessment.title}" berhasil disimpan sebagai draf (${assessment.questionCount} soal).`,
      { assessmentId: assessment.id },
    );
  });
}

export async function addAssessmentQuestionAction(
  assessmentId: string,
  input: unknown,
): Promise<AssessmentActionResult> {
  return runAdminAction(async () => {
    const idError = validateAssessmentId(assessmentId);
    if (idError) return failure(idError, { id: idError });

    const parsed = addAssessmentQuestionSchema.safeParse(input);
    if (!parsed.success) {
      return failure(
        "Periksa kembali isian soal dan pilihan jawaban Anda.",
        zodFieldErrors(parsed.error),
      );
    }

    const questionId = await addQuestionToAssessment(assessmentId, parsed.data);
    refreshAssessmentPaths();

    return success("Butir soal berhasil ditambahkan ke bank soal.", {
      assessmentId,
      questionId,
    });
  });
}

export async function submitAssessmentAttemptAction(
  assessmentId: string,
  input: unknown,
): Promise<AssessmentActionResult> {
  try {
    await requireRole(["jobseeker"]);

    const idError = validateAssessmentId(assessmentId);
    if (idError) return failure(idError, { id: idError });

    const parsed = submitAssessmentSchema.safeParse(input);
    if (!parsed.success) {
      return failure(
        "Pastikan seluruh pertanyaan asesmen telah dijawab sebelum mengirim.",
        zodFieldErrors(parsed.error),
      );
    }

    const attempt = await submitAssessmentAttempt(assessmentId, parsed.data);
    revalidatePath("/assessments");
    revalidatePath(`/assessments/${assessmentId}`);

    return success("Jawaban asesmen berhasil dikirim dan disimpan.", {
      assessmentId,
      attempt,
    });
  } catch (error) {
    if (error instanceof AuthError || error instanceof AppError) {
      return failure(error.message);
    }
    console.error("submitAssessmentAttemptAction gagal:", error instanceof Error ? error.name : "unknown");
    return failure(GENERIC_FAILURE);
  }
}
