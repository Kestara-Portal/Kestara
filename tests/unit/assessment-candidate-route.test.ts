import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  listPublishedAssessmentsForCandidate: vi.fn(),
  getPublishedAssessmentForCandidate: vi.fn(),
}));

vi.mock("@/features/auth/server", async () => {
  const { AuthError } = await import("@/lib/utils/errors");
  return {
    requireRole: mocks.requireRole,
    AuthError,
  };
});

vi.mock("@/features/assessments/server", async () => {
  const dto = await import("@/features/assessments/dto");
  const validations = await import("@/features/assessments/validations");
  return {
    normaliseAssessmentFilters: dto.normaliseAssessmentFilters,
    validateAssessmentId: validations.validateAssessmentId,
    listPublishedAssessmentsForCandidate: mocks.listPublishedAssessmentsForCandidate,
    getPublishedAssessmentForCandidate: mocks.getPublishedAssessmentForCandidate,
  };
});

import { AuthError } from "@/lib/utils/errors";
import { AppError } from "@/lib/utils/errors";
import { GET as GET_CATALOGUE } from "@/app/api/assessments/route";
import { GET as GET_DETAIL } from "@/app/api/assessments/[id]/route";

const ASSESSMENT_ID = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireRole.mockResolvedValue({ id: "jobseeker-1", role: "jobseeker" });
  mocks.listPublishedAssessmentsForCandidate.mockResolvedValue({
    items: [],
    total: 0,
    categories: [],
    filters: { query: "", category: null },
  });
  mocks.getPublishedAssessmentForCandidate.mockResolvedValue({
    id: ASSESSMENT_ID,
    title: "Tes Komunikasi Kerja",
    category: "Komunikasi",
    skillTag: null,
    description: "Mengukur pemahaman komunikasi efektif di tempat kerja.",
    durationMinutes: 15,
    passingScore: 70,
    questionCount: 1,
    questions: [
      {
        id: "q-1",
        prompt: "Langkah awal menyampaikan kendala proyek kepada tim adalah?",
        questionType: "multiple_choice",
        points: 10,
        sortOrder: 1,
        options: [
          { id: "o-1", label: "Menjelaskan dampak dan opsi solusi", sortOrder: 1 },
          { id: "o-2", label: "Menunggu hingga tenggat terlewati", sortOrder: 2 },
        ],
      },
    ],
  });
});

describe("GET /api/assessments", () => {
  it("rejects unauthenticated and non-jobseeker callers", async () => {
    mocks.requireRole.mockRejectedValueOnce(
      new AuthError("Anda harus masuk terlebih dahulu.", "UNAUTHENTICATED"),
    );
    const unauth = await GET_CATALOGUE(new Request("http://localhost/api/assessments"));
    expect(unauth.status).toBe(401);

    mocks.requireRole.mockRejectedValueOnce(
      new AuthError("Anda tidak memiliki akses untuk tindakan ini.", "FORBIDDEN"),
    );
    const forbidden = await GET_CATALOGUE(new Request("http://localhost/api/assessments"));
    expect(forbidden.status).toBe(403);
    expect(mocks.listPublishedAssessmentsForCandidate).not.toHaveBeenCalled();
  });

  it("returns published assessments for a jobseeker", async () => {
    const response = await GET_CATALOGUE(
      new Request("http://localhost/api/assessments?q=Komunikasi&category=Komunikasi"),
    );
    expect(response.status).toBe(200);
    expect(mocks.requireRole).toHaveBeenCalledWith(["jobseeker"]);
    expect(mocks.listPublishedAssessmentsForCandidate).toHaveBeenCalledWith({
      q: "Komunikasi",
      category: "Komunikasi",
    });
  });
});

describe("GET /api/assessments/[id]", () => {
  it("rejects malformed assessment IDs with 400", async () => {
    const response = await GET_DETAIL(new Request("http://localhost/api/assessments/invalid"), {
      params: Promise.resolve({ id: "invalid" }),
    });
    expect(response.status).toBe(400);
    expect(mocks.getPublishedAssessmentForCandidate).not.toHaveBeenCalled();
  });

  it("returns 404 when the assessment is inactive or unavailable", async () => {
    mocks.getPublishedAssessmentForCandidate.mockRejectedValueOnce(
      new AppError("Tes kompetensi tidak ditemukan atau belum tersedia.", "NOT_FOUND", 404),
    );
    const response = await GET_DETAIL(
      new Request(`http://localhost/api/assessments/${ASSESSMENT_ID}`),
      { params: Promise.resolve({ id: ASSESSMENT_ID }) },
    );
    expect(response.status).toBe(404);
  });

  it("returns questions and options without answer keys for an authorized jobseeker", async () => {
    const response = await GET_DETAIL(
      new Request(`http://localhost/api/assessments/${ASSESSMENT_ID}`),
      { params: Promise.resolve({ id: ASSESSMENT_ID }) },
    );

    expect(response.status).toBe(200);
    expect(mocks.requireRole).toHaveBeenCalledWith(["jobseeker"]);
    const json = await response.json();
    const rawText = JSON.stringify(json);
    expect(rawText).not.toContain("isCorrect");
    expect(rawText).not.toContain("is_correct");
    expect(rawText).not.toContain("explanation");
    expect(json.data.assessment.questions).toHaveLength(1);
  });
});
