import { AuthError, requireRole } from "@/features/auth/server";
import {
  adminLearningProgressSchema,
  saveLearningProgress,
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
    await requireRole(["admin"]);
    const { id } = await context.params;
    const idError = validateLearningId(id);
    if (idError) return jsonError("VALIDATION_ERROR", idError, 400, { id: idError });

    const parsed = adminLearningProgressSchema.safeParse(await readJsonBody(request));
    if (!parsed.success) {
      return jsonError(
        "VALIDATION_ERROR",
        "Pilih pengguna dan status progres yang valid.",
        400,
        zodFieldErrors(parsed.error),
      );
    }

    const progress = await saveLearningProgress(
      parsed.data.userId,
      id,
      parsed.data.status,
    );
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
