import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireRoleMock, createClientMock, revalidatePathMock } = vi.hoisted(() => ({
  requireRoleMock: vi.fn(),
  createClientMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("@/lib/supabase/server", () => ({ createClient: createClientMock }));
vi.mock("@/features/auth/server", () => {
  class MockAuthError extends Error {
    readonly code: string;

    constructor(message: string, code: string) {
      super(message);
      this.name = "AuthError";
      this.code = code;
    }
  }

  return { requireRole: requireRoleMock, AuthError: MockAuthError };
});

import { AuthError } from "@/features/auth/server";
import {
  addAssessmentQuestionAction,
  createAssessmentAction,
} from "@/features/assessments/actions";

const ADMIN_ID = "11111111-1111-4111-8111-111111111111";
const ASSESSMENT_ID = "22222222-2222-4222-8222-222222222222";
const QUESTION_ID = "33333333-3333-4333-8333-333333333333";

const validPayload = {
  title: "Asesmen Logika & Penalaran",
  category: "Logika & Analitik",
  skillTag: "Problem Solving",
  description: "Menguji ketepatan analisis pola dan penarikan kesimpulan standar.",
  durationMinutes: "25",
  passingScore: "70",
  status: "published",
  questions: [
    {
      prompt: "Jika semua A adalah B dan sebagian B adalah C, pernyataan mana yang pasti benar?",
      points: "10",
      explanation: "Hubungan himpunan dasar.",
      options: [
        { label: "Sebagian B mungkin merupakan A", isCorrect: true },
        { label: "Semua C adalah A", isCorrect: false },
      ],
    },
  ],
};

function createReadAndRpcClient(rpcResult: { data: unknown; error: { code?: string } | null }) {
  const rpc = vi.fn().mockResolvedValue(rpcResult);

  const assessmentRow = {
    id: ASSESSMENT_ID,
    title: validPayload.title,
    category: validPayload.category,
    skill_tag: validPayload.skillTag,
    description: validPayload.description,
    duration_minutes: 25,
    passing_score: 70,
    status: "published",
    created_by: ADMIN_ID,
    created_at: "2026-12-18T10:00:00Z",
    updated_at: "2026-12-18T10:00:00Z",
  };

  const questionRow = {
    id: QUESTION_ID,
    assessment_id: ASSESSMENT_ID,
    prompt: validPayload.questions[0].prompt,
    question_type: "multiple_choice",
    points: 10,
    sort_order: 1,
    explanation: validPayload.questions[0].explanation,
    created_by: ADMIN_ID,
    created_at: "2026-12-18T10:00:00Z",
    updated_at: "2026-12-18T10:00:00Z",
  };

  const optionRows = [
    {
      id: "44444444-4444-4444-8444-444444444441",
      question_id: QUESTION_ID,
      label: "Sebagian B mungkin merupakan A",
      is_correct: true,
      sort_order: 1,
      created_at: "2026-12-18T10:00:00Z",
    },
    {
      id: "44444444-4444-4444-8444-444444444442",
      question_id: QUESTION_ID,
      label: "Semua C adalah A",
      is_correct: false,
      sort_order: 2,
      created_at: "2026-12-18T10:00:00Z",
    },
  ];

  const from = vi.fn((table: string) => {
    if (table === "assessments") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: vi.fn().mockResolvedValue({ data: assessmentRow, error: null }),
          }),
        }),
      };
    }
    if (table === "assessment_questions") {
      return {
        select: () => ({
          eq: () => ({
            order: () => ({
              order: vi.fn().mockResolvedValue({ data: [questionRow], error: null }),
            }),
          }),
        }),
      };
    }
    return {
      select: () => ({
        in: () => ({
          order: () => ({
            order: vi.fn().mockResolvedValue({ data: optionRows, error: null }),
          }),
        }),
      }),
    };
  });

  return { rpc, from };
}

beforeEach(() => {
  requireRoleMock.mockReset();
  createClientMock.mockReset();
  revalidatePathMock.mockReset();
});

describe("createAssessmentAction", () => {
  it("rejects unauthenticated callers before touching the database", async () => {
    requireRoleMock.mockRejectedValue(
      new AuthError("Anda harus masuk terlebih dahulu.", "UNAUTHENTICATED"),
    );

    const result = await createAssessmentAction(validPayload);

    expect(result.ok).toBe(false);
    expect(result.message).toContain("masuk");
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("rejects non-admin users before touching the database", async () => {
    requireRoleMock.mockRejectedValue(
      new AuthError("Anda tidak memiliki akses untuk tindakan ini.", "FORBIDDEN"),
    );

    const result = await createAssessmentAction(validPayload);

    expect(result.ok).toBe(false);
    expect(result.message).toBe("Anda tidak memiliki akses untuk tindakan ini.");
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("returns field errors on invalid question-bank payloads without calling RPC", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });

    const result = await createAssessmentAction({
      ...validPayload,
      status: "published",
      questions: [],
    });

    expect(result.ok).toBe(false);
    expect(result.fieldErrors.questions).toBeTruthy();
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("creates an assessment and question bank atomically for an admin", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });
    const client = createReadAndRpcClient({ data: ASSESSMENT_ID, error: null });
    createClientMock.mockResolvedValue(client);

    const result = await createAssessmentAction(validPayload);

    expect(result.ok).toBe(true);
    expect(result.assessmentId).toBe(ASSESSMENT_ID);
    expect(client.rpc).toHaveBeenCalledWith(
      "create_assessment_with_questions",
      expect.objectContaining({
        p_title: validPayload.title,
        p_category: validPayload.category,
        p_status: "published",
      }),
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/assessments");
  });

  it("maps database 42501 policy rejections cleanly", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });
    const client = createReadAndRpcClient({ data: null, error: { code: "42501" } });
    createClientMock.mockResolvedValue(client);

    const result = await createAssessmentAction(validPayload);

    expect(result.ok).toBe(false);
    expect(result.message).toContain("tidak memiliki akses");
  });
});

describe("addAssessmentQuestionAction", () => {
  it("rejects malformed assessment IDs before touching the database", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });

    const result = await addAssessmentQuestionAction("bukan-uuid", validPayload.questions[0]);

    expect(result.ok).toBe(false);
    expect(result.fieldErrors.id).toBeTruthy();
    expect(createClientMock).not.toHaveBeenCalled();
  });

  it("adds a question to an existing assessment bank for an admin", async () => {
    requireRoleMock.mockResolvedValue({ id: ADMIN_ID, role: "admin" });
    const rpc = vi.fn().mockResolvedValue({ data: QUESTION_ID, error: null });
    createClientMock.mockResolvedValue({ rpc });

    const result = await addAssessmentQuestionAction(ASSESSMENT_ID, validPayload.questions[0]);

    expect(result.ok).toBe(true);
    expect(result.questionId).toBe(QUESTION_ID);
    expect(rpc).toHaveBeenCalledWith(
      "add_assessment_question",
      expect.objectContaining({
        p_assessment_id: ASSESSMENT_ID,
        p_prompt: validPayload.questions[0].prompt,
      }),
    );
    expect(revalidatePathMock).toHaveBeenCalledWith("/admin/assessments");
  });
});
