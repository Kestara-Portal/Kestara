import { z } from "zod";

import {
  LEARNING_CATEGORY_MAX,
  isAllowedMediaUrl,
  isLearningContentType,
  isLearningProgressStatus,
  type LearningContentType,
  type LearningProgressStatus,
} from "./dto";

/**
 * KP-84: validasi materi pelatihan. Batas panjang sama dengan CHECK di tabel
 * public.training_materials, sehingga pesan di UI dan penolakan database
 * menyebut angka yang sama.
 */
export const LEARNING_TITLE_MIN = 3;
export const LEARNING_TITLE_MAX = 150;
export const LEARNING_SUMMARY_MIN = 10;
export const LEARNING_SUMMARY_MAX = 400;
export const LEARNING_BODY_MIN = 20;
export const LEARNING_BODY_MAX = 20000;
export const LEARNING_MEDIA_URL_MAX = 2048;
export const LEARNING_SKILL_TAG_MAX = 60;
export const LEARNING_MINUTES_MIN = 1;
export const LEARNING_MINUTES_MAX = 600;

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullish()
    .transform((value) => (value && value.length > 0 ? value : null));

/** Isian durasi datang dari input teks, jadi string kosong berarti "belum diisi". */
const estimatedMinutesField = z
  .string()
  .trim()
  .nullish()
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine(
    (value) =>
      value === null ||
      (/^\d{1,3}$/.test(value) &&
        Number(value) >= LEARNING_MINUTES_MIN &&
        Number(value) <= LEARNING_MINUTES_MAX),
    {
      message: `Durasi harus bilangan bulat ${LEARNING_MINUTES_MIN} sampai ${LEARNING_MINUTES_MAX} menit, atau dikosongkan.`,
    },
  )
  .transform((value) => (value === null ? null : Number(value)));

export const trainingMaterialSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(LEARNING_TITLE_MIN, `Judul materi minimal ${LEARNING_TITLE_MIN} karakter.`)
      .max(LEARNING_TITLE_MAX, `Judul materi maksimal ${LEARNING_TITLE_MAX} karakter.`),
    summary: z
      .string()
      .trim()
      .min(LEARNING_SUMMARY_MIN, `Ringkasan minimal ${LEARNING_SUMMARY_MIN} karakter.`)
      .max(LEARNING_SUMMARY_MAX, `Ringkasan maksimal ${LEARNING_SUMMARY_MAX} karakter.`),
    contentType: z
      .string()
      .trim()
      .refine((value): value is LearningContentType => isLearningContentType(value), {
        message: "Jenis konten harus artikel, video, atau modul.",
      }),
    contentBody: optionalText(
      LEARNING_BODY_MAX,
      `Isi materi maksimal ${LEARNING_BODY_MAX} karakter.`,
    ),
    mediaUrl: optionalText(
      LEARNING_MEDIA_URL_MAX,
      `Tautan media maksimal ${LEARNING_MEDIA_URL_MAX} karakter.`,
    ).refine((value) => value === null || isAllowedMediaUrl(value), {
      message: "Tautan media harus alamat http:// atau https:// yang valid, tanpa tautan lokal.",
    }),
    category: optionalText(
      LEARNING_CATEGORY_MAX,
      `Kategori maksimal ${LEARNING_CATEGORY_MAX} karakter.`,
    ),
    skillTag: optionalText(
      LEARNING_SKILL_TAG_MAX,
      `Tag keterampilan maksimal ${LEARNING_SKILL_TAG_MAX} karakter.`,
    ),
    estimatedMinutes: estimatedMinutesField,
    isPublished: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.contentType === "video") {
      if (value.mediaUrl === null) {
        ctx.addIssue({
          code: "custom",
          path: ["mediaUrl"],
          message: "Materi video wajib punya tautan media.",
        });
      }
      return;
    }

    if (value.contentBody === null) {
      ctx.addIssue({
        code: "custom",
        path: ["contentBody"],
        message: "Materi artikel atau modul wajib punya isi teks.",
      });
      return;
    }

    if (value.contentBody.length < LEARNING_BODY_MIN) {
      ctx.addIssue({
        code: "custom",
        path: ["contentBody"],
        message: `Isi materi minimal ${LEARNING_BODY_MIN} karakter.`,
      });
    }
  });

export const trainingMaterialUpdateSchema = trainingMaterialSchema.superRefine((value, ctx) => {
  if (!value.contentBody || value.contentBody.trim().length < LEARNING_BODY_MIN) {
    ctx.addIssue({
      code: "custom",
      path: ["contentBody"],
      message: `Isi materi wajib diisi minimal ${LEARNING_BODY_MIN} karakter.`,
    });
  }
  if (!value.mediaUrl) {
    ctx.addIssue({
      code: "custom",
      path: ["mediaUrl"],
      message: "Tautan materi wajib diisi dengan alamat http:// atau https:// yang valid.",
    });
  }
});

const learningProgressStatusSchema = z.string().refine(isLearningProgressStatus, {
  message: "Status progres harus Belum Dimulai, Sedang Dipelajari, atau Selesai / Lulus.",
});

export const adminLearningProgressSchema = z.object({
  userId: z.string().trim().uuid("ID pengguna tidak valid."),
  status: learningProgressStatusSchema,
});

export const userLearningProgressSchema = z.object({
  status: z
    .string()
    .refine(
      (value): value is Exclude<LearningProgressStatus, "not_started"> =>
        value === "in_progress" || value === "completed",
      {
        message: "Aktivitas harus Sedang Dipelajari atau Selesai / Lulus.",
      },
    ),
});

export type TrainingMaterialInput = z.infer<typeof trainingMaterialSchema>;
export type LearningProgressInput = z.infer<typeof adminLearningProgressSchema>;

export function validateLearningId(id: string): string | null {
  const value = id.trim();
  if (value.length === 0) return "ID materi wajib diisi.";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    return "Format ID materi tidak valid.";
  }
  return null;
}
