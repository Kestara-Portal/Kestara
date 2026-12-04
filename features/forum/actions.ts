"use server";

import { revalidatePath } from "next/cache";

import { AuthError, requireUser } from "@/features/auth/server";
import { AppError } from "@/lib/utils/errors";
import { zodFieldErrors } from "@/lib/validations/zod-helpers";

import { canWriteForum } from "./roles";
import { updateOwnForumPost } from "./service";
import { forumPostEditSchema } from "./validations";

/**
 * KP-124 / KP-128: aksi server untuk mengubah postingan atau balasan sendiri.
 *
 * Sesi menentukan aktor, bukan body request. Peran penulis forum dicek di sini,
 * lalu service memfilter author_id dan RLS memeriksa ulang di database.
 */

export interface ForumPostEditActionResult {
  ok: boolean;
  message: string;
  fieldErrors: Record<string, string>;
  body?: string;
  editedAt?: string;
}

function failure(message: string, fieldErrors: Record<string, string> = {}): ForumPostEditActionResult {
  return { ok: false, message, fieldErrors };
}

export async function updateForumPostAction(
  postId: string,
  input: unknown,
): Promise<ForumPostEditActionResult> {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    if (error instanceof AuthError) return failure(error.message);
    throw error;
  }

  if (!canWriteForum(user.role)) {
    return failure("Hanya penulis diskusi yang dapat mengubah postingan.");
  }

  const parsed = forumPostEditSchema.safeParse(input);
  if (!parsed.success) {
    return failure("Periksa kembali isi postingan Anda.", zodFieldErrors(parsed.error));
  }

  try {
    const result = await updateOwnForumPost(postId, user.id, parsed.data);
    revalidatePath("/komunitas");

    return {
      ok: true,
      message: "Postingan berhasil diperbarui.",
      fieldErrors: {},
      body: result.body,
      editedAt: result.editedAt ?? undefined,
    };
  } catch (error) {
    if (error instanceof AppError) {
      return failure(error.message);
    }
    console.error("updateForumPostAction gagal:", error instanceof Error ? error.name : "unknown");
    return failure("Terjadi kesalahan. Silakan coba lagi.");
  }
}
