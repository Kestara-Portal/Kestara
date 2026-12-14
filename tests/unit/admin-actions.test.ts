import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuthError } from "@/features/auth/server";

/**
 * The admin Server Actions ship their action id to the browser, so the role
 * check has to happen inside the action. These tests pin that behaviour: a
 * non-admin caller must be refused before any database client is created.
 */

const { requireRole, createClient, revalidatePath } = vi.hoisted(() => ({
  requireRole: vi.fn(),
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/features/auth/session", async () => {
  const actual =
    await vi.importActual<typeof import("@/features/auth/session")>("@/features/auth/session");
  return { ...actual, requireRole };
});

vi.mock("@/lib/supabase/server", () => ({ createClient }));

vi.mock("next/cache", () => ({ revalidatePath }));

const { getAdminUsers, setAccountStatusAction } = await import("@/features/admin/server");

const adminUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "admin@kestara.test",
  fullName: "Admin Kestara",
  role: "admin" as const,
  accountStatus: "active",
};

describe("admin Server Actions: role enforcement", () => {
  beforeEach(() => {
    requireRole.mockReset();
    createClient.mockReset();
    revalidatePath.mockReset();
  });

  it("getAdminUsers refuses a non-admin caller before querying the database", async () => {
    requireRole.mockRejectedValue(new AuthError("Akses ditolak.", "FORBIDDEN"));

    await expect(getAdminUsers()).rejects.toBeInstanceOf(AuthError);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("setAccountStatusAction returns a failure result instead of throwing for a non-admin", async () => {
    requireRole.mockRejectedValue(new AuthError("Akses ditolak.", "FORBIDDEN"));

    const result = await setAccountStatusAction(
      "22222222-2222-4222-8222-222222222222",
      "deactivated",
    );

    expect(result).toEqual({ success: false, message: "Akses ditolak." });
    expect(createClient).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("setAccountStatusAction refuses to deactivate the caller's own account", async () => {
    requireRole.mockResolvedValue(adminUser);

    const result = await setAccountStatusAction(adminUser.id, "deactivated");

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/akun Anda sendiri/);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("setAccountStatusAction calls the admin RPC for an admin caller", async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    requireRole.mockResolvedValue(adminUser);
    createClient.mockResolvedValue({ rpc });

    const result = await setAccountStatusAction(
      "22222222-2222-4222-8222-222222222222",
      "suspended",
    );

    expect(rpc).toHaveBeenCalledWith("admin_set_account_status", {
      target_user_id: "22222222-2222-4222-8222-222222222222",
      new_status: "suspended",
    });
    expect(result.success).toBe(true);
    expect(result.message).toMatch(/ditangguhkan/);
    expect(revalidatePath).toHaveBeenCalledWith("/admin/users");
  });
});
