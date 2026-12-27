import { z } from "zod";

import { validateAssessmentId } from "@/features/assessments/server";
import { requireRole } from "@/features/auth/server";
import { jsonError, jsonOk, jsonValidationError } from "@/lib/http/responses";
import { readJsonBody, toRouteError } from "@/lib/http/route-error";
import { createClient } from "@/lib/supabase/server";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

const submitAssessmentSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().uuid("ID soal tidak valid."),
        optionId: z.string().uuid("ID pilihan jawaban tidak valid."),
      }),
    )
    .min(1, "Minimal 1 jawaban wajib dikirim."),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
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

    const parsed = submitAssessmentSchema.safeParse(body);
    if (!parsed.success) {
      return jsonValidationError(
        zodFieldErrors(parsed.error),
        "Periksa kembali jawaban Anda sebelum mengirim.",
      );
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("submit_assessment", {
      p_assessment_id: id,
      p_answers: parsed.data.answers,
    });

    if (error) {
      console.error("submit_assessment gagal:", error.code, error.message);
      if (error.code === "P0002") {
        return jsonError("ASSESSMENT_NOT_FOUND", "Asesmen tidak ditemukan.", 404);
      }
      if (error.code === "22023" || error.code === "23505") {
        return jsonError(
          "INVALID_SUBMISSION",
          "Pastikan seluruh soal sudah dijawab dengan pilihan yang valid.",
          400,
        );
      }
      return jsonError("SUBMIT_FAILED", "Jawaban belum dapat dikirim. Coba lagi.", 500);
    }

    return jsonOk(data, { status: 201 });
  } catch (error) {
    return toRouteError(error);
  }
}