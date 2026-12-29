import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  createClient: vi.fn(),
  listMembershipsForAdmin: vi.fn(),
  verifyCompanyMembership: vi.fn(),
  revokeCompanyMembership: vi.fn(),
}));

vi.mock("@/features/auth/server", async () => {
  const { AuthError } = await import("@/lib/utils/errors");
  return { requireRole: mocks.requireRole, AuthError };
});

vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));

vi.mock("@/features/companies/server", async () => {
  const validations = await import("@/features/companies/validations");
  return {
    validateMembershipId: validations.validateMembershipId,
    membershipActionSchema: validations.membershipActionSchema,
    listMembershipsForAdmin: mocks.listMembershipsForAdmin,
    verifyCompanyMembership: mocks.verifyCompanyMembership,
    revokeCompanyMembership: mocks.revokeCompanyMembership,
  };
});

import { AuthError } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";
import {
  assertAdminActor,
  listMembershipsForAdmin,
  mapMembershipActionError,
  mergeMembershipDetails,
  verifyCompanyMembership,
} from "@/features/companies/memberships";
import { GET } from "@/app/api/admin/company-memberships/route";
import { PATCH } from "@/app/api/admin/company-memberships/[id]/route";

const MEMBERSHIP_ID = "44444444-4444-4444-8444-444444444444";

const admin = {
  id: "admin-1",
  email: "admin@kestara.test",
  fullName: "Admin Uji",
  role: "admin" as const,
  accountStatus: "active",
};

function query(result: unknown) {
  const chain = {
    select: vi.fn(() => chain),
    order: vi.fn(() => chain),
    in: vi.fn(() => chain),
    then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return chain;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("mergeMembershipDetails", () => {
  it("joins company and recruiter names and lists pending requests first", () => {
    const merged = mergeMembershipDetails(
      [
        {
          id: "m-verified",
          company_id: "c-2",
          user_id: "u-2",
          membership_status: "verified",
          created_at: "2026-12-01T08:00:00Z",
          verified_at: "2026-12-01T09:00:00Z",
          revoked_at: null,
        },
        {
          id: "m-pending",
          company_id: "c-1",
          user_id: "u-1",
          membership_status: "pending",
          created_at: "2026-12-29T04:02:47Z",
          verified_at: null,
          revoked_at: null,
        },
        {
          id: "m-revoked",
          company_id: "c-1",
          user_id: "u-1",
          membership_status: "revoked",
          created_at: "2026-12-20T10:00:00Z",
          verified_at: "2026-12-20T10:05:00Z",
          revoked_at: "2026-12-21T10:00:00Z",
        },
      ],
      [
        { id: "c-1", name: "PT Satu" },
        { id: "c-2", name: "PT Dua" },
      ],
      [
        { id: "u-1", full_name: "Rekruter Satu" },
        { id: "u-2", full_name: "Rekruter Dua" },
      ],
    );

    expect(merged.map((membership) => membership.id)).toEqual([
      "m-pending",
      "m-verified",
      "m-revoked",
    ]);
    expect(merged[0]).toMatchObject({
      companyName: "PT Satu",
      recruiterName: "Rekruter Satu",
      status: "pending",
    });
  });

  it("falls back to neutral labels when a related row is missing", () => {
    const merged = mergeMembershipDetails(
      [
        {
          id: "m-1",
          company_id: "c-missing",
          user_id: "u-missing",
          membership_status: "verified",
          created_at: "2026-12-01T08:00:00Z",
          verified_at: "2026-12-01T09:00:00Z",
          revoked_at: null,
        },
      ],
      [],
      [],
    );

    expect(merged[0].companyName).toBe("Perusahaan tidak tersedia");
    expect(merged[0].recruiterName).toBe("Rekruter tidak tersedia");
  });
});

describe("listMembershipsForAdmin", () => {
  it("reads memberships with the session client and resolves related names", async () => {
    const memberships = query({
      data: [
        {
          id: "m-1",
          company_id: "c-1",
          user_id: "u-1",
          membership_status: "pending",
          created_at: "2026-12-29T04:02:47Z",
          verified_at: null,
          revoked_at: null,
        },
      ],
      error: null,
    });
    const companies = query({ data: [{ id: "c-1", name: "titid" }], error: null });
    const users = query({ data: [{ id: "u-1", full_name: "Rekruter Test" }], error: null });

    const from = vi.fn((table: string) => {
      if (table === "company_memberships") return memberships;
      if (table === "companies") return companies;
      return users;
    });
    mocks.createClient.mockResolvedValue({ from });

    const result = await listMembershipsForAdmin();

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      companyName: "titid",
      recruiterName: "Rekruter Test",
      status: "pending",
    });
    expect(companies.in).toHaveBeenCalledWith("id", ["c-1"]);
    expect(users.in).toHaveBeenCalledWith("id", ["u-1"]);
  });

  it("returns an empty list without name lookups when there are no memberships", async () => {
    const memberships = query({ data: [], error: null });
    const from = vi.fn(() => memberships);
    mocks.createClient.mockResolvedValue({ from });

    const result = await listMembershipsForAdmin();

    expect(result).toEqual([]);
    expect(from).toHaveBeenCalledTimes(1);
  });

  it("throws a 500 AppError when the membership query fails", async () => {
    const memberships = query({ data: null, error: { message: "boom", code: "42P01" } });
    mocks.createClient.mockResolvedValue({ from: vi.fn(() => memberships) });

    await expect(listMembershipsForAdmin()).rejects.toMatchObject({
      code: "DB_ERROR",
      status: 500,
    });
  });
});

describe("membership actions", () => {
  it("refuses a non-admin actor before touching the database", async () => {
    const recruiter = { ...admin, role: "recruiter" as const };

    expect(() => assertAdminActor(recruiter)).toThrowError(/Administrator/i);
    await expect(verifyCompanyMembership(MEMBERSHIP_ID, recruiter)).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("calls the verify RPC with the membership id", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    mocks.createClient.mockResolvedValue({ rpc });

    await verifyCompanyMembership(MEMBERSHIP_ID, admin);

    expect(rpc).toHaveBeenCalledWith("admin_verify_company_membership", {
      p_membership_id: MEMBERSHIP_ID,
    });
  });

  it("maps RPC failures to user-facing AppErrors", async () => {
    const rpc = vi
      .fn()
      .mockResolvedValue({ data: null, error: { code: "22023", message: "company membership is already verified" } });
    mocks.createClient.mockResolvedValue({ rpc });

    await expect(verifyCompanyMembership(MEMBERSHIP_ID, admin)).rejects.toMatchObject({
      code: "MEMBERSHIP_STATE_CONFLICT",
      status: 409,
      message: "Membership perusahaan ini sudah terverifikasi.",
    });

    expect(mapMembershipActionError({ code: "42501", message: "nope" }, "verify")).toMatchObject({
      status: 403,
    });
    expect(mapMembershipActionError({ code: "P0002", message: "not found" }, "revoke")).toMatchObject({
      status: 404,
    });
    expect(mapMembershipActionError({ code: "XX000", message: "boom" }, "revoke")).toMatchObject({
      status: 500,
    });
  });
});

describe("GET /api/admin/company-memberships", () => {
  it("returns 401 when unauthenticated", async () => {
    mocks.requireRole.mockRejectedValue(new AuthError("Anda harus masuk terlebih dahulu.", "UNAUTHENTICATED"));

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mocks.listMembershipsForAdmin).not.toHaveBeenCalled();
  });

  it("returns 403 for non-admin roles", async () => {
    mocks.requireRole.mockRejectedValue(new AuthError("Anda tidak memiliki akses.", "FORBIDDEN"));

    const response = await GET();

    expect(response.status).toBe(403);
    expect(mocks.listMembershipsForAdmin).not.toHaveBeenCalled();
  });

  it("returns the membership list for an admin", async () => {
    const rows = [{ id: "m-1", companyName: "titid" }];
    mocks.requireRole.mockResolvedValue(admin);
    mocks.listMembershipsForAdmin.mockResolvedValue(rows);

    const response = await GET();
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.data.memberships).toEqual(rows);
    expect(mocks.requireRole).toHaveBeenCalledWith(["admin"]);
  });
});

describe("PATCH /api/admin/company-memberships/[id]", () => {
  function patchRequest(body: unknown) {
    return new Request(`http://localhost/api/admin/company-memberships/${MEMBERSHIP_ID}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("verifies a membership", async () => {
    mocks.requireRole.mockResolvedValue(admin);
    mocks.verifyCompanyMembership.mockResolvedValue(undefined);

    const response = await PATCH(patchRequest({ action: "verify" }), {
      params: Promise.resolve({ id: MEMBERSHIP_ID }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.data).toEqual({ membershipId: MEMBERSHIP_ID, status: "verified" });
    expect(mocks.verifyCompanyMembership).toHaveBeenCalledWith(MEMBERSHIP_ID, admin);
    expect(mocks.revokeCompanyMembership).not.toHaveBeenCalled();
  });

  it("revokes a membership", async () => {
    mocks.requireRole.mockResolvedValue(admin);
    mocks.revokeCompanyMembership.mockResolvedValue(undefined);

    const response = await PATCH(patchRequest({ action: "revoke" }), {
      params: Promise.resolve({ id: MEMBERSHIP_ID }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.data.status).toBe("revoked");
    expect(mocks.revokeCompanyMembership).toHaveBeenCalledWith(MEMBERSHIP_ID, admin);
  });

  it("rejects an unknown membership id before calling the service", async () => {
    mocks.requireRole.mockResolvedValue(admin);

    const response = await PATCH(patchRequest({ action: "verify" }), {
      params: Promise.resolve({ id: "not-a-uuid" }),
    });

    expect(response.status).toBe(400);
    expect(mocks.verifyCompanyMembership).not.toHaveBeenCalled();
  });

  it("rejects an unknown action", async () => {
    mocks.requireRole.mockResolvedValue(admin);

    const response = await PATCH(patchRequest({ action: "delete" }), {
      params: Promise.resolve({ id: MEMBERSHIP_ID }),
    });

    expect(response.status).toBe(400);
    expect(mocks.verifyCompanyMembership).not.toHaveBeenCalled();
    expect(mocks.revokeCompanyMembership).not.toHaveBeenCalled();
  });

  it("surfaces a state conflict from the service as 409", async () => {
    mocks.requireRole.mockResolvedValue(admin);
    mocks.verifyCompanyMembership.mockRejectedValue(
      new AppError("Membership perusahaan ini sudah terverifikasi.", "MEMBERSHIP_STATE_CONFLICT", 409),
    );

    const response = await PATCH(patchRequest({ action: "verify" }), {
      params: Promise.resolve({ id: MEMBERSHIP_ID }),
    });
    const payload = await response.json();

    expect(response.status).toBe(409);
    expect(payload.error.code).toBe("MEMBERSHIP_STATE_CONFLICT");
  });

  it("returns 403 for a non-admin caller", async () => {
    mocks.requireRole.mockRejectedValue(new AuthError("Anda tidak memiliki akses.", "FORBIDDEN"));

    const response = await PATCH(patchRequest({ action: "verify" }), {
      params: Promise.resolve({ id: MEMBERSHIP_ID }),
    });

    expect(response.status).toBe(403);
    expect(mocks.verifyCompanyMembership).not.toHaveBeenCalled();
  });
});
