import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentUserMock, createClientMock } = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  createClientMock: vi.fn(),
}));

vi.mock("@/features/auth/server", () => ({ getCurrentUser: getCurrentUserMock }));
vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));

import { POST } from "@/app/api/forum/topics/route";

const validPayload = {
  title: "Tips wawancara pertama",
  category: "Karier",
  body: "Ada yang punya pengalaman wawancara pertama di perusahaan teknologi?",
};

function request(body: unknown) {
  return new Request("http://localhost/api/forum/topics", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/forum/topics", () => {
  beforeEach(() => {
    getCurrentUserMock.mockReset();
    createClientMock.mockReset();
  });

  it("returns 401 before database access when unauthenticated", async () => {
    getCurrentUserMock.mockResolvedValue(null);

    const response = await POST(request(validPayload));

    expect(response.status).toBe(401);
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("returns 403 before database access for admins", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "admin-1", role: "admin" });

    const response = await POST(request(validPayload));

    expect(response.status).toBe(403);
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("returns 400 for a malformed JSON body", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "user-1", role: "jobseeker" });

    const response = await POST(request("bukan json"));

    expect(response.status).toBe(400);
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("returns 422 with field errors and does not call the RPC for invalid input", async () => {
    const rpc = vi.fn();
    getCurrentUserMock.mockResolvedValue({ id: "user-1", role: "jobseeker" });
    createClientMock.mockResolvedValue({ rpc });

    const response = await POST(request({ ...validPayload, title: "AB" }));
    const payload = await response.json();

    expect(response.status).toBe(422);
    expect(payload.error.fieldErrors.title).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns 403 when the database rejects the caller", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: "42501" } });
    getCurrentUserMock.mockResolvedValue({ id: "user-1", role: "mentor" });
    createClientMock.mockResolvedValue({ rpc });

    const response = await POST(request(validPayload));

    expect(response.status).toBe(403);
  });

  it("returns 500 without leaking details for an unexpected database error", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: "XX000", message: "rahasia" } });
    getCurrentUserMock.mockResolvedValue({ id: "user-1", role: "recruiter" });
    createClientMock.mockResolvedValue({ rpc });

    const response = await POST(request(validPayload));
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(text).not.toContain("rahasia");
  });

  it("creates through the RPC and ignores any client-supplied author", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: "topic-1", error: null });
    getCurrentUserMock.mockResolvedValue({ id: "user-1", role: "jobseeker" });
    createClientMock.mockResolvedValue({ rpc });

    const response = await POST(
      request({ ...validPayload, author_id: "attacker-id", status: "removed" }),
    );
    const payload = await response.json();

    expect(response.status).toBe(201);
    expect(payload.data.topicId).toBe("topic-1");
    expect(rpc).toHaveBeenCalledWith("create_forum_topic", {
      p_title: validPayload.title,
      p_category: validPayload.category,
      p_body: validPayload.body,
    });
  });
});