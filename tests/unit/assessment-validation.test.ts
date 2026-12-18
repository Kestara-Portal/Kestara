import { describe, expect, it } from "vitest";

import {
  addAssessmentQuestionSchema,
  createAssessmentSchema,
  recalculateAssessmentResultsSchema,
  submitAssessmentAttemptSchema,
  updateAssessmentSchema,
  updateCertificateStatusSchema,
  validateAssessmentId,
  validateAttemptId,
  validateCertificateId,
} from "@/features/assessments";

const validQuestion = {
  prompt: "Apa fungsi utama indeks pada tabel basis data relasional?",
  points: "10",
  explanation: "Indeks mempercepat pencarian baris pada kolom yang sering diquery.",
  options: [
    { label: "Mempercepat pencarian data", isCorrect: true },
    { label: "Mengenkripsi seluruh isi tabel", isCorrect: false },
    { label: "Menghapus duplikasi otomatis tanpa constraint", isCorrect: false },
  ],
};

const validAssessment = {
  title: "Tes Kompetensi Basis Data Dasar",
  category: "Teknis",
  skillTag: "PostgreSQL",
  description: "Mengukur pemahaman dasar relasi tabel, kueri SQL, dan normalisasi.",
  durationMinutes: "30",
  passingScore: "75",
  status: "draft",
  questions: [validQuestion],
};

describe("createAssessmentSchema", () => {
  it("accepts a valid draft assessment with questions", () => {
    const parsed = createAssessmentSchema.safeParse(validAssessment);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.durationMinutes).toBe(30);
      expect(parsed.data.passingScore).toBe(75);
      expect(parsed.data.questions[0]?.points).toBe(10);
    }
  });

  it("allows saving a category as draft even before adding questions", () => {
    const parsed = createAssessmentSchema.safeParse({
      ...validAssessment,
      durationMinutes: "",
      status: "draft",
      questions: [],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.durationMinutes).toBeNull();
      expect(parsed.data.questions).toHaveLength(0);
    }
  });

  it("prevents publishing when the question bank is empty", () => {
    const parsed = createAssessmentSchema.safeParse({
      ...validAssessment,
      status: "published",
      questions: [],
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues.some((i) => i.path.join(".") === "questions")).toBe(true);
    }
  });

  it("rejects publishing when a question has zero or multiple correct options", () => {
    const noCorrect = createAssessmentSchema.safeParse({
      ...validAssessment,
      status: "published",
      questions: [
        {
          ...validQuestion,
          options: [
            { label: "Pilihan A", isCorrect: false },
            { label: "Pilihan B", isCorrect: false },
          ],
        },
      ],
    });
    expect(noCorrect.success).toBe(false);

    const multipleCorrect = createAssessmentSchema.safeParse({
      ...validAssessment,
      status: "published",
      questions: [
        {
          ...validQuestion,
          options: [
            { label: "Pilihan A", isCorrect: true },
            { label: "Pilihan B", isCorrect: true },
          ],
        },
      ],
    });
    expect(multipleCorrect.success).toBe(false);
  });

  it("rejects duplicate option labels in the same question", () => {
    const parsed = addAssessmentQuestionSchema.safeParse({
      ...validQuestion,
      options: [
        { label: "Sama", isCorrect: true },
        { label: "sama", isCorrect: false },
      ],
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects out-of-range duration and passing score", () => {
    const badDuration = createAssessmentSchema.safeParse({
      ...validAssessment,
      durationMinutes: "500",
    });
    expect(badDuration.success).toBe(false);

    const badScore = createAssessmentSchema.safeParse({
      ...validAssessment,
      passingScore: "105",
    });
    expect(badScore.success).toBe(false);
  });
});

describe("validateAssessmentId", () => {
  it("accepts a UUID and rejects malformed IDs", () => {
    expect(validateAssessmentId("11111111-1111-4111-8111-111111111111")).toBeNull();
    expect(validateAssessmentId("")).toBeTruthy();
    expect(validateAssessmentId("not-a-uuid")).toBeTruthy();
  });

  it("validates attempt and certificate UUIDs", () => {
    expect(validateAttemptId("11111111-1111-4111-8111-111111111111")).toBeNull();
    expect(validateAttemptId("bad")).toBeTruthy();
    expect(validateCertificateId("11111111-1111-4111-8111-111111111111")).toBeNull();
    expect(validateCertificateId("")).toBeTruthy();
  });
});

describe("updateAssessmentSchema", () => {
  it("accepts valid metadata and description updates across all statuses", () => {
    const parsed = updateAssessmentSchema.safeParse({
      title: validAssessment.title,
      category: validAssessment.category,
      skillTag: "PostgreSQL & Indexing",
      description: "Deskripsi terbaru mencakup studi kasus optimasi kueri dan indeks komposit.",
      durationMinutes: "45",
      passingScore: "80",
      status: "archived",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.durationMinutes).toBe(45);
      expect(parsed.data.passingScore).toBe(80);
      expect(parsed.data.status).toBe("archived");
    }
  });

  it("rejects too-short descriptions or invalid statuses", () => {
    const shortDesc = updateAssessmentSchema.safeParse({
      title: validAssessment.title,
      category: validAssessment.category,
      skillTag: "",
      description: "Pendek",
      durationMinutes: "",
      passingScore: "70",
      status: "published",
    });
    expect(shortDesc.success).toBe(false);

    const badStatus = updateAssessmentSchema.safeParse({
      title: validAssessment.title,
      category: validAssessment.category,
      skillTag: "",
      description: validAssessment.description,
      durationMinutes: "",
      passingScore: "70",
      status: "deleted",
    });
    expect(badStatus.success).toBe(false);
  });
});

describe("submitAssessmentAttemptSchema", () => {
  const q1 = "11111111-1111-4111-8111-111111111111";
  const o1 = "22222222-2222-4222-8222-222222222222";

  it("accepts valid candidate answers", () => {
    const parsed = submitAssessmentAttemptSchema.safeParse({
      answers: [{ questionId: q1, selectedOptionId: o1 }],
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects empty or duplicate question answers", () => {
    expect(submitAssessmentAttemptSchema.safeParse({ answers: [] }).success).toBe(false);
    expect(
      submitAssessmentAttemptSchema.safeParse({
        answers: [
          { questionId: q1, selectedOptionId: o1 },
          { questionId: q1, selectedOptionId: null },
        ],
      }).success,
    ).toBe(false);
  });
});

describe("updateCertificateStatusSchema & recalculateAssessmentResultsSchema", () => {
  it("requires a reason when revoking a certificate", () => {
    expect(
      updateCertificateStatusSchema.safeParse({ status: "revoked", reason: "" }).success,
    ).toBe(false);
    expect(
      updateCertificateStatusSchema.safeParse({
        status: "revoked",
        reason: "Perbaikan kunci jawaban soal nomor 3.",
      }).success,
    ).toBe(true);
    expect(
      updateCertificateStatusSchema.safeParse({ status: "active", reason: null }).success,
    ).toBe(true);
  });

  it("accepts optional attemptId for recalculation", () => {
    expect(recalculateAssessmentResultsSchema.safeParse({}).success).toBe(true);
    expect(
      recalculateAssessmentResultsSchema.safeParse({
        attemptId: "11111111-1111-4111-8111-111111111111",
      }).success,
    ).toBe(true);
    expect(
      recalculateAssessmentResultsSchema.safeParse({ attemptId: "not-a-uuid" }).success,
    ).toBe(false);
  });
});
