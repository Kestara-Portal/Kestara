import {
  getPublishedAssessmentForCandidate,
  validateAssessmentId,
} from "@/features/assessments/server";
import { requireRole } from "@/features/auth/server";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { toRouteError } from "@/lib/http/route-error";

type AssessmentRouteContext = { params: Promise<{ id: string }> };

/**
 * E06-R: membaca pertanyaan dan pilihan jawaban asesmen kompetensi bagi
 * Pencari Kerja tanpa mengekspos kunci jawaban (`isCorrect`) maupun pembahasan.
 */
export async function GET(_request: Request, context: AssessmentRouteContext) {
  try {
    await requireRole(["jobseeker"]);

    const { id } = await context.params;
    const idError = validateAssessmentId(id);
    if (idError) {
      return jsonError("INVALID_ASSESSMENT_ID", idError, 400);
    }

    const assessment = await getPublishedAssessmentForCandidate(id);
    return jsonOk({ assessment });
  } catch (error) {
    return toRouteError(error);
  }
}
