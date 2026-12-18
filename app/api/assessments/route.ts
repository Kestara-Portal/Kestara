import { listPublishedAssessmentsForCandidate } from "@/features/assessments/server";
import { requireRole } from "@/features/auth/server";
import { jsonOk } from "@/lib/http/responses";
import { toRouteError } from "@/lib/http/route-error";

/**
 * E06-R/U: daftar asesmen kompetensi terbit beserta skor terakhir & sertifikat
 * milik pencari kerja yang sedang masuk.
 */
export async function GET() {
  try {
    const user = await requireRole(["jobseeker"]);
    const assessments = await listPublishedAssessmentsForCandidate(user.id);
    return jsonOk({ assessments });
  } catch (error) {
    return toRouteError(error);
  }
}
