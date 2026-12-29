import { requireRole } from "@/features/auth/server";
import {
  membershipActionSchema,
  revokeCompanyMembership,
  validateMembershipId,
  verifyCompanyMembership,
} from "@/features/companies/server";
import { readJsonBody, toRouteError } from "@/lib/http/route-error";
import { jsonError, jsonOk } from "@/lib/http/responses";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/**
 * PATCH /api/admin/company-memberships/[id]
 *
 * Body: { "action": "verify" | "revoke" }
 *
 * Admin only. Delegates the state change to the database RPCs, which accept
 * just an active admin, record the audit columns and refuse to let an admin
 * act on their own membership.
 */
export async function PATCH(request: Request, context: RouteParams) {
  try {
    const actor = await requireRole(["admin"]);

    const { id } = await context.params;
    const idError = validateMembershipId(id);
    if (idError) {
      return jsonError("VALIDATION_ERROR", idError, 400, { id: idError });
    }

    const parsed = membershipActionSchema.safeParse(await readJsonBody(request));
    if (!parsed.success) {
      return jsonError(
        "VALIDATION_ERROR",
        "Aksi membership tidak dikenali. Gunakan verify atau revoke.",
        400,
        { action: "Pilih verifikasi atau cabut akses." },
      );
    }

    if (parsed.data.action === "verify") {
      await verifyCompanyMembership(id, actor);
      return jsonOk({ membershipId: id, status: "verified" });
    }

    await revokeCompanyMembership(id, actor);
    return jsonOk({ membershipId: id, status: "revoked" });
  } catch (error) {
    return toRouteError(error);
  }
}
