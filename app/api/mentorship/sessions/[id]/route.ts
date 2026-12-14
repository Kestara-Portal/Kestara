import { requireRole } from "@/features/auth/server";
import {
  softDeleteMentorshipSession,
  validateSessionId,
} from "@/features/mentorship/server";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { toRouteError } from "@/lib/http/route-error";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * KP-112 / E07-D: DELETE /api/mentorship/sessions/[id]
 *
 * Soft-deletes a mentorship session ('cancelled' or 'rejected' only) by setting
 * deleted_at and deleted_by via a SECURITY INVOKER PostgreSQL RPC.
 */
export async function DELETE(_request: Request, context: RouteParams) {
  try {
    const actor = await requireRole(["jobseeker", "mentor"]);
    const { id } = await context.params;

    const idError = validateSessionId(id);
    if (idError) {
      return jsonError("BAD_REQUEST", idError, 400);
    }

    const session = await softDeleteMentorshipSession(id, actor);

    return jsonOk({ session });
  } catch (error) {
    return toRouteError(error);
  }
}
