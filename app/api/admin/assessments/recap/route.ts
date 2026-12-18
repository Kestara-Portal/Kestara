import {
  listEvaluationRecapForAdmin,
  validateAssessmentId,
} from "@/features/assessments/server";
import { requireRole } from "@/features/auth/server";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { toRouteError } from "@/lib/http/route-error";

/**
 * E06-U: rekap hasil evaluasi asesmen (skor dan status sertifikat pencari kerja)
 * untuk panel Administrator.
 */
export async function GET(request: Request) {
  try {
    await requireRole(["admin"]);

    const url = new URL(request.url);
    const assessmentIdParam = url.searchParams.get("assessmentId")?.trim() ?? "";

    if (assessmentIdParam.length > 0) {
      const idError = validateAssessmentId(assessmentIdParam);
      if (idError) {
        return jsonError("INVALID_ASSESSMENT_ID", idError, 400);
      }
    }

    const recap = await listEvaluationRecapForAdmin(
      assessmentIdParam.length > 0 ? assessmentIdParam : undefined,
    );
    return jsonOk({ recap });
  } catch (error) {
    return toRouteError(error);
  }
}
