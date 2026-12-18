import {
  getAssessmentForAdmin,
  updateAssessmentDetails,
  updateAssessmentSchema,
  validateAssessmentId,
} from "@/features/assessments/server";
import { requireRole } from "@/features/auth/server";
import { jsonError, jsonOk, jsonValidationError } from "@/lib/http/responses";
import { readJsonBody, toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

type AssessmentRouteContext = { params: Promise<{ id: string }> };

/**
 * E06-U: membaca detail kategori tes kompetensi dan memperbarui deskripsi
 * serta pengaturan tes oleh Administrator.
 */
export async function GET(_request: Request, context: AssessmentRouteContext) {
  try {
    await requireRole(["admin"]);

    const { id } = await context.params;
    const idError = validateAssessmentId(id);
    if (idError) {
      return jsonError("INVALID_ASSESSMENT_ID", idError, 400);
    }

    const assessment = await getAssessmentForAdmin(id);
    return jsonOk({ assessment });
  } catch (error) {
    return toRouteError(error);
  }
}

export async function PATCH(request: Request, context: AssessmentRouteContext) {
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

    const parsed = updateAssessmentSchema.safeParse(body);
    if (!parsed.success) {
      return jsonValidationError(
        zodFieldErrors(parsed.error),
        "Periksa kembali pembaruan deskripsi dan pengaturan tes Anda.",
      );
    }

    const assessment = await updateAssessmentDetails(id, parsed.data);
    return jsonOk({ assessment });
  } catch (error) {
    return toRouteError(error);
  }
}
