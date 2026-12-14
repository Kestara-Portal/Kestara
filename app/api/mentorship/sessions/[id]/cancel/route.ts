import { requireRole } from "@/features/auth/server";
import {
  cancelMentorshipSession,
  validateCancelSession,
  validateSessionId,
} from "@/features/mentorship/server";
import { jsonError, jsonOk, jsonValidationError } from "@/lib/http/responses";
import { toRouteError } from "@/lib/http/route-error";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * KP-112 / E07-D: PATCH /api/mentorship/sessions/[id]/cancel
 *
 * Cancels an eligible mentorship session ('requested' or 'approved') before its
 * scheduled_start time via a SECURITY INVOKER PostgreSQL RPC.
 * Optional body: `{ "reason": "..." }` (max 500 characters).
 */
export async function PATCH(request: Request, context: RouteParams) {
  try {
    const actor = await requireRole(["jobseeker", "mentor"]);
    const { id } = await context.params;

    const idError = validateSessionId(id);
    if (idError) {
      return jsonError("BAD_REQUEST", idError, 400);
    }

    let body: unknown = null;
    const rawBody = await request.text();
    if (rawBody.trim().length > 0) {
      try {
        body = JSON.parse(rawBody);
      } catch {
        return jsonError("INVALID_JSON", "Body permintaan tidak valid.", 400);
      }
    }

    const parsed = validateCancelSession(body);
    if (!parsed.success) {
      return jsonValidationError(
        parsed.fieldErrors,
        parsed.fieldErrors.reason ?? "Periksa kembali alasan pembatalan.",
      );
    }

    const session = await cancelMentorshipSession(id, actor, {
      reason: parsed.data.reason,
    });

    return jsonOk({ session });
  } catch (error) {
    return toRouteError(error);
  }
}
