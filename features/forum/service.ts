import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/utils/errors";

import type { ForumTopicCreateInput } from "./validations";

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