import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/utils/errors";

import { isForumId } from "./dto";
import type { ForumPostEditInput, ForumTopicCreateInput } from "./validations";

/**
 * KP-118: membuat topik forum beserta postingan pertamanya.
 *
 * Seluruh aturan akses (sesi, akun aktif, role) ditegakkan oleh RPC
 * create_forum_topic di database. author_id selalu auth.uid(), tidak pernah
 * dari request. Service ini hanya memanggil RPC dan memetakan kodenya.
 * Mengembalikan id topik yang baru dibuat.
 */
export async function createForumTopic(input: ForumTopicCreateInput): Promise<string> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("create_forum_topic", {
    p_title: input.title,
    p_category: input.category,
    p_body: input.body,
  });

  if (error) {
    // 42501: sesi, akun, atau role tidak diizinkan.
    if (error.code === "42501") {
      throw new AppError(
        "Anda tidak memiliki akses untuk membuat topik diskusi.",
        "FORBIDDEN",
        403,
      );
    }
    // 22023: nilai ditolak validasi database.
    if (error.code === "22023") {
      throw new AppError(
        "Data topik tidak valid. Periksa kembali isian Anda.",
        "VALIDATION_ERROR",
        422,
      );
    }
    throw new AppError(
      "Topik belum dapat dipublikasikan. Coba lagi nanti.",
      "FORUM_TOPIC_CREATE_FAILED",
      500,
    );
  }

  if (typeof data !== "string") {
    throw new AppError(
      "Topik belum dapat dipublikasikan. Coba lagi nanti.",
      "FORUM_TOPIC_CREATE_FAILED",
      500,
    );
  }

  return data;
}

export interface ForumPostEditResult {
  id: string;
  body: string;
  editedAt: string | null;
}

/**
 * KP-124 / KP-128: mengubah isi postingan milik pemanggil.
 *
 * Kepemilikan ditegakkan dua kali: filter author_id di query ini, dan RLS
 * forum_posts_update_author di database. Baris milik orang lain, atau id yang
 * tidak ada, sama-sama menghasilkan 404 supaya keberadaan postingan tidak bocor.
 * edited_at diisi trigger database, bukan dari klien.
 */
export async function updateOwnForumPost(
  postId: string,
  authorId: string,
  input: ForumPostEditInput,
): Promise<ForumPostEditResult> {
  if (!isForumId(postId)) {
    throw new AppError("Postingan tidak ditemukan.", "NOT_FOUND", 404);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("forum_posts")
    .update({ body: input.body })
    .eq("id", postId)
    .eq("author_id", authorId)
    .select("id, body, edited_at")
    .maybeSingle();

  if (error) {
    // 42501: sesi, akun, atau kepemilikan ditolak database.
    if (error.code === "42501") {
      throw new AppError(
        "Anda hanya dapat mengubah postingan milik Anda sendiri.",
        "FORBIDDEN",
        403,
      );
    }
    // 22023 / 23514: isi ditolak validasi database.
    if (error.code === "22023" || error.code === "23514") {
      throw new AppError(
        "Isi postingan tidak valid. Periksa kembali isian Anda.",
        "VALIDATION_ERROR",
        422,
      );
    }
    throw new AppError(
      "Postingan belum dapat disimpan. Coba lagi nanti.",
      "FORUM_POST_EDIT_FAILED",
      500,
    );
  }

  const row = data as unknown as { id: string; body: string; edited_at: string | null } | null;
  if (!row) {
    throw new AppError(
      "Postingan tidak ditemukan atau bukan milik Anda.",
      "NOT_FOUND",
      404,
    );
  }

  return { id: row.id, body: row.body, editedAt: row.edited_at };
}