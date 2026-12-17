/**
 * KP-120 / E08-R: bentuk data baca forum. Aman dipakai di client: tidak
 * mengimpor modul server. Id penulis sengaja tidak diteruskan ke client,
 * hanya nama.
 */
export const FORUM_TOPIC_PAGE_SIZE = 10;
export const FORUM_TOPIC_MAX_PAGE_SIZE = 50;
export const FORUM_THREAD_POST_LIMIT = 200;
export const FORUM_DISCUSSION_PREVIEW_DEFAULT_LIMIT = 3;
export const FORUM_DISCUSSION_PREVIEW_MAX_LIMIT = 5;

const FORUM_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isForumId(value: unknown): value is string {
  return typeof value === "string" && FORUM_ID_PATTERN.test(value.trim());
}

/** Nama penulis, atau teks pengganti bila tidak tersedia. Tidak mengarang nama. */
export function forumAuthorLabel(name: string | null): string {
  return name && name.trim().length > 0 ? name : "Penulis tidak dicantumkan";
}

export interface ForumTopicSummary {
  id: string;
  title: string;
  category: string | null;
  authorName: string | null;
  createdAt: string;
}

export interface ForumTopicPage {
  data: ForumTopicSummary[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ForumPostView {
  id: string;
  parentPostId: string | null;
  body: string;
  authorName: string | null;
  /** True bila postingan milik pembaca saat ini. Id penulis tidak dikirim ke client. */
  isAuthor: boolean;
  /** Null berarti belum pernah diedit. */
  editedAt: string | null;
  createdAt: string;
}

export interface ForumThread {
  topic: ForumTopicSummary;
  /** Urut dari yang paling lama. Postingan pertama adalah isi topik. */
  posts: ForumPostView[];
  totalPosts: number;
  /** True bila jumlah postingan melebihi batas FORUM_THREAD_POST_LIMIT. */
  truncated: boolean;
}

export interface ForumDiscussionPreview {
  topic: ForumTopicSummary;
  latestPost: {
    body: string;
    authorName: string | null;
    createdAt: string;
  };
}

/** Membaca parameter query bilangan bulat positif, atau fallback bila tidak valid. */
export function parsePositiveInt(value: string | null, fallback: number): number {
  if (value === null) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}