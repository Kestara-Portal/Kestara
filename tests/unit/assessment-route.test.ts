import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  listAssessmentsForAdmin: vi.fn(),
  createAssessmentWithQuestions: vi.fn(),
  addQuestionToAssessment: vi.fn(),
}));

vi.mock("@/features/auth/server", async () => {
  const { AuthError } = await import("@/lib/utils/errors");
  return {
    requireRole: mocks.requireRole,
    AuthError,
  };
});

vi.mock("@/features/assessments/server", async () => {
  const validations = await import("@/features/assessments/validations");
  return {
    createAssessmentSchema: validations.createAssessmentSchema,
    addAssessmentQuestionSchema: validations.addAssessmentQuestionSchema,
    validateAssessmentId: validations.validateAssessmentId,
    listAssessmentsForAdmin: mocks.listAssessmentsForAdmin,
    createAssessmentWithQuestions: mocks.createAssessmentWithQuestions,
    addQuestionToAssessment: mocks.addQuestionToAssessment,
  };
});

import { AuthError } from "@/features/auth/server";
import { GET, POST } from "@/app/api/admin/assessments/route";
import { POST as POST_QUESTION } from "@/app/api/admin/assessments/[id]/questions/route";

const ASSESSMENT_ID = "22222222-2222-4222-8222-222222222222";
const QUESTION_ID = "33333333-3333-4333-8333-333333333333";

const validBody = {
  title: "Tes Kompetensi Komunikasi Bisnis",
  category: "Komunikasi",
  skillTag: "Presentasi",
  description: "Mengukur kemampuan menyusun pesan profesional secara terstruktur.",
  durationMinutes: 20,
  passingScore: 70,
  status: "published",
  questions: [
    {
      prompt: "Apa hal utama yang harus disampaikan pada pembukaan laporan proyek?",
      points: 10,
      explanation: "Ringkasan tujuan dan hasil utama membantu pemangku kepentingan.",
      options: [
        { label: "Tujuan dan ringkasan hasil utama", isCorrect: true },
        { label: "Daftar seluruh kode sumber", isCorrect: false },
      ],
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireRole.mockResolvedValue({ id: "admin-1", role: "admin" });
  mocks.listAssessmentsForAdmin.mockResolvedValue([]);
  mocks.createAssessmentWithQuestions.mockResolvedValue({
    id: ASSESSMENT_ID,
    title: validBody.title,
    category: validBody.category,
    skillTag: validBody.skillTag,
    description: validBody.description,
    durationMinutes: 20,
    passingScore: 70,
    status: "published",
    questionCount: 1,
    questions: [],
    createdAt: "2026-12-18T10:00:00Z",
    updatedAt: "2026-12-18T10:00:00Z",
  });
  mocks.addQuestionToAssessment.mockResolvedValue(QUESTION_ID);
});

describe("/api/admin/assessments", () => {
  it("rejects non-admin users on GET and POST with 403", async () => {
    mocks.requireRole.mockRejectedValue(
      new AuthError("Anda tidak memiliki akses untuk tindakan ini.", "FORBIDDEN"),
    );

    const getResponse = await GET();
    expect(getResponse.status).toBe(403);
    expect(mocks.listAssessmentsForAdmin).not.toHaveBeenCalled();

    const postResponse = await POST(
      new Request("http://localhost/api/admin/assessments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validBody),
      }),
    );
    expect(postResponse.status).toBe(403);
    expect(mocks.createAssessmentWithQuestions).not.toHaveBeenCalled();
  });

  it("lists assessments for an admin on GET", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(mocks.requireRole).toHaveBeenCalledWith(["admin"]);
    await expect(response.json()).resolves.toMatchObject({ data: { assessments: [] } });
  });

  it("rejects invalid question-bank payloads with 422", async () => {
    const response = await POST(
      new Request("http://localhost/api/admin/assessments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...validBody, status: "published", questions: [] }),
      }),
    );

    expect(response.status).toBe(422);
    expect(mocks.createAssessmentWithQuestions).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "VALIDATION_ERROR", fieldErrors: { questions: expect.any(String) } },
    });
  });

  it("creates an assessment and returns 201 for valid input", async () => {
    const response = await POST(
      new Request("http://localhost/api/admin/assessments", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validBody),
      }),
    );

    expect(response.status).toBe(201);
    expect(mocks.createAssessmentWithQuestions).toHaveBeenCalledTimes(1);
    await expect(response.json()).resolves.toMatchObject({
      data: { assessment: { id: ASSESSMENT_ID, status: "published" } },
    });
  });
});

describe("POST /api/admin/assessments/[id]/questions", () => {
  it("rejects malformed assessment IDs with 400", async () => {
    const response = await POST_QUESTION(
      new Request("http://localhost/api/admin/assessments/bad/questions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validBody.questions[0]),
      }),
      { params: Promise.resolve({ id: "bad" }) },
    );

    expect(response.status).toBe(400);
    expect(mocks.addQuestionToAssessment).not.toHaveBeenCalled();
  });

  it("adds a question and returns 201", async () => {
    const response = await POST_QUESTION(
      new Request(`http://localhost/api/admin/assessments/${ASSESSMENT_ID}/questions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(validBody.questions[0]),
      }),
      { params: Promise.resolve({ id: ASSESSMENT_ID }) },
    );

    expect(response.status).toBe(201);
    expect(mocks.addQuestionToAssessment).toHaveBeenCalledWith(
      ASSESSMENT_ID,
      expect.objectContaining({ prompt: validBody.questions[0].prompt }),
    );
    await expect(response.json()).resolves.toMatchObject({
      data: { assessmentId: ASSESSMENT_ID, questionId: QUESTION_ID },
    });
  });
});
