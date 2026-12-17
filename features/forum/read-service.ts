import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/utils/errors";

import {
  FORUM_THREAD_POST_LIMIT,
  FORUM_DISCUSSION_PREVIEW_MAX_LIMIT,
  FORUM_TOPIC_MAX_PAGE_SIZE,
  type ForumDiscussionPreview,
  isForumId,
  type ForumPostView,
  type ForumThread,
  type ForumTopicPage,
  type ForumTopicSummary,
} from "./dto";

/**
 * KP-120 / E08-R: membaca topik dan postingan forum.
 *
 * Topik dan postingan dibaca lewat sesi pengguna, jadi RLS yang menentukan
 * baris yang terlihat (hanya published). Nama penulis diambil lewat fungsi
 * forum_author_names yang hanya mengembalikan id dan nama.
 */

type Client = Awaited<ReturnType<typeof createClient>>;

interface TopicRow {
  id: string;
  author_id: string;
  title: string;
  category: string | null;
  created_at: string;
}

interface PostRow {
  id: string;
  author_id: string;
  parent_post_id: string | null;
  body: string;
  edited_at: string | null;
  created_at: string;
}

interface AuthorNameRow {
  author_id: string;
  author_name: string;
}

const LOAD_FAILED = "Data forum gagal dimuat.";
// PostgREST: offset di luar jumlah baris.
const RANGE_NOT_SATISFIABLE = "PGRST103";

async function authorNames(
  supabase: Client,
  authorIds: string[],
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(authorIds));
  if (unique.length === 0) return new Map();

  const { data, error } = await supabase.rpc("forum_author_names", {
    p_author_ids: unique,
  });

  if (error) {
    console.error("forum_author_names gagal:", error.code);
    throw new AppError(LOAD_FAILED, "FORUM_LOAD_FAILED", 500);
  }

  const rows = (data ?? []) as unknown as AuthorNameRow[];
  return new Map(rows.map((row) => [row.author_id, row.author_name]));
}

function toTopicSummary(row: TopicRow, names: Map<string, string>): ForumTopicSummary {
  return {
    id: row.id,
    title: row.title,
    category: row.category ?? null,
    authorName: names.get(row.author_id) ?? null,
    createdAt: row.created_at,
  };
}

async function readTopicPage(supabase: Client, page: number, limit: number) {
  const from = (page - 1) * limit;

  const { data, error, count } = await supabase
    .from("forum_topics")
    .select("id, author_id, title, category, created_at", { count: "exact" })
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + limit - 1);

  return {
    rows: (data ?? []) as unknown as TopicRow[],
    total: count ?? 0,
    errorCode: error ? (error.code ?? "unknown") : null,
  };
}

export async function getForumTopics(page: number, limit: number): Promise<ForumTopicPage> {
  const safeLimit = Math.min(
    Math.max(1, Number.isFinite(limit) ? Math.floor(limit) : 1),
    FORUM_TOPIC_MAX_PAGE_SIZE,
  );
  let safePage = Math.max(1, Number.isFinite(page) ? Math.floor(page) : 1);

  const supabase = await createClient();
  let result = await readTopicPage(supabase, safePage, safeLimit);

  // Halaman di luar batas dikembalikan ke halaman 1, bukan error.
  const beyondRange =
    result.errorCode === RANGE_NOT_SATISFIABLE ||
    (result.errorCode === null && result.rows.length === 0 && result.total > 0);
  if (beyondRange && safePage > 1) {
    safePage = 1;
    result = await readTopicPage(supabase, safePage, safeLimit);
  }

  if (result.errorCode !== null) {
    console.error("getForumTopics gagal:", result.errorCode);
    throw new AppError(LOAD_FAILED, "FORUM_LOAD_FAILED", 500);
  }

  const names = await authorNames(
    supabase,
    result.rows.map((row) => row.author_id),
  );

  return {
    data: result.rows.map((row) => toTopicSummary(row, names)),
    page: safePage,
    limit: safeLimit,
    total: result.total,
    totalPages: Math.max(1, Math.ceil(result.total / safeLimit)),
  };
}

export async function getForumThread(
  topicId: string,
  viewerId: string | null = null,
): Promise<ForumThread> {
  if (!isForumId(topicId)) {
    throw new AppError("Topik tidak ditemukan.", "NOT_FOUND", 404);
  }

  const supabase = await createClient();

  const { data: topicData, error: topicError } = await supabase
    .from("forum_topics")
    .select("id, author_id, title, category, created_at")
    .eq("id", topicId)
    .eq("status", "published")
    .maybeSingle();

  if (topicError) {
    console.error("getForumThread (topik) gagal:", topicError.code);
    throw new AppError(LOAD_FAILED, "FORUM_LOAD_FAILED", 500);
  }

  const topic = topicData as unknown as TopicRow | null;
  if (!topic) {
    throw new AppError("Topik tidak ditemukan.", "NOT_FOUND", 404);
  }

  const { data: postData, error: postError, count } = await supabase
    .from("forum_posts")
    .select("id, author_id, parent_post_id, body, edited_at, created_at", { count: "exact" })
    .eq("topic_id", topicId)
    .eq("status", "published")
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .range(0, FORUM_THREAD_POST_LIMIT - 1);

  if (postError) {
    console.error("getForumThread (postingan) gagal:", postError.code);
    throw new AppError(LOAD_FAILED, "FORUM_LOAD_FAILED", 500);
  }

  const postRows = (postData ?? []) as unknown as PostRow[];
  const names = await authorNames(supabase, [
    topic.author_id,
    ...postRows.map((row) => row.author_id),
  ]);

  const posts: ForumPostView[] = postRows.map((row) => ({
    id: row.id,
    parentPostId: row.parent_post_id ?? null,
    body: row.body,
    authorName: names.get(row.author_id) ?? null,
    isAuthor: viewerId !== null && row.author_id === viewerId,
    editedAt: row.edited_at ?? null,
    createdAt: row.created_at,
  }));

  const totalPosts = count ?? posts.length;

  return {
    topic: toTopicSummary(topic, names),
    posts,
    totalPosts,
    truncated: totalPosts > posts.length,
  };
}

export async function getRecentForumDiscussions(
  limit: number,
): Promise<ForumDiscussionPreview[]> {
  const safeLimit = Math.min(
    Math.max(1, Number.isFinite(limit) ? Math.floor(limit) : 1),
    FORUM_DISCUSSION_PREVIEW_MAX_LIMIT,
  );
  const topics = await getForumTopics(1, safeLimit);
  if (topics.data.length === 0) return [];

  const supabase = await createClient();
  const postResults = await Promise.all(
    topics.data.map(async (topic) => {
      const { data, error } = await supabase
        .from("forum_posts")
        .select("author_id, body, created_at")
        .eq("topic_id", topic.id)
        .eq("status", "published")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle();
      return {
        topic,
        row: data as unknown as Omit<PostRow, "id" | "parent_post_id" | "edited_at"> | null,
        errorCode: error ? (error.code ?? "unknown") : null,
      };
    }),
  );

  const failedResult = postResults.find((result) => result.errorCode !== null);
  if (failedResult) {
    console.error("getRecentForumDiscussions gagal:", failedResult.errorCode);
    throw new AppError(LOAD_FAILED, "FORUM_LOAD_FAILED", 500);
  }

  const visiblePosts = postResults.filter(
    (result): result is typeof result & { row: NonNullable<typeof result.row> } =>
      result.row !== null,
  );
  const names = await authorNames(
    supabase,
    visiblePosts.map((result) => result.row.author_id),
  );

  return visiblePosts.map(({ topic, row }) => ({
    topic,
    latestPost: {
      body: row.body,
      authorName: names.get(row.author_id) ?? null,
      createdAt: row.created_at,
    },
  }));
}