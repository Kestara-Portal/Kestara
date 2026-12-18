import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  listAssessmentsForAdmin: vi.fn(),
  getAssessmentForAdmin: vi.fn(),
  createAssessmentWithQuestions: vi.fn(),
  addQuestionToAssessment: vi.fn(),
  updateAssessmentDetails: vi.fn(),
  listEvaluationRecapForAdmin: vi.fn(),
  recalculateAssessmentResults: vi.fn(),
  updateAssessmentCertificateStatus: vi.fn(),
  listPublishedAssessmentsForCandidate: vi.fn(),
  getPublishedAssessmentForCandidate: vi.fn(),
  submitAssessmentAttempt: vi.fn(),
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
    updateAssessmentSchema: validations.updateAssessmentSchema,
    addAssessmentQuestionSchema: validations.addAssessmentQuestionSchema,
    recalculateAssessmentResultsSchema: validations.recalculateAssessmentResultsSchema,
    updateCertificateStatusSchema: validations.updateCertificateStatusSchema,
    submitAssessmentAttemptSchema: validations.submitAssessmentAttemptSchema,
    validateAssessmentId: validations.validateAssessmentId,
    validateCertificateId: validations.validateCertificateId,
    listAssessmentsForAdmin: mocks.listAssessmentsForAdmin,
    getAssessmentForAdmin: mocks.getAssessmentForAdmin,
    createAssessmentWithQuestions: mocks.createAssessmentWithQuestions,
    addQuestionToAssessment: mocks.addQuestionToAssessment,
    updateAssessmentDetails: mocks.updateAssessmentDetails,
    listEvaluationRecapForAdmin: mocks.listEvaluationRecapForAdmin,
    recalculateAssessmentResults: mocks.recalculateAssessmentResults,
    updateAssessmentCertificateStatus: mocks.updateAssessmentCertificateStatus,
    listPublishedAssessmentsForCandidate: mocks.listPublishedAssessmentsForCandidate,
    getPublishedAssessmentForCandidate: mocks.getPublishedAssessmentForCandidate,
    submitAssessmentAttempt: mocks.submitAssessmentAttempt,
  };
});

import { AuthError } from "@/features/auth/server";
import { GET, POST } from "@/app/api/admin/assessments/route";
import { GET as GET_ADMIN_BY_ID, PATCH as PATCH_ADMIN_BY_ID } from "@/app/api/admin/assessments/[id]/route";
import { POST as POST_QUESTION } from "@/app/api/admin/assessments/[id]/questions/route";
import { POST as POST_RECALCULATE } from "@/app/api/admin/assessments/[id]/recalculate/route";
import { GET as GET_RECAP } from "@/app/api/admin/assessments/recap/route";
import { PATCH as PATCH_CERTIFICATE } from "@/app/api/admin/assessments/certificates/[certificateId]/route";
import { GET as GET_CANDIDATE_LIST } from "@/app/api/assessments/route";
import { GET as GET_CANDIDATE_DETAIL } from "@/app/api/assessments/[id]/route";
import { POST as POST_ATTEMPT } from "@/app/api/assessments/[id]/attempts/route";

const ASSESSMENT_ID = "22222222-2222-4222-8222-222222222222";
const QUESTION_ID = "33333333-3333-4333-8333-333333333333";
const OPTION_ID = "44444444-4444-4444-8444-444444444441";
const ATTEMPT_ID = "55555555-5555-4555-8555-555555555555";
const CERTIFICATE_ID = "66666666-6666-4666-8666-666666666666";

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

describe("PATCH & GET /api/admin/assessments/[id]", () => {
  const updateBody = {
    title: "Tes Kompetensi Komunikasi Bisnis",
    category: "Komunikasi",
    skillTag: "Presentasi",
    description: "Deskripsi terbaru: menilai struktur argumen dan kejelasan komunikasi tertulis.",
    durationMinutes: 25,
    passingScore: 75,
    status: "published",
  };

  it("rejects non-admin on PATCH with 403", async () => {
    mocks.requireRole.mockRejectedValue(
      new AuthError("Anda tidak memiliki akses untuk tindakan ini.", "FORBIDDEN"),
    );

    const response = await PATCH_ADMIN_BY_ID(
      new Request(`http://localhost/api/admin/assessments/${ASSESSMENT_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(updateBody),
      }),
      { params: Promise.resolve({ id: ASSESSMENT_ID }) },
    );

    expect(response.status).toBe(403);
    expect(mocks.updateAssessmentDetails).not.toHaveBeenCalled();
  });

  it("updates assessment description and metadata on PATCH", async () => {
    mocks.updateAssessmentDetails.mockResolvedValue({
      id: ASSESSMENT_ID,
      ...updateBody,
      questionCount: 1,
      questions: [],
      createdAt: "2026-12-18T10:00:00Z",
      updatedAt: "2026-12-18T12:00:00Z",
    });

    const response = await PATCH_ADMIN_BY_ID(
      new Request(`http://localhost/api/admin/assessments/${ASSESSMENT_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(updateBody),
      }),
      { params: Promise.resolve({ id: ASSESSMENT_ID }) },
    );

    expect(response.status).toBe(200);
    expect(mocks.updateAssessmentDetails).toHaveBeenCalledWith(
      ASSESSMENT_ID,
      expect.objectContaining({ description: updateBody.description, passingScore: 75 }),
    );
  });

  it("returns assessment details on GET for admin", async () => {
    mocks.getAssessmentForAdmin.mockResolvedValue({
      id: ASSESSMENT_ID,
      ...updateBody,
      questionCount: 1,
      questions: [],
      createdAt: "2026-12-18T10:00:00Z",
      updatedAt: "2026-12-18T12:00:00Z",
    });

    const response = await GET_ADMIN_BY_ID(
      new Request(`http://localhost/api/admin/assessments/${ASSESSMENT_ID}`),
      { params: Promise.resolve({ id: ASSESSMENT_ID }) },
    );

    expect(response.status).toBe(200);
    expect(mocks.getAssessmentForAdmin).toHaveBeenCalledWith(ASSESSMENT_ID);
  });
});

describe("recalculate, recap, and certificate admin endpoints", () => {
  it("recalculates scores and certificates on POST /recalculate", async () => {
    mocks.recalculateAssessmentResults.mockResolvedValue({ updatedCount: 4 });

    const response = await POST_RECALCULATE(
      new Request(`http://localhost/api/admin/assessments/${ASSESSMENT_ID}/recalculate`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: ASSESSMENT_ID }) },
    );

    expect(response.status).toBe(200);
    expect(mocks.recalculateAssessmentResults).toHaveBeenCalledWith(ASSESSMENT_ID, null);
    await expect(response.json()).resolves.toMatchObject({
      data: { assessmentId: ASSESSMENT_ID, updatedCount: 4 },
    });
  });

  it("returns evaluation recap for admin on GET /recap", async () => {
    mocks.listEvaluationRecapForAdmin.mockResolvedValue([]);

    const response = await GET_RECAP(
      new Request(`http://localhost/api/admin/assessments/recap?assessmentId=${ASSESSMENT_ID}`),
    );

    expect(response.status).toBe(200);
    expect(mocks.listEvaluationRecapForAdmin).toHaveBeenCalledWith(ASSESSMENT_ID);
  });

  it("validates revocation reason on PATCH /certificates/[certificateId]", async () => {
    const invalidRes = await PATCH_CERTIFICATE(
      new Request(`http://localhost/api/admin/assessments/certificates/${CERTIFICATE_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "revoked", reason: "" }),
      }),
      { params: Promise.resolve({ certificateId: CERTIFICATE_ID }) },
    );
    expect(invalidRes.status).toBe(422);

    mocks.updateAssessmentCertificateStatus.mockResolvedValue({
      id: CERTIFICATE_ID,
      attemptId: ATTEMPT_ID,
      assessmentId: ASSESSMENT_ID,
      userId: "user-1",
      certificateNumber: "KST-ASM-20261218-ABCDEF",
      assessmentTitleSnapshot: validBody.title,
      skillTagSnapshot: validBody.skillTag,
      scoreSnapshot: 80,
      status: "revoked",
      issuedAt: "2026-12-18T10:00:00Z",
      revokedAt: "2026-12-18T12:00:00Z",
      revokedReason: "Revisi kunci jawaban.",
    });

    const validRes = await PATCH_CERTIFICATE(
      new Request(`http://localhost/api/admin/assessments/certificates/${CERTIFICATE_ID}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "revoked", reason: "Revisi kunci jawaban." }),
      }),
      { params: Promise.resolve({ certificateId: CERTIFICATE_ID }) },
    );
    expect(validRes.status).toBe(200);
  });
});

describe("candidate assessment endpoints", () => {
  it("lists published assessments for jobseeker and submits attempt", async () => {
    mocks.requireRole.mockResolvedValue({ id: "jobseeker-1", role: "jobseeker" });
    mocks.listPublishedAssessmentsForCandidate.mockResolvedValue([]);
    mocks.getPublishedAssessmentForCandidate.mockResolvedValue({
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
      updatedAt: "2026-12-18T10:00:00Z",
    });
    mocks.submitAssessmentAttempt.mockResolvedValue({
      id: ATTEMPT_ID,
      assessmentId: ASSESSMENT_ID,
      assessmentTitle: validBody.title,
      status: "completed",
      earnedPoints: 10,
      maxPoints: 10,
      score: 100,
      passed: true,
      passingScoreSnapshot: 70,
      completedAt: "2026-12-18T10:05:00Z",
      evaluatedAt: "2026-12-18T10:05:00Z",
      certificate: null,
    });

    const listRes = await GET_CANDIDATE_LIST();
    expect(listRes.status).toBe(200);

    const detailRes = await GET_CANDIDATE_DETAIL(
      new Request(`http://localhost/api/assessments/${ASSESSMENT_ID}`),
      { params: Promise.resolve({ id: ASSESSMENT_ID }) },
    );
    expect(detailRes.status).toBe(200);

    const attemptRes = await POST_ATTEMPT(
      new Request(`http://localhost/api/assessments/${ASSESSMENT_ID}/attempts`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          answers: [{ questionId: QUESTION_ID, selectedOptionId: OPTION_ID }],
        }),
      }),
      { params: Promise.resolve({ id: ASSESSMENT_ID }) },
    );
    expect(attemptRes.status).toBe(201);
  });
});
