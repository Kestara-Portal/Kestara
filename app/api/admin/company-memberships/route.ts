import { requireRole } from "@/features/auth/server";
import { listMembershipsForAdmin } from "@/features/companies/server";
import { toRouteError } from "@/lib/http/route-error";
import { jsonOk } from "@/lib/http/responses";

/**
 * GET /api/admin/company-memberships
 *
 * Admin only. Returns every recruiter-company membership with company and
 * recruiter names, pending requests first, so an admin can verify or revoke.
 */
export async function GET() {
  try {
    await requireRole(["admin"]);
    const memberships = await listMembershipsForAdmin();
    return jsonOk({ memberships });
  } catch (error) {
    return toRouteError(error);
  }
}
