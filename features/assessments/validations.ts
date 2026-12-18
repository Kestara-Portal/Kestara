import { z } from "zod";

import {
  ASSESSMENT_INITIAL_STATUSES,
  ASSESSMENT_STATUSES,
  CERTIFICATE_STATUSES,
  type AssessmentInitialStatus,
  type AssessmentStatus,
  type CertificateStatus,
} from "./dto";

/**
 * E06-C/U: validasi kategori tes kompetensi, bank soal, pembaruan deskripsi,
 * pengumpulan jawaban, dan keabsahan sertifikat.
 * Batas panjang diselaraskan dengan constraint CHECK di migrasi PostgreSQL.
 */
export const ASSESSMENT_TITLE_MIN = 3;
export const ASSESSMENT_TITLE_MAX = 150;
export const ASSESSMENT_CATEGORY_MIN = 2;
export const ASSESSMENT_CATEGORY_MAX = 60;
export const ASSESSMENT_SKILL_TAG_MAX = 60;
export const ASSESSMENT_DESCRIPTION_MIN = 10;
export const ASSESSMENT_DESCRIPTION_MAX = 1000;
export const ASSESSMENT_DURATION_MIN = 1;
export const ASSESSMENT_DURATION_MAX = 240;
export const ASSESSMENT_PASSING_SCORE_MIN = 0;
export const ASSESSMENT_PASSING_SCORE_MAX = 100;

export const QUESTION_PROMPT_MIN = 5;
export const QUESTION_PROMPT_MAX = 2000;
export const QUESTION_POINTS_MIN = 1;
export const QUESTION_POINTS_MAX = 100;
export const QUESTION_EXPLANATION_MAX = 2000;
export const OPTION_LABEL_MIN = 1;
export const OPTION_LABEL_MAX = 500;
export const QUESTION_OPTIONS_MIN = 2;
export const QUESTION_OPTIONS_MAX = 6;
export const ASSESSMENT_QUESTIONS_MAX = 50;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullish()
    .transform((value) => (value && value.length > 0 ? value : null));

/** Durasi bisa datang sebagai string dari input teks atau number/null dari API JSON. */
const durationMinutesField = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "number") return value;
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    if (!/^\d{1,3}$/.test(trimmed)) return Number.NaN;
    return Number(trimmed);
  })
  .refine(
    (value) =>
      value === null ||
      (Number.isInteger(value) &&
        value >= ASSESSMENT_DURATION_MIN &&
        value <= ASSESSMENT_DURATION_MAX),
    {
      message: `Durasi harus bilangan bulat ${ASSESSMENT_DURATION_MIN} sampai ${ASSESSMENT_DURATION_MAX} menit, atau dikosongkan.`,
    },
  );

const passingScoreField = z
  .union([z.string(), z.number()])
  .transform((value) => {
    if (typeof value === "number") return value;
    const trimmed = value.trim();
    if (!/^\d{1,3}$/.test(trimmed)) return Number.NaN;
    return Number(trimmed);
  })
  .refine(
    (value) =>
      Number.isInteger(value) &&
      value >= ASSESSMENT_PASSING_SCORE_MIN &&
      value <= ASSESSMENT_PASSING_SCORE_MAX,
    {
      message: `Nilai minimum kelulusan harus antara ${ASSESSMENT_PASSING_SCORE_MIN} sampai ${ASSESSMENT_PASSING_SCORE_MAX}.`,
    },
  );

const questionPointsField = z
  .union([z.string(), z.number(), z.undefined()])
  .transform((value) => {
    if (value === undefined) return 10;
    if (typeof value === "number") return value;
    const trimmed = value.trim();
    if (trimmed.length === 0) return 10;
    if (!/^\d{1,3}$/.test(trimmed)) return Number.NaN;
    return Number(trimmed);
  })
  .refine(
    (value) =>
      Number.isInteger(value) &&
      value >= QUESTION_POINTS_MIN &&
      value <= QUESTION_POINTS_MAX,
    {
      message: `Bobot poin soal harus antara ${QUESTION_POINTS_MIN} sampai ${QUESTION_POINTS_MAX}.`,
    },
  );

export const assessmentOptionInputSchema = z.object({
  label: z
    .string()
    .trim()
    .min(OPTION_LABEL_MIN, "Teks pilihan jawaban wajib diisi.")
    .max(OPTION_LABEL_MAX, `Pilihan jawaban maksimal ${OPTION_LABEL_MAX} karakter.`),
  isCorrect: z.boolean(),
});

export const assessmentQuestionInputSchema = z
  .object({
    prompt: z
      .string()
      .trim()
      .min(QUESTION_PROMPT_MIN, `Pertanyaan minimal ${QUESTION_PROMPT_MIN} karakter.`)
      .max(QUESTION_PROMPT_MAX, `Pertanyaan maksimal ${QUESTION_PROMPT_MAX} karakter.`),
    points: questionPointsField,
    explanation: optionalText(
      QUESTION_EXPLANATION_MAX,
      `Pembahasan maksimal ${QUESTION_EXPLANATION_MAX} karakter.`,
    ),
    options: z
      .array(assessmentOptionInputSchema)
      .min(QUESTION_OPTIONS_MIN, `Setiap soal minimal punya ${QUESTION_OPTIONS_MIN} pilihan jawaban.`)
      .max(QUESTION_OPTIONS_MAX, `Setiap soal maksimal ${QUESTION_OPTIONS_MAX} pilihan jawaban.`),
  })
  .superRefine((question, ctx) => {
    const correctCount = question.options.filter((opt) => opt.isCorrect).length;
    if (correctCount !== 1) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "Pilih tepat satu kunci jawaban yang benar untuk setiap soal.",
      });
    }

    const normalizedLabels = question.options.map((opt) => opt.label.toLowerCase());
    if (new Set(normalizedLabels).size !== normalizedLabels.length) {
      ctx.addIssue({
        code: "custom",
        path: ["options"],
        message: "Pilihan jawaban dalam satu soal tidak boleh duplikat.",
      });
    }
  });

const assessmentMetadataFields = {
  title: z
    .string()
    .trim()
    .min(ASSESSMENT_TITLE_MIN, `Judul tes minimal ${ASSESSMENT_TITLE_MIN} karakter.`)
    .max(ASSESSMENT_TITLE_MAX, `Judul tes maksimal ${ASSESSMENT_TITLE_MAX} karakter.`),
  category: z
    .string()
    .trim()
    .min(ASSESSMENT_CATEGORY_MIN, `Kategori tes minimal ${ASSESSMENT_CATEGORY_MIN} karakter.`)
    .max(ASSESSMENT_CATEGORY_MAX, `Kategori tes maksimal ${ASSESSMENT_CATEGORY_MAX} karakter.`),
  skillTag: optionalText(
    ASSESSMENT_SKILL_TAG_MAX,
    `Tag keahlian maksimal ${ASSESSMENT_SKILL_TAG_MAX} karakter.`,
  ),
  description: z
    .string()
    .trim()
    .min(
      ASSESSMENT_DESCRIPTION_MIN,
      `Deskripsi tes minimal ${ASSESSMENT_DESCRIPTION_MIN} karakter.`,
    )
    .max(
      ASSESSMENT_DESCRIPTION_MAX,
      `Deskripsi tes maksimal ${ASSESSMENT_DESCRIPTION_MAX} karakter.`,
    ),
  durationMinutes: durationMinutesField,
  passingScore: passingScoreField,
};

export const createAssessmentSchema = z
  .object({
    ...assessmentMetadataFields,
    status: z
      .string()
      .trim()
      .default("draft")
      .refine(
        (value): value is AssessmentInitialStatus =>
          (ASSESSMENT_INITIAL_STATUSES as readonly string[]).includes(value),
        { message: "Status awal harus draf atau terbit." },
      ),
    questions: z
      .array(assessmentQuestionInputSchema)
      .max(
        ASSESSMENT_QUESTIONS_MAX,
        `Maksimal ${ASSESSMENT_QUESTIONS_MAX} soal dalam satu kali pembuatan.`,
      )
      .default([]),
  })
  .superRefine((value, ctx) => {
    if (value.status === "published" && value.questions.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["questions"],
        message: "Tes berstatus Terbit wajib memiliki minimal 1 soal valid di bank soal.",
      });
    }
  });

export const updateAssessmentSchema = z.object({
  ...assessmentMetadataFields,
  status: z
    .string()
    .trim()
    .refine(
      (value): value is AssessmentStatus =>
        (ASSESSMENT_STATUSES as readonly string[]).includes(value),
      { message: "Status tes harus draf, terbit, atau arsip." },
    ),
});

export const submitAssessmentAttemptSchema = z
  .object({
    answers: z
      .array(
        z.object({
          questionId: z
            .string()
            .trim()
            .regex(UUID_PATTERN, "Format ID soal tidak valid."),
          selectedOptionId: z
            .string()
            .trim()
            .regex(UUID_PATTERN, "Format ID pilihan jawaban tidak valid.")
            .nullable(),
        }),
      )
      .min(1, "Pilih jawaban untuk minimal satu soal sebelum mengirim."),
  })
  .superRefine((payload, ctx) => {
    const seen = new Set<string>();
    for (const answer of payload.answers) {
      if (seen.has(answer.questionId)) {
        ctx.addIssue({
          code: "custom",
          path: ["answers"],
          message: "Terdapat jawaban ganda untuk soal yang sama.",
        });
        return;
      }
      seen.add(answer.questionId);
    }
  });

export const recalculateAssessmentResultsSchema = z.object({
  attemptId: z
    .string()
    .trim()
    .regex(UUID_PATTERN, "Format ID percobaan tidak valid.")
    .nullish()
    .transform((value) => (value && value.length > 0 ? value : null)),
});

export const CERTIFICATE_REVOKE_REASON_MIN = 3;
export const CERTIFICATE_REVOKE_REASON_MAX = 500;

export const updateCertificateStatusSchema = z
  .object({
    status: z
      .string()
      .trim()
      .refine(
        (value): value is CertificateStatus =>
          (CERTIFICATE_STATUSES as readonly string[]).includes(value),
        { message: "Status sertifikat harus aktif atau dicabut." },
      ),
    reason: optionalText(
      CERTIFICATE_REVOKE_REASON_MAX,
      `Alasan pencabutan maksimal ${CERTIFICATE_REVOKE_REASON_MAX} karakter.`,
    ),
  })
  .superRefine((value, ctx) => {
    if (
      value.status === "revoked" &&
      (!value.reason || value.reason.length < CERTIFICATE_REVOKE_REASON_MIN)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["reason"],
        message: `Alasan pencabutan wajib diisi minimal ${CERTIFICATE_REVOKE_REASON_MIN} karakter.`,
      });
    }
  });

export const addAssessmentQuestionSchema = assessmentQuestionInputSchema;

export type CreateAssessmentInput = z.infer<typeof createAssessmentSchema>;
export type UpdateAssessmentInput = z.infer<typeof updateAssessmentSchema>;
export type AssessmentQuestionInput = z.infer<typeof assessmentQuestionInputSchema>;
export type AssessmentOptionInput = z.infer<typeof assessmentOptionInputSchema>;
export type SubmitAssessmentAttemptInput = z.infer<typeof submitAssessmentAttemptSchema>;
export type RecalculateAssessmentResultsInput = z.infer<typeof recalculateAssessmentResultsSchema>;
export type UpdateCertificateStatusInput = z.infer<typeof updateCertificateStatusSchema>;

function validateUuidField(id: string, entityLabel: string): string | null {
  const trimmed = id.trim();
  if (trimmed.length === 0) return `ID ${entityLabel} wajib diisi.`;
  if (!UUID_PATTERN.test(trimmed)) return `Format ID ${entityLabel} tidak valid.`;
  return null;
}

export function validateAssessmentId(id: string): string | null {
  return validateUuidField(id, "tes kompetensi");
}

export function validateAttemptId(id: string): string | null {
  return validateUuidField(id, "percobaan asesmen");
}

export function validateCertificateId(id: string): string | null {
  return validateUuidField(id, "sertifikat");
}
