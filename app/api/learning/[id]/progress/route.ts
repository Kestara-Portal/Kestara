import { AuthError, requireRole } from "@/features/auth/server";
import {
  getPublishedMaterial,
  saveLearningProgress,
  userLearningProgressSchema,
  validateLearningId,
} from "@/features/learning/server";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { readJsonBody, toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireRole(["jobseeker"]);
    const { id } = await context.params;
    const idError = validateLearningId(id);
    if (idError) return jsonError("VALIDATION_ERROR", idError, 400, { id: idError });

    const parsed = userLearningProgressSchema.safeParse(await readJsonBody(request));
    if (!parsed.success) {
      return jsonError(
        "VALIDATION_ERROR",
        "Status progres tidak valid.",
        400,
        zodFieldErrors(parsed.error),
      );
    }

    await getPublishedMaterial(id);
    const progress = await saveLearningProgress(actor.id, id, parsed.data.status, true);
    return jsonOk({ progress });
  } catch (error) {
    if (error instanceof AuthError) {
      return jsonError(
        error.code,
        error.message,
        error.code === "UNAUTHENTICATED" ? 401 : 403,
      );
    }
    return toRouteError(error);
  }
}
