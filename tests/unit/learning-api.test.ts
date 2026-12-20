import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  updateTrainingMaterial: vi.fn(),
  deleteTrainingMaterial: vi.fn(),
  saveLearningProgress: vi.fn(),
  getPublishedMaterial: vi.fn(),
}));

vi.mock("@/features/auth/server", () => ({
  requireRole: mocks.requireRole,
  AuthError: class AuthError extends Error {
    constructor(
      message: string,
      public readonly code: "UNAUTHENTICATED" | "FORBIDDEN",
    ) {
      super(message);
      this.name = "AuthError";
    }
  },
}));

vi.mock("@/features/learning/server", async () => {
  const validations = await import("@/features/learning/validations");
  return {
    ...validations,
    updateTrainingMaterial: mocks.updateTrainingMaterial,
    deleteTrainingMaterial: mocks.deleteTrainingMaterial,
    saveLearningProgress: mocks.saveLearningProgress,
    getPublishedMaterial: mocks.getPublishedMaterial,
  };
});

import { AuthError } from "@/features/auth/server";
import { DELETE, PUT } from "@/app/api/admin/learning/[id]/route";
import { PATCH as patchAdminProgress } from "@/app/api/admin/learning/[id]/progress/route";
import { PATCH as patchUserProgress } from "@/app/api/learning/[id]/progress/route";

const MATERIAL_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const validEdit = {
  title: "Menyusun CV yang mudah dipindai",
  summary: "Panduan singkat menyiapkan CV untuk seleksi awal.",
  contentType: "article",
  contentBody: "Teks materi yang cukup panjang untuk menjelaskan langkah pembelajaran.",
  mediaUrl: "https://example.com/materi",
  category: "Karier",
  skillTag: "CV",
  estimatedMinutes: "10",
  isPublished: true,
};

function request(body: unknown) {
  return new Request(`http://localhost/api/learning/${MATERIAL_ID}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const context = { params: Promise.resolve({ id: MATERIAL_ID }) };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireRole.mockResolvedValue({ id: USER_ID, role: "admin" });
  mocks.updateTrainingMaterial.mockResolvedValue({ id: MATERIAL_ID, title: "Updated" });
  mocks.deleteTrainingMaterial.mockResolvedValue(undefined);
  mocks.saveLearningProgress.mockResolvedValue({
    user_id: USER_ID,
    training_material_id: MATERIAL_ID,
    status: "in_progress",
  });
  mocks.getPublishedMaterial.mockResolvedValue({ id: MATERIAL_ID });
});

describe("PUT /api/admin/learning/[id]", () => {
  it("returns 401 or 403 before writing when the caller is unauthorized", async () => {
    mocks.requireRole.mockRejectedValue(
      new AuthError("Anda tidak memiliki akses untuk tindakan ini.", "FORBIDDEN"),
    );

    const response = await PUT(request(validEdit), context);

    expect(response.status).toBe(403);
    expect(mocks.updateTrainingMaterial).not.toHaveBeenCalled();
  });

  it("rejects empty or invalid required content with status 400", async () => {
    for (const body of [
      { ...validEdit, contentBody: "  " },
      { ...validEdit, mediaUrl: "not a url" },
    ]) {
      const response = await PUT(request(body), context);
      expect(response.status).toBe(400);
      expect(mocks.updateTrainingMaterial).not.toHaveBeenCalled();
      await expect(response.json()).resolves.toMatchObject({
        error: { code: "VALIDATION_ERROR", fieldErrors: expect.any(Object) },
      });
    }
  });

  it("updates validated text and link for an Admin", async () => {
    const response = await PUT(request(validEdit), context);

    expect(response.status).toBe(200);
    expect(mocks.requireRole).toHaveBeenCalledWith(["admin"]);
    expect(mocks.updateTrainingMaterial).toHaveBeenCalledWith(MATERIAL_ID, expect.objectContaining({
      contentBody: validEdit.contentBody,
      mediaUrl: validEdit.mediaUrl,
    }));
    await expect(response.json()).resolves.toMatchObject({ data: { material: { title: "Updated" } } });
  });
});

describe("DELETE /api/admin/learning/[id]", () => {
  it("requires an authenticated Admin before deleting", async () => {
    mocks.requireRole.mockRejectedValue(
      new AuthError("Anda harus masuk terlebih dahulu.", "UNAUTHENTICATED"),
    );

    const response = await DELETE(new Request("http://localhost/api/admin/learning"), context);

    expect(response.status).toBe(401);
    expect(mocks.deleteTrainingMaterial).not.toHaveBeenCalled();
  });

  it("denies a signed-in non-Admin before deleting", async () => {
    mocks.requireRole.mockRejectedValue(
      new AuthError("Anda tidak memiliki akses untuk tindakan ini.", "FORBIDDEN"),
    );

    const response = await DELETE(
      new Request(`http://localhost/api/admin/learning/${MATERIAL_ID}`, { method: "DELETE" }),
      context,
    );

    expect(response.status).toBe(403);
    expect(mocks.deleteTrainingMaterial).not.toHaveBeenCalled();
  });

  it("rejects a malformed material identifier", async () => {
    const response = await DELETE(
      new Request("http://localhost/api/admin/learning/bad", { method: "DELETE" }),
      { params: Promise.resolve({ id: "bad" }) },
    );

    expect(response.status).toBe(400);
    expect(mocks.deleteTrainingMaterial).not.toHaveBeenCalled();
  });

  it("soft-deletes the material as the authenticated Admin", async () => {
    const response = await DELETE(
      new Request(`http://localhost/api/admin/learning/${MATERIAL_ID}`, { method: "DELETE" }),
      context,
    );

    expect(response.status).toBe(200);
    expect(mocks.requireRole).toHaveBeenCalledWith(["admin"]);
    expect(mocks.deleteTrainingMaterial).toHaveBeenCalledWith(MATERIAL_ID, USER_ID);
    await expect(response.json()).resolves.toMatchObject({ data: { deleted: true } });
  });

  it("returns not-found when the material is already archived", async () => {
    const { AppError } = await import("@/lib/utils/errors");
    mocks.deleteTrainingMaterial.mockRejectedValue(
      new AppError("Materi tidak ditemukan atau sudah dihapus.", "NOT_FOUND", 404),
    );

    const response = await DELETE(
      new Request(`http://localhost/api/admin/learning/${MATERIAL_ID}`, { method: "DELETE" }),
      context,
    );

    expect(response.status).toBe(404);
  });
});

describe("PATCH learning progress", () => {
  it("lets Admin update an individual user's status", async () => {
    const response = await patchAdminProgress(
      new Request(`http://localhost/api/admin/learning/${MATERIAL_ID}/progress`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: USER_ID, status: "completed" }),
      }),
      context,
    );

    expect(response.status).toBe(200);
    expect(mocks.requireRole).toHaveBeenCalledWith(["admin"]);
    expect(mocks.saveLearningProgress).toHaveBeenCalledWith(USER_ID, MATERIAL_ID, "completed");
  });

  it("records the signed-in learner's activity without accepting another user ID", async () => {
    mocks.requireRole.mockResolvedValue({ id: USER_ID, role: "jobseeker" });
    const response = await patchUserProgress(
      new Request(`http://localhost/api/learning/${MATERIAL_ID}/progress`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "in_progress", userId: "another-user" }),
      }),
      context,
    );

    expect(response.status).toBe(200);
    expect(mocks.getPublishedMaterial).toHaveBeenCalledWith(MATERIAL_ID);
    expect(mocks.saveLearningProgress).toHaveBeenCalledWith(USER_ID, MATERIAL_ID, "in_progress", true);
    await expect(response.json()).resolves.toMatchObject({
      data: { progress: { status: "in_progress" } },
    });
  });

  it("rejects unauthenticated activity and invalid progress states", async () => {
    mocks.requireRole.mockRejectedValueOnce(
      new AuthError("Anda harus masuk terlebih dahulu.", "UNAUTHENTICATED"),
    );
    const unauthenticated = await patchUserProgress(
      new Request(`http://localhost/api/learning/${MATERIAL_ID}/progress`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "in_progress" }),
      }),
      context,
    );
    expect(unauthenticated.status).toBe(401);

    mocks.requireRole.mockResolvedValue({ id: USER_ID, role: "jobseeker" });
    const invalid = await patchUserProgress(
      new Request(`http://localhost/api/learning/${MATERIAL_ID}/progress`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "not_started" }),
      }),
      context,
    );

    expect(invalid.status).toBe(400);
    expect(mocks.saveLearningProgress).not.toHaveBeenCalled();
  });
});
