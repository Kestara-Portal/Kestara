import {
  recalculateAssessmentResults,
  recalculateAssessmentResultsSchema,
  validateAssessmentId,
} from "@/features/assessments/server";
import { requireRole } from "@/features/auth/server";
import { jsonError, jsonOk, jsonValidationError } from "@/lib/http/responses";
import { toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

type AssessmentRouteContext = { params: Promise<{ id: string }> };

/**
 * E06-U: menghitung ulang skor dan menyinkronkan sertifikat hasil asesmen
 * pencari kerja agar rekap evaluasi tetap akurat.
 */
export async function POST(request: Request, context: AssessmentRouteContext) {
  try {
    await requireRole(["admin"]);

    const { id } = await context.params;
    const idError = validateAssessmentId(id);
    if (idError) {
      return jsonError("INVALID_ASSESSMENT_ID", idError, 400);
    }

    let rawBody: unknown = {};
    const text = await request.text();
    if (text.trim().length > 0) {
      try {
        rawBody = JSON.parse(text) as unknown;
      } catch {
        return jsonError("INVALID_JSON", "Body permintaan tidak valid.", 400);
      }
      if (rawBody === null || typeof rawBody !== "object" || Array.isArray(rawBody)) {
        return jsonError("INVALID_JSON", "Body permintaan tidak valid.", 400);
      }
    }

    const parsed = recalculateAssessmentResultsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonValidationError(
        zodFieldErrors(parsed.error),
        "Parameter perhitungan ulang tidak valid.",
      );
    }

    const result = await recalculateAssessmentResults(id, parsed.data.attemptId);
    return jsonOk({ assessmentId: id, updatedCount: result.updatedCount });
  } catch (error) {
    return toRouteError(error);
  }
}
