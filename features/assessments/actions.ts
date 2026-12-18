"use server";

import { revalidatePath } from "next/cache";

import { AuthError, requireRole, type AppRole } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

import type { CandidateAttemptSummaryDTO } from "./dto";
import {
  addQuestionToAssessment,
  createAssessmentWithQuestions,
  recalculateAssessmentResults,
  submitAssessmentAttempt,
  updateAssessmentCertificateStatus,
  updateAssessmentDetails,
} from "./service";
import {
  addAssessmentQuestionSchema,
  createAssessmentSchema,
  recalculateAssessmentResultsSchema,
  submitAssessmentAttemptSchema,
  updateAssessmentSchema,
  updateCertificateStatusSchema,
  validateAssessmentId,
  validateCertificateId,
} from "./validations";

/**
 * E06-C/U: aksi server untuk pengelolaan kategori tes kompetensi, pembaruan
 * deskripsi tes, perhitungan ulang skor & sertifikat, serta pengumpulan
 * percobaan asesmen oleh pencari kerja.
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
  updatedCount?: number;
  certificateId?: string;
  attempt?: CandidateAttemptSummaryDTO;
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
  extra: Partial<
    Pick<
      AssessmentActionResult,
      "assessmentId" | "questionId" | "updatedCount" | "certificateId" | "attempt"
    >
  > = {},
): AssessmentActionResult {
  return { ok: true, message, fieldErrors: {}, ...extra };
}

async function runRoleAction(
  allowedRoles: AppRole[],
  work: () => Promise<AssessmentActionResult>,
): Promise<AssessmentActionResult> {
  try {
    await requireRole(allowedRoles);
    return await work();
  } catch (error) {
    if (error instanceof AuthError || error instanceof AppError) {
      return failure(error.message);
    }
    console.error("assessment action gagal:", error instanceof Error ? error.name : "unknown");
    return failure(GENERIC_FAILURE);
  }
}

function refreshAssessmentPaths(assessmentId?: string) {
  revalidatePath("/admin/assessments");
  revalidatePath("/assessments");
  if (assessmentId) {
    revalidatePath(`/assessments/${assessmentId}`);
  }
}

export async function createAssessmentAction(input: unknown): Promise<AssessmentActionResult> {
  return runRoleAction(["admin"], async () => {
    const parsed = createAssessmentSchema.safeParse(input);
    if (!parsed.success) {
      return failure(
        "Periksa kembali data kategori tes dan bank soal Anda.",
        zodFieldErrors(parsed.error),
      );
    }

    const assessment = await createAssessmentWithQuestions(parsed.data);
    refreshAssessmentPaths(assessment.id);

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
  return runRoleAction(["admin"], async () => {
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
    refreshAssessmentPaths(assessmentId);

    return success("Butir soal berhasil ditambahkan ke bank soal.", {
      assessmentId,
      questionId,
    });
  });
}

export async function updateAssessmentAction(
  assessmentId: string,
  input: unknown,
): Promise<AssessmentActionResult> {
  return runRoleAction(["admin"], async () => {
    const idError = validateAssessmentId(assessmentId);
    if (idError) return failure(idError, { id: idError });

    const parsed = updateAssessmentSchema.safeParse(input);
    if (!parsed.success) {
      return failure(
        "Periksa kembali pembaruan deskripsi dan pengaturan tes Anda.",
        zodFieldErrors(parsed.error),
      );
    }

    const assessment = await updateAssessmentDetails(assessmentId, parsed.data);
    refreshAssessmentPaths(assessment.id);

    return success(`Informasi dan deskripsi tes "${assessment.title}" berhasil diperbarui.`, {
      assessmentId: assessment.id,
    });
  });
}

export async function recalculateAssessmentResultsAction(
  assessmentId: string,
  input: unknown = {},
): Promise<AssessmentActionResult> {
  return runRoleAction(["admin"], async () => {
    const idError = validateAssessmentId(assessmentId);
    if (idError) return failure(idError, { id: idError });

    const parsed = recalculateAssessmentResultsSchema.safeParse(input ?? {});
    if (!parsed.success) {
      return failure("Parameter perhitungan ulang tidak valid.", zodFieldErrors(parsed.error));
    }

    const { updatedCount } = await recalculateAssessmentResults(
      assessmentId,
      parsed.data.attemptId,
    );
    refreshAssessmentPaths(assessmentId);

    return success(
      updatedCount === 0
        ? "Belum ada percobaan selesai pada tes ini untuk diperbarui."
        : `Skor dan sertifikat untuk ${updatedCount} hasil asesmen berhasil diperbarui.`,
      { assessmentId, updatedCount },
    );
  });
}

export async function updateCertificateStatusAction(
  certificateId: string,
  input: unknown,
): Promise<AssessmentActionResult> {
  return runRoleAction(["admin"], async () => {
    const idError = validateCertificateId(certificateId);
    if (idError) return failure(idError, { id: idError });

    const parsed = updateCertificateStatusSchema.safeParse(input);
    if (!parsed.success) {
      return failure(
        "Periksa kembali pembaruan status sertifikat.",
        zodFieldErrors(parsed.error),
      );
    }

    const certificate = await updateAssessmentCertificateStatus(certificateId, parsed.data);
    refreshAssessmentPaths(certificate.assessmentId);

    return success(
      certificate.status === "active"
        ? `Sertifikat ${certificate.certificateNumber} diaktifkan kembali.`
        : `Sertifikat ${certificate.certificateNumber} berhasil dicabut.`,
      { certificateId: certificate.id, assessmentId: certificate.assessmentId },
    );
  });
}

export async function submitAssessmentAttemptAction(
  assessmentId: string,
  input: unknown,
): Promise<AssessmentActionResult> {
  return runRoleAction(["jobseeker"], async () => {
    const idError = validateAssessmentId(assessmentId);
    if (idError) return failure(idError, { id: idError });

    const parsed = submitAssessmentAttemptSchema.safeParse(input);
    if (!parsed.success) {
      return failure("Periksa kembali jawaban asesmen Anda.", zodFieldErrors(parsed.error));
    }

    const attempt = await submitAssessmentAttempt(assessmentId, parsed.data);
    refreshAssessmentPaths(assessmentId);

    const scoreText = attempt.score !== null ? `${attempt.score}` : "0";
    const message = attempt.passed
      ? `Asesmen selesai! Skor Anda ${scoreText}/100 dan sertifikat ${attempt.certificate?.certificateNumber ?? ""} telah diterbitkan.`
      : `Asesmen selesai. Skor Anda ${scoreText}/100 (batas lulus ${attempt.passingScoreSnapshot}).`;

    return success(message, { assessmentId, attempt });
  });
}
