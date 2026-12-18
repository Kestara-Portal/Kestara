import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClientMock } = vi.hoisted(() => ({
  createClientMock: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));

import { toCandidateAssessmentDetailDTO } from "@/features/assessments";
import {
  getPublishedAssessmentForCandidate,
  listPublishedAssessmentsForCandidate,
} from "@/features/assessments/read-service";

const ASSESSMENT_ID = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  createClientMock.mockReset();
});

describe("listPublishedAssessmentsForCandidate", () => {
  it("filters published assessments by query and category", async () => {
    createClientMock.mockResolvedValue({
      rpc: vi.fn().mockResolvedValue({
        data: [
          {
            id: ASSESSMENT_ID,
            title: "Asesmen Dasar SQL",
            category: "Teknis",
            skill_tag: "PostgreSQL",
            description: "Menguji kueri SELECT dan JOIN dasar.",
            duration_minutes: 30,
            passing_score: 70,
            question_count: 5,
            created_at: "2026-12-18T10:00:00Z",
          },
          {
            id: "33333333-3333-4333-8333-333333333333",
            title: "Komunikasi Profesional",
            category: "Komunikasi",
            skill_tag: null,
            description: "Mengukur kejelasan penyampaian ide.",
            duration_minutes: null,
            passing_score: 75,
            question_count: 3,
            created_at: "2026-12-18T09:00:00Z",
          },
        ],
        error: null,
      }),
    });

    const catalogue = await listPublishedAssessmentsForCandidate({
      q: "SQL",
      category: "Teknis",
    });

    expect(catalogue.total).toBe(1);
    expect(catalogue.items[0]?.id).toBe(ASSESSMENT_ID);
    expect(catalogue.categories).toEqual(["Komunikasi", "Teknis"]);
  });

  it("maps 42501 database rejections to 403 forbidden", async () => {
    createClientMock.mockResolvedValue({
      rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "42501" } }),
    });

    await expect(listPublishedAssessmentsForCandidate()).rejects.toMatchObject({
      status: 403,
      code: "FORBIDDEN",
    });
  });
});

describe("getPublishedAssessmentForCandidate", () => {
  it("rejects malformed assessment IDs with 404 before querying the database", async () => {
    await expect(getPublishedAssessmentForCandidate("bukan-uuid")).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("maps unavailable or draft assessments (P0002) to 404", async () => {
    createClientMock.mockResolvedValue({
      rpc: vi.fn().mockResolvedValue({ data: null, error: { code: "P0002" } }),
    });

    await expect(getPublishedAssessmentForCandidate(ASSESSMENT_ID)).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });
  });

  it("strips any unexpected answer-key or explanation fields from the candidate DTO", () => {
    const unsafeInput = {
      id: ASSESSMENT_ID,
      title: "Asesmen Dasar SQL",
      category: "Teknis",
      skillTag: "SQL",
      description: "Menguji pemahaman dasar relasi.",
      durationMinutes: 20,
      passingScore: 70,
      questionCount: 1,
      questions: [
        {
          id: "q-1",
          prompt: "Perintah SQL untuk mengambil data adalah?",
          questionType: "multiple_choice",
          points: 10,
          sortOrder: 1,
          explanation: "SELECT digunakan untuk membaca baris.",
          options: [
            { id: "o-1", label: "SELECT", sortOrder: 1, isCorrect: true, is_correct: true },
            { id: "o-2", label: "DELETE", sortOrder: 2, isCorrect: false, is_correct: false },
          ],
        },
      ],
    };

    const safe = toCandidateAssessmentDetailDTO(unsafeInput);
    const serialized = JSON.stringify(safe);

    expect(serialized).not.toContain("isCorrect");
    expect(serialized).not.toContain("is_correct");
    expect(serialized).not.toContain("explanation");
    expect(serialized).not.toContain("SELECT digunakan untuk membaca baris");
    expect(safe.questions[0]?.options).toEqual([
      { id: "o-1", label: "SELECT", sortOrder: 1 },
      { id: "o-2", label: "DELETE", sortOrder: 2 },
    ]);
  });
});
