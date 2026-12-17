import { describe, expect, it } from "vitest";

import {
  addAssessmentQuestionSchema,
  createAssessmentSchema,
  validateAssessmentId,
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
});
