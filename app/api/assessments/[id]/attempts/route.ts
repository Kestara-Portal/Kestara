import {
  submitAssessmentAttempt,
  submitAssessmentAttemptSchema,
  validateAssessmentId,
} from "@/features/assessments/server";
import { requireRole } from "@/features/auth/server";
import { jsonError, jsonOk, jsonValidationError } from "@/lib/http/responses";
import { readJsonBody, toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

type AttemptRouteContext = { params: Promise<{ id: string }> };

/**
 * E06-U: pengumpulan jawaban asesmen pencari kerja. Skor dan penerbitan atau
 * pembaruan sertifikat dihitung di server/database, bukan oleh klien.
 */
export async function POST(request: Request, context: AttemptRouteContext) {
  try {
    await requireRole(["jobseeker"]);

    const { id } = await context.params;
    const idError = validateAssessmentId(id);
    if (idError) {
      return jsonError("INVALID_ASSESSMENT_ID", idError, 400);
    }

    const body = await readJsonBody(request);
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      return jsonError("INVALID_JSON", "Body permintaan tidak valid.", 400);
    }

    const parsed = submitAssessmentAttemptSchema.safeParse(body);
    if (!parsed.success) {
      return jsonValidationError(
        zodFieldErrors(parsed.error),
        "Periksa kembali jawaban asesmen Anda.",
      );
    }

    const attempt = await submitAssessmentAttempt(id, parsed.data);
    return jsonOk({ attempt }, { status: 201 });
  } catch (error) {
    return toRouteError(error);
  }
}
