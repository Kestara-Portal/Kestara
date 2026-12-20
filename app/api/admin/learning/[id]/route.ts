import { AuthError, requireRole } from "@/features/auth/server";
import {
  trainingMaterialUpdateSchema,
  deleteTrainingMaterial,
  updateTrainingMaterial,
  validateLearningId,
} from "@/features/learning/server";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { readJsonBody, toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireRole(["admin"]);
    const { id } = await context.params;
    const idError = validateLearningId(id);
    if (idError) return jsonError("VALIDATION_ERROR", idError, 400, { id: idError });

    const parsed = trainingMaterialUpdateSchema.safeParse(await readJsonBody(request));
    if (!parsed.success) {
      return jsonError(
        "VALIDATION_ERROR",
        "Periksa kembali isi teks dan tautan materi. Kolom wajib tidak boleh kosong.",
        400,
        zodFieldErrors(parsed.error),
      );
    }

    const material = await updateTrainingMaterial(id, parsed.data);
    return jsonOk({ material });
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

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireRole(["admin"]);
    const { id } = await context.params;
    const idError = validateLearningId(id);
    if (idError) return jsonError("VALIDATION_ERROR", idError, 400, { id: idError });

    await deleteTrainingMaterial(id, admin.id);
    return jsonOk({ deleted: true });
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
