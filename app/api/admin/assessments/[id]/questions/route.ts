import {
  addAssessmentQuestionSchema,
  addQuestionToAssessment,
  validateAssessmentId,
} from "@/features/assessments/server";
import { requireRole } from "@/features/auth/server";
import { jsonError, jsonOk, jsonValidationError } from "@/lib/http/responses";
import { readJsonBody, toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

type AssessmentRouteContext = { params: Promise<{ id: string }> };

/**
 * E06-C: menambahkan butir soal baru ke bank soal kategori tes yang sudah ada.
 */
export async function POST(request: Request, context: AssessmentRouteContext) {
  try {
    await requireRole(["admin"]);

    const { id } = await context.params;
    const idError = validateAssessmentId(id);
    if (idError) {
      return jsonError("INVALID_ASSESSMENT_ID", idError, 400);
    }

    const body = await readJsonBody(request);
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      return jsonError("INVALID_JSON", "Body permintaan tidak valid.", 400);
    }

    const parsed = addAssessmentQuestionSchema.safeParse(body);
    if (!parsed.success) {
      return jsonValidationError(
        zodFieldErrors(parsed.error),
        "Periksa kembali isian soal dan pilihan jawaban Anda.",
      );
    }

    const questionId = await addQuestionToAssessment(id, parsed.data);
    return jsonOk({ assessmentId: id, questionId }, { status: 201 });
  } catch (error) {
    return toRouteError(error);
  }
}
