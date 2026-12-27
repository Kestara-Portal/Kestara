import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockAuthError extends Error {
    constructor(
      message: string,
      public readonly code: "UNAUTHENTICATED" | "FORBIDDEN",
    ) {
      super(message);
      this.name = "AuthError";
    }
  }

  return {
    getCurrentUser: vi.fn(),
    requireRole: vi.fn(),
    getMyMentorshipSessions: vi.fn(),
    requestSession: vi.fn(),
    getMentorAvailability: vi.fn(),
    updateMentorAvailability: vi.fn(),
    updateMentorshipSessionByMentor: vi.fn(),
    MockAuthError,
  };
});

vi.mock("@/features/auth/server", () => ({
  getCurrentUser: mocks.getCurrentUser,
  requireRole: mocks.requireRole,
  AuthError: mocks.MockAuthError,
}));

vi.mock("@/features/mentorship/server", async () => {
  const {
    mentorshipRequestSchema,
    mentorAvailabilityUpdateSchema,
    mentorshipSessionUpdateSchema,
  } = await import("@/features/mentorship/validations");
  return {
    mentorshipRequestSchema,
    mentorAvailabilityUpdateSchema,
    mentorshipSessionUpdateSchema,
    getMyMentorshipSessions: mocks.getMyMentorshipSessions,
    requestMentorshipSession: mocks.requestSession,
    getMentorAvailability: mocks.getMentorAvailability,
    updateMentorAvailability: mocks.updateMentorAvailability,
    updateMentorshipSessionByMentor: mocks.updateMentorshipSessionByMentor,
  };
});

import { GET, POST } from "@/app/api/mentorship/sessions/route";
import {
  GET as GET_AVAILABILITY,
  PUT as PUT_AVAILABILITY,
} from "@/app/api/mentorship/availability/route";
import { PATCH as PATCH_SESSION } from "@/app/api/mentorship/sessions/[id]/route";
import { AppError } from "@/lib/utils/errors";

const validPayload = {
  mentorId: "550e8400-e29b-41d4-a716-446655440000",
  date: "2027-01-15",
  time: "09:00",
  topic: "Persiapan wawancara kerja",
};

const sessionId = "550e8400-e29b-41d4-a716-446655440010";

describe("GET and POST /api/mentorship/sessions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentUser.mockResolvedValue({
      id: "jobseeker-1",
      role: "jobseeker",
    });
    mocks.requireRole.mockResolvedValue({
      id: "jobseeker-1",
      role: "jobseeker",
    });
    mocks.getMyMentorshipSessions.mockResolvedValue([]);
    mocks.requestSession.mockResolvedValue({ id: "session-1" });
  });

  it("rejects unauthenticated GET requests with 401", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce(null);
    const response = await GET();
    expect(response.status).toBe(401);
  });

  it("returns participant sessions for authenticated jobseeker or mentor", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(mocks.getMyMentorshipSessions).toHaveBeenCalledWith({
      id: "jobseeker-1",
      role: "jobseeker",
    });
    await expect(response.json()).resolves.toMatchObject({ data: { sessions: [] } });
  });

  it("rejects missing required fields with 400 before creating a session", async () => {
    const response = await POST(
      new Request("http://localhost/api/mentorship/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...validPayload, topic: "" }),
      }),
    );

    expect(response.status).toBe(400);
    expect(mocks.requestSession).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR", fieldErrors: { topic: expect.any(String) } },
    });
  });

  it("returns a newly created request as pending", async () => {
    const response = await POST(
      new Request("http://localhost/api/mentorship/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validPayload),
      }),
    );

    expect(response.status).toBe(201);
    expect(mocks.requireRole).toHaveBeenCalledWith(["jobseeker"]);
    expect(mocks.requestSession).toHaveBeenCalledWith(validPayload, {
      id: "jobseeker-1",
      role: "jobseeker",
    });
    await expect(response.json()).resolves.toMatchObject({
      data: { id: "session-1", status: "pending" },
    });
  });
});

describe("GET and PUT /api/mentorship/availability", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireRole.mockResolvedValue({ id: "mentor-1", role: "mentor" });
    mocks.getMentorAvailability.mockResolvedValue({
      slots: [],
      usesDefaultAvailability: true,
    });
    mocks.updateMentorAvailability.mockResolvedValue({
      slots: [{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }],
      usesDefaultAvailability: false,
    });
  });

  it("returns 401/403 when caller is unauthenticated or not a mentor", async () => {
    mocks.requireRole.mockRejectedValueOnce(
      new mocks.MockAuthError("Masuk dahulu.", "UNAUTHENTICATED"),
    );
    const unauth = await GET_AVAILABILITY();
    expect(unauth.status).toBe(401);

    mocks.requireRole.mockRejectedValueOnce(
      new mocks.MockAuthError("Hanya mentor.", "FORBIDDEN"),
    );
    const forbidden = await PUT_AVAILABILITY(
      new Request("http://localhost/api/mentorship/availability", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slots: [] }),
      }),
    );
    expect(forbidden.status).toBe(403);
  });

  it("rejects invalid time ranges with 400", async () => {
    const response = await PUT_AVAILABILITY(
      new Request("http://localhost/api/mentorship/availability", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          slots: [{ dayOfWeek: 1, startTime: "14:00", endTime: "10:00" }],
        }),
      }),
    );
    expect(response.status).toBe(400);
    expect(mocks.updateMentorAvailability).not.toHaveBeenCalled();
  });

  it("updates mentor availability when valid", async () => {
    const response = await PUT_AVAILABILITY(
      new Request("http://localhost/api/mentorship/availability", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          slots: [{ dayOfWeek: 1, startTime: "09:00", endTime: "12:00" }],
        }),
      }),
    );
    expect(response.status).toBe(200);
    expect(mocks.requireRole).toHaveBeenCalledWith(["mentor"]);
    await expect(response.json()).resolves.toMatchObject({
      data: { usesDefaultAvailability: false },
    });
  });
});

describe("PATCH /api/mentorship/sessions/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireRole.mockResolvedValue({ id: "mentor-1", role: "mentor" });
    mocks.updateMentorshipSessionByMentor.mockResolvedValue({
      id: sessionId,
      status: "approved",
      mentorNotes: null,
      updatedAt: "2026-12-14T12:00:00Z",
    });
  });

  it("rejects invalid session IDs and invalid payloads with 400", async () => {
    const badId = await PATCH_SESSION(
      new Request("http://localhost/api/mentorship/sessions/not-a-uuid", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "approved" }),
      }),
      { params: Promise.resolve({ id: "not-a-uuid" }) },
    );
    expect(badId.status).toBe(400);

    const badBody = await PATCH_SESSION(
      new Request(`http://localhost/api/mentorship/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "pending" }),
      }),
      { params: Promise.resolve({ id: sessionId }) },
    );
    expect(badBody.status).toBe(400);
  });

  it("returns 409 when approving a session conflicts with an existing approved session", async () => {
    mocks.updateMentorshipSessionByMentor.mockRejectedValueOnce(
      new AppError(
        "Jadwal ini bentrok dengan sesi lain yang sudah disetujui.",
        "MENTORSHIP_SCHEDULE_CONFLICT",
        409,
      ),
    );

    const response = await PATCH_SESSION(
      new Request(`http://localhost/api/mentorship/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "approved" }),
      }),
      { params: Promise.resolve({ id: sessionId }) },
    );
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "MENTORSHIP_SCHEDULE_CONFLICT" },
    });
  });

  it("updates session status and mentorNotes when valid", async () => {
    const response = await PATCH_SESSION(
      new Request(`http://localhost/api/mentorship/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          status: "approved",
          mentorNotes: "Siapkan CV sebelum sesi.",
        }),
      }),
      { params: Promise.resolve({ id: sessionId }) },
    );

    expect(response.status).toBe(200);
    expect(mocks.updateMentorshipSessionByMentor).toHaveBeenCalledWith(
      sessionId,
      { status: "approved", mentorNotes: "Siapkan CV sebelum sesi." },
      { id: "mentor-1", role: "mentor" },
    );
  });
});
