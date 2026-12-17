import {
  createAssessmentSchema,
  createAssessmentWithQuestions,
  listAssessmentsForAdmin,
} from "@/features/assessments/server";
import { requireRole } from "@/features/auth/server";
import { jsonError, jsonOk, jsonValidationError } from "@/lib/http/responses";
import { readJsonBody, toRouteError } from "@/lib/http/route-error";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

/**
 * E06-C: daftar dan pembuatan kategori tes kompetensi + bank soal oleh Admin.
 *
 * Route ditempatkan di `/api/admin/assessments` agar terpisah dari rute kandidat
 * (`/assessments` / `/api/assessments`) yang menjadi cakupan E06-R/U.
 */
export async function GET() {
  try {
    await requireRole(["admin"]);
    const assessments = await listAssessmentsForAdmin();
    return jsonOk({ assessments });
  } catch (error) {
    return toRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireRole(["admin"]);

    const body = await readJsonBody(request);
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      return jsonError("INVALID_JSON", "Body permintaan tidak valid.", 400);
    }

    const parsed = createAssessmentSchema.safeParse(body);
    if (!parsed.success) {
      return jsonValidationError(
        zodFieldErrors(parsed.error),
        "Periksa kembali data kategori tes dan bank soal Anda.",
      );
    }

    const assessment = await createAssessmentWithQuestions(parsed.data);
    return jsonOk({ assessment }, { status: 201 });
  } catch (error) {
    return toRouteError(error);
  }
}
