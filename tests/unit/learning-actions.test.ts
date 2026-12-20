import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireRoleMock, createClientMock, revalidatePathMock } = vi.hoisted(() => ({
  requireRoleMock: vi.fn(),
  createClientMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("@/features/auth/server", () => {
  class MockAuthError extends Error {
    readonly code: string;

    constructor(message: string, code: string) {
      super(message);
      this.name = "AuthError";
      this.code = code;
    }
  }

  return { requireRole: requireRoleMock, AuthError: MockAuthError };
});

import { AuthError } from "@/features/auth/server";
import {
  createTrainingMaterialAction,
  deleteTrainingMaterialAction,
  setTrainingMaterialPublishedAction,
  updateTrainingMaterialAction,
} from "@/features/learning/actions";
import { listTrainingMaterialsForAdmin } from "@/features/learning/service";

/**
 * KP-84: aksi server hanya boleh berjalan untuk admin, dan aktor selalu berasal
 * dari sesi. Setiap penolakan terjadi sebelum database disentuh.
 */

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const MATERIAL_ID = "22222222-2222-4222-8222-222222222222";

const validPayload = {
  title: "Menyusun CV yang mudah dipindai",
  summary: "Panduan singkat menyiapkan CV untuk seleksi awal.",
  contentType: "article",
  contentBody: "Mulai dari ringkasan satu paragraf, lalu daftar pengalaman yang relevan.",
  mediaUrl: "",
  category: "Karier",
  skillTag: "CV",
  estimatedMinutes: "10",
  isPublished: false,
};

const row = {
  id: MATERIAL_ID,
  title: validPayload.title,
  summary: validPayload.summary,
  content_type: "article",
  content_body: validPayload.contentBody,
  media_url: null,
  category: "Karier",
  skill_tag: "CV",
  estimated_minutes: 10,
  is_published: false,
  created_by: ADMIN_ID,
  created_at: "2026-12-05T03:00:00Z",
  updated_at: "2026-12-05T03:00:00Z",
};

type Result = { data: unknown; error: { code?: string } | null };

function insertClient(result: Result) {
  const single = vi.fn().mockResolvedValue(result);
  const select = vi.fn(() => ({ single }));
  const insert = vi.fn(() => ({ select }));
  return { from: vi.fn(() => ({ insert })), insert, select, single };
}

function writeClient(result: Result) {
  const maybeSingle = vi.fn().mockResolvedValue(result);
  const query = { maybeSingle } as {
    maybeSingle: typeof maybeSingle;
    select?: ReturnType<typeof vi.fn>;
    eq?: ReturnType<typeof vi.fn>;
    is?: ReturnType<typeof vi.fn>;
  };
  query.select = vi.fn(() => query);
  query.eq = vi.fn(() => query);
  query.is = vi.fn(() => query);
  const update = vi.fn(() => query);
  const remove = vi.fn(() => ({ eq: vi.fn(() => query) }));
  return {
    from: vi.fn(() => ({ update, delete: remove })),
    update,
    delete: remove,
    eq: query.eq,
    is: query.is,
    select: query.select,
  };
}

function adminListClient(result: Result) {
  const query: Record<string, unknown> = {};
  query.is = vi.fn(() => query);
  query.order = vi.fn(() => query);
  query.then = (onFulfilled: unknown, onRejected: unknown) =>
    Promise.resolve(result).then(
      onFulfilled as (value: unknown) => unknown,
      onRejected as (reason: unknown) => unknown,
    );
  return {
    from: vi.fn(() => ({
      select: vi.fn(() => query),
    })),
    query,
  };
}

beforeEach(() => {
  requireRoleMock.mockReset();
  createClientMock.mockReset();
  revalidatePathMock.mockReset();
});

describe("createTrainingMaterialAction", () => {
  it("rejects an unauthenticated caller before any database access", async () => {
    requireRoleMock.mockRejectedValue(
      new AuthError("Anda harus masuk terlebih dahulu.", "UNAUTHENTICATED"),
    );

    const result = await createTrainingMaterialAction(validPayload);

    expect(result.ok).toBe(false);
    expect(result.message).toContain("masuk");
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("rejects a signed-in non-admin before any database access", async () => {
    requireRoleMock.mockRejectedValue(
      new AuthError("Anda tidak memiliki akses untuk tindakan ini.", "FORBIDDEN"),
    );

    const result = await createTrainingMaterialAction(validPayload);

    expect(result.ok).toBe(false);
    expect(result.message).toBe("Anda tidak memiliki akses untuk tindakan ini.");
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("returns field errors for an invalid payload without writing", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });

    const result = await createTrainingMaterialAction({ ...validPayload, title: "ab" });

    expect(result.ok).toBe(false);
    expect(result.fieldErrors.title).toBeTruthy();
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("stores the material with the actor from the session, not the payload", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });
    const client = insertClient({ data: row, error: null });
    createClientMock.mockResolvedValue(client);

    const result = await createTrainingMaterialAction({
      ...validPayload,
      created_by: "attacker-id",
      isPublished: true,
    });

    expect(result.ok).toBe(true);
    expect(result.materialId).toBe(MATERIAL_ID);
    expect(client.insert).toHaveBeenCalledWith(
      expect.objectContaining({ title: validPayload.title, created_by: ADMIN_ID, is_published: true }),
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/learning");
    expect(revalidatePathMock).toHaveBeenCalledWith("/learning");
  });

  it("maps a policy rejection from the database to a 403 result", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });
    createClientMock.mockResolvedValue(insertClient({ data: null, error: { code: "42501" } }));

    const result = await createTrainingMaterialAction(validPayload);

    expect(result.ok).toBe(false);
    expect(result.message).toContain("tidak memiliki akses");
  });
});

describe("updateTrainingMaterialAction", () => {
  const validUpdatePayload = {
    ...validPayload,
    mediaUrl: "https://example.com/materi",
  };

  it("refuses a malformed identifier without touching the database", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });

    const result = await updateTrainingMaterialAction("bukan-uuid", validPayload);

    expect(result.ok).toBe(false);
    expect(result.fieldErrors.id).toBeTruthy();
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("saves valid changes and revalidates the catalogue", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });
    const client = writeClient({ data: { ...row, title: "Judul baru" }, error: null });
    createClientMock.mockResolvedValue(client);

    const result = await updateTrainingMaterialAction(MATERIAL_ID, {
      ...validUpdatePayload,
      title: "Judul baru",
    });

    expect(result.ok).toBe(true);
    expect(client.update).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Judul baru" }),
    );
    expect(revalidatePathMock).toHaveBeenCalledWith(`/learning/${MATERIAL_ID}`);
  });

  it("reports a missing material as an error, not a silent success", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });
    createClientMock.mockResolvedValue(writeClient({ data: null, error: null }));

    const result = await updateTrainingMaterialAction(MATERIAL_ID, validUpdatePayload);

    expect(result.ok).toBe(false);
    expect(result.message).toBe("Materi tidak ditemukan.");
  });

  it("rejects an empty required link before writing", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });

    const result = await updateTrainingMaterialAction(MATERIAL_ID, validPayload);

    expect(result.ok).toBe(false);
    expect(result.fieldErrors.mediaUrl).toContain("wajib diisi");
    expect(createClientMock).not.toHaveBeenCalled();
  });
});

describe("setTrainingMaterialPublishedAction", () => {
  it("toggles publication for an admin", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });
    const client = writeClient({ data: { id: MATERIAL_ID }, error: null });
    createClientMock.mockResolvedValue(client);

    const result = await setTrainingMaterialPublishedAction(MATERIAL_ID, true);

    expect(result.ok).toBe(true);
    expect(client.update).toHaveBeenCalledWith({ is_published: true });
    expect(client.eq).toHaveBeenCalledWith("id", MATERIAL_ID);
  });

  it("rejects a non-boolean publication flag", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });

    const result = await setTrainingMaterialPublishedAction(
      MATERIAL_ID,
      "true" as unknown as boolean,
    );

    expect(result.ok).toBe(false);
    expect(result.fieldErrors.isPublished).toBeTruthy();
    expect(createClientMock).not.toHaveBeenCalled();
  });
});

describe("deleteTrainingMaterialAction", () => {
  it("archives for an admin and retains learner history", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });
    const client = writeClient({ data: { id: MATERIAL_ID }, error: null });
    createClientMock.mockResolvedValue(client);

    const result = await deleteTrainingMaterialAction(MATERIAL_ID);

    expect(result.ok).toBe(true);
    expect(result.message).toContain("Riwayat belajar pengguna tetap tersimpan");
    expect(client.update).toHaveBeenCalledWith(
      expect.objectContaining({
        is_published: false,
        deleted_at: expect.any(String),
        deleted_by: ADMIN_ID,
      }),
    );
    expect(client.delete).not.toHaveBeenCalled();
    expect(client.is).toHaveBeenCalledWith("deleted_at", null);
  });

  it("denies a non-admin caller", async () => {
    requireRoleMock.mockRejectedValue(
      new AuthError("Anda tidak memiliki akses untuk tindakan ini.", "FORBIDDEN"),
    );

    const result = await deleteTrainingMaterialAction(MATERIAL_ID);

    expect(result.ok).toBe(false);
    expect(createClientMock).not.toHaveBeenCalled();
  });
});

describe("listTrainingMaterialsForAdmin", () => {
  it("queries active materials only", async () => {
    const client = adminListClient({ data: [row], error: null });
    createClientMock.mockResolvedValue(client);

    const materials = await listTrainingMaterialsForAdmin();

    expect(client.query.is).toHaveBeenCalledWith("deleted_at", null);
    expect(materials).toHaveLength(1);
    expect(materials[0].id).toBe(MATERIAL_ID);
  });
});
