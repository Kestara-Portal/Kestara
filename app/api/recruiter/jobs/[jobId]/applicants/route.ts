import { NextRequest } from "next/server";
import { AuthError, requireRole } from "@/features/auth/server";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { getBlindApplicantsForJob } from "@/features/blind-screening/server";
import { AppError } from "@/lib/utils/errors";

interface RouteParams {
  params: Promise<{ jobId: string }>;
}

/**
 * GET /api/recruiter/jobs/[jobId]/applicants
 * Returns the masked blind profiles and match scores of applicants for a given job.
 * Only accessible by recruiters and administrators.
 */
export async function GET(_req: NextRequest, { params }: RouteParams) {
  try {
    const user = await requireRole(["recruiter", "admin"]);
    const { jobId } = await params;

    const data = await getBlindApplicantsForJob(jobId, user.role);

    return jsonOk(data);
  } catch (error) {
    if (error instanceof AuthError) {
      const status = error.code === "UNAUTHENTICATED" ? 401 : 403;
      return jsonError(error.code, error.message, status);
    }

    if (error instanceof AppError) {
      return jsonError(error.code, error.message, error.status);
    }

    // Never forward the raw message: it can contain SQL, table or column names.
    console.error(
      "GET /api/recruiter/jobs/[jobId]/applicants failed:",
      error instanceof Error ? error.message : "unknown error",
    );
    return jsonError(
      "INTERNAL_ERROR",
      "Daftar pelamar belum dapat dimuat. Coba lagi.",
      500,
    );
  }
}
