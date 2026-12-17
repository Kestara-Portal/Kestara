import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock } = vi.hoisted(() => ({ createClientMock: vi.fn() }));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));

import {
  forumAuthorLabel,
  getRecentForumDiscussions,
  getForumThread,
  getForumTopics,
  isForumId,
} from "@/features/forum/server";

type QueryResult = {
  data: unknown;
  error: { code?: string } | null;
  count?: number | null;
};

type QueryMock = {
  select: (...args: unknown[]) => QueryMock;
  eq: (...args: unknown[]) => QueryMock;
  order: (...args: unknown[]) => QueryMock;
  range: (...args: unknown[]) => QueryMock;
  limit: (...args: unknown[]) => QueryMock;
  maybeSingle: () => Promise<QueryResult>;
  then: PromiseLike<QueryResult>["then"];
};

function queryMock(result: QueryResult): QueryMock {
  const query: QueryMock = {
    select: () => query,
    eq: () => query,
    order: () => query,
    range: () => query,
    limit: () => query,
    maybeSingle: () => Promise.resolve(result),
    then: (onFulfilled, onRejected) =>
      Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return query;
}

const EMPTY: QueryResult = { data: [], error: null, count: 0 };

function client(options: {
  topics?: QueryResult[];
  posts?: QueryResult;
  names?: QueryResult;
}) {
  const topicQueue = [...(options.topics ?? [])];
  const rpc = vi.fn().mockResolvedValue(options.names ?? { data: [], error: null });
  return {
    rpc,
    from: (table: string) =>
      queryMock(
        table === "forum_topics" ? (topicQueue.shift() ?? EMPTY) : (options.posts ?? EMPTY),
      ),
  };
}

const AUTHOR_A = "11111111-1111-4111-8111-111111111111";
const AUTHOR_B = "33333333-3333-4333-8333-333333333333";
const TOPIC_1 = "22222222-2222-4222-8222-222222222222";

const topicRow = {
  id: TOPIC_1,
  author_id: AUTHOR_A,
  title: "Tips wawancara pertama",
  category: "Karier",
  created_at: "2026-12-03T10:00:00Z",
};

beforeEach(() => {
  createClientMock.mockReset();
});

describe("getRecentForumDiscussions", () => {
  it("returns published topic previews with the latest post and its author", async () => {
    const supabase = client({
      topics: [{ data: [topicRow], error: null, count: 1 }],
      posts: {
        data: {
          author_id: AUTHOR_B,
          body: "Diskusi terbaru tentang persiapan wawancara.",
          created_at: "2026-12-04T11:00:00Z",
        },
        error: null,
      },
      names: {
        data: [
          { author_id: AUTHOR_A, author_name: "Jobseeker A" },
          { author_id: AUTHOR_B, author_name: "Mentor Uji" },
        ],
        error: null,
      },
    });
    createClientMock.mockResolvedValue(supabase);

    const discussions = await getRecentForumDiscussions(3);

    expect(discussions).toEqual([
      {
        topic: {
          id: TOPIC_1,
          title: "Tips wawancara pertama",
          category: "Karier",
          authorName: "Jobseeker A",
          createdAt: "2026-12-03T10:00:00Z",
        },
        latestPost: {
          body: "Diskusi terbaru tentang persiapan wawancara.",
          authorName: "Mentor Uji",
          createdAt: "2026-12-04T11:00:00Z",
        },
      },
    ]);
  });
});

describe("forum helpers", () => {
  it("validates identifiers", () => {
    expect(isForumId(TOPIC_1)).toBe(true);
    expect(isForumId("bukan-uuid")).toBe(false);
    expect(isForumId(undefined)).toBe(false);
  });

  it("falls back when the author name is missing", () => {
    expect(forumAuthorLabel("Jobseeker A")).toBe("Jobseeker A");
    expect(forumAuthorLabel(null)).toBe("Penulis tidak dicantumkan");
    expect(forumAuthorLabel("   ")).toBe("Penulis tidak dicantumkan");
  });
});

describe("getForumTopics", () => {
  it("maps rows and author names", async () => {
    createClientMock.mockResolvedValue(
      client({
        topics: [{ data: [topicRow], error: null, count: 1 }],
        names: { data: [{ author_id: AUTHOR_A, author_name: "Jobseeker A" }], error: null },
      }),
    );

    const page = await getForumTopics(1, 10);

    expect(page).toEqual({
      data: [
        {
          id: TOPIC_1,
          title: "Tips wawancara pertama",
          category: "Karier",
          authorName: "Jobseeker A",
          createdAt: "2026-12-03T10:00:00Z",
        },
      ],
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });
  });

  it("returns an empty page without asking for author names", async () => {
    const supabase = client({ topics: [EMPTY] });
    createClientMock.mockResolvedValue(supabase);

    const page = await getForumTopics(1, 10);

    expect(page.data).toEqual([]);
    expect(page.total).toBe(0);
    expect(page.totalPages).toBe(1);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("clamps page and limit", async () => {
    createClientMock.mockResolvedValue(client({ topics: [EMPTY] }));

    const page = await getForumTopics(0, 999);

    expect(page.page).toBe(1);
    expect(page.limit).toBe(50);
  });

  it("returns page 1 when the requested page is out of range", async () => {
    createClientMock.mockResolvedValue(
      client({
        topics: [
          { data: null, error: { code: "PGRST103" }, count: null },
          { data: [topicRow], error: null, count: 1 },
        ],
        names: { data: [{ author_id: AUTHOR_A, author_name: "Jobseeker A" }], error: null },
      }),
    );

    const page = await getForumTopics(99, 10);

    expect(page.page).toBe(1);
    expect(page.data).toHaveLength(1);
  });

  it("leaves the author name null when it is unavailable", async () => {
    createClientMock.mockResolvedValue(
      client({ topics: [{ data: [topicRow], error: null, count: 1 }] }),
    );

    const page = await getForumTopics(1, 10);

    expect(page.data[0]?.authorName).toBeNull();
  });

  it("fails with 500 and no database detail on a query error", async () => {
    createClientMock.mockResolvedValue(
      client({ topics: [{ data: null, error: { code: "XX000" }, count: null }] }),
    );

    await expect(getForumTopics(1, 10)).rejects.toMatchObject({ status: 500 });
  });

  it("fails with 500 when the author lookup fails", async () => {
    createClientMock.mockResolvedValue(
      client({
        topics: [{ data: [topicRow], error: null, count: 1 }],
        names: { data: null, error: { code: "42501" } },
      }),
    );

    await expect(getForumTopics(1, 10)).rejects.toMatchObject({ status: 500 });
  });
});

describe("getForumThread", () => {
  it("rejects a malformed id before touching the database", async () => {
    await expect(getForumThread("bukan-uuid")).rejects.toMatchObject({ status: 404 });
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("returns 404 when the topic is not visible", async () => {
    createClientMock.mockResolvedValue(
      client({ topics: [{ data: null, error: null }] }),
    );

    await expect(getForumThread(TOPIC_1)).rejects.toMatchObject({ status: 404 });
  });

  it("maps the topic, its posts, and author names", async () => {
    createClientMock.mockResolvedValue(
      client({
        topics: [{ data: topicRow, error: null }],
        posts: {
          data: [
            {
              id: "p1",
              author_id: AUTHOR_A,
              parent_post_id: null,
              body: "Isi topik pertama.",
              created_at: "2026-12-03T10:00:00Z",
            },
            {
              id: "p2",
              author_id: AUTHOR_B,
              parent_post_id: "p1",
              body: "Sebuah balasan.",
              created_at: "2026-12-03T11:00:00Z",
            },
          ],
          error: null,
          count: 2,
        },
        names: {
          data: [
            { author_id: AUTHOR_A, author_name: "Jobseeker A" },
            { author_id: AUTHOR_B, author_name: "Mentor Uji" },
          ],
          error: null,
        },
      }),
    );

    const thread = await getForumThread(TOPIC_1);

    expect(thread.topic.authorName).toBe("Jobseeker A");
    expect(thread.posts.map((post) => post.authorName)).toEqual(["Jobseeker A", "Mentor Uji"]);
    expect(thread.posts[1]?.parentPostId).toBe("p1");
    expect(thread.totalPosts).toBe(2);
    expect(thread.truncated).toBe(false);
  });

  it("flags a thread longer than the read limit", async () => {
    createClientMock.mockResolvedValue(
      client({
        topics: [{ data: topicRow, error: null }],
        posts: {
          data: [
            {
              id: "p1",
              author_id: AUTHOR_A,
              parent_post_id: null,
              body: "Isi topik pertama.",
              created_at: "2026-12-03T10:00:00Z",
            },
          ],
          error: null,
          count: 250,
        },
      }),
    );

    const thread = await getForumThread(TOPIC_1);

    expect(thread.truncated).toBe(true);
    expect(thread.totalPosts).toBe(250);
  });

  it("fails with 500 when the posts query fails", async () => {
    createClientMock.mockResolvedValue(
      client({
        topics: [{ data: topicRow, error: null }],
        posts: { data: null, error: { code: "XX000" }, count: null },
      }),
    );

    await expect(getForumThread(TOPIC_1)).rejects.toMatchObject({ status: 500 });
  });

  it("marks the viewer's own posts and passes edited_at through", async () => {
    createClientMock.mockResolvedValue(
      client({
        topics: [{ data: topicRow, error: null }],
        posts: {
          data: [
            {
              id: "p1",
              author_id: AUTHOR_A,
              parent_post_id: null,
              body: "Isi topik pertama.",
              edited_at: "2026-12-04T09:00:00Z",
              created_at: "2026-12-03T10:00:00Z",
            },
            {
              id: "p2",
              author_id: AUTHOR_B,
              parent_post_id: "p1",
              body: "Sebuah balasan.",
              edited_at: null,
              created_at: "2026-12-03T11:00:00Z",
            },
          ],
          error: null,
          count: 2,
        },
      }),
    );

    const thread = await getForumThread(TOPIC_1, AUTHOR_A);

    expect(thread.posts.map((post) => post.isAuthor)).toEqual([true, false]);
    expect(thread.posts[0]?.editedAt).toBe("2026-12-04T09:00:00Z");
    expect(thread.posts[1]?.editedAt).toBeNull();
  });
});