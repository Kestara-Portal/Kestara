import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  getCurrentUser: vi.fn(),
  requestSession: vi.fn(),
  getMySessions: vi.fn(),
}));

vi.mock("@/features/auth/server", () => ({
  requireRole: mocks.requireRole,
  getCurrentUser: mocks.getCurrentUser,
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

vi.mock("@/features/mentorship/server", async () => {
  const { mentorshipRequestSchema } = await import("@/features/mentorship/validations");
  return {
    mentorshipRequestSchema,
    requestMentorshipSession: mocks.requestSession,
    getMyMentorshipSessions: mocks.getMySessions,
  };
});

import { GET, POST } from "@/app/api/mentorship/sessions/route";

const validPayload = {
  mentorId: "550e8400-e29b-41d4-a716-446655440000",
  date: "2027-01-15",
  time: "09:00",
  topic: "Persiapan wawancara kerja",
};

describe("POST /api/mentorship/sessions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireRole.mockResolvedValue({
      id: "jobseeker-1",
      role: "jobseeker",
    });
    mocks.getCurrentUser.mockResolvedValue({
      id: "jobseeker-1",
      role: "jobseeker",
    });
    mocks.requestSession.mockResolvedValue({ id: "session-1" });
    mocks.getMySessions.mockResolvedValue([]);
  });

  it("requires authentication and returns the signed-in user's sessions", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce(null);
    const unauthenticated = await GET();
    expect(unauthenticated.status).toBe(401);
    expect(mocks.getMySessions).not.toHaveBeenCalled();

    const response = await GET();
    expect(response.status).toBe(200);
    expect(mocks.getMySessions).toHaveBeenCalledWith({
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
