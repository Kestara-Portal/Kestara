import type { CurrentUser } from "@/features/auth/server";
import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/utils/errors";

import type { AdminMembership, MembershipStatus } from "./membership-types";

interface MembershipRow {
  id: string;
  company_id: string;
  user_id: string;
  membership_status: string;
  created_at: string;
  verified_at: string | null;
  revoked_at: string | null;
}

interface RpcLikeError {
  code?: string;
  message: string;
}

const STATUS_ORDER: Record<MembershipStatus, number> = {
  pending: 0,
  verified: 1,
  revoked: 2,
};

function toStatus(value: string): MembershipStatus {
  return value === "verified" || value === "revoked" ? value : "pending";
}

/**
 * Defense in depth: the route handler already called requireRole(["admin"]),
 * and the verify/revoke RPCs check `is_admin()` again against the session.
 */
export function assertAdminActor(actor: CurrentUser): void {
  if (actor.role !== "admin") {
    throw new AppError(
      "Hanya Administrator yang dapat mengelola membership perusahaan.",
      "FORBIDDEN",
      403,
    );
  }
}

/**
 * Joins membership rows with the company and recruiter names the admin screen
 * shows. Pending requests come first, then verified, then revoked; within one
 * status the newest request is on top.
 */
export function mergeMembershipDetails(
  rows: ReadonlyArray<MembershipRow>,
  companies: ReadonlyArray<{ id: string; name: string }>,
  recruiters: ReadonlyArray<{ id: string; full_name: string }>,
): AdminMembership[] {
  const companyNames = new Map(companies.map((company) => [company.id, company.name]));
  const recruiterNames = new Map(recruiters.map((user) => [user.id, user.full_name]));

  return rows
    .map<AdminMembership>((row) => ({
      id: row.id,
      companyId: row.company_id,
      companyName: companyNames.get(row.company_id) ?? "Perusahaan tidak tersedia",
      recruiterId: row.user_id,
      recruiterName: recruiterNames.get(row.user_id) ?? "Rekruter tidak tersedia",
      status: toStatus(row.membership_status),
      createdAt: row.created_at,
      verifiedAt: row.verified_at,
      revokedAt: row.revoked_at,
    }))
    .sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.createdAt.localeCompare(a.createdAt),
    );
}

/**
 * Lists every company membership for the admin review screen. Reads go through
 * the caller's session client, so the admin-only RLS policies decide what is
 * visible.
 */
export async function listMembershipsForAdmin(): Promise<AdminMembership[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("company_memberships")
    .select("id, company_id, user_id, membership_status, created_at, verified_at, revoked_at")
    .order("created_at", { ascending: false });

  if (error) {
    throw new AppError("Gagal memuat daftar membership perusahaan.", "DB_ERROR", 500);
  }

  const rows = (data ?? []) as MembershipRow[];
  if (rows.length === 0) return [];

  const companyIds = [...new Set(rows.map((row) => row.company_id))];
  const recruiterIds = [...new Set(rows.map((row) => row.user_id))];

  const [companiesResult, recruitersResult] = await Promise.all([
    supabase.from("companies").select("id, name").in("id", companyIds),
    supabase.from("users").select("id, full_name").in("id", recruiterIds),
  ]);

  if (companiesResult.error || recruitersResult.error) {
    throw new AppError("Gagal memuat daftar membership perusahaan.", "DB_ERROR", 500);
  }

  return mergeMembershipDetails(
    rows,
    (companiesResult.data ?? []) as Array<{ id: string; name: string }>,
    (recruitersResult.data ?? []) as Array<{ id: string; full_name: string }>,
  );
}

/**
 * Maps the errors raised by the verify/revoke RPCs to the response envelope.
 * The RPCs raise 42501 (not an active admin / self action), P0002 (unknown
 * membership) and 22023 (state conflict: already verified/revoked).
 */
export function mapMembershipActionError(
  error: RpcLikeError,
  action: "verify" | "revoke",
): AppError {
  const message = error.message.toLowerCase();

  if (error.code === "42501") {
    return new AppError(
      action === "verify"
        ? "Anda tidak berwenang memverifikasi membership perusahaan ini."
        : "Anda tidak berwenang mencabut membership perusahaan ini.",
      "FORBIDDEN",
      403,
    );
  }

  if (error.code === "P0002") {
    return new AppError(
      "Membership perusahaan tidak ditemukan.",
      "MEMBERSHIP_NOT_FOUND",
      404,
    );
  }

  if (error.code === "22023") {
    if (message.includes("already verified")) {
      return new AppError(
        "Membership perusahaan ini sudah terverifikasi.",
        "MEMBERSHIP_STATE_CONFLICT",
        409,
      );
    }
    if (message.includes("already revoked")) {
      return new AppError(
        "Membership perusahaan ini sudah dicabut.",
        "MEMBERSHIP_STATE_CONFLICT",
        409,
      );
    }
    if (message.includes("own membership")) {
      return new AppError(
        "Administrator tidak dapat memverifikasi atau mencabut membership miliknya sendiri.",
        "MEMBERSHIP_SELF_ACTION",
        409,
      );
    }
    return new AppError(
      "Status membership perusahaan tidak mengizinkan aksi ini. Muat ulang lalu coba lagi.",
      "MEMBERSHIP_STATE_CONFLICT",
      409,
    );
  }

  return new AppError(
    action === "verify"
      ? "Membership perusahaan gagal diverifikasi. Coba lagi nanti."
      : "Membership perusahaan gagal dicabut. Coba lagi nanti.",
    "MEMBERSHIP_ACTION_FAILED",
    500,
  );
}

/**
 * Verifies a pending (or previously revoked) membership. Only an active admin
 * may call this; the RPC enforces that, records verified_by/verified_at, and
 * refuses to verify an admin's own membership.
 */
export async function verifyCompanyMembership(
  membershipId: string,
  actor: CurrentUser,
): Promise<void> {
  assertAdminActor(actor);
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_verify_company_membership", {
    p_membership_id: membershipId,
  });
  if (error) throw mapMembershipActionError(error, "verify");
}

/**
 * Revokes a membership. Existing jobs stay as they are; the recruiter loses
 * the right to publish new vacancies for that company.
 */
export async function revokeCompanyMembership(
  membershipId: string,
  actor: CurrentUser,
): Promise<void> {
  assertAdminActor(actor);
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_revoke_company_membership", {
    p_membership_id: membershipId,
  });
  if (error) throw mapMembershipActionError(error, "revoke");
}
