import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  requireRoleMock,
  cancelMentorshipSessionMock,
  softDeleteMentorshipSessionMock,
} = vi.hoisted(() => ({
  requireRoleMock: vi.fn(),
  cancelMentorshipSessionMock: vi.fn(),
  softDeleteMentorshipSessionMock: vi.fn(),
}));

vi.mock("@/features/auth/server", async () => {
  const actual = await vi.importActual<typeof import("@/features/auth/server")>(
    "@/features/auth/server",
  );
  return {
    ...actual,
    requireRole: requireRoleMock,
  };
});

vi.mock("@/features/mentorship/server", async () => {
  const actual = await vi.importActual<
    typeof import("@/features/mentorship/server")
  >("@/features/mentorship/server");
  return {
    ...actual,
    cancelMentorshipSession: cancelMentorshipSessionMock,
    softDeleteMentorshipSession: softDeleteMentorshipSessionMock,
  };
});

import { PATCH } from "@/app/api/mentorship/sessions/[id]/cancel/route";
import { DELETE } from "@/app/api/mentorship/sessions/[id]/route";
import { AppError, AuthError } from "@/lib/utils/errors";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";

const jobseekerActor = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "jobseeker@kestara.test",
  role: "jobseeker" as const,
  fullName: "Pencari Kerja",
  accountStatus: "active",
};

function makeCancelRequest(body?: unknown) {
  return new Request(
    `http://localhost/api/mentorship/sessions/${SESSION_ID}/cancel`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body:
        body === undefined
          ? undefined
          : typeof body === "string"
            ? body
            : JSON.stringify(body),
    },
  );
}

function makeDeleteRequest() {
  return new Request(`http://localhost/api/mentorship/sessions/${SESSION_ID}`, {
    method: "DELETE",
  });
}

describe("PATCH /api/mentorship/sessions/[id]/cancel", () => {
  beforeEach(() => {
    requireRoleMock.mockReset();
    cancelMentorshipSessionMock.mockReset();
  });

  it("returns 401 when unauthenticated", async () => {
    requireRoleMock.mockRejectedValue(
      new AuthError("Anda harus masuk terlebih dahulu.", "UNAUTHENTICATED"),
    );

    const response = await PATCH(makeCancelRequest({}), {
      params: Promise.resolve({ id: SESSION_ID }),
    });
    const payload = await response.json();

    expect(response.status).toBe(401);
    expect(payload.error.code).toBe("UNAUTHENTICATED");
    expect(cancelMentorshipSessionMock).not.toHaveBeenCalled();
  });

  it("returns 403 when role is not allowed", async () => {
    requireRoleMock.mockRejectedValue(
      new AuthError("Anda tidak memiliki akses untuk tindakan ini.", "FORBIDDEN"),
    );

    const response = await PATCH(makeCancelRequest({}), {
      params: Promise.resolve({ id: SESSION_ID }),
    });
    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload.error.code).toBe("FORBIDDEN");
    expect(cancelMentorshipSessionMock).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid session UUID", async () => {
    requireRoleMock.mockResolvedValue(jobseekerActor);

    const response = await PATCH(makeCancelRequest({}), {
      params: Promise.resolve({ id: "bukan-uuid" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.error.code).toBe("BAD_REQUEST");
    expect(cancelMentorshipSessionMock).not.toHaveBeenCalled();
  });

  it("returns 400 for malformed JSON body", async () => {
    requireRoleMock.mockResolvedValue(jobseekerActor);

    const response = await PATCH(makeCancelRequest("{bukan-json"), {
      params: Promise.resolve({ id: SESSION_ID }),
    });
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.error.code).toBe("INVALID_JSON");
    expect(cancelMentorshipSessionMock).not.toHaveBeenCalled();
  });

  it("returns 422 when cancellation reason exceeds 500 characters", async () => {
    requireRoleMock.mockResolvedValue(jobseekerActor);

    const response = await PATCH(makeCancelRequest({ reason: "x".repeat(501) }), {
      params: Promise.resolve({ id: SESSION_ID }),
    });
    const payload = await response.json();

    expect(response.status).toBe(422);
    expect(payload.error.code).toBe("VALIDATION_ERROR");
    expect(payload.error.fieldErrors.reason).toBeTruthy();
    expect(cancelMentorshipSessionMock).not.toHaveBeenCalled();
  });

  it("returns 200 with standard envelope on valid cancellation", async () => {
    requireRoleMock.mockResolvedValue(jobseekerActor);
    cancelMentorshipSessionMock.mockResolvedValue({
      id: SESSION_ID,
      status: "cancelled",
      cancelledAt: "2026-12-14T10:00:00.000Z",
      cancelledBy: jobseekerActor.id,
      cancellationReason: "Jadwal bentrok",
    });

    const response = await PATCH(
      makeCancelRequest({ reason: "  Jadwal bentrok  " }),
      { params: Promise.resolve({ id: SESSION_ID }) },
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toEqual({
      data: {
        session: {
          id: SESSION_ID,
          status: "cancelled",
          cancelledAt: "2026-12-14T10:00:00.000Z",
          cancelledBy: jobseekerActor.id,
          cancellationReason: "Jadwal bentrok",
        },
      },
    });
  });

  it("maps 403, 404, and 409 AppError responses from service", async () => {
    requireRoleMock.mockResolvedValue(jobseekerActor);

    for (const [status, code] of [
      [403, "FORBIDDEN"],
      [404, "NOT_FOUND"],
      [409, "CONFLICT_PAST_START"],
    ] as const) {
      cancelMentorshipSessionMock.mockRejectedValueOnce(
        new AppError("Pesan error", code, status),
      );
      const response = await PATCH(makeCancelRequest(), {
        params: Promise.resolve({ id: SESSION_ID }),
      });
      const payload = await response.json();

      expect(response.status).toBe(status);
      expect(payload.error.code).toBe(code);
    }
  });
});

describe("DELETE /api/mentorship/sessions/[id]", () => {
  beforeEach(() => {
    requireRoleMock.mockReset();
    softDeleteMentorshipSessionMock.mockReset();
  });

  it("returns 401 when unauthenticated", async () => {
    requireRoleMock.mockRejectedValue(
      new AuthError("Anda harus masuk terlebih dahulu.", "UNAUTHENTICATED"),
    );

    const response = await DELETE(makeDeleteRequest(), {
      params: Promise.resolve({ id: SESSION_ID }),
    });
    const payload = await response.json();

    expect(response.status).toBe(401);
    expect(payload.error.code).toBe("UNAUTHENTICATED");
    expect(softDeleteMentorshipSessionMock).not.toHaveBeenCalled();
  });

  it("returns 403 when role is not allowed", async () => {
    requireRoleMock.mockRejectedValue(
      new AuthError("Anda tidak memiliki akses untuk tindakan ini.", "FORBIDDEN"),
    );

    const response = await DELETE(makeDeleteRequest(), {
      params: Promise.resolve({ id: SESSION_ID }),
    });
    const payload = await response.json();

    expect(response.status).toBe(403);
    expect(payload.error.code).toBe("FORBIDDEN");
    expect(softDeleteMentorshipSessionMock).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid session UUID", async () => {
    requireRoleMock.mockResolvedValue(jobseekerActor);

    const response = await DELETE(makeDeleteRequest(), {
      params: Promise.resolve({ id: "invalid" }),
    });
    const payload = await response.json();

    expect(response.status).toBe(400);
    expect(payload.error.code).toBe("BAD_REQUEST");
    expect(softDeleteMentorshipSessionMock).not.toHaveBeenCalled();
  });

  it("returns 200 with standard envelope on valid soft delete", async () => {
    requireRoleMock.mockResolvedValue(jobseekerActor);
    softDeleteMentorshipSessionMock.mockResolvedValue({
      id: SESSION_ID,
      status: "cancelled",
      deletedAt: "2026-12-14T10:05:00.000Z",
      deletedBy: jobseekerActor.id,
    });

    const response = await DELETE(makeDeleteRequest(), {
      params: Promise.resolve({ id: SESSION_ID }),
    });
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toEqual({
      data: {
        session: {
          id: SESSION_ID,
          status: "cancelled",
          deletedAt: "2026-12-14T10:05:00.000Z",
          deletedBy: jobseekerActor.id,
        },
      },
    });
  });

  it("maps 403, 404, and 409 AppError responses from service", async () => {
    requireRoleMock.mockResolvedValue(jobseekerActor);

    for (const [status, code] of [
      [403, "FORBIDDEN"],
      [404, "NOT_FOUND"],
      [409, "CONFLICT_STATUS"],
    ] as const) {
      softDeleteMentorshipSessionMock.mockRejectedValueOnce(
        new AppError("Pesan error", code, status),
      );
      const response = await DELETE(makeDeleteRequest(), {
        params: Promise.resolve({ id: SESSION_ID }),
      });
      const payload = await response.json();

      expect(response.status).toBe(status);
      expect(payload.error.code).toBe(code);
    }
  });
});
