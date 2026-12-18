import { describe, expect, it } from "vitest";

import { JOB_ID_PATTERN, isProtectedPath, jobDetailSegment } from "@/lib/supabase/routes";

const JOB_ID = "3f1c9b7e-0000-4000-8000-000000000001";

describe("public vs protected paths", () => {
  it("leaves the vacancy list and a vacancy detail open to visitors", () => {
    expect(isProtectedPath("/")).toBe(false);
    expect(isProtectedPath("/lowongan")).toBe(false);
    expect(isProtectedPath(`/jobs/${JOB_ID}`)).toBe(false);
  });

  it("keeps applying, the profile, the dashboard, recruiter and admin behind a session", () => {
    expect(isProtectedPath("/jobs/new")).toBe(true);
    expect(isProtectedPath("/profile")).toBe(true);
    expect(isProtectedPath("/dashboard")).toBe(true);
    expect(isProtectedPath("/dashboard/company/register")).toBe(true);
    expect(isProtectedPath("/recruiter/applications")).toBe(true);
    expect(isProtectedPath("/admin/users")).toBe(true);
    expect(isProtectedPath("/admin/assessments")).toBe(true);
    expect(isProtectedPath("/assessments")).toBe(true);
    expect(isProtectedPath(`/assessments/${JOB_ID}`)).toBe(true);
  });

  it("does not treat a lookalike prefix as protected", () => {
    expect(isProtectedPath("/profiled")).toBe(false);
    expect(isProtectedPath("/dashboards")).toBe(false);
    expect(isProtectedPath("/administrator")).toBe(false);
  });
});

describe("jobDetailSegment", () => {
  it("returns the id of a vacancy detail path", () => {
    expect(jobDetailSegment(`/jobs/${JOB_ID}`)).toBe(JOB_ID);
  });

  it("ignores the create form", () => {
    expect(jobDetailSegment("/jobs/new")).toBeNull();
  });

  it("ignores nested paths and the list", () => {
    expect(jobDetailSegment(`/jobs/${JOB_ID}/edit`)).toBeNull();
    expect(jobDetailSegment("/lowongan")).toBeNull();
  });

  it("returns a malformed segment so the caller can answer 404", () => {
    expect(jobDetailSegment("/jobs/not-a-uuid")).toBe("not-a-uuid");
    expect(JOB_ID_PATTERN.test("not-a-uuid")).toBe(false);
    expect(JOB_ID_PATTERN.test(JOB_ID)).toBe(true);
  });
});
