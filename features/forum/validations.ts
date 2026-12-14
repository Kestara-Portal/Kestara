import { z } from "zod";

/**
 * KP-116 / E08-C: validasi pembuatan topik diskusi.
 * Aturan panjang sama dengan CHECK di tabel forum dan RPC create_forum_topic.
 * Kategori berupa teks opsional karena daftar kategori belum ada di docs.
 */
export const FORUM_TITLE_MIN = 3;
export const FORUM_TITLE_MAX = 150;
export const FORUM_CATEGORY_MAX = 60;
export const FORUM_BODY_MIN = 10;
export const FORUM_BODY_MAX = 5000;

export const forumTopicCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(FORUM_TITLE_MIN, `Judul topik minimal ${FORUM_TITLE_MIN} karakter.`)
    .max(FORUM_TITLE_MAX, `Judul topik maksimal ${FORUM_TITLE_MAX} karakter.`),
  category: z
    .string()
    .trim()
    .max(FORUM_CATEGORY_MAX, `Kategori maksimal ${FORUM_CATEGORY_MAX} karakter.`)
    .nullish()
    .transform((value) => (value && value.length > 0 ? value : null)),
  body: z
    .string()
    .trim()
    .min(FORUM_BODY_MIN, `Isi topik minimal ${FORUM_BODY_MIN} karakter.`)
    .max(FORUM_BODY_MAX, `Isi topik maksimal ${FORUM_BODY_MAX} karakter.`),
});

export type ForumTopicCreateInput = z.infer<typeof forumTopicCreateSchema>;

/**
 * KP-124 / KP-128: mengubah isi postingan atau balasan sendiri.
 * Batas panjang sama dengan forumTopicCreateSchema dan CHECK di forum_posts.
 */
export const forumPostEditSchema = z.object({
  body: z
    .string()
    .trim()
    .min(FORUM_BODY_MIN, `Isi postingan minimal ${FORUM_BODY_MIN} karakter.`)
    .max(FORUM_BODY_MAX, `Isi postingan maksimal ${FORUM_BODY_MAX} karakter.`),
});

export type ForumPostEditInput = z.infer<typeof forumPostEditSchema>;