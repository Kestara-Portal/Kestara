import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getCurrentUserMock,
  getForumTopicsMock,
  getForumThreadMock,
  getRecentForumDiscussionsMock,
} = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  getForumTopicsMock: vi.fn(),
  getForumThreadMock: vi.fn(),
  getRecentForumDiscussionsMock: vi.fn(),
}));

vi.mock("@/features/auth/server", () => ({ getCurrentUser: getCurrentUserMock }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/features/forum/read-service", () => ({
  getForumTopics: getForumTopicsMock,
  getForumThread: getForumThreadMock,
  getRecentForumDiscussions: getRecentForumDiscussionsMock,
}));

import { GET as readTopic } from "@/app/api/forum/topics/[id]/route";
import { GET as listTopics } from "@/app/api/forum/topics/route";
import { GET as listRecentDiscussions } from "@/app/api/forum/discussions/recent/route";
import { parsePositiveInt } from "@/features/forum";
import { AppError } from "@/lib/utils/errors";

const TOPIC_ID = "22222222-2222-4222-8222-222222222222";

function listRequest(query = "") {
  return new Request(`http://localhost/api/forum/topics${query}`);
}

function readRequest(id: string) {
  return readTopic(new Request(`http://localhost/api/forum/topics/${id}`), {
    params: Promise.resolve({ id }),
  });
}

beforeEach(() => {
  getCurrentUserMock.mockReset();
  getForumTopicsMock.mockReset();
  getForumThreadMock.mockReset();
  getRecentForumDiscussionsMock.mockReset();
});

describe("GET /api/forum/discussions/recent", () => {
  it("requires authentication", async () => {
    getCurrentUserMock.mockResolvedValue(null);

    const response = await listRecentDiscussions(
      new Request("http://localhost/api/forum/discussions/recent"),
    );

    expect(response.status).toBe(401);
    expect(getRecentForumDiscussionsMock).not.toHaveBeenCalled();
  });

  it("returns recent discussion previews with a bounded limit", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "u1", role: "mentor" });
    getRecentForumDiscussionsMock.mockResolvedValue([{ topic: { id: TOPIC_ID } }]);

    const response = await listRecentDiscussions(
      new Request("http://localhost/api/forum/discussions/recent?limit=999"),
    );

    expect(response.status).toBe(200);
    expect(getRecentForumDiscussionsMock).toHaveBeenCalledWith(5);
    await expect(response.json()).resolves.toMatchObject({
      data: [{ topic: { id: TOPIC_ID } }],
    });
  });
});

describe("parsePositiveInt", () => {
  it("reads positive integers and falls back otherwise", () => {
    expect(parsePositiveInt("3", 1)).toBe(3);
    expect(parsePositiveInt(null, 7)).toBe(7);
    expect(parsePositiveInt("abc", 7)).toBe(7);
    expect(parsePositiveInt("0", 7)).toBe(7);
    expect(parsePositiveInt("-2", 7)).toBe(7);
  });
});

describe("GET /api/forum/topics", () => {
  it("returns 401 before reading when unauthenticated", async () => {
    getCurrentUserMock.mockResolvedValue(null);

    const response = await listTopics(listRequest());

    expect(response.status).toBe(401);
    expect(getForumTopicsMock).not.toHaveBeenCalled();
  });

  it("uses the default page and size", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "u1", role: "jobseeker" });
    getForumTopicsMock.mockResolvedValue({ data: [] });

    await listTopics(listRequest());

    expect(getForumTopicsMock).toHaveBeenCalledWith(1, 10);
  });

  it("passes the requested page and limit", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "u1", role: "mentor" });
    getForumTopicsMock.mockResolvedValue({ data: [] });

    await listTopics(listRequest("?page=3&limit=5"));

    expect(getForumTopicsMock).toHaveBeenCalledWith(3, 5);
  });

  it("falls back on malformed paging and caps the limit", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "u1", role: "recruiter" });
    getForumTopicsMock.mockResolvedValue({ data: [] });

    await listTopics(listRequest("?page=abc&limit=-2"));
    expect(getForumTopicsMock).toHaveBeenLastCalledWith(1, 10);

    await listTopics(listRequest("?limit=500"));
    expect(getForumTopicsMock).toHaveBeenLastCalledWith(1, 50);
  });

  it("wraps the result in the data envelope", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "u1", role: "admin" });
    getForumTopicsMock.mockResolvedValue({ data: [], page: 1, total: 0 });

    const response = await listTopics(listRequest());
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.data.total).toBe(0);
  });

  it("maps an application error to its status", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "u1", role: "jobseeker" });
    getForumTopicsMock.mockRejectedValue(
      new AppError("Data forum gagal dimuat.", "FORUM_LOAD_FAILED", 500),
    );

    const response = await listTopics(listRequest());

    expect(response.status).toBe(500);
  });

  it("returns 500 without leaking an unexpected error", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "u1", role: "jobseeker" });
    getForumTopicsMock.mockRejectedValue(new Error("rahasia internal"));

    const response = await listTopics(listRequest());
    const text = await response.text();

    expect(response.status).toBe(500);
    expect(text).not.toContain("rahasia");
  });
});

describe("GET /api/forum/topics/[id]", () => {
  it("returns 401 before reading when unauthenticated", async () => {
    getCurrentUserMock.mockResolvedValue(null);

    const response = await readRequest(TOPIC_ID);

    expect(response.status).toBe(401);
    expect(getForumThreadMock).not.toHaveBeenCalled();
  });

  it("returns the thread for a signed-in user", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "u1", role: "jobseeker" });
    getForumThreadMock.mockResolvedValue({ topic: { id: TOPIC_ID }, posts: [] });

    const response = await readRequest(TOPIC_ID);
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(getForumThreadMock).toHaveBeenCalledWith(TOPIC_ID);
    expect(payload.data.topic.id).toBe(TOPIC_ID);
  });

  it("returns 404 when the topic is not visible", async () => {
    getCurrentUserMock.mockResolvedValue({ id: "u1", role: "jobseeker" });
    getForumThreadMock.mockRejectedValue(
      new AppError("Topik tidak ditemukan.", "NOT_FOUND", 404),
    );

    const response = await readRequest(TOPIC_ID);

    expect(response.status).toBe(404);
  });
});