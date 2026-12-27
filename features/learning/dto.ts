/**
 * KP-84 / KP-88: bentuk data modul materi pelatihan. Aman dipakai di client:
 * tidak mengimpor modul server dan tidak menyimpan aturan akses.
 */

export const LEARNING_CONTENT_TYPES = ["article", "video", "module"] as const;
export type LearningContentType = (typeof LEARNING_CONTENT_TYPES)[number];

export const LEARNING_PROGRESS_STATUSES = [
  "not_started",
  "in_progress",
  "completed",
] as const;
export type LearningProgressStatus = (typeof LEARNING_PROGRESS_STATUSES)[number];

export const LEARNING_CONTENT_TYPE_LABELS: Record<LearningContentType, string> = {
  article: "Artikel",
  video: "Video",
  module: "Modul",
};

export const LEARNING_SEARCH_MAX = 80;
export const LEARNING_CATEGORY_MAX = 60;

/**
 * Menyusun pola ILIKE untuk PostgREST. Karakter yang bermakna bagi sintaks
 * `or=(...)` dan wildcard dibuang, sehingga istilah pencarian pengguna tidak
 * bisa membentuk filter lain.
 */
export function learningSearchPattern(query: string): string {
  const safe = query
    .replace(/[,()%*\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `%${safe}%`;
}


const LEARNING_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isLearningId(value: unknown): value is string {
  return typeof value === "string" && LEARNING_ID_PATTERN.test(value.trim());
}

export function isLearningContentType(value: unknown): value is LearningContentType {
  return (
    typeof value === "string" &&
    (LEARNING_CONTENT_TYPES as readonly string[]).includes(value)
  );
}

export function isLearningProgressStatus(value: unknown): value is LearningProgressStatus {
  return (
    typeof value === "string" &&
    (LEARNING_PROGRESS_STATUSES as readonly string[]).includes(value)
  );
}

export function learningProgressLabel(status: LearningProgressStatus): string {
  switch (status) {
    case "not_started":
      return "Belum Dimulai";
    case "in_progress":
      return "Sedang Dipelajari";
    case "completed":
      return "Selesai / Lulus";
  }
}

export function contentTypeLabel(type: LearningContentType): string {
  return LEARNING_CONTENT_TYPE_LABELS[type];
}

/**
 * Tautan media hanya boleh http(s) dan harus punya nama host publik. Nilai lain
 * (javascript:, data:, tautan lokal) ditolak sebelum disimpan atau dirender.
 */
export function isAllowedMediaUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return false;
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username.length > 0 || url.password.length > 0) return false;

  const host = url.hostname.toLowerCase();
  if (host.length === 0 || host === "localhost" || !host.includes(".")) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;

  return true;
}

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtu.be",
]);
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;

/**
 * Mengubah tautan video yang dikenal menjadi URL embed yang aman. Tautan yang
 * tidak dikenali mengembalikan null, sehingga UI menampilkan tautan keluar
 * biasa alih-alih menyisipkan URL sembarang ke dalam iframe.
 */
export function toSafeEmbedUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;

  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;

  const host = url.hostname.toLowerCase();

  if (YOUTUBE_HOSTS.has(host)) {
    const id = host.endsWith("youtu.be")
      ? url.pathname.slice(1)
      : (url.searchParams.get("v") ??
        (url.pathname.startsWith("/embed/") ? url.pathname.slice("/embed/".length) : ""));
    return YOUTUBE_ID.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }

  if (host === "vimeo.com" || host === "www.vimeo.com") {
    const id = url.pathname.split("/").filter(Boolean)[0] ?? "";
    return VIMEO_ID.test(id) ? `https://player.vimeo.com/video/${id}` : null;
  }

  return null;
}

/** Teks durasi yang jujur: null berarti belum dicantumkan, bukan 0 menit. */
export function durationLabel(minutes: number | null): string {
  return typeof minutes === "number" && Number.isFinite(minutes)
    ? `± ${minutes} menit`
    : "Durasi belum dicantumkan";
}

export function formatLearningDate(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
}

export interface LearningFilters {
  query: string;
  category: string | null;
}

/** Membaca filter dari query string. Teks dipangkas dan dibatasi panjangnya. */
export function normaliseLearningFilters(params: {
  q?: string | string[];
  category?: string | string[];
}): LearningFilters {
  const rawQuery = Array.isArray(params.q) ? params.q[0] : params.q;
  const rawCategory = Array.isArray(params.category) ? params.category[0] : params.category;

  const query = (rawQuery ?? "").trim().replace(/\s+/g, " ").slice(0, LEARNING_SEARCH_MAX);
  const category = (rawCategory ?? "").trim().slice(0, LEARNING_CATEGORY_MAX);

  return { query, category: category.length > 0 ? category : null };
}

export interface LearningMaterialSummary {
  id: string;
  title: string;
  summary: string;
  contentType: LearningContentType;
  category: string | null;
  skillTag: string | null;
  estimatedMinutes: number | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LearningMaterialDetail extends LearningMaterialSummary {
  contentBody: string | null;
  mediaUrl: string | null;
}

export interface LearningProgressRecord {
  userId: string;
  userName: string;
  status: LearningProgressStatus;
  startedAt: string | null;
  completedAt: string | null;
  lastActivityAt: string;
  updatedAt: string;
}

export interface LearningCatalogue {
  items: LearningMaterialSummary[];
  total: number;
  categories: string[];
  filters: LearningFilters;
}

/** Baris mentah tabel public.training_materials. */
export interface TrainingMaterialRow {
  id: string;
  title: string;
  summary: string;
  content_type: string;
  content_body: string | null;
  media_url: string | null;
  category: string | null;
  skill_tag: string | null;
  estimated_minutes: number | null;
  is_published: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export function toMaterialSummary(row: TrainingMaterialRow): LearningMaterialSummary {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    contentType: isLearningContentType(row.content_type) ? row.content_type : "article",
    category: row.category,
    skillTag: row.skill_tag,
    estimatedMinutes: row.estimated_minutes,
    isPublished: row.is_published,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toMaterialDetail(row: TrainingMaterialRow): LearningMaterialDetail {
  return {
    ...toMaterialSummary(row),
    contentBody: row.content_body,
    mediaUrl: row.media_url,
  };
}
