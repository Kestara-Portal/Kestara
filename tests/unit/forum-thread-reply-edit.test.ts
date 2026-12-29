import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentUserMock, getForumThreadMock } = vi.hoisted(() => ({
  getCurrentUserMock: vi.fn(),
  getForumThreadMock: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
  notFound: () => {
    throw new Error("notFound");
  },
  redirect: () => {
    throw new Error("redirect");
  },
}));

// The view awaits connection() before reading the session, which only resolves
// inside a real Next.js request. Unit tests render it outside one.
vi.mock("next/server", () => ({
  connection: async () => undefined,
}));

vi.mock("@/features/auth/server", () => {
  class MockAuthError extends Error {
    readonly code = "UNAUTHENTICATED";
  }

  return {
    getCurrentUser: getCurrentUserMock,
    requireUser: async () => null,
    AuthError: MockAuthError,
    AppShell: ({ children }: { children: ReactNode }) => children,
  };
});

vi.mock("@/features/forum/read-service", () => ({ getForumThread: getForumThreadMock }));

import { ForumThreadView } from "@/features/forum/server";

/**
 * KP-128: balasan pada tampilan topik memakai kartu yang sama dengan postingan
 * pembuka, sehingga penulis balasan mendapat tombol Edit, dan penulis lain tidak.
 */

const VIEWER_ID = "11111111-1111-4111-8111-111111111111";
const TOPIC_ID = "22222222-2222-4222-8222-222222222222";

const viewer = {
  id: VIEWER_ID,
  email: null,
  fullName: "Pembaca",
  role: "jobseeker" as const,
  accountStatus: "active",
};

const topic = {
  id: TOPIC_ID,
  title: "Tips wawancara pertama",
  category: "Karier",
  authorName: "Jobseeker A",
  createdAt: "2026-12-03T10:00:00Z",
};

function post(overrides: {
  id: string;
  parentPostId: string | null;
  body: string;
  authorName: string;
  isAuthor: boolean;
  editedAt?: string | null;
}) {
  return {
    editedAt: null,
    createdAt: "2026-12-03T11:00:00Z",
    ...overrides,
  };
}

function thread(posts: ReturnType<typeof post>[]) {
  return { topic, posts, totalPosts: posts.length, truncated: false };
}

async function renderThread(posts: ReturnType<typeof post>[]): Promise<string> {
  getForumThreadMock.mockResolvedValue(thread(posts));
  const element = await ForumThreadView({ topicId: TOPIC_ID });
  return renderToStaticMarkup(element);
}

beforeEach(() => {
  getCurrentUserMock.mockReset();
  getForumThreadMock.mockReset();
  getCurrentUserMock.mockResolvedValue(viewer);
});

describe("ForumThreadView reply editing", () => {
  it("offers Edit on the reader's own reply only", async () => {
    const html = await renderThread([
      post({
        id: "p1",
        parentPostId: null,
        body: "Isi topik pembuka.",
        authorName: "Jobseeker A",
        isAuthor: false,
      }),
      post({
        id: "p2",
        parentPostId: "p1",
        body: "Balasan milik pembaca.",
        authorName: "Pembaca",
        isAuthor: true,
      }),
      post({
        id: "p3",
        parentPostId: "p1",
        body: "Balasan orang lain.",
        authorName: "Mentor Uji",
        isAuthor: false,
      }),
    ]);

    expect(html).toContain("Balasan milik pembaca.");
    expect(html.split(">Edit<").length - 1).toBe(1);

    const repliesSection = html.slice(html.indexOf("Balasan<"));
    expect(repliesSection).toContain("Balasan milik pembaca.");
    expect(repliesSection).toContain(">Edit<");
  });

  it("keeps other people's replies read-only", async () => {
    const html = await renderThread([
      post({
        id: "p1",
        parentPostId: null,
        body: "Isi topik pembuka.",
        authorName: "Pembaca",
        isAuthor: true,
      }),
      post({
        id: "p2",
        parentPostId: "p1",
        body: "Balasan orang lain.",
        authorName: "Mentor Uji",
        isAuthor: false,
      }),
    ]);

    const repliesSection = html.slice(html.indexOf("Balasan<"));
    expect(repliesSection).not.toContain(">Edit<");
    expect(html.split(">Edit<").length - 1).toBe(1);
  });

  it("shows the edited label on a reply the database marked as edited", async () => {
    const html = await renderThread([
      post({
        id: "p1",
        parentPostId: null,
        body: "Isi topik pembuka.",
        authorName: "Jobseeker A",
        isAuthor: false,
      }),
      post({
        id: "p2",
        parentPostId: "p1",
        body: "Balasan yang sudah diperbaiki.",
        authorName: "Pembaca",
        isAuthor: true,
        editedAt: "2026-12-05T04:00:00Z",
      }),
    ]);

    expect(html).toContain("(diedit");
  });

  it("passes the signed-in user to the thread reader", async () => {
    await renderThread([
      post({
        id: "p1",
        parentPostId: null,
        body: "Isi topik pembuka.",
        authorName: "Pembaca",
        isAuthor: true,
      }),
    ]);

    expect(getForumThreadMock).toHaveBeenCalledWith(TOPIC_ID, VIEWER_ID);
  });
});
