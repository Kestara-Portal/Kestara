import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Cross-company isolation and blind-recruitment masking at the service layer.
 *
 * RLS is the real gate (see supabase/migrations/*_company_scoped_authorization),
 * but the services must also behave correctly when the database answers with
 * "no rows" for another company's record: a refusal must surface as an error,
 * never as an empty success, and identity must stay masked until the reveal
 * stage even when the join returns a name.
 */

const createClient = vi.fn();

vi.mock("@/lib/supabase/server", () => ({ createClient }));

vi.mock("@/lib/supabase/config", () => ({
  hasSupabaseEnv: () => true,
  assertSupabaseEnv: () => undefined,
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test-key",
}));

const { getBlindApplicantsForJob } = await import("@/features/blind-screening/server");
const { getApplicationsForRecruiter, updateApplicationStatus, validateStatusTransition } =
  await import("@/features/applications/server");

const JOB_ID = "3f1c9b7e-0000-4000-8000-000000000001";
const OTHER_JOB_ID = "3f1c9b7e-0000-4000-8000-000000000002";
const APPLICATION_ID = "5a2d8c1f-0000-4000-8000-000000000003";
const APPLICANT_ID = "7b3e9d2a-0000-4000-8000-000000000004";

interface TableScript {
  maybeSingle?: unknown;
  list?: unknown[];
  updateResult?: unknown;
  selectError?: { code: string } | null;
  updateError?: { code: string } | null;
  insertError?: { code: string } | null;
}

/** Minimal PostgREST stand-in that records which tables each call touched. */
function fakeSupabase(script: Record<string, TableScript>) {
  const calls: { table: string; op: string }[] = [];

  const from = (table: string) => {
    const entry = script[table] ?? {};

    return {
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            calls.push({ table, op: "select.eq.maybeSingle" });
            return { data: entry.maybeSingle ?? null, error: entry.selectError ?? null };
          },
          order: async () => {
            calls.push({ table, op: "select.eq.order" });
            return { data: entry.list ?? [], error: entry.selectError ?? null };
          },
        }),
        order: async () => {
          calls.push({ table, op: "select.order" });
          return { data: entry.list ?? [], error: entry.selectError ?? null };
        },
        in: async () => {
          calls.push({ table, op: "select.in" });
          return { data: entry.list ?? [], error: entry.selectError ?? null };
        },
      }),
      update: () => ({
        eq: () => ({
          select: () => ({
            maybeSingle: async () => {
              calls.push({ table, op: "update" });
              return { data: entry.updateResult ?? null, error: entry.updateError ?? null };
            },
          }),
        }),
      }),
      insert: async () => {
        calls.push({ table, op: "insert" });
        return { error: entry.insertError ?? null };
      },
    };
  };

  return { client: { from }, calls };
}

const recruiter = {
  id: "9c4f0e3b-0000-4000-8000-000000000005",
  email: "recruiter@kestara.test",
  fullName: "Rekruter Satu",
  role: "recruiter" as const,
  accountStatus: "active" as const,
};

describe("cross-company isolation", () => {
  beforeEach(() => {
    createClient.mockReset();
  });

  it("reports another company's vacancy as not found without touching applications", async () => {
    const { client, calls } = fakeSupabase({ jobs: { maybeSingle: null } });
    createClient.mockResolvedValue(client);

    await expect(getBlindApplicantsForJob(OTHER_JOB_ID, "recruiter")).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });

    // Only the scoped job lookup ran; no applicant data was read.
    expect(calls.map((call) => call.table)).toEqual(["jobs"]);
  });

  it("refuses a caller without a recruiter or admin role before creating a client", async () => {
    await expect(getBlindApplicantsForJob(JOB_ID, "jobseeker")).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    expect(createClient).not.toHaveBeenCalled();
  });

  it("treats a status update that matched no row as out of scope, not as success", async () => {
    const { client, calls } = fakeSupabase({
      applications: {
        maybeSingle: {
          id: APPLICATION_ID,
          job_id: OTHER_JOB_ID,
          applicant_id: APPLICANT_ID,
          status: "submitted",
          jobs: { id: OTHER_JOB_ID, title: "Backend Engineer", company_id: "c-1", companies: { name: "PT Lain" } },
          users: { id: APPLICANT_ID, full_name: "Nama Rahasia" },
        },
        updateResult: null,
      },
    });
    createClient.mockResolvedValue(client);

    await expect(
      updateApplicationStatus(APPLICATION_ID, "screening", undefined, recruiter),
    ).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });

    // The audit trail and the notification must not be written for a refused update.
    expect(calls.filter((call) => call.op === "insert")).toEqual([]);
  });

  it("surfaces an RLS rejection as 403 instead of a generic failure", async () => {
    const { client } = fakeSupabase({
      applications: {
        maybeSingle: {
          id: APPLICATION_ID,
          job_id: OTHER_JOB_ID,
          applicant_id: APPLICANT_ID,
          status: "submitted",
          jobs: { id: OTHER_JOB_ID, title: "Backend Engineer", company_id: "c-1", companies: { name: "PT Lain" } },
          users: { id: APPLICANT_ID, full_name: "Nama Rahasia" },
        },
        updateError: { code: "42501" },
      },
    });
    createClient.mockResolvedValue(client);

    await expect(
      updateApplicationStatus(APPLICATION_ID, "screening", undefined, recruiter),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
  });
});

describe("blind recruitment masking", () => {
  beforeEach(() => {
    createClient.mockReset();
  });

  it("returns competence data without any identity field", async () => {
    const { client } = fakeSupabase({
      jobs: {
        maybeSingle: { id: JOB_ID, title: "Backend Engineer", requirements: "Node.js" },
      },
      applications: {
        list: [
          {
            id: APPLICATION_ID,
            job_id: JOB_ID,
            applicant_id: APPLICANT_ID,
            status: "submitted",
            created_at: "2026-01-01T00:00:00.000Z",
          },
        ],
      },
      user_skills: { list: [{ user_id: APPLICANT_ID, skill_name: "Node.js" }] },
      users: { list: [{ id: APPLICANT_ID, bio: "3 tahun membangun API" }] },
    });
    createClient.mockResolvedValue(client);

    const { applicants } = await getBlindApplicantsForJob(JOB_ID, "recruiter");

    expect(applicants).toHaveLength(1);
    const [applicant] = applicants;
    expect(applicant.candidateCode).toMatch(/^Kandidat #[A-Z0-9]{6}$/);
    expect(applicant.experienceSummary).toBe("3 tahun membangun API");
    expect(applicant.skills).toEqual([{ name: "Node.js", isMatched: true }]);
    expect(applicant).not.toHaveProperty("fullName");
    expect(applicant).not.toHaveProperty("email");
    expect(JSON.stringify(applicant)).not.toContain("Nama Rahasia");
  });

  it("hides a joined name before the reveal stage and shows it afterwards", async () => {
    const baseRow = {
      job_id: JOB_ID,
      applicant_id: APPLICANT_ID,
      cover_letter: null,
      resume_path: null,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-02T00:00:00.000Z",
      jobs: { id: JOB_ID, title: "Backend Engineer", companies: { name: "PT Kestara" } },
      users: { id: APPLICANT_ID, full_name: "Nama Rahasia" },
    };

    const { client } = fakeSupabase({
      applications: {
        list: [
          { ...baseRow, id: "a-1", status: "submitted" },
          { ...baseRow, id: "a-2", status: "interview" },
        ],
      },
    });
    createClient.mockResolvedValue(client);

    const rows = await getApplicationsForRecruiter();
    const masked = rows.find((row) => row.id === "a-1");
    const revealed = rows.find((row) => row.id === "a-2");

    expect(masked?.applicantName).toBeNull();
    expect(masked?.applicantEmail).toBeNull();
    expect(masked?.candidateCode).toMatch(/^Kandidat #[A-Z0-9]{6}$/);
    expect(revealed?.applicantName).toBe("Nama Rahasia");
    // The email is never part of the screening view, revealed or not.
    expect(revealed?.applicantEmail).toBeNull();
  });
});

describe("applicant-only statuses", () => {
  it("refuses cancelled for a recruiter", () => {
    expect(() => validateStatusTransition("submitted", "cancelled", "recruiter")).toThrow(
      expect.objectContaining({ code: "STATUS_APPLICANT_ONLY", status: 403 }),
    );
  });

  it("refuses withdrawn for a recruiter", () => {
    expect(() => validateStatusTransition("screening", "withdrawn", "recruiter")).toThrow(
      expect.objectContaining({ code: "STATUS_APPLICANT_ONLY", status: 403 }),
    );
  });

  it("still accepts the recruiter pipeline stages", () => {
    expect(validateStatusTransition("submitted", "under_review", "recruiter")).toBe(
      "under_review",
    );
    expect(validateStatusTransition("under_review", "shortlisted", "recruiter")).toBe(
      "shortlisted",
    );
  });
});
