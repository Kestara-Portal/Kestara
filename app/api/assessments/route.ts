import { listPublishedAssessmentsForCandidate } from "@/features/assessments/server";
import { requireRole } from "@/features/auth/server";
import { jsonOk } from "@/lib/http/responses";
import { toRouteError } from "@/lib/http/route-error";

/**
 * E06-R: daftar tes kompetensi berstatus published untuk Pencari Kerja.
 */
export async function GET(request: Request) {
  try {
    await requireRole(["jobseeker"]);
    const url = new URL(request.url);
    const catalogue = await listPublishedAssessmentsForCandidate({
      q: url.searchParams.get("q") ?? undefined,
      category: url.searchParams.get("category") ?? undefined,
    });
    return jsonOk(catalogue);
  } catch (error) {
    return toRouteError(error);
  }
}
